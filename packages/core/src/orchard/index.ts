// @natural-textures/core/orchard: fruit skins (strawberry, watermelon rind, pineapple, kiwi and peach fuzz, banana
// peel, pomegranate, grape bloom, lemon and avocado rind, coconut husk). Importing it registers the orchard
// structure, and its validator, with createMaterial.
import { registerStructure } from '../registry';
import { addLiving } from '../living/material';
import { ORCHARD_HEIGHT, ORCHARD_COLOUR } from '../glsl/orchard';
import { orchardParams, validateOrchard, type OrchardStructure } from './params';

registerStructure('orchard', { apply: (m, preset, { surface }) => addLiving(m, preset, orchardParams(preset.structure as OrchardStructure, surface.color, surface.roughness), 'orchard', ORCHARD_HEIGHT, ORCHARD_COLOUR), validate: validateOrchard });

export { orchardParams, validateOrchard, ORCHARD_KINDS, type OrchardStructure, type OrchardKind } from './params';
export { ORCHARD_HEIGHT, ORCHARD_COLOUR } from '../glsl/orchard';
