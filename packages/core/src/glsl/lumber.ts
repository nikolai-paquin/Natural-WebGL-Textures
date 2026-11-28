// Sawn and weathered wood: a plain board of any species with its figure (curl, bird's-eye, wild swirl, zebra stripe,
// ribbon), a cross-cut end grain, driftwood, barn boards, spalted wood, herringbone parquet, split shingles and
// oriented strand board. Worked out in the object's own coordinates (LIVING, NOISE3 and the depth layer's DEPTH_PARS
// first), the grain in g = (along, across, depth), along the direction; their relief drawn by the shared depth layer.
// Uniforms (living/material.ts, packed by lumber/params.ts): uLvA (features per unit, variation, pores, rays), uLvB
// (the kind's four fields), uLvC (roughness, translucency, rings per unit, the plank's ribbon), uLvD (direction as cos,
// sin; the plank's knots, its disorder); colours uLvK0 (the body: early wood, or the weathered face) to uLvK3 (the deep colour).
// One define names the kind: LB_PLANK, LB_END, LB_DRIFT, LB_BARN, LB_SPALT, LB_PARQUET, LB_SHINGLE, LB_OSB.
//
// Where the looks come from:
//  - Growth rings: Peachey, "Solid Texturing of Complex Surfaces" (SIGGRAPH 1985) and Perlin, "An Image Synthesizer"
//    (SIGGRAPH 1985): the distance from the tree's axis, perturbed by noise, modulo the ring width. The axis lies
//    behind the board and leans along it, so a flat-sawn face cuts the rings in long arches ("cathedrals"); moved far
//    to one side it cuts them square, in straight stripes, as a quartersawn face does. Each year starts pale (early
//    wood) and ends in a band of late wood cut off sharply at the next year; ring widths wander year to year (Hoadley,
//    "Understanding Wood", 2000, ch. 1 and 2, for this and for pores, rays and figure below).
//  - Pores: the vessels cut lengthwise, fine dark streaks along the grain, larger in the early wood of ring-porous
//    woods (oak, ash, teak) and even through the year in diffuse-porous ones (maple, birch). Rays: thin ribbons
//    running out from the pith, on a flat-sawn face short paler flecks along the grain.
//  - Figure (Hoadley ch. 5; Beals & Davis, "Figure in Wood", Forest Products Lab. 1977): curl or fiddleback is the
//    fibres waving in and out of the face, so bands across the grain take the light in turn (a tilt of the fine relief
//    here, so it moves with the light); bird's-eye is the rings dimpled round many small points; interlocked grain
//    (mahogany, sapele) leans the fibres one way then the other in bands along the board, a ribbon stripe that changes
//    with the view (the highlight's direction tilted band by band); olive's wild figure is the rings pulled about by a
//    strong domain warp (Quilez's domain warping of value noise).
//  - End grain: the rings round the pith, never quite circles; rays as fine lines out from it; radial drying checks,
//    V-shaped, widest at the outside, where the wood shrinks most across the rings (tangential shrinkage about twice
//    the radial: Forest Products Laboratory, "Wood Handbook", FPL-GTR-282, 2021, ch. 4 and 13); a saw's kerf marks.
//  - Weathering (Williams, "Weathering of Wood", in Rowell, "Handbook of Wood Chemistry and Wood Composites", 2005, ch.
//    7): light breaks down the lignin at the face, rain washes it out, and the wood turns silver-grey; the soft early
//    wood erodes faster than the late wood, so the grain stands raised, and fibres loosen into ridges. Driftwood is
//    this taken far, sand-blasted round, bored by shipworm and beetle galleries. Barn boards keep nail holes with rust
//    run down below them (iron staining, Wood Handbook ch. 16) and traces of old paint in the hollows.
//  - Spalting (Robinson, Richter & Laks, "Colonization of sugar maple by spalting fungi", Forest Products J. 2007): the
//    black zone lines are walls of melanin fungi build where two colonies meet, wandering lines round irregular
//    territories, here isolines of warped noise shown only where a second noise lets them run, so they end and
//    cross; the wood between bleached or stained pink-brown.
//  - Herringbone parquet: blocks five times as long as wide, laid in the staircase tiling of the plane by an L of two
//    blocks (lattice (1, 1) and (5, -5)), each block its own piece of oak, with gaps, lippage and the finish worn dull
//    along the paths people walk.
//  - Split shingles: courses laid from the eaves up, each course's butts overlapping the one below, the shingles of
//    random widths with keyways between, tapering from a thick butt, split along the grain so its ridges stand
//    (Cedar Shake & Shingle Bureau, "Design and Application Manual", 2017); weathered grey, moss by the butts.
//  - Oriented strand board: thin flakes about three times as long as wide laid in layers, mostly one way, pressed
//    flat in resin (APA, "OSB Performance by Design", 2016); each flake its own piece of wood, tone and grain.
// Written for this project from the sources cited; no third-party shader code.

import { LIVING } from './living';

