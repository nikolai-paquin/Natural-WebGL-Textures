// Gems and shell, worked out in object space as the stones are (NOISE3, the depth layer's DEPTH_PARS and SOLID first),
// their relief drawn by the shared depth layer (depth.ts). Uniforms, packed by gem/params.ts:
//   uGmA (scale, play, flash exponent, film thickness or sphere spacing in nm)
//   uGmB (spread of that in nm, bands, warp, domains per unit)
//   uGmC (translucency, polish, inclusions, polished roughness)     uGmD (tilt, -, -, -)
//   colours uGmC0 body, uGmC1 band, uGmC2 inclusion. One define names the kind: GM_NACRE, GM_OPAL, GM_LAB, GM_FIBRE
//   (chatoyant), GM_MALA (malachite), GM_PEARL.
//
// What changes with the light is not painted into the colour: it is a lobe added to each direct light in three's own
// lighting loop (gmFlash, joined in by gem/material.ts), so it moves as the pointer's light moves and as the object
// turns. Each kind has its own optics:
//  - Nacre and pearl: aragonite tablets about half a micron thick stacked in layers, a multilayer reflector (Land,
//    "The physics and biology of animal reflectors", Prog. Biophys. 1972; the diffraction by the tablets' edges in Liu,
//    Shigley & Hurwit, "Iridescent color of a shell of the mollusk Pinctada margaritifera caused by diffraction",
//    Optics Express 1999). Reflectance at three wavelengths from the optical path 2 n d cos(theta_t) through a layer
//    (Born & Wolf, "Principles of Optics", ch. 7), squared for a stack of them (narrower, more saturated peaks). The
//    layers are tilted a little from the face and their thickness drifts band to band, so colour rolls over it in
//    bands as the light moves; the reflection is a Blinn-Phong lobe about the layers' normal, not the face's.
//  - Opal: silica spheres packed in ordered domains are a diffraction grating in three dimensions, and each domain
//    reflects one wavelength by Bragg's law, lambda = 2 d sqrt(n^2 - sin^2 theta) (Sanders, "Colour of precious opal",
//    Nature 1964). Domains are Worley (1996) cells, each with its own lattice normal and spacing; the wavelength is made
//    a colour through Wyman, Sloan & Shirley's analytic fits to the CIE 1931 matching functions ("Simple Analytic
//    Approximations to the CIE XYZ Color Matching Functions", JCGT 2013). A domain lights only when the half vector
//    meets its lattice normal, so the patches flash on and off and change colour as the light moves.
//  - Labradorite: schiller from exsolution lamellae a tenth to a third of a micron apart, all parallel within a
//    crystal (Smith & Brown, "Feldspar Minerals", 1988, the Boggild intergrowth): thin-film colour as for nacre, but
//    from one lamella normal per large crystal, and mirrored in the narrow albite twin stripes, so a whole crystal
//    lights blue or gold at one angle and goes dark grey a few degrees away.
//  - Tiger's eye and malachite: parallel fibres, whose reflection is a cone round the fibre: Kajiya & Kay, "Rendering
//    fur with three dimensional textures" (SIGGRAPH 1989), sin(T, H) to a power. Tiger's eye's fibres lie along its
//    stripes, tilted alternately in and out of the face from stripe to stripe, so neighbouring stripes swap bright and
//    dark as it turns; malachite's fibres radiate from each cluster's centre through its concentric rings.
// Opal's domains and labradorite's lamellae are looked up a little way into the stone along the refracted view, so
// they shift against the face as one moves: they read as inside it, not printed on it.
// Written for this project from the sources cited; no third-party shader code.

