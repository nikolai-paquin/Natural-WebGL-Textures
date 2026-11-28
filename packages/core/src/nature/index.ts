// @natural-textures/core/nature: natural organics (feathers, moss, beetle shell, lichen, coral, seashell, butterfly
// wing, horn, bone, eggshell, citrus flesh). Importing it registers the nature structure, and its validator, with
// createMaterial.
import { registerStructure } from '../registry';
import { addNature } from './material';
import { validateNature } from './params';

registerStructure('nature', { apply: (m, preset, { surface }) => addNature(m, preset, surface.color, surface.roughness), validate: validateNature });

export { natureParams, validateNature, NATURE_KINDS, type NatureParams, type NatureStructure, type NatureKind } from './params';
export { NATURE_HEIGHT, NATURE_COLOUR } from '../glsl/nature';
