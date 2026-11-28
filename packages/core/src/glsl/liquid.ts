// Liquids in a pool (honey, mercury, molten metal): the parts of their look worked out from position alone.
// Needs NOISE3 (vnoise3, hash31, cell3) before it, and LUCENT (lcBubble) for lqBubbles. Written for this project.

/**
 * lqPlanck(float T) → rgb, the light of a black body at T kelvin, by Planck's law sampled at 610, 550 and 465 nm
 * (Planck 1901), scaled so red at 1500 K is 1: deep red under 1000 K, orange at 1500, yellow towards 2000. As
 * planck() in liquid/params.ts. Exact, not a fitted ramp, so a hundred kelvin more is about twice as bright, as in a forge.
 *
 * lqMolten(vec2 p, float t, vec4 P, float heat) → (crust 0..1, temperature in kelvin). P = (plates per unit, crust
 * cover, melt temperature, -). The crust is a mosaic of plates (Worley cells, "A Cellular Texture Basis Function",
 * SIGGRAPH 1996, drifting slowly through a third dimension in time) laid only where a slow noise says the melt is
 * still; between plates the cracks show the melt. Stirring heat (0..1, from liquid/liquid.ts's heat field) melts the
 * crust away and raises the temperature by up to 350 K. A plate's edge, just off its crack, is still hot and glows a
 * dull red. One cell3 and two vnoise3.
 *
 * lqBubbles(vec3 p, vec3 d, float len, float s, float t) → 0..1, tiny bubbles met along the ray from p along d over
 * len (object units): four lcBubble cells, s per unit, rising slowly with time t. Four hash31.
 */
export const LIQUID = /* glsl */ `
vec3 lqPlanck(float T) {
  vec3 l = vec3(0.61, 0.55, 0.465);
  return pow(0.61 / l, vec3(5.0)) * 6.744e6 / (exp(14388.0 / (l * max(T, 500.0))) - 1.0);
}
vec2 lqMolten(vec2 p, float t, vec4 P, float heat) {
  vec3 near, c = cell3(vec3(p * P.x, t * 0.04), near);
  float still = vnoise3(vec3(p * P.x * 0.3, t * 0.02 + 3.0));
  float e = c.y - c.x, cover = smoothstep(0.42, 0.62, still + P.y - 0.5) * (1.0 - smoothstep(0.08, 0.45, heat));
  float melt = P.z * (0.93 + 0.12 * vnoise3(vec3(p * 3.0, t * 0.3))) + 350.0 * heat;
  // (a plate is dark from just off the crack, but cools only gradually towards its middle, so its edges glow dull red)
  return vec2(smoothstep(0.015, 0.05, e) * cover, mix(melt, 760.0 + 160.0 * c.z, smoothstep(0.0, 0.3, e) * cover));
}
float lqBubbles(vec3 p, vec3 d, float len, float s, float t) {
  float b = 0.0;
  for (int i = 0; i < 4; i++) b += lcBubble((p + d * (len * (float(i) + 0.5) * 0.25) - vec3(0.0, t * 0.01, 0.0)) * s, 1.0);
  return b * 0.25;
}
`;
