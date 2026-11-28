// The dry store: sugar crystals, sea-salt flakes and hoppers, powders (ground coffee, cocoa, matcha) with clumps and
// a scoop's mark, and piles of small things (coffee beans, rice and sesame, peppercorns, twisted tea leaves, penne),
// cinnamon quills and vanilla pods. Worked out in the object's own coordinates (LIVING, GROUND, FOOD, NOISE3 and the
// depth layer's DEPTH_PARS first), in the plane q = (x + 0.7 z, y - 0.45 z) turned to the direction, their relief drawn
// by the shared depth layer, which shadows each grain and bean on those under it and between them.
// Uniforms (living/material.ts, packed by pantry/params.ts and living/food.ts): uLvA (features per unit, variation,
// -, -), uLvB (the kind's four fields), uLvC (roughness, translucency, sparkle, -), uLvD (direction as cos, sin;
// glint exponent, -); colours uLvK0 (the body) to uLvK3.
// One define names the kind: PN_CRYSTALS, PN_FLAKES, PN_POWDER, PN_BEANS, PN_GRAINS, PN_PEPPER, PN_TEA, PN_PASTA,
// PN_QUILLS, PN_PODS.
//
// How piles are drawn: things lie in layers, each a grid of cells with one thing a cell, centred on a jittered point,
// turned its own way, its outline an ellipse (or a rounded square, or a teardrop); a later layer lies higher, turned
// and shifted, as things settle into a heap; the proudest thing at a point wins (as glsl/terrain.ts's pebbles and
// glsl/litter.ts's strands), and the gaps between are deep, so the depth layer shadows them.
// The kinds and where their looks come from:
//  - Sugar crystals: sucrose grows as monoclinic prisms, near-cubic in granulated sugar; each grain's flat faces mirror
//    a light at its own angle, so a heap glints grain by grain; clear, so light scatters through it and its bevels
//    look grey-blue (Hartel et al., "Confectionery Science and Technology", 2018, ch. on sugar crystallisation).
//  - Sea salt: flakes and hopper crystals, square pyramids hollowed in steps, grown at the brine's surface faster at
//    their edges than their middles (Desarnaud et al., "Hopper growth of salt crystals", J. Phys. Chem. Lett. 2018);
//    the steps' risers catching light.
//  - Powders: a heap in soft swells; small clumps where it caked; the scoop's mark, a smooth compressed hollow with a
//    raised rim and drag lines; ground coffee coarse, each particle its own roast; cocoa and matcha fine and velvety.
//  - Coffee beans: roasted seeds of Coffea, ellipsoids with one flat side cut by an S-shaped crease, a thread of pale
//    silverskin caught in it; darker and oilier the longer the roast (Illy & Viani, "Espresso Coffee", 2nd ed. 2005,
//    ch. on roasting).
//  - Rice and sesame: rice grains long ellipsoids, translucent, with a chalky core and the germ's notch at one end;
//    sesame seeds flat teardrops with a raised rim (Juliano, "Rice: Chemistry and Technology", 3rd ed. 2003).
//  - Peppercorns: dried drupes of Piper nigrum whose skin shrank onto the seed in a net of wrinkles (Ravindran,
//    "Black Pepper", 2000, ch. on processing); a few of another colour among them.
//  - Tea leaves: rolled and dried leaves, twisted into wiry strands with spiral grooves; a share of golden tips (the
//    downy buds) among the dark leaves.
//  - Penne: tubes of durum pasta cut on the slant, ridged along their length (rigate), the bore dark at each end.
//  - Cinnamon quills: the inner bark of Cinnamomum, its outer bark scraped off, rolled into quills as it dries (Ravindran,
//    Nirmal Babu & Shylaja, "Cinnamon and Cassia", 2004): a bundle of quills seen end on, each cut end a double
//    scroll, the thin bark rolled in from both edges turn within turn, the gaps between dark; pale tan to cinnamon,
//    dusty and matte.
//  - Vanilla pods: cured fruits of Vanilla planifolia, flattened, wrinkled lengthwise and crinkled across, oily, with
//    a frost of vanillin crystals (givre) where they have sweated (Havkin-Frenkel & Belanger, "Handbook of Vanilla
//    Science and Technology", 2011).
// Written for this project from the sources cited; no third-party shader code.

import { LIVING } from './living';
import { GROUND } from './ground';
import { FOOD } from './food';

