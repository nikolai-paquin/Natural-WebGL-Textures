// Fruit skins: a strawberry's seeds in pits, a watermelon's striped rind, a pineapple's fruitlets, fuzz (kiwi, peach),
// a banana's peel, a pomegranate's leathery skin, a grape's bloom, a pebbled rind (lemon, avocado) and a coconut's
// fibrous husk. Worked out in the object's own coordinates (the studio's fruit: a ball of radius about 1, its stalk up
// +y), or for the banana in the mesh's UVs (v along the peel); LIVING, NOISE3 and the depth layer's DEPTH_PARS first.
// Uniforms as glsl/hide.ts says (living/material.ts). One define names the kind: LV_ACHENE, LV_RIND, LV_FRUITLET,
// LV_FUZZ, LV_BANANA, LV_POMEGRANATE, LV_BLOOM, LV_PEBBLE, LV_HUSK.
//
// The kinds and where their looks come from:
//  - Strawberry: the true fruits (achenes) sit in pits over the swollen receptacle, each pit's rim a little raised, the
//    achene a small hard yellow seed in it; the green calyx at the stalk (Hancock, "Strawberries", 1999). The pits
//    are warped Worley cells, so no lattice shows.
//  - Watermelon rind: dark green stripes along the meridians from stalk to blossom end, their edges ragged as the
//    pattern is laid down cell by cell; a pale yellow ground spot where it lay; a faint netting.
//  - Pineapple: a multiple fruit of some hundred fruitlets ("eyes") packed in two families of spirals, 8 one way and
//    13 the other, consecutive Fibonacci numbers as in every phyllotactic packing (Jean, "Phyllotaxis: A Systemic
//    Study in Plant Morphogenesis", 1994); each fruitlet a low hexagonal boss with a pointed bract at its lower edge
//    and the dried flower's scar in its middle. The two spiral coordinates are whole numbers round the fruit, so the
//    pattern closes on itself.
//  - Fuzz (kiwi, peach): trichomes, short hairs lying over the skin, fine and soft on a peach, coarse and matted on a
//    kiwi, scattering light at grazing angles (three's sheen: Estevez & Kulla, "Production Friendly Microfacet Sheen
//    BRDF", 2017); a peach's red blush over yellow where the sun reached it, and the suture down one side.
//  - Banana peel: fine fibres along its length, the ridges where its faces meet, brown "sugar spots" as it
//    overripens (senescent spotting, the peel's cells browning in small groups) and larger soft bruises.
//  - Pomegranate: a leathery rind faintly faceted by the arils pressing beneath, a red blush over a pinker or
//    yellower ground, pale lenticel dots, sunburnt brown patches, the crown of the calyx at the blossom end.
//  - Grape: a thin translucent skin under a wax bloom of tiny platelets that scatters a pale blue-white, densest seen
//    at a slant and rubbed off where handled (as glsl/organic.ts does for the plum); small corky specks.
//  - Pebbled rind: oil glands sunk in the flavedo, each a dimple between the swellings (a lemon's; Schneider,
//    "The structure of citrus fruits", in Reuther, "The Citrus Industry", 1968), or a Hass avocado's coarse knobbly
//    warts of every size, dark and matt.
//  - Coconut husk: the mesocarp's coir fibres running from stalk to base, coarse and loose, with the three germination
//    pores ("eyes") at the base.
// Written for this project from the sources cited; no third-party shader code.

import { LIVING } from './living';

