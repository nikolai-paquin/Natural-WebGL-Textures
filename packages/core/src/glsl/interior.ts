// Fitted interior surfaces: poured and sheet floors (polished concrete, an epoxy floor with flakes under its coat,
// honed terrazzo tiles, marbled linoleum, vinyl planks), boards (a chalkboard, a whiteboard, a cork pinboard),
// sandpaper and wallpaper. Worked out in the object's own coordinates (LIVING, MADE, NOISE3 and the depth layer's
// DEPTH_PARS first), in the plane q = (x + 0.7 z, y - 0.45 z) turned to the direction, their relief drawn by the shared
// depth layer. Every kind takes the shared scuffs (glsl/made.ts): dark rubber strokes and dulled traffic paths.
// Uniforms (living/material.ts, packed by interior/params.ts and living/made.ts): uLvA (features per unit, variation,
// scuffs, glow), uLvB (the kind's four fields), uLvC (roughness, translucency, sparkle, -), uLvD (direction as cos,
// sin; glint exponent, -); colours uLvK0 (the body) to uLvK3.
// One define names the kind: IN_CONCRETE, IN_EPOXY, IN_TILE, IN_LINO, IN_VINYL, IN_CHALK, IN_WHITE, IN_SAND, IN_PAPER,
// IN_CORK.
// The kinds and where their looks come from:
//  - Polished concrete: the slab ground with diamond tooling until the fine aggregate is cut through flush ("salt and
//    pepper" to "fine aggregate" exposure, Concrete Polishing Association of America, "Polished Concrete Guide"), then
//    densified and burnished; the power trowel's blades leave overlapping arcs of darker, glossier paste; the paste
//    mottled; pinholes where air was trapped; hairline shrinkage cracks that wander and stop (ACI 302.1R, "Guide to
//    Concrete Floor and Slab Construction", on plastic shrinkage and crazing).
//  - Epoxy floor: a pigmented base coat with vinyl chips broadcast into it, then a thick clear coat (ASTM/flooring
//    trade "flake system"); the chips lie at different depths under the clear, so they shift against one another as the
//    view moves (refraction through a layer, Snell's law); the coat slightly orange-peeled, scuffed and hazed in paths.
//  - Terrazzo tile: precast tiles cut from a terrazzo block, ground and honed (not polished), set with grout joints;
//    each tile its own piece of the block, a little out of level with its neighbours (lippage), its arrises softened
//    and chipped here and there (National Terrazzo & Mosaic Association, "Terrazzo Specification and Design Guide").
//  - Linoleum: linseed oil, wood flour, cork and pigment granules calendered onto jute, so coloured granules are drawn
//    out into the streaked "jaspé" and marbled pattern along the line of the rollers (Walton's process; Simpson,
//    "Linoleum", Shire 2008), with a satin factory finish.
//  - Vinyl planks: a printed wood décor under a clear wear layer, the grain embossed in register with the print, a
//    micro-bevel at each joint; a plank's print is one of only a handful, so the same plank comes round again, which is
//    the giveaway against real wood.
//  - Chalkboard: a matte painted board whose tooth abrades the chalk; erased writing leaves a grey haze of chalk dust
//    dragged into broad arcs by the eraser, and ghosts of old writing; the most rubbed parts polished smoother.
//  - Whiteboard: a glossy enamelled or melamine face that dry-erase marker never quite leaves: ghosts of old writing in
//    each ink, streaks from wiping, smudges and fingerprints that dull the gloss; the enamel's orange peel shows in the
//    reflection.
//  - Sandpaper: abrasive grains (fused aluminium oxide, angular and sharp-edged) held in a resin bond on paper,
//    electrostatically stood on end (FEPA, "Coated abrasives" standards on grit sizes); facets glint; used paper loaded
//    with pale swarf between the grains; a crease where it was folded, the grit shed along it.
//  - Wallpaper: a printed ogee trellis with a medallion in each, in a half-drop repeat, on paper fibre; embossed where
//    printed; the strips butt-jointed, the pattern a little out of match and the seam lifting (as hung: Oman & Hamilton,
//    "Wallpapers: A History and Illustrated Catalogue", 1982, on repeats and drops).
//  - Cork pinboard: cork granules bonded and pressed flat (agglomerated cork, Gil, "Cork composites: a review",
//    Materials 2009); pin holes clustered where notices were pinned; the board faded by light except where paper
//    covered it, which leaves sharper-edged richer rectangles.
// Written for this project from the sources cited; no third-party shader code.

import { LIVING } from './living';
import { MADE } from './made';

