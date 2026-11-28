// A mark (a word or a logo) as relief in the shared depth layer (glsl/depth.ts): its signed distance field
// (mark/field.ts), read from a texture, shaped by a bevel profile into height and added to the structure's relief,
// so the march's parallax, the self-shadow toward the key light, the normal, the cavity and the rubbed edges all see
// it as they see the stone or the leather round it. Not baked into the layer's map: that map is 128 texels across on
// a solid, far too coarse for a letter's edge; the distance field is a texture of its own, a tap where the march reads
// the map. Joined in by mark/apply.ts, which patches these lines into the depth layer's fragment stage only (MARK_PARS
// before dpRelief; the calls into dpRelief, dpReliefB, depthBegin, depthNormal, depthShadow and depthWear).
// The profiles are first principles: each is the height across the edge as a function of the distance s from it
// (negative inside), over the bevel's width b. The cavity and the edge are the profile's curvature across the edge
// (a second difference): concave where the wall meets the floor or the ground (dust and shade), convex at a lip or a
// shoulder (rubbed bright). Written for this project; no third-party shader code.
//
// Cost per pixel: one tap per step of the march and of the self-shadow (where the map is tapped), one at the marched
// point, and near the mark's edges 16 fetches for its slope (dpMarkG). A stitched outline (MK_MODE 5) taps its stitch
// texture beside the field at each of those (two taps a step), and near the line 8 for its slope instead of the 16; an
// etch (MK_MODE 6) costs what a deboss does. The modes are compiled apart, so the other modes pay nothing for them.

/** Uniforms and functions; after DEPTH_PARS's helpers, before dpRelief. Needs `#define MK_MODE n` (0 emboss, 1 deboss,
 * 2 carve, 3 cast, 4 foil, 5 stitch, 6 etch). */
