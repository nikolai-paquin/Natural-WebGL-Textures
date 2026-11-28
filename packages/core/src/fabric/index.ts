// @natural-textures/core/fabric: woven and knitted cloth. Importing it registers the "weave" structure with createMaterial
// (its relief drawn by the shared depth layer), and brings the cloth you can take hold of (createCloth) and its
// physics (the Verlet solver, the gathered curtain, self-collision) and the fibre halo (createFuzz).
import { registerStructure } from '../registry';
import { addWeave } from './material';
import { validateWeave } from '../weave';

registerStructure('weave', { apply: (m, preset, { surface }) => addWeave(m, preset, surface.color), validate: validateWeave });

export { validateWeave, PATTERNS } from '../weave';

export { weavePattern, warpUp } from './pattern';
export { createCloth, drapeOf, type Cloth, type ClothOptions } from './cloth';
export { createFuzz, type Fuzz } from './fuzz';
export { Verlet, chain, clothGrid, type StepOptions } from './verlet';
export { gatheredCloth, type GatherOptions } from './drape';
export { WEAVE } from '../glsl/weave';
export { KNIT } from '../glsl/knit';
export { CLOTH } from '../glsl/cloth';
