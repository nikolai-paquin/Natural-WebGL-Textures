// Leaves, a petal, a seed head, a cactus and needles: a fern's frond, a palm's pleated leaflet, a maple leaf, a lotus
// leaf and a lily pad, a succulent's leaf, a eucalyptus leaf, a tulip's petal, a sunflower's head, a barrel cactus,
// and pine needles. The leaves, the petal and the head are worked out in the mesh's UVs (on the studio's leaf: u across
// the blade, v from base to tip; on its flower: u across a petal, v out from its base; on the card: x and y in world
// units over the sheet), the cactus and the needles in the object's own coordinates; LIVING, NOISE3 and the depth
// layer's DEPTH_PARS first. Uniforms as glsl/hide.ts says (living/material.ts). One define names the kind: LV_FROND,
// LV_PARALLEL, LV_PALMATE, LV_RADIAL, LV_SUCCULENT, LV_CACTUS, LV_NETTED, LV_PETAL, LV_SEEDHEAD, LV_NEEDLES.
// Where the kind's outline is not the mesh's (pinnae, lobes, a pad's notch, insect holes, a seed head's ring of
// petals), lvCut is negative outside it and living/material.ts discards there, in the shadow too.
//
// The kinds and where their looks come from (venation after Ellis et al., "Manual of Leaf Architecture", 2009):
//  - Fern frond (pinnate): pinnae leaving the rachis alternately, slanting toward the tip, each lobed into pinnules,
//    with its own midvein; the gaps between them open.
//  - Palm leaflet (parallel venation): veins running base to tip side by side, converging at the tip, the blade folded
//    into pleats along them (plicate, as palms are); the margin splitting between veins and drying brown at the tip.
//  - Maple leaf (palmate): five primary veins from the top of the petiole, one up each lobe, secondaries off them and
//    a reticulate net between; the outline lobed and toothed; autumn colour going from the margin in, and the black
//    tar spots of Rhytisma acerinum, a fungus common on sycamore and maple.
//  - Lotus leaf and lily pad (radial, actinodromous from the petiole's attachment): veins radiating from the middle,
//    forking toward the rim. The lotus's surface is covered in papillae under a wax that water does not wet, so it
//    is matt and bluish and water stands on it in round beads (Barthlott & Neinhuis, "Purity of the sacred lotus, or
//    escape from contamination in biological surfaces", Planta 1997); the lily pad is glossy, notched to its middle,
//    its rim turned up and redder, and here and there eaten through.
//  - Succulent leaf: a thick leaf under a glaucous bloom of wax that rubs off where touched, the stomata as faint dots,
//    the margin reddened where the plant is stressed by sun (Jordan et al., on epicuticular wax, 2005, for the bloom).
//  - Barrel cactus: ribs along the meridians, areoles in a row on each rib's crest, each a cushion of white wool with a
//    star of spines (Anderson, "The Cactus Family", 2001).
//  - Eucalyptus leaf (netted, a eucalypt's): a midrib, secondary veins leaving it at a shallow angle and joined near
//    the margin by an intramarginal vein, oil glands as translucent dots, a glaucous bloom; insect damage as brown
//    spots and a leaf miner's winding trail.
//  - Tulip petal: fine parallel veins fanning from the base, a satin face, the colour streaked and feathered along the
//    veins, a pale base blotch, the face slightly cupped.
//  - Sunflower head: the florets set on a spiral, each turned by the golden angle from the last and at a radius
//    growing as the square root of its number (Vogel, "A better way to construct the sunflower head", Mathematical
//    Biosciences 1979). The nearest florets to a point are found as a lattice: in (number, turn) the florets form a
//    lattice spanned by two consecutive Fibonacci numbers' steps, the pair chosen at each radius whose steps are most
//    nearly equal there, so four candidates suffice. The outer florets still in flower, the ray petals round them.
//  - Pine needles: a litter of fallen needles in pairs (Pinus sylvestris and most hard pines bear them in fascicles of
//    two in a papery sheath: Farjon, "Pines", 2005), lying every way in many layers with shadow between, each needle
//    a long thin cylinder, russet-brown once dry, a few still green; the highlight drawn out along each.
// Written for this project from the sources cited; no third-party shader code.

import { LIVING } from './living';