export const MARK_PARS = /* glsl */ `
uniform highp sampler2D uMkT;
uniform vec4 uMkA;   // the mark's middle in object space (x, y), its texture's span: one over its width, its height
uniform vec4 uMkO;   // the mark's middle in the UVs (x, y), for a family that reads its height in UVs; the foil's roughness, a stitch's length in texels
uniform vec4 uMkB;   // depth, bevel width (both in height-space units), foil (0 or 1), units per texel
uniform vec3 uMkC;   // the foil's colour, or the thread's
#if MK_MODE == 5
uniform highp sampler2D uMkS;   // the stitches: distance to the nearest (texels), position along it (mark/stitch.ts)
#endif
// (set by depthBegin: the footprint, how squarely the mesh's face looks toward +z (the mark is on that face), and at the
// marched point the distance, the height and the depth below the face as a share of the whole)
// (dpMkFar: the pixel is beyond the mark's reach, where its height is 0 along every ray the march or the shadow
// takes from it: no taps)
bool dpMkFar = false;
float dpMkOn = 1.0, dpMkPx = 0.0, dpMkW = 0.0, dpMkS = 1e3, dpMkR = 0.0, dpMkS0 = 1e3, dpMkR0 = 0.0, dpMkDeep = 0.0;
// (a stitch: the thread's cover and the position along its stitch, at the last point evaluated and at the marched one)
vec2 dpMkT = vec2(0.0), dpMkT0 = vec2(0.0);
// The mark's texture coordinates at a point in height space: the object's x and y (a solid is marked on its face
// toward +z, as a slab's front), or the UVs (a sheet, a cloth, which are marked in their own plane).
vec2 dpMkQ(vec3 p) {
#ifdef DP_BAKE3
  return (p.xy - uMkA.xy) * uMkA.zw + 0.5;
#else
  return (p.xy - uMkO.xy) * uMkA.zw + 0.5;
#endif
}
// (the signed distance from the mark's edge, in height-space units, negative inside)
float dpMkDist(vec2 q) { return textureLod(uMkT, q, 0.0).r * uMkB.w; }
// The profile across the edge, 0 on the ground, 1 at full height (raised modes) or -1 at full depth (sunk ones).
float dpMkProf(float s, float b) {
#if MK_MODE == 0
  // emboss: pushed up from behind, a soft roll that starts a little outside the edge
  float t = clamp((0.5 * b - s) / (1.5 * b), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
#elif MK_MODE == 1
  // deboss: pressed in by a die, a softened lip, a wall and a flat floor
  float t = clamp((0.2 * b - s) / (1.2 * b), 0.0, 1.0);
  return -t * t * (3.0 - 2.0 * t);
#elif MK_MODE == 2
  // carve: a V-cut, as letters cut in stone; straight walls meeting along the middle of the stroke, its full depth
  // where the stroke is at least twice the bevel wide
  return -clamp(-s / b, 0.0, 1.0);
#elif MK_MODE == 3
  // cast: raised with steep walls and a rounded shoulder, as letters cast in bronze
  float t = clamp((0.15 * b - s) / b, 0.0, 1.0);
  return 1.0 - (1.0 - t) * (1.0 - t);
#elif MK_MODE == 4
  // foil: a metal leaf pressed a little into the sheet by a heated die, crisp and shallow
  float t = clamp((0.15 * b - s) / (0.6 * b), 0.0, 1.0);
  return -0.35 * t * t * (3.0 - 2.0 * t);
#elif MK_MODE == 5
  // stitch: the line the thread runs along, pulled a little into the surface by the thread's tension (the thread
  // itself is dpMkStitch, below)
  float t = 1.0 - clamp(abs(s) / (1.5 * b), 0.0, 1.0);
  return -0.25 * t * t * (3.0 - 2.0 * t);
#else
  // etch: acid or sand takes off a shallow skin of the surface, its edge soft by the width of the resist's blur
  float t = clamp((0.3 * b - s) / (0.8 * b), 0.0, 1.0);
  return -0.12 * t * t * (3.0 - 2.0 * t);
#endif
}
// (the bevel never narrower than a pixel and a half, so a far-off mark's edge is not aliased)
float dpMkBevel() { return max(uMkB.y, 1.5 * dpMkPx); }
// How much of the surface's own relief is left where the mark is pressed in: a die (deboss, foil) presses the grain
// or the tooth flat in the mark, as a hot stamp does leather; a carving, a casting or an emboss leaves it. Set with
// each height below, for dpRelief and dpReliefB to scale the structure's relief by.
float dpMkF = 1.0;
float dpMkPress(float prof) {
#if MK_MODE == 1
  return 1.0 - 0.75 * clamp(-prof, 0.0, 1.0);
#elif MK_MODE == 4
  return 1.0 - 0.75 * clamp(-prof / 0.35, 0.0, 1.0);
#elif MK_MODE == 5
  return 1.0 - 0.5 * clamp(-prof / 0.25, 0.0, 1.0);
#elif MK_MODE == 6
  // (an etch takes off the polish, not the grain: the surface's own relief mostly stays)
  return 1.0 - 0.3 * clamp(-prof / 0.12, 0.0, 1.0);
#else
  return 1.0;
#endif
}
#if MK_MODE == 5
// The thread of a stitched outline at texture point q: a round thread (a half circle across it, b wide) laid over
// the line, its ends drawn down into the needle holes, read from the stitch texture; remembered in dpMkT (its cover,
// the position along it). In the profile's units (1 the mark's full depth); added to the line's groove.
float dpMkStitch(vec2 q, float b) {
  vec2 st = textureLod(uMkS, q, 0.0).rg;
  float r = 0.5 * b, d = st.x * uMkB.w, a = clamp(1.0 - (d * d) / (r * r), 0.0, 1.0);
  // (the thread dips toward each end, where it goes into its hole)
  float end = smoothstep(0.0, 0.18, st.y) * smoothstep(1.0, 0.82, st.y);
  dpMkT = vec2(smoothstep(r, 0.7 * r, d), st.y);
  return 0.55 * sqrt(a) * (0.55 + 0.45 * end);
}
#endif
// The mark's height at a point evaluated in full (the marched point), remembered; its height off (dpMkOn 0) while
// the normal takes the rest of the relief's differences, as the mark's own slope is added exactly (dpMarkG).
float dpMarkH(vec3 p) {
  if (dpMkFar) { dpMkS = 1e3; dpMkF = 1.0; return dpMkR = 0.0; }
  dpMkS = dpMkDist(dpMkQ(p));
  float pr = dpMkW * dpMkProf(dpMkS, dpMkBevel());
  dpMkF = dpMkPress(pr);
#if MK_MODE == 5
  pr += dpMkW * dpMkStitch(dpMkQ(p), dpMkBevel());
#endif
  return dpMkR = uMkB.x * pr * dpMkOn;
}
// The mark's height for the march and the self-shadow, one tap.
float dpMarkB(vec3 p) {
  if (dpMkFar) { dpMkF = 1.0; return 0.0; }
  float pr = dpMkW * dpMkProf(dpMkDist(dpMkQ(p)), dpMkBevel());
  dpMkF = dpMkPress(pr);
#if MK_MODE == 5
  pr += dpMkW * dpMkStitch(dpMkQ(p), dpMkBevel());
#endif
  return uMkB.x * pr;
}
// The field as a uniform cubic B-spline at q, in texels: its value (x) and its slope along the texture's axes (y, z),
// from the 4 by 4 texels round q. The texture's own bilinear filtering is enough for the height (the march, the
// shadow), but its slope jumps from texel to texel, and a normal taken from it shows the texel grid as facets on a
// bevel seen close; the B-spline's slope is continuous. (Weights and their derivatives: the uniform cubic B-spline,
// as in Sigg & Hadwiger, "Fast Third-Order Texture Filtering", GPU Gems 2, 2005, ch. 20; here fetched directly.)
vec3 dpMkCubic(vec2 q) {
  ivec2 n = textureSize(uMkT, 0);
  vec2 x = q * vec2(n) - 0.5, f = floor(x), a = x - f, b = 1.0 - a;
  vec4 wx = vec4(b.x * b.x * b.x, 3.0 * a.x * a.x * a.x - 6.0 * a.x * a.x + 4.0, -3.0 * a.x * a.x * a.x + 3.0 * a.x * a.x + 3.0 * a.x + 1.0, a.x * a.x * a.x) / 6.0;
  vec4 wy = vec4(b.y * b.y * b.y, 3.0 * a.y * a.y * a.y - 6.0 * a.y * a.y + 4.0, -3.0 * a.y * a.y * a.y + 3.0 * a.y * a.y + 3.0 * a.y + 1.0, a.y * a.y * a.y) / 6.0;
  vec4 dx = vec4(-b.x * b.x, 3.0 * a.x * a.x - 4.0 * a.x, -3.0 * a.x * a.x + 2.0 * a.x + 1.0, a.x * a.x) * 0.5;
  vec4 dy = vec4(-b.y * b.y, 3.0 * a.y * a.y - 4.0 * a.y, -3.0 * a.y * a.y + 2.0 * a.y + 1.0, a.y * a.y) * 0.5;
  vec3 r = vec3(0.0);
  for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) {
    float v = texelFetch(uMkT, clamp(ivec2(f) + ivec2(i - 1, j - 1), ivec2(0), n - 1), 0).r;
    r += v * vec3(wx[i] * wy[j], dx[i] * wy[j], wx[i] * dy[j]);
  }
  return r;
}
// The mark's slope at a point, in height space: the profile's slope across the edge along the field's gradient (a
// distance field's gradient is the unit normal to its contours; in texels per texel it is the same in height-space
// units). Nothing to do away from the bevel, where the profile is flat (most of the face: a branch the whole quad
// takes together).
vec3 dpMarkG(vec3 p) {
  float b = dpMkBevel(), e = 0.2 * b;
#if MK_MODE == 5
  // (a stitched line: the groove and the thread together, by central differences a texel apart, near the line only)
  if (dpMkW <= 0.0 || abs(dpMkS0) > 1.5 * b + 2.0 * uMkB.w) return vec3(0.0);
  vec2 q = dpMkQ(p), t = 1.0 / vec2(textureSize(uMkT, 0));
  vec2 keep = dpMkT;
  float hx = dpMkProf(dpMkDist(q + vec2(t.x, 0.0)), b) + dpMkStitch(q + vec2(t.x, 0.0), b) - dpMkProf(dpMkDist(q - vec2(t.x, 0.0)), b) - dpMkStitch(q - vec2(t.x, 0.0), b);
  float hy = dpMkProf(dpMkDist(q + vec2(0.0, t.y)), b) + dpMkStitch(q + vec2(0.0, t.y), b) - dpMkProf(dpMkDist(q - vec2(0.0, t.y)), b) - dpMkStitch(q - vec2(0.0, t.y), b);
  dpMkT = keep;
  return vec3(vec2(hx, hy) * uMkB.x * dpMkW / (2.0 * uMkB.w), 0.0);
#endif
  if (dpMkW <= 0.0 || dpMkS0 > 0.6 * b + 2.0 * e || dpMkS0 < -1.3 * b - 2.0 * e) return vec3(0.0);
  vec3 c = dpMkCubic(dpMkQ(p));
  float s = c.x * uMkB.w;
  return vec3(c.yz * uMkB.x * dpMkW * (dpMkProf(s + e, b) - dpMkProf(s - e, b)) / (2.0 * e), 0.0);
}
// The cavity (x) and the edge (y) of the mark at the marched point, from the profile's curvature across its edge,
// weaker for a shallow mark.
vec2 dpMarkCurve() {
  float s = dpMkS0, b = dpMkBevel(), e = 0.3 * b;
#if MK_MODE == 5
  // (a stitch: shade in the groove beside the thread and in the needle holes, none on the thread)
  return vec2(clamp(-dpMkProf(s, b) * 2.4, 0.0, 1.0) * (1.0 - dpMkT0.x) * dpMkW * clamp(uMkB.x * 60.0, 0.0, 1.0), 0.0);
#endif
  float k = (dpMkProf(s + e, b) - 2.0 * dpMkProf(s, b) + dpMkProf(s - e, b)) * dpMkW * clamp(uMkB.x * 60.0, 0.0, 1.0);
  return clamp(vec2(k, -k) * 3.0, 0.0, 1.0);
}
`;

