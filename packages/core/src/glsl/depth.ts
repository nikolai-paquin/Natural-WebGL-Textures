// The shared depth and wear layer: one height field per structure, and everything that follows from it, so relief is
// shaded, hidden and shadowed instead of painted on. A family gives the layer its structure's height as
// `vec2 <name>(vec3 p, float px)`: the large relief (x: lumps, steps, dimples, a tenth of a unit or more across) and
// the fine relief (y: grit, crystals, grain, tooling), each 0..1 with 0.5 for the mean surface, in object space, with
// detail finer than the footprint px faded to its mean. The layer adds the wear's own relief and makes from the sum:
//  - true displacement of the mesh by the large relief (vertex stage, where the mesh is dense enough);
//  - parallax occlusion mapping of the rest: a ray marched into the height field along the view, after Policarpo,
//    Oliveira & Comba, "Real-Time Relief Mapping on Arbitrary Polygonal Surfaces" (I3D 2005: linear search for the
//    first point under the surface) and Tatarchuk, "Practical Parallax Occlusion Mapping with Approximate Soft
//    Shadows" (ShaderX5 / I3D 2006: fewer steps face-on than at a slant, a secant step between the last two samples,
//    and a soft shadow marched toward the light, its penumbra from how far the blocker rises over the ray). Without
//    UVs, the march runs in the plane tangent to the surface in object space, where the solid texture is defined;
//  - a normal from the height's slope (forward differences, as a surface gradient: Mikkelsen, "Surface Gradient
//    Based Bump Mapping Framework", JCGT 2020);
//  - cavity and edges from the height's Laplacian (the centre against the mean round it): ambient and specular
//    occlusion in the hollows (specular occlusion after Lagarde & de Rousiers, "Moving Frostbite to PBR", SIGGRAPH
//    2014), a little brightening and polish on convex edges and high points;
//  - wear (marks of making and of use), each gated by a #define so a preset pays only for what it uses.
// Written for this project from the papers cited; no third-party shader code.
//
// Baked, not evaluated again and again. A procedural height costs 40 to 250 hashes, and the march, its shadow and the
// cavity ring used to evaluate it some 25 times a pixel (and the shader compiler inlined every copy: 20 seconds to
// compile granite). Instead the layer (depth/bake.ts) renders the relief once into a map when the material is first
// drawn or its relief changes: a 2D map over the mesh's UVs for a family that reads its height in UVs (cloth,
// scales), a low-resolution 3D texture over the mesh's bounding box for one that reads it in object space (the
// solids, whose UVs may overlap: a box's faces share them). The march, the self-shadow and the cavity's ring read
// that map (DEPTH_BAKE writes it; dpReliefB reads it): texture taps instead of height evaluations.
// The marched point itself is evaluated in full, so the detail finer than the map (granite's crystals, a pit) is still
// drawn and shaded at full resolution (on a 3D map once, its slope from its change across neighbouring pixels and its
// cavity from how far it lies below its own relief with the finer detail faded; on a 2D map twice more, for its slope). Only
// its parallax and self-shadow come from the map, at the map's resolution. The map, RGBA8 so any WebGL2 device can render it:
//   r the large relief (structure x), g the fine relief (structure y), each stored as 0.25 + 0.5 v; b the tool
//   marks' relief (scaled by the relief panel's tool mask when read), stored as (v + 1.5) / 3; a every other wear
//   mark's relief in units of the whole relief depth, stored as (v + 2.5) / 2.8.
//
// Cost per pixel, E an evaluation of the height (structure plus the wear the preset uses):
//   high tier: on a 3D map's solid 1 E at the marched point (relief and marks; its slope from screen-space
//     derivatives) and the cavity 1 E of the structure alone; on a 2D map 3 E (relief, slope), in a loop so the compiled shader holds one
//     copy, and the cavity 5 taps; parallax 1 to 18 taps of the map, with two bisections and a secant
//     step, its steps in proportion to the relief's depth in pixels and none where that is under about a pixel; the
//     self-shadow 6 taps toward the key light only. Vertex stage when displacing: 1 tap.
//   low tier: 3 E, no map (the relief is shaded only).

/** Uniforms, wear relief and the summed relief: usable in both the vertex and the fragment stage. Needs NOISE3 before
 * it and `#define structureHeight <fn>`; the family's height function itself comes after it (it may use dpCell,
 * dpLumps, dpGrit, dpLine and the wear uniforms). */
