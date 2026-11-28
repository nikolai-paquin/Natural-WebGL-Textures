// @natural-textures/core/norepeat: a three.js material that lays a set of tiling maps (as the studio exports them:
// colour, normal, roughness, and metalness, occlusion and height where there are any) over a large surface without
// the eye finding the same knot or stain in every repeat. The sampling is glsl/norepeat.ts (hex tiling after
// Mikkelsen, JCGT 2022, the blend keeping its contrast after Heitz & Neyret, HPG 2018); this file is the three.js side:
// a MeshStandardMaterial (or MeshPhysicalMaterial) with the maps in its own slots, its fragment shader patched in
// onBeforeCompile so each slot is read through the no-repeat functions instead of a plain texture lookup, and its
// settings in uniforms, so they can change without a recompile.
//
// Three modes: 'hex' (random offset and, unless switched off, a random turn per hexagon, three samples blended), for
// stone, metal, plaster, bark, anything without a regular structure; 'variation' (the plain repeat, with a large-scale
// field varying its tone, warmth, roughness and relief depth), for weave, brick, scales, tiles, mail, whose lattice a
// hex tiling would break; and 'plain' (an ordinary repeat, for comparison). Turn rotation off for anything with a
// direction (wood grain, brushed metal): it is then only offset. Registers nothing; not part of the base entry.
import * as THREE from 'three';
import { NOREPEAT } from '../glsl/norepeat';
import { patch } from '../patch';

export { NOREPEAT };

/** The maps, as exported: colour (sRGB) and, where there are any, normal (tangent space, OpenGL +Y up), roughness,
 * metalness, ambient occlusion and height (0.5 the mean surface; used only to decide which sample wins in a blend). */
export interface NoRepeatMaps {
  map: THREE.Texture;
  normalMap?: THREE.Texture | null;
  roughnessMap?: THREE.Texture | null;
  metalnessMap?: THREE.Texture | null;
  aoMap?: THREE.Texture | null;
  heightMap?: THREE.Texture | null;
}

export type NoRepeatMode = 'plain' | 'hex' | 'variation';

export interface NoRepeatOptions {
  /** 'hex' (default), 'variation' (for regular structures) or 'plain'. */
  mode?: NoRepeatMode;
  /** Tiles per unit of the mesh's UV (default 1): the maps repeat this many times across UV 0..1. */
  repeat?: number;
  /** Hex mode: turn each hexagon's sample by a random angle (default true). Off for wood grain, brushed metal, weave. */
  rotation?: boolean;
  /** Hex mode, for a surface with a direction: how many times longer each hexagon is along the grain than across it
   * (default 1, an even lattice). Fewer edges then cross the grain and cut its long features end on. */
  stretch?: number;
  /** Which way the grain runs, in degrees from the tile's u axis toward v (default 90: up the tile). */
  grainAngle?: number;
  /** The share of each hexagon's random offset taken across the grain, 0..1 (default 1). 0 keeps every grain line in
   * its column, so lines run on unbroken across a hexagon's long edges and only where along them the figure falls
   * changes. */
  across?: number;
  /** Hex mode: the lattice's edge, in tiles (default 0.6). Smaller hides more but blends more often. */
  cell?: number;
  /** Hex mode: how sharply the three samples meet, 0 (soft, features ghosted) to 1 (crisp), default 0.6. */
  sharpness?: number;
  /** Hex mode: how much of the blend's lost contrast is restored, 0 to 1 (default 1, Heitz & Neyret's operator). */
  contrast?: number;
  /** The large-scale variation's strength, 0 to 1 (default 0 in hex mode, 0.6 in variation mode). */
  variation?: number;
  /** The variation's feature size, in tiles (default 3.7: not a whole number, so it never lines up with the repeat). */
  variationSize?: number;
  /** Another arrangement of the same settings (a whole number, default 0). */
  seed?: number;
}

/** The uniforms behind a patched material (material.userData.noRepeat), changed by setNoRepeat. */
export interface NoRepeatUniforms {
  uNrA: THREE.IUniform<THREE.Vector4>;
  uNrB: THREE.IUniform<THREE.Vector4>;
  uNrC: THREE.IUniform<THREE.Vector4>;
  uNrScale: THREE.IUniform<number>;
  nrHeight: THREE.IUniform<THREE.Texture | null>;
}

