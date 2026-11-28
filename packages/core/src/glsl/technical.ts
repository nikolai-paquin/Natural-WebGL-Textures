// Technical textiles and boards: nylon webbing, hook-and-loop tape, artificial turf, aramid (kevlar) cloth, glass fibre
// in resin, a coated tarpaulin, needle-punched felt board, and a printed circuit board. Worked out in the object's own
// coordinates (LIVING, MADE, NOISE3 and the depth layer's DEPTH_PARS first), in the plane q = (x + 0.7 z, y - 0.45 z)
// turned to the direction, their relief drawn by the shared depth layer.
// Uniforms (living/material.ts, packed by technical/params.ts and living/made.ts): uLvA (features per unit, variation,
// scuffs, glow), uLvB (the kind's four fields), uLvC (roughness, translucency, sparkle, -), uLvD (direction as cos,
// sin; glint exponent, -); colours uLvK0 (the body) to uLvK3.
// One define names the kind: TC_WEBBING, TC_VELCRO, TC_TURF, TC_KEVLAR, TC_GLASS, TC_TARP, TC_FELT, TC_CIRCUIT.
// The kinds and where their looks come from:
//  - Webbing: a narrow fabric woven warp-faced, so the dense warp ends of continuous nylon filament cover the weft,
//    which shows only as ribs across where it interlaces, in a plain or twill order (Sondhelm, "Technical fabric
//    structures: woven fabrics", in Horrocks & Anand, "Handbook of Technical Textiles", 2000); the filaments draw the
//    highlight along the strap.
//  - Hook and loop: nylon monofilament woven into the backing in loops that are cut on one side to make hooks, and
//    multifilament loops on the other (de Mestral's patent, US 3,009,235, 1961); the hooks glossy, stiff and standing,
//    the loops soft and matted.
//  - Artificial turf: tufted polyethylene blades, each with a central rib, leaning, two greens and a curly thatch
//    lower down, over an infill of black rubber crumb (FIFA, "Quality Programme for Football Turf", handbook of test
//    methods, on yarn and infill).
//  - Kevlar: a plain weave of flat aramid tows, golden, each tow hundreds of filaments that shine along it; broken
//    filaments fuzz the face (Yang, "Kevlar Aramid Fiber", 1993).
//  - Glass fibre in resin: woven roving (a coarse plain weave of flat rovings) or chopped strand mat (strands a few
//    centimetres long lying every way) wetted out in polyester resin, the fibres white where the resin did not reach
//    (dry spots), air voids as bright-rimmed bubbles, the weave printing through the glossy face (Åström, "Manufacturing
//    of Polymer Composites", 1997).
//  - Tarpaulin: a polyester scrim coated in PVC, its grid printing through the coating; folded, it keeps creases whose
//    coating whitens with stress (crazing) and gathers dirt (Ben Amar & Pomeau's creases, glsl/made.ts).
//  - Felt board: needle-punched polyester felt, fibres matted every way, the needles' rows of dimples, recycled fibre
//    flecked in other colours, a few pills; stiffer and flatter than wool felt.
//  - Circuit board: copper traces routed on a glass-epoxy board in runs at right angles with 45-degree corners, under a
//    glossy green solder mask, which lies thinner and paler over the copper and lets its relief through; pads and vias
//    left bare and tinned, the vias drilled; a white silkscreen of part outlines and invented marks (IPC-2221B,
//    "Generic Standard on Printed Board Design", on traces, annular rings and solder mask). Routing: each tile's edge
//    midpoints carry a trace or not, a choice the two tiles sharing that edge agree on, and each tile joins its own.
// Written for this project from the sources cited; no third-party shader code. No real marks or logos.

import { LIVING } from './living';
import { MADE } from './made';