/** Lv lvAt(p, px): the kind's shapes, kept for the colour; lvHeight. */
export const LUMBER_HEIGHT = /* glsl */ `${LIVING}
// (the kind's disorder, uLvD.w, only where its params ask for it (LV_DISORDER): elsewhere a constant 0, so the code
// it drives compiles away and the other materials draw as before, and as fast)
#ifdef LV_DISORDER
#define LV_DIS uLvD.w
#else
#define LV_DIS 0.0
#endif
// The grain at g = (along, across, depth), k rings per unit, seed per board, tilt how far the tree's axis leans
// along it: the late wood (0..1), pores, rays, the year, figure and ribbon, set in these.
float lbLw, lbLwS, lbPore, lbRay, lbYear, lbFig, lbRib, lbEye;
#ifdef LB_SWIRL
float lbT;
#endif
float lbLine(float d, float w, float f) { return (1.0 - smoothstep(w, w + f + 1e-5, abs(d))) * min(1.0, w / max(f * 0.5, 1e-5)); }
void lbGrain(vec3 g, float k, float px, float seed, float tilt) {
  float sw = 0.0, st = 0.0;
#ifdef LB_PLANK
  sw = uLvB.z; st = uLvB.w;
#endif
  vec2 pith = vec2(mix(0.3 * (fract(seed * 7.3) - 0.5), -9.0, st), mix(-0.75, -0.4, st) + tilt * g.x + 0.05 * sin(g.x * 2.1 + seed * 6.0));
#ifdef LV_DISORDER
  // (disorder, uLvD.w: a real log is no straight cone. Its pith wanders across the board and in and out of it along
  // the length, so the cathedrals stand off centre and their apexes crowd in one place and open out in another;
  // Hoadley 2000, ch. 2, on sweep and crook, and on the flat-sawn figure as the plane cutting the rings' stack)
  float dis = LV_DIS;
  pith += dis * vec2(0.24 * lvWave(g.x * 0.18 + seed * 5.0) + 0.1 * lvWave(g.x * 0.431 + 0.3),
                                     0.1 * lvWave(g.x * 0.302 + seed * 3.0));
#endif
  // (the rings pulled about at two sizes: the tree's own wander, and smaller swirls round the figure)
  vec3 wq = g * vec3(0.35 + 1.1 * st, 1.3, 1.3) + seed * 13.0;
  float wf = 1.0 + 2.5 * sw;
  vec2 w = g.yz + (0.12 + 0.2 * sw) * (vec2(vnoise3(wq * wf), vnoise3(wq * wf + 7.3)) - 0.5);
  if (sw > 0.0) w += 0.06 * sw * (vec2(vnoise3(wq * wf * 3.1 + 2.0), vnoise3(wq * wf * 3.1 + 5.0)) - 0.5);
  float r = length(w - pith);
  lbEye = 0.0; lbFig = 0.0; lbRib = 0.0;
#ifdef LB_PLANK
#ifdef LV_DISORDER
  {
    // (eccentric rings: a leaning stem lays down wider rings on one side, reaction wood (Hoadley ch. 3), so each
    // arch is lopsided, broad on one flank and pinched on the other; the eccentricity r + e x is a conic about the
    // pith, and e drifts along the board)
    vec2 d = w - pith;
    r += dis * (0.22 + 0.12 * lvWave(g.x * 0.111 + seed * 9.0)) * d.x;
  }
#endif
#ifdef LB_KNOTS
  {
    // (knots: a branch's base, buried as the trunk grew round it; the rings flow round it in closed loops, drawn
    // out along the grain (Hoadley ch. 4). One possible knot a cell of 1.3 by 0.7 units, kept in its middle; the
    // rings' radius pulled in round it by a few rings, so they close round it, and its core dark)
    vec2 kq = g.xy * vec2(1.0 / 1.3, 1.0 / 0.7) + seed * 3.0, kc = floor(kq);
    float kh = hash21(kc + 3.7);
    vec2 ko = (kq - kc - 0.3 - 0.4 * vec2(fract(kh * 17.3), fract(kh * 41.9))) * vec2(1.3, 0.7) * vec2(0.42, 1.0);
    float kd2 = dot(ko, ko), ks = 0.0016 + 0.0024 * fract(kh * 7.7), on = step(kh, 0.45 * uLvD.z);
    r -= on * (2.2 + 1.5 * fract(kh * 29.0)) / k * exp(-kd2 / ks);
    lbEye = on * (1.0 - smoothstep(0.25 * ks, 0.45 * ks, kd2));
  }
#endif
  if (uLvB.y > 0.0) {
    // (bird's-eye: one dimple a cell where the cell's number lets it, the rings pulled in round it)
    float ek = uLvA.x * 3.0;
    // (the nearest eye among four cells, each eye kept within the middle half of its cell)
    vec2 eq = g.xy * vec2(0.8, 1.0) * ek + 0.6 * vec2(sin(g.y * ek * 1.3 + 2.0 * sin(g.x * ek * 0.7)), sin(g.x * ek * 1.1 + 1.0));
    vec2 eb = floor(eq - 0.5), o = vec2(9.0);
    float ez = 0.0;
    for (int j = 0; j < 4; j++) {
      vec2 cc = eb + vec2(float(j & 1), float(j >> 1));
      float h = hash31(vec3(cc, 5.0));
      vec2 r = cc + 0.25 + 0.5 * vec2(h, fract(h * 13.7)) - eq;
      if (dot(r, r) < dot(o, o)) { o = r; ez = fract(h * 31.3); }
    }
    vec4 E = vec4(0.0, 0.0, ez, 0.0);
    float on = step(fract(E.z * 7.1), uLvB.y), d2 = dot(o, o) / (ek * ek);
    r -= on * 0.01 * exp(-d2 / 0.0004);
    float es = 0.3 + 0.9 * fract(E.z * 13.7);
    lbEye = on * smoothstep(0.35, 0.75, exp(-d2 / (0.00003 * es)) * (0.6 + 0.8 * vnoise3(vec3(g.xy * 400.0, E.z * 9.0)))) * (1.0 - smoothstep(0.004, 0.012, px));
  }
  // (curl: bands across the grain, wandering; ribbon: bands along it)
  float fk = uLvA.x;
  // (each only where the board has it: at 0 it would be 0 anyway, and its three noises are better spent elsewhere)
  if (uLvB.x > 0.0) lbFig = uLvB.x * sin(6.2832 * (g.x * fk * 1.8 + 0.7 * vnoise3(g * vec3(1.0, 4.0, 4.0) * fk * 0.3))) * (0.35 + 0.65 * vnoise3(g * vec3(0.6, 2.0, 2.0) + 21.0)) * (1.0 - smoothstep(0.2, 0.6, px * fk * 1.8));
  if (uLvC.w > 0.0) lbRib = uLvC.w * sin(6.2832 * (g.y * fk * 1.1 + 0.5 * vnoise3(g * vec3(0.25, 1.5, 1.5) * fk * 0.2 + 4.0)));
#endif
  float t = r * k;
  t += 1.6 * vnoise3(vec3(t * 0.17, seed * 5.0, 1.0)) + 0.12 * vnoise3(vec3(g.x * 2.0, g.y * 30.0, g.z * 30.0)) * (1.0 - smoothstep(0.2, 0.6, px * 30.0));
#ifdef LV_DISORDER
  // (wide and narrow years come in runs, as wet and dry spells do (Fritts, "Tree Rings and Climate", 1976, ch. 1):
  // the year count is warped by two waves at unrelated rates on top of the noise above, slopes summing under one so
  // the rings never fold back; and the late wood's strength wanders year to year, a faint year now and then)
  t += dis * (0.9 * lvWave(t * 0.059 + seed * 7.0) + 0.25 * lvWave(t * 0.18 + seed * 3.0));
#endif
  float ring = fract(t);
  lbYear = floor(t);
  float ls = 0.55 + 0.3 * hash31(vec3(lbYear, seed, 3.0)), tf = px * k * 1.5;
  float lw = smoothstep(ls - 0.25, ls, ring) * (0.35 + 0.65 * smoothstep(ls, ls + 0.04, ring)) * (1.0 - smoothstep(0.96, 1.0, ring));
  float yh = hash31(vec3(lbYear, seed, 8.0));
  lw *= 0.55 + 0.45 * yh;
#ifdef LV_DISORDER
  lw = min(lw * mix(1.0, 0.3 + 1.1 * fract(yh * 37.13), 0.7 * dis), 1.0);
#endif
  lbLw = mix(lw, 0.25, smoothstep(0.12, 0.45, tf));
  lbLwS = mix(smoothstep(ls - 0.35, ls + 0.05, ring) * (1.0 - smoothstep(0.8, 1.0, ring)), 0.3, smoothstep(0.1, 0.35, tf));
#ifdef LB_SWIRL
  // (olive is diffuse-porous with no sharp line between the years (Hoadley 2000, ch. 2): the late wood fades in and
  // out rather than ending in a hard edge, so the close rings read as a soft grain, not as drawn lines)
  lbLw = mix(lbLw, lbLwS * (0.55 + 0.45 * yh), 0.6);
  lbT = t;
#endif
  // (pores: short fine streaks along the grain, larger in the early wood)
  float pf = 120.0, keep = 1.0 - smoothstep(0.3, 0.8, px * pf);
  float pn = vnoise3(vec3(g.x * 14.0, g.y * pf, g.z * pf) + seed);
  lbPore = mix(0.1, smoothstep(0.6, 0.75, pn), keep) * uLvA.z * (1.0 - 0.6 * lbLw);
  lbRay = 0.0;
  if (uLvA.w > 0.0) lbRay = smoothstep(0.76, 0.9, vnoise3(vec3(g.x * 9.0, g.y * 140.0, g.z * 140.0) + 3.0 + seed)) * uLvA.w * (1.0 - smoothstep(0.3, 0.8, px * 140.0));
}
vec3 lbG(vec3 p) { return vec3(lvTurn(p.xy), p.z); }
Lv lvAt(vec3 p, float px) {
  if (vec4(p, px) == lvKey) return lvLast;
  lvKey = vec4(p, px);
  Lv c = lvNew();
  float k = uLvA.x, var = uLvA.y, rk = uLvC.z;
  vec3 g = lbG(p);
#if defined(LB_SPALT) || defined(LB_OSB)
  float lump = 0.0;
#else
  float lump = dpLumps(p, px) - 0.5;
#endif
#if defined(LB_PLANK)
  lbGrain(g, rk, px, 0.37, 0.22);
  c.a = lbLw; c.b = lbPore; c.c = lbRay; c.id = lbYear; c.e = vec3(lbFig, lbRib, lbEye);
  c.h = vec2(0.5 + 0.2 * lump, 0.5 + 0.12 * (lbLwS - 0.3) - 0.3 * lbPore + 0.18 * lbFig + 0.05 * lbRib - 0.4 * lbEye);
#ifdef LB_SWIRL
  // (the year count kept whole, not floored, so the colour can lay olive's smoky streaks along the rings' contours)
  c.id = lbT;
#endif
#elif defined(LB_END)
  // (the face across the trunk: rings round an off-centre pith, rays out from it, radial checks, kerf marks)
  vec2 pl = lvPlane(p), d = pl - vec2(0.2, -0.35);
  float th = atan(d.y, d.x), r0 = length(d);
  float r = r0 * (1.0 + 0.07 * sin(2.0 * th + 1.0) + 0.05 * (vnoise3(vec3(cos(th), sin(th), 0.0) * 2.0 + 3.0) - 0.5)) + 0.015 * (vnoise3(p * 6.0) - 0.5);
  float t = r * rk + 1.4 * vnoise3(vec3(r * rk * 0.17, 1.0, 2.0)) + 0.25 * vnoise3(vec3(cos(th) * 3.0, sin(th) * 3.0, r * 4.0));
  float ring = fract(t), yr = floor(t), ls = 0.45 + 0.3 * hash31(vec3(yr, 2.0, 3.0));
  float lw = smoothstep(ls, ls + 0.3, ring) * (1.0 - smoothstep(0.92, 1.0, ring));
  lw = mix(lw, 0.3, smoothstep(0.12, 0.45, px * rk * 1.5));
  // (rays: fine lines at even angles, so further apart outward; faded where finer than the pixel)
  float rf = 160.0, ray = vnoise3(vec3(th * rf / 6.2832 * 6.0, r * 2.5, 5.0));
  ray = smoothstep(0.72, 0.86, ray) * uLvA.w * (1.0 - smoothstep(0.3, 0.9, px * rf / max(r0, 0.05)));
  // (radial checks: six wandering lines from the outside toward the pith, opening outward)
  float chk = 0.0;
  for (int i = 0; i < 6; i++) {
    float fi = float(i), h = hash31(vec3(fi, 4.0, 1.0));
    if (h > uLvB.x * 1.2) continue;
    float a = 6.2832 * fract(fi * 0.618 + 0.3 * h) + 0.3 * (vnoise3(vec3(r * 3.0, fi, 1.0)) - 0.5) / max(r0, 0.2);
    float da = abs(mod(th - a + 3.1416, 6.2832) - 3.1416) * r0;
    float start = 0.25 + 0.4 * fract(h * 7.0);
    float wd = 0.04 * uLvB.x * smoothstep(start, start + 0.8, r0) * (0.4 + fract(h * 13.0)) * (0.7 + 0.6 * vnoise3(vec3(r0 * 9.0, fi, 3.0)));
    chk = max(chk, (1.0 - smoothstep(0.0, wd + 0.003 + px, da)) * smoothstep(0.0, 0.002, wd));
  }
  // (the saw's kerf marks: shallow arcs one way across; the pith a soft dark spot)
  float saw = sin(dot(pl, vec2(0.8, 0.6)) * 70.0 + 6.0 * vnoise3(p * 2.0)) * (0.3 + 0.7 * vnoise3(p * 4.0 + 8.0)) * (1.0 - smoothstep(0.2, 0.6, px * 12.0));
  float pith = 1.0 - smoothstep(0.01, 0.03, r0);
  c.a = lw; c.b = ray; c.c = chk; c.id = yr; c.e = vec3(r0, pith, saw);
  c.h = vec2(0.5 + 0.15 * lump - 0.75 * chk, 0.5 + 0.12 * (lw - 0.3) + 0.1 * ray + 0.12 * uLvB.y * saw - 0.3 * pith);
#elif defined(LB_DRIFT)
  // (driftwood: the grain eroded deep, fibres loose in ridges, broad soft channels along it; holes bored round and
  // long)
  lbGrain(g, rk, px, 1.7, 0.3);
  float er = uLvB.x, fk = 40.0, fkeep = 1.0 - smoothstep(0.3, 0.8, px * fk);
  float fib = vnoise3(vec3(g.x * 1.5, g.y * fk, g.z * fk));
  float ch = vnoise3(vec3(g.x * 0.7, g.y * 6.0, g.z * 6.0));
  // (the nearest hole among four cells, each kept within the middle half of its cell)
  vec2 hq = vec2(g.x * 0.5, g.y) * k + 3.0, hb = floor(hq - 0.5), o = vec2(9.0);
  vec4 W = vec4(0.0);
  for (int j = 0; j < 4; j++) {
    vec2 cc = hb + vec2(float(j & 1), float(j >> 1));
    float h = hash31(vec3(cc, 6.0));
    vec2 r = cc + 0.25 + 0.5 * vec2(h, fract(h * 13.7)) - hq;
    if (dot(r, r) < dot(o, o)) { o = r; W.z = fract(h * 31.3); }
  }
  float on = step(fract(W.z * 5.3), uLvB.y), sh = fract(W.z * 3.7) < 0.4 ? 0.3 : 1.0;
  float rad = 0.07 + 0.12 * fract(W.z * 9.1);
  float hole = on * (1.0 - smoothstep(rad * 0.75, rad, length(o * vec2(sh, 1.0))));
  c.a = lbLw; c.b = fib * fkeep + 0.5 * (1.0 - fkeep); c.c = hole; c.id = ch; c.e = vec3(lbYear, lbPore, 0.0);
  c.h = vec2(0.5 + 0.25 * lump + 0.45 * er * (ch - 0.5) - 0.6 * hole, 0.5 + er * (0.5 * (lbLwS - 0.35) + 0.3 * (c.b - 0.5)) - 0.3 * hole);
#elif defined(LB_BARN)
  // (boards side by side, each its own tree; gaps; two rows of nails where the battens run behind, rust run down
  // from each; raised grain)
  float bx = g.y * k + 0.5, bi = floor(bx), fx = fract(bx), sd = hash31(vec3(bi, 7.0, 1.0));
  float ed = min(fx, 1.0 - fx) / k;
  lbGrain(vec3(g.x + sd * 5.0, (fx - 0.5) / k + 0.3 * (sd - 0.5), g.z), rk, px, sd, 0.2);
  float gw = 0.003 + 0.012 * uLvB.z * (0.4 + fract(sd * 9.0));
  float gap = 1.0 - smoothstep(gw, gw + 0.003 + px, ed);
  float round_ = smoothstep(0.0, 0.03, ed);
  float nail = 0.0, holeN = 0.0, rust = 0.0;
  for (int i = 0; i < 4; i++) {
    float fi = float(i), hn = hash31(vec3(bi, fi, 3.0));
    float yN = (i < 2 ? -0.62 : 0.56) + 0.04 * (fract(hn * 5.0) - 0.5);
    float xN = (mod(fi, 2.0) < 0.5 ? 0.25 : 0.75) + 0.08 * (fract(hn * 11.0) - 0.5);
    vec2 dn = vec2(g.x - yN, (fx - xN) / k);
    float there = step(fract(hn * 3.3), 0.9), keepN = step(fract(hn * 7.7), uLvB.x);
    float dd = length(dn);
    nail = max(nail, there * keepN * (1.0 - smoothstep(0.012, 0.016, dd)));
    holeN = max(holeN, there * (1.0 - keepN) * (1.0 - smoothstep(0.004, 0.007, dd)));
    // (the run below the nail: narrow, wavering, fading downward)
    if (abs(dn.y) > 0.12 || dn.x > 0.05 || dn.x < -0.7) continue;
    float dy = -dn.x, wx = dn.y + 0.01 * (vnoise3(vec3(dy * 12.0, hn * 9.0, 1.0)) - 0.5);
    float run = exp(-lsq(wx / (0.01 + 0.05 * max(dy, 0.0)))) * (dy > 0.0 ? exp(-dy / (0.12 + 0.25 * fract(hn * 17.0))) : exp(-lsq(dy / 0.02)));
    rust = max(rust, there * run * (0.4 + 0.6 * keepN) * uLvB.x);
  }
  c.a = lbLw; c.b = gap; c.c = nail; c.id = sd; c.e = vec3(holeN, rust, round_);
  c.h = vec2(0.5 + 0.2 * lump - 0.04 * lsq((fx - 0.5) * 2.0) - 0.55 * gap - 0.2 * (1.0 - round_) + 0.12 * nail - 0.4 * holeN,
             0.5 + (0.12 + 0.35 * uWearE.x) * (lbLwS - 0.35) - 0.15 * lbPore + 0.08 * (vnoise3(vec3(g.x * 2.0, g.y * 50.0, g.z * 50.0)) - 0.5));
#elif defined(LB_SPALT)
  // (pale wood with black zone lines wandering through it round the fungi's territories, stained and bleached
  // between)
  lbGrain(g, rk, px, 2.3, 0.2);
  // (the territories: cells warped at two sizes; a zone line where two meet, kept on some boundaries only, so lines
  // end; its width wanders)
  vec3 zq = p * k;
  zq += 1.3 * vec3(vnoise3(zq * 0.5), vnoise3(zq * 0.5 + 5.0), 0.0);
  zq += 0.3 * sin(zq.yxz * 2.3 + 1.0) + 0.1 * sin(zq.yxz * 7.0);
  vec4 Z = dpCell4(zq);
  float bd = (Z.y - Z.x) * 0.5 / k;
  float keepL = step(fract((Z.z + Z.w) * 17.31 + Z.z * Z.w * 5.0), 0.15 + 0.5 * uLvB.x);
  float w1 = 0.0011 + 0.0028 * lsq(0.5 + 0.5 * sin(zq.x * 2.1 + zq.y * 1.7 + 6.2832 * Z.z));
  float zl = lbLine(bd, w1, px) * keepL * uLvB.x;
  float zn = vnoise3(p * k * 0.8 + 21.0);
  float n1 = Z.z, n2 = zn;
  // (a few thicker black flecks and streaks along the grain)
  float fl = 0.0;
  float zone = smoothstep(0.5, 0.75, zn + 0.25 * (fract(Z.z * 7.0) - 0.5));
  c.a = lbLw; c.b = zl; c.c = zone; c.id = n1; c.e = vec3(fl, n2, lbPore);
  float punk = uLvB.z * smoothstep(0.62, 0.85, 1.0 - zn);
  c.h = vec2(0.5 + 0.12 * lump - 0.35 * punk, 0.5 + 0.06 * (lbLw - 0.3) - 0.04 * zl - 0.2 * lbPore);
#elif defined(LB_PARQUET)
  // (herringbone: the staircase of L-shaped pairs of blocks, 1 by 5, turned 45 degrees so the zigzag runs up)
  vec2 q = g.xy * k;
  q = vec2(q.x + q.y, q.y - q.x) * 0.70711;
  const float n = 5.0;
  float fi0 = (q.x * -n - q.y * n) / (-2.0 * n), fj0 = (q.y - q.x) / (-2.0 * n);
  vec2 I = floor(vec2(fi0, fj0));
  float along = 0.0, across = 0.0, vert = 0.0;
  vec2 bid = vec2(0.0);
  for (int t = 0; t < 8; t++) {
    vec2 ij = I + vec2(float(t / 2) - 3.0, float(t % 2));
    vec2 r = q - ij.x * vec2(1.0) - ij.y * vec2(n, -n);
    if (r.x >= 0.0 && r.x < n && r.y >= 0.0 && r.y < 1.0) { along = r.x; across = r.y; vert = 0.0; bid = ij; }
    else if (r.x >= 0.0 && r.x < 1.0 && r.y >= 1.0 && r.y < n + 1.0) { along = r.y - 1.0; across = r.x; vert = 1.0; bid = ij; }
  }
  float id = hash31(vec3(bid, vert + 3.0));
  float ed = min(min(along, n - along), min(across, 1.0 - across)) / k;
  lbGrain(vec3(along / k + id * 9.0, (across - 0.5) / k + 0.4 * (id - 0.5), g.z), rk, px, id, 0.15);
  float gw = 0.0012 + 0.004 * uLvB.x * fract(id * 5.3);
  float gap = 1.0 - smoothstep(gw, gw + 0.002 + px * 0.7, ed);
  float bev = smoothstep(0.0, 0.002 + 0.006 * uLvB.z, ed);
  c.a = lbLw; c.b = gap; c.c = vert; c.id = id; c.e = vec3(lbPore, lbRay, bev);
  c.h = vec2(0.5 + 0.1 * lump + 0.06 * (id - 0.5) - 0.5 * gap - 0.15 * (1.0 - bev), 0.5 + 0.08 * (lbLw - 0.3) - 0.3 * lbPore + 0.06 * lbRay);
#elif defined(LB_SHINGLE)
  // (courses from the eaves up, each shingle thick at its butt and thin where the next course covers it; random
  // widths with keyways between; split along the grain, cupped)
  float al = g.x * k, row = floor(al), fr = fract(al);
  float xs = g.y * k * 1.25 + row * 0.37 + 0.45 * vnoise3(vec3(g.y * k * 0.6, row, 1.0));
  float si = floor(xs), fx = fract(xs), id = hash31(vec3(row, si, 5.0));
  float ed = min(fx, 1.0 - fx) / (k * 1.25);
  float gw = 0.003 + 0.01 * uLvB.y * fract(id * 3.1);
  float key = 1.0 - smoothstep(gw, gw + 0.003 + px, ed);
  float ridge = vnoise3(vec3(g.x * 3.0, g.y * 70.0, id * 20.0)) * 0.6 + 0.4 * vnoise3(vec3(g.x * 8.0, g.y * 160.0, id * 20.0));
  ridge = mix(0.5, ridge, 1.0 - smoothstep(0.3, 0.8, px * 70.0));
  lbGrain(vec3(g.x, g.y + id * 3.0, g.z), rk, px, id, 0.1);
  float cup = uLvB.x * (lsq((fx - 0.5) * 2.0) - 0.4) * (0.5 + fract(id * 7.0));
  float split = step(fract(id * 11.0), 0.25) * (1.0 - smoothstep(0.003, 0.006 + px, abs(fx - 0.3 - 0.4 * fract(id * 13.0)) / (k * 1.25))) * smoothstep(0.6, 0.0, fr);
  c.a = lbLw; c.b = key; c.c = fr; c.id = id; c.e = vec3(ridge, split, row);
  c.h = vec2(0.3 + 0.45 * (1.0 - fr) + 0.05 * (id - 0.5) + 0.08 * cup + 0.08 * lump - 0.35 * key - 0.15 * split, 0.5 + 0.35 * (ridge - 0.5) + 0.12 * (lbLw - 0.3) - 0.2 * split);
#elif defined(LB_OSB)
  // (flakes in layers, mostly one way, each a rectangle with ragged ends; the highest wins)
  vec2 q = g.xy * k;
  float H = 0.1, best = -1.0, fid = 0.0, fal = 0.0, fac = 0.0, ftl = 0.0;
  for (int L = 0; L < 2; L++) {
    float fl = float(L);
    vec2 ql = q + fl * vec2(0.37, 0.61), b = floor(ql);
    for (int j = 0; j < 9; j++) {
      vec2 cc = b + vec2(float(j % 3) - 1.0, float(j / 3) - 1.0);
      float h0 = hash31(vec3(cc, fl + 2.0)), h1 = fract(h0 * 17.13), h2 = fract(h0 * 41.71), h3 = fract(h0 * 93.7);
      vec2 o = ql - (cc + 0.5 + 0.5 * (vec2(h1, h2) - 0.5));
      float a = 0.8 * (h3 - 0.5) * (0.5 + var);
      vec2 dd = vec2(cos(a), sin(a));
      float t = dot(o, dd), v = dot(o, vec2(-dd.y, dd.x));
      if (abs(t) > 1.35 || abs(v) > 0.6) continue;
      float Lh = 0.8 + 0.4 * h1 + 0.25 * (vnoise3(vec3(v * 6.0, h0 * 30.0, 1.0)) - 0.5);
      float Wh = (0.2 + 0.25 * h2) * (1.0 + 0.25 * (vnoise3(vec3(t * 3.0, h0 * 30.0, 4.0)) - 0.5));
      if (abs(t) > Lh || abs(v) > Wh) continue;
      float edge = min(Lh - abs(t), Wh - abs(v));
      float ht = 0.3 + 0.07 * fl + 0.05 * h3 + 0.03 * v / Wh * (fract(h0 * 5.0) - 0.5) + 0.03 * smoothstep(0.0, 0.12, edge);
      if (ht > H) { H = ht; best = fl; fid = h0; fal = t; fac = v / Wh; ftl = a; }
    }
  }
  float hasF = step(0.0, best);
  float fgrain = vnoise3(vec3(fal * 1.5, fac * 6.0, fid * 40.0)) * 0.6 + 0.4 * vnoise3(vec3(fal * 4.0, fac * 20.0, fid * 40.0));
  fgrain = mix(0.5, fgrain, 1.0 - smoothstep(0.3, 0.8, px * k * 20.0));
  c.a = fgrain; c.b = hasF; c.c = best; c.id = fid; c.e = vec3(ftl, fac, 0.0);
  c.h = vec2(mix(0.15, H, hasF) + 0.08 * lump, 0.5 + 0.15 * (fgrain - 0.5) * hasF);
#endif
  lvLast = c;
  return c;
}
vec2 lvHeight(vec3 p, float px) { return lvAt(p, px).h; }
`;