const MODES: Record<NoRepeatMode, number> = { plain: 0, hex: 1, variation: 2 };
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Writes `options` into a patched material's uniforms (no recompile). Returns the material. */
export function setNoRepeat<M extends THREE.Material>(m: M, options: NoRepeatOptions = {}): M {
  const u = m.userData.noRepeat as NoRepeatUniforms | undefined;
  if (!u) return m;
  const mode = options.mode ?? 'hex';
  u.uNrA.value.set(MODES[mode] ?? 1, Math.max(0.05, options.cell ?? 0.6), clamp01(options.sharpness ?? 0.6), options.rotation === false ? 0 : 1);
  u.uNrC.value.set(Math.max(1, Math.min(8, options.stretch ?? 1)), ((options.grainAngle ?? 90) * Math.PI) / 180, clamp01(options.across ?? 1), 0);
  u.uNrB.value.set(clamp01(options.contrast ?? 1), clamp01(options.variation ?? (mode === 'variation' ? 0.6 : 0)), Math.max(0.05, options.variationSize ?? 3.7), Math.max(0, Math.round(options.seed ?? 0)));
  u.uNrScale.value = options.repeat ?? 1;
  return m;
}

// (the slot lookups three's chunks make, each replaced by the no-repeat value worked out once at the top of main)
const LOOKUPS: [chunk: string, find: string, put: string][] = [
  ['map_fragment', 'texture2D( map, vMapUv )', 'nrColour'],
  ['roughnessmap_fragment', 'texture2D( roughnessMap, vRoughnessMapUv )', 'nrRough'],
  ['metalnessmap_fragment', 'texture2D( metalnessMap, vMetalnessMapUv )', 'nrMetal'],
  ['aomap_fragment', 'texture2D( aoMap, vAoMapUv )', 'nrAO'],
];
const NORMAL_LOOKUP = 'texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0';

/**
 * Patches a MeshStandardMaterial or MeshPhysicalMaterial whose `map` (and any of normalMap, roughnessMap,
 * metalnessMap, aoMap) hold tiling maps, so they are read without visible repetition; `heightMap` (not a three.js
 * slot) only steers the blend. Wraps any onBeforeCompile already set. Needs WebGL 2 (textureGrad); sets each map to
 * repeat. Returns the material, its uniforms in `userData.noRepeat`.
 */
export function patchNoRepeat<M extends THREE.MeshStandardMaterial>(m: M, options: NoRepeatOptions = {}, heightMap: THREE.Texture | null = null): M {
  const uniforms: NoRepeatUniforms = { uNrA: { value: new THREE.Vector4() }, uNrB: { value: new THREE.Vector4() }, uNrC: { value: new THREE.Vector4(1, Math.PI / 2, 1, 0) }, uNrScale: { value: 1 }, nrHeight: { value: heightMap } };
  m.userData.noRepeat = uniforms;
  setNoRepeat(m, options);
  for (const t of [m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.aoMap, heightMap]) if (t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; }
  const before = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = function (shader, r) {
    before.call(this, shader, r);
    Object.assign(shader.uniforms, uniforms);
    // (what is worked out once a pixel, at the top of main: the three samples' places and weights, sharpened by the
    // height (or the colour's luminance), the variation field, and each map present read through them)
    const has = (t: THREE.Texture | null) => !!t;
    const setup = [
      'nrSetup(vMapUv * uNrScale);',
      heightMap ? 'nrSharpen(nrHeight, false);' : 'nrSharpen(map, true);',
      'vec4 nrV = nrVary(nrUv);',
      'vec4 nrColour = nrSample(map);',
      'nrColour.rgb = clamp(nrColour.rgb * (1.0 + 0.22 * nrV.x) * (1.0 + 0.07 * nrV.y * vec3(1.0, 0.0, -1.0)), 0.0, 1.0);',
      has(m.roughnessMap) ? 'vec4 nrRough = nrSample(roughnessMap);' : '',
      has(m.metalnessMap) ? 'vec4 nrMetal = nrSample(metalnessMap);' : '',
      has(m.aoMap) ? 'vec4 nrAO = nrSample(aoMap);' : '',
      has(m.normalMap) ? 'vec3 nrN = nrNormal(normalMap); nrN.xy *= 1.0 + 0.4 * nrV.w;' : '',
    ].filter(Boolean).join('\n');
    const chunk = (name: string, find: string, put: string) => patch(THREE.ShaderChunk[name as keyof typeof THREE.ShaderChunk] as string, [find, put]);
    let f = patch(shader.fragmentShader, ['#include <common>', `#include <common>\nuniform vec4 uNrA, uNrB, uNrC;\nuniform float uNrScale;\n${heightMap ? 'uniform sampler2D nrHeight;\n' : ''}${NOREPEAT}`]);
    f = patch(f, ['#include <map_fragment>', `${setup}\n${chunk(...LOOKUPS[0])}`]);
    for (const [name, find, put] of LOOKUPS.slice(1)) if (f.includes(`#include <${name}>`) && has(name === 'roughnessmap_fragment' ? m.roughnessMap : name === 'metalnessmap_fragment' ? m.metalnessMap : m.aoMap)) f = patch(f, [`#include <${name}>`, chunk(name, find, put)]);
    // (the roughness varies with the field whether or not there is a roughness map)
    f = patch(f, ['#include <normal_fragment_begin>', 'roughnessFactor = clamp(roughnessFactor + 0.12 * nrV.z, 0.02, 1.0);\n#include <normal_fragment_begin>']);
    if (m.normalMap) f = patch(f, ['#include <normal_fragment_maps>', (THREE.ShaderChunk.normal_fragment_maps as string).split(NORMAL_LOOKUP).join('nrN')]);
    shader.fragmentShader = f;
  };
  m.customProgramCacheKey = function () { return `${key.call(this)}-nr${heightMap ? 'h' : ''}`; };
  m.needsUpdate = true;
  return m;
}

