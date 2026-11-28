// @natural-textures/core/jewel: gemstones as found or tumbled rather than cut (rough ruby, sapphire and emerald
// crystals, rough diamonds in kimberlite, garnets in mica schist, tumbled moonstone, jasper and rose quartz).
// Importing it registers the jewel structure, and its validator, with createMaterial.
import { registerStructure } from '../registry';
import { addLiving } from '../living/material';
import { JEWEL_HEIGHT, JEWEL_COLOUR } from '../glsl/jewel';
import { jewelParams, validateJewel, type JewelStructure } from './params';

// (a stone one sees into asks the stage for the gallery of light panels that glass shows through it)
registerStructure('jewel', {
  apply: (m, preset, { surface, carryLight }) => {
    const p = jewelParams(preset.structure as JewelStructure, surface.color, surface.roughness);
    if (p.clear) carryLight(0.35, surface.color);
    addLiving(m, preset, p, 'jewel', JEWEL_HEIGHT, JEWEL_COLOUR);
  },
  validate: validateJewel,
});

export { jewelParams, validateJewel, JEWEL_KINDS, type JewelStructure, type JewelKind } from './params';
export { JEWEL_HEIGHT, JEWEL_COLOUR } from '../glsl/jewel';
