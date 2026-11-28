// Light-carrying solids (glass, crystal, wax, ice): the parts of their look that are worked out from position alone,
// with no three.js. The refraction itself samples three's environment map, so it lives in lucent/material.ts.
// Needs NOISE3 (vnoise3, hash31, cell3) before it. Written for this project.

/**
 * lcThrough(vec3 I, vec3 n, float eta) → the direction a ray leaves a solid after entering it along I at a surface of
 * outward normal n and leaving by its far side, refracted at both (Snell's law).
 * The far side is not known in a forward renderer, so the solid is taken locally as a sphere touching the surface:
 * its exit normal is the entry normal mirrored about the chord's perpendicular. This is the two-interface idea of
 * Wyman, "An Approximate Image-Space Approach for Interactive Refraction" (SIGGRAPH 2005), with his back-face
 * render replaced by that sphere assumption, so it costs no extra pass. Total internal reflection at the exit
 * reflects instead. A ball of glass so shows the room turned upside down, as a real one does.
 *
 * lcBubble(vec3 q, float stretch) → 0..1, a bubble's bright rim: one jittered sphere in about half the cells of a
 * lattice stretched along y (bubbles rising in freezing water, or drawn out as glass is blown). One cell only, the
 * sphere kept inside it, so 1 hash.
 *
 * lcPlane(vec3 p, vec3 d, float len, vec3 n, float c, out vec3 h) → 1 if the ray from p along d meets the plane
 * dot(x, n) = c within len (h is where), else 0: a crack or a veil is such a plane, shown only where solid noise at h
 * says it reaches, so it has a ragged edge. A ray-plane test is exact and costs no steps, so the planes stay sharp.
 *
 * lcInside(vec3 p, vec3 d, float len, vec4 A, vec4 B) → (scatter, dark, bright): what the eye meets inside along
 * the refracted ray from p in direction d, over len (object units): cloud and bubbles in five samples, two crack
 * planes and three veil planes tested exactly. A = (scale, bubbles, cloud,
 * cracks), B = (veils, inclusions, -, -). Scatter is cloudiness (ice's white core, veils), lit as a diffuse body;
 * dark is inclusions that take light away; bright is cracks and bubble rims that catch it.
 * Cost: five steps of up to one vnoise3 and two hash31, then up to five vnoise3 (features at zero are skipped).
 *
 * lcFacet(vec3 n, float size) → a flat facet normal for direction n (not normalised): the direction to the nearest cellular feature
 * point (Worley, "A Cellular Texture Basis Function", SIGGRAPH 1996) on a sphere of directions of radius size, so
 * all directions in one Voronoi cell share one normal, as one face of a cut stone does. One cell3. (lucent/material.ts
 * adds a little of the position to n, and takes it off the result, so flat faces also break into a few cells.)
 */
