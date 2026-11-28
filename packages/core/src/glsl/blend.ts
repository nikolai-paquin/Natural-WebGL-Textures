// The over-layer of a blend (blend/index.ts): a thin second material, rust, moss, lichen, frost, dust, snow, patina,
// gold leaf or paint, grown over the base by an amount. Not a cross-fade of two pictures: the layer is part of the
// base's height field, so the depth layer (glsl/depth.ts) displaces, marches, self-shadows and occludes it as it
// does the base's own relief.
//
// Where it grows is a threshold on a field f in 0..1 (the usual way growth masks are made from a height or a cavity
// map and a noise, as in texture painting tools; written here from first principles): f mixes a driver taken from the
// base, its height normalised to its own relief (low in hollows, high on ridges), the object's height (from the top
// down) or nothing (evenly), with the layer's own breakup noise (three octaves of filtered value noise, or for flaking layers the cells of
// a warped Worley field, Worley 1996, through the depth layer's dpCell4, so each flake is a whole polygon that is
// there or gone). The amount moves the threshold from above the field's top (none) to below its bottom (all). How
// far a point lies inside the threshold gives the layer's thickness profile: a rounded cushion for moss, a
// blistered crust for rust, a soft drift for snow, a film with a crisp, slightly lifted edge for paint and leaf, which
// casts the shadow line along the edge of a flake. Inside, the layer's own fine relief (granules, fuzz, crystals,
// wrinkles) replaces the base's. The look (blendLook) mixes the layer's colour, roughness and metalness over the
// base's after the base's own wear, with a ring round the layer where it stains or exposes what is under it.
// Written for this project; the noise is the project's own (glsl/noise.ts, glsl/depth.ts).
//
// Cost per pixel: the field is two octaves of value noise (2 vnoise3), or 3 vnoise3 and an 8-cell search for flakes, plus one vnoise3
// of fine relief, at each evaluation of the height (one at the marched point on a solid's 3D map, three on a 2D map
// or a smooth relief); the look reuses them. The march, the shadow and the displacement read the baked map, which holds the layer.

/** Each layer's constants, by index in BLEND_LAYERS: the soft width of its rim in field units, how far inside the rim
 * it reaches its full thickness, how far its broken edge lifts (paint and leaf), how opaque it is to light through. */
const EDGE = [0.03, 0.05, 0.025, 0.06, 0.08, 0.06, 0.05, 0.012, 0.012];
const RISE = [0.25, 0.35, 0.15, 0.15, 0.15, 0.4, 0.15, 0.08, 0.1];
const CURL = [0, 0, 0, 0, 0, 0, 0, 0.35, 0.9];
export const BLEND_OPAQUE = [1, 1, 1, 0.8, 0.6, 1, 1, 1, 1];

/** The layer's uniforms, globals and height (`vec2 blH(vec3 p, float px)`, the base's structureHeight with the layer
 * added), for layer `kind` growing by `mode` (indices in BLEND_LAYERS and BLEND_MODES). After the base's height. */
