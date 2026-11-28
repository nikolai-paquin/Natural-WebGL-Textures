// Thin sheets: paper and leather, worked out in the mesh's UVs (world units on the studio's shapes), as cloth and
// scales are, so the pattern lies in the sheet and follows it round a fold. NOISE and NOISE3, the sheet uniforms and
// DEPTH_PARS (depth.ts) must come first. SHEET_HEIGHT is each type's height for the shared depth layer (safe in the
// vertex stage: no derivatives); SHEET_COLOUR, after DEPTH_FRAG and SOLID, is its colour, roughness and metalness at
// the point the layer found. Uniforms (packed by sheet/params.ts):
//   paper    uShA (fibres, fibres per unit, formation, tooth), uShB (cockle, flecks, inclusions, laid),
//            uShC (corrugation, flutes per unit, deckle, foil)
//   leather  uShA (grain, grain cells per unit, creases, pores), uShB (polish, nap, nap cos, nap sin),
//            uShC (tiles, tiles per unit, tile roundness, the glaze worn off the tiles)
//   both     uShD (mottle, -, roughness, -), uShBox (the UVs' least u, v and greatest u, v), uShE (edges are the
//            sheet's own 0 or 1, -, -, -), colours uShC0 body, uShC1 fibres, uShC2 flecks, uShC3 inclusions,
//            uShC4 mottle, uShC5 foil.
// Written for this project from the sources cited above each part; no third-party shader code.

/**
 * The sheets' heights for the depth layer: `vec2 paperHeight(p, px)` and `leatherHeight`, (large, fine) relief 0..1
 * about 0.5, read at p.xy (the UVs), detail finer than px faded to its mean; and the shapes the colour reads again
 * (shFibres, shGrain, shTiles, shStamp, shDeckle). Cost per call: paper 3 octave sums of value noise, 2 vnoise of
 * tooth and up to three 4-cell fibre searches; leather 3 octaves of value noise for its unevenness, a 9-cell search
 * and 2 vnoise for the grain, 2 vnoise of creases, 1 hash of pores, and when tiled 2 vnoise and 2 hashes.
 */
