// Hard parts: tortoiseshell, a dense bone-like material (an ivory substitute), antler, a snail's shell, a crab's
// carapace and a porcupine's quills. Worked out in the object's own coordinates, or for antler in the mesh's UVs
// (u along the beam), with LIVING, NOISE3 and the depth layer's DEPTH_PARS first; their relief drawn by the shared
// depth layer. Uniforms as glsl/hide.ts says (living/material.ts). One define names the kind: LV_TORTOISE, LV_DENSE,
// LV_ANTLER, LV_SPIRAL, LV_CRAB, LV_QUILL.
//
// The kinds and where their looks come from:
//  - Tortoiseshell (a polished scute, and the cellulose and casein imitations made of its look): keratin laid down in
//    thin layers, clear amber with melanin gathered in blotches and streaks at different depths, so the mottle is
//    seen through the clear body, the deeper blotches softer and shifted along the refracted view (as glsl/nature.ts
//    does for horn); the scutes meet in shallow seams, and fine growth lines run round each scute's centre parallel to
//    its edges (Alibardi, "Morphological and cellular aspects of tail and limb regeneration", 2010, on the scute's
//    epidermis growing at its margins); polished under a clear surface.
//  - Dense, bone-like material: a close, even texture of fine lamellae laid one way, tiny vascular pores drawn out
//    along them as in compact bone (Currey, "Bones", 2002), yellowed with age and handling, the old polish crazed into
//    a fine net of hairline checks where it has dried. Nothing in it is taken from elephant ivory's own marks.
//  - Antler: bone grown fast under velvet, so its surface keeps the velvet's blood vessels as long gutters along the
//    beam, with raised "pearls" (tubercles) between them toward the base; tines rubbed smooth and pale against trees
//    (Chapman, "Antlers: bones of contention", Mammal Review 1975).
//  - Snail shell (as Cepaea): a tube coiled about an axis, its whorls meeting at a spiral suture; growth lines across
//    each whorl where the lip paused, uneven; dark spiral bands laid down by fixed places on the mantle's edge, so
//    they follow the coil (Raup, "Geometric analysis of shell coiling", J. Paleontology 1966; Meinhardt, "The
//    Algorithmic Beauty of Sea Shells", 2009); a glossy periostracum.
//  - Crab carapace: chitin and calcite studded with granules of two sizes, larger tubercles in clusters, shallow
//    grooves marking the regions over the organs (gastric, cardiac, branchial); pigment darker between granules and
//    the granules' tips pale (as Cancer pagurus).
//  - Porcupine quills: hollow keratin spines lying side by side and over each other, each a tapering cylinder banded
//    pale and dark along its length, sharp at the tip; the highlight drawn out along each (Kajiya & Kay, "Rendering fur
//    with three dimensional textures", SIGGRAPH 1989, for fibres).
// Written for this project from the sources cited; no third-party shader code.

import { LIVING } from './living';

