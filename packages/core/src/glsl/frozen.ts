// Snow, ice and frost on the ground: fresh powder, packed snow, glacier ice, hoarfrost, permafrost, lake ice, icicles
// and hail. Worked out in the object's own coordinates (LIVING, GROUND, NOISE3 and the depth layer's DEPTH_PARS
// first), in the plane q = (x + 0.7 z, y - 0.45 z) turned to the direction, their relief drawn by the shared depth
// layer.
// Uniforms (living/material.ts, packed by frozen/params.ts): uLvA (features per unit, variation, -, -), uLvB (the
// kind's four fields), uLvC (roughness, translucency, sparkle, damp), uLvD (direction as cos, sin; glint exponent, -);
// colours uLvK0 (the body) to uLvK3.
// One define names the kind: FZ_POWDER, FZ_PACKED, FZ_GLACIER, FZ_HOARFROST, FZ_PERMAFROST, FZ_LAKE, FZ_ICICLES, FZ_HAIL.
//
// The kinds and where their looks come from:
//  - Fresh powder: soft pillows and drifts; stellar dendrites, the six-armed snow crystals with side branches at 60
//    degrees, lying whole on the surface (Libbrecht, "The physics of snow crystals", Rep. Prog. Phys. 2005; Nakaya,
//    "Snow Crystals", 1954), each a flat plate that mirrors a light when it lies just so; blue in the hollows, where
//    light has gone deep in the pack and its red been absorbed (Warren, "Optical properties of snow", Rev. Geophys.
//    1982); light scattered through, so the shading wraps.
//  - Packed snow: old snow compacted and sintered into rounded grains (Colbeck, "An overview of seasonal snow
//    metamorphism", Rev. Geophys. 1982), pressed by a tyre's tread into blocks in a band, polished to glaze in places,
//    grey slush in the tread.
//  - Glacier ice: firn turned to ice, blue in depth (water ice absorbs red: Warren, "Optical constants of ice from the
//    ultraviolet to the microwave", Applied Optics 1984); air bubbles trapped in it, white specks at differing depths,
//    seen along the refracted view so they shift under the face; internal fracture planes catching light; its face
//    melted into ablation cups with sharp rims, a few cryoconite holes with dark dust at their bottoms (Cook et al.,
//    "Cryoconite: the dark biological secret of the cryosphere", Prog. Phys. Geog. 2016).
//  - Hoarfrost: ice crystals grown from vapour on a cold surface on a clear night, needles and feathery plates
//    standing out from the ground, densest on edges (Libbrecht 2005, on hoar and on growth by vapour deposition);
//    each crystal a spine with barbs, white and glinting over the dark ground.
//  - Permafrost: frozen silt cut open, with segregated ice: lenses of clear ice lying across the face, joined by thin
//    veins into a net (reticulate cryostructure: French & Shur, "The principles of cryostratigraphy", Earth-Sci. Rev.
//    2010); small stones set in the silt; rime on it.
//  - Lake ice: black ice, grown clear downward from the surface so dark with the deep water under it (Petrenko &
//    Whitworth, "Physics of Ice", Oxford 1999); gas from the lake bed caught as it froze in flattened bubbles, in
//    stacks where a seep went on bubbling (Walter et al., "Methane bubbling from Siberian thaw lakes as a positive
//    feedback to climate warming", Nature 443, 2006); long thermal cracks in a net, white fracture planes going down
//    into the sheet; snow dust lying in drifts and in the cracks; skate scratches.
//  - Icicles: water running down an icicle freezes as a film, so it grows longer and thicker and tapers to a tip with
//    a drop hanging; ripples of about a centimetre round it (Chen & Morris, "On the origin and evolution of icicle
//    ripples", New J. Phys. 15, 2013); a milky core of bubbles down its middle; clear rim.
//  - Hail: stones grown in a storm's updraft in shells, opaque where droplets froze at once and trapped air (dry
//    growth), clear where they spread first (wet growth), so a white core in rings under a clear rim; large ones
//    lumpy (Pruppacher & Klett, "Microphysics of Clouds and Precipitation", 2nd ed., 1997, ch. 16); lying on dark
//    ground, melting wet.
// Written for this project from the sources cited; no third-party shader code.

import { LIVING } from './living';
import { GROUND } from './ground';

