// Fur as shells: the body drawn again and again, each copy pushed out along its normal, each keeping only the
// pixels that fall inside a hair at that height (Lengyel, Praun, Finkelstein & Hoppe, "Real-Time Fur over Arbitrary
// Surfaces", I3D 2001). The hairs are not a texture but cells in the surface's UVs: one hair per cell, set off
// from the middle at random, with its own length, shade and taper; a few are longer guard hairs.
//
// FUR_VERTEX: furShell(position, normal) bends a shell: up along the normal, then over by the comb (a small texture
// of the coat's lay, one lookup per vertex), gravity and a breeze, more the higher the shell, as a hair bends most
// at its tip. It also gives the hair's direction for the lighting. Uniforms: uFurA (length, density, thickness,
// curl), uFurB (clumping, stiffness, a lat-long map's v span or 0, the u span), uFurC (pattern, pattern scale, guard
// hair share, time), uComb and uFurSpan (the UV span the comb covers).
export const FUR_VERTEX = /* glsl */ `
attribute float furH;
attribute vec4 furT;
attribute vec2 furUv;
uniform vec4 uFurA, uFurB, uFurC;
uniform sampler2D uComb;
uniform vec2 uFurSpan;
varying vec2 vFurUv;
varying float vFurH;
varying vec3 vFurT;
vec3 furShell(vec3 p, vec3 n) {
  vec3 u = furT.xyz, w = cross(n, u) * furT.w;
  vec2 c = texture(uComb, furUv / uFurSpan).xy * 2.0 - 1.0;
  vec3 g = normalize((vec4(0.0, -1.0, 0.0, 0.0) * modelMatrix).xyz);
  float soft = 1.0 - uFurB.y, t = uFurC.w, h = furH;
  vec3 b = (u * c.x + w * c.y) * 1.6 + (g - n * dot(g, n)) * soft * 0.6
    + soft * 0.1 * sin(t * 1.7 + dot(p, vec3(3.1, 2.3, 1.7))) * (u * sin(t * 0.9 + p.y * 4.0) + w * cos(t * 1.1 + p.x * 3.0));
  float bb = min(dot(b, b), 1.5);
  vFurUv = furUv; vFurH = h;
  vFurT = normalize(normalMatrix * (n * (1.0 - 0.9 * bb * h) + 2.0 * b * h));
  return p + (n * (1.0 - 0.45 * bb * h) + b * h) * uFurA.x * h;
}
`;

