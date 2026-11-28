// Laid and packed stone: bricks in bond, granite setts, flagstones, river pebbles, gravel, glazed tiles, zellige,
// mosaic tesserae and roof slates in courses. Worked out in object space as the other solids are (NOISE3, the depth
// layer's DEPTH_PARS and SOLID first), their relief drawn by the shared depth layer (depth.ts), which bakes it into a
// map, marches it for parallax and shadows each unit on its neighbours and joints.
// Uniforms, packed by masonry/params.ts:
//   uMsA (units per unit, variation, joint width as a share of a course, joint depth)
//   uMsB (unit length in courses, dome, tilt, ragged arrises)
//   uMsC (face grit, glaze, worn, the surface's roughness)
//   uMsD (bond: 0 running, 1 stack, 2 Flemish, 3 English; palette size 1 to 4; -, -)
//   colours uMsK0..uMsK3 the units' palette (uMsK0 is surface.color), uMsJ the mortar, grout, sand or underlay.
// One define names the kind: MS_BRICK, MS_SETT, MS_FLAG, MS_PEBBLE, MS_GRAVEL, MS_TILE, MS_ZELLIGE, MS_MOSAIC,
// MS_SLATE. Everything is laid out in a plane, q = (x + 0.7 z, y - 0.45 z) times the units per unit, as the coatings
// are: on a slab's face that is its own x and y.
//
// Where the layouts come from:
//  - Brick bonds as a bricklayer sets them out (Nash, "Brickwork", 1966; the Brick Development Association's "Brick
//    bonding", BDA 2007): stretcher (running) bond, each course shifted half a brick; Flemish bond, header and
//    stretcher alternating in each course with each header centred on the stretcher below; English bond, a course of
//    stretchers then a course of headers set a quarter brick over; stack bond with continuous perpends. A brick is
//    215 by 65 mm on a 10 mm joint, so a course is 75 mm and a stretcher three courses long.
//  - Setts and mosaic tesserae in courses whose joints across the course fall where they will: each joint jittered
//    from an even pitch, so units in a course differ in length and no joint lines up with the one below, as the
//    paviour's and the mosaicist's rule is (Pegoretti, "Manuale pratico per l'estimazione dei lavori", 1844, on setts;
//    Fiorentini Roncuzzi, "Arte e tecnologia del mosaico", 1971, on andamento: courses of tesserae that flow, here
//    bent by a slow warp).
//  - Flagstones (crazy paving) and gravel and pebbles as cells: Worley, "A Cellular Texture Basis Function"
//    (SIGGRAPH 1996), with the flagstone's edge the distance to the true cell wall (the nearest bisector of all
//    neighbours) so each stone is a straight-sided polygon as split stone is. Pebbles and gravel are one stone per cell
//    overlapping its neighbours, the proudest drawn on top, as a packed bed is seen from above (stones lie where
//    they settle, each partly over the next): a pebble an ellipsoid of its own size and turn (river pebbles are
//    oblate, worn round: Krumbein, "Measurement and geological significance of shape and roundness", J. Sed. Petrology
//    1941), a gravel stone a convex polygon of five planes, faceted and sharp-edged as crushed stone is.
//  - Roof slates double-lapped in courses (Bates, "Slating and Tiling", BS 5534's terms): each slate's tail lies on
//    the course below, so its exposed face slopes back from a proud bottom edge, and the next course's edge steps out
//    over it by one slate's thickness; the perpends between slates show the darker slate beneath; dressed edges
//    ragged.
//  - Zellige: hand-cut squares of glazed terracotta (Paccard, "Le Maroc et l'artisanat traditionnel islamique dans
//    l'architecture", 1980): each face cushioned and warped as it dried, the glaze pooled darker in its hollows and
//    thin over its raised rim and chipped arrises, each tile a shade apart; laid nearly tight.
//  - Glaze colour thickening in hollows: the glaze's own absorption, Beer-Lambert, deeper glaze darker and more
//    saturated (as Hamer & Hamer, "The Potter's Dictionary of Materials and Techniques", on breaking glazes).
// Nothing is placed on a lattice that shows except where the craft itself lays one (bonds, tile grids): sizes, tones,
// tilts and edges come from a hash per unit, and finer detail is faded to its mean once smaller than the footprint.
// Written for this project from the sources cited; no third-party shader code.