/** Lv lvAt(p, px): the kind's shapes, kept for the colour; lvHeight. */
export const FROZEN_HEIGHT = /* glsl */ `${LIVING}${GROUND}
#if defined(FZ_GLACIER) || defined(FZ_ICICLES)
// (ice one sees into: the colour light takes on through it and how much of it is seen through; the harness's clear
// option draws it, living/material.ts)
vec4 lvClear = vec4(0.0);
#endif
// A stellar dendrite at offset o from its centre (in its own size): 1 on its arms and branches, 0 off it.
float fzStar(vec2 o, float rot) {
  float r = length(o);
  if (r >= 1.0) return 0.0;
  float a = mod(atan(o.y, o.x) + rot, 1.0472) - 0.5236;
  float u = r * cos(a), w = abs(r * sin(a));
  float arm = 1.0 - smoothstep(0.05, 0.09, w);
  float br = (1.0 - smoothstep(0.1, 0.22, abs(fract((u - w * 0.577) * 5.0) - 0.5))) * step(w, 0.32 * (1.0 - u)) * step(0.2, u);
  return max(arm, br) * (1.0 - smoothstep(0.85, 1.0, r)) + (1.0 - smoothstep(0.08, 0.14, r));
}
Lv lvAt(vec3 p, float px) {
  if (vec4(p, px) == lvKey) return lvLast;
  lvKey = vec4(p, px);
  Lv c = lvNew();
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
  vec2 pl = lvPlane(p), q = lvTurn(pl) * k;
#if defined(FZ_POWDER)
  // (pillows and drifts; whole crystals lying on top, some broken; fine grains)
  float drift = 0.5 + uLvB.x * 2.0 * (dpLumps(p * k * 0.3, px * k * 0.3) - 0.5) + 0.7 * (dpLumps(p * k * 1.2 + 4.0, px * k * 1.2) - 0.5);
  vec2 o;
  float F = 4.5;
  vec4 cl = lvCell2(q * F, o);
  float sz = 0.3 + 0.3 * fract(cl.z * 5.3);
  float star = fzStar(o / sz, cl.z * 6.28) * step(1.0 - uLvB.y, fract(cl.z * 3.7)) * (1.0 - smoothstep(0.1, 0.35, qpx * F / sz * 0.25));
  vec4 g = dpCell4(p * k * 40.0);
  float grain = sqrt(dpSat(1.0 - g.x * 1.6)) * (1.0 - smoothstep(0.2, 0.6, qpx * 40.0));
  c.a = star; c.id = cl.z; c.e = vec3(drift, 0.0, 0.0);
  c.h = vec2(drift, 0.5 + 0.4 * (dpGrit(p * k * 10.0, qpx * 10.0) - 0.5) + 0.15 * (grain - 0.5) + 0.12 * star);
#elif defined(FZ_PACKED)
  // (sintered rounded grains; a tyre's tread pressed in a band across: chevron blocks; glazed patches)
  float base = dpLumps(p * k * 0.35, px * k * 0.35);
  float y0 = 0.15 * vnoise3(vec3(q.x * 0.1, 1.0, 1.0)), wy = abs(q.y - y0);
  float band = uLvB.x * (1.0 - smoothstep(1.0, 1.12, wy));
  float lug = (1.0 - smoothstep(0.3, 0.34, abs(fract(q.x * 2.2 + wy * 0.9) - 0.5))) * step(0.12, wy);
  float tread = band * (0.5 * lug - 0.5);
  float edge = uLvB.x * smoothstep(0.9, 1.1, wy) * smoothstep(1.4, 1.1, wy);
  float grain = dpGrit(p * k * 14.0, qpx * 14.0) - 0.5;
  float glaze = uLvB.y * smoothstep(0.55, 0.7, vnoise3(p * k * 0.6 + 3.0) + 0.25 * band * lug);
  c.a = band; c.b = lug; c.c = glaze; c.id = grain;
  c.h = vec2(0.5 + 0.5 * (base - 0.5) + 0.35 * tread + 0.15 * edge, 0.5 + (1.0 - glaze) * 0.2 * grain + 0.25 * (dpGrit(p * k * 4.0, qpx * 4.0) - 0.5));
#elif defined(FZ_GLACIER)
  // (ablation cups with sharp rims between; cryoconite holes; a few cracks open at the face)
  vec4 A = dpCellWarped(p, k * 2.5);
  float cup = gsq(dpSat(A.x / 0.75));
  // (a cryoconite hole at the bottom of a few cups)
  float hole = uLvB.z * smoothstep(0.2, 0.1, A.x) * step(0.85, A.z) * (1.0 - smoothstep(0.2, 0.6, qpx * 2.5));
  c.a = cup; c.b = hole; c.id = A.z;
  c.h = vec2(0.4 + 0.12 * uLvB.z * cup + 0.35 * (dpLumps(p * k * 0.4, px * k * 0.4) - 0.5), 0.5 + 0.1 * (vnoise3(p * k * 9.0) - 0.5) - 0.6 * hole);
#elif defined(FZ_HOARFROST)
  // (crystals in two layers over the ground, a fine one and one 3.2 times coarser, so they are of very mixed size;
  // each a spine with barbs, standing out from its root toward its tip. Frost grows thickest where vapour reaches
  // most readily, on protruding lumps and edges, and in clumps, leaving bare ground between (Libbrecht 2005: growth
  // is limited by diffusion of vapour, fastest at protrusions); so the crystals' number and size follow a clump
  // field from the ground's own lumps, and where it is low the ground is bare)
  float g0 = dpLumps(p * k * 0.2, px * k * 0.2);
  float cl = smoothstep(0.32, 0.68, 0.55 * g0 + 0.45 * vnoise3(p * k * 0.07 + 3.0));
  float H = 0.25 + 0.2 * (g0 - 0.5), on = 0.0, tt = 0.0;
  for (int L = 0; L < 2 * uDpOne; L++) {
    float fl = float(L), sL = L == 0 ? 2.0 : 0.62;
    vec2 ql = q * sL + fl * vec2(0.47, 0.29), b = floor(ql), f = ql - b;
    for (int j = 0; j < 9; j++) {
      vec2 g = vec2(float(j % 3) - 1.0, float(j / 3) - 1.0);
      float h0 = hash31(vec3(b + g, 5.1 + fl)), h1 = fract(h0 * 17.13), h2 = fract(h0 * 41.71);
      if (fract(h0 * 3.3) > uLvB.y * (0.08 + 1.1 * cl)) continue;
      vec2 o = ql - (b + g + 0.5 + 0.5 * (vec2(h1, h2) - 0.5));
      float a = 6.2832 * h0;
      vec2 dd = vec2(cos(a), sin(a));
      float Lc = min(1.6, (0.9 + 0.9 * uLvB.x) * (0.3 + 0.9 * h1 * h1) * (0.6 + 0.6 * cl)), t = dot(o, dd) / Lc + 0.5;
      if (t < 0.0 || t > 1.0) continue;
      float w = dot(o, vec2(-dd.y, dd.x)), W = 0.03 + 0.22 * smoothstep(0.0, 0.3, t) * (1.0 - t);
      if (abs(w) > W) continue;
      float pxl = qpx * sL;
      float barb = 1.0 - smoothstep(0.15, 0.32, abs(fract((t * Lc - abs(w) * 0.6) * 9.0) - 0.5));
      float m = max(1.0 - smoothstep(0.02, 0.04 + pxl, abs(w)), barb * (1.0 - smoothstep(0.2, 0.6, pxl * 9.0)));
      if (m < 0.5) continue;
      float ht = 0.35 + 0.18 * fl + 0.35 * t * (0.5 + h2) * (0.6 + 0.6 * cl);
      if (ht > H) { H = ht; on = m; tt = t; c.id = h0; }
    }
  }
  c.a = on; c.b = tt; c.e = vec3(cl, 0.0, 0.0);
  c.h = vec2(0.3 + 0.5 * (g0 - 0.5) + 0.25 * on, 0.5 + 0.5 * (H - 0.4) + 0.15 * (dpGrit(p * k * 4.0, qpx * 4.0) - 0.5));
#elif defined(FZ_PERMAFROST)
  // (lenses of ice lying across the face, thick and thin along their length; thin veins joining them in a net;
  // small stones set in the silt)
  float y = q.y * 1.4 + 0.6 * vnoise3(vec3(q * 0.35, 1.0));
  float th = uLvB.x * 0.22 * smoothstep(0.3, 0.75, vnoise3(vec3(q.x * 0.5, floor(y), 2.0)));
  float lens = 1.0 - smoothstep(th, th + 0.03 + qpx, abs(fract(y) - 0.5));
  vec4 N = dpCellWarped(p, k * 1.3);
  float vein = (1.0 - smoothstep(0.0, 0.015 + 2.0 * qpx, N.y - N.x)) * uLvB.x * step(0.55, fract((N.z + N.w) * 5.3));
  vec2 o;
  vec4 S = lvCell2(q * 3.0, o);
  float sr = 0.14 + 0.18 * fract(S.z * 7.1);
  float stone = step(fract(S.z * 3.9), uLvB.y) * sqrt(dpSat(1.0 - dot(o, o) / (sr * sr)));
  float ice = max(lens, vein) * (1.0 - step(1e-3, stone));
  float soil = dpLumps(p * k * 0.8, px * k * 0.8);
  c.a = ice; c.b = step(1e-3, stone); c.id = S.z; c.e = vec3(soil, lens, 0.0);
  c.h = vec2(0.45 + 0.45 * (soil - 0.5) * (1.0 - ice) + 0.04 * ice + 0.12 * stone,
             0.5 + (1.0 - ice) * 0.45 * (dpGrit(p * k * 8.0, qpx * 8.0) - 0.5));
#elif defined(FZ_LAKE)
  // (black ice, nearly flat: a net of long cracks, only some walls of it open; snow dust in
  // drifts down the wind and caught in the cracks; skate scratches in long arcs)
  vec4 Cr = dpCellWarped(vec3(pl, 3.0), k * 1.1);
  float crack = uLvB.y * (1.0 - smoothstep(0.0, 0.01 + qpx, Cr.y - Cr.x)) * step(0.35, fract((Cr.z + Cr.w) * 3.7));
  float drift = smoothstep(1.1, 1.25, vnoise3(vec3(pl.x * 2.0, pl.y * 14.0, 4.0)) + 0.35 * vnoise3(vec3(pl * 12.0, 5.0)) + 0.3 * (vnoise3(vec3(pl * 1.5, 6.0)) - 0.5) + 0.3 * uLvB.z) * step(1e-3, uLvB.z);
  vec2 o;
  vec4 Sk = lvCell2(q * 0.35 + 2.0, o);
  float sa = Sk.z * 6.2832, R = 2.0 + 3.0 * fract(Sk.z * 7.0);
  vec2 nr = vec2(cos(sa), sin(sa));
  float sd = abs(length(-o - nr * R) - R), al = abs(dot(o, vec2(-nr.y, nr.x)));
  float skate = uLvB.w * step(fract(Sk.z * 3.0), 0.6) * (1.0 - smoothstep(0.0, 0.012 + qpx * 0.35, min(abs(sd - 0.02), abs(sd + 0.02)))) * (1.0 - smoothstep(0.5, 0.9, al));
  c.a = crack; c.b = drift; c.c = skate; c.id = Cr.z;
  c.h = vec2(0.5 + 0.04 * (dpLumps(p * k * 0.3, px * k * 0.3) - 0.5) + 0.1 * drift,
             0.5 - 0.3 * crack * (1.0 - drift) - 0.15 * skate + 0.25 * drift * (vnoise3(p * k * 8.0) - 0.3));
#elif defined(FZ_ICICLES)
  // (y up: icicles hanging from a ledge at the top, each its own thickness and length, tapering to a tip with a drop;
  // thin ones between; ripples round them; the ledge sheeted in ice; dark rock behind)
  float top = 0.95 * k - q.y;
  float H = 0.18 + 0.1 * (dpLumps(p * 2.0, px * 2.0) - 0.5), id = 0.0, ax = 1.0, drip = 0.0, tip = 0.0, sx = 0.0;
  for (int L = 0; L < 2; L++) {
    float fl = float(L), off = 0.5 * fl, th = 1.0 - 0.55 * fl;
    for (int i = -1; i <= 1; i++) {
      float col = floor(q.x - off) + float(i);
      float h = hash31(vec3(col, 3.0 + fl, 1.0)), h2 = fract(h * 13.7), h3 = fract(h * 7.3);
      float xc = col + off + 0.5 + 0.35 * (h2 - 0.5);
      float len = (2.5 + 9.0 * h3) * (0.4 + 0.8 * uLvB.x) * th;
      float tt = top / len;
      if (tt < 0.0 || tt > 1.08) continue;
      float r0 = (0.2 + 0.22 * h) * th;
      float r = r0 * pow(dpSat(1.0 - tt), 0.65) * (1.0 + 0.12 * uLvB.y * sin(top * 18.0 + h * 6.0) * smoothstep(0.0, 0.2, tt));
      float dx = abs(q.x - xc);
      // (the drop at the tip)
      float dd = length(vec2(dx, (tt - 1.02) * len)) / (0.07 * th);
      float dr = uLvB.z * step(0.35, h2) * dpSat(1.0 - dd * dd);
      float prof = r > 1e-3 ? sqrt(dpSat(1.0 - lsq(dx / r))) : 0.0;
      float ht = max(step(dx, r) * (0.3 + 0.55 * prof * min(r0 / 0.4, 1.0)), step(1e-4, dr) * (0.3 + 0.25 * sqrt(dr)));
      if (ht > H) { H = ht; id = h; ax = r > 1e-3 ? dx / r : 1.0; drip = dr; tip = tt; sx = q.x - xc; }
    }
  }
  float ledge = smoothstep(0.35, 0.15, top + 0.15 * vnoise3(vec3(q * 1.5, 2.0)));
  H = mix(H, 0.62 + 0.06 * vnoise3(vec3(q.x * 3.0, q.y, 1.0)), ledge);
  float ice = max(step(0.29, H - 0.01), ledge);
  c.a = ice; c.b = ax; c.c = drip; c.id = id; c.e = vec3(tip, ledge, sx);
  c.h = vec2(H, 0.5 + 0.12 * ice * (vnoise3(vec3(q.x * 4.0, q.y * 14.0, 3.0)) - 0.5) + (1.0 - ice) * 0.4 * (dpGrit(p * k * 4.0, qpx * 4.0) - 0.5));
#elif defined(FZ_HAIL)
  // (stones at two sizes lying on the ground, many small and a few large, the large ones lumpy; each settled into the
  // ground to its own depth, so what shows is a cap meeting the ground at a slant, and melting: a meniscus of
  // meltwater joins it to the ground (lvSmax) and the ground round it is wet. c.b the stone's own radius place,
  // 0 middle to 1 rim; c.e.y how wet the ground is from the stones round it)
  float G = 0.2 + 0.25 * (dpLumps(p * k * 0.25, px * k * 0.25) - 0.5);
  float H = -1.0, id = 0.0, rr = 1.0, wet = 0.0;
  for (int L = 0; L < 2; L++) {
    float fl = float(L), sL = fl == 0.0 ? 1.0 : 2.2;
    vec2 o;
    vec4 S = lvCell2(q * sL + fl * 7.3, o);
    float there = step(fract(S.z * 3.7), uLvB.x * (0.75 + 0.25 * fl) * smoothstep(0.2, 0.5, vnoise3(vec3(q * 0.2, 4.0)) + 0.35));
    float R = (0.17 + 0.32 * fract(S.z * 5.3) * fract(S.z * 2.9) * (0.4 + 1.2 * uLvB.y)) * there;
    float lp = 1.0 + (0.18 - 0.1 * fl) * (vnoise3(vec3(normalize(o + 1e-4) * 2.0, S.z * 9.0)) - 0.5);
    float d = length(o) / max(R * lp, 1e-3);
    float ef = smoothstep(0.0, 0.15, S.y - S.x) * there;
    float sk = 0.05 + 0.3 * fract(S.z * 8.9), r0 = sqrt(1.0 - sk * sk);
    wet = max(wet, ef * smoothstep(r0 + 0.6 + 0.4 * uLvB.w, r0, d));
    if (d >= 1.0) continue;
    float ht = G + (1.0 - 0.25 * fl) * (sqrt(1.0 - d * d) - sk) * R / 0.44 * 0.9 + 0.05 * (1.0 - fl);
    if (ht > H) { H = ht; id = S.z; rr = d / r0; }
  }
  float on = smoothstep(G, G + 0.05, H);
  float sur = lvSmax(G + 0.015 * uLvB.w * wet, H, 0.04 + 0.04 * uLvB.w);
  c.a = on; c.b = rr; c.id = id; c.e = vec3(0.0, wet, 0.0);
  c.h = vec2(0.5 + 0.06 * (dpLumps(p * k * 0.3, px * k * 0.3) - 0.5), 0.5 + 0.7 * (sur - 0.3) + (on < 1.0 ? (1.0 - on) * (1.0 - 0.6 * wet) * 0.3 * (dpGrit(p * k * 5.0, qpx * 5.0) - 0.5) : 0.0));
#endif
  lvLast = c;
  return c;
}
vec2 lvHeight(vec3 p, float px) { return lvAt(p, px).h; }
`;