/** Lv lvAt(p, px): the kind's shapes, kept for the colour; lvHeight. */
export const PANTRY_HEIGHT = /* glsl */ `${LIVING}${GROUND}${FOOD}
vec2 pnLo = vec2(0.0);
// One layer of things in cells of q: each its own size (var), turned its own way, half length R el and half width
// R / el; box rounds its outline to a square, taper narrows it toward +x. Returns its dome (0 off), id, d (0 middle to
// 1 outline) and size; its local coordinates (-1..1) in lo.
vec4 pnLay(vec2 q, float seed, float R, float el, float box, float taper, float var, out vec2 lo) {
  vec2 b = floor(q), f = q - b;
  vec4 best = vec4(0.0);
  lo = vec2(0.0);
  for (int j = 0; j < 9; j++) {
    vec2 g = vec2(float(j % 3) - 1.0, float(j / 3) - 1.0);
    float h0 = hash31(vec3(b + g, seed)), h1 = fract(h0 * 17.13), h2 = fract(h0 * 41.71), h3 = fract(h0 * 93.7);
    vec2 o = f - (g + 0.5 + 0.6 * (vec2(h1, h2) - 0.5));
    float sz = 1.0 + var * (h3 - 0.5) * 0.6, s = R * sz;
    vec2 l = lvRot(o, 6.2832 * fract(h0 * 3.7)) / vec2(s * el, s / el);
    l.y /= mix(1.0, 1.0 - 0.55 * (l.x * 0.5 + 0.5), taper);
    float d = mix(dot(l, l), sqrt(lsq(l.x * l.x) + lsq(l.y * l.y)), box);
    if (d >= 1.0) continue;
    float ht = (0.8 + 0.25 * h1) * sz * mix(sqrt(1.0 - d), 1.0 - 0.3 * d, box);
    if (ht > best.x) { best = vec4(ht, h0, d, sz); lo = l; }
  }
  return best;
}
// Things heaped in three layers, each lying lift higher, turned and shifted; the proudest wins. Returns (its height
// over the floor, id, d, layer), its local coordinates in lo.
vec4 pnHeap(vec2 q, float R, float el, float box, float taper, float lift, out vec2 lo) {
  vec4 best = vec4(0.0, 0.0, 1.0, -1.0);
  lo = vec2(0.0);
  for (int L = 0; L < 3 * uDpOne; L++) {
    float fl = float(L);
    vec2 l;
    vec4 s = pnLay(lvRot(q, 0.9 * fl) + fl * vec2(0.37, 0.61), 1.7 + fl * 3.1, R, el, box, taper, uLvA.y, l);
    float h = s.x > 0.0 ? fl * lift + s.x : 0.0;
    if (h > best.x) { best = vec4(h, s.y, s.z, fl); lo = l; }
  }
  return best;
}
// One layer of strands in cells of q: each its length len and half width wid (cells), turned any way, bent by bend,
// tapering at its ends; its ends cut on the slant by skew. Returns (its dome, t along 0..1, v across -1..1, id).
vec4 pnStrand(vec2 q, float len, float wid, float bend, float skew, float seed) {
  vec2 b = floor(q), f = q - b;
  vec4 best = vec4(0.0);
  float reach = lsq(0.5 * len + 2.0 * wid + 0.3);
  for (int j = 0; j < 9; j++) {
    vec2 g = vec2(float(j % 3) - 1.0, float(j / 3) - 1.0);
    float h0 = hash31(vec3(b + g, seed)), h1 = fract(h0 * 17.13), h2 = fract(h0 * 41.71);
    vec2 o = f - (g + 0.5 + 0.5 * (vec2(h1, h2) - 0.5));
    if (dot(o, o) > reach) continue;
    float a = 6.2832 * fract(h0 * 93.7);
    vec2 dd = vec2(cos(a), sin(a)), nn = vec2(-dd.y, dd.x);
    float L = len * (0.75 + 0.35 * h1), x = dot(o, dd) / L, t = x + 0.5;
    float W = wid * (0.8 + 0.4 * h2);
    float v = (dot(o, nn) - bend * (fract(h0 * 5.3) - 0.5) * L * (x * x - 0.08)) / W;
    t += skew * v * W / L;
    if (t < 0.0 || t > 1.0 || abs(v) >= 1.0) continue;
    float ht = 0.75 + 0.3 * h2 + 0.3 * sqrt(1.0 - v * v);
    if (ht > best.x) best = vec4(ht, t, v, h0);
  }
  return best;
}
// Rods lying side by side along x in two layers, the upper sparse and turned a little: across (-1..1), t along, id,
// layer; their profile pow(1 - x^2, ex), tapered toward their ends when taper is 1; seg their length.
vec4 pnRods(vec2 q, float seg, float ex, float taper, out float hgt) {
  vec4 best = vec4(0.0, 0.0, 0.0, -1.0);
  hgt = 0.0;
  for (int L = 0; L < 2 * uDpOne; L++) {
    float fl = float(L);
    vec2 ql = lvRot(q, 0.06 * fl) + fl * vec2(1.3, 0.5);
    float rv = ql.y + 0.3 * vnoise3(vec3(ql.x * 0.15, fl, 1.0)), row = floor(rv), fr = rv - row - 0.5;
    float hr = hash31(vec3(row, 5.0, fl));
    float sx = ql.x / (seg * (0.8 + 0.4 * hr)) + 7.0 * hr, t = fract(sx), hs = hash31(vec3(row, floor(sx), fl + 2.0));
    if (fl > 0.5 && hs > 0.45) continue;
    float w = (0.42 + 0.08 * hr) * mix(1.0, pow(dpSat(sin(3.1416 * t)), 0.45), taper);
    float x = fr / max(w, 1e-3);
    float gap = taper > 0.5 ? 1.0 : smoothstep(0.0, 0.02, t) * smoothstep(1.0, 0.98, t);
    if (abs(x) >= 1.0 || gap <= 0.0) continue;
    float h = (0.2 + 0.55 * fl + 0.45 * pow(1.0 - x * x, ex) * (0.85 + 0.3 * hs)) * gap;
    if (h > hgt) { hgt = h; best = vec4(x, t, hs, fl); }
  }
  return best;
}
Lv lvAt(vec3 p, float px) {
  if (vec4(p, px) == lvKey) return lvLast;
  lvKey = vec4(p, px);
  Lv c = lvNew();
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
  vec2 pl = lvPlane(p), q = lvTurn(pl) * k, l = vec2(0.0);
  float mound = dpLumps(p * k * 0.12, px * k * 0.12) - 0.5;
#if defined(PN_CRYSTALS)
  // (near-cubic grains, each a flat face tilted its own way and bevelled at its edges)
  vec4 s = pnHeap(q, 0.4, 1.1, 1.0, 0.0, 0.22, l);
  vec2 tv = vec2(fract(s.y * 17.1), fract(s.y * 29.3)) - 0.5;
  float on = step(0.0, s.w);
  float bev = smoothstep(0.55, 1.0, s.z);
  float top = s.w * 0.22 + 0.8 + 0.35 * dot(l, tv) - 0.25 * bev;
  c.a = on; c.b = bev; c.id = s.y; c.e = vec3(tv, s.w);
  c.h = vec2(0.1 + 0.28 * mix(0.0, top, on) + 0.5 * uLvB.x * mound, 0.5 + 0.1 * on * (vnoise3(p * k * 8.0) - 0.5));
#elif defined(PN_FLAKES)
  // (hopper crystals, square and stepped down toward the middle, and thin broken flakes)
  vec4 s = pnHeap(q, 0.46, 1.0, 1.0, 0.0, 0.14, l);
  float on = step(0.0, s.w);
  float hop = step(fract(s.y * 3.3), uLvB.x);
  float cheb = max(abs(l.x), abs(l.y)), ns = 4.0 + floor(3.0 * fract(s.y * 7.1));
  float ts = cheb * ns, tw = 0.12 + qpx * ns * 3.0;
  float riser = smoothstep(1.0 - tw, 1.0, fract(ts));
  float terr = (floor(ts) + riser) / ns;
  vec2 tv = vec2(fract(s.y * 17.1), fract(s.y * 29.3)) - 0.5;
  float hopH = 0.3 + 0.65 * terr;
  float flakeH = 0.55 + 0.4 * dot(l, tv) + 0.05 * vnoise3(vec3(l * 3.0, s.y * 20.0));
  float top = s.w * 0.14 + mix(flakeH, hopH, hop);
  c.a = on; c.b = hop * riser * (1.0 - smoothstep(0.2, 0.5, qpx * ns * 3.0)); c.id = s.y; c.e = vec3(tv, terr);
  c.h = vec2(0.1 + 0.4 * on * top + 0.5 * mound, 0.5 + 0.08 * on * (vnoise3(p * k * 9.0) - 0.5));
#elif defined(PN_POWDER)
  // (soft swells; clumps; the scoop's hollow, smooth, rimmed and dragged; particles as coarse as grain asks)
  float sw = dpLumps(p * k * 0.35, px * k * 0.35);
  vec4 C = dpCell4(p * k * 2.2 + 2.0);
  float clump = uLvB.y * smoothstep(0.32, 0.04, C.x + 0.18 * (fract(C.z * 13.1) - 0.5)) * step(0.72, C.z) * (0.4 + 0.6 * fract(C.z * 7.0)) * (1.0 - smoothstep(0.2, 0.6, qpx * 2.2));
  vec2 o;
  vec4 S = lvCell2(pl * k * 0.4 + 0.7, o);
  vec2 so = lvRot(o, 6.2832 * fract(S.z * 3.7)) / vec2(0.5, 0.3);
  float sd = length(so), sc = step(fract(S.z * 5.3), uLvB.z);
  float scoop = sc * sqrt(dpSat(1.0 - sd * sd));
  float rim = sc * exp(-lsq((sd - 1.08) / 0.14));
  float drag = sd < 1.0 && sc > 0.0 ? (vnoise3(vec3(so.x * 2.0, so.y * 26.0, S.z * 9.0)) - 0.5) * (1.0 - smoothstep(0.2, 0.6, qpx * 10.0)) : 0.0;
  // (the particles' cells only where they are coarse enough to show)
  vec4 G = vec4(0.5, 0.5, fract(S.z * 31.0), 0.0);
  if (uLvB.x > 0.3) G = dpCell4(p * k * 26.0 + 5.0);
  float gr = mix(0.5, smoothstep(0.55, 0.15, G.x), 1.0 - smoothstep(0.2, 0.6, qpx * 26.0));
  float smooth0 = 1.0 - 0.85 * scoop;
  c.a = scoop; c.b = clump; c.c = rim; c.id = G.z; c.e = vec3(gr, sw, smoothstep(0.2, 0.6, qpx * 26.0));
  c.h = vec2(0.55 + 1.4 * (sw - 0.5) - 0.45 * scoop + 0.12 * rim + 0.22 * clump * smooth0,
             0.5 + smooth0 * (0.5 * uLvB.x * (gr - 0.5) + (uLvB.x > 0.3 ? 0.0 : 0.25 * (mix(0.5, vnoise3(p * k * 60.0), 1.0 - smoothstep(0.25, 0.6, qpx * 60.0)) - 0.5))) + 0.12 * drag);
#elif defined(PN_BEANS)
  // (ellipsoids, a share lying flat side up with the S-shaped crease)
  vec4 s = pnHeap(q, 0.44, 1.32, 0.0, 0.0, 0.32, l);
  float on = step(0.0, s.w), fl = step(1.0 - uLvB.x, fract(s.y * 5.7));
  float prof = mix(sqrt(1.0 - s.z), 0.85 * pow(1.0 - s.z, 0.3), fl);
  float cy = l.y - 0.22 * sin(l.x * 2.6 + s.y * 6.0) * (1.0 - l.x * l.x);
  float cw = 0.07 + qpx * 3.0;
  float crease = fl * (1.0 - smoothstep(0.0, cw, abs(cy))) * (1.0 - smoothstep(0.6, 0.92, abs(l.x)));
  float top = s.w * 0.32 + prof * (0.85 + 0.2 * fract(s.y * 3.1)) - 0.35 * crease;
  c.a = on; c.b = crease; c.c = fl; c.id = s.y; c.e = vec3(cy, l.x, s.z);
  c.h = vec2(0.05 + 0.6 * on * top + 0.3 * mound, 0.5 + 0.06 * on * (vnoise3(p * k * 7.0) - 0.5));
#elif defined(PN_GRAINS)
  // (long grains or flat teardrops; rice with the germ's notch at one end, sesame with a raised rim)
  float el = sqrt(1.0 + 2.5 * uLvB.x);
  vec4 s = pnHeap(q, 0.36, el, 0.0, uLvB.y, 0.25, l);
  float on = step(0.0, s.w), r = sqrt(s.z);
  float prof = mix(pow(1.0 - s.z, 0.5), 0.55 * pow(1.0 - s.z, 0.22), uLvB.y);
  float rim = uLvB.y * smoothstep(0.72, 0.88, r) * (1.0 - smoothstep(0.9, 1.0, r));
  float notch = uLvB.z * smoothstep(0.42, 0.15, length((l - vec2(-0.82, 0.38)) * vec2(1.0, 1.4)));
  float top = s.w * 0.25 + prof + 0.08 * rim - 0.22 * notch;
  c.a = on; c.b = rim; c.c = notch; c.id = s.y; c.e = vec3(l, s.z);
  c.h = vec2(0.05 + 0.55 * on * top + 0.3 * mound, 0.5 + on * 0.1 * (cos(l.y * 9.4) * (1.0 - uLvB.y) + uLvB.y * (vnoise3(vec3(l * 6.0, s.y * 30.0)) - 0.5)) * (1.0 - smoothstep(0.2, 0.6, qpx * 12.0)));
#elif defined(PN_PEPPER)
  // (round corns, each wrinkled in its own net)
  vec4 s = pnHeap(q, 0.42, 1.05, 0.0, 0.0, 0.35, l);
  float on = step(0.0, s.w);
  vec2 wo;
  vec4 W = lvCell2(l * 4.2 + s.y * 37.0, wo);
  float rd = 1.0 - smoothstep(0.0, 0.12 + qpx * 11.0, W.y - W.x);
  float dome = sqrt(1.0 - s.z);
  float wr = uLvB.x * (rd - 0.4 + 0.3 * (W.x - 0.4)) * smoothstep(0.0, 0.5, dome) * (1.0 - smoothstep(0.2, 0.6, qpx * 11.0));
  float top = s.w * 0.35 + dome * (0.9 + 0.2 * fract(s.y * 3.1)) + 0.06 * wr;
  c.a = on; c.b = rd; c.c = step(1.0 - uLvB.y, fract(s.y * 7.9)); c.id = s.y; c.e = vec3(dome, W.x, 0.0);
  c.h = vec2(0.05 + 0.6 * on * top + 0.3 * mound, 0.5 + on * 0.4 * wr);
#elif defined(PN_TEA)
  // (twisted strands in three layers; spiral grooves along each)
  float H = 0.0, along = 0.0, across = 0.0, id = 0.0, lay = -1.0;
  for (int L = 0; L < 3 * uDpOne; L++) {
    float fl = float(L);
    vec4 s = pnStrand(lvRot(q, 1.1 * fl) + fl * vec2(0.37, 0.61), 1.9, 0.17, 0.6, 0.0, 2.3 + fl * 3.1);
    float h = s.x > 0.0 ? 0.3 + 0.3 * fl + 0.45 * s.x : 0.0;
    if (h > H) { H = h; along = s.y; across = s.z; id = s.w; lay = fl; }
  }
  float tw = abs(sin(3.1416 * (along * 9.0 + across * uLvB.x * 1.5 + id * 5.0))) * (1.0 - smoothstep(0.2, 0.6, qpx * 6.0));
  c.a = step(0.0, lay); c.b = along; c.c = across; c.id = id; c.e = vec3(tw, lay, 0.0);
  c.h = vec2(0.05 + 0.6 * H * (1.0 - 0.6 * lsq(lsq(2.0 * along - 1.0))) + 0.25 * mound, 0.5 + c.a * 0.3 * uLvB.x * (tw - 0.5));
#elif defined(PN_PASTA)
  // (tubes cut on the slant, in two layers; ridged along; the bore at each end)
  float H = 0.0, along = 0.0, across = 0.0, id = 0.0, lay = -1.0;
  float len = 1.2 + 1.2 * uLvB.y;
  for (int L = 0; L < 2 * uDpOne; L++) {
    float fl = float(L);
    vec4 s = pnStrand(lvRot(q, 1.3 * fl) + fl * vec2(0.41, 0.73), len, 0.27, 0.0, 0.45, 4.1 + fl * 2.9);
    float h = s.x > 0.0 ? 0.25 + 0.5 * fl + 0.4 * sqrt(1.0 - s.z * s.z) : 0.0;
    if (h > H) { H = h; along = s.y; across = s.z; id = s.w; lay = fl; }
  }
  float endd = min(along, 1.0 - along) * len;
  float bore = step(0.0, lay) * (1.0 - smoothstep(0.55, 0.68, abs(across))) * (1.0 - smoothstep(0.0, 0.12 + qpx, endd));
  float rib = uLvB.x * abs(sin(3.1416 * across * 4.0)) * (1.0 - smoothstep(0.2, 0.6, qpx * 10.0));
  c.a = step(0.0, lay); c.b = bore; c.c = across; c.id = id; c.e = vec3(rib, along, lay);
  c.h = vec2(0.05 + 0.6 * H - 0.45 * bore + 0.2 * mound, 0.5 - 0.35 * rib * c.a * (1.0 - bore));
#elif defined(PN_QUILLS) || defined(PN_PODS)
  float hg;
#if defined(PN_QUILLS)
  // (a bundle of cinnamon quills seen end on, as they are sold: each quill a thin sheet of bark rolled up as it dried
  // (Ravindran et al. 2004), so its cut end shows the sheet as a scroll. A Ceylon quill is rolled from both edges at
  // once, so its end is a double scroll: two Archimedean spirals, a half turn apart, winding in from the outer wall
  // toward a hollow middle, each turn the bark's thickness, the gaps between the turns dark. The quills are packed
  // side by side, each centred on a jittered point (Worley 1996) and as wide as its cell allows, each its own size,
  // turn and number of turns. The bark's cut ends stand proud and are rounded a little across; the gaps are deep.)
  hg = 0.0;
  vec2 qo;
  vec4 Q = lvCell2(q * 0.45 + 1.0, qo);
  float hr = Q.z;
  float R = 0.58 * (0.9 + 0.2 * fract(hr * 5.3));
  float r = length(qo), th = atan(qo.y, qo.x);
  float N = 0.8 + 0.5 * fract(hr * 7.9) * (0.5 + uLvB.x);
  float a = 0.62 * R / (N + 0.5);
  float tw = 0.26 * a;
  float dw = 9.0, side = 0.0;
  for (int j = 0; j < 2; j++) {
    // (each spiral: its turn m at this angle, and the distance in r to it, kept only along the N turns it makes)
    float ph = fract((th + 6.2832 * fract(hr * 3.7) + 3.1416 * float(j)) / 6.2832);
    float u = (R - r) / a - ph;
    float m = clamp(floor(u + 0.5), 0.0, N - 1.0);
    float sp = m + ph;
    float d = abs(u - m) * a;
    d = sp > N ? 9.0 : d;
    if (d < dw) { dw = d; side = u - m; }
  }
  float wall = smoothstep(tw + qpx * 0.45, 0.4 * tw, dw);
  float cut = max(wall, 0.0) * step(r, R + tw);
  float inQ = 1.0 - smoothstep(R, R + tw + qpx, r);
  float hw = sqrt(dpSat(1.0 - lsq(dw / (tw + 1e-4))));
  float keepF = 1.0 - smoothstep(0.25, 0.7, qpx * 12.0);
  float fib = 0.5 + keepF * 0.5 * (vnoise3(vec3(q * 9.0, hr * 9.0)) - 0.5);
  float chk = uLvB.y * smoothstep(0.65, 0.8, vnoise3(vec3(q * 3.0, 5.0))) * cut * (1.0 - smoothstep(0.2, 0.6, qpx * 20.0)) * step(0.5, fract(hr * 13.1));
  c.a = inQ; c.b = step(0.0, side) * cut; c.c = chk; c.id = hr; c.e = vec3(cut, r / R, fib);
  c.h = vec2(0.08 - 0.05 * inQ * (1.0 - r / R) + 0.65 * cut * (0.85 + 0.15 * hw) * (0.9 + 0.2 * fract(hr * 11.0)) + 0.05 * mound,
             0.5 + 0.5 * (fib - 0.5) * cut - 0.3 * chk);
#else
  // (flattened pods side by side, pointed at their ends; wrinkled along, crinkled across; frost in places)
  vec4 r = pnRods(q, 7.0, 0.3, 1.0, hg);
  float wr = sin(3.1416 * (r.x * 3.5 + 0.8 * vnoise3(vec3(r.y * 6.0, r.z * 30.0, 1.0)))) * (1.0 - smoothstep(0.2, 0.6, qpx * 2.5));
  float cr = sin(6.2832 * (r.y * 7.0 * 2.5 + 1.5 * vnoise3(vec3(r.y * 12.0, r.x * 2.0, r.z * 9.0)))) * (1.0 - smoothstep(0.2, 0.6, qpx * 3.0));
  vec4 F = dpCell4(p * k * 25.0 + 3.0);
  float frost = uLvB.y * smoothstep(0.55, 0.8, vnoise3(p * k * 0.8 + 5.0) + 0.3 * vnoise3(p * k * 3.0)) * smoothstep(0.28, 0.12, F.x) * step(0.5, F.z) * (1.0 - smoothstep(0.2, 0.6, qpx * 25.0)) * step(0.0, r.w);
  c.a = step(0.0, r.w); c.b = frost; c.c = wr; c.id = r.z; c.e = vec3(r.x, r.y, cr);
  c.h = vec2(0.05 + 0.8 * hg + uLvB.x * 0.05 * wr + 0.15 * mound, 0.5 + uLvB.x * 0.25 * cr + 0.35 * frost);
#endif
#endif
  pnLo = l;
  lvLast = c;
  return c;
}
vec2 lvHeight(vec3 p, float px) { return lvAt(p, px).h; }
`;

