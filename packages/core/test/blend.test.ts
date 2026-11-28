import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { blendParams, validateBlend, hasBlend, BLEND_LAYERS, BLEND_MODES, BLEND_DEFAULTS } from '../src/blend/params';
import { joinBlend, blendShader } from '../src/blend/index';
import { joinMark } from '../src/mark/apply';
import { markParams } from '../src/mark/params';
import { DEPTH_PARS, DEPTH_FRAG } from '../src/glsl/depth';
import { createMaterial } from '../src/material';
import '../src/all/index';

const ROOT = fileURLToPath(new URL('../../../materials', import.meta.url));
const presets = () => readdirSync(ROOT).flatMap((family) => readdirSync(join(ROOT, family))
  .map((id) => join(ROOT, family, id, 'preset.json')).filter(existsSync).map((f) => JSON.parse(readFileSync(f, 'utf8'))));
const compile = (m: THREE.Material) => {
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader } as unknown as THREE.WebGLProgramParametersWithUniforms;
  m.onBeforeCompile(shader, undefined as unknown as THREE.WebGLRenderer);
  return shader;
};

describe('the blend block', () => {
  it('fills in each layer\'s defaults and clamps', () => {
    expect(blendParams({ layer: 'moss' })).toEqual({ layer: 'moss', amount: 0.5, mode: 'hollows', scale: 2.5, thickness: 0.8, breakup: 0.5, color: '#5a6e22' });
    expect(blendParams({ layer: 'snow', amount: 3, scale: 0, thickness: -1, mode: 'sideways' as never, color: 'white' })).toMatchObject({ amount: 1, scale: 0.5, thickness: 0, mode: 'top', color: '#f3f5f8' });
    for (const l of BLEND_LAYERS) expect(BLEND_MODES).toContain(BLEND_DEFAULTS[l].mode);
  });
  it('names what is wrong', () => {
    expect(validateBlend(undefined)).toEqual([]);
    expect(validateBlend({ layer: 'rust', amount: 0.3, mode: 'edges', scale: 4, thickness: 0.5, breakup: 0.2, color: '#aa5522' })).toEqual([]);
    expect(validateBlend({ layer: 'none' })).toEqual([]);
    expect(validateBlend({ layer: 'mould' })[0]).toMatch(/blend.layer/);
    expect(validateBlend({ layer: 'rust', amount: 2, scale: 40, mode: 'up', color: 'red', thickness: -1, breakup: 'x' })).toHaveLength(6);
    expect(validateBlend({ layer: 'rust', colour: '#000000' })[0]).toMatch(/not a blend setting/);
    expect(validateBlend([])).toEqual(['blend must be an object']);
    expect(hasBlend({ layer: 'none' as never })).toBe(false);
    expect(hasBlend({ layer: 'frost' })).toBe(true);
  });
  it('is sound in every preset that has one', () => {
    const with_ = presets().filter((p) => p.blend);
    expect(with_.length).toBeGreaterThanOrEqual(4);
    for (const p of with_) expect(validateBlend(p.blend), p.id).toEqual([]);
  });
});

describe('joining a blend to a material', () => {
  it('finds every line it patches in the depth layer\'s source, with or without its comments', () => {
    const src = `${DEPTH_PARS}${DEPTH_FRAG}\n#include <transmission_fragment>`;
    const built = src.split('\n').map((l) => { const at = l.indexOf('//'); return (at >= 0 ? l.slice(0, at) : l).trim(); }).filter(Boolean).join('\n');
    for (const s of [src, built]) for (let k = 0; k < BLEND_LAYERS.length; k++) {
      const out = blendShader(s, k, k % BLEND_MODES.length, true);
      expect(out).toContain(`#define BL_KIND ${k}`);
      expect(out).toContain('vec2 s = blH(p, px)');
      expect(out).toContain('blendLook(d, color, rough, metal);');
      expect(out).toContain('* blM0)');
    }
  });
  it('joins every relief-drawing preset, puts its height in the relief map, and changes nothing without one', () => {
    let n = 0;
    for (const p of presets()) {
      if (p.picture) continue;
      const plain = createMaterial(p);
      if (!plain.userData.depth) { expect(joinBlend(plain, { layer: 'rust' })).toBe(false); continue; }
      const before = compile(createMaterial(p)).fragmentShader;
      const m = createMaterial(p);
      expect(joinBlend(m, { layer: 'moss', amount: 0.4 }), p.id).toBe(true);
      const s = compile(m);
      expect(s.fragmentShader, p.id).toContain('#define BL_KIND 1');
      expect(s.uniforms, p.id).toHaveProperty('uBlA');
      expect(m.customProgramCacheKey(), p.id).toMatch(/-blend10t?$/);
      // (the bake's shader gets the layer's height in place of the structure's; the map is drawn with its uniforms)
      expect(m.userData.depth.h, p.id).toContain('#define structureHeight blH');
      expect(m.userData.depth.uniforms.uBlA.value.x).toBe(0.4);
      // (and a mark joins on top of it)
      expect(joinMark(m, markParams({ text: 'A' }), { texture: new THREE.DataTexture(new Uint16Array(4), 2, 2, THREE.RedFormat, THREE.HalfFloatType), width: 2, height: 2, cw: 1, ch: 1, sd: new Float32Array(4), stitches: () => new THREE.DataTexture(new Uint16Array(8), 2, 2, THREE.RGFormat, THREE.HalfFloatType), dispose() {} })).toBe(true);
      expect(compile(m).fragmentShader).toContain('dpMarkH(p)');
      expect(compile(createMaterial(p)).fragmentShader).toBe(before);
      expect(before).not.toContain('BL_KIND');
      n++;
    }
    expect(n).toBeGreaterThan(60);
  });
  it('leaves a material without the depth layer, or a block with no layer, as it was', () => {
    const glass = createMaterial({ version: 1, id: 'g', name: 'g', family: 'glass', description: 'g', technique: 'g', surface: { color: '#ffffff', roughness: 0.1 } } as never);
    expect(joinBlend(glass, { layer: 'frost' })).toBe(false);
    const stone = presets().find((p) => p.id === 'limestone');
    expect(joinBlend(createMaterial(stone), undefined)).toBe(false);
    expect(joinBlend(createMaterial(stone), { layer: 'none' as never })).toBe(false);
  });
});
