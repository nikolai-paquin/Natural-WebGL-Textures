import * as THREE from 'three';
import type { OrganicStructure } from '../organic';
import { organicParams } from './params';
import { NOISE, NOISE3 } from '../glsl/noise';
import { SOLID } from '../glsl/solid-core';
import { ORGANIC } from '../glsl/organic';
import { edit } from '../patch';

// Registered by the organic entry for leaf, petal and fruit (scales have their own, organic/scales.ts).
// Leaves, petals and fruit skin (organic.ts, params.ts, glsl/organic.ts), injected into three's physical shader:
//  vertex                 pass the UVs and the object-space position on;
//  after the base colour  run ogLeaf, ogPetal or ogFruit there;
//  roughness              scaled by the pattern's (veins and pits are duller than the cuticle between);
//  after the normal       tilt it by the height's screen-space slope (Mikkelsen 2010, solidBump), then finish the
//                         parts that change with the angle of view (below);
//  each direct light      also gather the light reaching the far side (sheets) or just past the shadow line (fruit);
//  before transmission    add that light back, through the pattern's `back` and in its `tint`.
// Thin-sheet translucency of leaves and petals follows Habel, Kusternig & Wimmer, "Physically Guided Real-Time
// Leaf Rendering" (Graphite 2007): a thin blade transmits light diffusely, so what a light behind gives the side one
// sees is a Lambert term on the back, max(0, -N.L), times the blade's transmittance; their transmittance comes from
// a measured thickness map, here from the vein pattern (veins are thicker and show dark against a lit blade).
// Fruit's warmth under the skin is wrap lighting's extra band past the terminator (Green, GPU Gems 2004, ch. 16).
// Velvet petals: the conical epidermal cells scatter towards grazing angles and look soft face-on, which is the
// asperity scattering of Koenderink & Pont, "The Secret of Velvety Skin" (2003): three's Charlie sheen (Estevez &
// Kulla 2017) plus a body colour that deepens face-on and lifts towards the silhouette, as the weave's pile does.
// A plum's bloom is a layer of wax rods: pale, rough and brighter towards grazing (the same asperity idea), its cover
// patchy where it has been rubbed off.
// Cost per pixel: the pattern (see glsl/organic.ts: at most 2 two-dimensional Worley searches, or 1 cell3 and an
// fbm3f), a bump from screen-space derivatives, a few arithmetic lines per light. No textures, no extra passes.
export function addOrganic(m: THREE.MeshPhysicalMaterial, st: OrganicStructure, base: string) {
  const p = organicParams(st, base);
  const uniforms: Record<string, { value: unknown }> = {
    uOgA: { value: new THREE.Vector4(...p.a) },
    uOgB: { value: new THREE.Vector4(...p.b) },
  };
  p.colors.forEach((c, i) => { uniforms[`uOgC${i}`] = { value: new THREE.Color(c) }; });
  if (p.sheen) { m.sheen = Math.max(m.sheen, p.sheen); m.sheenColor.set(p.sheenColor); m.sheenRoughness = st.type === 'petal' ? 0.35 : 0.8; }
  const fn = { leaf: 'ogLeaf', petal: 'ogPetal', fruit: 'ogFruit' }[st.type as 'leaf'];
  const DIFFUSE = 'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );';
  const pars = THREE.ShaderChunk.lights_physical_pars_fragment;
  const lit = pars.includes(DIFFUSE);
  // (sheets: the light on the far face; bodies: the band just past the shadow line that wrap lighting would add)
  const gather = p.sheet ? 'saturate(-dot(geometryNormal, directLight.direction))'
    : 'max(saturate((dot(geometryNormal, directLight.direction) + 0.6) / 1.6) - saturate(dot(geometryNormal, directLight.direction)), 0.0)';
  // (what changes with the angle of view: velvet, bloom)
  const view = st.type === 'petal' ? `
  float k = og.bloom;
  diffuseColor.rgb *= mix(1.0, 0.55 + 1.3 * pow2(1.0 - ogNV), k);`
    : st.type === 'fruit' ? `
  ogSheenK = og.bloom;
  diffuseColor.rgb = mix(diffuseColor.rgb, uOgC2 * (0.35 + 0.65 * pow2(1.0 - ogNV)), og.bloom * 0.6);
  roughnessFactor = mix(roughnessFactor, 0.7, og.bloom);`
    : '';
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = edit(shader.vertexShader)
      .replace('#include <common>', '#include <common>\nvarying vec3 vOgP;\nvarying vec2 vOgUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOgP = position; vOgUv = uv;').text;
    shader.fragmentShader = edit(shader.fragmentShader)
      .replace('#include <common>', `#include <common>
varying vec3 vOgP;
varying vec2 vOgUv;
uniform vec4 uOgA, uOgB;
uniform vec3 uOgC0, uOgC1, uOgC2, uOgC3, uOgC4;
vec3 ogLight;
float ogSheenK;
${NOISE}
${NOISE3}
${SOLID}
${ORGANIC}`)
      .replace('#include <lights_physical_pars_fragment>', lit ? pars.replace(DIFFUSE, `${DIFFUSE}\nogLight += directLight.color * ${gather};`) : '#include <lights_physical_pars_fragment>')
      .replace('#include <color_fragment>', `#include <color_fragment>
ogLight = vec3(0.0); ogSheenK = 1.0;
vec3 ogPos = -vViewPosition;
vec2 ogPx = vec2(max(length(dFdx(vOgUv)), length(dFdy(vOgUv))), max(length(dFdx(vOgP)), length(dFdy(vOgP))));
Organic og = ${fn}(vOgUv, vOgP, ogPx, uOgA, uOgB, uOgC0, uOgC1, uOgC2, uOgC3, uOgC4);
diffuseColor.rgb = og.color;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = saturate(roughnessFactor * og.rough);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
normal = solidBump(normal, ogPos, og.height);
{
  float ogNV = saturate(dot(normal, normalize(vViewPosition)));${view}
}`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
#ifdef USE_SHEEN
material.sheenColor *= ogSheenK;
#endif`)
      .replace('#include <transmission_fragment>', `#include <transmission_fragment>
totalDiffuse += ogLight * og.tint * og.back * 0.3 * RECIPROCAL_PI;`).text;
  };
  m.customProgramCacheKey = () => `organic-${st.type}${lit ? 'l' : ''}`;
}
