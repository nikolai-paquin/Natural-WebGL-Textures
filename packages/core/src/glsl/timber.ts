// Wood and plant surfaces with more to them than growth rings: charred wood split into an alligator skin, burl's
// eyes, knotty pine with its resin, the plies of a plywood edge, cork, bark's plates and furrows, bamboo culms and
// woven cane. Worked out per pixel in the object's own coordinates, as the solids are (glsl/solid.ts, whose wood() and
// woodHeight() the ring kinds build on), one kind compiled in by its define, with the relief drawn by the shared
// depth layer (glsl/depth.ts): the large relief (x: the char's cracks, the bark's furrows, cork's lenticels, a culm's
// round, the cane's over and under) and the fine (y: fibres, pores, grit, flakes).
//
// Sources (written for this project from them, no third-party shader code):
// - Cells after Worley, "A Cellular Texture Basis Function" (SIGGRAPH 1996): F2 - F1 is the distance to the line
//   between two cells, so a crack (char, bark) is where it is small, a rounded block where it is large.
// - Charred wood (yakisugi): the char layer shrinks as it forms and splits into blocks along and across the grain,
//   deeper cracks round larger blocks, finer checks on them; the char is black with a faint silvery lustre on the
//   blocks' crowns, grey ash lodged in the cracks (the pattern char takes as described in the USDA Forest Products
//   Laboratory's "Wood Handbook", 2010, ch. 18 on fire performance). Brushed char shows brown wood on the ridges.
// - Burl: grain swirled round many dormant buds; each bud an eye, a dark pith ringed by its own growth rings, the
//   figure the ring field read through a warp of turbulent noise (Perlin, "An Image Synthesizer", SIGGRAPH 1985).
// - Knots: a branch's own rings, its rim checked dark where a dead knot shrank from the wood, the stem's rings bent
//   round it (the ring field pushed outward near the knot, as the stem's fibres flow round a branch: "Wood Handbook",
//   ch. 4); resin pooled amber and glossy round knots and in streaks.
// - Plywood: thin veneers glued with the grain crossed, so the edge shows long-grain plies between end-grain ones,
//   each a different tint, dark glue lines, now and then a gap in an inner ply (a core void).
// - Cork: the bark of the cork oak, a tissue of tiny closed cells (fine porous grit) pierced by lenticels, dark
//   channels running through it, in faint yearly bands (Gibson, Easterling & Ashby, "The structure and mechanics of
//   cork", Proc. R. Soc. A 1981).
// - Bark: plates split apart by growth into long furrows, the plates' surface flaking in layers (terraces of a
//   noise), lichen on the plates.
// - Bamboo: culms laid side by side, each round in section, a raised node ring with a sheath scar every so often,
//   a waxy skin with fine fibres along it and the darker spots of smoked or spotted bamboo.
// - Woven cane: flat cane strips in a plain weave, each arching over one crossing and under the next, open squares
//   between them; cane's skin is glassy, its highlight running along each strip.
//
// Uniforms: the wood's (uSolidC0..3, uSolidA, uSolidB, uSolidD, from solid/params.ts), uTmA (features per unit S,
// cracks, ash, resin), uTmB (variation, -, -, -), uTmK0 the accent colour, uTmK1 the deep colour, uSolidC2 the body.
// Cost per call of timberHeight: char 2 cell searches and 2 vnoise3 and the wood's height; burl 1 search, 3 fbm3f and
// the wood's height; pine 1 search and the wood's; plywood a few vnoise3; cork 1 search, 2 vnoise3 and a grit; bark
// 1 search and 1 fbm3f; bamboo 3 vnoise3; cane 2 vnoise3. The colour adds wood() for the ring kinds (3 fbm3f, 5 vnoise3).

/** vec2 timberHeight(vec3 p, float px), the relief; and (TIMBER_COLOUR) Solid timber(vec3 p, float px, float crevice).
 * Need NOISE3, DEPTH_PARS, the wood's height (SOLID_HEIGHT) and, for the colour, SOLID and WOOD. */
