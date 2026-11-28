// Moulded, poured and cut sweet things and fats: a dark chocolate bar, caramel and toffee, butter, marzipan, icing,
// a jelly, and honeycomb (the bees' wax comb, partly filled with honey). Worked out in the object's own coordinates
// (LIVING, GROUND, FOOD, NOISE3 and the depth layer's DEPTH_PARS first), in the plane q = (x + 0.7 z, y - 0.45 z)
// turned to the direction, their relief drawn by the shared depth layer.
// Uniforms (living/material.ts, packed by confection/params.ts and living/food.ts): uLvA (features per unit,
// variation, glow, dusting), uLvB (the kind's four fields), uLvC (roughness, translucency, sparkle, -), uLvD
// (direction as cos, sin; glint exponent, -); colours uLvK0 (the body) to uLvK2, uLvK3 the glow's colour (the
// dusting's for chocolate and marzipan).
// One define names the kind: CF_CHOCOLATE, CF_CARAMEL, CF_BUTTER, CF_MARZIPAN, CF_ICING, CF_JELLY, CF_COMB.
//
// Translucency, as the wax and lucent entries do it: diffuse light wrapped past the shadow line (Green, GPU Gems 2004,
// ch. 16) and light carried through the body and out again, coloured by it, stronger where the body is thin (the
// harness's glow, after Barre-Brisebois & Bouchard, GDC 2011); bubbles seen at depth along the refracted view.
// The kinds and where their looks come from:
//  - Dark chocolate: tempered chocolate set in a mould takes the mould's polish, so the segments' faces are glossy,
//    their chamfers sharp; fat bloom, cocoa butter recrystallising at the surface into a greyish film in blotches and
//    streaks, dulls it in places; a snapped end shows the matte, granular fracture of a well-tempered bar (Beckett,
//    "Industrial Chocolate Manufacture and Use", 4th ed. 2009, ch. on tempering and bloom).
//  - Caramel and toffee: sugar cooked past the hard-crack stage is an amorphous glass, amber from caramelisation and
//    the Maillard reaction, holding small air bubbles; caramel (with milk fat) cut into soft-shouldered squares,
//    toffee broken with a hammer into shards along straight cracks, each shard tilted, its fractured edges rippled
//    conchoidally as glass breaks (Hartel, von Elbe & Hofberger, "Confectionery Science and Technology", 2018, ch. on
//    caramel, toffee and fudge); paler and glowing where thin.
//  - Butter: a water-in-fat emulsion whose fat crystals make it a plastic solid that smears: a knife dragged across
//    leaves shallow scooped strokes side by side, sharp crests where two meet, a lip of butter pushed up where the
//    stroke stopped, and stick-slip chatter across each stroke; the smeared faces satin (McGee, "On Food and
//    Cooking", 2004, ch. 1 on butter's structure).
//  - Marzipan: ground almonds and sugar worked into a paste: matte, finely grainy, flecked with almond skin, the skin
//    crazed where it dried (McGee 2004, ch. 10 on nut pastes).
//  - Icing: royal icing piped from a star tip in shell borders, each shell a head and a tapering tail lying over the
//    last, grooved by the tip's teeth; between them a smooth satin coat, crazed where it dried too fast (Hartel et
//    al. 2018, ch. on icings and fondants).
//  - Jelly: a gelatin gel, clear and coloured, moulded in broad flutes; light carried through it glows from inside;
//    a few small bubbles held in it (McGee 2004, ch. 12 on gels).
//  - Honeycomb: hexagonal wax cells side by side with thin walls (Hepburn, Pirk & Duangphakdee, "Honeybee Nests",
//    2014, ch. on comb construction); some capped with domed wax, some open and filled to their own level with honey
//    (flat, glossy, amber, its meniscus climbing the walls), a few empty and dark.
// Written for this project from the sources cited; no third-party shader code.

import { LIVING } from './living';
import { GROUND } from './ground';
import { FOOD } from './food';
import { CRACK } from './crack';