/** The die's marks on the colour, roughness and metalness at the marched point (in depthWear, before the cavity's
 * darkening): a deboss pressed darker and smoother; the foil mirror-bright metal on the mark, its edge drawn to the
 * pixel, rubbed through where the wear rubs. */
export const MARK_FOIL = /* glsl */ `
#if MK_MODE == 1
// (a die's heat and pressure darken the pressed surface a little and burnish it)
color *= 1.0 - 0.3 * dpMkDeep;
rough *= 1.0 - 0.25 * dpMkDeep;
#endif
#if MK_MODE == 4
{
  float on = (1.0 - smoothstep(-d.px, d.px, dpMkS0)) * dpMkW * uMkB.z * (1.0 - 0.85 * dpRub);
  if (on > 0.0) {
    color = mix(color, uMkC * (0.92 + 0.16 * vnoise3(vec3(d.p.xy * 300.0, 1.7))), on);
    metal = mix(metal, 1.0, on);
    rough = mix(rough, uMkO.z, on);
  }
}
#endif
#if MK_MODE == 5
// (the thread: its own colour, matt, a little darker toward each end where it goes into its hole, and worn a little
// paler where the wear rubs)
{
  float on = dpMkT0.x * dpMkW;
  if (on > 0.0) {
    float twist = 0.84 + 0.16 * sin(dpMkT0.y * 3.1416);
    color = mix(color, uMkC * twist * (1.0 + 0.15 * dpRub), on);
    rough = mix(rough, 0.75, on);
    metal = mix(metal, 0.0, on);
  }
}
#endif
#if MK_MODE == 6
// (frosted: the polish taken off in a fine grain, so the light is scattered; a little paler, as frosted glass and
// sandblasted stone are, and on glass the light through it blurred by the roughness)
{
  float on = (1.0 - smoothstep(-d.px, d.px, dpMkS0)) * dpMkW, g = vnoise3(vec3(d.p.xy * 900.0, 3.3));
  if (on > 0.0) {
    rough = mix(rough, max(rough, 0.62 + 0.12 * g), on);
    color = mix(color, color * 0.88 + 0.09 + 0.03 * g, 0.6 * on);
  }
}
#endif
`;
