// What the three made-surface entries' GLSL shares (glsl/floor.ts, polymer.ts, technical.ts; living/material.ts joins
// each to three's shader): the marks of use that break a factory-perfect surface, thin lines filtered to the pixel,
// cracks that wander, a coat whose gloss varies, the glint, and the diffraction of a ruled grating.
// Needs LIVING, NOISE3 and the depth layer's DEPTH_PARS first.
// The extra numbers every made kind may use, packed by living/made.ts beside the living ones:
//   uLvA.z scuffs, uLvA.w the glow;  uLvC.z sparkle;  uLvD.z the glint's exponent.
// Where the looks come from:
//  - Scuffs: a shoe's rubber heel or a dragged chair leaves short dark curved strokes where rubber is smeared onto a
//    hard floor, and traffic dulls the finish along paths in broad soft patches (the wear the floor-care trade calls
//    "black heel marks" and "traffic lanes": e.g. ISSA, "Cleaning Times", on resilient floors). A stroke is an arc of a
//    parabola in its own cell, tapered at both ends.
//  - Thin features: a line narrower than a pixel is widened to the pixel and dimmed to keep its average, so it fades to
//    a tone instead of breaking into dashes (the box-filtered line of dpLine, after Heckbert, "Filtering by repeated
//    integration", SIGGRAPH 1986).
//  - Cracks: a shrinkage crack follows the weakest path through the material, so it wanders and branches and stops; it
//    is drawn as an isoline of domain-warped noise (Perlin 1985; Quilez's domain warping), shown only where a second
//    noise lets it run, so the cracks are partial and meandering rather than a net of even polygons.
//  - Creases: a sheet folded and opened again keeps sharp straight creases that run some way and die out, ridge or
//    valley, between flat facets (the crumpled sheets of Ben Amar & Pomeau, "Crumpled paper", Proc. R. Soc. A 1997,
//    and Lobkovsky et al., "Scaling properties of stretching ridges in a crumpled elastic sheet", Science 1995): one
//    crease through each cell's jittered point, turned its own way, V-shaped across and fading along its length.
//  - Diffraction: a ruled or embossed grating of period d sends light of wavelength lambda off at the angle the grating
//    equation gives, d (sin i + sin o) = m lambda (Hecht, "Optics", 5th ed. 2017, sect. 10.2.8); in the plane across
//    the grooves, sin i + sin o is the component of (L + V) across them, so each light shows a band of spectral colour
//    that moves with the view, one per order m, in a narrow lobe along the grooves (Stam, "Diffraction Shaders",
//    SIGGRAPH 1999). A wavelength becomes linear sRGB through the CIE 1931 matching functions in the multi-lobe
//    Gaussian fit of Wyman, Sloan & Shirley, "Simple Analytic Approximations to the CIE XYZ Color Matching Functions"
//    (JCGT 2013), then the standard XYZ-to-sRGB matrix (IEC 61966-2-1).
// Written for this project from the sources cited; no third-party shader code.

/** lvGn, lvGlint, lvFlash (the glint, or a grating's colour), lvGlowK, lvCoat; mdLine, mdArc, mdScuff, mdCrack,
 * mdCrease. */