export const blendHeight = (kind: number, mode: number) => /* glsl */ `
#define BL_KIND ${kind}
#define BL_MODE ${mode}
#define BL_EDGE ${EDGE[kind].toFixed(3)}
#define BL_RISE ${RISE[kind].toFixed(3)}
#define BL_CURL ${CURL[kind].toFixed(3)}
#if BL_KIND == 7 || BL_KIND == 8
#define BL_FLAKES
#endif
uniform vec4 uBlA;
uniform vec3 uBlC;
float blM = 0.0, blU = 0.0, blN = 0.5, blC = 0.0, blHalo = 0.0, blFn = 0.5;
float blM0 = 0.0, blU0 = 0.0, blN0 = 0.5, blC0 = 0.0, blHalo0 = 0.0, blFn0 = 0.5;
// (value noise at frequency f, faded to its mean once finer than the footprint px)
float blV(vec3 p, float f, float px) { return mix(0.5, vnoise3(p * f), 1.0 - smoothstep(0.25, 0.6, px * f)); }
// (two octaves of it, as fbm3f's first two: the breakup needs no finer ones, and they cost)
float blF(vec3 p, float px) { return (0.5 * blV(p, 1.0, px) + 0.25 * blV(p.yzx + 17.1, 2.03, px)) / 0.75; }
vec2 blH(vec3 p, float px) {
  vec2 s = structureHeight(p, px);
  // (the base's height, -0.5 in its deepest hollow to 0.5 on its highest ridge)
  float hb = clamp(((s.x - 0.5) * uDepth.x + (s.y - 0.5) * uDepth.y) / (uDepth.x + uDepth.y + 1e-6), -0.5, 0.5);
  float k = uBlA.z, kpx = px * k, n, crack = 0.0;
  vec3 q = p * k;
#ifdef BL_FLAKES
  float wv = vnoise3(q * 0.7);
  vec4 c = dpCell4(q + 0.45 * vec3(wv, 1.0 - wv, wv * wv));
  n = 0.3 * c.z + 0.7 * blF(q * 0.25 + 5.0, kpx * 0.25);
  // (the cracks between flakes, as craquelure, faded out once they are finer than a pixel)
  crack = (1.0 - smoothstep(0.0, 0.012 + 1.5 * kpx, c.y - c.x)) * (1.0 - smoothstep(0.3, 0.8, kpx));
#else
  n = blF(q + 3.0, kpx);
#endif
#if BL_MODE == 0
  float g = 0.5 - hb;
#elif BL_MODE == 1
  float g = 0.5 + hb;
#elif BL_MODE == 2
  float g = 0.5 + 0.45 * p.y;
#else
  float g = 0.5;
#endif
  float f = clamp(0.5 + 2.0 * (mix(g, n, uBlA.w) - 0.5), 0.0, 1.0);
  // (the amount as a threshold on f, spread by a logit so that the share covered follows the slider about evenly, f
  // being bunched round its middle; none at 0 and everything at 1, exactly)
  float t = clamp(uBlA.x, 0.001, 0.999);
  float thr = uBlA.x <= 0.0 ? 1.0 + BL_EDGE : uBlA.x >= 1.0 ? -BL_EDGE : clamp(0.5 - 0.075 * log(t / (1.0 - t)), -BL_EDGE, 1.0 + BL_EDGE);
  float m = smoothstep(thr - BL_EDGE, thr + BL_EDGE, f), u = clamp((f - thr) / BL_RISE, 0.0, 1.0);
  // (the ring just outside it, where it stains or lifts from the base; none at amount 0)
  blHalo = smoothstep(thr - 4.0 * BL_EDGE, thr - BL_EDGE, f) * (1.0 - m) * smoothstep(0.0, 0.1, uBlA.x);
  float prof, fine;
#if BL_KIND == 0
  prof = sqrt(u) * (0.6 + 0.8 * n); fine = blV(p, 140.0, px);
#elif BL_KIND == 1
  prof = sqrt(u) * (0.75 + 0.5 * n); fine = 0.5 + 0.9 * (blV(p, 110.0, px) - 0.5);
#elif BL_KIND == 2
  prof = m; fine = blV(p, 60.0, px);
#elif BL_KIND == 3
  prof = m * (0.5 + 0.5 * u); fine = 0.5 + 0.8 * (blV(p * vec3(1.0, 3.0, 1.0), 220.0, px) - 0.5);
#elif BL_KIND == 4
  prof = m; fine = 0.5 + 0.3 * (blV(p, 300.0, px) - 0.5);
#elif BL_KIND == 5
  prof = smoothstep(0.0, 1.0, u); fine = 0.2 + 0.6 * blV(p, 25.0, px);
#elif BL_KIND == 6
  prof = m; fine = 0.5 + 0.4 * (blV(p, 200.0, px) - 0.5);
#elif BL_KIND == 7
  prof = m; fine = 0.5 + 0.15 * (blV(p, 80.0, px) - 0.5);
#else
  prof = m; fine = 0.5 + 0.3 * (blV(p * vec3(8.0, 1.0, 8.0), 6.0, px) - 0.5);
#endif
#ifdef BL_FLAKES
  // (a film: whole where it holds, gone in its cracks, its broken edge lifting a little)
  prof *= (1.0 - 0.6 * crack) * (1.0 + BL_CURL * (1.0 - smoothstep(0.0, 0.3, u)));
  blC = crack * m;
  m *= 1.0 - crack;
#endif
  blM = m; blU = u; blN = n; blFn = fine;
  s.y = mix(s.y, fine, m);
  // (its thickness in object units, carried by the large relief as far as it can hold it, the rest by the fine)
  float want = uBlA.y * prof, ax = clamp(want / max(uDepth.x, 1e-5), 0.0, max(1.45 - s.x, 0.0));
  s.x += ax;
  s.y = min(s.y + (want - ax * uDepth.x) / max(uDepth.y, 1e-5), 1.45);
  return s;
}
`;

