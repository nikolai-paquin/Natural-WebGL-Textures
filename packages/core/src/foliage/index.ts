// @natural-textures/core/foliage: leaves, a petal, a seed head, a cactus and needles (fern, palm leaf, maple leaf,
// lotus leaf and lily pad, succulent, eucalyptus, tulip petal, sunflower head, barrel cactus, pine needles). Importing
// it registers the foliage structure, and its validator, with createMaterial.
import { registerStructure } from '../registry';
import { addLiving } from '../living/material';
import { FOLIAGE_HEIGHT, FOLIAGE_COLOUR } from '../glsl/foliage';
import { foliageParams, validateFoliage, type FoliageStructure } from './params';

registerStructure('foliage', { apply: (m, preset, { surface }) => addLiving(m, preset, foliageParams(preset.structure as FoliageStructure, surface.color, surface.roughness), 'foliage', FOLIAGE_HEIGHT, FOLIAGE_COLOUR), validate: validateFoliage });

export { foliageParams, validateFoliage, FOLIAGE_KINDS, type FoliageStructure, type FoliageKind } from './params';
export { FOLIAGE_HEIGHT, FOLIAGE_COLOUR } from '../glsl/foliage';
