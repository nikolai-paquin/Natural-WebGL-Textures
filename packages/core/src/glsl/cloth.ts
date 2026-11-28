// The cloth as a piece, around its yarns (glsl/weave.ts, glsl/knit.ts): the creases and crumples of cloth that has
// been washed and handled, ironed fold lines, the cut edge fraying into loose threads, a stitched hem, open gaps you
// can see through, and the cloth's own marks of wear (faded ridges, pills, snagged yarns). Its height function,
// clothHeight, is the structure height the shared depth layer (glsl/depth.ts) draws: x the large relief (creases,
// folds, the hem's double layer), carried by the mesh where it is dense enough, y the yarns' relief, marched.
// Everything is read in the cloth's UVs, which are in world units (a UV unit is a unit of cloth).
//
// Crumple: a network of soft, irregular creases. Washed cloth dries with sharp fold lines and soft pillows between
// them; here each of three scales (about 40, 15 and 6 cm across) is a ridged noise (one minus the folded value
// noise, sharp where the noise crosses its middle: Musgrave's ridged multifractal, in Ebert et al., "Texturing and
// Modeling: A Procedural Approach", 1994/2003), stretched and turned so the creases run long and every way, its
// lookup warped by a coarser noise so they wander, and each crease made a ridge or a valley by a slow noise of its
// own. Pressed: a few straight, sharp fold lines, alternately ridge and valley, as left by an iron on a folded cloth.
// Fray: within `fray` of a cut edge the yarns that run along the edge have pulled out, so the crossing yarns hang
// free as a fringe, each to its own length, curling a little towards its end; the woven body's edge is ragged.
// Openness: where neither a warp nor a weft yarn covers, the cloth is a hole (cut out by a dithered test, after
// J. Jimenez's interleaved gradient noise, "Next Generation Post Processing in Call of Duty: Advanced Warfare",
// SIGGRAPH 2014, so partial cover at a distance becomes a fine even screen); the shadow pass cuts the same holes.
// Written for this project from the sources cited; no third-party shader code.
//
// Uniforms (declared by the fabric material): uWeaveThreads, uWeaveShape, uCloth (crumple, pressed, openness,
// translucency), uClothEdge (fray, hem, -, -), uClothBox (the UVs' least u, v and greatest u, v), uClothSides (which
// edges are cut: left, right, bottom, top, 0 or 1), uClothWear (fading, pilling, thread pulls, -).
// The loom entry (glsl/loom.ts) takes over the yarns (LM_YARNS: lmYarns) and adds holes of its own (LM_COVER: lmCover).
// Cost per pixel of clothHeight: the yarns' height (WEAVE or KNIT) plus, when used, crumple 6 vnoise, pressed a few
// adds, the edges 4 hash21 and 1 vnoise, pills 1 hash21, pulls 2 hash21. Cut holes: a few smoothsteps.

