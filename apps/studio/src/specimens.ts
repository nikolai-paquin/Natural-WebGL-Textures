// The forms a material can be shown on. The shapes themselves are the engine's (`@natural-textures/core/shapes`, which
// the <natural-texture> element uses too, so an embed draws the shape the studio shows); here they are made once each
// and kept, and the relief panels (`@natural-textures/core/relief`) are built per preset and kept a few at a time.
import * as THREE from 'three';
import { createRelief, reliefParams, type HeightImage, type ReliefBlock } from '@natural-textures/core/all';
import { specimenGeometry, THIN, FACING, TILT } from '@natural-textures/core/shapes';

export { THIN, FACING, TILT };

export const SHAPES = ['sphere', 'slab', 'knot', 'drape', 'swatch', 'crystal', 'leaf', 'flower', 'fruit', 'fish', 'relief', 'card', 'berry', 'crowned', 'shell', 'gem', 'gem-step', 'rough', 'coil', 'mushroom', 'mushroom-under', 'cone', 'wing', 'wing-broad'] as const;
export type Shape = (typeof SHAPES)[number];
/** The panel carved from a picture, for picture presets. Not in SHAPES: it is used automatically, and only, for a preset with `picture`. */
export const PICTURE = 'picture';
export type AnyShape = Shape | typeof PICTURE;

const made = new Map<AnyShape, THREE.BufferGeometry>();

// Relief panels (@natural-textures/core/relief), one per relief block and tier, the last few kept so that browsing back and
// forth or undoing an edit does not build them again; the oldest is freed (three uploads it again if it is still shown).
const reliefs = new Map<string, THREE.BufferGeometry>();
function keep(key: string, make: () => THREE.BufferGeometry) {
  let g = reliefs.get(key);
  if (g) reliefs.delete(key);
  else g = make();
  reliefs.set(key, g);
  if (reliefs.size > 6) { const [k, old] = reliefs.entries().next().value!; reliefs.delete(k); old.dispose(); }
  return g;
}
/** The relief panel for a preset's relief block: 384 points along its height, 192 on the low tier. */
export function reliefGeometry(block: ReliefBlock | undefined, low: boolean) {
  return keep(`${JSON.stringify(reliefParams(block))}|${low}`, () => createRelief(block, { resolution: low ? 192 : 384 }));
}
/** A relief panel carved from a picture's height (0..1, rows from the top), for picture materials; `key` names the
 * picture and its settings. */
export function pictureRelief(key: string, picture: HeightImage, block: ReliefBlock, low: boolean) {
  return keep(`pic|${key}|${JSON.stringify(reliefParams(block))}|${low}`, () => createRelief(block, { resolution: low ? 192 : 384, picture }));
}

export function geometry(shape: Shape) {
  if (shape === 'relief') return reliefGeometry(undefined, false);
  if (!made.has(shape)) made.set(shape, specimenGeometry(shape));
  return made.get(shape)!;
}
