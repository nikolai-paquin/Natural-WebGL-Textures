// @natural-textures/core/metalwork: made metal (a plain rolled sheet, tread plate, corrugated sheet, perforated sheet,
// woven wire mesh, chainmail, diamond knurling, engraved scrollwork, mokume-gane, with spangle, brushing, tarnish,
// rust and fingerprints over them). Importing it registers the metalwork structure, and its validator, with
// createMaterial.
import { registerStructure } from '../registry';
import { addMetalwork } from './material';
import { validateMetalwork } from './params';

registerStructure('metalwork', { apply: (m, preset, { surface }) => addMetalwork(m, preset, surface.color, surface.roughness), validate: validateMetalwork });

export { metalworkParams, validateMetalwork, METALWORK_KINDS, METALWORK_SCALES, type MetalworkParams, type MetalworkStructure, type MetalworkKind } from './params';
export { METALWORK_HEIGHT, METALWORK_COLOUR } from '../glsl/metalwork';
export { SMUDGE } from '../glsl/smudge';
