// What the ground entries' GLSL shares (glsl/terrain.ts, litter.ts, frozen.ts; living/material.ts joins each to
// three's shader): grains that glint in a light, a surface darkened by water, standing water over the ground's
// hollows, and a few helpers. Needs LIVING, NOISE3 and the depth layer's DEPTH_PARS first.
// The extra numbers every ground kind may use, packed by terrain/params.ts beside the living ones:
//   uLvA.z the water level (0 none), uLvA.w rain;  uLvC.z sparkle, uLvC.w damp;  uLvD.z the glint's exponent,
//   uLvD.w caustics.
// Where the looks come from:
//  - Sparkle: a few grains in each patch whose facet happens to mirror a light; each a tilted mirror with a sharp lobe
//    about its own normal, added per light so it moves with the light (as the snow coating's: Warren, "Optical
//    properties of snow", Rev. Geophys. 1982, on single grains as specular facets).
//  - Wet: a film of water over a rough, absorbing ground returns less light, since light reflected back down at the
//    film's top (total internal reflection past the critical angle) meets the ground again and is absorbed again
//    (Lekner & Dorf, "Why some things are darker when wet", Applied Optics 27, 1988): the albedo a becomes
//    a (1 - x) / (1 - x a), x the share turned back, so a dark ground darkens most and the colour saturates. The film
//    is also smooth: the roughness falls toward the water's (Jensen, Legakis & Dorsey, "Rendering of Wet Materials",
//    Eurographics Rendering Workshop 1999: a wet surface as a thin glossy layer over the darkened ground).
//  - Standing water: level where the ground lies below it (so the relief the layer draws is the flat water, not the
//    stones under it); under it the ground is wet, and dimmed and tinted by the depth of water above it, after
//    Beer-Lambert's law; a damp band above the shore where water has wicked up into the ground.
//  - Rain: drops landing on standing water raise rings that spread and fade (each drop its own age, so its own
//    radius); on the wet ground round it, beaded drops.
//  - Caustics: light focused by the water's ripples into a bright net on the floor below, drawn as the thin walls of
//    warped cells (the net's look, not a simulation of it).
// Written for this project from the sources cited; no third-party shader code.

/** lvGn, lvGlint, lvFlash (the glint), grGlint (a grain's facet), grWet (Lekner & Dorf), gsq. */
export const GROUND = /* glsl */ `
vec3 lvGn = vec3(0.0, 0.0, 1.0);
float lvGlint = 0.0;
// The glint from one light (L, V view space): added to the specular per light by the harness.
vec3 lvFlash(vec3 L, vec3 V) {
  float e = uLvD.z;
  return vec3(lvGlint * pow(max(dot(lvGn, normalize(L + V)), 0.0), e) * (e + 2.0) * 0.02);
}
// A few grains in each patch glint: f grains per unit, share their share, n the surface normal (object space).
void grGlint(vec3 p, vec3 n, float f, float share, float px) {
  vec4 g = dpCell4(p * f);
  lvGn = normalize(n + 1.3 * (fract(g.z * vec3(17.1, 31.7, 47.3)) - 0.5));
  lvGlint = (1.0 - smoothstep(0.16, 0.3, g.x)) * step(1.0 - share, fract(g.z * 3.3)) * (1.0 - smoothstep(0.25, 0.8, px * f)) * uLvC.z;
}
// The colour of a ground wet through, w 0 dry to 1 soaked (Lekner & Dorf 1988: x, the share turned back down, 0.6).
vec3 grWet(vec3 a, float w) { float x = 0.6 * w; return a * (1.0 - x) / (1.0 - x * a); }
float gsq(float x) { return x * x; }
`;

/** The water over the ground (needs the kind's Lv first, and GROUND): grFlood (in lvAt), grWater (in lvColour). */
export const GROUND_WATER = /* glsl */ `
// Water stands where the ground's large relief lies under the level: the surface is the water's, flat, with rain's
// rings in its fine relief; c.c keeps the ground's own level for the colour.
// (beaded rain drops on the wet ground, 0 to 1: a small dome in some cells)
float grBead(vec3 p, float px) {
  vec2 o;
  vec4 b = lvCell2(lvPlane(p) * 26.0 + 9.1, o);
  return smoothstep(0.24, 0.0, length(o)) * step(0.55, fract(b.z * 5.3)) * uLvA.w * (1.0 - smoothstep(0.2, 0.6, px * 26.0));
}
void grFlood(inout Lv c, vec3 p, float px) {
  c.c = c.h.x;
  float L = uLvA.z;
  if (L <= 0.0 && uLvA.w <= 0.0) return;
  float k = 4.0, qpx = px * k;
  if (c.h.x < L) {
    float ring = 0.0;
    if (uLvA.w > 0.0) {
      vec2 o;
      vec4 r = lvCell2(lvPlane(p) * k + 3.7, o);
      // (each drop its own age: its ring's radius grows and its height falls as it ages)
      float age = fract(r.z * 7.31), R = 0.1 + 0.75 * age, d = length(o);
      ring = sin(40.0 * (d - R)) * exp(-gsq((d - R) * 9.0)) * (1.0 - age) * (1.0 - smoothstep(0.15, 0.5, qpx * 6.0));
      ring *= uLvA.w * step(0.25, fract(r.z * 3.7));
    }
    c.h = vec2(L, 0.5 + 0.45 * ring);
  } else if (uLvA.w > 0.0) c.h.y += 0.5 * grBead(p, px);
}
`;

/** The water's colour (in the colour chunk, after SOLID): grWater. */
export const GROUND_SHADE = /* glsl */ `
// The ground's colour as wet as it is, under the water as deep as it is: dimmed and tinted by Beer-Lambert's law,
// bright with caustics; damp above the shore; the film's roughness.
void grWater(inout Solid s, Lv c, vec3 p, float px, float damp) {
  float L = uLvA.z, depth = L - c.c, under = step(0.0, depth) * step(1e-4, L);
  float shore = L > 0.0 ? smoothstep(0.12, 0.0, -depth) : 0.0;
  float wet = max(max(damp, shore), under);
  s.color = grWet(s.color, wet);
  if (under > 0.0) {
    vec3 tint = uLvK3;
    // (Beer-Lambert: the tint is what the water lets through over the relief's full depth)
    float dd = saturate(depth * 1.5);
    s.color *= pow(max(tint, vec3(0.02)), vec3(0.6 * dd));
    // (caustics: bright curved threads where two ridged noises cross their crests, thin and uneven, faded where the
    // water is deepest)
    if (uLvD.w > 0.0) {
      vec3 cq = p * 6.0 + 0.6 * vec3(vnoise3(p * 2.0), vnoise3(p * 2.0 + 7.0), 0.0);
      float n1 = 1.0 - abs(2.0 * vnoise3(cq) - 1.0), n2 = 1.0 - abs(2.0 * vnoise3(cq * 1.7 + 3.0) - 1.0);
      float net = pow(n1, 10.0) + 0.7 * pow(n2, 10.0);
      s.color += uLvD.w * 0.3 * net * tint * (1.0 - 0.5 * dd) * (1.0 - smoothstep(0.2, 0.6, px * 12.0));
    }
    s.rough = 0.03;
  } else s.rough = mix(s.rough, uLvA.w > 0.0 ? mix(0.3, 0.06, grBead(p, px)) : 0.3, wet);
}
`;