/** Solid lvColour(p, px, crevice, n, v): the colour, roughness and metal at p, and the glint. */
export const PANTRY_COLOUR = /* glsl */ `
Solid lvColour(vec3 p, float px, float crevice, vec3 n, vec3 v) {
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
  Lv c = lvAt(p, px);
  Solid s = solidInit(uLvK0, uLvC.x);
  float h1 = fract(c.id * 13.7), h2 = fract(c.id * 7.3);
  float fine = mix(0.5, vnoise3(p * k * 30.0), 1.0 - smoothstep(0.2, 0.6, qpx * 30.0)) - 0.5;
  vec3 floorC = uLvK0 * 0.25;
  vec3 col = uLvK0;
#if defined(PN_CRYSTALS) || defined(PN_FLAKES)
  // (clear white grains, each a shade apart; bevels and risers grey-blue or bright; the gaps between dark; a glint
  // from each grain's face)
  col = uLvK0 * (0.82 + 0.3 * h2 * (0.5 + var));
#if defined(PN_CRYSTALS)
  col = mix(col, uLvK1, 0.6 * c.b);
#else
  col = mix(col, uLvK0 * 1.15, 0.7 * c.b);
  col = mix(col, uLvK1, 0.3 * (1.0 - c.e.z) * step(0.5, fract(c.id * 3.3)));
#endif
  col = mix(floorC, col, c.a);
  s.rough = uLvC.x;
  lvGn = normalize(n + vec3(1.3 * c.e.xy, 0.0));
  lvGlint = uLvC.z * c.a * step(0.25, h1) * (1.0 - 0.6 * c.b);
#elif defined(PN_POWDER)
  // (the powder's own tone in soft patches; coarse particles each their own roast; clumps and the scoop's floor
  // darker and smoother where pressed)
  float pt = c.e.y - 0.5;
  col = uLvK0 * (1.0 + 0.15 * pt * var + 0.06 * fine);
  float gv = (1.0 - c.e.z) * uLvB.x;
  col = mix(col, h2 < 0.5 ? uLvK1 : uLvK2, gv * smoothstep(0.4, 0.8, c.e.x) * (0.4 + 0.6 * fract(c.id * 5.1)));
  col = mix(col, uLvK1, 0.35 * c.a + 0.25 * c.b);
  col *= 1.0 - 0.3 * crevice;
  s.rough = mix(uLvC.x, uLvC.x - 0.25, c.a);
#elif defined(PN_BEANS)
  // (each bean its own roast; the crease dark with a thread of pale silverskin; oily)
  col = uLvK0 * (0.75 + 0.5 * h2 * (0.4 + var)) * (1.0 + 0.1 * fine);
  float chaff = c.c * (1.0 - smoothstep(0.0, 0.035 + qpx * 3.0, abs(c.e.x))) * (1.0 - smoothstep(0.4, 0.8, abs(c.e.y)));
  col = mix(col, uLvK1, c.b * 0.8);
  col = mix(col, uLvK2, chaff * 0.85);
  col = mix(floorC, col, c.a);
  float oil = uLvB.y * smoothstep(0.4, 0.7, vnoise3(p * k * 2.0 + c.id * 20.0) + 0.2);
  s.rough = mix(uLvC.x, 0.18, oil) + 0.3 * chaff;
#elif defined(PN_GRAINS)
  // (rice: translucent, a chalky core, the notch a shade off; sesame: cream, its rim darker, a few dark seeds)
  float r = sqrt(c.e.z);
  col = uLvK0 * (0.9 + 0.2 * h2 * (0.4 + var) + 0.05 * fine);
  col = mix(col, uLvK1, (1.0 - uLvB.y) * 0.5 * smoothstep(0.75, 0.2, r) + c.b * 0.6);
  col = mix(col, uLvK2, 0.7 * c.c);
  col = mix(col, uLvK2 * 0.5, step(1.0 - 0.08 * var, h1) * uLvB.y);
  col = mix(floorC, col, c.a);
  s.rough = uLvC.x;
#elif defined(PN_PEPPER)
  // (near-black corns, the ridges of their wrinkles greyer; a share of another colour)
  vec3 base = mix(uLvK0, uLvK2, c.c) * (0.8 + 0.4 * h2 * (0.3 + var));
  col = mix(base, base * 0.6 + uLvK1 * 0.5, 0.6 * c.b) * (1.0 + 0.15 * fine);
  col = mix(floorC, col, c.a);
  s.rough = uLvC.x;
#elif defined(PN_TEA)
  // (dark leaves, each a shade apart, the twist's ridges catching light; golden tips)
  float tip = step(1.0 - uLvB.y, h1);
  col = mix(uLvK0 * (0.7 + 0.6 * h2 * (0.3 + var)), uLvK1 * (0.8 + 0.3 * h2), tip);
  col = mix(col, uLvK2, 0.25 * (1.0 - tip) * step(0.6, fract(c.id * 4.1)));
  col *= 0.8 + 0.35 * c.e.x;
  col = mix(floorC, col, c.a);
  s.rough = mix(uLvC.x, 0.7, tip);
#elif defined(PN_PASTA)
  // (pale gold, the ribs' crests lighter; the bore dark; flecks)
  col = uLvK0 * (0.9 + 0.15 * h2 * (0.4 + var) + 0.06 * fine) * (1.0 + 0.12 * c.e.x);
  col = mix(col, uLvK1, 0.8 * c.b);
  col = mix(floorC, col, c.a);
  s.rough = uLvC.x;
#elif defined(PN_QUILLS)
  // (the bark's cut ends pale tan to cinnamon, each quill a shade apart and paler toward its middle where the inner
  // bark is, a darker line along each turn's outer face (the skin of the bark); the gaps between turns and between
  // quills dark red-brown; a few checks dark; dusty and matte)
  float tq = hash31(vec3(c.id, 1.0, 1.0));
  vec3 cutC = mix(uLvK0 * 1.05, uLvK2, 0.2 + 0.45 * tq * (0.5 + var) + 0.25 * (1.0 - c.e.y) + 0.2 * (vnoise3(p * k * 1.5 + 3.0) - 0.5));
  cutC *= 0.85 + 0.3 * c.e.z;
  cutC = mix(cutC, uLvK0 * 0.7, 0.45 * c.b);
  vec3 gap = uLvK1 * mix(0.4, 0.22, c.a * smoothstep(0.9, 0.3, c.e.y));
  col = mix(gap, cutC, c.e.x);
  col = mix(col, uLvK1, 0.7 * c.c);
  s.rough = uLvC.x;
#elif defined(PN_PODS)
  // (dark brown, red-brown in places, the wrinkles' crests catching an oily light; frost white and glinting)
  col = mix(uLvK0, uLvK1, 0.5 * smoothstep(0.4, 0.8, vnoise3(p * k * 1.2 + c.id * 9.0))) * (0.85 + 0.3 * h2 * var) * (0.85 + 0.2 * c.c);
  col *= 0.55 + 0.45 * sqrt(dpSat(1.0 - c.e.x * c.e.x));
  col = mix(col, uLvK2, c.b);
  col = mix(floorC, col, c.a);
  s.rough = mix(uLvC.x, 0.6, c.b);
  float fz = fract(c.id * 31.0 + floor(p.x * k * 25.0) * 0.13);
  lvGn = normalize(n + 1.2 * (fract(fz * vec3(17.1, 31.7, 47.3)) - 0.5));
  lvGlint = uLvC.z * c.b;
#endif
  s.color = col * (1.0 - 0.3 * crevice);
  return s;
}
`;