export const TIMBER_HEIGHT = /* glsl */ `
// (what one kind works out at a point, shared by its height and its colour: m the large relief, f the fine, a and b
// two masks the colour reads (cracks or eyes or holes, then ash or resin or nodes), w a position the rings are read at)
struct Tm { float m; float f; float a; float b; float c; vec3 w; vec2 id; };
// Cells in a plane, searched over all nine neighbours so F2 (and the line between cells) is exact: x F1, y F2, z and
// w two random numbers of the nearest cell. (The depth layer's eight-cell search can miss the second nearest, which
// shows as a straight seam where a knot's influence is faded by F2 - F1.)
vec4 tmCell2(vec2 q, out vec2 near) {
  vec2 b = floor(q), f = q - b;
  float d1 = 9.0, d2 = 9.0; vec2 id = vec2(0.0); near = vec2(1.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = vec2(float(i), float(j)), k = b + c;
    vec2 o = c + 0.2 + 0.6 * vec2(hash31(vec3(k, 1.0)), hash31(vec3(k, 2.0))) - f;
    float d = dot(o, o);
    if (d < d1) { d2 = d1; d1 = d; id = vec2(hash31(vec3(k, 3.0)), hash31(vec3(k, 4.0))); near = o; } else if (d < d2) d2 = d;
  }
  return vec4(sqrt(d1), sqrt(d2), id);
}
Tm tmEval(vec3 p, float px) {
  float S = uTmA.x;
  Tm t; t.m = 0.5; t.f = 0.5; t.a = 0.0; t.b = 0.0; t.c = 0.0; t.w = p; t.id = vec2(0.0);
#ifdef TM_CHAR
  {
    // Blocks a little longer along the grain than across, their lines wandering; cracks between them, finer checks
    // across each block.
    vec3 q = p * vec3(S, S * 0.5, S);
    float wn = vnoise3(q * 0.6);
    vec4 c = dpCell4(q + vec3(0.2, -0.2, 0.0) * (wn - 0.5) * 2.0);
    float e = c.y - c.x, cw = 0.05 + 0.1 * uTmA.y, cpx = px * S;
    float crack = 1.0 - smoothstep(0.0, cw + cpx, e);
    // (a block's crown flat and rough, its edges rolled over into the crack)
    float crown = smoothstep(0.0, 0.22, e);
    // (finer checks, mostly across the grain: cells squashed along y)
    // (searched only where they are over a pixel or so: not for the cavity's coarser look, nor far off)
    float fine = 0.0;
    if (cpx * 3.4 < 0.25) {
      vec3 q2 = p * vec3(S * 2.6, S * 3.4, S * 2.6) + 5.0;
      vec4 c2 = dpCell4(q2 + 0.5 * vnoise3(q2 * 0.7));
      fine = (1.0 - smoothstep(0.0, 0.05 + cpx * 3.4, c2.y - c2.x)) * (1.0 - smoothstep(0.08, 0.25, cpx * 3.4)) * smoothstep(0.1, 0.3, e) * step(0.45, abs(c2.z - c2.w));
    }
    t.m = 0.4 + 0.35 * crown + 0.12 * (fract(c.z * 7.3 + wn) - 0.5) * crown - 0.8 * crack * (0.5 + uTmA.y);
    // (the hard late wood of each ring stands a little proud under the char, as brushing leaves it: the rings as
    // wood() lays them out, with one octave of wander instead of five)
    vec3 rc = p - vec3(0.3, 0.0, -1.5 + 0.09 * p.y);
    float rt = (length(rc.xz) + uSolidA.y * 0.16 * (vnoise3(p * vec3(1.1, 0.18, 1.1)) - 0.5)) * uSolidA.x;
    float late = smoothstep(0.45, 0.8, fract(rt)) * (1.0 - smoothstep(0.2, 0.6, px * uSolidA.x * 1.2));
    t.f = 0.5 - 0.2 * fine * (1.0 - crack) + 0.2 * (late - 0.4) + (px * 70.0 < 0.6 ? 0.25 * (dpGrit(p * 70.0, px * 70.0) - 0.5) : 0.0);
    t.a = crack; t.b = fine; t.c = crown; t.id = c.zw;
  }
#endif
#ifdef TM_BURL
  {
    // The grain swirled round dormant buds; an eye at some of the cells' points, each ringed by its own rings.
    vec3 w1 = p * 2.6, w2 = p * 9.0;
    vec3 sw = vec3(vnoise3(w1), vnoise3(w1 + 5.2), vnoise3(w1 + 9.7)) - 0.5;
    vec3 sf = (vec3(vnoise3(w2), vnoise3(w2 + 3.1), 0.5) - 0.5) * (1.0 - smoothstep(0.25, 0.6, px * 9.0));
    vec3 q = p * S;
    vec4 c = dpCell4(q + 0.6 * vec3(vnoise3(q * 0.4), vnoise3(q * 0.4 + 3.0), 0.0));
    // (the buds come in clusters: many eyes where a slow noise is high, few between)
    float cl = smoothstep(0.35, 0.65, vnoise3(p * 2.2 + 4.0)), cpx = px * S;
    float isEye = step(c.z, 0.2 + 0.7 * cl);
    float eye = isEye * (1.0 - smoothstep(0.06, 0.1 + cpx, c.x * (0.8 + 0.6 * c.w)));
    // (each eye's own tight rings, and the grain pulled round it)
    float ringed = isEye * (1.0 - smoothstep(0.1, 0.5, c.x));
    float halo = ringed * (0.5 + 0.5 * sin(c.x * 48.0)) * (1.0 - smoothstep(0.2, 0.5, cpx * 8.0));
    // (the rings wrap round each eye: pushed outward by up to a few rings near it)
    t.w = p + 0.06 * sw + 0.08 * sf
      + vec3(0.0, 0.0, 1.3 / uSolidA.x * isEye * (1.0 - smoothstep(0.0, 0.6, c.x)) * (0.6 + 0.8 * vnoise3(q * 3.0)));
    t.f = 0.5 - 0.15 * eye;
    t.m = 0.5 + 0.3 * (dpLumps(p, px) - 0.5);
    t.a = eye; t.b = halo; t.id = c.zw;
  }
#endif
#ifdef TM_PINE
  {
    // Knots: a few of the cells' points on the face (the cells read in x and y only), each a branch cut across.
    vec2 ko;
    vec4 c = tmCell2(p.xy * vec2(S, S * 0.55), ko);
    // (R in cells; the bend fades to nothing before the cell's edge, so neighbouring cells meet without a seam)
    float isK = step(c.z, 0.32), R = 0.05 + 0.05 * c.w, d = c.x / R;
    // (the stem's fibres part round the branch and close up again above and below it: the bend drawn out along y)
    float db = length(ko * vec2(1.0, 0.45)) / R;
    float bend = isK * exp(-db * db * 0.35) * smoothstep(0.0, 0.12, c.y - c.x);
    // (the stem's rings pushed out round the knot, so they bend and crowd round it)
    t.w = p + vec3(0.0, 0.0, 2.2 / uSolidA.x * bend);
    float kpx = px * S / R;
    float knot = isK * (1.0 - smoothstep(0.85, 1.0 + kpx, d));
    float rim = isK * (1.0 - smoothstep(0.0, 0.08 + kpx, abs(d - 0.95))) * step(0.4, c.w);
    float resin = uTmA.w * clamp(isK * exp(-d * 0.5) * smoothstep(0.0, 0.25, c.y - c.x) + 0.5 * smoothstep(0.72, 0.85, vnoise3(p * vec3(14.0, 1.6, 14.0))), 0.0, 1.0);
    t.f = woodHeight(t.w, px).y + 0.18 * knot - 0.55 * rim + 0.1 * resin;
    t.m = 0.5 + 0.4 * (dpLumps(p * vec3(1.0, 0.3, 1.0), px) - 0.5);
    t.a = knot; t.b = resin; t.c = rim; t.id = vec2(d, c.w);
  }
#endif
#ifdef TM_PLY
  {
    // Plies along y, each a veneer a little wavy, glue between, the grain crossed ply to ply.
    float y = p.y * S + 0.25 * (vnoise3(vec3(p.x * 1.3, 0.0, p.z * 1.3)) - 0.5);
    float k = floor(y), f = fract(y), cross = mod(k, 2.0), ppx = px * S;
    float glue = 1.0 - smoothstep(0.03, 0.06 + ppx, min(f, 1.0 - f));
    // (a core void: a gap in an inner ply, a lens a few centimetres long)
    float vs = floor(p.x * 2.5 + hash31(vec3(k, 3.0, 1.0)) * 7.0), vu = fract(p.x * 2.5 + hash31(vec3(k, 3.0, 1.0)) * 7.0);
    float gap = cross * step(hash31(vec3(k, vs, 9.0)), 0.18 * (0.3 + uTmA.y)) * (1.0 - smoothstep(0.1, 0.2, abs(f - 0.5) - 0.35 * sin(3.1416 * vu) + 0.3)) * step(0.15, vu) * step(vu, 0.85);
    t.w = cross > 0.5 ? vec3(p.x + k * 0.71, p.z * 0.3 + k * 1.3, p.y * 3.0) : vec3(p.y * 3.0 + k * 0.37, p.x, p.z + k * 0.53);
    float grit = dpGrit(p * 90.0, px * 90.0);
    t.f = 0.5 - 0.25 * glue - 0.12 * cross + 0.3 * cross * (grit - 0.5) + 0.12 * (grit - 0.5);
    t.m = 0.5 - 0.9 * gap;
    t.a = glue; t.b = gap; t.c = cross; t.id = vec2(k, 0.0);
  }
#endif
#ifdef TM_CORK
  {
    // Lenticels: dark channels through the cork, longer along y; the cork between, a fine closed-cell grit in
    // faint yearly bands.
    // Granules of cork bark pressed together, each its own shade, with small gaps between them; in them the
    // lenticels, dark pores and channels of the bark.
    vec3 q = p * S;
    vec4 c = dpCellWarped(p, S);
    float cpx = px * S, e = c.y - c.x;
    float seam = (1.0 - smoothstep(0.0, 0.035 + cpx, e)) * step(0.3, abs(c.z - c.w)) * (1.0 - smoothstep(0.2, 0.5, cpx)) * step(0.5, vnoise3(q * 0.9));
    vec4 l = dpCell4(p * vec3(S * 2.4, S * 1.6, S * 2.4) + 9.0);
    float isL = step(l.z, 0.12 + 0.35 * uTmA.y), lr = (0.1 + 0.18 * l.w) * (0.6 + 0.5 * uTmA.y);
    float lent = isL * (1.0 - smoothstep(lr * 0.5, lr + cpx * 2.4, l.x));
    float grit = dpGrit(p * S * 6.0, px * S * 6.0), pore = dpGrit(p * S * 22.0 + 4.0, px * S * 22.0);
    t.m = 0.5 + 0.25 * (dpLumps(p, px) - 0.5) + 0.15 * (c.z - 0.5) - 0.45 * seam - 0.7 * lent;
    t.f = 0.5 + 0.45 * (grit - 0.5) + 0.4 * (pore - 0.5);
    t.a = max(lent, 0.25 * seam); t.b = c.z; t.c = grit; t.id = c.zw;
  }
#endif
#ifdef TM_BARK
  {
    // Plates split apart into furrows running up the trunk (y); the plates flaking in layers.
    vec3 q = p * vec3(S, S * 0.32, S);
    q += 0.45 * vec3(vnoise3(q * 0.7), 0.0, vnoise3(q * 0.7 + 3.0));
    vec4 c = dpCell4(q);
    float e = c.y - c.x, fw = 0.1 + 0.28 * uTmA.y, cpx = px * S;
    float wall = smoothstep(0.0, fw * 2.2 + cpx, e);
    float n = fbm3f(p * vec3(S * 2.2, S * 0.9, S * 2.2) + c.z * 9.0, px * S * 2.2);
    float st = floor(n * 4.0) * 0.25 + 0.25 * smoothstep(0.0, 0.2, fract(n * 4.0));
    float fib = vnoise3(p * vec3(S * 18.0, S * 1.5, S * 18.0)) * (1.0 - smoothstep(0.2, 0.5, cpx * 18.0));
    t.m = 0.08 + 0.72 * wall + 0.28 * (st - 0.5) * wall;
    t.f = 0.5 + 0.4 * (fib - 0.5) * (1.0 - wall * 0.6) + 0.3 * (dpGrit(p * S * 12.0, cpx * 12.0) - 0.5) * wall;
    t.a = 1.0 - wall; t.b = st; t.c = n; t.id = c.zw;
  }
#endif
#ifdef TM_BAMBOO
  {
    // Culms side by side along x, each round; nodes every so often along it.
    float u = p.x * S, k = floor(u), x = 2.0 * fract(u) - 1.0, h1 = hash31(vec3(k, 1.0, 5.0));
    float round_ = sqrt(max(1.0 - x * x, 0.0)), gapW = 0.05 + px * S * 2.0;
    float gap = smoothstep(1.0 - gapW * 2.0, 1.0, abs(x));
    float L = 0.55 + 0.35 * h1, y = p.y / L + h1 * 7.0, dy = (fract(y) - 0.5) * L;
    float nw = 0.012 + px;
    float node = 1.0 - smoothstep(nw * 0.4, nw, abs(dy));
    float scar = 1.0 - smoothstep(0.003, 0.006 + px, abs(dy + 0.022));
    float swell = exp(-dy * dy * 300.0);
    float fib = 0.5 + (vnoise3(vec3(p.x * S * 60.0, p.y * 3.0, p.z * 60.0)) - 0.5) * (1.0 - smoothstep(0.2, 0.5, px * S * 60.0));
    t.m = 0.12 + 0.78 * round_ * (1.0 - gap) + 0.06 * swell;
    t.f = 0.5 + 0.35 * node - 0.3 * scar + 0.25 * (fib - 0.5);
    t.a = gap; t.b = node; t.c = scar; t.id = vec2(k, h1); t.w = vec3(x, dy, fib);
  }
#endif
#ifdef TM_RATTAN
  {
    // Flat cane strips in a plain weave: vertical strips up in one checker square, horizontal in the other.
    vec2 q = p.xy * S, c = floor(q), f = fract(q) - 0.5;
    float hw = 0.4 - 0.12 * uTmA.y, aa = px * S + 0.01;
    float onV = 1.0 - smoothstep(hw - aa, hw + aa, abs(f.x)), onH = 1.0 - smoothstep(hw - aa, hw + aa, abs(f.y));
    // (each strip rises over one crossing and dives under the next, the two directions out of step: the higher is seen)
    float hv = onV > 0.5 ? 0.55 + 0.4 * cos(3.1416 * (q.y - 0.5 + c.x)) : -1.0;
    float hh = onH > 0.5 ? 0.55 - 0.4 * cos(3.1416 * (q.x - 0.5 + c.y)) : -1.0;
    bool vTop = hv >= hh;
    float on = max(onV, onH), x = vTop ? f.x : f.y;
    // (its section flat with rounded edges)
    float sec = sqrt(max(1.0 - pow(abs(x) / hw, 6.0), 0.0));
    t.m = mix(0.0, (0.3 + 0.7 * max(max(hv, hh), 0.0)) * (0.85 + 0.15 * sec), on);
    float strip = vTop ? c.x : c.y + 101.0;
    float fib = vnoise3(vec3(vTop ? vec2(x * 30.0, q.y * 0.8) : vec2(q.x * 0.8, x * 30.0), strip));
    t.f = 0.5 + 0.25 * (sec - 0.8) + 0.15 * (fib - 0.5);
    t.a = 1.0 - on; t.b = sec; t.c = vTop ? 1.0 : 0.0; t.id = vec2(strip, 0.0);
    t.w = vec3(0.0, x, vTop ? q.y : q.x);
  }
#endif
  return t;
}
// (the last two points worked out, kept: the colour asks for the point the relief just did, after the cavity asked
// for it at a coarser footprint, and gets it without working it out a third time)
vec4 tmK0 = vec4(1e9), tmK1 = vec4(1e9);
Tm tmT0, tmT1;
Tm tmAt(vec3 p, float px) {
  vec4 k = vec4(p, px);
  if (k == tmK0) return tmT0;
  if (k == tmK1) return tmT1;
  Tm t = tmEval(p, px);
  tmK1 = tmK0; tmT1 = tmT0; tmK0 = k; tmT0 = t;
  return t;
}
vec2 timberHeight(vec3 p, float px) { Tm t = tmAt(p, px); return vec2(t.m, t.f); }
`;

