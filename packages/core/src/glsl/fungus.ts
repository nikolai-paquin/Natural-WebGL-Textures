// Fungi and soft plant matter: a mushroom's gills seen from below, a fly agaric's cap, a bracket fungus's fans, a leaf
// skeleton and beach-cast kelp. Worked out in the object's own coordinates (LIVING, NOISE3 and the depth layer's
// DEPTH_PARS first), in the plane q = (x + 0.7 z, y - 0.45 z) turned to the direction, or in the mesh's UVs (the leaf
// skeleton on the leaf, the gills and the cap on the mushroom); their relief drawn by the shared depth layer.
// Uniforms (living/material.ts, packed by fungus/params.ts): uLvA (features per unit, variation, -, -), uLvB (the
// kind's four fields), uLvC (roughness, translucency, -, -), uLvD (direction as cos, sin; -, -); colours uLvK0 (the
// body) to uLvK3.
// One define names the kind: FG_GILLS, FG_CAP, FG_BRACKET, FG_SKELETON, FG_KELP.
//
// Where the looks come from:
//  - Gills (lamellae): thin blades hanging radially from the cap's underside to the stem, with shorter ones
//    (lamellulae) starting part way out to fill the widening gaps, so their number doubles and doubles again toward
//    the margin; some fork; seen from below their edges catch the light and the gaps between are deep and dark
//    (Largent, "How to Identify Mushrooms to Genus I: Macroscopic Features", 1986, on gill attachment, spacing and
//    lamellulae). Drawn in polar coordinates round the stem, the angle bent a little with the radius so they wave.
//  - Fly agaric cap (Amanita muscaria): a red-orange cap, paler toward the margin, its skin slightly viscid when
//    damp, carrying the white warts left by the torn universal veil, of every size and broken, thicker in the middle,
//    with fine radial fibrils in the skin (Tulloss & Yang, "Amanita studies", on the volval remnants).
//  - Bracket fungus (Trametes versicolor, turkey tail): thin leathery fans growing in tiers, each zoned in concentric
//    bands of brown, tan, blue-grey and cream, velvety with fine hairs (so three's sheen lobe), the margin pale and
//    wavy (Ryvarden & Gilbertson, "European Polypores", 1993).
//  - Leaf skeleton: after the soft tissue of a leaf rots, the lignified veins remain: a midrib, secondary veins
//    curving to the margin, and the finer net of tertiary veins closing round small areoles (Ellis et al., "Manual of
//    Leaf Architecture", 2009, for the orders of venation). The areoles are Worley cells (Worley 1996) warped and of
//    differing sizes, and their walls are the veins; everything else is cut away, so light shows through.
//  - Kelp: brown algae (Laminaria, Fucus) washed up: wide olive-brown blades with ruffled, frilled edges, a slimy
//    glossy film (a strong clear coat), translucent where thin, with gas-filled bladders (pneumatocysts) on some
//    (Lobban & Harrison, "Seaweed Ecology and Physiology", 1994), lying in layers on wet sand.
// Written for this project from the sources cited; no third-party shader code.

import { LIVING } from './living';