/** Gm gmAt(p, px): the bands and cells shared by the colour and the height; gemHeight. */
export const GEM_HEIGHT = /* glsl */ `
struct Gm { float u; vec3 near; float id; float f1; float edge; };
// (8-cell Worley, one hash per cell, with the offset to the nearest feature point)
vec4 gmCell(vec3 q, out vec3 near) {
  vec3 b = floor(q - 0.5), f = q - b;
  float d1 = 9.0, d2 = 9.0, id = 0.0;
  near = vec3(0.0);
  for (int k = 0; k < 8; k++) {
    vec3 c = vec3(float(k & 1), float((k >> 1) & 1), float(k >> 2));
    float h = hash31(b + c);
    vec3 o = c + 0.25 + 0.5 * fract(h * vec3(1.0, 17.13, 41.71)) - f;
    float d = dot(o, o);
    if (d < d1) { d2 = d1; d1 = d; id = fract(h * 93.71); near = o; } else if (d < d2) d2 = d;
  }
  return vec4(sqrt(d1), sqrt(d2), id, 0.0);
}
vec3 gmWarp(vec3 q) { return vec3(vnoise3(q), vnoise3(q + 7.1), vnoise3(q + 13.3)) - 0.5; }
// (three octaves, the finest faded once smaller than the footprint: cheaper than fbm3f's five)
float gmF(vec3 q, float qpx) { return (vnoise3(q) + 0.5 * vnoise3(q * 2.03 + 5.3) + 0.25 * mix(0.5, vnoise3(q * 4.1 + 1.7), 1.0 - smoothstep(0.15, 0.4, qpx * 4.1))) / 1.75; }
// (the last evaluation kept, by the point and the footprint: the colour asks for the bands at the point the relief
// just did)
vec4 gmKey = vec4(1e9);
Gm gmLast;
Gm gmEval(vec3 p, float px);
Gm gmAt(vec3 p, float px) {
  if (vec4(p, px) == gmKey) return gmLast;
  gmKey = vec4(p, px);
  return gmLast = gmEval(p, px);
}
Gm gmEval(vec3 p, float px) {
  Gm g;
  vec3 q = p * uGmA.x;
  float w = uGmB.z;
  g.near = vec3(0.0); g.id = 0.0; g.f1 = 0.0; g.edge = 1.0;
#if defined(GM_AGATE)
  // (fortification agate: chalcedony laid down in layers on the inside wall of a cavity, so the bands follow the
  // cavity's outline inward, the outline the wall of a large warped cell; the hollow left in the middle lined with
  // quartz crystals. The bands' widths wander with a slow noise)
  vec3 cq = p * uGmB.w + w * 0.9 * gmWarp(p * uGmB.w * 0.6) + w * 0.12 * gmWarp(p * uGmB.w * 3.0);
  vec4 c = gmCell(cq, g.near);
  g.id = c.z; g.edge = c.y - c.x;
  g.f1 = g.edge;
  g.u = g.edge * uGmA.x * 6.0 + w * 1.2 * gmF(q * 0.8 + 3.0, px * uGmA.x * 0.8);
#elif defined(GM_MALA)
  // (concentric rings round each cluster's centre: spherical shells cut by the face, bent by the warp)
  vec3 cq = p * uGmB.w + w * 1.4 * gmWarp(p * uGmB.w * 0.5) + w * 0.2 * (vnoise3(p * uGmB.w * 2.0) - 0.5);
  vec4 c = gmCell(cq, g.near);
  g.f1 = c.x; g.id = c.z; g.edge = c.y - c.x;
  g.u = c.x * uGmA.x * 3.0 + w * 0.5 * vnoise3(q * 1.5);
#elif defined(GM_OPAL) || defined(GM_LAB)
#ifdef GM_OPAL
  // (opal's domains drawn out a little, as flames and streaks; both kinds' boundaries bent by the warp)
  vec3 dq = p * uGmB.w * vec3(1.0, 1.7, 1.0);
#else
  vec3 dq = p * uGmB.w;
#endif
  vec4 c = gmCell(dq + w * 1.5 * gmWarp(dq * 0.45) + w * 0.25 * gmWarp(dq * 2.1), g.near);
  g.f1 = c.x; g.id = c.z; g.edge = c.y - c.x;
  // (labradorite's albite twins: narrow parallel stripes across each crystal; opal's potch: faint streaks)
  vec3 ax = normalize(vec3(fract(g.id * 7.31) - 0.5, 1.0, 0.3 * (fract(g.id * 3.7) - 0.5)));
  g.u = dot(p, ax) * uGmA.x * 10.0 + 0.6 * w * vnoise3(q * 1.5);
#elif defined(GM_PEARL)
  // (the fine contour lines a pearl's surface shows: the edges of the outermost tablets)
  g.u = gmF(q * 1.2 + 3.0, px * uGmA.x * 1.2) * 9.0;
#else
  // (growth bands, or tiger's eye's stripes: along y, wandering and folding)
  g.u = q.y + w * 1.8 * (gmF(q * 0.6 + 3.0, px * uGmA.x * 0.6) - 0.5) + w * 0.2 * (vnoise3(q * 2.3) - 0.5);
#endif
  return g;
}
vec2 gemHeight(vec3 p, float px) {
  Gm g = gmAt(p, px);
  float pol = uGmC.y, rough = 1.0 - pol, k = uGmA.x;
  float keep = 1.0 - smoothstep(0.2, 0.6, px * k * 6.0);
  float mac = 0.5 + (dpLumps(p, px) - 0.5) * (0.15 + 0.85 * rough);
  float mic = 0.5 + 0.5 * rough * (dpGrit(p * 40.0, px * 40.0) - 0.5);
#if defined(GM_NACRE)
  // (a shell's outer growth ridges, ground away by polish; the tablets' fine terraces)
  mac += rough * 0.3 * sin(6.2832 * g.u);
  mic += (0.12 + 0.3 * rough) * keep * (vnoise3(vec3(p.x, p.y * 6.0, p.z) * k * 30.0) - 0.5);
#elif defined(GM_PEARL)
  float line = dpLine(g.u, 0.08, px * k * 12.0);
  mic -= 0.35 * line + 0.15 * (vnoise3(p * 30.0) - 0.5);
#elif defined(GM_AGATE)
  // (the bands polish to one even face; the quartz-lined hollow stands open, its crystals' points in it)
  float core = smoothstep(0.32, 0.36, g.f1);
  vec4 xt = gmCell(p * uGmA.x * 14.0, g.near);
  mac -= 0.35 * core;
  mic += core * (0.5 * keep * (xt.y - xt.x) - 0.2);
#elif defined(GM_MALA)
  // (the bands differ in hardness: polishing leaves the dark ones a hair proud)
  float fu = fract(g.u), hb = hash31(vec3(floor(g.u), g.id * 17.0, 1.0));
  mic += uGmB.y * keep * 0.4 * (smoothstep(0.3 + 0.4 * hb, 0.36 + 0.4 * hb, fu) - 0.5);
  mic -= 0.6 * (1.0 - smoothstep(0.0, 0.03 + px * uGmB.w, g.edge));
#elif defined(GM_FIBRE)
  // (fibres: fine ridges along the stripes that polishing never quite removes)
  float fk = k * 90.0, fkeep = 1.0 - smoothstep(0.25, 0.7, px * fk);
  mic += 0.3 * fkeep * (vnoise3(vec3(p.x * fk * 0.04, p.y * fk, p.z * fk)) - 0.5);
#elif defined(GM_LAB)
  // (cleavage: a few fine straight cracks along two planes, catching the light)
  float cl = dpLine(dot(p, vec3(0.2, 1.0, 0.1)) * k * 2.5, 0.015, px * k * 2.5) * smoothstep(0.55, 0.7, vnoise3(p * k * 1.3));
  cl += dpLine(dot(p, vec3(1.0, -0.15, 0.05)) * k * 1.7 + 0.3, 0.012, px * k * 1.7) * smoothstep(0.6, 0.75, vnoise3(p * k * 1.1 + 9.0));
  mic -= 0.8 * cl;
#elif defined(GM_OPAL)
  // (common opal and matrix between the domains wears a little lower than the hard precious opal)
  mic -= 0.25 * uGmC.z * smoothstep(0.55, 0.75, vnoise3(p * uGmB.w * 0.8 + 5.0));
#endif
  return vec2(mac, mic);
}
`;

