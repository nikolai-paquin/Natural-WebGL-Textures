// The sea's creatures and what they leave: an acorn barnacle colony, an oyster's shell, a nautilus's shell, a sand
// dollar's test, a moon jellyfish's bell and sea foam. Worked out in the object's own coordinates (LIVING, CRACK,
// NOISE3 and the depth layer's DEPTH_PARS first), in the plane q = (x + 0.7 z, y - 0.45 z) turned to the direction;
// the sand dollar and the jellyfish round an axis toward the viewer (mrPolar), for the sphere; the nautilus in the
// coiled shell's UVs, so its stripes run across the whorl. Their relief is drawn by the shared depth layer.
// Uniforms (living/material.ts, packed by marine/params.ts): uLvA (features per unit, variation, -, -), uLvB (the
// kind's four fields), uLvC (roughness, translucency, -, -), uLvD (direction as cos, sin; -, the foam's disorder);
// colours uLvK0 (the body) to uLvK3. The jellyfish is see-through (lvAlpha) and carries light through its body (lvGlowK).
// One define names the kind: MR_BARNACLES, MR_OYSTER, MR_NAUTILUS, MR_SANDDOLLAR, MR_JELLYFISH, MR_FOAM.
//
// Where the looks come from:
//  - Acorn barnacles (as Semibalanus balanoides on a rock): each a cone of six calcareous wall plates with ribbed
//    sides and growth lines, the opening at the top closed by four opercular plates meeting in a slit; crowded ones
//    grow tall and fused, polygonal where they press on each other; dead ones left as empty rings; small young ones
//    settled in the gaps; a green film of algae over the rock and the lower walls (Darwin, "A Monograph on the
//    Sub-class Cirripedia", vol. 2, Ray Society 1854). The crowding is a power diagram (Aurenhammer 1987, via
//    glsl/crack.ts), so pressed neighbours meet in straight walls.
//  - Oyster shell (as Crassostrea gigas's upper valve): stacked foliated lamellae, each a thin plate whose free edge
//    stands up as a frill, laid in growth increments round the umbo, so the outside is a stair of ragged frills;
//    purple rays and bands; chalky white where frills have broken off; the small round borings of the sponge Cliona;
//    tiny coiled Spirorbis tubes settled on it (Galtsoff, "The American Oyster Crassostrea virginica Gmelin", Fishery
//    Bulletin 64, 1964, ch. 3 on the shell).
//  - Nautilus (Nautilus pompilius): a smooth porcelain outer layer over nacre, with brown flame stripes across the
//    whorl that wander, fork and fade toward the aperture, fine growth lines across them, and where the outer layer
//    has worn away, the nacre's interference colours (Ward, "The Natural History of Nautilus", Allen & Unwin 1987;
//    nacre's colour as a thin film's, Born & Wolf, "Principles of Optics", ch. 7).
//  - Sand dollar's test (as Echinarachnius parma's, bleached): a flattened urchin test, a five-petalled petaloid round
//    the apical disc, each petal edged by rows of paired pore slits, the whole test covered in tiny tubercles; a few
//    genital pores in the middle; stained and worn by the sand (Smith, "Echinoid Palaeobiology", Allen & Unwin 1984,
//    on the petaloid ambulacra and tuberculation).
//  - Moon jellyfish (Aurelia aurita): a clear bell, a ring canal near its margin and radial canals, the interradial
//    ones branching; four horseshoe-shaped gonads round the middle, violet; a fringe of fine tentacles at the margin
//    notched by eight rhopalia (Arai, "A Functional Biology of Scyphozoa", Chapman & Hall 1997). The bell is mostly
//    see-through and carries light (living/material.ts's glow and opacity).
//  - Sea foam: bubbles of every size packed together, the small filling between the large (a dry foam's films and
//    Plateau borders, where three films meet in thickened channels: Weaire & Hutzler, "The Physics of Foams", Oxford
//    1999); each bubble clear in the middle and white at its rim, thin-film colours on the larger films (Born & Wolf,
//    ch. 7); the foam thinning to dark water between rafts; brown scum of organic matter and sand grains in it.
// Written for this project from the sources cited; no third-party shader code.

import { LIVING } from './living';
import { CRACK } from './crack';