/** Solid lvColour(p, px, crevice, n, v): the colour, roughness and metal at p, and the glint. */
export const FROZEN_COLOUR = /* glsl */ `
Solid lvColour(vec3 p, float px, float crevice, vec3 n, vec3 v) {
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
  Lv c = lvAt(p, px);
  Solid s = solidInit(uLvK0, uLvC.x);
  vec2 q = lvTurn(lvPlane(p)) * k;
#if defined(FZ_POWDER)
  // (white, blue where light has gone deep: the hollows and the drifts' low parts; the crystals glint)
  float deep = saturate(1.6 * (crevice - 0.5) + 1.4 * saturate(0.42 - c.e.x));
  s.color = mix(mix(uLvK0, uLvK1, deep), vec3(1.0), 0.6 * c.a);
  grGlint(p, n, k * 30.0, 0.4, px);
  lvGlint = max(lvGlint, c.a * step(0.6, fract(c.id * 9.7)) * uLvC.z);
  lvGn = c.a > 0.5 && fract(c.id * 9.7) > 0.6 ? normalize(n + 0.5 * (fract(c.id * vec3(17.1, 31.7, 47.3)) - 0.5)) : lvGn;
#elif defined(FZ_PACKED)
  // (packed snow, off-white; glaze greyer-blue and smooth; grey slush and grit pressed into the tread)
  vec3 col = uLvK0 * (0.94 + 0.08 * vnoise3(p * k * 3.0));
  col = mix(col, uLvK1, 0.6 * c.c);
  float slush = c.a * (1.0 - c.b) * smoothstep(0.4, 0.7, vnoise3(p * k * 2.0)) * 0.6;
  col = mix(col, uLvK2, slush);
  s.color = col * (1.0 - 0.15 * crevice);
  s.rough = mix(uLvC.x, 0.08, c.c);
  grGlint(p, n, k * 18.0, 0.35, px);
#elif defined(FZ_GLACIER)
  // (clear glacier ice is a deep, dark blue one sees down into: water ice absorbs red over a path of metres (Warren
  // 1984), so the clear ice is drawn as a body seen into, the room through it tinted by that absorption (the harness's
  // clear option), with little lit colour of its own. Where bubbles crowd it is white: the foliation, layers of bubbly
  // ice drawn out into lenses along the flow (Cuffey & Paterson, "The Physics of Glaciers", 4th ed. 2010, ch. 10),
  // which scatter, so are lit and opaque, bluer at their edges where the clear ice thins over them. Bubbles and
  // bubble trails at three depths along the refracted view (Snell, index 1.31), drawn out along the flow, smaller,
  // dimmer and bluer the deeper they lie, so they part and slide as the view moves; fracture planes leaning down into
  // the ice, crossed between two depths where the cell nearest the ray changes (as the lake's cracks); a wet, glossy
  // face (the clear coat); dark dust in the cryoconite holes)
  vec3 rv = refract(-v, n, 0.76);
  float dn = max(-dot(rv, n), 0.3);
  float fol = smoothstep(0.6, 0.74, vnoise3(vec3(q.x * 0.5, q.y * 5.0 + 2.5 * vnoise3(vec3(q * 0.3, 7.0)), 5.0))) * (0.4 + 0.6 * vnoise3(vec3(q * 1.3, 2.0)));
  // (the clear ice: dark blue, a shade apart in broad patches; a paler cyan near the face where the cups thin it)
  vec3 blue = uLvK0 * vec3(0.55, 0.85, 1.05);
  float thick = vnoise3(vec3(q * 0.3, 8.0));
  vec3 col = blue * (0.14 + 0.2 * vnoise3(vec3(q.x * 0.4, q.y * 2.0, 3.0)) + 0.2 * c.a + 0.15 * (1.0 - thick));
  float bub = 0.0, bd = 0.0;
  for (int L = 0; L < 2; L++) {
    float fl = float(L), dz = 0.02 + 0.1 * fl;
    vec3 bp = p + rv * dz / dn;
    vec2 bo;
    vec4 B = lvCell2(lvTurn(lvPlane(bp)) * k * vec2(9.0, 30.0) * (1.0 + 0.3 * fl) + fl * 9.0, bo);
    float r = 0.05 + 0.1 * fract(B.z * 7.3), e = length(bo * vec2(0.55, 1.0));
    // (a bubble is bright at its rim, where light inside the ice meets the air at a grazing angle and is reflected,
    // and clearer at its middle)
    float on = step(0.9 - 0.4 * fol, fract(B.z * 3.1)) * (1.0 - smoothstep(r, r + 0.06 + qpx * 30.0, e)) * (0.4 + 0.6 * smoothstep(r * 0.3, r, e));
    on *= uLvB.x * (1.0 - 0.3 * fl) * (1.0 - smoothstep(0.3, 0.8, qpx * 30.0 * (1.0 + 0.3 * fl)));
    if (on > bub) { bub = on; bd = fl; }
  }
  vec4 F0 = dpCellWarped(p + rv * 0.03 / dn + vec3(0.0, 0.0, 4.0), k * 0.6);
  vec4 F2 = dpCellWarped(p + rv * 0.22 / dn + vec3(0.0, 0.0, 4.0), k * 0.6);
  float frac = uLvB.y * step(1e-4, abs(F0.z - F2.z)) * step(0.5, fract((F0.z + F2.z) * 3.7)) * (0.35 + 0.4 * smoothstep(0.0, 0.3, F2.y - F2.x));
  frac = max(frac, uLvB.y * (1.0 - smoothstep(0.0, 0.012 + qpx, F0.y - F0.x)) * step(0.5, fract((F0.z + F0.w) * 3.7)));
  vec3 white = mix(blue * 1.6, uLvK1, 0.55 + 0.35 * fol);
  col = mix(col, white, fol);
  col = mix(col, mix(blue * 1.8, vec3(0.9, 0.95, 1.0), 0.65 - 0.25 * bd), saturate(bub * 0.75));
  col = mix(col, vec3(0.75, 0.88, 1.0), saturate(frac * 0.45));
  col = mix(col, uLvK2, c.b);
  s.color = col;
  s.rough = uLvC.x + 0.2 * fol;
  // (what is seen through: clear ice only, bluer the longer the path)
  lvClear = vec4(vec3(0.04, 0.22, 0.5) * (0.7 + 0.6 * (1.0 - thick)), min(0.9, uLvC.y * 1.3) * (1.0 - 0.85 * fol) * (1.0 - 0.6 * saturate(bub + frac)) * (1.0 - c.b));
  grGlint(p, n, k * 12.0, 0.25, px);
#elif defined(FZ_HOARFROST)
  // (the dark ground below; the crystals white, blue-grey in their shade, glinting)
  vec3 gr = uLvK1 * (0.75 + 0.5 * vnoise3(p * k * 0.8));
  vec3 fr = mix(uLvK0, uLvK2, 0.4 * (1.0 - c.b) + 0.3 * crevice);
  // (a fine rime of crystals too small to draw, a speckle where the clumps are thick, a grey bloom from afar)
  float dust = uLvB.y * smoothstep(0.15, 0.8, c.e.x) * mix(0.35, smoothstep(0.3, 0.1, length(fract(q * 16.0) - 0.2 - 0.6 * vec2(hash21(floor(q * 16.0)), hash21(floor(q * 16.0) + 7.7)))), 1.0 - smoothstep(0.2, 0.6, qpx * 16.0));
  // (each crystal a shade of its own, bluer and clearer toward its tip)
  fr *= 0.82 + 0.3 * fract(c.id * 7.3);
  fr = mix(fr, uLvK2 * 0.9, 0.35 * c.b * c.b);
  float cover = max(c.a, 0.6 * dust);
  s.color = mix(gr, fr, cover);
  s.rough = mix(0.8, uLvC.x, cover);
  grGlint(p, n, k * 14.0, 0.5, px);
  lvGlint *= cover;
#elif defined(FZ_PERMAFROST)
  // (dark silt, a shade apart in layers; the ice clear and bluish-grey, glossy; the stones; rime on the silt)
  vec3 soil = uLvK0 * (0.92 + 0.16 * c.e.x) * (0.85 + 0.3 * vnoise3(vec3(q.x * 0.3, q.y * 3.0, 1.0)));
  // (the ice: clear, so dark with the silt behind it, streaked with white bubble trains along the lens)
  vec3 ice = mix(uLvK1 * 0.35, uLvK1 * 0.9, smoothstep(0.35, 0.85, vnoise3(vec3(q.x * 0.6, q.y * 12.0, 4.0)))) * (0.8 + 0.4 * vnoise3(p * k * 6.0));
  vec3 st = uLvK2 * (0.75 + 0.5 * fract(c.id * 7.3));
  vec3 col = mix(soil, st, c.b);
  // (rime: fine white specks on the silt, thicker on its proud lumps)
  vec2 ro;
  vec4 rc = lvCell2(q * 30.0, ro);
  float rime = uLvB.z * smoothstep(0.3, 0.12, length(ro)) * step(0.55 - 0.3 * (c.e.x - 0.5), fract(rc.z * 5.7)) * (1.0 - smoothstep(0.2, 0.6, qpx * 30.0)) * (1.0 - c.a);
  col = mix(col, vec3(0.9, 0.92, 0.95), rime * 0.85);
  s.color = mix(col, ice, c.a);
  s.rough = mix(uLvC.x, 0.12, c.a);
  grGlint(p, n, k * 20.0, 0.3, px);
  lvGlint *= max(c.a, rime);
#elif defined(FZ_LAKE)
  // (dark ice, deep and clear, looked into along the refracted view (Snell, index 1.31): bubbles caught at two
  // depths, flattened discs, smaller and dimmer and bluer the deeper they lie, gathered in stacks over the seeps; the
  // cracks white planes leaning down into the sheet, read at two depths, so a crack is a bright band that fades as
  // it goes down and slides against its surface line as the slab turns (parallax); the snow only on top)
  vec3 rv = refract(-v, n, 0.76);
  float dn = max(-dot(rv, n), 0.3);
  vec3 col = uLvK0 * (0.75 + 0.4 * vnoise3(vec3(q * 0.3, 2.0)));
  float bub = 0.0, plane = 0.0;
  float seep = smoothstep(0.42, 0.68, vnoise3(vec3(q * 0.9, 3.0)));
  for (int L = 0; L < 2; L++) {
    float fl = float(L), dz = 0.03 + 0.12 * fl;
    vec3 bp = p + rv * dz / dn;
    vec2 bo;
    vec4 B = lvCell2(lvPlane(bp) * k * (7.0 - 1.5 * fl) + fl * 17.0, bo);
    float r = 0.05 + 0.25 * pow2(fract(B.z * 7.3)), w = 0.04 + 0.6 * px * k * (7.0 - 1.5 * fl);
    float ring = 1.0 - smoothstep(0.0, w, abs(B.x - r));
    bub = max(bub, uLvB.x * 1.3 * step(0.9 - 0.55 * seep, fract(B.z * 3.1)) * (0.35 * (1.0 - smoothstep(r, r + w, B.x)) + 0.65 * ring) * (1.0 - 0.3 * fl) * (0.15 + 0.85 * seep));
  }
  // (a crack is crossed between two depths where the cell nearest the ray changes, so a plane is a continuous band,
  // fading with depth by how far into the band the deep end lies; and its line at the surface)
  // (the surface's own crack lookup, kept by dpCellWarped from the relief, so it costs nothing)
  vec4 C0 = dpCellWarped(vec3(lvTurn(lvPlane(p)), 3.0), k * 1.1);
  vec4 C2 = dpCellWarped(vec3(lvPlane(p + rv * 0.15 / dn) + vec2(0.8, 0.6) * 0.1, 3.0), k * 1.1);
  plane = step(1e-4, abs(C0.z - C2.z)) * step(0.35, fract((C0.z + C2.z) * 3.7)) * (0.45 + 0.4 * smoothstep(0.0, 0.25, C2.y - C2.x));
  plane = max(plane, (1.0 - smoothstep(0.0, 0.05 + 1.5 * px * k, C0.y - C0.x)) * step(0.35, fract((C0.z + C0.w) * 3.7)));
  plane *= uLvB.y;
  col = mix(col, uLvK3, 0.4 * smoothstep(0.4, 0.8, vnoise3(vec3(q * 0.15, 6.0))));
  col = mix(col, vec3(0.9, 0.95, 1.0), saturate(bub * 0.8));
  col = mix(col, vec3(0.75, 0.85, 0.95), saturate(plane * 0.45));
  col = mix(col, uLvK2, 0.8 * c.a);
  float grain = smoothstep(0.3, 0.7, vnoise3(p * k * 40.0));
  col = mix(col, uLvK1, max(c.b * (0.55 + 0.45 * grain), 0.9 * c.c));
  s.color = col;
  s.rough = mix(uLvC.x, 0.8, max(c.b, 0.5 * c.c));
  grGlint(p, n, k * 20.0, 0.3, px);
  lvGlint *= c.b;
#elif defined(FZ_ICICLES)
  // (clear ice, the dark rock seen through it: an icicle is a rough cylinder of ice, a lens across its width, so the
  // rock behind it is seen turned left for right and drawn in (the ray refracted through a cylinder: Hecht, "Optics",
  // 2002, ch. 5 on thick lenses), dimmed and a little blue; bright at its two edges, where the view meets its surface at
  // a grazing angle and is reflected (Fresnel), the ribs catching light across it; a milky core of bubbles down its
  // middle, in streaks and beads where they froze in (Chen & Morris 2013), fading toward the tip; the drops clearest;
  // frost on the rock)
  vec3 rock = uLvK1 * (0.6 + 0.7 * vnoise3(vec3(q * 0.35, 1.7)));
  rock = mix(rock, vec3(0.85, 0.9, 0.95), 0.2 * smoothstep(0.6, 0.75, dpLumps(p * k * 3.0, px * k * 3.0)) * smoothstep(0.3, 0.1, c.b) * (1.0 - c.a));
  // (the rock seen through is lit by the light the rock gets, not by the light on the icicle's curved face, which the
  // shader will apply; so it is darkened here by about what that face's light adds)
  vec3 behind = uLvK1 * (0.5 + 0.9 * vnoise3(vec3((q + vec2(-2.2 * c.e.z, 0.15)) * 0.35, 1.7))) * vec3(0.3, 0.4, 0.5);
  // (a drop's rim is its own: bright at its edge, clear in its middle)
  float rim = c.c > 0.0 ? smoothstep(0.5, 0.0, c.c) : smoothstep(0.78, 0.98, c.b);
  vec3 ice = mix(behind, uLvK0 * 0.9, 0.06 + 0.7 * rim * rim);
  float beads = smoothstep(0.35, 0.75, vnoise3(vec3(q.x * 9.0, q.y * 26.0, 4.0)));
  float core = uLvB.w * (1.0 - smoothstep(0.08, 0.38 + 0.12 * beads, c.b)) * (0.45 + 0.55 * beads) * (1.0 - c.e.y) * (1.0 - smoothstep(0.55, 0.95, c.e.x));
  ice = mix(ice, uLvK2, core * 0.85);
  // (the ledge: a sheet of clear ice on the rock, the rock dark through it, glossy)
  ice = mix(ice, mix(rock * vec3(0.7, 0.85, 1.0), uLvK0, 0.25), c.e.y);
  s.color = mix(rock, ice, c.a);
  s.rough = mix(0.85, uLvC.x, c.a);
  // (what the clear path adds is the room through the ice; here what lies behind is the dark rock, so it adds little)
  lvClear = vec4(vec3(0.22, 0.28, 0.34), c.a * uLvC.y * (0.9 + 0.1 * c.c) * (1.0 - core) * (1.0 - 0.5 * rim));
  grGlint(p, n, k * 6.0, 0.4, px);
  lvGlint *= c.a;
#elif defined(FZ_HAIL)
  // (dark ground; each stone milky, in shells: a white core where it grew dry and trapped air, then rings of clear and
  // milky ice from wet and dry growth (Pruppacher & Klett 1997, ch. 16), each ring's clear part showing the dark wet
  // ground under the stone, a clear rim; wet and glossy all over as it melts)
  vec3 gr = uLvK1 * (0.7 + 0.6 * vnoise3(p * k * 1.3)) * (0.85 + 0.3 * vnoise3(p * k * 6.0));
  float wob = vnoise3(p * k * 8.0) - 0.5;
  float core = c.a > 0.0 ? 1.0 - smoothstep(0.08, 0.5, c.b + 0.3 * wob) : 0.0;
  float ring = abs(fract(c.b * (2.0 + 3.0 * uLvB.z) + 0.15 * wob + fract(c.id * 7.0)) - 0.5) * 2.0;
  float milky = (0.5 + 0.35 * uLvB.z * (smoothstep(0.2, 0.8, ring) - 0.5)) * (1.0 - smoothstep(0.55, 0.9, c.b + 0.15 * wob));
  // (the ground under the stone, wet and dark; its own pattern, not looked up again where the stone bends it, which
  // cost more than the line allows)
  vec3 under = grWet(gr, 1.0) * 0.5;
  vec3 st = under * vec3(0.8, 0.9, 1.0) + uLvK0 * 0.05;
  st = mix(st, mix(uLvK0, uLvK2, 0.5) * (0.85 + 0.15 * fract(c.id * 5.3)), milky);
  st = mix(st, uLvK2 * (0.9 + 0.1 * fract(c.id * 5.3)), core * 0.85);
  s.color = mix(gr, st, c.a);
  s.rough = mix(0.8, uLvC.x * (1.0 - 0.7 * uLvB.w), c.a);
  grGlint(p, n, k * 8.0, 0.35, px);
  lvGlint *= c.a;
  float mw = c.a < 1.0 ? (1.0 - c.a) * max(c.e.y * (0.5 + 0.5 * uLvB.w), uLvB.w * 0.6 * smoothstep(0.4, 0.7, vnoise3(p * 1.4 + 2.0))) : 0.0;
  s.color = mix(s.color, grWet(s.color, 1.0) * 0.7, mw);
  s.rough = mix(s.rough, 0.2, (1.0 - c.a) * c.e.y * uLvB.w);
  s.color *= 1.0 - 0.5 * lvContact(p, n, 0.03);
#endif
  float damp = uLvC.w;
  s.color = grWet(s.color, damp);
  return s;
}
`;