/** Lv lvAt(p, px): the kind's shapes, kept for the colour; lvHeight. */
export const INTERIOR_HEIGHT = /* glsl */ `${LIVING}${MADE}
#if defined(IN_CHALK) || defined(IN_WHITE)
// Handwriting, no letters: in rows one unit high, a pen line wandering up and down as a cursive hand does, broken
// into words; x along, its strength 0 to 1 (f the pixel in q's units).
float inScript(vec2 q, float f, float w, float seed) {
  float row = floor(q.y), y = fract(q.y) - 0.5, hr = hash31(vec3(row, seed, 1.0));
  float x = q.x + hr * 40.0;
  float word = smoothstep(0.32, 0.38, vnoise3(vec3(x * 0.9, row, seed)));
  float line = step(0.25, hr) * smoothstep(0.0, 0.4, vnoise3(vec3(x * 0.08, row, seed + 3.0)));
  // (the pen's height: a loop every letter, its pace and size wandering; the slope from the main term's derivative)
  float fr = 9.0 + 3.0 * hr;
  float ph = x * fr + 5.0 * vnoise3(vec3(x * 0.7, row, seed)) + 2.0 * vnoise3(vec3(x * 2.3, row, seed + 5.0));
  float amp = 0.06 + 0.2 * lsq(vnoise3(vec3(x * 2.3, row, seed + 1.0)));
  float y0 = amp * sin(ph) + 0.12 * vnoise3(vec3(x * 0.4, row, seed + 2.0));
  float s = amp * cos(ph) * fr * 1.4;
  return mdLine((y - y0) / sqrt(1.0 + s * s), w, f) * word * line;
}
#endif
Lv lvAt(vec3 p, float px) {
  if (vec4(p, px) == lvKey) return lvLast;
  lvKey = vec4(p, px);
  Lv c = lvNew();
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
  vec2 pl = lvTurn(lvPlane(p)), q = pl * k;
  float lump = dpLumps(p * 1.2, px * 1.2) - 0.5;
#if defined(IN_CONCRETE)
  // (fine aggregate cut flush, rounded stones of many sizes at two scales; pinholes; the trowel's arcs; hairline cracks)
  vec4 A = dpCell4(p * k + 0.6 * vec3(lump, -lump, 0.0) * k * 0.2);
  float rad = 0.3 + 0.28 * fract(A.z * 5.3);
  float agg = step(1.0 - uLvB.x, fract(A.z * 3.3)) * (1.0 - smoothstep(rad - 0.04 - qpx, rad + 0.02, A.x));
  // (the smaller stones in the gaps: the second-nearest cell's distance, so no second search is needed)
  float e2 = A.y - A.x;
  vec4 A2 = vec4(e2 * 2.0, 0.0, fract(A.w * 7.31 + floor(A.y * 9.0) * 0.17), 0.0);
  float agg2 = step(0.35, fract(A2.z * 3.7)) * step(fract(A2.z * 3.7), 0.93) * smoothstep(0.06, 0.1 + qpx, e2) * (1.0 - smoothstep(0.3, 0.8, qpx * 2.6)) * step(0.5, A.x / max(rad, 1e-3)) * smoothstep(0.55, 0.62, vnoise3(p * k * 2.6 + 9.0));
  float aid = A.z;
  if (agg2 > agg) { agg = agg2; aid = A2.z; }
  agg *= 1.0 - smoothstep(0.4, 0.9, qpx);
  float sn = vnoise3(p * k * 9.0 + 1.0);
  float sand = smoothstep(0.72, 0.8, sn) * (1.0 - smoothstep(0.25, 0.7, qpx * 9.0));
  // (pinholes: the few small-aggregate cells not holding a stone)
  float pit = smoothstep(0.86, 0.9, sn) * smoothstep(0.75, 0.8, vnoise3(p * k * 4.0 + 2.0)) * (1.0 - smoothstep(0.25, 0.7, qpx * 9.0));
  // (one arc of the trowel's sweep in each cell of a coarse grid, centred in it, so no search is needed)
  float burn = 0.0;
  {
    vec2 bq = pl * 0.9, bc = floor(bq), o = fract(bq) - 0.5;
    float bz = hash31(vec3(bc, 6.0));
    float r = length(o), R = 0.3 + 0.12 * fract(bz * 7.0);
    float an = atan(o.y, o.x) / 6.2832 + 0.5, a0 = fract(bz * 5.3);
    float arc = smoothstep(0.0, 0.08, fract(an - a0)) * smoothstep(0.6, 0.45, fract(an - a0));
    float band = 1.0 - smoothstep(0.04, 0.12, abs(r - R));
    float stri = mix(0.5, 0.5 + 0.5 * sin(r * 260.0 + bz * 30.0), 1.0 - smoothstep(0.2, 0.6, px * 0.9 * 40.0));
    burn = band * arc * (0.7 + 0.3 * stri);
  }
  burn *= uLvB.y;
  float cr = uLvB.z > 0.0 ? uLvB.z * mdCrack(pl * 1.4, px * 1.4, 0.003) : 0.0;
  c.a = agg; c.b = burn; c.c = cr; c.id = aid; c.e = vec3(pit, sand, fract(sn * 31.0));
  c.h = vec2(0.5 + 0.3 * lump - 0.35 * cr, 0.5 - 0.7 * pit + 0.05 * sand * (1.0 - agg) + 0.04 * agg - 0.3 * cr - 0.04 * burn);
#elif defined(IN_EPOXY)
  // (a thick clear coat: gently undulating, orange-peeled, a few trapped bubbles; the flakes are under it, in the colour)
  float peel = mix(0.5, vnoise3(p * k * 1.6), 1.0 - smoothstep(0.2, 0.6, qpx * 1.6));
  vec4 P = dpCell4(p * k * 1.5 + 7.0);
  float pit = step(0.93, P.z) * (1.0 - smoothstep(0.05, 0.09 + qpx * 1.5, P.x)) * (1.0 - smoothstep(0.3, 0.8, qpx * 1.5));
  c.e = vec3(pit, peel, 0.0);
  c.h = vec2(0.5 + 0.2 * lump, 0.5 + 0.25 * uLvB.z * (peel - 0.5) - 0.5 * pit);
#elif defined(IN_TILE)
  // (square tiles in a grout grid, each its own cut of the block, a little out of level; chips in a cement matrix)
  vec2 ti = floor(q), tf = fract(q) - 0.5;
  float th = hash31(vec3(ti, 4.1));
  float gw = 0.006 + 0.03 * uLvB.y;
  float ed = 0.5 - max(abs(tf.x), abs(tf.y));
  float along = abs(tf.x) > abs(tf.y) ? tf.y : tf.x;
  float spall = 0.035 * smoothstep(0.72, 0.9, vnoise3(vec3(along * 9.0, th * 50.0, max(abs(tf.x), abs(tf.y)) > 0.0 ? sign(tf.x + tf.y) : 0.0)));
  float edf = ed - gw - spall;
  float tile = smoothstep(0.0, 0.004 + qpx, edf);
  float arris = smoothstep(0.0, 0.03 + qpx, edf);
  float lip = uLvB.z * ((th - 0.5) * 0.5 + 0.6 * dot(tf, vec2(fract(th * 7.0), fract(th * 13.0)) - 0.5));
  vec3 pc = p + vec3(th * 17.0, fract(th * 3.0) * 29.0, 0.0);
  float cf = k * mix(14.0, 4.0, uLvB.x);
  vec4 A = dpCellWarped(pc, cf);
  float cg = 0.06 + 0.25 * fract(A.z * 5.3);
  float chip = step(0.12, fract(A.z * 3.1)) * smoothstep(cg, cg + 0.05 + px * cf, A.y - A.x) * (1.0 - smoothstep(0.3, 0.7, px * cf));
  float grit = mix(0.5, vnoise3(p * cf * 4.0), 1.0 - smoothstep(0.2, 0.6, px * cf * 4.0));
  c.a = tile; c.b = chip; c.c = arris; c.id = A.z; c.e = vec3(th, grit, spall * 30.0);
  c.h = vec2(0.22 + (0.45 + 0.35 * lip) * arris + 0.08 * lump, 0.5 + tile * (0.03 * chip + 0.06 * (grit - 0.5) * (1.0 - chip)) + (1.0 - tile) * 0.25 * (grit - 0.5));
#elif defined(IN_LINO)
  // (coloured granules drawn out along the rollers into streaks, warped; fine flecks)
  vec2 s = q * vec2(1.0 / (1.0 + 5.0 * uLvB.y), 1.0);
  vec2 w = s + 0.9 * vec2(vnoise3(vec3(s * 0.5, 1.0)), vnoise3(vec3(s * 0.5, 2.0))) + 0.25 * vec2(vnoise3(vec3(s * 2.0, 3.0)), vnoise3(vec3(s * 2.0, 5.0)));
  vec2 o;
  vec4 G = lvCell2(w * vec2(1.0, 2.2), o);
  float soft = smoothstep(0.0, 0.12 + qpx * 2.2, G.y - G.x);
  float fleck = mix(0.5, vnoise3(p * k * 18.0), 1.0 - smoothstep(0.2, 0.6, qpx * 18.0));
  c.a = soft; c.id = G.z; c.b = fleck; c.e = vec3(vnoise3(vec3(w * 0.3, 8.0)), 0.0, 0.0);
  c.h = vec2(0.5 + 0.25 * lump, 0.5 + 0.12 * (fleck - 0.5) + 0.05 * (vnoise3(p * k * 6.0) - 0.5));
#elif defined(IN_VINYL)
  // (planks a unit / scale wide, five widths long, rows staggered; a printed grain, one of a few prints, embossed in
  // register; a micro-bevel at each joint)
  float row = floor(q.y), fy = fract(q.y), hr = hash31(vec3(row, 2.0, 0.0));
  float plen = 5.0, sx = q.x / plen + hr * 7.0, cl = floor(sx), fx = fract(sx);
  float pid = hash31(vec3(row, cl, 5.0)), pr = floor(pid * mix(3.0, 12.0, uLvB.w));
  float ed = min(min(fx, 1.0 - fx) * plen, min(fy, 1.0 - fy));
  float bw = 0.01 + 0.05 * uLvB.z;
  float bev = smoothstep(0.0, bw + qpx, ed);
  vec2 u = vec2(fx * plen, fy) + vec2(pr * 3.17, fract(pr * 0.37) * 9.0);
  float ring = u.y * 4.0 + 1.6 * vnoise3(vec3(u.x * 0.22, u.y * 0.8, pr)) + 0.35 * vnoise3(vec3(u.x * 1.1, u.y * 3.0, pr + 2.0));
  float f1 = qpx * 4.0 * 6.0;
  float late = mix(0.35, pow(0.5 + 0.5 * sin(6.2832 * ring), 4.0), 1.0 - smoothstep(0.3, 1.0, f1));
  float pore = mix(0.5, vnoise3(vec3(u.x * 3.0, u.y * 70.0, pr)), 1.0 - smoothstep(0.2, 0.6, qpx * 70.0));
  float knot = smoothstep(0.9, 0.97, vnoise3(vec3(u * vec2(1.2, 4.0), pr + 9.0))) * step(0.6, fract(pr * 0.71));
  c.a = bev; c.b = late; c.c = knot; c.id = pr; c.e = vec3(pore, pid, ring);
  c.h = vec2(0.5 + 0.12 * lump + 0.2 * (bev - 1.0), 0.5 + uLvB.y * (0.3 * (late - 0.35) * bev + 0.15 * (pore - 0.5)) + 0.1 * (vnoise3(p * k * 30.0) - 0.5) * (1.0 - smoothstep(0.2, 0.6, qpx * 30.0)));
#elif defined(IN_CHALK) || defined(IN_WHITE)
  // (the board's face: tooth (chalk) or orange peel (enamel); old writing, wiping, fresh writing)
  float tooth = mix(0.5, vnoise3(p * k * 40.0), 1.0 - smoothstep(0.2, 0.6, qpx * 40.0));
  float peel = vnoise3(p * k * 1.3 + 4.0);
  float ghost = inScript(q, qpx, 0.035, 1.0);
  vec2 sw = vec2(q.x * 0.25, q.y * 0.9);
  float wipe = smoothstep(0.45, 0.75, vnoise3(vec3(sw, 5.0)) + 0.25 * vnoise3(vec3(sw * 3.0, 6.0)));
  float streak = mix(0.5, vnoise3(vec3(q.x * 0.4, q.y * 35.0, 7.0)), 1.0 - smoothstep(0.2, 0.6, qpx * 35.0));
  float fresh = inScript(q * 0.8 + vec2(0.0, 0.3), qpx * 0.8, 0.03, 9.0) * step(1.0 - uLvB.z, hash31(vec3(floor(q.y * 0.8 + 0.3), 9.0, 2.0)));
  c.a = ghost * uLvB.y; c.b = wipe * uLvB.x; c.c = fresh; c.id = hash31(vec3(floor(q.y), 1.0, 3.0)); c.e = vec3(tooth, streak, peel);
#if defined(IN_CHALK)
  c.h = vec2(0.5 + 0.1 * lump, 0.5 + 0.2 * (tooth - 0.5) + 0.12 * fresh * tooth);
#else
  c.h = vec2(0.5 + 0.06 * lump, 0.5 + 0.3 * (peel - 0.5) + 0.04 * (tooth - 0.5));
#endif
#elif defined(IN_SAND)
  // (angular grains, each a pyramid of three facets turned its own way, in two layers, in a resin bond; loading
  // between them in patches; a crease where the grit is shed)
  float H = 0.0, id = 0.0;
  vec2 gd = vec2(0.0);
  for (int L = 0; L < 2 * uDpOne; L++) {
    vec2 o;
    float fl = float(L);
    vec4 C = lvCell2(q * (1.0 + 0.35 * fl) + fl * 5.3, o);
    float a0 = 6.2832 * fract(C.z * 3.7), sz = 0.48 + 0.2 * var * fract(C.z * 7.1);
    vec2 l = o / sz;
    float best = 0.0;
    vec2 bd = vec2(1.0, 0.0);
    for (int j = 0; j < 3; j++) {
      float a = a0 + 2.094 * float(j) + 0.5 * (fract(C.z * (11.0 + float(j) * 7.0)) - 0.5);
      vec2 d = vec2(cos(a), sin(a));
      float t = dot(l, d);
      if (t > best) { best = t; bd = d; }
    }
    float h = (1.0 - best) * (0.8 + 0.3 * fract(C.z * 5.9)) - 0.1 * fl;
    if (h > H) { H = h; id = C.z; gd = bd; }
  }
  float crease = 0.0;
  {
    float t = dot(pl, vec2(0.83, 0.55)) * 0.6 + 0.2 * vnoise3(vec3(pl * 2.0, 1.0)) * 0.1;
    crease = uLvB.y * (1.0 - smoothstep(0.015, 0.035 + px, abs(fract(t) - 0.5) / 0.6));
  }
  H *= 1.0 - crease;
  float load = uLvB.x * smoothstep(0.55, 0.8, vnoise3(p * 1.7 + 3.0) + 0.3 * vnoise3(p * 6.0));
  float bond = 0.18 + 0.25 * load;
  float on = step(bond, H);
  c.a = on; c.b = load; c.c = crease; c.id = id; c.e = vec3(gd, H);
  c.h = vec2(0.5 + 0.1 * lump - 0.2 * crease, 0.15 + 0.75 * max(H, bond) - 0.1 * crease);
#elif defined(IN_PAPER)
  // (an ogee trellis and a medallion in each, in a half-drop; strips with seams, the pattern out of match across them)
  float strip = floor(pl.x * 0.5 + 0.3), sf = fract(pl.x * 0.5 + 0.3);
  vec2 g = q + vec2(0.0, uLvB.z * 0.06 * (hash31(vec3(strip, 3.0, 1.0)) - 0.5));
  float cx = floor(g.x);
  g.y += 0.5 * mod(cx, 2.0);
  float cw = 0.22 * cos(6.2832 * g.x), sl = sqrt(1.0 + lsq(1.38 * sin(6.2832 * g.x)));
  float da = (fract(g.y + cw) - 0.5) / sl, db = (fract(g.y - cw) - 0.5) / sl;
  float trellis = max(mdLine(da, 0.025, qpx), mdLine(db, 0.025, qpx));
  vec2 m0 = vec2(fract(g.x + 0.5) - 0.5, fract(g.y) - 0.5), m1 = vec2(fract(g.x) - 0.5, fract(g.y + 0.5) - 0.5);
  vec2 m = dot(m0, m0) < dot(m1, m1) ? m0 : m1;
  // (the medallion's ink printed a little out of register with the rest)
  vec2 mr = m - uLvB.w * vec2(0.014, 0.009);
  float r = length(m * vec2(1.0, 0.8)), rr = length(mr * vec2(1.0, 0.8)), an = atan(mr.y, mr.x);
  float rose = 1.0 - smoothstep(0.0, 0.01 + qpx, rr - 0.11 - 0.04 * cos(6.0 * an));
  float ring = mdLine(r - 0.05, 0.012, qpx) + mdLine(r - 0.17 - 0.015 * cos(12.0 * an), 0.01, qpx);
  float fib = mix(0.5, vnoise3(vec3(p.x * k * 60.0, p.y * k * 15.0, p.z * k * 30.0)), 1.0 - smoothstep(0.2, 0.6, qpx * 60.0));
  float emb = mix(0.5, 0.5 + 0.25 * (sin(q.x * 90.0) + sin(q.y * 90.0)), 1.0 - smoothstep(0.2, 0.6, qpx * 15.0));
  float se = min(sf, 1.0 - sf) * 2.0;
  float seam = uLvB.z * (1.0 - smoothstep(0.0, 0.002 + px, se));
  float lift = uLvB.z * (1.0 - smoothstep(0.0, 0.03, se)) * smoothstep(0.4, 0.7, vnoise3(vec3(pl.y * 1.5, strip, 2.0)));
  c.a = trellis; c.b = rose; c.c = ring; c.id = strip; c.e = vec3(fib, seam, emb);
  float ink = max(trellis, max(rose, ring));
  c.h = vec2(0.5 + 0.1 * lump + 0.4 * lift, 0.5 + uLvB.y * (0.3 * ink + 0.12 * (emb - 0.5)) + 0.12 * (fib - 0.5) - 0.5 * seam);
#elif defined(IN_CORK)
  // (pressed granules of many sizes, flat-topped, small voids between; pin holes in clusters; sheltered rectangles)
  float H = 0.0, id = 0.0;
  for (int L = 0; L < 2 * uDpOne; L++) {
    vec2 o;
    float fl = float(L);
    vec4 C = lvCell2(q * (1.0 + 1.3 * fl) + fl * 2.9, o);
    float e = C.y - C.x;
    float h = smoothstep(0.0, 0.12 + qpx * (1.0 + 1.3 * fl), e) * (0.75 + 0.25 * fract(C.z * 7.3)) + 0.05 * fl;
    if (h > H) { H = h; id = C.z; }
  }
  float voids = uLvB.z * (1.0 - smoothstep(0.0, 0.25, H));
  vec4 P = dpCell4(p * 14.0);
  float zone = smoothstep(0.5, 0.75, vnoise3(p * 1.4 + 6.0));
  float pin = zone * step(1.0 - 0.6 * uLvB.x, P.z) * (1.0 - smoothstep(0.07, 0.1 + px * 14.0, P.x)) * (1.0 - smoothstep(0.4, 0.9, px * 14.0));
  vec2 rc = floor(pl * 0.8 + 1.7), ro = fract(pl * 0.8 + 1.7) - 0.5;
  vec4 R = vec4(0.0, 0.0, hash31(vec3(rc, 8.0)), 0.0);
  vec2 hs = vec2(0.22 + 0.15 * fract(R.z * 3.1), 0.25 + 0.15 * fract(R.z * 5.7));
  ro -= 0.2 * (vec2(fract(R.z * 11.0), fract(R.z * 17.0)) - 0.5);
  vec2 dq = abs(ro) - hs;
  float sheet = step(1.0 - uLvB.y, fract(R.z * 9.1)) * (1.0 - smoothstep(-0.01, 0.01 + px, max(dq.x, dq.y)));
  c.a = H; c.b = pin; c.c = sheet; c.id = id; c.e = vec3(voids, zone, 0.0);
  c.h = vec2(0.5 + 0.12 * lump, 0.25 + 0.4 * H - 0.25 * voids - 0.6 * pin);
#endif
  lvLast = c;
  return c;
}
vec2 lvHeight(vec3 p, float px) { return lvAt(p, px).h; }
`;

