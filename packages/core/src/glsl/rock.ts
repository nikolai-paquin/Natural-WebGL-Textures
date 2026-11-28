// Rocks as they are found: a knapped flint nodule, banded gneiss, garnet mica schist, a conglomerate, a welded tuff, an
// ammonite in its limestone, and a polished section of petrified wood. Worked out in the object's own coordinates
// (LIVING, LITHIC, NOISE3 and the depth layer's DEPTH_PARS first), in the plane q = (x + 0.7 z, y - 0.45 z) turned to
// the direction, except the flint, read in three dimensions for the sphere. The ammonite's and the wood's section lie on
// the slab's face (z over 0.13); their sides and back are the matrix or the bark. Their relief is drawn by the shared
// depth layer.
// Uniforms (living/material.ts, packed by rock/params.ts): uLvA (features per unit, variation, -, -), uLvB (the kind's
// four fields), uLvC (roughness, translucency, glint, -), uLvD (direction as cos, sin; glint exponent, -); colours uLvK0
// (the body) to uLvK3.
// One define names the kind: RK_FLINT, RK_GNEISS, RK_SCHIST, RK_CONGLOMERATE, RK_TUFF, RK_AMMONITE, RK_PETRIFIED.
//
// Where the looks come from:
//  - Flint: a nodule from chalk, its white porous cortex left in patches; the rest struck off in flake scars, each a
//    shallow concave dish with ripples round the point of percussion, the scars meeting in sharp ridges (conchoidal
//    fracture of a brittle glassy solid: Cotterell & Kamminga, "Mechanics of Pre-industrial Technology", Cambridge
//    1990, ch. 6 on fracture of stone); the flint dark and waxy, clouded paler, a grey band under the cortex, specks of
//    fossil sponge.
//  - Gneiss: bands of pale quartz and feldspar and dark biotite and hornblende, folded; eyes (augen) of pink feldspar
//    with the bands bent round them; the grains drawn out along the foliation; the dark bands weathered back
//    (Passchier & Trouw, "Micro-tectonics", 2nd ed., Springer 2005, on gneissic banding and augen).
//  - Schist: a foliation of mica, silvery and sheeny along the crenulation's fold axes, crinkled into small chevron
//    folds, flaking in thin sheets; garnet porphyroblasts standing proud with the mica wrapped round them; lenses of
//    quartz; rust stains (Passchier & Trouw 2005, on crenulation cleavage and porphyroblasts).
//  - Conglomerate: rounded clasts of many sizes and kinds (white quartzite, red and black chert, speckled granite,
//    tan sandstone) in a sandy matrix weathered back so they stand out; some weathered out, leaving sockets; some
//    split by cracks (Pettijohn, "Sedimentary Rocks", 3rd ed., Harper & Row 1975, on conglomerates and sorting).
//  - Tuff (welded ignimbrite): a fine pink-buff ash, full of small vesicles; fiamme, pumice flattened into dark glassy
//    flame-ended lenses along the welding; dark angular lithic fragments, pale pumice; crystals of feldspar that glint;
//    honeycomb weathering pits (tafoni) (Fisher & Schmincke, "Pyroclastic Rocks", Springer 1984).
//  - Ammonite: a planispiral shell, its whorls growing by a constant ratio per turn (a logarithmic spiral: Thompson,
//    "On Growth and Form", Cambridge 1917, ch. 11), ribbed across, some ribs forking; where the shell has gone, the
//    internal mould shows the frilled suture lines where each septum met the wall; some chambers pyritised; in a grey
//    limestone with a gap round the fossil (Lehmann, "The Ammonites: Their Life and Their World", Cambridge 1981).
//  - Petrified wood (a polished section): the growth rings kept in chalcedony, warped round an eccentric pith; iron
//    oxides staining them red, yellow and grey in broad zones; radial shrinkage checks filled with white quartz, a
//    hollow heart lined with crystals; the bark's rind round the edge (Dernbach, "Petrified Forests", D'Oro 1996).
// Written for this project from the sources cited; no third-party shader code.

import { LIVING } from './living';
import { LITHIC } from './lithic';

