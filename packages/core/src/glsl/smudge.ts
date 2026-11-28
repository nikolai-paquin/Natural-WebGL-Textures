// Fingerprints and wiped smears on a polished metal, shared by the plain metals (glsl/forge.ts) and the made metals
// (glsl/metalwork.ts). Skin leaves a film of sebum and sweat a fraction of a micrometre thick, laid down along the
// friction ridges of the finger (ridges about 0.45 mm apart, in loops and whorls round a core: Galton, "Finger
// Prints", 1892; the ridge spacing from Cummins & Midlo, "Finger Prints, Palms and Soles", 1943). The film is broken
// into droplets that scatter light, so on a mirror a print shows as a milky haze that blurs the reflection, plainest
// where the metal mirrors something dark, and leaves the colour nearly as it was. Wiping smears the film into broad
// streaks along the stroke. Drawn here as a haze amount, 0 clean to 1 a full film, which the shading turns into
// roughness (the scattering) and a slight loss of brightness; ridges finer than the pixel fade to their mean cover.
// Needs NOISE3. Written for this project from the sources cited; no third-party shader code.

/** float smudgeAt(vec3 p, float px, float n): the haze at p (about two prints per unit at n = 1, so a print is some
 * 2 cm on a 20 cm specimen), px the pixel's footprint. */
export const SMUDGE = /* glsl */ `
float smudgeAt(vec3 p, float px, float n) {
  float k = 2.2 * n;
  vec3 q = p * k, b = floor(q - 0.5);
  float s = 0.0, keep = 1.0 - smoothstep(0.3, 0.8, px * 190.0);
  for (int i = 0; i < 8; i++) {
    vec3 c = b + vec3(float(i & 1), float((i >> 1) & 1), float(i >> 2));
    float h = hash31(c + 3.7);
    // (about half the places carry a print; each its own size, squash, pressure and turn)
    if (h > 0.55) continue;
    vec3 o = c + 0.2 + 0.6 * vec3(hash31(c + 1.1), hash31(c + 2.3), hash31(c + 5.9)), d = (q - o) / k;
    vec3 ax = normalize(vec3(hash31(c + 7.1), hash31(c + 8.3), hash31(c + 9.7)) - 0.5);
    d -= 0.35 * ax * dot(ax, d);
    float R = 0.075 + 0.04 * hash31(c + 4.4), r = length(d);
    if (r > 1.25 * R) continue;
    float env = 1.0 - smoothstep(0.55, 1.0, r / R + 0.35 * (vnoise3(p * 45.0 + h * 50.0) - 0.5));
    if (env <= 0.0) continue;
    // (the ridges: loops round a core set off the print's middle, wandering a little)
    float ph = length(d + ax * 0.3 * R) * 190.0 + 1.6 * vnoise3(p * 30.0 + 3.0);
    float ridge = mix(0.55, smoothstep(0.35, 0.75, 0.5 + 0.5 * cos(6.2832 * ph)), keep);
    s = max(s, env * (0.45 + 0.55 * h / 0.55) * ridge);
  }
  // (wiped smears: broad soft streaks along a stroke that turns slowly over the surface)
  float a = 6.2832 * vnoise3(p * 0.9 + 21.0);
  vec3 t = vec3(cos(a), sin(a), 0.4);
  float along = dot(p, t), across = dot(p, vec3(-t.y, t.x, -0.3 * t.z));
  float smear = smoothstep(0.62, 0.85, vnoise3(vec3(along * 3.0, across * 40.0, 9.0 + p.z * 3.0))) * smoothstep(0.45, 0.75, vnoise3(p * 2.0 + 33.0));
  return max(s, 0.6 * smear);
}
`;