/** Solid gemColour(p, px, crevice, n, v): the body colour and the optics (into the gm* globals) at p; gmFlash(L, V). */
export const GEM_COLOUR = /* glsl */ `
// (the optics at this pixel, in view space once gem/material.ts has turned them: the layers' or lattice's normal, the
// fibres' direction, the film's optical thickness, the flash's strength, its exponent, and the fibres' colour)
vec3 gmLn = vec3(0.0, 0.0, 1.0), gmT = vec3(1.0, 0.0, 0.0), gmTint = vec3(1.0);
float gmNd = 500.0, gmPlay = 0.0;
// (a stack of thin layers: reflectance at 630, 532 and 465 nm from the path 2 n d cos(theta_t), n about 1.55;
// filmPhase is glsl/film.ts, joined before this by gem/material.ts)
vec3 gmFilm(float nd, float cosi) {
  vec3 r = filmPhase(nd, cosi, 2.4);
  return r * r * 1.7;
}
// (a single wavelength in nm as linear sRGB: Wyman, Sloan & Shirley's piecewise Gaussian fits to the CIE 1931 matching
// functions, then XYZ to sRGB)
float gmG(float l, float m, float a, float b) { float t = (l - m) / (l < m ? a : b); return exp(-0.5 * t * t); }
vec3 gmSpectrum(float l) {
  vec3 xyz = vec3(1.056 * gmG(l, 599.8, 37.9, 31.0) + 0.362 * gmG(l, 442.0, 16.0, 26.7) - 0.065 * gmG(l, 501.1, 20.4, 26.2),
    0.821 * gmG(l, 568.8, 46.9, 40.5) + 0.286 * gmG(l, 530.9, 16.3, 31.1),
    1.217 * gmG(l, 437.0, 11.8, 36.0) + 0.681 * gmG(l, 459.0, 26.0, 13.8));
  return max(mat3(3.2406, -0.9689, 0.0557, -1.5372, 1.8758, -0.2040, -0.4986, 0.0415, 1.0570) * xyz, 0.0);
}
// The flash from one light (direction L, the view V, both view space): add directLight.color times this.
vec3 gmFlash(vec3 L, vec3 V) {
  vec3 H = normalize(L + V);
  float e = uGmA.z;
#if defined(GM_FIBRE) || defined(GM_MALA)
  float t = dot(gmT, H);
  return gmTint * gmPlay * pow(max(1.0 - t * t, 0.0), 0.5 * e) * (0.3 + 0.03 * e);
#else
  float lobe = pow(abs(dot(gmLn, H)), e) * (e + 2.0) * 0.016, ci = abs(dot(gmLn, L));
#if defined(GM_OPAL)
  return gmSpectrum(2.0 * gmNd * sqrt(1.9 - (1.0 - ci * ci))) * lobe * gmPlay;
#elif defined(GM_LAB)
  // (many lamellae: a quarter-wave stack's narrow peak at 4 n d cos(theta_t), one spectral colour)
  return gmSpectrum(4.0 * gmNd * sqrt(1.0 - (1.0 - ci * ci) / 2.4)) * lobe * gmPlay;
#else
  return gmFilm(gmNd, ci) * lobe * gmPlay;
#endif
#endif
}
vec3 gmDir(float id) { return fract(id * vec3(17.13, 31.71, 47.37)) * 2.0 - 1.0; }
Solid gemColour(vec3 p, float px, float crevice, vec3 n, vec3 v) {
  float k = uGmA.x, play = uGmA.y, pol = uGmC.y, tilt = uGmD.x;
  Solid s = solidInit(uGmC0, uGmC.w + (1.0 - pol) * 0.35);
  float keep = 1.0 - smoothstep(0.15, 0.5, px * k * 6.0), nv = saturate(dot(n, v));
#if defined(GM_OPAL) || defined(GM_LAB)
  // (the domains a little way inside, along the refracted view: they move against the face)
  vec3 at = p + refract(-v, n, 0.66) * 0.05;
#else
  vec3 at = p;
#endif
  Gm g = gmAt(at, px);
  float hb = hash31(vec3(floor(g.u), g.id * 17.0, 1.0)), fu = fract(g.u), m = 0.0;
  vec3 q = p * k;
#if defined(GM_NACRE)
  // (a smooth random along the bands, so neighbouring bands differ without a seam between them)
  float hs = vnoise3(vec3(g.u * 1.3, 3.1, 7.7));
  m = smoothstep(0.2, 0.8, 0.5 + 0.5 * sin(6.2832 * g.u)) * (0.4 + 0.6 * hs);
  // (layers tilted from the face by a slow field, more so band to band; thickness drifting with the bands, and fine
  // growth lines, a few to each band, that make the silky streaks of polished nacre)
  float fine = keep * (vnoise3(vec3(g.u * 9.0, q.x * 0.5, 1.7)) - 0.5);
  gmLn = normalize(n + tilt * 0.9 * gmWarp(q * 0.9 + vec3(0.0, g.u * 0.35, 0.0)) + tilt * 0.4 * (hs - 0.5) * n.yzx + 0.15 * tilt * fine * n.zxy);
  gmNd = uGmA.w + uGmB.x * 2.0 * (gmF(q * 0.7 + vec3(0.0, g.u * 0.5, 0.0), px * k) - 0.5 + 0.6 * (hs - 0.5) + 0.3 * fine);
  gmPlay = play * (0.6 + 0.8 * hs);
#elif defined(GM_PEARL)
  m = pow(1.0 - nv, 1.4);
  s.color *= 1.0 - 0.07 * dpLine(g.u, 0.08, px * k * 12.0) * keep;
  gmLn = normalize(n + tilt * 0.3 * gmWarp(q * 0.8));
  gmNd = uGmA.w + uGmB.x * 2.0 * (gmF(q * 0.5 + 9.0, px * k) - 0.5);
  gmPlay = play;
#elif defined(GM_OPAL)
  vec3 r = gmDir(g.id);
  gmLn = normalize(n + tilt * 1.6 * r);
  // (each domain its own spacing, and a little within it; some domains are common opal and do not play)
  gmNd = uGmA.w + uGmB.x * 2.0 * (fract(g.id * 13.37) - 0.5) + 0.3 * uGmB.x * (vnoise3(at * uGmB.w * 4.0) - 0.5);
  gmPlay = 2.5 * play * smoothstep(0.15, 0.3, fract(g.id * 5.71));
  m = smoothstep(0.4, 0.8, vnoise3(vec3(q.x, g.u, q.z) * 0.8));
  s.color += 0.12 * gmSpectrum(2.0 * gmNd * sqrt(1.9 - (1.0 - nv * nv))) * gmPlay;
#elif defined(GM_LAB)
  vec3 r = gmDir(g.id);
  // (one lamella normal per crystal, near the face a cutter would polish; the twin stripes mirror it)
  vec3 ln = normalize(vec3(0.0, 0.0, 1.0) + tilt * 1.4 * r);
  // (twin lamellae of uneven widths, most of them narrow)
  float twin = step(0.62 + 0.3 * hb, fract(g.u));
  vec3 ax = normalize(vec3(fract(g.id * 7.31) - 0.5, 1.0, 0.3 * (fract(g.id * 3.7) - 0.5)));
  gmLn = normalize(mix(ln, reflect(ln, ax), twin * uGmB.y * 0.25));
  gmNd = uGmA.w + uGmB.x * 2.0 * (fract(g.id * 13.37) - 0.5 + 0.7 * (fbm3f(at * k * 0.6 + 2.0, px * k) - 0.5));
  gmPlay = play * (0.6 + 0.4 * fract(g.id * 29.3));
  m = twin * 0.2 * keep + 0.6 * smoothstep(0.3, 0.7, fbm3f(at * k * 1.4, px * k));
#elif defined(GM_FIBRE)
  // (stripes of fibre, each tilted in or out of the face, alternately; some stripes the band colour)
  float id = floor(g.u), side = mod(id, 2.0) * 2.0 - 1.0;
  float t = side * tilt * (0.35 + 0.65 * hb);
  gmT = normalize(vec3(1.0, 0.3 * (vnoise3(q * 1.7) - 0.5), t * 1.3));
  m = step(0.55, hash31(vec3(id, 3.3, 8.1))) * (0.6 + 0.4 * hb);
  float fk = k * 90.0, fkeep = 1.0 - smoothstep(0.25, 0.7, px * fk);
  float fib = fkeep * (vnoise3(vec3(p.x * fk * 0.04, p.y * fk, p.z * fk)) - 0.5) + 0.6 * (vnoise3(vec3(p.x * fk * 0.01, p.y * fk * 0.2, p.z * fk * 0.2)) - 0.5);
  s.color *= 1.0 + 0.5 * fib;
  // (streaks of paler and darker fibre within each stripe)
  s.color *= 0.8 + 0.4 * vnoise3(vec3(q.x * 0.3, g.u * 3.0, q.z * 0.3));
  gmPlay = play * (0.7 + 0.9 * fib);
#elif defined(GM_AGATE)
  // (bands of differing width and tone between the body and the band colour, a thin milky line at many changes,
  // deeper bands more translucent and so darker; quartz crystals pale and glinting in the hollow, the rind outside)
  float wv = 0.25 + 0.5 * hb;
  m = smoothstep(wv - 0.05, wv + 0.05, fu) * keep + 0.5 * (1.0 - keep);
  m *= 0.5 + 0.5 * hash31(vec3(floor(g.u), 5.0, 2.0));
  s.color *= 0.75 + 0.5 * hash31(vec3(floor(g.u), 9.0, 4.0));
  s.color = mix(s.color, vec3(0.88, 0.86, 0.82), keep * 0.8 * exp(-pow2(fu - wv) * 250.0) * step(0.4, hb));
  float core = smoothstep(0.32, 0.36, g.f1);
  vec3 near;
  vec4 xt = gmCell(p * k * 14.0, near);
  vec3 quartz = vec3(0.82, 0.8, 0.78) * (0.7 + 0.4 * fract(xt.z * 7.0)) * (0.8 + 0.5 * smoothstep(0.0, 0.2, xt.y - xt.x));
  float rind = 1.0 - smoothstep(0.0, 0.03, g.edge);
  gmPlay = 0.0;
  s.color = mix(s.color, quartz, core);
  s.color = mix(s.color, uGmC2 * 1.6, rind);
  s.rough = mix(s.rough, 0.35, core);
  m *= (1.0 - core) * (1.0 - rind);
#elif defined(GM_MALA)
  // (bands of differing width, light and dark, a thin dark line at each change, darker seams where clusters meet)
  float w = 0.3 + 0.4 * hb;
  m = smoothstep(w - 0.04, w + 0.04, fu) * keep + 0.5 * (1.0 - keep);
  s.color *= 1.0 - 0.35 * keep * exp(-pow2(fu - w) * 2000.0) - 0.5 * (1.0 - smoothstep(0.0, 0.04, g.edge));
  // (the fine growth lines inside each band)
  s.color *= 1.0 - 0.18 * keep * smoothstep(0.55, 0.9, sin(g.u * 6.2832 * 5.0 + 3.0 * hb) * 0.5 + 0.5);
  gmT = normalize(-g.near + 1e-4);
  gmPlay = play;
#endif
  s.color = mix(s.color, uGmC1, uGmB.y * m);
#if defined(GM_FIBRE) || defined(GM_MALA)
  gmTint = s.color / max(max(s.color.r, max(s.color.g, s.color.b)), 1e-3);
  // (the fibres scatter back along the view too: the stripe's tone turns with the stone)
  float tv = dot(gmT, v);
  s.color *= 0.55 + 0.9 * play * pow(max(1.0 - tv * tv, 0.0), 0.08 * uGmA.z);
#elif defined(GM_NACRE) || defined(GM_PEARL)
  // (the iridescence seen in the room's light, not only the lamps': a soft colour over the body that turns with the view)
  s.color *= mix(vec3(1.0), 0.6 + 0.55 * gmFilm(gmNd, nv), play * 0.3);
#endif
  if (uGmC.z > 0.0) {
    // (inclusions: thin dark needles, or flecks of matrix)
    float ndl = smoothstep(0.78, 0.86, vnoise3(p * vec3(4.0, 70.0, 70.0) * k * 0.25)) * keep;
    float fl = smoothstep(0.62, 0.72, vnoise3(p * k * 2.2 + 31.0));
    s.color = mix(s.color, uGmC2, uGmC.z * saturate(ndl + 0.8 * fl));
    gmPlay *= 1.0 - uGmC.z * fl;
  }
  // (hollows of a natural face hold dirt; polish leaves none)
  s.color *= 1.0 - 0.3 * (1.0 - pol) * crevice;
  return s;
}
`;
