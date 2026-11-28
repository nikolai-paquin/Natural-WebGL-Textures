// @natural-textures/core/polymer: plastics and films (silicone, latex, open-cell foam, a sponge, expanded
// polystyrene, bubble wrap, holographic foil, mylar, corrugated plastic board, 3D-print layers, a tyre's tread).
// Importing it registers the polymer structure, and its validator, with createMaterial.
import { registerStructure } from '../registry';
import { addLiving } from '../living/material';
import { POLYMER_HEIGHT, POLYMER_COLOUR } from '../glsl/polymer';
import { polymerParams, validatePolymer, type PolymerStructure } from './params';

registerStructure('polymer', { apply: (m, preset, { surface }) => addLiving(m, preset, polymerParams(preset.structure as PolymerStructure, surface.color, surface.roughness), 'polymer', POLYMER_HEIGHT, POLYMER_COLOUR), validate: validatePolymer });

export { polymerParams, validatePolymer, POLYMER_KINDS, type PolymerStructure, type PolymerKind } from './params';
export { POLYMER_HEIGHT, POLYMER_COLOUR } from '../glsl/polymer';
