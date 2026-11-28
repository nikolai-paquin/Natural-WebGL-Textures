// @natural-textures/core/ceramic: fired clay and glaze (terracotta, brick, porcelain, celadon, crackle, raku).
// Importing it registers those structures, and their validator, with createMaterial.
import { registerStructure } from '../registry';
import { addCeramic } from './material';
import { validateCeramic } from './params';

registerStructure(['clay', 'glaze'], { apply: (m, preset, { surface }) => addCeramic(m, preset, surface.color, surface.roughness), validate: validateCeramic });

export { ceramicParams, validateCeramic, CERAMICS, type CeramicParams, type CeramicStructure, type ClayStructure, type GlazeStructure } from './params';
export { CERAMIC_HEIGHT, CERAMIC_COLOUR } from '../glsl/ceramic';
