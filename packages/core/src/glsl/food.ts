// What the three food entries' GLSL shares (glsl/bakery.ts, confection.ts, pantry.ts; living/material.ts joins each to
// three's shader): browning that follows the relief, a dusting of flour or sugar, and bubbles held in a clear body.
// Needs LIVING, GROUND (the glint), NOISE3 and the depth layer's DEPTH_PARS first.
// The extra numbers every food kind may use, packed by living/food.ts beside the living ones:
//   uLvA.z browning (bakery) or the glow (confection), uLvA.w the dusting;  uLvC.z sparkle;  uLvD.z the glint's
//   exponent. uLvK3 is the dusting's colour, or the glow's (confection).
// Where the looks come from:
//  - Browning: the Maillard reaction and caramelisation colour a crust once its surface has dried and passed about
//    140 C, so the parts that dry and heat first, the ridges, edges, blister tops and the ear of a cut, brown first
//    and most, and the hollows and a cut opened late in the oven stay pale (Purlis, "Browning development in bakery
//    products: a review", J. Food Eng. 2010; Cauvain, "Technology of Breadmaking", 3rd ed. 2015, ch. on baking;
//    McGee, "On Food and Cooking", 2004, ch. 10). The colour runs from the raw dough through gold and brown toward
//    char, as a ramp of three colours.
//  - Dusting: flour or icing sugar shaken over settles in patches, deepest in the hollows and thinnest on the high
//    points where it slides off; its edge speckled.
//  - Bubbles: gas held in a clear sugar glass or a gel, seen at differing depths along the refracted view, so they
//    part and shift as the view moves (as glsl/frozen.ts's glacier ice); a bright rim where light is turned back at
//    the bubble's wall past the critical angle, a darker middle.
// Written for this project from the sources cited; no third-party shader code.

/** fdBake (the browning ramp), fdDust (a dusting's cover), fdBubbles (bubbles at depth). */
export const FOOD = /* glsl */ `
vec3 lvGlowK = vec3(0.0);
// The browning ramp: b 0 the raw dough (uLvK0), 0.5 golden (uLvK1), 1 deep brown (uLvK2), past 1.2 toward char.
vec3 fdBake(float b) {
  b = max(b, 0.0);
  vec3 c = mix(uLvK0, uLvK1, smoothstep(0.0, 0.55, b));
  c = mix(c, uLvK2, smoothstep(0.45, 1.05, b));
  return mix(c, uLvK2 * 0.3, smoothstep(1.05, 1.5, b));
}
// How much of a dusting lies here, 0 to 1: patches, deeper in the hollows, thin on the high points (h the large
// relief, 0 to 1), speckled at the edge.
float fdDust(vec3 p, float h, float crevice, float px) {
  float pa = 0.7 * vnoise3(p * 2.3 + 4.0) + 0.3 * vnoise3(p * 7.0);
  float sp = mix(0.5, vnoise3(p * 140.0), 1.0 - smoothstep(0.2, 0.6, px * 140.0));
  return uLvA.w * smoothstep(0.5, 0.8, pa + 0.4 * crevice - 0.4 * (h - 0.5) + 0.3 * (sp - 0.5));
}
// Bubbles in a clear body at f per unit, seen along the refracted view rv: x the bright rim, y inside; amount 0 to 1.
vec2 fdBubbles(vec3 p, vec3 rv, float f, float amount, float px) {
  float dz = vnoise3(p * f * 0.23);
  vec4 B = dpCell4((p + rv * (0.015 + 0.06 * dz)) * f);
  float r = 0.07 + 0.22 * lsq(fract(B.z * 7.3));
  float keep = step(1.0 - 0.7 * amount, fract(B.z * 3.1)) * (1.0 - smoothstep(0.3, 0.8, px * f / r));
  float d = B.x / r, e = px * f / r + 0.08;
  float inside = 1.0 - smoothstep(1.0 - e, 1.0 + e, d);
  return vec2(inside * smoothstep(0.35, 0.95, d), inside) * keep;
}
`;
