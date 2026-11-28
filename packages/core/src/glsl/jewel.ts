// Gemstones as they come out of the ground or the tumbler, and two of them cut: corundum (ruby, sapphire) and beryl
// (emerald) on the crystal cluster or on a cut stone (the `gem` and `gem-step` shapes, with no matrix), rough
// diamonds in kimberlite, garnets in mica schist, and tumbled moonstone, jasper and rose quartz on the sphere. Worked out in the object's own coordinates (LIVING, LITHIC, NOISE3
// and the depth layer's DEPTH_PARS first): the crystals and the tumbled stones in three dimensions, the stones in
// their matrix in the plane q = (x + 0.7 z, y - 0.45 z) turned to the direction. What lies inside a clear stone is
// read at a point under the surface along the refracted view (lkInside), so its veils, silk and cracks have depth and
// slide as the stone turns. Their relief is drawn by the shared depth layer.
// Uniforms (living/material.ts, packed by jewel/params.ts): uLvA (features per unit, variation, -, -), uLvB (the kind's
// four fields), uLvC (roughness, translucency, glint, -), uLvD (direction as cos, sin; glint exponent, the jasper's
// disorder); colours uLvK0 (the body) to uLvK3.
// One define names the kind: JW_CORUNDUM, JW_BERYL, JW_DIAMOND, JW_GARNET, JW_MOONSTONE, JW_JASPER, JW_ROSEQUARTZ.
//
// Where the looks come from:
//  - Corundum (ruby, sapphire), rough: barrel-shaped crystals stepped across by basal parting, frosted faces with small
//    etch pits; inside, silk (fine rutile needles in three directions at 60 degrees in the basal plane, a soft sheen),
//    healed fractures ("feathers") that flash when they face the eye, colour zoned in bands along the crystal; the
//    marble or schist matrix clinging round its foot. The colour deepens with the path through it (Beer-Lambert).
//    (Hughes, "Ruby & Sapphire: A Gemologist's Guide", Lotus Publishing 2017, on silk, parting and feathers.)
//  - Beryl (emerald): a six-sided prism striated along its length; inside, the jardin (wispy veils, fingerprints of
//    tiny fluid drops on healed fractures), and open fractures; cloudier toward the foot; a dark schist matrix
//    (Gübelin & Koivula, "Photoatlas of Inclusions in Gemstones", vol. 1, ABC Edition 1986, on emerald's inclusions).
//  - Diamond, rough: octahedra (some rounded by resorption) in blue-grey kimberlite with altered olivine; the faces
//    pitted with trigons (triangular etch pits turned against the face), a frosted greasy skin; adamantine glints,
//    split into colour by dispersion (Tappert & Tappert, "Diamonds in Nature: A Guide to Rough Diamonds", Springer 2011).
//  - Garnet (almandine) in mica schist: rhombic dodecahedra, seen down a threefold axis as a hexagon of three rhombs
//    round an apex and six steep sides, standing out of a silvery schist whose mica wraps round them; cracked,
//    translucent dark red, rusty where they have weathered (Passchier & Trouw 2005, on porphyroblasts; Klein & Hurlbut
//    1993 on garnet's habit).
//  - Moonstone, tumbled: a milky feldspar whose thin alternating lamellae scatter blue-white light in one direction,
//    so a floating sheen (adularescence) moves across the stone as it turns; cleavage cracks inside; "centipedes"
//    (short cracks with small cracks across them); tumbling pits (Smith & Brown, "Feldspar Minerals", vol. 1, 2nd ed.,
//    Springer 1988, on the optics of perthitic lamellae).
//  - Jasper, tumbled (brecciated): angular fragments of red jasper, each banded its own way, cemented by white quartz
//    veins; orbicules; dark dendrites; polished with pits (Moxon 1996, on chalcedony and jasper).
//  - Rose quartz, tumbled: massive milky pink quartz, never in crystals; fractures inside that flash rainbow where an
//    air gap is thin (Born & Wolf, ch. 7); milky veils; white crescent bruises from tumbling (Hertzian cone cracks from
//    impacts: Lawn, "Fracture of Brittle Solids", 2nd ed., Cambridge 1993, ch. 8).
// Written for this project from the sources cited; no third-party shader code.

