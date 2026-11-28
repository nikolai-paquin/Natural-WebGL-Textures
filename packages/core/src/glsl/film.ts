// Thin-film interference, shared by everything that colours by it: a gem's nacre and pearl (glsl/gem.ts), a dichroic
// coat and a soap bubble on glass (lucent/material.ts), an oil slick on water (liquid/fluid.ts). Light reflected
// from the top and the bottom of a film of optical thickness n d differs in phase by 2 pi (2 n d cos(theta_t)) /
// lambda, and the two add or cancel by that phase (Born & Wolf, "Principles of Optics", ch. 7, the Airy sum's first
// two terms). Sampled at three wavelengths, 630, 532 and 465 nm. Each user scales the result its own way: squared for a
// stack of layers (narrower, more saturated peaks), times the interfaces' own reflectance for a single film.
// Written for this project from the source cited; no third-party shader code.

/** vec3 filmPhase(nd, cosi, n2): 0.5 - 0.5 cos(phase) at 630, 532 and 465 nm; nd the optical thickness in nm, cosi
 * the cosine of incidence, n2 the film's index squared (for the refracted angle's cosine). 0 where the reflections
 * cancel, 1 where they add. */
export const FILM = /* glsl */ `
vec3 filmPhase(float nd, float cosi, float n2) {
  float ct = sqrt(1.0 - (1.0 - cosi * cosi) / n2);
  return 0.5 - 0.5 * cos(12.566 * nd * ct / vec3(630.0, 532.0, 465.0));
}
`;