export const SHEET_HEIGHT = /* glsl */ `
vec2 shHash2(vec2 c) { return vec2(hash21(c), hash21(c + 17.31)); }
// Three octaves of value noise, each faded to its mean once finer than the footprint (px in p's units), as fbm3f does.
float shFbm(vec2 p, float px) {
  float s = 0.0, a = 0.5, f = 1.0;
  for (int i = 0; i < 3; i++) { s += a * mix(0.5, vnoise(p), 1.0 - smoothstep(0.25, 0.6, f * px)); p = p * 2.07 + 13.7; f *= 2.07; a *= 0.5; }
  return s / 0.875;
}
// Fibres, after the way a sheet is formed: fibres settle from the slurry flat in the sheet's plane, at random turns,
// overlapping into a felted mat (Kallmes & Corte, "The Structure of Paper I: The Statistical Geometry of an Ideal Two
// Dimensional Fiber Network", Tappi 1960: straight fibres with centres and angles uniformly at random). One straight
// fibre per cell of a unit grid, kept with chance keep, its centre anywhere in its cell and at most half a cell to
// either side of it: so the four cells round q are all that can reach it, a covering search of four. Its cover at q
// is a line of width w (cell units), widened by the footprint fw and dimmed to keep its average (a fibre finer than a
// pixel fades to a faint tone, not dashes). Returns (cover, a random number for the fibre).
vec2 shFibres(vec2 q, float w, float fw, float keep, float lo) {
  vec2 b = floor(q - 0.5); float best = 0.0, id = 0.0;
  for (int k = 0; k < 4; k++) {
    vec2 c = b + vec2(mod(float(k), 2.0), floor(float(k) * 0.5)), h = shHash2(c);
    float a = 3.14159 * hash21(c + 5.13), L = (0.45 - w) * mix(lo, 1.0, h.y);
    vec2 d = vec2(cos(a), sin(a)), r = q - c - h;
    float t = clamp(dot(r, d), -L, L), dist = length(r - t * d);
    float cov = (1.0 - smoothstep(0.0, w + fw, dist)) * w / (w + fw) * step(hash21(c + 9.7), keep);
    if (cov > best) { best = cov; id = fract(h.x * 7.3 + h.y); }
  }
  return vec2(best, id);
}
// (bends straight pieces into arcs: for inclusions, petals and threads that curl)
vec2 shBend(vec2 q) { return q + 0.22 * vec2(sin(q.y * 2.7), sin(q.x * 2.3)); }
// Worley's cellular noise (1996) in the plane: one jittered point per cell, the nine cells round q searched; F1, F2
// and a random number for the nearest cell.
vec3 shCell(vec2 q) {
  vec2 i = floor(q), f = fract(q), n = vec2(0.0);
  float d1 = 9.0, d2 = 9.0;
  for (int k = 0; k < 9; k++) {
    vec2 c = vec2(mod(float(k), 3.0) - 1.0, floor(float(k) / 3.0) - 1.0);
    vec2 o = c + 0.12 + 0.76 * shHash2(i + c) - f;
    float d = dot(o, o);
    if (d < d1) { d2 = d1; d1 = d; n = i + c; } else if (d < d2) d2 = d;
  }
  return vec3(sqrt(d1), sqrt(d2), hash21(n + 3.7));
}

// The grain side of a hide: cells (the pattern the fibre bundles and the shrinking of the grain layer leave, which
// tanners call the pebble or grain) as Worley cells through a gentle warp, so they are irregular and of differing
// size, slightly long across the hide. Returns (F1, distance into the cell from its border as F2 - F1, its id).
vec3 shGrain(vec2 q) {
  vec2 w = vec2(vnoise(q * 0.31), vnoise(q * 0.31 + 11.3)) - 0.5;
  vec3 c = shCell(q * vec2(1.0, 1.15) + 1.1 * w);
  return vec3(c.x, c.y - c.x, c.z);
}
// The grain's height: each cell a soft, rounded pebble (falling off from its point, so pebbles lean and differ),
// cut by a fold where it meets the next; w widens and deepens the fold (where the hide was creased, the folds
// between cells open into a line of wrinkles, as on a real hide, rather than a groove cut across the cells).
float shPebble(vec3 g, float w) { return smoothstep(0.0, 0.22 + w, g.y) * (0.5 + 0.5 * (1.0 - min(g.x * g.x * 1.6, 1.0))) * (1.0 - 0.5 * w); }
// Wrinkles: wandering lines where two octaves of value noise cross their middle (rotated off the lattice, so its
// straight runs do not show).
float shWrinkle(vec2 r) { return 1.0 - abs(2.0 * (0.65 * vnoise(r) + 0.35 * vnoise(r * 2.3 + 5.0)) - 1.0); }
// Embossed tiles (a crocodile's belly and flank): across the belly, columns of large near-square tiles; toward each
// flank (out from the sheet's middle, the UVs' box) the tiles grow smaller and rounder column by column, down to
// small round scales in staggered rows, as a crocodilian's ventral scutes give way to its flank scales (the belly cut
// of a skin; Grigg & Kirshner, "Biology and Evolution of Crocodylians", 2015, on the scale rows). The change is
// gradual, never a seam: out from the belly each column is narrower than the last, its width falling as exp(-a / L)
// with the distance a past the belly (so the column coordinate is the integral of 1 / width, L (e^(a / L) - 1),
// closed form), down to a third; each column's rows as tall as it is wide, their stagger growing with the distance
// out, the tiles rounder the smaller they are. The rows wander a little. Returns (distance in from the tile's edge
// in large-tile units, its id, its squared distance from the middle (0 there, 1 at the middle of a side), the
// distance from its sense-organ pit: the single small pore near the rear of each crocodile scale that tells true
// crocodile leather from imitations).
vec4 shTiles(vec2 p) {
  vec2 t = p * uShC.y;
  t += 0.3 * (vec2(vnoise(t * 0.3 + 1.0), vnoise(t * 0.3 + 8.0)) - 0.5) + vec2(0.0, 0.35 * (vnoise(vec2(t.x * 1.1, t.y * 0.35) + 4.0) - 0.5));
  float X = t.x - 0.5 * (uShBox.x + uShBox.z) * uShC.y, a = abs(X) - 1.5;
  // (the column: across the belly three of width 1; past it, u = L (e^(a / L) - 1) until the width is a third, then
  // even columns of a third)
  const float L = 1.8, U3 = 2.0 * L, A3 = L * 1.0986;
  float u = a < 0.0 ? X + 1.5 : a < A3 ? L * (exp(a / L) - 1.0) : U3 + 3.0 * (a - A3);
  float col = floor(u), out_ = step(0.0, a);
  // (the column's width at its middle, and how far out it is, 0 on the belly to 1 at the smallest scales)
  float w = out_ < 0.5 ? 1.0 : col + 0.5 < U3 ? 1.0 / (1.0 + (col + 0.5) / L) : 1.0 / 3.0;
  float far = out_ * smoothstep(1.0, 0.33, w);
  // (out on the flank each column's rows are set by half a row against the last's, as the small scales are, with a
  // random part that grows outward; across the belly the rows run on, each slid along a little)
  float v = t.y / w + out_ * (0.5 * mod(col, 2.0) + 0.3 * far * (hash21(vec2(col, sign(X) + 5.0)) - 0.5));
  float row = floor(v), rh = hash21(vec2(row, 3.1 + 7.0 * out_ + col * out_));
  u += (1.0 - out_) * 0.22 * (rh - 0.5);
  col = floor(u);
  float fu = fract(u);
  vec2 l = abs(vec2(fu, fract(v)) - 0.5);
  float n = 1.0 / w;
  float r = min(0.04 + 0.42 * uShC.z + 0.17 * (n - 1.0), 0.5);
  vec2 q = l - (0.5 - r);
  float inside = (r - length(max(q, 0.0)) - min(max(q.x, q.y), 0.0)) * w;
  vec2 id2 = vec2(col + 17.0 * sign(X) * out_, row + 31.0 * out_);
  vec2 pp = vec2(fu, fract(v)) - vec2(0.5, 0.78 - 0.1 * rh);
  return vec4(inside, hash21(id2 + 0.7), 4.0 * dot(l, l), length(pp) * w);
}
// The foil stamp: a seal in the middle of the sheet (the UVs' box), a rounded frame, a ring and a disc inside it.
// Returns its signed distance in UV units, negative on the foil.
float shStamp(vec2 uv) {
  vec2 m = 0.5 * (uShBox.xy + uShBox.zw);
  float s = 0.5 * min(uShBox.z - uShBox.x, uShBox.w - uShBox.y);
  vec2 l = (uv - m) / s, a = abs(l) - vec2(0.62, 0.74) + 0.1;
  float frame = abs(length(max(a, 0.0)) + min(max(a.x, a.y), 0.0) - 0.1) - 0.022;
  float r = length(l), ring = abs(r - 0.32) - 0.02, disc = r - 0.22;
  return min(frame, min(ring, disc)) * s;
}
// The deckle: where a hand-made sheet ends, in the frame of its mould, the fibres thin out to a ragged, feathered edge.
// Its distance in from the sheet's edge (the UVs' box, on a shape whose UVs are the sheet) less the ragged margin, in
// UV units: below 0 there is no paper. 1 everywhere when the shape's UVs are not a sheet.
float shDeckle(vec2 uv) {
  if (uShE.x < 0.5) return 1.0;
  vec2 lo = uv - uShBox.xy, hi = uShBox.zw - uv;
  float ex = min(lo.x, hi.x), ey = min(lo.y, hi.y), along = ex < ey ? uv.y : uv.x;
  float rag = uShC.z * (0.008 + 0.028 * vnoise(vec2(along * 12.0, 1.3)) + 0.012 * vnoise(vec2(along * 61.0, 5.1)) + 0.006 * vnoise(vec2(along * 230.0, 9.0)));
  return min(ex, ey) - rag;
}

// Paper: the sheet's cockle (large), and its formation, fibres, tooth, laid lines, flutes, inclusions, the foil's
// deboss and the deckle's thinning (fine). Tooth is two octaves of value noise at the scale of the fibre flocs that
// stand from the face; formation is the patchy clumping of fibres, flocs a few millimetres across (seen against the
// light as a cloudy look, and in raking light as a faint unevenness).
vec2 paperHeight(vec3 p3, float px) {
  vec2 p = p3.xy;
  float mac = 0.5 + uShB.x * 0.9 * (shFbm(p * 1.6 + 3.1, px * 1.6) - 0.5), mic = 0.5;
  mic += uShA.z * 0.3 * (shFbm(p * 22.0, px * 22.0) - 0.5);
  float tq = 360.0;
  mic += uShA.w * (0.4 * (1.0 - smoothstep(0.3, 0.8, px * tq)) * (vnoise(p * tq) - 0.5)
    + 0.25 * (1.0 - smoothstep(0.3, 0.8, px * tq * 2.3)) * (vnoise(p * tq * 2.3 + 7.0) - 0.5));
  if (uShA.x > 0.0) {
    float k = uShA.y;
    vec2 f1 = shFibres(p * k, 0.03, px * k, 1.0, 0.4), f2 = shFibres(mat2(0.6, 0.8, -0.8, 0.6) * p * k * 1.37 + 9.1, 0.03, px * k * 1.37, 1.0, 0.4);
    mic += uShA.x * 0.45 * (max(f1.x, f2.x) - 0.02);
  }
  if (uShB.w > 0.0) {
    // (laid lines: the close wires of the mould, the sheet a little thinner over each; chain lines: the wires that tie
    // them, about an inch apart)
    float lk = 75.0, keep = 1.0 - smoothstep(0.3, 0.7, px * lk);
    mic += uShB.w * (0.12 * keep * sin(p.y * lk * 6.2832) - 0.3 * dpLine(p.x * 3.2 + 0.3, 0.05, px * 3.2));
  }
  if (uShC.x > 0.0) {
    // (the liner glued over the flutes' crests and sagging a little between them)
    float c = abs(cos(3.14159 * p.y * uShC.y));
    mac += uShC.x * 0.5 * (c * c - 0.5) * (1.0 - smoothstep(0.3, 0.7, px * uShC.y));
  }
  if (uShB.z > 0.0) {
    vec2 inc = shFibres(shBend(p * 6.0 + 4.4), 0.08, px * 6.0, uShB.z * 0.8, 0.15);
    mic += 0.5 * inc.x;
  }
  if (uShC.w > 0.0) mac -= uShC.w * 0.5 * (1.0 - smoothstep(-0.004, 0.004, shStamp(p)));
  if (uShC.z > 0.0) mic -= 0.4 * (1.0 - smoothstep(0.0, 0.05, shDeckle(p)));
  return vec2(mac, mic);
}

// Leather: the grain's cells domed, with fine creases between them (the grain layer folds there, F2 - F1 small);
// wrinkles across the grain; a gentle unevenness in the large; pores, the hair follicles, as small pits inside the
// cells; and embossed tiles, raised in the middle with deep grooves between, carrying the grain on their tops.
vec2 leatherHeight(vec3 p3, float px) {
  vec2 p = p3.xy;
  float k = uShA.y, qpx = px * k, keep = 1.0 - smoothstep(0.25, 0.7, qpx);
  // (a hide is never quite flat: a gentle, large unevenness)
  float mac = 0.5 + 0.35 * (shFbm(p * 1.3 + 7.0, px * 1.3) - 0.5), mic = 0.5;
  float w = uShA.z * smoothstep(0.75, 0.97, shWrinkle(mat2(0.8, 0.6, -0.6, 0.8) * p * k * 0.09));
  if (uShA.x > 0.0) {
    vec3 g = shGrain(p * k);
    mic += uShA.x * keep * (0.55 * (shPebble(g, 0.4 * w) - 0.55) + 0.06 * (g.z - 0.5));
  }
  mic -= 0.15 * w * (1.0 - keep);
  if (uShA.w > 0.0) {
    vec2 pq = p * k * 2.2 + 3.3, pc = floor(pq), h = shHash2(pc);
    float d = length(fract(pq) - 0.3 - 0.4 * h), r = 0.08 + 0.07 * h.y;
    mic -= uShA.w * 0.45 * step(hash21(pc + 1.7), 0.55) * (1.0 - smoothstep(0.3, 0.8, qpx * 2.2 / (r * 6.0))) * (1.0 - smoothstep(0.3 * r, r, d));
  }
  if (uShB.y > 0.0) mic += uShB.y * 0.12 * (vnoise(p * 520.0) - 0.5) * (1.0 - smoothstep(0.3, 0.8, px * 520.0));
  if (uShC.x > 0.0) {
    vec4 t = shTiles(p);
    // (steep groove walls, then a broad top rising only a little toward the middle)
    float tpx = px * uShC.y, groove = smoothstep(0.0, 0.06 + tpx, t.x), dome = 1.0 - min(t.z, 1.0);
    mac += uShC.x * (0.9 * groove * (0.7 + 0.3 * dome) * (0.9 + 0.2 * t.y) - 0.65);
    // (the pore of each scale's sense organ, a small round pit)
    mac -= uShC.x * 0.12 * (1.0 - smoothstep(0.022, 0.04, t.w)) * (1.0 - smoothstep(0.3, 0.8, tpx * 12.0));
  }
  return vec2(mac, mic);
}
`;