export const DEPTH_PARS = /* glsl */ `
uniform vec4 uDepth;   // large relief depth, fine relief depth (object units), parallax steps (most), shadow on (1)
uniform vec4 uDepthV;  // displacement on (0 or 1), mesh spacing (object units), relief panel (0 or 1), map ready (0 or 1)
// The baked relief (see above) and where it lies: uDpBox its least corner (2D: least u, v), uDpBoxS one over its size
// in x, y, z and one over its texel. DP_BAKE3: the 3D map over the mesh's box (object space), else the 2D one (UVs).
#ifdef DP_BAKE3
uniform highp sampler3D uDpBake3;
#else
uniform highp sampler2D uDpBake2;
#endif
uniform vec4 uDpBox, uDpBoxS;
// (always 1: loops that evaluate the height count to a multiple of it, so the shader compiler cannot unroll them and
// keeps one copy of the height in the program; unrolled, the copies made granite's shader take ten seconds to compile)
uniform int uDpOne;
uniform vec4 uWearA;   // tool marks, chips, scratches, edge wear
uniform vec4 uWearB;   // dust, stains, pitting, finish variation
uniform vec4 uWearC;   // tool (0 chisel, 1 claw, 2 bush-hammer, 3 rasp, 4 smear), strokes per unit, stroke cos, sin
uniform vec4 uWearD;   // scratch cos, sin, spread, pits per unit
uniform vec4 uWearE;   // raised grain, checks, dents, -
uniform vec3 uWearDust, uWearStain;
// (the mesh's own convexity at this pixel, 0 to 1, for chips on edges: set by the fragment stage, 0 in the vertex stage)
float dpEdge = 0.0;
// (how rubbed this pixel is, 0 to 1, from edge wear: set by depthBegin, for a family's own colouring to read, as a
// metal's patina rubbed off its high points)
float dpRub = 0.0;
// (true while marching: hairline marks, too thin to show parallax, stay out of the march and only shade)
bool dpMarch = false;
// (the pixel's own footprint while the cavity evaluates the structure at a coarser one, else -1: see depthBegin)
float dpPxKeep = -1.0;
// (where tool marks may fall, 0 to 1: a relief panel's vertices say ground or forms, see vDpRel; 1 elsewhere)
float dpTools = 1.0;
float dpSat(float x) { return clamp(x, 0.0, 1.0); }
// A line at every whole number of v, of width w and filter width fw (both in v's units), its average kept as it
// widens, so a line finer than a pixel fades to a faint tone instead of breaking up.
float dpLine(float v, float w, float fw) {
  float d = abs(fract(v + 0.5) - 0.5);
  return (1.0 - smoothstep(0.0, w + fw, d)) * w / (w + fw);
}
// A cheap Worley (1996) cell: one point per cell, jittered within the middle half of it, searched over the eight
// cells round p (so the nearest is nearly always among them). Returns F1, F2 and random ids for the nearest cell and
// the second nearest (so a boundary can tell whether the two cells on either side of it differ).
// (the ids hashed once the search is done, for the two cells found, rather than for all eight)
vec4 dpCell4(vec3 p) {
  vec3 b = floor(p - 0.5), f = p - b, q1 = b, q2 = b;
  float d1 = 9.0, d2 = 9.0;
  for (int k = 0; k < 8; k++) {
    vec3 c = vec3(float(k & 1), float((k >> 1) & 1), float(k >> 2)), q = b + c;
    vec3 o = c + 0.25 + 0.5 * vec3(hash31(q), hash31(q + 19.3), hash31(q + 41.9)) - f;
    float d = dot(o, o);
    if (d < d1) { d2 = d1; q2 = q1; d1 = d; q1 = q; } else if (d < d2) { d2 = d; q2 = q; }
  }
  return vec4(sqrt(d1), sqrt(d2), hash31(q1 + 73.1), hash31(q2 + 73.1));
}
vec3 dpCell(vec3 p) { return dpCell4(p).xyz; }
// The same cells looked up through a gentle warp, so crystals are irregular, of differing sizes and curved edges
// rather than a mosaic of even polygons. k is cells per unit.
// (the last lookup is kept: the stone's colour asks for the same cell at the same point its relief just did, and gets
// it without a second search)
vec4 dpCwAt = vec4(1e9), dpCw;
vec4 dpCellWarped(vec3 p, float k) {
  if (vec4(p, k) == dpCwAt) return dpCw;
  vec3 q = p * k;
  dpCwAt = vec4(p, k);
  return dpCw = dpCell4(q + 0.55 * vec3(vnoise3(q * 0.37), vnoise3(q * 0.37 + 7.1), vnoise3(q * 0.37 + 13.7)));
}
// Two and three octaves of value noise, each faded to its mean once finer than the footprint (as fbm3f does): the
// large lumps of a worked or weathered face, about a third of a unit across, and fine grit.
float dpLumps(vec3 p, float px) {
  vec3 q = p * 2.2;
  float a = vnoise3(q + 11.0), b = mix(0.5, vnoise3(q * 2.7 + 3.0), 1.0 - smoothstep(0.25, 0.6, px * 6.0));
  return 0.65 * a + 0.35 * b;
}
float dpGrit(vec3 q, float qpx) {
  float s = 0.0, a = 0.5, f = 1.0;
  for (int i = 0; i < 3; i++) { s += a * mix(0.5, vnoise3(q * f + float(i) * 7.1), 1.0 - smoothstep(0.25, 0.6, qpx * f)); f *= 2.1; a *= 0.5; }
  return s / 0.875;
}
// (the structure's height, given by the family after this chunk)
vec2 structureHeight(vec3 p, float px);
// Where the wear's marks are, for the shading; their relief is returned by dpWear.
struct Marks { float tool; float chip; float scratch; float pit; float check; };
// Tool marks, as stone carvers and modellers leave them; u runs across the strokes, v along them, both in strokes.
float dpTool(vec3 p, float px) {
  float k = uWearC.y, fw = px * k, keep = 1.0 - smoothstep(0.35, 1.0, fw);
  vec3 al = vec3(uWearC.z, uWearC.w, 0.0), ac = vec3(-uWearC.w, uWearC.z, 0.0);
  float u = dot(p, ac) * k, v = dot(p, al) * k, r = 0.0;
  if (uWearC.x < 0.5) {
    // chisel (a point, a drove or a boaster): rows of short strokes, each a narrow cut deepest where the blow landed
    // and running out along the stroke, shifted a little sideways and turned a little from its neighbours; a second
    // row half a stroke over overlaps the first, the deeper cut winning
    for (int j = 0; j < 2; j++) {
      float fj = float(j), col = floor(u + 0.5 * fj);
      float len = 2.5 + 3.0 * hash31(vec3(col, 7.0, fj)), sv = v / len + hash31(vec3(col, 9.0, fj)) * 5.0, seg = floor(sv), t = fract(sv);
      float h = hash31(vec3(col, seg, fj));
      float uj = u + 0.5 * fj + 0.32 * (hash31(vec3(col, seg, fj + 5.0)) - 0.5) + 0.08 * (h - 0.5) * t * len;
      float f = fract(uj) - 0.5;
      float run = smoothstep(0.0, 0.2, t) * pow(1.0 - t, 0.7);
      r = min(r, -(0.45 + 0.55 * h) * run * pow(dpSat(1.0 - abs(f) / (0.34 + fw)), 1.4));
    }
  } else if (uWearC.x < 1.5) {
    // claw: each stroke a band of five fine teeth, the stroke a little turned from the next
    float id = floor(u * 0.5), h = hash31(vec3(id, 2.0, 5.0));
    float ut = (u + v * 0.12 * (h - 0.5)) * 5.0;
    float teeth = 0.5 + 0.5 * cos(6.2832 * ut);
    float s = fract(v * 0.06 + 5.0 * h), run = smoothstep(0.0, 0.1, s) * smoothstep(1.0, 0.7, s);
    r = -teeth * run * (0.5 + 0.5 * h) * (1.0 - smoothstep(0.3, 1.0, fw * 5.0)) - 0.25 * run;
  } else if (uWearC.x < 2.5) {
    // bush-hammer: dense round pits from the hammer's pyramid teeth, crushed grit between
    vec3 c = dpCell(p * k * 1.6);
    r = -smoothstep(0.42, 0.12, c.x) * (0.55 + 0.45 * c.z) - 0.25 * vnoise3(p * k * 6.0);
  } else if (uWearC.x < 3.5) {
    // rasp: short, sharp scratches, many, mostly along the stroke
    float n = vnoise3(vec3(u * 4.0, v * 0.35, dot(p, vec3(0.0, 0.0, k * 4.0))));
    float m = vnoise3(vec3(u * 3.0 + v * 0.8, v * 0.3, p.z * k * 3.0) + 9.0);
    r = -smoothstep(0.62, 0.85, n) - 0.6 * smoothstep(0.66, 0.9, m);
  } else {
    // smear: broad soft strokes of a thumb or a wet tool on clay, each with a low ridge where it ended
    float s = fbm3f(vec3(u * 0.22, v * 0.035, p.z * k * 0.22) + 3.0, fw * 0.22);
    r = 1.6 * (s - 0.5) + 0.5 * dpLine(s * 5.0, 0.06, fw * 1.2);
  }
  return r * keep;
}
// Scratches: three sets of fine straight lines, each set turned from the main direction by up to spread x 60
// degrees, sparse and in runs of their own length: the first set long and few, the others shorter and more.
float dpScratch(vec3 p, float px) {
  float s = 0.0, a0 = atan(uWearD.y, uWearD.x);
  for (int j = 0; j < 3; j++) {
    float fj = float(j), a = a0 + uWearD.z * 2.1 * (hash31(vec3(fj, 2.0, 9.0)) - 0.5);
    vec3 al = vec3(cos(a), sin(a), 0.0), ac = vec3(-sin(a), cos(a), 0.0);
    float dens = 7.0 + 9.0 * fj, u = dot(p, ac) * dens + 0.25 * vnoise3(p * 1.7 + fj), v = dot(p, al);
    float id = floor(u), len = (0.5 - 0.13 * fj) * (0.4 + 0.6 * hash31(vec3(id, fj, 2.0)));
    float t = fract(v / max(len * 2.0, 0.05) + hash31(vec3(id, fj, 3.0)));
    float run = step(0.72 - 0.06 * fj, hash31(vec3(id, fj, 1.0))) * smoothstep(0.0, 0.1, t) * smoothstep(0.5, 0.4, t);
    s = max(s, run * dpLine(u, 0.0012 * dens, px * dens) * (0.6 + 0.4 * hash31(vec3(id, fj, 4.0))));
  }
  return s;
}
// The wear's relief at p: x fine, y large, in the same 0.5-centred units as the structure's height (negative cuts
// in). hm is the structure's own large height there (chips favour high points). Fills the marks for the shading.
vec2 dpWear(vec3 p, float px, float hm, out Marks m) {
  m = Marks(0.0, 0.0, 0.0, 0.0, 0.0);
  vec2 r = vec2(0.0);
#ifdef DP_TOOL
  m.tool = dpTool(p, px) * dpTools;
  r.x += uWearA.x * 0.9 * m.tool;
#endif
#ifdef DP_CHIPS
  {
    // chips: whole flakes gone from edges and high points: cells of a warped Voronoi field, so each is an uneven
    // polygon with a crisp rim, scooped deeper toward its middle (conchoidal)
    vec3 q = p * 11.0 + 0.6 * vec3(vnoise3(p * 7.0), vnoise3(p * 7.0 + 5.2), vnoise3(p * 7.0 + 9.7));
    vec3 c = dpCell(q);
    float where = dpSat(dpEdge * 1.6 + (hm - 0.68) * 3.5);
    float gone = step(c.z, uWearA.y * where * 0.8);
    m.chip = gone * smoothstep(0.02, 0.07, c.y - c.x);
    r.y -= m.chip * (0.2 + 0.3 * dpSat(1.0 - c.x * 1.6)) * uWearA.y;
  }
#endif
#ifdef DP_SCRATCH
  if (!dpMarch) {
    m.scratch = dpScratch(p, px) * uWearA.z;
    r.x -= 0.45 * m.scratch;
  }
#endif
#ifdef DP_PITS
  {
    // pits: pores and corrosion pits, round and steep-sided, of many sizes: two fields (one coarser and sparser),
    // the lookup warped so they do not fall in rows
    float k = uWearD.w, keep = 1.0 - smoothstep(0.3, 0.9, px * k);
    vec3 q = p * k + 0.45 * vec3(vnoise3(p * k * 0.31), vnoise3(p * k * 0.31 + 7.7), vnoise3(p * k * 0.31 + 3.3));
    vec3 c = dpCell(q), e = dpCell(q * 0.43 + 17.0);
    float a1 = 0.08 + 0.2 * fract(c.z * 7.3), a2 = 0.1 + 0.22 * fract(e.z * 5.1);
    float p1 = smoothstep(a1, a1 * 0.5, c.x) * step(c.z, 0.12 + 0.5 * uWearB.z);
    float p2 = smoothstep(a2, a2 * 0.55, e.x) * step(e.z, 0.05 + 0.3 * uWearB.z);
    m.pit = max(p1, p2) * keep;
    r.x -= (p1 * (0.5 + 0.7 * fract(c.z * 3.1)) + p2 * 1.1) * keep * (0.5 + 0.5 * uWearB.z);
  }
#endif
#ifdef DP_CHECKS
  {
    // checks: long cracks along the grain (up the object), wandering, opening and closing along their length
    float w = fbm3f(vec3(p.x * 3.0, p.y * 0.5, p.z * 3.0) + 17.0, px * 3.0);
    float u = (p.x + p.z * 0.7) * 6.0 + 1.2 * w, id = floor(u);
    float open = smoothstep(0.55, 0.85, vnoise3(vec3(id * 3.1, p.y * 1.3, 0.0))) * step(hash31(vec3(id, 4.0, 4.0)), 0.3 + 0.6 * uWearE.y);
    m.check = open * dpLine(u, 0.012 + 0.03 * open, px * 6.0);
    r.x -= m.check * 2.0 * uWearE.y;
  }
#endif
#ifdef DP_DENTS
  {
    // dents: soft round hollows from knocks, few
    vec3 c = dpCell(p * 4.5);
    float d = dpSat(1.0 - c.x / 0.38);
    r.y -= d * d * step(c.z, 0.15 + 0.5 * uWearE.z) * 0.35 * uWearE.z;
  }
#endif
  return r;
}
// (the structure's own relief, without the wear, at the point dpRelief last evaluated: for the cavity)
float dpStruct = 0.0;
// The relief at p in object units (0 the mean surface, out positive), the large part counted only when big is 1.
float dpRelief(vec3 p, float px, float big, out Marks m) {
  vec2 s = structureHeight(p, px), w = dpWear(p, px, s.x, m);
  dpStruct = (s.x - 0.5) * uDepth.x + (s.y - 0.5) * uDepth.y;
  // (the wear's large relief, chips and dents, is never carried by the mesh, so it is always marched)
  return (s.x - 0.5) * uDepth.x * big + w.y * uDepth.x + (s.y - 0.5 + w.x) * uDepth.y;
}
float dpRelief(vec3 p, float px, float big) { Marks m; return dpRelief(p, px, big, m); }
// The structure's relief alone, without the wear, filtered to a footprint px (for the cavity on a 3D map).
float dpStructure(vec3 p, float px) { vec2 s = structureHeight(p, px); return (s.x - 0.5) * uDepth.x + (s.y - 0.5) * uDepth.y; }
// The baked map at p (height space: object space, or the UVs as vec3(uv, 0)), at a mip level (the 3D map has none).
vec4 dpBakeTap(vec3 p, float lod) {
#ifdef DP_BAKE3
  return textureLod(uDpBake3, (p - uDpBox.xyz) * uDpBoxS.xyz, 0.0);
#else
  return textureLod(uDpBake2, (p.xy - uDpBox.xy) * uDpBoxS.xy, lod);
#endif
}
// (the mip level for a footprint px)
float dpLod(float px) { return max(log2(px * uDpBoxS.w), 0.0); }
`;

