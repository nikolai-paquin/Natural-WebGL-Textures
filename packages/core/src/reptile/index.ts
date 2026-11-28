// @natural-textures/core/reptile: reptile skins and armour (a lizard's beaded skin, a chameleon's granules, an
// alligator's back, a turtle's carapace, a pangolin's scales, an armadillo's banded shell, shagreen). Importing it
// registers the reptile structure, and its validator, with createMaterial.
import { registerStructure } from '../registry';
import { addLiving } from '../living/material';
import { REPTILE_HEIGHT, REPTILE_COLOUR } from '../glsl/reptile';
import { reptileParams, validateReptile, type ReptileStructure } from './params';

registerStructure('reptile', { apply: (m, preset, { surface }) => addLiving(m, preset, reptileParams(preset.structure as ReptileStructure, surface.color, surface.roughness), 'reptile', REPTILE_HEIGHT, REPTILE_COLOUR), validate: validateReptile });

export { reptileParams, validateReptile, REPTILE_KINDS, type ReptileStructure, type ReptileKind } from './params';
export { REPTILE_HEIGHT, REPTILE_COLOUR } from '../glsl/reptile';