/** Lv lvAt(p, px): the kind's shapes, kept for the colour; lvHeight; lvCut for the skeleton. */
export const FUNGUS_HEIGHT = /* glsl */ `${LIVING}
float fgLine(float d, float w, float f) { return (1.0 - smoothstep(w, w + f + 1e-5, abs(d))) * min(1.0, w / max(f * 0.5, 1e-5)); }
#ifdef FG_SKELETON
// (the blade's half width along it, as the leaf shape makes it)
float fgLeafW(float t) { return 0.55 * pow(sin(3.1416 * pow(clamp(t, 0.0, 1.0), 0.7)), 0.8); }
#endif
#if defined(FG_GILLS) || defined(FG_CAP)
// (gills round a stem, at d from its middle: whole gills from the stem, then halves and then quarters starting further
// out as the gaps widen, each blade a sharp ridge of thickness tw, waving a little; the blade, how far they have faded
// to a tone at this pixel size, the angle round, the radius)
vec4 fgGills(vec2 d, float k, float px, float tw) {
  float r = length(d), th = atan(d.y, d.x) + 0.12 * (vnoise3(vec3(r * 3.0, 1.0, 2.0)) - 0.5) + 0.03 * (vnoise3(vec3(r * 12.0, 3.0, 2.0)) - 0.5);
  float N = floor(k * 10.0), g = th / 6.2832 * N;
  float o1 = smoothstep(0.32, 0.36, r + 0.06 * (hash31(vec3(floor(g * 2.0), 1.0, 1.0)) - 0.5));
  float o2 = smoothstep(0.55, 0.6, r + 0.1 * (hash31(vec3(floor(g * 4.0), 2.0, 1.0)) - 0.5));
  float bladeA = 1.0 - smoothstep(tw, tw * 2.5 + px, abs(fract(g) - 0.5) * 6.2832 * r / N);
  float bladeB = (1.0 - smoothstep(tw, tw * 2.5 + px, abs(fract(g * 2.0 + 0.5) - 0.5) * 6.2832 * r / (2.0 * N))) * o1 * (1.0 - bladeA);
  float bladeC = (1.0 - smoothstep(tw * 0.8, tw * 2.2 + px, abs(fract(g * 4.0 + 0.5) - 0.5) * 6.2832 * r / (4.0 * N))) * o2 * (1.0 - bladeA) * (1.0 - bladeB);
  float fade = smoothstep(0.2, 0.7, px / max(6.2832 * r / (N * (1.0 + o1 + 2.0 * o2)), 1e-4));
  return vec4(mix(max(bladeA, max(bladeB * 0.92, bladeC * 0.8)), 0.45, fade), fade, th, r);
}
#endif
Lv lvAt(vec3 p, float px) {
  if (vec4(p, px) == lvKey) return lvLast;
  lvKey = vec4(p, px);
  Lv c = lvNew();
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
  vec2 pl = lvTurn(lvPlane(p));
  float lump = dpLumps(p, px) - 0.5;
#if defined(FG_GILLS) || defined(FG_CAP)
  // (on the mushroom's UVs (shapes/index.ts): the cap's top a polar chart round (0, 0) by the distance over it from
  // its middle, the underside one round (5, 0) by the distance from the stem, the stem unrolled from u 8; part 0, 1, 2)
  float part = p.x > 7.0 ? 2.0 : p.x > 3.0 ? 1.0 : 0.0, under = part == 1.0 ? 1.0 : 0.0;
#endif
#if defined(FG_GILLS)
  // (the gills on the underside, polar round the stem; the cap's top and the stem smooth and white (c.b))
  vec4 G = fgGills(p.xy - vec2(5.0, 0.0), k, px, 0.0035 + 0.003 * uLvB.x);
  float blade = G.x * under, isStem = 1.0 - under, th = G.z, r = G.w;
  float edge = blade * (0.5 + 0.5 * vnoise3(vec3(th * 30.0, r * 40.0, 1.0)));
  c.a = blade; c.b = isStem; c.c = r; c.id = edge; c.e = vec3(th, G.y * under, 0.0);
  c.h = vec2(mix(0.2 + 0.6 * blade, 0.5 + 0.03 * vnoise3(vec3(pl * 30.0, 1.0)), isStem) + 0.06 * lump,
             0.5 + 0.2 * (vnoise3(vec3(th * 4.0, r * 60.0, 1.0)) - 0.5) * blade + 0.08 * isStem * (vnoise3(vec3(pl.x * 60.0, pl.y * 8.0, 4.0)) - 0.5));
#elif defined(FG_CAP)
  // (the cap's top: warts, two sizes of jittered cells, each a broken low dome, denser and larger toward the middle;
  // fine radial fibrils in the skin. Under it white gills round the stem; the stem white, finely streaked along it)
  float onTop = part == 0.0 ? 1.0 : 0.0;
  float top = onTop * (1.0 - smoothstep(0.0, 1.35, length(p.xy)));
  // (the cells cut through their middles: the chart is the plane z = 0, a cell's centres lie at z 0.25 to 0.75)
  vec4 W = dpCell4(p * k + vec3(0.3 * vnoise3(p * 3.0), 0.3 * vnoise3(p * 3.0 + 4.0), 0.5));
  float rad = (0.2 + 0.18 * fract(W.z * 7.0)) * (0.5 + 0.7 * top);
  float on = onTop * step(fract(W.z * 3.3), uLvB.x * (0.4 + 0.8 * top));
  float wart = on * (1.0 - smoothstep(rad * 0.75, rad, W.x + 0.08 * (vnoise3(p * k * 6.0) - 0.5)));
  vec4 W2 = dpCell4(p * k * 2.6 + vec3(11.0, 11.0, 11.5));
  float wart2 = onTop * step(fract(W2.z * 5.1), uLvB.x * 0.6 * top) * (1.0 - smoothstep(0.15, 0.24, W2.x));
  float wt = max(wart, 0.8 * wart2);
  float fibril = onTop > 0.5 ? vnoise3(vec3(atan(p.y, p.x) * 60.0, length(p.xy) * 3.0, 1.0)) : vnoise3(vec3(p.x * 40.0, p.y * 3.0, 2.0));
  fibril = mix(0.5, fibril, 1.0 - smoothstep(0.3, 0.8, px * 60.0));
  vec4 G = fgGills(p.xy - vec2(5.0, 0.0), k, px, 0.005);
  float gill = under * mix(G.x, 0.6, G.y);
  c.a = wt; c.b = top; c.c = fibril; c.id = W.z; c.e = vec3(wart2, part, gill);
  c.h = vec2(0.5 + 0.08 * lump + 0.45 * wt - under * 0.3 * (1.0 - G.x), 0.5 + 0.3 * wt * (vnoise3(p * k * 8.0) - 0.5) + 0.08 * (fibril - 0.5) * (1.0 - wt));
#elif defined(FG_BRACKET)
  // (fans in tiers: each a half disc growing out from a point on its base line, its edge wavy; the zone at the
  // radius; the lowest fan on top, overlapping the one above)
  // (fans scattered over the log, each growing from a point, turned its own way about downward, a half disc with a
  // wavy rim; which lies over which by each fan's own number, so they overlap in no rows)
  float H = -1e9, zr = 0.0, fid = 0.0, edge = 0.0, best = -1.0;
  vec2 q = pl * k, b = floor(q);
  for (int j = 0; j < 9; j++) {
    vec2 cell = b + vec2(float(j % 3) - 1.0, float(j / 3) - 1.0);
    float h0 = hash31(vec3(cell, 3.0));
    vec2 base = cell + 0.5 + 0.5 * (vec2(fract(h0 * 7.0), fract(h0 * 3.0)) - 0.5);
    float ang = 0.7 * (fract(h0 * 11.0) - 0.5);
    vec2 dir = vec2(sin(ang), -cos(ang));
    vec2 o = q - base;
    float u = dot(o, dir), w = dot(o, vec2(-dir.y, dir.x));
    if (u < -0.08) continue;
    float R = 0.85 + 0.35 * fract(h0 * 13.0);
    float a = atan(w * 0.8, u);
    float rr = length(vec2(w * 0.8, max(u, 0.0))) / R;
    float wav = 1.0 + 0.04 * sin(a * 6.0 + h0 * 20.0) + 0.025 * sin(a * 13.0 + h0 * 9.0);
    if (rr > wav) continue;
    float ht = h0;
    if (ht > H) { H = ht; zr = rr / wav; fid = h0; edge = wav - rr; best = 0.0; }
  }
  float on = step(0.0, best);
  float hair = vnoise3(vec3(pl * k * 60.0, 1.0));
  hair = mix(0.5, hair, 1.0 - smoothstep(0.3, 0.8, qpx * 60.0));
  c.a = on; c.b = zr; c.c = edge; c.id = fid; c.e = vec3(hair, H, 0.0);
  c.h = vec2(mix(0.1, 0.3 + 0.5 * smoothstep(0.0, 1.0, zr) + 0.08 * fid - 0.12 * (1.0 - smoothstep(0.0, 0.06, edge)), on) + 0.05 * lump, 0.5 + 0.05 * (hair - 0.5) * on + 0.15 * on * sin(zr * 6.2832 * (4.0 + 6.0 * uLvB.x)) * (1.0 - smoothstep(0.3, 0.8, qpx * 8.0)));
#elif defined(FG_SKELETON)
  // (in the leaf's UVs: the midrib, secondary veins curving up to the margin, and the areoles' walls; the margin
  // vein; e.x the cut, positive on a vein)
  float t = p.y, s = p.x * 2.0 - 1.0, w = fgLeafW(t);
  vec2 q = vec2(s * w, t * 2.0);
  float ax = abs(q.x), fw = max(px * 2.0, 1e-4);
  float out_ = abs(s) - 1.0;
  float mid = 1.0 - smoothstep(0.012 * (1.5 - t), 0.012 * (1.5 - t) + fw, ax);
  float sp = (q.y - 1.1 * ax + 0.15 * ax * ax / max(w, 0.05)) * k * 0.45 + (q.x > 0.0 ? 0.5 : 0.0);
  float sec = fgLine(fract(sp + 0.06 * vnoise3(vec3(q * 4.0, 2.0))) - 0.5, 0.012 * k * 0.45 * (1.2 - 0.6 * ax / max(w, 0.05)), fw * k * 0.45);
  vec2 aq = q * k * 2.2;
  aq += 0.35 * vec2(vnoise3(vec3(aq * 0.6, 1.0)), vnoise3(vec3(aq * 0.6, 3.0)));
  vec2 o;
  vec4 A = lvCell2(aq, o);
  float ter = fgLine((A.y - A.x) * 0.5 / (k * 2.2), 0.0016, fw);
  vec4 B = lvCell2(aq * 2.3 + 5.0, o);
  float qua = fgLine((B.y - B.x) * 0.5 / (k * 5.06), 0.0009, fw) * uLvB.x;
  float marg = 1.0 - smoothstep(0.012, 0.012 + fw, abs(abs(s) * w - w) );
  float holes = uLvB.y * smoothstep(0.6, 0.75, vnoise3(vec3(q * 2.5, 9.0)));
  float vein = max(max(mid, sec), max(max(ter, qua * 0.8), marg));
  vein *= 1.0 - holes * (1.0 - max(mid, marg));
  c.a = vein; c.b = mid; c.c = sec; c.id = A.z; c.e = vec3(min(vein - 0.18, -out_ * 50.0), ter, qua);
  c.h = vec2(0.5 + 0.2 * mid + 0.1 * sec, 0.5 + 0.35 * vein);
#elif defined(FG_KELP)
  // (blades in layers: long strips with frilled, ruffled edges and a thicker midrib, the higher on the lower; gas
  // bladders on some; wet sand below)
  vec2 q = pl * k;
  float H = 0.15 + 0.05 * (vnoise3(p * 4.0) - 0.5), along = 0.0, across = 0.0, id = 0.0, layer = -1.0, bl = 0.0;
  for (int L = 0; L < 3; L++) {
    float fl = float(L);
    vec2 ql = lvRot(q, 0.9 * (fl - 1.0) + 0.3 * vnoise3(vec3(q * 0.2, fl))) + fl * vec2(2.3, 1.1);
    vec2 b = vec2(0.0, floor(ql.y));
    for (int j = 0; j < 3; j++) {
      vec2 cell = b + vec2(0.0, float(j) - 1.0);
      float h0 = hash31(vec3(cell, fl + 7.0));
      float cy = (cell.y + 0.5 + 0.3 * (fract(h0 * 7.0) - 0.5));
      float yy = ql.y - cy - 0.35 * sin(ql.x * (0.6 + 0.4 * h0) + h0 * 9.0);
      float W = 0.42 + 0.2 * fract(h0 * 3.0);
      float frill = 0.06 * uLvB.x * sin(ql.x * 9.0 + h0 * 20.0) * sin(ql.x * 2.3 + h0 * 5.0);
      float v = yy / (W + frill);
      if (abs(v) >= 1.0) continue;
      float ht = 0.3 + 0.13 * fl + 0.08 * sqrt(1.0 - v * v) + 0.06 * (1.0 - smoothstep(0.0, 0.15, abs(v))) + 0.07 * uLvB.x * smoothstep(0.6, 1.0, abs(v)) * sin(ql.x * 9.0 + h0 * 20.0);
      if (ht > H) { H = ht; along = ql.x; across = v; id = h0; layer = fl; }
    }
  }
  // (bladders: round swellings on some blades)
  vec2 o;
  vec4 Bc = lvCell2(q * 1.8 + 3.0, o);
  float blad = step(0.0, layer) * step(fract(Bc.z * 5.0), 0.5 * uLvB.y) * sqrt(dpSat(1.0 - dot(o, o) / lsq(0.22 + 0.1 * fract(Bc.z * 3.0))));
  c.a = along; c.b = across; c.c = layer; c.id = id; c.e = vec3(blad, H, 0.0);
  c.h = vec2(H + 0.25 * blad + 0.04 * lump, 0.5 + 0.1 * (vnoise3(vec3(along * 3.0, across * 2.0, id * 9.0)) - 0.5) + 0.2 * blad);
#endif
  lvLast = c;
  return c;
}
vec2 lvHeight(vec3 p, float px) { return lvAt(p, px).h; }
#ifdef FG_SKELETON
float lvCut(vec3 p) { return lvAt(p, 0.0).e.x; }
#endif
`;

