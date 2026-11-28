// Bark and the woody parts of plants: birch bark, pine bark in plates, a palm trunk's leaf scars, tree roots over
// soil, a pine cone, a dried lotus pod and thatch. Worked out in the object's own coordinates (LIVING, NOISE3 and the
// depth layer's DEPTH_PARS first), in the plane q = (x + 0.7 z, y - 0.45 z) turned to the direction (the cone in
// spiral coordinates round its axis), their relief drawn by the shared depth layer.
// Uniforms (living/material.ts, packed by grove/params.ts): uLvA (features per unit, variation, -, -), uLvB (the
// kind's four fields), uLvC (roughness, translucency, -, -), uLvD (direction as cos, sin; -, the palm's disorder); colours
// uLvK0 (the body) to uLvK3.
// One define names the kind: GV_BIRCH, GV_PLATES, GV_PALM, GV_ROOTS, GV_CONE, GV_POD, GV_THATCH.
//
// Where the looks come from:
//  - Birch bark: a thin white periderm, coloured by betulin crystals in its cells, that grows round the trunk and
//    peels in horizontal papery strips; lenticels (breathing pores) stretched into dark horizontal dashes as the
//    trunk widens; black rough patches below old branches (Vaucher, "Tree Bark: A Color Guide", Timber Press 2003, on
//    birches; Rosell, "Bark thickness across the angiosperms", New Phytologist 2016, for the periderm). Here strips
//    lift along a few rows, each curling at its edge into a roll that casts a shadow, the orange-tan inner layer
//    showing where they have gone.
//  - Pine bark (Vaucher 2003, on Pinus): the outer bark splits as the trunk widens into thick plates, longer up the
//    trunk than across, separated by deep furrows whose floors show the fresher orange-red inner bark; each plate is
//    built of thin scales laid on one another, so its face steps in terraces as they flake off. The plates are cells
//    of a strongly warped, stretched Worley partition (Worley 1996) with a second, shallower set of cracks inside the
//    larger ones, so no two are alike; the terraces are quantised noise.
//  - Palm trunk: the leaf-scar rings of a palm whose leaf bases have fallen, a shallow band round the stem with a
//    raised lip where each sheath tore away, the rings unevenly spaced, tilted and wavy; grey skin between, split by
//    fine cracks along its fibres (Tomlinson, "The Structural Biology of Palms", 1990, ch. 3 and 9).
//  - Roots over soil: woody roots of every size lying in layers, each a tube that bends and tapers, its bark fissured
//    finely along it, the smallest rootlets pale; soil between, darker and damp in the hollows.
//  - Pine cone: woody scales on two families of spirals (8 and 13, consecutive Fibonacci numbers, as in any
//    phyllotactic packing: Jean, "Phyllotaxis", 1994), each scale's exposed end (the apophysis) a rhomb, thickened,
//    with a small boss (the umbo) and a ridge across it; the cone open, so the gaps between scales are deep and dark.
//  - Lotus pod: the dried receptacle of Nelumbo, a spongy flat-topped disc with seeds sunk in pits scattered in rough
//    rings; some seeds still in, dark and round, most fallen out leaving deep holes (Mabberley, "The Plant-Book",
//    2008); the pod grey-brown, finely wrinkled as it dried.
//  - Thatch: bundles of water reed or straw laid in courses up the roof, each course fixed over the one below and its
//    butts dressed with a leggett into a flat, bristling face of cut ends and stalks (Billett, "The Thatcher's Craft",
//    Rural Development Commission 1960; Letts, "Smoke Blackened Thatch", 1999); the courses show as steps, weathered
//    greyer at the surface, with moss and lichen in the wetter places.
// Written for this project from the sources cited; no third-party shader code.

import { LIVING } from './living';