// FUR (needs NOISE): furStrand(normal, viewDir) discards pixels between hairs and returns the hair's colour and its
// occlusion (deeper in the coat, darker); RE_Direct_Fur (FUR_LIGHT) replaces three's direct lighting for the coat.
//
// Hair lighting after Kajiya & Kay, "Rendering Fur with Three Dimensional Textures", SIGGRAPH 1989: a hair is lit by
// the sine of the angle between it and the light, and shines where the half vector is square to it. Two highlights,
// as Marschner, Jensen, Cammarano, Worley & Hanrahan, "Light Scattering from Human Hair Fibers", 2003, measured: one
// off the surface (R), white, narrow and shifted toward the tip by the scales' tilt; one through the hair and back
// (TRT), the hair's colour, broader and shifted the other way; each approximated by a Kajiya-Kay lobe about a
// tilted hair direction. Light from behind comes through the thin tips toward the eye (their TT), lighting the rim.
// Cost per pixel per shell: three hashes, one value noise if striped, no texture lookups; per light, two powers.
// How furStrand lays the hairs out: on a lat-long map, fewer hairs round each row toward the poles, so they keep
// their spacing; rows staggered by a random amount, so the hairs do not line up; clumps four hairs across whose tips
// gather to the clump's middle, curl turning the whole lock as it rises. A hair tapers to its tip; seen edge on it
// covers more of each shell, so it is widened toward the outline (closing the gaps between shells there more cheaply
// than fins), and a hair laid over covers more of each shell too, as a combed coat hides its roots: that is what
// lightens a brushed track. Stripes run across the u direction, wandering, carried by the hairs' colour. The coat is
// dark deep down and in the partings between clumps; a coat laid flat lets more light in.
export const FUR = /* glsl */ `
uniform vec4 uFurA, uFurB, uFurC;
uniform vec3 uFurRoot, uFurTip, uFurGuard, uFurMark;
uniform vec4 uFurBand;
varying vec2 vFurUv;
varying float vFurH;
varying vec3 vFurT;
vec3 furT;
float furAO;
// The other coat markings, how much of the marking colour at p (in the UVs times patternScale). Murray, "How the
// leopard gets its spots" (Scientific American 1988), shows reaction-diffusion laying spots, rosettes, stripes and
// patches by the coat's size and shape; Walter, Fournier & Menevaux, "Integrating shape and pattern in mammalian
// models" (SIGGRAPH 2001) and their clonal mosaic model (Graphics Interface 1998) grow the leopard's broken rosettes
// and the giraffe's polygonal patches from cells. Approximated here from those shapes, not simulated: jittered cells
// (Worley 1996) under a noise warp give the rosettes (a ring round each cell's point, broken into three to five spots,
// its middle a little darker; some cells a small solid spot), and the giraffe's net (each cell a patch, the pale net
// along the cells' borders); a warped sine gives the zebra's stripes, forking where the warp folds them; thresholded
// noise of three octaves gives the cow's patches. 2 rosettes, 3 zebra, 4 patches, 5 net (fur.ts FUR_PATTERNS). The
// same cells give a dapple-grey's pale rounds in a soft darker net (6) and a seal's or a fawn's scattered spots (7).
float furCoat(vec2 p) {
  float kind = uFurC.x;
  vec2 w = p + 0.35 * vec2(vnoise(p * 1.3), vnoise(p * 1.3 + 5.7));
  if (kind < 3.5 && kind > 2.5) {
    float s = sin(p.x * 6.283 + 2.4 * vnoise(p * vec2(0.45, 1.1)) + 0.9 * vnoise(p * 2.1 + 3.0));
    return smoothstep(-0.08, 0.08, s + 0.25 * (vnoise(p * vec2(1.0, 4.0)) - 0.5) - 0.1);
  }
  if (kind > 3.5 && kind < 4.5) {
    float n = 0.6 * vnoise(w * 0.7) + 0.3 * vnoise(w * 1.9 + 3.0) + 0.1 * vnoise(w * 6.0);
    return smoothstep(0.54, 0.57, n);
  }
  vec2 i = floor(w), f = fract(w), o = vec2(0.0);
  float d1 = 9.0, d2 = 9.0, id = 0.0;
  for (int k = 0; k < 9; k++) {
    vec2 g = vec2(float(k % 3 - 1), float(k / 3 - 1));
    vec2 r = g + 0.2 + 0.6 * vec2(hash21(i + g), hash21(i + g + 13.7)) - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; o = r; id = hash21(i + g + 29.3); } else if (d < d2) d2 = d;
  }
  d1 = sqrt(d1); d2 = sqrt(d2);
  if (kind > 6.5) return step(id, 0.7) * smoothstep(0.2 + 0.1 * id, 0.14 + 0.1 * id, d1 + 0.07 * (vnoise(p * 6.0) - 0.5));
  if (kind > 5.5) return 0.75 * smoothstep(0.45, 0.0, d2 - d1 + 0.12 * (vnoise(p * 4.0) - 0.5));
  if (kind > 4.5) return smoothstep(0.05, 0.11, d2 - d1 + 0.04 * (vnoise(p * 7.0) - 0.5)) * (0.85 + 0.15 * smoothstep(0.5, 0.1, d1));
  // (rosettes: a solid spot in a fifth of the cells; elsewhere a ring broken into spots, its middle darker)
  float R = 0.27 + 0.1 * id, a = atan(o.y, o.x);
  if (id < 0.2) return smoothstep(0.13, 0.09, d1 + 0.04 * vnoise(p * 9.0));
  float brk = sin(a * (3.0 + floor(id * 3.0)) + id * 40.0) + 0.6 * (vnoise(p * 5.0) - 0.5);
  float ring = smoothstep(0.08, 0.04, abs(d1 - R) + 0.03 * vnoise(p * 8.0)) * smoothstep(-0.55, -0.2, brk);
  return max(ring, 0.28 * smoothstep(R, R - 0.06, d1));
}
vec4 furStrand(vec3 n, vec3 v) {
  float h = vFurH;
  vec2 q = vFurUv * uFurA.y;
  if (uFurB.z > 0.0) q.x = vFurUv.x / uFurB.w * max(1.0, floor(uFurB.w * uFurA.y * sin(3.1416 * (floor(q.y) + 0.5) / uFurA.y / uFurB.z) + 0.5));
  q.x += hash21(vec2(floor(q.y), 5.3)) * 4.0;
  vec2 k = floor(q * 0.25), m = (k + 0.5) * 4.0 + (vec2(hash21(k), hash21(k + 7.1)) - 0.5) * 2.0;
  float r = hash21(k + 3.7) * 6.28 + h * 14.0, e = length(q - m);
  q = m + (q - m) / (1.0 - 0.8 * uFurB.x * h) + uFurA.w * h * 1.6 * vec2(cos(r), sin(r));
  vec2 id = floor(q), f = fract(q) - 0.5;
  float r1 = hash21(id), r2 = hash21(id + 17.3), r3 = hash21(id + 31.1);
  f -= (vec2(r1, r2) - 0.5) * 0.6;
  bool guard = r3 > 1.0 - uFurC.z;
  float t = h / (guard ? 1.0 : 0.62 + 0.3 * r1);
  float rad = uFurA.z * 0.5 * (1.0 - t) * (1.0 + 1.5 * (1.0 - abs(dot(n, v)))) * (1.0 + 1.2 * (1.0 - abs(dot(vFurT, n))));
  if (h > 0.0 && (t >= 1.0 || length(f) > rad)) discard;
  vec3 c = mix(uFurRoot, uFurTip, smoothstep(0.05, 0.6, t)) * (0.85 + 0.3 * r2);
  // (agouti: a band across each hair below its tip, its place a little different hair to hair: Searle, "Comparative
  // Genetics of Coat Colour in Mammals", 1968)
  if (uFurBand.w > 0.0) c = mix(c, uFurBand.rgb, uFurBand.w * smoothstep(0.4, 0.5, t - 0.1 * r2) * (1.0 - smoothstep(0.7, 0.8, t - 0.1 * r2)));
  if (guard) c = mix(c, uFurGuard, smoothstep(0.55, 0.85, t));
  if (uFurC.x > 1.5) c = mix(c, uFurMark, furCoat(vFurUv * uFurC.y));
  else if (uFurC.x > 0.5) {
    vec2 p = vFurUv * uFurC.y;
    c = mix(c, uFurMark, smoothstep(0.6, 0.85, sin(p.x * 6.283 + 2.5 * vnoise(p * vec2(0.7, 1.6))) * (0.6 + 0.6 * vnoise(p * 0.8 + 9.0))));
  }
  furT = normalize(vFurT + (r1 - 0.5) * 0.3 * cross(vFurT, n));
  return vec4(c, mix(0.18 + 0.82 * h, 1.0, 0.5 * (1.0 - abs(dot(furT, n)))) * (1.0 - 0.6 * uFurB.x * smoothstep(1.2, 2.8, e) * (1.0 - h)));
}
`;

