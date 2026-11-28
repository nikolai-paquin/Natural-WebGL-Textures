// @natural-textures/core/timber: wood and plant surfaces beyond plain rings (charred wood, burl, knotty pine, a
// plywood edge, cork, bark, bamboo, woven cane). Importing it registers the timber structure, and its validator,
// with createMaterial.
import { registerStructure } from '../registry';
import { addTimber } from './material';
import { validateTimber } from './params';

registerStructure('timber', { apply: (m, preset, { surface }) => addTimber(m, preset, surface.color, surface.roughness), validate: validateTimber });

export { timberParams, validateTimber, TIMBER_KINDS, type TimberParams, type TimberStructure, type TimberKind } from './params';
export { TIMBER_HEIGHT, TIMBER_COLOUR } from '../glsl/timber';
