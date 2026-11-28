import * as THREE from 'three';
import type { MaterialPreset } from '../preset';
import { masonryParams, type MasonryStructure } from './params';
import { NOISE3 } from '../glsl/noise';
import { SOLID } from '../glsl/solid-core';
import { MASONRY_HEIGHT, MASONRY_COLOUR } from '../glsl/masonry';
import { depthLayer } from '../depth/layer';
import { edit } from '../patch';

// Registered by the masonry entry for "masonry".
// Bricks in bond, setts, flagstones, pebbles, gravel, tiles, zellige, mosaic and roof slates (glsl/masonry.ts),
// worked out per pixel in the object's own coordinates as the stones are, with their relief (the units standing out
// of their joints, each at its own tilt) and wear drawn by the shared depth layer. Injected into three's physical
// shader:
//  vertex                 the layer's displacement by the large relief (high tier, dense mesh);
//  after the base colour  march the relief, then the colour and roughness at the point found; the layer's wear;
//  after the normal       tilted by the relief's slope;
//  lights                 self-shadow toward the key light and occlusion in the joints (the layer).
// Cost per pixel: one evaluation of the layout at the marched point (a bond is arithmetic; setts and mosaic three
// hashes; flagstones two 9-cell passes; pebbles one 9-cell pass, gravel two with five planes each) and a few
// vnoise3, the colour reusing it, and one more for the cavity. On the high tier the march and the self-shadow read
// the relief baked into a 3D map (depth/bake.ts). No passes besides the stage's shadow map.
export function addMasonry(m: THREE.MeshPhysicalMaterial, preset: MaterialPreset, base: string, roughness: number) {
  const st = preset.structure as MasonryStructure;
  const p = masonryParams(st, base, roughness);
  const prelude = `#define ${p.define}\nuniform vec4 uMsA, uMsB, uMsC, uMsD;\nuniform vec3 uMsK0, uMsK1, uMsK2, uMsK3, uMsJ;\n${NOISE3}`;
  const layer = depthLayer(m, preset.depth, preset.wear, { fn: 'masonryHeight', prelude, height: MASONRY_HEIGHT, space: 'object' });
  Object.assign(layer.uniforms, Object.fromEntries([
    ...p.v.map((v, i) => [`uMs${'ABCD'[i]}`, { value: new THREE.Vector4(...v) }]),
    ...p.colors.map((c, i) => [i < 4 ? `uMsK${i}` : 'uMsJ', { value: new THREE.Color(c) }]),
  ]));
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, layer.uniforms);
    shader.vertexShader = layer.vertex(shader.vertexShader);
    const f = edit(shader.fragmentShader)
      .replace('#include <common>', `#include <common>
${prelude}
${layer.pars}
${MASONRY_HEIGHT}
${SOLID}
${MASONRY_COLOUR}
${layer.frag}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float msFace = gl_FrontFacing ? 1.0 : -1.0;
vec3 msNv = normalize(vNormal) * msFace, msPos = -vViewPosition;
vec3 msDx = dFdx(msPos), msDy = dFdy(msPos);
float msCurv = (dot(dFdx(msNv), msDx) + dot(dFdy(msNv), msDy)) / max(dot(msDx, msDx) + dot(msDy, msDy), 1e-10);
float msPx = max(length(dFdx(vDepthP)), length(dFdy(vDepthP)));
Depth dps = depthBegin(vDepthP, normalize(vDepthN) * msFace, msPx, smoothstep(4.0, 16.0, msCurv), normalize(vViewPosition));
Solid ms = masonryColour(dps.p, msPx, saturate(max(dps.cav, 0.5 - 0.1 * msCurv)), dps.n, dpToObject(normalize(vViewPosition)));
depthWear(dps, ms.color, ms.rough, ms.metal);
diffuseColor.rgb = ms.color;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = ms.rough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = ms.metal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = depthNormal(dps, normal);');
    shader.fragmentShader = layer.fragment(f.text);
  };
  m.customProgramCacheKey = () => `masonry-${p.define}-${layer.key()}`;
}
