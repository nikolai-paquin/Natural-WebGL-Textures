// Rope, twine, basketry and netting: three-strand laid rope (on the knot, in its UVs), two-ply twine wound in turns,
// a willow basket's randing, a plaited rush mat and a knotted fishing net (on the drape, cut through). Worked out in
// the object's own coordinates (LIVING, NOISE3 and the depth layer's DEPTH_PARS first), in the plane
// q = (x + 0.7 z, y - 0.45 z) turned to the direction, or in the mesh's UVs (rope, net); their relief drawn by the
// shared depth layer.
// Uniforms (living/material.ts, packed by cordage/params.ts): uLvA (features per unit, variation, -, -), uLvB (the
// kind's four fields), uLvC (roughness, translucency, -, -), uLvD (direction as cos, sin; -, -); colours uLvK0 (the
// body) to uLvK3.
// One define names the kind: CD_ROPE, CD_TWINE, CD_WICKER, CD_MAT, CD_NET.
//
// Where the looks come from:
//  - Laid rope: fibres twisted into yarns, yarns twisted the other way into strands, and three strands laid the
//    first way again into rope, so each level's twist locks the next ("hawser-laid", right-hand lay: Ashley, "The
//    Ashley Book of Knots", 1944, ch. 1; Himmelfarb, "The Technology of Cordage Fibres and Rope", 1957). On the
//    knot's tube the strands are helices whose phase is the angle round times three plus the length times the lay,
//    so they close round the tube; across each strand a round profile and deep valleys between; the yarns as finer
//    grooves leaning the other way; stray fibres as a fuzz (three's sheen) and fine streaks.
//  - Twine: two plies twisted together, thin and hairy, here wound in close turns as on a spool or a card, each turn
//    a little off the last.
//  - Willow randing: round rods woven in front of one stake and behind the next, each row starting one stake on, so
//    the rods weave in and out and the stakes show as ribs (Wright, "The Complete Book of Baskets and Basketry",
//    1977; Gabriel & Goymer, "The Complete Book of Basketry Techniques", 1991). Willow rods taper, and a new one
//    starts where the last ends; buff (peeled), brown (boiled) and green-grey (unpeeled) rods with buds.
//  - Plaited mat: flat strips of rush or seagrass plaited on the diagonal in a two-over, two-under twill, each strip
//    arching over the two it crosses and dipping under the next two; fine fibres along each strip; strips each their
//    own green to straw tone as the rush dried.
//  - Fishing net: twine knotted into diamond meshes with sheet bends at each crossing (Garner, "How to Make and Set
//    Nets", 1962), the knot a lump four times the twine's width; the meshes open, so the cut lets the light through;
//    here and there a bar broken, its ends frayed.
// Written for this project from the sources cited; no third-party shader code.

import { LIVING } from './living';