export const TIMBER_COLOUR = /* glsl */ `
Solid timber(vec3 p, float px, float crevice) {
  Tm t = tmAt(p, px);
  vec3 body = uSolidC2, acc = uTmK0, deep = uTmK1;
  float vary = uTmB.x;
  Solid s = solidInit(body, uSolidD.y);
#if defined(TM_BURL) || defined(TM_PINE) || defined(TM_PLY)
  s = wood(t.w, px, crevice, uSolidC0, uSolidC1, uSolidC2, uSolidC3, uSolidA, uSolidB, uSolidD);
#endif
#ifdef TM_CHAR
  {
    // Char: black, a faint silvery lustre on the blocks' crowns; the brushed ridges showing brown wood under it.
    float g = vnoise3(p * 40.0);
    // (the wood under it, early or late by the ring's own relief: no need of the full wood colour here)
    float ringH = saturate(t.f * 1.6 - 0.3);
    vec3 wd = mix(uSolidC0, uSolidC1, ringH);
    float brush = uTmA.w * smoothstep(0.6, 0.85, t.c + 0.6 * (ringH - 0.5)) * (1.0 - t.a);
    s.color = body * (0.75 + 0.5 * g * t.c) * (1.0 + vary * 0.5 * (t.id.x - 0.5));
    s.color = mix(s.color, wd * 0.55, brush);
    // (the cracks' walls and floors: dull, dark, the char there crumbly)
    float wall = 1.0 - t.c;
    s.color = mix(s.color, deep * (0.45 + 0.5 * g), max(t.a * (1.0 - 0.5 * crevice), 0.8 * wall));
    // (ash: grey, lodged in the cracks and the checks, in patches on the crowns)
    float lodge = saturate(1.6 * t.a * (0.4 + 0.8 * g) + 0.25 * t.b);
    float ash = uTmA.z * saturate(lodge + 0.6 * smoothstep(0.6, 0.85, 0.8 * vnoise3(p * 4.0 + 2.0) + 0.2 * g) * (1.0 - t.c * 0.6));
    s.color = mix(s.color, acc * (0.65 + 0.5 * g), ash);
    s.rough = mix(mix(0.85, 0.97, max(t.a, wall)), 1.0, ash);
    s.aniso = 0.0;
  }
#endif
#ifdef TM_BURL
  {
    s.color = mix(s.color, deep * 0.7, 0.2 * t.b);
    s.color = mix(s.color, acc, 0.9 * t.a);
    s.color *= 1.0 + vary * 0.25 * (vnoise3(p * 1.5) - 0.5);
    s.aniso *= 0.5;
  }
#endif
#ifdef TM_PINE
  {
    // The knot: darker, reddish, its own rings tight round its pith; a dark checked rim on the dead ones; resin amber.
    float kr = 0.5 + 0.5 * sin(t.id.x * 14.0 + 2.0 * vnoise3(p * 30.0));
    // (darkest at the rim, where the branch's late wood is densest; a paler pith; its own rings between)
    vec3 kc = deep * (0.75 + 0.3 * kr) * mix(1.0, 0.7, smoothstep(0.3, 0.95, t.id.x));
    s.color = mix(s.color, kc, t.a);
    s.color = mix(s.color, deep * 0.25, t.c);
    s.color = mix(s.color, acc * (0.8 + 0.3 * vnoise3(p * 60.0)), 0.6 * t.b);
    s.rough = mix(s.rough, 0.12, t.b);
    s.color *= 1.0 + vary * 0.2 * (fbm3f(p * vec3(2.0, 0.4, 2.0), px * 2.0) - 0.5);
  }
#endif
#ifdef TM_PLY
  {
    s.color *= (0.9 + 0.2 * hash31(vec3(t.id.x, 4.0, 2.0)) * (0.5 + vary)) * (1.0 - 0.12 * t.c);
    s.color = mix(s.color, deep, 0.85 * t.a);
    s.color = mix(s.color, deep * 0.25, t.b);
    s.rough = mix(s.rough, 0.95, 0.5 * t.c + t.b);
    s.dir = t.c > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
    s.aniso *= 1.0 - t.c;
  }
#endif
#ifdef TM_CORK
  {
    float m = fbm3f(p * 3.0 + 1.0, px * 3.0);
    // (each granule its own shade, from pale to a dark, baked brown; pale crumbs; dark pores in the fine grit)
    s.color = body * (0.9 + 0.2 * m) * mix(1.0, 0.7 + 0.6 * t.b, vary) * (0.7 + 0.55 * t.c);
    s.color = mix(s.color, acc, uTmA.z * smoothstep(0.7, 0.85, t.c) * step(0.6, t.b));
    s.color = mix(s.color, deep, t.a);
    s.rough = 0.92;
  }
#endif
#ifdef TM_BARK
  {
    // Grey weathered plates, the furrows' fresh reddish-brown inside, lichen on the plates.
    s.color = body * (0.75 + 0.35 * t.b) * (1.0 + vary * 0.35 * (t.id.x - 0.5)) * (0.9 + 0.2 * t.c);
    s.color = mix(s.color, deep * (0.7 + 0.5 * vnoise3(p * 30.0)), smoothstep(0.3, 0.9, t.a));
    float li = uTmA.z * smoothstep(0.55, 0.7, fbm3f(p * 5.0 + 3.3, px * 5.0)) * (1.0 - t.a);
    s.color = mix(s.color, acc * (0.8 + 0.4 * vnoise3(p * 80.0)), li);
    s.rough = 0.95;
  }
#endif
#ifdef TM_BAMBOO
  {
    float k = t.id.x, h1 = t.id.y;
    vec3 c = body * (1.0 + vary * 0.35 * (h1 - 0.5)) * (0.8 + 0.4 * t.w.z) * (1.0 + vary * 0.3 * (vnoise3(p * vec3(6.0, 0.8, 6.0)) - 0.5));
    // (the culm's sides turn away: a little darker and greener toward them)
    c *= 0.82 + 0.18 * sqrt(max(1.0 - t.w.x * t.w.x, 0.0));
    float spot = uTmA.z * smoothstep(0.66, 0.8, vnoise3(p * vec3(16.0, 5.0, 16.0) + k * 3.1));
    c = mix(c, acc * (0.7 + 0.4 * vnoise3(p * 50.0)), spot);
    c = mix(c, deep, 0.6 * t.b + 0.5 * t.c);
    s.color = mix(c, deep * 0.2, t.a);
    s.rough = mix(0.28 + 0.2 * spot, 0.9, t.a);
    s.dir = vec3(0.0, 1.0, 0.0); s.aniso = 0.45 * (1.0 - t.a);
  }
#endif
#ifdef TM_RATTAN
  {
    // Cane: honey along the strip with fine streaks, its edges darker where the skin turns; nodes as darker bands.
    float sid = t.id.x, h = hash31(vec3(sid, 2.0, 7.0));
    float node = smoothstep(0.92, 1.0, vnoise3(vec3(t.w.z * 0.25, sid, 1.0)));
    vec3 c = body * (1.0 + vary * 0.4 * (h - 0.5)) * (0.88 + 0.24 * vnoise3(vec3(t.w.y * 30.0, t.w.z * 0.6, sid)));
    c *= 0.7 + 0.3 * t.b;
    c = mix(c, acc, 0.6 * node);
    s.color = mix(c, deep, t.a);
    s.rough = mix(0.3, 0.9, t.a);
    s.dir = t.c > 0.5 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    s.aniso = 0.5 * (1.0 - t.a);
  }
#endif
  return s;
}
`;