/** Lv lvAt(p, px): the kind's shapes, kept for the colour; lvHeight. */
export const ORCHARD_HEIGHT = /* glsl */ `${LIVING}
Lv lvAt(vec3 p, float px) {
  if (vec4(p, px) == lvKey) return lvLast;
  lvKey = vec4(p, px);
  Lv c = lvNew();
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
  float th = atan(p.z, p.x), rho = length(p.xz);
#if defined(LV_ACHENE)
  // (the achenes on two families of spirals, parastichies, m running one way round and n the other, consecutive
  // Fibonacci numbers as in any phyllotactic packing (Vogel, "A better way to construct the sunflower head", Math.
  // Biosci. 1979; Jean 1994). X is the angle round, Y the arc down the meridian; A = m (X + Y) / 2 pi and
  // B = n (X - Y) / 2 pi are whole numbers round the fruit, so the lattice closes on itself. Each cell's achene sits a
  // little off its centre; its offset from p is measured on the skin (X shrunk by the radius round), so the dimples
  // stay round toward the poles. Each achene sits in its own dimple; the flesh swells in cushions between them.)
  float m = floor(k * 2.33 + 0.5), n = floor(m * 1.618 + 0.5);
  float Y = asin(clamp(p.y / max(length(p), 1e-3), -1.0, 1.0)), cy = max(cos(Y), 0.05);
  vec2 ab = vec2(m * (th + Y), n * (th - Y)) / 6.2832, cid = floor(ab);
  vec2 cw = cid - vec2(m, n) * floor(cid.x / m);
  float id = hash31(vec3(cw, 5.0));
  vec2 cc = cid + 0.5 + 0.3 * var * (vec2(id, hash31(vec3(cw, 9.0))) - 0.5);
  vec2 sd = 3.14159 * vec2(cc.x / m + cc.y / n, cc.x / m - cc.y / n);
  vec2 d = vec2((th - sd.x) * cy, Y - sd.y);
  // (the nearest neighbour lies pi sqrt2 / n away: the dimple fills most of the way to it)
  float R = 3.14159 * 1.4142 / n * 0.42 * (0.9 + 0.2 * fract(id * 7.7));
  float keep = 1.0 - smoothstep(0.3, 0.9, px / R);
  float dd = length(d * vec2(1.0, 0.85)) / R;
  float pit = (1.0 - smoothstep(0.0, 1.0, dd)) * keep;
  // (the achene: a small teardrop, its point toward the tip, standing up from the dimple's floor)
  float seed = smoothstep(0.42, 0.26, length((d + vec2(0.0, 0.08 * R)) * vec2(1.0, 0.72)) / R) * keep;
  float cushion = smoothstep(0.9, 1.12, dd);
  c.a = pit; c.b = seed; c.c = cushion; c.id = id;
  c.h = vec2(0.6 + 0.1 * (vnoise3(p * 2.2) - 0.5) - 0.5 * uLvB.x * pit + 0.06 * cushion * keep, 0.5 + 0.85 * seed + 0.05 * (vnoise3(p * 90.0) - 0.5) * keep);
#elif defined(LV_RIND)
  // (stripes: the azimuth times their number, wandering down the fruit and ragged at a finer scale)
  float N = floor(k);
  float sv = th / 6.2832 * N + 0.35 * vnoise3(p * 1.6) + 0.18 * (vnoise3(p * 9.0) - 0.5) + 0.08 * (vnoise3(p * 30.0) - 0.5);
  float fs = abs(fract(sv) - 0.5) * 2.0;
  float stripe = smoothstep(0.62 - 0.25 * uLvB.x, 0.5 - 0.25 * uLvB.x, fs);
  float net = 1.0 - smoothstep(0.0, 0.05, dpCellWarped(p, 14.0).y - dpCellWarped(p, 14.0).x);
  c.a = stripe; c.b = net;
  c.h = vec2(0.5 + 0.1 * (vnoise3(p * 1.3) - 0.5), 0.5 + 0.08 * stripe - 0.15 * uLvB.z * net * (1.0 - smoothstep(0.2, 0.6, px * 14.0)));
#elif defined(LV_FRUITLET)
  // (two spiral coordinates, 8 and 13 turns round; their cells are the fruitlets, skewed diamonds made hexagonal by
  // rounding; the bract points down at the lower edge, the flower's scar in the middle)
  float y = p.y * k;
  float a = th / 6.2832 * 8.0 + y, b = th / 6.2832 * 13.0 - y * 1.6;
  vec2 ab = vec2(a, b), cid = floor(ab), f = fract(ab) - 0.5;
  float hx = max(abs(f.x), abs(f.y)) * 0.75 + 0.25 * abs(f.x + f.y);
  float boss = sqrt(dpSat(1.0 - hx / 0.5));
  float bract = smoothstep(0.42, 0.1, length(vec2(f.x + f.y, (f.x - f.y) * 2.2) - vec2(-0.32, 0.0)));
  float scar = smoothstep(0.14, 0.06, length(f + vec2(0.06, 0.06)));
  float id = hash31(vec3(mod(cid, vec2(8.0, 13.0) * 64.0), 3.0));
  c.a = boss; c.b = bract; c.c = scar; c.id = id;
  c.h = vec2(0.25 + 0.6 * boss + 0.1 * (id - 0.5) * var, 0.5 + 0.35 * bract * uLvB.x - 0.4 * scar + 0.06 * (vnoise3(p * 40.0) - 0.5));
#elif defined(LV_FUZZ)
  // (lumps; hairs lying in tufts, each tuft its own way, their streaks fading to the mean once finer than the pixel;
  // the suture: a groove down the meridian at th = 0)
  vec4 T = dpCell4(p * k + 2.0);
  float ang = T.z * 6.2832;
  vec3 dir = vec3(cos(ang), sin(ang) * 0.7, sin(ang) * 0.7);
  float keep = 1.0 - smoothstep(0.2, 0.6, qpx * 6.0);
  float hair = (0.6 * vnoise3(p * k * 3.0 + dir * dot(p, dir) * k * -2.5) + 0.4 * vnoise3(p * k * 1.2 + 9.0)) * keep + 0.5 * (1.0 - keep);
  float sut = uLvB.z * exp(-lsq(th / (0.06 + 0.02 * vnoise3(p * 3.0)))) * smoothstep(0.98, 0.6, abs(p.y));
  c.a = hair; c.b = sut;
  c.h = vec2(0.5 + 0.35 * (dpLumps(p * 0.9, px) - 0.5) * (0.4 + uLvB.x) - 0.5 * sut, 0.5 + 0.9 * uLvB.x * (hair - 0.5));
#elif defined(LV_BANANA)
  // (in the UVs, v along the peel: fibres as fine ridged noise across; one ridge where two faces meet; spots in cells)
  // A peel is five or so long faces meeting at ridges (the carpels' outline: Simmonds, "Bananas", 1966), each face
  // a shallow convex arc across, the ridges standing as sharp creases; on the card three faces run its length, their
  // ridges wandering a little. Fibres (the vascular bundles under the skin) run along it. Sugar spots are senescent
  // patches where a few cells brown together: freckles of every size, gathered in drifts, soft-edged with darker
  // hearts, a little longer along the peel than across; bruises larger, sunk a little.
  vec2 q = p.xy;
  float keep = 1.0 - smoothstep(0.2, 0.6, px * k * 4.0);
  float fib = (0.65 * vnoise3(vec3(q.x * k * 9.0, q.y * k * 0.25, 1.0)) + 0.35 * vnoise3(vec3(q.x * k * 22.0, q.y * k * 0.5, 3.0))) * keep + 0.5 * (1.0 - keep);
  float fx = (q.x + 0.04 * sin(q.y * 1.7 + 0.5)) / 0.5 + 0.1;
  float fi = floor(fx), ff = fract(fx) - 0.5;
  float face = 1.0 - 4.0 * ff * ff;
  float ridge = smoothstep(0.08, 0.0, 0.5 - abs(ff)) * uLvB.z;
  vec2 sq = q * vec2(1.0, 0.75);
  vec4 S = dpCellWarped(vec3(sq, 0.0), k * 3.0);
  float drift = smoothstep(0.35, 0.75, vnoise3(vec3(q * 1.3, 4.0)) * 0.8 + 0.3 * vnoise3(vec3(q * 4.0, 6.0)));
  float dens = uLvB.x * (0.25 + 1.1 * drift);
  float sz = 0.12 + 0.5 * pow(fract(S.z * 3.7), 2.0);
  float sp = step(fract(S.z * 5.3), dens) * smoothstep(sz, sz * 0.35, S.x * (0.85 + 0.4 * vnoise3(vec3(q * k * 9.0, 2.0))));
  vec4 F = dpCell4(vec3(sq * k * 9.0, 1.0));
  float fleck = step(0.6, F.z) * smoothstep(0.22, 0.08, F.x) * uLvB.x * (0.3 + drift) * (1.0 - smoothstep(0.3, 0.8, px * k * 9.0));
  float bru = uLvB.y * smoothstep(0.6, 0.78, vnoise3(vec3(q * 1.6, 5.0)) + 0.3 * vnoise3(vec3(q * 5.0, 7.0)) - 0.15);
  c.a = max(sp, fleck * 0.7); c.b = bru; c.c = fib; c.e = vec3(ridge, face, fi);
  c.h = vec2(0.15 + 0.8 * face + 0.2 * ridge - 0.25 * bru + 0.06 * (vnoise3(vec3(q * 0.8, 3.0)) - 0.5), 0.5 + 0.45 * uLvB.w * (fib - 0.5) - 0.15 * sp);
#elif defined(LV_POMEGRANATE)
  // (a pomegranate is faintly angular, five to seven flattish faces round it meeting at blunt ridges where the
  // septa inside hold the rind (Holland, Hatib & Bar-Ya'akov, "Pomegranate: botany, horticulture, breeding",
  // Hort. Rev. 2009): flat across a face's middle, rising smoothly to a rounded ridge between two, its ridges
  // wandering down the fruit and fading toward the ends; broad low swellings over the arils; fine pitting; the crown of
  // the calyx, a ring of thick pointed sepals round a hollow, at the blossom end, +y, where this specimen's stalk is)
  float N = 6.0, w = 3.14159 / N;
  float ta = th + 0.25 * (vnoise3(p * 1.3) - 0.5) + 0.15 * p.y;
  float fa = mod(ta + w, 2.0 * w) - w;
  float facet = smoothstep(0.0, 1.0, abs(fa) / w);
  float poles = smoothstep(0.95, 0.55, abs(p.y));
  vec4 A = dpCellWarped(p, k * 0.6);
  vec4 L = dpCell4(p * k * 7.0);
  float fineK = 1.0 - smoothstep(0.2, 0.6, qpx * 7.0);
  float dotL = smoothstep(0.12, 0.05, L.x) * step(0.6, L.z) * fineK;
  vec4 P = dpCell4(p * k * 16.0 + 3.0);
  float pitF = smoothstep(0.3, 0.08, P.x) * step(0.35, P.z) * (1.0 - smoothstep(0.2, 0.6, qpx * 16.0));
  float r = length(p.xz), base = smoothstep(0.55, 0.78, p.y);
  // (the sepals: six thick teeth, their points out and up, round a hollow)
  float sa = mod(th + 0.5236, 1.0472) - 0.5236;
  float tooth = 1.0 - abs(sa) / 0.5236, outer = 0.22 + 0.16 * tooth;
  float crown = uLvB.z * base * smoothstep(0.08, 0.14, r) * smoothstep(outer, outer - 0.05, r);
  float hollow = uLvB.z * base * smoothstep(0.16, 0.06, r);
  c.a = dotL; c.b = crown; c.c = facet * poles; c.e = vec3(pitF, A.x, hollow); c.id = A.z;
  c.h = vec2(0.5 + 0.5 * uLvB.x * (facet - 0.5) * poles - 0.12 * smoothstep(0.0, 0.8, A.x) + 0.6 * crown - 0.5 * hollow + 0.08 * (vnoise3(p * 1.5) - 0.5),
    0.55 + 0.2 * (vnoise3(p * k * 6.0) - 0.5) * fineK + 0.12 * (vnoise3(p * k * 14.0) - 0.5) * fineK + 0.15 * dotL - 0.45 * pitF);
#elif defined(LV_BLOOM)
  // (a smooth skin, a few shallow dents; corky specks; the bloom's own fine grain)
  vec4 S = dpCell4(p * k);
  float speck = smoothstep(0.12, 0.05, S.x) * step(0.75, S.z) * uLvB.y;
  c.a = speck; c.b = vnoise3(p * 5.0 + 3.0);
  c.h = vec2(0.5 + 0.18 * (dpLumps(p * 0.6, px) - 0.5), 0.5 + 0.25 * speck + 0.05 * (vnoise3(p * 60.0) - 0.5));
#elif defined(LV_PEBBLE)
  // (swellings in warped cells, each its own size; between them, for a lemon, the oil glands' dimples)
  vec4 A = dpCellWarped(p, k);
  float r = 0.55 + 0.35 * fract(A.z * 7.1) * var;
  float keep = 1.0 - smoothstep(0.2, 0.6, qpx);
  float knob = pow(dpSat(1.0 - A.x / r), 0.8) * keep;
  vec4 G = dpCell4(p * k * 1.7 + 5.0);
  float gland = smoothstep(0.3, 0.1, G.x) * uLvB.y * (1.0 - smoothstep(0.2, 0.6, qpx * 1.7));
  c.a = knob; c.b = gland; c.id = A.z;
  c.h = vec2(0.5 + 0.12 * (vnoise3(p * 1.5) - 0.5) + 0.5 * uLvB.x * (knob - 0.4), 0.5 - 0.45 * gland + 0.12 * (vnoise3(p * k * 5.0) - 0.5) * keep);
#elif defined(LV_HUSK)
  // (strands along the meridians, each wandering and of its own width; loose fibres crossing; the three eyes at -y)
  float sv = th / 6.2832 * k * 24.0 + 3.0 * vnoise3(p * vec3(2.0, 0.6, 2.0)) + 1.2 * vnoise3(p * 7.0);
  float sid = floor(sv), fs = fract(sv);
  float w = 0.35 + 0.3 * hash31(vec3(sid, 1.0, 2.0));
  float strand = sqrt(dpSat(1.0 - lsq((fs - 0.5) / (w * 0.5 + 0.01)))) * step(0.15, hash31(vec3(sid, floor(p.y * 4.0 + hash31(vec3(sid, 3.0, 1.0)) * 4.0), 7.0)));
  float keep = 1.0 - smoothstep(0.2, 0.6, px * 60.0);
  float loose = smoothstep(0.75, 0.95, vnoise3(vec3(p.x * 25.0 + p.y * 12.0, p.y * 3.0, p.z * 25.0))) * keep;
  float eye = 0.0;
  for (int i = 0; i < 3; i++) { float a = float(i) * 2.0944; eye = max(eye, smoothstep(0.09, 0.05, length(vec2(p.x - 0.16 * cos(a), p.z - 0.16 * sin(a))))); }
  eye *= smoothstep(-0.7, -0.82, p.y) * uLvB.y;
  c.a = strand; c.b = loose; c.c = eye; c.id = hash31(vec3(sid, 9.0, 1.0));
  c.h = vec2(0.45 + 0.4 * uLvB.x * strand + 0.15 * (vnoise3(p * 2.0) - 0.5) - 0.5 * eye, 0.45 + 0.35 * loose + 0.2 * (vnoise3(vec3(sv * 6.0, p.y * 30.0, 1.0)) - 0.5) * keep);
#endif
  lvLast = c;
  return c;
}
vec2 lvHeight(vec3 p, float px) { return lvAt(p, px).h; }
`;

