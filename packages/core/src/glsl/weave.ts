// Woven cloth from the thread up, worked out per pixel with no textures: which yarn lies on top here (warp or weft,
// from the weave pattern), how far along its float and across its width the pixel is, and from that the yarn's height
// (a rounded cylinder rising out from under one crossing yarn and diving under the next, ply grooves wound round it),
// the direction its fibres run, its colour and how much it is shaded by its neighbours. The height is the cloth's
// fine relief for the shared depth layer (glsl/depth.ts), which marches it, shadows it and takes the normal from it.
//
// Models it follows (written for this project from the papers, not from anyone's code):
// - Irawan & Marschner, "Specular Reflection from Woven Cloth", ACM TOG 2012: cloth as yarn segments (floats) that rise
//   from under one crossing yarn and dive under the next, each covered in fibres slanted by the yarn's twist; the
//   highlight comes from the fibre directions on that curved segment. Here the float's rise and dive shape the height,
//   the twist slants the fibre direction, and the fibres' shine is an anisotropic microfacet lobe along that direction.
// - Sadeghi, Bisker, De Deken & Jensen, "A Practical Microcylinder Appearance Model for Cloth Rendering", ACM TOG 2013:
//   each thread a cylinder with its own tangent; here the cylinder's cross-section gives the height across the yarn.
// - Toksvig, "Mipmapping Normal Maps", JGT 2005: when the yarns get smaller than a pixel their relief is faded to its
//   mean and their spread of normals is handed to the roughness instead (`spread`), so distant cloth neither sparkles
//   nor goes glossy. The fade is measured by the caller, in threads per pixel (foot).
//
// Cost per pixel: no texture lookups. 1 to 15 weaveUp calls (a few adds each; a float is at most 7 threads long),
// 7 vnoise and 1 hash21 (NOISE), one sqrt and a handful of smoothsteps. Called for its height alone (by the depth
// layer's march), the compiler drops the colour work.

/**
 * weaveUp(vec2 cell, vec4 pattern) → 1.0 where the warp is on top. pattern = (repeat, step, under, group), as made by
 * weavePattern() in the engine: in group-sized blocks, warp is up unless (row - column * step) mod repeat < under.
 *
 * weave(vec2 p, float foot, float diagW, vec4 pattern, vec3 warp, vec3 weft, vec4 shape, vec4 fibre) → Weave. p is
 * the uv times threads per unit (warp threads run along p.y, weft along p.x); foot the threads in a pixel, diagW the
 * width of a pixel across a twill's diagonal (fwidth of p.y - p.x * step), both measured by the caller so the function
 * also runs in a vertex stage; shape = (relief, gap, irregularity, twist); fibre = (fuzz, variation, lustre, unused).
 * Needs NOISE (hash21, vnoise) before it.
 * Weave: color (albedo, shaded in the gaps and dives), h (height, 0 the bottom of the gaps to 1 the crown of a yarn,
 * faded to its mean when the yarns are under a pixel), fibre (the fibres' direction in uv, unit), aniso (0..1, how far
 * the highlight stretches across them), spread (normal variance faded out with distance, for the roughness).
 */
