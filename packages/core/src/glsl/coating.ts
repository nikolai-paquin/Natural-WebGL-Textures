// Paint, weather and made surfaces: coats laid on something (oil paint, lacquer, vitreous enamel, limewash, a paint
// that is peeling, rust blooming on steel), what weather leaves (snow, drying mud) and moulded or laminated
// synthetics (soft-touch plastic, rubber, carbon fibre, neoprene). Worked out in object space as the solids are
// (NOISE3, the depth layer's DEPTH_PARS and SOLID first), their relief drawn by the shared depth layer (depth.ts).
// Uniforms, packed by coating/params.ts:
//   uCoA (scale: features per unit, relief, variation, the kind's first field)   uCoB (the kind's other four fields)
//   uCoC (roughness, glint strength, glint exponent, -)
//   colours uCoK0 the body (surface.color), uCoK1 and uCoK2 the kind's others.
// One define names the kind: CO_IMPASTO, CO_LACQUER, CO_ENAMEL, CO_SNOW, CO_MUD, CO_PEEL, CO_RUST, CO_LIME, CO_SOFT,
// CO_RUBBER, CO_CARBON, CO_NEO. The marks that run one way (brush strokes, tows, wales) are laid out in a plane,
// q = (x + 0.7 z, y - 0.45 z): the front of a slab or a sphere sees them as drawn, and its sides see them sheared, not
// smeared to streaks as a plain (x, y) would.
//
// The kinds and where their looks come from:
//  - Oil paint, impasto: two layers of strokes, each a few short strokes per cell at an angle near the painter's
//    direction; a brush stroke thin where it starts, paint piled where it lifts, ridges pushed to its sides and
//    grooves from the bristles; a knife stroke a flat plateau with sharp lips squeezed out at its edges and end (as
//    described in Mayer, "The Artist's Handbook of Materials and Techniques", 5th ed. 1991, on impasto and palette
//    knife). Each stroke takes its own mixture of the three colours, streaked unmixed along the bristles.
//  - Lacquer (urushi): many coats levelled and polished to a mirror; a faint orange peel, and fine straight polishing
//    marks in patches, each patch its own direction. Gold flakes (nashiji) lie deep in the coat and are looked up
//    along the refracted view, so they shift under the face; each is a tilted mirror that glints in a light. Rubbed
//    edges wear through to the undercoat (negoro), from the depth layer's edge wear.
//  - Vitreous enamel: glass fused on metal; over an engine-turned ground (guilloché: Wood, "Guilloché", on the
//    rose-engine's barleycorn) the enamel is clear and coloured by Beer-Lambert's law over its thickness, deeper in
//    the grooves; the ground's facets glint under it as the light moves. Opaque enamel shows pinholes and specks;
//    chips go down to the dark steel; at sharp edges it runs thin and dark ("edge burn").
//  - Snow: rounded drifts and wind ripples; grains bonded by sintering (Colbeck, "An overview of seasonal snow
//    metamorphism", Rev. Geophys. 1982) at two scales; blue in its hollows, where light has been scattered deep in the
//    pack and its red absorbed (Warren, "Optical properties of snow", Rev. Geophys. 1982); and sparkle, a few grains
//    in each patch whose facet happens to mirror a light (a sharp lobe per light about the facet's normal).
//  - Mud: a drying layer shrinks and splits into polygons (Worley cells), each curling up at its rim as its top
//    dries first; the cracks and the hollows hold water: darker, as a wet surface is (Lekner & Dorf, "Why some things
//    are darker when wet", Applied Optics 1988), and glossy.
//  - Peeling paint: the paint gives way flake by flake along a fine crack network, its edges lifting and curling
//    away from the weathered wood below, their shadows cast by the layer's self-shadow.
//  - Rust bloom: pits in steel, each the start of a bloom of rust; flaky, blistered scale raised round it, dark
//    magnetite at its heart, a thin orange stain spreading past it over the bare, metallic steel.
//  - Limewash: chalky, matte, brushed on in crossing strokes over rough plaster; it dries unevenly, lighter and darker
//    in clouds, thin enough in places to show the wall.
//  - Soft-touch plastic: a fine spark-eroded mould texture (VDI 3400) under a soft, broad highlight and a velvety
//    sheen; polished a little where hands rub it.
//  - Rubber: a moulded grain and raised studs; bloom, the whitish wax that migrates to the surface in patches.
//  - Carbon fibre: a 2/2 twill of tows, each thousands of filaments, so each reflects as a cylinder along its length:
//    three's anisotropic highlight turned along the tow at each pixel (the material's direction), warp and weft
//    alternating; under a level clear coat (three's clearcoat, on the unbumped normal).
//  - Neoprene: a nylon jersey laminated on foam: rows of V-shaped knit stitches over soft foam swells.
// Written for this project from the sources cited; no third-party shader code.