// FUR_LIGHT: the direct lighting above, to go after three's lights_physical_pars_fragment (it needs PhysicalMaterial).
export const FUR_LIGHT = /* glsl */ `
void RE_Direct_Fur(const in IncidentLight dl, const in vec3 pos, const in vec3 n, const in vec3 v, const in vec3 cn, const in PhysicalMaterial material, inout ReflectedLight rl) {
  vec3 l = dl.direction, hv = normalize(l + v), d = material.diffuseColor;
  float tl = dot(furT, l), side = clamp(dot(n, l) * 0.6 + 0.4, 0.0, 1.0);
  float a = dot(normalize(furT - 0.12 * n), hv), b = dot(normalize(furT + 0.2 * n), hv);
  vec3 sp = (0.3 * pow(max(1.0 - a * a, 0.0), 60.0) + 0.6 * d * pow(max(1.0 - b * b, 0.0), 12.0)) * (1.0 - material.roughness) * side;
  float back = pow(max(0.0, -dot(v, l)), 3.0) * (1.0 - abs(dot(n, v))) * vFurH;
  rl.directDiffuse += dl.color * d * sqrt(max(0.0, 1.0 - tl * tl)) * side * RECIPROCAL_PI;
  rl.directSpecular += dl.color * (sp * furAO + back * 2.0 * d);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Fur
`;
