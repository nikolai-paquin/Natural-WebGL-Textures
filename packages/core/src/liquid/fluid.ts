// More liquids in the pool (`structure.type` "fluid", with `behaviour.type` "viscous"): water, milk, oil on water,
// chocolate, ink in water and lava. Their fields, checks and shader numbers, and the shading joined to three's
// physical shader (glsl/fluid.ts); registered by the liquid entry, so the base carries none of it. The pool and its
// clock are liquid.ts's, as for honey: the clock stands still under reduced motion and when the stage is not drawing.
import * as THREE from 'three';
import type { Surface } from '../preset';
import { POOL_DEPTH } from './liquid';
import { NOISE3 } from '../glsl/noise';
import { SOLID } from '../glsl/solid-core';
import { LIQUID } from '../glsl/liquid';
import { LUCENT } from '../glsl/lucent';
import { FLUID } from '../glsl/fluid';
import { FILM } from '../glsl/film';
import { LC_ENV } from '../lc-env';
import { edit } from '../patch';

export const FLUID_KINDS = ['water', 'milk', 'oil', 'chocolate', 'ink', 'lava'] as const;

/** A liquid in the pool. `surface.color` is the body colour, `surface.attenuationColor` and `attenuationDistance` the
 * colour light takes on through it (water, ink, oil). Values 0 to 1 unless noted. */
export interface FluidStructure {
  type: 'fluid';
  kind: (typeof FLUID_KINDS)[number];
  /** Features per unit, 0.2 to 20: the ripples' size (water, ink, oil), the swirls (oil), the plates (lava), the folds
   * (chocolate). Default 4. */
  scale?: number;
  /** Small waves running over the surface on their own, besides those the pointer stirs. Default 0.5 (lava, chocolate 0). */
  ripples?: number;
  /** Water, ink: the floor of the basin seen through it. Default a pale stone. Oil: the water under the film. */
  floorColor?: string;
  /** Ink: its colour. Default a deep blue-black. */
  inkColor?: string;
  /** Ink: how much has spread, the plumes' width. Default 0.5. */
  plume?: number;
  /** Oil: how thick the film is, 0 thin (dark, then straw and blue) to 1 thick (pale, washed-out colours). Default 0.5. */
  film?: number;
  /** Oil: how much of the water it covers. Default 0.7. */
  slick?: number;
  /** Lava: the open melt's temperature in kelvin, 900 to 2500. Default 1350. */
  temperature?: number;
  /** Lava: how much is crusted over; chocolate: how deep its folds. Default 0.7 (lava), 0.4 (chocolate). */
  crust?: number;
}

/** What the shader is given: the kind's define, three vec4s and three colours (see glsl/fluid.ts). */
export function fluidParams(s: FluidStructure, surface: Surface) {
  const kind = FLUID_KINDS.includes(s.kind) ? s.kind : 'water';
  const abs = new THREE.Color(surface.attenuationColor ?? surface.color);
  const still = kind === 'lava' || kind === 'chocolate';
  const two: Record<string, [number, number]> = {
    water: [0, 0], milk: [0, 0], ink: [s.plume ?? 0.5, 0], oil: [s.slick ?? 0.7, 120 + 900 * (s.film ?? 0.5)],
    chocolate: [s.crust ?? 0.4, 0], lava: [s.crust ?? 0.7, s.temperature ?? 1350],
  };
  return {
    define: `FL_${kind === 'chocolate' ? 'CHOC' : kind.toUpperCase()}`,
    a: [s.scale ?? 4, s.ripples ?? (still ? 0 : 0.5), ...two[kind]] as [number, number, number, number],
    b: [abs.r, abs.g, abs.b, surface.attenuationDistance ?? 0.5] as [number, number, number, number],
    c: [surface.ior ?? 1.33, POOL_DEPTH, surface.emissiveIntensity ?? 1, surface.roughness] as [number, number, number, number],
    colors: [surface.color, s.floorColor ?? (kind === 'oil' ? '#0b0d0e' : '#c9c2b2'), s.inkColor ?? '#141a3a'],
  };
}

const HEX = /^#[0-9a-f]{6}$/i;
/** What is wrong with a fluid structure, one line each; empty when it is sound. */
export function validateFluid(s: Record<string, unknown>): string[] {
  const e: string[] = [];
  const bad = (k: string, lo: number, hi: number) => s[k] !== undefined && !(typeof s[k] === 'number' && (s[k] as number) >= lo && (s[k] as number) <= hi);
  if (!FLUID_KINDS.includes(s.kind as never)) e.push(`structure.kind must be one of ${FLUID_KINDS.join(', ')}`);
  for (const k of ['ripples', 'plume', 'film', 'slick', 'crust']) if (bad(k, 0, 1)) e.push(`structure.${k} must be 0 to 1`);
  if (bad('scale', 0.2, 20)) e.push('structure.scale must be 0.2 to 20');
  if (bad('temperature', 900, 2500)) e.push('structure.temperature must be 900 to 2500');
  for (const k of ['floorColor', 'inkColor']) if (s[k] !== undefined && !HEX.test(String(s[k]))) e.push(`structure.${k} must be a #rrggbb colour`);
  return e;
}

