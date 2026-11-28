import * as THREE from 'three';
import type { MaterialPreset } from '../preset';
import type { SheetStructure } from '../sheet';
import { sheetParams } from './params';
import { NOISE, NOISE3 } from '../glsl/noise';
import { SOLID } from '../glsl/solid-core';
import { SHEET_HEIGHT, SHEET_COLOUR } from '../glsl/sheet';
import { depthLayer } from '../depth/layer';
import { edit } from '../patch';

// Registered by the sheet entry for paper and leather.
// Paper and leather (glsl/sheet.ts), worked out in the mesh's UVs as cloth and scales are, with their relief and wear
// drawn by the shared depth layer (depth/layer.ts, glsl/depth.ts) from each type's height. The UVs' frame is worked
// out per pixel from the derivatives of the position and the UVs (Schüler, "Normal Mapping without Precomputed
// Tangents", ShaderX5 2006), so any mesh with UVs will do. Injected into three's physical shader:
//  vertex                 the layer's displacement by the large relief (high tier, dense mesh);
//  after the normal       the frame; the deckle's cut; march the relief; the sheet's colour, roughness and metalness
//                         at the point found, the layer's wear over them; the normal from the relief;
//  after the material set a nap (suede, nubuck) takes away the gloss: its fibres scatter the light, they do not mirror it;
//  lights                 self-shadow toward the key light and occlusion in the hollows (the layer); light carried
//                         through a thin sheet as diffuse wrap (Green, "Real-Time Approximations to Subsurface
//                         Scattering", GPU Gems 2004, ch. 16: N.L + w over 1 + w), as the solids' marble does.
// Patent leather's deep coat is three's clear coat (surface.clearcoat), whose normal is the mesh's own: the lacquer
// fills the grain and lies smooth over it, the grain showing under it.
// Cost per pixel: 3 evaluations of the height at the marched point (on a 2D map; costs in glsl/sheet.ts) and one of
// the colour, which looks up the same cells again; on the high tier the march, its self-shadow and the cavity's ring read
// the relief baked once into a 2D map over the UVs (depth/bake.ts), about 25 taps. No passes besides the stage's shadow map.

// (the UVs' box of a geometry, kept per geometry: the foil is stamped in its middle, the deckle runs round its edge)
const boxes = new WeakMap<THREE.BufferGeometry, THREE.Vector4>();
function uvBox(g: THREE.BufferGeometry) {
  let b = boxes.get(g);
  if (!b) {
    const uv = g.attributes.uv, lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
    for (let i = 0; uv && i < uv.count; i++) for (let k = 0; k < 2; k++) { const v = uv.getComponent(i, k); lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); }
    boxes.set(g, (b = uv ? new THREE.Vector4(lo[0], lo[1], hi[0], hi[1]) : new THREE.Vector4(0, 0, 1, 1)));
  }
  return b;
}

