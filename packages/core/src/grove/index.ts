// @natural-textures/core/grove: bark and the woody parts of plants (birch bark, pine bark, a palm trunk, roots over
// soil, a pine cone, a lotus pod, thatch). Importing it registers the grove structure, and its validator, with
// createMaterial.
import { registerStructure } from '../registry';
import { addLiving } from '../living/material';
import { GROVE_HEIGHT, GROVE_COLOUR } from '../glsl/grove';
import { groveParams, validateGrove, type GroveStructure } from './params';

registerStructure('grove', { apply: (m, preset, { surface }) => addLiving(m, preset, groveParams(preset.structure as GroveStructure, surface.color, surface.roughness), 'grove', GROVE_HEIGHT, GROVE_COLOUR), validate: validateGrove });

export { groveParams, validateGrove, GROVE_KINDS, type GroveStructure, type GroveKind } from './params';
export { GROVE_HEIGHT, GROVE_COLOUR } from '../glsl/grove';
