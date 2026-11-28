// Living surfaces (leaf, petal, fruit skin; scales are glsl/scales.ts): their colour, relief and how much light passes through,
// worked out per pixel. Needs NOISE (hash21, vnoise, fbm) and NOISE3 (vnoise3, fbm3f, cell3) before it. Written for
// this project; no third-party shader code.
//
// Leaves and petals are read in their own UV space: u across the blade (0.5 the midrib), v from the base (0) to the
// tip (1). A negative v marks the attached part (a leaf's stalk, a flower's middle). Fruit is read from the object's
// own position (a sphere of radius 1).
//
// ogCell(vec2 p) → (F1, F2, id): two-dimensional cellular noise after Worley, "A Cellular Texture Basis Function"
// (SIGGRAPH 1996), one jittered point per lattice square, nine squares searched (9 hashes x 3). F2 - F1 is small along
// the cell walls, so it draws a leaf's reticulate vein network; F1 alone gives a dome per cell.
//
// ogLeaf, ogPetal, ogFruit(vec2 uv, vec3 p, vec2 px, vec4 A, vec4 B, vec3 c0..c4) → Organic. px is the
// pixel's footprint in uv (x) and in p (y), so lines can widen and fade instead of breaking into dashes far away.
// A, B and the colours are laid out as organic.ts organicParams says. Organic.back is how much light the point lets
// through (0 to 1), in the colour Organic.tint; Organic.height is a bump in object units; bloom is
// finished off in organic/material.ts once the bent normal is known, as they change with the angle of view.
// Cost: leaf 2 ogCell, 1 fbm and 3 vnoise; petal 4 vnoise; fruit 1 cell3 and 1 fbm3f and 1 vnoise3. No texture lookups.
export const ORGANIC = /* glsl */ `
struct Organic { vec3 color; vec3 tint; float height; float rough; float back; float film; float silver; float bloom; float id; };
Organic ogInit(vec3 c) { Organic o; o.color = c; o.tint = c; o.height = 0.0; o.rough = 1.0; o.back = 0.0; o.film = 0.0; o.silver = 0.0; o.bloom = 0.0; o.id = 0.0; return o; }
vec3 ogCell(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float d1 = 9.0, d2 = 9.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = vec2(float(x), float(y)), k = i + c;
    vec2 o = c + 0.1 + 0.8 * vec2(hash21(k), hash21(k + 19.3)) - f;
    float d = dot(o, o);
    if (d < d1) { d2 = d1; d1 = d; id = hash21(k + 73.1); } else if (d < d2) d2 = d;
  }
  return vec3(sqrt(d1), sqrt(d2), id);
}
// (a line of half-width w at d = 0, widened by the footprint fw and dimmed to keep its average)
float ogLine(float d, float w, float fw) { return (1.0 - smoothstep(w, w + fw + 1e-4, abs(d))) * w / (w + fw * 0.5); }
// The studio leaf's half-width at t along it (base 0, tip 1): rounded at the base, pointed at the tip. specimens.ts
// builds the blade with the same curve, so u * w(v) is true distance from the midrib.
float ogLeafW(float t) { return 0.55 * pow(sin(3.14159 * pow(clamp(t, 0.0, 1.0), 0.7)), 0.8); }

Organic ogLeaf(vec2 uv, vec3 p, vec2 px, vec4 A, vec4 B, vec3 c0, vec3 c1, vec3 c2, vec3 c3, vec3 c4) {
  Organic o = ogInit(c0);
  float t = uv.y, s = uv.x * 2.0 - 1.0, w = ogLeafW(t), as = abs(s);
  vec2 q = vec2(s * w, t * 2.0);
  float ax = abs(q.x), fw = px.x * 2.0;
  // Midrib: wide at the base, thinning to the tip. Secondary veins: leave the midrib at a slant and curve up towards
  // the tip, staggered side to side, fading before the margin where real ones loop into each other. Finer veins:
  // the walls of two sizes of Worley cells, the larger (tertiary) bolder, the smaller (areoles) faint.
  float mid = ogLine(q.x, 0.028 * (1.0 - 0.7 * t) + 0.004, fw);
  float f = 4.2 * A.x;
  float ph = (q.y - 0.85 * ax - 0.45 * ax * ax + 0.1 * (vnoise(q * 5.0) - 0.5)) * f + (s > 0.0 ? 0.5 : 0.0);
  float sec = ogLine(fract(ph + 0.5) - 0.5, 0.085 * (1.0 - 0.6 * as), fw * f) * (1.0 - smoothstep(0.75, 0.97, as)) * step(0.04, t);
  vec3 ter = ogCell(q * 6.0 * A.x + 3.1), ret = ogCell(q * 17.0 * A.x);
  float net = max(0.4 * ogLine(ter.y - ter.x, 0.035, fw * 6.0 * A.x), 0.18 * ogLine(ret.y - ret.x, 0.05, fw * 17.0 * A.x));
  float vein = max(mid, A.y * max(sec, net));
  float major = max(mid, A.y * sec);
  // Colour: deeper along the middle, paler towards the margin and tip, mottled a little; veins paler again.
  float margin = max(as, smoothstep(0.8, 1.0, t));
  float n = fbm(q * 2.3 + 11.0);
  vec3 col = mix(c0, c1, smoothstep(0.25, 1.0, margin)) * (0.88 + 0.24 * n);
  // Autumn: the green goes first at the margins and in patches; red, orange and yellow there, with brown spots.
  float aut = A.w > 0.0 ? smoothstep(0.42, 0.62, 0.55 * margin + 0.55 * n + 0.5 * A.w - 0.38) : 0.0;
  vec3 warm = mix(c4, vec3(0.78, 0.4, 0.05), smoothstep(0.35, 0.75, vnoise(q * 3.0 + 5.0)));
  float spot = smoothstep(0.7, 0.8, vnoise(q * 11.0)) * aut;
  warm = mix(warm, vec3(0.32, 0.17, 0.07), max(spot, 0.6 * smoothstep(0.92, 1.0, margin)));
  col = mix(mix(col, vec3(0.5, 0.48, 0.08), smoothstep(0.0, 0.5, aut) * 0.5), warm, aut);
  o.color = mix(col, mix(c2, col, 0.25 * aut), 0.7 * vein);
  // Relief: veins raised, each areole a faint dome. Light through: blocked by the thicker veins, deeper where autumn.
  o.height = 0.004 * vein + 0.004 * major + 0.0008 * smoothstep(0.0, 0.5, ret.x) * (1.0 - vein);
  o.rough = 1.0 + 0.5 * vein;
  o.back = A.z * (1.0 - 0.85 * vein) * (0.85 + 0.3 * smoothstep(0.1, 0.5, ret.x));
  o.tint = mix(c3, o.color * 1.5, aut);
  if (uv.y < 0.0) { o.color = c2 * 0.85; o.height = 0.0; o.back = 0.3 * A.z; o.tint = c3; }
  return o;
}

Organic ogPetal(vec2 uv, vec3 p, vec2 px, vec4 A, vec4 B, vec3 c0, vec3 c1, vec3 c2, vec3 c3, vec3 c4) {
  Organic o = ogInit(c0);
  if (uv.y < 0.0) {
    // (the middle: a cushion of stamens, little bumps)
    float b = vnoise(p.xz * 70.0 + p.y * 20.0);
    o.color = c4 * (0.6 + 0.6 * b); o.height = 0.004 * b; o.rough = 1.3;
    return o;
  }
  float t = uv.y, s = uv.x * 2.0 - 1.0, fw = px.x * 2.0;
  float margin = max(abs(s), pow(t, 6.0));
  // Base to edge, with a slight watery mottling.
  vec3 col = mix(c0, c1, smoothstep(0.15, 0.95, t)) * (0.92 + 0.16 * vnoise(vec2(s * 4.0, t * 3.0)));
  // Fine veins: lines of constant u, which fan out from the narrow base as the petal widens, wandering a little.
  float f = 16.0 * A.x, v = s * f + 0.6 * vnoise(vec2(s * 6.0, t * 4.0));
  float vein = A.y * ogLine(fract(v + 0.5) - 0.5, 0.12, fw * f) * (1.0 - 0.6 * t);
  // Streaks: broken lines of colour running out from the throat, strongest near the base.
  float st = A.w * smoothstep(0.55, 0.8, vnoise(vec2(s * 9.0 * A.x, t * 1.8))) * (1.0 - smoothstep(0.35, 0.9, t)) * smoothstep(0.02, 0.12, t);
  float pic = B.x * smoothstep(0.86, 0.95, margin + 0.06 * (vnoise(vec2(s, t) * 18.0) - 0.5));
  col = mix(col, c2, max(st, pic));
  o.color = col * (1.0 - 0.25 * vein);
  o.height = 0.0015 * vein;
  o.back = A.z * (1.0 - 0.4 * vein) * (1.0 - 0.5 * max(st, pic));
  o.tint = c3;
  o.bloom = B.y;
  return o;
}

Organic ogFruit(vec2 uv, vec3 p, vec2 px, vec4 A, vec4 B, vec3 c0, vec3 c1, vec3 c2, vec3 c3, vec3 c4) {
  Organic o = ogInit(c0);
  o.tint = c3; o.back = A.z;
  vec3 near;
  if (B.z < 0.5) {
    // Citrus: the peel is pitted over its oil glands (a pit at each Worley point), faintly lumpy between.
    vec3 c = cell3(p * 26.0 * A.x, near);
    float pit = 1.0 - smoothstep(0.0, 0.42, c.x);
    o.height = 0.004 * A.y * (0.4 * fbm3f(p * 9.0, px.y) - pit);
    o.color = c0 * (1.0 - 0.3 * A.y * pit) * (0.94 + 0.12 * vnoise3(p * 3.0));
    o.rough = 1.0 + 0.6 * pit;
  } else if (B.z < 1.5) {
    // Apple: red blush over the ground colour on one side, broken into streaks that run stem to base.
    float side = 0.55 * fbm3f(p * 1.4, px.y) + 0.35 * (0.5 + 0.5 * normalize(p).x);
    float streak = vnoise3(p * vec3(11.0, 1.4, 11.0) * A.x) * (0.5 + vnoise3(p * 4.0 + 9.0));
    float blush = A.w * smoothstep(0.3, 0.6, side + 0.2 * A.w) * (0.55 + 0.6 * streak);
    vec3 c = cell3(p * 13.0 * A.x, near);
    float speck = A.y * 0.7 * (1.0 - smoothstep(0.03, 0.06 + px.y * 13.0, c.x)) * step(0.5, c.z);
    o.color = mix(mix(c0, c1, saturate(blush)), c4, speck);
    o.height = -0.001 * speck;
    o.tint = mix(c3, c1, saturate(blush) * 0.5);
  } else {
    // Plum: dark skin, slightly redder in patches, with a dusty wax bloom rubbed away in places.
    o.color = mix(c0, c1, 0.35 * smoothstep(0.4, 0.8, fbm3f(p * 1.8, px.y)));
    float wipe = fbm3f(p * 2.2 * A.x + 4.0, px.y);
    o.bloom = B.x * smoothstep(0.42, 0.6, wipe) * (0.75 + 0.5 * vnoise3(p * 30.0));
    vec3 c = cell3(p * 10.0 * A.x, near);
    float speck = A.y * 0.6 * (1.0 - smoothstep(0.03, 0.07 + px.y * 10.0, c.x)) * step(0.6, c.z);
    o.color = mix(o.color, c4, speck);
  }
  if (uv.y < 0.0) {
    // (the stalk: woody brown, or a green button on citrus)
    o.color = B.z < 0.5 ? vec3(0.22, 0.3, 0.08) : vec3(0.24, 0.16, 0.08);
    o.rough = 1.6; o.height = 0.0; o.bloom = 0.0; o.back = 0.0;
  }
  return o;
}
`;
