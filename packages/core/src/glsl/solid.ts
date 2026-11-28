// Hard solids: stone, wood and metal worked out in object space from solid noise (NOISE3, DEPTH_PARS from depth.ts,
// then SOLID from solid-core.ts, must come first). Each function takes the point in the object's own coordinates p, the pixel's
// footprint there px (so fine detail fades before it can alias), a crevice amount (0 on ridges and edges, 1 in
// hollows), four colours and three vec4s of settings (packed by solid/params.ts), and returns a Solid: colour,
// roughness, metalness, and the direction (object space) and strength of any anisotropic highlight. Their relief is
// the separate height functions below (SOLID_HEIGHT), which the shared depth layer
// (depth.ts) displaces, marches, shades and wears; they read the same uniforms and cells, so relief and colour agree.
// Written for this project from the papers cited above each function; no third-party shader code.

/**
 * Stone. a = (scale, veins, warp, grain), b = (grain size, mica, layers, cleft), d = (polish, roughness, -, -).
 * Colours: body, veins, and two grain minerals.
 */
export const STONE = /* glsl */ `
// Marble: Perlin's (1985) marble, a sine of position plus turbulence, here as sharp lines of a warped field (a ridge
// where the field crosses a whole number), feathered by a second, finer set. Granite: Worley (1996) cells as crystals,
// each given one of three minerals by its id, with darker seams where two crystals meet (F2 - F1 small) and some
// dark crystals made into glossy mica. Slate: bedding as faint parallel bands, cleft as a low, stepped relief.
Solid stone(vec3 p, float px, float crevice, vec3 body, vec3 vein, vec3 g1, vec3 g2, vec4 a, vec4 b, vec4 d) {
  Solid s = solidInit(body, mix(d.y, 0.04, d.x));
  vec3 q = p * a.x; float qpx = px * a.x;
#ifdef ST_X
  // (the newer stones spend their budget on their own parts: a cheaper three-octave cloud)
  float cloud = stF(q * 0.7 + 4.1);
#else
  float cloud = fbm3f(q * 0.7 + 4.1, qpx * 0.7);
#endif
  s.color *= 0.93 + 0.14 * cloud;
  if (a.y > 0.0) {
    float t = stVeinWarp(q, qpx);
    float v1 = dot(q, vec3(0.55, 0.75, 0.3)) * 1.1 + a.z * 3.6 * t;
    float v2 = dot(q, vec3(-0.4, 0.8, 0.45)) * 2.3 + a.z * 5.0 * fbm3f(q * 1.3 + 9.0, qpx * 1.3);
    float main = solidLine(v1, 0.01 + 0.05 * cloud * cloud) * smoothstep(0.25, 0.55, fbm3f(q * 0.35 + 21.0, qpx * 0.35));
    float thin = solidLine(v2, 0.006) * smoothstep(0.4, 0.65, t);
    float haze = exp(-abs(fract(v1 + 0.5) - 0.5) * 9.0) * 0.3 * main / max(main, 0.05);
    float m = a.y * saturate(main + 0.6 * thin + haze * (0.4 + cloud));
    s.color = mix(s.color, vein, m);
  }
  if (a.w > 0.0) {
    vec4 c = dpCellWarped(p, b.x);
    float cpx = px * b.x, keep = 1.0 - smoothstep(0.3, 0.9, cpx);
    float id = c.z, shade = (0.93 + 0.14 * fract(id * 13.7)) * (0.94 + 0.12 * mix(0.5, vnoise3(p * b.x * 1.3), keep));
    // (each crystal one of three minerals; a seam shows only where two different minerals meet, not between two
    // grains of the same one, which grow together)
    float kind = id < 0.45 ? 0.0 : id < 0.83 ? 1.0 : 2.0, kind2 = c.w < 0.45 ? 0.0 : c.w < 0.83 ? 1.0 : 2.0;
    vec3 mineral = kind < 0.5 ? g1 : kind < 1.5 ? body : g2;
    vec3 mean = 0.45 * g1 + 0.38 * body + 0.17 * g2;
    float seam = mix(1.0, smoothstep(0.0, 0.05 + cpx, c.y - c.x), step(0.5, abs(kind - kind2)));
    mineral *= shade * mix(0.8, 1.0, seam);
    s.color = mix(s.color, mix(mean * 0.95, mineral, keep), a.w);
    // (mica: a share of the dark crystals, flat cleavage faces that catch the light)
    float mica = step(0.83, id) * step(fract(id * 7.31), b.y) * keep;
    s.rough = mix(s.rough, s.rough * 0.35, mica);
    s.color *= 1.0 + 0.4 * mica;
  }
  if (b.z > 0.0) {
    float w = fbm3f(q * vec3(0.6, 0.15, 0.6) + 2.0, qpx);
    float bands = sin(q.y * 9.0 + 5.0 * w) * 0.5 + 0.5;
    s.color *= 1.0 + b.z * 0.3 * (bands - 0.5) + b.z * 0.08 * (vnoise3(q * vec3(3.0, 24.0, 3.0)) - 0.5) * (1.0 - smoothstep(0.1, 0.4, qpx * 24.0));
  }
  if (b.w > 0.0) {
    // (cleft: the faint steps and ripples a split along the cleavage leaves, coarse and fine)
    float n = stCleft(q, qpx);
    s.color *= 1.0 - 0.2 * b.w * (n - 0.5);
  }
#ifdef ST_X
  stoneEx(s, p, px, body, g1, g2);
#endif
  return s;
}
`;