/** Ms msAt(p, px): the unit at p and its relief, kept for the colour; masonryHeight. */
export const MASONRY_HEIGHT = /* glsl */ `
// (the unit's hash id; its edge distance in courses, negative in the joint; how far inside it is, 0 joint to 1 face;
// its centre and the point's place in it, -1..1 each way; its face's relief above the joint, 0..1; a second hash)
struct Ms { vec2 h; float id; float e; float on; vec2 c; vec2 uv; float top; float id2; };
vec4 msKey = vec4(1e9);
Ms msLast;
float msH(vec2 c, float s) { return hash31(vec3(c, s)); }
float msN(vec2 q, float s) { return vnoise3(vec3(q, s)); }
vec2 msRot(vec2 o, float a) { float c = cos(a), s = sin(a); return vec2(c * o.x + s * o.y, c * o.y - s * o.x); }
#if defined(MS_BRICK) || defined(MS_TILE) || defined(MS_ZELLIGE)
// A bond: the point's place along the unit (x, from its left end) and up its course (y), the unit's length, its id.
vec4 msBond(vec2 q, out vec2 c) {
  float L = uMsB.x, r = floor(q.y), v = q.y - r, odd = mod(r, 2.0), w = L, x, i;
  int bond = int(uMsD.x + 0.5);
  if (bond == 2) {
    // (Flemish: stretcher then header, the next course shifted three quarters of a brick, so each header sits
    // centred on a stretcher)
    float P = 1.5 * L, xx = q.x + odd * 0.75 * L, ci = floor(xx / P), t = xx - ci * P;
    if (t < L) { x = t; i = ci * 2.0; } else { x = t - L; w = 0.5 * L; i = ci * 2.0 + 1.0; }
  } else if (bond == 3 && odd > 0.5) {
    // (English: a course of headers set a quarter brick over)
    w = 0.5 * L; float xx = q.x + 0.25 * L; i = floor(xx / w); x = xx - i * w;
  } else {
    float xx = q.x + (bond == 1 ? 0.0 : odd * 0.5 * L); i = floor(xx / w); x = xx - i * w;
  }
  c = vec2(q.x - x + 0.5 * w, r + 0.5);
  return vec4(x, v, w, msH(vec2(i, r), 3.1));
}
#endif
#if defined(MS_SETT) || defined(MS_MOSAIC)
// Courses whose cross joints are jittered from an even pitch: each unit its own length, no joint over the one below.
vec4 msRows(vec2 q, float jit, out vec2 c) {
  float L = uMsB.x, r = floor(q.y), v = q.y - r;
  float x = q.x + 7.0 * L * msH(vec2(r, 0.0), 5.3), i = floor(x / L);
  float b0 = (i + jit * (msH(vec2(i, r), 1.7) - 0.5)) * L, b1 = (i + 1.0 + jit * (msH(vec2(i + 1.0, r), 1.7) - 0.5)) * L;
  if (x < b0) { b1 = b0; i -= 1.0; b0 = (i + jit * (msH(vec2(i, r), 1.7) - 0.5)) * L; }
  else if (x >= b1) { b0 = b1; i += 1.0; b1 = (i + 1.0 + jit * (msH(vec2(i + 1.0, r), 1.7) - 0.5)) * L; }
  c = vec2(q.x - x + 0.5 * (b0 + b1), r + 0.5);
  return vec4(x - b0, v, b1 - b0, msH(vec2(i, r), 3.1));
}
#endif
#if defined(MS_FLAG)
// Cells with straight walls: the offset from the point to its cell's centre, the distance to the nearest wall, the id.
vec4 msVor(vec2 q, float jit, out vec2 c) {
  vec2 b = floor(q), f = q - b, n1 = vec2(9.0), g1 = vec2(0.0);
  float d1 = 99.0;
  for (int k = 0; k < 9; k++) {
    vec2 g = vec2(float(k % 3) - 1.0, float(k / 3) - 1.0);
    vec2 o = g + 0.5 + jit * (vec2(msH(b + g, 7.7), msH(b + g, 8.3)) - 0.5) - f;
    float d = dot(o, o);
    if (d < d1) { d1 = d; n1 = o; g1 = g; }
  }
  float wall = 9.0;
  for (int k = 0; k < 9; k++) {
    vec2 g = vec2(float(k % 3) - 1.0, float(k / 3) - 1.0);
    if (g == g1) continue;
    vec2 o = g + 0.5 + jit * (vec2(msH(b + g, 7.7), msH(b + g, 8.3)) - 0.5) - f, w = o - n1;
    wall = min(wall, dot(0.5 * (n1 + o), w) / max(length(w), 1e-5));
  }
  c = q + n1;
  return vec4(-n1, wall, msH(b + g1, 3.1));
}
#endif
#if defined(MS_PEBBLE) || defined(MS_GRAVEL)
// Stones packed one per cell, overlapping: the proudest at the point wins. x its height over the bed (0 off any
// stone), y the distance to its rim in cells, z its id, w the share of the way out from its centre (0..1).
vec4 msStones(vec2 q, float var, float s, out vec2 c) {
  vec2 b = floor(q), f = q - b;
  vec4 best = vec4(0.0, 0.0, 0.0, 1.0);
  c = q;
  for (int k = 0; k < 9; k++) {
    vec2 g = vec2(float(k % 3) - 1.0, float(k / 3) - 1.0);
    float h0 = msH(b + g, s), h1 = fract(h0 * 17.13), h2 = fract(h0 * 41.71), h3 = fract(h0 * 93.71);
    vec2 o = g + 0.5 + (0.3 + 0.4 * var) * (vec2(h1, h2) - 0.5) - f;
    // (each stone its own size and elongation, turned its own way; the larger stand higher)
    float R = 0.56 + 0.22 * var * (h3 - 0.5) * 2.0 + 0.1, el = 1.0 + 0.7 * var * fract(h0 * 7.3);
    vec2 ax = vec2(min(R * sqrt(el), 0.98), R / sqrt(el));
    vec2 lo = msRot(-o, 6.2832 * fract(h0 * 3.7));
#if defined(MS_PEBBLE)
    float d = length(lo / ax);
    if (d >= 1.0) continue;
    // (an oblate ellipsoid, flattened on top as worn stones are)
    float ht = ax.y * (0.85 + 0.3 * h1) * pow(1.0 - d * d, 0.42);
#else
    // (crushed stone: five planes round its centre at uneven turns and distances, a flat-topped, sharp-edged chunk)
    if (dot(lo, lo) > ax.x * ax.x) continue;
    // (the five planes' normals at uneven fixed turns, the stone itself turned; each plane its own distance)
    float d = 0.0;
    const vec2 G0 = vec2(1.0, 0.0), G1 = vec2(0.208, 0.978), G2 = vec2(-0.866, 0.5), G3 = vec2(-0.629, -0.777), G4 = vec2(0.454, -0.891);
    vec4 dj = (0.7 + 0.3 * fract(h0 * vec4(5.0, 8.0, 11.0, 14.0))) * ax.x;
    d = max(max(dot(lo, G0) / dj.x, dot(lo, G1) / dj.y), max(dot(lo, G2) / dj.z, max(dot(lo, G3) / dj.w, dot(lo, G4) / (0.85 * ax.x))));
    if (d >= 1.0) continue;
    float ht = ax.y * (1.0 + 0.6 * h1) * min(1.0, (1.0 - d) * (1.6 + 1.2 * h2)) + 0.12 * dot(lo, vec2(h2, h3) - 0.5);
#endif
    if (ht > best.x) { best = vec4(ht, (1.0 - d) * ax.y, h0, d); c = q + o; }
  }
  return best;
}
#endif
Ms msAt(vec3 p, float px) {
  if (vec4(p, px) == msKey) return msLast;
  msKey = vec4(p, px);
  Ms m; m.id = 0.0; m.id2 = 0.0; m.e = 1.0; m.on = 1.0; m.c = vec2(0.0); m.uv = vec2(0.0); m.top = 0.5;
  float k = uMsA.x, var = uMsA.y, J = uMsA.z * 0.5, jd = uMsA.w, dome = uMsB.y, tilt = uMsB.z, rag = uMsB.w, worn = uMsC.z;
  vec2 q = vec2(p.x + 0.7 * p.z, p.y - 0.45 * p.z) * k;
  float qpx = px * k, keep = 1.0 - smoothstep(0.08, 0.3, qpx * 6.0);
  // (the joint's own level and its sand: low, gritty, filled unevenly)
  float jl = 0.78 - 0.62 * jd + 0.08 * (msN(q * 1.3, 2.0) - 0.5);
  float grit = dpGrit(p * k * 3.0, qpx * 3.0);
  float face = 0.0, e = 1.0, bev = max(0.025 + 0.12 * worn, 1.5 * qpx);
#if defined(MS_BRICK) || defined(MS_TILE) || defined(MS_ZELLIGE) || defined(MS_SETT) || defined(MS_MOSAIC)
#if defined(MS_SETT) || defined(MS_MOSAIC)
  // (courses bent by a slow warp: a street's courses sag and swing, a mosaic's flow round its figures)
#if defined(MS_MOSAIC)
  q.y += 1.6 * var * (msN(q * 0.07, 9.0) - 0.5) + 0.6 * var * (msN(q * 0.19, 4.0) - 0.5);
#else
  q.y += 1.4 * var * (msN(q * 0.08, 9.0) - 0.5);
#endif
  vec2 c;
  vec4 u = msRows(q, 0.75 * var + 0.15, c);
#else
  vec2 c;
  vec4 u = msBond(q, c);
#endif
  m.id = u.w; m.id2 = fract(u.w * 31.7); m.c = c;
  // (each unit a little short of its place and off true, its own way: hand-laid units are never on the line)
  float jj = J * (0.75 + 0.5 * fract(u.w * 7.3));
  vec2 lo = vec2(u.x - 0.5 * u.z, u.y - 0.5) + 0.25 * J * var * (vec2(fract(u.w * 5.1), fract(u.w * 9.7)) - 0.5);
  lo = msRot(lo, 0.03 * var * (fract(u.w * 13.1) - 0.5) / max(u.z, 0.5));
  vec2 hs = vec2(0.5 * u.z, 0.5) - jj;
  m.uv = lo / hs;
  // (the edge: the distance to the unit's side, ragged where the arris is broken or the edge hand-cut, with a few
  // larger chips)
  vec2 dd = hs - abs(lo);
  // (corners rounded off, more on worn setts and hand-cut tesserae)
  float rc = min(0.04 + 0.25 * uMsB.y * worn + 0.1 * uMsB.w, 0.45 * min(hs.x, hs.y));
  vec2 dc = max(rc - dd, 0.0);
  e = min(min(dd.x, dd.y), rc - length(dc));
  float en = msN(q * 7.0 + u.w * 40.0, 1.0) - 0.5, ch = smoothstep(0.62, 0.9, msN(q * 2.3 + u.w * 17.0, 6.0));
  e -= rag * (0.05 * en * mix(0.5, 1.0, keep) + 0.09 * ch);
#if defined(MS_ZELLIGE)
  // (zellige's edges are knapped at a bevel: the face is smaller than the bed)
  e -= 0.04 * rag;
#endif
  // (the face: tilted off level, domed or cushioned, and with lumps of its own)
  vec2 tl = (vec2(fract(u.w * 3.3), fract(u.w * 6.1)) - 0.5) * tilt;
  float r2 = dot(m.uv, m.uv) * 0.5;
  face = 0.8 + 0.2 * dot(m.uv, tl) + dome * 0.22 * (1.0 - r2) - 0.06 * dome;
#if defined(MS_ZELLIGE)
  face += 0.07 * tilt * (msN(q * 2.1 + u.w * 23.0, 3.0) - 0.5) * 2.0;
#elif defined(MS_SETT)
  // (split granite: a blocky face, worn smooth on top by wheels and feet)
  face += 0.08 * (1.0 - worn) * (msN(q * 3.1 + u.w * 11.0, 3.0) - 0.5);
#elif defined(MS_BRICK)
  face += 0.05 * (msN(q * 1.7 + u.w * 11.0, 3.0) - 0.5);
#endif
#elif defined(MS_FLAG)
  vec2 c;
  vec4 u = msVor(q + 0.25 * vec2(msN(q * 0.8, 1.0), msN(q * 0.8, 5.0)), 0.6 + 0.4 * var, c);
  m.id = u.w; m.id2 = fract(u.w * 31.7); m.c = c; m.uv = u.xy;
  e = u.z - J * (0.75 + 0.5 * fract(u.w * 7.3));
  float en = msN(q * 6.0 + u.w * 40.0, 1.0) - 0.5, ch = smoothstep(0.62, 0.9, msN(q * 2.0 + u.w * 17.0, 6.0));
  e -= rag * (0.04 * en * mix(0.5, 1.0, keep) + 0.07 * ch);
  // (each stone set at its own tilt and height; its split face stepped in low terraces along the bedding)
  vec2 tl = (vec2(fract(u.w * 3.3), fract(u.w * 6.1)) - 0.5) * tilt;
  float cl = msN(q * 1.6 + u.w * 13.0, 2.0) * 3.0, st = floor(cl) + smoothstep(0.35, 1.0, fract(cl));
  face = 0.8 + 0.25 * dot(u.xy, tl) + 0.08 * (fract(u.w * 9.1) - 0.5) + 0.05 * st * (1.0 - worn) - 0.07 + dome * 0.15 * (1.0 - dot(u.xy, u.xy));
  bev = max(0.04 + 0.1 * worn, 1.5 * qpx);
#elif defined(MS_PEBBLE) || defined(MS_GRAVEL)
  vec2 c;
  vec4 s = msStones(q, var, 1.3, c);
#if defined(MS_GRAVEL)
  // (two sizes of stone, the small ones lying among the large)
  vec2 c2;
  vec4 s2 = msStones(q * 1.85 + 3.7, var, 2.9, c2);
  s2.x *= 0.62; s2.y /= 1.85;
  if (s2.x > s.x) { s = s2; c = c2; }
#endif
  m.id = s.z; m.id2 = fract(s.z * 31.7); m.c = c; m.uv = vec2(s.w, 0.0);
  e = s.x > 0.0 ? s.y : -0.2;
  // (the bed between the stones lies low; the stones stand out of it by their height)
  float lift = s.x * (0.6 + 0.5 * dome);
  jl = 0.28 + 0.1 * (msN(q * 1.3, 2.0) - 0.5);
  m.top = s.x;
  m.on = step(1e-4, s.x);
  m.e = e;
  float sh = max(jl, 0.3 + lift) + 0.04 * (dpLumps(p, px) - 0.5);
  float sm = m.on > 0.5 ? 0.5 + uMsC.x * 0.6 * (dpGrit(p * k * 6.0, qpx * 6.0) - 0.5) : 0.5 + 0.4 * (dpGrit(p * k * 12.0, qpx * 12.0) - 0.5);
  m.h = vec2(sh, sm);
  msLast = m;
  return m;
#elif defined(MS_SLATE)
  // (courses of slates, each course's bottom edge ragged and stepping out over the course below; slates in a course
  // a width apart, shifted half a slate course to course; the perpends open onto the slate beneath)
  float L = uMsB.x;
  float rg = rag * (0.05 * (msN(vec2(q.x * 4.0, 1.0), 3.0) - 0.5) + 0.03 * (msN(vec2(q.x * 13.0, 2.0), 5.0) - 0.5) * keep);
  float y = q.y + rg, r = floor(y), v = y - r;
  float xx = q.x + mod(r, 2.0) * 0.5 * L + 0.12 * var * L * (msH(vec2(r, 1.0), 4.4) - 0.5), i = floor(xx / L), x = xx - i * L;
  m.id = msH(vec2(i, r), 3.1); m.id2 = fract(m.id * 31.7); m.c = vec2(q.x - x + 0.5 * L, r + 0.5); m.uv = vec2(x / L * 2.0 - 1.0, v * 2.0 - 1.0);
  float jj = J * (0.6 + 0.8 * fract(m.id * 7.3));
  e = min(x, L - x) - jj;
  // (the exposed face slopes back from the bottom edge to where the next course covers it; each slate tilted a
  // little, its split face in low cleft steps)
  vec2 tl = (vec2(fract(m.id * 3.3), fract(m.id * 6.1)) - 0.5) * tilt;
  float cl = msN(vec2(q.x * 1.3, q.y * 4.0) + m.id * 9.0, 2.0) * 3.0;
  face = 0.92 - 0.3 * v + 0.12 * dot(m.uv, tl) + 0.05 * (cl / 3.0 - 0.5) * (1.0 - worn);
  // (the bottom edge of each slate a hair rounded; in a perpend, the slate beneath one thickness down)
  face -= 0.12 * (1.0 - smoothstep(0.0, max(0.05, 2.0 * qpx), v));
  jl = face - 0.3 - 0.2 * jd;
  bev = max(0.02, 1.5 * qpx);
#endif
  m.e = e;
  m.on = smoothstep(-0.5 * bev, bev, e);
  // (a rounded arris: the face falls toward the joint over the bevel)
  float prof = sqrt(dpSat(e / bev) * (2.0 - dpSat(e / bev)));
  m.top = face - jl;
  float hx = mix(jl + 0.12 * (grit - 0.5), mix(jl, face, prof), m.on) + 0.04 * (dpLumps(p, px) - 0.5);
  float fg = dpGrit(p * k * 6.0, qpx * 6.0);
  float micro = mix(0.5 + 0.3 * (fg - 0.5), 0.5 + uMsC.x * 0.6 * (fg - 0.5) * (1.0 - 0.6 * uMsC.y), m.on);
  m.h = vec2(hx, micro);
  msLast = m;
  return m;
}
vec2 masonryHeight(vec3 p, float px) { return msAt(p, px).h; }
`;

