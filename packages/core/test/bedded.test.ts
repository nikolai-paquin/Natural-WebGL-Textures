import { describe, expect, it } from 'vitest';
import { LIVING } from '../src/glsl/living';
import { SKIN_HEIGHT, SKIN_COLOUR } from '../src/glsl/skin';
import { ROCK_HEIGHT, ROCK_COLOUR } from '../src/glsl/rock';
import { MARINE_HEIGHT, MARINE_COLOUR } from '../src/glsl/marine';
import { FLOW_HEIGHT, FLOW_COLOUR } from '../src/glsl/flow';
import { FROZEN_HEIGHT, FROZEN_COLOUR } from '../src/glsl/frozen';
import { TERRAIN_HEIGHT, TERRAIN_COLOUR } from '../src/glsl/terrain';

// (one kind's block in a chunk: from its #if or #elif to the next #elif or #endif)
function block(src: string, define: string): string {
  const m = new RegExp(`#(?:el)?if defined\\(${define}\\)\\n`).exec(src);
  if (!m) return '';
  const rest = src.slice(m.index + m[0].length);
  const end = rest.search(/\n#(?:elif|endif)/);
  return end < 0 ? rest : rest.slice(0, end);
}

// Features bedded into their surface rather than laid on it (V7-04): the raised ones join it with a fillet (lvSmax),
// and every one has the contact occlusion read from the baked relief (lvContact) round its foot.
const KINDS: [string, string, string, boolean][] = [
  ['SK_TOAD', SKIN_HEIGHT, SKIN_COLOUR, true],
  ['SK_WHALE', SKIN_HEIGHT, SKIN_COLOUR, true],
  ['RK_CONGLOMERATE', ROCK_HEIGHT, ROCK_COLOUR, true],
  ['MR_OYSTER', MARINE_HEIGHT, MARINE_COLOUR, false],
  ['MR_BARNACLES', MARINE_HEIGHT, MARINE_COLOUR, true],
  ['FW_SAP', FLOW_HEIGHT, FLOW_COLOUR, true],
  ['FZ_HAIL', FROZEN_HEIGHT, FROZEN_COLOUR, true],
  ['GR_SHINGLE', TERRAIN_HEIGHT, TERRAIN_COLOUR, true],
];

describe('bedded features', () => {
  it('the shared helpers are declared once in LIVING', () => {
    for (const fn of ['float lvSmax(', 'float lvLobe(', 'float lvContact(', 'vec4 lvCell4(']) expect(LIVING.split(fn).length - 1, fn).toBe(1);
    // (the contact reads the baked map, never the height function)
    const contact = LIVING.slice(LIVING.indexOf('float lvContact('), LIVING.indexOf('\n}\n', LIVING.indexOf('float lvContact(')));
    expect(contact).toContain('dpBakeTap(');
    expect(contact).not.toMatch(/lvAt\(|lvHeight\(|structureHeight\(/);
  });
  for (const [d, height, colour, raised] of KINDS) {
    it(`${d}: fillet at the foot and contact occlusion`, () => {
      const h = block(height, d), c = block(colour, d);
      expect(h.length, `${d} height block`).toBeGreaterThan(0);
      expect(c, `${d} colour`).toContain('lvContact(');
      if (raised) expect(h, `${d} height`).toContain('lvSmax(');
    });
  }
});