import { LIVING } from './living';
import { LITHIC } from './lithic';

/** Lv lvAt(p, px): the kind's shapes, kept for the colour; lvHeight. */
export const JEWEL_HEIGHT = /* glsl */ `${LIVING}${LITHIC}
// (the kind's disorder, uLvD.w, only where its params ask for it (LV_DISORDER): elsewhere a constant 0, so the code
// it drives compiles away and the other materials draw as before, and as fast)
#ifdef LV_DISORDER
#define LV_DIS uLvD.w
#else
#define LV_DIS 0.0
#endif
// Cracks inside: the walls of warped cells (sheets), present in a share sh; x how much of a crack is here, y how far
// it faces the eye (each crack's plane its own, by its cell's id).
vec2 jwCrack(vec3 pi, float f, float w, float sh, vec3 v) {
  vec3 q = pi * f;
  vec4 C = dpCell4(q + 0.4 * vec3(vnoise3(q * 0.6), vnoise3(q * 0.6 + 3.0), vnoise3(q * 0.6 + 7.0)));
  float on = step(fract(C.z * 7.7 + C.w * 3.3), sh) * (1.0 - smoothstep(0.0, w, C.y - C.x)) * smoothstep(0.35, 0.6, vnoise3(q * 1.3 + 2.0));
  vec3 N = normalize(fract(C.z * vec3(17.1, 31.7, 47.3)) - 0.5 + 1e-3);
  return vec2(on, pow(abs(dot(N, v)), 3.0));
}
Lv lvAt(vec3 p, float px) {
  if (vec4(p, px) == lvKey) return lvLast;
  lvKey = vec4(p, px);
  Lv c = lvNew();
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
  vec2 pl = lvTurn(lvPlane(p)), q = pl * k;
  float lump = dpLumps(p, px) - 0.5;
  vec2 o;
#if defined(JW_CORUNDUM) || defined(JW_BERYL)
  // (the matrix round the crystals' foot; on the crystals, parting steps across (corundum) or striations along
  // (beryl), small etch pits)
  float mx = 1.0 - smoothstep(0.38, 0.5, length(p * vec3(1.0, 1.4, 1.0)) + 0.25 * (vnoise3(p * 5.0) - 0.5));
  mx *= uLvB.w * 1.4;
  mx = dpSat(mx);
#if defined(JW_CORUNDUM)
  float t = p.y * k * 7.0 + 0.6 * vnoise3(p * 3.0);
  float lin = fract(t) * (0.4 + 0.6 * hash31(vec3(floor(t), 1.0, 1.0)));
  lin = lin * 0.12 - 0.12 * (1.0 - smoothstep(0.0, 0.08 + qpx * 7.0, fract(t))) * step(0.6, hash31(vec3(floor(t), 2.0, 1.0)));
#else
  float t = atan(p.z, p.x) * (20.0 + 10.0 * var) * k + 3.0 * vnoise3(p * 2.0) + 0.5 * p.y;
  float lin = uLvB.z * 0.1 * (abs(fract(t) - 0.5) * 2.0 - 0.5) * (0.5 + vnoise3(vec3(floor(t), p.y * 3.0, 1.0)));
#endif
  vec4 Pt = dpCell4(p * 18.0 * k);
  float pit = step(fract(Pt.z * 5.0), 0.2) * (1.0 - smoothstep(0.15, 0.28, Pt.x)) * (1.0 - smoothstep(0.3, 0.8, px * 18.0 * k));
  c.a = mx; c.b = pit; c.id = Pt.z;
  c.h = vec2(0.5 + mx * (0.3 + 0.35 * lump) + 0.04 * lump,
             0.5 + (1.0 - mx) * (lin - 0.25 * pit) + mx * 0.25 * (dpGrit(p * 25.0, px * 25.0) - 0.5));
#elif defined(JW_DIAMOND) || defined(JW_GARNET)
  // (crystals in the matrix: one per cell in a share; the diamond an octahedron seen down its fourfold axis (four
  // faces, rounded by resorption in some), the garnet a dodecahedron down its threefold (three rhombs, six sides);
  // the matrix's nodules or foliation round them)
  vec2 wq = q + 0.25 * vec2(vnoise3(vec3(q * 0.5, 1.0)), vnoise3(vec3(q * 0.5, 4.0)));
  vec4 C = lvCell2(wq, o);
  float pres = step(fract(C.z * 3.1), 0.2 + 0.6 * uLvB.x);
  float R = (0.22 + 0.16 * fract(C.z * 5.7) * (0.5 + var)) * pres;
  vec2 r = lvRot(-o, C.z * 6.2832);
#if defined(JW_DIAMOND)
  float cheb = max(abs(r.x), abs(r.y));
  float roundness = 0.5 * step(0.6, fract(C.z * 13.0));
  float dd = mix(cheb, length(r) * 0.85, roundness) / max(R, 1e-3);
  float face = abs(r.x) > abs(r.y) ? (r.x > 0.0 ? 0.0 : 2.0) : (r.y > 0.0 ? 1.0 : 3.0);
  float ht = dpSat(1.0 - dd) * R * 1.6;
  // (trigons: small triangles on each face, turned against it)
  vec2 fo;
  float on = step(dd, 1.0) * pres, trig = 0.0, oliv = 0.0, grit = 0.5;
  if (on > 0.5) {
    vec4 Tg = lvCell2(r * 16.0 + face * 7.0, fo);
    vec2 tr = lvRot(fo, face * 1.5708);
    float tri = max(max(tr.y, dot(tr, vec2(0.866, -0.5))), dot(tr, vec2(-0.866, -0.5)));
    trig = uLvB.y * step(fract(Tg.z * 3.0), 0.3) * (1.0 - smoothstep(0.1, 0.14 + qpx * 16.0, tri)) * step(0.05, 1.0 - dd);
  } else {
    // (the kimberlite's olivine nodules, rounded and altered)
    vec4 Ol = lvCell2(q * 1.8 + 3.0 + 0.5 * vec2(vnoise3(vec3(q, 1.0)), vnoise3(vec3(q, 2.0))), fo);
    float olr = 0.1 + 0.25 * fract(Ol.z * 7.0);
    oliv = step(fract(Ol.z * 5.0), 0.4) * (1.0 - smoothstep(olr, olr + 0.06, length(lvRot(fo, Ol.z * 6.0) * vec2(1.0, 1.5)) + 0.12 * vnoise3(vec3(fo * 6.0, Ol.z))));
    grit = lkGrit(vec3(q * 8.0, 1.0), qpx * 8.0);
  }
  c.a = on; c.b = trig; c.c = oliv; c.id = C.z;
  c.e = vec3(face, dd, ht);
  c.h = vec2(0.45 + 0.15 * lump + on * (0.15 + ht),
             0.5 - on * 0.3 * trig + (1.0 - on) * (0.12 * oliv + 0.12 * (grit - 0.5)));
#else
  float an = atan(r.y, r.x);
  float sec = floor((an + 3.1416) / 2.0944);
  float ua = sec * 2.0944 - 3.1416 + 1.0472;
  float top = dot(r, vec2(cos(ua), sin(ua)));
  float hx = max(abs(r.x) * 0.866 + abs(r.y) * 0.5, abs(r.y)) / max(R, 1e-3);
  float ht = min(1.0 - top / max(R * 0.866, 1e-3) * 0.55, (1.0 - hx) * 3.0) * R;
  float on = step(hx, 1.0) * pres;
  ht = max(ht, 0.0) * on;
  float face = on * (sec + step(0.82, hx) * 3.0 + 1.0);
  // (the schist round them: its foliation wrapped round each garnet, mica sheets)
  vec2 fq = vec2(q.x, q.y + 0.25 * sign(o.y) * smoothstep(R * 2.5 + 0.01, R, length(o)) * pres);
  float fol = abs(fract(fq.y * 1.6 + 0.4 * vnoise3(vec3(fq * 0.6, 3.0))) - 0.5) * 2.0;
  float cr = uLvB.y * step(0.55, fract(C.z * 19.0)) * (1.0 - smoothstep(0.0, 0.02 + qpx, abs(dot(r, vec2(cos(C.z * 50.0), sin(C.z * 50.0))) + 0.02 * vnoise3(vec3(r * 12.0, 1.0)))));
  c.a = on; c.b = cr * on; c.c = fol; c.id = C.z;
  c.e = vec3(face, hx, ht);
  c.h = vec2(0.42 + 0.15 * lump + 0.06 * fol + on * (0.1 + 1.2 * ht),
             0.5 - 0.3 * c.b + (1.0 - on) * (0.06 * (vnoise3(vec3(fq.x * 3.0, fq.y * 14.0, 1.0)) - 0.5) + 0.05 * (lkGrit(vec3(q * 10.0, 2.0), qpx * 10.0) - 0.5)));
#endif
#elif defined(JW_MOONSTONE) || defined(JW_JASPER) || defined(JW_ROSEQUARTZ)
  // (tumbled: lumpy, smoothed; pits; for jasper the fragments and veins; for rose quartz the bruises)
  vec3 pp = p * k;
  vec4 Pt = dpCell4(p * 22.0);
  float pit = step(fract(Pt.z * 7.0), 0.15) * (1.0 - smoothstep(0.1, 0.22, Pt.x)) * (1.0 - smoothstep(0.3, 0.8, px * 22.0));
#if defined(JW_JASPER)
  // (disorder, uLvD.w: the fragments of a breccia are torn, not cut, so their outlines are pulled about harder; and
  // below, orbicules each of its own size, ringed at uneven spacings)
  float dis = LV_DIS;
  vec4 F = dpCell4(pp + (0.15 + 0.3 * dis) * vec3(vnoise3(pp * 2.0), vnoise3(pp * 2.0 + 4.0), vnoise3(pp * 2.0 + 9.0)));
  float sub = step(0.75, fract(F.z * 3.7));
  vec4 F2 = sub > 0.5 ? dpCell4(pp * 2.7 + 5.0) : vec4(1.0, 2.0, 0.0, 0.0);
  float vw = 0.015 + 0.07 * smoothstep(0.4, 0.8, vnoise3(pp * 1.5));
  float vein = uLvB.x * max(1.0 - smoothstep(vw * 0.5, vw + qpx, F.y - F.x), sub * (1.0 - smoothstep(0.01, 0.025 + qpx, F2.y - F2.x)) * 0.8);
  F.z = mix(F.z, fract(F.z + F2.z), sub);
  vec4 Ob = dpCell4(pp * 4.0 + 11.0);
#ifdef LV_DISORDER
  Ob.x *= 1.0 - 0.6 * dis * (fract(Ob.z * 17.3) - 0.5);
#endif
  float orb = uLvB.y * step(fract(Ob.z * 3.0), 0.2) * (1.0 - smoothstep(0.2, 0.26, Ob.x)) * (1.0 - vein);
  c.a = vein; c.b = orb; c.c = Ob.x; c.id = F.z;
  c.h = vec2(0.5 + 0.3 * lump, 0.5 + 0.06 * vein - 0.4 * pit * uLvB.w * 2.0 + 0.02 * (vnoise3(p * 30.0) - 0.5));
#elif defined(JW_ROSEQUARTZ)
  vec4 Br = dpCell4(p * 9.0 + 5.0);
  float ring = (1.0 - smoothstep(0.0, 0.025 + px * 9.0, abs(Br.x - 0.16 - 0.06 * fract(Br.z * 5.0)))) * step(0.5, vnoise3(p * 40.0 + Br.z * 9.0) + 0.5 * (fract(Br.z * 3.0) - 0.5));
  float bruise = uLvB.z * step(fract(Br.z * 11.0), 0.4) * ring;
  c.a = bruise; c.b = pit;
  c.h = vec2(0.5 + 0.35 * lump, 0.5 - 0.2 * bruise - 0.3 * pit + 0.04 * (lkGrit(p * 14.0, px * 14.0) - 0.5));
#else
  c.b = pit;
  c.h = vec2(0.5 + 0.3 * lump, 0.5 - 0.35 * pit * uLvB.w * 2.0 + 0.02 * (vnoise3(p * 30.0) - 0.5));
#endif
#endif
  lvLast = c;
  return c;
}
vec2 lvHeight(vec3 p, float px) { return lvAt(p, px).h; }
`;

