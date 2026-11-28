import * as THREE from 'three';
import type { MaterialPreset } from '../preset';
import { coatingParams, type CoatingStructure } from './params';
import { NOISE3 } from '../glsl/noise';
import { SOLID } from '../glsl/solid-core';
import { COATING_HEIGHT, COATING_COLOUR } from '../glsl/coating';
import { depthLayer } from '../depth/layer';
import { edit } from '../patch';

// Registered by the coating entry for "coating".
// Paint, weather and made surfaces (glsl/coating.ts), worked out per pixel in the object's own coordinates as the
// stones are, with their relief and wear drawn by the shared depth layer. Injected into three's physical shader:
//  vertex                 the layer's displacement by the large relief (high tier, dense mesh);
//  after the base colour  march the relief, then the colour, roughness and metal at the point found, and the glint's
//                         facet turned into view space; the layer's wear;
//  after the normal       tilted by the relief's slope (a clear coat keeps the mesh's own, level normal);
//  lights                 diffuse light wrapped past the shadow line for the scattering kinds (snow, limewash, soft
//                         plastic, neoprene: Green, GPU Gems 2004, ch. 16); for the glinting kinds (snow's grains,
//                         lacquer's flakes, the metal under clear enamel) each direct light adds a sharp lobe about the
//                         facet's normal, after three's own specular, so glints move with the light; self-shadow and
//                         occlusion (the layer);
//  after the material set carbon fibre's highlight drawn out along each tow (three's anisotropy, turned per pixel).
// Cost per pixel: one evaluation of the kind's shapes at the marched point and one for the cavity (impasto: 18
// strokes; the others an 8-cell search or two and a few vnoise3), the colour reusing the first; snow, lacquer and
// enamel one more cell search for the glint. On the high tier the march and the self-shadow read the relief baked
// into a 3D map (depth/bake.ts). No passes besides the stage's shadow map.
export function addCoating(m: THREE.MeshPhysicalMaterial, preset: MaterialPreset, base: string, roughness: number) {
  const st = preset.structure as CoatingStructure;
  const p = coatingParams(st, base, roughness);
  const prelude = `#define ${p.define}\nuniform vec4 uCoA, uCoB, uCoC;\nuniform vec3 uCoK0, uCoK1, uCoK2;\n${NOISE3}`;
  const layer = depthLayer(m, preset.depth, preset.wear, { fn: 'coatingHeight', prelude, height: COATING_HEIGHT, space: 'object' });
  Object.assign(layer.uniforms, Object.fromEntries([
    ...p.v.map((v, i) => [`uCo${'ABC'[i]}`, { value: new THREE.Vector4(...v) }]),
    ...p.colors.map((c, i) => [`uCoK${i}`, { value: new THREE.Color(c) }]),
  ]));
  if (p.clearcoat && !m.clearcoat) { m.clearcoat = p.clearcoat; m.clearcoatRoughness = 0.04; }
  if (p.sheen && !m.sheen) { m.sheen = p.sheen; m.sheenColor.set(base).lerp(new THREE.Color(1, 1, 1), 0.3); m.sheenRoughness = 0.55; }
  const carbon = p.define === 'CO_CARBON';
  if (carbon) m.anisotropy = 1;
  const DIFFUSE = 'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );';
  const pars = THREE.ShaderChunk.lights_physical_pars_fragment;
  const lit = pars.includes(DIFFUSE) && (p.glint || p.v[2][3] > 0);
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, layer.uniforms);
    shader.vertexShader = layer.vertex(shader.vertexShader);
    let f = edit(shader.fragmentShader)
      .replace('#include <common>', `#include <common>
${prelude}
${layer.pars}
${COATING_HEIGHT}
${SOLID}
${COATING_COLOUR}
${layer.frag}`)
      .replace('#include <lights_physical_pars_fragment>', lit ? pars.replace(DIFFUSE, `{
  float coWrapNL = saturate((dot(geometryNormal, directLight.direction) + uCoC.w) / (1.0 + uCoC.w));
  reflectedLight.directDiffuse += (dotNL > 1e-4 ? irradiance / dotNL : directLight.color) * coWrapNL * diffuseBRDF * ( 1.0 - F );
  reflectedLight.directSpecular += directLight.color * saturate(dotNL * 4.0) * coFlash(directLight.direction, geometryViewDir);
}`) : '#include <lights_physical_pars_fragment>')
      .replace('#include <color_fragment>', `#include <color_fragment>
float coFace = gl_FrontFacing ? 1.0 : -1.0;
vec3 coN = normalize(vNormal) * coFace, coPos = -vViewPosition;
vec3 coDx = dFdx(coPos), coDy = dFdy(coPos);
float coCurv = (dot(dFdx(coN), coDx) + dot(dFdy(coN), coDy)) / max(dot(coDx, coDx) + dot(coDy, coDy), 1e-10);
float coPx = max(length(dFdx(vDepthP)), length(dFdy(vDepthP)));
Depth dps = depthBegin(vDepthP, normalize(vDepthN) * coFace, coPx, smoothstep(4.0, 16.0, coCurv), normalize(vViewPosition));
Solid co = coatingColour(dps.p, coPx, saturate(max(dps.cav, 0.5 - 0.1 * coCurv)), dps.n, dpToObject(normalize(vViewPosition)));
coGn = normalize(normalMatrix * coGn);
depthWear(dps, co.color, co.rough, co.metal);
diffuseColor.rgb = co.color;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = co.rough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = co.metal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = depthNormal(dps, normal);');
    if (carbon) f = f.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
{
  vec3 along = normalMatrix * co.dir;
  along = normalize(along - normal * dot(along, normal) + 1e-5);
  material.anisotropyB = along;
  material.anisotropyT = cross(normal, along);
  material.anisotropy = co.aniso;
  material.alphaT = mix(pow2(material.roughness), 1.0, pow2(co.aniso));
}`);
    shader.fragmentShader = layer.fragment(f.text);
  };
  m.customProgramCacheKey = () => `coating-${p.define}${lit ? 'l' : ''}-${layer.key()}`;
}
