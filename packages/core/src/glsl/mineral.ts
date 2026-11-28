// Minerals as they are found and collected: a druse of pyrite cubes, bismuth's hopper crystals, a polished fluorite
// sphere, a cut geode, an etched iron meteorite, a lump of bituminous coal and cave flowstone. Worked out in the
// object's own coordinates (LIVING, LITHIC, CRACK, NOISE3 and the depth layer's DEPTH_PARS first), in the plane
// q = (x + 0.7 z, y - 0.45 z) turned to the direction, except the fluorite, read in three dimensions for the sphere.
// The geode's and the meteorite's cut lies on the slab's face (z over 0.13); its sides and back are the rind or the
// fusion crust. Their relief is drawn by the shared depth layer.
// Uniforms (living/material.ts, packed by mineral/params.ts): uLvA (features per unit, variation, -, -), uLvB (the
// kind's four fields), uLvC (roughness, translucency, glint, -), uLvD (direction as cos, sin; glint exponent, -);
// colours uLvK0 (the body) to uLvK3.
// One define names the kind: MN_PYRITE, MN_BISMUTH, MN_FLUORITE, MN_GEODE, MN_METEORITE, MN_COAL, MN_FLOWSTONE.
//
// Where the looks come from:
//  - Pyrite: cubes, often interpenetrating, of many sizes on a shale matrix, each face finely striated parallel to one
//    edge, the striations of neighbouring faces at right angles (the striation is the trace of the pyritohedron's
//    faces on the cube's: Dana's "Manual of Mineralogy", Klein & Hurlbut, 21st ed., Wiley 1993, on pyrite); brassy
//    metal, a blue-purple tarnish film on some faces, brown limonite where it has weathered.
//  - Bismuth (as grown from the melt): hopper crystals, the edges of each square face growing faster than its middle,
//    so each is a stair of square terraces stepping down into a hollow; an oxide skin
//    whose thickness changes terrace by terrace, so its interference colour does (gold, magenta, blue, green: Born &
//    Wolf, ch. 7). The hopper habit after Sunagawa, "Crystals: Growth, Morphology and Perfection", Cambridge 2005,
//    on skeletal growth.
//  - Fluorite: colour zones grown in planes, purple, green and clear, seen through the polished stone at more than one
//    depth; the octahedral cleavage (four directions) opening inside as flat cracks that flash white and rainbow when
//    they face the eye; a few cleavage traces reaching the surface; chips (Klein & Hurlbut 1993, on fluorite).
//  - Geode (cut and polished): a rough knobbly rind (on the sides), a shell of grey chalcedony banded as fortification
//    agate following the cavity's outline, then a wall of quartz points, white at their feet and amethyst toward their tips, round a dark hollow; the
//    points' faces glint (Moxon, "Agate: Microstructure and Possible Origin", Terra Publications 1996, on the
//    sequence chalcedony then macrocrystalline quartz filling a cavity).
//  - Iron meteorite (an octahedrite, cut and etched): the Widmanstätten pattern, plates of kamacite in three
//    directions (the octahedron's faces cut by the plane), each edged in bright taenite, the fields between them
//    filled with fine dark plessite; each plate its own etched tone, as its crystal's orientation takes the acid; a
//    few troilite nodules rimmed with schreibersite; brown rust spots; on the rest, the black fusion crust dimpled
//    with regmaglypts (Buchwald, "Handbook of Iron Meteorites", University of California Press 1975).
//  - Coal (bituminous): bands of bright glassy vitrain and dull grainy durain along the bedding; the cleat, two sets
//    of fractures across it at right angles, so it breaks into blocks that stand at different levels; conchoidal
//    ripples on the bright bands; calcite films in some cleats; a few pyrite flecks (Stach et al., "Stach's Textbook
//    of Coal Petrology", 3rd ed., Borntraeger 1982, on lithotypes and cleat).
//  - Flowstone: calcite laid by water running down a cave wall in thin layers, its surface stepped by small festooned
//    rims (microgours) convex downstream, shallow pools behind some, the layers cream to orange and brown with the
//    iron and organic matter carried in; wet and glistening, calcite crystals glinting (Hill & Forti, "Cave Minerals
//    of the World", 2nd ed., National Speleological Society 1997, on flowstone and rimstone).
// Written for this project from the sources cited; no third-party shader code.