export const LUCENT = /* glsl */ `
vec3 lcThrough(vec3 I, vec3 n, float eta) {
  vec3 d = refract(I, n, 1.0 / eta);
  vec3 n2 = n - 2.0 * dot(n, d) * d;
  vec3 o = refract(d, -n2, eta);
  return dot(o, o) < 1e-4 ? reflect(d, -n2) : o;
}
float lcBubble(vec3 q, float stretch) {
  vec3 c = q * vec3(1.0, 1.0 / stretch, 1.0), i = floor(c), f = fract(c) - 0.5;
  float h = hash31(i);
  vec3 o = (vec3(h, fract(h * 7.13), fract(h * 13.7)) - 0.5) * 0.45;
  float r = 0.07 + 0.14 * fract(h * 31.1), l = length(f - o);
  float rim = smoothstep(r * 0.55, r * 0.92, l) * (1.0 - smoothstep(r * 0.92, r, l));
  return step(0.5, fract(h * 3.7)) * (rim + 0.25 * (1.0 - smoothstep(0.0, r, l)));
}
float lcPlane(vec3 p, vec3 d, float len, vec3 n, float c, out vec3 h) {
  float dn = dot(d, n), t = (c - dot(p, n)) / (abs(dn) < 1e-4 ? 1e-4 : dn);
  h = p + d * t;
  return step(0.0, t) * step(t, len);
}
vec3 lcInside(vec3 p, vec3 d, float len, vec4 A, vec4 B) {
  vec3 acc = vec3(0.0);
  float s = A.x, dt = len / 5.0;
  for (int i = 0; i < 5; i++) {
    vec3 q = p + d * (dt * (float(i) + 0.5));
    float core = 1.0 - smoothstep(0.15, 0.95, length(q));
    if (A.z > 0.0) acc.x += A.z * core * (0.35 + 0.9 * vnoise3(q * s * 1.3)) * 0.42;
    if (A.y > 0.0) acc.z += A.y * 0.35 * lcBubble(q * s * 4.0, 3.0);
    if (B.y > 0.0) acc.y += B.y * 0.8 * lcBubble(q * s * 3.0 + 21.0, 1.0);
  }
  vec3 h;
  if (A.w > 0.0) {
    // (two cracks through the middle at odd angles, ragged where the noise runs out, brighter near their faces' middles)
    vec3 n1 = normalize(vec3(0.35, 1.0, 0.55)), n2 = normalize(vec3(-0.9, 0.25, 0.4));
    if (lcPlane(p, d, len, n1, 0.12, h) > 0.0) acc.z += A.w * smoothstep(0.42, 0.6, vnoise3(h * s * 1.1)) * (1.0 - smoothstep(0.5, 0.95, length(h)));
    if (lcPlane(p, d, len, n2, -0.2, h) > 0.0) acc.z += A.w * 0.8 * smoothstep(0.45, 0.62, vnoise3(h * s * 1.1 + 7.7)) * (1.0 - smoothstep(0.5, 0.95, length(h)));
  }
  if (B.x > 0.0) {
    // (veils: three nearly parallel planes of faint cloud, stacked up the object)
    for (int k = 0; k < 3; k++) {
      float fk = float(k);
      vec3 n = normalize(vec3(0.25 - 0.2 * fk, 1.0, 0.15 * fk - 0.1));
      if (lcPlane(p, d, len, n, 0.25 + 0.4 * fk, h) > 0.0) acc.x += B.x * 0.45 * smoothstep(0.35, 0.75, vnoise3(h * s * 1.3 + fk * 9.1));
    }
  }
  return min(acc, vec3(1.0));
}
vec3 lcFacet(vec3 n, float size) {
  vec3 near;
  cell3(n * size, near);
  return n + near / size;
}
`;

/**
 * The cut stones (the crystal on the `gem` and `gem-step` shapes; lucent/cut.ts gives the faces): why a cut stone is
 * bright. Light entering the crown meets the pavilion's facets beyond the critical angle and is totally reflected
 * (Snell's law and total internal reflection, Hecht, "Optics", 4th ed., 2002, ch. 4), across to the facing pavilion
 * facets and back up out of the crown, split into colours by dispersion as it leaves (Hecht ch. 3; the proportions
 * that return the most light with fire are Tolkowsky's, "Diamond Design", 1919). Guy & Soler, "Graphics Gems
 * Revisited: Fast and Physically-Based Rendering of Gemstones" (SIGGRAPH 2004) follow such paths through the stone's
 * real faces; here, without their extra passes, the faces are given to the shader as planes and the view ray is
 * followed through them: refracted in at the mesh's flat facet, then to the face it meets first (the exit from a
 * convex solid is the nearest of the planes it is heading out of, so no search of the mesh is needed: the two-interface
 * idea of Wyman, "An Approximate Image-Space Approach for Interactive Refraction", SIGGRAPH 2005, with the back
 * surface known exactly), where part leaves (Schlick's Fresnel) and the rest reflects on; three meetings at most, then
 * what is left is taken to leave along its last direction. What leaves is the stage's gallery in that direction (lcEnv),
 * once per colour when the stone has dispersion; on the way the body colour is absorbed over the whole path
 * (Beer-Lambert), so a ruby is deep red where the path is long and paler where it is short.
 * Cost per pixel: the planes once to test the point lies on the cut (a stone moved onto another shape falls back to
 * the round path) and three times to follow the ray (about 34 dot products each), 4 lookups of the gallery, 10 with
 * dispersion, and per direct light a pow at each. Needs LUCENT, NOISE3, lcEnv and, before it, `#define LC_PLANES n` and `uniform vec4 uLcP[n]`.
 *
 * lcCutOut(p) → how far p lies outside the cut (negative inside).
 * lcCut(p, d, ior, hs, sig, toW, len0) → the light leaving towards the eye from a ray that has entered at p going d
 *   (object space), ior and hs half its spread over the three colours, sig the absorption per unit, toW object to world;
 *   len0 is the first straight run inside, where the inclusions are seen.
 * lcJardin(p, d, len, s, fe, ve, out n) → (veil scatter, feather mirror weight), what the stone holds at two depths along
 *   its first run: feathers (fe) as small ragged discs, each its own plane met exactly, n the one met; veils (ve) as
 *   thin wisps of noise. Replaces, on a cut stone, lcInside's two large crack planes and three veil planes.
 * lcSilk(p, d, len, ax, px) → 0..1, silk: short needles of rutile in three directions 60 degrees apart, lying across
 *   the stone's axis ax, seen at two depths along the first run (Hughes, "Ruby & Sapphire: A Gemologist's Guide",
 *   2017); each needle as wide as a pixel at least, dimmed as it widens, so it does not shimmer.
 */