/** Solid lvColour(p, px, crevice, n, v): the colour, roughness and metal at p. */
export const ORCHARD_COLOUR = /* glsl */ `
Solid lvColour(vec3 p, float px, float crevice, vec3 n, vec3 v) {
  float k = uLvA.x, var = uLvA.y, nv = saturate(dot(n, v));
  Lv c = lvAt(p, px);
  Solid s = solidInit(uLvK0, uLvC.x);
  float th = atan(p.z, p.x);
#if defined(LV_ACHENE)
  // (red, paler toward the calyx where it ripened last, a pinkish white just under it; the flesh's cushions a shade
  // brighter, the dimples deeper red; the achenes yellow to greenish, a few reddened; the calyx: narrow pointed green
  // sepals lying out over the shoulder)
  float shoulder = smoothstep(0.25, 0.85, p.y + 0.15 * (vnoise3(p * 3.0) - 0.5));
  vec3 col = uLvK0 * (0.85 + 0.25 * vnoise3(p * 2.0));
  col = mix(col, mix(uLvK0 * 1.35 + vec3(0.12, 0.04, 0.02), vec3(0.96, 0.82, 0.7), 0.55 * shoulder), 0.75 * shoulder);
  col *= mix(1.0, 0.72, c.a) * (1.0 + 0.08 * c.c);
  vec3 ach = mix(uLvK1, uLvK1 * vec3(0.8, 0.95, 0.55), fract(c.id * 3.3));
  ach = mix(ach, uLvK0 * 1.2, step(0.85, fract(c.id * 5.1)));
  col = mix(col, ach * (0.85 + 0.3 * c.b), smoothstep(0.25, 0.7, c.b));
  float sep = pow(0.5 + 0.5 * cos(th * 9.0 + 0.6 * vnoise3(p * 4.0)), 4.0);
  float calyx = uLvB.y * smoothstep(0.86 - 0.36 * sep, 0.9 - 0.36 * sep, p.y + 0.03 * vnoise3(p * 20.0));
  // (on the studio's berry specimen the calyx is a set of real leaves lying over the shoulder: anything outside the
  // body's own profile there (shapes/index.ts, berry) is leaf)
  float tb = clamp((p.y + 1.15) / 1.9, 0.0, 1.0);
  tb = clamp((p.y + 1.15 + 0.06 * pow(tb, 8.0)) / 1.9, 0.0, 1.0);
  float rb = 0.78 * pow(tb, 0.62) * sqrt(max(0.0, 1.0 - pow(tb, 5.0)));
  calyx = max(calyx, uLvB.y * step(0.3, p.y) * smoothstep(rb + 0.006, rb + 0.018, length(p.xz)));
  col = mix(col, uLvK2 * (0.75 + 0.45 * vnoise3(p * 12.0)), calyx);
  s.color = col * (0.82 + 0.25 * crevice);
  s.rough = mix(uLvC.x * mix(1.0, 1.5, c.a) + 0.25 * c.b, 0.6, calyx);
#elif defined(LV_RIND)
  // (the pale green ground, the dark stripes; the ground spot pale yellow on one side; the netting paler)
  vec3 col = mix(uLvK0, uLvK1, c.a) * (0.9 + 0.2 * vnoise3(p * 4.0));
  float spot = uLvB.y * smoothstep(0.45, 0.85, -p.z * 0.7 - p.y * 0.5 + 0.3 * vnoise3(p * 2.0));
  col = mix(col, uLvK2, spot * (0.65 + 0.35 * (1.0 - c.a)));
  col = mix(col, col * 1.25 + 0.03, 0.4 * c.b * uLvB.z);
  s.color = col;
  s.rough = uLvC.x + 0.2 * spot;
#elif defined(LV_FRUITLET)
  // (each boss golden, greener down in the creases; the bracts brown and dry at their tips; the scars dark)
  float ripe = uLvB.y * smoothstep(0.6, -0.6, p.y) + (1.0 - uLvB.y) * 0.5;
  vec3 col = mix(uLvK1, uLvK0 * (0.85 + 0.3 * c.id * var), mix(0.4, 1.0, ripe) * smoothstep(0.0, 0.6, c.a));
  col = mix(col, uLvK2, smoothstep(0.3, 0.9, c.b) * 0.8);
  col = mix(col, uLvK2 * 0.4, c.c);
  s.color = col * (0.8 + 0.3 * crevice);
  s.rough = uLvC.x + 0.25 * c.b;
#elif defined(LV_FUZZ)
  // (the ground colour; a blush on the sunny side, mottled and flecked at its edge; small dark spots; the hairs a shade
  // paler at their tips)
  float blush = uLvB.y * smoothstep(0.25, 0.8, 0.6 * (p.x * 0.6 + p.y * 0.3 + p.z * 0.6) + 0.45 + 0.4 * (vnoise3(p * 3.0) - 0.5) + 0.25 * (vnoise3(p * 14.0) - 0.5));
  vec3 col = mix(uLvK0 * (0.9 + 0.2 * vnoise3(p * 2.0)), uLvK1, blush);
  vec4 S = dpCell4(p * k * 0.6 + 7.0);
  float spot = uLvB.w * smoothstep(0.12, 0.05, S.x) * step(0.6, S.z);
  col = mix(col, uLvK1 * 0.5, spot);
  col *= 1.0 + uLvB.x * 0.6 * (c.a - 0.5);
  col = mix(col, uLvK2, (0.15 + 0.35 * uLvB.x) * smoothstep(0.45, 0.0, nv));
  s.color = col * (0.85 + 0.2 * crevice);
  s.rough = uLvC.x;
#elif defined(LV_BANANA)
  // (yellow, greener toward the ends; sugar spots brown with darker hearts; bruises soft dark brown; fibres a shade
  // apart; the ridge a little greener)
  // (each face a shade apart, as the peel turns; green toward the ends and along the ridges; the fibres streaked a
  // shade darker; the sugar spots brown with darker hearts and a soft amber halo; bruises a greyed brown; the wax
  // sheen a little duller over spots and bruises)
  float ends = smoothstep(0.45, 0.0, p.y + 0.1 * vnoise3(vec3(p.xy * 3.0, 2.0))) + smoothstep(1.45, 1.9, p.y);
  vec3 col = uLvK0 * (0.93 + 0.12 * (hash31(vec3(c.e.z, 4.0, 1.0)) - 0.5) + 0.06 * c.e.y);
  col = mix(col, uLvK0 * vec3(0.62, 0.9, 0.32), 0.6 * saturate(ends));
  col = mix(col, uLvK0 * vec3(0.78, 0.92, 0.5), 0.45 * c.e.x);
  col *= 0.9 + 0.2 * c.c;
  float spot = smoothstep(0.05, 0.9, c.a);
  col = mix(col, mix(uLvK0 * vec3(0.85, 0.62, 0.3), uLvK1 * (0.75 + 0.4 * vnoise3(vec3(p.xy * 40.0, 1.0))), smoothstep(0.3, 1.0, spot)), spot);
  col = mix(col, uLvK2 * (0.9 + 0.2 * vnoise3(vec3(p.xy * 6.0, 8.0))), 0.75 * c.b);
  s.color = col * (0.88 + 0.15 * crevice);
  s.rough = uLvC.x + 0.15 * c.b + 0.1 * spot;
  s.dir = vec3(0.0, 1.0, 0.0);
  s.aniso = 0.3;
#elif defined(LV_POMEGRANATE)
  // (a yellow-pink ground under a red blush laid on in mottles and streaks down the fruit, the ground showing through
  // in flecks; pale lenticel dots; the pits a shade darker; russet: rough brown patches netted finer, where the skin
  // cracked and corked; scuffs: short pale scratches, rubbed in handling; the crown's sepals darker, dry at their tips)
  vec3 q = vec3(p.x * 1.3, p.y * 0.6, p.z * 1.3);
  float mot = vnoise3(q * 2.2) * 0.55 + vnoise3(q * 6.0 + 3.0) * 0.3 + vnoise3(p * 18.0) * 0.15;
  float blush = smoothstep(0.22, 0.5, mot + 0.12 * p.y + 0.08);
  vec3 col = mix(uLvK1, uLvK0, blush) * (0.88 + 0.18 * vnoise3(p * 9.0));
  // (darker maroon blotches through the blush, where the sun reached longest)
  col = mix(col, uLvK0 * vec3(0.55, 0.4, 0.45), blush * smoothstep(0.5, 0.75, vnoise3(q * 3.5 + 21.0) + 0.2 * vnoise3(p * 12.0)));
  col *= 1.0 - 0.06 * c.c;
  col = mix(col, vec3(0.92, 0.8, 0.62), 0.5 * c.a * (1.0 - 0.5 * blush));
  col *= 1.0 - 0.3 * c.e.x;
  float burn = uLvB.y * smoothstep(0.62, 0.8, vnoise3(p * 1.8 + 7.0) + 0.25 * vnoise3(p * 7.0));
  float net = smoothstep(0.1, 0.0, dpCell4(p * 40.0).y - dpCell4(p * 40.0).x);
  col = mix(col, uLvK2 * (0.8 + 0.3 * vnoise3(p * 30.0)) * (1.0 - 0.35 * net), burn);
  vec2 sq = lvRot(vec2(p.x + p.z, p.y) * vec2(5.0, 40.0), 0.3);
  float scuff = smoothstep(0.8, 0.92, vnoise3(vec3(sq, 2.0))) * smoothstep(0.62, 0.8, vnoise3(p * 3.0 + 11.0));
  col = mix(col, mix(col, uLvK2, 0.5) * 1.2, 0.5 * scuff);
  col = mix(col, mix(uLvK0 * 0.55, uLvK2, smoothstep(0.3, 0.38, length(p.xz))), 0.7 * c.b);
  col = mix(col, uLvK2 * 0.35, 0.8 * c.e.z);
  s.color = col * (0.85 + 0.2 * crevice);
  s.rough = uLvC.x + 0.25 * burn + 0.15 * scuff + 0.15 * c.b;
#elif defined(LV_BLOOM)
  // (the skin's colour, lighter where it is thin at the rim (translucent); the bloom paler at a slant, rubbed off in
  // patches; specks brown)
  float rub = smoothstep(0.66, 0.86, vnoise3(p * 3.5 + 2.0) + 0.3 * vnoise3(p * 9.0));
  float bloom = uLvB.x * (1.0 - rub) * (0.55 + 0.45 * c.b);
  vec3 col = uLvK0 * (0.85 + 0.25 * vnoise3(p * 1.8));
  col = mix(col, uLvK1, bloom * (0.25 + 0.45 * (1.0 - nv)) * (0.8 + 0.4 * vnoise3(p * 40.0)));
  col = mix(col, uLvK2, c.a * 0.8);
  s.color = col;
  s.rough = mix(uLvC.x, 0.7, bloom);
#elif defined(LV_PEBBLE)
  // (each swelling a shade apart, the knobs' tops paler or greener for an avocado (colors[0]); the dimples darker;
  // patches of the second colour)
  float tone = 1.0 + 0.15 * var * (fract(c.id * 11.3) - 0.5);
  vec3 col = uLvK0 * tone * (0.9 + 0.2 * vnoise3(p * 3.0));
  col = mix(col, uLvK1, uLvB.w * smoothstep(0.45, 0.8, vnoise3(p * 1.5 + 4.0) + 0.3 * c.a - 0.15));
  col = mix(col, uLvK2, 0.6 * c.b);
  s.color = col * (0.82 + 0.25 * crevice);
  s.rough = uLvC.x + 0.15 * (1.0 - c.a) * uLvB.x;
#elif defined(LV_HUSK)
  // (the strands' brown, each a shade apart, paler and greyer where frayed; the gaps dark; the eyes darker still)
  vec3 col = uLvK0 * (0.75 + 0.5 * c.id * var + 0.25 * vnoise3(p * 30.0));
  col = mix(mix(uLvK1, col, 0.45), col, smoothstep(0.0, 0.5, c.a + 0.6 * c.b));
  col = mix(col, uLvK2, 0.5 * c.b);
  col = mix(col, uLvK1 * 0.4, c.c);
  s.color = col * (0.8 + 0.3 * crevice);
  s.rough = uLvC.x;
  s.dir = normalize(vec3(-p.x * p.y, 1.0 - p.y * p.y, -p.z * p.y) + 1e-4);
  s.aniso = 0.4 * c.a;
#endif
#if !defined(LV_BANANA) && !defined(LV_POMEGRANATE)
  // (the stalk, on the fruit specimen: up the axis, above the dimple; a pomegranate shows its crown there instead)
  float stalk = step(length(p.xz), 0.05) * step(0.6, p.y);
  s.color = mix(s.color, vec3(0.22, 0.2, 0.1), stalk);
#endif
  return s;
}
`;
