// @natural-textures/core/fur: fur you can brush. Importing it registers the "fur" structure with createMaterial (the skin
// under the coat is plain physical shading; the hairs are createFur's shells over it), and brings the comb field.
import { registerStructure } from '../registry';
import { validateFur } from '../fur';

registerStructure('fur', { apply: () => {}, validate: validateFur });

export { validateFur } from '../fur';

export { createFur, furParams, type Fur, type FurOptions } from './fur';
export { CombField, type CombOptions } from './comb';
export { FUR, FUR_LIGHT, FUR_VERTEX } from '../glsl/fur';
