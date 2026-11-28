// Cracks that are not a honeycomb: uneven cells with straight walls, and a crack net laid down in generations. Shared
// by the kinds that split, wrinkle or fuse (terrain's mud, hide's wrinkles, confection's toffee and marzipan, bakery's
// rind and polymer's beads); each includes it only under its own kind's define, so no other shader changes. Needs
// NOISE3 (hash31, vnoise3) first.
// Where it comes from:
//  - Uneven cells: a power diagram (Aurenhammer, "Power diagrams: properties, algorithms and applications", SIAM J.
//    Comput. 1987), each site of a jittered lattice (Worley, "A Cellular Texture Basis Function", SIGGRAPH 1996)
//    given its own weight, so the cells differ in size while their walls stay straight. The distance to a wall is
//    the distance to the line where two sites' power distances are equal, so it is exact, not F2 - F1.
//  - Generations: a drying layer cracks first in long straight cracks that run until they meet another, then each
//    plate they leave splits again, and again, each time in narrower cracks that start and stop on the older ones
//    and meet them nearly square: T-junctions, plates of uneven size (Bohn, Pauchard & Couder, "Hierarchical crack
//    pattern as formed by successive domain divisions", Phys. Rev. E 71, 2005; Goehring, "Evolving fracture patterns:
//    columnar joints, mud cracks and polygonal terrain", Phil. Trans. R. Soc. A 371, 2013). So the second
//    generation is drawn inside each first-generation plate in its own frame (turned and shifted by the plate's id):
//    its cracks stop at the plate's rim instead of crossing it. It is laid as columns split across at staggered
//    places, so its cracks meet each other in T-junctions and close to a right angle. Only part of it opens.
// Written for this project from the sources cited; no third-party shader code.

/** ckCell (uneven straight-walled cells) and ckNet (a crack net in two or three generations). */
export const CRACK = /* glsl */ `
// Power-diagram cells over q: j the sites' jitter (0 a square lattice, 1 anywhere in their square), wt their weights'
// spread (0 even, up to about 0.3), s a seed. Returns the distance to the nearest wall and to the next nearest, the
// cell's id and the id of the cell across the nearest wall; o the offset from q to the cell's site, n2 the id of the
// cell across the next nearest wall.
vec4 ckCell(vec2 q, float j, float wt, float s, out vec2 o, out float n2) {
  vec2 b = floor(q), f = q - b;
  vec3 r[9];
  float d1 = 1e9;
  int n = 0;
  vec3 a = vec3(0.0);
  for (int k = 0; k < 9; k++) {
    vec2 g = vec2(float(k % 3) - 1.0, float(k / 3) - 1.0);
    float h = hash31(vec3(b + g, s));
    vec2 x = g + 0.5 + j * (vec2(h, fract(h * 37.13)) - 0.5) - f;
    float w = wt * fract(h * 71.71);
    r[k] = vec3(x, w);
    float d = dot(x, x) - w;
    if (d < d1) { d1 = d; n = k; a = r[k]; }
  }
  // (each wall: where the two power distances are equal; its distance from q is their difference over twice the
  // sites' separation)
  // (the nearest site kept as it was found, not read back by a computed index, which some GPUs spill to memory)
  float w1 = 9.0, w2 = 9.0;
  int m1 = n, m2 = n;
  for (int k = 0; k < 9; k++) {
    if (k == n) continue;
    vec3 c = r[k];
    vec2 e = c.xy - a.xy;
    float d = (dot(c.xy, c.xy) - c.z - dot(a.xy, a.xy) + a.z) * 0.5 * inversesqrt(dot(e, e));
    if (d < w1) { w2 = w1; m2 = m1; w1 = d; m1 = k; } else if (d < w2) { w2 = d; m2 = k; }
  }
  o = a.xy;
  vec2 gn = vec2(float(n % 3) - 1.0, float(n / 3) - 1.0), g1 = vec2(float(m1 % 3) - 1.0, float(m1 / 3) - 1.0), g2 = vec2(float(m2 % 3) - 1.0, float(m2 / 3) - 1.0);
  n2 = hash31(vec3(b + g2, s + 1.7));
  return vec4(w1, w2, hash31(vec3(b + gn, s + 1.7)), hash31(vec3(b + g1, s + 1.7)));
}
// A crack net over q (cells per unit 1): x the distance to the nearest first-generation crack, y to the nearest
// second-generation one (r of them per first-generation plate side), both in q's units; z the plate's id; w how open
// the second generation is here, 0 to 1, for a share sh2 of it: a smooth field rather than a choice per wall, so a
// later crack starts and stops along its length and nothing jumps where a closed wall would have been. The domain is
// warped first so no crack is ruler-straight for long.
vec4 ckNet(vec2 q, float r, float sh2) {
  // (one octave of warp, and a ragged one from a single noise along a fixed slant: cheaper than two pairs)
  float rg = vnoise3(vec3(q * 6.0, 2.0)) - 0.5;
  q += 0.22 * vec2(vnoise3(vec3(q * 0.7, 1.0)), vnoise3(vec3(q * 0.7, 5.0))) + 0.05 * vec2(rg, -rg);
  vec2 o;
  float n2;
  vec4 A = ckCell(q, 0.95, 0.28, 7.7, o, n2);
  // (the plate's own frame: turned and shifted by its id, so its sub-cracks end at its rim)
  float an = 6.2832 * A.z;
  vec2 cs = vec2(cos(an), sin(an));
  vec2 q2 = r * vec2(dot(q, cs), dot(q, vec2(-cs.y, cs.x))) + 31.0 * vec2(A.z, fract(A.z * 13.7));
  if (sh2 <= 0.0) return vec4(A.x, 9.0, A.z, 0.0);
  // (the later cracks: columns whose walls wander a little, each column split across at its own spacing and phase,
  // so the cross cracks of neighbouring columns do not line up and meet the column walls in T-junctions; cheaper
  // than a second cell search, and square by construction)
  q2 += vec2(0.12, -0.08) * rg;
  float cx = floor(q2.x);
  float x0 = cx + 0.3 * (hash31(vec3(cx, 1.0, 3.3)) - 0.5), x1 = cx + 1.0 + 0.3 * (hash31(vec3(cx + 1.0, 1.0, 3.3)) - 0.5);
  float col = q2.x < x0 ? cx - 1.0 : (q2.x > x1 ? cx + 1.0 : cx);
  float dx = min(abs(q2.x - x0), abs(q2.x - x1));
  float hc = hash31(vec3(col, 2.0, 3.3)), sp = 0.75 + 0.6 * hc;
  float ry = q2.y / sp + fract(hc * 17.3);
  float dy = (0.5 - abs(fract(ry) - 0.5)) * sp;
  float op = smoothstep(0.75 - 0.6 * sh2, 0.87 - 0.6 * sh2, vnoise3(vec3(q2 * 0.6, 9.0)));
  return vec4(A.x, min(dx, dy) / r, A.z, op);
}
`;
