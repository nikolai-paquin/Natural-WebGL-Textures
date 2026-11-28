// @natural-textures/core/tanned: leathers whose surface is more than grain (ostrich with its quill follicles, tooled
// and carved leather). Importing it registers the tanned structure, and its validator, with createMaterial.
import { registerStructure } from '../registry';
import { addLiving } from '../living/material';
import { TANNED_HEIGHT, TANNED_COLOUR } from '../glsl/tanned';
import { tannedParams, validateTanned, type TannedStructure } from './params';

registerStructure('tanned', { apply: (m, preset, { surface }) => addLiving(m, preset, tannedParams(preset.structure as TannedStructure, surface.color, surface.roughness), 'tanned', TANNED_HEIGHT, TANNED_COLOUR), validate: validateTanned });

export { tannedParams, validateTanned, TANNED_KINDS, type TannedStructure, type TannedKind } from './params';
export { TANNED_HEIGHT, TANNED_COLOUR } from '../glsl/tanned';
