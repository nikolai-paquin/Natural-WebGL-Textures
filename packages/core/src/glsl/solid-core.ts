// The part of the hard solids' shading that the living surfaces (glsl/organic.ts) use too: the Solid struct and bump
// mapping from a height with no UVs or tangents. Shared by two families, so it is in the base entry.
// Written for this project from the paper cited below; no third-party shader code.

/** struct Solid, and solidBump(N, viewPos, h): a normal tilted by a height's screen-space slope. */
export const SOLID = /* glsl */ `
struct Solid { vec3 color; float rough; float metal; float height; vec3 grad; vec3 dir; float aniso; };
Solid solidInit(vec3 c, float rough) { Solid s; s.color = c; s.rough = rough; s.metal = 0.0; s.height = 0.0; s.grad = vec3(0.0); s.dir = vec3(1.0, 0.0, 0.0); s.aniso = 0.0; return s; }
// Bump mapping without UVs or tangents: Mikkelsen, "Bump Mapping Unparametrized Surfaces on the GPU" (JGT 2010).
// The height's change across the pixel, against the position's, gives the surface gradient to take off the normal.
vec3 solidBump(vec3 N, vec3 pos, float h) {
  vec3 dpx = dFdx(pos), dpy = dFdy(pos);
  vec3 r1 = cross(dpy, N), r2 = cross(N, dpx);
  float det = dot(dpx, r1);
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(abs(det) * N - g);
}
// A line every whole number of v, of width w (in v's units), widened by the pixel and dimmed to keep its average:
// a thin line seen from afar becomes a faint tone instead of breaking into dashes.
float solidLine(float v, float w) {
  float fw = fwidth(v), d = abs(fract(v + 0.5) - 0.5);
  return (1.0 - smoothstep(0.0, w + fw, d)) * w / (w + fw);
}
`;
