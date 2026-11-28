// @natural-textures/core/sheet: paper and leather, thin sheets drawn in the mesh's UVs. Importing it registers those
// structures with createMaterial.
import { registerStructure } from '../registry';
import { addSheet } from './material';
import { validateSheet } from '../sheet';

registerStructure(['paper', 'leather'], { apply: (m, preset, { surface }) => addSheet(m, preset, surface.color, surface.roughness), validate: validateSheet });

export { validateSheet, SHEETS } from '../sheet';

export { sheetParams, type SheetParams } from './params';
export { SHEET_HEIGHT, SHEET_COLOUR } from '../glsl/sheet';
