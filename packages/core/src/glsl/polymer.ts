// Plastics and films: soft moulded silicone and thin latex, cellular foams (open-cell foam, a kitchen sponge,
// expanded polystyrene, bubble wrap), films (holographic foil, crinkled mylar), and ribbed and extruded things
// (corrugated plastic board, a 3D print's layers, a tyre's tread). Worked out in the object's own coordinates (LIVING,
// MADE, NOISE3 and the depth layer's DEPTH_PARS first), in the plane q = (x + 0.7 z, y - 0.45 z) turned to the direction,
// their relief drawn by the shared depth layer.
// Uniforms (living/material.ts, packed by polymer/params.ts and living/made.ts): uLvA (features per unit, variation,
// scuffs, glow), uLvB (the kind's four fields), uLvC (roughness, translucency, sparkle, -), uLvD (direction as cos,
// sin; glint exponent, -); colours uLvK0 (the body) to uLvK3.
// One define names the kind: PL_SILICONE, PL_LATEX, PL_FOAM, PL_SPONGE, PL_STYRO, PL_BUBBLE, PL_HOLO, PL_MYLAR,
// PL_CORRUGATED, PL_PRINT, PL_TYRE.
// The kinds and where their looks come from:
//  - Silicone: a cast elastomer, translucent, its face taking the mould's fine spark-eroded texture; the parting line
//    where the mould's halves met a thin raised line with ragged flash; silicone holds static and picks up lint and
//    dust (Brydson, "Plastics Materials", 7th ed. 1999, ch. 29 on silicones; Rosato, "Injection Molding Handbook", on
//    parting lines and flash).
//  - Latex: dipped natural rubber, thin and glossy where stretched, wrinkled where slack; dusted with talc or starch
//    against tack, which lies as a powdery bloom wiped off where handled (Blackley, "Polymer Latices", 2nd ed. 1997).
//  - Open-cell foam: polyurethane cells whose membranes have burst, leaving a net of struts meeting at Plateau
//    borders; cut, the face shows the struts and, through the open windows, the cells behind (Gibson & Ashby,
//    "Cellular Solids", 2nd ed. 1997, ch. 2).
//  - Sponge: a coarse cellulose or polyurethane sponge, pores of many sizes in a wide spread, the walls between them
//    themselves porous.
//  - Expanded polystyrene: pre-expanded beads fused in a mould, pressed into polyhedra against each other, a fine
//    groove where two beads meet; each bead's skin smooth over its own tiny cells; where it was broken, beads torn
//    open showing the cells inside (Gibson & Ashby 1997; Klempner & Sendijarevic, "Handbook of Polymeric Foams", 2004).
//  - Bubble wrap: two films laminated with air sealed in thermoformed domes in a hexagonal pattern; each dome a clear
//    shell over whatever lies behind, dark round its steep wall where the light is turned away, bright on top; some
//    popped flat and crinkled.
//  - Holographic foil: a metallised film embossed with a diffraction grating (the grating equation, glsl/made.ts), its
//    grooves turned zone by zone so the rainbow moves across the foil as the view or the light moves; soft dents.
//  - Mylar: aluminised polyester film, a mirror broken into flat facets by sharp creases where it was crumpled (Ben
//    Amar & Pomeau 1997), with soft dents between.
//  - Corrugated plastic board: twin-wall extruded polypropylene, two skins joined by ribs; the skin, thin and
//    translucent, shows the ribs as lighter lines and sags a little between them; extrusion streaks along; a crushed
//    fold across (as twin-wall sheet is made: Rauwendaal, "Polymer Extrusion", 5th ed. 2014).
//  - 3D-print layers: fused filament laid down a layer at a time, each a rounded bead, so the face is ridged; a seam
//    where every layer starts and stops, a column of small blobs; thin strings drawn between moves; a layer now and then
//    a little proud or shy (z-wobble, uneven extrusion) (Turner, Strong & Gold, "A review of melt extrusion additive
//    manufacturing processes", Rapid Prototyping J. 2014). The highlight is drawn out along the layers.
//  - Tyre tread: rubber blocks parted by grooves, slanted to clear water, cut across by thin zigzag sipes; worn, the
//    blocks' edges round over and their tops abrade in fine ridges across the way of travel (Schallamach waves:
//    Schallamach, "How does rubber slide?", Wear 1971); small stones lodged in the grooves.
// Written for this project from the sources cited; no third-party shader code.

