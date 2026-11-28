// The stone structure's newer parts: the built and the earthy (concrete, terrazzo, travertine, sandstone, basalt,
// sand, soil, obsidian, the translucent stones). Each is compiled in only when a preset uses it (ST_AGG, ST_VOIDS,
// ST_BANDS, ST_GRAN, ST_RIPPLE, ST_CLODS, ST_CRACKS, ST_TROWEL, ST_BOARDS, ST_FACETS: solid/material.ts defines them),
// so the older stones' shaders are exactly what they were. EARTH_HEIGHT goes before SOLID_HEIGHT (it runs in the
// vertex stage and the bake too, so it takes no derivatives); EARTH_COLOUR before STONE.
// The cells are Worley's ("A Cellular Texture Basis Function", SIGGRAPH 1996), but with the distance to the true cell
// wall (the bisector of the nearest two points) rather than F2 - F1, so a chip, a grain or a clod is a straight-sided
// polygon (cut stone is angular; F2 - F1's walls bow). Cross-bedding follows the sedimentary geometry in Allen,
// "Principles of Physical Sedimentology" (1985, ch. 4): sets of inclined laminae, each set cut off by the next. The
// ripples' profile is a wind ripple's, a long gentle stoss slope and a short steep lee (Bagnold, "The Physics of Blown
// Sand and Desert Dunes", 1941), heavy dark grains gathered in the troughs. Written for this project; no third-party
// shader code.