/** Solid lvColour(p, px, crevice, n, v): the colour, roughness and fibre direction at p. */
export const LUMBER_COLOUR = /* glsl */ `
Solid lvColour(vec3 p, float px, float crevice, vec3 n, vec3 v) {
  float k = uLvA.x, var = uLvA.y;
  Lv c = lvAt(p, px);
  Solid s = solidInit(uLvK0, uLvC.x);
  vec3 g = lbG(p);
  vec3 col = uLvK0;
  float rough = uLvC.x;
  vec3 along = vec3(uLvD.xy, 0.0);
#if defined(LB_PLANK)
  // (early to late wood; each year a shade apart; long streaks of the accent; pores and the eye dark; ray flecks
  // paler; the figure's bands in the colour too)
  float fib = mix(0.5, vnoise3(vec3(g.x * 3.0, g.y * 45.0, g.z * 45.0)), 1.0 - smoothstep(0.3, 0.8, px * 45.0));
#ifdef LB_SWIRL
  // (olive: the dark smoky streaks are heartwood stained by extractives laid down unevenly, a few years at a time
  // (Hoadley 2000, ch. 5, on pigment figure): bands along the rings' contours (the year count c.id), each a few years
  // wide, their width wandering along them, soft-edged (a Gaussian across, not a step), fading in and out along the
  // board, and with a fainter, wider haze round the darkest; each year a shade apart, so no band is one flat colour)
  float yr = floor(c.id);
  col = mix(uLvK0, uLvK1, c.a) * (0.9 + 0.2 * var * hash31(vec3(yr, 1.0, 9.0))) * (0.92 + 0.16 * fib);
  // (two sets: many narrow streaks a few years apart, and fewer broad ones)
  float wn = vnoise3(g * vec3(0.9, 5.0, 5.0) + 11.0), on = vnoise3(g * vec3(0.7, 2.2, 2.2) + 17.0);
  float sd = abs(fract(c.id * 0.27 + 0.8 * vnoise3(g * vec3(0.5, 3.0, 3.0) + 4.0)) - 0.5);
  float sb = abs(fract(c.id * 0.09 + 0.35 * on) - 0.5);
  float wv = 0.025 + 0.11 * wn;
  float smoke = smoothstep(0.3, 0.6, on) * exp(-lsq(sd / wv)) + 0.55 * smoothstep(0.45, 0.7, wn) * exp(-lsq(sb / (0.05 + 0.08 * on)));
  col = mix(col, uLvK2 * (0.75 + 0.5 * fib) * (0.85 + 0.3 * hash31(vec3(yr, 2.0, 5.0))), min(0.85 * var * smoke, 0.9));
#else
  col = mix(uLvK0, uLvK1, c.a) * (0.9 + 0.2 * var * hash31(vec3(c.id, 1.0, 9.0))) * (0.92 + 0.16 * fib);
  float slow = vnoise3(vec3(g.x * 0.4, g.y * 4.0, g.z * 4.0) + 9.0);
  col = mix(col, uLvK2, 0.65 * var * smoothstep(0.6, 0.85, slow));
#endif
  col = mix(col, uLvK3, 0.7 * c.b);
  col *= (1.0 + 0.3 * c.c) * (1.0 + 0.22 * c.e.x + 0.22 * c.e.y);
  col = mix(col, uLvK3, 0.6 * c.e.z);
  rough *= 1.0 - 0.25 * c.c;
  s.dir = normalize(along + vec3(0.0, 0.0, 0.4 * c.e.y));
  s.aniso = 0.5;
#elif defined(LB_END)
  // (darker heartwood inside, paler sapwood outside; late wood and rays; checks and pith dark; end grain soaks up
  // the light, rough)
  float heart = 1.0 - smoothstep(0.55, 0.65, c.e.x);
  col = mix(uLvK0, uLvK0 * 0.78 * vec3(1.05, 0.95, 0.9), heart);
  col = mix(col, uLvK1 * (0.9 + 0.2 * heart), c.a * 0.85) * (0.94 + 0.12 * var * hash31(vec3(c.id, 3.0, 1.0)));
  col *= 1.0 + 0.2 * c.b;
  col = mix(col, uLvK3, max(0.9 * c.c, 0.7 * c.e.y));
  rough = mix(uLvC.x, 1.0, 0.3 * c.c);
#elif defined(LB_DRIFT)
  // (silver-grey, bleached paler on the ridges, warmer and darker down in the grooves, a few stains; holes dark)
  float ridge = dpSat(0.5 + 0.12 * (c.a - 0.3) + 1.1 * (c.b - 0.5));
  col = mix(uLvK1, uLvK0 * (1.0 + 0.25 * uLvB.z), ridge);
  col *= 0.88 + 0.24 * c.id;
  col = mix(col, uLvK2, 0.5 * var * smoothstep(0.6, 0.85, vnoise3(p * 3.0 + 7.0)));
  col = mix(col, uLvK3, c.c);
  col *= 1.0 - 0.35 * crevice;
#elif defined(LB_BARN)
  // (silver-grey, browner where less weathered; old paint left in the hollows; nails dark, rust run below; gaps
  // black)
  float sd = c.id;
  col = mix(uLvK0, uLvK1, dpSat(0.7 * smoothstep(0.55, 0.85, vnoise3(p * 1.5 + sd * 9.0)) + 0.12 * (1.0 - c.a) - 0.05)) * (0.88 + 0.24 * sd * var);
  col *= 1.0 - 0.3 * c.a;
  float paint = uLvB.y * smoothstep(0.5, 0.7, vnoise3(p * 3.0 + 3.0) + 0.3 * crevice + 0.2 * (0.5 - c.a));
  col = mix(col, uLvK2 * (0.8 + 0.3 * vnoise3(p * 30.0)), paint);
  col = mix(col, vec3(0.32, 0.14, 0.06), 0.75 * dpSat(c.e.y));
  col = mix(col, vec3(0.07, 0.06, 0.055) * (1.0 + 0.6 * vnoise3(p * 80.0)), c.c);
  col = mix(col, uLvK3, max(c.b, c.e.x));
  rough = mix(uLvC.x, 0.45, 0.6 * c.c) - 0.1 * paint;
#elif defined(LB_SPALT)
  // (pale wood; stained pink-brown and bleached zones; black zone lines and flecks)
  col = mix(uLvK0, uLvK1, 0.6 * c.a);
  col = mix(col, uLvK2, 0.7 * uLvB.y * c.c);
  col = mix(col, uLvK0 * 1.08, 0.5 * uLvB.y * smoothstep(0.55, 0.7, c.e.y));
  col *= 0.94 + 0.12 * var * vnoise3(p * 4.0);
  col = mix(col, uLvK3, max(0.92 * c.b, 0.7 * c.e.x));
  col = mix(col, uLvK3, 0.5 * c.e.z);
  s.dir = along;
  s.aniso = 0.35;
#elif defined(LB_PARQUET)
  // (each block its own oak; grime in the gaps; the finish worn dull and pale in the paths)
  float id = c.id;
  col = mix(uLvK0, uLvK1, c.a) * (0.82 + 0.34 * var * id);
  col = mix(col, uLvK2, 0.4 * var * step(0.75, fract(id * 3.7)));
  col = mix(col, uLvK3, 0.6 * c.e.x);
  col *= 1.0 + 0.2 * c.e.y;
  col = mix(col * 0.6, col, c.e.z);
  float worn = uLvB.y * smoothstep(0.45, 0.8, vnoise3(p * 0.9) + 0.3 * vnoise3(p * 3.1));
  col = mix(col, col * 1.08 + 0.03, 0.5 * worn);
  col = mix(col, uLvK3 * 0.5, c.b);
  rough = uLvC.x + 0.35 * worn;
  // (the block's grain runs along it: one way for the H blocks, the other for the V, turned back by 45 degrees)
  vec2 bd = c.c > 0.5 ? vec2(-0.70711, 0.70711) : vec2(0.70711, 0.70711);
  s.dir = vec3(bd.x * uLvD.x - bd.y * uLvD.y, bd.x * uLvD.y + bd.y * uLvD.x, 0.0);
  s.aniso = 0.4;
#elif defined(LB_SHINGLE)
  // (weathered grey, each shingle its own; browner where fresher; moss tufts by the butts; keyways dark)
  float id = c.id;
  col = mix(uLvK0, uLvK1, dpSat(0.6 * fract(id * 5.7) * var + 0.3 * smoothstep(0.5, 0.8, vnoise3(p * 4.0 + id * 9.0))));
  col *= (0.75 + 0.35 * c.e.x) * (0.9 + 0.2 * fract(id * 2.3));
  float moss = uLvB.z * smoothstep(0.55, 0.8, vnoise3(p * 9.0) + 0.5 * (0.25 - c.c) + 0.2 * fract(id * 9.1)) * (1.0 - smoothstep(0.0, 0.5, c.c));
  col = mix(col, uLvK2 * (0.7 + 0.6 * vnoise3(p * 60.0)), moss);
  col *= 1.0 - 0.3 * (1.0 - c.c) * 0.4;
  col = mix(col, uLvK3, max(c.b, c.e.y));
  rough = mix(uLvC.x, 1.0, 0.5 * moss);
  s.dir = along;
  s.aniso = 0.3;
#elif defined(LB_OSB)
  // (each flake its own wood, straw to orange-brown; its grain; voids dark; resin darkening a few)
  float id = c.id;
  vec3 fc = mix(uLvK0, uLvK1, fract(id * 7.3) * var * 1.4);
  fc = mix(fc, uLvK2, 0.6 * step(1.0 - 0.5 * uLvB.x, fract(id * 3.1)));
  fc *= 0.8 + 0.4 * c.a;
  fc *= 0.9 + 0.08 * c.c;
  col = mix(uLvK3, fc, c.b);
  rough = uLvC.x - 0.15 * step(1.0 - 0.5 * uLvB.x, fract(id * 3.1));
  float ft = c.e.x;
  s.dir = vec3(cos(ft) * uLvD.x - sin(ft) * uLvD.y, cos(ft) * uLvD.y + sin(ft) * uLvD.x, 0.0);
  s.aniso = 0.25;
#endif
  s.color = col * (1.0 - 0.25 * crevice);
  s.rough = clamp(rough, 0.04, 1.0);
  return s;
}
`;
