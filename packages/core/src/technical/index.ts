// @natural-textures/core/technical: technical textiles and boards (nylon webbing, hook-and-loop tape, artificial turf,
// kevlar cloth, glass fibre in resin, a coated tarpaulin, felt board, a circuit board). Importing it registers the
// technical structure, and its validator, with createMaterial.
import { registerStructure } from '../registry';
import { addLiving } from '../living/material';
import { TECHNICAL_HEIGHT, TECHNICAL_COLOUR } from '../glsl/technical';
import { technicalParams, validateTechnical, type TechnicalStructure } from './params';

registerStructure('technical', { apply: (m, preset, { surface }) => addLiving(m, preset, technicalParams(preset.structure as TechnicalStructure, surface.color, surface.roughness), 'technical', TECHNICAL_HEIGHT, TECHNICAL_COLOUR), validate: validateTechnical });

export { technicalParams, validateTechnical, TECHNICAL_KINDS, type TechnicalStructure, type TechnicalKind } from './params';
export { TECHNICAL_HEIGHT, TECHNICAL_COLOUR } from '../glsl/technical';
