// @natural-textures/core/confection: moulded, poured and cut sweet things and fats (a dark chocolate bar, caramel and
// toffee, butter, marzipan, icing, a jelly, honeycomb). Importing it registers the confection structure, and its
// validator, with createMaterial.
import { registerStructure } from '../registry';
import { addLiving } from '../living/material';
import { CONFECTION_HEIGHT, CONFECTION_COLOUR } from '../glsl/confection';
import { confectionParams, validateConfection, type ConfectionStructure } from './params';

registerStructure('confection', { apply: (m, preset, { surface }) => addLiving(m, preset, confectionParams(preset.structure as ConfectionStructure, surface.color, surface.roughness), 'confection', CONFECTION_HEIGHT, CONFECTION_COLOUR), validate: validateConfection });

export { confectionParams, validateConfection, CONFECTION_KINDS, type ConfectionStructure, type ConfectionKind } from './params';
export { CONFECTION_HEIGHT, CONFECTION_COLOUR } from '../glsl/confection';