/** Lv lvAt(p, px): the kind's shapes, kept for the colour; lvHeight. */
export const CONFECTION_HEIGHT = /* glsl */ `${LIVING}${GROUND}${FOOD}
#if defined(CF_CARAMEL) || defined(CF_MARZIPAN)
${CRACK}
#endif
Lv lvAt(vec3 p, float px) {
  if (vec4(p, px) == lvKey) return lvLast;
  lvKey = vec4(p, px);
  Lv c = lvNew();
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
  vec2 pl = lvPlane(p), q = lvTurn(pl) * k;
#if defined(CF_CHOCOLATE)
  // (segments, a pitch of 1 across and 1 / 0.75 up; each a chamfered block with a low panel in it; past the snap a
  // step down to the broken face)
  vec2 dq = q * vec2(1.0, 0.75), f = fract(dq) - 0.5;
  float e = min(0.5 - abs(f.x), (0.5 - abs(f.y)) / 0.75);
  float g = 0.025 + 0.03 * uLvB.x, bev = 0.09;
  float ch = dpSat((e - g) / (bev + qpx));
  float panel = smoothstep(0.19, 0.2 + qpx, e);
  float H = mix(0.78, 0.22 + 0.5 * ch + 0.06 * panel, uLvB.x);
  // (the snap: a ragged line across, the bar beyond it broken off to a lower, granular face, chipped along the edge)
  float yb = 0.42 + 0.08 * vnoise3(vec3(pl.x * 2.0, 1.0, 1.0)) + 0.035 * vnoise3(vec3(pl.x * 9.0, 2.0, 1.0)) + 0.015 * vnoise3(vec3(pl.x * 31.0, 3.0, 1.0));
  float sd = pl.y - yb;
  float snap = uLvB.z > 0.0 ? smoothstep(0.0, 0.012 + px * 1.5, sd) : 0.0;
  float brk = 0.1 + 0.35 * (dpLumps(p * k * 2.5, px * k * 2.5) - 0.5) + 0.15 * smoothstep(0.25, 0.0, sd) * vnoise3(vec3(pl * 18.0, 5.0));
  c.a = ch; c.b = snap; c.c = panel; c.e = vec3(e, sd, 0.0);
  c.h = vec2(mix(H, brk, snap), 0.5 + snap * 0.45 * (dpGrit(p * k * 30.0, qpx * 30.0) - 0.5) + (1.0 - snap) * 0.04 * (vnoise3(p * k * 6.0) - 0.5));
#elif defined(CF_CARAMEL)
  // (a slow flow; cut squares with soft shoulders; or, with shards, toffee broken with a hammer)
  float flow = dpLumps(p * k * 0.35, px * k * 0.35);
  vec2 f = fract(q) - 0.5;
  float e = 0.5 - max(abs(f.x), abs(f.y));
  float pil = sqrt(dpSat((e - 0.015) / 0.2)) * smoothstep(0.0, 0.02 + qpx, e - 0.015);
  float H = 0.55 + 0.3 * (flow - 0.5);
  H = mix(H, 0.1 + 0.6 * pil + 0.1 * (flow - 0.5), uLvB.z);
  float mic = 0.0;
  if (uLvB.y > 0.0) {
    // (toffee broken: uneven straight-walled pieces (glsl/crack.ts), each face a conchoidal fracture, a shallow shell
    // scooped from a point near one edge where the break began, rippled with concentric Wallner lines that fade away
    // from it, and tilted its own way, so neighbouring faces meet in sharp steps rather than grooves; a few pieces
    // stand up as sharp shards; hairline cracks between some)
    vec2 o;
    float n2;
    float rg = vnoise3(vec3(q * 3.0, 3.0)) - 0.5;
    vec2 cq = q * 0.85 + 0.55 * vec2(vnoise3(vec3(q * 0.45, 1.0)), vnoise3(vec3(q * 0.45, 2.0))) + 0.1 * vec2(rg, -rg);
    vec4 S = ckCell(cq, 0.95, 0.25, 5.1, o, n2);
    float a = 6.2832 * fract(S.z * 3.7), sh = step(0.86, fract(S.z * 9.3));
    vec2 dir = vec2(cos(a), sin(a));
    vec2 org = o + 0.55 * dir;
    float r = length(org);
    float shell = (0.45 + 0.35 * fract(S.z * 5.9)) * r * r;
    float tilt = (0.12 + 0.35 * sh) * dot(-o, dir) + 0.1 * (S.z - 0.5);
    float rip = sin(r * 60.0 + 6.0 * fract(S.z * 3.3) + 10.0 * rg) * exp(-r * 4.0) * smoothstep(-0.2, 0.4, dot(org, dir) / max(r, 1e-3)) * (1.0 - smoothstep(0.2, 0.6, qpx * 18.0));
    float crack = (1.0 - smoothstep(0.003, 0.008 + qpx * 0.9, S.x)) * step(0.8, fract((S.z + S.w) * 4.7));
    float Hf = 0.55 + tilt + shell + 0.2 * sh + 0.008 * rip + 0.06 * (flow - 0.5);
    H = mix(H, Hf, uLvB.y);
    mic = 0.1 * uLvB.y * rip;
    c.a = mix(1.0, pil, uLvB.z) * mix(1.0, dpSat(0.35 + 1.6 * (Hf - 0.55)), uLvB.y); c.b = crack * uLvB.y; c.c = rip; c.id = S.z;
  } else {
    vec2 o;
    vec4 S = lvCell2(q * 0.9 + 0.25 * vec2(vnoise3(vec3(q, 1.0)), vnoise3(vec3(q, 2.0))), o);
    float wall = 0.5 * (S.y - S.x);
    float crack = 1.0 - smoothstep(0.004, 0.012 + qpx * 0.9, wall);
    float a = 6.2832 * fract(S.z * 3.7);
    float tilt = 0.22 * dot(o, vec2(cos(a), sin(a))) + 0.12 * (S.z - 0.5);
    float conch = sin(wall * 90.0 + 4.0 * vnoise3(vec3(q * 3.0, S.z * 9.0))) * exp(-wall * 14.0) * (1.0 - smoothstep(0.2, 0.6, qpx * 25.0));
    H = mix(H, H + tilt - 0.5 * crack - 0.08 * smoothstep(0.06, 0.0, wall), uLvB.y);
    c.a = mix(1.0, pil, uLvB.z) * mix(1.0, smoothstep(0.0, 0.08, wall), uLvB.y); c.b = crack * uLvB.y; c.c = conch; c.id = S.z;
    mic = 0.12 * uLvB.y * conch;
  }
  // (pinholes where bubbles broke the surface: a cast or cut face only; a fresh fracture runs past them)
  float pin = 0.0;
  if (uLvB.y <= 0.0) {
    vec4 P = dpCell4(p * k * 11.0 + 3.0);
    pin = smoothstep(0.17, 0.08, P.x) * step(1.0 - 0.3 * uLvB.x, P.z) * (1.0 - smoothstep(0.2, 0.6, qpx * 11.0));
  }
  c.h = vec2(H, 0.5 + mic - 0.5 * pin + 0.03 * (vnoise3(p * k * 5.0) - 0.5));
#elif defined(CF_BUTTER)
  // (knife strokes side by side across v, each scooped, wandering, running a length along x and ending in a lip;
  // chatter across each; sharp crests where two meet; the block's face between, finely pored)
  float block = dpLumps(p * k * 0.4, px * k * 0.4);
  float sv = q.y * 0.65 + 1.3 * vnoise3(vec3(q.x * 0.3, 1.0, 2.0)) + 0.15 * vnoise3(vec3(q * 0.8, 3.0)), row = floor(sv), fs = sv - row;
  float hr = hash31(vec3(row, 2.0, 3.0));
  float sx = q.x * 0.3 + 6.0 * hr, t = fract(sx), hs = hash31(vec3(row, floor(sx), 5.0));
  float on = step(1.0 - uLvB.x, hs) * smoothstep(0.0, 0.08, t);
  float scoop = lsq(2.0 * fs - 1.0);
  float crest = 1.0 - smoothstep(0.0, 0.06 + qpx, min(fs, 1.0 - fs));
  float lip = smoothstep(0.78, 0.95, t) * (1.0 - smoothstep(0.95, 1.0, t)) * (0.6 + 0.6 * lsq(2.0 * fs - 1.0));
  float chat = sin(6.2832 * (q.x * 6.0 + 0.6 * vnoise3(vec3(q * 1.5, 4.0)))) * (1.0 - smoothstep(0.2, 0.6, qpx * 6.0));
  c.a = on; c.b = crest * on; c.c = lip * on; c.e = vec3(fs, t, 0.0);
  c.h = vec2(0.55 + 0.35 * (block - 0.5) + on * (0.3 * (scoop - 0.5) + 0.12 * crest + 0.3 * lip),
             0.5 + on * 0.12 * uLvB.y * chat + (1.0 - on) * 0.35 * (dpGrit(p * k * 25.0, qpx * 25.0) - 0.5));
#elif defined(CF_MARZIPAN)
  // (soft pressed lumps; soft round dents where it was pressed with a thumb or a tool, each its own size; a few short,
  // shallow cracks where the skin dried, only in patches, from a crack net (glsl/crack.ts) whose later generation
  // stays shut; the fine sugar-and-almond grain; flecks of skin)
  float lump = dpLumps(p * k * 0.6, px * k * 0.6);
  vec2 dO;
  vec4 D = lvCell2(q * 1.3 + 4.0, dO);
  float dent = step(0.4, fract(D.z * 7.7)) * smoothstep(0.0, 1.0, dpSat(1.0 - D.x / (0.3 + 0.2 * fract(D.z * 3.1)))) * smoothstep(0.0, 0.25, D.y - D.x);
  // (the crack net searched only inside the patches where there are cracks: they are large, so the branch costs
  // little)
  float patchy = smoothstep(0.55, 0.75, vnoise3(vec3(q * 0.8, 6.0))), crk = 0.0;
  if (patchy * uLvB.y > 0.0) {
    vec4 N = ckNet(q * 1.4 + 3.0, 2.0, 0.0);
    float cw = 0.004 + 0.012 * uLvB.y * lump;
    crk = uLvB.y * patchy * smoothstep(cw + 0.02 + qpx * 1.4, cw * 0.3, N.x / 1.4) * (1.0 - smoothstep(0.15, 0.5, qpx * 2.5));
  }
  float grain = dpGrit(p * k * 35.0, qpx * 35.0);
  float sug = mix(0.5, vnoise3(p * k * 90.0), 1.0 - smoothstep(0.2, 0.6, qpx * 90.0));
  vec2 o;
  vec4 S = lvCell2(pl * k * 12.0 + 3.0, o);
  float sk = uLvB.z * smoothstep(0.22, 0.12, length(lvRot(o, S.z * 6.28) * vec2(1.0, 2.2))) * step(0.55, S.z) * (1.0 - smoothstep(0.2, 0.6, qpx * 12.0));
  c.a = crk; c.b = sk; c.e = vec3(grain, lump, dent);
  c.h = vec2(0.55 + 0.5 * (lump - 0.5) - 0.35 * dent - 0.2 * crk, 0.5 + 0.5 * uLvB.x * (grain - 0.5) + 0.25 * uLvB.x * (sug - 0.5) + 0.15 * sk);
#elif defined(CF_ICING)
  // (rows of shell piping along x, a row a unit up: each shell a round head and a tapering tail, the next shell's
  // head lying over the last one's tail, grooved by the star tip's teeth; the coat between smooth, crazed in places)
  float row = floor(q.y), fy = fract(q.y) - 0.5;
  float hr = hash31(vec3(row, 1.0, 1.0));
  float bx = q.x * 2.2 + 3.0 * hr;
  float bead = 0.0, bt = 0.0, bv = 0.0;
  for (int j = 0; j < 2; j++) {
    float t = fract(bx) + float(j);
    float hb = hash31(vec3(row, floor(bx) - float(j), 2.0));
    float W = 0.34 * (0.9 + 0.2 * hb) * (t < 0.35 ? sqrt(dpSat(1.0 - lsq((0.35 - t) / 0.35))) : pow(dpSat(1.0 - (t - 0.35) / 1.25), 0.8));
    float u = fy / max(W, 1e-3);
    if (abs(u) >= 1.0 || W < 1e-3) continue;
    float pr = sqrt(1.0 - u * u) * (1.0 - 0.45 * smoothstep(0.35, 1.6, t)) * (2.0 - float(j)) * 0.5 + (1.0 - float(j)) * 0.5;
    if (pr > bead) { bead = pr; bt = t; bv = u; }
  }
  bead *= uLvB.x;
  float teeth = 1.0 - 0.22 * abs(sin(3.1416 * (bv * 2.5 + 0.6 * bt))) * (1.0 - smoothstep(0.2, 0.6, qpx * 12.0));
  vec4 C = dpCellWarped(p + 2.0, k * 1.5);
  float crk = uLvB.y * (1.0 - smoothstep(0.0, 0.012 + qpx * 1.5, C.y - C.x)) * step(bead, 0.02) * (1.0 - smoothstep(0.15, 0.5, qpx * 1.5));
  c.a = bead; c.b = crk; c.c = bt; c.e = vec3(bv, 0.0, 0.0);
  c.h = vec2(0.3 + 0.12 * (vnoise3(vec3(q * 0.4, 3.0)) - 0.5) + 0.65 * bead * teeth - 0.25 * crk, 0.5 + 0.06 * (vnoise3(p * k * 9.0) - 0.5));
#elif defined(CF_JELLY)
  // (broad moulded flutes, a little uneven; otherwise smooth)
  float fl = 0.5 + 0.5 * cos(6.2832 * (q.x + 0.15 * vnoise3(vec3(q * 0.5, 1.0))));
  c.a = fl;
  c.h = vec2(0.5 + 0.35 * uLvB.x * (sqrt(fl) - 0.6) + 0.15 * (dpLumps(p * k * 0.3, px * k * 0.3) - 0.5), 0.5 + 0.02 * (vnoise3(p * k * 4.0) - 0.5));
#elif defined(CF_COMB)
  // (hexagonal cells, centres on a lattice a pitch of 1 across and sqrt 3 up, two to the repeat; thin walls; caps,
  // honey to its own level in each open cell, the meniscus climbing the wall; empty cells deep)
  vec2 r = vec2(1.0, 1.7320508), hh = 0.5 * r;
  vec2 ga = mod(q, r) - hh, gb = mod(q - hh, r) - hh;
  vec2 g = dot(ga, ga) < dot(gb, gb) ? ga : gb;
  vec2 cc = q - g, id = floor(vec2(cc.x * 2.0, cc.y / 0.8660254) + 0.5);
  float hd = max(abs(g.x), dot(abs(g), vec2(0.5, 0.8660254)));
  float e = 0.5 - hd, rad = hd / 0.5;
  float tw = 0.018 + 0.04 * uLvB.z;
  float wall = 1.0 - smoothstep(tw, tw + 0.02 + qpx, e);
  float hc = hash31(vec3(id, 1.3));
  float capped = step(hc, uLvB.x);
  float capH = 0.84 + 0.09 * sqrt(dpSat(1.0 - rad * rad)) + 0.03 * (vnoise3(vec3(q * 7.0, hc * 10.0)) - 0.5);
  float lvl = uLvB.y * (0.25 + 0.75 * fract(hc * 7.1)) * step(0.12, fract(hc * 3.9));
  float floorH = 0.05 + 0.06 * rad;
  float hy = floorH + (0.82 - floorH) * lvl + 0.06 * smoothstep(0.12, 0.0, e) * step(0.02, lvl);
  float inner = capped > 0.5 ? capH : max(floorH, hy);
  c.a = wall; c.b = capped; c.c = step(0.02, lvl) * (1.0 - capped); c.id = hc; c.e = vec3(rad, lvl, e);
  c.h = vec2(mix(inner, 1.0 - 0.03 * smoothstep(tw, 0.0, e), wall), 0.5 + 0.1 * capped * (1.0 - wall) * (vnoise3(vec3(q * 14.0, 2.0)) - 0.5));
#endif
  lvLast = c;
  return c;
}
vec2 lvHeight(vec3 p, float px) { return lvAt(p, px).h; }
`;