/** Lv lvAt(p, px): the kind's shapes, kept for the colour; lvHeight. */
export const ROCK_HEIGHT = /* glsl */ `${LIVING}${LITHIC}
Lv lvAt(vec3 p, float px) {
  if (vec4(p, px) == lvKey) return lvLast;
  lvKey = vec4(p, px);
  Lv c = lvNew();
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
  vec2 pl = lvTurn(lvPlane(p)), q = pl * k;
  float lump = dpLumps(p, px) - 0.5;
  vec2 o;
#if defined(RK_FLINT)
  // (flake scars as warped cells over the surface: each a dish, its ridge where two meet, ripples round its point;
  // the cortex in patches, standing proud and knobbly)
  vec3 pp = p * k;
  vec4 S = dpCell4(pp + 0.35 * vec3(vnoise3(pp * 0.5), vnoise3(pp * 0.5 + 4.0), vnoise3(pp * 0.5 + 8.0)));
  float ridge = S.y - S.x;
  float dish = smoothstep(0.0, 0.7, ridge);
  float rip = 0.5 + 0.5 * cos(S.x * (26.0 + 10.0 * fract(S.z * 3.0)) + 2.5 * vnoise3(pp * 3.0));
  float cm = vnoise3(p * 2.2 + 2.0) * 0.7 + 0.3 * vnoise3(p * 6.0);
  float ct = 0.72 - 0.35 * uLvB.x;
  float cortex = smoothstep(ct, ct + 0.03, cm);
  float band = smoothstep(ct - 0.06, ct, cm) * (1.0 - cortex);
  vec4 Sp = dpCell4(p * 30.0);
  float speck = uLvB.w * step(fract(Sp.z * 9.0), 0.12) * (1.0 - smoothstep(0.12, 0.25, Sp.x));
  c.a = cortex; c.b = band; c.c = speck; c.id = S.z;
  c.e = vec3(ridge, rip, cm);
  c.h = vec2(0.55 + 0.08 * lump - (1.0 - cortex) * uLvB.y * 0.6 * dish + 0.15 * cortex - 0.1 * band,
             0.5 + (1.0 - cortex) * uLvB.z * 0.25 * (rip - 0.5) * smoothstep(0.05, 0.3, ridge) + cortex * 0.3 * (dpGrit(p * 24.0, px * 24.0) - 0.5) + 0.15 * cortex * (dpLumps(p * 5.0, px * 5.0) - 0.5));
#elif defined(RK_GNEISS) || defined(RK_SCHIST)
  // (the foliation folded by a warp; for gneiss, eyes of feldspar with the bands bent round them; for schist, the
  // crenulation's small chevron folds, sheets that flake, garnets)
#if defined(RK_GNEISS)
  float fo = uLvB.y;
#else
  float fo = uLvC.w;
#endif
  float wn = vnoise3(vec3(q * 0.35, 3.0));
  vec2 w = q + fo * 0.9 * vec2(0.0, sin(q.x * 0.7 + 3.0 * wn)) + 0.4 * vec2(wn, vnoise3(vec3(q * 0.35, 6.0)));
#if defined(RK_GNEISS)
  vec4 A = lvCell2(vec2(w.x * 0.45, w.y * 1.1) + 3.0, o);
  float ad = length(o * vec2(1.0, 1.9)) + 0.03 * sin(atan(o.y, o.x) * 5.0 + A.z * 20.0);
  float isA = step(fract(A.z * 3.7), 0.5 * uLvB.z);
  float eye = isA * (1.0 - smoothstep(0.2, 0.26, ad));
  w.y += isA * 0.35 * sign(-o.y) * (1.0 - smoothstep(0.15, 0.6, ad));
  float t = w.y * 2.2 + 0.7 * vnoise3(vec3(w.x * 0.15, w.y * 0.6, 2.0));
  float bi = floor(t), bf = fract(t);
  float dark = step(fract(sin(bi * 12.9898) * 43758.5453), 0.25 + 0.4 * uLvB.x) * smoothstep(0.0, 0.1, min(bf, 1.0 - bf) + 0.04 * sin(w.x * 9.0 + bi * 3.0));
  // (grains: a noise cut into tone classes, so grains of uneven size and shape with sharp borders, drawn out along the
  // foliation; cheaper than a cell search)
  float gv = vnoise3(vec3(w.x * 5.0, w.y * 10.0, p.z * 8.0) * (0.6 + 0.8 * uLvB.w)) * 7.0;
  float gf = fract(gv);
  vec4 G = vec4(min(gf, 1.0 - gf), 0.3, fract(floor(gv) * 0.377 + bi * 0.131), 0.0);
  c.a = dark; c.b = eye; c.c = G.z; c.id = bi;
  c.e = vec3(bf, G.x, A.z);
  c.h = vec2(0.5 + 0.2 * lump - 0.12 * dark * smoothstep(0.0, 0.2, min(bf, 1.0 - bf)),
             0.5 + 0.25 * eye * sqrt(dpSat(1.0 - ad * ad * 14.0)) + 0.06 * (smoothstep(0.0, 0.15, G.x) - 0.5) + 0.08 * (fract(G.z * 13.0) - 0.5) - 0.05 * dark);
#else
  float cr = abs(fract(w.x * 1.1 + 0.15 * vnoise3(vec3(q * 0.8, 2.0))) - 0.5) * 2.0;
  float cren = uLvB.x * (cr * cr * (3.0 - 2.0 * cr) - 0.5) * (0.6 + 0.6 * vnoise3(vec3(q * 0.4, 8.0)));
  float sheet = vnoise3(vec3(w.x * 1.2, w.y * 3.5, 7.0));
  vec4 Gt = lvCell2(q * 0.55 + 11.0, o);
  float gr = (0.17 + 0.08 * fract(Gt.z * 5.0)) * step(fract(Gt.z * 3.1), 0.25 + 0.6 * uLvB.y);
  vec2 go = lvRot(o, Gt.z * 6.2832);
  float hx = max(abs(go.x) * 0.866 + abs(go.y) * 0.5, abs(go.y));
  float gs = floor((atan(go.y, go.x) + 3.1416) / 2.0944);
  float ga = gs * 2.0944 - 2.0944;
  float gt = dpSat(min(1.0 - dot(go, vec2(cos(ga), sin(ga))) / max(gr * 0.9, 1e-3) * 0.6, (1.0 - hx / max(gr, 1e-3)) * 3.0));
  float garnet = step(1e-3, gt);
  float wrap = (1.0 - garnet) * smoothstep(gr * 2.2, gr, length(o)) * step(1e-3, gr);
  vec4 Qz = lvCell2(vec2(w.x * 0.5, w.y * 2.5) + 2.0, o);
  float lens = step(fract(Qz.z * 9.0), 0.2) * (1.0 - smoothstep(0.15, 0.22, length(o * vec2(1.0, 2.5))));
  c.a = garnet; c.b = lens; c.c = sheet; c.id = Gt.z;
  c.e = vec3(cr, gt, wrap);
  c.h = vec2(0.45 + 0.15 * lump + 0.45 * cren + 0.25 * wrap + 0.35 * garnet * (0.4 + 0.6 * gt),
             0.5 + 0.06 * (vnoise3(vec3(w.x * 0.6, w.y * 14.0, 2.0)) - 0.5) + 0.08 * lens + 0.04 * (vnoise3(vec3(w * 12.0, 1.0)) - 0.5));
#endif
#elif defined(RK_CONGLOMERATE)
  // (clasts at two sizes, the large first; each an ellipsoid turned by its id and sunk in the matrix to its own depth,
  // so what shows is a cap meeting the matrix at a slant, some barely showing, some standing well out; round each the
  // matrix either banked up a little against it (cemented and sheltered) or worn back in a moat where the contact
  // weathered; the cap joined to the matrix by a fillet (lvSmax). Some gone, leaving sockets; some cracked; the
  // matrix between, gritty and lower)
  float H = -1.0, id = 0.0, lev = 0.0, dd = 9.0, sock = 0.0, crk = 0.0, ap = 0.0;
  vec2 cw = 0.3 * vec2(vnoise3(vec3(q * 0.8, 0.0)), vnoise3(vec3(q * 0.8, 3.0)));
  float edn = 0.04 * (vnoise3(vec3(q * 6.0, 1.0)) - 0.5);
  vec2 ew = vec2(0.0);
  for (int L = 0; L < 2; L++) {
    float fl = float(L), sL = 1.0 + 1.4 * fl;
    // (a smaller clast can only show where the larger ones stand lower than its own highest point)
    if (H > 0.52 / sL) break;
    vec4 B = lvCell2(q * sL + fl * 13.7 + cw * (1.0 + fl), o);
    float keep = step(fract(B.z * 3.1), (0.35 + 0.5 * uLvB.x) * (fl == 0.0 ? 1.1 - 0.8 * uLvB.y : 1.0));
    float R = (0.3 + 0.2 * fract(B.z * 7.3) * (1.0 - 0.6 * uLvB.y)) * keep;
    vec2 e = lvRot(o, B.z * 6.2832) * vec2(1.0, 1.2 + 0.8 * fract(B.z * 5.9));
    float d = (length(e) + edn) / max(R, 1e-3);
    if (d >= 1.4) continue;
    float sk = 0.25 + 0.5 * fract(B.z * 11.3), r0 = sqrt(1.0 - sk * sk);
    float cap = (sqrt(max(1.0 - d * d, 0.0)) - sk) * R / sL;
    float ef = smoothstep(0.0, 0.2, B.y - B.x) * keep;
    ap += ef * R / sL * (fract(B.z * 29.0) < 0.4 ? -0.06 * lsq(dpSat(1.0 - lsq((d - r0) / 0.4))) : 0.12 * lsq(dpSat(1.0 - (d - 0.7 * r0) / 0.6)));
    if (cap > H) {
      H = cap; id = B.z; lev = fl; dd = d / r0;
      sock = step(fract(B.z * 17.0), 0.25 * uLvB.z) * step(fl, 1.0);
      ew = e;
    }
  }
  float on = smoothstep(0.0, 0.012, H);
  float sur = lvSmax(ap, H, 0.05);
  crk = step(fract(id * 23.0), uLvB.w * 0.6) * on;
  if (crk > 0.0) crk *= (1.0 - smoothstep(0.0, 0.015 + qpx, abs(dot(ew, vec2(cos(id * 40.0), sin(id * 40.0))) + 0.02 * sin(dot(ew, vec2(13.0, 7.0))))));
  // (c.c: the matrix's granule field, kept so the colour need not look it up again)
  float gn = on < 1.0 ? vnoise3(p * 28.0) : 0.0;
  c.a = on; c.b = sock; c.c = gn; c.id = id;
  c.e = vec3(dd, crk, H);
  c.h = vec2(0.5 + 0.15 * lump + (0.9 * sur - 0.04) * (1.0 - 2.0 * sock * on),
             0.5 + (on < 1.0 ? (1.0 - on) * (0.2 * (lkGrit(vec3(q * 9.0, 1.0), qpx * 9.0) - 0.5) + 0.12 * smoothstep(0.66, 0.8, gn) * (1.0 - smoothstep(0.3, 0.8, px * 28.0))) : 0.0) - 0.4 * crk + on * 0.03 * (vnoise3(vec3(q * 12.0, id)) - 0.5));
#elif defined(RK_TUFF)
  // (the ash; vesicles; fiamme flattened along the welding with flame ends; angular lithics; tafoni pits)
  vec4 V = lvCell2(q * 3.5, o);
  float vr = 0.08 + 0.18 * fract(V.z * 9.0) * fract(V.z * 9.0);
  float ves = step(fract(V.z * 5.0), 0.3 + 0.6 * uLvB.x) * (1.0 - smoothstep(vr, vr + 0.06, length(o * vec2(1.0, 1.4)) + 0.02 * sin(atan(o.y, o.x) * 3.0 + V.z * 30.0))) * (1.0 - smoothstep(0.3, 0.8, qpx * 3.5));
  vec4 F = lvCell2(vec2(q.x * 0.7, q.y * 2.0) + 5.0, o);
  float fl = (length(o * vec2(1.0, 1.8)) + 0.12 * vnoise3(vec3(q * 3.0, F.z)) + 0.1 * abs(o.x));
  float fia = step(fract(F.z * 3.3), 0.5 * uLvB.y) * (1.0 - smoothstep(0.26, 0.3, fl));
  vec4 Li = lvCell2(q * 2.0 + 9.0, o);
  vec2 lo = lvRot(o, Li.z * 6.2832);
  float lr = max(abs(lo.x), abs(lo.y)) + 0.3 * min(abs(lo.x), abs(lo.y));
  float lsz = 0.1 + 0.12 * fract(Li.z * 7.0);
  float lith = step(fract(Li.z * 5.3), 0.25 + 0.6 * uLvB.z) * (1.0 - smoothstep(lsz, lsz + 0.02, lr));
  float pum = step(0.7, fract(Li.z * 11.0)) * lith;
  float taf = uLvB.w * smoothstep(0.55, 0.8, vnoise3(vec3(q * 0.6, 2.0)) + 0.15 * uLvB.w);
  c.a = ves; c.b = fia; c.c = lith; c.id = Li.z;
  c.e = vec3(pum, taf, 0.0);
  c.h = vec2(0.55 + 0.2 * lump - 0.6 * taf - 0.25 * ves + 0.1 * lith * (1.0 - pum) - 0.05 * fia,
             0.5 + 0.3 * (lkGrit(vec3(q * 10.0, 3.0), qpx * 10.0) - 0.5) - 0.3 * ves - 0.12 * fia + 0.15 * lith * (1.0 - pum));
#elif defined(RK_AMMONITE)
  // (the spiral: whorls in a constant ratio per turn, the outer edge growing round to the aperture; each whorl a
  // rounded tube; ribs across, some forking; where the shell is gone, the suture lines; the matrix and its gap)
  float cut = smoothstep(0.12, 0.15, p.z);
  vec2 d = lvPlane(p) - vec2(0.02, 0.05);
  float r = length(d), th = atan(d.y, d.x);
  float W = 2.1 + 0.3 * var, Rm = 0.66;
  float u = log(max(r, 1e-4) / Rm) / log(W) - th / 6.2832 + 0.5;
  float wi = floor(u), wf = fract(u);
  float shellIn = step(u, 0.0) * step(-5.0, u) * cut;
  float tube = sqrt(dpSat(1.0 - lsq(2.0 * wf - 1.0)));
  float gap = cut * step(0.0, u) * (1.0 - smoothstep(0.0, 0.08, u));
  float nr = 26.0 + 10.0 * var;
  float rph = th / 6.2832 * nr + wf * 1.4 + wi * 0.37 * nr;
  float fork = step(0.55, wf) * step(0.5, fract(floor(rph) * 0.5 + 0.25));
  float rib = uLvB.x * (abs(fract(rph * (1.0 + fork)) - 0.5) * 2.0);
  float shell = smoothstep(0.45, 0.55, vnoise3(p * 3.0 + 1.0) + 0.5 * (uLvB.z - 0.5) + 0.1 * vnoise3(p * 11.0));
  float ns = 12.0;
  float sp = th / 6.2832 * ns + wi * 0.41 * ns;
  float fr = 0.12 * sin(wf * 18.85) + 0.07 * sin(wf * 43.98 + 1.0) * sin(wf * 3.1416) + 0.04 * sin(wf * 100.5 + 2.0) + 0.025 * sin(wf * 213.6);
  float sut = uLvB.y * lkLine(fract(sp + fr + 0.5) - 0.5, 0.02, (px * ns / max(r, 0.05)) * 0.16 + 0.004) * (1.0 - shell);
  float ch = floor(sp + fr);
  float pyr = uLvB.w * step(hash31(vec3(ch, wi, 3.0)), 0.3) * (1.0 - shell);
  c.a = shellIn; c.b = shell; c.c = sut; c.id = ch;
  c.e = vec3(pyr, gap, wf);
  c.h = vec2(mix(0.35 + 0.1 * lump - 0.15 * gap, 0.42 + 0.5 * tube * (0.25 + 0.75 * min(r * 2.0, 1.0)) + 0.06 * shell, shellIn),
             0.5 + shellIn * (0.18 * (rib - 0.5) * (0.4 + 0.6 * tube) - 0.25 * sut) + (shellIn < 1.0 ? (1.0 - shellIn) * 0.2 * (lkGrit(p * 22.0, px * 22.0) - 0.5) : 0.0));
#elif defined(RK_PETRIFIED)
  // (on the face: rings round an eccentric pith, of uneven widths; radial checks; the hollow heart; the bark's rind.
  // On the sides and back: the bark, fissured along the log)
  float cut = smoothstep(0.12, 0.15, p.z);
  vec2 d = (lvPlane(p) - vec2(0.1, -0.12)) / vec2(0.7, 0.9);
  float an = atan(d.y, d.x);
  float s = length(d) * (1.0 + 0.08 * (vnoise3(vec3(cos(an), sin(an), 1.0) * 1.6) - 0.5)) + 0.05 * (1.0 - length(d)) * (vnoise3(vec3(d * 5.0, 2.0)) - 0.5);
  float rt = s * (14.0 + 20.0 * uLvB.x) * k * 0.5 + 1.0 * vnoise3(vec3(d * 2.5, 3.0));
  float ri = floor(rt), rf = fract(rt);
  float late = smoothstep(0.55, 0.95, rf) * (0.3 + 0.7 * hash31(vec3(ri, 1.0, 2.0)));
  float nc = 9.0;
  float ca = an / 6.2832 * nc + 0.5 * vnoise3(vec3(s * 3.0, an, 1.0)) + 0.05 * sin(s * 60.0 + an * 7.0);
  float cid = floor(ca + 0.5);
  float cw = (0.004 + 0.012 * hash31(vec3(cid, 2.0, 2.0))) * (1.0 - smoothstep(0.1, 0.85, s)) * (0.5 + vnoise3(vec3(s * 9.0, cid, 3.0)));
  float chk = uLvB.y * step(hash31(vec3(cid, 4.0, 2.0)), 0.6) * (1.0 - smoothstep(cw * 0.6, cw + px * 3.0, abs(ca - cid) / nc * 6.2832 * s * 0.7)) * step(s, 0.25 + 0.6 * hash31(vec3(cid, 5.0, 2.0)));
  float heart = 1.0 - smoothstep(0.08, 0.12, s + 0.03 * vnoise3(vec3(d * 12.0, 4.0)));
  float bark = max(smoothstep(0.92, 0.95, s), 1.0 - cut);
  float fis = bark > 0.0 ? vnoise3(vec3(p.x * 14.0 + p.z * 14.0, p.y * 2.5, p.z * 9.0 - p.x * 4.0)) : 0.5;
  c.a = late; c.b = chk; c.c = heart; c.id = ri;
  c.e = vec3(s, bark, fis);
  c.h = vec2(mix(0.5 + 0.03 * lump, 0.5 + 0.2 * lump + uLvB.w * 0.3 * (fis - 0.5), bark),
             0.5 + (1.0 - bark) * (0.02 * late - 0.06 * chk - 0.2 * heart * vnoise3(p * 40.0)) + (bark > 0.0 ? bark * uLvB.w * 0.2 * (lkGrit(p * 20.0, px * 20.0) - 0.5) : 0.0));
#endif
  lvLast = c;
  return c;
}
vec2 lvHeight(vec3 p, float px) { return lvAt(p, px).h; }
`;

