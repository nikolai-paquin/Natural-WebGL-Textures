// Bare ground: dunes, rippled wet sand, cracked earth and salt flats, clay clods, packed dirt, weathered rock, a bed of
// pebbles, ropy lava, ash, charcoal and a shingle beach; any of them with water standing in its hollows or rain falling on it (GROUND,
// GROUND_WATER). Worked out in the object's own coordinates (LIVING, NOISE3 and the depth layer's DEPTH_PARS first),
// their relief drawn by the shared depth layer, which bakes it into a map, marches it and shadows it.
// Uniforms (living/material.ts, packed by terrain/params.ts): uLvA (features per unit, variation, water level, rain),
// uLvB (the kind's four fields), uLvC (roughness, -, sparkle, damp), uLvD (direction as cos, sin; glint exponent,
// caustics); colours uLvK0 (the body) to uLvK2, uLvK3 the water's tint.
// One define names the kind: GR_DUNES, GR_RIPPLES, GR_CRACKS, GR_MUD, GR_CLODS, GR_DIRT, GR_ROCK, GR_PEBBLES, GR_LAVA, GR_ASH,
// GR_CHARCOAL, GR_SHINGLE. Most are laid out in the plane, q = (x + 0.7 z, y - 0.45 z), turned to the direction where they have
// one (the wind, the flow, the grain), so they suit the slab.
//
// The kinds and where their looks come from:
//  - Dunes: transverse dunes, a long gentle windward (stoss) slope up to a sharp brink and a steep lee slip face at
//    the angle of repose, about 34 degrees, where sand avalanches down in grain-flow tongues; the crests wander.
//    Impact ripples cover the stoss slope, their crests across the wind, each asymmetric too (gentle stoss, short
//    lee), fading toward the brink and absent from the slip face; coarse pale grains gather on the ripple crests,
//    heavy dark minerals in the troughs (Bagnold, "The Physics of Blown Sand and Desert Dunes", 1941, ch. 10 and 13).
//  - Wet sand: wave (oscillation) ripples left by the swash, symmetric with sharp crests and rounded troughs, their
//    crests forking (Y-junctions) where the ripple spacing changes; water left standing in the troughs, the rest damp;
//    fragments of shell, dark heavy minerals in the troughs (Allen, "Sedimentary Structures", 1982, on wave ripples).
//  - Cracked earth and salt flats: a drying layer shrinks and splits into polygons; the first cracks run straight and
//    meet later ones at T-junctions, the plates curl up at their rims as their tops dry and shrink first, and finer
//    cracks part the plates again (Goehring, Mahadevan & Morris, "Nonequilibrium scale selection mechanism for
//    columnar jointing", PNAS 2009; Goehring, "Evolving fracture patterns: columnar joints, mud cracks and polygonal
//    terrain", Phil. Trans. R. Soc. A 2013). On a salt pan the polygons' borders are pushed up into ridges by salt
//    crystallising in them instead of opening (Lasser et al., "Salt polygons and porous media convection", Phys. Rev.
//    X 2023), the crust between knobbly and glinting. Cells with straight walls: Worley 1996, with the distance to
//    the true wall (the nearest bisector) so the plates are straight-sided.
//  - A dried mud flat: the same physics followed further, cracks in generations as Goehring 2013 and Bohn, Pauchard
//    & Couder (Phys. Rev. E 2005) describe them: wide old cracks round plates of uneven size, then narrower later
//    ones splitting each plate, ending on the old ones at T-junctions and meeting them near square (the net is
//    glsl/crack.ts's); each crack wider and narrower along its length; the plates' rims curled up; a dusty skin.
//  - Wet clay: one continuous kneaded mass, soft folds, lumps rising out of it, the drags of fingers or a tool with
//    their furrows and the clay pushed up beside them, glossy with water drawn to the surface; brown-grey with rust-orange
//    mottles where iron has oxidised round old root channels (redoximorphic mottling: Vepraskas, "Redoximorphic
//    Features for Identifying Aquic Conditions", 1992).
//  - Packed dirt: trodden earth in broad undulations, small stones set in it, hollows where water stands.
//  - Weathered rock: lumps, fissures along joints, solution pits; barnacles (Balanus: a cone of plates round a
//    central opening) above the water line, red coralline crust and green algae below it.
//  - River bed: rounded stones settled in sand, each its own size and stone, partly buried, the sand rippled by the
//    current between them; under shallow water with caustics.
//  - Pahoehoe lava: the skin dragged into ropes as the flow beneath moves on, the folds bowed downstream; gas
//    vesicles of two sizes broken open at the surface; a glassy skin, oxidised red-brown in places (Macdonald,
//    "Pahoehoe, aa, and block lava", Am. J. Sci. 1953).
//  - Ash: fine powder in soft swells and slumps, caked into small clumps, with flecks of charcoal and of white,
//    fully burned ash.
//  - Charcoal: wood carbonised whole, shrinking more across the grain than along it, so it checks into chunks of very
//    uneven size along the rays and across the grain, the cross-breaks slanted and never lined up, corners knocked
//    off, a few split again by hairline checks, grey ash in the checks; the growth rings still in it, as arcs where
//    end grain shows; a silky graphite lustre, the faint metal
//    sheen of turbostratic carbon (Antal & Gronli, "The art, science, and technology of charcoal production", Ind.
//    Eng. Chem. Res. 2003).
//  - Shingle: a storm beach of flint pebbles, flattened and well sorted by the waves, packed edge to edge and leaning
//    one way, imbricated, each on its neighbour (Bird, "Coastal Geomorphology: An Introduction", 2nd ed., Wiley 2008,
//    ch. 6 on shingle beaches); flints grey, brown and black, some with a white cortex rind; a few chalk pebbles;
//    grit and shell bits in the gaps; strands of wrack left by the tide.
// Nothing lies on a lattice that shows: cells are jittered and warped, crests wander, sizes and tones come from hashes,
// and detail finer than the footprint fades to its mean.
// Written for this project from the sources cited; no third-party shader code.

import { LIVING } from './living';
import { GROUND, GROUND_WATER, GROUND_SHADE } from './ground';
import { CRACK } from './crack';