import { LIVING } from './living';
import { LITHIC } from './lithic';
import { CRACK } from './crack';

/** Lv lvAt(p, px): the kind's shapes, kept for the colour; lvHeight. */
export const MINERAL_HEIGHT = /* glsl */ `${LIVING}${LITHIC}${CRACK}
Lv lvAt(vec3 p, float px) {
  if (vec4(p, px) == lvKey) return lvLast;
  lvKey = vec4(p, px);
  Lv c = lvNew();
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
  vec2 pl = lvTurn(lvPlane(p)), q = pl * k;
  float lump = dpLumps(p, px) - 0.5;
  vec2 o;
#if defined(MN_PYRITE) || defined(MN_BISMUTH)
  // (crystals in two layers of cells, the second smaller; each square turned by its id and tilted a little, so no two
  // faces catch the light alike; the higher wins where they overlap, as interpenetrating crystals do)
  float H = 0.1 + 0.2 * (lump + 0.5), best = 0.0, d0 = 2.0, st = 0.0, id = 0.0, lay = 0.0;
  vec2 rr = vec2(0.0);
  vec2 cw = 0.25 * vec2(vnoise3(vec3(q * 0.6, 2.0)), vnoise3(vec3(q * 0.6, 5.0)));
  for (int L = 0; L < 2; L++) {
    float fl = float(L), sL = 1.0 + 1.3 * fl;
    vec2 wq = q * sL + fl * 17.3 + cw * (1.0 + fl);
    vec4 C = lvCell2(wq, o);
    float hc = C.z;
    if (fract(hc * 5.7) > 0.3 + 0.7 * uLvB.x) continue;
    float hs = 0.26 + 0.24 * fract(hc * 3.1) * (0.4 + var);
    vec2 r = lvRot(-o, hc * 6.2832);
    vec2 tilt = 0.5 * (vec2(fract(hc * 13.1), fract(hc * 29.7)) - 0.5);
#if defined(MN_PYRITE)
    // (a cube lying on a face shows a square; one standing on a corner shows a hexagon of three faces round the
    // corner, each sloping away; the striations run parallel to one edge of each face)
    float d, top, sv;
    if (fract(hc * 4.3) < 0.45) {
      float an = atan(r.y, r.x), sec = floor((an + 3.1416) / 2.0944);
      float ua = sec * 2.0944 - 3.1416 + 1.0472;
      vec2 u = vec2(cos(ua), sin(ua));
      d = max(abs(r.x) * 0.866 + abs(r.y) * 0.5, abs(r.y)) / hs;
      top = (1.25 - 0.35 * fl) * hs - 0.8 * dot(r, u);
      sv = dot(r, vec2(-u.y, u.x)) + sec * 0.37;
      hc += sec * 0.01;
    } else {
      d = max(abs(r.x), abs(r.y)) / hs;
      top = (1.1 - 0.35 * fl) * hs + dot(r, tilt);
      sv = fract(hc * 7.3) > 0.5 ? r.x : r.y;
    }
    if (d >= 1.0) continue;
    st = sv;
#else
    float d = max(abs(r.x), abs(r.y)) / hs;
    if (d >= 1.0) continue;
    float top = (1.1 - 0.35 * fl) * hs + dot(r, tilt);
    // (the hopper: terraces stepping down into the middle, run on into a spiral; a raised lip at each terrace's edge)
    float N = 2.0 + 5.0 * uLvB.w * (0.6 + 0.4 * fract(hc * 7.7));
    float s = d * N + 0.15 * vnoise3(vec3(r * 3.0, hc));
    float fs = fract(s);
    top -= hs * 0.9 * (1.0 - floor(s) / N) - 0.05 * hs * smoothstep(0.7, 0.95, fs) * (1.0 - smoothstep(0.95, 1.0, fs));
    st = floor(s);
#endif
    // (the walls a little sloped, so the baked relief holds them without stair-steps)
    top = mix(H * 0.6, top * (1.0 - 0.2 * smoothstep(0.85, 0.95, d)), smoothstep(1.0, 0.95, d));
    if (top > best) { best = top; d0 = d; id = hc; lay = fl; rr = r; c.c = st; }
  }
  float on = step(1e-4, best);
#if defined(MN_PYRITE)
  c.c = mix(0.5, 0.5 + 0.5 * cos(c.c * (150.0 + 60.0 * fract(id * 9.1)) + 3.0 * vnoise3(vec3(rr * 9.0, id))), 1.0 - smoothstep(0.2, 0.6, qpx * (1.0 + 1.3 * lay) * 35.0));
#endif
  c.a = on; c.id = id; c.b = d0;
  c.e = vec3(lay, best, rr.x);
  float fine = 0.5;
  if (on < 0.5) fine += 0.12 * (lkGrit(vec3(q * 5.0, 1.0), qpx * 5.0) - 0.5);
#if defined(MN_PYRITE)
  fine += on * uLvB.y * 0.025 * (c.c - 0.5);
#else
  fine += on * 0.04 * c.c;
#endif
  c.h = vec2(max(H, 0.15 + 1.1 * best) + 0.05 * lump, fine);
#elif defined(MN_FLUORITE)
  // (polished: the large relief nearly flat; cleavage traces where a crack plane reaches the surface; chips)
  vec3 pp = p * k;
  float tr = 0.0;
  for (int i = 0; i < 2; i++) {
    vec3 N = normalize(vec3(i == 0 ? 1.0 : -1.0, 1.0, 1.0));
    float w = dot(pp, N) * 0.8 + float(i) * 0.37;
    float mask = smoothstep(0.62, 0.72, vnoise3(pp * 0.5 + float(i) * 9.0));
    tr = max(tr, mask * lkSheet(w, 0.015, qpx * 0.8));
  }
  vec4 Ch = dpCell4(p * 7.0);
  float chip = uLvB.w * step(fract(Ch.z * 11.0), 0.12) * (1.0 - smoothstep(0.15, 0.3, Ch.x));
  c.a = tr; c.b = chip;
  c.h = vec2(0.5 + 0.04 * lump, 0.5 - 0.25 * tr * uLvB.y - 0.5 * chip * smoothstep(0.3, 0.0, Ch.x) + 0.02 * (vnoise3(p * 40.0) - 0.5));
#elif defined(MN_GEODE)
  // (the cavity's outline a warped ellipse on the cut face; out of it the chalcedony shell in bands, its outer part
  // the host rock; the quartz wall; the hollow. On the sides and back, the knobbly rind)
  float cut = smoothstep(0.12, 0.15, p.z);
  vec2 d = pl / vec2(0.6, 0.78);
  float an = atan(d.y, d.x);
  float s = length(d) * (1.0 + 0.14 * (vnoise3(vec3(cos(an) * 1.5, sin(an) * 1.5, 3.0)) - 0.5) + 0.05 * (vnoise3(vec3(d * 4.0, 1.0)) - 0.5));
  float qz0 = 0.8, ag0 = qz0 + 0.12 + 0.35 * uLvB.x, ho = 0.2 + 0.25 * uLvB.z;
  s = mix(9.0, s, cut);
  // (the rind's knobs; the agate's bands parallel to the outline, thin and uneven)
  float rind = 1.0 - cut, knob = 0.5, grit = 0.5;
  if (rind > 0.0) {
    vec4 R = lvCell2(lvPlane(p) * 16.0 + p.z * 9.0, o);
    knob = sqrt(dpSat(1.0 - dot(o, o) * 2.2)) * (0.6 + 0.4 * vnoise3(p * 4.0));
    grit = lkGrit(p * 30.0, px * 30.0);
  }
  float bt = s * (40.0 + 20.0 * var) + 2.0 * vnoise3(vec3(d * 3.0, 2.0));
  float band = 0.5 + 0.5 * cos(bt * 6.2832) * (0.6 + 0.4 * vnoise3(vec3(floor(bt), 1.0, 4.0)));
  // (the quartz points: cells, each a six-faced pyramid; the wall falls into the hollow)
  float kq = 5.0 + 7.0 * (1.0 - uLvB.y);
  vec4 Q = vec4(0.0);
  float fa = 0.0, pyr = 0.0;
  if (s <= 0.8) {
    Q = lvCell2(pl * kq + 0.4 * vec2(vnoise3(vec3(pl * 3.0, 1.0)), vnoise3(vec3(pl * 3.0, 2.0))), o);
    float rq = 0.45 + 0.25 * fract(Q.z * 5.1);
    fa = floor((atan(-o.y, -o.x) + Q.z * 6.2832) / 1.0472 + 0.5) * 1.0472 - Q.z * 6.2832;
    pyr = dpSat(1.0 - dot(-o, vec2(cos(fa), sin(fa))) / rq);
  }
  float wall = smoothstep(ho - 0.1, qz0, s);
  float inQ = step(s, qz0), inA = step(qz0, s) * step(s, ag0), inR = step(ag0, s);
  c.a = s; c.b = pyr * inQ; c.c = band; c.id = Q.z;
  c.e = vec3(fa, inR, inA);
  c.h = vec2(mix(0.08, 0.5, wall) + inQ * 0.45 * pyr * (0.6 + 0.4 * wall) + 0.1 * lump * rind,
             0.5 + inQ * 0.2 * pyr + rind * uLvB.w * 0.35 * (knob - 0.5) + inA * 0.02 * band + 0.08 * (grit - 0.5) * rind);
#elif defined(MN_METEORITE)
  // (the etched face: three sets of kamacite plates, the set that rules each patch chosen by a smooth field, plessite
  // where two compete; plates cut short along their length by taenite; troilite nodules. The rest: fusion crust)
  float cut = smoothstep(0.12, 0.15, p.z);
  vec2 w = q + 0.25 * vec2(vnoise3(vec3(q * 0.3, 1.0)), vnoise3(vec3(q * 0.3, 4.0)));
  // (each set's plates are cut into long segments, a share of them present; where several are, the one of highest
  // rank (its own hash) lies over the others, so the sets cross and interrupt each other; where none, plessite)
  float best = -1.0, lf = 0.5, cap = 0.0, i1 = 0.0, li = 0.0;
  for (int i = 0; i < 3; i++) {
    float an = float(i) * 1.0472 + 0.3 + 0.04 * float(i * i);
    vec2 dv = vec2(cos(an), sin(an));
    float t = dot(w, dv) * (4.5 - 2.5 * uLvB.x) + 0.15 * vnoise3(vec3(w * 0.8, float(i)));
    float lt = floor(t);
    float sa = dot(w, vec2(-dv.y, dv.x)) * (0.08 + 0.1 * hash31(vec3(lt, float(i), 1.0))) + hash31(vec3(lt, float(i), 2.0)) * 5.0;
    float sg = floor(sa);
    float rank = hash31(vec3(lt, sg, float(i) + 3.0));
    if (rank > 0.25 + 0.5 * uLvB.y && rank > best) { best = rank; lf = fract(t); cap = abs(fract(sa) - 0.5) * 2.0; i1 = float(i); li = lt + sg * 31.0; }
  }
  float tae = (1.0 - smoothstep(0.02, 0.1 + qpx * 4.0, min(lf, 1.0 - lf))) * step(0.0, best);
  tae = max(tae, (1.0 - smoothstep(0.0, 0.015 + qpx * 2.0, 1.0 - cap)) * step(0.0, best));
  float pless = step(best, 0.0);
  float tro = 0.0, rim = 0.0, dish = 0.5, grit = 0.5;
  if (cut > 0.0) {
    vec4 T = lvCell2(pl * 1.3 + 4.0, o);
    float tl = length(o * vec2(1.0, 1.5)) + 0.03 * vnoise3(vec3(o * 12.0, T.z)), tk = step(fract(T.z * 7.0), 0.22);
    tro = tk * (1.0 - smoothstep(0.16, 0.2, tl));
    rim = tk * (1.0 - smoothstep(0.0, 0.025, abs(tl - 0.2)));
  }
  if (cut < 1.0) {
    // (the crust: regmaglypts, shallow thumbprint dishes)
    vec4 Rg = dpCell4(p * 5.0 + 0.3 * vnoise3(p * 3.0));
    dish = smoothstep(0.0, 0.8, Rg.x);
    grit = lkGrit(p * 25.0, px * 25.0);
  }
  c.a = cut; c.b = tae; c.c = pless; c.id = hash31(vec3(li, i1, 9.0)) * (1.0 - pless);
  c.e = vec3(tro, rim, i1);
  c.h = vec2(mix(0.5 + 0.2 * lump + uLvB.z * 0.3 * (dish - 0.5), 0.5, cut),
             0.5 + cut * (0.08 * tae - 0.04 * pless * vnoise3(vec3(q * 20.0, 1.0)) - 0.08 * tro) + (1.0 - cut) * 0.1 * (grit - 0.5));
#elif defined(MN_COAL)
  // (bands along the bedding, of uneven thickness; the cleat: face cleats across the bedding, butt cleats between
  // them at staggered places, both wandering, so blocks of uneven size; each block at its own level and tilt;
  // conchoidal ripples on bright bands)
  vec2 wq = q + 0.35 * vec2(vnoise3(vec3(q * 0.4, 1.0)), vnoise3(vec3(q * 0.4, 2.0)));
  float t = wq.y * 4.0 + 1.2 * vnoise3(vec3(wq.y * 0.8, wq.x * 0.2, 3.0));
  float bi = floor(t);
  float bright = step(hash31(vec3(bi, 1.0, 1.0)), 0.25 + 0.5 * uLvB.x);
  // (the cleat as a crack net laid in generations (glsl/crack.ts), stretched across the bedding so its blocks are
  // longer one way, as the face cleat runs on and the butt cleat stops against it)
  vec2 cq = vec2(wq.x * 0.7, wq.y * 1.2) * (0.3 + 0.4 * uLvB.y);
  vec4 Nt = ckNet(cq, 2.0, 0.35);
  float bh = fract(Nt.z * 7.13 + step(0.5, Nt.w) * floor(cq.x * 2.2 + cq.y * 1.3) * 0.37);
  float crack = max(1.0 - smoothstep(0.0, 0.015 + qpx, Nt.x), (1.0 - smoothstep(0.0, 0.01 + qpx, Nt.y)) * Nt.w);
  vec2 cc = fract(cq * 0.8 + bh * 5.0) - 0.5;
  float rip = 0.5 + 0.5 * cos(length(cc) * 30.0 + 6.0 * bh);
  float pyr = uLvB.w * smoothstep(0.93, 0.95, vnoise3(vec3(q * 9.0, 2.0)));
  // (the block's level: a step and a tilt, and a broad conchoidal hollow round its own point)
  float lev = 0.4 * (bh - 0.5) + 0.3 * dot(cq - floor(cq), vec2(fract(bh * 13.0), fract(bh * 29.0)) - 0.5) - 0.12 * smoothstep(0.5, 0.0, length(cc)) * step(0.5, fract(bh * 3.0));
  c.a = bright; c.b = crack; c.c = pyr; c.id = bh;
  c.e = vec3(bi, fract(bh * 17.0), rip);
  c.h = vec2(0.5 + 0.12 * lump + uLvB.z * lev - 0.12 * crack,
             0.5 - 0.35 * crack + bright * 0.05 * (rip - 0.5) - 0.03 * bright + (1.0 - bright) * 0.12 * (mix(0.5, vnoise3(vec3(q * 9.0, 2.0)), 1.0 - smoothstep(0.25, 0.6, qpx * 9.0)) - 0.5) + 0.2 * pyr);
#elif defined(MN_FLOWSTONE)
  // (draperies: broad lobes running down the wall; across them small rims, wandering and lobed, each a lip over a
  // shallow step, pools behind some; the layers' fine banding following the rims)
  float drape = vnoise3(vec3(q.x * 0.5, q.y * 0.12, 1.0)) * 0.7 + 0.3 * vnoise3(vec3(q.x * 1.3, q.y * 0.3, 2.0));
  float t = -q.y * (0.8 + 0.8 * uLvB.x) + 0.6 * vnoise3(vec3(q * 0.6, 3.0)) + 0.25 * vnoise3(vec3(q * 1.7, 4.0)) + 0.5 * drape;
  float ri = floor(t), rf = fract(t) * (1.0 - smoothstep(0.9, 1.0, fract(t)));
  float rimh = smoothstep(0.62, 0.86, rf) * smoothstep(0.3, 0.6, vnoise3(vec3(q * 0.9, ri)));
  float pool = uLvB.z * step(hash31(vec3(ri, floor(q.x * 0.5 + vnoise3(vec3(q * 0.3, 5.0))), 2.0)), 0.5) * smoothstep(0.05, 0.2, rf) * (1.0 - smoothstep(0.6, 0.7, rf)) * step(0.4, rimh + smoothstep(0.3, 0.6, vnoise3(vec3(q * 0.9, ri))));
  float layer = 0.5 + 0.5 * cos((t * 2.0 + 0.8 * vnoise3(vec3(q * 1.5, 6.0))) * 6.2832);
  c.a = rimh; c.b = pool; c.c = layer; c.id = ri;
  c.e = vec3(rf, t, drape);
  c.h = vec2(0.25 + 0.5 * drape + 0.12 * lump + mix(0.1 * rf + 0.15 * rimh, 0.08, pool),
             mix(0.45 + 0.12 * rf + 0.2 * rimh + 0.04 * (vnoise3(vec3(q * 14.0, 2.0)) - 0.5), 0.5, pool));
#endif
  lvLast = c;
  return c;
}
vec2 lvHeight(vec3 p, float px) { return lvAt(p, px).h; }
`;