/** Solid lvColour(p, px, crevice, n, v): the colour and roughness at p (and the glints and the sheen's direction). */
export const ROCK_COLOUR = /* glsl */ `
Solid lvColour(vec3 p, float px, float crevice, vec3 n, vec3 v) {
  float k = uLvA.x, var = uLvA.y;
  Lv c = lvAt(p, px);
  Solid s = solidInit(uLvK0, uLvC.x);
  vec3 col = uLvK0;
  float rough = uLvC.x;
  float mot = vnoise3(p * 2.0 + 3.0) * 0.6 + 0.4 * vnoise3(p * 7.0);
  float h = fract(c.id * 7.3);
#if defined(RK_FLINT)
  // (the flint dark, clouded paler, waxy; a little lighter along the thin ridges; the band grey-blue; the cortex chalky)
  float cloud = smoothstep(0.35, 0.8, vnoise3(p * 3.0 + 5.0) * 0.7 + 0.3 * vnoise3(p * 12.0));
  vec3 fl = mix(uLvK0, uLvK0 * 2.4 + 0.05, 0.6 * cloud) * (0.8 + 0.4 * h * var);
  fl = mix(fl, fl * 1.6 + 0.04, 0.5 * (1.0 - smoothstep(0.0, 0.1, c.e.x)));
  fl *= 0.9 + 0.2 * c.e.y * uLvB.z;
  col = mix(fl, uLvK2 * (0.85 + 0.2 * mot), c.b);
  col = mix(col, uLvK1 * (0.8 + 0.3 * mot) * (0.9 + 0.2 * vnoise3(p * 30.0)), c.a);
  col = mix(col, uLvK1 * 0.9, c.c * (1.0 - c.a));
  rough = mix(uLvC.x, 0.92, max(c.a, c.b * 0.6));
  lvGlowK = fl * 0.2 * uLvC.y * (1.0 - c.a);
#elif defined(RK_GNEISS)
  // (the pale bands' grains white, pink and grey quartz; the dark bands' black biotite with a few pale grains; the
  // augen pink)
  float g = c.c;
  vec3 pale = mix(uLvK0, g < 0.5 ? uLvK0 : (g < 0.8 ? uLvK3 : uLvK2), 0.4 + 0.3 * smoothstep(0.0, 0.2, c.e.y));
  vec3 dk = mix(uLvK1, g < 0.8 ? uLvK1 * 1.3 : uLvK3 * 0.7, 0.5);
  col = mix(pale, dk, c.a) * (0.85 + 0.25 * mot) * (0.92 + 0.16 * fract(g * 31.0) * var);
  col = mix(col, uLvK2 * (0.85 + 0.25 * mot) * (0.9 + 0.2 * fract(c.e.z * 9.0)), c.b);
  rough = mix(uLvC.x, uLvC.x * 0.8, c.a);
#elif defined(RK_SCHIST)
  // (silvery mica, each sheet a shade apart, darker patches of biotite; garnets red-brown, darker in their middles;
  // quartz lenses white; rust stains; the sheen drawn out along the fold axes)
  float lin = vnoise3(vec3(p.x * 2.0, p.y * 30.0, p.z * 2.0)) * 0.6 + 0.4 * vnoise3(vec3(p.x * 6.0, p.y * 70.0, p.z * 6.0));
  col = uLvK0 * (0.75 + 0.25 * mot) * (0.8 + 0.4 * lin * var) * (0.92 + 0.16 * c.c);
  col = mix(col, uLvK1 * (0.8 + 0.3 * mot), smoothstep(0.55, 0.8, vnoise3(p * 2.5 + 1.0)) * 0.7);
  col = mix(col, vec3(0.86, 0.84, 0.8) * (0.9 + 0.1 * mot), c.b * 0.8);
  vec3 gn = uLvK2 * (0.6 + 0.5 * c.e.y) * (0.75 + 0.5 * fract(c.id * 9.0 + floor(c.e.y * 3.0) * 0.3));
  col = mix(col, gn, c.a);
  float st = uLvB.w * smoothstep(0.45, 0.8, vnoise3(p * 1.8 + 6.0) + 0.3 * c.e.z + 0.2 * crevice);
  col = mix(col, uLvK3 * (0.7 + 0.5 * mot), st * 0.75);
  rough = mix(uLvC.x, 0.35, c.a);
  rough = mix(rough, 0.8, st);
  s.dir = vec3(-uLvD.y, uLvD.x, 0.0);
  s.aniso = 0.6 * (1.0 - c.a) * (1.0 - st);
  if (c.a < 0.5) lvGlint = vec3(lkGlint(p, n, 110.0, 0.5 * uLvB.z, 0.9, px) * (1.0 - st));
#elif defined(RK_CONGLOMERATE)
  // (each clast's kind by its id: quartzite, red chert, black chert, speckled granite, tan sandstone; its lower flank
  // darker and the matrix's sand and stain carried up onto its foot, grains of it spilling over the edge; dirt in the
  // crease round it; the sockets stained; cracks dark; the matrix sandy, its grains glinting)
  float kd = fract(c.id * 5.3), sp = 0.5;
  vec3 cl = uLvK0;
  // (the clast's lookups only where a clast shows)
  if (c.a > 0.0) {
  cl = kd < 0.3 ? uLvK1 : (kd < 0.5 ? uLvK2 : (kd < 0.62 ? uLvK3 : (kd < 0.82 ? mix(uLvK1 * 0.8, uLvK3 * 1.5, 0.6 * step(0.98, hash31(floor(p * 90.0)))) : uLvK0 * 1.05)));
  cl = mix(cl, uLvK0, 0.25) * (0.8 + 0.3 * vnoise3(p * 5.0 + c.id * 9.0)) * (0.85 + 0.3 * h * var);
  sp = vnoise3(p * 40.0);
  cl *= 0.9 + 0.15 * sp;
  cl *= 1.0 - 0.3 * smoothstep(0.55, 1.0, c.e.x);
  }
  // (granules in the matrix, too small for clasts of their own)
  float gran = (1.0 - c.a) * smoothstep(0.69, 0.75, c.c);
  // (the matrix's lookups only where the matrix shows: off the clasts, and on their feet)
  vec3 mx = uLvK0;
  if (c.a < 1.0 || c.e.x > 0.75) {
    mx *= (0.75 + 0.4 * mot) * (0.85 + 0.3 * vnoise3(p * 50.0));
    if (gran > 0.0) mx = mix(mx, mix(uLvK1, uLvK2, step(0.5, vnoise3(p * 9.0))) * 0.9, gran * 0.8);
  }
  cl = mix(cl, mx, 0.55 * smoothstep(0.75, 1.0, c.e.x) * smoothstep(0.3, 0.6, sp));
  float on = c.a * (1.0 - smoothstep(0.55, 0.75, sp) * (1.0 - smoothstep(0.0, 0.04, c.e.z)));
  col = mix(mx, cl, on);
  col = mix(col, uLvK0 * 0.55, c.b * c.a);
  col = mix(col, uLvK3 * 0.6, c.e.y);
  col *= 1.0 - 0.5 * lvContact(p, n, 0.05);
  rough = mix(0.85, uLvC.x, on);
  col *= 1.0 + 0.7 * step(0.985, hash31(floor(p * 150.0))) * (1.0 - on);
#elif defined(RK_TUFF)
  // (the ash pink-buff, mottled; vesicles dark; fiamme dark glassy; lithics dark grey, pumice pale; tafoni darker
  // with dust and lichen-brown; feldspar crystals glint)
  col = uLvK0 * (0.75 + 0.4 * mot) * (0.85 + 0.3 * vnoise3(p * 45.0)) * (0.9 + 0.2 * step(0.85, hash31(floor(p * 140.0))));
  col = mix(col, uLvK1 * (0.8 + 0.4 * mot), c.b);
  col = mix(col, mix(uLvK2 * (0.8 + 0.4 * h), uLvK3, c.e.x), c.c);
  col = mix(col, col * 0.35, c.a);
  col = mix(col, col * 0.72, c.e.y * 0.6);
  rough = mix(uLvC.x, 0.45, c.b * (1.0 - c.c));
  col *= 1.0 + 0.6 * step(0.985, hash31(floor(p * 160.0))) * (1.0 - c.a);
#elif defined(RK_AMMONITE)
  // (the shell cream-brown, pearly toward the aperture; the mould beige-grey with dark sutures; pyritised chambers
  // brass; the matrix grey; the gap dark)
  vec3 sh = uLvK0 * (0.85 + 0.25 * mot) * (0.9 + 0.2 * (1.0 - c.e.z));
  sh = mix(sh, sh * lkFilm(0.4 + 0.8 * vnoise3(p * 3.0)) * 1.4, 0.2 * smoothstep(0.5, 0.9, vnoise3(p * 1.5 + 7.0)));
  vec3 mould = uLvK1 * (0.85 + 0.25 * mot);
  mould = mix(mould, uLvK3, c.e.x);
  vec3 fos = mix(mould, sh, c.b);
  fos = mix(fos, uLvK1 * 0.25, min(c.c * 1.5, 1.0));
  vec3 mx = uLvK2 * (0.8 + 0.3 * mot) * (0.9 + 0.15 * vnoise3(p * 40.0));
  col = mix(mx, fos, c.a);
  col = mix(col, uLvK2 * 0.4, c.e.y);
  s.metal = c.e.x * c.a * 0.9;
  rough = mix(0.8, mix(0.5, uLvC.x, c.b), c.a);
  rough = mix(rough, 0.3, c.e.x * c.a);
#elif defined(RK_PETRIFIED)
  // (broad zones of red, yellow and grey across the rings; latewood darker; checks white quartz; the heart crystals;
  // the bark dark brown)
  float z = vnoise3(vec3(c.e.x * 2.5, p.x * 0.8 + p.y * 0.3, p.y * 0.8)) * 0.8 + 0.2 * vnoise3(p * 6.0);
  vec3 wd = mix(uLvK1, uLvK0, smoothstep(0.35, 0.6, z));
  wd = mix(wd, uLvK2, uLvB.z * smoothstep(0.62, 0.8, z + 0.15 * vnoise3(p * 3.0 + 2.0)));
  wd = mix(wd, wd * 0.7, c.a * (0.4 + 0.4 * var));
  wd *= 0.85 + 0.3 * hash31(vec3(c.id, 4.0, 1.0)) * var;
  wd *= 0.9 + 0.15 * mot;
  wd *= 0.9 + 0.2 * vnoise3(vec3(c.e.x * 30.0, p.x * 3.0, 1.0));
  wd = mix(wd, uLvK3 * (0.75 + 0.3 * vnoise3(p * 60.0)), max(c.b * 0.85, c.c));
  vec3 bk = vec3(0.24, 0.17, 0.12) * (0.6 + 0.6 * c.e.z) * (0.8 + 0.4 * mot);
  col = mix(wd, bk, c.e.y);
  rough = mix(uLvC.x, 0.85, c.e.y);
  if (max(c.b, c.c) * (1.0 - c.e.y) > 0.0) lvGlint = vec3(lkGlint(p, n, 90.0, 0.6, 1.2, px) * max(c.b, c.c) * (1.0 - c.e.y));
#endif
  s.color = col * (1.0 - 0.3 * crevice);
  s.rough = clamp(rough, 0.04, 1.0);
  return s;
}
`;