/** Solid masonryColour(p, px, crevice, n, v): the colour, roughness and metal at p. */
export const MASONRY_COLOUR = /* glsl */ `
// (one of the palette's colours by a hash, as many as the preset gives)
vec3 msPal(float h) {
  float i = floor(h * uMsD.y);
  return i < 1.0 ? uMsK0 : i < 2.0 ? uMsK1 : i < 3.0 ? uMsK2 : uMsK3;
}
Solid masonryColour(vec3 p, float px, float crevice, vec3 n, vec3 v) {
  Ms m = msAt(p, px);
  float k = uMsA.x, var = uMsA.y, qpx = px * k, glaze = uMsC.y, worn = uMsC.z;
  float keep = 1.0 - smoothstep(0.1, 0.4, qpx * 8.0);
  vec2 q = vec2(p.x + 0.7 * p.z, p.y - 0.45 * p.z) * k;
  Solid s = solidInit(uMsK0, uMsC.w);
  float tone = 1.0 + 0.32 * var * (m.id2 - 0.5);
  vec3 body = msPal(m.id) * tone;
  // (the joint: mortar, grout or sand, with grains of darker and paler sand, dirtier deep down)
  float sand = mix(0.5, vnoise3(p * k * 14.0), keep);
  vec3 joint = uMsJ * (0.9 + 0.2 * (sand - 0.5)) * (1.0 - 0.25 * crevice);
  float jr = 0.95;
#if defined(MS_BRICK)
  // (each brick fired its own shade: the kiln's flash darkening one end or face, sand-faced speckle, a few
  // overfired bricks from the palette's darker colours; lime bloom faint on some)
  float flash = smoothstep(0.2, 1.0, (m.uv.x * (fract(m.id * 5.7) > 0.5 ? 1.0 : -1.0)) * 0.6 + 0.6 * msN(q * 0.9 + m.id * 7.0, 8.0));
  body *= 1.0 - 0.28 * flash * fract(m.id * 2.9);
  float sp = vnoise3(p * k * 22.0);
  body *= 0.86 + 0.3 * mix(0.5, sp, keep);
  body = mix(body, uMsJ * 0.95, 0.1 * smoothstep(0.65, 0.85, msN(q * 1.5 + m.id * 9.0, 4.0)) * step(0.7, m.id2));
#elif defined(MS_SETT)
  // (granite: speckled with dark mica and pale feldspar; the tops polished and paler where worn)
  vec4 gr = dpCell4(p * k * 26.0);
  float kp = 1.0 - smoothstep(0.1, 0.4, qpx * 26.0);
  body = mix(body, body * 0.35, kp * step(0.72, gr.z) * 0.8);
  body = mix(body, body * 1.35 + 0.05, kp * step(gr.z, 0.18) * 0.7);
  body *= 0.9 + 0.2 * mix(0.5, vnoise3(p * k * 6.0), keep);
  s.rough = mix(uMsC.w, uMsC.w * 0.6, worn * smoothstep(0.0, 0.25, m.top - 0.3) * m.on);
#elif defined(MS_FLAG)
  // (each stone its own colour from the palette, with bedding bands across it and rust-brown iron stain in places)
  float bd = msN(vec2(dot(q - m.c, vec2(0.8, 0.6)) * 3.0, m.id * 40.0), 6.0);
  body *= 0.88 + 0.24 * bd;
  body = mix(body, body * vec3(1.1, 0.85, 0.62), 0.35 * smoothstep(0.6, 0.85, msN(q * 0.9 + m.id * 5.0, 12.0)));
  body *= 0.92 + 0.16 * mix(0.5, dpGrit(p * k * 30.0, qpx * 30.0), keep);
#elif defined(MS_PEBBLE)
  // (river pebbles: each its own stone, some speckled, some with a white quartz vein across, all a little paler
  // where they stand proud and dry)
  vec2 lo = q - m.c;
  float vein = smoothstep(0.06, 0.02, abs(dot(lo, normalize(vec2(fract(m.id * 7.7) - 0.5, 0.4))) - 0.3 * (fract(m.id * 3.1) - 0.5))) * step(0.85, m.id2) * keep;
  float spk = smoothstep(0.62, 0.7, vnoise3(p * k * 18.0 + m.id * 50.0)) * step(0.45, fract(m.id * 13.7)) * keep;
  body *= 0.9 + 0.2 * vnoise3(p * k * 2.5 + m.id * 20.0);
  body = mix(body, body * 0.45, spk * 0.8);
  body = mix(body, vec3(0.86, 0.84, 0.8), vein * 0.85);
  body *= 0.92 + 0.12 * smoothstep(0.2, 0.7, m.top);
  s.rough = mix(uMsC.w, uMsC.w * 0.75, worn * smoothstep(0.3, 0.0, m.uv.x));
  jr = 1.0;
#elif defined(MS_GRAVEL)
  // (crushed stone: each its own stone, its facets a shade apart by their turn; fresh breaks paler, dust in the bed)
  body *= 0.85 + 0.3 * vnoise3(p * k * 4.0 + m.id * 20.0);
  body = mix(body, body * 0.4, smoothstep(0.66, 0.72, vnoise3(p * k * 20.0 + m.id * 50.0)) * keep * 0.7);
  jr = 1.0;
#elif defined(MS_SLATE)
  // (split slate: bedding streaks along the course, a dull sheen; rust-brown iron spots on a few, paler where weathered)
  float bd = msN(vec2((q.y - m.c.y) * 11.0, q.x * 0.6 + m.id * 30.0), 6.0);
  body *= 0.9 + 0.2 * bd;
  body = mix(body, uMsK0 * vec3(1.5, 1.05, 0.7), 0.4 * smoothstep(0.7, 0.85, msN(q * 2.5 + m.id * 5.0, 12.0)) * step(0.6, m.id2));
  body = mix(body, body * 1.25 + 0.03, 0.4 * smoothstep(0.4, 0.9, msN(q * 0.5, 14.0)) * worn);
  // (the slate seen through a perpend is in its own shadow under the course)
  joint = mix(uMsJ, body * 0.4, 0.5);
#elif defined(MS_TILE) || defined(MS_ZELLIGE) || defined(MS_MOSAIC)
#if defined(MS_MOSAIC)
  // (tesserae in zones of colour, as a mosaic's figure is set: the palette chosen by a slow field at each
  // tessera's centre, a few strays of another colour; smalti each a shade apart)
  float zone = msN(m.c * 0.09, 21.0) * 0.8 + 0.35 * msN(m.c * 0.23, 22.0) - 0.15 + 0.25 * (m.id - 0.5) * var + step(0.9, m.id2) * (m.id - 0.5);
  body = msPal(fract(clamp(zone, 0.0, 0.999))) * tone;
#endif
  // (glaze: pooled deeper and darker in the face's hollows, thin and pale over its raised rim and broken arrises
  // where the body shows)
  float rim = 1.0 - smoothstep(0.0, 0.12, m.e);
  float pool = smoothstep(0.02, -0.08, m.h.x - 0.78 - 0.1 * uMsB.y);
  vec3 deep = pow(max(body, 0.0), vec3(1.35)) * 0.85;
  vec3 col = mix(body, deep, glaze * (0.35 * pool + 0.25 * vnoise3(p * k * 3.0 + m.id * 9.0)));
  col = mix(col, mix(col, vec3(0.86, 0.78, 0.66), 0.5), glaze * rim * uMsB.w * 0.8);
  body = col;
  // (crazing and pinholes in the glaze, faint)
  float gl = glaze * smoothstep(0.0, 0.08, m.e);
  s.rough = mix(uMsC.w + 0.5, uMsC.w, gl);
#endif
  s.color = mix(joint, body, m.on);
  s.rough = mix(jr, s.rough, m.on);
  return s;
}
`;
