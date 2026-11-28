// A cosine colour wheel for thin films (oil on metal, crystal faces, fish scales): t runs round the spectrum. In a
// file of its own so that only the entries that use it (organic's scales) download it.

/** iri(float t) → rgb, each channel a cosine a third of a turn apart. */
export const IRIDESCENCE = /* glsl */ `
vec3 iri(float t) {
  return 0.5 + 0.5 * cos(6.2831853 * (t + vec3(0.0, 0.33, 0.67)));
}
`;
