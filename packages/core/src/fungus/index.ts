// @natural-textures/core/fungus: fungi and soft plant matter (a mushroom's gills, a fly agaric's cap, a bracket
// fungus, a leaf skeleton, kelp). Importing it registers the fungus structure, and its validator, with createMaterial.
import { registerStructure } from '../registry';
import { addLiving } from '../living/material';
import { FUNGUS_HEIGHT, FUNGUS_COLOUR } from '../glsl/fungus';
import { fungusParams, validateFungus, type FungusStructure } from './params';

registerStructure('fungus', { apply: (m, preset, { surface }) => addLiving(m, preset, fungusParams(preset.structure as FungusStructure, surface.color, surface.roughness), 'fungus', FUNGUS_HEIGHT, FUNGUS_COLOUR), validate: validateFungus });

export { fungusParams, validateFungus, FUNGUS_KINDS, type FungusStructure, type FungusKind } from './params';
export { FUNGUS_HEIGHT, FUNGUS_COLOUR } from '../glsl/fungus';