/**
 * Wood. a = (rings per unit, warp, figure, pores), b = (rays, anisotropy, finish 0 raw 1 oiled 2 lacquered, -),
 * d = (-, roughness, -, -). Colours: early wood, late wood.
 */
export const WOOD = /* glsl */ `
// Growth rings as Perlin (1985) and Peachey ("Solid Texturing of Complex Surfaces", SIGGRAPH 1985) made them: the
// distance from the tree's axis, perturbed by noise, taken modulo the ring width. The axis runs along y, behind the
// object and leaning slightly, so a flat face cuts the rings at a shallow angle (flat-sawn: arches and long stripes).
// Each year starts pale (early wood) and darkens to a band of late wood, ending sharply at the next year. Pores and
// rays are noise stretched along the grain; the highlight is stretched across it (the fibres act as fine cylinders).
Solid wood(vec3 p, float px, float crevice, vec3 early, vec3 late, vec3 c2, vec3 c3, vec4 a, vec4 b, vec4 d) {
  Solid s = solidInit(early, d.y);
  vec3 c = p - vec3(0.3, 0.0, -1.5 + 0.09 * p.y);
  float slow = fbm3f(p * vec3(1.1, 0.18, 1.1), px * 1.1);
  float r = length(c.xz) + a.y * 0.16 * (slow - 0.5);
  r += a.z * 0.004 * sin(p.y * 38.0 + 9.0 * fbm3f(p * vec3(2.0, 0.6, 2.0) + 3.0, px * 2.0));
  float t = r * a.x, tf = fwidth(t);
  float year = floor(t), ring = fract(t), lateStart = 0.45 + 0.3 * hash31(vec3(year, 1.0, 7.0));
  float lw = smoothstep(lateStart, lateStart + 0.35, ring);
  lw = mix(lw, 0.3, smoothstep(0.2, 0.6, tf));
  float streak = vnoise3(vec3(p.x * a.x * 2.0, p.y * 0.8, p.z * a.x * 2.0)) * 0.6 + 0.4 * vnoise3(vec3(p.x * a.x * 9.0, p.y * 2.0, p.z * a.x * 9.0));
  s.color = mix(early, late, lw) * (0.86 + 0.28 * streak) * (0.94 + 0.12 * slow);
  if (a.z > 0.0) s.color *= 1.0 + a.z * 0.3 * (fbm3f(p * vec3(7.0, 0.5, 7.0) + 11.0, px * 7.0) - 0.5);
  float pf = a.x * 4.5;
  if (a.w > 0.0) {
    float keep = 1.0 - smoothstep(0.3, 0.8, px * pf);
    float n = vnoise3(vec3(p.x * pf, p.y * pf * 0.02, p.z * pf));
    float pore = smoothstep(0.58, 0.7, n) * (1.0 - 0.7 * lw) * a.w;
    s.color *= 1.0 - 0.6 * mix(0.15 * a.w, pore, keep);
    s.rough = mix(s.rough, 1.0, 0.5 * pore * keep);
  }
  if (b.x > 0.0) {
    float rf = a.x * 3.0, keep = 1.0 - smoothstep(0.3, 0.8, px * rf * 4.0);
    float n = vnoise3(vec3(c.x * rf * 4.0, p.y * rf * 0.25, c.z * rf * 4.0) + 5.0);
    float ray = smoothstep(0.8, 0.9, n) * b.x * keep;
    s.color *= 1.0 + 0.25 * ray;
    s.rough *= 1.0 - 0.3 * ray;
  }
  // (an oil or lacquer finish wets the wood: deeper, more saturated colour)
  if (b.z > 0.5) s.color = pow(s.color, vec3(1.18)) * 0.92;
  s.dir = vec3(0.0, 1.0, 0.0);
  s.aniso = b.y;
  return s;
}
`;