/** Lv lvAt(p, px): the kind's shapes, kept for the colour; lvHeight; lvCut for the net. */
export const CORDAGE_HEIGHT = /* glsl */ `${LIVING}
float cdLine(float d, float w, float f) { return (1.0 - smoothstep(w, w + f + 1e-5, abs(d))) * min(1.0, w / max(f * 0.5, 1e-5)); }
// A cord seen from the side: x across it -1..1, s along it (in its own units), n plies twisted, twist plies per unit
// along: the height (a round profile per ply, grooves between), the ply's number and the fibre streaks along it.
vec3 cdCord(float x, float s, float n, float twist, float seed, float f) {
  float ph = (x * 0.5 + 0.5) * n * 0.5 + s * twist;
  float c = fract(ph), id = floor(ph);
  float px = (c - 0.5) * 2.0;
  float body = sqrt(dpSat(1.0 - x * x));
  float ply = sqrt(dpSat(1.0 - px * px));
  float fib = vnoise3(vec3(c * 6.0 + s * twist * 3.0, s * 4.0, seed + mod(id, n) * 7.0));
  fib = mix(0.5, fib, 1.0 - smoothstep(0.3, 0.8, f * twist * 6.0));
  float groove = mix(ply, 0.7, smoothstep(0.3, 0.8, f * twist * n));
  return vec3(body * (0.65 + 0.35 * groove), mod(id, n), fib);
}
Lv lvAt(vec3 p, float px) {
  if (vec4(p, px) == lvKey) return lvLast;
  lvKey = vec4(p, px);
  Lv c = lvNew();
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
#if defined(CD_ROPE)
  // (in the knot's UVs: u along, v round, 1.5 round; three strands, helices that close round the tube)
  float u = p.x, v = p.y;
  float N = 3.0, ph = v / 1.5 * N + u * k;
  float sc = fract(ph), sid = mod(floor(ph), N);
  float x = (sc - 0.5) * 2.0;
  float prof = 1.0 - x * x;
  // (the yarns in each strand, leaning the other way)
  float yph = sc * 4.0 - u * k * 5.0;
  float yc = fract(yph), yid = floor(yph);
  float yarn = sqrt(dpSat(1.0 - lsq((yc - 0.5) * 2.0)));
  float f = px * k * 8.0;
  yarn = mix(yarn, 0.7, smoothstep(0.3, 0.8, f));
  float fib = vnoise3(vec3(yc * 5.0 + u * k * 2.0, (u * 0.7 + v * 0.7) * 30.0, sid * 3.0 + yid));
  fib = mix(0.5, fib, 1.0 - smoothstep(0.3, 0.8, px * 30.0 * k));
  float hair = uLvB.x * smoothstep(0.8, 0.95, vnoise3(vec3(u * 15.0 + v * 15.0, (u - v) * 220.0, 2.0))) * (1.0 - smoothstep(0.3, 0.8, px * 220.0));
  c.a = prof; c.b = sid; c.c = yarn; c.id = fract(sid * 0.37 + yid * 0.113); c.e = vec3(fib, hair, x);
  c.h = vec2(0.15 + 0.7 * prof + 0.12 * (yarn - 0.7) * prof, 0.5 + 0.35 * (yarn - 0.7) * prof + 0.15 * (fib - 0.5) + 0.1 * hair);
#elif defined(CD_TWINE)
  // (turns of two-ply twine across, each a little off the last, a few lying across the rest)
  vec2 q = lvTurn(lvPlane(p)) * k;
  float wob = 0.12 * (vnoise3(vec3(q.x * 0.15, floor(q.y), 1.0)) - 0.5);
  float row = floor(q.y + wob), fy = fract(q.y + wob);
  float x = (fy - 0.5) * 2.0 / 0.9;
  vec3 cd = cdCord(clamp(x, -1.0, 1.0), q.x, 2.0, 1.3 + 0.2 * uLvB.x, row, qpx);
  float on = step(abs(x), 1.0);
  float H = on * (0.3 + 0.45 * cd.x), ply = cd.y, fib = cd.z, id = row;
  // (a turn laid across the others, higher)
  float cross_ = 0.0;
  if (uLvB.y > 0.0) {
    float cr = q.x * 0.35 + q.y * 0.94, ci = floor(cr / 4.0), cf = fract(cr / 4.0) * 4.0 - 2.0;
    float keep = step(hash31(vec3(ci, 3.0, 1.0)), uLvB.y);
    float xc = cf / 0.9;
    if (keep > 0.5 && abs(xc) < 1.0) {
      vec3 c2 = cdCord(xc, q.x * 0.94 - q.y * 0.35, 2.0, 1.4, ci + 50.0, qpx);
      float h2 = 0.55 + 0.4 * c2.x;
      if (h2 > H) { H = h2; ply = c2.y; fib = c2.z; id = ci + 50.0; cross_ = 1.0; }
    }
  }
  float hair = uLvB.z * smoothstep(0.8, 0.95, vnoise3(vec3(q.x * 30.0 + q.y * 8.0, q.y * 30.0 - q.x * 8.0, 4.0))) * (1.0 - smoothstep(0.3, 0.8, qpx * 30.0));
  c.a = H; c.b = ply; c.c = fib; c.id = fract(id * 0.618); c.e = vec3(hair, cross_, on);
  c.h = vec2(0.15 + 0.75 * H + 0.04 * (dpLumps(p, px) - 0.5), 0.5 + 0.2 * (fib - 0.5) + 0.2 * hair);
#elif defined(CD_WICKER)
  // (stakes up, rows of round rods across, each row in front of one stake and behind the next, starting one on)
  vec2 q = lvTurn(lvPlane(p)) * k;
  float rowH = 0.55 * (0.8 + 0.4 * uLvB.x);
  float ry = q.y / rowH, row = floor(ry), fy = fract(ry);
  float sx = q.x + 0.5;
  float inout_ = cos(3.1416 * sx + 3.1416 * mod(row, 2.0));
  // (a rod tapers along its length; the next starts where it ends)
  float rodL = 3.5 + 1.5 * hash31(vec3(row, 1.0, 1.0));
  float rs = (q.x + hash31(vec3(row, 2.0, 1.0)) * 7.0) / rodL, rid = floor(rs), rt = fract(rs);
  float thick = (0.92 - 0.25 * rt) * (0.9 + 0.2 * hash31(vec3(row, rid, 3.0)));
  float x = (fy - 0.5) * 2.0 / thick;
  float prof = sqrt(dpSat(1.0 - x * x));
  float on = step(abs(x), 1.0);
  // (the stake: a rib showing between the rows where the rod passes behind it)
  float sd = abs(fract(sx) - 0.5) * 2.0;
  float stake = sqrt(dpSat(1.0 - lsq(sd / 0.35)));
  float bud = smoothstep(0.85, 0.95, vnoise3(vec3(q.x * 3.0, row, 5.0))) * smoothstep(0.6, 0.0, abs(x));
  float fib = vnoise3(vec3(q.x * 1.5, fy * 8.0, row * 3.0 + rid));
  fib = mix(0.5, fib, 1.0 - smoothstep(0.3, 0.8, qpx * 8.0));
  float H = on * (0.4 + 0.18 * inout_ + 0.28 * prof * thick);
  float S = 0.2 + 0.25 * stake;
  float isStake = step(H, S);
  H = max(H, S);
  c.a = prof; c.b = isStake; c.c = rt; c.id = hash31(vec3(row, rid, 9.0)); c.e = vec3(fib, bud, inout_);
  c.h = vec2(0.1 + 0.8 * H, 0.5 + 0.15 * (fib - 0.5) + 0.25 * bud);
#elif defined(CD_MAT)
  // (strips on the two diagonals in a 2/2 twill; the top strip arches over its crossings; fibres along it)
  vec2 q = lvTurn(lvPlane(p)) * k;
  float s1 = (q.x + q.y) * 0.70711, s2 = (q.x - q.y) * 0.70711;
  float i = floor(s1), j = floor(s2);
  float aTop = step(mod(i + j, 4.0), 1.5);
  // (the top strip: its across coordinate, along coordinate and number)
  float across = aTop > 0.5 ? fract(s1) : fract(s2);
  float along = aTop > 0.5 ? s2 : s1;
  float sid = aTop > 0.5 ? i : j + 1000.0;
  float x = (across - 0.5) * 2.0;
  float gw = 0.97 - 0.12 * uLvB.y;
  float on = step(abs(x), gw);
  // (arching over the two strips it crosses: highest between them, lowest where it dives under)
  float other = aTop > 0.5 ? s2 : s1, oi = floor(other), base = aTop > 0.5 ? i : j;
  float arch = sin(3.1416 * clamp(fract((other - (oi - mod(oi + base, 2.0))) / 2.0), 0.0, 1.0));
  float flat_ = sqrt(dpSat(1.0 - lsq(x / gw))) * 0.3 + 0.7 * smoothstep(gw, gw * 0.7, abs(x));
  float fib = vnoise3(vec3(along * 3.0, across * 18.0, sid * 3.0)) * 0.6 + 0.4 * vnoise3(vec3(along * 8.0, across * 40.0, sid * 3.0));
  fib = mix(0.5, fib, 1.0 - smoothstep(0.3, 0.8, qpx * 30.0));
  c.a = on; c.b = flat_; c.c = fib; c.id = hash31(vec3(sid, 4.0, 1.0)); c.e = vec3(aTop, x, arch);
  c.h = vec2(0.25 + on * (0.4 + 0.1 * flat_ + 0.2 * pow(arch, 0.5)), 0.5 + 0.2 * (fib - 0.5) * on - 0.25 * (1.0 - on));
#elif defined(CD_NET)
  // (in the drape's UVs: a diamond mesh of twine, a knot at each crossing; some bars broken; e.x the cut)
  vec2 uv = p.xy;
  float a = (uv.x + uv.y) * k, b = (uv.x - uv.y) * k;
  vec2 ab = vec2(a, b) + 0.06 * vec2(vnoise3(vec3(uv * 3.0, 1.0)), vnoise3(vec3(uv * 3.0, 2.0)));
  vec2 fc = fract(ab + 0.5) - 0.5;
  vec2 dd = abs(fc) / k * 0.70711;
  float w = 0.0045 + 0.004 * uLvB.x;
  // (which bar: its two knots' cells; a broken one keeps short frayed stubs by its knots)
  vec2 ci = floor(ab + 0.5);
  float alongA = fract(ab.y) , alongB = fract(ab.x);
  float brokeA = step(hash31(vec3(ci.x, floor(ab.y), 5.0)), uLvB.y * 0.12);
  float brokeB = step(hash31(vec3(floor(ab.x), ci.y, 7.0)), uLvB.y * 0.12);
  float stubA = 1.0 - brokeA * smoothstep(0.25, 0.32, min(alongA, 1.0 - alongA));
  float stubB = 1.0 - brokeB * smoothstep(0.25, 0.32, min(alongB, 1.0 - alongB));
  float fray = 1.0 + 1.5 * (brokeA + brokeB) * vnoise3(vec3(uv * 300.0, 3.0));
  float barA = (1.0 - smoothstep(w * 0.8, w * fray, dd.x)) * stubA;
  float barB = (1.0 - smoothstep(w * 0.8, w * fray, dd.y)) * stubB;
  float kd = length(dd);
  float knot = 1.0 - smoothstep(w * 1.8, w * 2.4, kd);
  // (the twine's two plies, along each bar)
  float sA = ab.y / k, sB = ab.x / k;
  float plyA = 0.5 + 0.5 * sin((dd.x / w) * 2.0 + sA * 900.0 * 0.7);
  float plyB = 0.5 + 0.5 * sin((dd.y / w) * 2.0 + sB * 900.0 * 0.7);
  float f = px / w;
  plyA = mix(plyA, 0.5, smoothstep(0.2, 0.6, f)); plyB = mix(plyB, 0.5, smoothstep(0.2, 0.6, f));
  float hA = barA * sqrt(dpSat(1.0 - lsq(dd.x / w))) * (0.7 + 0.3 * plyA);
  float hB = barB * sqrt(dpSat(1.0 - lsq(dd.y / w))) * (0.7 + 0.3 * plyB);
  float hK = knot * (0.8 + 0.4 * sqrt(dpSat(1.0 - lsq(kd / (w * 2.4))))) * (0.85 + 0.3 * vnoise3(vec3(uv * 200.0, 1.0)));
  float H = max(max(hA, hB), hK);
  float cover = max(max(barA, barB), knot);
  c.a = H; c.b = knot; c.c = max(plyA * barA, plyB * barB); c.id = hash31(vec3(ci, 2.0)); c.e = vec3(cover - 0.5, brokeA + brokeB, 0.0);
  c.h = vec2(0.5 + 0.2 * (vnoise3(vec3(uv * 2.0, 5.0)) - 0.5), 0.3 + 0.6 * H);
#endif
  lvLast = c;
  return c;
}
vec2 lvHeight(vec3 p, float px) { return lvAt(p, px).h; }
#ifdef CD_NET
float lvCut(vec3 p) { return lvAt(p, 0.0).e.x; }
#endif
`;

