// More liquids in the pool (water, milk, oil on water, chocolate, ink in water, lava), worked out from position in the
// pool's own coordinates (x, z across the disc, y up; the dish's floor the paraboloid y = -D (1 - r^2)) and its clock.
// Needs NOISE3 and SOLID before it. Uniforms, packed by liquid/fluid.ts:
//   uFlA (features per unit, ripples, the kind's two fields)   uFlB (absorption colour rgb, its distance)
//   uFlC (ior, pool depth, glow strength, roughness)          uFlT time in seconds (held at 0 under reduced motion)
//   colours uFlK0 the body (surface.color), uFlK1 the floor or the water below, uFlK2 the ink.
// One define names the kind: FL_WATER, FL_MILK, FL_OIL, FL_CHOC, FL_INK, FL_LAVA.
//
//  - Ripples: small capillary and gravity waves, a sum of four sines in different directions travelling at their own
//    speeds (deep-water dispersion, omega^2 = g k: Tessendorf, "Simulating Ocean Water", SIGGRAPH course notes 2001,
//    as a handful of waves rather than an FFT), tilting the normal on top of the pool's own stirred surface.
//  - Caustics on the floor: a curved surface focuses light; where the surface is concave the light below gathers, and
//    the brightness on the floor goes as the inverse of how much the refracted beam spreads, 1 / det(I + d H) for a
//    surface of Hessian H at depth d (the Jacobian of the refraction map: Watt, "Light-water interaction using
//    backward beam tracing", SIGGRAPH 1990; Stam, "Random caustics", 1996), from the same four waves.
//  - The floor is followed down the refracted view, as honey's is (liquid/material.ts), and seen through the water
//    by Beer-Lambert's law both ways.
//  - Ink in water: a few steps of a ray march down the refracted view through a plume's density (capped at four), the
//    light absorbed by the ink's colour and some scattered back; the plume is a column that widens as it sinks, its
//    edges broken into curling tendrils by noise looked up through a warp that turns with depth and time (domain
//    warping: Quilez, "Domain warping", 2002; the slow curl after vortex rings, Lim & Nickels, "Vortex rings", 1995).
//  - Oil on water: a film of oil whose thickness wanders in swirls drifting slowly; its colour is thin-film
//    interference (glsl/film.ts), reflected in the room's light and as a lobe per lamp; where it is thick it is plain
//    silvery brown, where there is none plain dark water.
//  - Milk: an opaque, many-times scattering body (light wrapped past the shadow line), bluish at the thin rim where the
//    dish shows through (fat globules scatter the blue most: Frisvad, Christensen & Jensen, "Computing the scattering
//    properties of participating media using Lorenz-Mie theory", SIGGRAPH 2007, on milk).
//  - Chocolate: an opaque body with a tempered gloss and soft folds laid in as it was poured.
//  - Lava: a cooling crust of plates (Worley cells drifting slowly) wrinkled into ropes where it was dragged
//    (pahoehoe), dark and rough; between them the cracks still molten, glowing by Planck's law at its temperature
//    (lqPlanck, glsl/liquid.ts); the plates' edges, just off the crack, still a dull red. The crust's relief tilts the
//    normal by its screen-space slope (SOLID's solidBump: one evaluation, no loop).
// Written for this project from the sources cited; no third-party shader code.

/** vec3 flWaves(vec2 x, float t): (height, d/dx, d/dz) of the ripples; float flCaustic(vec2 x, float t, float depth);
 * float flInk(vec3 p, float t); vec2 flLava(vec2 x, float t): (crust height 0..1, glow 0..1). */
