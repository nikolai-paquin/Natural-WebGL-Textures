import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { patch, patchAll, edit, expand } from '../src/patch';
import { createMaterial } from '../src/material';
import { createFur } from '../src/fur/fur';
import { createFuzz } from '../src/fabric/fuzz';
import '../src/all/index';

const ROOT = fileURLToPath(new URL('../../../materials', import.meta.url));
const presets = () => readdirSync(ROOT).flatMap((family) => readdirSync(join(ROOT, family))
  .map((id) => join(ROOT, family, id, 'preset.json')).filter(existsSync).map((f) => JSON.parse(readFileSync(f, 'utf8'))));

// Runs a material's onBeforeCompile on three's own shader source for it, as the renderer would.
function compile(m: THREE.Material, lib: keyof typeof THREE.ShaderLib) {
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib[lib].vertexShader, fragmentShader: THREE.ShaderLib[lib].fragmentShader } as unknown as THREE.WebGLProgramParametersWithUniforms;
  m.onBeforeCompile(shader, undefined as unknown as THREE.WebGLRenderer);
  return shader;
}

describe('shader patches', () => {
  it('replace what they find and throw (in tests and development) when they find nothing', () => {
    expect(patch('a #include <x> b', ['#include <x>', 'y'])).toBe('a y b');
    expect(() => patch('a b', ['#include <x>', 'y'])).toThrow(/found nothing to replace: #include <x>/);
    expect(edit('p q').replace('p', 'r').replace('q', 's').text).toBe('r s');
    expect(() => edit('p q').replace('z', 'r')).toThrow(/found nothing/);
    expect(patchAll('l; l;', 'l;', 'm;')).toBe('m; m;');
    expect(() => patchAll('l;', 'k;', 'm;')).toThrow(/found nothing/);
    // ($ in a replacement is kept as it is, not read as a pattern)
    expect(patch('a', ['a', '$&$1'])).toBe('$&$1');
  });
  it('write out an include so lines inside it can be patched', () => {
    const s = expand('x\n#include <lights_fragment_begin>\ny', 'lights_fragment_begin');
    expect(s).toContain('getDirectionalLightInfo( directionalLight, directLight );');
    expect(expand(s, 'lights_fragment_begin')).toBe(s);
  });
  it('all apply to three\'s own shaders, for every preset in materials/', () => {
    const dense = new THREE.Mesh(new THREE.SphereGeometry(1, 192, 144));
    let n = 0;
    for (const p of presets()) {
      if (p.picture) continue;
      const m = createMaterial(p);
      const s = compile(m, 'physical');
      // (a family drawing relief self-shadows toward the key light: the line is inside the light loop, written out)
      if (m.userData.depth) {
        expect(s.fragmentShader, p.id).toContain('directLight.color *= depthShadow(dps, directLight.direction);');
        const shadow = m.userData.depth.prepare(dense) as THREE.Material | undefined;
        if (shadow) expect(() => compile(shadow, 'depth'), `${p.id} shadow`).not.toThrow();
      }
      n++;
    }
    expect(n).toBeGreaterThan(40);
  });
  it('apply to the fur coat and the cloth\'s fibre halo', () => {
    const fur = createFur(new THREE.SphereGeometry(1, 16, 12), { structure: { type: 'fur' } as never, layers: 4 });
    expect(() => compile(fur.object.material as THREE.Material, 'standard')).not.toThrow();
    const linen = presets().find((p) => p.id === 'wool');
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 8, 8), createMaterial(linen));
    const fuzz = createFuzz(mesh);
    if (fuzz) expect(() => compile(fuzz.object.material as THREE.Material, 'physical')).not.toThrow();
  });
});