/** Lv lvAt(p, px): the kind's shapes, kept for the colour; lvHeight. */
export const TECHNICAL_HEIGHT = /* glsl */ `${LIVING}${MADE}
#if defined(TC_KEVLAR) || defined(TC_GLASS)
// A plain weave of flat tows in q (a tow a cell): the top tow's height (0 gap to 1 crown), x 1 when the warp (along
// y) is on top, the place across the top tow (-1..1) and along it (0..1), its id. w its width as a share of the cell.
vec4 tcWeave(vec2 q, float w, out vec2 at) {
  vec2 i = floor(q), f = fract(q) - 0.5;
  float par = mod(i.x + i.y, 2.0);
  float ux = f.x / (0.5 * w), uy = f.y / (0.5 * w);
  float crX = cos(3.1416 * f.y), crY = cos(3.1416 * f.x);
  float hw = abs(ux) < 1.0 ? pow(1.0 - ux * ux, 0.3) * (0.55 + 0.45 * (par > 0.5 ? crX : -crX)) : -1.0;
  float hf = abs(uy) < 1.0 ? pow(1.0 - uy * uy, 0.3) * (0.55 + 0.45 * (par > 0.5 ? -crY : crY)) : -1.0;
  if (hw >= hf) { at = vec2(ux, f.y + 0.5); return vec4(max(hw, 0.0), 1.0, i.x, 0.0); }
  at = vec2(uy, f.x + 0.5);
  return vec4(max(hf, 0.0), 0.0, i.y, 0.0);
}
#endif
#if defined(TC_TURF) || defined(TC_FELT) || defined(TC_VELCRO)
// One layer of strands in cells of q: each len cells long and wid wide, its direction a (radians) give or take spread,
// curved by bend; returns its dome (0 off), t along 0..1, v across -1..1, id.
vec4 tcStrand(vec2 q, float len, float wid, float a, float spread, float bend, float seed) {
  vec2 b = floor(q), f = q - b;
  vec4 best = vec4(0.0);
  for (int j = 0; j < 9; j++) {
    vec2 g = vec2(float(j % 3) - 1.0, float(j / 3) - 1.0);
    float h0 = hash31(vec3(b + g, seed)), h1 = fract(h0 * 17.13), h2 = fract(h0 * 41.71);
    vec2 o = f - (g + 0.5 + 0.6 * (vec2(h1, h2) - 0.5));
    float an = a + spread * 6.2832 * (fract(h0 * 93.7) - 0.5);
    vec2 dd = vec2(cos(an), sin(an)), nn = vec2(-dd.y, dd.x);
    float L = len * (0.7 + 0.5 * h1), x = dot(o, dd) / L, t = x + 0.5;
    float v = (dot(o, nn) - bend * (fract(h0 * 5.3) - 0.5) * L * (x * x - 0.08)) / (wid * (1.0 - 0.6 * t));
    if (t < 0.0 || t > 1.0 || abs(v) >= 1.0) continue;
    float ht = (0.6 + 0.4 * h2) * sqrt(1.0 - v * v);
    if (ht > best.x) best = vec4(ht, t, v, h0);
  }
  return best;
}
#endif
#if defined(TC_CIRCUIT)
// The distance from p to the segment a-b.
float tcSeg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
#endif
Lv lvAt(vec3 p, float px) {
  if (vec4(p, px) == lvKey) return lvLast;
  lvKey = vec4(p, px);
  Lv c = lvNew();
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
  vec2 pl = lvTurn(lvPlane(p)), q = pl * k;
  float lump = dpLumps(p * 1.2, px * 1.2) - 0.5;
#if defined(TC_WEBBING)
  // (warp ends along x, k per unit across; the weft's ribs across where it interlaces, plain or twill; filaments)
  float j = floor(q.y), v = fract(q.y) * 2.0 - 1.0, hj = hash31(vec3(j, 1.0, 0.0));
  float pick = q.x * 0.7, i = floor(pick), u = fract(pick);
  float order = mix(mod(i + j, 2.0), step(0.5, mod(i + j, 3.0)), uLvB.y);
  float dip = (1.0 - order) * uLvB.x * (1.0 - smoothstep(0.0, 0.35, abs(u - 0.5) - 0.15)) * (1.0 - smoothstep(0.3, 0.8, qpx * 0.7));
  float prof = sqrt(dpSat(1.0 - v * v * 0.85));
  float fil = mix(0.5, vnoise3(vec3(q.x * 0.6, q.y * 14.0, 2.0)), 1.0 - smoothstep(0.2, 0.6, qpx * 14.0));
  float fz = 0.0;
  {
    vec2 o;
    vec4 C = lvCell2(pl * 9.0, o);
    float t;
    float d = mdArc(lvRot(o, 6.2832 * C.z) * 1.6, 1.5 * (fract(C.z * 7.0) - 0.5), 0.5, t);
    fz = uLvB.z * step(0.7, fract(C.z * 13.0)) * mdLine(d, 0.01, px * 14.4);
  }
  c.a = dip; c.b = fil; c.c = fz; c.id = hj; c.e = vec3(prof, v, 0.0);
  c.h = vec2(0.5 + 0.15 * lump, 0.2 + 0.55 * prof * (1.0 - 0.6 * dip) + 0.1 * (fil - 0.5) + 0.2 * fz);
#elif defined(TC_VELCRO)
  // (the backing's fine weave; hooks of monofilament standing in two layers, or soft multifilament loops)
  float weave = mix(0.5, 0.5 + 0.25 * (sin(q.x * 3.0 * 6.2832) * sin(q.y * 3.0 * 6.2832)), 1.0 - smoothstep(0.2, 0.6, qpx * 3.0));
  float H = 0.0, id = 0.0, tt = 0.0;
  for (int L = 0; L < 2 * uDpOne; L++) {
    float fl = float(L);
    vec2 o;
    vec4 C = lvCell2(q * (1.0 + 0.5 * fl) + fl * 3.3, o);
    float t;
    vec2 l = lvRot(o, 6.2832 * fract(C.z * 3.7) * 0.15 + fl * 1.2) * 2.2;
    float d = mdArc(l, 2.2 + 1.5 * fract(C.z * 5.0), 0.32, t);
    float w = 0.15;
    float hk = (1.0 - smoothstep(w, w + qpx * 2.2, d)) * sqrt(dpSat(1.0 - lsq(d / (w + 1e-3)))) * (0.75 + 0.5 * t);
    if (hk > H) { H = hk; id = C.z; tt = t; }
  }
  float loops = 0.0;
  if (uLvB.x > 0.0) for (int L = 0; L < 2 * uDpOne; L++) {
    vec4 s = tcStrand(q * 1.7 + float(L) * 2.1, 1.2, 0.05, 0.0, 1.0, 2.5, 4.0 + float(L));
    loops = max(loops, s.x * (0.7 + 0.3 * float(L)));
  }
  float lp = uLvB.x;
  float lf = 1.0 - smoothstep(0.3, 0.8, qpx * 1.7 * 20.0);
  H = mix(H, mix(0.45, loops, lf), lp);
  c.a = H; c.b = tt; c.id = id; c.e = vec3(weave, lp, 0.0);
  c.h = vec2(0.5 + 0.1 * lump, 0.15 + 0.15 * weave + 0.7 * H);
#elif defined(TC_TURF)
  // (blades in three layers leaning the same way give or take; the thatch curled below; crumb between)
  float H = 0.0, along = 0.0, id = 0.0, lay = -1.0, rib = 0.0;
  for (int L = 0; L < 2 * uDpOne; L++) {
    float fl = float(L);
    vec4 s = tcStrand(q * (1.0 + 0.25 * fl) + fl * vec2(0.37, 0.61), 3.0, 0.11, 0.0, 0.15 + 0.5 * uLvB.y, 0.4, 2.3 + fl * 3.1);
    float h = s.x > 0.0 ? 0.35 + 0.22 * fl + 0.35 * s.x * (0.6 + 0.4 * s.y) : 0.0;
    if (h > H) { H = h; along = s.y; id = s.w; lay = fl; rib = 1.0 - smoothstep(0.0, 0.25, abs(s.z)); }
  }
  float th = 0.0;
  {
    // (the thatch: curled ridges of warped noise, cheaper than a third layer of strands)
    vec3 tq = p * k * 3.0;
    th = uLvB.z * (1.0 - smoothstep(0.0, 0.08 + qpx * 3.0, abs(vnoise3(tq + 0.8 * vnoise3(tq * 0.5)) - 0.5)));
  }
  float crumb = mix(0.5, smoothstep(0.35, 0.65, vnoise3(p * k * 8.0 + 1.0)), 1.0 - smoothstep(0.3, 0.8, qpx * 8.0));
  float base = 0.05 + 0.2 * uLvB.x * crumb + 0.25 * th;
  if (H < base) { lay = -1.0; }
  c.a = step(0.0, lay); c.b = th; c.c = crumb; c.id = id; c.e = vec3(along, rib, lay);
  c.h = vec2(0.5 + 0.12 * lump, max(H, base) + 0.04 * rib * c.a);
#elif defined(TC_KEVLAR) || defined(TC_GLASS)
  vec2 at;
#if defined(TC_GLASS)
  float mat = uLvB.x;
  vec4 W = vec4(0.0);
  at = vec2(0.0);
  if (mat < 1.0) W = tcWeave(q, 0.92, at);
  // (chopped strands, in three layers, every way)
  float S = 0.0, sid = 0.0;
  for (int L = 0; L < 2 * uDpOne; L++) {
    float fl = float(L);
    vec2 qq = lvRot(q * 0.8, 1.7 * fl) + fl * vec2(1.3, 0.7);
    vec2 b = floor(qq), f = qq - b;
    for (int j = 0; j < 4; j++) {
      vec2 g = vec2(float(j % 2), float(j / 2)) - 0.5;
      float h0 = hash31(vec3(b + g, 5.0 + fl));
      float an = 6.2832 * h0;
      vec2 dd = vec2(cos(an), sin(an));
      vec2 oo = f - (g + 0.5 + 0.5 * (vec2(fract(h0 * 17.0), fract(h0 * 31.0)) - 0.5));
      float x = dot(oo, dd), y = dot(oo, vec2(-dd.y, dd.x));
      float yw = 0.035 + 0.02 * fract(h0 * 53.0);
      float st = (1.0 - smoothstep(0.7, 0.75, abs(x))) * (1.0 - smoothstep(yw, yw + 0.01 + qpx, abs(y))) * mix(0.75, 0.6 + 0.4 * abs(sin(y * 180.0)), 1.0 - smoothstep(0.2, 0.6, qpx * 30.0));
      if (st > S) { S = st; sid = h0; }
    }
  }
  float fib = mix(W.x * 0.9, S, mat);
  float fil = mix(0.5, vnoise3(vec3(at.y * 3.0, at.x * 8.0, W.z)), (1.0 - mat) * (1.0 - smoothstep(0.2, 0.6, qpx * 8.0)));
  vec2 bq = pl * k * 3.0 + 7.0, bcl = floor(bq);
  float bh = hash31(vec3(bcl, 7.0));
  vec4 B = vec4(length(fract(bq) - 0.5 - 0.25 * (vec2(fract(bh * 13.0), fract(bh * 29.0)) - 0.5)), 0.0, bh, 0.0);
  float br = 0.12 + 0.12 * fract(B.z * 7.0);
  float bub = uLvB.y * step(0.8, B.z) * (1.0 - smoothstep(br - 0.02, br + qpx * 3.0, B.x)) * (1.0 - smoothstep(0.3, 0.8, qpx * 3.0));
  float dry = uLvB.z * smoothstep(0.6, 0.8, vnoise3(p * 2.0 + 4.0) + 0.3 * vnoise3(p * 7.0));
  c.a = fib; c.b = bub; c.c = dry; c.id = mix(W.z, sid, mat); c.e = vec3(fil, B.x / br, W.y);
  c.h = vec2(0.5 + 0.12 * lump, 0.5 + (0.12 + 0.3 * dry) * (fib - 0.5) + 0.1 * dry * (fil - 0.5) - 0.2 * bub);
#else
  // (flat golden tows in a plain weave; filaments along each; fuzz)
  vec4 W = tcWeave(q, 0.82 + 0.15 * uLvB.x, at);
  float fil = mix(0.5, vnoise3(vec3(at.y * 4.0, at.x * 12.0, W.z * 7.0 + W.y)), 1.0 - smoothstep(0.2, 0.6, qpx * 12.0));
  float fz = 0.0;
  {
    vec2 o;
    vec4 C = lvCell2(pl * k * 2.0, o);
    float t;
    float d = mdArc(lvRot(o, 6.2832 * C.z) * 1.5, 2.0 * (fract(C.z * 7.0) - 0.5), 0.5, t);
    fz = uLvB.y * step(0.6, fract(C.z * 13.0)) * mdLine(d, 0.012, qpx * 3.0);
  }
  c.a = W.x; c.b = fil; c.c = fz; c.id = W.z + 17.0 * W.y; c.e = vec3(W.y, at);
  c.h = vec2(0.5 + 0.1 * lump, 0.1 + 0.7 * W.x * (1.0 + 0.3 * uLvB.z * (W.x - 0.5)) + 0.12 * (fil - 0.5) * W.x + 0.2 * fz);
#endif
#elif defined(TC_TARP)
  // (the scrim's grid printing through; creases with their whitened lines; the coating's orange peel)
  vec2 sf = fract(q) - 0.5;
  float scrim = uLvB.x * max(mdLine(sf.x, 0.06, qpx), mdLine(sf.y, 0.06, qpx));
  float ln, ln2;
  float cr = mdCrease(pl * 0.9, px * 0.9, 2.0, ln);
  float cr2 = mdCrease(pl * 4.0 + 3.0, px * 4.0, 5.0, ln2);
  float peel = mix(0.5, vnoise3(p * 60.0), 1.0 - smoothstep(0.2, 0.6, px * 60.0));
  c.a = scrim; c.b = uLvB.y * ln; c.e = vec3(cr, peel, 0.0);
  c.h = vec2(0.5 + 0.15 * lump + uLvB.y * (0.7 * cr + 0.25 * cr2), 0.5 + 0.25 * scrim + 0.08 * (peel - 0.5));
#elif defined(TC_FELT)
  // (fibres every way in three layers; flecks of other colours; the needles' dimples in rows; pills)
  float H = 0.0, id = 0.0;
  for (int L = 0; L < 2 * uDpOne; L++) {
    float fl = float(L);
    vec4 s = tcStrand(q * (1.0 + 0.3 * fl) + fl * 1.7, 2.2, 0.06, 0.0, 1.0, 1.2, 3.0 + fl);
    float h = s.x * (0.6 + 0.2 * fl);
    if (h > H) { H = h; id = s.w; }
  }
  H = mix(0.4, H, 1.0 - smoothstep(0.3, 0.8, qpx * 6.0));
  vec2 nq = pl * k * 0.12 * vec2(1.0, 1.25);
  vec2 no = fract(nq + 0.15 * vec2(hash31(vec3(floor(nq), 1.0)), hash31(vec3(floor(nq), 2.0)))) - 0.5;
  float dim = uLvB.x * exp(-dot(no, no) / 0.02);
  vec2 pq = pl * k * 0.25 + 3.0, pc = floor(pq);
  float ph = hash31(vec3(pc, 3.0));
  float pill = uLvB.z * step(0.9, ph) * sqrt(dpSat(1.0 - lsq(length(fract(pq) - 0.5 - 0.2 * (vec2(fract(ph * 7.0), fract(ph * 13.0)) - 0.5)) / 0.22)));
  c.a = H; c.b = dim; c.c = pill; c.id = id;
  c.h = vec2(0.5 + 0.15 * lump - 0.25 * dim, 0.3 + 0.4 * H - 0.3 * dim + 0.4 * pill);
#elif defined(TC_CIRCUIT)
  // (traces routed tile by tile, each edge midpoint agreed with the neighbour; vias at a trace's end; parts' pads in
  // rows with silkscreen outlines; invented marks)
  vec2 ti = floor(q), f = fract(q);
  float on[4];
  on[0] = step(1.0 - uLvB.x, hash31(vec3(ti, 1.0)));
  on[1] = step(1.0 - uLvB.x, hash31(vec3(ti + vec2(1.0, 0.0), 1.0)));
  on[2] = step(1.0 - uLvB.x, hash31(vec3(ti, 2.0)));
  on[3] = step(1.0 - uLvB.x, hash31(vec3(ti + vec2(0.0, 1.0), 2.0)));
  vec2 M[4];
  M[0] = vec2(0.0, 0.5); M[1] = vec2(1.0, 0.5); M[2] = vec2(0.5, 0.0); M[3] = vec2(0.5, 1.0);
  float n = on[0] + on[1] + on[2] + on[3];
  float d = 9.0;
  vec2 C = vec2(0.5);
  if (n > 2.5 || (n > 0.5 && n < 1.5)) {
    for (int i = 0; i < 4; i++) if (on[i] > 0.5) d = min(d, tcSeg(f, M[i], C));
  } else if (n > 1.5) {
    int a = -1, b = -1;
    for (int i = 0; i < 4; i++) if (on[i] > 0.5) { if (a < 0) a = i; else b = i; }
    vec2 A = M[a], Bp = M[b], SA = A + 0.4 * (C - A), SB = Bp + 0.4 * (C - Bp);
    d = min(min(tcSeg(f, A, SA), tcSeg(f, SA, SB)), tcSeg(f, SB, Bp));
  }
  float tw = 0.07;
  float trace = 1.0 - smoothstep(tw, tw + 0.02 + qpx, d);
  float shoulder = 1.0 - smoothstep(tw - 0.03, tw + 0.08, d);
  float via = 0.0, hole = 0.0;
  if (n > 0.5 && n < 1.5) {
    float r = length(f - C);
    via = 1.0 - smoothstep(0.16, 0.17 + qpx, r);
    hole = 1.0 - smoothstep(0.07, 0.08 + qpx, r);
  }
  // (a part every few tiles: a block of 4 by 3 tiles, two rows of pads, its outline and pin-1 dot in silkscreen)
  vec2 pb = floor(ti / vec2(4.0, 3.0)), pf = (q - pb * vec2(4.0, 3.0)) / vec2(4.0, 3.0);
  float part = step(1.0 - uLvB.y, hash31(vec3(pb, 7.0)));
  vec2 pp = pf - 0.5;
  float body = part * (1.0 - step(0.0, max(abs(pp.x) - 0.38, abs(pp.y) - 0.28)));
  float padRow = step(abs(abs(pp.y) - 0.2), 0.06) * step(abs(pp.x), 0.33);
  float padX = abs(fract(pf.x * 4.0 * 2.0) - 0.5);
  float pad = part * padRow * (1.0 - smoothstep(0.18, 0.2 + qpx * 2.0, padX));
  float silkOut = part * mdLine(max(abs(pp.x) - 0.38, abs(pp.y) - 0.3), 0.004, qpx * 0.3);
  float pin1 = part * (1.0 - smoothstep(0.015, 0.02 + qpx * 0.3, length(pp - vec2(-0.33, 0.1))));
  // (invented marks: blocks of 3 by 5 dots beside each part, no letters)
  vec2 gq = (pf - vec2(0.42, 0.88)) * vec2(4.0, 3.0) * vec2(12.0, 7.0);
  vec2 gc = floor(gq), gf = fract(gq);
  float glyph = part * step(0.0, gc.x) * step(gc.x, 11.0) * step(0.0, gc.y) * step(gc.y, 0.0);
  vec2 dot3 = floor(gf * vec2(4.0, 6.0));
  float bit = step(0.45, hash31(vec3(gc.x * 9.0 + dot3.x, dot3.y, pb.x + pb.y * 7.0))) * step(dot3.x, 2.0) * step(dot3.y, 4.0) * step(1.0, mod(gc.x + 1.0, 4.0));
  float silk = uLvB.z * max(max(silkOut, pin1), glyph * bit * (1.0 - smoothstep(0.3, 0.8, qpx * 30.0)));
  trace *= 1.0 - body;
  shoulder *= 1.0 - body;
  float metal = max(via - hole, pad);
  c.a = trace; c.b = metal; c.c = silk; c.id = hole; c.e = vec3(shoulder, body, 0.0);
  c.h = vec2(0.5 + 0.06 * lump, 0.35 + 0.25 * shoulder + 0.35 * metal + 0.12 * silk - 0.55 * hole);
#endif
  lvLast = c;
  return c;
}
vec2 lvHeight(vec3 p, float px) { return lvAt(p, px).h; }
`;

