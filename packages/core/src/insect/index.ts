// @natural-textures/core/insect: what insects and spiders build and wear (a hornet's paper nest, an orb web, a
// dragonfly's wing, a silk cocoon, a moth's wing). Importing it registers the insect structure, and its validator,
// with createMaterial.
import { registerStructure } from '../registry';
import { addLiving } from '../living/material';
import { INSECT_HEIGHT, INSECT_COLOUR } from '../glsl/insect';
import { insectParams, validateInsect, type InsectStructure } from './params';

registerStructure('insect', { apply: (m, preset, { surface }) => addLiving(m, preset, insectParams(preset.structure as InsectStructure, surface.color, surface.roughness), 'insect', INSECT_HEIGHT, INSECT_COLOUR), validate: validateInsect });

export { insectParams, validateInsect, INSECT_KINDS, type InsectStructure, type InsectKind } from './params';
export { INSECT_HEIGHT, INSECT_COLOUR } from '../glsl/insect';
