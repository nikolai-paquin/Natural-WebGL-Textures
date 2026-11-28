// The room's light in a direction, as blurred as a roughness: one lookup in the environment map three was given
// (the gallery of light panels for a light-carrying material, see stage.ts). GLSL for three's physical shader, after
// its lights_physical_pars_fragment; used by the lucent and liquid families, so it is in the base entry.
export const LC_ENV = `
vec3 lcEnv(vec3 dir, float rough) {
#if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_PMREM)
  return textureLod(envMap, envMapRotation * dir, roughnessToMip(rough)).rgb * envMapIntensity;
#else
  return vec3(0.0);
#endif
}`;
