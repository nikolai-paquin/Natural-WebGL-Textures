// @natural-textures/core/gem: gems and shell (mother of pearl, abalone, pearl, opal, labradorite, tiger's eye, malachite).
// Importing it registers the gem structure, and its validator, with createMaterial.
import { registerStructure } from '../registry';
import { addGem } from './material';
import { validateGem } from './params';

registerStructure('gem', { apply: (m, preset, { surface }) => addGem(m, preset, surface.color, surface.roughness), validate: validateGem });

export { gemParams, validateGem, GEM_KINDS, type GemParams, type GemStructure } from './params';
export { GEM_HEIGHT, GEM_COLOUR } from '../glsl/gem';
