// @natural-textures/core/frozen: snow, ice and frost on the ground (fresh powder, packed snow, glacier ice,
// hoarfrost, permafrost). Importing it registers the frozen structure, and its validator, with createMaterial.
import { registerStructure } from '../registry';
import { addLiving } from '../living/material';
import { FROZEN_HEIGHT, FROZEN_COLOUR } from '../glsl/frozen';
import { frozenParams, validateFrozen, type FrozenStructure } from './params';

registerStructure('frozen', { apply: (m, preset, { surface }) => addLiving(m, preset, frozenParams(preset.structure as FrozenStructure, surface.color, surface.roughness), 'frozen', FROZEN_HEIGHT, FROZEN_COLOUR), validate: validateFrozen });

export { frozenParams, validateFrozen, FROZEN_KINDS, type FrozenStructure, type FrozenKind } from './params';
export { FROZEN_HEIGHT, FROZEN_COLOUR } from '../glsl/frozen';
