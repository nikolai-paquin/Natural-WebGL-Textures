// @natural-textures/core/textile: cloth that is not a plain weave (corduroy, felt, lace, tulle, sequins, embroidery,
// quilted, terry). Importing it registers the textile structure, and its validator, with createMaterial. It hangs on
// the same simulated drape as woven cloth: a page showing it on a cloth also imports `@natural-textures/core/fabric`.
import { registerStructure } from '../registry';
import { addTextile } from './material';
import { validateTextile } from './params';

registerStructure('textile', { apply: (m, preset, { surface }) => addTextile(m, preset, surface.color), validate: validateTextile });

export { textileParams, validateTextile, TEXTILE_KINDS, type TextileParams, type TextileStructure, type TextileKind } from './params';
export { TEXTILE } from '../glsl/textile';
