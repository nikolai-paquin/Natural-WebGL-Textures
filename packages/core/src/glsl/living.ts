// What the living kinds' GLSL shares (glsl/hide.ts, shell.ts, orchard.ts, foliage.ts; living/material.ts joins them):
// the struct a kind's shapes are kept in for its colour, the last evaluation kept (the colour asks for the shapes at
// the point the march just found), and small helpers. Needs NOISE3 and the depth layer's DEPTH_PARS first.
// Written for this project; no third-party shader code.

/** struct Lv, lvKey/lvLast (the last evaluation), lsq, lvRot, lvTurn (into the kind's direction, uLvD), lvPlane
 * (a point laid into a plane for marks that lie one way), lvWave (a cheap smooth wave), lvCell2 (2D Worley F1, F2, id, offset to the nearest). */
export const LIVING = /* glsl */ `
struct Lv { vec2 h; float id; float a; float b; float c; vec3 e; };
vec4 lvKey = vec4(1e9);
Lv lvLast;
float lsq(float x) { return x * x; }
vec2 lvRot(vec2 o, float a) { float c = cos(a), s = sin(a); return vec2(c * o.x + s * o.y, c * o.y - s * o.x); }
vec2 lvTurn(vec2 q) { return vec2(dot(q, uLvD.xy), dot(q, vec2(-uLvD.y, uLvD.x))); }
vec2 lvPlane(vec3 p) { return vec2(p.x + 0.7 * p.z, p.y - 0.45 * p.z); }
// (a smooth wave of period 1, -1 to 1, shaped like a cosine but made of a fract and a cubic, slope at most 6:
// cheaper than sin or a noise; for the kinds' disorder, where a few at unrelated rates never line up)
float lvWave(float x) { float f = abs(fract(x) * 2.0 - 1.0); return f * f * (6.0 - 4.0 * f) - 1.0; }
// (two-dimensional Worley cells, Worley, "A Cellular Texture Basis Function", SIGGRAPH 1996: one jittered point per
// square, nine searched; F1, F2, the nearest one's id, and the offset from p to it in o)
vec4 lvCell2(vec2 p, out vec2 o) {
  vec2 i = floor(p), f = fract(p);
  float d1 = 9.0, d2 = 9.0, id = 0.0;
  o = vec2(0.0);
  for (int k = 0; k < 9; k++) {
    vec2 c = vec2(float(k % 3 - 1), float(k / 3 - 1)), q = i + c;
    vec2 r = c + 0.15 + 0.7 * vec2(hash31(vec3(q, 3.1)), hash31(vec3(q, 7.7))) - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = hash31(vec3(q, 11.3)); o = r; } else if (d < d2) d2 = d;
  }
  return vec4(sqrt(d1), sqrt(d2), id, 0.0);
}
// (the same, cheaper: each point jittered only within the middle half of its square, so the nearest is always among
// the four squares round p and only those are searched, as the depth layer's dpCell4 does in three dimensions; the
// points sit more evenly, so it suits a second, finer set of features rather than the main one)
vec4 lvCell4(vec2 p, out vec2 o) {
  vec2 b = floor(p - 0.5), f = p - b;
  float d1 = 9.0, d2 = 9.0, id = 0.0;
  o = vec2(0.0);
  for (int k = 0; k < 4; k++) {
    vec2 c = vec2(float(k & 1), float(k >> 1)), q = b + c;
    vec2 r = c + 0.25 + 0.5 * vec2(hash31(vec3(q, 3.1)), hash31(vec3(q, 7.7))) - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = hash31(vec3(q, 11.3)); o = r; } else if (d < d2) d2 = d;
  }
  return vec4(sqrt(d1), sqrt(d2), id, 0.0);
}
Lv lvNew() { Lv c; c.h = vec2(0.5); c.id = 0.0; c.a = 0.0; c.b = 0.0; c.c = 0.0; c.e = vec3(0.0); return c; }
// For features bedded into a surface rather than laid on it (a wart, a clast, a barnacle, a pebble):
// lvSmax, the larger of two heights with a fillet k wide where they meet, so a feature's foot runs into the ground
// round it instead of standing on it in a step: the polynomial smooth minimum, max(a, b) + h^2 k / 4 with
// h = max(k - |a - b|, 0) / k (Quilez, "Smooth minimum", iquilezles.org 2013, written from its formula).
// lvLobe, about -1 to 1 round a feature at angle a: a few low harmonics with phases from its id, to make an outline
// irregular (a lobed, not a round, edge) for the price of three sines rather than a noise lookup.
float lvLobe(float a, float id) { return 0.5 * sin(2.0 * a + id * 44.0) + 0.3 * sin(3.0 * a + id * 53.0) + 0.2 * sin(5.0 * a + id * 91.0); }
float lvSmax(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / max(k, 1e-5); return max(a, b) + h * h * k * 0.25; }
// lvContact, 0 open to 1 enclosed: the dirt, damp and shadow round the foot of whatever rises near p, read from the
// baked relief (depth/bake.ts), not the height function: six taps on two rings (R and R/2) in the plane at p, each
// counting how far the relief there rises over p, as an angle (the horizon test of horizon-based ambient occlusion,
// Bavoil, Sainz & Dimitrov, "Image-Space Horizon-Based Ambient Occlusion", SIGGRAPH 2008 talk, cut to one sample per
// direction on a height field). 0 before the map is baked and on the low tier, which has no map.
float lvContact(vec3 p, vec3 n, float R) {
  if (uDepthV.w < 0.5) return 0.0;
  vec3 t = normalize(cross(n, abs(n.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), b = cross(n, t);
  vec4 m = dpBakeTap(p, 0.0);
  float h0 = (2.0 * m.r - 1.0) * uDepth.x + (2.0 * m.g - 1.0) * uDepth.y, o = 0.0;
  for (int i = 0; i < 6; i++) {
    float a = float(i) * 2.0944 + (i > 2 ? 1.0472 : 0.0), r = i > 2 ? 0.5 * R : R;
    m = dpBakeTap(p + (t * cos(a) + b * sin(a)) * r, 0.0);
    o += dpSat(((2.0 * m.r - 1.0) * uDepth.x + (2.0 * m.g - 1.0) * uDepth.y - h0) / r * 1.2);
  }
  return o / 6.0;
}
`;