import { LIVING } from './living';
import { MADE } from './made';
import { CRACK } from './crack';

/** Lv lvAt(p, px): the kind's shapes, kept for the colour; lvHeight. */
export const POLYMER_HEIGHT = /* glsl */ `#ifdef PL_HOLO
#define MD_GRATING
#endif
${LIVING}${MADE}
#if defined(PL_SILICONE)
// (a body one sees into: the harness's clear option, living/material.ts)
vec4 lvClear = vec4(0.0);
#endif
#if defined(PL_STYRO)
${CRACK}
#endif
Lv lvAt(vec3 p, float px) {
  if (vec4(p, px) == lvKey) return lvLast;
  lvKey = vec4(p, px);
  Lv c = lvNew();
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
  vec2 pl = lvTurn(lvPlane(p)), q = pl * k;
  float lump = dpLumps(p * 1.2, px * 1.2) - 0.5;
#if defined(PL_SILICONE)
  // (the mould's fine texture; the parting line with ragged flash; lint and dust lying on it)
  float tex = mix(0.5, vnoise3(p * k * 22.0), 1.0 - smoothstep(0.2, 0.6, qpx * 22.0));
  float yl = pl.y * 0.6 + 0.3 + 0.01 * vnoise3(vec3(pl.x * 3.0, 0.0, 1.0));
  float pd = (fract(yl) - 0.5) / 0.6;
  float part = uLvB.x * mdLine(pd, 0.003, px);
  float flash = uLvB.x * (1.0 - smoothstep(0.003, 0.012 + px, abs(pd) - 0.006 * vnoise3(vec3(pl.x * 30.0, 2.0, 0.0)))) * smoothstep(0.45, 0.65, vnoise3(vec3(pl.x * 4.0, 5.0, 0.0)));
  float lint = 0.0;
  {
    vec2 o;
    vec4 C = lvCell2(pl * 5.0, o);
    float t;
    float d = mdArc(lvRot(o, 6.2832 * C.z) * 2.0, 2.0 * (fract(C.z * 7.0) - 0.5), 0.35 + 0.4 * fract(C.z * 3.0), t);
    lint = step(1.0 - 0.4 * uLvB.y, fract(C.z * 13.0)) * mdLine(d, 0.004, px * 10.0);
  }
  vec4 D = dpCell4(p * 70.0);
  float speck = uLvB.y * step(0.8, D.z) * (1.0 - smoothstep(0.06, 0.1 + px * 70.0, D.x)) * (1.0 - smoothstep(0.3, 0.8, px * 70.0));
  c.a = max(part, flash); c.b = lint; c.c = speck; c.e = vec3(tex, 0.0, 0.0);
  c.h = vec2(0.5 + 0.25 * lump, 0.5 + 0.25 * uLvB.z * (tex - 0.5) + 0.35 * part + 0.15 * flash + 0.3 * lint + 0.3 * speck);
#elif defined(PL_LATEX)
  // (slack and wrinkled in patches, taut and smooth between; the talc bloom)
  float slack = smoothstep(0.55, 0.8, vnoise3(p * 1.6 + 2.0));
  float wa = q.y * (0.8 + 0.4 * vnoise3(vec3(q * 0.1, 3.0))) + 1.5 * vnoise3(vec3(q * 0.3, 1.0));
  float wr = uLvB.y * slack * (abs(sin(3.1416 * wa)) - 0.64) * (1.0 - smoothstep(0.25, 0.6, qpx));
  float bloom = uLvB.x * smoothstep(0.35, 0.7, vnoise3(p * 2.2 + 7.0) + 0.3 * vnoise3(p * 8.0));
  vec2 o;
  vec4 W = lvCell2(pl * 1.5 + 3.0, o);
  float wipe = step(0.55, fract(W.z * 3.0)) * (1.0 - smoothstep(0.5, 0.9, length(lvRot(o, W.z * 6.28) / vec2(0.35, 0.2))));
  bloom *= 1.0 - wipe;
  float powder = mix(0.5, vnoise3(p * 160.0), 1.0 - smoothstep(0.2, 0.6, px * 160.0));
  c.a = bloom; c.b = slack; c.c = wipe; c.e = vec3(wr, powder, 0.0);
  c.h = vec2(0.5 + 0.3 * lump + 0.25 * wr, 0.5 + 0.1 * bloom * (powder - 0.5));
#elif defined(PL_FOAM)
  // (round windows nearly filling warped cells, thin struts between; through each window the struts of the cells
  // behind, deeper)
  vec4 F = dpCellWarped(p, k);
  float r = 0.5 + 0.2 * uLvB.x + 0.06 * (fract(F.z * 7.0) - 0.5);
  float win = (1.0 - smoothstep(r - 0.06 - qpx, r, F.x)) * (1.0 - smoothstep(0.3, 0.8, qpx));
  float strut = 1.0 - win;
  vec4 G = dpCell4(p * k * 1.7 + 3.0);
  float strut2 = (1.0 - smoothstep(0.0, 0.06 + qpx * 1.7, G.y - G.x)) * (1.0 - smoothstep(0.3, 0.8, qpx * 1.7));
  float h = 1.0 - win * (0.85 - 0.45 * strut2) - 0.1 * win * smoothstep(0.0, r, r - F.x);
  c.a = strut; c.b = win; c.c = strut2; c.id = F.z;
  c.h = vec2(0.5 + 0.3 * lump, 0.1 + 0.8 * h);
#elif defined(PL_SPONGE)
  // (pores at three sizes, a share of each a round hole; the walls between porous)
  float hole = 0.0, rim = 0.0;
  float wn = 0.12 * (vnoise3(p * k * 2.0) - 0.5);
  for (int L = 0; L < 2 * uDpOne; L++) {
    float fl = float(L), f = k * (1.0 + 2.2 * fl * (0.5 + uLvB.y));
    vec4 C = dpCell4(p * f + fl * 7.1);
    float r = 0.3 + 0.25 * fract(C.z * 5.3);
    float on = step(1.0 - uLvB.x * (0.55 + 0.15 * fl), fract(C.z * 3.3));
    float d = (C.x + wn) / r;
    float inside = on * (1.0 - smoothstep(0.85, 1.0 + px * f / r, d)) * (1.0 - smoothstep(0.3, 0.8, px * f));
    hole = max(hole, inside * (1.0 - 0.2 * fl));
    rim = max(rim, on * exp(-lsq((d - 1.05) / 0.12)) * (1.0 - smoothstep(0.3, 0.8, px * f)));
  }
  float fine = mix(0.5, vnoise3(p * k * 9.0), 1.0 - smoothstep(0.25, 0.6, qpx * 9.0));
  c.a = hole; c.b = rim; c.e = vec3(fine, 0.0, 0.0);
  c.h = vec2(0.5 + 0.25 * lump, 0.85 - 0.8 * hole + 0.05 * rim + 0.2 * (fine - 0.5) * (1.0 - hole));
#elif defined(PL_STYRO)
  // (beads of uneven size (a power diagram, glsl/crack.ts: each bead its own weight) pressed against each other but
  // still rounded: each a pillow whose edges roll down to the joint, its height from the distance to its two nearest
  // walls (a rounded-corner profile), so where three beads meet the corners fall away and leave a small triangular
  // gap; the less fusion asks for, the more the joints fill up; each bead's skin over tiny cells; some torn open)
  vec2 o;
  float n2;
  vec2 bq = q + 0.12 * vec2(vnoise3(vec3(q * 0.6, 1.0)), vnoise3(vec3(q * 0.6, 2.0)));
  vec4 B = ckCell(bq, 0.85, 0.3, 4.4, o, n2);
  float r = 0.3 + 0.1 * fract(B.z * 5.7);
  float ec = length(max(vec2(r) - B.xy, 0.0)) / r;
  float pillow = sqrt(dpSat(1.0 - ec * ec));
  float gap = smoothstep(1.0, 1.25, ec) * (1.0 - smoothstep(0.3, 0.8, qpx * 3.0));
  float dome = pillow * smoothstep(0.0, 0.7, B.x);
  float joint = mix(1.0 - pillow, 0.0, 0.7 * (1.0 - uLvB.x));
  float groove = joint * (1.0 - smoothstep(0.3, 0.8, qpx * 2.0));
  float torn = step(1.0 - uLvB.y, fract(B.z * 5.1));
  vec4 T = dpCell4(p * k * 8.0 + 2.0);
  float cells = mix(0.5, smoothstep(0.0, 0.2, T.y - T.x), 1.0 - smoothstep(0.25, 0.7, qpx * 8.0));
  c.a = max(groove, gap); c.b = torn; c.c = cells; c.id = B.z;
  c.h = vec2(0.5 + 0.2 * lump - 0.25 * torn + 0.25 * (1.0 - torn) * (dome - 0.5) - 0.22 * groove - 0.2 * gap,
             0.55 + torn * 0.25 * (cells - 0.5) + 0.04 * (1.0 - torn) * (cells - 0.5));
#elif defined(PL_BUBBLE)
  // (domes in a hexagonal lattice, a sealed flange round each; a share popped, flat and crinkled)
  vec2 rr = vec2(1.0, 1.7320508), hh = rr * 0.5;
  vec2 a = mod(q, rr) - hh, b = mod(q - hh, rr) - hh;
  vec2 o = dot(a, a) < dot(b, b) ? a : b;
  // (the cell's centre as whole numbers of half cells: q - o itself differs by a rounding error from pixel to pixel,
  // which a hash turns into noise)
  vec2 id = floor((q - o) / hh + 0.5);
  float R = 0.3 + 0.12 * uLvB.y;
  float d = length(o) / R;
  float hid = hash31(vec3(id, 2.0));
  float pop = step(1.0 - uLvB.x, hid);
  float dome = sqrt(dpSat(1.0 - d * d));
  float crink = (abs(vnoise3(vec3(o * 6.0, hid * 30.0)) - 0.5) + 0.5 * abs(vnoise3(vec3(o * 12.0, hid * 50.0)) - 0.5)) * (1.0 - smoothstep(0.2, 0.5, qpx * 12.0));
  float popped = (1.0 - smoothstep(0.9, 1.05, d)) * 0.12;
  float flange = (1.0 - smoothstep(1.0, 1.18 + qpx / R, d)) * smoothstep(0.95, 1.0, d);
  // (the film between the domes creased where the sheet was rolled and pulled: soft ridged wrinkles)
  float wv = vnoise3(vec3(q * vec2(0.6, 2.2), 4.0)) + 0.5 * vnoise3(vec3(q * 4.0, 7.0));
  float wrin = 0.08 * (0.5 + 0.5 * sin(6.2832 * wv * 1.5)) * (1.0 - smoothstep(0.3, 0.8, qpx * 4.0));
  // (where the key light's glint sits on a dome: up and to the left of its middle, in the film's plane)
  float gl = length(o / R - vec2(-0.32, 0.36));
  c.a = pop; c.b = d; c.c = flange; c.id = hid; c.e = vec3(dome, crink, gl);
  c.h = vec2(0.1 + 0.22 * mix(dome, popped * 3.0, pop) + 0.05 * lump + wrin, 0.5 + 0.1 * flange + 0.25 * pop * (1.0 - smoothstep(0.9, 1.05, d)) * (crink - 0.4));
#elif defined(PL_HOLO) || defined(PL_MYLAR)
  // (creases from crumpling, soft dents between)
  float ln;
  float cr = mdCrease(pl * k, qpx, 3.0, ln);
  float cr2 = 0.0, ln2 = 0.0;
#if defined(PL_MYLAR)
  cr2 = mdCrease(pl * k * 2.7 + 5.0, qpx * 2.7, 7.0, ln2);
#endif
  float dent = dpLumps(p * 3.0, px * 3.0) - 0.5;
  c.a = ln; c.b = ln2;
  c.h = vec2(0.5 + uLvB.z * (0.6 * cr + 0.3 * dent), 0.5 + uLvB.z * 0.4 * cr2);
#if defined(PL_HOLO)
  // (the grating's zones: one direction swirling slowly, or tiles each turned its own way)
  vec2 to = fract(q * 12.0) - 0.5;
  float tile = hash31(vec3(floor(q * 12.0), 6.0));
  float swirl = 6.2832 * (0.5 * vnoise3(vec3(pl * 1.5, 2.0)) + 0.2 * vnoise3(vec3(pl * 5.0, 3.0)));
  c.id = mix(swirl / 6.2832, tile, step(0.5, uLvB.y));
  c.c = mdLine(0.5 - max(abs(to.x), abs(to.y)), 0.03, qpx * 12.0) * step(0.5, uLvB.y);
#endif
#elif defined(PL_CORRUGATED)
  // (flutes along x, k per unit across: the skin sagging between the ribs; extrusion streaks; a crushed fold across)
  float fr = fract(q.y);
  float sag = uLvB.y * 0.5 * (1.0 - cos(6.2832 * fr));
  float wall = mdLine(abs(fr - 0.5) - 0.5, 0.03, qpx);
  float streak = mix(0.5, vnoise3(vec3(q.y * 6.0, pl.x * 0.4, 1.0)), 1.0 - smoothstep(0.2, 0.6, qpx * 6.0));
  float fx = pl.x * 0.7 + 0.15 + 0.05 * vnoise3(vec3(pl.y * 2.0, 3.0, 0.0));
  float crush = uLvB.z * (1.0 - smoothstep(0.0, 0.05, abs(fract(fx) - 0.5) / 0.7));
  c.a = wall; c.b = sag; c.c = crush; c.e = vec3(streak, fr, 0.0);
  c.h = vec2(0.5 + 0.1 * lump - 0.35 * crush, 0.5 - 0.35 * sag * (1.0 - 0.6 * crush) + 0.06 * (streak - 0.5) + 0.2 * crush * (vnoise3(vec3(q * vec2(0.6, 3.0), 2.0)) - 0.5));
#elif defined(PL_PRINT)
  // (a rounded bead every layer, some a little proud or shy; the seam's column of blobs; strings)
  float L = floor(q.y), f = fract(q.y), hl = hash31(vec3(L, 3.0, 0.0));
  float wob = uLvB.w * (sin(L * 0.9) * 0.5 + (hl - 0.5));
  float bead = pow(dpSat(sin(3.1416 * f)), 0.35 + 0.6 * uLvB.x);
  bead = mix(0.6, bead, 1.0 - smoothstep(0.3, 0.9, qpx));
  float s0 = 0.15 + 0.012 * (hl - 0.5) / max(k * 0.05, 0.1);
  float sx = (pl.x - s0) * k;
  float blob = uLvB.y * exp(-lsq(sx / 0.7)) * (0.6 + 0.6 * fract(hl * 7.0)) * sin(3.1416 * f);
  float str = 0.0;
  {
    vec2 o;
    vec4 C = lvCell2(pl * 2.5 + 1.3, o);
    float t;
    float d = mdArc(lvRot(o, 0.6 * (C.z - 0.5)) * 1.5, 0.8 * (fract(C.z * 7.0) - 0.3), 0.7, t);
    str = uLvB.z * step(0.6, fract(C.z * 11.0)) * mdLine(d, 0.004, px * 3.75) * sin(3.1416 * t);
  }
  c.a = bead; c.b = blob; c.c = str; c.id = hl; c.e = vec3(wob, f, 0.0);
  c.h = vec2(0.5 + 0.08 * lump + 0.06 * wob, 0.3 + 0.45 * bead * (1.0 + 0.15 * wob) + 0.35 * blob + 0.4 * str);
#elif defined(PL_TYRE)
  // (blocks staggered across, slanted grooves; sipes; worn edges and abraded tops; stones in the grooves)
  vec2 g = q;
  float colm = floor(g.y);
  g.x += 0.35 * g.y + 0.5 * mod(colm, 2.0);
  vec2 f = fract(g) - 0.5;
  float gw = 0.05 + 0.1 * uLvB.x;
  float ed = 0.5 - max(abs(f.x) * 1.15, abs(f.y));
  float wear = uLvB.z;
  float block = smoothstep(gw, gw + 0.015 + 0.1 * wear + qpx, ed);
  float sz = f.x * 3.0 + 0.1 * abs(fract(f.y * 5.0) - 0.5);
  float sipe = uLvB.y * mdLine(fract(sz + 0.5) - 0.5, 0.025, qpx * 3.0) * smoothstep(0.08, 0.12, ed) * step(abs(f.x), 0.4);
  float abr = mix(0.5, vnoise3(vec3(pl.x * k * 2.0, pl.y * k * 25.0, 1.0)), 1.0 - smoothstep(0.2, 0.6, qpx * 25.0));
  vec4 S = dpCell4(p * k * 5.0 + 4.0);
  float stone = uLvB.w * (1.0 - block) * step(0.7, S.z) * sqrt(dpSat(1.0 - lsq(S.x / 0.28))) * (1.0 - smoothstep(0.3, 0.8, qpx * 5.0));
  c.a = block; c.b = sipe; c.c = stone; c.id = S.z; c.e = vec3(abr, ed, 0.0);
  c.h = vec2(0.15 + 0.7 * block + 0.08 * lump + 0.35 * stone, 0.5 - 0.6 * sipe + wear * 0.25 * (abr - 0.5) * block);
#endif
  lvLast = c;
  return c;
}
vec2 lvHeight(vec3 p, float px) { return lvAt(p, px).h; }
`;