/** Solid lvColour(p, px, crevice, n, v): the colour, roughness and metal at p, the glint and the glow. */
export const CONFECTION_COLOUR = /* glsl */ `
Solid lvColour(vec3 p, float px, float crevice, vec3 n, vec3 v) {
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
  Lv c = lvAt(p, px);
  Solid s = solidInit(uLvK0, uLvC.x);
  float tone = vnoise3(p * k * 1.1 + 7.0) - 0.5;
  float fine = mix(0.5, vnoise3(p * k * 40.0), 1.0 - smoothstep(0.2, 0.6, qpx * 40.0)) - 0.5;
  float thin = 1.0 - abs(dot(n, v));
  vec3 rv = refract(-v, n, 0.67);
  float dust = 0.0;
#if defined(CF_CHOCOLATE)
  // (glossy faces; bloom greyish in blotches and streaks, more along the edges; the broken face matte and a shade
  // paler; a dusting of cocoa if asked)
  vec3 col = uLvK0 * (1.0 + 0.12 * tone * var + 0.05 * fine);
  float bl = uLvB.y * dpSat(smoothstep(0.5, 0.8, vnoise3(p * k * 0.7 + 3.0) + 0.35 * (vnoise3(vec3(lvPlane(p) * k * vec2(5.0, 0.8), 2.0)) - 0.5)) + 0.5 * (1.0 - c.a));
  col = mix(col, uLvK1 * (0.9 + 0.2 * fine), 0.75 * bl * (1.0 - c.b));
  col = mix(col, uLvK2 * (1.0 + 0.3 * fine), c.b);
  s.color = col * (1.0 - 0.3 * crevice);
  s.rough = mix(uLvC.x, 0.65, max(bl * (1.0 - c.b), c.b));
  dust = fdDust(p, c.h.x, crevice, px);
#elif defined(CF_CARAMEL)
  // (deep amber where thick, paler gold where thin: the shoulders, the shards' edges, the grazing view; bubbles at
  // depth, their rims bright; the cracks dark; light carried through it)
  float th = dpSat(0.65 * (1.0 - c.a) + 0.5 * thin * thin);
  vec3 col = mix(uLvK0, uLvK1, th) * (1.0 + 0.1 * tone * var);
  vec2 bb = fdBubbles(p, rv, k * 9.0, uLvB.x, px);
  col = mix(col, mix(col * 1.25, uLvK2, 0.55), bb.y * 0.45);
  col = mix(col, uLvK2, bb.x * 0.5);
  col *= 1.0 - 0.7 * c.b;
  s.color = col;
  s.rough = uLvC.x + 0.1 * c.b;
  lvGlowK = uLvK3 * uLvA.z * (0.3 + 0.7 * th) * (1.0 - c.b);
#elif defined(CF_BUTTER)
  // (pale yellow; the smeared faces a shade deeper and satin; the crests and lips paler where the knife scuffed them;
  // the block's face matte)
  vec3 col = uLvK0 * (1.0 + 0.06 * tone * var + 0.04 * fine);
  col = mix(col, uLvK2, 0.5 * c.a * (1.0 - c.b));
  col = mix(col, uLvK1, 0.6 * max(c.b, c.c));
  s.color = col * (1.0 - 0.15 * crevice);
  s.rough = mix(0.62, uLvC.x, c.a) + 0.1 * c.b;
  lvGlowK = uLvK3 * uLvA.z * (0.5 + 0.5 * thin);
#elif defined(CF_MARZIPAN)
  // (cream, mottled a little, a shade deeper in the dents; flecks of almond skin; the cracks a shade darker)
  vec3 col = uLvK0 * (1.0 + 0.1 * tone * var + 0.08 * (c.e.x - 0.5) + 0.04 * fine - 0.05 * c.e.z);
  col = mix(col, uLvK1, 0.8 * c.b);
  col *= 1.0 - 0.25 * c.a;
  s.color = col * (1.0 - 0.15 * crevice);
  s.rough = uLvC.x;
  dust = fdDust(p, c.h.x, crevice, px);
#elif defined(CF_ICING)
  // (white or pastel, the piping a hair brighter; the crazing grey; a few sugar crystals glint)
  vec3 col = uLvK0 * (1.0 + 0.04 * tone * var + 0.03 * fine);
  col = mix(col, uLvK0 * 1.04, smoothstep(0.0, 0.3, c.a));
  col = mix(col, uLvK1, 0.7 * c.b);
  s.color = col * (1.0 - 0.15 * crevice);
  s.rough = mix(uLvC.x, uLvC.x + 0.15, smoothstep(0.0, 0.3, c.a));
  grGlint(p, n, k * 60.0, 0.15, px);
  lvGlowK = uLvK3 * uLvA.z * 0.4;
#elif defined(CF_JELLY)
  // (deep where thick, bright at the rim where the path through is short; bubbles; the glow from inside)
  vec3 col = mix(uLvK0, uLvK1, dpSat(thin * thin * 0.9 + 0.15 * c.a)) * (1.0 + 0.08 * tone * var);
  vec2 bb = fdBubbles(p, rv, k * 7.0, uLvB.y, px);
  col = mix(col, uLvK2, bb.x * 0.55 + bb.y * 0.1);
  s.color = col;
  s.rough = uLvC.x;
  lvGlowK = uLvK3 * uLvA.z * (0.35 + 0.65 * thin);
#elif defined(CF_COMB)
  // (the walls pale wax, translucent; caps paler and matte, wrinkled; honey amber, deeper the deeper it stands,
  // glossy; the empty cells' insides darker wax)
  float rad = c.e.x, lvl = c.e.y;
  vec3 wax = uLvK1 * (1.0 + 0.1 * tone * var + 0.05 * fine);
  vec3 honey = mix(uLvK0 * 1.35, uLvK0 * 0.75, lvl) * (1.0 + 0.08 * fract(c.id * 7.0));
  vec3 col = c.c > 0.5 ? mix(honey, wax, 0.3 * smoothstep(0.75, 1.0, rad)) : wax * (0.75 + 0.2 * rad);
  col = mix(col, uLvK2 * (1.0 + 0.08 * fine), c.b);
  col = mix(col, wax, c.a);
  s.color = col * (1.0 - 0.35 * crevice);
  s.rough = c.c > 0.5 ? mix(uLvC.x, 0.45, c.a) : mix(0.42, 0.6, c.b);
  lvGlowK = uLvK3 * uLvA.z * mix(0.25, 1.0, c.c * (1.0 - c.a)) * (0.5 + 0.5 * thin);
#endif
  // (a dusting: cocoa on chocolate, icing sugar on marzipan)
  s.color = mix(s.color, uLvK3 * (0.92 + 0.16 * fine), dust);
  s.rough = mix(s.rough, 0.95, dust);
  return s;
}
`;
