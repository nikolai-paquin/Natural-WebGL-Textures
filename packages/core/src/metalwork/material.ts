import * as THREE from 'three';
import type { MaterialPreset } from '../preset';
import { metalworkParams, type MetalworkStructure } from './params';
import { NOISE3 } from '../glsl/noise';
import { SOLID } from '../glsl/solid-core';
import { SMUDGE } from '../glsl/smudge';
import { METALWORK_HEIGHT, METALWORK_COLOUR } from '../glsl/metalwork';
import { depthLayer } from '../depth/layer';
import { edit } from '../patch';

// Registered by the metalwork entry for "metalwork".
// Made metal (glsl/metalwork.ts), worked out in the mesh's UVs as paper and leather are (sheet/material.ts), so a
// perforated sheet's holes line up on its two faces and go through it; the relief and wear drawn by the shared depth
// layer. The UVs' frame per pixel from the derivatives (Schüler, "Normal Mapping without Precomputed Tangents",
// ShaderX5 2006). Injected into three's physical shader:
//  vertex                 the layer's displacement by the large relief (a corrugation's waves; high tier, dense mesh);
//  after the normal       the frame; march the relief; cut the holes (dithered at their edge, Jimenez's interleaved
//                         gradient noise, "Next Generation Post Processing in Call of Duty", SIGGRAPH 2014); the
//                         metal's colour, roughness and metalness at the point found; the layer's wear; the normal;
//  after the material set the highlight stretched along the wire, the groove, the lug, the brushing or the zinc grain;
//  lights                 self-shadow toward the key light and occlusion in the recesses (the layer).
// Cost per pixel: 3 evaluations of the pattern at the marched point (relief and slope; chainmail's is six rings,
// engraving's six scrolls) and the colour reusing the first, plus the spangle's nine-cell search once in the colour; on the high tier the march,
// its self-shadow and the cavity read the relief baked into a 2D map over the UVs (depth/bake.ts). The stage's shadow
// pass cuts the same holes. No other passes.
export function addMetalwork(m: THREE.MeshPhysicalMaterial, preset: MaterialPreset, base: string, roughness: number) {
  const st = preset.structure as MetalworkStructure, depth = preset.depth ?? {};
  const p = metalworkParams(st, base, roughness);
  const prelude = `#define DP_VPOS vec3(uv, 0.0)
#define dpToSpace(v) normalize((v) * dpTbn)
#define dpFromSpace(g) (dpTbn * (g))
#define DP_RING ${(0.2 / p.v[0][0]).toFixed(5)}
${p.defines.map((d) => `#define ${d}\n`).join('')}uniform vec4 uMwA, uMwB, uMwC, uMwD;
uniform vec3 uMwK0, uMwK1, uMwK2, uMwK3, uMwT, uMwR, uMwG;
mat3 dpTbn = mat3(1.0);
${NOISE3}`;
  const dither = 'fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))';
  const cut = p.cut ? `{ float g = max(length(dFdx(vDepthP.xy)), length(dFdy(vDepthP.xy))) * uMwA.x; if (mwAt(vDepthP.xy * uMwA.x, g).cover < ${dither}) discard; }` : undefined;
  const layer = depthLayer(m, depth, preset.wear, { fn: 'metalworkHeight', prelude, height: METALWORK_HEIGHT, cut, space: 'uv', density: () => p.density });
  Object.assign(layer.uniforms, Object.fromEntries([
    ...p.v.map((v, i) => [`uMw${'ABCD'[i]}`, { value: new THREE.Vector4(...v) }]),
    ...p.colors.map((c, i) => [['uMwK0', 'uMwK1', 'uMwK2', 'uMwK3', 'uMwT', 'uMwR', 'uMwG'][i], { value: new THREE.Color(c) }]),
  ]));
  // (the relief's depths are the pattern's own, as a wire's or a ring's thickness: depth.amount 0.5 draws them true)
  const amount = (depth.amount ?? 0.5) * 2, uDepth = layer.uniforms.uDepth.value as THREE.Vector4;
  uDepth.x = p.depth[0] * amount * (depth.macro ?? 1);
  uDepth.y = p.depth[1] * amount * (depth.micro ?? 1);
  // (more parallax steps for the deep kinds, wire and rings seen at a slant)
  if (p.cut) {
    const prepare = m.userData.depth.prepare as (mesh: THREE.Mesh, r?: THREE.WebGLRenderer) => THREE.Material | undefined;
    m.userData.depth.prepare = (mesh: THREE.Mesh, r?: THREE.WebGLRenderer) => { const s = prepare(mesh, r); uDepth.z *= 1.5; return s; };
    m.onBeforeRender = (r, _s, _c, _g, object) => { m.userData.depth.prepare(object as THREE.Mesh, r); };
  }
  m.anisotropy = 1;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, layer.uniforms);
    shader.vertexShader = layer.vertex(shader.vertexShader);
    const f = edit(shader.fragmentShader)
      .replace('#include <common>', `#include <common>
${prelude}
${layer.pars}
${METALWORK_HEIGHT}
${layer.frag}
${SOLID}
${p.defines.includes('MW_SMUDGE') ? SMUDGE : ''}
${METALWORK_COLOUR}`)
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
float mwPx = max(length(dFdx(vDepthP.xy)), length(dFdy(vDepthP.xy)));
vec3 mwQ = -vViewPosition, mwDx = dFdx(mwQ), mwDy = dFdy(mwQ);
float mwCurv = (dot(dFdx(normal), mwDx) + dot(dFdy(normal), mwDy)) / max(dot(mwDx, mwDx) + dot(mwDy, mwDy), 1e-10);
Depth dps = depthBegin(vec3(vDepthP.xy, 0.0), vec3(0.0, 0.0, 1.0), mwPx, smoothstep(4.0, 16.0, mwCurv), normalize(vViewPosition));
${p.cut ? `if (mwAt(dps.p.xy * uMwA.x, mwPx * uMwA.x).cover < ${dither}) discard;\n` : ''}Solid mw = metalwork(dps.p.xy, mwPx, saturate(dps.cav));
float mwMetal = mw.metal;
depthWear(dps, mw.color, mw.rough, mwMetal);
diffuseColor.rgb = mw.color;
roughnessFactor = mw.rough;
metalnessFactor = mwMetal;
normal = depthNormal(dps, normal);`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
{
  vec3 along = dpTbn * mw.dir;
  along = normalize(along - normal * dot(along, normal) + 1e-5);
  material.anisotropyB = along;
  material.anisotropyT = cross(normal, along);
  material.anisotropy = mw.aniso;
  material.alphaT = mix(pow2(material.roughness), 1.0, pow2(mw.aniso));
}`);
    shader.fragmentShader = layer.fragment(f.text);
  };
  m.customProgramCacheKey = () => `metalwork-${p.defines.join('')}-${layer.key()}`;
}