/** Lv lvAt(p, px): the kind's shapes, kept for the colour; lvHeight. */
export const SHELL_HEIGHT = /* glsl */ `${LIVING}
Lv lvAt(vec3 p, float px) {
  if (vec4(p, px) == lvKey) return lvLast;
  lvKey = vec4(p, px);
  Lv c = lvNew();
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
#if defined(LV_TORTOISE)
  // (scutes: large warped cells, each faintly domed; seams where they meet; growth lines round each one's middle)
  vec4 S = dpCellWarped(p, k);
  float seam = (1.0 - smoothstep(0.0, 0.05 + px * k, S.y - S.x)) * uLvB.y;
  float g = S.x * 22.0 + 1.5 * vnoise3(p * 3.0);
  float keep = 1.0 - smoothstep(0.2, 0.6, px * k * 22.0);
  float growth = (0.5 + 0.5 * sin(g * 6.2832)) * keep;
  c.a = seam; c.b = growth; c.id = S.z;
  c.h = vec2(0.5 + 0.15 * dpSat(1.0 - S.x) - 0.5 * seam + 0.05 * (vnoise3(p * 2.0) - 0.5), 0.5 + 0.15 * uLvB.z * (growth - 0.5) + 0.05 * (vnoise3(p * 40.0) - 0.5) * keep);
#elif defined(LV_DENSE)
  // (lamellae along the direction, wavering; pores drawn out along them; crazing: warped cells' borders, hairline)
  vec2 q = lvTurn(lvPlane(p));
  float lam = vnoise3(vec3(q.x * k * 0.4, q.y * k * 6.0, p.z * 2.0)) + 0.4 * vnoise3(p * 3.0);
  float keep = 1.0 - smoothstep(0.2, 0.6, qpx * 6.0);
  vec4 po = dpCell4(vec3(q.x * k * 4.0, q.y * k * 18.0, p.z * k * 6.0));
  float pore = (1.0 - smoothstep(0.1, 0.22, po.x)) * step(0.55, po.z) * (1.0 - smoothstep(0.2, 0.6, qpx * 18.0)) * uLvB.y;
  vec4 cr = dpCellWarped(p, k * 2.5);
  float craze = (1.0 - smoothstep(0.0, 0.025 + px * k * 2.5, cr.y - cr.x)) * step(fract(cr.z * 3.1 + cr.w * 7.3), 0.85) * uLvB.z;
  c.a = lam; c.b = pore; c.c = craze;
  c.h = vec2(0.5 + 0.25 * (dpLumps(p * 0.7, px) - 0.5), 0.5 + 0.08 * uLvB.x * (lam - 0.7) * keep - 0.4 * pore - 0.35 * craze);
#elif defined(LV_ANTLER)
  // (in the UVs, u along the beam: gutters as ridged noise stretched along it; pearls as cells squeezed along it,
  // thicker in patches; rubbed smooth where the wear noise is high)
  vec2 q = lvTurn(p.xy) * k;
  float keep = 1.0 - smoothstep(0.2, 0.6, px * k * 5.0);
  float n1 = vnoise3(vec3(q.x * 0.15, q.y * 2.5, 1.0)), n2 = vnoise3(vec3(q.x * 0.3, q.y * 5.0, 5.0));
  float gutter = max(1.0 - smoothstep(0.0, 0.22, abs(2.0 * n1 - 1.0)), 0.6 * (1.0 - smoothstep(0.0, 0.2, abs(2.0 * n2 - 1.0))) * keep);
  vec4 pe = dpCell4(vec3(q.x * 0.9, q.y * 2.4, 3.0));
  float pat = smoothstep(0.3, 0.6, vnoise3(vec3(q * 0.1, 9.0)));
  float pearl = pow(dpSat(1.0 - pe.x / 0.48), 1.1) * pat * step(0.2, pe.z) * (1.0 - smoothstep(0.2, 0.6, px * k * 2.4));
  float worn = smoothstep(0.6, 0.8, vnoise3(vec3(q * 0.04, 2.0)) + 0.15 * vnoise3(vec3(q * 0.3, 4.0))) * uLvB.z;
  float grit = mix(0.5, vnoise3(vec3(q * 6.0, 7.0)), keep);
  c.a = gutter * (1.0 - worn); c.b = pearl * (1.0 - worn); c.c = worn; c.e.x = grit;
  c.h = vec2(0.5 + 0.2 * (vnoise3(vec3(q * 0.15, 7.0)) - 0.5) + 0.55 * uLvB.y * c.b - 0.12 * worn, 0.6 - 0.55 * uLvB.x * c.a + 0.15 * (grit - 0.5) * (1.0 - worn));
#elif defined(LV_SPIRAL)
  // (a logarithmic helicospiral, as Raup 1966 models coiling, with the constants of the studio's shell specimen
  // (shapes/index.ts): about y, the apex at (0, 0.62, 0), each turn the shell scaled by W = e^(2 pi b) = 2.1 about the
  // apex. A shell made so is the same after a turn T and a scaling by e^(bT), so w = log(d) / (2 pi b) - T / (2 pi),
  // d the distance to the apex and T the angle round y, is constant along every line that coils with it: its whole
  // numbers are the suture (offset 0.688, where the specimen's whorls meet), and its fraction runs across each whorl
  // from one suture to the next, so bands laid at fixed fractions follow the coil. Growth lines run across the whorl
  // at fixed T, unevenly spaced, the same number on every turn; a few deeper growth checks. On another shape the same
  // field draws a spiral round y.)
  vec3 ap = p - vec3(0.0, 0.62, 0.0);
  float dd = max(length(ap), 1e-3);
  float th = atan(p.z, p.x) / 6.2832 + 0.5;
  float w = log(dd) / (6.2832 * 0.1181) - th + 0.5 + 0.688 + 8.0;
  float fw = fract(w), phi = dd / 1.2;
  // (one whorl's width on the skin, for fading what is finer than the pixel)
  float ww = max(dd * 0.5, 1e-3), keepW = 1.0 - smoothstep(0.15, 0.5, px / ww);
  float sut = (1.0 - smoothstep(0.0, 0.05 + 2.0 * px / ww, min(fw, 1.0 - fw))) * uLvB.z * keepW;
  // (the same number of growth lines on every turn, so they stay across the whorl and never run along it)
  float gn = 70.0;
  float gl = (th + floor(w) * 0.37) * gn + 2.0 * vnoise3(p * 4.0) + 0.6 * vnoise3(p * 15.0);
  float keep = 1.0 - smoothstep(0.15, 0.4, max(px, 0.02) * gn / max(6.2832 * length(p.xz), 0.05));
  float growth = (0.5 + 0.5 * sin(gl * 6.2832)) * keep;
  float check = step(0.93, hash31(vec3(floor(gl / 9.0), floor(w), 1.0))) * (1.0 - smoothstep(0.0, 0.6, abs(fract(gl / 9.0) - 0.5) * 9.0)) * keepW;
  c.a = fw; c.b = w; c.c = check; c.e = vec3(th, phi, sut);
  c.h = vec2(0.45 + 0.3 * sqrt(dpSat(sin(3.1416 * fw))) * keepW + 0.15 * (1.0 - keepW) - 0.45 * sut, 0.5 + 0.25 * uLvB.y * (growth - 0.5) - 0.3 * check);
#elif defined(LV_CRAB)
  // (granules at two sizes, the larger only in clusters; grooves: level lines of a slow noise; pits between)
  vec4 G = dpCell4(p * k * 2.2), T = dpCellWarped(p, k);
  float keep = 1.0 - smoothstep(0.2, 0.6, qpx * 2.2);
  float gran = pow(dpSat(1.0 - G.x / 0.5), 1.2) * keep;
  float clus = smoothstep(0.45, 0.7, vnoise3(p * k * 0.25 + 4.0));
  float tub = pow(dpSat(1.0 - T.x / (0.32 + 0.1 * fract(T.z * 5.1))), 1.2) * clus * step(0.3, T.z);
  float gv = vnoise3(p * 1.2 + 2.0) * 3.0;
  float groove = (1.0 - smoothstep(0.0, 0.06 + px * 3.0, abs(fract(gv) - 0.5))) * smoothstep(0.3, 0.6, vnoise3(p * 0.9 + 7.0)) * uLvB.y;
  c.a = gran; c.b = tub; c.c = groove; c.id = G.z;
  c.h = vec2(0.5 + 0.12 * (vnoise3(p * 1.5) - 0.5) + 0.6 * tub * uLvB.x - 0.4 * groove, 0.3 + 0.75 * uLvB.x * gran);
#elif defined(LV_QUILL)
  // (lanes across the direction, one quill a lane, its root and tip at random along it; quills from the lanes either
  // side lie partly over it, the one whose hash is highest on top; each a cylinder tapering to its point)
  vec2 q = lvTurn(lvPlane(p)) * k;
  float best = -1.0, s = 0.0, t = 0.0, id = 0.0;
  c.h = vec2(0.15, 0.5);
  for (int j = 0; j < 9; j++) {
    float lane = floor(q.y) + float(j / 3 - 1);
    float L = 26.0 + 10.0 * hash31(vec3(lane, 1.0, 3.0));
    float off = hash31(vec3(lane, 2.0, 3.0)) * L;
    float seg = floor((q.x - off) / L) - float(j % 3) + 1.0;
    vec3 h = vec3(hash31(vec3(lane, seg, 1.0)), hash31(vec3(lane, seg, 2.0)), hash31(vec3(lane, seg, 3.0)));
    float len = L * (1.05 + 0.25 * h.x);
    float x0 = off + seg * L + 0.6 * (h.y - 0.5);
    float u = (q.x - x0) / len;
    if (u < 0.0 || u > 1.0) continue;
    float yc = lane + 0.5 + 0.35 * (h.z - 0.5) * var + 0.25 * sin(u * 3.0 + h.x * 6.0) * var + (u - 0.5) * len * 0.06 * (h.y - 0.5) * var;
    float r = 0.62 * (0.7 + 0.3 * h.y) * (u < 0.7 ? 1.0 : pow((1.0 - u) / 0.3, 0.8)) * smoothstep(0.0, 0.02, u);
    float tt = (q.y - yc) / max(r, 1e-3);
    if (abs(tt) >= 1.0 || h.z <= best) continue;
    best = h.z; s = u; t = tt; id = h.x;
  }
  float on = step(0.0, best);
  c.a = on; c.b = s; c.c = t; c.id = id;
  c.h = vec2(mix(0.1, 0.3 + 0.25 * best + 0.4 * sqrt(1.0 - t * t), on), mix(0.4, 0.5 + 0.08 * (vnoise3(vec3(q * vec2(0.3, 3.0), id)) - 0.5), on));
#endif
  lvLast = c;
  return c;
}
vec2 lvHeight(vec3 p, float px) { return lvAt(p, px).h; }
`;

