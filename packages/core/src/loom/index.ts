// @natural-textures/core/loom: cloth whose pattern is in its threads (tartan, gingham, pinstripe, houndstooth,
// herringbone, ripstop, damask, brocade, jacquard, crepe, seersucker, bouclé, fleece, chenille, ikat, shibori,
// sashiko, cable knit, knit mesh). Importing it registers the loom structure, and its validator, with createMaterial.
// It is the woven cloth of the fabric entry with more to it (fabric/material.ts's addWeave, given glsl/loom.ts), so
// it hangs on the same simulated drape: a page showing it on a cloth also imports `@natural-textures/core/fabric`.
import * as THREE from 'three';
import { registerStructure } from '../registry';
import { addWeave } from '../fabric/material';
import { LOOM } from '../glsl/loom';
import type { MaterialPreset } from '../preset';
import { loomParams, validateLoom, type LoomStructure } from './params';

function addLoom(m: THREE.MeshPhysicalMaterial, preset: MaterialPreset, base: string) {
  const p = loomParams(preset.structure as LoomStructure, base);
  const c = (hex: string) => new THREE.Color(hex);
  const uniforms: Record<string, THREE.IUniform> = {
    ...Object.fromEntries(p.v.map((v, i) => [`uLm${['A', 'B', 'C', 'D', 'FigPat', 'SettN'][i]}`, { value: new THREE.Vector4(...v) }])),
    // (each stripe's colour, linear as three's colours are, and the yarn where it ends)
    uLmSett: { value: p.sett.map(([hex, end]) => { const k = c(hex); return new THREE.Vector4(k.r, k.g, k.b, end); }) },
    uLmFig: { value: c(p.colors[0]) }, uLmDye: { value: c(p.colors[1]) }, uLmStitch: { value: c(p.colors[2]) },
  };
  addWeave(m, preset, base, { glsl: LOOM, defines: p.defines, uniforms, cover: p.defines.includes('LM_COVER'), micro: p.micro });
}

registerStructure('loom', { apply: (m, preset, { surface }) => addLoom(m, preset, surface.color), validate: validateLoom });

export { loomParams, validateLoom, parseSett, LOOM_FIGURES, LOOM_DYES, type LoomParams, type LoomStructure } from './params';
export { LOOM } from '../glsl/loom';
