// @natural-textures/core/marine: the sea's creatures and what they leave (acorn barnacles, an oyster's shell, a
// nautilus, a sand dollar, a moon jellyfish, sea foam). Importing it registers the marine structure, and its
// validator, with createMaterial.
import { registerStructure } from '../registry';
import { addLiving } from '../living/material';
import { MARINE_HEIGHT, MARINE_COLOUR } from '../glsl/marine';
import { marineParams, validateMarine, type MarineStructure } from './params';

registerStructure('marine', { apply: (m, preset, { surface }) => addLiving(m, preset, marineParams(preset.structure as MarineStructure, surface.color, surface.roughness), 'marine', MARINE_HEIGHT, MARINE_COLOUR), validate: validateMarine });

export { marineParams, validateMarine, MARINE_KINDS, type MarineStructure, type MarineKind } from './params';
export { MARINE_HEIGHT, MARINE_COLOUR } from '../glsl/marine';
