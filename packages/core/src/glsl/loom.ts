// Cloth whose pattern is in its threads: what the loom, the dyer and the needle add to a plain weave or knit
// (glsl/weave.ts, glsl/knit.ts). Every pattern here comes from which yarn lies on top and what colour that yarn is,
// worked out per pixel in the cloth's UVs as the weave is, never a picture laid over the cloth:
// - Yarn-dyed stripes and checks (tartan, gingham, pinstripe, houndstooth, seersucker, flannel): each warp and weft
//   yarn takes its colour from a sett, the repeating thread count a tartan is written in ("#1b2a4a 24 #c8b26a 2...").
//   The weave decides which yarn shows, so a 2/2 twill over four dark and four light both ways makes houndstooth's
//   teeth on its own, and checks mix where the stripes cross (as in Hatch, "Textile Science", 1993). Far off, each
//   yarn's colour is the sett's mean over the pixel, its running sum differenced (an exact box filter, as the twill
//   band in glsl/weave.ts), so fine stripes settle to their mixture without moire.
// - Herringbone: a twill whose diagonal reverses every so many warp yarns. Ripstop: a doubled yarn woven as a 2 x 2
//   basket every so many yarns each way, standing proud in a grid.
// - Figured weaves (damask, brocade, jacquard): a jacquard head lifts each warp yarn on its own, so inside a motif the
//   cloth is woven weft-faced (the satin or twill turned over) and outside it warp-faced; the motif is stepped at the
//   threads, as on the loom. A damask's figure then shows only by the turn of its floats and highlight; a brocade's or
//   jacquard's by a figure weft of its own colour.
// - Crepe and seersucker: crinkle, a fine pebbling of the cloth a few threads across where hard-twisted yarns relax,
//   and pucker, blisters in every other warp stripe of a seersucker, whose yarns were held slack on the loom.
// - Bouclé loops and fleece or chenille tufts: loops of yarn and clumps of fibre standing up off the cloth, scattered
//   over a cell grid (a Worley-style search of the four nearest cells: "A Cellular Texture Basis Function", 1996).
// - Resist dye: ikat's warp yarns tied in bundles and dyed before weaving, the bundles and yarns slipping along each
//   other on the loom so each motif's edge is feathered yarn by yarn; shibori's cloth bound at points and dyed, each
//   bound spot a pale ring of radial pleats, the dye wicking a little way along each yarn past the resist.
// - Sashiko: a running stitch of thick thread on the cloth, rows and columns each started on or off by chance
//   (hitomezashi), the thread a round cord rising out of the cloth and diving back in.
// - Cable knit: strands of stockinette crossing over each other on a ground of reverse stockinette (purl), the
//   stitches sheared along each strand as it leans (the cable's construction as in Spencer, "Knitting Technology",
//   2001). Knit mesh: eyelets in a staggered lattice, cut through as open cloth is (glsl/cloth.ts's dithered cut).
// Written for this project from the sources cited; no third-party shader code.
//
// Uniforms: uLmA (herringbone reverse, ripstop spacing, figure repeats per unit, figure kind 1 floral 2 diamond),
// uLmB (crinkle, pucker, loops, tufts), uLmC (-, dye repeats per unit, stitch spacing in threads, cable strand
// wales), uLmD (the yarns' share of the deepened relief, sett drift, -, -), uLmFigPat (the figure's weave, as uWeavePattern),
// uLmSettN (warp entries, warp threads, weft entries, weft threads), uLmSett[16] (warp 0..7, weft 8..15: colour and
// the thread where the stripe ends), uLmFig, uLmDye, uLmStitch (colours).
// Cost per pixel of lmYarns, beyond the weave or knit it calls: a figure's motif a dozen flops and one atan; crinkle
// 2 vnoise; pucker 2 vnoise and a loop of 8; loops or tufts 4 cells of 3 hash21; stitches 2 hash21; a cable a few
// flops. In the colour pass only: a sett 4 loops of 8 adds per direction; ikat 2 hash21; shibori an atan and 2 vnoise.

