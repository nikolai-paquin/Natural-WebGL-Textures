// @natural-textures/core/interior: fitted interior surfaces (polished concrete, an epoxy flake floor, terrazzo tiles,
// linoleum, vinyl planks, a chalkboard, a whiteboard, sandpaper, wallpaper, a cork pinboard). Importing it registers
// the interior structure, and its validator, with createMaterial.
import { registerStructure } from '../registry';
import { addLiving } from '../living/material';
import { INTERIOR_HEIGHT, INTERIOR_COLOUR } from '../glsl/interior';
import { interiorParams, validateInterior, type InteriorStructure } from './params';

registerStructure('interior', { apply: (m, preset, { surface }) => addLiving(m, preset, interiorParams(preset.structure as InteriorStructure, surface.color, surface.roughness), 'interior', INTERIOR_HEIGHT, INTERIOR_COLOUR), validate: validateInterior });

export { interiorParams, validateInterior, INTERIOR_KINDS, type InteriorStructure, type InteriorKind } from './params';
export { INTERIOR_HEIGHT, INTERIOR_COLOUR } from '../glsl/interior';