/** The vertex stage's displacement (after three's begin_vertex), and the varyings the fragment stage reads. */
export const DEPTH_VERTEX = /* glsl */ `
// (the point the height is read at: the object-space position, unless the family reads its height elsewhere, as
// cloth does in its UVs, by defining DP_VPOS)
#ifndef DP_VPOS
#define DP_VPOS position
#endif
vDepthP = DP_VPOS; vDepthN = normal;
// (a relief panel's per-vertex level, cavity and tool mask, only when the mesh has them: see uDepthV.z)
vDpRel = uDepthV.z > 0.5 ? relief : vec4(0.0, 0.0, 0.0, 1.0);
#ifdef DEPTH_DISPLACE
// (the large relief only, read from the map filtered to the mesh's spacing: the mesh cannot carry finer detail without
// aliasing. Nothing moves until the map is ready)
transformed += normal * (2.0 * dpBakeTap(DP_VPOS, dpLod(uDepthV.y * 2.0)).r - 1.0) * uDepth.x * uDepthV.x * uDepthV.w;
#endif
`;

/** The fragment stage: the march, the derived shading and the wear's looks. After DEPTH_PARS. */
export const DEPTH_FRAG = /* glsl */ `
uniform mat3 normalMatrix;
// (the sign of the large relief as this face sees it: a family drawing both sides of a sheet defines it, so the back
// face sees a ridge as a valley)
#ifndef DP_MACRO_SIGN
#define DP_MACRO_SIGN 1.0
#endif
// The relief from the map, as dpRelief (the hairline marks, which stay out of the march, are not in it); and the
// structure's own part alone, as dpStructure.
float dpReliefB(vec3 p, float lod, float big) {
  vec4 t = dpBakeTap(p, lod);
  return (2.0 * t.r - 1.0) * DP_MACRO_SIGN * uDepth.x * big + (2.0 * t.g - 1.0 + (3.0 * t.b - 1.5) * dpTools) * uDepth.y
    + (2.8 * t.a - 2.5) * (uDepth.x + uDepth.y);
}
float dpStructB(vec3 p, float lod) { vec4 t = dpBakeTap(p, lod); return (2.0 * t.r - 1.0) * DP_MACRO_SIGN * uDepth.x + (2.0 * t.g - 1.0) * uDepth.y; }
struct Depth { vec3 p; vec3 p0; float rb; bool baked; vec3 n; vec3 t; vec3 b; float px; float r; float top; float d; float h; float cav; float edge; float ao; float big; Marks m; };
// From view space to the object's own (rotation and uniform scale undone; directions only).
vec3 dpToObject(vec3 v) { return normalize(transpose(normalMatrix) * v); }
// The space the height is defined in, to and from view space: the object's own, unless the family defines both (cloth
// reads its height in its UVs, and turns directions with its tangent frame). DP_RING: the least radius of the cavity
// ring, about a crystal of stone; a family with finer relief (a yarn) sets its own.
#ifndef dpToSpace
#define dpToSpace(v) dpToObject(v)
#define dpFromSpace(g) (normalMatrix * (g))
#endif
#ifndef DP_RING
#define DP_RING 0.01
#endif
// Everything the shading needs at this pixel: p the point on the mesh in height space, n its normal there (facing the
// viewer), px the pixel's footprint, edge the mesh's own convexity (0 to 1).
Depth depthBegin(vec3 p, vec3 n, float px, float edge, vec3 viewDir) {
  Depth d;
  dpEdge = edge; d.px = px;
  // (a relief panel's own level, cavity and tool mask, carried by its vertices: relief/geometry.ts. On any other
  // mesh they are (0, 0, 0, 1): no level, no cavity, tool marks everywhere)
  dpTools = vDpRel.w;
  d.n = n;
  d.t = normalize(cross(n, abs(n.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  d.b = cross(n, d.t);
  // (when the mesh carries the large relief itself, only the fine part is marched)
#ifdef DEPTH_DISPLACE
  d.big = 1.0 - uDepthV.x;
#else
  d.big = 1.0;
#endif
  float total = uDepth.x * d.big + uDepth.y;
  d.top = 0.5 * total + 0.002 * uDepth.y; d.d = 0.0;
  d.p = p; d.p0 = p;
  bool baked = false;
#ifdef DEPTH_POM
  baked = uDepthV.w > 0.5;
  if (baked) {
    vec3 V = dpToSpace(viewDir);
    float nv = dot(n, V);
    // (depth to march: the whole relief, faded out where it is under a pixel or two deep and at grazing angles,
    // where parallax would smear and stair-step)
    float D0 = 2.0 * d.top + 0.3 * uDepth.x * (1.0 - d.big);
    float D = D0 * smoothstep(0.6, 2.5, D0 / px) * smoothstep(0.1, 0.35, nv);
    if (D > 1e-5) {
      vec3 shift = -(V - n * nv) / max(nv, 0.25);  // tangential move per unit of depth
      // (steps where they show: as many as the relief is pixels deep, fewer face-on, at most uDepth.z)
      float lod = dpLod(px);
      int steps = int(clamp(min(mix(uDepth.z, uDepth.z * 0.4, nv), D / px + 1.0), 1.0, 32.0));
      float dz = D / float(steps), z = 0.0, zPrev = 0.0, gap = d.top - dpReliefB(p, lod, d.big), gapPrev = gap;
      for (int i = 0; i < 32; i++) {
        if (i >= steps || gap <= z) break;
        zPrev = z; gapPrev = gap;
        z += dz;
        gap = d.top - dpReliefB(p + shift * z, lod, d.big);
      }
      if (gap <= z) {
        // (two bisections of the last step, then a secant between the bracketing samples)
        for (int i = 0; i < 2; i++) {
          float zm = 0.5 * (z + zPrev), gm = d.top - dpReliefB(p + shift * zm, lod, d.big);
          if (gm <= zm) { z = zm; gap = gm; } else { zPrev = zm; gapPrev = gm; }
        }
        float a = gap - z, b = gapPrev - zPrev, t = a / min(a - b, -1e-6);
        z = clamp(mix(z, zPrev, t), 0.0, D);
      }
      d.p = p + shift * z; d.d = z;
    }
  }
#endif
#if defined(DEPTH_POM) && defined(DP_BAKE3)
  // (the cavity's blurred look at the structure (below), taken first: a family that keeps its last evaluation (its
  // shapes, keyed by the point and the footprint) then still holds the one at this footprint when its colour asks for
  // it, which saves it a third evaluation. dpPxKeep tells a family keyed by the point alone (stone's newer parts, the
  // glazes) to evaluate at the true footprint, as it did when the cavity came second)
  float ring3 = 0.0;
  if (baked) { dpPxKeep = px; ring3 = 4.0 * dpStructure(d.p, max(3.0 * px, DP_RING)); dpPxKeep = -1.0; }
#endif
  // (the marched point in full: the exact relief and the wear's marks, detail finer than the map included)
  d.r = dpRelief(d.p, px, 1.0, d.m);
  float centre = dpStruct, tot = uDepth.x + uDepth.y + 1e-6;
  d.h = dpSat(0.5 + d.r / tot);
  d.cav = dpSat((0.5 - d.h) * 2.2); d.edge = dpSat((d.h - 0.62) * 2.5);
#ifdef DEPTH_POM
  if (baked) {
    // (cavity and edge: the structure's height here against its mean round it, a few pixels or about a crystal or a
    // third of a yarn across; the wear's pits, chips and cracks darken by their own masks. A 2D map is fine enough to
    // hold a ring of four samples that far out, so they are read from it. A 3D map is not; there the mean is the
    // structure evaluated once more with its detail finer than the ring faded out (an unsharp mask: the point less its
    // own blurred self), where a ring of four full evaluations cost a stone more than the rest of its shading)
    float R = max(3.0 * px, DP_RING), ring = 0.0;
#ifdef DP_BAKE3
    ring = ring3;
#else
    float lod = dpLod(R * 0.5);
    centre = dpStructB(d.p, lod);
    for (int i = 0; i < 4; i++) ring += dpStructB(d.p + (i < 2 ? d.t : d.b) * (float(i & 1) * 2.0 - 1.0) * R, lod);
#endif
    // (as a slope across the ring, so a polished face with shallow relief has shallow cavities, not saturated ones)
    float lap = (ring * 0.25 - centre) / R;
    d.cav = dpSat(lap * 5.0); d.edge = dpSat(-lap * 5.0);
  }
#endif
  d.baked = baked; d.rb = d.r;
#if defined(DEPTH_POM) && defined(DP_BAKE3)
  if (baked) d.rb = dpReliefB(d.p, 0.0, 1.0);
#endif
  d.cav = max(max(d.cav, d.m.check), vDpRel.y * vDpRel.z);
  // (ambient occlusion: hollows, and how far below the mean the point lies; on a relief panel its high forms are
  // the high points that are rubbed)
#ifdef DP_EDGE
  // (only when the preset rubs its edges: uWearA.w is 0 otherwise)
  float rubNoise = 0.6 * vnoise3(d.p * 9.0) + 0.4 * vnoise3(d.p * 47.0), hr = mix(d.h, 0.3 + 0.38 * vDpRel.x, vDpRel.z);
  dpRub = smoothstep(0.35, 0.8, dpSat(dpEdge * 0.65 + d.edge * 1.8 + (hr - 0.56) * 2.2) * (0.1 + 1.6 * rubNoise)) * uWearA.w;
#endif
  d.ao = clamp(1.0 - 0.55 * d.cav - 0.5 * dpSat(0.5 - d.h) - 0.25 * d.m.pit - 0.5 * d.m.check, 0.25, 1.0);
  return d;
}
// The shading normal (view space) tilted by the relief's slope at the marched point. On a 3D map's solid: the relief's
// change across the pixel's neighbours in screen space, against the point's own change there, Mikkelsen's bump
// mapping without UVs or tangents ("Bump Mapping Unparametrized Surfaces on the GPU", JGT 2010), written in height
// space: no more evaluations (two of them, as forward differences, cost as much as all the rest of a stone's shading).
// Elsewhere (a 2D map, whose smooth domes and yarns show the screen-space slope's 2x2 blocks and the map's 8-bit
// steps; the low tier; before the map is baked): forward differences of the full relief, two more evaluations, in a
// loop so they are compiled once.
vec3 depthNormal(Depth d, vec3 normal) {
  float px = d.px;
  vec3 g = vec3(0.0);
#if defined(DP_BAKE3) && !defined(DP_SLOPE_EXACT)
  // (taken outside any branch, so every pixel of a quad takes part)
  vec3 dx = dFdx(d.p0), dy = dFdy(d.p0), r1 = cross(dy, d.n), r2 = cross(d.n, dx);
  float det = dot(dx, r1);
  vec3 gs = (dFdx(d.r) * r1 + dFdy(d.r) * r2) / (abs(det) > 1e-14 ? det : 1e-14);
  // (a step, where the march jumps from one ridge to another behind it, is not a slope: held to about 75 degrees)
  if (d.baked) g = gs * min(1.0, 4.0 / max(length(gs), 1e-6));
  else
#endif
  {
    float e = max(0.75 * px, 1.5e-4);
    for (int i = 0; i < 2 * uDpOne; i++) {
      vec3 dir = i == 0 ? d.t : d.b;
      g += (dpRelief(d.p + dir * e, px, 1.0) - d.r) * dir;
    }
    g /= e;
  }
  g = dpFromSpace(g);
  return normalize(normal - (g - normal * dot(normal, g)));
}
// Self-shadow toward a light (view-space direction L) from the marched point, 0 shadowed to 1 lit: Tatarchuk's soft
// shadow, the largest rise of the height over the ray, nearer blockers counting for more, read from the map.
float depthShadow(Depth d, vec3 L) {
#ifdef DEPTH_POM
  float px = d.px;
  if (uDepth.w < 0.5 || uDepthV.w < 0.5) return 1.0;
  vec3 Lo = dpToSpace(L);
  // (measured against the relief the march sees: without the large part when the mesh carries it, else a point in a
  // displaced hollow would count itself shadowed by its own surroundings. A family whose large relief has sharp
  // steps the mesh cannot follow (scales' free edges) defines DP_SHADOW_ALL to shadow from the whole relief anyway)
#ifdef DP_SHADOW_ALL
  float big = 1.0, top = 0.5 * (uDepth.x + uDepth.y) + 0.002 * uDepth.y;
#else
  float big = d.big, top = d.top;
#endif
  float lod = dpLod(px), r0 = dpReliefB(d.p, lod, big);
  float nl = dot(d.n, Lo), rise = top - r0, lit = 1.0;
#ifdef DP_BAKE3
  // (detail finer than a 3D map's texel, a pit or the gap between crystals, casts no shadow in the map: how far the
  // point lies below the map's smoothed surface, over a texel, by how grazing the light is, stands in for it, a
  // one-sample horizon test)
  float below = d.rb - d.r;
  lit = 1.0 - 0.85 * dpSat(below * uDpBoxS.w * 2.0 * sqrt(max(1.0 - nl * nl, 0.0)) / max(nl, 0.15));
#endif
  if (nl <= 0.02 || rise < 0.25 * px) return lit;
  vec3 shift = (Lo - d.n * nl) / max(nl, 0.12);
  float occl = 0.0;
  for (int i = 1; i <= 6; i++) {
    float f = float(i) / 6.0, z = rise * f;
    float over = dpReliefB(d.p + shift * z, lod, big) - (r0 + z);
    occl = max(occl, over * (1.0 - 0.7 * f));
  }
  return lit * (1.0 - dpSat(occl / (0.12 * (uDepth.x * big + uDepth.y) + 1e-6)));
#else
  return 1.0;
#endif
}
// Specular occlusion from ambient occlusion: Lagarde & de Rousiers 2014, eq. for a rough lobe partly inside a hollow.
float dpSpecOcc(float nv, float ao, float rough) { return dpSat(pow(nv + ao, exp2(-16.0 * rough - 1.0)) - 1.0 + ao); }
// The wear's looks and the uneven finish, laid on a colour, roughness and metalness at the marched point.
void depthWear(Depth d, inout vec3 color, inout float rough, inout float metal) {
  vec3 p = d.p; float px = d.px;
  // (cavity and edges: hollows a little darker, matte and dusty; edges and high points lighter and polished)
  color *= (1.0 - 0.25 * d.cav) * (1.0 + 0.12 * d.edge);
  rough = clamp(rough + 0.18 * d.cav - 0.12 * d.edge * rough, 0.02, 1.0);
#ifdef DP_FINISH
  {
    // uneven finish: soft patches of more and less polish, and fine grit
    float blotch = fbm3f(p * 1.3 + 5.0, px * 1.3), grit = mix(0.5, vnoise3(p * 260.0), 1.0 - smoothstep(0.2, 0.7, px * 260.0));
    rough = clamp(rough * (1.0 + uWearB.w * (1.1 * (blotch - 0.5) + 0.5 * (grit - 0.5))) + uWearB.w * 0.08 * smoothstep(0.55, 0.8, blotch), 0.02, 1.0);
  }
#endif
#ifdef DP_EDGE
  {
    // edge wear: rubbed bright and polished where hands and cloths reach (convex places and high points)
    float m = dpRub;
    rough = mix(rough, rough * mix(0.6, 0.3, metal), m);
    color *= 1.0 + m * mix(0.12, 0.45, metal);
  }
#endif
#ifdef DP_SCRATCH
  // (scratches: fresh metal, bright and smooth, on metal; crushed, pale and rough on stone)
  color = mix(color, mix(min(color * 1.6 + 0.04, vec3(1.0)), color * 1.5 + 0.03, metal), d.m.scratch * 0.8);
  rough = mix(rough, mix(min(rough + 0.25, 1.0), rough * 0.7, metal), d.m.scratch);
#endif
#ifdef DP_CHIPS
  // (chips: the fresh inside of a flake, paler and rougher, a crisp shadow line along its rim)
  color = mix(color, min(color * 1.35 + 0.05, vec3(1.0)), d.m.chip);
  rough = mix(rough, min(rough + 0.2, 1.0), d.m.chip);
#endif
#ifdef DP_PITS
  color *= 1.0 - 0.18 * d.m.pit;
  rough = mix(rough, 1.0, 0.5 * d.m.pit);
#endif
#ifdef DP_CHECKS
  color *= 1.0 - 0.7 * d.m.check;
#endif
#ifdef DP_TOOL
  // (tool marks: the bottoms of the cuts a shade darker and matter, the crests a shade lighter)
  color *= 1.0 + 0.1 * uWearA.x * (d.m.tool + 0.4);
  rough = clamp(rough - 0.08 * uWearA.x * d.m.tool, 0.02, 1.0);
#endif
#ifdef DP_STAINS
  {
    // stains: soft darker blotches, and runs that start somewhere and fade as they run down
    float blot = smoothstep(0.52, 0.78, fbm3f(p * 1.4 + 31.0, px * 1.4));
    float u = p.x * 26.0 + p.z * 19.0 + 0.6 * vnoise3(vec3(p.x * 3.0, p.y * 2.0, p.z * 3.0)), id = floor(u);
    float start = 1.4 * hash31(vec3(id, 8.0, 1.0)) - 0.6, below = start - p.y;
    float drip = step(0.6, hash31(vec3(id, 8.0, 2.0))) * step(0.0, below) * exp(-below * (1.5 + 3.0 * hash31(vec3(id, 8.0, 3.0))));
    drip *= smoothstep(0.5, 0.1, abs(fract(u) - 0.5));
    // (its streakiness only where there is a run)
    if (drip > 0.0) drip *= 0.7 + 0.3 * vnoise3(p * vec3(20.0, 4.0, 20.0));
    float m = dpSat(0.7 * blot + drip) * uWearB.y;
    color = mix(color, uWearStain * (0.6 + 0.8 * color), m * 0.75);
    rough = mix(rough, min(rough + 0.1, 1.0), m);
  }
#endif
#ifdef DP_DUST
  {
    // dust: a pale matte deposit settled in hollows and on surfaces that faced up as the object stood
    float lie = 0.9 * d.cav + 0.7 * dpSat(0.5 - d.h) * 2.0 + 0.55 * dpSat(d.n.y);
    // (the noise only where it can matter: at most 1.4 times lie reaches the threshold, so under 0.25 there is none)
    float m = lie > 0.25 ? smoothstep(0.35, 0.9, lie * (0.6 + 0.8 * fbm3f(p * 6.0 + 2.0, px * 6.0))) * uWearB.x : 0.0;
    color = mix(color, uWearDust, m);
    rough = mix(rough, 0.95, m);
    metal *= 1.0 - m;
  }
#endif
}
`;

