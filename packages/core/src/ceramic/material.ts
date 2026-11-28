import * as THREE from 'three';
import type { MaterialPreset } from '../preset';
import { ceramicParams, type CeramicStructure } from './params';
import { NOISE3 } from '../glsl/noise';
import { SOLID } from '../glsl/solid-core';
import { CERAMIC_HEIGHT, CERAMIC_COLOUR } from '../glsl/ceramic';
import { depthLayer } from '../depth/layer';
import { edit } from '../patch';

// Registered by the ceramic entry for clay and glaze.
// Fired clay and glaze (glsl/ceramic.ts), worked out per pixel in the object's own coordinates as the stones are
// (solid/material.ts), with their relief and wear drawn by the shared depth layer. Injected into three's physical shader:
//  vertex                 the layer's displacement by the large relief (high tier, dense mesh);
//  after the base colour  march the relief, then the body and the glaze at the point found, given the pixel's
//                         footprint, the relief's cavity and edges (where the glaze pools and breaks thin), the mesh's
//                         convexity and the angle seen (for the lustre's interference colour); the layer's wear;
//  roughness, metalness   the glaze's or the bare clay's, the lustre metallic;
//  after the normal       tilted by the relief's slope;
//  lights                 self-shadow toward the key light, occlusion in the hollows (the layer).
// Cost per pixel: one evaluation of the relief at the marched point, shared with the colour (cached), and one more for
// the cavity: 2 octave sums, plus an 8-cell search each for grog, drag marks, pinholes and two for crackle where the
// preset has them; the colour adds about 6 fbm3f. On the high tier the march and the self-shadow read the relief
// baked into a 3D map (depth/bake.ts). No passes besides the stage's shadow map.
export function addCeramic(m: THREE.MeshPhysicalMaterial, preset: MaterialPreset, base: string, roughness: number) {
  const st = preset.structure as CeramicStructure;
  const p = ceramicParams(st, base, roughness);
  const prelude = `${p.defines.map((d) => `#define ${d}\n`).join('')}uniform vec4 uCeA, uCeB, uCeC, uCeD, uCeE;\nuniform vec3 uCeC0, uCeC1, uCeC2, uCeC3, uCeC4, uCeC5;\n${NOISE3}`;
  const layer = depthLayer(m, preset.depth, preset.wear, { fn: `${st.type}Height`, prelude, height: CERAMIC_HEIGHT, space: 'object' });
  Object.assign(layer.uniforms, Object.fromEntries([
    ...p.v.map((v, i) => [`uCe${'ABCDE'[i]}`, { value: new THREE.Vector4(...v) }]),
    ...p.colors.map((c, i) => [`uCeC${i}`, { value: new THREE.Color(c) }]),
  ]));
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, layer.uniforms);
    shader.vertexShader = layer.vertex(shader.vertexShader);
    const f = edit(shader.fragmentShader)
      .replace('#include <common>', `#include <common>
${prelude}
${layer.pars}
${CERAMIC_HEIGHT}
${SOLID}
${CERAMIC_COLOUR}
${layer.frag}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float ceFace = gl_FrontFacing ? 1.0 : -1.0;
vec3 ceN = normalize(vNormal) * ceFace, cePos = -vViewPosition;
vec3 ceDx = dFdx(cePos), ceDy = dFdy(cePos);
float ceCurv = (dot(dFdx(ceN), ceDx) + dot(dFdy(ceN), ceDy)) / max(dot(ceDx, ceDx) + dot(ceDy, ceDy), 1e-10);
float cePx = max(length(dFdx(vDepthP)), length(dFdy(vDepthP)));
Depth dps = depthBegin(vDepthP, normalize(vDepthN) * ceFace, cePx, smoothstep(4.0, 16.0, ceCurv), normalize(vViewPosition));
Solid ce = ceramicColour(dps.p, cePx, saturate(max(dps.cav, 0.5 - 0.1 * ceCurv)), dps.edge, saturate(dot(ceN, normalize(vViewPosition))));
depthWear(dps, ce.color, ce.rough, ce.metal);
diffuseColor.rgb = ce.color;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = ce.rough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = ce.metal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = depthNormal(dps, normal);');
    shader.fragmentShader = layer.fragment(f.text);
  };
  m.customProgramCacheKey = () => `ceramic-${st.type}-${p.defines.join('')}-${layer.key()}`;
}