/** Lv lvAt(p, px): the kind's shapes, kept for the colour; lvHeight; lvCut. */
export const FOLIAGE_HEIGHT = /* glsl */ `${LIVING}
// (the studio leaf's half-width at t along it: the curve shapes/index.ts builds the blade with, so u * w is true
// distance from the midrib)
float lvLeafW(float t) { return 0.55 * pow(sin(3.14159 * pow(clamp(t, 0.0, 1.0), 0.7)), 0.8); }
// (the card's middle, in its UVs)
const vec2 LV_MID = vec2(0.725, 0.95);
// (Fibonacci numbers, for the seed head's lattice)
float lvFib(int i) { float a = 1.0, b = 1.0; for (int j = 0; j < 20; j++) { if (j >= i) break; float t = a + b; a = b; b = t; } return a; }
Lv lvAt(vec3 p, float px) {
  if (vec4(p, px) == lvKey) return lvLast;
  lvKey = vec4(p, px);
  Lv c = lvNew();
  float k = uLvA.x, var = uLvA.y;
#if defined(LV_FROND) || defined(LV_PARALLEL) || defined(LV_SUCCULENT) || defined(LV_NETTED)
  float t = p.y, s = p.x * 2.0 - 1.0, w = lvLeafW(t);
  vec2 q = vec2(s * w, t * 2.0);
  float ax = abs(q.x), fw = px * 2.0;
#endif
#if defined(LV_FROND)
  // (pinnae: slanted bands along the rachis, alternating side to side; each a strip narrowing to its tip at the
  // margin, its edge lobed into pinnules; c.e.x the gap, kept for the cut)
  float ph = (q.y - 0.9 * ax) * k + (s > 0.0 ? 0.5 : 0.0) + 0.15 * vnoise3(vec3(q * 3.0, 1.0)) * var;
  float fp = fract(ph) - 0.5, rel = ax / max(w, 1e-3);
  float lobe = 0.5 + 0.5 * cos(rel * 6.2832 * 3.5 * k / 9.0 + floor(ph));
  float hw = 0.36 * (1.0 - pow(rel, 2.2)) * (0.8 + 0.2 * lobe) + 0.04;
  float pin = 1.0 - smoothstep(hw - 0.03, hw, abs(fp));
  float rach = 1.0 - smoothstep(0.012 * (1.4 - t), 0.02 * (1.4 - t) + fw, ax);
  float mv = 1.0 - smoothstep(0.0, 0.05 + fw * k, abs(fp));
  c.a = pin; c.b = rach; c.c = mv; c.e.x = max(pin, rach) - 0.5;
  c.h = vec2(0.5 + 0.3 * rach + 0.2 * pin * sqrt(dpSat(1.0 - lsq(fp / hw))), 0.5 + 0.25 * mv * pin - 0.12 * lobe * pin + 0.05 * (vnoise3(vec3(q * 40.0, 2.0)) - 0.5));
#elif defined(LV_PARALLEL)
  // (veins at even shares across the blade, so they converge at the tip; pleats every few veins; splits from the margin)
  float vs = s * k;
  float vein = 1.0 - smoothstep(0.0, 0.1 + fw * k * 2.0, 1.0 - abs(fract(vs) - 0.5) * 2.0);
  float minor = 1.0 - smoothstep(0.0, 0.25 + fw * k * 6.0, abs(fract(vs * 3.0) - 0.5) * 2.0);
  float pl = s * k / 4.0 + 0.5;
  float pleat = abs(fract(pl) - 0.5) * 2.0;
  float mid = 1.0 - smoothstep(0.01, 0.025 + fw, ax);
  float split = step(fract(hash31(vec3(floor(vs), 4.0, 1.0)) * 3.7), uLvB.z * 0.35) * smoothstep(0.55, 0.95, abs(s) + 0.4 * (t - 0.5) + 0.2 * hash31(vec3(floor(vs), 2.0, 9.0))) * vein;
  c.a = vein; c.b = minor; c.c = mid; c.e = vec3(0.5 - split, pleat, 0.0);
  c.h = vec2(0.5 + 0.45 * uLvB.y * (pleat - 0.5) + 0.25 * mid, 0.5 + 0.25 * vein + 0.08 * minor);
#elif defined(LV_SUCCULENT)
  // (a fleshy blade: swollen across, a few soft lumps; stomata as fine dots; rubbed places, where the bloom is gone)
  vec4 S = dpCell4(vec3(q * k * 12.0, 1.0));
  float stoma = smoothstep(0.18, 0.08, S.x) * (1.0 - smoothstep(0.2, 0.6, px * k * 24.0));
  float rub = uLvB.z * smoothstep(0.6, 0.75, vnoise3(vec3(q * 2.5, 3.0)) + 0.2 * vnoise3(vec3(q * 9.0, 5.0)));
  c.a = stoma; c.b = rub; c.c = abs(s);
  c.h = vec2(0.5 + 0.35 * sqrt(dpSat(1.0 - s * s)) + 0.12 * (vnoise3(vec3(q * 3.0, 2.0)) - 0.5), 0.5 - 0.15 * stoma + 0.05 * (vnoise3(vec3(q * 60.0, 1.0)) - 0.5) * (1.0 - rub));
#elif defined(LV_NETTED)
  // (the midrib; secondaries at a shallow angle, staggered; the intramarginal vein; a fine net; oil glands)
  float mid = 1.0 - smoothstep(0.014 * (1.2 - t), 0.022 * (1.2 - t) + fw, ax);
  float f = k;
  float ph = (q.y - 0.35 * ax) * f + (s > 0.0 ? 0.5 : 0.0) + 0.08 * (vnoise3(vec3(q * 6.0, 1.0)) - 0.5);
  float sec = (1.0 - smoothstep(0.0, 0.08 + fw * f, abs(fract(ph) - 0.5))) * (1.0 - smoothstep(0.82, 0.88, abs(s))) * step(0.03, t);
  float im = 1.0 - smoothstep(0.0, 0.012 + fw, abs(abs(s) - 0.86) * w);
  vec2 o;
  vec4 N = lvCell2(q * k * 2.5 + 3.1, o);
  float net = 1.0 - smoothstep(0.0, 0.06 + fw * k * 2.5, N.y - N.x);
  vec4 G = lvCell2(q * k * 6.0, o);
  float gland = smoothstep(0.2, 0.1, G.x) * step(0.5, G.z) * uLvB.x;
  float vein = max(mid, max(0.7 * max(sec, im), 0.3 * net));
  c.a = vein; c.b = gland; c.c = mid;
  c.h = vec2(0.5 + 0.2 * mid + 0.1 * (vnoise3(vec3(q * 1.5, 7.0)) - 0.5), 0.5 + 0.35 * vein - 0.12 * gland);
#elif defined(LV_PALMATE)
  // (polar about the petiole's top; five lobes up and out, toothed; a primary vein up each lobe, secondaries off it)
  vec2 d = p.xy - vec2(0.725, 0.42);
  float r = length(d), a = atan(d.x, d.y);
  float lob = 1.2566;
  float li = clamp(floor(a / lob + 0.5), -2.0, 2.0), la = a - li * lob;
  float R = 1.0 * (1.0 - 0.16 * abs(li)) * (1.0 - 0.25 * step(1.5, abs(li)));
  float x = abs(la) / (lob * 0.5);
  float edge = R * (0.3 + 0.7 * pow(dpSat(1.0 - x), 1.15)) + 0.05 * R * smoothstep(0.45, 0.25, abs(x - 0.55));
  float tooth = 0.025 * abs(fract(r * 16.0 + la * 5.0 + li) - 0.5) * smoothstep(0.3, 0.6, r);
  float inside = edge - tooth - r;
  float stem = (1.0 - smoothstep(0.012, 0.02, abs(d.x + 0.02 * d.y))) * step(d.y, 0.0) * step(-0.45, d.y);
  float prim = (1.0 - smoothstep(0.004, 0.01 + px, abs(la) * r)) * (1.0 - smoothstep(edge * 0.8, edge, r));
  float ph = (r - abs(la) * r * 0.9) * k;
  float sec = (1.0 - smoothstep(0.0, 0.06 + px * k, abs(fract(ph) - 0.5))) * step(abs(la) * r, 0.75 * R * 0.62) * (1.0 - smoothstep(0.7, 0.95, r / edge));
  vec2 o;
  vec4 N = lvCell2(p.xy * k * 2.2, o);
  float net = 1.0 - smoothstep(0.0, 0.07 + px * k * 2.2, N.y - N.x);
  float vein = max(prim, max(0.7 * sec, 0.3 * net));
  c.a = vein; c.b = r / max(edge, 1e-3); c.c = prim; c.e = vec3(max(inside, stem * 0.1 - 0.05 * (1.0 - stem)), stem, li);
  c.h = vec2(0.5 + 0.12 * (vnoise3(vec3(p.xy * 3.0, 2.0)) - 0.5) + 0.25 * prim + 0.3 * stem, 0.5 + 0.35 * vein);
#elif defined(LV_RADIAL)
  // (a disc; veins radiating from its middle, forking twice toward the rim; the lotus's beads; the pad's upturned
  // rim, notch and holes)
  vec2 d = p.xy - LV_MID;
  float R = 0.68, r = length(d), a = atan(d.y, d.x);
  float rr = r / R;
  float n0 = floor(k);
  float n = n0 * (rr > 0.45 ? 2.0 : 1.0) * (rr > 0.8 ? 2.0 : 1.0);
  float av = a / 6.2832 * n + 0.03 * vnoise3(vec3(d * 9.0, 1.0));
  float vein = (1.0 - smoothstep(0.0, 0.05 + px * n / (6.2832 * max(r, 0.02)), abs(fract(av) - 0.5) * 2.0 * 3.1416 * r / n * 8.0)) * smoothstep(0.03, 0.08, rr);
  float notch = uLvB.y * (1.0 - smoothstep(0.0, 0.01, abs(a + 1.5708) - 0.1));
  vec4 B = dpCellWarped(vec3(d * 2.0, 0.0), 3.2);
  float br = 0.18 + 0.2 * fract(B.z * 7.3);
  float bead = uLvB.x * step(fract(B.z * 5.1), 0.4) * sqrt(dpSat(1.0 - lsq(B.x / br)));
  vec4 H = dpCellWarped(vec3(d * 1.3 + 4.0, 1.0), 2.2);
  float hole = uLvB.w * step(fract(H.z * 3.9), 0.25) * smoothstep(0.1, 0.07, H.x * (0.8 + 0.4 * vnoise3(vec3(d * 30.0, 2.0))));
  float rim = smoothstep(0.82, 1.0, rr) * uLvB.z;
  c.a = vein; c.b = bead; c.c = rim; c.id = B.z; c.e = vec3(min(R - r - 0.02 * vnoise3(vec3(a * 6.0, 0.0, 1.0)), 0.02 - max(notch, hole) * 0.04), rr, hole);
  c.h = vec2(0.5 + 0.35 * rim + 0.6 * bead + 0.1 * (vnoise3(vec3(d * 2.0, 3.0)) - 0.5) + 0.1 * rr, 0.5 + 0.35 * vein + 0.06 * (vnoise3(vec3(d * 90.0, 1.0)) - 0.5) * (1.0 - bead));
#elif defined(LV_CACTUS)
  // (ribs round the axis; along each crest the areoles at even steps, offset rib to rib; spines in a star from each)
  float th = atan(p.z, p.x), N = floor(uLvB.x * 20.0 + 6.0);
  float rv = th / 6.2832 * N, ri = floor(rv), fr = fract(rv) - 0.5;
  float rib = 1.0 - pow(abs(fr) * 2.0, 1.4);
  float rho = length(p.xz);
  float along = (p.y + rho * 0.15) * k + 0.5 * mod(ri, 2.0);
  float ai = floor(along), fa = fract(along) - 0.5;
  vec2 o = vec2(fr * 6.2832 * rho / N, fa / k);
  float ar = length(o);
  float areole = smoothstep(0.032, 0.022, ar) * smoothstep(0.98, 0.85, abs(p.y));
  float sp = 0.0;
  float ang = atan(o.y, o.x), m = 7.0 + floor(hash31(vec3(ri, ai, 1.0)) * 4.0);
  float sa = fract(ang / 6.2832 * m + hash31(vec3(ri, ai, 2.0))) - 0.5;
  float slen = 0.06 + 0.07 * hash31(vec3(ri, ai, floor(ang / 6.2832 * m + 0.5)));
  sp = (1.0 - smoothstep(0.0, 0.003 + px, abs(sa) * ar * 6.2832 / m)) * step(ar, slen) * step(0.02, ar) * (1.0 - smoothstep(slen * 0.6, slen, ar) * 0.5) * uLvB.z;
  c.a = rib; c.b = areole; c.c = sp; c.id = ri;
  c.h = vec2(0.5 + 0.45 * (rib - 0.5) + 0.06 * (vnoise3(p * 3.0) - 0.5), 0.45 + 0.4 * areole * uLvB.y + 0.45 * sp + 0.04 * (vnoise3(p * 50.0) - 0.5));
#elif defined(LV_PETAL)
  // (in the petal's UVs, t out from the base, s across: fine parallel veins fanning from the base, branching as they
  // spread so their spacing stays nearly even (a tulip tepal's venation: Esau, "Anatomy of Seed Plants", 1977), a few
  // stronger; the face cupped, its middle low and its sides curling up; the epidermis's fine cells (conical cells, the
  // satin: Whitney et al., "Conical epidermal cells allow bees to grip flowers", Curr. Biol. 2009) as a faint grain)
  float t = p.y, s = p.x * 2.0 - 1.0;
  float fan = s * (0.35 + t) * k * (1.0 + floor(t * 2.5) * 0.5) + 0.25 * vnoise3(vec3(s * 3.0, t * 2.0, 1.0));
  float vein = 1.0 - smoothstep(0.0, 0.35 + px * k * 4.0, abs(fract(fan) - 0.5) * 2.0);
  float major = 1.0 - smoothstep(0.0, 0.15 + px * k, abs(fract(fan / 5.0) - 0.5) * 2.0);
  float cup = s * s;
  c.a = vein; c.b = major; c.c = cup;
  c.h = vec2(0.35 + 0.35 * cup * smoothstep(0.0, 0.4, t) + 0.08 * (vnoise3(vec3(s * 2.0, t * 3.0, 4.0)) - 0.5), 0.5 - 0.15 * vein * (1.0 - smoothstep(0.2, 0.6, px * k * 3.0)) - 0.2 * major + 0.04 * (vnoise3(vec3(p.xy * 300.0, 2.0)) - 0.5) * (1.0 - smoothstep(0.2, 0.6, px * 300.0)));
#elif defined(LV_SEEDHEAD)
  // (Vogel's florets: number n at radius c sqrt(n), turned n golden angles. In (n, turn) they are a lattice; the two
  // Fibonacci steps whose lengths at this radius are nearest equal span it near here, so the nearest floret is one of
  // the four lattice points round the point)
  vec2 d = p.xy - LV_MID;
  float r = length(d), Rd = 0.42;
  float NN = floor(k * 100.0), cs = Rd / sqrt(NN);
  float n0 = max(lsq(r / cs), 1.0), y0 = atan(d.y, d.x) / 6.2832;
  const float G = 0.381966;
  float best = 1e9, bn = 0.0, ia = 0.0;
  // (pick the pair: step F long by F / (2 sqrt n0), across by 2 pi sqrt n0 |F G - round(F G)|, in units of cs)
  float bestQ = 1e9; float Fa = 1.0, Fb = 2.0;
  for (int i = 1; i < 16; i++) {
    float A = lvFib(i), B = lvFib(i + 1);
    float la = length(vec2(A / (2.0 * sqrt(n0)), 6.2832 * sqrt(n0) * (A * G - floor(A * G + 0.5))));
    float lb = length(vec2(B / (2.0 * sqrt(n0)), 6.2832 * sqrt(n0) * (B * G - floor(B * G + 0.5))));
    float qq = max(la, lb) / min(la, lb) + 0.01 * max(la, lb);
    if (qq < bestQ) { bestQ = qq; Fa = A; Fb = B; }
  }
  vec2 va = vec2(Fa, Fa * G - floor(Fa * G + 0.5)), vb = vec2(Fb, Fb * G - floor(Fb * G + 0.5));
  float det = va.x * vb.y - va.y * vb.x;
  vec2 ij = vec2(n0 * vb.y - y0 * vb.x, va.x * y0 - va.y * n0) / det;
  for (int j = 0; j < 4; j++) {
    vec2 g = floor(ij) + vec2(float(j & 1), float(j >> 1));
    float n = g.x * Fa + g.y * Fb;
    if (n < 1.0 || n > NN) continue;
    float an = 6.2832 * fract(n * G);
    vec2 sp = cs * sqrt(n) * vec2(cos(an), sin(an));
    float dd = length(d - sp);
    if (dd < best) { best = dd; bn = n; ia = an; }
  }
  // (each floret's size: the spacing there, about cs times 0.9)
  float rel = best / (cs * 0.9);
  float seed = sqrt(dpSat(1.0 - lsq(rel / 0.95))) * step(r, Rd * 1.02);
  float bloom = smoothstep(0.78, 0.95, r / Rd);
  float centre = smoothstep(0.18, 0.06, r / Rd);
  // (ray petals beyond the disc: two rows, each petal its own length and turn)
  float pa = atan(d.y, d.x) / 6.2832 * 34.0, pi0 = floor(pa), pf = fract(pa) - 0.5;
  float pl = 0.3 + 0.08 * hash31(vec3(pi0, 1.0, 1.0)) - 0.06 * uLvB.y;
  float rr = (r - Rd) / pl;
  float petal = step(0.0, rr) * step(rr, 1.0) * step(abs(pf), 0.48 * sin(3.1416 * pow(dpSat(rr), 0.6)) + 0.04);
  float pa2 = pa + 0.5, pf2 = fract(pa2) - 0.5;
  float rr2 = (r - Rd + 0.02) / (pl * 0.85);
  float petal2 = step(0.0, rr2) * step(rr2, 1.0) * step(abs(pf2), 0.48 * sin(3.1416 * pow(dpSat(rr2), 0.6)) + 0.04) * (1.0 - petal);
  c.a = seed; c.b = bloom; c.c = centre; c.id = hash31(vec3(bn, 2.0, 3.0)); c.e = vec3(max(step(r, Rd * 1.03), max(petal, petal2)) - 0.5, max(petal, petal2) * step(Rd * 1.03, r), rr);
  float vein = (1.0 - smoothstep(0.0, 0.3, abs(fract(pf * 6.0) - 0.5) * 2.0)) * c.e.y;
  c.h = vec2(mix(0.55 + 0.3 * seed * (1.0 - bloom) + 0.4 * bloom * seed - 0.1 * centre, 0.4 + 0.15 * sin(3.1416 * dpSat(rr)), c.e.y), 0.5 + 0.25 * seed * (1.0 - bloom) + 0.15 * vein);
#elif defined(LV_NEEDLES)
  // (a litter laid in five layers, the topmost needle found wins. Each layer is broken into patches about a needle
  // long, their edges wandering, and each patch has needles lying its own way, so no direction runs across the litter
  // as a lattice would; in a patch, lanes a needle wide, many empty, so the layers below show. Pine needles grow in
  // fascicles of two from a papery sheath: two neighbouring lanes share a start, and the pair parts a little toward
  // the tips. Five layers of three lanes each: 15 candidates, the loop's cap.)
  vec2 pl = lvPlane(p);
  float best = -1.0, s = 0.0, t = 0.0, id = 0.0, lay = 0.0;
  float kp = k / 44.0;
  for (int L = 0; L < 5; L++) {
    float fl = float(L);
    float wn = vnoise3(vec3(pl * kp * 2.0, fl)) - 0.5;
    vec2 w = pl * kp + vec2(fl * 0.37, fl * 0.61) + 0.5 * vec2(wn, -0.7 * wn);
    vec2 pc = floor(w);
    float an = 6.2832 * hash31(vec3(pc, fl + 1.0));
    vec2 q = lvRot(pl, an) * k;
    for (int j = 0; j < 3; j++) {
      float lane = floor(q.y) + float(j - 1), pair = floor(lane * 0.5), side = mod(lane, 2.0) - 0.5;
      if (hash31(vec3(pair, pc.x + 13.0 * pc.y, fl + 3.0)) > 0.5) continue;
      float Ln = 30.0 + 16.0 * hash31(vec3(pair, fl, 4.0));
      float h5 = hash31(vec3(pair, pc.y, fl + 5.0));
      float seg = floor(q.x / (Ln * 1.4) + h5);
      float x0 = (seg - h5) * Ln * 1.4 + 3.0 * hash31(vec3(pair, seg, fl));
      float u = (q.x - x0) / Ln;
      if (u < 0.0 || u > 1.0) continue;
      float yc = lane + 0.5 - side * (0.9 - 0.9 * u) * 0.5 + side * 0.35 * u * var + 0.15 * sin(u * 2.5 + pair);
      float rad = 0.4 * (u > 0.88 ? sqrt((1.0 - u) / 0.12) : 1.0);
      float tt = (q.y - yc) / max(rad, 1e-3);
      float top = fl + 0.5 * hash31(vec3(pair, seg, 9.0));
      if (abs(tt) >= 1.0 || top <= best) continue;
      best = top; s = u; t = tt; id = hash31(vec3(pair, seg, fl + 11.0)); lay = an;
    }
  }
  float on = step(0.0, best);
  c.a = on; c.b = s; c.c = t; c.id = id; c.e = vec3(cos(lay), sin(lay), best);
  c.h = vec2(mix(0.05, 0.2 + 0.13 * best, on), mix(0.3, 0.3 + 0.5 * sqrt(1.0 - t * t), on));
#endif
  lvLast = c;
  return c;
}
vec2 lvHeight(vec3 p, float px) { return lvAt(p, px).h; }
// (negative outside the kind's own outline: kept in c.e.x by the kinds that cut one)
float lvCut(vec3 p) { return lvAt(p, 0.0).e.x; }
`;