/** Lv lvAt(p, px): the kind's shapes, kept for the colour; lvHeight. */
export const MARINE_HEIGHT = /* glsl */ `${LIVING}${CRACK}
// (the kind's disorder, uLvD.w, only where its params ask for it (LV_DISORDER): elsewhere a constant 0, so the code
// it drives compiles away and the other materials draw as before, and as fast)
#ifdef LV_DISORDER
#define LV_DIS uLvD.w
#else
#define LV_DIS 0.0
#endif
float lvAlpha = 1.0;
// (barnacles: how far the point is from its cell's wall, 0 on it to 1; for the stain round each foot)
float mrWall = 1.0;
vec3 lvGlowK = vec3(0.0);
float mrLine(float d, float w, float f) { return (1.0 - smoothstep(w, w + f + 1e-5, abs(d))) * min(1.0, w / max(f * 0.5, 1e-5)); }
// (polar coordinates round an axis toward the viewer, a little raised: x the angle from the axis in radians, y the
// angle round it; and the point laid flat, the azimuthal equidistant projection, in z, w)
vec4 mrPolar(vec3 p) {
  vec3 A = normalize(vec3(0.0, 0.35, 1.0)), U = normalize(cross(vec3(0.0, 1.0, 0.0), A)), V = cross(A, U);
  vec3 d = normalize(p + vec3(0.0, 0.0, 1e-4));
  float th = acos(clamp(dot(d, A), -1.0, 1.0)), ph = atan(dot(d, V), dot(d, U));
  return vec4(th, ph, th * cos(ph), th * sin(ph));
}
Lv lvAt(vec3 p, float px) {
  if (vec4(p, px) == lvKey) return lvLast;
  lvKey = vec4(p, px);
  Lv c = lvNew();
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
  vec2 pl = lvTurn(lvPlane(p)), q = pl * k;
  float lump = dpLumps(p, px) - 0.5;
  vec2 o;
  float n2;
#if defined(MR_BARNACLES)
  // (crowded cones in a power diagram, so neighbours press into polygons; each with its opening, plates and slit,
  // ribbed walls with growth lines; some dead and empty; young ones in the gaps)
  vec2 wq = q + 0.3 * vec2(vnoise3(vec3(q * 0.5, 1.0)), vnoise3(vec3(q * 0.5, 4.0)));
  vec4 B = ckCell(wq, 0.95, 0.3 * (0.4 + var), 5.0, o, n2);
  float ro = length(o), t = mix(ro / max(ro + B.x, 1e-4), ro / 0.48, 0.45);
  float crowd = 0.55 + 0.45 * uLvB.x;
  float big = 0.75 + 0.5 * fract(B.z * 3.7);
  // (the wall's foot spreads onto the rock as a thin basal margin, not standing on it in a step; faded before the
  // cell's wall so neighbours meet without a seam)
  mrWall = smoothstep(0.0, 0.12, B.x);
  float foot = smoothstep(crowd + 0.12, crowd - 0.04, t) * mrWall;
  float dead = step(fract(B.z * 11.0), uLvB.y * 0.6);
  float ori = (0.3 + 0.12 * fract(B.z * 5.3)) * (1.0 + 0.4 * dead);
  float ang = atan(o.y, o.x);
  // (the six wall plates' sutures, at uneven angles; fine ribs down the walls; growth lines round them)
  float pa = ang / 1.0472 + 0.25 * vnoise3(vec3(B.z * 9.0, ang, 1.0)) + B.z * 6.0;
  float suture = 1.0 - smoothstep(0.0, 0.06 + qpx * 3.0, abs(fract(pa) - 0.5) - 0.44);
  float ribs = foot > 0.0 ? 0.5 + 0.5 * cos(ang * (14.0 + 8.0 * fract(B.z * 2.3)) + 2.0 * vnoise3(vec3(o * 6.0, B.z))) : 0.5;
  float gl = 1.0 - smoothstep(0.0, 0.25 + qpx * 6.0, abs(fract(t * 9.0 + B.z) - 0.5) - 0.2);
  float wall = (1.0 - smoothstep(ori, crowd, t)) * foot;
  float cu = dpSat((crowd + 0.1 - t) / max(crowd + 0.1 - ori, 1e-3));
  float cone = big * pow(cu, 0.8) * smoothstep(0.0, 0.4, cu) * foot;
  // (inside the opening: the opercular plates, low domes meeting in a slit at the cell's own angle; a dead one empty)
  vec2 so = lvRot(o, B.z * 6.2832) / max(ro + B.x, 1e-4);
  float slit = 1.0 - smoothstep(0.0, 0.035 + qpx, abs(so.y));
  float valves = (1.0 - dead) * (0.4 * big - 0.2 * slit - 0.1 * smoothstep(0.0, ori, t) * step(0.0, so.x));
  float mouth = step(t, ori);
  float h = mix(cone + uLvB.z * 0.06 * ((ribs - 0.5) * (1.0 - suture * 0.5) - suture), mix(valves, 0.05, dead), mouth);
  // (the young: small cones in the gaps between the grown)
  float young = 0.0;
  if (foot < 0.99) {
    vec4 Y = lvCell2(q * 3.1 + 7.0, o);
    float yd = length(o) / (0.25 + 0.15 * fract(Y.z * 5.0));
    // (each a little cone of its own height flaring into the rock, not a bead on it)
    young = (1.0 - foot) * step(fract(Y.z * 3.0), 0.4) * (0.4 + 0.6 * fract(Y.z * 7.0)) * smoothstep(0.0, 1.0, 1.0 - yd) * (1.0 - smoothstep(0.3, 0.8, qpx * 3.1));
  }
  float rock = 0.12 + 0.3 * (lump + 0.5) * 0.4;
  c.a = t; c.b = mouth; c.c = dead; c.id = B.z;
  c.e = vec3(foot, suture * wall, young);
  c.h = vec2(lvSmax(rock + 0.08 * young, 0.12 + 0.7 * h, 0.12) + 0.1 * lump, 0.5 + 0.2 * gl * wall * uLvB.z + 0.1 * young + (foot < 1.0 ? 0.15 * (vnoise3(vec3(q * 4.0, 1.0)) - 0.5) * (1.0 - foot) : 0.0));
#elif defined(MR_OYSTER)
  // (round an umbo off the top: frilled lamellae in growth increments, each its own thickness; purple rays; frills
  // broken off to chalk; sponge borings; Spirorbis coils)
  vec2 d = (pl - vec2(-0.25, 1.35)) * vec2(1.0, 0.85);
  float r = length(d), a = atan(d.x, -d.y);
  float rw = r + 0.06 * vnoise3(vec3(a * 3.0, r * 2.0, 1.0)) + 0.03 * vnoise3(vec3(a * 9.0, r * 5.0, 2.0));
  float g = rw * k * 14.0 + 1.5 * vnoise3(vec3(a * 1.5, rw * 4.0, 4.0));
  float fr = uLvB.y * (0.12 * sin(a * (40.0 + 10.0 * var) + floor(g) * 2.3) + 0.15 * (vnoise3(vec3(a * 25.0, floor(g), 3.0)) - 0.5));
  float gi = floor(g + fr), gf = fract(g + fr);
  float lam = uLvB.x * pow(gf, 1.6 + fract(hash31(vec3(gi, 1.0, 1.0)) * 3.0)) * (0.6 + 0.6 * hash31(vec3(gi, 2.0, 1.0)));
  // (where a lamella's frill has flaked away: a stretch of one growth band, broken along the growth line on one side
  // (a lamella goes whole or not at all) and raggedly across it on the others, the layer under it lower and chalky,
  // its own growth lines still faintly there)
  float fa = a * 6.0 + 0.6 * sin(rw * 19.0 + gi * 2.1) + 0.15 * sin(rw * 170.0 + gi * 5.3), fs = fract(fa);
  float g0 = 0.15 + 0.45 * hash31(vec3(gi, floor(fa), 3.0));
  float broke = step(hash31(vec3(gi, floor(fa), 7.0)), 0.04 + 0.14 * uLvB.y)
    * smoothstep(0.0, 0.3, fs) * smoothstep(1.0, 0.7, fs) * smoothstep(g0, g0 + 0.1, gf + 0.06 * sin(a * 140.0 + gi * 3.7));
  // (sponge borings: holes of differing sizes, their mouths a little ragged and worn round, not punched; looked up
  // only in the patches where the sponge is)
  float bore = uLvB.z * smoothstep(0.55, 0.7, vnoise3(vec3(q * 0.5, 9.0)) + 0.3 * uLvB.z) * (1.0 - smoothstep(0.3, 0.8, qpx * 7.0));
  if (bore > 0.0) {
    vec4 P = lvCell2(q * 7.0, o);
    float br = (0.09 + 0.08 * fract(P.z * 13.0)) * (1.0 + 0.12 * lvLobe(atan(o.y, o.x), P.z));
    bore *= step(fract(P.z * 5.0), 0.5) * (1.0 - smoothstep(br * 0.7, br * 1.35, length(o)));
  }
  vec4 S = lvCell2(q * 4.0 + 3.0, o);
  float sr = length(o), sa = atan(o.y, o.x);
  float coil = uLvB.w * step(fract(S.z * 7.0), 0.15) * (1.0 - smoothstep(0.02, 0.04 + qpx, abs(sr - 0.1 - 0.035 * (sa + 3.1416) / 6.2832))) * step(sr, 0.15);
  c.a = gf; c.b = broke; c.c = bore; c.id = gi;
  c.e = vec3(a, coil, r);
  c.h = vec2(0.5 + 0.25 * lump + 0.15 * smoothstep(0.0, 2.0, r),
             0.5 + 0.55 * (lam - 0.3) * (1.0 - 0.75 * broke) - 0.12 * broke - 0.5 * bore + 0.35 * coil + 0.08 * (dpGrit(vec3(q * 6.0, 1.0), qpx * 6.0) - 0.5));
#elif defined(MR_NAUTILUS)
  // (on the coil's UVs: u along the whorl from the aperture, v round it from the venter, the inside wall's v moved on
  // by 8. The stripes are laid by the turn, not by the distance, so they widen as the shell grows: T, the angle back
  // from the aperture, comes from u by the coil's constants in shapes/index.ts (a whorl's centre at R = 0.6 e^(b T),
  // b = ln 3 / 2 pi, u = 3.48 (1 - e^(b T))), and the place round the whorl is in units of its size. Flame stripes
  // across the whorl, about seventeen to a turn, wandering and forking, gone from the last part of the body whorl, from
  // the venter first; growth lines along them; the porcelain worn through to nacre in places, nacre inside; chips)
  float inside = step(4.0, p.y), gu = max(1.0 - p.x / 3.48, 1e-3), T = -log(gu) / 0.1748;
  vec2 sq = vec2(T * k * 0.55, (p.y - 8.0 * inside) / (0.543 * gu) * 1.2);
  float x = sq.x + 0.35 * sin(sq.y * 0.9 + 0.5) + 0.45 * vnoise3(vec3(sq * 0.4, 1.0)) + 0.12 * vnoise3(vec3(sq * 2.0, 2.0));
  float si = floor(x), sf = fract(x) - 0.5 + 0.07 * (vnoise3(vec3(sq * 5.0, 8.0)) - 0.5);
  float sw = 0.07 + 0.13 * vnoise3(vec3(si, sq.y * 0.9, 3.0));
  // (a stripe forks: a second, thinner branch beside it, over part of its length)
  float fork = step(0.55, vnoise3(vec3(si, sq.y * 0.35, 5.0))) * (1.0 - smoothstep(0.0, 0.05, abs(sf - 0.3) - sw * 0.4));
  float fade = smoothstep(0.5, 2.4, T + 1.4 * smoothstep(0.4, 1.9, abs(sq.y)) + 0.6 * vnoise3(vec3(sq * 0.4, 7.0)));
  float flame = uLvB.x * max(1.0 - smoothstep(sw - 0.03, sw + 0.03, abs(sf)), fork) * fade * (1.0 - inside);
  float gl = mrLine(fract(x * 7.0 + 0.4 * vnoise3(vec3(sq * 0.6, 4.0))) - 0.5, 0.06, qpx * 7.0 * 0.55 / (0.1748 * gu)) * uLvB.y;
  float wear = max(uLvB.z * smoothstep(0.62, 0.72, vnoise3(p * 1.4 + 2.0) + 0.15 * vnoise3(p * 6.0)), inside);
  vec4 Ch = lvCell2(q * 1.5 + 9.0, o);
  float chip = uLvB.w * (1.0 - inside) * step(fract(Ch.z * 9.0), 0.25) * (1.0 - smoothstep(0.1, 0.16, length(o * vec2(1.0, 1.6)) + 0.04 * vnoise3(vec3(o * 20.0, Ch.z))));
  c.a = flame; c.b = wear; c.c = chip; c.id = si;
  c.h = vec2(0.5 + 0.18 * lump, 0.5 - 0.12 * gl - 0.15 * wear - 0.35 * chip + 0.03 * (vnoise3(vec3(q * 12.0, 1.0)) - 0.5));
#elif defined(MR_SANDDOLLAR)
  // (round the axis: five petals from the apical disc, each edged by rows of paired pore slits; tubercles all over;
  // the genital pores; grooves running on past the petals)
  vec4 P = mrPolar(p);
  float r = P.x, a = P.y + 0.3;
  float pa = a / 1.2566;
  float pi = floor(pa + 0.5), pf = (pa - pi) * 1.2566;
  float r0 = 0.1, r1 = 0.62;
  float pt = dpSat((r - r0) / (r1 - r0));
  float pw = 0.3 * pow(sin(3.1416 * pt), 0.7) * step(r0, r) * step(r, r1) + 1e-3;
  float across = pf / pw;
  float inPetal = 1.0 - smoothstep(0.9, 1.0, abs(across));
  // (the pore rows: near each edge of the petal, slits across it, two to a pair)
  float row = smoothstep(0.55, 0.65, abs(across)) * (1.0 - smoothstep(0.88, 0.96, abs(across)));
  float sl = r * k * 1.6 + 0.2 * step(0.0, across);
  float slit = uLvB.y * row * (1.0 - smoothstep(0.15, 0.28 + qpx * 2.0, abs(fract(sl) - 0.5))) * inPetal;
  float pairgap = row * (1.0 - smoothstep(0.02, 0.06, abs(abs(across) - 0.76)));
  vec4 T = lvCell2(vec2(P.z, P.w) * k * 4.0, o);
  float tub = sqrt(dpSat(1.0 - dot(o, o) / 0.09)) * (1.0 - smoothstep(0.15, 0.45, qpx * 4.0)) * uLvB.z;
  float groove = (1.0 - smoothstep(0.0, 0.03, abs(pf) - 0.005 * r)) * smoothstep(r1 + 0.05, r1 + 0.15, r) * smoothstep(1.5, 1.2, r);
  vec2 gp = vec2(P.z, P.w);
  float gen = 0.0;
  for (int i = 0; i < 4; i++) {
    float ga = float(i) * 1.5708 + 0.8;
    gen = max(gen, 1.0 - smoothstep(0.012, 0.02, length(gp - 0.065 * vec2(cos(ga), sin(ga)))));
  }
  float wear = uLvB.w * smoothstep(0.55, 0.75, vnoise3(p * 2.0 + 4.0) + 0.1 * vnoise3(p * 9.0));
  c.a = inPetal * step(r, r1); c.b = slit; c.c = wear; c.id = T.z;
  c.e = vec3(groove, gen, r);
  c.h = vec2(0.5 + 0.1 * lump + 0.12 * c.a * uLvB.x * sin(3.1416 * pt),
             0.5 + 0.18 * tub * (1.0 - 0.6 * wear) * (1.0 - row * 0.7) - 0.45 * slit - 0.25 * groove - 0.5 * gen + 0.1 * pairgap);
#elif defined(MR_JELLYFISH)
  // (round the axis: the bell's ring canal and radial canals, the interradial ones branching; four horseshoe gonads;
  // the fringe of tentacles at the margin, notched by eight rhopalia)
  vec4 P = mrPolar(p);
  float r = P.x, a = P.y;
  vec2 f = vec2(P.z, P.w);
  float fw = max(px * 1.2, 1e-4);
  float Rm = 1.15 + 0.03 * sin(a * 8.0);
  float n16 = a / 6.2832 * 16.0;
  float ci = floor(n16 + 0.5);
  float wob = 0.03 * vnoise3(vec3(r * 4.0, ci, 1.0));
  float rad = mrLine((n16 - ci) / 16.0 * 6.2832 * r + wob, 0.006, fw) * smoothstep(0.25, 0.32, r);
  // (the interradial canals fork past the middle: a second set at 32 round)
  float n32 = a / 6.2832 * 32.0 + 0.5;
  float br = mrLine((fract(n32 + 0.5 * vnoise3(vec3(r * 2.0, floor(n32), 2.0)) * 0.2) - 0.5) / 32.0 * 6.2832 * r, 0.004, fw) * smoothstep(0.7, 0.8, r) * step(0.5, fract(floor(n32) * 0.5));
  float ring = mrLine(r - (Rm - 0.07), 0.008, fw);
  float canal = uLvB.x * max(max(rad, br), ring) * step(r, Rm);
  float gon = 0.0;
  for (int i = 0; i < 4; i++) {
    float ga = float(i) * 1.5708 + 0.785;
    vec2 cg = 0.3 * vec2(cos(ga), sin(ga));
    vec2 dg = f - cg;
    float dd = length(dg);
    float open = smoothstep(-0.55, -0.75, dot(dg / max(dd, 1e-4), normalize(cg)));
    gon = max(gon, (1.0 - smoothstep(0.025, 0.045 + fw, abs(dd - 0.12))) * (1.0 - open));
  }
  gon *= uLvB.y;
  float notch = 1.0 - smoothstep(0.0, 0.04, abs(fract(a / 6.2832 * 8.0 + 0.5) - 0.5) * 0.785);
  float fringe = uLvB.z * smoothstep(Rm - 0.04, Rm, r) * (1.0 - smoothstep(Rm + 0.04, Rm + 0.08, r)) * (0.5 + 0.5 * cos(a * 160.0)) * (1.0 - notch);
  float specks = 0.5 * smoothstep(0.78, 0.9, vnoise3(p * 18.0)) * smoothstep(0.5, 0.9, r) * step(r, Rm);
  c.a = canal; c.b = gon; c.c = fringe; c.id = ci;
  c.e = vec3(r, Rm, specks);
  c.h = vec2(0.5 + 0.1 * lump, 0.5 + 0.2 * canal + 0.3 * gon + 0.15 * fringe + 0.1 * specks);
#elif defined(MR_FOAM)
  // (bubbles at three sizes, the small filling where the large leave room; the foam thinning to water between rafts)
  // (the rafts parted along the walls of large warped cells, so the water shows as a lace of channels and holes)
  vec4 Rf = lvCell2(q * 0.3 + 0.6 * vec2(vnoise3(vec3(q * 0.4, 1.0)), vnoise3(vec3(q * 0.4, 2.0))), o);
  float no = vnoise3(vec3(q * 0.7, 4.0));
  float open = smoothstep(0.45, 0.6, no + 0.4 * (uLvB.y - 0.4));
  float raft = 1.0 - open * (1.0 - smoothstep(0.0, 0.12, Rf.y - Rf.x + 0.25 * (vnoise3(vec3(q * 1.6, 3.0)) - 0.5) - 0.25 * uLvB.y + 0.08));
  float H = 0.0, rim = 0.0, id = 0.0, lev = 0.0, cen = 0.0;
  // (disorder, uLvD.w: a real foam is polydisperse, its bubbles spread over a wide range of sizes and sorted in
  // patches, coarsening where it has stood longest (Weaire & Hutzler 1999, ch. 7, on coarsening): by the same slow
  // noise that parts the rafts, the large bubbles gather toward the open water and the fine ones crowd in
  // the thick of the raft, where the large give way; each bubble's radius spreads from a tenth to a half of its cell)
  float dis = LV_DIS, co = dis * 2.0 * (no - 0.45);
  for (int L = 0; L < 3; L++) {
    float fl = float(L), sL = fl == 0.0 ? 1.0 : (fl == 1.0 ? 2.3 : 5.2), lc = co * (1.0 - fl);
    vec4 Bc = lvCell2(q * sL + fl * 13.7, o);
#ifdef LV_DISORDER
    float R = mix(0.3 + 0.2 * fract(Bc.z * 7.3) * (0.5 + uLvB.x), 0.08 + 0.42 * fract(Bc.z * 7.3), dis) * step(fract(Bc.z * 3.1), 0.55 + 0.4 * raft + 0.1 * fl + 0.45 * lc);
#else
    float R = (0.3 + 0.2 * fract(Bc.z * 7.3) * (0.5 + uLvB.x)) * step(fract(Bc.z * 3.1), 0.55 + 0.4 * raft + 0.1 * fl);
#endif
    float d = length(o) / max(R, 1e-3);
    if (d >= 1.0) continue;
    float cap = sqrt(1.0 - d * d) * R / sL * 1.6 + 0.1 * (2.0 - fl) * 0.3;
    if (cap > H) { H = cap; rim = d; id = Bc.z; lev = fl; cen = 1.0 - d; }
  }
  float on = step(1e-4, H);
  c.a = rim; c.b = raft; c.c = lev; c.id = id;
  c.e = vec3(on, cen, 0.0);
  c.h = vec2(0.32 + 0.3 * raft + 0.08 * lump, 0.3 + 0.9 * H * raft + 0.1 * on);
#endif
  lvLast = c;
  return c;
}
vec2 lvHeight(vec3 p, float px) { return lvAt(p, px).h; }
`;

