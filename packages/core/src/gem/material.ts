import * as THREE from 'three';
import type { MaterialPreset } from '../preset';
import { gemParams, type GemStructure } from './params';
import { NOISE3 } from '../glsl/noise';
import { SOLID } from '../glsl/solid-core';
import { GEM_HEIGHT, GEM_COLOUR } from '../glsl/gem';
import { FILM } from '../glsl/film';
import { depthLayer } from '../depth/layer';
import { edit } from '../patch';

// Registered by the gem entry for "gem".
// Gems and shell (glsl/gem.ts), worked out per pixel in the object's own coordinates as the stones are, with their
// relief and wear drawn by the shared depth layer. Injected into three's physical shader:
//  vertex                 the layer's displacement by the large relief (high tier, dense mesh);
//  after the base colour  march the relief, then the body colour and the optics at the point found (the layers' or
//                         lattice's normal, the fibres' direction, the film's thickness), turned into view space; the
//                         layer's wear;
//  roughness              the polished face's, roughened where the face is natural;
//  after the normal       tilted by the relief's slope;
//  lights                 each direct light adds the kind's flash (gmFlash) as a specular term, after three's own,
//                         so it moves with the light; diffuse light wraps past the shadow line and glows through thin
//                         parts for translucent kinds (Green, GPU Gems 2004, ch. 16; Barre-Brisebois & Bouchard, GDC
//                         2011, as for jade); the room's light adds the flash once more along the mirror direction, so
//                         the stone is not dead between lamps; self-shadow and occlusion (the layer).
// Cost per pixel: one evaluation of the relief at the marched point and one for the cavity (2 octave sums and, for
// opal, labradorite and malachite, an 8-cell search), the colour one more search and up to 3 fbm3f; then per light a
// pow and a few dot products (opal: 7 exps). On the high tier the march and the self-shadow read the relief baked into
// a 3D map (depth/bake.ts). No passes besides the stage's shadow map.
export function addGem(m: THREE.MeshPhysicalMaterial, preset: MaterialPreset, base: string, roughness: number) {
  const st = preset.structure as GemStructure;
  const p = gemParams(st, base, roughness);
  const prelude = `#define ${p.define}\nuniform vec4 uGmA, uGmB, uGmC, uGmD;\nuniform vec3 uGmC0, uGmC1, uGmC2;\n${NOISE3}`;
  const layer = depthLayer(m, preset.depth, preset.wear, { fn: 'gemHeight', prelude, height: GEM_HEIGHT, space: 'object' });
  Object.assign(layer.uniforms, Object.fromEntries([
    ...p.v.map((v, i) => [`uGm${'ABCD'[i]}`, { value: new THREE.Vector4(...v) }]),
    ...p.colors.map((c, i) => [`uGmC${i}`, { value: new THREE.Color(c) }]),
  ]));
  m.metalness = 0;
  if (p.sheen) { m.sheen = Math.max(m.sheen, p.sheen); m.sheenColor.set(p.colors[1]); m.sheenRoughness = 0.5; }
  const DIFFUSE = 'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );';
  const pars = THREE.ShaderChunk.lights_physical_pars_fragment;
  const lit = pars.includes(DIFFUSE);
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, layer.uniforms);
    shader.vertexShader = layer.vertex(shader.vertexShader);
    const f = edit(shader.fragmentShader)
      .replace('#include <common>', `#include <common>
${prelude}
${layer.pars}
${GEM_HEIGHT}
${SOLID}
${FILM}
${GEM_COLOUR}
${layer.frag}`)
      .replace('#include <lights_physical_pars_fragment>', lit ? pars.replace(DIFFUSE, `{
  float gmWrapNL = saturate((dot(geometryNormal, directLight.direction) + uGmC.x * 0.7) / (1.0 + uGmC.x * 0.7));
  reflectedLight.directDiffuse += (dotNL > 1e-4 ? irradiance / dotNL : directLight.color) * gmWrapNL * diffuseBRDF * ( 1.0 - F );
  reflectedLight.directDiffuse += directLight.color * diffuseBRDF * uGmC.x * 2.1 * pow(saturate(dot(geometryViewDir, -normalize(directLight.direction + geometryNormal * 0.5))), 3.0);
  reflectedLight.directSpecular += directLight.color * saturate(dotNL * 4.0) * gmFlash(directLight.direction, geometryViewDir);
}`) : '#include <lights_physical_pars_fragment>')
      .replace('#include <color_fragment>', `#include <color_fragment>
float gmFace = gl_FrontFacing ? 1.0 : -1.0;
vec3 gmN = normalize(vNormal) * gmFace, gmPos = -vViewPosition;
vec3 gmDx = dFdx(gmPos), gmDy = dFdy(gmPos);
float gmCurv = (dot(dFdx(gmN), gmDx) + dot(dFdy(gmN), gmDy)) / max(dot(gmDx, gmDx) + dot(gmDy, gmDy), 1e-10);
float gmPx = max(length(dFdx(vDepthP)), length(dFdy(vDepthP)));
Depth dps = depthBegin(vDepthP, normalize(vDepthN) * gmFace, gmPx, smoothstep(4.0, 16.0, gmCurv), normalize(vViewPosition));
Solid gm = gemColour(dps.p, gmPx, saturate(max(dps.cav, 0.5 - 0.1 * gmCurv)), dps.n, dpToObject(normalize(vViewPosition)));
// (the optics into view space, where three's lights are)
gmLn = normalize(normalMatrix * gmLn);
gmT = normalize(normalMatrix * gmT);
float gmMetal = 0.0;
depthWear(dps, gm.color, gm.rough, gmMetal);
diffuseColor.rgb = gm.color;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gm.rough;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = depthNormal(dps, normal);')
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
#if defined( USE_ENVMAP ) && defined( STANDARD )
{
  // (the room's light, from the mirror direction: the flash a soft panel behind the viewer would give)
  vec3 gmR = reflect(-geometryViewDir, geometryNormal);
  reflectedLight.indirectSpecular += 0.25 * gmFlash(gmR, geometryViewDir) * getIBLRadiance(geometryViewDir, geometryNormal, 0.4) / (0.016 * uGmA.z + 0.05);
}
#endif`);
    shader.fragmentShader = layer.fragment(f.text);
  };
  m.customProgramCacheKey = () => `gem-${p.define}${lit ? 'l' : ''}-${layer.key()}`;
}