/** Lv lvAt(p, px): the kind's shapes, kept for the colour; lvHeight. */
export const GROVE_HEIGHT = /* glsl */ `${LIVING}
// (the kind's disorder, uLvD.w, only where its params ask for it (LV_DISORDER): elsewhere a constant 0, so the code
// it drives compiles away and the other materials draw as before, and as fast)
#ifdef LV_DISORDER
#define LV_DIS uLvD.w
#else
#define LV_DIS 0.0
#endif
float gvLine(float d, float w, float f) { return (1.0 - smoothstep(w, w + f + 1e-5, abs(d))) * min(1.0, w / max(f * 0.5, 1e-5)); }
// (a strand in a cell: q in cells; len and wid in cells; tang how far it turns from the main way; bend how far it
// curves; returns x its height 0 off it, y along 0..1, z across -1..1, w its id; d its direction)
vec4 gvStrands(vec2 q, float len, float wid, float tang, float bend, float seed, float keep, out vec2 d) {
  vec2 b = floor(q);
  vec4 best = vec4(0.0);
  d = vec2(1.0, 0.0);
  for (int j = 0; j < 9; j++) {
    vec2 g = vec2(float(j % 3) - 1.0, float(j / 3) - 1.0);
    float h0 = hash31(vec3(b + g, seed)), h1 = fract(h0 * 17.13), h2 = fract(h0 * 41.71), h3 = fract(h0 * 93.7);
    if (fract(h0 * 5.31) > keep) continue;
    vec2 o = q - (b + g + 0.5 + 0.5 * (vec2(h1, h2) - 0.5));
    float a = 3.1416 * tang * (h3 - 0.5) * 2.0;
    vec2 dd = vec2(cos(a), sin(a));
    float L = len * (0.7 + 0.3 * h1), s = dot(o, dd), t = s / L + 0.5;
    if (t < 0.0 || t > 1.0) continue;
    float cv = bend * (fract(h0 * 7.7) - 0.5) * 2.0;
    float W = wid * (0.6 + 0.8 * h2) * (1.0 - 0.5 * t) * sqrt(smoothstep(0.0, 0.12, t) * smoothstep(1.0, 0.8, t));
    float v = (dot(o, vec2(-dd.y, dd.x)) - cv * (s * s / L - 0.25 * L)) / max(W, 1e-4);
    if (abs(v) >= 1.0) continue;
    float ht = W / wid * 0.5 + 0.5 * h3 * 0.3 + sqrt(1.0 - v * v) * W / wid;
    if (ht > best.x) { best = vec4(ht, t, v, h0); d = dd; }
  }
  return best;
}
Lv lvAt(vec3 p, float px) {
  if (vec4(p, px) == lvKey) return lvLast;
  lvKey = vec4(p, px);
  Lv c = lvNew();
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
  vec2 pl = lvTurn(lvPlane(p)), q = pl * k;
#if defined(GV_ROOTS)
  float lump = 0.0;
#else
  float lump = dpLumps(p, px) - 0.5;
#endif
#if defined(GV_BIRCH)
  // (rows round the trunk: in some the white skin has lifted in a strip that curls at its lower edge; the lenticels
  // dark dashes across; black rough patches)
  float row = floor(q.y), fy = fract(q.y), hr = hash31(vec3(row, 1.0, 2.0));
  float peelW = 0.3 + 0.45 * vnoise3(vec3(q.x * 0.6, row, 3.0)) + 0.12 * (vnoise3(vec3(q.x * 4.0, row, 5.0)) - 0.5);
  float peeled = step(hr, uLvB.x) * smoothstep(0.42, 0.5, vnoise3(vec3(q.x * 0.35, row, 7.0)) + 0.2 * (hr - 0.3));
  float inside = peeled * (1.0 - smoothstep(peelW - 0.02, peelW, fy)) * smoothstep(0.02, 0.08 + 0.1 * vnoise3(vec3(q.x * 3.0, row, 8.0)), fy);
  // (the curl: a roll lying along the strip's lower edge where it lifted)
  float rollD = (fy - peelW) / 0.08;
  float roll = peeled * exp(-rollD * rollD * 2.0) * (0.6 + 0.4 * vnoise3(vec3(q.x * 2.0, row, 4.0)));
  vec2 o;
  vec4 L = lvCell2(vec2(q.x * 0.45, q.y * 3.0) * 1.6 + 7.0, o);
  float lw = 0.35 + 0.6 * fract(L.z * 7.1), lh = 0.08 + 0.12 * fract(L.z * 3.3);
  float lent = step(fract(L.z * 13.0), 0.35 + 0.5 * uLvB.y) * (1.0 - smoothstep(0.7, 1.0, length(o / vec2(lw, lh))));
  float dark = smoothstep(0.62, 0.78, vnoise3(vec3(q * vec2(0.4, 0.8), 9.0)) + 0.15 * vnoise3(vec3(q * 3.0, 2.0))) * uLvB.z;
  float fib = vnoise3(vec3(q.x * 0.6, q.y * 25.0, 1.0));
  c.a = inside; c.b = roll; c.c = lent; c.id = dark; c.e = vec3(fib, fy, peeled);
  c.h = vec2(0.5 + 0.15 * lump - 0.12 * inside + 0.35 * roll + 0.1 * dark * (vnoise3(p * 20.0) - 0.3),
             0.5 + 0.12 * (fib - 0.5) - 0.3 * lent + 0.2 * dark * (vnoise3(p * 60.0) - 0.5));
#elif defined(GV_PLATES)
  // (plates: warped, stretched cells; furrows between; a shallower second set of cracks; terraces of scales)
  vec2 sq = vec2(q.x, q.y * 0.45);
  sq += 0.55 * vec2(vnoise3(vec3(sq * 0.7, 1.0)), vnoise3(vec3(sq * 0.7, 4.0))) + 0.2 * vec2(vnoise3(vec3(sq * 2.3, 6.0)), vnoise3(vec3(sq * 2.3, 9.0)));
  vec2 o;
  vec4 C = lvCell2(sq, o);
  float edge = C.y - C.x;
  float wid = 0.08 + 0.18 * uLvB.x * (0.6 + 0.8 * vnoise3(vec3(sq * 1.3, 2.0)));
  float furrow = 1.0 - smoothstep(0.0, wid, edge);
  vec4 C2 = lvCell2(sq * 2.2 + 3.0, o);
  float crack2 = (1.0 - smoothstep(0.0, 0.08 + 2.0 * qpx, C2.y - C2.x)) * step(0.5, fract(C2.z * 3.7 + C.z)) * (1.0 - smoothstep(0.3, 0.8, qpx * 5.0));
  float terr = vnoise3(vec3(sq * 1.6, C.z * 20.0)) * 0.7 + 0.3 * vnoise3(vec3(sq * 4.0, C.z * 20.0 + 3.0));
  float steps = floor(terr * 4.0) / 4.0 + 0.25 * smoothstep(0.0, 0.6, fract(terr * 4.0));
  float plate = smoothstep(0.0, wid + 0.25, edge);
  c.a = furrow; c.b = 0.0 * crack2; c.c = steps; c.id = C.z; c.e = vec3(fract(terr * 4.0), edge, 0.0);
  c.h = vec2(0.5 + 0.1 * lump + 0.55 * (plate - 0.5) + 0.1 * (C.z - 0.5),
             0.5 + 0.35 * (steps - 0.5) * plate + 0.1 * (vnoise3(p * k * 12.0) - 0.5));
#elif defined(GV_PALM)
  // (x round the trunk, y up it: the leaf-scar rings of a palm whose leaf bases have fallen (a coconut's, a royal
  // palm's). Each frond's sheathing base wrapped the stem; when it fell it left a scar right round, a shallow band with
  // a raised lip at its upper edge where the sheath tore away, so the trunk is ringed, the rings a little tilted and
  // wavy and unevenly spaced, as the internodes are long in good years and short in poor ones (Tomlinson, "The
  // Structural Biology of Palms", 1990, ch. 3 and 9). Between the rings the stem's skin, grey and rough, split up and
  // down by fine cracks along its fibres, as the outer tissue weathers (Tomlinson 1990, ch. 9, on the stem's fibrous
  // ground tissue). Three rings are searched round the point, each with its own height, tilt and wave)
  float dis = LV_DIS;
  vec2 wq = q + vec2(0.0, 0.12 * (vnoise3(vec3(q * 0.5, 1.0)) - 0.5));
  // (rings per unit of q: 2.5; the height remapped by waves at unrelated rates, slopes summing under one, so the
  // internodes crowd and open up but keep their order)
  float Y = wq.y * 2.5;
#ifdef LV_DISORDER
  Y += dis * (1.1 * lvWave(Y * 0.07 + 0.2) + 0.35 * lvWave(Y * 0.19 + 0.7));
#endif
  float n0 = floor(Y), d = 9.0, hn = 0.0, nn = 0.0;
  for (int i = -1; i <= 1; i++) {
    float n = n0 + float(i), h = hash31(vec3(n, 7.0, 1.0));
    float yc = n + 0.5 + (h - 0.5) * (0.08 + 0.25 * dis) * wq.x
      + (0.04 + 0.1 * dis) * sin(wq.x * (0.7 + 0.6 * fract(h * 3.3)) + h * 40.0) + 0.03 * sin(wq.x * 2.9 + h * 17.0);
    float e = Y - yc;
    if (abs(e) < abs(d)) { d = e; hn = h; nn = n; }
  }
  // (the scar: a band below the ring line, sunk a little, its upper edge a sharp lip where the sheath tore, its lower
  // edge a softer step; the lip worn away in stretches on old rings (broken); the internode bulging a little between)
  float sw = 0.1 + 0.12 * fract(hn * 13.1);
  float band = smoothstep(-sw - 0.04, -sw + 0.02, d) * (1.0 - smoothstep(-0.02, 0.01, d));
  float lipOn = 1.0 - uLvB.y * smoothstep(0.45, 0.6, vnoise3(vec3(wq.x * 1.2, nn * 3.1, 9.0)));
  float lip = lipOn * exp(-lsq((d + 0.01) / 0.035));
  float bulge = smoothstep(0.0, 0.45, abs(d));
  // (cracks along the fibres: contours of a noise stretched up the trunk, run only where a second noise lets them,
  // and stopping at the scars)
  float cn = vnoise3(vec3(wq.x * 6.0, wq.y * 0.4, 5.0));
  float crack = uLvB.x * (1.0 - smoothstep(0.0, 0.025 + qpx * 6.0, abs(cn - 0.5))) * smoothstep(0.35, 0.6, vnoise3(vec3(wq * vec2(1.3, 0.35), 6.0)))
    * smoothstep(sw, sw + 0.12, abs(d + 0.5 * sw)) * (1.0 - smoothstep(0.3, 0.8, qpx * 6.0));
  float fine = vnoise3(vec3(wq * vec2(12.0, 2.5), 3.0)) * 0.6 + 0.4 * vnoise3(vec3(wq * vec2(30.0, 6.0), 4.0));
  fine = mix(0.5, fine, 1.0 - smoothstep(0.2, 0.5, qpx * 30.0));
  c.a = band; c.b = lip; c.c = crack; c.id = hn;
  c.e = vec3(d, fine, nn);
  c.h = vec2(0.5 + 0.1 * lump + 0.05 * bulge - 0.14 * band + 0.2 * lip,
             0.5 + 0.3 * (fine - 0.5) * (1.0 - 0.5 * band) - 0.35 * crack);
#elif defined(GV_ROOTS)
  // (roots as the crests of warped noise, so each runs on and wanders and meets others as roots do: three sizes,
  // the thick ones highest; each shown only where a second noise lets it run, so some end)
  float H = 0.15 + 0.08 * (vnoise3(p * 3.0) - 0.5), id = 0.0, layer = -1.0, across = 0.0, rAl = 0.0;
  for (int L = 0; L < 3; L++) {
    float fl = float(L), f = k * (0.7 + 0.8 * fl + 0.3 * fl * fl);
    // (no root of this size or smaller can stand above what is already here)
    if (H > 0.25 + 0.1 * (2.0 - fl) + 0.55 * 1.35 / (1.0 + 0.9 * fl)) break;
    vec2 rl = lvRot(pl, 0.35 * (fl - 1.5));
    vec3 rq = vec3(rl.x * f * 0.3, rl.y * f, p.z * f + fl * 7.1);
    rq += (0.4 + 0.6 * uLvB.x) * vec3(vnoise3(rq * 0.5), vnoise3(rq * 0.5 + 3.0), 0.0);
    float n = vnoise3(rq);
    // (the distance to the crest from the noise's own slope, so a root keeps its width where the noise is flat)
    float gy = (vnoise3(rq + vec3(0.0, 0.04, 0.0)) - n) / 0.04;
    float dd = abs(n - 0.5) / max(abs(gy) * f * 1.4, 0.6 * f);
    float wn = vnoise3(rq * 0.5 + 9.0);
    float w = (0.05 / (1.0 + 0.9 * fl)) * (0.45 + 0.9 * wn);
    float run = smoothstep(0.12, 0.25, wn);
    float x = dd / max(w * run, 1e-4);
    if (x >= 1.0) continue;
    float h = 0.25 + 0.1 * (2.0 - fl) + 0.55 * sqrt(1.0 - x * x) * w / 0.05;
    if (h > H) { H = h; id = floor(n * 9.0) + fl * 13.0; layer = fl; across = x; rAl = rl.x; }
  }
  float bark = vnoise3(vec3(rAl * k * 3.0, across * 4.0, id * 7.0));
  bark = mix(0.5, bark, 1.0 - smoothstep(0.3, 0.8, qpx * 14.0));
  c.a = 0.0; c.b = across; c.c = layer; c.id = fract(id * 0.137); c.e = vec3(bark, H, 0.0);
  c.h = vec2(H, 0.5 + 0.25 * (bark - 0.5) * step(0.0, layer));
#elif defined(GV_CONE)
  // (two spiral coordinates, 8 and 13 turns round the axis: each cell a scale's exposed end, a rhomb thickened
  // toward its lower edge, with the boss; gaps deep)
  float th = atan(p.z, p.x), y = p.y * k;
  vec2 ab = vec2(th / 6.2832 * 8.0 + y, th / 6.2832 * 13.0 - y * 1.6);
  vec2 cid = floor(ab), f = fract(ab) - 0.5;
  float id = hash31(vec3(mod(cid, vec2(8.0, 13.0) * 64.0), 3.0));
  float hx = max(abs(f.x), abs(f.y)) * 0.8 + 0.2 * (abs(f.x) + abs(f.y));
  float scale = 1.0 - smoothstep(0.42 - 0.1 * uLvB.y, 0.47 - 0.08 * uLvB.y, hx);
  // (down the cone: the lower point of the rhomb is the scale's outer, thick end)
  float down = -(f.x + f.y);
  float umbo = exp(-dot(f + vec2(0.08), f + vec2(0.08)) / 0.006) * uLvB.x;
  float ridge = exp(-lsq((f.x - f.y) / 0.05)) * scale * 0.5;
  c.a = scale; c.b = down; c.c = umbo; c.id = id; c.e = vec3(hx, f);
  c.h = vec2(0.5 + 0.55 * (scale * (0.65 + 0.35 * down) - 0.45) + 0.05 * (id - 0.5), 0.5 + 0.3 * umbo + 0.1 * ridge + 0.12 * (vnoise3(p * 60.0) - 0.5) * scale);
#elif defined(GV_POD)
  // (the seed pits on a jittered grid, some cells empty; each pit deep, a seed still in some; wrinkled sponge
  // between)
  vec2 o;
  vec2 wq = q + 0.25 * vec2(vnoise3(vec3(q * 0.7, 1.0)), vnoise3(vec3(q * 0.7, 2.0)));
  vec4 C = lvCell2(wq, o);
  float there = step(fract(C.z * 5.3), 0.85);
  float rad = (0.24 + 0.1 * fract(C.z * 11.0)) * there;
  float d = length(o * vec2(1.0, 0.9 + 0.2 * fract(C.z * 3.0)));
  float pit = 1.0 - smoothstep(rad - 0.02, rad + 0.01, d);
  float rim = exp(-lsq((d - rad - 0.05) / 0.05)) * there;
  float seed = pit * step(fract(C.z * 17.0), uLvB.x) * (1.0 - smoothstep(rad * 0.55, rad * 0.8, d));
  float wr = vnoise3(vec3(q * 5.0, 3.0)) * 0.6 + 0.4 * vnoise3(vec3(q * 13.0, 5.0));
  wr = mix(0.5, wr, 1.0 - smoothstep(0.3, 0.8, qpx * 13.0));
  c.a = pit; c.b = seed; c.c = rim; c.id = C.z; c.e = vec3(wr, d / max(rad, 1e-3), 0.0);
  c.h = vec2(0.5 + 0.15 * lump + 0.08 * rim - 0.6 * pit * (1.0 - seed) - 0.2 * seed * (1.0 - sqrt(dpSat(1.0 - lsq(d / max(rad * 0.75, 1e-3))))),
             0.5 + 0.25 * (wr - 0.5) * (1.0 - pit) + 0.15 * seed);
#elif defined(GV_THATCH)
  // (courses up the roof; in each, the stalks' cut ends and lengths, laid one way with some stray; each course's
  // lower edge stepped out over the one below)
  float al = q.y, row = floor(al), fr = fract(al);
  float wob = 0.08 * vnoise3(vec3(q.x * 0.8, row, 1.0));
  fr = fract(al + wob);
  row = floor(al + wob);
  float H = 0.0, along = 0.0, across = 0.0, id = 0.0;
  vec2 d;
  for (int L = 0; L < 2 * uDpOne; L++) {
    float fl = float(L);
    vec2 sq = vec2(q.x * 14.0, (al + wob) * 2.2) + fl * vec2(0.5, 0.31) + row * 3.1;
    vec4 s = gvStrands(sq.yx, 2.0, 0.32, 0.12 + 0.3 * uLvB.x, 0.15, 5.0 + fl, 1.0, d);
    float h = s.x > 0.0 ? 0.3 + 0.15 * fl + 0.2 * s.x : 0.0;
    if (h > H) { H = h; along = s.y; across = s.z; id = s.w; }
  }
  float ends = mix(0.5, vnoise3(vec3(q.x * 60.0, al * 18.0, 1.0)), 1.0 - smoothstep(0.3, 0.8, qpx * 60.0));
  float course = 0.25 + 0.45 * (1.0 - fr);
  c.a = along; c.b = across; c.c = fr; c.id = id; c.e = vec3(ends, H, row);
  c.h = vec2(course + 0.08 * lump, 0.5 + 0.35 * (H - 0.4) + 0.15 * (ends - 0.5));
#endif
  lvLast = c;
  return c;
}
vec2 lvHeight(vec3 p, float px) { return lvAt(p, px).h; }
`;

