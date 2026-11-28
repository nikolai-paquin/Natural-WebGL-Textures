// @natural-textures/core/lumber: sawn and weathered wood (a board of any species with its figure, end grain,
// driftwood, barn boards, spalted wood, herringbone parquet, split shingles, oriented strand board). Importing it
// registers the lumber structure, and its validator, with createMaterial.
import { registerStructure } from '../registry';
import { addLiving } from '../living/material';
import { LUMBER_HEIGHT, LUMBER_COLOUR } from '../glsl/lumber';
import { lumberParams, validateLumber, type LumberStructure } from './params';

registerStructure('lumber', { apply: (m, preset, { surface }) => addLiving(m, preset, lumberParams(preset.structure as LumberStructure, surface.color, surface.roughness), 'lumber', LUMBER_HEIGHT, LUMBER_COLOUR), validate: validateLumber });

export { lumberParams, validateLumber, LUMBER_KINDS, type LumberStructure, type LumberKind } from './params';
export { LUMBER_HEIGHT, LUMBER_COLOUR } from '../glsl/lumber';