/**
 * Metal. a = (brush, brush lines per unit, circular 0 or 1, hammer), b = (dimples per unit, patina, tarnish, -),
 * d = (-, roughness, -, -). Colours: metal, patina.
 */
export const METAL = /* glsl */ `
// Brushing: fine grooves along one direction (linear) or round the z axis (circular), drawn as value noise stretched
// fifty times along the stroke; the grooves' spread, once too fine to see, widens the roughness instead (Toksvig,
// "Mipmapping Normal Maps", JGT 2005) and the highlight is stretched across them. Hammering: Worley (1996) cells as
// dimples, the height rising as F1 squared from each blow's centre to the ridges between. Patina: a noise mask biased
// into hollows and dimples and off the raised parts and edges (as on old bronze, where handling and weather keep the
// high points bare); where it lies the metal turns to a matte mineral crust (metalness falls). Tarnish darkens the
// metal in patches but keeps it metallic (a thin oxide film).
Solid metal(vec3 p, float px, float crevice, vec3 base, vec3 crust, vec3 c2, vec3 c3, vec4 a, vec4 b, vec4 d) {
  Solid s = solidInit(base, d.y);
  s.metal = 1.0;
  float low = 0.5;
  if (a.w > 0.0) {
    vec3 c = mtDimple(p * b.x);
    float keep = 1.0 - smoothstep(0.3, 0.9, px * b.x);
    low = mix(0.5, 1.0 - saturate(c.x * 1.4), keep);
  }
  vec3 dir = vec3(1.0, 0.0, 0.0); vec3 g = p;
  if (a.z > 0.5) {
    float r = length(p.xy);
    dir = normalize(vec3(-p.y, p.x, 0.0) + vec3(1e-5, 0.0, 0.0));
    g = vec3(atan(p.y, p.x) * max(r, 0.05), r, p.z);
  }
  if (a.x > 0.0) {
    float k = a.y, keep = 1.0 - smoothstep(0.25, 0.7, px * k);
    vec3 sp = vec3(g.x * k * 0.02, g.y * k, g.z * k);
    vec2 gr = mtGrooves(sp);
    float fine = gr.x, deep = smoothstep(0.72, 0.9, gr.y);
    float streak = vnoise3(sp * vec3(0.04, 0.06, 0.06) + 7.0);
    s.color *= 1.0 + a.x * ((0.3 * (fine - 0.5) - 0.18 * deep) * keep + 0.22 * (streak - 0.5));
    s.rough *= 1.0 + a.x * (0.5 * (streak - 0.5) + 0.6 * deep * keep);
    s.rough = sqrt(s.rough * s.rough + a.x * 0.05 * (1.0 - keep));
    s.dir = dir; s.aniso = a.x;
  }
  if (b.z > 0.0) {
    // (heavy tarnish goes on to a dark brown-black, as an old bronze's chemical patina does; edge wear rubs it off)
    float tn = smoothstep(0.35, 0.75, fbm3f(p * 2.2 + 9.0, px * 2.2)), k = b.z * mix(0.4 + 0.6 * tn, 1.0, b.z * b.z) * (1.0 - dpRub);
    s.color *= mix(vec3(1.0), vec3(0.55, 0.42, 0.36), min(k, 1.0));
    s.color = mix(s.color, vec3(0.036, 0.03, 0.026) * (0.7 + 0.6 * tn), 0.85 * smoothstep(0.45, 0.95, k));
    s.rough = mix(s.rough, max(s.rough, 0.55), smoothstep(0.5, 1.0, k));
  }
  if (b.y > 0.0) {
    float n = fbm3f(p * 3.0 + 1.7, px * 3.0), grit = vnoise3(p * 90.0);
    float pm = 0.6 * n + 0.15 * low + 0.35 * crevice + 0.1 * grit;
    float cover = smoothstep(1.05 - b.y, 1.2 - b.y, pm) * (1.0 - dpRub);
    // (the crust's own tone only where there is crust: bare metal is left exactly as it was)
    if (cover > 0.0) {
    vec3 tone = crust * (0.6 + 0.6 * fbm3f(p * 12.0, px * 12.0)) * (0.85 + 0.35 * grit) * (0.5 + 0.8 * fbm3f(p * 2.5 + 4.0, px * 2.5));
    s.color = mix(s.color, tone, cover) * (1.0 - 1.6 * cover * (1.0 - cover));
    s.metal = 1.0 - cover;
    s.rough = mix(s.rough, 0.85, cover);
    s.aniso *= 1.0 - cover;
    }
  }
  return s;
}
`;

