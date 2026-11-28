// @natural-textures/core/cordage: rope, twine, basketry and netting (three-strand rope, two-ply twine, willow randing,
// a plaited rush mat, a knotted fishing net). Importing it registers the cordage structure, and its validator, with
// createMaterial.
import { registerStructure } from '../registry';
import { addLiving } from '../living/material';
import { CORDAGE_HEIGHT, CORDAGE_COLOUR } from '../glsl/cordage';
import { cordageParams, validateCordage, type CordageStructure } from './params';

registerStructure('cordage', { apply: (m, preset, { surface }) => addLiving(m, preset, cordageParams(preset.structure as CordageStructure, surface.color, surface.roughness), 'cordage', CORDAGE_HEIGHT, CORDAGE_COLOUR), validate: validateCordage });

export { cordageParams, validateCordage, CORDAGE_KINDS, type CordageStructure, type CordageKind } from './params';
export { CORDAGE_HEIGHT, CORDAGE_COLOUR } from '../glsl/cordage';
