// @natural-textures/core/plumage: feathers seen close (a bed of down, flight and tail feathers laid side by side).
// Importing it registers the plumage structure, and its validator, with createMaterial.
import { registerStructure } from '../registry';
import { addLiving } from '../living/material';
import { PLUMAGE_HEIGHT, PLUMAGE_COLOUR } from '../glsl/plumage';
import { plumageParams, validatePlumage, type PlumageStructure } from './params';

registerStructure('plumage', { apply: (m, preset, { surface }) => addLiving(m, preset, plumageParams(preset.structure as PlumageStructure, surface.color, surface.roughness), 'plumage', PLUMAGE_HEIGHT, PLUMAGE_COLOUR), validate: validatePlumage });

export { plumageParams, validatePlumage, PLUMAGE_KINDS, type PlumageStructure, type PlumageKind } from './params';
export { PLUMAGE_HEIGHT, PLUMAGE_COLOUR } from '../glsl/plumage';
