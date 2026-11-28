// @natural-textures/core/rock: rocks as they are found (a knapped flint nodule, banded gneiss, garnet mica schist, a
// conglomerate, a welded tuff, an ammonite in limestone, a polished section of petrified wood).
// Importing it registers the rock structure, and its validator, with createMaterial.
import { registerStructure } from '../registry';
import { addLiving } from '../living/material';
import { ROCK_HEIGHT, ROCK_COLOUR } from '../glsl/rock';
import { rockParams, validateRock, type RockStructure } from './params';

registerStructure('rock', { apply: (m, preset, { surface }) => addLiving(m, preset, rockParams(preset.structure as RockStructure, surface.color, surface.roughness), 'rock', ROCK_HEIGHT, ROCK_COLOUR), validate: validateRock });

export { rockParams, validateRock, ROCK_KINDS, type RockStructure, type RockKind } from './params';
export { ROCK_HEIGHT, ROCK_COLOUR } from '../glsl/rock';
