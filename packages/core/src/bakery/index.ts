// @natural-textures/core/bakery: baked and ripened things (a loaf's crust, a croissant, sourdough's crumb, a biscuit,
// a waffle; a clothbound cheese rind, blue cheese, parmesan). Importing it registers the bakery structure, and its
// validator, with createMaterial.
import { registerStructure } from '../registry';
import { addLiving } from '../living/material';
import { BAKERY_HEIGHT, BAKERY_COLOUR } from '../glsl/bakery';
import { bakeryParams, validateBakery, type BakeryStructure } from './params';

registerStructure('bakery', { apply: (m, preset, { surface }) => addLiving(m, preset, bakeryParams(preset.structure as BakeryStructure, surface.color, surface.roughness), 'bakery', BAKERY_HEIGHT, BAKERY_COLOUR), validate: validateBakery });

export { bakeryParams, validateBakery, BAKERY_KINDS, type BakeryStructure, type BakeryKind } from './params';
export { BAKERY_HEIGHT, BAKERY_COLOUR } from '../glsl/bakery';