/** Solid lvColour(p, px, crevice, n, v): the colour and roughness at p (and the jellyfish's opacity and glow). */
export const MARINE_COLOUR = /* glsl */ `
vec3 mrFilm(float x) { return 0.5 + 0.5 * cos(6.2832 * (x + vec3(0.0, 0.33, 0.67))); }
Solid lvColour(vec3 p, float px, float crevice, vec3 n, vec3 v) {
  float k = uLvA.x, var = uLvA.y;
  Lv c = lvAt(p, px);
  Solid s = solidInit(uLvK0, uLvC.x);
  vec3 col = uLvK0;
  float rough = uLvC.x;
  float mot = vnoise3(p * 2.0 + 3.0) * 0.6 + 0.4 * vnoise3(p * 7.0);
  float h = fract(c.id * 7.3);
  float cv = abs(dot(n, v));
#if defined(MR_BARNACLES)
  // (off-white plates, greyer down the walls, each barnacle its own shade; the opening dark, the valves buff; dead
  // ones bleached, their hollow dark; the rock dark grey; algae green over the rock and the walls' feet)
  vec3 sh = uLvK0 * (0.8 + 0.3 * h * var + 0.15 * mot);
  sh = mix(sh, sh * 0.72, smoothstep(0.3, 0.9, c.a));
  sh = mix(sh, uLvK0 * 0.6, 0.6 * c.e.y);
  vec3 valve = vec3(0.4, 0.36, 0.3) * (0.85 + 0.3 * mot);
  valve *= 0.62;
  vec3 bar = mix(sh, mix(valve, uLvK3, 0.85 * c.c), c.b);
  bar = mix(bar, uLvK0 * 1.1, 0.35 * c.c * (1.0 - c.b));
  // (the rock stained darker in a ring round each foot, where water and silt sit against the wall; the plates' own
  // lower flanks darker; dirt in the crease where wall meets rock)
  vec3 rock = uLvK1 * (0.7 + 0.6 * mot);
  float crowd = 0.55 + 0.45 * uLvB.x;
  rock *= 1.0 - 0.3 * mrWall * smoothstep(crowd + 0.25, crowd + 0.04, c.a) * (0.6 + 0.4 * mot);
  col = mix(rock, mix(rock, uLvK0 * 0.9, 0.7), c.e.z);
  col = mix(col, mix(rock, bar, smoothstep(crowd + 0.06, crowd - 0.06, c.a)), c.e.x);
  col *= 1.0 - 0.5 * lvContact(p, n, 0.03);
  float alg = uLvB.w * smoothstep(0.4, 0.7, vnoise3(p * 1.5 + 6.0) + 0.1 * (1.0 - c.e.x) + 0.2 * smoothstep(0.6, 1.0, c.a) * c.e.x - 0.25);
  col = mix(col, uLvK2 * (0.7 + 0.5 * mot), alg * 0.85);
  rough = mix(uLvC.x, 0.45, alg);
#elif defined(MR_OYSTER)
  // (grey-buff, the lamellae's edges paler; purple rays and bands; chalk white where broken; the borings dark; the
  // coils white)
  float ray = smoothstep(0.55, 0.75, vnoise3(vec3(c.e.x * 22.0, c.e.z * 0.8, 2.0)) + 0.2 * vnoise3(vec3(c.e.x * 60.0, c.e.z * 3.0, 5.0)));
  float bnd = step(0.78, hash31(vec3(c.id, 3.0, 1.0)));
  col = uLvK0 * (0.75 + 0.35 * mot) * (0.9 + 0.2 * h * var);
  col = mix(col, uLvK1 * (0.8 + 0.3 * mot), 0.7 * max(ray * 0.8, bnd * 0.45));
  col = mix(col, col * 1.25 + 0.05, smoothstep(0.75, 1.0, c.a) * 0.6);
  // (the chalky layer under a flake: whitest in the middle, greyed and still faintly rayed toward the ragged edge, the
  // same grain and stain as the rest; the step at its rim and the borings' mouths dark with dirt)
  vec3 chalk = mix(uLvK2 * (0.9 + 0.15 * mot), col, 0.35 * (1.0 - smoothstep(0.4, 1.0, c.b)) + 0.15 * ray);
  col = mix(col, chalk * 0.92, smoothstep(0.0, 0.7, c.b) * 0.7);
  col *= 1.0 - 0.45 * lvContact(p, n, 0.03);
  col = mix(col, uLvK3, c.c);
  col = mix(col, uLvK2, c.e.y);
#elif defined(MR_NAUTILUS)
  // (ivory porcelain, the flames red-brown, darker at their middles; growth lines a faint shade; nacre where worn,
  // its colour the thin film's; chips white)
  col = uLvK0 * (0.92 + 0.1 * mot);
  vec3 fl = uLvK1 * (0.75 + 0.4 * mot) * (0.9 + 0.2 * fract(c.id * 3.7) * var);
  col = mix(col, fl, c.a);
  vec3 nac = mix(uLvK3, mrFilm(0.3 + 1.2 * vnoise3(p * 4.0) + 0.7 * (1.0 - cv)), 0.35);
  col = mix(col, nac, c.b);
  col = mix(col, uLvK2, c.c * 0.8);
  rough = mix(uLvC.x, 0.12, c.b);
#elif defined(MR_SANDDOLLAR)
  // (bleached white, the petals creamier; pores and slits dark; stains of sand in patches; grooves greyer)
  col = uLvK0 * (0.9 + 0.12 * mot);
  col = mix(col, uLvK1, 0.5 * c.a);
  col = mix(col, uLvK3, max(c.b * 0.8, c.e.y * 0.9));
  col = mix(col, uLvK3 * 1.6, 0.4 * c.e.x);
  col = mix(col, uLvK2 * (0.8 + 0.4 * mot), 0.7 * c.c);
#elif defined(MR_JELLYFISH)
  // (the bell clear and faintly blue, its canals milky, the gonads violet, the fringe pale; denser toward the rim
  // and toward grazing angles; light carried through)
  float rimz = smoothstep(0.75, 1.15, c.e.x);
  col = uLvK0 * (0.85 + 0.2 * mot);
  col = mix(col, uLvK2, 0.75 * c.a);
  col = mix(col, uLvK1 * (0.8 + 0.4 * mot), c.b);
  col = mix(col, vec3(0.95), 0.6 * c.c + 0.5 * c.e.z);
  float beyond = step(c.e.y, c.e.x);
  lvAlpha = mix(0.12 + 0.3 * uLvB.w * (1.0 - cv) + 0.15 * rimz + 0.35 * c.a + 0.6 * c.b + 0.5 * c.c + 0.3 * c.e.z, 0.06, beyond);
  lvGlowK = mix(uLvK0, uLvK1, c.b) * (0.25 + 0.5 * c.b) * (1.0 - beyond);
  rough = uLvC.x;
#elif defined(MR_FOAM)
  // (white at the bubbles' rims and the borders between, clearer and greyer in their middles where the water below
  // shows; thin-film colours on the large ones; dark water between the rafts; brown scum)
  vec3 water = uLvK1 * (0.7 + 0.5 * mot);
  float rim = smoothstep(0.55, 0.95, c.a);
  vec3 bub = mix(mix(uLvK0 * 0.7, water, 0.3 * (1.0 - c.c * 0.4)), uLvK0, rim);
  bub = mix(bub, bub * mrFilm(0.2 + 2.0 * c.a + 0.6 * (1.0 - cv) + c.id * 3.0) * 1.3, uLvB.z * 0.45 * smoothstep(0.4, 0.9, c.a) * step(c.c, 0.5));
  vec3 border = uLvK0 * 0.95;
  col = mix(border, bub, c.e.x);
  col = mix(water, col, smoothstep(0.1, 0.5, c.b));
  float scum = uLvB.w * smoothstep(0.5, 0.75, vnoise3(p * 1.2 + 9.0) + 0.2 * vnoise3(p * 5.0));
  col = mix(col, uLvK2 * (0.8 + 0.3 * mot), scum * 0.7 * c.b);
  float grit = uLvB.w * step(0.9, hash31(floor(p * 160.0))) * c.b;
  col = mix(col, uLvK2 * 0.5, grit);
  rough = mix(0.08, 0.3, scum);
#endif
  s.color = col * (1.0 - 0.3 * crevice);
  s.rough = clamp(rough, 0.04, 1.0);
  return s;
}
`;