export const FLUID = /* glsl */ `
// (the six waves: direction, wavenumber per unit, amplitude falling as the square of the wavenumber, so the long
// waves carry the slope and each adds about as much curvature; omega from deep-water dispersion. Each wave's front is
// bent by a slow noise of its own, so their crossings do not lie on a lattice)
vec4 flW(int i) {
  return i == 0 ? vec4(0.94, 0.34, 7.0, 0.006) : i == 1 ? vec4(-0.53, 0.85, 11.3, 0.0025) : i == 2 ? vec4(0.2, -0.98, 17.9, 0.001)
    : i == 3 ? vec4(-0.77, -0.64, 26.1, 0.0005) : i == 4 ? vec4(0.62, 0.78, 38.7, 0.00022) : vec4(-0.96, 0.27, 53.0, 0.00012);
}
vec3 flWaves(vec2 x, float t) {
  vec3 h = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    vec4 w = flW(i);
    float k = w.z * uFlA.x * 0.25, a = w.w * uFlA.y / max(uFlA.x * 0.25, 0.2), ph = k * dot(w.xy, x) - sqrt(9.8 * k) * t + float(i) * 1.7 + 0.9 * vnoise3(vec3(mat2(0.8, 0.6, -0.6, 0.8) * x * uFlA.x * (0.35 + 0.1 * float(i)), t * 0.05 + float(i) * 3.1));
    h += a * vec3(sin(ph), k * w.x * cos(ph), k * w.y * cos(ph));
  }
  return h;
}
float flCaustic(vec2 x, float t, float d) {
  // (the Hessian's trace and determinant of the waves at x: the light's spread at depth d is det(I + d H))
  float hxx = 0.0, hzz = 0.0, hxz = 0.0;
  for (int i = 0; i < 6; i++) {
    vec4 w = flW(i);
    float k = w.z * uFlA.x * 0.25, a = w.w * uFlA.y / max(uFlA.x * 0.25, 0.2), ph = k * dot(w.xy, x) - sqrt(9.8 * k) * t + float(i) * 1.7 + 0.9 * vnoise3(vec3(mat2(0.8, 0.6, -0.6, 0.8) * x * uFlA.x * (0.35 + 0.1 * float(i)), t * 0.05 + float(i) * 3.1));
    float s = -a * k * k * sin(ph);
    hxx += s * w.x * w.x; hzz += s * w.y * w.y; hxz += s * w.x * w.y;
  }
  float g = 6.0 * d;
  float det = (1.0 + g * hxx) * (1.0 + g * hzz) - g * g * hxz * hxz;
  return clamp(1.0 / max(abs(det), 0.15), 0.0, 4.0);
}
float flInk(vec3 p, float t) {
  // (two plumes; each a column widening as it sinks, curling as it turns with depth and time)
  float dsum = 0.0;
  for (int j = 0; j < 3; j++) {
    vec2 c = j == 0 ? vec2(-0.25, 0.12) : j == 1 ? vec2(0.32, -0.2) : vec2(0.05, -0.45);
    float depth = max(-p.y, 0.0), fj = float(j);
    float a = depth * 9.0 + t * 0.12 + fj * 2.0;
    vec2 r = mat2(cos(a), sin(a), -sin(a), cos(a)) * (p.xz - c);
    vec3 q = vec3(r.x, p.y * 1.6 - t * 0.012, r.y) * uFlA.x;
    float wn = vnoise3(q * 0.9 + fj * 5.0);
    vec3 w = q + 0.55 * vec3(wn, vnoise3(q * 0.9 + 11.0), 1.0 - wn);
    float n = vnoise3(w * 3.4 + vec3(0.0, t * 0.05, 0.0)) * 0.65 + 0.35 * vnoise3(w * 8.0 + 5.0);
    float rad = length(r) - (0.1 + 2.4 * depth) * uFlA.z * (0.7 + 0.6 * fract(fj * 0.37 + 0.2));
    float env = smoothstep(0.15, -0.1, rad) * smoothstep(0.0, 0.03, depth + 0.02);
    dsum += env * (smoothstep(0.5, 0.75, n) * 1.4 + 0.05);
  }
  return dsum;
}
vec2 flLava(vec2 x, float t) {
  vec3 near, c = cell3(vec3(x * uFlA.x, t * 0.01), near);
  float e = c.y - c.x, crust = uFlA.z;
  // (ropes: the plate's surface dragged into folds across its slow drift, bent by noise)
  float ang = c.z * 6.2832;
  vec2 dir = vec2(cos(ang), sin(ang));
  float rope = 0.5 + 0.5 * sin(dot(x, dir) * uFlA.x * 14.0 + 3.0 * vnoise3(vec3(x * uFlA.x * 2.0, c.z * 9.0)));
  float open = 1.0 - smoothstep(0.03, 0.09 + 0.1 * (1.0 - crust), e);
  float h = (1.0 - open) * (0.55 + 0.25 * rope * crust + 0.2 * vnoise3(vec3(x * uFlA.x * 9.0, 1.0)));
  float glow = max(open * (0.75 + 0.25 * vnoise3(vec3(x * uFlA.x * 3.0, t * 0.1))), 0.3 * (1.0 - smoothstep(0.08, 0.3, e)));
  return vec2(h, glow);
}
`;