/** Solid lvColour(p, px, crevice, n, v): the colour, roughness and metal at p (and the glints and the glow). */
export const MINERAL_COLOUR = /* glsl */ `
Solid lvColour(vec3 p, float px, float crevice, vec3 n, vec3 v) {
  float k = uLvA.x, var = uLvA.y;
  Lv c = lvAt(p, px);
  Solid s = solidInit(uLvK0, uLvC.x);
  vec3 col = uLvK0;
  float rough = uLvC.x, metal = 0.0;
  float mot = vnoise3(p * 2.0 + 3.0) * 0.6 + 0.4 * vnoise3(p * 7.0);
  float h = fract(c.id * 7.3);
  float cv = abs(dot(n, v));
#if defined(MN_PYRITE)
  // (brass on the faces, each a shade apart; the tarnish film on some; limonite brown in the hollows and on the matrix
  // near the crystals; the shale matrix dark)
  vec3 br = uLvK0 * (0.85 + 0.25 * h * var + 0.1 * mot);
  float tarn = uLvB.z * smoothstep(0.55, 0.8, fract(c.id * 3.9) * 0.6 + 0.6 * vnoise3(p * 3.0));
  br = mix(br, br * lkFilm(0.45 + 0.5 * vnoise3(p * 5.0) + 0.3 * (1.0 - cv)) * 1.3, tarn * 0.6);
  vec3 mat = uLvK1 * (0.7 + 0.6 * mot);
  float lim = uLvB.w * smoothstep(0.5, 0.85, vnoise3(p * 2.5 + 4.0) + 0.3 * crevice);
  col = mix(mat, br, c.a);
  metal = c.a * (1.0 - lim * 0.8);
  col = mix(col, uLvK2 * (0.7 + 0.5 * mot), lim * (0.6 - 0.3 * c.a));
  rough = mix(0.75, uLvC.x + 0.1 * (1.0 - c.c) * uLvB.y, c.a);
  rough = mix(rough, 0.8, lim);
#elif defined(MN_BISMUTH)
  // (the oxide skin's colour by terrace, its thickness growing outward and with the crystal; dull silver where it is
  // thin or rubbed; the base a grey crust)
  float film = 0.2 + 0.07 * c.c + 0.45 * fract(c.id * 3.3) + 0.2 * vnoise3(p * 4.0) + 0.1 * (1.0 - cv);
  vec3 ox = mix(uLvK0, mix(vec3(0.85, 0.75, 0.5), lkFilm(film), 0.75) * 1.1, uLvB.y);
  float dull = uLvB.z * smoothstep(0.55, 0.8, vnoise3(p * 3.0 + 7.0) + 0.3 * fract(c.id * 11.0) - 0.15);
  ox = mix(ox, uLvK1 * (0.85 + 0.2 * mot), dull);
  col = mix(uLvK2 * (0.6 + 0.6 * mot) * (0.85 + 0.3 * vnoise3(p * 40.0)), ox, c.a);
  metal = c.a;
  rough = mix(0.75, mix(uLvC.x, 0.3, dull) + 0.1 * mot, c.a);
#elif defined(MN_FLUORITE)
  // (the zones at the surface and deeper in, seen through each other; the cleavage cracks inside, flashing white and
  // rainbow where they face the eye; the traces and chips white)
  vec3 tot = vec3(0.0);
  float flash = 0.0;
  for (int j = 0; j < 2; j++) {
    vec3 pi = lkInside(p, n, v, j == 0 ? 0.1 : 0.32, 0.7);
    float t = dot(pi, normalize(vec3(0.3, 1.0, 0.2))) * k * (1.6 + 0.8 * var) + 0.6 * vnoise3(pi * 1.3) + 0.15 * vnoise3(pi * 5.0);
    float z = hash31(vec3(floor(t), 2.0, 1.0));
    vec3 zc = (z < 0.5 ? uLvK0 : (z < 0.78 ? uLvK1 : uLvK2)) * (0.7 + 0.5 * fract(z * 13.0));
    float edge = smoothstep(0.0, 0.25, min(fract(t), 1.0 - fract(t)));
    tot += mix(mix(zc, uLvK0 * 0.6, 0.5 * (1.0 - edge) * uLvB.x), zc * (0.8 + 0.3 * mot), 0.5);
    if (j == 1) {
      for (int i = 0; i < 2; i++) {
        vec3 N = normalize(vec3(i == 0 ? 1.0 : -1.0, 1.0, i == 0 ? -1.0 : 1.0));
        float w = dot(pi * k, N) * 0.8 + 0.2 * float(i);
        float pl = lkSheet(w, 0.03, px * k) * smoothstep(0.55, 0.7, vnoise3(pi * k * 0.6 + float(i) * 5.0));
        flash = max(flash, pl * pow(abs(dot(N, v)), 2.0));
      }
    }
  }
  col = mix(tot * 0.4, uLvK2 * 0.7, 0.35 * uLvB.z * (0.6 + 0.4 * mot));
  col = mix(col, lkFilm(0.3 + 2.0 * vnoise3(p * 6.0)) * 0.4 + 0.5, uLvB.y * flash * 0.45);
  col = mix(col, vec3(0.85), max(c.a * 0.5 * uLvB.y, c.b * 0.8));
  rough = mix(uLvC.x, 0.5, c.b);
  lvGlowK = col * (0.3 + 0.3 * uLvC.y);
  // (seen into: the light through it takes the zones' colours it crosses; the cleavage flashes, traces and chips stop it)
  vec3 zt = tot * 0.5;
  lvClear = vec4(zt / max(max(zt.r, zt.g), max(zt.b, 1e-3)), 0.75 * (1.0 - 0.5 * flash * uLvB.y) * (1.0 - max(c.a, c.b)));
#elif defined(MN_GEODE)
  // (the rind grey-brown and dusty; the agate's bands grey-blue and milky; the quartz white at its feet, amethyst
  // toward its tips; the hollow dark; the points' faces glint)
  vec3 rind = uLvK3 * (0.7 + 0.5 * mot) * (0.8 + 0.4 * vnoise3(p * 11.0));
  vec3 ag = mix(uLvK2 * 0.75, uLvK2 * 1.15 + 0.05, c.c) * (0.92 + 0.12 * mot);
  ag = mix(ag, uLvK2 * 0.5, step(0.8, hash31(vec3(floor(c.a * 50.0), 1.0, 1.0))) * 0.6);
  vec3 host = mix(uLvK3 * 0.9, uLvK3 * 0.55, smoothstep(0.3, 0.7, vnoise3(p * 3.0))) * (0.8 + 0.3 * vnoise3(p * 25.0));
  host = mix(host, uLvK2 * 0.9, 0.5 * smoothstep(0.15, 0.0, c.a - 0.95 - 0.35 * uLvB.x));
  float tip = smoothstep(-0.2, 0.6, c.b) * (0.55 + 0.45 * smoothstep(0.8, 0.3, c.a)) * step(c.a, 0.8);
  vec3 qz = mix(uLvK1 * (0.9 + 0.1 * mot), uLvK0 * (0.7 + 0.45 * h * var), min(tip * (0.7 + 0.6 * uLvB.y), 1.0));
  float onFace = step(c.a, 8.0);
  col = onFace < 0.5 ? rind : (c.e.y > 0.5 ? host : (c.e.z > 0.5 ? ag : qz));
  col *= mix(1.0, 0.3, smoothstep(0.2 + 0.25 * uLvB.z, 0.05, c.a));
  rough = onFace < 0.5 ? 0.85 : (c.e.y > 0.5 || c.e.z > 0.5 ? uLvC.x : 0.12);
  float qOn = onFace * (1.0 - c.e.y) * (1.0 - c.e.z);
  lvGn = normalize(n + 0.6 * vec3(cos(c.e.x), sin(c.e.x), 0.0) * smoothstep(0.0, 0.1, c.b));
  lvGlint = vec3(qOn * step(0.5, fract(c.id * 5.7)) * uLvC.z * smoothstep(0.05, 0.3, c.b));
  lvGlowK = col * 0.15 * qOn * uLvC.y;
#elif defined(MN_METEORITE)
  // (the plates each a grey of their own; taenite bright; plessite dark and fine; troilite bronze; schreibersite
  // bright; rust brown in spots; the crust black-brown)
  vec3 kam = uLvK0 * (0.45 + 0.75 * h * (0.4 + var)) * (0.95 + 0.1 * mot);
  vec3 face = mix(kam, uLvK0 * 1.3, c.b);
  face = mix(face, uLvK0 * (0.3 + 0.25 * vnoise3(p * 80.0)), c.c * 0.9);
  face = mix(face, uLvK1 * (0.85 + 0.3 * mot), c.e.x);
  face = mix(face, uLvK0 * 1.35, c.e.y);
  float rust = uLvB.w * smoothstep(0.62, 0.8, vnoise3(p * 4.0 + 2.0) + 0.25 * vnoise3(p * 18.0));
  vec3 crust = uLvK2 * (0.7 + 0.6 * mot);
  col = mix(crust, face, c.a);
  float rr = rust * (0.4 + 0.6 * (1.0 - c.a) * 0.5 + 0.6 * c.a);
  col = mix(col, uLvK3 * (0.6 + 0.6 * mot), rr);
  metal = c.a * (1.0 - c.e.x * 0.5) * (1.0 - rr);
  rough = mix(0.5, uLvC.x + 0.15 * c.c + 0.1 * h, c.a);
  rough = mix(rough, 0.85, rr);
#elif defined(MN_COAL)
  // (vitrain black and glassy, durain grey-black and dull; calcite films white in some cleats; a peacock tarnish on
  // a few blocks; pyrite brass)
  vec3 dur = uLvK1 * (0.8 + 0.4 * mot) * (0.9 + 0.2 * vnoise3(p * 40.0));
  vec3 vit = uLvK0 * (0.9 + 0.2 * mot);
  col = mix(dur, vit, c.a);
  float pea = c.e.y > 0.9 ? smoothstep(0.45, 0.75, vnoise3(p * 3.0)) : 0.0;
  col = mix(col, col + 0.035 * lkFilm(0.3 + vnoise3(p * 5.0) + 0.5 * (1.0 - cv)), pea * c.a);
  float cal = step(0.9, hash31(floor(p * k * 0.8))) * c.b;
  col = mix(col, uLvK2 * (0.8 + 0.3 * mot), cal * 0.8);
  col = mix(col, uLvK3, c.c);
  metal = c.c;
  rough = mix(0.72, uLvC.x, c.a);
  rough = mix(rough, 0.35, c.c);
#elif defined(MN_FLOWSTONE)
  // (cream layers banded orange and brown; the rims paler and drier; the pools dark and clear; wet over all)
  vec3 lay = mix(uLvK0, uLvK1, uLvB.y * 0.9 * c.c * smoothstep(0.2, 0.7, vnoise3(vec3(c.e.y * 0.5, p.x * 2.0, 2.0))));
  lay = mix(lay, uLvK1 * 0.8, 0.5 * smoothstep(0.6, 0.2, c.e.z) * uLvB.y);
  lay = mix(lay, uLvK2, uLvB.y * 0.6 * smoothstep(0.6, 0.85, vnoise3(p * 1.2 + 4.0)));
  col = lay * (0.85 + 0.25 * mot);
  col = mix(col, uLvK0 * 1.1, 0.4 * c.a);
  col = mix(col, col * 0.55 + uLvK3 * 0.2, 0.7 * c.b);
  rough = mix(uLvC.x, 0.06, max(uLvB.w * (0.4 + 0.6 * smoothstep(0.3, 0.7, vnoise3(p * 2.0 + 9.0))), c.b));
  lvGlint = vec3(lkGlint(p, n, 70.0, 0.25, 1.2, px));
  lvGlowK = col * 0.1 * uLvC.y;
#endif
  s.color = col * (1.0 - 0.3 * crevice);
  s.rough = clamp(rough, 0.04, 1.0);
  s.metal = metal;
  return s;
}
`;