// The shading, by kind, joined into three's physical shader for the pool's surface (vFlP: the point in the pool's
// own coordinates). Injected:
//  after the normal       the ripples' slope (water, ink, oil, milk), or the crust's or folds' (lava, chocolate);
//  after the base colour  lava's crust and glow; chocolate's folds;
//  lights                 milk and chocolate: diffuse light wrapped past the shadow line; oil: the film's colour as a
//                         lobe per lamp;
//  in place of three's transmission  water, ink and oil: the floor down the refracted view, with its caustics, through
//                         the water (and, for ink, the plumes on the way); milk: the dish at the thin rim.
//  emissive               lava's glow.
// Cost per pixel: the ripples 4 sines (and 4 more for caustics); ink 3 x 3 vnoise3 for each of 4 steps; oil 1 fbm3f;
// lava 1 cell3 and 2 vnoise3; 1 or 2 environment lookups. No extra passes.
export function addFluid(m: THREE.MeshPhysicalMaterial, st: FluidStructure, s: Surface, carryLight: (see: number, tint: string) => void) {
  const p = fluidParams(st, s);
  const time = { value: 0 };
  const uniforms = {
    uFlA: { value: new THREE.Vector4(...p.a) }, uFlB: { value: new THREE.Vector4(...p.b) }, uFlC: { value: new THREE.Vector4(...p.c) },
    uFlT: time, ...Object.fromEntries(p.colors.map((c, i) => [`uFlK${i}`, { value: new THREE.Color(c) }])),
  };
  const lava = p.define === 'FL_LAVA', see = /WATER|INK|OIL/.test(p.define), opaque = /MILK|CHOC/.test(p.define);
  const melt = lava ? new THREE.Color(1, 0.3, 0.05).multiplyScalar(0.12 * (s.emissiveIntensity ?? 1)) : null;
  m.userData.liquid = { time, glow: melt ? [melt.r, melt.g, melt.b] : undefined };
  carryLight(0, s.color);
  m.transmission = 0;
  const DIFFUSE = 'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );';
  const pars = THREE.ShaderChunk.lights_physical_pars_fragment;
  const ok = pars.includes(DIFFUSE);
  const light = !ok ? '' : opaque ? `{
  float flWrap = saturate((dot(geometryNormal, directLight.direction) + 0.5) / 1.5);
  reflectedLight.directDiffuse += (dotNL > 1e-4 ? irradiance / dotNL : directLight.color) * flWrap * diffuseBRDF * ( 1.0 - F );
}` : p.define === 'FL_OIL' ? `${DIFFUSE}
{
  vec3 flH = normalize(directLight.direction + geometryViewDir);
  reflectedLight.directSpecular += irradiance * flFilm(saturate(dot(flH, directLight.direction))) * pow(saturate(dot(geometryNormal, flH)), 400.0) * 50.0;
}` : DIFFUSE;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = edit(shader.vertexShader)
      .replace('#include <common>', '#include <common>\nvarying vec3 vFlP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlP = position;').text;
    let f = edit(shader.fragmentShader)
      .replace('#include <common>', `#include <common>
#define ${p.define}
varying vec3 vFlP;
uniform vec4 uFlA, uFlB, uFlC;
uniform float uFlT;
uniform vec3 uFlK0, uFlK1, uFlK2;
uniform mat4 modelMatrix;
${NOISE3}
${SOLID}
${LUCENT}
${LIQUID}
${FLUID}
${FILM}
float flThick = 0.0, flOil = 0.0;
// (the oil film's reflectance at the cosine ci: a single film of index 1.47 on water, both faces about 4%)
vec3 flFilm(float ci) { return filmPhase(flThick, ci, 2.16) * 0.22 * flOil; }`)
      .replace('#include <lights_physical_pars_fragment>', `${ok ? pars.replace(DIFFUSE, light) : '#include <lights_physical_pars_fragment>'}\n${LC_ENV}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
mat3 flToView = mat3(viewMatrix) * mat3(modelMatrix);
#if defined(FL_LAVA)
normal = solidBump(normal, -vViewPosition, flLv.x * 0.045);
#elif defined(FL_CHOC)
float flFold = uFlA.z * (vnoise3(vec3(vFlP.xz * uFlA.x * vec2(0.7, 2.2), 1.0) + 0.6 * vnoise3(vec3(vFlP.xz * uFlA.x, 4.0))) - 0.5);
normal = solidBump(normal, -vViewPosition, flFold * 0.03);
#else
{
  // (the stirred surface's own slope, softened: a thin liquid's grid of ripples otherwise rings in a lattice the
  // grid's size; then the waves' own)
  normal = normalize(mix(normal, normalize(flToView * vec3(0.0, 1.0, 0.0)), 0.7));
  vec3 w = flWaves(vFlP.xz, uFlT);
  normal = normalize(normal - flToView * vec3(w.y, 0.0, w.z));
}
#endif
#if defined(FL_OIL)
{
  // (the film's thickness: swirls drifting slowly; where it runs out, the slick's ragged edge)
  vec3 q = vec3(vFlP.xz * uFlA.x, uFlT * 0.02);
  q.xy += 0.8 * vec2(vnoise3(q * 0.7), vnoise3(q * 0.7 + 9.0));
  float th = fbm3f(q, 0.01);
  flOil = smoothstep(1.0 - uFlA.z, 1.0 - uFlA.z + 0.12, vnoise3(q * 0.35 + 4.0) * 0.6 + th * 0.4 + 0.2);
  flThick = uFlA.w * (0.35 + 1.3 * th);
}
#endif`)
      .replace('#include <color_fragment>', `#include <color_fragment>
#if defined(FL_LAVA)
vec2 flLv = flLava(vFlP.xz, uFlT);
diffuseColor.rgb = mix(vec3(0.6, 0.2, 0.05), diffuseColor.rgb * (0.7 + 0.5 * flLv.x), smoothstep(0.0, 0.3, flLv.x));
#endif`);
    if (lava) f = f
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.3, roughnessFactor, smoothstep(0.0, 0.3, flLv.x));')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += lqPlanck(mix(780.0, uFlA.w, flLv.y)) * flLv.y * uFlC.z;`);
    if (see || opaque) f = f.replace('#include <transmission_fragment>', `{
  vec3 V = normalize(vViewPosition), wN = (vec4(normal, 0.0) * viewMatrix).xyz, wI = -(vec4(V, 0.0) * viewMatrix).xyz;
  mat3 toWorld = mat3(modelMatrix);
  float D = uFlC.y, f0 = pow2((uFlC.x - 1.0) / (uFlC.x + 1.0)), c = 1.0 - saturate(dot(normal, V)), F = f0 + (1.0 - f0) * pow4(c) * c;
  float under = max(D * (1.0 - dot(vFlP.xz, vFlP.xz)) + vFlP.y, 0.0);
  vec3 lit = totalDiffuse / max(diffuseColor.rgb, vec3(0.03));
#if defined(FL_MILK)
  // (the dish shows through only where the milk is thinnest, bluish there)
  float thin = exp(-under / 0.012);
  totalDiffuse = mix(totalDiffuse, mix(totalDiffuse * vec3(0.8, 0.88, 1.0), vec3(0.03), 0.6 * thin), thin);
#elif defined(FL_CHOC)
  totalDiffuse *= 1.0 - 0.15 * c;
#else
  vec3 d = normalize(refract(wI, wN, 1.0 / uFlC.x) * toWorld);
  float down = (under + 0.01) / max(-d.y, 0.3);
  vec3 fp = vFlP + d * down;
  vec3 T = exp(log(max(uFlB.rgb, vec3(1e-3))) * 2.0 * down / uFlB.w);
  // (the basin's floor: pale, a little uneven, lit through the surface by the lamps, gathered into caustics)
  vec3 floorC = uFlK1 * (0.85 + 0.3 * vnoise3(vec3(fp.xz * 6.0, 2.0)));
  float caus = flCaustic(fp.xz, uFlT, under + 0.02);
  vec3 seen = floorC * (lit * 0.5 * (0.7 + 0.3 * caus * caus) + lcEnv(vec3(0.0, 1.0, 0.0), 0.8) * 0.35);
#if defined(FL_INK)
  {
    // (the ink on the way down: absorbed by its colour, some light scattered back by it)
    float tau = 0.0;
    vec3 back = vec3(0.0);
    for (int i = 0; i < 4; i++) {
      vec3 at = vFlP + d * down * (float(i) + 0.5) / 4.0;
      float rho = flInk(at, uFlT) * down / 4.0 * 9.0;
      back += exp(-tau * 1.5) * rho * (lit * 0.3 + 0.12);
      tau += rho;
    }
    vec3 inkT = exp(-tau * (1.0 - uFlK2) * 2.2);
    seen = seen * inkT + back * mix(uFlK2, vec3(0.5, 0.6, 0.9), 0.35) * 0.7;
  }
#endif
  totalDiffuse = seen * T * (1.0 - F);
#if defined(FL_OIL)
  // (the film in the room's light: the slick's colours; bare water only the surface's own reflection)
  vec3 R = reflect(wI, wN);
  totalDiffuse = mix(totalDiffuse, totalDiffuse * 0.4, flOil) + flFilm(saturate(dot(normal, V))) * (lcEnv(R, 0.05) * 4.0 + 0.06);
#endif
#endif
}`);
    shader.fragmentShader = f.text;
  };
  m.customProgramCacheKey = () => `fluid-${p.define}`;
}
