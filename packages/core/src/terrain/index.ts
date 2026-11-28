// @natural-textures/core/terrain: bare ground (dunes, rippled wet sand, cracked earth and salt flats, clay clods,
// packed dirt, weathered rock, a river bed, ropy lava, ash, charcoal), with water standing in its hollows or rain on
// it. Importing it registers the terrain structure, and its validator, with createMaterial.
import { registerStructure } from '../registry';
import { addLiving } from '../living/material';
import { TERRAIN_HEIGHT, TERRAIN_COLOUR } from '../glsl/terrain';
import { terrainParams, validateTerrain, type TerrainStructure } from './params';

registerStructure('terrain', { apply: (m, preset, { surface }) => addLiving(m, preset, terrainParams(preset.structure as TerrainStructure, surface.color, surface.roughness), 'terrain', TERRAIN_HEIGHT, TERRAIN_COLOUR), validate: validateTerrain });

export { terrainParams, validateTerrain, TERRAIN_KINDS, type TerrainStructure, type TerrainKind } from './params';
export { TERRAIN_HEIGHT, TERRAIN_COLOUR } from '../glsl/terrain';
