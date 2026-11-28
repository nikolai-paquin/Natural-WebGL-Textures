// @natural-textures/core/masonry: laid and packed stone (bricks in bond, setts, flagstones, pebbles, gravel, glazed
// tiles, zellige, mosaic, roof slates). Importing it registers the masonry structure, and its validator, with
// createMaterial.
import { registerStructure } from '../registry';
import { addMasonry } from './material';
import { validateMasonry } from './params';

registerStructure('masonry', { apply: (m, preset, { surface }) => addMasonry(m, preset, surface.color, surface.roughness), validate: validateMasonry });

export { masonryParams, validateMasonry, MASONRY_KINDS, MASONRY_SCALES, MASONRY_LENGTHS, BONDS, type MasonryParams, type MasonryStructure, type MasonryKind } from './params';
export { MASONRY_HEIGHT, MASONRY_COLOUR } from '../glsl/masonry';