/** Co coAt(p, px): the kind's shapes, kept for the colour; coatingHeight. */
export const COATING_HEIGHT = /* glsl */ `
struct Co { vec2 h; float id; float a; float b; float c; vec2 dir; };
vec4 coKey = vec4(1e9);
Co coLast;
float sq(float x) { return x * x; }
vec2 coPlane(vec3 p) { return vec2(p.x + 0.7 * p.z, p.y - 0.45 * p.z); }
Co coAt(vec3 p, float px) {
  if (vec4(p, px) == coKey) return coLast;
  coKey = vec4(p, px);
  Co c; c.h = vec2(0.5); c.id = 0.0; c.a = 0.0; c.b = 0.0; c.c = 0.0; c.dir = vec2(1.0, 0.0);
  float k = uCoA.x, var = uCoA.z;
  vec2 q = coPlane(p) * k;
  float qpx = px * k;
#if defined(CO_IMPASTO)
  // (two layers of strokes; the higher paint wins, the later layer lying on the earlier)
  float H = 0.0, ang0 = uCoA.w * 3.1416, keep = 1.0 - smoothstep(0.03, 0.08, qpx);
  for (int L = 0; L < 2; L++) {
    float fl = float(L);
    vec2 ql = q + fl * vec2(0.5, 0.37), b = floor(ql);
    for (int j = 0; j < 9; j++) {
      vec2 cc = b + vec2(float(j % 3) - 1.0, float(j / 3) - 1.0);
      vec3 h = vec3(hash31(vec3(cc, fl)), hash31(vec3(cc, fl + 7.3)), hash31(vec3(cc, fl + 13.1)));
      vec2 o = ql - (cc + 0.5 + 0.7 * (h.xy - 0.5));
      float a = ang0 + fl * 0.9 + (h.z - 0.5) * 3.1416 * var;
      vec2 d = vec2(cos(a), sin(a));
      float u = dot(o, d), v = dot(o, vec2(-d.y, d.x));
      float len = 0.95 + 0.6 * h.x, wid = 0.3 + 0.14 * h.y;
      // (most strokes in the search miss this point: leave them before the costlier shaping)
      if (abs(u) > len || abs(v) > wid * 1.25) continue;
      v += 0.12 * wid * sin(u * 2.3 + h.z * 30.0);
      // (a capsule: rounded where the brush landed and lifted; its sides a little ragged)
      float wl = wid * (1.0 - 0.2 * smoothstep(0.3, 1.0, -u / len)) * (0.95 + 0.1 * sin(u * 5.0 + h.y * 20.0));
      float cap = length(vec2(max(abs(u) - len + wl, 0.0), v));
      float cover = smoothstep(wl, wl * 0.85, cap);
      if (cover <= 0.0) continue;
      float t = u / len, sv = v / wid, kn = step(fract(h.z * 7.13), uCoB.x);
      // brush: thin where it starts, paint piled where the brush lifts, ridges pushed to either side
      float brush = (0.5 + 0.28 * t + 0.5 * exp(-sq((t - 0.78) * 4.5))) * (0.8 + 0.3 * smoothstep(0.45, 0.95, abs(sv)));
      // knife: a flat plateau, lips of paint squeezed out along its edges and where it stopped
      float knife = 0.8 - 0.06 * t + 0.4 * smoothstep(0.78, 0.97, abs(sv)) + 0.45 * smoothstep(0.7, 0.95, t);
      float hh = 0.38 * fl + 0.1 * h.x + cover * mix(brush, knife, kn);
      if (hh > H) { H = hh; c.id = h.x + fl * 0.5; c.a = sv; c.b = t; c.c = kn; c.dir = d; }
    }
  }
  // (the bristles' grooves along the stroke; a knife leaves long faint scrapes instead)
  float br = vnoise3(vec3(c.a * (9.0 + 5.0 * fract(c.id * 5.3)), c.b * 0.6, c.id * 40.0)) - 0.5;
  br += 0.5 * (vnoise3(vec3(c.a * 23.0, c.b * 1.5, c.id * 40.0 + 3.0)) - 0.5);
  float gro = mix(0.8 * br, 0.3 * (vnoise3(vec3(c.a * 30.0, c.b * 0.3, c.id * 9.0)) - 0.5), c.c) * keep * step(0.01, H);
  // (where no stroke reaches, the primed canvas: a plain weave)
  float cv = H > 0.0 ? 0.0 : 0.12 * sin(q.x * 60.0) * sin(q.y * 60.0) * (1.0 - smoothstep(0.004, 0.012, qpx));
  c.h = vec2(0.12 + H * 0.5, 0.5 + 0.4 * gro + cv);
#elif defined(CO_LACQUER)
  // (orange peel, levelled almost away; polishing marks: fine straight lines in patches of their own direction)
  float mac = 0.5 + 0.06 * (vnoise3(p * k * 0.9) - 0.5);
  vec4 pc = dpCell4(vec3(q * 0.6, 0.5));
  float a = pc.z * 6.2832, lk = 420.0;
  vec2 d = vec2(cos(a), sin(a));
  float v = dot(q, vec2(-d.y, d.x)) * lk / k, id = floor(v);
  float line = dpLine(v, 0.06, qpx * lk / k) * step(0.55, hash31(vec3(id, pc.z * 91.0, 3.0))) * smoothstep(0.3, 0.7, vnoise3(vec3(dot(q, d) * 3.0, id * 0.37, 1.0)));
  c.h = vec2(mac, 0.5 - uCoA.w * 0.8 * line);
#elif defined(CO_ENAMEL)
  // (an engine-turned ground: barleycorn, rings cut by the rose engine's wave; the enamel's own face rippled faintly,
  // with pinholes where gas escaped in the firing)
  float r = length(q), th = atan(q.y, q.x);
  c.a = r * 26.0 + 0.3 * smoothstep(0.1, 0.6, r) * sin(th * 72.0 + r * 4.0);
  c.b = sin(6.2832 * c.a);
  vec4 pin = dpCell4(p * k * 9.0);
  float hole = (1.0 - smoothstep(0.08, 0.16, pin.x)) * step(0.82, pin.z) * (1.0 - smoothstep(0.1, 0.35, qpx * 9.0));
  c.c = hole;
  c.h = vec2(0.5 + 0.35 * (vnoise3(p * k * 1.3) - 0.5) * uCoB.y, 0.5 + 0.15 * (vnoise3(p * k * 14.0) - 0.5) * uCoB.y - 0.8 * hole);
#elif defined(CO_SNOW)
  // (drifts: broad rounded swells; wind ripples across them; grains bonded together at two sizes)
  float drift = 0.5 + uCoA.w * (dpLumps(p * k * 0.25, px * k * 0.25) - 0.5) * 1.6 + 0.6 * (dpLumps(p * k * 1.1 + 4.0, px * k * 1.1) - 0.5);
  float rip = sin(dot(p, vec3(0.3, 1.0, 0.2)) * k * 3.0 + 2.0 * vnoise3(p * k * 0.6)) * 0.08 * uCoB.y;
  // (clumps a few grains across, settled unevenly; the grains themselves, fine)
  float clump = dpGrit(p * k * 3.0, qpx * 3.0);
  vec4 g = dpCell4(p * k * 30.0);
  float grain = sqrt(dpSat(1.0 - g.x * 1.6)), gk = 1.0 - smoothstep(0.2, 0.6, qpx * 30.0);
  c.id = g.z;
  c.h = vec2(drift + rip, 0.5 + 0.7 * (clump - 0.5) + gk * 0.3 * (grain - 0.5));
#elif defined(CO_MUD)
  // (plates: the drying layer split into polygons; each curls up at its rim; finer, shallower cracks within)
  vec4 w = dpCellWarped(p, k);
  float e = w.y - w.x, cr = uCoA.w;
  float crack = 1.0 - smoothstep(0.02 + 0.07 * cr, 0.05 + 0.1 * cr + qpx, e);
  float curl = smoothstep(0.35, 0.03, e) * uCoB.z;
  vec4 f = dpCell4(p * k * 3.3 + 7.0);
  float fcr = (1.0 - smoothstep(0.0, 0.05 + qpx * 3.3, f.y - f.x)) * step(0.4, f.z) * (1.0 - smoothstep(0.2, 0.6, qpx * 3.3));
  float pud = dpLumps(p * k * 0.3, px * k * 0.3);
  c.id = w.z; c.a = crack; c.b = pud;
  c.h = vec2(0.5 + 0.7 * (pud - 0.5) + (0.18 + 0.12 * curl - 0.5 * crack) * (1.0 - crack * 0.2), 0.5 + 0.3 * (dpGrit(p * k * 20.0, qpx * 20.0) - 0.5) - 0.35 * fcr);
#elif defined(CO_PEEL)
  // (the paint's crack network: cells; it gives way cell by cell where a slow field says it has weathered most)
  vec4 w = dpCellWarped(p, k);
  float e = w.y - w.x;
  float n = fbm3f(p * k * 0.22 + 3.0, px * k * 0.22) + 0.22 * (w.z - 0.5), thr = 1.0 - uCoA.w * 0.7 - 0.15;
  float gone = step(thr, n);
  // (paint near giving way lifts and curls up from its cracks)
  float lift = smoothstep(thr - 0.12, thr, n) * (1.0 - gone) * smoothstep(0.3, 0.0, e) * uCoB.x;
  float crack = (1.0 - smoothstep(0.0, 0.025 + qpx, e)) * (1.0 - gone);
  // (the wood below: weathered grain, open along the rays)
  float grain = vnoise3(vec3(p.x * k * 6.0, p.y * k * 0.4, p.z * k * 6.0));
  c.a = gone; c.b = lift; c.c = grain; c.id = w.z;
  float paint = 0.35 + 0.08 * uCoB.y;
  c.h = vec2(0.3 + (1.0 - gone) * (paint + 0.6 * lift) + gone * 0.1 * grain, 0.5 + 0.25 * (vnoise3(p * k * 18.0) - 0.5) - 0.4 * crack + 0.2 * gone * (grain - 0.5));
#elif defined(CO_RUST)
  // (pits, each with its bloom: the distance to the nearest pit, its bloom's ragged reach)
  vec4 pc = dpCell4(p * k + 0.4 * vec3(vnoise3(p * k * 1.7), vnoise3(p * k * 1.7 + 5.0), 0.0));
  float reach = (0.15 + 0.75 * fract(pc.z * 7.7)) * uCoA.w * 1.6 * (0.7 + 0.6 * dpLumps(p * k * 1.4, qpx * 1.4)) * smoothstep(0.25, 0.65, vnoise3(p * k * 0.35 + 2.0));
  float bloom = smoothstep(reach, reach * 0.6, pc.x);
  float halo = smoothstep(reach * 1.6, reach, pc.x) * (1.0 - bloom);
  float pit = exp(-sq(pc.x / (0.07 + 0.05 * uCoB.x)));
  float scale = dpGrit(p * k * 6.0, qpx * 6.0);
  c.a = bloom; c.b = halo; c.c = pit; c.id = scale;
  c.h = vec2(0.45 + 0.35 * bloom * (0.6 + 0.6 * scale) - 0.5 * pit * uCoB.x, 0.5 + bloom * 0.45 * (vnoise3(p * k * 25.0) - 0.5) + (1.0 - bloom) * 0.05 * (vnoise3(p * k * 20.0) - 0.5));
#elif defined(CO_LIME)
  // (the wall below: rough plaster lumps; the brush laid on in crossing strokes, each patch one way, the bristles'
  // grooves in it)
  float wall = dpLumps(p * k * 0.5, px * k * 0.5);
  vec4 pc = dpCell4(vec3(q * 0.8, 1.5));
  float a = (fract(pc.z * 3.7) < 0.5 ? 0.78 : -0.78) + 0.35 * (pc.z - 0.5);
  vec2 d = vec2(cos(a), sin(a));
  float v = dot(q, vec2(-d.y, d.x)) * 30.0, u = dot(q, d);
  float br = (sin(v + 2.5 * vnoise3(vec3(u * 1.5, v * 0.05, 2.0))) * 0.5 + 0.5) * (1.0 - smoothstep(0.15, 0.5, qpx * 30.0));
  float edge = smoothstep(0.0, 0.25, pc.y - pc.x);
  c.a = pc.z; c.b = br; c.dir = d;
  c.h = vec2(0.5 + 0.9 * (wall - 0.5), 0.5 + uCoA.w * 0.45 * (br - 0.5) * edge + 0.2 * (dpGrit(p * k * 12.0, qpx * 12.0) - 0.5));
#elif defined(CO_SOFT)
  // (spark-eroded mould texture: overlapping craters, fine and even)
  vec4 g = dpCell4(p * k);
  float keep = 1.0 - smoothstep(0.25, 0.7, qpx);
  c.h = vec2(0.5 + 0.1 * (vnoise3(p * 1.3) - 0.5), 0.5 + keep * (0.5 * smoothstep(0.0, 0.5, g.x) - 0.25 + 0.15 * (vnoise3(p * k * 2.7) - 0.5)));
#elif defined(CO_RUBBER)
  // (raised coin studs in a square grid, shoulders rounded; a moulded grain all over)
  vec2 f = fract(q) - 0.5;
  float r = length(f), sd = uCoA.w;
  float stud = sd * smoothstep(0.34, 0.27, r) * (0.92 + 0.08 * smoothstep(0.27, 0.0, r));
  vec4 g = dpCell4(p * k * 14.0);
  float keep = 1.0 - smoothstep(0.2, 0.6, qpx * 14.0);
  c.a = stud; c.b = r;
  c.h = vec2(0.3 + 0.55 * stud, 0.5 + keep * 0.35 * (smoothstep(0.0, 0.5, g.x) - 0.5));
#elif defined(CO_CARBON)
  // (2/2 twill: warp i lies over weft j when (j - i) mod 4 is 0 or 1, so each float spans two crossings and the
  // floats step over one a row, in diagonals; along: where in its float the tow is, 0 to 1)
  vec2 cell = floor(q), f = fract(q);
  float t = mod(cell.y - cell.x, 4.0);
  bool warp = t < 2.0;
  float along = warp ? (t + f.y) * 0.5 : (3.0 - t + f.x) * 0.5;
  float acr = warp ? f.x : f.y;
  float crown = sqrt(dpSat(1.0 - (2.0 * acr - 1.0) * (2.0 * acr - 1.0)));
  float dip = 0.55 + 0.45 * sin(3.1416 * along);
  float keep = 1.0 - smoothstep(0.02, 0.06, qpx);
  float fil = sin(acr * 40.0 + 6.0 * hash31(vec3(cell, 1.0))) * keep;
  c.dir = warp ? vec2(0.0, 1.0) : vec2(1.0, 0.0);
  c.id = hash31(vec3(warp ? cell.x : cell.y, warp ? 1.0 : 2.0, 4.0)); c.a = warp ? 1.0 : 0.0; c.b = crown * dip;
  c.h = vec2(0.5 + 0.45 * (crown * dip - 0.5), 0.5 + 0.15 * fil);
#elif defined(CO_NEO)
  // (jersey: wales up the face, each a column of V stitches, two legs leaning out from the middle)
  vec2 kq = q * vec2(1.0, 1.35);
  float fx = fract(kq.x) - 0.5, fy = fract(kq.y), side = sign(fx);
  float leg = abs(abs(fx) - 0.25 - 0.16 * (fy - 0.5));
  float keep = 1.0 - smoothstep(0.03, 0.1, qpx);
  float yarn = sqrt(dpSat(1.0 - sq(leg / 0.2))) * (0.75 + 0.25 * sin(3.1416 * fy));
  float foam = dpLumps(p * k * 0.04, px * k * 0.04);
  c.a = yarn; c.id = hash31(vec3(floor(kq), side));
  c.h = vec2(0.5 + uCoA.w * (foam - 0.5), 0.5 + keep * 0.5 * (yarn - 0.5) + 0.12 * keep * (vnoise3(p * k * 9.0) - 0.5));
#endif
  coLast = c;
  return c;
}
vec2 coatingHeight(vec3 p, float px) { return coAt(p, px).h; }
`;

