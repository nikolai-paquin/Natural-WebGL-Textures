// @natural-textures/core/organic: leaves, petals, fruit skin and fish scales. Importing it registers those structures with
// createMaterial.
import { registerStructure } from '../registry';
import type { OrganicStructure } from '../organic';
import { addOrganic } from './material';
import { addScales } from './scales';
import { validateOrganic } from '../organic';

registerStructure(['leaf', 'petal', 'fruit'], { apply: (m, preset, { surface }) => addOrganic(m, preset.structure as OrganicStructure, surface.color), validate: validateOrganic });
registerStructure('scales', { apply: (m, preset) => addScales(m, preset), validate: validateOrganic });

export { validateOrganic, ORGANICS, FRUITS } from '../organic';
export { IRIDESCENCE } from '../glsl/iridescence';

export { organicParams, scalesParams, validateScales, SCALE_SHAPES, type OrganicParams, type ScalesParams } from './params';
export { SCALES, SCALES_COLOUR } from '../glsl/scales';
export { ORGANIC } from '../glsl/organic';
