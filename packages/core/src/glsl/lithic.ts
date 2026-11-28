// What the rock, mineral and gem entries' GLSL shares (glsl/mineral.ts, rock.ts, jewel.ts; living/material.ts joins
// each to three's shader): facets and grains that glint in a light, a thin film's colours, a filtered line, and a
// point inside a clear body seen through its surface. Needs LIVING, NOISE3 and the depth layer's DEPTH_PARS first.
// The extra numbers these kinds use, packed by their params beside the living ones: uLvC.z the glint's strength,
// uLvD.z its exponent.
// Where the looks come from:
//  - Glints: a few crystal faces or grains in each patch happen to mirror a light; each a tilted mirror with a sharp
//    lobe about its own normal, added per light so it moves with the light (Blinn, "Models of light reflection for
//    computer synthesized pictures", SIGGRAPH 1977, for the lobe; the grains as single facets, as the ground's are).
//    A gem's glint may carry colour (diamond's fire: white light split by dispersion).
//  - Thin films (a tarnish, an oxide skin, a crack's air gap): interference between the film's two faces, so the
//    colour cycles with the film's optical thickness (Born & Wolf, "Principles of Optics", ch. 7), drawn as the
//    cosine of the path difference per channel.
//  - Inside a clear stone: what lies at depth d below the surface is seen along the refracted ray (Snell's law), so it
//    slides against the surface as the stone turns, as parallax mapping offsets a texture lookup by the view
//    (Kaneko et al., "Detailed shape representation with parallax mapping", ICAT 2001).
// Written for this project from the sources cited; no third-party shader code.

/** lvGn, lvGlint, lvFlash (the glint), lvGlowK, lvClear, lkGlint, lkGrit, lkFilm, lkSheet, lkLine, lkInside. */
export const LITHIC = /* glsl */ `
vec3 lvGn = vec3(0.0, 0.0, 1.0);
vec3 lvGlint = vec3(0.0);
vec3 lvGlowK = vec3(0.0);
// (a body seen into: the colour light takes on through it, and how much of the body is seen through; the harness's
// clear option draws it)
vec4 lvClear = vec4(0.0);
// The glint from one light (L, V view space): added to the specular per light by the harness.
vec3 lvFlash(vec3 L, vec3 V) {
  float e = uLvD.z;
  return lvGlint * pow(max(dot(lvGn, normalize(L + V)), 0.0), e) * (e + 2.0) * 0.02;
}
// A share of the grains (f per unit) glints, each tilted by t off n (object space); faded once finer than a pixel.
float lkGlint(vec3 p, vec3 n, float f, float share, float t, float px) {
  vec4 g = dpCell4(p * f);
  lvGn = normalize(n + t * (fract(g.z * vec3(17.1, 31.7, 47.3)) - 0.5));
  return (1.0 - smoothstep(0.18, 0.32, g.x)) * step(1.0 - share, fract(g.z * 3.3)) * (1.0 - smoothstep(0.3, 0.9, px * f)) * uLvC.z;
}
// Fine grit in two octaves, faded to its mean once finer than the footprint (dpGrit's, one octave fewer).
float lkGrit(vec3 q, float qpx) { return mix(0.5, 0.6 * vnoise3(q) + 0.4 * vnoise3(q * 2.3 + 5.0), 1.0 - smoothstep(0.25, 0.6, qpx)); }
vec3 lkFilm(float x) { return 0.5 + 0.5 * cos(6.2832 * (x + vec3(0.0, 0.33, 0.67))); }
// A flat sheet at every whole number of w, of half-width wd and filter width fw (w's units): 1 on the sheet.
float lkSheet(float w, float wd, float fw) { return smoothstep(0.5 - wd - fw, 0.5 - wd * 0.3, abs(fract(w) - 0.5)) * min(1.0, wd / max(fw, 1e-5)); }
float lkLine(float d, float w, float f) { return (1.0 - smoothstep(w, w + f + 1e-5, abs(d))) * min(1.0, w / max(f * 0.5, 1e-5)); }
// The point at depth d under p, seen along the refracted view (n the surface normal, v toward the eye, eta 1 / n).
vec3 lkInside(vec3 p, vec3 n, vec3 v, float d, float eta) {
  vec3 r = refract(-v, n, eta);
  return p + r * d / max(-dot(r, n), 0.25);
}
`;