/** Solid lvColour(p, px, crevice, n, v): the colour, roughness and metal at p; the coat and the fibres' highlight. */
export const TECHNICAL_COLOUR = /* glsl */ `
Solid lvColour(vec3 p, float px, float crevice, vec3 n, vec3 v) {
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
  Lv c = lvAt(p, px);
  Solid s = solidInit(uLvK0, uLvC.x);
  vec2 pl = lvTurn(lvPlane(p)), q = pl * k;
  float h1 = fract(c.id * 13.7), h2 = fract(c.id * 7.3);
  float mott = 0.6 * vnoise3(p * 1.3 + 2.0) + 0.4 * vnoise3(p * 4.1);
  vec3 col = uLvK0;
  float rough = uLvC.x;
  vec3 along = vec3(uLvD.x, uLvD.y, 0.0);
#if defined(TC_WEBBING)
  // (each end a shade apart; the weft's ribs darker; filaments streaked; fuzz pale; the highlight along the strap)
  col = uLvK0 * (0.9 + 0.2 * h2 * (0.3 + var)) * (0.85 + 0.3 * c.b) * (0.7 + 0.3 * c.e.x);
  col = mix(col, uLvK1, 0.6 * c.a);
  col = mix(col, uLvK0 * 1.6 + 0.05, 0.5 * c.c);
  s.dir = along;
  s.aniso = 0.7 * (1.0 - c.a) * (1.0 - smoothstep(0.4, 1.0, qpx));
#elif defined(TC_VELCRO)
  // (the backing dark between; hooks glossy and paler at their tops; or loops soft and matted)
  vec3 back = uLvK0 * (0.55 + 0.2 * c.e.x);
  vec3 hook = uLvK0 * (1.4 + 0.3 * h2 + 0.6 * c.b) + 0.03;
  col = mix(back, hook, smoothstep(0.05, 0.3, c.a));
  rough = mix(mix(0.7, 0.25, smoothstep(0.05, 0.3, c.a)), 0.75, c.e.y);
#elif defined(TC_TURF)
  // (two greens by blade, paler toward the tips; the rib lighter; the thatch straw-green; crumb black, sand between)
  vec3 g = mix(uLvK0, uLvK1, step(0.6, h1)) * (0.8 + 0.3 * h2 * (0.4 + var)) * (0.75 + 0.35 * c.e.x);
  g *= 1.0 + 0.15 * c.e.y;
  vec3 low = mix(mix(uLvK3, uLvK3 * 3.0, 0.3 * (1.0 - c.c)), uLvK2, smoothstep(0.1, 0.4, c.b));
  col = mix(low, g, c.a);
  rough = mix(0.8, uLvC.x, c.a);
  s.dir = along;
  s.aniso = 0.5 * c.a * (1.0 - smoothstep(0.4, 1.0, qpx));
#elif defined(TC_KEVLAR)
  // (gold tows, each a shade apart; filaments streaked; the gaps dark; fuzz paler; the highlight along each tow)
  col = uLvK0 * (0.85 + 0.25 * h2 * (0.3 + var)) * (0.8 + 0.35 * c.b);
  col = mix(uLvK1, col, smoothstep(0.0, 0.25, c.a));
  col = mix(col, uLvK0 * 1.3 + 0.05, 0.6 * c.c);
  s.dir = c.e.x > 0.5 ? vec3(-uLvD.y, uLvD.x, 0.0) : along;
  s.aniso = 0.75 * smoothstep(0.1, 0.4, c.a) * (1.0 - smoothstep(0.4, 1.0, qpx));
#elif defined(TC_GLASS)
  // (the resin's colour, the fibres white through it, whiter and rougher where dry; bubbles bright-rimmed)
  vec3 fibre = mix(uLvK0, uLvK1, 0.25 + 0.2 * c.e.x + 0.1 * h2);
  col = mix(uLvK0 * (0.9 + 0.15 * (mott - 0.5)), fibre, 0.7 * smoothstep(0.1, 0.6, c.a));
  col = mix(col, uLvK1, c.c * smoothstep(0.1, 0.6, c.a));
  float rim = c.b * smoothstep(0.6, 0.95, c.e.y);
  col = mix(col, uLvK1 * 1.1, 0.7 * rim);
  rough = uLvC.x + 0.5 * c.c;
  lvCoat = vec2(1.0 - 0.8 * c.c, 0.3 * c.c);
#elif defined(TC_TARP)
  // (the coating's colour, the scrim a shade lighter; whitened, dirty creases)
  col = uLvK0 * (0.95 + 0.1 * (mott - 0.5) + 0.05 * (c.e.y - 0.5));
  col = mix(col, uLvK0 * 1.12, 0.6 * c.a);
  col = mix(col, uLvK1, 0.75 * c.b);
  col = mix(col, uLvK2, 0.3 * smoothstep(0.5, 0.8, vnoise3(p * 3.0)) * crevice);
  rough = uLvC.x + 0.15 * c.b;
#elif defined(TC_FELT)
  // (the felt's colour; fibres a shade apart; flecks of recycled colours; dimples darker)
  float fl = step(1.0 - uLvB.y, h1);
  col = uLvK0 * (0.85 + 0.3 * h2 * (0.3 + var)) * (0.75 + 0.35 * c.a);
  col = mix(col, fract(c.id * 3.1) < 0.5 ? uLvK1 : uLvK2, fl * smoothstep(0.2, 0.5, c.a));
  col *= 1.0 - 0.25 * c.b;
  rough = uLvC.x;
#elif defined(TC_CIRCUIT)
  // (green mask, paler and yellower over the copper; tinned pads and via rings bare; the drill dark; silkscreen
  // white; the parts' footprint a shade darker)
  vec3 mask = uLvK0 * (0.95 + 0.08 * (mott - 0.5));
  vec3 over = mix(uLvK0, uLvK0 * vec3(1.35, 1.35, 0.85) + 0.03, 0.8);
  col = mix(mask, over, max(c.a, 0.5 * c.e.x));
  col = mix(col, uLvK1, c.b);
  col = mix(col, uLvK2, c.c * (1.0 - c.b));
  col = mix(col, vec3(0.02), c.id);
  s.metal = c.b;
  rough = mix(uLvC.x, 0.28, c.b) + 0.3 * c.c;
#endif
  vec2 sf = mdScuff(pl, px, uLvA.z);
  col = mix(col, col * 0.6, 0.6 * sf.x);
  rough += 0.15 * sf.y;
  s.color = col * (1.0 - 0.3 * crevice);
  s.rough = clamp(rough, 0.03, 1.0);
  return s;
}
`;