/** Solid lvColour(p, px, crevice, n, v): the colour, roughness and metal at p. */
export const SHELL_COLOUR = /* glsl */ `
float lvMottle(vec3 a, float apx) {
  float s = 0.0, w = 0.5, f = 1.0;
  for (int i = 0; i < 4; i++) { s += w * mix(0.5, vnoise3(a * f + float(i) * 5.3), 1.0 - smoothstep(0.25, 0.6, apx * f)); f *= 2.2; w *= 0.5; }
  return s / 0.94;
}
Solid lvColour(vec3 p, float px, float crevice, vec3 n, vec3 v) {
  float k = uLvA.x, var = uLvA.y;
  Lv c = lvAt(p, px);
  Solid s = solidInit(uLvK0, uLvC.x);
#if defined(LV_TORTOISE)
  // (the mottle near the face, sharp; a second set deeper along the refracted view, softer; streaks drawn out a little
  // along the scute's growth; the amber clear between)
  vec3 at = p + refract(-v, n, 0.66) * 0.08;
  vec3 st = vec3(1.0, 1.6, 1.0);
  float near = lvMottle(p * st * 2.2 + 3.0, px * 2.2);
  float deep = lvMottle(at * st * 1.6 + 11.0, px * 1.6);
  float m1 = smoothstep(0.5, 0.64, near) * uLvB.x, m2 = smoothstep(0.46, 0.66, deep) * uLvB.x;
  vec3 col = uLvK0 * (0.9 + 0.2 * vnoise3(p * 5.0));
  col = mix(col, uLvK2, 0.75 * m2);
  col = mix(col, uLvK1, 0.9 * m1);
  col *= 1.0 - 0.35 * c.a;
  s.color = col * (0.92 + 0.08 * c.b);
  s.rough = uLvC.x + 0.25 * c.a;
#elif defined(LV_DENSE)
  // (cream, the lamellae a shade apart; yellowed into the crazing and the low places; pores a little darker)
  vec3 col = uLvK0 * (0.95 + 0.14 * uLvB.x * (c.a - 0.7));
  float yel = uLvB.w * saturate(0.4 * (1.0 - crevice) + 0.6 * smoothstep(0.4, 0.8, vnoise3(p * 1.3 + 2.0)));
  col = mix(col, uLvK1, 0.55 * yel);
  col = mix(col, uLvK2, 0.6 * max(c.c, 0.5 * c.b));
  s.color = col;
  s.rough = uLvC.x + 0.25 * c.c;
#elif defined(LV_ANTLER)
  // (brown in the gutters, paler on the ridges and pearls, the worn places pale and polished)
  vec3 col = mix(uLvK0 * (0.8 + 0.35 * vnoise3(vec3(p.xy * 3.0, 2.0))) * (0.85 + 0.3 * c.e.x), uLvK1, 0.8 * c.a);
  col = mix(col, uLvK2 * 0.85, 0.45 * c.b);
  col = mix(col, uLvK2 * (0.9 + 0.15 * vnoise3(vec3(p.xy * 6.0, 1.0))), 0.7 * c.c);
  s.color = col * (0.8 + 0.3 * crevice);
  s.rough = mix(uLvC.x, 0.3, c.c);
#elif defined(LV_SPIRAL)
  // (the ground colour; dark bands at fixed places across the whorl, some fused, each its own width; flecks; the
  // growth checks pale; the apex worn pale and chalky)
  float fw = c.a, wid = 0.02 + 0.012 * var, keepW = 1.0 - smoothstep(0.15, 0.5, px / max(c.e.y * 0.6, 1e-3));
  // (five bands, as Cepaea's, from under the suture to the base of the body whorl, where w runs on past the line
  // the next whorl would cover)
  float b1 = smoothstep(wid + 0.015, wid, abs(fw - 0.28)), b2 = smoothstep(wid + 0.015, wid, abs(fw - 0.46)), b3 = smoothstep(wid * 1.8 + 0.015, wid * 1.8, abs(fw - 0.66));
  float b4 = smoothstep(wid * 1.4 + 0.015, wid * 1.4, abs(fw - 0.84)), b5 = smoothstep(wid + 0.015, wid, abs(fw - 0.1));
  float band = mix(0.35, max(max(max(b1, b2), max(b3, b4)), b5), keepW) * uLvB.x;
  float fl = smoothstep(0.62, 0.78, vnoise3(vec3(c.e.x * 220.0, fw * 18.0, floor(c.b)))) * uLvB.w;
  vec3 col = uLvK0 * (0.9 + 0.15 * vnoise3(p * 3.0));
  col = mix(col, uLvK1, max(band, fl * 0.7));
  col = mix(col, uLvK2, 0.6 * c.c);
  // (the suture a shade darker, where the next whorl laps over this one)
  col *= 1.0 - 0.45 * c.e.z;
  float apex = smoothstep(0.08, 0.02, c.e.y);
  col = mix(col, uLvK2, 0.7 * apex);
  s.color = col * (0.85 + 0.2 * crevice);
  s.rough = uLvC.x + 0.4 * apex + 0.15 * c.e.z;
#elif defined(LV_CRAB)
  // (the shell's colour, darker in the hollows between granules; the granules' and tubercles' tips pale; dark spots)
  vec3 col = uLvK0 * (0.9 + 0.2 * vnoise3(p * 2.5));
  col = mix(col, uLvK2, 0.5 * (1.0 - smoothstep(0.0, 0.4, c.a)) * (1.0 - c.b));
  col = mix(col, uLvK1, uLvB.z * smoothstep(0.55, 0.95, max(c.a, c.b)));
  col = mix(col, uLvK2 * 0.6, 0.6 * c.c);
  s.color = col * (0.85 + 0.25 * crevice);
  s.rough = uLvC.x - 0.15 * c.b;
#elif defined(LV_QUILL)
  // (bands along each quill: a pale root, a dark middle band, a pale band, a dark tip; each quill a shade apart; the
  // shadow between them dark)
  float sh = c.b + 0.06 * (c.id - 0.5);
  float dark = smoothstep(0.42, 0.46, sh) * (1.0 - smoothstep(0.6, 0.64, sh)) + smoothstep(0.76, 0.8, sh);
  vec3 col = mix(uLvK0, uLvK1, dark * uLvB.x) * (0.9 + 0.2 * c.id);
  s.color = mix(uLvK2, col * (0.8 + 0.3 * sqrt(max(0.0, 1.0 - c.c * c.c))), c.a);
  s.rough = mix(0.8, uLvC.x, c.a);
  vec2 d = uLvD.xy;
  s.dir = normalize(vec3(d, 0.0));
  s.aniso = 0.7 * c.a;
#endif
  return s;
}
`;