export const MADE = /* glsl */ `
vec3 lvGn = vec3(0.0, 0.0, 1.0);
float lvGlint = 0.0;
vec3 lvGlowK = vec3(0.0);
vec2 lvCoat = vec2(1.0, 0.0);
// (a grating's period in nm, set in lvColour; the direction across its grooves is lvGn, which the harness turns into
// view space)
float mdPitch = 1200.0;
#ifdef MD_GRATING
float mdG(float l, float m, float a, float b) { float t = (l - m) / (l < m ? a : b); return exp(-0.5 * t * t); }
vec3 mdSpectrum(float l) {
  float x = 1.056 * mdG(l, 599.8, 37.9, 31.0) + 0.362 * mdG(l, 442.0, 16.0, 26.7) - 0.065 * mdG(l, 501.1, 20.4, 26.2);
  float y = 0.821 * mdG(l, 568.8, 46.9, 40.5) + 0.286 * mdG(l, 530.9, 16.3, 31.1);
  float z = 1.217 * mdG(l, 437.0, 11.8, 36.0) + 0.681 * mdG(l, 459.0, 26.0, 13.8);
  return max(mat3(3.2406, -0.9689, 0.0557, -1.5372, 1.8758, -0.2040, -0.4986, 0.0415, 1.0570) * vec3(x, y, z), 0.0);
}
#endif
// The glint (or the grating's colour) from one light, L, V and the normal N view space: added to the specular per
// light (lvFlash, as the harness calls it, passes the normal in scope there).
#define lvFlash(L, V) mdFlash(L, V, geometryNormal)
vec3 mdFlash(vec3 L, vec3 V, vec3 N) {
#ifdef MD_GRATING
  vec3 h = L + V, T = normalize(lvGn - N * dot(lvGn, N) + 1e-5), B = cross(N, T);
  float a = abs(dot(h, T)), b = dot(h, B), w = 0.06 + 0.5 * uLvC.x;
  vec3 c = mdSpectrum(mdPitch * a) + 0.6 * mdSpectrum(mdPitch * a * 0.5) + 0.35 * mdSpectrum(mdPitch * a / 3.0);
  return lvGlint * c * exp(-0.5 * b * b / (w * w)) * 1.4;
#else
  float e = uLvD.z;
  return vec3(lvGlint * pow(max(dot(lvGn, normalize(L + V)), 0.0), e) * (e + 2.0) * 0.02);
#endif
}
// A line at distance d of half width w, filtered to the pixel f (all in one unit): its average kept as it narrows.
float mdLine(float d, float w, float f) { return (1.0 - smoothstep(w, w + f + 1e-5, abs(d))) * min(1.0, w / max(f * 0.5, 1e-5)); }
// The distance from l (a cell's own coordinates) to an arc of a parabola y = c x^2 for |x| < len, and where along
// it (0..1) in t.
float mdArc(vec2 l, float c, float len, out float t) {
  float x = clamp(l.x, -len, len);
  t = x / len * 0.5 + 0.5;
  return length(vec2(l.x - x, l.y - c * x * x));
}
// The marks of use at p (k their cells per unit, f the pixel in those cells): x a dark rubber scuff, y a dulled path.
vec2 mdScuff(vec2 q, float px, float amount) {
  if (amount <= 0.0) return vec2(0.0);
  vec2 o;
  float s = 0.0;
  for (int L = 0; L < uDpOne; L++) {
    float fl = float(L);
    vec4 C = lvCell2(q * (1.6 + 0.9 * fl) + fl * 7.3, o);
    if (fract(C.z * 5.7) > amount * 0.9) continue;
    float t, f = px * (1.6 + 0.9 * fl);
    vec2 l = lvRot(o, 6.2832 * fract(C.z * 3.1)) * 3.0;
    float d = mdArc(l, 0.6 * (fract(C.z * 9.7) - 0.5), 0.4 + 0.5 * fract(C.z * 13.1), t);
    float taper = sin(3.1416 * t);
    s = max(s, mdLine(d, 0.025 + 0.04 * taper, f * 3.0) * taper * (0.4 + 0.6 * fract(C.z * 17.3)));
  }
  float path = smoothstep(0.45, 0.8, vnoise3(vec3(q * 0.35, 3.0)) + 0.3 * vnoise3(vec3(q * 1.4, 5.0))) * amount;
  return vec2(s, path);
}
// A wandering crack in q (f the pixel in q's units): an isoline of warped noise where a second noise lets it run.
float mdCrack(vec2 q, float f, float w) {
  vec2 r = q + 0.8 * vec2(vnoise3(vec3(q * 0.7, 1.0)), vnoise3(vec3(q * 0.7, 4.0)));
  float n = vnoise3(vec3(r, 7.0)) + 0.4 * vnoise3(vec3(r * 2.9, 9.0));
  float run = smoothstep(0.55, 0.75, vnoise3(vec3(q * 0.45, 11.0)));
  float g = 1.3 + 2.0 * f;
  return mdLine((n - 0.7) / g, w, f) * run;
}
// Creases in q (cells per unit 1): the height of the folds, and in line how near the nearest crease lies (0 to 1,
// filtered to the pixel f), for its whitening. Ridges and valleys by each cell's sign.
float mdCrease(vec2 q, float f, float seed, out float line) {
  vec2 b = floor(q);
  float h = 0.0;
  line = 0.0;
  for (int j = 0; j < 9; j++) {
    vec2 g = b + vec2(float(j % 3) - 1.0, float(j / 3) - 1.0);
    float h0 = hash31(vec3(g, seed)), a = 6.2832 * fract(h0 * 7.13);
    vec2 c = g + 0.2 + 0.6 * vec2(fract(h0 * 17.3), fract(h0 * 31.9));
    vec2 o = q - c, d = vec2(cos(a), sin(a));
    float along = dot(o, d), across = dot(o, vec2(-d.y, d.x));
    float fade = 1.0 - smoothstep(0.2, 1.3 + 0.6 * fract(h0 * 5.7), abs(along) + 0.3 * abs(across));
    float sgn = fract(h0 * 3.3) < 0.55 ? 1.0 : -1.0;
    h += sgn * fade * (0.5 - min(abs(across), 0.5)) * (0.5 + fract(h0 * 11.0));
    line = max(line, fade * fade * mdLine(across, 0.006, f) * (0.5 + 0.5 * fract(h0 * 23.0)));
  }
  return h;
}
`;
