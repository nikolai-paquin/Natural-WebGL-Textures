// The finish: how glossy a material's surface is, changed without touching its colour or its relief. "As made" leaves
// the material as its preset draws it; matte, satin and gloss (or any value between, 0 matte to 1 gloss) remap the
// roughness the material settles on, after its own shading has worked it out, into that finish's range, so the
// pattern of rougher and smoother places (scratches, worn edges, pores, damp hollows) is kept, only moved and squeezed:
//   matte 0.78 to 1, satin 0.38 to 0.66, gloss 0.03 to 0.3 (perceptual roughness, three's `roughness`);
// and scales the dielectric reflectance (F0 and the grazing F90; a metal's own colour is its reflectance, so its F90
// only), a clear coat's strength (matte strips it, satin halves it) and roughness (the same remap), and a sheen's
// roughness a little. The relief, the normal and the colour are not touched.
// Where it does nothing: glass, crystal, wax, ice, liquids, gems and fur (the lucent, liquid, gem and fur entries, and
// any preset that lets light through). Their look is the light through them or across their strands, not a surface
// finish: a frosted glass is another material, not a matte finish on clear glass. Pictures keep their own gloss.
// Joined to the end of the family's shader, just before three works out its physical material (lights_physical_fragment,
// which every family keeps), so it sees the roughness every family writes; with "as made" nothing is joined at all.
import type * as THREE from 'three';
import { STRUCTURE_ENTRIES } from './registry';
import type { MaterialPreset } from './preset';

export const SURFACE_FINISHES = ['as-made', 'matte', 'satin', 'gloss'] as const;
/** A named finish, or a number from 0 (matte) through 0.5 (satin) to 1 (gloss). 'as-made' changes nothing. */
export type Finish = (typeof SURFACE_FINISHES)[number] | number;

/** The finish as a number 0..1, or null for 'as made' (or anything not a finish). */
export function finishValue(f: unknown): number | null {
  if (typeof f === 'number') return Number.isFinite(f) ? Math.min(1, Math.max(0, f)) : null;
  const i = SURFACE_FINISHES.indexOf(f as never);
  return i > 0 ? (i - 1) / 2 : null;
}

// (the three named finishes: roughness range low, high; dielectric reflectance; clear coat. Between them, linear)
const AT = [[0.78, 1, 0.5, 0], [0.38, 0.66, 0.85, 0.5], [0.03, 0.3, 1, 1]];
/** The shader's numbers for a finish value: [roughness low, roughness high, reflectance scale, clear coat scale]. */
export function finishParams(v: number): [number, number, number, number] {
  const t = Math.min(1, Math.max(0, v)) * 2, i = Math.min(1, Math.floor(t)), k = t - i;
  return AT[0].map((_, j) => AT[i][j] + (AT[i + 1][j] - AT[i][j]) * k) as [number, number, number, number];
}

/** Whether a finish changes this preset at all (not glass, liquids, gems, fur, light-carrying or picture presets). */
export function finishApplies(p: MaterialPreset): boolean {
  const entry = p.structure ? STRUCTURE_ENTRIES[p.structure.type] : undefined;
  return !p.picture && !(p.surface.transmission ?? 0) && !['lucent', 'liquid', 'gem', 'fur'].includes(entry as string);
}

const FINISH_GLSL = '\nroughnessFactor = mix(uFinish.x, uFinish.y, clamp(roughnessFactor, 0.0, 1.0));\n#include <lights_physical_fragment>\nmaterial.specularColor *= uFinish.z;\nmaterial.specularColorBlended = mix(material.specularColor, diffuseColor.rgb, metalnessFactor);\nmaterial.specularF90 *= mix(uFinish.z, 1.0, metalnessFactor);\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= uFinish.w;\nmaterial.clearcoatRoughness = mix(uFinish.x, uFinish.y, material.clearcoatRoughness);\n#endif\n#ifdef USE_SHEEN\nmaterial.sheenRoughness = clamp(material.sheenRoughness * (1.3 - 0.6 * uFinishV), 0.0001, 1.0);\n#endif\n';

/** Joins a finish (0 matte .. 1 gloss) to a material made by createMaterial, after its family's own shader code.
 * Called by createMaterial; `material.userData.finish.set(v)` changes the value later without a recompile. */
export function joinFinish(m: THREE.MeshPhysicalMaterial, v: number) {
  // (a plain array of four: three uploads it as the vec4; changed in place by set())
  const value = { value: finishParams(v) as number[] }, raw = { value: v };
  const compile = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = function (shader, r) {
    compile.call(this, shader, r);
    shader.uniforms.uFinish = value;
    shader.uniforms.uFinishV = raw;
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uFinish;\nuniform float uFinishV;').replace('#include <lights_physical_fragment>', FINISH_GLSL);
  };
  m.customProgramCacheKey = function () { return `${key.call(this)}|finish`; };
  m.userData.finish = { set(n: number) { value.value.splice(0, 4, ...finishParams(n)); raw.value = n; }, value: () => raw.value };
}
