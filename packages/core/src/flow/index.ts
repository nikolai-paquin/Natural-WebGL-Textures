// @natural-textures/core/flow: water and what flows slowly (the open sea, a river's rapids, tar, a tree's sap on its
// bark). Importing it registers the flow structure, and its validator, with createMaterial.
import { registerStructure } from '../registry';
import { addLiving } from '../living/material';
import { FLOW_HEIGHT, FLOW_COLOUR } from '../glsl/flow';
import { flowParams, validateFlow, type FlowStructure } from './params';

registerStructure('flow', { apply: (m, preset, { surface }) => addLiving(m, preset, flowParams(preset.structure as FlowStructure, surface.color, surface.roughness), 'flow', FLOW_HEIGHT, FLOW_COLOUR), validate: validateFlow });

export { flowParams, validateFlow, FLOW_KINDS, type FlowStructure, type FlowKind } from './params';
export { FLOW_HEIGHT, FLOW_COLOUR } from '../glsl/flow';
