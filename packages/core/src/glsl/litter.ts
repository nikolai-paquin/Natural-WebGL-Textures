// Plant litter on the ground: a lawn's blades, straw, hay, the forest floor's fallen leaves, needles and twigs, peat
// and the tundra's low mat. Worked out in the object's own coordinates (LIVING, GROUND, NOISE3 and the depth layer's DEPTH_PARS first), in
// the plane q = (x + 0.7 z, y - 0.45 z) turned to the direction, their relief drawn by the shared depth layer, which
// shadows each strand and leaf on those under it.
// Uniforms (living/material.ts, packed by litter/params.ts): uLvA (features per unit, variation, -, -), uLvB (the
// kind's four fields), uLvC (roughness, translucency, sparkle, damp), uLvD (direction as cos, sin; glint exponent, -);
// colours uLvK0 (the body) to uLvK3.
// One define names the kind: LT_GRASS, LT_STRAW, LT_HAY, LT_LEAVES, LT_PEAT, LT_TUNDRA.
//
// How they are drawn: strands (blades, stalks, needles, fibres, twigs) lie in layers, each layer a grid of cells with
// one strand per cell, centred on a jittered point, turned about the main direction by the tangle, its length up to
// 2.4 cells, so the nine cells round a point hold every strand that can reach it; the highest strand at a point wins,
// a later layer lying on the earlier, as litter settles. A leaf is the same with an ovate outline.
// Where the looks come from:
//  - Grass: blades flat, tapering to a point, keeled along the midrib, leaning one way as a mown lawn does; younger
//    blades a brighter green, tips dried straw-yellow; light through the blades (Jacquemoud & Baret's PROSPECT, 1990,
//    on a leaf's transmittance being nearly its reflectance: hence the wrap); soil between.
//  - Straw: the dry, hollow stems of cereals, golden, waxy and glossy along their length (the cuticle's wax), with a
//    node every so often, a darker swollen ring; laid mostly one way as baled straw is; some split open flat.
//  - Hay: dried grass cut before it seeds, finer and tangled, still part green, with seed heads.
//  - Forest floor: leaves fallen in layers, each ovate with a midrib and veins, cupped as it dried, at every stage of
//    decay from fresh colour to skeleton-brown; needles and a few twigs among them; dark humus showing below
//    (Berg & McClaugherty, "Plant Litter", 2003, on litter layers and decay).
//  - Peat: partly decomposed plant matter laid down in waterlogged ground: a dark brown matrix full of fibres and
//    rootlets, pressed into layers, a spade's cut face smoothed and glistening wet (Clymo, "The limits to peat bog
//    growth", Phil. Trans. R. Soc. B 1984).
//  - Tundra: the arctic's low mat of mosses, lichens, dwarf shrubs and sedges over peat (Walker et al., "The
//    Circumpolar Arctic vegetation map", J. Veg. Sci. 16, 2005): moss in cushions; reindeer lichen (Cladonia) in pale
//    clumps of fine branches; the small leaves of crowberry, bilberry and bearberry turning red in autumn, a few
//    berries; cotton-grass's white heads standing over all.
// Written for this project from the sources cited; no third-party shader code.

import { LIVING } from './living';
import { GROUND } from './ground';

