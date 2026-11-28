import * as THREE from 'three';
import type { MaterialPreset } from '../preset';
import { natureParams, type NatureStructure } from './params';
import { NOISE3 } from '../glsl/noise';
import { SOLID } from '../glsl/solid-core';
import { NATURE_HEIGHT, NATURE_COLOUR } from '../glsl/nature';
import { depthLayer } from '../depth/layer';
import { edit } from '../patch';

// Registered by the nature entry for "nature".
// Feathers, moss, beetle shell, lichen, coral, seashell, butterfly wing, horn, bone, eggshell and citrus flesh
// (glsl/nature.ts), worked out per pixel in the object's own coordinates as the coatings are, with their relief and
// wear drawn by the shared depth layer. Injected into three's physical shader:
//  vertex                 the layer's displacement by the large relief (high tier, dense mesh);
//  after the base colour  march the relief, then the colour, roughness and metal at the point found; the structural
//                         colour's normal turned into view space; the layer's wear;
//  after the normal       tilted by the relief's slope;
//  lights                 diffuse light wrapped past the shadow line for the translucent kinds (moss, horn, egg, citrus:
//                         Green, GPU Gems 2004, ch. 16); for the structurally coloured kinds (feather, beetle, wing,
//                         nacre on a worn shell) each direct light adds a lobe whose colour is the multilayer's
//                         reflection at that light's half angle, so the colour moves with the light;
//                         self-shadow and occlusion (the layer);
//  after the material set a feather's barbs and a horn's streaks draw the highlight out across them (three's
//                         anisotropy, turned per pixel).
// Cost per pixel: one evaluation of the kind's shapes at the marched point and one for the cavity (each kind one to
// three cell searches and a few vnoise3; feathers up to twelve shape tests), the colour reusing the first. On the high
// tier the march and the self-shadow read the relief baked into a 3D map (depth/bake.ts). No passes besides the
// stage's shadow map.
export function addNature(m: THREE.MeshPhysicalMaterial, preset: MaterialPreset, base: string, roughness: number) {
  const st = preset.structure as NatureStructure;
  const p = natureParams(st, base, roughness);
  const prelude = `#define ${p.define}\nuniform vec4 uNaA, uNaB, uNaC, uNaD;\nuniform vec3 uNaK0, uNaK1, uNaK2;\n${NOISE3}`;
  const layer = depthLayer(m, preset.depth, preset.wear, { fn: 'natureHeight', prelude, height: NATURE_HEIGHT, space: 'object' });
  Object.assign(layer.uniforms, Object.fromEntries([
    ...p.v.map((v, i) => [`uNa${'ABCD'[i]}`, { value: new THREE.Vector4(...v) }]),
    ...p.colors.map((c, i) => [`uNaK${i}`, { value: new THREE.Color(c) }]),
  ]));
  if (p.clearcoat && !m.clearcoat) { m.clearcoat = p.clearcoat; m.clearcoatRoughness = 0.06; }
  if (p.sheen && !m.sheen) { m.sheen = p.sheen; m.sheenColor.set(base).lerp(new THREE.Color(1, 1, 1), 0.3); m.sheenRoughness = 0.5; }
  if (p.aniso) m.anisotropy = 1;
  const DIFFUSE = 'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );';
  const pars = THREE.ShaderChunk.lights_physical_pars_fragment;
  const lit = pars.includes(DIFFUSE) && (p.lobe || p.v[2][3] > 0);
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, layer.uniforms);
    shader.vertexShader = layer.vertex(shader.vertexShader);
    let f = edit(shader.fragmentShader)
      .replace('#include <common>', `#include <common>
${prelude}
${layer.pars}
${NATURE_HEIGHT}
${SOLID}
${NATURE_COLOUR}
${layer.frag}`)
      .replace('#include <lights_physical_pars_fragment>', lit ? pars.replace(DIFFUSE, `{
  float naWrapNL = saturate((dot(geometryNormal, directLight.direction) + uNaC.w) / (1.0 + uNaC.w));
  reflectedLight.directDiffuse += (dotNL > 1e-4 ? irradiance / dotNL : directLight.color) * naWrapNL * diffuseBRDF * ( 1.0 - F );
  reflectedLight.directSpecular += directLight.color * saturate(dotNL * 4.0) * naFlash(directLight.direction, geometryViewDir);
}`) : '#include <lights_physical_pars_fragment>')
      .replace('#include <color_fragment>', `#include <color_fragment>
float naFace = gl_FrontFacing ? 1.0 : -1.0;
vec3 naN = normalize(vNormal) * naFace, naPos = -vViewPosition;
vec3 naDx = dFdx(naPos), naDy = dFdy(naPos);
float naCurv = (dot(dFdx(naN), naDx) + dot(dFdy(naN), naDy)) / max(dot(naDx, naDx) + dot(naDy, naDy), 1e-10);
float naPx = max(length(dFdx(vDepthP)), length(dFdy(vDepthP)));
Depth dps = depthBegin(vDepthP, normalize(vDepthN) * naFace, naPx, smoothstep(4.0, 16.0, naCurv), normalize(vViewPosition));
Solid na = natureColour(dps.p, naPx, saturate(max(dps.cav, 0.5 - 0.1 * naCurv)), dps.n, dpToObject(normalize(vViewPosition)));
naGn = normalize(normalMatrix * naGn);
depthWear(dps, na.color, na.rough, na.metal);
diffuseColor.rgb = na.color;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = na.rough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = na.metal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = depthNormal(dps, normal);');
    if (p.aniso) f = f.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
{
  vec3 along = normalMatrix * na.dir;
  along = normalize(along - normal * dot(along, normal) + 1e-5);
  material.anisotropyB = along;
  material.anisotropyT = cross(normal, along);
  material.anisotropy = na.aniso;
  material.alphaT = mix(pow2(material.roughness), 1.0, pow2(na.aniso));
}`);
    shader.fragmentShader = layer.fragment(f.text);
  };
  m.customProgramCacheKey = () => `nature-${p.define}${lit ? 'l' : ''}${p.aniso ? 'a' : ''}-${layer.key()}`;
}