export const CLOTH = /* glsl */ `
// (which face is being drawn: the back face sees the large relief inverted, a ridge on one side a valley on the other)
float clSide = 1.0;
mat2 clRot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
// The crumple's height at p (UV units), about -1 to 1, scales finer than the footprint px faded out. (Each scale's
// noise is two lookups at a fifth apart, so value noise's flat facets do not show as patches; the crease's crest is
// rounded a little, the fold of a cloth rather than of paper.)
float clCrumple(vec2 p, float px) {
  float s = 0.0, a = 0.5, f = 2.6;
  for (int i = 0; i < 3; i++) {
    vec2 q = clRot(1.9 * float(i) + 0.4) * p * f;
    q += 0.7 * vec2(vnoise(q * 0.4 + 3.1), vnoise(q * 0.4 + 8.3));
    vec2 e = q * vec2(0.5, 1.5) + float(i) * 17.0;
    float n = 0.6 * vnoise(e) + 0.4 * vnoise(e * 1.23 + 5.0), d = 2.0 * n - 1.0;
    // (the ridge: 1 on the crease line, falling off quickly; soft pillows between)
    float r = 1.0 - sqrt(d * d * 5.0 + 0.01);
    float sgn = smoothstep(0.3, 0.7, vnoise(q * 0.23 + 41.0)) * 2.0 - 1.0;
    s += a * (sgn * max(r, 0.0) * 1.3 + 0.8 * d * d) * (1.0 - smoothstep(0.15, 0.45, px * f * 1.6));
    f *= 2.5; a *= 0.42;
  }
  return s - 0.25;
}
// Ironed fold lines: the cloth once folded in three one way and in two the other, each fold a crisp ridge (rounded
// at its crest, about a centimetre across) standing up where the iron pressed it, fading in and out along its length.
float clPressed(vec2 p) {
  vec2 q = clRot(0.03) * p, k = q / vec2(1.13, 0.94) + vec2(0.35, 0.25);
  vec2 d = (fract(k) - 0.5) * vec2(1.13, 0.94) / vec2(0.012, 0.014);
  vec2 along = 0.6 + 0.4 * vec2(vnoise(vec2(q.y * 2.0, 1.0)), vnoise(vec2(q.x * 2.0, 4.0)));
  return along.x / (1.0 + d.x * d.x) + along.y / (1.0 + d.y * d.y);
}
// The cut edges: how far in from each cut edge the point lies, in UV units; the least of them and which way the
// threads hanging there run (0 along u, from a side edge; 1 along v, from the top or bottom).
vec2 clEdge(vec2 uv) {
  vec4 d = vec4(uv.x - uClothBox.x, uClothBox.z - uv.x, uv.y - uClothBox.y, uClothBox.w - uv.y);
  d = mix(vec4(9.0), d, uClothSides);
  float side = min(d.x, d.y), end = min(d.z, d.w);
  return side < end ? vec2(side, 0.0) : vec2(end, 1.0);
}
// (set by clFray: 1 on a stitch of the hem's seam)
float clStitch = 0.0;
// The fray at uv: x 1 in the fringe (beyond the ragged edge of the woven body), y how much of the fringe thread
// covers the point, z the thread's across position (-1 to 1, for its round section), w 1 in the hem's band.
vec4 clFray(vec2 uv) {
  vec2 e = clEdge(uv);
  float T = uWeaveThreads, fray = uClothEdge.x;
  vec2 g = uv * T;
  // (along the edge: the thread's index; t: yarns in from the edge)
  float along = e.y > 0.5 ? g.x : g.y, t = e.x * T;
  float Fmax = fray * 8.0, F = Fmax * (0.6 + 0.4 * vnoise(vec2(along * 0.15, 3.0)));
  float id = floor(along), hid = hash21(vec2(id, 5.0));
  // (each thread hangs to its own length; a few are gone; each curls a little sideways towards its end)
  float len = F * (0.2 + 0.8 * hash21(vec2(id, 9.0))) * step(0.12, hid);
  float beyond = max(F - t, 0.0);
  float a = fract(along + (hid - 0.5) * 0.15 * beyond * beyond / max(F, 1.0)) - 0.5;
  float hw = 0.32 * (1.0 - 0.3 * uCloth.z);
  float cover = (1.0 - smoothstep(hw * 0.8, hw, abs(a))) * step(F - len, t);
  // (the hem: a straight band inside the fray, folded under and sewn, a row of stitches along its inner side)
  float hemW = uClothEdge.y * 0.1 * T, hem = uClothEdge.y > 0.0 ? step(Fmax, t) * step(t, Fmax + hemW) : 0.0;
  float sw = abs(t - Fmax - hemW + 2.0);
  clStitch = hem * (1.0 - smoothstep(0.25, 0.45, sw)) * step(0.3, fract(along / 5.0 + 0.1 * floor(t)));
  return vec4(step(t, F) * step(0.001, fray), cover, a / hw, hem);
}
// How much of the cloth there is at uv, 0 a hole to 1 solid: the open gaps between yarns (openness), the fray's
// fringe. Woven cloth only; knits and the hem are solid. foot: threads in a pixel; once the yarns are under about
// two pixels the gaps are their mean share, so the dithered cut is an even screen rather than a moire.
float clCover(vec2 uv, float foot) {
  float c = 1.0;
#ifdef LM_COVER
  c = lmCover(uv, foot);
#endif
#ifdef CL_OPEN
  {
    // (each yarn wandering sideways as the weave's slub has it: the same noise as glsl/weave.ts's n2)
    vec2 p = uv * uWeaveThreads, cell = floor(p);
    vec2 n2 = vec2(vnoise(vec2(p.y * 0.25 + 13.1, cell.x * 1.618 + 77.0)), vnoise(vec2(p.x * 0.25 + 13.1, cell.y * 1.618 + 5.7)));
    vec2 g = abs(fract(p) - 0.5 - uWeaveShape.z * (n2 - 0.5) * 0.16);
    float hw = 0.5 - 0.4 * uCloth.z, e = 0.04 + foot;
    vec2 band = 1.0 - smoothstep(vec2(hw - e), vec2(hw + e), g);
    c = mix(1.0 - (1.0 - 2.0 * hw) * (1.0 - 2.0 * hw), max(band.x, band.y), 1.0 - smoothstep(0.3, 0.6, foot));
  }
#endif
#ifdef CL_FRAY
  vec4 f = clFray(uv);
  c = mix(c, f.y, f.x);
  c = max(c, f.w);
#endif
  return c;
}
// Stray fibres lying across the yarns (g in threads, foot threads per pixel): in cells two and a half threads wide,
// some holding an arc of fibre, of its own radius and turn, a few hundredths of a thread thick (widened to a pixel and
// faded by as much, so a fibre finer than a pixel is a faint line, never a sparkle). How many: fuzz; how long:
// fuzzLength. 4 cells looked at, 3 hash21 each.
float clStray(vec2 g, float foot) {
  float m = 0.0;
  vec2 b = floor(g / 2.5 - 0.5);
  for (int i = 0; i < 4; i++) {
    vec2 c = b + vec2(float(i & 1), float(i >> 1));
    float h = hash21(c + 0.3), a0 = 6.2832 * hash21(c + 4.1), R = 1.0 + 3.0 * hash21(c + 8.9);
    vec2 o = g - (c + 0.5) * 2.5, d = o / max(length(o), 1e-4);
    float ang = abs(fract((atan(d.y, d.x) - a0) / 6.2832 + 0.5) - 0.5) * 6.2832;
    float run = step(h, uWeaveFibre.x * 0.7) * (1.0 - smoothstep(0.4, 0.6, ang / (0.3 + 1.2 * uClothEdge.z)));
    float w = 0.05;
    m = max(m, run * (1.0 - smoothstep(0.0, w + foot, abs(length(o) - R))) * w / (w + foot));
  }
  return m;
}
// (a stable threshold per pixel for the cut: interleaved gradient noise)
float clDither(vec2 px) { return fract(52.9829189 * fract(dot(px, vec2(0.06711056, 0.00583715)))); }

Weave clYarns(vec2 uv, float foot, float diagW) {
#if defined(LM_YARNS)
  return lmYarns(uv, foot, diagW);
#elif defined(CL_KNIT)
  return knit(uv * uWeaveThreads, foot, float(CL_KNIT), uWeaveWarp, uWeaveWeft, uWeaveFleck, uWeaveShape, uWeaveFibre);
#else
  return weave(uv * uWeaveThreads, foot, diagW, uWeavePattern, uWeaveWarp, uWeaveWeft, uWeaveShape, uWeaveFibre);
#endif
}
// Pills: small balls of tangled fibre, scattered, more where the cloth rubs (the crowns of creases).
float clPill(vec2 uv, float px) {
  vec2 g = uv * uWeaveThreads * 0.45, c = floor(g), f = fract(g) - 0.5;
  float h = hash21(c + 3.7);
  vec2 o = f - (vec2(hash21(c + 1.1), hash21(c + 2.3)) - 0.5) * 0.5;
  float r = 0.16 + 0.12 * h;
  return step(h, 0.55 * uClothWear.y) * smoothstep(r, r * 0.3, length(o)) * (1.0 - smoothstep(0.3, 0.8, px * uWeaveThreads * 0.45));
}
// Thread pulls: now and then a yarn snagged and drawn up for a stretch, standing proud of its neighbours.
float clPull(vec2 uv) {
  vec2 g = uv * uWeaveThreads;
  float id = floor(g.y), run = g.x * 0.04 + hash21(vec2(id, 1.0)) * 9.0, seg = floor(run);
  float on = step(hash21(vec2(id, seg)), 0.025 * uClothWear.z);
  return on * smoothstep(0.0, 0.2, fract(run)) * smoothstep(1.0, 0.75, fract(run)) * (1.0 - smoothstep(0.15, 0.45, abs(fract(g.y) - 0.5)));
}
// The height the depth layer draws: x the large relief, y the yarns, each 0..1 about 0.5.
vec2 clothHeight(vec3 p, float px) {
  vec2 uv = p.xy;
  float big = 0.0;
#ifdef CL_CRUMPLE
  big += uCloth.x * clCrumple(uv, px);
#endif
#ifdef CL_PRESSED
  big += uCloth.y * clPressed(uv);
#endif
  float foot = px * uWeaveThreads;
  float y = clYarns(uv, foot, foot).h;
#ifdef CL_FRAY
  {
    // (the fringe's threads lie round and loose, the hem's double layer stands a little proud, its stitches pull in)
    vec4 f = clFray(uv);
    y = mix(y, 0.25 + 0.5 * sqrt(max(1.0 - f.z * f.z, 0.0)), f.x) + 0.35 * clStitch;
    big += 0.35 * f.w;
  }
#endif
#ifdef CL_PILL
  y += 0.6 * clPill(uv, px);
#endif
#ifdef CL_PULL
  y += 0.5 * clPull(uv);
#endif
  return vec2(0.5 + 0.5 * clSide * big, y);
}
`;