/** Solid lvColour(p, px, crevice, n, v): the colour, roughness and metal at p. */
export const FOLIAGE_COLOUR = /* glsl */ `
Solid lvColour(vec3 p, float px, float crevice, vec3 n, vec3 v) {
  float k = uLvA.x, var = uLvA.y, nv = saturate(dot(n, v));
  Lv c = lvAt(p, px);
  Solid s = solidInit(uLvK0, uLvC.x);
#if defined(LV_FROND)
  // (the pinnae green, paler toward their tips and the frond's; their midveins and the rachis paler; a few pinnae
  // browning at their tips)
  float t = p.y;
  vec3 col = uLvK0 * (0.85 + 0.25 * vnoise3(vec3(p.xy * 9.0, 1.0))) * (1.0 + 0.25 * t);
  col = mix(col, uLvK1, 0.6 * c.c * c.a);
  col = mix(col, uLvK1 * 0.8, c.b);
  float brown = uLvB.x * smoothstep(0.55, 0.75, vnoise3(vec3(p.xy * 5.0, 7.0)) + 0.2 * abs(p.x * 2.0 - 1.0));
  col = mix(col, uLvK2, brown * (1.0 - c.b));
  s.color = col * (0.85 + 0.2 * crevice);
  s.rough = uLvC.x;
  if (p.y < 0.0) s.color = uLvK1 * 0.7;
#elif defined(LV_PARALLEL)
  float t = p.y;
  vec3 col = uLvK0 * (0.9 + 0.15 * vnoise3(vec3(p.x * 30.0, p.y * 2.0, 1.0)));
  col = mix(col, uLvK1, 0.35 * c.a + 0.6 * c.c);
  col *= 0.85 + 0.3 * c.e.y;
  float dry = uLvB.x * smoothstep(0.7, 0.95, t + 0.15 * vnoise3(vec3(p.xy * 6.0, 2.0)) + 0.1 * abs(p.x * 2.0 - 1.0));
  col = mix(col, uLvK2 * (0.8 + 0.3 * vnoise3(vec3(p.xy * 20.0, 3.0))), dry);
  s.color = col;
  s.rough = mix(uLvC.x, 0.75, dry);
  if (p.y < 0.0) s.color = uLvK1 * 0.6;
#elif defined(LV_SUCCULENT)
  // (green under a blue-white bloom, which is gone where rubbed; the margin and the tip reddened; stomata darker)
  float t = p.y;
  float bloom = uLvB.x * (1.0 - c.b) * (0.75 + 0.25 * (1.0 - nv));
  vec3 col = mix(uLvK0, uLvK2, bloom * 0.38);
  float red = uLvB.y * smoothstep(0.7, 0.98, max(c.c, smoothstep(0.75, 1.0, t)) + 0.1 * vnoise3(vec3(p.xy * 6.0, 1.0)));
  col = mix(col, uLvK1, red);
  col *= 1.0 - 0.12 * c.a;
  s.color = col;
  s.rough = mix(uLvC.x, 0.8, bloom);
  if (p.y < 0.0) s.color = uLvK0 * 0.7;
#elif defined(LV_NETTED)
  // (grey-green under a glaucous bloom, rubbed in patches; veins paler; glands translucent; insect damage: brown spots
  // and a leaf miner's trail)
  vec2 q = vec2((p.x * 2.0 - 1.0) * lvLeafW(p.y), p.y * 2.0);
  vec3 col = mix(uLvK0, uLvK2, 0.45 * uLvB.y * smoothstep(0.3, 0.7, vnoise3(vec3(q * 3.0, 1.0)) + 0.3));
  col = mix(col, uLvK1, 0.4 * c.a);
  col = mix(col, col * 1.3 + 0.04, c.b);
  vec2 o;
  vec4 D = lvCell2(q * 4.0 + 7.0, o);
  float spot = uLvB.z * step(0.82, D.z) * smoothstep(0.18, 0.1, D.x * (0.8 + 0.4 * vnoise3(vec3(q * 30.0, 2.0))));
  float trail = uLvB.z * (1.0 - smoothstep(0.004, 0.009, abs(vnoise3(vec3(q * 2.3, 9.0)) - 0.5) * 0.25)) * smoothstep(0.55, 0.7, vnoise3(vec3(q * 0.9, 4.0)));
  col = mix(col, vec3(0.42, 0.3, 0.16), max(spot, trail * 0.8));
  s.color = col * (0.9 + 0.15 * crevice);
  s.rough = uLvC.x + 0.2 * uLvB.y;
  if (p.y < 0.0) s.color = uLvK1 * 0.6;
#elif defined(LV_PALMATE)
  // (green going to the autumn colours from the margin in, the veins holding their green longest; tar spots; the stem)
  float edge = c.b;
  float aut = smoothstep(0.2, 0.7, uLvB.x + 0.5 * edge - 0.35 + 0.4 * (vnoise3(vec3(p.xy * 3.0, 1.0)) - 0.5) - 0.3 * c.a);
  vec3 warm = mix(uLvK1, uLvK2, smoothstep(0.4, 0.8, vnoise3(vec3(p.xy * 2.5, 3.0)) + 0.4 * edge - 0.2));
  vec3 col = mix(uLvK0 * (0.85 + 0.25 * vnoise3(vec3(p.xy * 6.0, 2.0))), warm, aut);
  col = mix(col, col * 1.25 + 0.04, 0.45 * c.a);
  vec2 o;
  vec4 T = lvCell2(p.xy * 3.5 + 2.0, o);
  float tar = uLvB.y * step(0.78, T.z) * smoothstep(0.14, 0.1, T.x * (0.85 + 0.3 * vnoise3(vec3(p.xy * 40.0, 4.0))));
  float halo = uLvB.y * step(0.78, T.z) * smoothstep(0.22, 0.12, T.x);
  col = mix(col, mix(col, vec3(0.85, 0.7, 0.15), 0.6), halo * (1.0 - tar));
  col = mix(col, vec3(0.04, 0.035, 0.03), tar);
  col = mix(col, mix(uLvK1, vec3(0.5, 0.2, 0.08), 0.5), c.e.y);
  s.color = col * (0.88 + 0.18 * crevice);
  s.rough = uLvC.x - 0.2 * tar;
#elif defined(LV_RADIAL)
  // (lotus: matt and bluish where its wax is, the beads clear and bright; pad: glossy, its rim redder; veins paler)
  vec3 col = uLvK0 * (0.85 + 0.25 * vnoise3(vec3(p.xy * 4.0, 1.0)));
  col = mix(col, uLvK1, 0.22 * c.a);
  col = mix(col, uLvK2, 0.85 * c.c);
  col *= 1.0 - 0.3 * smoothstep(0.08, 0.0, c.e.y);
  float bead = smoothstep(0.0, 0.2, c.b);
  s.color = mix(col, col * 1.15 + 0.06 + 0.3 * vec3(0.85, 0.92, 0.98) * pow(1.0 - nv, 1.5), bead);
  s.metal = 0.0;
  s.rough = mix(uLvC.x, 0.02, bead);
#elif defined(LV_CACTUS)
  // (green, darker down between the ribs; the areoles' wool white; the spines yellow to brown, darker at their tips)
  vec3 col = uLvK0 * (0.7 + 0.35 * c.a) * (0.92 + 0.12 * vnoise3(p * 8.0));
  col = mix(col, uLvK1 * (0.85 + 0.3 * vnoise3(p * 200.0)), c.b * uLvB.y);
  col = mix(col, uLvK2 * (0.75 + 0.3 * vnoise3(p * 30.0)), smoothstep(0.2, 0.7, c.c));
  s.color = col * (0.85 + 0.2 * crevice);
  s.rough = mix(uLvC.x, 0.9, c.b) - 0.2 * c.c;
#elif defined(LV_PETAL)
  // (the body colour, deeper toward the base and paler at the margin; a pale base blotch with a soft feathered edge;
  // the colour streaked along the veins in soft feathers, as a tulip's pigment varies cell file by cell file; the
  // veins a shade paler; satin: the highlight drawn a little along the veins)
  float t = p.y, s0 = abs(p.x * 2.0 - 1.0);
  float streak = vnoise3(vec3(p.x * 34.0 * (0.6 + t), t * 2.5, 2.0)) * 0.7 + 0.3 * vnoise3(vec3(p.x * 90.0 * (0.6 + t), t * 4.0, 5.0));
  vec3 col = uLvK0 * (0.85 + 0.3 * streak) * mix(0.85, 1.08, smoothstep(0.1, 0.8, t));
  col = mix(col, mix(uLvK0, vec3(1.0), 0.25), 0.3 * smoothstep(0.75, 1.0, max(t, s0 * 0.9)));
  float feather = uLvB.x * smoothstep(0.55, 0.9, streak + 0.25 * s0 + 0.2 * t - 0.1) * (0.6 + 0.4 * c.b);
  col = mix(col, uLvK1, 0.6 * feather);
  float blot = smoothstep(0.24 + 0.08 * vnoise3(vec3(p.x * 25.0, t * 3.0, 1.0)), 0.08, t);
  col = mix(col, uLvK2, blot);
  col *= 1.0 + 0.08 * c.a;
  s.color = col;
  s.rough = uLvC.x;
  s.dir = vec3(0.0, 1.0, 0.0);
  s.aniso = 0.35;
  if (p.y < 0.0) s.color = uLvK2;
#elif defined(LV_SEEDHEAD)
  // (seeds dark, striped paler on their faces in some varieties; the florets toward the rim in flower, yellow-brown;
  // the middle green; the petals yellow, each a shade apart)
  vec3 col = mix(uLvK1 * 0.4, uLvK1 * (0.8 + 0.4 * c.id), smoothstep(0.0, 0.6, c.a));
  col = mix(col, mix(uLvK1, uLvK0 * 0.8, 0.6), c.b * smoothstep(0.2, 0.7, c.a));
  col = mix(col, uLvK2, c.c);
  vec3 pet = uLvK0 * (0.85 + 0.2 * vnoise3(vec3(p.xy * 30.0, 1.0))) * (0.85 + 0.2 * c.e.z);
  s.color = mix(col, pet, c.e.y);
  s.rough = mix(uLvC.x + 0.1 * (1.0 - c.a), 0.55, c.e.y);
#elif defined(LV_NEEDLES)
  // (fresh green to dry brown needle by needle; the sheath at each base brown; the litter below dark)
  float dry = step(1.0 - uLvB.x, fract(c.id * 7.1));
  vec3 col = mix(uLvK0, uLvK1, dry) * (0.7 + 0.45 * fract(c.id * 13.3));
  col = mix(col, uLvK1 * 0.6, smoothstep(0.06, 0.02, c.b));
  col *= 0.55 + 0.55 * sqrt(max(0.0, 1.0 - c.c * c.c));
  // (the lower layers in the shadow of those above)
  col *= 0.55 + 0.45 * smoothstep(0.0, 4.5, c.e.z);
  s.color = mix(uLvK2 * (0.7 + 0.4 * vnoise3(p * 30.0)), col, c.a);
  // (rougher toward each needle's edge, where its slope turns steep and a step to the layer below would sparkle)
  float edge = smoothstep(0.5, 1.0, abs(c.c));
  s.rough = mix(0.9, mix(uLvC.x, 0.95, edge), c.a);
  s.dir = normalize(vec3(c.e.x, c.e.y, 0.0));
  s.aniso = 0.6 * c.a * (1.0 - edge);
#endif
  return s;
}
`;