/** Solid lvColour(p, px, crevice, n, v): the colour, roughness and metal at p; the glow, the coat and the grating. */
export const POLYMER_COLOUR = /* glsl */ `
Solid lvColour(vec3 p, float px, float crevice, vec3 n, vec3 v) {
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
  Lv c = lvAt(p, px);
  Solid s = solidInit(uLvK0, uLvC.x);
  vec2 pl = lvTurn(lvPlane(p)), q = pl * k;
  float h1 = fract(c.id * 13.7), h2 = fract(c.id * 7.3);
  float mott = 0.6 * vnoise3(p * 1.3 + 2.0) + 0.4 * vnoise3(p * 4.1);
  float nv = abs(dot(n, v));
  vec3 col = uLvK0;
  float rough = uLvC.x;
#if defined(PL_SILICONE)
  // (the body, deeper where thick; the parting line a shade lighter; lint and dust pale)
  col = uLvK0 * (0.95 + 0.1 * (mott - 0.5));
  col = mix(col, uLvK0 * 1.2 + 0.04, 0.6 * c.a);
  col = mix(col, uLvK1, 0.85 * c.b);
  col = mix(col, uLvK2, 0.8 * c.c);
  rough = uLvC.x + 0.1 * (c.e.x - 0.5) + 0.3 * max(c.b, c.c);
  lvGlowK = uLvK0 * 1.6 * uLvA.w * (1.0 - max(c.b, c.c));
  // (translucent: light goes in and is scattered inside before it comes out, so the body is seen into, the room
  // through it blurred to a glow and coloured by the body (the clear option), its colour deeper and more saturated
  // where the path through it is long, face-on, and paler and brighter at its thin rim, where light gets through
  // (Beer-Lambert over the path; Jensen et al., "A Practical Model for Subsurface Light Transport", SIGGRAPH 2001,
  // on how far light travels in a translucent body before it leaves))
  vec3 tint = uLvK0 / max(max(uLvK0.r, uLvK0.g), max(uLvK0.b, 1e-3));
  col *= mix(vec3(1.0), tint * 0.75, 0.5 * nv);
  lvClear = vec4(tint, min(0.85, uLvC.y * 1.4) * (1.0 - max(c.b, c.c)) * (0.7 + 0.3 * (1.0 - nv)));
#elif defined(PL_LATEX)
  // (glossy, paler and duller where stretched thin; the bloom white and powdery; wiped places clean)
  col = uLvK0 * (0.95 + 0.1 * (mott - 0.5)) * (1.0 + 0.15 * c.b);
  float bl = c.a * (0.7 + 0.3 * c.e.y);
  col = mix(col, uLvK1, 0.55 * bl);
  rough = mix(uLvC.x, 0.9, bl);
  lvGlowK = uLvK0 * 1.5 * uLvA.w * (1.0 - bl);
#elif defined(PL_FOAM)
  // (pale struts; the cells behind darker and yellower with depth)
  col = uLvK0 * (0.95 + 0.1 * (mott - 0.5));
  vec3 deep = uLvK1 * 0.45;
  col = mix(col, deep, c.b * (1.0 - 0.6 * c.c));
  rough = uLvC.x;
#elif defined(PL_SPONGE)
  // (the sponge's colour, deeper and duskier in its pores)
  col = uLvK0 * (0.92 + 0.15 * (mott - 0.5) + 0.12 * (c.e.x - 0.5));
  col = mix(col, uLvK1, 0.8 * c.a);
  col *= 1.0 + 0.1 * c.b;
  rough = uLvC.x;
#elif defined(PL_STYRO)
  // (white beads each a shade apart; the joints and gaps greyer; the torn beads' cells shadowed)
  col = uLvK0 * (0.93 + 0.08 * h2 * (0.5 + var) + 0.05 * (c.c - 0.5));
  col = mix(col, uLvK1, 0.35 * c.a);
  col = mix(col, uLvK1 * (0.8 + 0.3 * c.c), 0.6 * c.b);
  rough = uLvC.x + 0.15 * c.b;
#elif defined(PL_BUBBLE)
  // (clear film over what lies behind it (colors[0]: a pale board ruled in a faint grid, so the bending of what is
  // behind can be seen): each dome a thin clear shell of air, a weak lens, so through its top the board shows
  // magnified (the lines bowed outward) and a little brighter; round its steep wall, where the eye meets the film at a
  // grazing angle, the light is refracted and reflected away and the wall reads as a dark ring, the lines broken there,
  // its outer edge catching a bright line; on the board under each dome, the dome's caustic: the light it gathers, a
  // soft bright patch on the side away from the light (Hecht, "Optics", 2002, ch. 5, on a lens's focus); the flat film
  // between a faint sheen, whiter at a slant; popped domes milky and crinkled. Shading the dome as a shell over a
  // backing costs nothing; a transmission pass cost 350 fps. The relief is kept low, as diffuse light on a tall dome
  // would shade it like a solid stud.)
  float dome = c.e.x, d = c.b;
  float ins = step(d, 1.0) * (1.0 - c.a);
  float ring = ins * smoothstep(0.5, 0.93, d);
  float lip = ins * smoothstep(0.9, 0.97, d) * (1.0 - smoothstep(0.985, 1.0, d));
  float lens = ins * smoothstep(0.7, 0.0, d);
  float side = lsq(1.0 - nv) * (1.0 - ins);
  // (where the board is seen: under a dome, drawn toward its middle, more so toward the wall)
  vec2 hh = vec2(0.5, 0.8660254), ga = mod(q, hh * 2.0) - hh, gb = mod(q - hh, hh * 2.0) - hh;
  vec2 o = dot(ga, ga) < dot(gb, gb) ? ga : gb;
  vec2 g = q - o * ins * (0.35 + 0.3 * d * d);
  vec2 gl2 = abs(fract(g * 1.25 + 0.25) - 0.5) / 1.25;
  float line = mdLine(min(gl2.x, gl2.y), 0.012, qpx * (1.0 + 2.0 * ring));
  vec3 board = uLvK1 * (0.96 + 0.08 * mott) * (1.0 - 0.55 * line);
  float caus = ins * smoothstep(0.55, 0.0, length(o / (0.3 + 0.12 * uLvB.y) - vec2(0.3, -0.3)));
  col = board * (1.0 + 0.15 * lens + 0.3 * caus) * (1.0 - 0.8 * ring * ring);
  col = mix(col, uLvK0, dpSat(0.06 + 0.35 * side + 0.3 * c.c + 0.7 * lip));
  col = mix(col, uLvK0 * 0.92, c.a * step(d, 1.0) * (0.45 + 0.3 * c.e.y));
  // (the shell's highlights: a small bright glint and a soft crescent opposite it, where the shell's far wall
  // reflects the light; drawn, so the relief can stay low and the diffuse light on the backing even, as a clear
  // shell leaves it)
  col += ins * (1.2 * smoothstep(0.16, 0.06, c.e.z) + 0.25 * smoothstep(0.75, 0.9, d) * smoothstep(1.0, 1.6, c.e.z));
  rough = mix(uLvC.x, 0.35, c.a * step(d, 1.0) * c.e.y);
#elif defined(PL_HOLO)
  // (a metal mirror; the environment's light comes off it diffracted too, so its reflection is coloured by the same
  // grating, taken from the view and an overhead light; the grating's lobe per light in lvFlash)
  float a = 6.2832 * c.id;
  vec3 T = vec3(cos(a), sin(a), 0.0);
  T = normalize(T - n * dot(T, n) + 1e-4);
  lvGn = T;
  mdPitch = 800.0 + 1400.0 * uLvB.x;
  vec3 up = normalize(vec3(0.0, 1.0, 0.6));
  vec3 rain = mdSpectrum(mdPitch * abs(dot(v + up, T))) + 0.5 * mdSpectrum(mdPitch * 0.5 * abs(dot(v + up, T)));
  col = mix(uLvK0, uLvK0 * 0.5 + rain * 0.8 + 0.05, uLvC.z * 0.6);
  col = mix(col, uLvK0, 0.5 * c.c);
  s.metal = 1.0;
  rough = uLvC.x + 0.1 * c.a;
  lvGlint = uLvC.z;
#elif defined(PL_MYLAR)
  // (a near-perfect mirror, its creases a little dulled where the coating crazed)
  col = uLvK0;
  s.metal = 1.0;
  rough = uLvC.x + 0.15 * max(c.a, c.b);
  col *= 1.0 - 0.25 * max(c.a, c.b);
#elif defined(PL_CORRUGATED)
  // (translucent skin: the ribs lighter where there is twice the plastic; the flutes' insides a shade darker; streaks)
  col = uLvK0 * (0.95 + 0.06 * (c.e.x - 0.5) + 0.05 * (mott - 0.5));
  col = mix(col, uLvK1, uLvB.x * (0.8 * c.a + 0.25 * sin(3.1416 * c.e.y)));
  col = mix(col, uLvK0 * 0.75, 0.5 * c.c);
  rough = uLvC.x + 0.1 * c.c;
#elif defined(PL_PRINT)
  // (each layer a shade apart; the seam's blobs glossier; strings thin and pale; the highlight along the layers)
  col = uLvK0 * (0.95 + 0.1 * (c.id - 0.5) * (0.3 + var) + 0.06 * c.e.x);
  col *= 0.88 + 0.12 * c.a;
  col = mix(col, uLvK0 * 1.15, 0.5 * c.c);
  rough = uLvC.x - 0.08 * c.b;
  s.dir = vec3(uLvD.x, uLvD.y, 0.0);
  s.aniso = 0.55 * (1.0 - smoothstep(0.4, 1.0, qpx));
#elif defined(PL_TYRE)
  // (black rubber, the worn tops a dull grey, the grooves' mould skin a little glossier; stones)
  col = uLvK0 * (0.9 + 0.2 * (mott - 0.5));
  col = mix(col, uLvK0 * 1.6 + 0.02, uLvB.z * c.a * (0.5 + 0.5 * c.e.x));
  col = mix(col, uLvK1 * (0.7 + 0.5 * h1), c.c > 0.05 ? 1.0 : 0.0);
  rough = mix(uLvC.x - 0.15, uLvC.x + 0.1 * uLvB.z, c.a);
#endif
  vec2 sf = mdScuff(pl, px, uLvA.z);
  col = mix(col, col * 0.55, 0.6 * sf.x);
  rough += 0.15 * sf.y;
  s.color = col * (1.0 - 0.3 * crevice);
  s.rough = clamp(rough, 0.03, 1.0);
  return s;
}
`;
