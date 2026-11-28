import * as THREE from 'three';
import type { MaterialPreset } from '../preset';
import { timberParams, type TimberStructure } from './params';
import { NOISE3 } from '../glsl/noise';
import { SOLID } from '../glsl/solid-core';
import { WOOD, SOLID_HEIGHT } from '../glsl/solid';
import { TIMBER_HEIGHT, TIMBER_COLOUR } from '../glsl/timber';
import { depthLayer } from '../depth/layer';
import { edit } from '../patch';

// Registered by the timber entry for `structure.type` "timber".
// Charred wood, burl, knotty pine, a plywood edge, cork, bark, bamboo and woven cane (glsl/timber.ts), worked out per
// pixel in the object's own coordinates as the solids are (solid/material.ts), the ring kinds on the solids' own
// wood(), with their relief and wear drawn by the shared depth layer. Injected into three's physical shader:
//  vertex                 the layer's displacement by the large relief (high tier, dense mesh);
//  after the base colour  march the relief, then the surface at the point found, given the pixel's footprint and the
//                         relief's cavity; the layer's wear;
//  roughness, metalness   the surface's own;
//  after the normal       tilted by the relief's slope;
//  lights                 self-shadow toward the key light, occlusion in the hollows (the layer);
//  after the material set the highlight stretched across the grain, the culm or the strip.
// Cost per pixel: one evaluation of the relief at the marched point and one for the cavity (glsl/timber.ts lists
// them), the colour one more of the kind and, for the ring kinds, wood(); on the high tier some 20 taps of the relief
// baked into a 3D map (depth/bake.ts). No passes besides the stage's shadow map.
export function addTimber(m: THREE.MeshPhysicalMaterial, preset: MaterialPreset, base: string, roughness: number) {
  const st = preset.structure as TimberStructure;
  const p = timberParams(st, base, roughness), w = p.wood;
  const prelude = `${p.defines.map((d) => `#define ${d}\n`).join('')}uniform vec3 uSolidC0, uSolidC1, uSolidC2, uSolidC3, uTmK0, uTmK1;\nuniform vec4 uSolidA, uSolidB, uSolidD, uTmA, uTmB;\nuniform float uSolidWrap;\n${NOISE3}`;
  const height = SOLID_HEIGHT + TIMBER_HEIGHT;
  const layer = depthLayer(m, preset.depth, preset.wear, { fn: 'timberHeight', prelude, height, space: 'object' });
  const uDepth = layer.uniforms.uDepth.value as THREE.Vector4;
  uDepth.x *= p.depth[0]; uDepth.y *= p.depth[1];
  Object.assign(layer.uniforms, {
    ...Object.fromEntries(w.colors.map((c, i) => [`uSolidC${i}`, { value: new THREE.Color(c) }])),
    uSolidA: { value: new THREE.Vector4(...w.a) },
    uSolidB: { value: new THREE.Vector4(...w.b) },
    uSolidD: { value: new THREE.Vector4(...w.d) },
    uSolidWrap: { value: 0 },
    uTmA: { value: new THREE.Vector4(...p.v[0]) },
    uTmB: { value: new THREE.Vector4(...p.v[1]) },
    uTmK0: { value: new THREE.Color(p.colors[0]) },
    uTmK1: { value: new THREE.Color(p.colors[1]) },
  });
  m.anisotropy = 1;
  if (w.clearcoat && !m.clearcoat) { m.clearcoat = w.clearcoat; m.clearcoatRoughness = 0.06; }
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, layer.uniforms);
    shader.vertexShader = layer.vertex(shader.vertexShader);
    const f = edit(shader.fragmentShader)
      .replace('#include <common>', `#include <common>
uniform mat4 modelMatrix;
${prelude}
${layer.pars}
${height}
${SOLID}
${WOOD}
${TIMBER_COLOUR}
${layer.frag}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float tmFace = gl_FrontFacing ? 1.0 : -1.0;
vec3 tmN = normalize(vNormal) * tmFace, tmPos = -vViewPosition;
vec3 tmDx = dFdx(tmPos), tmDy = dFdy(tmPos);
float tmCurv = (dot(dFdx(tmN), tmDx) + dot(dFdy(tmN), tmDy)) / max(dot(tmDx, tmDx) + dot(tmDy, tmDy), 1e-10);
float tmPx = max(length(dFdx(vDepthP)), length(dFdy(vDepthP)));
Depth dps = depthBegin(vDepthP, normalize(vDepthN) * tmFace, tmPx, smoothstep(4.0, 16.0, tmCurv), normalize(vViewPosition));
Solid sd = timber(dps.p, tmPx, saturate(max(dps.cav, 0.5 - 0.1 * tmCurv)));
depthWear(dps, sd.color, sd.rough, sd.metal);
diffuseColor.rgb = sd.color;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = sd.rough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = sd.metal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = depthNormal(dps, normal);')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
{
  vec3 along = mat3(viewMatrix) * mat3(modelMatrix) * sd.dir;
  along = normalize(along - normal * dot(along, normal) + 1e-5);
  material.anisotropyB = along;
  material.anisotropyT = cross(normal, along);
  material.anisotropy = sd.aniso;
  material.alphaT = mix(pow2(material.roughness), 1.0, pow2(sd.aniso));
}`);
    shader.fragmentShader = layer.fragment(f.text);
  };
  m.customProgramCacheKey = () => `timber-${p.defines.join('')}-${layer.key()}`;
}