/** The layer's look over the base's, after the base's wear: blendLook(d, colour, roughness, metalness). Needs Depth. */
export const BLEND_LOOK = /* glsl */ `
void blendLook(Depth d, inout vec3 color, inout float rough, inout float metal) {
  float m = blM0, u = blU0, n = blN0, halo = blHalo0, a = m, r = 0.9, mt = 0.0;
  // (mottling: the layer's own fine relief, which is a noise of its own grain)
  float v = clamp(0.5 + 1.6 * (blFn0 - 0.5), 0.0, 1.0);
  vec3 c = uBlC;
#if BL_KIND == 0
  // rust: dark scale and bright orange bloom, the thick crust darker; round it the base stained and dulled
  c = mix(uBlC * vec3(0.32, 0.26, 0.24), uBlC * 1.15 + vec3(0.04, 0.01, 0.0), smoothstep(0.35, 0.85, 0.6 * n + 0.6 * v - 0.15 * u));
  c *= 1.0 - 0.3 * smoothstep(0.4, 1.0, u);
  r = 0.88 + 0.1 * v;
  color = mix(color, color * 0.55 + uBlC * 0.25, 0.6 * halo);
  rough = mix(rough, 0.7, halo); metal *= 1.0 - 0.5 * halo;
#elif BL_KIND == 1
  // moss: darker at its roots, its thick middle greener and brighter, some patches yellowed; a damp ring round it
  c = mix(uBlC * 0.5, uBlC * 1.45 + vec3(0.04, 0.05, 0.0), smoothstep(0.2, 0.9, 0.6 * u + 0.6 * v));
  c = mix(c, c * vec3(1.25, 1.1, 0.55), 0.5 * smoothstep(0.55, 0.8, n));
  r = 0.95;
  color *= 1.0 - 0.35 * halo;
#elif BL_KIND == 2
  // lichen: crusts in faint concentric growth rings
  c = mix(uBlC, uBlC * vec3(1.15, 1.05, 0.7), v) * (1.0 - 0.25 * dpLine(n * 9.0, 0.08, 0.05));
  r = 0.9;
#elif BL_KIND == 3
  // frost: thin and half clear at its edge, white where thick
  a = m * (0.35 + 0.6 * smoothstep(0.0, 0.7, u));
  c = uBlC * (0.85 + 0.15 * v);
  r = 0.45 + 0.25 * v;
#elif BL_KIND == 4
  // dust: a matte veil
  a = m * 0.85; r = 0.97;
#elif BL_KIND == 5
  // snow
  c = uBlC * (0.93 + 0.07 * v); r = 0.55 + 0.1 * v;
#elif BL_KIND == 6
  // patina: verdigris, powdery, the metal round it darkened
  c = mix(uBlC * 0.65, uBlC * 1.25 + 0.05, smoothstep(0.3, 0.8, 0.7 * v + 0.5 * n)); r = 0.82;
  color = mix(color, color * vec3(0.7, 0.75, 0.6), 0.5 * halo);
#elif BL_KIND == 7
  // gold leaf: metal, a little wrinkled; where it has torn away and in its cracks, the red bole it was laid on
  c = uBlC * (0.78 + 0.22 * v); r = 0.24 + 0.12 * v; mt = 1.0;
  color = mix(color, vec3(0.42, 0.13, 0.07), max(halo, blC0));
  rough = mix(rough, 0.6, max(halo, blC0)); metal *= 1.0 - max(halo, blC0);
#else
  // paint: its broken edge a pale line of primer, dirt in its cracks and under its lifted rim
  c = uBlC * (0.92 + 0.1 * v); r = 0.6 + 0.1 * v;
  c = mix(c, vec3(0.95), 0.6 * (1.0 - smoothstep(0.0, 0.12, u)));
  color *= 1.0 - 0.3 * halo - 0.5 * blC0;
#endif
  color = mix(color, c, a);
  rough = mix(rough, r, a);
  metal = mix(metal, mt, a);
}
`;
