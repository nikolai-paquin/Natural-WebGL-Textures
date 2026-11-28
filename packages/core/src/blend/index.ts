// @natural-textures/core/blend: one material creeping over another by an amount: rust over steel, moss over stone,
// frost over glass, gold leaf flaking off wood, paint peeling off plaster. A preset's optional `blend` block
// (params.ts) names the layer, how far it has spread, where it starts and how thick it is. Registers nothing: a page
// showing a blended preset imports this entry and joins the layer to the material createMaterial made:
//
//   import { joinBlend } from '@natural-textures/core/blend';
//   const m = createMaterial(preset);
//   joinBlend(m, preset.blend);
//
// The <natural-texture> element does this by itself. The layer becomes part of the material's height (glsl/blend.ts),
// so it needs a material that draws the shared depth layer (stone, wood, metal, glass, ceramic, gem, timber, paper,
// leather, cloth, coatings, organics): on any other (a liquid, fur, a plain or picture material) joinBlend leaves the
// material as it was and returns false. Its thickness is carried in the depth layer's relief map, which holds up to
// about the base's own relief depth again in its large channel (the rest goes to the fine one): over a nearly flat
// base a thick layer is drawn thinner than asked.
import * as THREE from 'three';
import { patch, expand } from '../patch';
import { blendHeight, BLEND_LOOK, BLEND_OPAQUE } from '../glsl/blend';
import { blendParams, hasBlend, BLEND_LAYERS, BLEND_MODES, type BlendBlock } from './params';

export { blendParams, validateBlend, hasBlend, BLEND_LAYERS, BLEND_MODES, BLEND_DEFAULTS, type BlendBlock, type BlendParams, type BlendLayer, type BlendMode } from './params';
export { blendHeight, BLEND_LOOK } from '../glsl/blend';

/** How thick a layer of thickness 1 stands, in object units (a specimen is about 2 across): a drift of snow. */
export const BLEND_THICK = 0.04;

const WEAR = 'void depthWear(Depth d, inout vec3 color, inout float rough, inout float metal) {';
// The patches into the material's fragment stage, each on one line of the depth layer's code (no comment or
// indentation in it: the built engine strips both): the layer's height declared before the relief and used for it;
// its uniforms, globals and height after the base's height (before the map's reader, the first thing after it); what
// it found at the marched point kept; and its look laid on after the base's own wear (depthWear made a wrapper that
// runs the base's wear, then the layer's).
const PATCHES = (code: string): [string, string][] => [
  ['vec2 structureHeight(vec3 p, float px);', 'vec2 structureHeight(vec3 p, float px);\nvec2 blH(vec3 p, float px);'],
  ['vec2 s = structureHeight(p, px), w = dpWear(p, px, s.x, m);', 'vec2 s = blH(p, px), w = dpWear(p, px, s.x, m);'],
  ['float dpReliefB(vec3 p, float lod, float big) {', `${code}\nfloat dpReliefB(vec3 p, float lod, float big) {`],
  ['d.r = dpRelief(d.p, px, 1.0, d.m);', 'd.r = dpRelief(d.p, px, 1.0, d.m); blM0 = blM; blU0 = blU; blN0 = blN; blC0 = blC; blHalo0 = blHalo; blFn0 = blFn;'],
  [WEAR, `${BLEND_LOOK}\nvoid dpWearBase(Depth d, inout vec3 color, inout float rough, inout float metal);\n${WEAR}\ndpWearBase(d, color, rough, metal);\nblendLook(d, color, rough, metal);\n}\nvoid dpWearBase(Depth d, inout vec3 color, inout float rough, inout float metal) {`],
];

/** The depth layer's fragment stage with layer `kind` growing by `mode` joined in (indices in BLEND_LAYERS and
 * BLEND_MODES); for a material that lets light through, the layer holds it back where it lies. */
export function blendShader(fs: string, kind: number, mode: number, through = false): string {
  let out = patch(fs, ...PATCHES(blendHeight(kind, mode)));
  if (through) out = patch(expand(out, 'transmission_fragment'), ['material.transmission = transmission;', `material.transmission = transmission * (1.0 - ${BLEND_OPAQUE[kind].toFixed(2)} * blM0);`]);
  return out;
}

/** Joins a blend to a material made by createMaterial, if it draws the depth layer (returns false and leaves it as it
 * was if not, or if the block names no layer). Call it before the material is first drawn. */
export function joinBlend(m: THREE.Material, block: BlendBlock | undefined | null): boolean {
  const depth = m.userData?.depth as { uniforms?: Record<string, THREE.IUniform>; h?: string } | undefined;
  if (!hasBlend(block) || !depth?.uniforms) return false;
  const p = blendParams(block), kind = BLEND_LAYERS.indexOf(p.layer), mode = BLEND_MODES.indexOf(p.mode);
  const uniforms = {
    uBlA: { value: new THREE.Vector4(p.amount, p.thickness * BLEND_THICK, p.scale, p.breakup) },
    uBlC: { value: new THREE.Color(p.color) },
  };
  // (into the depth layer's own uniforms, so the relief map is drawn with them and drawn again when they change; and
  // the layer's height after the base's in the map's shader, standing in for it there)
  Object.assign(depth.uniforms, uniforms);
  depth.h = `${blendHeight(kind, mode)}#undef structureHeight\n#define structureHeight blH\n`;
  const through = ((m as THREE.MeshPhysicalMaterial).transmission ?? 0) > 0;
  const compile = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = function (shader, r) {
    compile.call(this, shader, r);
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = blendShader(shader.fragmentShader, kind, mode, through);
  };
  m.customProgramCacheKey = function () { return `${key.call(this)}-blend${kind}${mode}${through ? 't' : ''}`; };
  m.userData.blend = uniforms;
  m.needsUpdate = true;
  return true;
}