/** Solid coatingColour(p, px, crevice, n, v): the colour, roughness and metal at p; its glint (into coGn, coGlint)
 * for coFlash(L, V). */
export const COATING_COLOUR = /* glsl */ `
// (the glint at this pixel, view space once coating/material.ts has turned it: a facet's normal, its strength and colour)
vec3 coGn = vec3(0.0, 0.0, 1.0), coGc = vec3(1.0);
float coGlint = 0.0;
// The glint from one light (direction L, the view V, both view space): add directLight.color times this.
vec3 coFlash(vec3 L, vec3 V) {
  vec3 H = normalize(L + V);
  float e = uCoC.z;
  return coGc * coGlint * pow(saturate(dot(coGn, H)), e) * (e + 2.0) * 0.02;
}
Solid coatingColour(vec3 p, float px, float crevice, vec3 n, vec3 v) {
  float k = uCoA.x, var = uCoA.z, qpx = px * k;
  Co c = coAt(p, px);
  Solid s = solidInit(uCoK0, uCoC.x);
  vec2 q = coPlane(p) * k;
#if defined(CO_IMPASTO)
  // (each stroke its own mixture of the three paints, streaked unmixed along the bristles; the knife smears in
  // broad marbled bands)
  // (a stroke loads one paint mostly, picking up some of a second: which, and how much, its own)
  float h1 = fract(c.id * 13.7), h2 = fract(c.id * 7.31);
  vec3 main = h1 < 0.5 ? uCoK0 : h1 < 0.8 ? uCoK1 : uCoK2;
  vec3 second = h2 < 0.45 ? uCoK0 : h2 < 0.8 ? uCoK1 : uCoK2;
  float streak = mix(smoothstep(0.45, 0.75, vnoise3(vec3(c.a * 5.0, c.b * 0.8, c.id * 31.0))),
    smoothstep(0.35, 0.65, vnoise3(vec3(c.a * 1.5 + c.b * 2.0, c.b, c.id * 17.0))), c.c);
  vec3 mixd = mix(main, mix(main, second, 0.5), 0.6 * var);
  s.color = c.h.x > 0.13 ? mix(mixd, second, 0.55 * streak * var) : vec3(0.86, 0.83, 0.76);
  s.rough = uCoC.x * (1.0 + 0.4 * crevice) * (1.0 - 0.25 * c.c);
#elif defined(CO_LACQUER)
  // (the coat over its undercoat: rubbed edges wear through to it; flakes deep in the coat, seen along the
  // refracted view, each a tilted mirror)
  s.color = mix(uCoK0, uCoK1, smoothstep(0.3, 0.5, dpRub));
  vec3 at = p + refract(-v, n, 0.66) * 0.04 * uCoB.y;
  // (flakes of differing size, torn and drawn out, some nearer the face and brighter, some deep and amber)
  vec4 fl = dpCell4(at * k * 6.0 * vec3(1.0, 1.6, 1.0));
  float fsz = 0.05 + 0.16 * fract(fl.z * 37.1), deep = fract(fl.z * 11.3);
  float flake = (1.0 - smoothstep(fsz, fsz * 1.5 + qpx * 3.0, fl.x * (1.0 + 0.5 * vnoise3(at * k * 60.0)))) * step(1.0 - 0.6 * uCoB.x, fl.z) * (1.0 - smoothstep(0.3, 0.8, qpx * 6.0));
  s.color = mix(s.color, uCoK2 * mix(0.45, 0.12, deep) * mix(vec3(1.0), vec3(0.9, 0.6, 0.3), deep), flake * 0.8);
  coGn = normalize(n + 0.35 * (fract(fl.z * vec3(17.1, 31.7, 47.3)) - 0.5));
  coGlint = flake * uCoC.y * (1.0 - 0.7 * deep);
  coGc = uCoK2;
  s.rough = uCoC.x;
#elif defined(CO_ENAMEL)
  // (clear enamel over the engine-turned ground: thicker in the grooves, so deeper there; its facets glint under it;
  // opaque enamel: specks and pinholes)
  float rk = 1.0 - smoothstep(0.3, 0.7, fwidth(c.a));
  float g = uCoB.x, th = 0.65 + 0.35 * c.b * rk;
  vec3 deep = pow(max(uCoK0, vec3(0.02)), vec3(0.6 + 0.9 * th));
  vec3 clear = uCoK1 * deep * 1.6;
  float speck = smoothstep(0.75, 0.8, vnoise3(p * k * 30.0)) * (1.0 - smoothstep(0.3, 0.7, qpx * 30.0));
  vec3 opaque = uCoK0 * (1.0 - 0.3 * speck);
  s.color = mix(opaque, clear, g);
  float ring = cos(6.2832 * c.a) * rk;
  vec2 rad = normalize(q + 1e-4);
  vec3 rd = normalize(vec3(rad.x, rad.y, 0.0));
  coGn = normalize(n + 0.5 * ring * (rd - n * dot(rd, n)));
  coGlint = g * uCoC.y * rk;
  coGc = uCoK1 * deep * 3.0;
  s.color = mix(s.color, uCoK2, saturate(0.7 * dpEdge * dpEdge + c.c));
  s.rough = uCoC.x + 0.4 * c.c;
#elif defined(CO_SNOW)
  // (white, blue where light has gone deep: in hollows and the low parts of the drift; a few grains glint)
  float deepen = saturate(1.5 * (crevice - 0.55) + 1.2 * saturate(0.38 - c.h.x));
  s.color = mix(uCoK0, uCoK1, deepen);
  vec4 g = dpCell4(p * k * 24.0);
  float keep = 1.0 - smoothstep(0.25, 0.8, qpx * 24.0);
  coGn = normalize(n + 1.4 * (fract(g.z * vec3(17.1, 31.7, 47.3)) - 0.5));
  coGlint = (1.0 - smoothstep(0.18, 0.32, g.x)) * step(0.45, fract(g.z * 3.3)) * keep * uCoC.y;
  coGc = vec3(1.0);
  s.rough = uCoC.x;
#elif defined(CO_MUD)
  // (dry plates paler, the cracks and hollows wet: dark and glossy; a little standing water deepest down)
  float wet = saturate(smoothstep(0.42, 0.25, c.b) * uCoB.x * 1.5 + c.a * uCoB.x * 1.2);
  vec3 dry = uCoK0 * (0.85 + 0.3 * fract(c.id * 7.1)) * (0.9 + 0.2 * vnoise3(p * k * 8.0));
  s.color = mix(dry, uCoK1, wet);
  s.rough = mix(uCoC.x, 0.06, wet);
#elif defined(CO_PEEL)
  // (the paint, chalky where weathered; under it the wood, grey and streaked; the paint's broken edge a little paler)
  vec3 wood = uCoK1 * (0.65 + 0.6 * c.c) * (0.9 + 0.2 * vnoise3(p * k * vec3(30.0, 1.5, 30.0)));
  vec3 paint = uCoK0 * (0.92 + 0.12 * vnoise3(p * k * 2.0)) * (1.0 + 0.15 * c.b);
  s.color = mix(paint, wood, c.a);
  s.rough = mix(uCoC.x, 0.9, c.a);
#elif defined(CO_RUST)
  // (bare steel, grey and metallic; the orange stain past the scale; the scale itself, dark at its heart)
  float rust = saturate(c.a), stain = c.b * 0.6;
  vec3 scale = mix(uCoK0, uCoK2, saturate(0.8 * c.c + 0.6 * crevice + 0.4 * (0.5 - c.id)));
  scale *= 0.8 + 0.4 * vnoise3(p * k * 12.0);
  vec3 steel = uCoK1 * (0.92 + 0.1 * vnoise3(p * k * vec3(12.0, 0.8, 12.0)));
  s.color = mix(mix(steel, uCoK0 * 0.9, stain), scale, rust);
  s.metal = (1.0 - rust) * (1.0 - stain);
  s.rough = mix(uCoC.x, 0.92, max(rust, stain * 0.6));
#elif defined(CO_LIME)
  // (dries in clouds, lighter and darker; thin enough in places to show the wall; the strokes' ridges catch light)
  float cloud = fbm3f(p * k * 0.35 + 9.0, qpx * 0.35);
  float thin = smoothstep(0.5, 0.8, cloud + 0.2 * (c.a - 0.5) + 0.15 * (c.b - 0.5)) * uCoB.x;
  s.color = mix(uCoK0 * (0.92 + 0.3 * var * (cloud - 0.5) * 2.0 + 0.06 * c.b), uCoK1, thin * 0.7);
  s.rough = uCoC.x;
#elif defined(CO_SOFT)
  s.color = uCoK0 * (0.97 + 0.06 * vnoise3(p * 2.0));
  s.rough = uCoC.x;
#elif defined(CO_RUBBER)
  // (bloom: a whitish waxy film in patches, heavier round the studs' feet and in hollows)
  float bl = smoothstep(0.45, 0.75, fbm3f(p * k * 0.4 + 2.0, qpx * 0.4) + 0.4 * crevice + 0.25 * smoothstep(0.45, 0.33, c.b) * step(0.01, uCoA.w)) * uCoB.x;
  s.color = mix(uCoK0, uCoK1, bl);
  s.rough = mix(uCoC.x, 0.95, bl);
#elif defined(CO_CARBON)
  // (each tow a shade apart; the glint along it comes from three's anisotropic lobe, turned to c.dir)
  s.color = mix(uCoK0, uCoK1, var * fract(c.id * 7.3)) * (0.75 + 0.35 * c.b);
  vec2 d2 = c.dir;
  s.dir = normalize(vec3(d2.x, d2.y, 0.0));
  s.aniso = uCoB.x;
  s.rough = uCoC.x;
#elif defined(CO_NEO)
  // (heathered yarn: some stitches the second colour; the hollows between legs darker)
  s.color = mix(uCoK0, uCoK1, var * step(0.75, c.id)) * (0.7 + 0.3 * c.a);
  s.rough = uCoC.x;
#endif
  return s;
}
`;
