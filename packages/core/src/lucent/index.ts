// @natural-textures/core/lucent: glass, crystal, wax and ice. Importing it registers those structures with createMaterial;
// they ask the stage for its gallery of light panels to show through them.
import { registerStructure } from '../registry';
import type { LucentStructure } from '../lucent';
import { addLucent } from './material';
import { validateGlassEx } from './params';
import { validateLucent } from '../lucent';

registerStructure(['glass', 'crystal', 'wax', 'ice'], { apply: (m, preset, { surface, carryLight }) => addLucent(m, preset.structure as LucentStructure, surface, carryLight, preset), validate: (s) => [...validateLucent(s), ...validateGlassEx(s)] });

export { validateLucent, LUCENTS } from '../lucent';
export { LUCENT } from '../glsl/lucent';
export { LC_ENV } from '../lc-env';

export { lucentParams, validateGlassEx, type LucentParams } from './params';
export { GLASS_HEIGHT } from '../glsl/glass';