export const LOOM = /* glsl */ `
uniform vec4 uLmA, uLmB, uLmC, uLmD, uLmFigPat, uLmSettN;
uniform vec4 uLmSett[16];
uniform vec3 uLmFig, uLmDye, uLmStitch;
#ifdef LM_SETT
// The running total of colour over the first t yarns of a sett (o its first entry, n entries, L yarns in a repeat).
vec3 lmSum(float t, int o, float n, float L) {
  float k = floor(t / L), r = t - k * L, s = 0.0;
  vec3 all = vec3(0.0), part = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    if (float(i) >= n) break;
    vec4 e = uLmSett[o + i];
    float w = e.w - s;
    all += e.rgb * w; part += e.rgb * clamp(r - s, 0.0, w); s = e.w;
  }
  return all * k + part;
}
// The colour of the yarn at t, and with w yarns in a pixel their mean.
vec3 lmSett(float t, float w, int o, float n, float L) {
  float c = floor(t) + 0.5, W = max(w, 1.0);
  vec3 one = lmSum(c + 0.5, o, n, L) - lmSum(c - 0.5, o, n, L);
  vec3 avg = (lmSum(t + 0.5 * W, o, n, L) - lmSum(t - 0.5 * W, o, n, L)) / W;
  return mix(one, avg, smoothstep(0.25, 0.6, w));
}
#endif
#ifdef LM_PUCKER
// Which warp stripe yarn t lies in: x 1 in an odd-numbered one (the slack yarns), y how far across it, 0 to 1.
vec2 lmStripe(float t) {
#ifdef LM_SETT
  float L = uLmSettN.y, r = t - floor(t / L) * L, s = 0.0;
  for (int i = 0; i < 8; i++) {
    float e = uLmSett[i].w;
    if (r < e || float(i) >= uLmSettN.x - 1.0) return vec2(mod(float(i), 2.0), clamp((r - s) / max(e - s, 1.0), 0.0, 1.0));
    s = e;
  }
#endif
  return vec2(1.0, 0.5);
}
#endif
#ifdef LM_FIGURE
// The motif, q in repeats: above 0 inside, roughly its distance in from the edge.
float lmMotif(vec2 q) {
  vec2 u;
  float f;
  if (uLmA.w < 1.5) {
    // Floral, as damask and brocade: rows dropped by half a repeat, each motif mirrored left to right (the cloth is
    // woven from one half of the design): a scalloped palmette ringed round a solid heart, a vine wandering up each
    // side with two leaves and a curling tendril, and a four-lobed bud where four repeats meet.
    q.y += 0.5 * mod(floor(q.x), 2.0);
    u = fract(q) - 0.5;
    u.x = abs(u.x);
    vec2 a = u - vec2(0.0, 0.02);
    float r = length(a), th = atan(a.x, a.y);
    float ro = 0.16 * (0.8 + 0.2 * abs(cos(3.5 * th))) * (1.0 + 0.2 * cos(th));
    f = min(ro - r, max(r - 0.1, 0.065 - r));
    f = max(f, 0.011 - abs(u.x - 0.3 - 0.15 * sin(6.2832 * u.y + 0.6)));
    vec2 l = mat2(0.62, 0.78, -0.78, 0.62) * (u - vec2(0.38, 0.2));
    f = max(f, min(0.035 * (1.0 - (l.x * l.x / 0.008 + l.y * l.y / 0.0011)), abs(l.y) - 0.005));
    l = mat2(0.83, -0.56, 0.56, 0.83) * (u - vec2(0.2, -0.3));
    f = max(f, min(0.035 * (1.0 - (l.x * l.x / 0.008 + l.y * l.y / 0.0011)), abs(l.y) - 0.005));
    vec2 sc = u - vec2(0.2, 0.33);
    f = max(f, sc.x < 0.02 ? 0.01 - abs(length(sc) - 0.055) : -1.0);
    vec2 b = vec2(0.5 - u.x, 0.5 - abs(u.y));
    f = max(f, 0.07 * (0.6 + 0.4 * cos(4.0 * atan(b.y, b.x))) - length(b));
  } else {
    // Diamond, as a geometric jacquard: a lozenge's outline round a solid diamond with an open eye, dots where four meet.
    u = fract(q) - 0.5;
    float d = abs(u.x) + abs(u.y);
    f = max(max(0.035 - abs(d - 0.36), min(0.17 - d, d - 0.07)), 0.07 - (abs(abs(u.x) - 0.5) + abs(abs(u.y) - 0.5)));
  }
  return f;
}
// 1 inside the figure: read at the yarn crossing's centre up close (stepped at the threads, as woven), smoothly far off.
float lmFigure(vec2 p, float foot) {
  float S = uLmA.z / uWeaveThreads;
  vec2 q = mix(floor(p) + 0.5, p, smoothstep(0.3, 1.0, foot)) * S;
  float e = max(foot, 0.6) * S * 0.6;
  return smoothstep(-e, e, lmMotif(q));
}
#endif
#if defined(LM_IKAT) || defined(LM_SHIBORI)
// How much dye a yarn took: q in the dye's repeats.
float lmDyed(vec2 q, float e) {
#ifdef LM_IKAT
  // Ikat: diamonds round an eye, and arrowheads between their columns, tied on the warp.
  vec2 u = fract(q) - 0.5;
  float d = abs(u.x) * 1.7 + abs(u.y);
  float m = smoothstep(0.42 + e, 0.42 - e, d) - smoothstep(0.29 + e, 0.29 - e, d) + smoothstep(0.13 + e, 0.13 - e, d);
  float ax = 0.5 - abs(u.x), ay = abs(fract(q.y * 2.0 + ax * 1.6) - 0.5);
  return clamp(m + smoothstep(0.14 + e, 0.1 - e, ay) * smoothstep(0.16 + e, 0.1 - e, ax), 0.0, 1.0);
#else
  // Shibori: the cloth bound at points of a loose grid; inside each binding a pale ring of radial pleats with the
  // tip dyed, the dye taken unevenly in the vat. No two alike: each binding its own size, squash, turn, number of
  // pleats and how tight (a loose one lets more dye in), some bound twice into a double ring. The dye wicks past the
  // resist by capillary flow along the yarns, so each edge is feathered (Washburn, "The dynamics of capillary flow",
  // Phys. Rev. 1921: the front's reach goes as the square root of time and wanders with the pores); where the
  // bundled cloth was folded the dye pooled darker along the fold, or was kept out inside it.
  vec2 c = floor(q);
  float h3 = hash21(c + 3.3), h4 = fract(h3 * 13.7), h5 = fract(h3 * 29.3);
  vec2 d = (q - c - 0.5 - (vec2(h4, h5) - 0.5) * 0.1) * vec2(1.0, 1.0 + 0.35 * fract(h3 * 5.7));
  float r = length(d), R = 0.18 + 0.16 * h3;
  float pl = floor(9.0 + 10.0 * fract(h4 * 7.3)), ang = atan(d.y, d.x) + 6.2832 * h5;
  float pleat = 0.5 + 0.5 * cos(pl * ang + 4.0 * vnoise(d / max(r, 1e-3) * 1.5 + c * 3.0));
  // (the wicking front ragged yarn by yarn: a hash per two or three yarns, finer than the eye can see as cells)
  float feather = 0.05 * (hash21(floor(q * 18.0)) - 0.5);
  float rr = r + 0.06 * pleat + feather;
  float resist = smoothstep(R + e, R - 0.1 - e, rr) * mix(0.25 + 0.3 * h5, 1.0, pleat) * smoothstep(0.03 - e, 0.08 + e, r);
  // (bound twice: a second pale ring outside the first; each motif kept inside its own cell)
  if (h3 < 0.4) resist = max(resist, (1.0 - smoothstep(0.03 + e, 0.06 + e, abs(rr - R - 0.09))) * 0.7 * mix(0.4, 1.0, pleat));
  float n1 = vnoise(q * 0.6 + 5.0);
  float fold = smoothstep(0.06 + e, 0.0, abs(fract(q.x * 0.5 + 0.15 * q.y + 0.6 * n1) - 0.5));
  float depth = 0.85 + 0.4 * n1 + 0.2 * fold;
  return (1.0 - resist) * min(depth, 1.2);
#endif
}
#endif
#ifdef LM_NUBS
// Bouclé loops (LM_LOOPS) or tufts of fibre, cells of size yarns: x the height of the highest one at g (0 none), y its id.
vec2 lmNub(vec2 g, float size, float density) {
  vec2 q = g / size, b = floor(q - 0.5), best = vec2(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 c = b + vec2(float(i & 1), float(i >> 1));
    float h1 = hash21(c + 0.7), h2 = hash21(c + 5.3), h3 = hash21(c + 9.1), a = h3 * 6.2832;
    vec2 d = mat2(cos(a), sin(a), -sin(a), cos(a)) * (q - c - 0.5 - (vec2(h1, h2) - 0.5) * 0.45);
#ifdef LM_LOOPS
    // (a loop of yarn seen at its own slant: a ring flattened to an ellipse, a round cord in section)
    d.y /= 0.25 + 0.5 * h2;
    float t = (length(d) - 0.2) / 0.16, h = (1.0 - t * t) * (0.6 + 0.4 * h1);
#else
    // (a tuft: a dome of fibre, a little lopsided)
    d.y /= 0.75 + 0.3 * h2;
    float l = length(d) / (0.4 + 0.14 * h1), h = (1.0 - l * l) * (0.7 + 0.3 * h2);
#endif
    h *= step(h3 * 0.999, density);
    if (h > best.x) best = vec2(h, h1);
  }
  return vec2(sqrt(max(best.x, 0.0)), best.y);
}
#endif
#ifdef LM_COVER
// A knit mesh's eyelets, p in stitches: how far from the nearest hole's edge (below 0 inside), on a staggered lattice
// every three wales and four courses.
float lmHole(vec2 p) {
  vec2 s = vec2(3.0, 2.88), q = p / s;
  q.x += 0.5 * mod(floor(q.y), 2.0);
  vec2 d = (fract(q) - 0.5) * s;
  return length(d * vec2(1.0, 1.1)) - uCloth.z * 1.15;
}
float lmCover(vec2 uv, float foot) {
  float r = uCloth.z * 1.15, e = 0.05 + foot;
  return mix(1.0 - 3.1416 * r * r / 9.5, smoothstep(-e, e, lmHole(uv * uWeaveThreads)), 1.0 - smoothstep(0.3, 0.6, foot));
}
#endif

Weave lmYarns(vec2 uv, float foot, float diagW) {
  vec2 p = uv * uWeaveThreads, cell = floor(p);
  vec3 warpC = uWeaveWarp, weftC = uWeaveWeft;
  Weave w;
#ifdef CL_KNIT
  float kind = float(CL_KNIT), bump = 0.0, shade = 1.0;
  vec2 q = p;
#ifdef LM_CABLE
  {
    // A panel: a gutter of purl K wales wide, then two strands of K wales crossing every 4 K courses, the one moving
    // right laid over the other. Each strand's stitches follow it, so its wales lean as it crosses.
    float K = uLmC.w, R = 3.0 * K, P = 2.88 * K, lx = p.x - floor(p.x / R) * R, panel = floor(p.x / R);
    if (lx < K) { kind = 4.0; bump = -0.1; }
    else {
      float x = lx - K, s = smoothstep(0.0, 0.55, fract(p.y / P)), hw = 0.5 * K;
      float d1 = x - hw - K * s, d2 = x - 3.0 * hw + K * s, cr = 4.0 * s * (1.0 - s);
      bool one = abs(d1) < hw;
      float d = one ? d1 : d2, xs = d / hw;
      q = vec2(d + hw + (one ? 0.0 : 3.0 * K) + panel * 7.0 * K, p.y);
      bump = 0.3 * sqrt(max(1.0 - xs * xs, 0.0)) + (one ? 0.1 : -0.25) * cr;
      shade = (0.75 + 0.25 * sqrt(max(1.0 - xs * xs, 0.0))) * (one ? 1.0 : 1.0 - 0.4 * cr);
    }
  }
#endif
  w = knit(q, foot, kind, warpC, weftC, uWeaveFleck, uWeaveShape, uWeaveFibre);
  w.h = w.h * 0.8 + bump;
  w.color *= shade;
#ifdef LM_COVER
  {
    // (the yarns pulled round each eyelet into a firmer ring, sloping down into the hole)
    float hd = lmHole(p);
    w.h = w.h * smoothstep(-0.3, 0.9, hd) + 0.2 * exp(-pow((hd - 0.35) / 0.3, 2.0));
  }
#endif
#else
  vec4 pat = uWeavePattern;
#ifdef LM_REVERSE
  if (mod(floor(cell.x / uLmA.x), 2.0) > 0.5) pat.y = -pat.y;
#endif
#ifdef LM_RIP
  vec2 rip = step(mod(cell, uLmA.y), vec2(1.5));
  if (rip.x + rip.y > 0.5) pat = vec4(2.0, 1.0, 1.0, 2.0);
#endif
#ifdef LM_SETT
#ifdef LM_DRIFT
  {
    // (drift: the stripes wander a yarn or two either way, as the reed's dents and the beating vary along the cloth,
    // and the weft is not quite square to the warp)
    float dn = vnoise(p * 0.01 + 3.0) - 0.5;
    vec2 dr = uLmD.y * vec2(4.0 * dn, -3.0 * dn + 0.01 * p.x);
    warpC = lmSett(p.x + dr.x, foot, 0, uLmSettN.x, uLmSettN.y);
    if (uLmSettN.z > 0.0) weftC = lmSett(p.y + dr.y, foot, 8, uLmSettN.z, uLmSettN.w);
  }
#else
  warpC = lmSett(p.x, foot, 0, uLmSettN.x, uLmSettN.y);
  if (uLmSettN.z > 0.0) weftC = lmSett(p.y, foot, 8, uLmSettN.z, uLmSettN.w);
#endif
#endif
#ifdef LM_FIGURE
  float fig = lmFigure(p, foot);
  if (fig > 0.5) pat = uLmFigPat;
  weftC = mix(weftC, uLmFig, fig);
#endif
#if defined(LM_IKAT) || defined(LM_SHIBORI)
  {
    // (each yarn's own slip along its length: in bundles of six for ikat's tied warp, yarn by yarn for shibori's
    // wicking; faded to the motif's mean shape far off)
    float S = uLmC.y / uWeaveThreads, e = 0.015 + foot * S, near = 1.0 - smoothstep(0.3, 1.0, foot);
    vec2 yarn = mix(cell + 0.5, p, 1.0 - near);
    float sx = (hash21(vec2(floor(cell.x / 6.0), 4.1)) - 0.5) * 0.12 + (hash21(vec2(cell.x, 9.3)) - 0.5) * 0.05;
    vec3 dyeX = uLmDye * (0.92 + 0.16 * hash21(vec2(cell.x, 2.0)));
    warpC = mix(warpC, dyeX, lmDyed(vec2(yarn.x, p.y) * S + vec2(0.0, sx * near), e));
#ifdef LM_SHIBORI
    float sy = (hash21(vec2(cell.y, 3.7)) - 0.5) * 0.03;
    weftC = mix(weftC, uLmDye * (0.92 + 0.16 * hash21(vec2(cell.y, 6.0))), lmDyed(vec2(p.x, yarn.y) * S + vec2(sy * near, 0.0), e));
#endif
  }
#endif
  w = weave(p, foot, diagW, pat, warpC, weftC, uWeaveShape, uWeaveFibre);
#ifdef LM_RIP
  // (the doubled yarns stand proud of the rest where they lie on top, and catch a little more light: the grid holds
  // to a few yarns a pixel)
  float rk = 1.0 - smoothstep(1.5, 4.0, foot);
  w.h += 0.22 * (weaveUp(cell, pat) > 0.5 ? rip.x : rip.y) * rk;
  w.color *= 1.0 + 0.12 * max(rip.x, rip.y) * rk;
#endif
#endif
  // (when the relief is deepened for puckers, loops or stitches, the yarns keep their own depth)
  w.h = 0.5 + (w.h - 0.6) * uLmD.x;
#ifdef LM_CRINKLE
  {
    // (pebbles some eight yarns across and finer ones among them)
    float n = 0.6 * vnoise(p * 0.12 + 1.7) + 0.4 * vnoise(p * vec2(0.3, 0.38) + 8.1), k = uLmB.x * (1.0 - smoothstep(2.0, 6.0, foot));
    w.h += 1.2 * k * (n - 0.5);
    w.color *= 1.0 + 0.4 * k * (n - 0.5);
  }
#endif
#ifdef LM_PUCKER
  {
    vec2 st = lmStripe(p.x);
    // (blisters a few yarns long, ridged where the slack cloth folds over itself)
    float b = 0.6 * vnoise(p * vec2(0.3, 0.2) + 4.0) + 0.4 * vnoise(p * vec2(0.55, 0.45) + 11.0);
    b = 1.0 - abs(2.0 * b - 1.0);
    float k = uLmB.y * st.x * sqrt(sin(3.1416 * st.y)) * (1.0 - smoothstep(2.0, 6.0, foot));
    w.h += k * 1.6 * (b - 0.6);
    w.color *= 1.0 + 0.35 * k * (b - 0.5);
  }
#endif
#ifdef LM_NUBS
  {
#ifdef LM_LOOPS
    float size = 2.2, density = uLmB.z;
#else
    float size = 1.1, density = uLmB.w;
#endif
    vec2 nb = lmNub(p, size, density);
    float k = 1.0 - smoothstep(0.35, 0.9, foot / size), on = smoothstep(0.0, 0.25, nb.x) * k;
#ifdef LM_LOOPS
    // (each loop one of the yarns' colours, as a bouclé is plied from several)
    vec3 c = nb.y < 0.5 ? uWeaveWarp : nb.y < 0.9 ? uWeaveWeft : uWeaveFleck;
#else
    vec3 c = w.color * (1.05 + 0.25 * (vnoise(p * vec2(3.0, 0.8) + nb.y * 9.0) - 0.5));
#endif
    w.color = mix(w.color * mix(1.0, 0.75, density * k), c * (0.7 + 0.3 * nb.x), on);
    w.h = max(w.h - 0.15 * density * k, 0.45 + 0.55 * nb.x * k);
    w.aniso *= 1.0 - on;
  }
#endif
#ifdef LM_STITCH
  {
    // Sashiko: rows and columns every G yarns, each a running stitch G long, on and off, each row and column
    // starting on or off by chance (hitomezashi). The thread a round cord rising out of the cloth and diving back.
    float G = uLmC.z, hw = max(0.1 * G, 0.8), best = 0.0, along = 0.0;
    vec2 dir = vec2(1.0, 0.0);
    for (int i = 0; i < 2; i++) {
      vec2 q = i == 0 ? p : p.yx;
      float row = floor(q.y / G + 0.5), x = (q.y - row * G) / hw;
      float s = q.x / G + step(0.5, hash21(vec2(row, float(i) * 13.0 + 2.0))), t = fract(s);
      float h = step(mod(floor(s), 2.0), 0.5) * sqrt(max(1.0 - x * x, 0.0)) * sqrt(clamp(min(t, 1.0 - t) * G / (1.5 * hw), 0.0, 1.0));
      if (h > best) { best = h; dir = i == 0 ? vec2(1.0, 0.0) : vec2(0.0, 1.0); along = q.x; }
    }
    float k = 1.0 - smoothstep(0.6, 1.6, foot / hw), on = smoothstep(0.0, 0.2, best) * k;
    // (the thread's ply twist, and its round section shaded)
    vec3 th = uLmStitch * (0.72 + 0.28 * best) * (0.9 + 0.1 * sin(along * 6.0 / hw + dot(p, dir.yx) * 2.0));
    w.color = mix(w.color, th, on);
    w.h = mix(w.h, 0.6 + 0.4 * best, on);
    w.fibre = normalize(mix(w.fibre, dir, on));
    w.aniso = mix(w.aniso, 0.35, on);
  }
#endif
  return w;
}
`;