/** Solid lvColour(p, px, crevice, n, v): the colour and roughness at p. */
export const GROVE_COLOUR = /* glsl */ `
Solid lvColour(vec3 p, float px, float crevice, vec3 n, vec3 v) {
  float k = uLvA.x, var = uLvA.y;
  Lv c = lvAt(p, px);
  Solid s = solidInit(uLvK0, uLvC.x);
  vec3 col = uLvK0;
  float rough = uLvC.x;
  float mot = vnoise3(p * 2.0 + 3.0) * 0.6 + 0.4 * vnoise3(p * 7.0);
#if defined(GV_BIRCH)
  // (chalk white, faintly grey and pinkish in patches; peeled strips the orange-tan inner bark; the roll's underside
  // tan; lenticels dark; black patches)
  col = uLvK0 * (0.9 + 0.12 * mot) * (0.96 + 0.06 * c.e.x);
  col = mix(col, col * vec3(0.92, 0.9, 0.88), 0.4 * smoothstep(0.5, 0.8, vnoise3(p * 4.0 + 9.0)));
  col = mix(col, uLvK1 * (0.85 + 0.3 * mot), c.a);
  col = mix(col, mix(uLvK0, uLvK1, 0.5) * 0.9, 0.5 * c.b * smoothstep(0.0, 0.3, c.e.y - 0.3));
  col = mix(col, uLvK3, 0.85 * c.c);
  col = mix(col, uLvK2 * (0.7 + 0.5 * vnoise3(p * 40.0)), c.id);
  rough = mix(uLvC.x, 0.95, c.id);
#elif defined(GV_PLATES)
  // (plates grey-brown, their freshly flaked terraces redder; furrows orange-red in their depths, dark at the
  // floor; lichen in patches)
  float h = fract(c.id * 7.3);
  vec3 plate = mix(uLvK0, uLvK1, 0.35 * smoothstep(0.75, 1.0, 1.0 - c.e.x) * step(0.5, fract(c.c * 7.0 + h)) + 0.15 * h * var) * (0.82 + 0.3 * c.c);
  vec3 fur = mix(uLvK1 * 1.15, uLvK3, smoothstep(0.4, 1.0, c.a));
  col = mix(plate, fur, smoothstep(0.2, 0.7, c.a));
  col = mix(col, uLvK1 * 0.7, 0.25 * c.b);
  float li = uLvB.y * smoothstep(0.62, 0.8, vnoise3(p * 5.0 + 2.0) + 0.2 * vnoise3(p * 20.0)) * (1.0 - c.a);
  col = mix(col, uLvK2 * (0.8 + 0.4 * vnoise3(p * 50.0)), li);
#elif defined(GV_PALM)
  // (the skin grey, each internode its own shade, older ones greyer; the scar band brown, darker in its hollow; the
  // lip paler where it catches the weather; the cracks dark; a little pale lichen in patches)
  float h = fract(c.id * 5.7);
  vec3 sk = uLvK0 * (0.8 + 0.3 * h * var + 0.2 * mot) * (0.85 + 0.3 * c.e.y);
  vec3 col0 = mix(sk, uLvK1 * (0.8 + 0.3 * mot), 0.75 * c.a);
  col0 = mix(col0, uLvK2, 0.35 * c.b);
  col0 = mix(col0, uLvK3, 0.8 * c.c);
  float li = smoothstep(0.62, 0.78, vnoise3(p * k * 0.9 + 3.0) + 0.25 * vnoise3(p * k * 6.0)) * (1.0 - c.a);
  col = mix(col0, uLvK2 * (0.85 + 0.3 * vnoise3(p * k * 20.0)), 0.5 * li);
  rough = mix(uLvC.x, 0.97, max(c.c, li));
#elif defined(GV_ROOTS)
  // (roots brown-grey, the thinnest paler; their bark streaked; soil dark and crumbly)
  float on = step(0.0, c.c), h = fract(c.id * 13.7);
  vec3 rt = mix(uLvK0, uLvK1, h * var) * (0.75 + 0.35 * c.e.x) * (0.7 + 0.3 * sqrt(dpSat(1.0 - c.b * c.b)));
  rt = mix(rt, uLvK2, 0.35 * step(3.5, c.c) * step(0.5, fract(c.id * 3.1)));
  vec3 soil = uLvK3 * (0.7 + 0.5 * vnoise3(p * k * 6.0)) * (0.8 + 0.4 * mot);
  col = mix(soil, rt, on);
  rough = mix(0.95, uLvC.x, on);
#elif defined(GV_CONE)
  // (scales brown, their thick ends weathered paler grey-brown; the umbo darker; the gaps nearly black)
  float h = fract(c.id * 9.1);
  vec3 sc = mix(uLvK0, uLvK1, smoothstep(-0.1, 0.4, c.b)) * (0.85 + 0.3 * h * var);
  sc = mix(sc, uLvK2, 0.6 * c.c);
  col = mix(uLvK3, sc, c.a);
#elif defined(GV_POD)
  // (grey-brown sponge, mottled; pits dark inside; seeds dark brown and smooth)
  col = uLvK0 * (0.8 + 0.3 * mot) * (0.9 + 0.2 * c.e.x);
  col = mix(col, uLvK1, 0.3 * c.c);
  col = mix(col, uLvK3, c.a * smoothstep(0.3, 0.9, 1.0 - c.e.y + 0.2));
  col = mix(col, uLvK2 * (0.8 + 0.3 * mot), c.b);
  rough = mix(uLvC.x, 0.45, c.b);
#elif defined(GV_THATCH)
  // (straw weathered grey on its face, golden where fresher; cut ends darker; moss in patches; between the stalks
  // dark)
  float h = fract(c.id * 7.7);
  vec3 st = mix(uLvK0, uLvK1, dpSat(h * var + 0.4 * smoothstep(0.5, 0.8, mot) - 0.2)) * (0.65 + 0.45 * c.e.x);
  st *= 0.7 + 0.3 * sqrt(dpSat(1.0 - c.b * c.b));
  float moss = uLvB.y * smoothstep(0.6, 0.85, vnoise3(p * 3.0 + 5.0) + 0.3 * c.c);
  st = mix(st, uLvK2 * (0.7 + 0.5 * vnoise3(p * 40.0)), moss);
  col = mix(uLvK3, st, smoothstep(0.2, 0.35, c.e.y));
  rough = mix(uLvC.x, 1.0, moss);
#endif
  s.color = col * (1.0 - 0.3 * crevice);
  s.rough = clamp(rough, 0.04, 1.0);
  return s;
}
`;
