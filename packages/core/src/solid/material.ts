import * as THREE from 'three';
import type { MaterialPreset } from '../preset';
import type { SolidStructure } from '../solid';
import { solidParams } from './params';
import { NOISE3 } from '../glsl/noise';
import { SOLID } from '../glsl/solid-core';
import { STONE, WOOD, METAL, SOLID_HEIGHT } from '../glsl/solid';
import { EARTH_HEIGHT, EARTH_COLOUR } from '../glsl/earth';
import { FORGE_HEIGHT, FORGE_COLOUR } from '../glsl/forge';
import { SMUDGE } from '../glsl/smudge';
import { depthLayer } from '../depth/layer';
import { edit } from '../patch';

// Registered by the solid entry for stone, wood and metal.
// Stone, wood and metal (glsl/solid.ts), worked out per pixel from the point in the object's own coordinates, so the
// pattern is fixed to the object, has no seams and needs no UVs, with their relief and wear drawn by the shared depth
// layer (depth/layer.ts, glsl/depth.ts) from each structure's height function. Injected into three's physical shader:
//  vertex                 pass the object-space position and normal on; displace by the large relief (high tier,
//                         dense mesh);
//  after the base colour  march the relief (parallax, high tier), then run stone(), wood() or metal() at the point
//                         found, given the pixel's footprint and the relief's cavity, and lay the wear over it;
//  roughness, metalness   take the solid's own, as worn;
//  after the normal       tilt it by the relief's slope;
//  lights                 self-shadow toward the key light; occlusion in the hollows;
//  after the material set aim the anisotropic highlight across the grain or brushing.
// Marble's subsurface softness is wrap lighting (Green, "Real-Time Approximations to Subsurface Scattering", GPU Gems
// 2004, ch. 16): the diffuse term of each direct light is taken from (N.L + w) / (1 + w) instead of N.L, so light
// reaches a little past the shadow line, as it does where it scatters a few millimetres into the stone. It is the only
// change to three's lighting code, and is skipped if three renames the line it replaces.
// Cost per pixel (an fbm3f is 5 vnoise3, a vnoise3 8 hashes, an 8-cell search 32): the colour, marble 4 fbm3f;
// granite 1 fbm3f and a search; slate 3 fbm3f and a vnoise3; wood 3 fbm3f and 5 vnoise3; metal up to 3 fbm3f,
// 4 vnoise3 and a search; plus the depth layer's one height evaluation at the marched point (granite's crystal search shared
// with the colour) and, on the high tier, some 20 taps of the relief baked into a 3D map over the mesh's box (its costs
// are in glsl/depth.ts; the map in depth/bake.ts, drawn once when the material is first shown or its relief changes).
// No extra passes besides the stage's shadow map.
export function addSolid(m: THREE.MeshPhysicalMaterial, preset: MaterialPreset, base: string, roughness: number) {
  const st = preset.structure as SolidStructure;
  const p = solidParams(st, base, roughness);
  // (stone's newer parts, glsl/earth.ts, only when the preset uses them: older stones compile as they always have)
  const ex = p.ex, exOn = !!ex?.defines.length, mx = p.mx;
  // (metal's newer parts, glsl/forge.ts, likewise)
  const prelude = `uniform vec3 uSolidC0, uSolidC1, uSolidC2, uSolidC3;\nuniform vec4 uSolidA, uSolidB, uSolidD;\nuniform float uSolidWrap;\n${NOISE3}` +
    (exOn ? `${ex!.defines.map((d) => `#define ${d}\n`).join('')}uniform vec4 uStE, uStF, uStG, uStH, uStI, uStJ;\nuniform vec3 uStK0, uStK1, uStK2, uStK3, uStK4, uStK5;\n` : '') +
    (mx ? `${mx.defines.map((d) => `#define ${d}\n`).join('')}uniform vec4 uMtE, uMtF, uMtG, uMtH;\nuniform vec3 uMtK0;\n` : '');
  const height = exOn ? EARTH_HEIGHT + SOLID_HEIGHT : mx ? FORGE_HEIGHT + SOLID_HEIGHT : SOLID_HEIGHT;
  // (hammered metal still mostly bare: its bright dimples show a screen-space slope's blocks, so it pays for the exact one;
  // under a matte patina they do not show; a mirror-polished metal, chrome, and gold leaf's fine seams and creases show them too)
  const hm = st as { hammer?: number; patina?: number; leaf?: number };
  const smooth = st.type === 'metal' && (((hm.hammer ?? 0) > 0 && (hm.patina ?? 0) < 0.5) || roughness < 0.12 || (hm.leaf ?? 0) > 0);
  const layer = depthLayer(m, preset.depth, preset.wear, { fn: `${st.type}Height`, prelude, height, space: 'object', smooth });
  const uniforms = {
    uSolidC0: { value: new THREE.Color(p.colors[0]) },
    uSolidC1: { value: new THREE.Color(p.colors[1]) },
    uSolidC2: { value: new THREE.Color(p.colors[2]) },
    uSolidC3: { value: new THREE.Color(p.colors[3]) },
    uSolidA: { value: new THREE.Vector4(...p.a) },
    uSolidB: { value: new THREE.Vector4(...p.b) },
    uSolidD: { value: new THREE.Vector4(...p.d) },
    uSolidWrap: { value: p.wrap },
    ...layer.uniforms,
    ...(ex ? Object.fromEntries([
      ...'EFGHIJ'.split('').map((k, i) => [`uSt${k}`, { value: new THREE.Vector4(...ex.v[i]) }]),
      ...ex.colors.map((c, i) => [`uStK${i}`, { value: new THREE.Color(c) }]),
    ]) : {}),
    ...(mx ? Object.fromEntries([
      ...'EFGH'.split('').map((k, i) => [`uMt${k}`, { value: new THREE.Vector4(...mx.v[i]) }]),
      ['uMtK0', { value: new THREE.Color(mx.colors[0]) }],
    ]) : {}),
  };
  const aniso = st.type !== 'stone';
  if (aniso) m.anisotropy = 1;
  if (p.clearcoat && !m.clearcoat) { m.clearcoat = p.clearcoat; m.clearcoatRoughness = 0.06; }
  const fn = st.type === 'stone' ? STONE : st.type === 'wood' ? WOOD : METAL;
  const DIFFUSE = 'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );';
  const pars = THREE.ShaderChunk.lights_physical_pars_fragment;
  const wrapped = p.wrap > 0 && pars.includes(DIFFUSE);
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = layer.vertex(shader.vertexShader);
    let f = edit(shader.fragmentShader)
      .replace('#include <common>', `#include <common>
uniform mat4 modelMatrix;
${prelude}
${layer.pars}
${height}
${SOLID}
${exOn ? EARTH_COLOUR : ''}
${mx?.defines.includes('MT_SMUDGE') ? SMUDGE : ''}
${mx ? FORGE_COLOUR : ''}
${fn}
${layer.frag}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float sdFace = gl_FrontFacing ? 1.0 : -1.0;
vec3 sdN = normalize(vNormal) * sdFace, sdPos = -vViewPosition;
vec3 sdDx = dFdx(sdPos), sdDy = dFdy(sdPos);
float sdCurv = (dot(dFdx(sdN), sdDx) + dot(dFdy(sdN), sdDy)) / max(dot(sdDx, sdDx) + dot(sdDy, sdDy), 1e-10);
float sdPx = max(length(dFdx(vDepthP)), length(dFdy(vDepthP)));
// (the mesh's own convexity, for chips and rubbed edges: a slab's rounded edge is convex, its face is not)
Depth dps = depthBegin(vDepthP, normalize(vDepthN) * sdFace, sdPx, smoothstep(4.0, 16.0, sdCurv), normalize(vViewPosition));
Solid sd = ${st.type}(dps.p, sdPx, saturate(max(dps.cav, 0.5 - 0.1 * sdCurv)), uSolidC0, uSolidC1, uSolidC2, uSolidC3, uSolidA, uSolidB, uSolidD);
${mx ? 'metalEx(sd, dps.p, sdPx, saturate(max(dps.cav, 0.5 - 0.1 * sdCurv)), saturate(dot(sdN, normalize(vViewPosition))));' : ''}
depthWear(dps, sd.color, sd.rough, sd.metal);
diffuseColor.rgb = sd.color;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = sd.rough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = sd.metal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = depthNormal(dps, normal);');
    if (aniso) f = f.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
{
  vec3 along = mat3(viewMatrix) * mat3(modelMatrix) * sd.dir;
  along = normalize(along - normal * dot(along, normal) + 1e-5);
  // (three stretches its highlight along anisotropyT: across the grain or the brushing)
  material.anisotropyB = along;
  material.anisotropyT = cross(normal, along);
  material.anisotropy = sd.aniso;
  material.alphaT = mix(pow2(material.roughness), 1.0, pow2(sd.aniso));
}`);
    // (a translucent stone, jade or alabaster, also lets light through toward the viewer: Barré-Brisebois & Bouchard,
    // "Approximating Translucency for a Fast, Cheap and Convincing Subsurface Scattering Look", GDC 2011: the view
    // against the light bent by the normal, raised to a power, with a constant thickness)
    const glow = ex?.translucency ? `reflectedLight.directDiffuse += directLight.color * diffuseBRDF * ${(ex.translucency * 4).toFixed(3)} * pow(saturate(dot(geometryViewDir, -normalize(directLight.direction + geometryNormal * 0.5))), 3.0);\n` : '';
    if (wrapped) f = f.replace('#include <lights_physical_pars_fragment>', pars.replace(DIFFUSE,
      'float sdWrap = saturate((dot(geometryNormal, directLight.direction) + uSolidWrap) / (1.0 + uSolidWrap));\n' + glow +
      'reflectedLight.directDiffuse += (dotNL > 1e-4 ? irradiance / dotNL : directLight.color) * sdWrap * diffuseBRDF * ( 1.0 - F );'));
    shader.fragmentShader = layer.fragment(f.text);
  };
  m.customProgramCacheKey = () => `solid-${st.type}${wrapped ? 'w' : ''}${ex ? `-${ex.defines.join('')}${ex.translucency}` : ''}${mx ? `-${mx.defines.join('')}` : ''}-${layer.key()}`;
}
