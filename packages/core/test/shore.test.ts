import { describe, expect, it } from 'vitest';
import { validatePreset } from '../src/preset';
import { insectParams, validateInsect, INSECT_KINDS } from '../src/insect/params';
import { marineParams, validateMarine, MARINE_KINDS } from '../src/marine/params';
import { flowParams, validateFlow, FLOW_KINDS } from '../src/flow/params';
import { frozenParams, FROZEN_KINDS } from '../src/frozen/params';
import { litterParams, LITTER_KINDS } from '../src/litter/params';
import { terrainParams, TERRAIN_KINDS } from '../src/terrain/params';
import { INSECT_HEIGHT, INSECT_COLOUR } from '../src/glsl/insect';
import { MARINE_HEIGHT, MARINE_COLOUR } from '../src/glsl/marine';
import { FLOW_HEIGHT, FLOW_COLOUR } from '../src/glsl/flow';
import { FROZEN_HEIGHT, FROZEN_COLOUR } from '../src/glsl/frozen';
import { LITTER_HEIGHT, LITTER_COLOUR } from '../src/glsl/litter';
import { TERRAIN_HEIGHT, TERRAIN_COLOUR } from '../src/glsl/terrain';

const preset = { version: 1, id: 'x', name: 'X', description: 'd', technique: 't', family: 'fish', surface: { color: '#808080', roughness: 0.5 } };

// (the insect, marine and flow entries: their kinds, params, validator, and the GLSL that must hold a block for every
// kind)
const ENTRIES = [
  ['insect', INSECT_KINDS, insectParams, validateInsect, INSECT_HEIGHT + INSECT_COLOUR],
  ['marine', MARINE_KINDS, marineParams, validateMarine, MARINE_HEIGHT + MARINE_COLOUR],
  ['flow', FLOW_KINDS, flowParams, validateFlow, FLOW_HEIGHT + FLOW_COLOUR],
] as const;

describe('the insect, marine and flow entries', () => {
  for (const [type, kinds, params, validate, glsl] of ENTRIES) {
    it(`${type}: every kind has its define in the shapes and the colour, sound numbers and colours`, () => {
      for (const kind of kinds) {
        const p = (params as (s: never, c: string, r: number) => ReturnType<typeof insectParams>)({ type, kind } as never, '#808080', 0.5);
        expect(glsl.split(`defined(${p.define})`).length - 1, `${type} ${kind}`).toBeGreaterThanOrEqual(2);
        expect(p.v.flat().every(Number.isFinite)).toBe(true);
        expect(p.v[0][0]).toBeGreaterThan(0);
        for (const c of p.colors) expect(c).toMatch(/^#[0-9a-f]{6}$/);
        expect((validate as (s: Record<string, unknown>) => string[])({ type, kind })).toEqual([]);
      }
    });
    it(`${type}: names what is wrong`, () => {
      const v = validate as (s: Record<string, unknown>) => string[];
      expect(v({ type, kind: 'nope' })[0]).toMatch(/kind must be one of/);
      expect(v({ type, kind: kinds[0], variation: 2 })[0]).toMatch(/variation must be 0 to 1/);
      expect(v({ type, kind: kinds[0], scale: 1000 })[0]).toMatch(/scale must be/);
      expect(validatePreset({ ...preset, structure: { type, kind: kinds[0] } })).toEqual([]);
    });
  }
  it('makes the see-through kinds see-through, cuts the web and the wing, and gives the tar its coat and the sap its glow', () => {
    expect(insectParams({ type: 'insect', kind: 'dragonfly' }, '#c8ccc0', 0.2)).toMatchObject({ alpha: true, cut: true, uv: true });
    expect(insectParams({ type: 'insect', kind: 'web' }, '#d4d8d8', 0.4)).toMatchObject({ cut: true, uv: true });
    expect(insectParams({ type: 'insect', kind: 'nest' }, '#8a8070', 0.9).alpha).toBeFalsy();
    expect(marineParams({ type: 'marine', kind: 'jellyfish' }, '#b8d0e4', 0.1)).toMatchObject({ alpha: true, glow: true });
    expect(flowParams({ type: 'flow', kind: 'tar' }, '#0b0a09', 0.2).coat).toBe(true);
    expect(flowParams({ type: 'flow', kind: 'sap' }, '#c07818', 0.1).glow).toBe(true);
    expect(marineParams({ type: 'marine', kind: 'oyster', lamellae: 0.9, frills: 0.1, borings: 0.2, tubes: 0.3 }, '#9c9688', 0.8).v[1]).toEqual([0.9, 0.1, 0.2, 0.3]);
  });
});

describe('the ground entries\' new kinds', () => {
  const kinds = [
    ['frozen', FROZEN_KINDS, ['lake', 'icicles', 'hail'], frozenParams, FROZEN_HEIGHT + FROZEN_COLOUR],
    ['litter', LITTER_KINDS, ['tundra'], litterParams, LITTER_HEIGHT + LITTER_COLOUR],
    ['terrain', TERRAIN_KINDS, ['shingle'], terrainParams, TERRAIN_HEIGHT + TERRAIN_COLOUR],
  ] as const;
  for (const [type, all, added, params, glsl] of kinds) {
    it(`${type}: ${added.join(', ')}`, () => {
      for (const kind of added) {
        expect((all as readonly string[]).includes(kind)).toBe(true);
        const p = (params as (s: never, c: string, r: number) => ReturnType<typeof frozenParams>)({ type, kind } as never, '#808080', 0.5);
        expect(glsl.split(`defined(${p.define})`).length - 1, kind).toBeGreaterThanOrEqual(2);
        expect(validatePreset({ ...preset, structure: { type, kind } })).toEqual([]);
      }
    });
  }
});