/** StEx stExAt(p, px): every newer stone part at p, (large, fine) relief deltas and the masks the colour reads. */
export const EARTH_HEIGHT = /* glsl */ `
struct StEx { float mac; float mic; float chip; float chipId; float rim; float vd; float fill; float band; float gap; float gid; float spark; float trough; float clod; float crack; float trowel; float board; float joint; float tone; float ridge; };
#define ST_TURN mat3(0.6486, 0.6821, -0.3376, -0.5740, 0.7297, 0.3715, 0.4998, -0.0472, 0.8649)
// (8-cell Worley: F1, the distance to the wall between the nearest two cells, their ids; near = the offset to the
// nearest point)
vec4 stCell(vec3 q, out vec3 near) {
  // (the lattice turned off the object's axes, so the cells do not line up with a slab's edges)
  q = ST_TURN * q;
  vec3 b = floor(q - 0.5), f = q - b, o2 = vec3(9.0);
  float d1 = 9.0, d2 = 9.0, id = 0.0, id2 = 0.0; near = vec3(9.0);
  for (int k = 0; k < 8; k++) {
    vec3 c = vec3(float(k & 1), float((k >> 1) & 1), float(k >> 2)), g = b + c;
    // (one hash per cell, spread into the jitter and the id: a quarter of the hashing)
    float h0 = hash31(g);
    vec3 o = c + 0.25 + 0.5 * fract(h0 * vec3(1.0, 17.13, 41.71)) - f;
    float d = dot(o, o), h = fract(h0 * 93.71);
    if (d < d1) { d2 = d1; id2 = id; o2 = near; d1 = d; id = h; near = o; } else if (d < d2) { d2 = d; id2 = h; o2 = o; }
  }
  vec3 w = o2 - near;
  return vec4(sqrt(d1), dot(0.5 * (near + o2), w) / max(length(w), 1e-5), id, id2);
}
// (each lookup kept in its own slot: the colour, the relief at the marched point and the cavity's blurred relief all
// ask for the same cells at the same point, and get them with one search)
vec3 stCq[10] = vec3[10](vec3(1e9), vec3(1e9), vec3(1e9), vec3(1e9), vec3(1e9), vec3(1e9), vec3(1e9), vec3(1e9), vec3(1e9), vec3(1e9));
vec4 stCv[10]; vec3 stCn[10];
vec4 stCellC(vec3 q, int s, out vec3 near) {
  if (q == stCq[s]) { near = stCn[s]; return stCv[s]; }
  stCq[s] = q; stCv[s] = stCell(q, near); stCn[s] = near;
  return stCv[s];
}
// (a hash of a whole number with no run between neighbours: laminae and boards side by side are unalike)
float stHash(float i) { return hash31(vec3(i * 7.31, i * 1.93 + 1.0, 3.7)); }
// (a cheap warp, two noises spread over three axes, and a three-octave sum for slow drifts that cannot alias)
vec3 stWarp(vec3 q) { float a = vnoise3(q) - 0.5, b = vnoise3(q + 7.1) - 0.5; return vec3(a, b, a - b); }
float stF(vec3 q) { return 0.57 * vnoise3(q) + 0.29 * vnoise3(q * 2.03 + 5.3) + 0.14 * vnoise3(q * 4.1 + 11.7); }
vec3 stDir(float id) { return normalize(vec3(hash31(vec3(id * 91.0, 1.0, 2.0)), hash31(vec3(id * 37.0, 5.0, 3.0)), hash31(vec3(id * 53.0, 2.0, 9.0))) - 0.5 + 1e-4); }
float stKeep(float fw) { return 1.0 - smoothstep(0.3, 0.9, fw); }
StEx stEx(vec3 p, float px) {
  StEx e = StEx(0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.5, 0.0, 0.0, 0.0, 0.0, 0.5, 0.0, 0.0, 0.0, 0.0, 0.5, 0.0);
  vec3 nr; vec4 c;
  float bed = 1.0;
#ifdef ST_BANDS
  {
    // bands: laminae of differing tone, wandering; cross-bedded, in sets whose laminae lean at their own angle
    float k = uSolidA.x * 8.0, w = stF(p * uSolidA.x * 0.6 + 13.0);
    float set = floor(p.y * k / 9.0 + 0.6 * w), a = uStG.y * 0.75 * (2.0 * stHash(set + 40.0) - 1.0);
    float th = 6.2832 * stHash(set + 90.0);
    float t = (p.y + tan(a) * dot(p.xz, vec2(cos(th), sin(th)))) * k + uSolidA.z * 7.0 * (w - 0.5);
    float id = floor(t), f = fract(t), keep = stKeep(px * k * 2.0);
    // (each lamina its own tone, blending into the next; a thin darker parting at each lamina's foot, finer
    // sub-laminae within)
    float tone = mix(stHash(id), stHash(id + 1.0), smoothstep(0.6, 1.0, f));
    tone += 0.25 * (vnoise3(vec3(t * 4.0, p.x * 3.0, p.z * 3.0)) - 0.5) * stKeep(px * k * 8.0) - 0.3 * smoothstep(0.08, 0.0, f) * stKeep(px * k * 10.0);
    e.band = mix(0.5, dpSat(tone), keep);
    // (soft and hard laminae: weathering leaves the hard ones standing; polish grinds them level)
    e.mic += uStG.x * 0.45 * (e.band - 0.5) * (1.0 - 0.9 * uSolidD.x);
    bed = 0.1 + 2.4 * (1.0 - e.band) * (1.0 - e.band);
  }
#endif
#ifdef ST_AGG
  {
    // aggregate: stone chips (angular, the cell walls straight) of two sizes, the small ones between the large;
    // under a paste skin they show as low lumps, cut flat they are flush and a hair proud (harder than the matrix)
    for (int j = 0; j < 2; j++) {
      // (the small chips fill a dense aggregate, cut and seen; sparse pebbles, or chips buried under paste, go without)
      if (j == 1 && (uStE.x < 0.5 || uStE.z > 0.75)) break;
      float kj = uStE.y * (j == 0 ? 1.0 : 2.7), fw = px * kj, keep = stKeep(fw);
      vec3 q = p * kj; q += 0.3 * stWarp(q * 0.45) ;
      c = stCellC(q, j, nr);
      float on = step(c.z, uStE.x * (j == 0 ? 0.8 : 0.95)), gap = 0.03 + 0.3 * pow(fract(c.z * 17.3), 1.5);
      float inside = on * smoothstep(gap - fw, gap + fw, c.y) * (1.0 - e.chip);
      float dome = sqrt(dpSat((c.y - gap) * 4.0));
      float take = mix(on * (1.0 - e.chip) * 0.5 * uStE.x, inside, keep);
      e.chipId = mix(e.chipId, c.z, step(0.5, inside));
      e.rim = max(e.rim, inside * (1.0 - smoothstep(0.0, 0.05 + fw, c.y - gap)));
      e.chip += take;
      float h = take * (0.12 * (1.0 - uStE.w) + uStE.w * (dome - 0.3) * (1.0 - 0.5 * uStE.z));
      if (j == 0) e.mac += h * 1.3; else e.mic += h;
    }
  }
#endif
#ifdef ST_VOIDS
  {
    // voids: holes of many sizes, long along the bedding when stretched, gathered in the softer beds; some filled
    // flush with a later mineral
    vec3 st = vec3(1.0 - 0.6 * uStF.z, 1.0 + 2.5 * uStF.z, 1.0 - 0.6 * uStF.z), wv = stWarp(p * uStF.y * st * 0.4);
    for (int j = 0; j < 2; j++) {
      float kj = uStF.y * (j == 0 ? 1.0 : 0.42), fw = px * kj * st.y, keep = stKeep(fw);
      vec3 q = p * kj * st + 0.5 * wv;
      c = stCellC(q, 2 + j, nr);
      float on = step(c.z, (j == 0 ? 0.12 + 0.6 * uStF.x : 0.04 + 0.3 * uStF.x) * bed);
      // (a void's own wobble only in a cell that has one)
      if (on <= 0.0) continue;
      float r = (j == 0 ? 0.1 + 0.24 * fract(c.z * 7.3) : 0.14 + 0.24 * fract(c.z * 5.1)) * (j == 0 ? 0.65 + 0.7 * vnoise3(q * 2.7) : 1.0);
      float v = on * smoothstep(r + fw * 0.5, r * 0.55, c.x) * keep, fill = step(fract(c.z * 31.7), uStF.w);
      e.vd = max(e.vd, v * (1.0 - fill)); e.fill = max(e.fill, v * fill);
      e.mic -= v * (1.0 - fill) * (0.9 + 0.6 * fract(c.z * 3.1)) * (0.6 + 0.6 * dpSat(1.0 - c.x / r)) * 1.3;
    }
  }
#endif
#ifdef ST_GRAN
  {
    // granular: each grain a rounded dome with a dark pore round it; a share of them flat, tilted facets (quartz,
    // mica) that glint when they face the light
    float k = uSolidB.x, fw = px * k, keep = stKeep(fw);
    vec3 q = p * k; q += 0.3 * stWarp(q * 0.37) + 0.3 * stWarp(q * 1.3);
    c = stCellC(q, 4, nr);
    float dome = sqrt(dpSat(c.y * 3.2)), gap = 1.0 - smoothstep(0.0, 0.07 + fw, c.y);
    e.gap = gap * keep * uStG.z; e.gid = c.z;
    float sp = step(fract(c.z * 11.3), uStG.w) * keep;
    e.spark = sp;
    e.mic += keep * (uStG.z * (0.75 * (dome - 0.6) - 0.45 * gap) + 0.5 * sp * dot(-nr, stDir(c.z)));
  }
#endif
#ifdef ST_RIPPLE
  {
    // ripples: crests wandering and forking, the profile a long stoss slope up to the crest and a steep lee down
    float k = uStH.y, fw = px * k, w = stF(p * k * 0.22 + 5.0);
    float u = dot(p, normalize(vec3(0.18, 1.0, 0.12))) * k + 2.2 * (w - 0.5) + 0.25 * sin(p.x * k * 0.6 + p.z * k * 0.4);
    float f = fract(u), prof = smoothstep(0.0, 0.74, f) * (1.0 - smoothstep(0.74, 1.0, f)), keep = stKeep(fw * 0.5);
    e.mac += uStH.x * (prof - 0.45) * keep;
    e.trough = (1.0 - prof) * keep;
  }
#endif
#ifdef ST_CLODS
  {
    // clods: lumps of soil, domed, with dark cracks between and crumbs on them
    float k = uStH.w, fw = px * k;
    vec3 q = p * k; q += 0.45 * stWarp(q * 0.5) + 0.3 * stWarp(q * 1.6);
    c = stCellC(q, 5, nr);
    float dome = sqrt(dpSat(c.y * 2.4)) * (0.35 + 0.65 * fract(c.z * 7.1)) * (0.6 + 0.8 * vnoise3(q * 1.3 + 5.0));
    vec4 c2 = stCellC(q * 2.3 + 11.0, 9, nr);
    dome = max(dome, 0.8 * sqrt(dpSat(c2.y * 2.4)) * step(c2.z, 0.45) * fract(c2.z * 5.3));
    float crumb = mix(0.5, 0.6 * vnoise3(p * k * 4.5 + 3.0) + 0.4 * vnoise3(p * k * 11.0), stKeep(fw * 4.5));
    e.clod = dome;
    e.crack = max(e.crack, (1.0 - smoothstep(0.0, 0.04 + fw, c.y)) * stKeep(fw));
    e.mac += uStH.z * (0.9 * (dome - 0.4) + 0.5 * (crumb - 0.5));
  }
#endif
#ifdef ST_CRACKS
  {
    // hairline cracks: some walls of a warped cell field, each wall cracked or not as a whole, so the cracks run in
    // segments and meet at angles (map cracking)
    float k = uStI.y, fw = px * k;
    vec3 q = p * k; q += 0.55 * stWarp(q * 0.6);
    c = stCellC(q, 6, nr);
    float on = step(fract((c.z + c.w) * 53.1 + c.z * c.w * 17.0), uStI.x);
    float wid = 0.004 + 0.014 * fract(c.z * c.w * 31.7 + c.z + c.w);
    float l = on * (1.0 - smoothstep(0.0, wid + fw, c.y)) * wid / (wid + fw);
    e.crack = max(e.crack, l);
    e.mic -= 0.5 * l;
  }
#endif
#ifdef ST_TROWEL
  {
    // trowel: sweeping arcs where a steel float burnished the paste: smoother, a soft sheen
    // (the arcs as contour lines of a slow noise: curved sweeps without a cell search)
    float arc = 0.5 + 0.5 * cos(30.0 * vnoise3(p * 1.1 + 2.0));
    e.trowel = uStI.z * smoothstep(0.45, 0.75, stF(p * 1.7 + 3.0)) * smoothstep(0.2, 0.9, arc);
    e.mic -= 0.2 * e.trowel;
  }
#endif
#ifdef ST_BOARDS
  {
    // board-marked: planks laid along x, each its own depth and tone, the gap between them a fin of paste, butt
    // joints along each, and the planks' grain (growth rings arching across the width, fibre streaks) printed in
    float k = uStJ.x, v = p.y * k, id = floor(v), f = fract(v), fw = px * k, keep = stKeep(fw * 12.0);
    float h = stHash(id + 3.0), u = p.x * k * 0.2 + h * 7.0, fu = fract(u), seg = floor(u);
    float bh = stHash(id * 13.0 + seg);
    float joint = 1.0 - smoothstep(0.0, 0.025 + fw, min(f, 1.0 - f));
    float butt = 1.0 - smoothstep(0.0, 0.006 + fw * 0.2, min(fu, 1.0 - fu));
    float wv = stF(vec3(p.x * k * 0.35, v * 0.6, p.z * k * 0.35) + id * 3.1 + seg * 1.7);
    float ring = (f - 0.5) * (1.5 + 2.5 * bh) + 0.4 * sin(p.x * k * (0.25 + 0.35 * bh) + bh * 6.0) + 1.4 * wv;
    float rt = fract(ring * (1.2 + 1.6 * h)), late = smoothstep(0.5, 0.85, rt) * (1.0 - smoothstep(0.9, 1.0, rt));
    float streak = vnoise3(vec3(p.x * k * 0.9, v * 16.0, p.z * k * 0.9) + bh * 9.0);
    e.board = late; e.joint = max(joint, butt); e.tone = bh;
    e.mic += uStI.w * (keep * (0.7 * (late - 0.35) + 0.12 * (streak - 0.5)) + 0.6 * joint - 0.4 * butt);
    e.mac += uStI.w * 0.35 * (bh - 0.5);
  }
#endif
#ifdef ST_FACETS
  {
    // conchoidal facets: each a shell-shaped hollow from the point a flake came away, rising to a sharp arris,
    // tilted its own way, with faint ripple rings round the point
    float k = uStJ.z, fw = px * k;
    vec3 q = p * k; q += 0.75 * stWarp(q * 0.45);
    c = stCellC(q, 8, nr);
    float rings = 0.025 * sin(c.x * 30.0 + c.z * 6.0) * (1.0 - smoothstep(0.1, 0.7, c.x)) * stKeep(fw * 6.0);
    e.ridge = (1.0 - smoothstep(0.0, 0.03 + fw, c.y)) * stKeep(fw);
    e.mac += uStJ.y * (c.x * c.x * 1.3 - 0.3 + 0.4 * dot(-nr, stDir(c.z)));
    e.mic += uStJ.y * rings * 4.0;
  }
#endif
  return e;
}
// (kept by the point alone: the cavity's second, blurrier look at the same point gets the same answer, so these parts
// add nothing to the cavity, and darken their own hollows in the colour instead; it halves their cost)
vec3 stExKey = vec3(1e9); StEx stExVal;
StEx stExAt(vec3 p, float px) {
  if (p == stExKey) return stExVal;
  stExKey = p;
  // (at the pixel's own footprint when the cavity asks first: depth.ts's dpPxKeep)
  return stExVal = stEx(p, dpPxKeep > 0.0 ? dpPxKeep : px);
}
`;

