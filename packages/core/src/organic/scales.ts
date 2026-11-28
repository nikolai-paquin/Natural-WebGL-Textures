// Scales worked into three's physical shader with the shared depth layer: registered for `structure.type` "scales"
// by the organic entry (organic/index.ts).
import * as THREE from 'three';
import type { MaterialPreset } from '../preset';
import type { ScalesStructure } from '../organic';
import { scalesParams, validateScales } from './params';
import { NOISE, NOISE3 } from '../glsl/noise';
import { IRIDESCENCE } from '../glsl/iridescence';
import { SCALES, SCALES_COLOUR } from '../glsl/scales';
import { depthLayer } from '../depth/layer';
import { edit } from '../patch';

// The scales' height (glsl/scales.ts: overlapping plates found by a covering search over the lattice) is given to the
// depth layer (depth/layer.ts, glsl/depth.ts), read in the UVs as cloth's is, with a tangent frame worked out per
// pixel from the derivatives of the position and the UVs (Schüler, "Normal Mapping without Precomputed Tangents",
// ShaderX5 2006), so any mesh with UVs will do. From it: the plates displace a dense mesh (a scaled ball has a stepped
// outline), the rest is ray-marched as parallax occlusion with a soft self-shadow toward the key light (Tatarchuk,
// "Practical Parallax Occlusion Mapping with Approximate Soft Shadows", 2006) measured against the whole relief, so a
// free edge shadows the scale beneath it even where the mesh carries the plates, and the overlaps are darkened as
// hollows. Injected into three's shader:
//  vertex                 the layer's displacement; the object's height passed on for counter-shading;
//  after the normal       the frame; march; find the scale at the point found; its colour, wear and the layer's wear;
//                         the normal from the relief; then the parts that change with the angle of view: the silver
//                         of the guanine platelets and their thin-film colour;
//  clearcoat normal       the wet film's own surface, smoother than the scales (it fills the overlaps);
//  after the material set the film's strength, pooled in the overlaps;
//  lights                 self-shadow toward the key light and occlusion in the hollows (the layer).
// Film colour: Belcour & Barla, "A Practical Extension to Microfacet Theory for the Modeling of Varying Iridescence"
// (SIGGRAPH 2017) is the model approximated: the phase goes as optical thickness times the cosine of the refracted
// angle (guanine n = 1.83), driving the cosine colour wheel iri() rather than their spectral integral, the thickness
// differing per scale and along it. The wet film is a clear coat (three's clearcoat lobe) whose normal is the
// relief's normal pulled halfway back toward the unperturbed surface, flatter still where it pools.
// Cost per pixel: 3 evaluations of the height (each about 700 flops, see glsl/scales.ts) at the marched point, on either
// tier; on the high tier the march, its self-shadow and the cavity's ring read the relief baked once into a 2D map over
// the UVs (depth/bake.ts, some sixty texels a scale), about 25 taps. Then one scFind and a speckle cell for the colour.
// No passes besides the stage's shadow map.
export function addScales(m: THREE.MeshPhysicalMaterial, preset: MaterialPreset) {
  const st = preset.structure as ScalesStructure;
  const errors = validateScales(st as unknown as Record<string, unknown>);
  if (errors.length) throw new Error(`Preset "${preset.id}": ${errors.join('; ')}`);
  const p = scalesParams(st, preset.surface.color), depth = preset.depth ?? {};
  const wet = p.e[0] > 0 || p.g[0] > 0, marked = p.g[2] > 0 || p.g[3] > 0, plated = p.i[0] > 0;
  const prelude = `#define DP_VPOS vec3(uv, 0.0)
#define dpToSpace(v) normalize((v) * dpTbn)
#define dpFromSpace(g) (dpTbn * (g))
#define DP_RING (0.1 / uScA.x)
#define DP_SHADOW_ALL
#define SC_SHAPE ${p.shape}
${wet ? '#define SC_WET\n' : ''}${plated ? '#define SC_PLATES\n' : ''}${p.h[0] !== 0 ? '#define SC_TAPER\n' : ''}${p.h[1] > 0 ? '#define SC_BELLY\n' : ''}${p.h[2] > 0 ? '#define SC_STRETCH\n' : ''}${p.h[3] > 0 ? '#define SC_SCARS\n' : ''}${p.i[3] > 0 ? '#define SC_TILT\n' : ''}${p.j[0] > 0 ? '#define SC_DISLOC\n' : ''}${p.j[1] !== 0 ? '#define SC_GRADE\n' : ''}${p.j[2] > 0 ? '#define SC_MOTTLE\n' : ''}${marked ? '#define SC_MARKS\nuniform vec3 uScC6;\n' : ''}uniform vec4 uScA, uScB, uScC, uScD, uScE, uScF, uScG, uScS, uScH, uScI, uScJ;
uniform vec3 uScC0, uScC1, uScC2, uScC3, uScC4, uScC5;
mat3 dpTbn = mat3(1.0);
${NOISE}${NOISE3}`;
  // (the baked map: some sixty texels across a scale, so its free edge is a crisp step the march finds up close; the
  // scales made smaller by taper or belly get fewer, as they are smaller on screen too)
  const layer = depthLayer(m, preset.depth, preset.wear, { fn: 'scalesHeight', prelude, height: SCALES, space: 'uv', density: () => 60 * p.a[0] });
  const V = (k: 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 's' | 'h' | 'i' | 'j') => ({ value: new THREE.Vector4(...p[k]) });
  Object.assign(layer.uniforms, {
    uScA: V('a'), uScB: V('b'), uScC: V('c'), uScD: V('d'), uScE: V('e'), uScF: V('f'), uScG: V('g'), uScS: V('s'), uScH: V('h'), uScI: V('i'), uScJ: V('j'),
    ...Object.fromEntries(p.colors.map((c, i) => [`uScC${i}`, { value: new THREE.Color(c) }])), uScC6: { value: new THREE.Color(p.mark) },
  });
  // The relief's depths in UV units (about world units on the studio's shapes), in proportion to the scales' size:
  // a free edge stands about a seventh of a scale over the one behind it at the depth block's default amount.
  const amount = (depth.amount ?? 0.5) * 2, uDepth = layer.uniforms.uDepth.value as THREE.Vector4;
  uDepth.x = (0.7 / p.a[0]) * amount * (depth.macro ?? 1);
  uDepth.y = (0.035 / p.a[0]) * amount * (depth.micro ?? 1);
  // (more parallax steps than stone's: the free edges are steep)
  const prepare = m.userData.depth.prepare as (mesh: THREE.Mesh, r?: THREE.WebGLRenderer) => THREE.Material | undefined;
  // (belly needs the body's girth along v and where v starts, and grade the v it pivots on, three quarters of the
  // way round (on the studio's fish, the middle of the near flank): measured from the mesh's UVs, once per geometry)
  const uScI = layer.uniforms.uScI.value as THREE.Vector4, uScJ = layer.uniforms.uScJ.value as THREE.Vector4;
  m.userData.depth.prepare = (mesh: THREE.Mesh, r?: THREE.WebGLRenderer) => {
    if (p.h[1] > 0) { const [lo, hi] = vRange(mesh.geometry); uScI.y = Math.max(hi - lo, 1e-3); uScI.z = lo; }
    if (p.j[1] !== 0) { const [lo, hi] = vRange(mesh.geometry); uScJ.w = lo + 0.75 * (hi - lo); }
    const s = prepare(mesh, r); uDepth.z *= 1.5; return s;
  };
  m.onBeforeRender = (r, _s, _c, _g, object) => { m.userData.depth.prepare(object as THREE.Mesh, r); };
  if (wet) { m.clearcoat = 1; m.clearcoatRoughness = 0.04; }

  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, layer.uniforms);
    shader.vertexShader = edit(layer.vertex(shader.vertexShader))
      .replace('#include <common>', '#include <common>\nvarying float vScY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvScY = position.y;').text;
    const f = edit(shader.fragmentShader)
      .replace('#include <common>', `#include <common>
varying float vScY;
${prelude}
${layer.pars}
${SCALES}
${layer.frag}
${SCALES_COLOUR}
${IRIDESCENCE}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  // (the UVs' frame in view space, from the derivatives: Schüler 2006)
  vec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition);
  vec2 du1 = dFdx(vDepthP.xy), du2 = dFdy(vDepthP.xy);
  vec3 c1 = cross(dp2, normal), c2 = cross(normal, dp1);
  vec3 T = c1 * du1.x + c2 * du2.x, B = c1 * du1.y + c2 * du2.y;
  float k = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
  dpTbn = mat3(T * k, B * k, normal);
}
float scPx = max(length(dFdx(vDepthP.xy)), length(dFdy(vDepthP.xy)));
Depth dps = depthBegin(vec3(vDepthP.xy, 0.0), vec3(0.0, 0.0, 1.0), scPx, 0.0, normalize(vViewPosition));
Scale sc = scFind(dps.p.xy, scPx);
ScaleLook scL = scLook(sc, dps, roughnessFactor);
float scMetal = metalnessFactor;
depthWear(dps, scL.color, scL.rough, scMetal);
vec3 scFlat = normal;
normal = depthNormal(dps, normal);
{
  // (the silver mirror of the guanine platelets, its film colour shifting with the angle and from scale to scale)
  float nv = saturate(dot(normal, normalize(vViewPosition)));
  float ct = sqrt(1.0 - (1.0 - nv * nv) / 3.35);
  vec3 fire = iri((1.6 + 0.5 * sc.id) * ct - 1.1 + 0.3 * sc.t);
  vec3 mirror = mix(vec3(0.95), fire * 1.2, uScD.z * 0.5);
  scL.color = mix(scL.color, mirror * min(scL.color * 1.2, vec3(1.0)), scL.silver);
  scMetal = max(scMetal, scL.silver * 0.92);
}
diffuseColor.rgb = scL.color;
roughnessFactor = mix(scL.rough, scL.rough * 0.55, scL.silver);
metalnessFactor = scMetal;`)
      .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>