/**
 * The solids' heights for the depth layer: `vec2 stoneHeight(p, px)`, `woodHeight`, `metalHeight`, each (large, fine)
 * relief 0..1 about 0.5, in object space, finer detail than px faded out. No derivatives: they run in the vertex
 * stage too. They need NOISE3, the solid uniforms and DEPTH_PARS (for dpCell, dpLine, dpLumps and the wear uniforms).
 * Cost per call: stone 2 to 4 octave sums of value noise, plus an 8-cell search for granite and one fbm3f each for
 * veins and cleft; wood one fbm3f and 3 vnoise3; metal 2 vnoise3, plus an 8-cell search when hammered.
 */
export const SOLID_HEIGHT = /* glsl */ `
// Stone: the face's large lumps (a split or hewn face; polish grinds them down), slate's cleft steps; fine grit,
// granite's crystals standing proud or sinking by hardness (quartz hard, feldspar less, mica soft) with sunk seams,
// and marble's veins, softer than the stone round them, etched a little below it; then the newer parts (glsl/earth.ts).
// (the veins' warp, kept for the last point and footprint asked: the colour asks for it where the relief just did)
vec4 stVwAt = vec4(1e9); float stVw;
float stVeinWarp(vec3 q, float qpx) {
  if (vec4(q, qpx) == stVwAt) return stVw;
  stVwAt = vec4(q, qpx);
  return stVw = fbm3f(q * 0.5, qpx * 0.5);
}
// (the cleft's ripples, kept likewise)
vec4 stClAt = vec4(1e9); float stCl;
float stCleft(vec3 q, float qpx) {
  if (vec4(q, qpx) == stClAt) return stCl;
  stClAt = vec4(q, qpx);
  return stCl = fbm3f(q * vec3(1.6, 0.5, 1.6) + 7.0, qpx * 1.6);
}
vec2 stoneHeight(vec3 p, float px) {
  vec3 q = p * uSolidA.x; float qpx = px * uSolidA.x;
  float worked = 1.0 - 0.85 * uSolidD.x;
  float mac = 0.5 + (dpLumps(p, px) - 0.5) * mix(0.35, 1.0, worked);
  float mic = 0.5 + 0.5 * worked * (dpGrit(q * 9.0 + 3.0, qpx * 9.0) - 0.5);
  if (uSolidB.w > 0.0) {
    float n = stCleft(q, qpx);
    float st = floor(n * 5.0) + smoothstep(0.0, 0.25, fract(n * 5.0));
    mac += uSolidB.w * (st * 0.2 - 0.5) * 0.9;
    mic += uSolidB.w * 0.3 * (dpGrit(q * 6.0, qpx * 6.0) - 0.5);
  }
  if (uSolidA.w > 0.0) {
    vec4 c = dpCellWarped(p, uSolidB.x);
    float cpx = px * uSolidB.x, keep = 1.0 - smoothstep(0.3, 0.9, cpx);
    float kind = c.z < 0.45 ? 0.0 : c.z < 0.83 ? 1.0 : 2.0, kind2 = c.w < 0.45 ? 0.0 : c.w < 0.83 ? 1.0 : 2.0;
    float hard = kind < 0.5 ? 0.55 : kind < 1.5 ? 0.9 : 0.1;
    float seam = mix(1.0, smoothstep(0.0, 0.08 + cpx, c.y - c.x), step(0.5, abs(kind - kind2)));
    // (polish grinds hard and soft crystals to one plane; only a worked face shows them standing apart)
    mic += uSolidA.w * keep * worked * worked * ((hard - 0.55) * 0.7 - 0.3 * (1.0 - seam));
  }
  if (uSolidA.y > 0.0) {
    float t = stVeinWarp(q, qpx);
    float v1 = dot(q, vec3(0.55, 0.75, 0.3)) * 1.1 + uSolidA.z * 3.6 * t;
    mic -= uSolidA.y * 0.5 * dpLine(v1, 0.03, qpx * 2.5);
  }
#ifdef ST_X
  StEx ex = stExAt(p, px);
  mac += ex.mac; mic += ex.mic;
#endif
  return vec2(mac, mic);
}
// Wood: the rings as wood() draws them; the late wood is harder, so weathering (raised grain) wears the early wood
// away and leaves the late wood standing; pores sunk along the grain, fibre streaks, and a slight cup.
vec2 woodHeight(vec3 p, float px) {
  vec3 c = p - vec3(0.3, 0.0, -1.5 + 0.09 * p.y);
  float slow = fbm3f(p * vec3(1.1, 0.18, 1.1), px * 1.1);
  float r = length(c.xz) + uSolidA.y * 0.16 * (slow - 0.5);
  float t = r * uSolidA.x, tf = px * uSolidA.x * 1.2;
  float ring = fract(t), lateStart = 0.45 + 0.3 * hash31(vec3(floor(t), 1.0, 7.0));
  // (the hard band rounded over at the year's end, as weathering leaves it, not cut off square)
  float hard = smoothstep(lateStart - 0.2, lateStart + 0.3, ring) * (1.0 - smoothstep(0.7, 1.0, ring) * 0.8);
  float lw = mix(hard, 0.3, smoothstep(0.2, 0.6, tf));
  float mic = 0.5 + (lw - 0.4) * (0.15 + 0.45 * uWearE.x);
  float pf = uSolidA.x * 4.5, keep = 1.0 - smoothstep(0.3, 0.8, px * pf);
  if (uSolidA.w > 0.0) mic -= 0.6 * keep * uSolidA.w * smoothstep(0.58, 0.7, vnoise3(vec3(p.x * pf, p.y * pf * 0.02, p.z * pf))) * (1.0 - 0.7 * lw);
  // (fibres: streaks along the grain, which weathering opens into ridges and furrows)
  float sk = uSolidA.x * 9.0, fib = vnoise3(vec3(p.x * sk, p.y * 2.0, p.z * sk));
  mic += (0.12 * (fib - 0.5) - 0.5 * uWearE.x * (abs(2.0 * fib - 1.0) - 0.5)) * (1.0 - smoothstep(0.3, 0.8, px * sk));
  float mac = 0.5 + 0.6 * (dpLumps(p * vec3(1.0, 0.3, 1.0), px) - 0.5);
  return vec2(mac, mic);
}
// (a hammered metal's dimple cell and a brushed one's two groove noises, each kept for the last point asked: neither
// depends on the footprint, so the cavity's look, the relief and the colour all get them from one evaluation)
vec3 mtDimpleAt = vec3(1e9), mtDimpleV;
vec3 mtDimple(vec3 q) { if (q == mtDimpleAt) return mtDimpleV; mtDimpleAt = q; return mtDimpleV = dpCell(q); }
vec3 mtGroovesAt = vec3(1e9); vec2 mtGroovesV;
vec2 mtGrooves(vec3 sp) {
  if (sp == mtGroovesAt) return mtGroovesV;
  mtGroovesAt = sp;
  return mtGroovesV = vec2(vnoise3(sp), vnoise3(sp * vec3(0.5, 0.21, 0.21) + 3.0));
}
// Metal: hammered dimples (the height rising as F1 squared from each blow to the ridges between), the large lumps
// of a cast or worked surface; fine brushing grooves, deeper scores among them.
vec2 metalHeight(vec3 p, float px) {
  float mac = 0.5 + 0.7 * (dpLumps(p, px) - 0.5), mic = 0.5;
  if (uSolidA.w > 0.0) {
    vec3 c = mtDimple(p * uSolidB.x);
    float keep = 1.0 - smoothstep(0.3, 0.9, px * uSolidB.x);
    mac += uSolidA.w * keep * (min(c.x * c.x * 2.0, 0.8) - 0.4);
  }
  if (uSolidA.x > 0.0) {
    float k = uSolidA.y, keep = 1.0 - smoothstep(0.25, 0.7, px * k);
    vec3 g = p;
    if (uSolidA.z > 0.5) { float rr = length(p.xy); g = vec3(atan(p.y, p.x) * max(rr, 0.05), rr, p.z); }
    vec3 sp = vec3(g.x * k * 0.02, g.y * k, g.z * k);
    vec2 gr = mtGrooves(sp);
    float fine = gr.x, deep = smoothstep(0.72, 0.9, gr.y);
    mic += uSolidA.x * keep * (0.35 * (fine - 0.5) - 0.5 * deep);
  }
#ifdef MT_X
  MtEx mx = mtExAt(p, px);
  mac += mx.mac; mic += mx.mic;
#endif
  return vec2(mac, mic);
}
`;