/**
 * The sheets' look at the point the depth layer found: `Solid paper(p, px, crevice, V)` and `leather(...)`, p the UVs,
 * px the footprint, crevice 0 on ridges to 1 in hollows, V the direction to the eye in the UVs' frame (x along u, y
 * along v, z out). Each reads the same shapes as its height, so colour and relief agree.
 */
export const SHEET_COLOUR = /* glsl */ `
// Mottle: soft blotches of another tone (a skin's uneven take-up of tan or dye, parchment's patches), with a finer
// cloud inside them.
vec3 shMottle(vec3 c, vec2 p, float px) {
  float m = smoothstep(0.38, 0.8, shFbm(p * 2.2 + 5.0, px * 2.2)) * (0.75 + 0.5 * shFbm(p * 11.0 + 2.0, px * 11.0));
  return mix(c, uShC4, uShD.x * min(m, 1.0));
}
Solid paper(vec2 p, float px, float crevice, vec3 V) {
  Solid s = solidInit(uShC0, uShD.z);
  // (formation: thicker flocs a touch darker, thin places paler; tooth a fine speckle of light and shade)
  s.color *= 1.0 + uShA.z * 0.2 * (shFbm(p * 22.0, px * 22.0) - 0.5);
  s.color *= 1.0 + uShA.w * 0.08 * (vnoise(p * 360.0) - 0.5) * (1.0 - smoothstep(0.3, 0.8, px * 360.0));
  if (uShD.x > 0.0) s.color = shMottle(s.color, p, px);
  if (uShA.x > 0.0) {
    float k = uShA.y;
    vec2 f1 = shFibres(p * k, 0.03, px * k, 1.0, 0.4), f2 = shFibres(mat2(0.6, 0.8, -0.8, 0.6) * p * k * 1.37 + 9.1, 0.03, px * k * 1.37, 1.0, 0.4);
    vec2 f = f1.x > f2.x ? f1 : f2;
    s.color = mix(s.color, uShC1 * (0.9 + 0.2 * f.y), min(uShA.x * 1.6 * f.x, 1.0));
    s.rough *= 1.0 - 0.2 * uShA.x * f.x;
  }
  if (uShB.y > 0.0) {
    // (flecks: short dark slivers of bark and unbleached fibre)
    vec2 fl = shFibres(p * 70.0 + 2.2, 0.09, px * 70.0, uShB.y * 0.5, 0.2);
    s.color = mix(s.color, uShC2 * (0.7 + 0.6 * fl.y), min(fl.x * 1.5, 1.0));
  }
  if (uShB.z > 0.0) {
    // (inclusions: bits of petal, leaf and thread, each a little different in colour)
    vec2 inc = shFibres(shBend(p * 6.0 + 4.4), 0.08, px * 6.0, uShB.z * 0.8, 0.15);
    vec3 ic = mix(uShC3, mix(uShC3, vec3(0.36, 0.33, 0.17), 0.75), step(0.6, inc.y)) * (0.75 + 0.5 * fract(inc.y * 13.0));
    s.color = mix(s.color, ic, min(inc.x * 1.4, 1.0));
  }
  if (uShB.w > 0.0) s.color *= 1.0 - uShB.w * 0.06 * dpLine(p.x * 3.2 + 0.3, 0.05, px * 3.2);
  if (uShC.x > 0.0) s.color *= 1.0 - uShC.x * 0.05 * (1.0 - abs(cos(3.14159 * p.y * uShC.y)));
  if (uShC.z > 0.0) {
    // (toward the deckle the sheet thins: paler, and the light comes through it)
    float e = 1.0 - smoothstep(0.0, 0.05, shDeckle(p));
    s.color = mix(s.color, min(s.color * 1.07 + 0.02, vec3(1.0)), e);
  }
  if (uShC.w > 0.0) {
    // (the foil: a metal leaf pressed into the sheet by a heated die; it picks up a little of the paper's tooth, and
    // in a few specks did not take)
    float fw = max(px, 1e-4), on = (1.0 - smoothstep(-fw, fw, shStamp(p))) * uShC.w;
    on *= 1.0 - 0.9 * smoothstep(0.82, 0.92, vnoise(p * 140.0 + 3.0)) * (1.0 - smoothstep(0.3, 0.8, px * 140.0));
    vec3 foil = uShC5 * (0.9 + 0.18 * vnoise(p * 30.0));
    s.color = mix(s.color, foil, on);
    s.metal = on;
    s.rough = mix(s.rough, 0.14 + 0.12 * uShA.w, on);
  }
  return s;
}
Solid leather(vec2 p, float px, float crevice, vec3 V) {
  Solid s = solidInit(uShC0, uShD.z);
  float k = uShA.y, qpx = px * k, keep = 1.0 - smoothstep(0.25, 0.7, qpx), top = 0.6;
  if (uShD.x > 0.0) s.color = shMottle(s.color, p, px);
  if (uShA.x > 0.0) {
    // (each cell a shade of its own; the folds between darker, where the finish lies thicker and the light does not reach)
    vec3 g = shGrain(p * k);
    float w = uShA.z * smoothstep(0.75, 0.97, shWrinkle(mat2(0.8, 0.6, -0.6, 0.8) * p * k * 0.09));
    top = mix(0.6, smoothstep(0.02, 0.2, g.y) * (1.0 - 0.5 * min(g.x * g.x * 1.6, 1.0)), keep);
    s.color *= mix(1.0 - 0.1 * w, (0.96 + 0.08 * g.z) * (1.0 - (0.2 + 0.3 * w) * uShA.x * (1.0 - smoothstep(0.0, 0.12 + 0.3 * w, g.y))), keep);
    s.color *= 1.0 - 0.1 * uShA.x * (1.0 - keep);
  }
  // (rubbed high points burnished: glossier and a little darker; the creases stay dry and matte)
  s.rough = mix(s.rough, s.rough * 0.5, uShB.x * top);
  s.rough = mix(s.rough, min(s.rough * 1.35, 1.0), 0.6 * (1.0 - top));
  s.color *= 1.0 - 0.12 * uShB.x * top;
  if (uShC.x > 0.0) {
    // (tiles: their tops worn paler and glossier, the grooves deep and dark)
    vec4 t = shTiles(p);
    float tpx = px * uShC.y, groove = smoothstep(0.0, 0.06 + tpx, t.x), dome = 1.0 - min(t.z, 1.0);
    s.color *= mix(0.35, 1.0, groove) * (0.88 + 0.24 * t.y) * (1.0 + 0.3 * uShC.x * dome);
    s.rough = mix(min(s.rough * 1.5, 1.0), s.rough * (1.0 - 0.4 * dome), groove);
    // (the pore dark; and the glaze, rolled on with agate and polished, worn through on the high middles of the
    // tiles in patches, there paler and duller)
    s.color *= 1.0 - 0.35 * (1.0 - smoothstep(0.02, 0.04, t.w)) * (1.0 - smoothstep(0.3, 0.8, tpx * 12.0));
    float worn = uShC.w * dome * groove * smoothstep(0.4, 0.75, shFbm(p * 3.0 + 4.0, px * 3.0) + 0.25 * (t.y - 0.5));
    s.color = mix(s.color, s.color * 1.35 + 0.03, worn);
    s.rough = mix(s.rough, min(s.rough + 0.35, 1.0), worn);
  }
  if (uShB.y > 0.0) {
    // A nap: the short fibres raised by buffing lean the way they were last brushed; looked at along their lean you
    // see their sides (lighter), against it their cut ends in shadow (darker), as with velvet's pile, so brushed
    // patches show as lighter and darker shapes that turn as the sheet does. The lean: napAngle, turned over in
    // patches where a hand has brushed it the other way, wandering a little. No gloss (see the material).
    float turned = smoothstep(0.42, 0.58, vnoise(p * 1.4 + 2.0)), wob = 0.7 * (vnoise(p * 3.0 + 6.0) - 0.5);
    float a = atan(uShB.w, uShB.z) + 3.14159 * turned + wob;
    float shade = dot(normalize(V.xy + 1e-5), vec2(cos(a), sin(a))) * length(V.xy);
    s.color *= 1.0 + uShB.y * (0.3 * shade + 0.1 * (vnoise(p * 500.0) - 0.5) * (1.0 - smoothstep(0.3, 0.8, px * 500.0)));
    s.rough = mix(s.rough, 1.0, uShB.y);
  }
  return s;
}
`;
