// @natural-textures/core/hide: thick and wet skins and sea creatures (an elephant's and a rhino's wrinkled hide, shark
// skin, octopus skin, a starfish, a sea urchin's test, a sponge). Importing it registers the hide structure, and its
// validator, with createMaterial.
import { registerStructure } from '../registry';
import { addLiving } from '../living/material';
import { HIDE_HEIGHT, HIDE_COLOUR } from '../glsl/hide';
import { hideParams, validateHide, type HideStructure } from './params';

registerStructure('hide', { apply: (m, preset, { surface }) => addLiving(m, preset, hideParams(preset.structure as HideStructure, surface.color, surface.roughness), 'hide', HIDE_HEIGHT, HIDE_COLOUR), validate: validateHide });

export { hideParams, validateHide, HIDE_KINDS, type HideStructure, type HideKind } from './params';
export { HIDE_HEIGHT, HIDE_COLOUR } from '../glsl/hide';
