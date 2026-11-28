// @natural-textures/core/solid: stone, wood and metal. Importing it registers those structures with createMaterial.
import { registerStructure } from '../registry';
import { addSolid } from './material';
import { validateStoneEx } from './params';
import { validateSolid } from '../solid';

registerStructure(['stone', 'wood', 'metal'], { apply: (m, preset, { surface }) => addSolid(m, preset, surface.color, surface.roughness), validate: (s) => [...validateSolid(s), ...validateStoneEx(s)] });

export { validateSolid, SOLIDS, FINISHES, BRUSHES } from '../solid';
export { SOLID } from '../glsl/solid-core';

export { solidParams, validateStoneEx, type SolidParams } from './params';
export { EARTH_HEIGHT, EARTH_COLOUR } from '../glsl/earth';
export { FORGE_HEIGHT, FORGE_COLOUR } from '../glsl/forge';
export { STONE, WOOD, METAL, SOLID_HEIGHT } from '../glsl/solid';
export { depthLayer, meshSpacing, type DepthLayer, type HeightSource } from '../depth/layer';
export { depthParams, MACRO_DEPTH, MICRO_DEPTH, type DepthParams } from '../depth/params';
export { DEPTH_PARS, DEPTH_VERTEX, DEPTH_FRAG } from '../glsl/depth';