export const WEAVE = /* glsl */ `
float weaveMod(float a, float n) { return a - n * floor((a + 0.5) / n); }
float weaveUp(vec2 cell, vec4 pat) {
  vec2 c = floor((cell + 0.5) / pat.w);
  return step(pat.z, weaveMod(c.y - c.x * pat.y, pat.x));
}
// (how much of its width a minority yarn keeps where it crosses over: 1 in a balanced weave, a sliver in a satin)
// (the running count of weft-up cells along a twill's diagonal: its difference over an interval is an exact box filter)
float weaveBand(float d, vec4 pat) { float k = floor(d / pat.x); return k * pat.z + min(d - k * pat.x, pat.z); }
float pinched(float minority) { return max(0.12, 1.0 - 1.3 * minority - 0.8 * max(0.0, minority - 0.5)); }
struct Weave { vec3 color; float h; vec2 fibre; float aniso; float spread; };

Weave weave(vec2 p, float foot, float diagW, vec4 pat, vec3 warpC, vec3 weftC, vec4 shape, vec4 fib) {
  float relief = shape.x, gap = shape.y, slub = shape.z, twist = shape.w;
  float fuzz = fib.x, vary = fib.y, lustre = fib.z;
  // How many threads fall in one pixel: the yarns fade out from 3 pixels a thread to 1.2, the fibre detail earlier.
  float detail = 1.0 - smoothstep(0.2, 0.5, foot);
  float fine = 1.0 - smoothstep(0.07, 0.2, foot);
  // (a twill's diagonal, measured across it, for the middle distance below)
  float diag = p.y - p.x * pat.y + 0.5;
  diagW = max(diagW, 1e-3);
  // Ring-dyed warp (denim): each warp yarn takes the dye a little differently all along its length, so the cloth is
  // streaked lengthwise. Noise cells 4 threads wide, so it holds still at any distance the yarns blur at.
  warpC *= 1.0 + fib.y * 0.3 * (vnoise(vec2(p.x * 0.25, p.y * 0.008) + 5.3) - 0.5);

  vec2 cell = floor(p), f = fract(p);
  float up = weaveUp(cell, pat);
  vec2 along = up > 0.5 ? vec2(0.0, 1.0) : vec2(1.0, 0.0), across = along.yx;
  float idx = dot(cell, across);          // which yarn
  float s = dot(p, along);                // how far along it, in threads
  float a = dot(f, across) - 0.5;         // where across it, -0.5..0.5

  // The float: how many threads this yarn stays on top before and after this crossing.
  float before = 0.0, after = 0.0;
  for (int k = 1; k < 8; k++) { if (abs(weaveUp(cell - along * float(k), pat) - up) > 0.5) break; before += 1.0; }
  for (int k = 1; k < 8; k++) { if (abs(weaveUp(cell + along * float(k), pat) - up) > 0.5) break; after += 1.0; }
  float len = before + after + 1.0, u = before + dot(f, along);

  // The pattern's balance: in a satin or a 3/1 twill the few crossings of the minority yarn are pinched small and
  // half hidden by the long floats bulging over them either side.
  float share = (pat.x - pat.z) / pat.x;
  float minority = max(0.0, 1.0 - 2.0 * (up > 0.5 ? share : 1.0 - share));
  float pinch = pinched(minority);

  // Slub and wander: some yarns run thicker, and now and then one swells for a stretch and drifts sideways.
  float seed = idx * 1.618 + up * 71.3;
  float hy = hash21(vec2(idx + 0.37, up * 7.0 + 3.0));
  float n1 = vnoise(vec2(s * 0.09, seed)), n2 = vnoise(vec2(s * 0.25 + 13.1, seed + 5.7));
  float thick = 1.1 * smoothstep(0.55, 0.9, n1) - 0.35 * (1.0 - smoothstep(0.1, 0.45, n1)) + 0.3 * (hy - 0.5);
  float halfW = min(0.5, 0.5 * (1.0 - gap) * (1.0 + slub * thick)) * pinch;
  float x = (a - slub * (n2 - 0.5) * 0.16) / halfW;
  x += fuzz * fine * (vnoise(p * 17.0 + seed) - 0.5) * 0.6;   // stray fibres rag the edges
  float edge = foot / halfW + 0.03 + fuzz * 0.3;
  float onYarn = 1.0 - smoothstep(1.0 - edge, 1.0 + edge, abs(x));

  // Across: a round cross-section, flattened where it is pressed. Along: a rise out from under, a dive at the end.
  float xc = clamp(x, -0.96, 0.96), h = sqrt(1.0 - xc * xc);
  // (in a lopsided pattern the long floats lie flatter, pressed against each other, and dive less steeply)
  float dive = 1.0 - 0.8 * abs(2.0 * share - 1.0);
  float r = clamp(min(u, len - u) / 0.55, 0.0, 1.0), lift = 1.0 - (1.0 - r) * (1.0 - r) * dive;

  // Twist: ply lines wound round the yarn at the fibres' helix angle, sunk a little between the plies.
  float psi = twist * 0.6, tw = up > 0.5 ? 1.0 : -1.0;
  float q = (s + x * halfW * tan(psi) * tw) * 3.0;
  float ply = sin(6.2831853 * q);
  // The height: the yarn's round cross-section on its float's rise and dive, ply grooves in it, loose fibres
  // softening it; between the yarns, the crossing yarn deep below (or the bottom of the gap). Pinched crossings of a
  // satin lie low between the floats.
  float groove = 1.0 - abs(ply); groove *= groove;
  // (a satin's or a 3/1 twill's long floats are packed side by side and flattened, bulging over the few crossings
  // between them: shallow grooves, crossings nearly as high as the floats)
  float packed = abs(2.0 * share - 1.0) * (1.0 - gap);
  float lowH = mix(0.15, 0.82, minority) + 0.1 * fuzz;
  // (the round section meets the crossing yarn below at its edges, so a yarn's outline is a slope, not a cliff)
  float hr = pow(max(1.0 - x * x, 0.0), 0.5 - 0.35 * packed);
  float yarnH = mix(mix(lowH, 0.75, packed), mix(1.0, 0.86, minority), hr * mix(0.35, 1.0, lift)) - twist * 0.12 * fine * groove * groove;
  // (and the packed floats' relief is shallower overall: a satin's face is nearly smooth)
  float hgt = mix(0.85, mix(lowH, yarnH, onYarn), 1.0 - 0.75 * packed);

  // Colour: warp or weft, wandering yarn to yarn and in streaks along the fibres; thick slubs a shade lighter.
  vec3 top = up > 0.5 ? warpC : weftC, low = up > 0.5 ? weftC : warpC;
  float streak = vnoise(vec2(x * 2.5 + seed * 3.1, s * 0.9));
  top *= 1.0 + vary * ((hy - 0.5) * 0.55 + (streak - 0.5) * 0.5 * fine) + slub * thick * 0.22;
  // (loose fibres soften the yarns' own shading and speckle them, fibre by fibre)
  float soft = relief * (1.0 - 0.45 * fuzz);
  top *= 1.0 + fuzz * 0.25 * fine * (vnoise(p * vec2(7.0, 7.0) + seed) - 0.5);
  // (the yarn's own shading, light: the depth layer shadows and darkens the hollows from the height itself)
  float ao = mix(1.0, (0.7 + 0.3 * h) * (0.75 + 0.25 * lift), soft) * (1.0 - twist * 0.15 * fine * (0.5 - 0.5 * ply));
  // (between yarns: the crossing yarn deep below, unless it is the long float bulging up round a pinched crossing;
  // loose fibres half fill the hollow)
  float below = mix(mix(mix(0.85, 0.5, relief), 0.9, minority), 0.8, fuzz * 0.6);
  vec3 near = mix(low * below, top * ao, onYarn);

  // Far off, the average: warp and weft in the shares the pattern shows them (less the pinched crossings), shaded as
  // the yarns shade on average.
  float pinchWarp = pinched(max(0.0, 1.0 - 2.0 * share)), pinchWeft = pinched(max(0.0, 2.0 * share - 1.0));
  float warpSeen = share * pinchWarp + (1.0 - share) * (1.0 - pinchWeft);
  float weftSeen = (1.0 - share) * pinchWeft + share * (1.0 - pinchWarp);
  // In a twill the diagonal outlives the threads: past the point where single yarns blur, the share of weft is
  // box-filtered across the pixel along the diagonal (exactly, as the difference of its running integral), so the
  // twill lines stay until they too are smaller than a pixel, and then settle to the plain average.
  float twill = step(2.5, pat.x) * step(pat.y, 1.5) * step(pat.w, 1.5);
  float weftBand = (weaveBand(diag + 0.5 * diagW, pat) - weaveBand(diag - 0.5 * diagW, pat)) / diagW;
  // (at a little over half strength: the floats either side round over the crossings and soften the line)
  float weftFar = mix(weftSeen, weftBand * pinchWeft + (1.0 - weftBand) * (1.0 - pinchWarp), twill * 0.55);
  vec3 far = mix(warpC, weftC, weftFar) * (1.0 - 0.24 * relief) * (1.0 - gap * 0.5);
  // Slubs and uneven yarns, blurred to the scale of a few threads, so linen keeps its streaks from afar.
  float streaks = vnoise(vec2(p.x * 0.35, p.y * 0.04)) + vnoise(vec2(p.y * 0.35 + 7.1, p.x * 0.04)) - 1.0;
  far *= 1.0 + (slub * 0.14 + vary * 0.1) * streaks;

  Weave w;
  // (heathered yarns also mottle in patches many threads across, which survive at any distance)
  float mottle = 1.0 + vary * 0.2 * (vnoise(p * 0.11 + 3.3) - 0.5);
  // Heather (wool): fibres dyed apart before spinning show as light and dark flecks a few threads long. They fade out
  // once a fleck is under about two pixels, so they never shimmer. (2 vnoise)
  float fl = vnoise(p * vec2(0.8, 0.3) + 41.0), fl2 = vnoise(p * vec2(1.6, 0.6) + 9.0);
  float fleck = smoothstep(0.64, 0.8, fl) - 0.5 * smoothstep(0.36, 0.2, fl) + 0.5 * (fl2 - 0.5) * detail;
  mottle *= 1.0 + vary * fuzz * 0.45 * fleck * (1.0 - smoothstep(0.3, 0.8, foot));
  w.color = max(mix(far, near, detail) * mottle, 0.0);
  // (far off, the mean height: the depth layer then sees a flat cloth, and the spread goes to the roughness)
  w.h = mix(0.6 - 0.25 * gap, hgt, detail);
  // (off the yarn, the fibres seen are the crossing yarn's)
  vec2 fibre = normalize(mix(across, along * cos(psi) + across * sin(psi) * tw, onYarn));
  vec2 farFibre = share >= 0.5 ? vec2(0.0, 1.0) : vec2(1.0, 0.0);
  w.fibre = normalize(mix(farFibre, fibre, detail) + 1e-4);
  // (off the top yarn the eye sees the crossing yarn, just as lustrous, unless it looks into an open gap)
  w.aniso = min(0.9, lustre * 1.4) * mix(smoothstep(0.0, 0.5, abs(2.0 * share - 1.0)), mix(1.0 - gap, 1.0, onYarn), detail);
  w.spread = (1.0 - detail) * relief * relief * 0.3;
  return w;
}
`;
