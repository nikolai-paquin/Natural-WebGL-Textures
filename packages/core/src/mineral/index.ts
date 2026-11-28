// @natural-textures/core/mineral: minerals as they are found and collected (a druse of pyrite cubes, bismuth's hopper
// crystals, a polished fluorite sphere, a cut geode, an etched iron meteorite, bituminous coal, cave flowstone).
// Importing it registers the mineral structure, and its validator, with createMaterial.
import { registerStructure } from '../registry';
import { addLiving } from '../living/material';
import { MINERAL_HEIGHT, MINERAL_COLOUR } from '../glsl/mineral';
import { mineralParams, validateMineral, type MineralStructure } from './params';

// (a stone one sees into asks the stage for the gallery of light panels that glass shows through it)
registerStructure('mineral', {
  apply: (m, preset, { surface, carryLight }) => {
    const p = mineralParams(preset.structure as MineralStructure, surface.color, surface.roughness);
    if (p.clear) carryLight(0.45, surface.color);
    addLiving(m, preset, p, 'mineral', MINERAL_HEIGHT, MINERAL_COLOUR);
  },
  validate: validateMineral,
});

export { mineralParams, validateMineral, MINERAL_KINDS, type MineralStructure, type MineralKind } from './params';
export { MINERAL_HEIGHT, MINERAL_COLOUR } from '../glsl/mineral';
