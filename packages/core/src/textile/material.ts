import * as THREE from 'three';
import type { MaterialPreset } from '../preset';
import { textileParams, type TextileStructure } from './params';
import { NOISE, NOISE3 } from '../glsl/noise';
import { TEXTILE } from '../glsl/textile';
import { depthLayer } from '../depth/layer';
import { edit, patchAll } from '../patch';

// Registered by the textile entry for `structure.type` "textile".
// Corduroy, felt, lace, tulle, sequins, embroidery, quilting and terry (glsl/textile.ts), read in the cloth's UVs as
// the woven cloth is (fabric/material.ts), so the same simulated drape (fabric/cloth.ts) hangs them; their relief and
// wear drawn by the shared depth layer. Injected into three's physical shader:
//  vertex                 the layer's displacement (a quilt's pillows, felt's lumps) where the mesh is dense;
//  after the normal       march the relief (high tier), the cloth at the point found, cut the net's holes, the
//                         layer's wear, tilt the normal; a pile darkened looked straight into, bright at a slant (as
//                         velvet's: Ashikhmin, Premoze & Shirley, SIGGRAPH 2000), loose fibres glowing at the
//                         silhouette (asperity scattering: Koenderink & Pont, "The Secret of Velvety Skin", 2003);
//  roughness, metalness   the cloth's own (sequins are metal);
//  lights                 self-shadow and occlusion (the layer); light through a thin net lit from behind;
//  after the material set the highlight stretched along the fibres or floss.
// Cost per pixel: 3 evaluations of txAt at the marched point (relief and slope) and one more for the colour (the
// costs are in glsl/textile.ts); on the high tier some 25 taps of the relief baked into a 2D map over the UVs.
// No extra passes besides the stage's shadow map.
export function addTextile(m: THREE.MeshPhysicalMaterial, preset: MaterialPreset, base: string) {
  const st = preset.structure as TextileStructure, depth = preset.depth ?? {};
  const p = textileParams(st, base);
  const defines = p.defines.map((d) => `#define ${d}\n`).join('');
  const prelude = `#define DP_VPOS vec3(uv, 0.0)
#define dpToSpace(v) normalize((v) * dpTbn)
#define dpFromSpace(g) (dpTbn * (g))
#define DP_RING (0.3 / uTxA.x)
#define DP_MACRO_SIGN txSide
${defines}uniform vec4 uTxA, uTxB, uTxC;
uniform vec3 uTxK0, uTxK1, uTxK2, uTxK3, uTxK4, uTxK5, uTxK6;
mat3 dpTbn = mat3(1.0);
${NOISE}${NOISE3}`;
  const net = st.kind === 'lace' || st.kind === 'tulle';
  const cut = '{ vec2 g = fwidth(vDepthP.xy); if (txCover(vDepthP.xy, max(g.x, g.y)) < txDither(gl_FragCoord.xy)) discard; }';
  const layer = depthLayer(m, depth, preset.wear, { fn: 'textileHeight', prelude, height: TEXTILE, cut: net ? cut : undefined, space: 'uv', density: () => p.density });
  Object.assign(layer.uniforms, Object.fromEntries([
    ...p.v.map((v, i) => [`uTx${'ABC'[i]}`, { value: new THREE.Vector4(...v) }]),
    ...p.colors.map((c, i) => [`uTxK${i}`, { value: new THREE.Color(c) }]),
  ]));
  const amount = (depth.amount ?? 0.5) * 2, uDepth = layer.uniforms.uDepth.value as THREE.Vector4;
  uDepth.x = p.depth[0] * amount * (depth.macro ?? 1);
  uDepth.y = p.depth[1] * amount * (depth.micro ?? 1);
  // (more parallax steps than a solid's: the pile and loops are steep, seen at a slant on every fold)
  const prepare = m.userData.depth.prepare as (mesh: THREE.Mesh, r?: THREE.WebGLRenderer) => THREE.Material | undefined;
  m.userData.depth.prepare = (mesh: THREE.Mesh, r?: THREE.WebGLRenderer) => { const s = prepare(mesh, r); uDepth.z *= 1.5; return s; };
  m.onBeforeRender = (r, _s, _c, _g, object) => { m.userData.depth.prepare(object as THREE.Mesh, r); };

  m.anisotropy = 1;
  if (!m.sheen) { m.sheen = 1; m.sheenColor.set(0x000000); m.sheenRoughness = 0.5; }
  const trans = (st.translucency ?? 0) > 0;
  const blended = THREE.ShaderChunk.lights_physical_fragment.includes('specularColorBlended');
  const DIRECT = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, layer.uniforms);
    shader.vertexShader = layer.vertex(shader.vertexShader);
    let f = edit(shader.fragmentShader)
      .replace('#include <common>', `#include <common>
${prelude}
${layer.pars}
${TEXTILE}
${layer.frag}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
dpTbn = mat3(normalize(tbn[0]) * faceDirection, normalize(tbn[1]) * faceDirection, normal);
txSide = faceDirection;
// (the footprint's long axis held to three times its short one, as cloth's is, so a fold seen edge-on keeps its detail)
vec2 txUv = vDepthP.xy;
float txP0 = length(dFdx(txUv)), txP1 = length(dFdy(txUv)), txPx = min(max(txP0, txP1), 3.0 * min(txP0, txP1));
Depth dps = depthBegin(vec3(txUv, 0.0), vec3(0.0, 0.0, 1.0), txPx, 0.0, normalize(vViewPosition));
Tx tx = txAt(dps.p.xy, txPx);
#ifdef TX_NET
if (tx.cover < txDither(gl_FragCoord.xy)) discard;
#endif
vec3 txCol = tx.color;
float txRough = sqrt(sqrt(pow4(roughnessFactor) * 0.5 + pow4(tx.rough) * 0.5)), txMetal = tx.metal;
depthWear(dps, txCol, txRough, txMetal);
diffuseColor.rgb = txCol;
roughnessFactor = txRough;
metalnessFactor = txMetal;
normal = depthNormal(dps, normal);
vec3 txV = normalize(vViewPosition);
float txNV = saturate(dot(normal, txV)), txGlow = 1.0;
if (tx.pile > 0.0) {
  // (a pile: face-on the eye looks down between the fibres, at a slant it sees their lit flanks)
  float flank = 1.0 - txNV;
  diffuseColor.rgb *= mix(1.0, 0.3 + 1.4 * flank * flank * (1.0 - 0.35 * flank), tx.pile);
  txGlow = mix(1.0, 0.15 + 1.6 * flank * flank, tx.pile);
}
diffuseColor.rgb *= 1.0 + uTxA.z * 0.5 * pow2(1.0 - txNV);`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
{
  vec3 fib = tbn * vec3(tx.fibre, 0.0);
  fib = normalize(fib - normal * dot(fib, normal) + 1e-5);
  material.anisotropyB = fib;
  material.anisotropyT = cross(normal, fib);
  material.anisotropy = tx.aniso;
  material.alphaT = mix(pow2(material.roughness), 1.0, pow2(tx.aniso));
  // (fibres are matte with a soft sheen unless lustrous; a pile hides the ground's gloss; sequins keep a metal's)
  float lustre = uTxB.y, k = 1.0 - tx.pile;
  material.specularColor = mix(material.specularColor * (0.5 + 0.6 * lustre) * k, material.specularColor, tx.metal);
  material.specularF90 *= mix((0.6 + 0.4 * lustre) * k, 1.0, tx.metal);
  ${blended ? 'material.specularColorBlended = mix(material.specularColor, diffuseColor.rgb, metalnessFactor);' : ''}
  material.sheenColor += uTxA.z * 0.45 * sqrt(diffuseColor.rgb) * (1.0 - tx.metal);
  material.sheenColor *= max(txGlow, 0.0);
}`);
    const loop = THREE.ShaderChunk.lights_fragment_begin;
    f = f.replace('#include <lights_fragment_begin>', trans ? patchAll(loop, DIRECT,
      `${DIRECT}\nreflectedLight.directDiffuse += uTxC.y * directLight.color * saturate(-dot(geometryNormal, directLight.direction)) * BRDF_Lambert(material.diffuseColor);`) : loop);
    shader.fragmentShader = layer.fragment(f.text);
  };
  m.customProgramCacheKey = () => `textile${blended ? 1 : 0}-${p.defines.join('')}${trans ? 't' : ''}-${layer.key()}`;
}