export const LUCENT_CUT = /* glsl */ `
float lcCutOut(vec3 p) {
  float m = -9.0;
  for (int i = 0; i < LC_PLANES; i++) m = max(m, dot(p, uLcP[i].xyz) - uLcP[i].w);
  return m;
}
// (the gallery in a direction leaving the stone, and the stage's direct lights, small and bright, where that
// direction meets one: a flash, the scintillation, which dispersion splits into fire)
// (the gallery's walls are a dim warm grey, kept so glass shows soft edges against them; a cut stone seen against
// them turns a smoky beige, where one photographed in a dark field breaks into bright and black facets, so the walls'
// own level is taken out of what leaves the stone and only the panels stay. The panels' warmth and coolness are taken
// most of the way to grey, as gems are graded and photographed under lamps balanced to daylight (GIA's colour grading
// under a daylight-equivalent lamp), so a colourless stone stays colourless and a coloured one takes its colour from
// its own body alone)
vec3 lcDark(vec3 L) {
#if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_PMREM)
  float y = dot(L, vec3(0.3, 0.55, 0.15));
  return mix(L, vec3(y), 0.8) * smoothstep(0.16, 0.8, y / max(envMapIntensity, 1e-3)) * 1.25;
#else
  return L;
#endif
}
// (the flash is sharp, about a degree across, as a small lamp at a distance is: so the colours dispersion parts are
// parted on the facet too, red and blue each lighting a facet of its own, the fire)
vec3 lcOutLight(vec3 o, mat3 toW) {
  vec3 w = normalize(toW * o), L = lcDark(lcEnv(w, 0.02));
#if NUM_DIR_LIGHTS > 0
  vec3 v = normalize(mat3(viewMatrix) * w);
  for (int i = 0; i < NUM_DIR_LIGHTS; i++) L += directionalLights[i].color * pow(saturate(dot(v, directionalLights[i].direction)), 2400.0) * 6.0;
#endif
  return L;
}
vec3 lcLeave(vec3 d, vec3 n, float ior, mat3 toW) {
  vec3 o = refract(d, -n, ior);
  return dot(o, o) < 1e-4 ? vec3(0.0) : lcOutLight(o, toW);
}
vec3 lcCut(vec3 p, vec3 d, float ior, float hs, vec3 sig, mat3 toW, out float len0) {
  vec3 acc = vec3(0.0), thr = vec3(1.0);
  float f0 = pow2((ior - 1.0) / (ior + 1.0));
  len0 = 0.0;
  for (int b = 0; b < 3; b++) {
    float tm = 9.0;
    vec3 n = d;
    for (int i = 0; i < LC_PLANES; i++) {
      vec4 pl = uLcP[i];
      float dn = dot(d, pl.xyz);
      if (dn > 1e-4) { float t = (pl.w - dot(p, pl.xyz)) / dn; if (t < tm) { tm = t; n = pl.xyz; } }
    }
    tm = max(tm, 0.0);
    if (b == 0) len0 = tm;
    p += d * tm;
    thr *= exp(-sig * tm);
    vec3 o = refract(d, -n, ior);
    if (dot(o, o) > 1e-4) {
      // (part leaves: Schlick's Fresnel at the angle outside; with dispersion each colour bends its own way)
      float F = f0 + (1.0 - f0) * pow4(1.0 - saturate(dot(o, n))) * (1.0 - saturate(dot(o, n)));
      vec3 L = lcOutLight(o, toW);
      if (hs > 0.0) { L.r = lcLeave(d, n, ior - hs, toW).r; L.b = lcLeave(d, n, ior + hs, toW).b; }
      acc += thr * (1.0 - F) * L;
      thr *= F;
    }
    d = reflect(d, n);
  }
  return acc + thr * 0.5 * lcDark(lcEnv(normalize(toW * d), 0.6));
}
float lcSilk(vec3 p, vec3 d, float len, vec3 ax, float px) {
  vec3 u = normalize(cross(ax, vec3(1.0, 0.0, 0.0))), w = cross(ax, u);
  float s = 0.0, hw = max(0.002, px * 0.8), dim = 0.002 / hw;
  for (int j = 0; j < 2; j++) {
    vec3 q = p + d * len * (0.2 + 0.35 * float(j));
    vec2 b = vec2(dot(q, u), dot(q, w));
    for (int i = 0; i < 3; i++) {
      float a = float(i) * 1.0472 + 0.3 + float(j) * 0.5;
      vec2 r = vec2(dot(b, vec2(cos(a), sin(a))), dot(b, vec2(-sin(a), cos(a)))) * vec2(7.0, 28.0);
      vec2 c = floor(r);
      float h = hash31(vec3(c, float(i + 3 * j)));
      float x = fract(r.x), len2 = 0.15 + 0.35 * fract(h * 7.3), x0 = fract(h * 3.1) * (1.0 - len2);
      float on = step(fract(h * 13.7), 0.12) * step(x0, x) * step(x, x0 + len2);
      s += on * (1.0 - smoothstep(hw * 0.5, hw, abs(fract(r.y) - 0.5) / 28.0)) * dim;
    }
  }
  return min(s, 1.0);
}
// (what a cut stone holds inside, seen along the first run from p going d over len, at two depths so it lies under
// the table and slides as the stone turns. Feathers: small flat fractures, each a ragged disc in a cell of its own
// lattice turned its own way; the ray meets its plane exactly (as lcPlane), and the thin air gap mirrors the room,
// so a feather is near invisible until it catches a panel or a lamp, then flashes (Hughes 2017 and Gübelin &
// Koivula, "Photoatlas of Inclusions in Gemstones", 1986, on feathers). Veils (an emerald's jardin): fine wisps of
// fluid and fracture, drawn as thin ridges of noise, faint and only partly there, scattering a little.
// Returns (veil scatter, feather mirror weight); n is the feathers' mean normal for the mirror. 2 hash31, 3 vnoise3 a
// depth at most.)
vec2 lcJardin(vec3 p, vec3 d, float len, float s, float fe, float ve, out vec3 n) {
  vec2 r = vec2(0.0);
  n = vec3(0.0, 1.0, 0.0);
  for (int j = 0; j < 2; j++) {
    float fj = float(j);
    vec3 q = p + d * len * (0.25 + 0.4 * fj);
    if (fe > 0.0) {
      vec3 c = floor(q * s * 1.6 + fj * 0.37);
      float h = hash31(c + 11.0 * fj);
      if (fract(h * 5.7) < 0.35 * fe + 0.1) {
        vec3 ce = (c + 0.5 + 0.3 * (fract(h * vec3(13.1, 27.3, 41.9)) - 0.5) - fj * 0.37) / (s * 1.6);
        vec3 nf = normalize(fract(h * vec3(71.3, 17.9, 53.1)) - 0.5);
        float dn = dot(d, nf), t = dot(ce - p, nf) / (abs(dn) < 1e-3 ? 1e-3 : dn);
        vec3 x = p + d * t;
        float rad = (0.18 + 0.14 * fract(h * 3.3)) / s * (0.7 + 0.6 * vnoise3(x * s * 9.0));
        float on = step(0.0, t) * step(t, len) * (1.0 - smoothstep(rad * 0.8, rad, length(x - ce)));
        if (on > r.y) { r.y = on; n = nf; }
      }
    }
    if (ve > 0.0) {
      float w = abs(vnoise3(q * s * vec3(2.0, 5.0, 2.0) + fj * 13.0) - 0.5);
      r.x += ve * 0.5 * (1.0 - smoothstep(0.0, 0.07, w)) * smoothstep(0.5, 0.75, vnoise3(q * s * 0.9 + 7.0 + fj * 5.0));
    }
  }
  return min(r, vec2(1.0));
}
`;