/** Lv lvAt(p, px): the kind's shapes, kept for the colour; lvHeight. */
export const LITTER_HEIGHT = /* glsl */ `${LIVING}${GROUND}
// One layer of strands at q (in cells): x its height (0 off any strand), y the place along it (0 root to 1 tip), z
// across it (-1..1), w its id; its direction in d. len its length, wid its half width, both in cells; tang how far it
// turns from the main direction (0 to 1 of a half turn); tap how far it tapers (1 to a point).
vec2 ltDir = vec2(1.0, 0.0);
vec4 ltLayer(vec2 q, float len, float wid, float tang, float tap, float seed, float leaf, float fat, out vec2 d) {
  vec2 b = floor(q), f = q - b;
  vec4 best = vec4(0.0);
  d = vec2(1.0, 0.0);
  // (no strand reaches farther from its centre than half its length and its width: cells beyond are passed over
  // before the turn is worked out)
  float reach = gsq(0.5 * len + 2.2 * wid * (1.0 + fat) + 0.05);
  for (int j = 0; j < 9; j++) {
    vec2 g = vec2(float(j % 3) - 1.0, float(j / 3) - 1.0);
    float h0 = hash31(vec3(b + g, seed)), h1 = fract(h0 * 17.13), h2 = fract(h0 * 41.71), h3 = fract(h0 * 93.7);
    vec2 o = q - (b + g + 0.5 + 0.5 * (vec2(h1, h2) - 0.5));
    if (dot(o, o) > reach) continue;
    float a = 3.1416 * tang * (h3 - 0.5) * 2.0;
    vec2 dd = vec2(cos(a), sin(a));
    float L = len * (0.7 + 0.3 * h1), t = dot(o, dd) / L + 0.5;
    if (t < 0.0 || t > 1.0) continue;
    float W = wid * (0.75 + 0.5 * h2) * (fract(h0 * 5.1) < fat ? 2.0 : 1.0) * mix(1.0, leaf > 0.5 ? 2.2 * sqrt(t) * (1.0 - t) * 1.6 : 1.0 - t * t * t, tap);
    float v = dot(o, vec2(-dd.y, dd.x)) / max(W, 1e-4);
    if (abs(v) >= 1.0) continue;
    float ht = 0.4 + 0.6 * h3 + 0.25 * sqrt(1.0 - v * v);
    if (ht > best.x) { best = vec4(ht, t, v, h0); d = dd; }
  }
  return best;
}
Lv lvAt(vec3 p, float px) {
  if (vec4(p, px) == lvKey) return lvLast;
  lvKey = vec4(p, px);
  Lv c = lvNew();
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
  vec2 q = lvTurn(lvPlane(p)) * k;
  float keep = 1.0 - smoothstep(0.03, 0.12, qpx);
  float soil = 0.2 + 0.1 * (vnoise3(p * 1.3) - 0.5);
  float H = soil, top = 0.0, along = 0.0, across = 0.0, id = 0.0, layer = -1.0;
  vec2 dir = vec2(1.0, 0.0);
#if defined(LT_GRASS) || defined(LT_STRAW) || defined(LT_HAY) || defined(LT_PEAT)
#if defined(LT_GRASS)
  float len = 2.3, wid = 0.13, tang = 0.12 + 0.35 * uLvB.y, tap = 1.0, lift = 0.2;
#elif defined(LT_STRAW)
  float len = 2.3, wid = 0.1, tang = uLvB.x, tap = 0.0, lift = 0.17;
#elif defined(LT_HAY)
  float len = 2.3, wid = 0.1, tang = uLvB.x, tap = 0.6, lift = 0.18;
#else
  float len = 1.6, wid = 0.04, tang = 0.9, tap = 0.5, lift = 0.05;
#endif
  // (layers of strands, each later one lying over the earlier and a little turned, as they settle)
#if defined(LT_PEAT)
  for (int L = 0; L < 2 * uDpOne; L++) {
#else
  for (int L = 0; L < 3 * uDpOne; L++) {
#endif
    float fl = float(L);
    vec2 ql = lvRot(q, 0.25 * fl * tang) + fl * vec2(0.37, 0.61);
    vec2 d;
    vec4 s = ltLayer(ql, len, wid, tang, tap, 1.7 + fl * 3.1, 0.0, 0.0, d);
    float h = s.x > 0.0 ? 0.25 + fl * lift + s.x * lift : 0.0;
#if defined(LT_GRASS)
    // (a blade rises from the ground toward its tip)
    h += s.x > 0.0 ? 0.18 * s.y : 0.0;
#endif
    if (h > H) { H = h; along = s.y; across = s.z; id = s.w; layer = fl; dir = lvRot(d, -0.25 * fl * tang); top = s.x; }
  }
#if defined(LT_PEAT)
  // (peat: the fibres sunk in the dark matrix, pressed into layers; the spade's cut face smoothing them)
  float band = vnoise3(vec3(q.x * 0.15, q.y * 1.2, 3.0)) * 0.7 + 0.3 * vnoise3(vec3(q.x * 0.5, q.y * 4.0, 5.0));
  float matrix = 0.45 + 0.25 * (band - 0.5) + 0.1 * (dpLumps(p * k * 0.4, px * k * 0.4) - 0.5);
  H = max(matrix, mix(matrix, H + 0.1, uLvB.x));
  c.e.z = band;
#endif
#elif defined(LT_LEAVES)
  // (two layers of leaves, needles and the odd twig between and over them)
  for (int L = 0; L < 2 * uDpOne; L++) {
    float fl = float(L);
    vec2 d;
    vec4 s = ltLayer(q * 0.55 + fl * vec2(0.41, 0.73), 1.5 + 0.3 * fl, 0.36, 1.0, 1.0, 4.3 + fl * 2.7, 1.0, 0.0, d);
    // (each leaf cupped as it dried: its edges lifted; a midrib and side veins raised)
    float vein = (1.0 - smoothstep(0.0, 0.07 + qpx, abs(s.z))) + 0.5 * dpLine(s.y * 7.0 + abs(s.z) * 2.2, 0.08, qpx * 7.0);
    float h = s.x > 0.0 ? 0.3 + 0.22 * fl + 0.08 * fract(s.w * 7.0) + 0.1 * s.z * s.z * (0.5 + fract(s.w * 3.0)) : 0.0;
    if (h > H) { H = h; along = s.y; across = s.z; id = s.w; layer = fl; dir = d; top = s.x; c.e.y = vein; }
  }
  vec2 d;
  // (needles, and twigs among them: a twig a needle's strand drawn twice as thick, standing higher)
  float twig = 0.25 * uLvB.y;
  vec4 n = ltLayer(lvRot(q, 1.1) * 1.3 + 5.0, 2.3, 0.03, 1.0, 0.2, 9.1, 0.0, twig, d);
  bool isTwig = fract(n.w * 5.1) < twig;
  float nh = n.x > 0.0 && (isTwig || fract(n.w * 3.3) < uLvB.x) ? (isTwig ? 0.6 + 0.2 * sqrt(1.0 - n.z * n.z) : 0.45 + 0.2 * n.x) : 0.0;
  if (nh > H) { H = nh; along = n.y; across = n.z; id = n.w; layer = isTwig ? 4.0 : 3.0; dir = d; top = n.x; }
#elif defined(LT_TUNDRA)
  // (a low mat over the peat: moss in cushions, reindeer lichen in clumps of fine branches, dwarf shrubs' small
  // leaves in patches with a few berries, cotton-grass heads standing over all; the peat bare in places; stones
  // heaved up in the middles of the frost polygons. Layers: 0 moss, 1 lichen, 2 leaf, 3 cotton, 4 berry, 5 stone.
  // Frost polygons: freezing ground contracts and cracks into polygons some metres across, ice wedges grow in the
  // cracks, so each polygon's rim and middle stand and its troughs sink and hold the wet; frost boils churn stones and
  // bare mineral soil up in the middles (Washburn, "Geocryology", 1979, ch. 5 and 6; Walker et al. 2008 on
  // patterned-ground vegetation). The wetter troughs carry moss and sedge, the drier raised middles lichen, shrubs and
  // stones. The plants' patches are not cut along a contour: each threshold is broken by two finer octaves of noise
  // shared by all, so where one gives way to another they interfinger at every size)
  float fA = vnoise3(vec3(q * 1.7, 11.0)), fB = mix(0.5, vnoise3(vec3(q * 4.3, 3.0)), keep);
  vec2 po;
  vec4 Pg = lvCell4(q * 0.33 + 1.7, po);
  float trough = 1.0 - smoothstep(0.0, 0.3, Pg.y - Pg.x + 0.12 * (fA - 0.5));
  float mid = 1.0 - smoothstep(0.15, 0.6, Pg.x);
  float cush = dpLumps(p * k * 0.35, px * k * 0.35);
  float n1 = 0.45 * vnoise3(vec3(q * 0.6, 1.0)) + 0.35 * fA + 0.2 * fB + 0.3 * trough - 0.15 * mid;
  float n2 = 0.45 * vnoise3(vec3(q * 0.9 + 7.3, 2.37)) + 0.35 * (1.0 - fA) + 0.2 * fB + 0.2 * mid - 0.25 * trough;
  float n3 = 0.45 * vnoise3(vec3(q * 0.8, 4.0)) + 0.35 * fA + 0.2 * (1.0 - fB) - 0.2 * trough;
  float mossF = smoothstep(0.3, 0.4, n1 + 0.4 * (uLvB.y - 0.5));
  float lichF = smoothstep(0.6, 0.7, n2 + 0.5 * (uLvB.x - 0.5));
  float shrubF = smoothstep(0.54, 0.62, n3 + 0.5 * (uLvB.z - 0.5));
  // (the polygons' relief under everything: middles up, troughs down)
  float relief = 0.1 * mid - 0.12 * trough;
  H += relief;
  // (moss: cushions with a fine bobbled top)
  float tuft = mix(0.5, 0.6 * vnoise3(p * k * 6.0 + 0.3) + 0.4 * vnoise3(p * k * 16.0 + 1.7), 1.0 - smoothstep(0.25, 0.6, qpx * 6.0));
  float mh = 0.26 + 0.3 * (cush - 0.5) + 0.1 * tuft + relief;
  if (mossF > 0.5 && mh > H) { H = mh; layer = 0.0; id = n1; c.e.y = tuft; }
  // (lichen: a clump of many small rounded branch tips)
  // (each part looked up only where its patch is: the patches are large, so neighbouring pixels branch alike)
  vec2 o;
  // (reindeer lichen seen from above is a mass of fine branch tips in rounded heads, like a cauliflower's: two
  // octaves of noise, the heads' tops gathered by a smoothstep, so it reads as a pale tangle rather than beads or
  // cells; at a patch's edge the tips thin out into the moss by the finer octave, so the edge frays)
  if (lichF > 0.2) {
    float l1 = vnoise3(vec3(q * 11.0, 4.0)), l2 = mix(0.5, vnoise3(vec3(q * 26.0, 6.0)), 1.0 - smoothstep(0.2, 0.6, qpx * 26.0));
    float knob = mix(0.6, smoothstep(0.2, 0.85, 0.6 * l1 + 0.4 * l2), 1.0 - smoothstep(0.2, 0.6, qpx * 11.0));
    float lh = 0.36 + 0.2 * smoothstep(0.5, 0.75, lichF + 0.3 * (cush - 0.5)) + 0.1 * knob + relief;
    if (lichF > 0.25 + 0.6 * l2 && lh > H) { H = lh; layer = 1.0; id = l1; c.e.y = knob; }
  }
  // (stones heaved up in the polygons' middles, half sunk, lichen-crusted; looked up only there)
  if (mid > 0.3) {
    vec2 so;
    vec4 St = lvCell4(q * 1.1 + 5.0, so);
    float sr = 0.22 + 0.16 * fract(St.z * 7.0);
    float sd = length(so * vec2(1.0, 1.0 + 0.4 * fract(St.z * 3.0))) / sr;
    float on = step(fract(St.z * 13.0), 0.7 * smoothstep(0.3, 0.8, mid));
    float sh = 0.42 + 0.3 * sqrt(dpSat(1.0 - sd * sd)) + 0.04 * fB + relief;
    if (on > 0.5 && sd < 1.0 && sh > H) { H = sh; layer = 5.0; id = St.z; across = sd; c.e.y = fB; }
  }
  vec2 d;
  for (int L = 0; L < 1; L++) {
    if (shrubF <= 0.2) break;
    float fl = float(L);
    vec4 lf = ltLayer(q * (5.0 + 0.7 * fl) + 3.0 + fl * vec2(0.37, 0.61), 1.1, 0.3, 1.0, 1.0, 6.3 + fl * 2.1, 1.0, 0.0, d);
    float fh = lf.x > 0.0 ? 0.46 + 0.06 * fl + 0.08 * fract(lf.w * 7.0) + 0.05 * lf.z * lf.z + relief : 0.0;
    if (shrubF > 0.25 + 0.6 * fract(lf.w * 9.7) && fh > H) { H = fh; layer = 2.0; along = lf.y; across = lf.z; id = lf.w; dir = d; top = lf.x; c.e.y = 0.0; }
  }
  // (a few berries among the leaves: round, where a leaf's place holds one instead)
  if (layer == 2.0 && fract(id * 7.0) < 0.06) { float bd = length(vec2(across, (along - 0.5) * 2.0)); if (bd < 1.0) { H += 0.06 * sqrt(1.0 - bd * bd); layer = 4.0; across = bd; } }
  // (cotton-grass heads, in the wet troughs mostly)
  vec4 Ct = lvCell4(q * 0.55 + 4.0, o);
  float cd = length(o + 0.05 * vec2(vnoise3(vec3(o * 40.0, Ct.z)) - 0.5, fB - 0.5)) / 0.09;
  if (fract(Ct.z * 5.0) < uLvB.w * (0.25 + 0.5 * trough) && cd < 1.0) { H = 0.7 + 0.15 * sqrt(1.0 - cd * cd) * (0.5 + 0.5 * vnoise3(p * k * 40.0)) + relief; layer = 3.0; id = Ct.z; across = cd; c.e.y = 0.0; }
  c.e.z = trough;
#endif
  c.a = along; c.b = across; c.c = layer; c.id = id; c.e.x = top;
  c.e.y = layer < 0.0 ? 0.0 : c.e.y;
  c.h = vec2(H, 0.5 + 0.25 * (mix(0.5, vnoise3(p * k * 6.0), 1.0 - smoothstep(0.25, 0.6, qpx * 6.0)) - 0.5) * (layer < 0.0 ? 1.0 : 0.3) + (layer >= 0.0 && layer < 2.5 ? 0.25 * c.e.y * keep : 0.0));
  lvLast = c;
  ltDir = dir;
  return c;
}
vec2 lvHeight(vec3 p, float px) { return lvAt(p, px).h; }
`;