/** Lv lvAt(p, px): the kind's shapes, kept for the colour; lvHeight. */
export const TERRAIN_HEIGHT = /* glsl */ `${LIVING}${GROUND}
#if defined(GR_MUD) || defined(GR_SHINGLE)
${CRACK}
#endif
// Cells with straight walls (Worley 1996, the wall the nearest bisector): the distance to the wall, the cell's id,
// and the offset to its centre in o.
float grVor(vec2 q, out float id, out vec2 o) {
  vec2 b = floor(q), f = q - b, n1 = vec2(9.0), g1 = vec2(0.0);
  vec2 rs[9];
  float d1 = 99.0;
  for (int k = 0; k < 9; k++) {
    vec2 g = vec2(float(k % 3) - 1.0, float(k / 3) - 1.0);
    float h = hash31(vec3(b + g, 7.7));
    vec2 r = g + 0.15 + 0.7 * vec2(h, fract(h * 37.13)) - f;
    rs[k] = r;
    float d = dot(r, r);
    if (d < d1) { d1 = d; n1 = r; g1 = g; }
  }
  // (the wall: the nearest of the bisectors between the nearest point and each other, from the points kept above)
  float wall = 9.0;
  for (int k = 0; k < 9; k++) {
    vec2 r = rs[k], w = r - n1;
    if (dot(w, w) < 1e-6) continue;
    wall = min(wall, dot(0.5 * (n1 + r), w) * inversesqrt(dot(w, w)));
  }
  id = hash31(vec3(b + g1, 3.1)); o = n1;
  return wall;
}
// (shingle: the pebble's own id, and how high the grit is banked against it, for the colour's foot)
vec2 grPeb = vec2(0.0);
Lv grKind(vec3 p, float px) {
  Lv c = lvNew();
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
  vec2 pl = lvPlane(p);
#if defined(GR_DUNES)
  // (x along the wind; the crest wanders; t the place in the dune's wavelength, the brink at sf)
  vec2 q = lvTurn(pl) * k;
  float x = q.x + 0.9 * var * (vnoise3(vec3(q.y * 0.4, 1.0, 2.0)) - 0.5) + 0.3 * (vnoise3(vec3(q * 0.9, 5.0)) - 0.5);
  float t = fract(x), sf = 0.86, slip = step(sf, t);
  float u = t / sf, v = (t - sf) / (1.0 - sf);
  // (stoss: rising, steepest near the brink; slip face: a straight fall at the angle of repose; the two lines met in
  // a smooth minimum, so the brink is sharp but not a crease finer than a pixel)
  float sl = 1.0 - v, st = u * u * (1.2 - 0.2 * u), bk = max(0.06 - abs(sl - st), 0.0) / 0.06;
  float dune = min(sl, st) - bk * bk * 0.015;
  // (impact ripples on the stoss, across the wind, wandering and forking; none on the slip face)
  float R = 11.0, rx = x * R + 1.4 * vnoise3(vec3(q * 1.6, 3.0)) + 0.5 * vnoise3(vec3(q * 4.1, 9.0));
  float rt = fract(rx), rip = rt < 0.72 ? rt / 0.72 : (1.0 - rt) / 0.28;
  rip = rip * rip * (3.0 - 2.0 * rip);
  float on = (1.0 - slip) * smoothstep(0.0, 0.15, u) * smoothstep(1.0, 0.85, u) * (1.0 - smoothstep(0.2, 0.6, qpx * R));
  // (grain-flow tongues down the slip face: shallow lobes side by side)
  float tongue = slip * (vnoise3(vec3(q.y * 7.0, v * 1.2, 7.0)) - 0.5) * smoothstep(0.0, 0.3, v) * (1.0 - smoothstep(0.2, 0.6, qpx * 7.0));
  c.a = rip * on; c.b = slip; c.id = t; c.e = vec3(u, v, on);
  c.h = vec2(0.5 + uLvB.y * (dune - 0.5) + 0.09 * uLvB.x * (rip - 0.5) * on + 0.14 * tongue,
             0.5 + 0.5 * (dpGrit(p * 220.0, px * 220.0) - 0.5));
#elif defined(GR_RIPPLES)
  // (wave ripples: symmetric, sharp-crested, round-troughed; the phase wandering so crests fork; broad hollows)
  vec2 q = lvTurn(pl) * k;
  float rx = q.x + 1.1 * vnoise3(vec3(q * 0.35, 2.0)) + 0.35 * vnoise3(vec3(q * 1.2, 4.0));
  float rip = 1.0 - pow(abs(sin(3.1416 * rx)), 0.75);
  rip *= 1.0 - smoothstep(0.15, 0.5, qpx);
  float low = dpLumps(p * 0.45, px * 0.45);
  // (shell fragments: a few flat flakes lying on the sand)
  vec2 o;
  vec4 sh = lvCell2(pl * k * 6.0 + 1.3, o);
  float shell = smoothstep(0.17, 0.12, length(o * vec2(1.0, 1.7))) * step(1.0 - 0.5 * uLvB.y, fract(sh.z * 3.1)) * (1.0 - smoothstep(0.2, 0.6, qpx * 6.0));
  c.a = rip; c.b = shell; c.id = sh.z; c.e = vec3(low, 0.0, 0.0);
  c.h = vec2(0.5 + 0.55 * (low - 0.5) + 0.32 * uLvB.x * (rip - 0.55), 0.5 + 0.35 * (dpGrit(p * k * 40.0, qpx * 40.0) - 0.5) + 0.25 * shell);
#elif defined(GR_CRACKS)
  // (straight-sided plates; each crack its own width along it; the plates curl up at their rims; ridges instead of
  // gaps on a salt pan; a finer net inside the plates)
  vec2 q = pl * k + 0.25 * vec2(vnoise3(vec3(pl * k * 0.6, 1.0)), vnoise3(vec3(pl * k * 0.6, 5.0)));
  float id; vec2 o;
  float wall = grVor(q, id, o);
  float wn = vnoise3(vec3(q * 3.0, 2.0));
  float w = uLvB.x * (0.03 + 0.06 * wn) * (1.0 - uLvB.z);
  float crack = 1.0 - smoothstep(w, w + 0.02 + qpx, wall);
  float curl = smoothstep(0.32, 0.0, wall) * uLvB.y;
  float ridge = uLvB.z * exp(-gsq(wall / (0.035 + 0.04 * wn)));
  float fine = 0.0;
  if (uLvB.z < 0.5) {
    vec4 f = dpCell4(vec3(q * 3.1, 4.0) + 0.3 * vnoise3(vec3(q * 5.0, 3.0)));
    fine = (1.0 - smoothstep(0.0, 0.04 + qpx * 8.0, f.y - f.x)) * step(0.35, f.z) * (1.0 - smoothstep(0.1, 0.3, qpx * 3.1)) * (1.0 - crack) * (1.0 - uLvB.z);
  }
  // (the crust's blisters and knobs, the plate's own lumps)
  float crust = uLvB.w * (smoothstep(0.4, 0.8, vnoise3(vec3(q * 7.0, 6.0))) + 0.5 * smoothstep(0.5, 0.8, vnoise3(vec3(q * 19.0, 2.0))) - 0.4) * (1.0 - smoothstep(0.2, 0.6, qpx * 9.0));
  c.a = crack; c.b = curl; c.id = id; c.e = vec3(fine, ridge, wall);
  c.h = vec2(0.62 + 0.16 * curl + 0.25 * ridge - 0.6 * crack + 0.1 * (vnoise3(vec3(q * 0.7, 8.0)) - 0.5) + 0.03 * (fract(id * 7.1) - 0.5),
             0.5 + 0.3 * (mix(0.5, vnoise3(p * k * 25.0), 1.0 - smoothstep(0.25, 0.6, qpx * 25.0)) - 0.5) - 0.4 * fine + 0.6 * crust);
#elif defined(GR_MUD)
  // (a crack net in generations, glsl/crack.ts: wide old cracks round uneven plates, narrower later ones splitting
  // each plate and ending on its rim; each crack wider and narrower along its length; the plates dished, their rims
  // curled up, highest at the corners where two cracks meet; a thin dusty skin over them)
  vec2 q = pl * k;
  vec4 N = ckNet(q, 2.1, uLvB.w);
  float wn = vnoise3(vec3(q * 1.6, 2.0)), wm = vnoise3(vec3(q * 4.5, 9.0));
  float w1 = uLvB.x * (0.025 + 0.075 * wn * wn + 0.015 * wm);
  float w2 = uLvB.x * (0.006 + 0.022 * wm) * (0.4 + wn);
  float keep2 = (1.0 - smoothstep(0.15, 0.45, qpx * 2.1)) * N.w;
  // (the walls fall away in a rounded V, softened by the footprint so the edge does not stair-step)
  float c1 = 1.0 - smoothstep(w1, w1 + 0.015 + qpx, N.x);
  float c2 = (1.0 - smoothstep(w2, w2 + 0.01 + qpx, N.y)) * keep2;
  float v1 = smoothstep(w1 + 0.014 + qpx, 0.3 * w1, N.x), v2 = smoothstep(w2 + 0.007 + qpx, 0.0, N.y) * keep2;
  float rim = min(N.x, 1.6 * N.y + 0.02);
  float curl = uLvB.y * (smoothstep(0.3, 0.0, N.x) * 0.8 + 0.3 * smoothstep(0.06, 0.0, N.y) * keep2) * (1.0 - c1);
  float crust = uLvB.z * (smoothstep(0.45, 0.8, vnoise3(vec3(q * 6.0, 6.0))) - 0.3) * (1.0 - smoothstep(0.2, 0.6, qpx * 9.0));
  float tilt = 0.06 * (fract(N.z * 7.1) - 0.5) * (1.0 - v1);
  c.a = max(c1, 0.8 * c2); c.b = curl; c.id = N.z; c.e = vec3(0.0, rim, c2);
  c.h = vec2(0.66 + 0.16 * curl + tilt - 0.62 * v1 - 0.22 * v2 * (1.0 - v1) + 0.07 * (vnoise3(vec3(q * 0.6, 8.0)) - 0.5),
             0.5 + 0.2 * (vnoise3(p.zxy * k * 9.0) - 0.5) + 0.2 * (mix(0.5, vnoise3(p.yzx * k * 23.0 + 5.0), 1.0 - smoothstep(0.25, 0.6, qpx * 23.0)) - 0.5) + 0.5 * crust + 0.25 * c1 * (wm - 0.5));
#elif defined(GR_CLODS)
  // (wet clay worked by hand, one continuous plastic mass: a slow swell; soft kneaded folds, the ridges of a ridged
  // noise over a warped domain (Musgrave, "Texturing and Modeling", 3rd ed. 2003, ch. 16, ridged multifractals),
  // their crests rounded, as dough folds; lumps that rise out of the mass rather than lie on it, each a smooth bump
  // whose foot runs into the surface with no edge (a bump flat in value and slope at its rim); and the drags of
  // fingers or a tool, strokes each its own way and length, smoothing the clay under them, three or four parallel
  // furrows in each with the displaced clay heaped in low ridges along the stroke's sides, fading at its ends)
  vec2 q = lvTurn(pl) * k;
  vec2 w = q + 0.8 * vec2(vnoise3(vec3(q * 0.35, 2.0)), vnoise3(vec3(q * 0.35, 6.0)));
  float swell = 0.6 * vnoise3(vec3(w * 0.45, 1.0)) + 0.4 * vnoise3(vec3(w * 1.2, 4.0));
  float fn = vnoise3(vec3(w * 0.85, 9.0)) + 0.25 * vnoise3(vec3(w * 2.3, 3.0));
  float fold = 1.0 - abs(2.0 * fn - 1.25);
  fold = smoothstep(0.2, 0.95, fold);
  vec2 o;
  vec4 C = lvCell2(w * 0.75 + 3.0, o);
  // (the bump from the distance to the nearest point alone, its size and share from a smooth noise, so nothing
  // changes where the nearest point does)
  float lump = smoothstep(0.35, 0.65, vnoise3(vec3(w * 0.5, 5.0))) * lsq(dpSat(1.0 - lsq(C.x / 0.5)));
  // (a drag: in cells of a coarse grid, one stroke each, turned its own way; along runs its length, across its width)
  vec2 so;
  vec4 S = lvCell2(q * 0.5 + 7.0, so);
  float sa = 6.2832 * fract(S.z * 9.1);
  vec2 sl = lvRot(so, sa);
  float slen = 0.45 + 0.15 * fract(S.z * 4.3), swid = 0.13 + 0.05 * fract(S.z * 6.1);
  float along = abs(sl.x) / slen;
  // (bowed, as a hand's drag is, and narrowing toward its ends)
  float acr = (sl.y - 1.2 * (fract(S.z * 5.9) - 0.5) * sl.x * sl.x) / (swid * (1.0 - 0.45 * along * along));
  // (each stroke kept inside its own cell, fading before the cell's wall, so none is cut where the nearest changes)
  float inside = smoothstep(0.02, 0.2, S.y - S.x);
  float stroke = uLvB.y * step(0.15, fract(S.z * 2.7)) * smoothstep(1.0, 0.6, along) * smoothstep(1.15, 0.85, abs(acr)) * inside;
  float nf = 2.0 + floor(2.0 * fract(S.z * 8.3));
  float furrow = (0.5 - 0.5 * cos(6.2832 * nf * 0.5 * (acr + 1.0))) * smoothstep(1.0, 0.7, abs(acr)) * (1.0 - along * along) * (0.6 + 0.4 * vnoise3(vec3(sl * 6.0, 2.0))) * (1.0 - smoothstep(0.2, 0.6, qpx * 6.0 * nf));
  float heap = exp(-lsq((abs(acr) - 1.05) / 0.2)) * smoothstep(1.1, 0.6, along) * inside;
  float base = 0.4 + 0.7 * (swell - 0.5) + 0.38 * fold + 0.35 * uLvB.x * lump;
  float smooth_ = stroke;
  float hx = mix(base, 0.42 + 0.35 * (swell - 0.5), 0.6 * smooth_) - 0.08 * stroke * furrow + 0.08 * uLvB.y * heap * step(0.15, fract(S.z * 2.7));
  c.a = stroke; c.b = 0.0; c.c = lump; c.id = C.z; c.e = vec3(swell, fold, furrow * stroke);
  c.h = vec2(hx,
             0.5 + 0.1 * (1.0 - smooth_) * (dpGrit(p * k * 14.0, qpx * 14.0) - 0.5) - 0.12 * stroke * (vnoise3(vec3(sl.x * k * 2.0, acr * 9.0, 3.0)) - 0.5) * (1.0 - smoothstep(0.2, 0.6, qpx * 9.0)));
#elif defined(GR_DIRT)
  // (trodden earth in broad swells and hollows; small stones set in it, the larger standing out)
  float swell = dpLumps(p * k * 0.3, px * k * 0.3);
  vec2 o;
  vec4 st = lvCell2(pl * k * 3.0, o);
  float r = (0.1 + 0.2 * fract(st.z * 5.7)) * uLvB.x * 1.6;
  // (angular: half round, half diamond, each turned its own way)
  vec2 lo = lvRot(o, st.z * 6.28) * vec2(1.0, 1.3);
  float dl = mix(length(lo), 0.75 * (abs(lo.x) + abs(lo.y)), 0.6) / max(r, 1e-3);
  float stone = sqrt(dpSat(1.0 - dl * dl)) * step(0.55, fract(st.z * 9.1));
  float rut = uLvB.y * smoothstep(0.25, 0.0, abs(fract(lvTurn(pl).x * k * 0.35 + 0.3 * vnoise3(p * 0.7)) - 0.5) - 0.12);
  c.a = step(1e-3, stone); c.id = st.z; c.e = vec3(swell, stone, rut);
  c.h = vec2(0.5 + 0.9 * (swell - 0.5) - 0.3 * rut + 0.12 * stone * (1.0 - smoothstep(0.3, 0.8, qpx * 3.0)),
             0.5 + 0.45 * (dpGrit(p * k * 14.0, qpx * 14.0) - 0.5));
#elif defined(GR_ROCK)
  // (lumps; fissures along joints; small solution pits; barnacles where the kind asks for them)
  float lump = dpLumps(p * k * 0.5, px * k * 0.5);
  vec4 J = dpCellWarped(p, k * 0.8);
  float fis = (1.0 - smoothstep(0.0, 0.05 * uLvB.x + 0.01 + qpx, J.y - J.x)) * step(0.3, fract((J.z + J.w) * 7.3));
  float pn = vnoise3(p * k * 6.0 + 4.0);
  float pit = uLvB.y * smoothstep(0.7, 0.8, pn) * (1.0 - smoothstep(0.2, 0.6, qpx * 6.0));
  vec2 o = vec2(1.0);
  vec4 B = vec4(0.0);
  if (uLvB.z > 0.0) B = lvCell2(pl * k * 5.0 + 2.1, o);
  float br = length(o) / (0.16 + 0.24 * fract(B.z * 3.1));
  float barn = uLvB.z * step(0.3, fract(B.z * 5.9)) * step(0.45, vnoise3(p * k * 1.3 + 8.0) + 0.2 * fract(B.z * 2.3)) * (1.0 - smoothstep(0.2, 0.6, qpx * 5.0));
  float cone = barn * (smoothstep(1.0, 0.25, br) - 1.3 * smoothstep(0.32, 0.18, br)) * step(br, 1.0);
  c.a = fis; c.b = pit; c.id = J.z; c.e = vec3(lump, barn * step(br, 1.0), br);
  c.h = vec2(0.5 + 0.95 * (lump - 0.5) - 0.45 * fis - 0.2 * pit, 0.5 + 0.35 * (dpGrit(p * k * 10.0, qpx * 10.0) - 0.5) + 0.45 * cone);
#elif defined(GR_PEBBLES)
  // (stones settled one per cell, overlapping: the proudest at the point wins; the sand between rippled by the current)
  vec2 q = pl * k, b = floor(q), f = q - b;
  vec4 best = vec4(0.0);
  for (int j = 0; j < 9; j++) {
    vec2 g = vec2(float(j % 3) - 1.0, float(j / 3) - 1.0);
    float h0 = hash31(vec3(b + g, 1.3)), h1 = fract(h0 * 17.13), h2 = fract(h0 * 41.71);
    vec2 o = g + 0.5 + 0.55 * (vec2(h1, h2) - 0.5) - f;
    float R = 0.42 + 0.3 * var * (fract(h0 * 93.7) - 0.5), el = 1.0 + 0.6 * var * fract(h0 * 7.3);
    vec2 lo = lvRot(o, 6.2832 * fract(h0 * 3.7)) / vec2(R * sqrt(el), R / sqrt(el));
    float d = dot(lo, lo);
    if (d >= 1.0) continue;
    float ht = (R / 0.42) * (0.75 + 0.3 * h1) * pow(1.0 - d, 0.45);
    if (ht > best.x) best = vec4(ht, sqrt(d), h0, 1.0);
  }
  vec2 cq = lvTurn(pl) * k * 3.0;
  float sr = fract(cq.x + 0.8 * vnoise3(vec3(cq * 0.4, 2.0)));
  float sand = 0.2 + 0.08 * (sr < 0.7 ? sr / 0.7 : (1.0 - sr) / 0.3) * (1.0 - smoothstep(0.2, 0.6, qpx * 3.0)) + 0.1 * (vnoise3(vec3(q * 0.5, 4.0)) - 0.5);
  float bury = uLvB.x * 0.5;
  float stone = best.x * 0.75 + 0.1 - bury;
  float on = smoothstep(sand - 0.01, sand + 0.02, stone);
  c.a = on; c.b = best.y; c.id = best.z;
  c.h = vec2(max(stone, sand), 0.5 + mix(0.4 * (dpGrit(p * k * 20.0, qpx * 20.0) - 0.5), 0.15 * (vnoise3(p * k * 6.0) - 0.5), on));
#elif defined(GR_LAVA)
  // (ropes: folds across the flow, bowed downstream, in belts; vesicles of two sizes; fine cooling cracks)
  vec2 q = lvTurn(pl) * k;
  // (the flow in lobes side by side; in each, the folds in arcs bowed downstream about the lobe's middle, each lobe
  // its own spacing; rounded crests, creased troughs; the ropes fade toward the lobe's edges)
  vec2 lo;
  float wn = vnoise3(vec3(q * 0.5, 1.0));
  vec4 lb = lvCell2(q * 0.35 + 0.3 * vec2(wn, 1.0 - wn), lo);
  float u = (-lo.x + (0.8 + 0.8 * fract(lb.z * 3.1)) * lo.y * lo.y) * (11.0 + 5.0 * fract(lb.z * 7.7)) + 1.2 * wn;
  float belt = smoothstep(0.75, 0.35, lb.x) * smoothstep(0.0, 0.12, lb.y - lb.x);
  float rope = sqrt(abs(sin(3.1416 * u))) * belt * uLvB.x * (1.0 - smoothstep(0.2, 0.6, qpx * 5.0));
  // (vesicles: one per cell in some cells, of every size from pinholes to large; the deep ones in the large relief,
  // the pinholes in the fine)
  vec2 vo;
  vec4 V = lvCell2(pl * k * 6.0 + 5.3, vo);
  float vr = 0.3 * pow(fract(V.z * 3.7), 2.0) + 0.06;
  float vs = uLvB.y * smoothstep(vr, vr * 0.4, V.x) * step(0.45, V.z) * (1.0 - smoothstep(0.2, 0.6, qpx * 6.0 * 0.15 / vr));
  float ves = vs * step(0.12, vr), ves2 = vs * step(vr, 0.12);
  vec4 W = V;
  // (each lobe inflated, highest in its middle)
  float lobe = sqrt(dpSat(1.0 - gsq(lb.x / 0.9)));
  c.a = rope; c.b = max(ves, ves2); c.id = V.z; c.e = vec3(belt, lobe, W.z + step(W.x, 0.1) * step(W.z, 0.45));
  c.h = vec2(0.5 + 0.7 * (lobe - 0.5) + 0.3 * rope - 0.45 * ves, 0.5 + 0.2 * (mix(0.5, vnoise3(p * k * 12.0), 1.0 - smoothstep(0.25, 0.6, qpx * 12.0)) - 0.5) - 0.5 * ves2);
#elif defined(GR_ASH)
  // (soft swells and slumps; small caked clumps; fine powder)
  float sw = dpLumps(p * k * 0.4, px * k * 0.4);
  vec4 C = dpCell4(p * k * 4.0);
  float clump = uLvB.x * smoothstep(0.38, 0.1, C.x) * step(0.55, C.z) * (0.6 + 0.4 * fract(C.z * 7.0)) * (1.0 - smoothstep(0.2, 0.6, qpx * 4.0));
  vec2 o;
  vec4 F = lvCell2(pl * k * 9.0, o);
  float fleck = step(1.0 - 0.35 * uLvB.y, fract(F.z * 3.7)) * smoothstep(0.3, 0.16, length(o * vec2(1.0, 0.6 + fract(F.z * 9.0)))) * (1.0 - smoothstep(0.2, 0.6, qpx * 9.0));
  c.a = clump; c.b = fleck; c.id = F.z; c.e = vec3(sw, 0.0, 0.0);
  c.h = vec2(0.5 + 1.2 * (sw - 0.5) + 0.25 * clump, 0.5 + 0.25 * (dpGrit(p * k * 30.0, qpx * 30.0) - 0.5) + 0.25 * fleck);
#elif defined(GR_CHARCOAL)
  // (u across the grain, v along it. Wood shrinks about twice as much round the rings as along the rays and hardly at
  // all along the grain (Antal & Gronli 2003), so a lump checks deep along the grain first, into columns of very
  // uneven width whose walls wander and are jagged, and then across it, each column at its own places, spacing and
  // slant, so the cross-breaks never line up from column to column. Each block is a chunk of its own: tipped its own
  // way and standing at its own height, its edges broken soft, one corner of many knocked off in a facet that slopes
  // away (a chip); a hairline splits some again; a few show end grain, their growth rings as fine arcs)
  vec2 q = lvTurn(pl) * k;
  float jg = vnoise3(vec3(q * 5.0, 3.0)) - 0.5;
  float u = q.y + 0.9 * vnoise3(vec3(q * 0.35, 1.0)) + 0.25 * vnoise3(vec3(q * 1.4, 6.0)) + 0.06 * jg;
  float cu = floor(u);
  float u0 = cu + 0.7 * (hash31(vec3(cu, 1.0, 3.0)) - 0.5), u1 = cu + 1.0 + 0.7 * (hash31(vec3(cu + 1.0, 1.0, 3.0)) - 0.5);
  float col = u < u0 ? cu - 1.0 : (u > u1 ? cu + 1.0 : cu);
  float a0 = col + 0.7 * (hash31(vec3(col, 1.0, 3.0)) - 0.5), a1 = col + 1.0 + 0.7 * (hash31(vec3(col + 1.0, 1.0, 3.0)) - 0.5);
  float wu = a1 - a0, fu = (u - a0) / wu;
  float hc = hash31(vec3(col, 2.0, 3.0));
  float rl = 0.45 + 1.2 * hc;
  float v = q.x * rl / wu + 7.0 * hc + 0.8 * (fract(hc * 13.7) - 0.5) * fu + 0.45 * vnoise3(vec3(q * 0.8, 8.0)) + 0.08 * jg, row = floor(v), fv = v - row;
  float hb = hash31(vec3(col, row, 5.0));
  // (the distance to the block's walls in q's units: along the grain checks are the deeper, older ones)
  float eu = min(fu, 1.0 - fu) * wu, ev = min(fv, 1.0 - fv) * wu / rl;
  float jag = 0.05 * jg;
  float wa = 0.03 + 0.08 * uLvB.x * (0.4 + vnoise3(vec3(q * 1.3, 5.0)));
  float wb = (0.015 + 0.06 * uLvB.x * fract(hb * 5.3)) * (0.3 + vnoise3(vec3(q * 2.1, 9.0)));
  float ca = 1.0 - smoothstep(wa, wa + 0.04 + qpx, eu + jag);
  float cb = 1.0 - smoothstep(wb, wb + 0.04 + qpx, ev + jag);
  // (hairline checks: some blocks split once more, across or along, short of their rims)
  float sp = step(0.6, fract(hb * 3.1));
  float hx = fract(hb * 7.7) < 0.5 ? abs(fu - 0.35 - 0.3 * fract(hb * 11.0)) * wu : abs(fv - 0.35 - 0.3 * fract(hb * 13.0)) * wu / rl;
  float hair = sp * (1.0 - smoothstep(0.006, 0.02 + qpx, hx + 0.5 * jag)) * smoothstep(0.02, 0.12, min(eu, ev)) * (1.0 - smoothstep(0.2, 0.6, qpx * 20.0));
  float crack = max(ca, cb * 0.9) * uLvB.x;
  // (a knocked-off corner: in most blocks one corner, chosen by its hash, cut by a plane sloping down into it)
  vec2 cc = vec2(fract(hb * 17.3) < 0.5 ? fu : 1.0 - fu, fract(hb * 23.9) < 0.5 ? fv : 1.0 - fv) * vec2(wu, wu / rl);
  float chipS = step(0.3, fract(hb * 31.1)) * (0.2 + 0.35 * fract(hb * 37.7));
  float chip = max(0.0, chipS - (cc.x + cc.y) * (0.9 + 0.3 * jg));
  // (the face proper, clear of the checks' walls and the chip: only some faces take the graphite sheen)
  float face = smoothstep(wa + 0.03, wa + 0.1, eu) * smoothstep(wb + 0.03, wb + 0.1, ev) * (1.0 - smoothstep(0.0, 0.04, chip));
  float edge = smoothstep(0.0, 0.06, min(eu, ev) + 0.03 * jg);
  float endg = step(0.78, fract(hb * 29.3));
  vec2 rc = q + vec2(3.0 * fract(hb * 41.0) - 1.5, 3.0 * fract(hb * 43.0) - 1.5);
  float ring = mix(sin(6.2832 * (q.y * 3.0 + 2.0 * vnoise3(vec3(q * 0.8, 4.0)))) * smoothstep(0.4, 0.7, vnoise3(vec3(q * 0.6, 12.0))), sin(6.2832 * (length(rc) * 4.0 + 0.6 * vnoise3(vec3(q * 1.5, 4.0)))), endg) * (1.0 - smoothstep(0.2, 0.6, qpx * 5.0));
  c.a = crack; c.b = ring; c.c = hair; c.id = hb; c.e = vec3(face, chip, endg);
  c.h = vec2(0.5 + 0.12 * edge * (1.0 - crack) - 0.6 * ca * uLvB.x - 0.4 * cb * uLvB.x * (1.0 - ca) + 0.3 * (hb - 0.5) + 0.3 * (fv - 0.5) * (hb - 0.5) + 0.25 * (fu - 0.5) * (fract(hb * 7.0) - 0.5) - 0.8 * chip,
             0.5 + 0.12 * uLvB.y * ring * (1.0 + endg) - 0.35 * hair + 0.08 * (vnoise3(vec3(q.x * 2.0, q.y * 45.0 + 3.0 * vnoise3(vec3(q, 2.0)), 1.0)) - 0.5) * (1.0 - endg) * (1.0 - smoothstep(0.2, 0.6, qpx * 60.0)));
#elif defined(GR_SHINGLE)
  // (flattened pebbles packed edge to edge in a power diagram, each a flattened ellipsoid in its cell leaning one
  // way, so they overlap like tiles; grit and small stones in the gaps, shell bits among them; strands of wrack laid
  // over all. c.b the place across the pebble, 0 middle to 1 rim)
  vec2 q = lvTurn(pl) * k;
  vec2 wq = q + 0.2 * vec2(vnoise3(vec3(q * 0.5, 1.0)), vnoise3(vec3(q * 0.5, 3.0)));
  vec2 o;
  float n2;
  vec4 C = ckCell(wq, 0.95, 0.06 + 0.3 * (1.0 - uLvB.x), 2.0, o, n2);
  float ro = length(o), t = ro / max(ro + C.x, 1e-4);
  float fill = mix(0.7 + 0.25 * fract(C.z * 3.1), 0.93, uLvB.x);
  float an = 0.6 * (fract(C.z * 5.7) - 0.5);
  float e = length(lvRot(o, an) * vec2(0.85, 1.25)) / (0.68 * fill);
  float tt = max(t / fill, e);
  float thick = 0.55 + 0.35 * fract(C.z * 9.1);
  // (imbricated: each pebble tilted, its upstream end lower, so it lies on its neighbour)
  float tilt = 0.18 * dot(lvRot(o, an), vec2(1.0, 0.0));
  float peb = step(tt, 1.0) * (thick * sqrt(dpSat(1.0 - tt * tt)) + tilt);
  // (the gaps' grit looked up only where no pebble covers the point)
  vec4 G = vec4(0.0, 0.0, C.z, 0.0);
  float gd = 1.0;
  if (tt > 0.95) { G = lvCell2(q * 3.3 + 5.0, o); gd = length(o) / (0.3 + 0.15 * fract(G.z * 7.0)); gd = mix(1.0, gd, smoothstep(0.95, 1.0, tt)); }
  // (the grit banked up against each pebble's foot, as the backwash leaves it, highest at the pebble and falling
  // away into the gap; the pebble joined to it by a fillet (lvSmax), so it lies in the beach rather than on it)
  float bank = 0.1 * smoothstep(1.0, 0.6, t) * smoothstep(0.8, 1.05, tt);
  float grit = 0.18 + bank + 0.06 * dpSat(1.0 - gd * gd) + 0.1 * (vnoise3(p * k * 6.0) - 0.5);
  float shell = uLvB.z * step(fract(G.z * 11.0), 0.25) * step(gd, 0.8);
  float on = smoothstep(-0.01, 0.01, 0.2 + 0.6 * peb - grit);
  float H = lvSmax(grit, 0.2 + 0.6 * peb, 0.06);
  // (the strands looked up only where the wrack lies)
  float wrack = uLvB.y * smoothstep(0.45, 0.6, vnoise3(vec3(q * 0.15, 9.0)) + 0.3 * uLvB.y);
  if (wrack > 0.0) {
    float wv = vnoise3(vec3(q * 0.22, 7.0)) + 0.15 * vnoise3(vec3(q * 1.2, 8.0));
    wrack *= 1.0 - smoothstep(0.012, 0.03 + qpx * 0.3, abs(wv - 0.5));
  }
  c.a = on; c.b = tt; c.c = wrack; c.id = on > 0.5 ? C.z : G.z;
  grPeb = vec2(C.z, bank);
  c.e = vec3(shell * (1.0 - on), t, 0.0);
  c.h = vec2(max(H, H * 0.6 + 0.42 * wrack) + 0.05 * (dpLumps(p * k * 0.15, px * k * 0.15) - 0.5),
             0.5 + mix(on < 1.0 ? 0.35 * (mix(0.5, vnoise3(p * k * 20.0), 1.0 - smoothstep(0.25, 0.6, qpx * 20.0)) - 0.5) : 0.0, on > 0.0 ? 0.1 * (vnoise3(p * k * 5.0 + C.z * 9.0) - 0.5) : 0.0, on) + 0.1 * wrack);
#endif
  return c;
}
${GROUND_WATER}
Lv lvAt(vec3 p, float px) {
  if (vec4(p, px) == lvKey) return lvLast;
  lvKey = vec4(p, px);
  Lv c = grKind(p, px);
  grFlood(c, p, px);
  lvLast = c;
  return c;
}
vec2 lvHeight(vec3 p, float px) { return lvAt(p, px).h; }
`;

