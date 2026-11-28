// @natural-textures/core/litter: plant litter on the ground (a lawn's grass, straw, hay, the forest floor's leaves,
// needles and twigs, peat). Importing it registers the litter structure, and its validator, with createMaterial.
import { registerStructure } from '../registry';
import { addLiving } from '../living/material';
import { LITTER_HEIGHT, LITTER_COLOUR } from '../glsl/litter';
import { litterParams, validateLitter, type LitterStructure } from './params';

registerStructure('litter', { apply: (m, preset, { surface }) => addLiving(m, preset, litterParams(preset.structure as LitterStructure, surface.color, surface.roughness), 'litter', LITTER_HEIGHT, LITTER_COLOUR), validate: validateLitter });

export { litterParams, validateLitter, LITTER_KINDS, type LitterStructure, type LitterKind } from './params';
export { LITTER_HEIGHT, LITTER_COLOUR } from '../glsl/litter';
