import * as THREE from 'three';
import type { Surface } from '../preset';
import type { LiquidStructure } from '../pool';
import { liquidParams, planck } from './params';
import { POOL_DEPTH } from './liquid';
import { NOISE3 } from '../glsl/noise';
import { LUCENT } from '../glsl/lucent';
import { LIQUID } from '../glsl/liquid';
import { LC_ENV } from '../lc-env';
import { edit } from '../patch';

// Honey, mercury and molten metal in their pool (pool.ts, params.ts, glsl/liquid.ts; liquid.ts makes the pool),
// registered by the liquid entry. All three ask the stage for its gallery of light panels to reflect (carryLight,
// seeing nothing through: no caustic), but mercury, which mirrors the plain room.
// Honey: three's own transmission is left off, as for glass. The light seen in it is followed down the refracted
// ray to the dish's paraboloid floor, off its glaze (the panels, refracted, and the dish lit as the honey's own body
// is) and back up, absorbed both ways by Beer-Lambert's law, T = exp(ln(attenuationColor) L / attenuationDistance)
// (Beer 1852; as three and the glass here do it): pale gold at the thin rim, dark amber in the middle. Tiny bubbles
// on the way down catch the light. Mercury is three's mirror with a faint dull skin in patches. Molten metal glows by
// its temperature through Planck's law (lqPlanck), its crust and the cracks between plates from lqMolten, the heat
// stirred into it from liquid.ts's heat field; it lights its dish's lip in the colour of its melt.
// Cost per pixel: honey 2 environment lookups and 4 hash31; mercury 1 vnoise3 (with skin); molten 1 cell3 and 2
// vnoise3. No extra passes.
export function addLiquid(m: THREE.MeshPhysicalMaterial, st: LiquidStructure, s: Surface, carryLight: (see: number, tint: string) => void) {
  const p = liquidParams(st), abs = new THREE.Color(s.attenuationColor ?? s.color);
  const time = { value: 0 };
  const uniforms = {
    uLqA: { value: new THREE.Vector4(...p) },
    uLqAbs: { value: new THREE.Vector4(abs.r, abs.g, abs.b, s.attenuationDistance ?? 0.3) },
    uLqOpt: { value: new THREE.Vector4(s.ior ?? 1.5, POOL_DEPTH, s.emissiveIntensity ?? 1, 0) },
    uLqTime: time,
  };
  m.userData.liquid = { time, glow: st.type === 'molten' ? planck(p[2]).map((c) => c * p[3] * 0.25) : undefined };
  // (mercury mirrors the plain room, whose bright ceiling panels it catches at this angle; the others the gallery)
  if (st.type !== 'mercury') carryLight(0, s.color);
  m.transmission = 0;
  const body = st.type === 'honey' ? `
  vec3 V = normalize(vViewPosition), wN = (vec4(normal, 0.0) * viewMatrix).xyz, wI = -(vec4(V, 0.0) * viewMatrix).xyz;
  mat3 toWorld = mat3(modelMatrix);
  float D = uLqOpt.y, f0 = pow2((uLqOpt.x - 1.0) / (uLqOpt.x + 1.0)), c = 1.0 - saturate(dot(normal, V)), F = f0 + (1.0 - f0) * pow4(c) * c;
  vec3 d = normalize(refract(wI, wN, 1.0 / uLqOpt.x) * toWorld);
  float down = (max(D * (1.0 - dot(vLqP.xz, vLqP.xz)) + vLqP.y, 0.0) + 0.03) / max(-d.y, 0.3);
  vec3 f = vLqP + d * down, up = reflect(d, normalize(vec3(-2.0 * D * f.x, 1.0, -2.0 * D * f.z)));
  vec3 T = exp(log(max(uLqAbs.rgb, vec3(1e-3))) * 2.0 * down / uLqAbs.w);
  vec3 lit = totalDiffuse / max(diffuseColor.rgb, vec3(0.03));
  float b = uLqA.y > 0.0 ? uLqA.y * lqBubbles(vLqP, d, down, uLqA.x, uLqTime) : 0.0;
  totalDiffuse = ((lit * 0.45 + lcEnv(normalize(toWorld * up), 0.12) * 0.6) * T + b * (lit + lcEnv(wN, 0.6)) * sqrt(T) * 1.5) * (1.0 - F)
    + totalDiffuse * 0.12 * (1.0 - T.b);` : '';
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = edit(shader.vertexShader)
      .replace('#include <common>', '#include <common>\nattribute float lqHeat;\nvarying vec3 vLqP;\nvarying float vLqHeat;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLqP = position; vLqHeat = lqHeat;').text;
    let f = edit(shader.fragmentShader)
      .replace('#include <common>', `#include <common>
varying vec3 vLqP;
varying float vLqHeat;
uniform vec4 uLqA, uLqAbs, uLqOpt;
uniform float uLqTime;
uniform mat4 modelMatrix;
${NOISE3}
${LUCENT}
${LIQUID}`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${LC_ENV}`);
    if (st.type === 'honey') f = f.replace('#include <transmission_fragment>', `{${body}\n}`);
    if (st.type === 'mercury') f = f.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
if (uLqA.y > 0.0) roughnessFactor = mix(roughnessFactor, 0.3, uLqA.y * smoothstep(0.5, 0.75, vnoise3(vLqP * uLqA.x)));`);
    if (st.type === 'molten') f = f
      .replace('#include <color_fragment>', `#include <color_fragment>
vec2 lqM = lqMolten(vLqP.xz, uLqTime, uLqA, vLqHeat);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.04, 0.038), lqM.x);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.8, lqM.x);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - lqM.x;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += lqPlanck(lqM.y) * uLqOpt.z;');
    shader.fragmentShader = f.text;
  };
  m.customProgramCacheKey = () => `liquid-${st.type}`;
}