/** Whether this environment can draw WebGL 2 (which three.js needs, and textureGrad with it). */
const webgl2 = () => typeof WebGL2RenderingContext !== 'undefined';

/**
 * A material that lays `maps` over a surface without visible repetition (see NoRepeatOptions). `params` go to the
 * material as made (`physical: true` for a MeshPhysicalMaterial). Null where WebGL 2 is missing or there is no colour
 * map, so a page without it can fall back; never throws for that.
 */
export function noRepeatMaterial(maps: NoRepeatMaps, options: NoRepeatOptions = {}, params: THREE.MeshPhysicalMaterialParameters & { physical?: boolean } = {}): THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial | null {
  if (!webgl2() || !maps?.map) return null;
  const { physical, ...rest } = params;
  // (the colour map holds sRGB colour; a texture loaded without a colour space is taken to be one)
  if (maps.map.colorSpace === THREE.NoColorSpace) maps.map.colorSpace = THREE.SRGBColorSpace;
  const slots = { map: maps.map, normalMap: maps.normalMap ?? null, roughnessMap: maps.roughnessMap ?? null, metalnessMap: maps.metalnessMap ?? null, aoMap: maps.aoMap ?? null };
  const m = physical ? new THREE.MeshPhysicalMaterial({ ...slots, ...rest }) : new THREE.MeshStandardMaterial({ ...slots, ...rest });
  // (a roughness or metalness map multiplies the material's value: 1 unless the caller set one)
  if (slots.roughnessMap && rest.roughness === undefined) m.roughness = 1;
  if (slots.metalnessMap && rest.metalness === undefined) m.metalness = 1;
  return patchNoRepeat(m, options, maps.heightMap ?? null);
}

// ---- the lattice in plain numbers, as the shader works it out: for tests, and for anyone porting it ----

/** The three hexagon centres (integer lattice coordinates) whose samples blend at (x, y) in tiles, for a lattice edge
 * of `cell` tiles stretched `stretch` times along y (the grain's frame), and their weights (barycentric in the triangle,
 * summing to 1). Mirrors nrSetup. */
export function hexWeights(x: number, y: number, cell = 0.6, stretch = 1): { v: [number, number][]; w: [number, number, number] } {
  const px = x / cell, py = y / (cell * Math.max(1, stretch)), sx = px - py * 0.57735027, sy = py * 1.15470054;
  const bx = Math.floor(sx), by = Math.floor(sy), fx = sx - bx, fy = sy - by;
  if (fx + fy < 1) return { v: [[bx, by], [bx + 1, by], [bx, by + 1]], w: [1 - fx - fy, fx, fy] };
  return { v: [[bx + 1, by + 1], [bx + 1, by], [bx, by + 1]], w: [fx + fy - 1, 1 - fy, 1 - fx] };
}

/** The weights sharpened and biased toward the higher sample (h: three heights 0..1), summing to 1. Mirrors nrSharpenW. */
export function sharpenWeights(w: readonly number[], h: readonly number[], sharp = 0.6): [number, number, number] {
  const l = w.map((wi, i) => (1 + 7 * sharp) * Math.log(Math.max(wi, 1e-8)) + 5 * sharp * Math.log(h[i] + 0.05));
  const top = Math.max(...l), x = l.map((li) => Math.exp(li - top)), s = x[0] + x[1] + x[2];
  return [x[0] / s, x[1] / s, x[2] / s];
}