/** Solid lvColour(p, px, crevice, n, v): the colour and roughness at p (and the glints and the glow). */
export const JEWEL_COLOUR = /* glsl */ `
// (a direction in the turned plane back to the object: the plane's axes lie close to x and y on the slab's face)
vec3 jwUnturn(vec2 a) { return vec3(a.x * uLvD.x - a.y * uLvD.y, a.x * uLvD.y + a.y * uLvD.x, 0.0); }
Solid lvColour(vec3 p, float px, float crevice, vec3 n, vec3 v) {
  float k = uLvA.x, var = uLvA.y;
  Lv c = lvAt(p, px);
  Solid s = solidInit(uLvK0, uLvC.x);
  vec3 col = uLvK0;
  float rough = uLvC.x;
  float mot = vnoise3(p * 2.0 + 3.0) * 0.6 + 0.4 * vnoise3(p * 7.0);
  float h = fract(c.id * 7.3);
  float cv = abs(dot(n, v));
  // (the path through a clear body grows toward grazing angles: the colour deepens along it, Beer-Lambert)
  float path = 1.0 / max(cv, 0.3);
#if defined(JW_CORUNDUM) || defined(JW_BERYL)
  vec3 pi = lkInside(p, n, v, 0.12, 0.57);
  vec2 cr = jwCrack(pi, 2.5 * k, 0.05, 0.6 * uLvB.y + 0.1, v);
  float zone = 0.5 + 0.5 * sin(pi.y * k * 9.0 + 3.0 * vnoise3(pi * 2.0));
  vec3 body = uLvK0 * mix(0.95, 0.4, dpSat((path - 1.0) * 0.6)) * (0.85 + 0.3 * vnoise3(pi * 3.0));
#if defined(JW_CORUNDUM)
  body = mix(body, mix(body * 0.55, uLvK1, 0.4), uLvB.z * zone * 0.6);
  // (silk: needles in three directions, fine bright lines in the inside point's basal plane)
  float silk = 0.0;
  for (int i = 0; i < 3; i++) {
    float a = float(i) * 1.0472 + 0.2;
    vec2 xz = vec2(dot(pi.xz, vec2(cos(a), sin(a))), dot(pi.xz, vec2(-sin(a), cos(a))));
    float ln = 1.0 - smoothstep(0.0, 0.08, abs(fract(xz.y * k * 110.0) - 0.5) * 2.0 - 0.88);
    silk = max(silk, ln * step(0.78, vnoise3(vec3(xz.x * k * 18.0, xz.y * k * 70.0, pi.y * k * 20.0 + float(i) * 5.0))));
  }
  silk = silk * uLvB.x * (1.0 - smoothstep(0.3, 1.0, px * k * 110.0)) + uLvB.x * 0.25 * smoothstep(0.4, 0.8, vnoise3(pi * k * 3.0));
  body = mix(body, mix(body, vec3(0.9), 0.5) * 1.2, silk * 0.3);
#else
  // (the jardin: wispy veils and fingerprints; cloudier toward the foot)
  float jar = uLvB.x * smoothstep(0.55, 0.8, vnoise3(pi * k * 4.0) * 0.6 + 0.4 * vnoise3(pi * k * 13.0));
  vec4 Fp = dpCell4(pi * k * 70.0);
  float fp = uLvB.x * step(0.6, vnoise3(pi * k * 2.0 + 5.0)) * (1.0 - smoothstep(0.1, 0.2, Fp.x)) * (1.0 - smoothstep(0.2, 0.7, px * k * 70.0));
  float cloud = smoothstep(1.1, 0.35, length(p)) * 0.6;
  body = mix(body, mix(uLvK1, body * 1.3, 0.5), max(jar * 0.7, cloud * 0.6));
  body = mix(body, vec3(0.8), fp * 0.5);
#endif
  body = mix(body, mix(body, vec3(0.85) + 0.15 * lkFilm(0.4 + 2.0 * vnoise3(pi * 7.0)), 0.7), cr.x * (0.2 + 0.6 * cr.y));
  vec3 mxc = uLvK2 * (0.7 + 0.5 * mot) * (0.85 + 0.3 * vnoise3(p * 30.0));
  col = mix(body * (1.0 - 0.15 * c.b), mxc, c.a);
  rough = mix(uLvC.x * (0.4 + 1.2 * smoothstep(0.3, 0.7, vnoise3(p * 4.0 + 2.0))) + 0.25 * c.b, 0.75, c.a);
  lvGlowK = body * (0.08 + 0.12 * uLvC.y) * (1.0 - c.a);
  lvGlint = vec3(lkGlint(p, n, 90.0, 0.5, 0.8, px) * c.a);
#elif defined(JW_DIAMOND)
  // (the crystal pale and greasy, frosted on its faces, a black spot of graphite in some; trigons darker; the
  // kimberlite blue-grey with olivine nodules altered green-brown and specks; each face glints, with fire)
  vec3 dia = uLvK0 * (0.45 + 0.2 * mot) * (0.8 + 0.3 * h * var) * mix(1.1, 0.35, smoothstep(0.2, 1.0, 1.0 - c.e.y));
  dia = mix(dia, dia * 0.6, c.b);
  float gra = step(0.75, fract(c.id * 17.0)) * (1.0 - smoothstep(0.03, 0.06, length(vec2(c.e.y - 0.5, fract(c.id * 5.0) - 0.5) * 0.4)));
  dia = mix(dia, vec3(0.05), gra);
  vec3 kim = uLvK1 * (0.75 + 0.4 * mot) * (0.85 + 0.3 * vnoise3(p * 35.0));
  kim = mix(kim, uLvK2 * (0.8 + 0.4 * mot), c.c * 0.85);
  kim = mix(kim, kim * 0.4, smoothstep(0.78, 0.82, vnoise3(p * 70.0)));
  col = mix(kim, dia, c.a);
  rough = mix(0.8, uLvC.x + 0.25 * uLvB.z * (1.0 - c.b) * smoothstep(0.3, 0.7, vnoise3(p * 9.0)), c.a);
  float fa = c.e.x * 1.5708;
  lvGn = normalize(n + 0.9 * jwUnturn(vec2(cos(fa), sin(fa))) * step(0.08, 1.0 - c.e.y));
  vec3 fire = mix(vec3(1.0), lkFilm(fract(c.id * 3.7 + c.e.x * 0.31)) * 1.6, uLvB.w);
  lvGlint = fire * c.a * uLvC.z * (1.0 - 0.6 * c.b);
  lvGlowK = dia * 0.15 * uLvC.y * c.a;
#elif defined(JW_GARNET)
  // (each face its own red; darker toward the middle (a thicker path); cracks pale; rust at the rims; the schist
  // silvery and glittering)
  vec3 gn = uLvK0 * (0.75 + 0.35 * fract(c.id * 9.0 + c.e.x * 0.37)) * mix(1.2, 0.6, dpSat(1.0 - c.e.y) * 0.8 + 0.2 * (path - 1.0));
  gn = mix(gn, vec3(0.75, 0.6, 0.55), c.b * 0.6);
  float rust = uLvB.w * smoothstep(0.6, 1.0, c.e.y + 0.3 * vnoise3(p * 9.0)) * c.a;
  gn = mix(gn, uLvK3 * (0.7 + 0.5 * mot), rust);
  vec3 sch = uLvK1 * (0.8 + 0.3 * mot) * (0.85 + 0.3 * c.c * var);
  sch = mix(sch, uLvK2 * (0.8 + 0.3 * mot), smoothstep(0.55, 0.8, vnoise3(p * 2.2 + 3.0)) * 0.6);
  sch = mix(sch, uLvK3 * (0.6 + 0.5 * mot), uLvB.w * 0.5 * smoothstep(0.5, 0.8, vnoise3(p * 1.6 + 8.0) + 0.3 * crevice));
  col = mix(sch, gn, c.a);
  rough = mix(0.5, uLvC.x + 0.4 * rust, c.a);
  float fa = (c.e.x - 1.0) * 2.0944 - 2.0944;
  vec3 fn = normalize(n + 0.7 * jwUnturn(vec2(cos(fa), sin(fa))) * c.a);
  float gm = lkGlint(p, n, 120.0, 0.5 * uLvB.z, 0.9, px) * (1.0 - c.a);
  lvGn = c.a > 0.5 ? fn : lvGn;
  lvGlint = vec3(gm + c.a * uLvC.z * 0.25 * (1.0 - rust));
  lvGlowK = gn * 0.15 * uLvC.y * c.a;
#elif defined(JW_MOONSTONE)
  // (milky body; the floating sheen where the view and the lamellae line up; cleavage cracks and centipedes inside;
  // pits)
  vec3 pi = lkInside(p, n, v, 0.15, 0.65);
  vec3 A = normalize(vec3(0.35, 0.55, 1.0));
  float sch = uLvB.x * pow(dpSat(abs(dot(normalize(v + n * 0.7), A)) * 1.05 - 0.05), 14.0) * (0.6 + 0.4 * vnoise3(pi * 4.0));
  float cl = 0.0;
  for (int i = 0; i < 2; i++) {
    vec3 N = i == 0 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(0.0, 0.3, 1.0));
    float w = dot(pi, N) * k * 2.2 + float(i) * 0.4 + 0.1 * vnoise3(pi * 6.0);
    cl = max(cl, lkSheet(w, 0.02, px * k * 2.2) * smoothstep(0.55, 0.7, vnoise3(pi * k * 1.3 + float(i) * 5.0)));
  }
  vec2 co;
  vec4 Ce = lvCell2(lvPlane(pi) * k * 5.0 + 3.0, co);
  float leg = 1.0 - smoothstep(0.1, 0.25, abs(fract(co.x * 14.0) - 0.5) * 2.0);
  float cen = uLvB.z * step(fract(Ce.z * 4.0), 0.25) * step(abs(co.x), 0.3) * max(1.0 - smoothstep(0.01, 0.025, abs(co.y)), leg * (1.0 - smoothstep(0.04, 0.06, abs(co.y))));
  vec3 body = uLvK0 * (0.75 + 0.2 * mot) * mix(0.9, 0.6, dpSat((path - 1.0) * 0.4)) * (0.85 + 0.25 * vnoise3(pi * 3.0));
  body = mix(body, vec3(0.95), cl * uLvB.y * 0.6);
  body = mix(body, uLvK2, cen * 0.6);
  col = mix(body, uLvK1 * 1.2, min(sch, 1.0) * 0.85);
  col = mix(col, col * 0.7, c.b);
  lvGlowK = (body * 0.2 + uLvK1 * sch * 0.25) * (0.4 + 0.6 * uLvC.y);
  // (seen into: a milky body, the light through it faintly blue-white; the cracks and pits stop it)
  lvClear = vec4(mix(vec3(0.9, 0.94, 1.0), uLvK0 / max(max(uLvK0.r, uLvK0.g), max(uLvK0.b, 1e-3)), 0.5), 0.4 * (0.4 + 0.6 * uLvC.y) * (1.0 - 0.5 * cl * uLvB.y) * (1.0 - c.b));
#elif defined(JW_JASPER)
  // (each fragment its own red or ochre, banded its own way; the veins white quartz, a little clear; orbicules ringed;
  // dark dendrites; pits)
  vec3 dr = normalize(fract(c.id * vec3(13.1, 29.7, 51.3)) - 0.5 + 1e-3);
  float bn = vnoise3(p * 4.0), bd = 0.5 + 0.5 * sin(dot(p, dr) * k * 22.0 * (0.6 + 0.8 * h) + 2.0 * bn);
  if (LV_DIS > 0.0) {
    // (disorder: bands laid down one episode at a time, so each its own width and strength, and the band count
    // itself warped (slope under one, so bands never cross): Liesegang-like rhythmic banding is never even (Ortoleva,
    // "Geochemical Self-Organization", 1994, ch. 8))
    float x = dot(p, dr) * k * 7.0 * (0.6 + 0.8 * h) + 0.6 * bn;
    x += 0.35 * lvWave(x * 0.21 + h * 9.0) + 0.12 * lvWave(x * 0.53 + h * 3.0);
    float bi = floor(x), bh = fract(sin(bi * 78.23 + h * 9.0) * 43758.55), bw = 0.15 + 0.6 * bh, bf = fract(x);
    float ib = smoothstep(0.0, 0.08, bf) * (1.0 - smoothstep(bw, bw + 0.08, bf)) * (0.4 + 0.6 * fract(bh * 41.7));
    bd = mix(bd, ib, LV_DIS);
  }
  vec3 fr = fract(c.id * 3.9) < 0.75 ? uLvK0 : uLvK2;
  fr *= (0.75 + 0.35 * h * var) * (0.85 + 0.2 * mot);
  fr = mix(fr, fr * 0.7, uLvB.z * bd);
  vec3 vq = mix(uLvK1, uLvK1 * 0.7, smoothstep(0.4, 0.8, vnoise3(p * 20.0)));
  col = mix(fr, vq, c.a);
  float orb = c.b * (0.5 + 0.5 * cos(c.c * 60.0 + LV_DIS * 4.0 * sin(c.c * 23.0 + c.id * 9.0)));
  col = mix(col, mix(uLvK2, uLvK1, step(0.5, fract(c.c * 8.0))), orb * 0.7);
  float den = smoothstep(0.62, 0.7, vnoise3(p * 9.0) * 0.6 + 0.4 * vnoise3(p * 31.0)) * smoothstep(0.5, 0.7, vnoise3(p * 1.5 + 4.0));
  col = mix(col, uLvK3, den * 0.7);
  col = mix(col, col * 0.5, c.h.y < 0.45 ? 1.0 : 0.0);
  rough = mix(uLvC.x, 0.6, smoothstep(0.48, 0.4, c.h.y));
#elif defined(JW_ROSEQUARTZ)
  // (a clear pink body one sees into, not a painted surface: its colour deeper along a longer path through it, with
  // no mottle on the surface; its milkiness a haze at depth, from microscopic fibres of a borate mineral (dumortierite)
  // that scatter (Goreva et al., "Fibrous nanoinclusions in massive rose quartz", American Mineralogist 86, 2001),
  // read at two depths along the refracted view, so it lies under the surface and slides as the stone turns, paler and
  // softer the deeper; fractures flashing rainbow; bruises white)
  vec3 pi = lkInside(p, n, v, 0.2, 0.65);
  vec2 cr = jwCrack(pi, 2.5 * k, 0.06, 0.7 * uLvB.x, v);
  vec2 cr2 = jwCrack(lkInside(p, n, v, 0.35, 0.65), 4.0 * k, 0.05, 0.3 * uLvB.x, v);
  cr = max(cr, cr2);
  float h1 = vnoise3(lkInside(p, n, v, 0.1, 0.65) * k * 1.8), h2 = vnoise3(lkInside(p, n, v, 0.5, 0.65) * k * 1.1 + 3.0);
  float veil = uLvB.w * (0.4 * smoothstep(0.35, 0.8, h1) + 0.8 * smoothstep(0.3, 0.75, h2));
  vec3 body = uLvK0 * mix(1.0, 0.55, dpSat((path - 1.0) * 0.5));
  body = mix(body, mix(uLvK0, uLvK1, 0.6), saturate(veil) * 0.5);
  vec3 rb = mix(vec3(0.95), lkFilm(0.3 + 2.5 * vnoise3(pi * 5.0) + 0.6 * (1.0 - cr.y)) * 1.1, uLvB.y);
  body = mix(body, rb, cr.x * (0.35 + 0.65 * cr.y));
  col = mix(body, vec3(0.96, 0.94, 0.95), c.a * 0.85);
  col = mix(col, col * 0.75, c.b);
  rough = mix(uLvC.x, 0.6, max(c.a, c.b));
  // (seen into: light through it takes the body's pink, more where it is thin; the haze and the bruises stop it)
  lvGlowK = body * (0.12 + 0.2 * uLvC.y);
  lvClear = vec4(uLvK0 / max(max(uLvK0.r, uLvK0.g), max(uLvK0.b, 1e-3)), (0.45 + 0.45 * uLvC.y) * (1.0 - 0.55 * saturate(veil)) * (1.0 - max(c.a, c.b)));
#endif
  s.color = col * (1.0 - 0.3 * crevice);
  s.rough = clamp(rough, 0.04, 1.0);
  return s;
}
`;