/** Solid lvColour(p, px, crevice, n, v): the colour, roughness and fibre direction at p. */
export const CORDAGE_COLOUR = /* glsl */ `
Solid lvColour(vec3 p, float px, float crevice, vec3 n, vec3 v) {
  float k = uLvA.x, var = uLvA.y;
  Lv c = lvAt(p, px);
  Solid s = solidInit(uLvK0, uLvC.x);
  vec3 col = uLvK0;
  float rough = uLvC.x;
  float mot = vnoise3(p * 2.0 + 3.0) * 0.6 + 0.4 * vnoise3(p * 7.0);
#if defined(CD_ROPE)
  // (each strand its own shade, the yarns' grooves darker, fibre streaks, stray hairs paler; valleys dark)
  col = uLvK0 * (0.9 + 0.18 * var * (fract(c.b * 0.61 + 0.2) - 0.5) * 2.0) * (0.8 + 0.35 * c.e.x) * (0.75 + 0.25 * c.c);
  col = mix(col, uLvK1, 0.3 * smoothstep(0.55, 0.85, mot));
  col = mix(uLvK3, col, smoothstep(0.0, 0.5, c.a));
  col = mix(col, uLvK2, 0.6 * c.e.y);
  // (the strand runs round the tube and along it: its highlight drawn out that way, in the UVs)
  s.dir = normalize(vec3(1.0, 0.6, 0.0));
  s.aniso = 0.4;
#elif defined(CD_TWINE)
  // (the two plies a shade apart; hairs paler; gaps between turns dark)
  col = uLvK0 * (0.85 + 0.15 * c.b + 0.15 * var * (c.id - 0.5)) * (0.8 + 0.35 * c.c);
  col = mix(col, uLvK1, 0.25 * smoothstep(0.5, 0.85, mot));
  col = mix(uLvK3, col, smoothstep(0.05, 0.35, c.a));
  col = mix(col, uLvK2, 0.5 * c.e.x);
  s.dir = vec3(uLvD.xy, 0.0);
  s.aniso = 0.3;
#elif defined(CD_WICKER)
  // (rods buff, brown or green-grey by the row's rod; darker toward their butts; buds dark; stakes behind darker)
  float h = c.id;
  vec3 rod = h < 0.75 ? uLvK0 : h < 0.92 ? uLvK1 : uLvK2;
  rod *= (0.85 + 0.25 * var * fract(h * 7.3)) * (0.8 + 0.3 * c.e.x) * (0.85 + 0.15 * c.c);
  rod *= 0.65 + 0.35 * c.a;
  rod = mix(rod, uLvK1 * 0.6, 0.6 * c.e.y);
  rod *= 0.85 + 0.15 * c.e.z;
  col = mix(rod, uLvK0 * 0.55, c.b);
  col = mix(uLvK3, col, smoothstep(0.0, 0.2, c.a + c.b));
  s.dir = vec3(uLvD.xy, 0.0);
  s.aniso = 0.5;
#elif defined(CD_MAT)
  // (each strip its own green to straw; fibres; the strip under in shadow; gaps dark)
  vec3 st = mix(uLvK0, uLvK1, fract(c.id * 7.3) * var * 1.2) * (0.8 + 0.35 * c.c);
  st *= 0.8 + 0.2 * c.b;
  col = mix(uLvK3, st, c.a);
  float a = c.e.x > 0.5 ? 1.0 : -1.0;
  vec2 d = vec2(0.70711, -0.70711 * a);
  s.dir = vec3(d.x * uLvD.x - d.y * uLvD.y, d.x * uLvD.y + d.y * uLvD.x, 0.0);
  s.aniso = 0.4;
#elif defined(CD_NET)
  // (the twine's tone, knots darker and dirtier, each mesh a shade apart; frayed ends paler)
  col = uLvK0 * (0.85 + 0.25 * c.c) * (0.92 + 0.16 * var * (c.id - 0.5));
  col = mix(col, uLvK1, 0.5 * c.b);
  col = mix(col, uLvK2, 0.25 * smoothstep(0.5, 0.85, mot));
#endif
  s.color = col * (1.0 - 0.3 * crevice);
  s.rough = clamp(rough, 0.04, 1.0);
  return s;
}
`;
