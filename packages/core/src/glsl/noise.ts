// Value noise and its layered form. Written for this project; no third-party shader code.

/** hash21(vec2) → 0..1, vnoise(vec2) → 0..1 smooth, fbm(vec2) → 0..1 in five octaves. */
export const NOISE = /* glsl */ `
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s / 0.96875;
}
`;

// Solid (3D) noise, after Perlin, "An Image Synthesizer" (SIGGRAPH 1985): a texture defined through space rather
// than on the surface, so any shape cut from it has no seams and needs no UVs. Value noise on the integer lattice,
// summed in octaves (fbm). fbm3f is the same sum with each octave faded to its mean once it is finer than about half
// a pixel (px = the pixel's footprint in p's units), the band-limiting Perlin and Norton & Rockwood ("Clamping",
// SIGGRAPH 1982) describe, so distant surfaces settle to an even tone instead of sparkling.
// cell3 is cellular noise after Worley, "A Cellular Texture Basis Function" (SIGGRAPH 1996): one jittered point per
// lattice cube, searched over the 27 neighbours; it returns the nearest distance F1, the second F2, and a random
// number for the nearest point's cell (its id). Written for this project.

/** hash31(vec3) → 0..1, vnoise3(vec3) → 0..1, fbm3f(vec3 p, float px) → 0..1 (five octaves, filtered), cell3(vec3 p, out vec3 near) → (F1, F2, id), near = the offset from p to the nearest point. */
export const NOISE3 = /* glsl */ `
// (hash31m: the hash of a point already taken mod 997; vnoise3 takes its corners' mod once per axis, not once per
// corner, the same numbers for a quarter of the work, since mod works on each axis alone)
float hash31m(vec3 p) {
  p = fract(p * vec3(0.1379, 0.2357, 0.1871));
  p += dot(p, p.zxy + 31.73);
  return fract((p.x + p.y) * p.z * 3.17);
}
float hash31(vec3 p) { return hash31m(mod(p, 997.0)); }
float vnoise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  vec3 m0 = mod(i, 997.0), m1 = mod(i + 1.0, 997.0);
  float a = mix(hash31m(m0), hash31m(vec3(m1.x, m0.yz)), u.x), b = mix(hash31m(vec3(m0.x, m1.y, m0.z)), hash31m(vec3(m1.xy, m0.z)), u.x);
  float c = mix(hash31m(vec3(m0.xy, m1.z)), hash31m(vec3(m1.x, m0.y, m1.z)), u.x), d = mix(hash31m(vec3(m0.x, m1.yz)), hash31m(m1), u.x);
  return mix(mix(a, b, u.y), mix(c, d, u.y), u.z);
}
float fbm3f(vec3 p, float px) {
  float a = 0.5, s = 0.0, f = 1.0;
  for (int i = 0; i < 5; i++) {
    float keep = 1.0 - smoothstep(0.25, 0.6, f * px);
    s += a * mix(0.5, vnoise3(p), keep);
    p = p.yzx * 2.03 + vec3(17.1, 5.3, 11.7); f *= 2.03; a *= 0.5;
  }
  return s / 0.96875;
}
vec3 cell3(vec3 p, out vec3 near) {
  vec3 i = floor(p), f = fract(p);
  float d1 = 9.0, d2 = 9.0, id = 0.0; near = vec3(1.0);
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 c = vec3(float(x), float(y), float(z)), k = i + c;
    vec3 o = c + 0.1 + 0.8 * vec3(hash31(k), hash31(k + 19.3), hash31(k + 41.9)) - f;
    float d = dot(o, o);
    if (d < d1) { d2 = d1; d1 = d; id = hash31(k + 73.1); near = o; } else if (d < d2) d2 = d;
  }
  return vec3(sqrt(d1), sqrt(d2), id);
}
`;

// (the candle below is kept here, not in a file of its own, so the base entry downloads one chunk less: see the size budget)
// A small warm light held near a surface, as at the cursor: its strength at a point, falling off with distance.

/** candle(vec3 toLight, float reach) → 0..1, one over one plus the squared distance in units of reach. */
export const CANDLE = /* glsl */ `
float candle(vec3 toLight, float reach) {
  float d = length(toLight.xy) / reach;
  return 1.0 / (1.0 + d * d);
}
`;