/** Solid lvColour(p, px, crevice, n, v): the colour, roughness and metal at p. */
export const LITTER_COLOUR = /* glsl */ `
Solid lvColour(vec3 p, float px, float crevice, vec3 n, vec3 v) {
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
  Lv c = lvAt(p, px);
  Solid s = solidInit(uLvK0, uLvC.x);
  float t = c.a, x = c.b, h = fract(c.id * 13.7), on = step(0.0, c.c);
  vec3 ground = uLvK3 * (0.8 + 0.4 * vnoise3(p * k * 2.0)) * (1.0 - 0.4 * crevice);
  vec3 col = ground;
#if defined(LT_GRASS)
  // (each blade its own green, the younger brighter; the midrib paler; tips dried yellow; deeper blades in shade)
  vec3 g = mix(uLvK0, uLvK0 * vec3(1.25, 1.2, 0.8), var * h);
  g *= 0.9 + 0.2 * (1.0 - abs(x));
  g = mix(g, g * 1.25 + 0.03, 0.4 * (1.0 - smoothstep(0.0, 0.15, abs(x))));
  float dry = uLvB.x * smoothstep(0.45, 0.95, t + 0.4 * (fract(c.id * 5.1) - 0.5)) * step(0.4, fract(c.id * 9.1));
  g = mix(g, uLvK1, dry);
  col = g * (0.7 + 0.15 * c.c);
  s.rough = mix(uLvC.x, 0.75, dry);
#elif defined(LT_STRAW) || defined(LT_HAY)
  // (golden stalks, each a shade apart, rounded so darker at their sides; nodes darker rings; hay part green, with
  // seed heads)
  vec3 g = uLvK0 * (0.8 + 0.35 * h * var);
#if defined(LT_HAY)
  g = mix(g, uLvK1 * (0.8 + 0.4 * h), uLvB.y * step(0.55, fract(c.id * 3.7)));
  g = mix(g, uLvK2, 0.6 * step(0.92, fract(c.id * 7.9)));
#endif
  float node = (1.0 - smoothstep(0.0, 0.04 + qpx * 0.5, abs(fract(t * 2.0 + h) - 0.5) - 0.42)) * uLvB.z;
  g = mix(g, uLvK2 * 0.8, 0.6 * node);
  g *= 0.7 + 0.35 * sqrt(dpSat(1.0 - x * x));
  col = g * (0.75 + 0.12 * c.c);
  // (the stalk's direction back out of the turned plane)
  s.dir = vec3(ltDir.x * uLvD.x - ltDir.y * uLvD.y, ltDir.x * uLvD.y + ltDir.y * uLvD.x, 0.0);
  s.aniso = 0.6;
#elif defined(LT_TUNDRA)
  // (moss olive to gold-green and rusty brown where it has dried, its tufts' tips brighter; lichen pale grey-green,
  // darker between its branches; leaves green to russet and wine as the season turns, each its own; cotton-grass
  // white; berries dark red and glossy; stones grey, crusted with lichen in pale, black and orange spots; the troughs
  // darker and wetter)
  float h2 = fract(c.id * 7.3), mv = vnoise3(p * k * 0.5 + 2.0);
  vec3 moss = mix(uLvK0, uLvK0 * vec3(1.3, 1.1, 0.55), smoothstep(0.3, 0.8, mv));
  moss = mix(moss, vec3(0.3, 0.2, 0.1), 0.6 * smoothstep(0.55, 0.85, vnoise3(p * k * 1.7) + 0.3 * (mv - 0.5))) * (0.6 + 0.5 * c.e.y);
  vec3 lich = uLvK1 * (0.58 + 0.42 * c.e.y) * (0.85 + 0.3 * mv) * mix(vec3(0.92, 1.0, 0.98), vec3(1.08, 1.0, 0.8), c.id);
  vec3 leaf = mix(uLvK0 * vec3(0.8, 0.9, 0.7), mix(uLvK2, uLvK2 * vec3(0.8, 1.1, 1.3), fract(c.id * 5.1)) * (0.6 + 0.5 * h2), smoothstep(0.3, 0.7, fract(c.id * 3.3) + 0.3 * mv));
  leaf *= 0.85 + 0.25 * (1.0 - abs(x));
  vec3 berry = uLvK2 * vec3(1.1, 0.5, 0.6) * (1.0 - 0.4 * x);
  vec3 stone = vec3(0.11, 0.105, 0.1) * (0.75 + 0.4 * h2) * (0.7 + 0.6 * c.e.y) * (0.8 + 0.4 * vnoise3(p * k * 22.0));
  float crust = smoothstep(0.55, 0.75, vnoise3(p * k * 5.0 + c.id * 9.0));
  stone = mix(stone, h2 < 0.3 ? vec3(0.38, 0.16, 0.04) : h2 < 0.6 ? vec3(0.025, 0.025, 0.02) : vec3(0.3, 0.32, 0.22), 0.6 * crust);
  col = c.c < 0.5 ? moss : c.c < 1.5 ? lich : c.c < 2.5 ? leaf : c.c < 3.5 ? vec3(0.88, 0.87, 0.83) * (0.7 + 0.3 * vnoise3(p * k * 30.0)) * (0.75 + 0.25 * (1.0 - x * x)) : c.c < 4.5 ? berry : stone;
  col *= 1.0 - 0.25 * c.e.z;
  s.rough = c.c > 3.5 && c.c < 4.5 ? 0.25 : (c.c > 1.5 && c.c < 2.5 ? 0.45 : uLvC.x);
#elif defined(LT_LEAVES)
  // (leaves at every stage of decay from the palette's warm colours to dark brown; needles rust-brown; twigs grey-brown)
  float h2 = fract(c.id * 7.3);
  vec3 lf = h < 0.35 ? uLvK0 : h < 0.6 ? uLvK1 : h < 0.85 ? mix(uLvK0, uLvK2, 0.6) : uLvK0 * vec3(1.15, 1.05, 0.6);
  lf *= 0.6 + 0.55 * h2;
  // (each leaf blotched as it browns from its margin and along its veins)
  lf = mix(lf, uLvK2 * 0.7, 0.5 * smoothstep(0.55, 0.9, abs(c.b) + 0.4 * vnoise3(p * k * 6.0 + c.id * 20.0)) * fract(c.id * 3.9));
  float rot = uLvB.z * smoothstep(0.4, 0.8, vnoise3(p * k * 3.0 + c.id * 30.0));
  lf = mix(lf, lf * 0.45, rot);
  lf = mix(lf, lf * 1.15, 0.3 * c.e.y);
  col = c.c < 2.5 ? lf : c.c < 3.5 ? uLvK2 * (0.8 + 0.4 * h) : vec3(0.07, 0.05, 0.035) * (0.8 + 0.4 * h) * (0.6 + 0.4 * sqrt(dpSat(1.0 - x * x)));
  col *= 0.8 + 0.12 * min(c.c, 2.0);
#elif defined(LT_PEAT)
  // (dark matrix in layers; the fibres paler red-brown; a few bleached moss stems)
  vec3 m = uLvK0 * (0.75 + 0.5 * c.e.z);
  vec3 f = mix(uLvK1, uLvK2, step(0.85, h)) * (0.8 + 0.4 * fract(c.id * 5.7));
  col = mix(m, f, on * uLvB.x * 0.9);
  ground = m;
#endif
  s.color = mix(ground, col, on);
  // (damp in patches: darker and glossier, as wet things are; Lekner & Dorf 1988)
  float damp = uLvC.w * smoothstep(0.35, 0.75, vnoise3(p * 0.9 + 5.0) + 0.2);
  s.color = grWet(s.color, damp);
  s.rough = mix(s.rough, 0.35, damp);
  return s;
}
`;