/** void stoneEx(inout Solid s, vec3 p, float px, vec3 body, vec3 g1, vec3 g2): the newer parts' colour and gloss. */
export const EARTH_COLOUR = /* glsl */ `
void stoneEx(inout Solid s, vec3 p, float px, vec3 body, vec3 g1, vec3 g2) {
  StEx e = stExAt(p, px);
#ifdef ST_BANDS
  s.color = mix(s.color, uStK4 * (0.85 + 0.3 * e.band), uStG.x * smoothstep(0.2, 0.8, e.band));
  s.color *= 1.0 + 0.5 * uStG.x * (e.band - 0.5);
#endif
#ifdef ST_GRAN
  {
    // (each grain one of three minerals by its id, as granite's crystals; dark pores between)
    float keep = stKeep(px * uSolidB.x), id = e.gid;
    vec3 mineral = (id < 0.45 ? g1 : id < 0.83 ? body : g2) * (0.85 + 0.3 * fract(id * 13.7));
    vec3 mean = 0.45 * g1 + 0.38 * body + 0.17 * g2;
    s.color = mix(s.color, mix(mean, mineral, keep) * (s.color / max(body, vec3(0.02))), uStG.z);
    s.color *= 1.0 - 0.4 * e.gap;
    s.rough = mix(s.rough, 0.07, e.spark);
    s.color = mix(s.color, s.color * 1.25 + 0.03, 0.6 * e.spark);
  }
#endif
#ifdef ST_AGG
  // (the chips' colours only where there is a chip; the paste's sand only where paste shows)
  if (e.chip > 0.0) {
    float id = e.chipId, n = fract(id * 13.1) * 4.0;
    vec3 chip = n < 1.0 ? uStK0 : n < 2.0 ? uStK1 : n < 3.0 ? uStK2 : uStK3;
    float keep = stKeep(px * uStE.y * 5.0);
    chip *= (0.82 + 0.36 * fract(id * 7.7)) * (0.8 + 0.4 * mix(0.5, 0.6 * vnoise3(p * uStE.y * 4.0 + id * 40.0) + 0.4 * vnoise3(p * uStE.y * 13.0 + id * 9.0), keep));
    // (the paste skin, worn through here and there)
    float skin = uStE.z * (1.0 - 0.7 * smoothstep(0.6, 0.85, vnoise3(p * 2.4 + 8.0)));
    float show = dpSat(e.chip) * (1.0 - 0.82 * skin);
    vec3 mean = 0.25 * (uStK0 + uStK1 + uStK2 + uStK3);
    s.color = mix(s.color, mix(mix(mean, chip, step(0.5, e.chip)), chip, keep), show);
    s.color *= 1.0 - 0.3 * e.rim * show;
    s.rough = mix(s.rough, s.rough * 0.5, dpSat(e.chip) * (1.0 - uStE.z));
  }
  {
    // (fine sand in the paste: specks a shade paler and darker)
    float sk = stKeep(px * uStE.y * 14.0) * (1.0 - dpSat(e.chip));
    if (sk > 0.0) { float sp = vnoise3(p * uStE.y * 14.0 + 2.0); s.color *= 1.0 + sk * (0.3 * smoothstep(0.7, 0.85, sp) - 0.22 * smoothstep(0.3, 0.15, sp)); }
  }
#endif
#ifdef ST_VOIDS
  if (e.fill > 0.0) s.color = mix(s.color, uStK5 * (0.9 + 0.2 * vnoise3(p * uStF.y * 3.0)), e.fill);
  s.color *= 1.0 - 0.5 * e.vd;
  s.rough = mix(s.rough, 0.95, e.vd);
#endif
#ifdef ST_RIPPLE
  s.color *= 1.0 - 0.2 * uStH.x * smoothstep(0.55, 1.0, e.trough);
#endif
#ifdef ST_CLODS
  s.color *= mix(1.0, mix(0.62, 1.12, e.clod), uStH.z);
  s.rough = mix(s.rough * 0.75, s.rough, e.clod);
#endif
#if defined(ST_CRACKS) || defined(ST_CLODS)
  s.color *= 1.0 - 0.6 * e.crack;
#endif
#ifdef ST_TROWEL
  s.rough *= 1.0 - 0.55 * e.trowel;
  s.color *= 1.0 - 0.07 * e.trowel;
#endif
#ifdef ST_BOARDS
  s.color *= 1.0 + uStI.w * (0.16 * (e.tone - 0.5) - 0.07 * e.board + 0.08 * e.joint);
#endif
#ifdef ST_FACETS
  s.color *= 1.0 + 0.6 * uStJ.y * e.ridge;
#endif
}
`;