/** Solid lvColour(p, px, crevice, n, v): the colour, roughness and metal at p; the coat's gloss and the glint. */
export const INTERIOR_COLOUR = /* glsl */ `
Solid lvColour(vec3 p, float px, float crevice, vec3 n, vec3 v) {
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
  Lv c = lvAt(p, px);
  Solid s = solidInit(uLvK0, uLvC.x);
  vec2 pl = lvTurn(lvPlane(p)), q = pl * k;
  float h1 = fract(c.id * 13.7), h2 = fract(c.id * 7.3);
  float mott = 0.6 * vnoise3(p * 1.3 + 2.0) + 0.4 * vnoise3(p * 4.1);
  vec3 col = uLvK0;
  float rough = uLvC.x;
#if defined(IN_CONCRETE)
  // (mottled paste; each fine aggregate its own stone; sand specks; burnished arcs darker and glossier; cracks and
  // pinholes dark)
  col = uLvK0 * (0.92 + 0.22 * (mott - 0.5) * (0.5 + var));
  vec3 ag = mix(uLvK1, uLvK2, h1 * h1) * (0.75 + 0.5 * h2);
  col = mix(col, ag, c.a);
  col = mix(col, fract(c.e.z * 5.1) < 0.6 ? uLvK3 : uLvK2, 0.7 * c.e.y * (1.0 - c.a));
  col *= 1.0 - 0.14 * c.b;
  col = mix(col, uLvK0 * 0.32, min(1.0, c.c * 0.9 + c.e.x * 0.8));
  rough = uLvC.x - 0.1 * c.b + 0.45 * c.e.x + 0.35 * c.c + 0.1 * (mott - 0.5) - 0.04 * c.a;
#elif defined(IN_EPOXY)
  // (the flakes under the clear coat, two layers at two depths, seen through it refracted: each layer looked up where
  // the refracted view meets it, so they slide against each other as the view moves)
  vec3 vt = v - n * dot(v, n);
  float vz = max(dot(v, n), 0.25);
  col = uLvK0 * (0.92 + 0.12 * (mott - 0.5));
  for (int L = 0; L < 2 * uDpOne; L++) {
    float fl = float(L);
    vec3 pp = p - vt / (vz * 1.5) * uLvB.y * 0.03 * (1.0 - 0.6 * fl);
    vec2 o;
    float fk = k * (1.0 + 0.4 * fl);
    vec4 C = lvCell2(lvTurn(lvPlane(pp)) * fk + fl * 5.1, o);
    if (fract(C.z * 3.7) > uLvB.x) continue;
    vec2 l = lvRot(o, 6.2832 * fract(C.z * 5.1)) / (0.3 + 0.25 * fract(C.z * 7.7));
    float d = max(abs(l.x) * 1.15, abs(l.y)) + 0.18 * abs(l.x + l.y * (fract(C.z * 9.0) - 0.5)) + 0.22 * (vnoise3(vec3(l * 2.5, C.z * 30.0)) - 0.5);
    float fm = 1.0 - smoothstep(0.8, 0.84 + px * fk * 3.0, d);
    float pick = fract(C.z * 13.1);
    vec3 fc = pick < 0.4 ? uLvK1 : (pick < 0.75 ? uLvK2 : uLvK3);
    col = mix(col, fc * (0.85 + 0.3 * fract(C.z * 17.0)), fm);
  }
  col = mix(col, col * 0.6, c.e.x);
  rough = uLvC.x;
  lvCoat = vec2(1.0, 0.25 * c.e.x);
#elif defined(IN_TILE)
  // (each tile's matrix a shade apart; chips by their stone; the grout darker and grey; spalled arrises paler; honed)
  float th = c.e.x;
  vec3 mtx = uLvK0 * (0.92 + 0.14 * (fract(th * 31.0) - 0.5) * (0.5 + var) + 0.08 * (c.e.y - 0.5));
  float pick = h1;
  vec3 ch = pick < 0.35 ? uLvK1 : (pick < 0.65 ? uLvK2 : (pick < 0.85 ? uLvK3 : mix(uLvK0, vec3(1.0), 0.6)));
  ch *= 0.82 + 0.36 * h2;
  col = mix(mtx, ch, c.b);
  vec3 grout = mix(uLvK0, vec3(0.45, 0.44, 0.42), 0.6) * (0.62 + 0.2 * c.e.y);
  col = mix(grout, col, c.a);
  col = mix(col * 1.08, col, c.c);
  rough = mix(0.92, uLvC.x - 0.06 * c.b + 0.06 * (c.e.y - 0.5) + 0.1 * (1.0 - c.c), c.a);
#elif defined(IN_LINO)
  // (each granule streak one of three colours, contrast as marbling asks; flecks; satin)
  float pick = h1;
  vec3 g = pick < 0.5 ? uLvK0 : (pick < 0.8 ? uLvK1 : uLvK2);
  g = mix(uLvK0, g, uLvB.x);
  col = mix(uLvK0, g, c.a * smoothstep(0.2, 0.5, fract(c.id * 5.3) + 0.2 * c.e.x)) * (0.94 + 0.12 * (c.e.x - 0.5));
  col = mix(col, uLvK3, 0.6 * smoothstep(0.7, 0.85, c.b));
  rough = uLvC.x + 0.06 * (mott - 0.5);
#elif defined(IN_VINYL)
  // (the printed grain: late wood darker, a knot, fine pores; the bevel darker; a satin wear layer)
  float pv = fract(c.id * 0.618) - 0.5;
  col = uLvK0 * (1.0 + 0.16 * pv * (0.4 + var) + 0.06 * sin(c.e.z * 0.7));
  col = mix(col, uLvK1, uLvB.x * (0.75 * c.b + 0.25 * smoothstep(0.6, 0.8, c.e.x)));
  col = mix(col, uLvK2, 0.7 * c.c);
  col = mix(col * 0.55, col, c.a);
  rough = uLvC.x + 0.1 * (c.b - 0.35) * uLvB.y;
#elif defined(IN_CHALK)
  // (the board, its ghosts and wiped haze in chalk grey, fresh chalk broken by the tooth; rubbed places smoother)
  col = uLvK0 * (0.95 + 0.1 * (mott - 0.5));
  vec3 haze = mix(uLvK0, uLvK1, 0.22);
  col = mix(col, haze, c.b * (0.55 + 0.45 * c.e.y));
  col = mix(col, mix(uLvK0, uLvK1, 0.35), c.a);
  float chalk = c.c * smoothstep(0.35, 0.6, c.e.x + 0.1);
  col = mix(col, uLvK1 * (0.85 + 0.2 * c.e.x), chalk);
  rough = uLvC.x - 0.15 * c.b * c.e.y + 0.15 * chalk;
#elif defined(IN_WHITE)
  // (white enamel; ghosts in the three inks, faint; wipe streaks a grey film; fresh ink; smudges and prints dull it)
  col = uLvK0 * (0.97 + 0.04 * (mott - 0.5));
  vec3 ink = h1 < 0.45 ? uLvK1 : (h1 < 0.75 ? uLvK2 : uLvK3);
  col = mix(col, mix(uLvK0, ink, 0.4), c.a);
  col = mix(col, col * vec3(0.9, 0.91, 0.93), c.b * (0.4 + 0.6 * c.e.y));
  col = mix(col, ink, c.c);
  vec2 fo;
  vec4 F = lvCell2(pl * 2.0 + 4.0, fo);
  vec2 fl = lvRot(fo, 6.2832 * F.z) / vec2(0.09, 0.12);
  float fr = length(fl);
  float print = step(0.6, fract(F.z * 7.3)) * (1.0 - smoothstep(0.8, 1.0, fr)) * mix(0.5, 0.5 + 0.5 * sin(fr * 40.0 + fl.x * 6.0), 1.0 - smoothstep(0.2, 0.6, px * 2.0 * 40.0 * 0.12));
  rough = uLvC.x + 0.25 * print + 0.12 * c.b * c.e.y + 0.1 * c.c;
  lvCoat = vec2(1.0, 0.35 * print + 0.15 * c.b + 0.2 * c.c);
#elif defined(IN_SAND)
  // (grit each a shade apart, facets glinting; the bond darker and glossier; loading pale; the crease's paper)
  col = uLvK0 * (0.75 + 0.5 * h2 * (0.4 + var));
  vec3 bond = mix(uLvK1, uLvK2, 0.85 * c.b);
  col = mix(bond, col, c.a);
  col = mix(col, uLvK2 * 1.05, 0.8 * c.c * (1.0 - c.a));
  rough = mix(mix(0.45, 0.9, c.b), uLvC.x, c.a);
  vec3 g3 = vec3(c.e.xy, 0.0);
  lvGn = normalize(n + 1.4 * g3);
  lvGlint = uLvC.z * c.a * step(0.3, h1) * (1.0 - c.b);
#elif defined(IN_PAPER)
  // (the ground, the trellis and the medallion each in its own ink, the medallion's ink a little out of register; the
  // fibre; the seam's shadow)
  col = uLvK0 * (0.96 + 0.08 * (c.e.x - 0.5));
  col = mix(col, uLvK1, uLvB.x * c.a * (0.9 - 0.15 * mott));
  col = mix(col, uLvK2, uLvB.x * max(c.b, c.c) * (0.85 - 0.2 * mott));
  col = mix(col, uLvK3, 0.5 * c.c);
  col *= 1.0 - 0.5 * c.e.y;
  rough = uLvC.x - 0.1 * uLvB.y * max(c.a, c.b);
#elif defined(IN_CORK)
  // (each granule a shade of tan; voids dark; pin holes dark; the face faded paler but where paper sheltered it)
  col = mix(uLvK1, uLvK0, 0.4 + 0.6 * h2) * (0.85 + 0.3 * h1 * (0.4 + var));
  col = mix(col, uLvK2, 0.4 * step(0.85, h1));
  col = mix(col, uLvK2 * 0.5, c.e.x);
  col = mix(col * 1.15 + 0.04, col * 0.85, c.c);
  col = mix(col, vec3(0.03), c.b);
  rough = uLvC.x;
#endif
  // (the scuffs, shared: dark rubber strokes and dulled paths)
  vec2 sf = mdScuff(pl, px, uLvA.z);
  col = mix(col, vec3(0.035), 0.65 * sf.x);
  rough += 0.2 * sf.y + 0.15 * sf.x;
  lvCoat.y += 0.18 * sf.y + 0.12 * sf.x;
  s.color = col * (1.0 - 0.3 * crevice);
  s.rough = clamp(rough, 0.03, 1.0);
  return s;
}
`;