/** The bake: writes the relief map read by dpReliefB (see the top of this file for its channels), one texel (and, for
 * the 3D map, one slice) per fragment. Needs the same prelude, DEPTH_PARS and height function as the material, and the
 * varying vBakeUv (0 to 1 across the map). uBakeBox: 2D the least u, v and greatest u, v; 3D the least corner and
 * the slice's z; uBakeSize: 3D the box's size; w the texel, the footprint the height is filtered to. */
export const DEPTH_BAKE = /* glsl */ `
uniform vec4 uBakeBox, uBakeSize;
varying vec2 vBakeUv;
void main() {
  // (as the march sees the relief: the hairline marks left out)
  dpMarch = true;
#ifdef DP_BAKE3
  vec3 p = uBakeBox.xyz + vec3(vBakeUv, uBakeBox.w) * uBakeSize.xyz;
#else
  vec3 p = vec3(mix(uBakeBox.xy, uBakeBox.zw, vBakeUv), 0.0);
#endif
  float px = uBakeSize.w;
  Marks m;
  vec2 s = structureHeight(p, px), w = dpWear(p, px, s.x, m);
  float tool = 0.0;
#ifdef DP_TOOL
  tool = uWearA.x * 0.9 * m.tool;
#endif
  float wear = (w.y * uDepth.x + (w.x - tool) * uDepth.y) / (uDepth.x + uDepth.y + 1e-6);
  gl_FragColor = vec4(0.25 + 0.5 * s, (tool + 1.5) / 3.0, (wear + 2.5) / 2.8);
}
`;
