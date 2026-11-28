import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { finishValue, finishParams, finishApplies, SURFACE_FINISHES } from '../src/finish';
import { createMaterial } from '../src/material';
import { validatePreset, type MaterialPreset } from '../src/preset';
import { channelMaterial, unlit, CHANNELS } from '../src/unlit/index';

const plain = { version: 1, id: 'x', name: 'X', family: 'stone', description: 'd', technique: 't', surface: { color: '#808080', roughness: 0.5 } } as MaterialPreset;
// (a shader as three hands it to onBeforeCompile: only the lines the finish and the channels look for)
const shader = () => ({ uniforms: {} as Record<string, THREE.IUniform>, vertexShader: 'void main() {}', fragmentShader: '#include <common>\nvoid main() {\n#include <roughnessmap_fragment>\n#include <lights_physical_fragment>\n#include <dithering_fragment>\n}' });

describe('finish', () => {
  it('names map to 0, 0.5 and 1; as made and nonsense to null; numbers clamp', () => {
    expect(SURFACE_FINISHES).toEqual(['as-made', 'matte', 'satin', 'gloss']);
    expect([finishValue('matte'), finishValue('satin'), finishValue('gloss')]).toEqual([0, 0.5, 1]);
    expect(finishValue('as-made')).toBeNull();
    expect(finishValue('shiny')).toBeNull();
    expect(finishValue(undefined)).toBeNull();
    expect(finishValue(2)).toBe(1);
    expect(finishValue(-1)).toBe(0);
  });
  it('remaps roughness into a range that falls as it goes from matte to gloss, reflectance and coat rising', () => {
    let last = finishParams(0);
    expect(last[0]).toBeGreaterThan(0.7); // (matte: nothing smoother than 0.78)
    expect(finishParams(1)[1]).toBeLessThan(0.35); // (gloss: nothing rougher than 0.3)
    for (let v = 0.05; v <= 1.0001; v += 0.05) {
      const p = finishParams(v);
      expect(p[0]).toBeLessThanOrEqual(last[0] + 1e-9);
      expect(p[1]).toBeLessThanOrEqual(last[1] + 1e-9);
      expect(p[2]).toBeGreaterThanOrEqual(last[2] - 1e-9);
      expect(p[3]).toBeGreaterThanOrEqual(last[3] - 1e-9);
      expect(p[0]).toBeLessThan(p[1]); // (a remap, not a flat value: the material's own variation is kept)
      last = p;
    }
    expect(finishParams(0)[3]).toBe(0); // (matte strips a clear coat)
  });
  it('leaves glass, liquids, gems, fur, light-carrying and picture presets alone', () => {
    expect(finishApplies(plain)).toBe(true);
    for (const type of ['glass', 'wax', 'honey', 'fluid', 'gem', 'fur']) expect(finishApplies({ ...plain, structure: { type } } as MaterialPreset)).toBe(false);
    for (const type of ['stone', 'weave', 'paper', 'clay', 'coating', 'nature', 'scales']) expect(finishApplies({ ...plain, structure: { type } } as MaterialPreset)).toBe(true);
    expect(finishApplies({ ...plain, surface: { ...plain.surface, transmission: 0.5 } })).toBe(false);
    expect(finishApplies({ ...plain, picture: { map: 'a.webp' } })).toBe(false);
  });
  it('is a preset field the validator checks', () => {
    for (const f of ['as-made', 'matte', 'satin', 'gloss', 0, 0.3, 1]) expect(validatePreset({ ...plain, finish: f })).toEqual([]);
    for (const f of ['shiny', 1.5, -0.1, null]) expect(validatePreset({ ...plain, finish: f } as unknown as MaterialPreset).join()).toMatch(/finish/);
  });
  it('joins nothing as made, and the remap just before three works out the physical material otherwise', () => {
    const made = createMaterial(plain), s0 = shader();
    made.onBeforeCompile(s0 as never, null as never);
    expect(s0.fragmentShader).not.toMatch(/uFinish/);
    for (const m of [createMaterial(plain, { finish: 'matte' }), createMaterial({ ...plain, finish: 'gloss' })]) {
      const s = shader();
      m.onBeforeCompile(s as never, null as never);
      const f = s.fragmentShader;
      expect(f).toMatch(/uniform vec4 uFinish/);
      expect(f.indexOf('roughnessFactor = mix(uFinish.x')).toBeGreaterThan(f.indexOf('#include <roughnessmap_fragment>'));
      expect(f.indexOf('roughnessFactor = mix(uFinish.x')).toBeLessThan(f.indexOf('#include <lights_physical_fragment>'));
      expect(f.indexOf('material.specularColor *= uFinish.z')).toBeGreaterThan(f.indexOf('#include <lights_physical_fragment>'));
      expect(m.customProgramCacheKey()).toMatch(/finish/);
    }
    // (the option wins over the preset's own; and the value can change with no recompile)
    const m = createMaterial({ ...plain, finish: 'gloss' }, { finish: 'matte' }), s = shader();
    m.onBeforeCompile(s as never, null as never);
    expect((s.uniforms.uFinish.value as number[])[0]).toBeCloseTo(0.78);
    m.userData.finish.set(1);
    expect((s.uniforms.uFinish.value as number[])[0]).toBeCloseTo(0.03);
    // ('as-made' in the option means the preset's own)
    const own = createMaterial({ ...plain, finish: 'satin' }, { finish: 'as-made' }), s2 = shader();
    own.onBeforeCompile(s2 as never, null as never);
    expect((s2.uniforms.uFinish.value as number[])[0]).toBeCloseTo(0.38);
  });
});

describe('unlit and channels', () => {
  it('writes the chosen channel last, after tone mapping, the albedo sRGB-encoded', () => {
    const ch = { value: CHANNELS.roughness }, m = channelMaterial(new THREE.MeshPhysicalMaterial(), ch), s = shader();
    m.onBeforeCompile(s as never, null as never);
    expect(s.uniforms.uNtCh).toBe(ch);
    const tail = s.fragmentShader.slice(s.fragmentShader.indexOf('#include <dithering_fragment>'));
    expect(tail).toMatch(/sRGBTransferOETF\(vec4\(clamp\(diffuseColor\.rgb/);
    expect(tail).toMatch(/uNtCh == 2\) gl_FragColor = vec4\(vec3\(clamp\(roughnessFactor/);
    expect(m.customProgramCacheKey()).toMatch(/-ch$/);
  });
  it('the unlit view is the albedo channel, or albedo times occlusion', () => {
    const a = new THREE.MeshPhysicalMaterial(), b = new THREE.MeshPhysicalMaterial(), sa = shader(), sb = shader();
    unlit(a).onBeforeCompile(sa as never, null as never);
    unlit(b, true).onBeforeCompile(sb as never, null as never);
    expect(sa.uniforms.uNtCh.value).toBe(CHANNELS.albedo);
    expect(sb.uniforms.uNtCh.value).toBe(CHANNELS.albedoAo);
    expect(a.userData.unlit).toBe(true);
  });
});