export function addSheet(m: THREE.MeshPhysicalMaterial, preset: MaterialPreset, base: string, roughness: number) {
  const st = preset.structure as SheetStructure;
  const p = sheetParams(st, base, roughness), leather = st.type === 'leather';
  const nap = leather && p.b[1] > 0, deckle = !leather && p.c[2] > 0;
  const prelude = `#define DP_VPOS vec3(uv, 0.0)
#define dpToSpace(v) normalize((v) * dpTbn)
#define dpFromSpace(g) (dpTbn * (g))
#define DP_RING ${p.ring.toFixed(5)}
uniform vec4 uShA, uShB, uShC, uShD, uShE, uShBox;
uniform vec3 uShC0, uShC1, uShC2, uShC3, uShC4, uShC5;
uniform float uShWrap;
mat3 dpTbn = mat3(1.0);
${NOISE}${NOISE3}`;
  const cut = deckle ? '{ if (shDeckle(vDepthP.xy) < 0.0) discard; }' : undefined;
  const layer = depthLayer(m, preset.depth, preset.wear, { fn: `${st.type}Height`, prelude, height: SHEET_HEIGHT, cut, space: 'uv', density: () => p.density });
  const V = (k: 'a' | 'b' | 'c' | 'd') => ({ value: new THREE.Vector4(...p[k]) });
  const box = { value: new THREE.Vector4(0, 0, 1, 1) }, edges = { value: new THREE.Vector4() };
  Object.assign(layer.uniforms, {
    uShA: V('a'), uShB: V('b'), uShC: V('c'), uShD: V('d'), uShE: edges, uShBox: box, uShWrap: { value: p.wrap },
    ...Object.fromEntries(p.colors.map((c, i) => [`uShC${i}`, { value: new THREE.Color(c) }])),
  });
  // (the sheet's box and whether the shape's UVs are a sheet with edges of its own, `userData.sheetEdges` or a cloth's
  // four cut edges: then the deckle runs round it; elsewhere, on a ball or a knot, its UVs' edges are seams)
  const prepare = m.userData.depth.prepare as (mesh: THREE.Mesh, r?: THREE.WebGLRenderer) => THREE.Material | undefined;
  m.userData.depth.prepare = (mesh: THREE.Mesh, r?: THREE.WebGLRenderer) => {
    const g = mesh.geometry as THREE.BufferGeometry;
    if (g?.attributes) {
      box.value.copy(uvBox(g));
      const cut = g.userData?.clothEdges as number[] | undefined;
      edges.value.x = g.userData?.sheetEdges || (cut && cut.every((e) => e)) ? 1 : 0;
    }
    return prepare(mesh, r);
  };
  m.onBeforeRender = (r, _s, _c, _g, object) => { m.userData.depth.prepare(object as THREE.Mesh, r); };

  const DIFFUSE = 'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );';
  const pars = THREE.ShaderChunk.lights_physical_pars_fragment;
  const wrapped = p.wrap > 0 && pars.includes(DIFFUSE);
  const blended = THREE.ShaderChunk.lights_physical_fragment.includes('specularColorBlended');
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, layer.uniforms);
    shader.vertexShader = layer.vertex(shader.vertexShader);
    let f = edit(shader.fragmentShader)
      .replace('#include <common>', `#include <common>
${prelude}
${layer.pars}
${SHEET_HEIGHT}
${layer.frag}
${SOLID}
${SHEET_COLOUR}`)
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
${deckle ? 'if (shDeckle(vDepthP.xy) < 0.0) discard;\n' : ''}float shPx = max(length(dFdx(vDepthP.xy)), length(dFdy(vDepthP.xy)));
// (the mesh's own convexity, for rubbed edges: a card's or a panel's rounded rim is convex, its face is not)
vec3 shQ = -vViewPosition, shDx = dFdx(shQ), shDy = dFdy(shQ);
float shCurv = (dot(dFdx(normal), shDx) + dot(dFdy(normal), shDy)) / max(dot(shDx, shDx) + dot(shDy, shDy), 1e-10);
Depth dps = depthBegin(vec3(vDepthP.xy, 0.0), vec3(0.0, 0.0, 1.0), shPx, smoothstep(4.0, 16.0, shCurv), normalize(vViewPosition));
Solid sh = ${st.type}(dps.p.xy, shPx, saturate(dps.cav), dpToSpace(normalize(vViewPosition)));
float shMetal = sh.metal;
depthWear(dps, sh.color, sh.rough, shMetal);
diffuseColor.rgb = sh.color;
roughnessFactor = sh.rough;
metalnessFactor = shMetal;
normal = depthNormal(dps, normal);`);
    if (nap) f = f.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
{
  float shDry = 1.0 - 0.9 * uShB.y;
  material.specularColor *= shDry;
  material.specularF90 *= shDry;
${blended ? '  material.specularColorBlended *= shDry;\n' : ''}}`);
    if (wrapped) f = f.replace('#include <lights_physical_pars_fragment>', pars.replace(DIFFUSE,
      'float shW = saturate((dot(geometryNormal, directLight.direction) + uShWrap) / (1.0 + uShWrap));\n' +
      'reflectedLight.directDiffuse += (dotNL > 1e-4 ? irradiance / dotNL : directLight.color) * shW * diffuseBRDF * ( 1.0 - F );'));
    shader.fragmentShader = layer.fragment(f.text);
  };
  m.customProgramCacheKey = () => `sheet-${st.type}${nap ? 'n' : ''}${deckle ? 'd' : ''}${wrapped ? 'w' : ''}-${layer.key()}`;
}
