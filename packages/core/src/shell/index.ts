// @natural-textures/core/shell: hard parts (tortoiseshell, a dense bone-like material, antler, snail shell, crab
// carapace, porcupine quills). Importing it registers the shell structure, and its validator, with createMaterial.
import { registerStructure } from '../registry';
import { addLiving } from '../living/material';
import { SHELL_HEIGHT, SHELL_COLOUR } from '../glsl/shell';
import { shellParams, validateShell, type ShellStructure } from './params';

registerStructure('shell', { apply: (m, preset, { surface }) => addLiving(m, preset, shellParams(preset.structure as ShellStructure, surface.color, surface.roughness), 'shell', SHELL_HEIGHT, SHELL_COLOUR), validate: validateShell });

export { shellParams, validateShell, SHELL_KINDS, type ShellStructure, type ShellKind } from './params';
export { SHELL_HEIGHT, SHELL_COLOUR } from '../glsl/shell';