/** Solid lvColour(p, px, crevice, n, v): the colour, roughness and metal at p, and the glint. */
export const TERRAIN_COLOUR = /* glsl */ `${GROUND_SHADE}
Solid lvColour(vec3 p, float px, float crevice, vec3 n, vec3 v) {
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
  Lv c = lvAt(p, px);
  Solid s = solidInit(uLvK0, uLvC.x);
  vec2 pl = lvPlane(p);
  float tone = 0.9 + 0.2 * vnoise3(p * 1.7);
  float damp = uLvC.w * smoothstep(0.3, 0.7, vnoise3(p * 0.8 + 5.0) + 0.3);
#if defined(GR_DUNES)
  // (coarse pale grains on the ripple crests, dark heavy minerals in the troughs; the slip face a little paler and
  // smoother where fresh sand has slid; grains speckled)
  float g = mix(0.5, vnoise3(p * 260.0), 1.0 - smoothstep(0.2, 0.6, px * 260.0));
  vec3 col = uLvK0 * (0.95 + 0.1 * vnoise3(p * 1.3)) * (0.92 + 0.16 * g);
  col = mix(col, uLvK1, 0.55 * c.e.z * smoothstep(0.45, 0.05, c.a) * var);
  col = mix(col, uLvK2, 0.35 * c.e.z * smoothstep(0.7, 1.0, c.a) + 0.18 * c.b);
  s.color = col;
  s.rough = uLvC.x;
  grGlint(p, n, 160.0, 0.3, px);
#elif defined(GR_RIPPLES)
  // (dark heavy minerals in the troughs; shell fragments pale; the sand speckled)
  vec3 col = uLvK0 * tone * (0.92 + 0.16 * mix(0.5, vnoise3(p * k * 50.0), 1.0 - smoothstep(0.2, 0.6, qpx * 50.0)));
  col = mix(col, uLvK1, 0.45 * smoothstep(0.35, 0.0, c.a) * var);
  col = mix(col, uLvK2 * (0.85 + 0.3 * fract(c.id * 11.0)), c.b);
  s.color = col;
  s.rough = uLvC.x;
  grGlint(p, n, k * 70.0, 0.2, px);
#elif defined(GR_CRACKS)
  // (the plates bleached paler at their curled rims; the cracks dark, the ground deep in them damp; a salt pan's
  // ridges whitest, its crust glinting)
  vec3 col = uLvK0 * tone * (0.94 + 0.12 * fract(c.id * 7.3) * var);
  col *= 1.0 + 0.12 * c.b;
  col = mix(col, uLvK1, 0.85 * c.a + 0.25 * c.e.x);
  col = mix(col, uLvK2, 0.6 * c.e.y);
  s.color = col;
  s.rough = mix(uLvC.x, 0.95, c.a);
  damp = max(damp, c.a * uLvC.w * 2.0);
  grGlint(p, n, k * 60.0, 0.3, px);
#elif defined(GR_MUD)
  // (the plates' tops bleached paler and dustier as they dried first, more so on the curled rims; each plate a shade
  // apart; down the cracks the walls darker and the floor darkest and damp; the hairlines faint)
  float dusty = mix(0.5, vnoise3(p * k * 30.0), 1.0 - smoothstep(0.2, 0.6, qpx * 30.0));
  vec3 col = uLvK0 * tone * (0.93 + 0.14 * fract(c.id * 7.3) * var) * (0.94 + 0.12 * dusty);
  col = mix(col, uLvK2, 0.35 * c.b + 0.12 * smoothstep(0.5, 0.8, vnoise3(p * k * 2.0 + 3.0)));
  col = mix(col, uLvK1, 0.9 * c.a);
  s.color = col;
  s.rough = mix(uLvC.x, 0.97, c.a);
  damp = max(damp, c.a * uLvC.w * 2.0);
#elif defined(GR_CLODS)
  // (clay brown-grey, mottled rust-orange and blue-grey in soft patches that follow the kneading; wet all over with
  // water drawn to the surface, the drags smoothest, darkest and glossiest, the tops of the folds and lumps drying a
  // little paler and duller)
  float m1 = smoothstep(0.55, 0.75, vnoise3(p * k * 1.3 + 3.0)) * uLvB.z, m2 = smoothstep(0.6, 0.8, vnoise3(p * k * 0.9 + 9.0)) * uLvB.z;
  vec3 col = uLvK0 * tone * (0.92 + 0.12 * vnoise3(p * k * 4.0));
  col = mix(col, uLvK1, m1 * 0.6);
  col = mix(col, uLvK2, m2 * 0.45);
  float top = smoothstep(0.55, 0.9, c.e.y) * 0.5 + 0.5 * smoothstep(0.3, 0.8, c.c);
  float wet = clamp(0.55 + 0.45 * c.a - 0.35 * top + 0.25 * crevice, 0.0, 1.0);
  col = mix(col, grWet(col, 0.6), wet);
  col *= 1.0 + 0.06 * top;
  s.color = col;
  s.rough = mix(uLvC.x, 0.22, wet);
#elif defined(GR_DIRT)
  // (earth, darker in the ruts and hollows; the stones each their own colour)
  vec3 col = uLvK0 * tone * (0.9 + 0.2 * mix(0.5, vnoise3(p * k * 20.0), 1.0 - smoothstep(0.2, 0.6, qpx * 20.0)));
  col *= 1.0 - 0.25 * c.e.z;
  vec3 st = mix(uLvK1, uLvK2, fract(c.id * 13.1)) * (0.8 + 0.4 * fract(c.id * 7.7));
  s.color = mix(col, st, c.a * smoothstep(0.0, 0.2, c.e.y));
  s.rough = mix(uLvC.x, 0.6, c.a);
#elif defined(GR_ROCK)
  // (stone with darker lichen-free streaks; fissures dark; barnacles chalky; below the water line red coralline crust
  // and green algae in patches)
  vec3 col = uLvK0 * tone * (0.88 + 0.24 * mix(0.5, vnoise3(p * k * 18.0), 1.0 - smoothstep(0.2, 0.6, qpx * 18.0)));
  col = mix(col, col * 0.45, 0.8 * c.a);
  col = mix(col, col * 0.7, 0.5 * c.b);
  float below = uLvA.z > 0.0 ? smoothstep(0.0, -0.08, c.c - uLvA.z - 0.05) : 0.0;
  float weed = uLvB.w * below * smoothstep(0.45, 0.7, vnoise3(p * k * 4.0 + 2.0) + 0.3 * (vnoise3(p * k * 13.0) - 0.5));
  float red = uLvB.w * below * smoothstep(0.55, 0.75, vnoise3(p * k * 3.0 + 7.0) + 0.3 * (vnoise3(p * k * 11.0 + 3.0) - 0.5));
  col = mix(col, uLvK1 * (0.8 + 0.4 * vnoise3(p * k * 9.0)), weed);
  col = mix(col, uLvK2, red * 0.85);
  col = mix(col, vec3(0.62, 0.6, 0.55) * (0.6 + 0.4 * smoothstep(0.2, 0.7, c.e.z)) * (0.8 + 0.3 * fract(c.id * 9.0)), c.e.y * (1.0 - below) * smoothstep(1.0, 0.9, c.e.z));
  // (the stone's own crystals: dark and pale specks)
  float sp = vnoise3(p * 90.0), kp = 1.0 - smoothstep(0.2, 0.6, px * 90.0);
  col *= 1.0 + kp * (0.35 * smoothstep(0.62, 0.7, sp) - 0.4 * smoothstep(0.38, 0.3, sp));
  s.color = col;
  s.rough = uLvC.x;
#elif defined(GR_PEBBLES)
  // (each stone its own, from the palette; some speckled; the sand paler, the stones' feet darker where they meet it)
  float h1 = fract(c.id * 13.7);
  vec3 st = (h1 < 0.45 ? uLvK0 : h1 < 0.8 ? uLvK1 : mix(uLvK0, uLvK2, 0.5)) * (0.75 + 0.5 * fract(c.id * 7.1));
  st *= 0.9 + 0.2 * vnoise3(p * k * 3.0 + c.id * 20.0);
  st = mix(st, st * 0.5, smoothstep(0.62, 0.7, vnoise3(p * k * 14.0 + c.id * 40.0)) * step(0.75, fract(c.id * 5.3)) * (1.0 - smoothstep(0.2, 0.6, qpx * 14.0)));
  vec3 sand = uLvK2 * tone * (0.9 + 0.2 * mix(0.5, vnoise3(p * k * 30.0), 1.0 - smoothstep(0.2, 0.6, qpx * 30.0)));
  s.color = mix(sand * (1.0 - 0.3 * crevice), st, c.a);
  s.rough = mix(0.9, uLvC.x, c.a);
#elif defined(GR_LAVA)
  // (black glassy skin; oxidised red-brown in patches; the vesicles' insides darker and duller)
  vec3 col = uLvK0 * (0.85 + 0.3 * vnoise3(p * k * 2.0));
  float ox = uLvB.z * smoothstep(0.5, 0.8, vnoise3(p * k * 0.6 + 4.0) + 0.3 * c.b);
  col = mix(col, uLvK1 * (0.8 + 0.4 * vnoise3(p * k * 6.0)), ox);
  col = mix(col, uLvK2, 0.4 * smoothstep(0.6, 1.0, c.a) * (1.0 - ox));
  s.color = mix(col, col * 0.5, c.b);
  s.rough = mix(uLvC.x, 0.9, max(c.b, ox));
  // (the glass glints facet by facet: a spot in the middle of some of the vesicles' cells that hold none)
  float fz = fract(c.e.z);
  lvGn = normalize(n + 1.2 * (fract(fz * vec3(17.1, 31.7, 47.3)) - 0.5));
  lvGlint = step(0.5, fract(fz * 3.3)) * step(1.0, c.e.z) * (1.0 - smoothstep(0.25, 0.8, qpx * 12.0)) * uLvC.z * (1.0 - max(c.b, ox));
#elif defined(GR_ASH)
  // (pale grey ash; flecks of charcoal and of white ash; damper and darker in the hollows)
  vec3 col = uLvK0 * (0.92 + 0.16 * vnoise3(p * k * 3.0)) * (0.95 + 0.1 * c.e.x);
  float fk = fract(c.id * 7.3);
  col = mix(col, fk < 0.6 ? uLvK1 : uLvK2, c.b);
  col *= 1.0 - 0.06 * c.a;
  s.color = col;
  s.rough = uLvC.x;
#elif defined(GR_CHARCOAL)
  // (deep black, each chunk a shade apart; about half the faces with a silvery graphite sheen (the faint metal of
  // turbostratic carbon), the rest dull, so the sheen comes and goes from chunk to chunk; the chips' facets fresh and
  // dull; the rings faintly; the checks blacker, grey ash lodged in them and dusting the low places; the hairlines dark)
  float sil = step(0.45, fract(c.id * 41.7)) * c.e.x;
  vec3 col = uLvK0 * (0.7 + 0.6 * c.id) * (0.97 + 0.05 * c.b * uLvB.y);
  col = mix(col, uLvK2 * 0.22, 0.6 * sil);
  col = mix(col, uLvK0 * 0.4, max(c.a, 0.7 * c.c));
  float ash = max(c.a, 0.5 * smoothstep(0.02, 0.2, c.e.y)) * smoothstep(0.55, 0.8, vnoise3(p * k * 3.0) + 0.2 * vnoise3(p * k * 11.0));
  ash = max(ash, 0.35 * smoothstep(0.75, 0.9, vnoise3(p * k * 0.9 + 4.0)) * (1.0 - c.e.x));
  col = mix(col, uLvK2 * (0.6 + 0.3 * vnoise3(p * k * 20.0)), ash * 0.8);
  s.color = col;
  s.metal = uLvB.z * 0.7 * (1.0 - c.a) * sil;
  s.rough = mix(mix(0.85, uLvC.x * 0.8, sil), 0.95, ash);
  vec2 d2 = uLvD.xy;
  s.dir = normalize(vec3(d2.x, d2.y, 0.0));
  s.aniso = 0.55 * uLvB.z * sil * (1.0 - c.e.z);
#elif defined(GR_SHINGLE)
  // (flint: grey, brown or near black, each its own, a white cortex rind on some; chalk pebbles white and pitted;
  // grit greyer; shell bits white and blue; wrack dark olive-brown and glossy)
  float h1 = fract(c.id * 13.7), h2 = fract(c.id * 7.1);
  vec3 st = (h1 < 0.4 ? uLvK0 : h1 < 0.7 ? uLvK1 : uLvK0 * 0.4) * (0.75 + 0.45 * h2);
  float chalk = step(1.0 - uLvB.w * 0.5, fract(c.id * 5.3));
  float rind = step(0.6, fract(c.id * 3.9)) * smoothstep(0.75, 0.95, c.b);
  st = mix(st, uLvK2 * 0.95, max(rind * 0.8, chalk));
  // (each lookup made only where it shows: the chalk's pits on chalk, the grit's grain off the pebbles' middles, the
  // wrack's tone on the wrack)
  if (chalk > 0.0) st = mix(st, st * 0.7, chalk * smoothstep(0.6, 0.7, vnoise3(p * k * 12.0 + c.id * 30.0)));
  st *= 0.9 + 0.2 * vnoise3(p * k * 3.0 + c.id * 20.0);
  vec3 grit = mix(uLvK0 * 0.6, uLvK2, 0.15) * tone * (0.75 + 0.4 * fract(c.id * 9.7)) * (0.85 + 0.3 * (c.a < 1.0 || c.b > 0.82 ? mix(0.5, vnoise3(p * k * 25.0), 1.0 - smoothstep(0.2, 0.6, qpx * 25.0)) : 0.5));
  grit = mix(grit, mix(vec3(0.92, 0.9, 0.86), vec3(0.2, 0.24, 0.35), step(0.5, fract(c.id * 17.0))), c.e.x);
  // (the pebble's lower flank darker, and the grit's dust and stain carried up onto its foot; the grit banked
  // against it darker and damper; dirt and shadow in the crease)
  st *= 1.0 - 0.25 * smoothstep(0.6, 1.0, c.b);
  st = mix(st, grit, 0.45 * smoothstep(0.82, 1.0, c.b) * smoothstep(0.35, 0.65, fract(c.id * 3.3) + 0.5 * (tone - 1.0) * 5.0));
  grit *= 1.0 - (0.1 + 1.2 * grPeb.y) * (1.0 - c.a);
  vec3 col = mix(grit * (1.0 - 0.3 * crevice), st, c.a);
  col *= 1.0 - 0.5 * lvContact(p, n, 0.025);
  if (c.c > 0.0) col = mix(col, vec3(0.16, 0.14, 0.06) * (0.7 + 0.6 * vnoise3(p * k * 2.0)), c.c);
  s.color = col;
  s.rough = mix(mix(0.85, uLvC.x, c.a), 0.3, c.c);
#endif
  grWater(s, c, p, px, damp);
  if (uLvA.z > 0.0 && uLvA.z > c.c) lvGlint = 0.0;
  return s;
}
`;
