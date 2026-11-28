// @natural-textures/core/liquid: honey, mercury, molten metal, water, milk, oil, chocolate, ink and lava in a pool you can stir. Importing it registers those
// structures with createMaterial, and brings the pool (createLiquid) and its ripple and heat fields.
import { registerStructure } from '../registry';
import type { LiquidStructure } from '../pool';
import { addLiquid } from './material';
import { addFluid, validateFluid, type FluidStructure } from './fluid';
import { validateLiquid } from '../pool';

registerStructure(['honey', 'mercury', 'molten'], { apply: (m, preset, { surface, carryLight }) => addLiquid(m, preset.structure as LiquidStructure, surface, carryLight), validate: validateLiquid });

export { validateLiquid, LIQUIDS } from '../pool';
registerStructure('fluid', { apply: (m, preset, { surface, carryLight }) => addFluid(m, preset.structure as FluidStructure, surface, carryLight), validate: validateFluid });

export { liquidParams, liquidMotion, planck } from './params';
export { createLiquid, POOL_DEPTH, type Liquid, type LiquidOptions } from './liquid';
export { HeightField, HeatField, type WaveOptions } from './waves';
export { LIQUID } from '../glsl/liquid';
export { FLUID } from '../glsl/fluid';
export { fluidParams, validateFluid, FLUID_KINDS, type FluidStructure } from './fluid';
