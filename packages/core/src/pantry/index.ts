// @natural-textures/core/pantry: the dry store (sugar crystals, sea-salt flakes, powders, coffee beans, rice and
// sesame, peppercorns, tea leaves, penne, cinnamon quills, vanilla pods). Importing it registers the pantry
// structure, and its validator, with createMaterial.
import { registerStructure } from '../registry';
import { addLiving } from '../living/material';
import { PANTRY_HEIGHT, PANTRY_COLOUR } from '../glsl/pantry';
import { pantryParams, validatePantry, type PantryStructure } from './params';

registerStructure('pantry', { apply: (m, preset, { surface }) => addLiving(m, preset, pantryParams(preset.structure as PantryStructure, surface.color, surface.roughness), 'pantry', PANTRY_HEIGHT, PANTRY_COLOUR), validate: validatePantry });

export { pantryParams, validatePantry, PANTRY_KINDS, type PantryStructure, type PantryKind } from './params';
export { PANTRY_HEIGHT, PANTRY_COLOUR } from '../glsl/pantry';
