// @natural-textures/core/coating: paint, weather and made surfaces (oil paint impasto, lacquer, vitreous enamel, snow,
// drying mud, peeling paint, rust bloom, limewash, soft-touch plastic, rubber, carbon fibre, neoprene).
// Importing it registers the coating structure, and its validator, with createMaterial.
import { registerStructure } from '../registry';
import { addCoating } from './material';
import { validateCoating } from './params';

registerStructure('coating', { apply: (m, preset, { surface }) => addCoating(m, preset, surface.color, surface.roughness), validate: validateCoating });

export { coatingParams, validateCoating, COATING_KINDS, type CoatingParams, type CoatingStructure, type CoatingKind } from './params';
export { COATING_HEIGHT, COATING_COLOUR } from '../glsl/coating';