/** Solid lvColour(p, px, crevice, n, v): the colour and roughness at p. */
export const FUNGUS_COLOUR = /* glsl */ `
Solid lvColour(vec3 p, float px, float crevice, vec3 n, vec3 v) {
  float k = uLvA.x, var = uLvA.y;
  Lv c = lvAt(p, px);
  Solid s = solidInit(uLvK0, uLvC.x);
  vec3 col = uLvK0;
  float rough = uLvC.x;
  float mot = vnoise3(p * 2.0 + 3.0) * 0.6 + 0.4 * vnoise3(p * 7.0);
#if defined(FG_GILLS)
  // (gills pale, their edges paler, dusted darker with spores toward the stem; the gaps deep; the stem white)
  vec3 gl = uLvK0 * (0.85 + 0.25 * mot) * (0.9 + 0.2 * c.id);
  gl = mix(gl, uLvK1, uLvB.y * smoothstep(0.6, 0.2, c.c) * 0.6);
  col = mix(uLvK3 * (0.8 + 0.3 * mot), gl, mix(c.a, 0.6, c.e.y));
  col = mix(col, uLvK2 * (0.9 + 0.15 * mot), c.b);
#elif defined(FG_CAP)
  // (red-orange, more orange toward the margin, fibrils streaked; warts white to cream, dirtied)
  vec3 cap = mix(uLvK1, uLvK0, smoothstep(0.2, 0.9, c.b)) * (0.88 + 0.2 * c.c) * (0.92 + 0.15 * mot * var);
  vec3 wt = uLvK2 * (0.85 + 0.2 * vnoise3(p * k * 9.0)) * mix(1.0, 0.85, smoothstep(0.5, 0.9, mot));
  col = mix(cap, wt, c.a);
  rough = mix(uLvC.x, 0.85, c.a);
  // (under the cap the gills white, the gaps between them shaded; the stem white)
  if (c.e.y > 0.5) { col = uLvK2 * (0.86 + 0.14 * c.c) * (c.e.y < 1.5 ? 0.55 + 0.45 * c.e.z : 0.95); rough = 0.8; }
#elif defined(FG_BRACKET)
  // (concentric zones cycling through the palette; the margin cream; velvety; bark between)
  float z = c.b * (4.0 + 8.0 * uLvB.x) + 0.35 * vnoise3(vec3(p.xy * 4.0, c.id * 9.0)) + c.id * 3.0;
  float zs = 0.5 + 0.5 * sin(z * 6.2832), zt = 0.5 + 0.5 * sin(z * 2.3 + 1.0);
  vec3 zc = mix(uLvK0, uLvK1, smoothstep(0.3, 0.8, zs) * (0.4 + 0.6 * zt)) * (0.6 + 0.5 * smoothstep(0.2, 0.9, 0.5 + 0.5 * sin(z * 3.1 + 2.0)));
  zc = mix(zc, uLvK2, smoothstep(0.82, 0.97, c.b));
  zc *= 0.92 + 0.12 * c.e.x;
  col = mix(uLvK3 * (0.7 + 0.5 * mot), zc, c.a);
  rough = mix(1.0, uLvC.x, c.a);
#elif defined(FG_SKELETON)
  // (pale straw veins, the midrib browner, the finest net paler and finer)
  col = mix(uLvK0, uLvK1, 0.6 * c.b + 0.3 * c.c) * (0.85 + 0.25 * mot);
  col = mix(col, uLvK0 * 1.12, 0.3 * c.e.z);
#elif defined(FG_KELP)
  // (olive-brown blades, darker and greener in the thick midline, paler and yellower at thin frilled edges; the
  // bladders amber; sand between)
  float on = step(0.0, c.c), h = fract(c.id * 7.3);
  vec3 kb = mix(uLvK0, uLvK1, dpSat(abs(c.b) * 1.2 - 0.3) * 0.7 + 0.3 * h * var) * (0.8 + 0.25 * mot);
  kb = mix(kb, uLvK1 * 1.3, 0.5 * c.e.x);
  vec3 sand = uLvK3 * (0.8 + 0.4 * vnoise3(p * 40.0)) * (0.85 + 0.3 * mot);
  col = mix(sand, kb, on);
  rough = mix(0.6, uLvC.x, on);
#endif
  s.color = col * (1.0 - 0.3 * crevice);
  s.rough = clamp(rough, 0.04, 1.0);
  return s;
}
`;