#ifdef SC_WET
// (the wet film's surface: the scales' relief softened, flatter where it pools; but along each free edge the water
// clings as a thin meniscus, a bead rounding over the rim, so with wetness each rim catches the light along the part
// of its arc that faces it: the row of sharp glints a wet fish shows. Across the rim band the bead's normal turns from
// the surface's about 70 degrees each way, inward to outward; outward is the slope of the scale's radius s on the
// surface, Mikkelsen's (2010) surface gradient from its screen-space derivatives)
float scGlint = scL.rim * smoothstep(0.2, 0.8, uScE.x);
clearcoatNormal = normalize(mix(normal, scFlat, 0.25 + 0.5 * scL.pool));
{
  vec3 sS = dFdx(-vViewPosition), sT = dFdy(-vViewPosition), R1 = cross(sT, scFlat), R2 = cross(scFlat, sS);
  vec3 g = sign(dot(sS, R1)) * (dFdx(sc.s) * R1 + dFdy(sc.s) * R2), ov = g - scFlat * dot(scFlat, g);
  // (and the water beads on the rim's crenulations: each bead turns its normal round the surface's a little each way,
  // so a rim that does not face the light still has a glint on every bead that does)
  float th = clamp((sc.s - 0.93) / 0.07, -1.0, 1.0) * 1.2, tw = 0.9 * sin(6.2832 * (atan(sc.l.y, sc.l.x) * 7.0 + sc.id * 6.0));
  if (dot(ov, ov) > 1e-20) {
    vec3 o = normalize(ov), d = cos(tw) * o + sin(tw) * cross(scFlat, o);
    clearcoatNormal = normalize(mix(clearcoatNormal, cos(th) * scFlat + sin(th) * d, scGlint));
  }
}
#endif`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
#ifdef SC_WET
// (the meniscus is a full coat even where the film is thin; its lobe a little wider than the film's, so the glint
// along a rim is a line a pixel or two wide rather than a sparkle finer than a pixel)
material.clearcoat = max(scL.coat, scGlint);
material.clearcoatRoughness = mix(clamp(0.05 + 0.08 * (1.0 - scL.coat), 0.0, 1.0), 0.14, scGlint);
#endif`);
    shader.fragmentShader = layer.fragment(f.text);
  };
  m.customProgramCacheKey = () => `scales${p.shape}${wet ? 'w' : ''}${marked ? 'm' : ''}${plated ? 'p' : ''}${p.h.map((x) => (x ? 1 : 0)).join('')}${p.i[3] > 0 ? 't' : ''}${p.j.slice(0, 3).map((x) => (x ? 1 : 0)).join('')}-${layer.key()}`;
}

// (the least and greatest v of a geometry's UVs, measured once; or the range a geometry states as `userData.vRange`:
// a flat surface's tiles all state one, so the belly and the grade run on across them rather than starting again on
// each tile, which drew a seam at every join)
const vRanges = new WeakMap<THREE.BufferGeometry, [number, number]>();
function vRange(g: THREE.BufferGeometry): [number, number] {
  let r = (g.userData.vRange as [number, number] | undefined) ?? vRanges.get(g);
  if (!r) {
    const uv = g.attributes.uv;
    r = [0, 1];
    if (uv && uv.count) { r = [Infinity, -Infinity]; for (let i = 0; i < uv.count; i++) { const y = uv.getY(i); r[0] = Math.min(r[0], y); r[1] = Math.max(r[1], y); } }
    vRanges.set(g, r);
  }
  return r;
}
