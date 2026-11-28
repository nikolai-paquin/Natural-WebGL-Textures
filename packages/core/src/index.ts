// @natural-textures/core: the base entry. The museum stage, presets and their validator (each structure's own field
// checks come with its family's entry), createMaterial (plain physically based shading; a structure's shading comes
// from its family's entry, see registry.ts), picture mode (createSurfaceMaterial), the noise and candle shader chunks,
// and reduced-motion and easing helpers. Every other shader chunk is in `@natural-textures/core/glsl`.
// Families: `@natural-textures/core/fabric`, `/solid`, `/lucent`, `/organic`, `/liquid`, `/fur`, `/sheet`, `/ceramic`, `/gem`, `/textile`, `/timber`, `/coating`, `/nature`, `/masonry`, `/metalwork`, `/loom`, `/hide`, `/shell`, `/orchard`, `/foliage`, `/terrain`, `/litter`, `/frozen`, `/bakery`, `/confection`, `/pantry`, `/technical`, `/polymer`, `/interior`, `/lumber`, `/grove`, `/fungus`, `/cordage`, `/reptile`, `/skin`, `/plumage`, `/tanned`, `/insect`, `/marine`, `/flow`, `/mineral`, `/rock`, `/jewel`; or `/all` for every one.
export { createStage, showPoster, autoTier, deviceTier, readSignals, frameTime, stepDown, TIER_LINES, type DeviceSignals, type DeviceTier, slowRun, shouldDrop, shadowed, LIGHTINGS, type Stage, type StageOptions, type Lighting, type Quality, type Poster, type Grip, type View } from './stage';
export { createMaterial, type MaterialOptions } from './material';
export { SURFACE_FINISHES, finishValue, finishParams, finishApplies, type Finish } from './finish';
export { registerStructure, hasStructure, structureHandler, STRUCTURE_ENTRIES, type StructureHandler, type StructureContext, type CarriedLight } from './registry';
export { createSurfaceMaterial, type SurfaceOptions } from './surface';
export { validatePreset, validateViscous, PRESET_VERSION, FAMILIES, BEHAVIOURS, RESPONSES, type MaterialPreset, type Surface, type Picture, type Family } from './preset';
// (each structure's field checks and lists, such as validateWeave and PATTERNS, come with its family's entry; the types are here)
export type { WeaveStructure, Pattern } from './weave';
export type { SolidStructure, StoneStructure, WoodStructure, MetalStructure } from './solid';
export type { LucentStructure, GlassStructure, CrystalStructure, WaxStructure, IceStructure } from './lucent';
export type { OrganicStructure, LeafStructure, PetalStructure, FruitStructure, ScalesStructure } from './organic';
export type { LiquidStructure, HoneyStructure, MercuryStructure, MoltenStructure } from './pool';
export type { FurStructure } from './fur';
export type { SheetStructure, PaperStructure, LeatherStructure } from './sheet';
export { validateDepth, setDepthTier, depthTier, DEPTH_MODES, TOOLS, type DepthBlock, type WearBlock } from './depth';
export { FixedStep } from './physics/step';
export { motionOff, onMotionChange } from './prefs';
export { damp, clamp } from './ease';
export { NOISE, NOISE3, CANDLE } from './glsl/noise';
