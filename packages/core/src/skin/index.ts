// @natural-textures/core/skin: bare skins (a frog's wet skin, a toad's warts, a bat's wing membrane, a whale's skin
// with barnacles and scars). Importing it registers the skin structure, and its validator, with createMaterial.
import { registerStructure } from '../registry';
import { addLiving } from '../living/material';
import { SKIN_HEIGHT, SKIN_COLOUR } from '../glsl/skin';
import { skinParams, validateSkin, type SkinStructure } from './params';

registerStructure('skin', { apply: (m, preset, { surface }) => addLiving(m, preset, skinParams(preset.structure as SkinStructure, surface.color, surface.roughness), 'skin', SKIN_HEIGHT, SKIN_COLOUR), validate: validateSkin });

export { skinParams, validateSkin, SKIN_KINDS, type SkinStructure, type SkinKind } from './params';
export { SKIN_HEIGHT, SKIN_COLOUR } from '../glsl/skin';
