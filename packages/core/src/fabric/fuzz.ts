// The fibre halo: loose fibres standing off a cloth, lit. Shells, after Lengyel, Praun, Finkelstein & Hoppe,
// "Real-Time Fur over Arbitrary Surfaces" (I3D 2001): the cloth drawn again a few times, each copy pushed out along
// its normal (and, for a cloth seen from both sides, as many pushed in), each keeping only the fibres that cross it
// at that height. Shells rather than a screen-space glow because the fibres must stand off the silhouette and the
// folds' edges, where a surface shader has no pixels to draw on; rather than geometry strands because one instanced
// draw of the cloth's own mesh costs far less than thousands of curves and follows the simulation for free.
//
// The fibres are not a texture but cells in the cloth's UVs, 5 mm across: some hold the root of a fibre (how many:
// `fuzz`), which leans over as it rises, drifting off in its own direction and curling, to its own length (how long:
// `fuzzLength`). On each shell a fibre is the short dash it cuts through it, about a fifth of a millimetre thick (a fibre and the light it scatters),
// widened to a pixel and faded by as much, so up close each fibre is seen crossing the yarns and far off they melt
// into a faint haze, the cloth's sheen. Lighting: the stage's lights, each with a wrapped diffuse term (a fibre is a
// thin cylinder, lit from most sides) and a forward-scattering term, strong when the light is behind the fibre and
// the eye looks toward it, so the halo glows against a back light (as in Kajiya & Kay, "Rendering Fur with Three
// Dimensional Textures", SIGGRAPH 1989, the scattering of a fibre favouring the forward direction).
// Blended over the cloth, not written into the depth buffer, so the shells need no sorting among themselves.
//
// Cost: one instanced draw of the cloth's mesh in a single pass, 2 × layers instances (12 by default: the drape's 16,600
// points, each displaced by one tap of the baked relief). Per shell pixel: 9 cells near the cloth, 25 further out (a fibre
// may drift two cells from its root by the outer shells), each skipped unhashed when out of reach, else one integer hash and a few flops, and most pixels are
// discarded before lighting; none searched where the fibres are under a pixel. Off on the low tier (the caller does not make it).
import * as THREE from 'three';
import type { ClothShader } from './material';
import { edit, patchAll } from '../patch';

export interface Fuzz {
  readonly object: THREE.InstancedMesh;
  dispose(): void;
}

/** The fibre halo for a mesh drawn in a cloth material (one made by createMaterial from a weave preset), or null when
 * the preset has no stray fibres (fuzz and fuzzLength both above 0). It is added to the mesh as a child, and draws the
 * mesh's geometry (whatever it is when drawn); dispose() takes it off again. layers: shells on each side (default 6). */
export function createFuzz(mesh: THREE.Mesh, { layers = 6 }: { layers?: number } = {}): Fuzz | null {
  const cloth = (mesh.material as THREE.Material)?.userData?.cloth as ClothShader | undefined;
  if (!cloth) return null;
  const fib = cloth.uniforms.uWeaveFibre.value as THREE.Vector4, edge = cloth.uniforms.uClothEdge.value as THREE.Vector4;
  if (!(fib.x > 0 && edge.z > 0)) return null;
  const uniforms = { ...cloth.uniforms, uFuzz: { value: new THREE.Vector2(layers, 0.003 + 0.01 * edge.z) } };
  // (one pass for both sides: three otherwise draws a two-sided transparent material twice, back faces then front,
  // which the shells, blended without depth writes, do not need)
  const m = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  const DIRECT = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = edit(cloth.vertex(shader.vertexShader))
      .replace('#include <common>', '#include <common>\nuniform vec2 uFuzz;\nvarying float vShell;')
      .replace('#include <project_vertex>', /* glsl */ `// (instances 0 to layers-1 stand out on the front, the rest on the back)
float fzK = float(gl_InstanceID), fzSide = fzK < uFuzz.x ? 1.0 : -1.0;
vShell = (mod(fzK, uFuzz.x) + 1.0) / uFuzz.x;
transformed += normal * fzSide * vShell * uFuzz.y;
#include <project_vertex>`).text;
    shader.fragmentShader = edit(shader.fragmentShader)
      .replace('#include <common>', /* glsl */ `#include <common>
${cloth.prelude}
${cloth.height}
uniform vec2 uFuzz;
varying float vShell;
// Each cell's random numbers from one integer hash, pcg3d (Jarzynski & Olano, "Hash Functions for GPU Rendering",
// JCGT 2020): 96 well-mixed bits cut into the seven numbers a fibre needs, instead of seven float hashes.
uvec3 fzHash(vec2 c) {
  uvec3 v = uvec3(ivec3(ivec2(c), 7)) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
float fzU(uint v, uint s) { return float((v >> s) & 1023u) / 1023.0; }
// The fibres crossing this shell at f (0 the cloth, 1 the outermost shell), as coverage 0 to 1. g: the point in
// cells, foot: cells in a pixel.
float fzFibres(vec2 g, float f, float foot) {
  float m = 0.0;
  vec2 b = floor(g);
  // (only the cells whose fibres can have drifted this far by this shell: one round near the cloth, two further out;
  // of those, a cell is passed over unhashed when the middle half of it, where its root lies, is beyond the farthest
  // any fibre can reach by this shell)
  float k = 0.3 + uClothEdge.z, reach = 3.5 * k * f + 0.6 * f * f + 2.1 * k / uFuzz.x + 0.14;
  int r = (3.5 * k * f + 0.5 + 1.2 * f * f) > 1.0 ? 2 : 1;
  int w = 2 * r + 1;
  for (int i = 0; i < 25; i++) {
    if (i >= w * w) break;
    vec2 c = b + vec2(float(i % w - r), float(i / w - r)), q = max(abs(g - c - 0.5) - 0.25, 0.0);
    if (dot(q, q) > reach * reach) continue;
    uvec3 h = fzHash(c);
    float len = 0.35 + 0.65 * fzU(h.x, 10u);
    if (fzU(h.x, 0u) > uWeaveFibre.x * 0.8 || f > len) continue;
    float drift = (1.0 + 2.5 * fzU(h.x, 20u)) * k, hl = 0.6 * drift / uFuzz.x + 0.04;
    vec2 root = c + 0.25 + 0.5 * vec2(fzU(h.y, 0u), fzU(h.y, 10u));
    // (too far from its root for this fibre to reach the point at this shell, whichever way it drifts: no need to
    // work out its direction)
    if (length(g - root) > drift * f + 0.6 * f * f + hl + 0.1) continue;
    float a = 6.2832 * fzU(h.y, 20u);
    vec2 dir = vec2(cos(a), sin(a)), side = vec2(-dir.y, dir.x);
    vec2 o = g - (root + dir * drift * f + side * (fzU(h.z, 0u) - 0.5) * 1.2 * f * f);
    float w = 0.05 * (1.0 - 0.5 * f / len);
    float cov = (1.0 - smoothstep(hl * 0.6, hl, abs(dot(o, dir)))) * (1.0 - smoothstep(0.0, w + foot, abs(dot(o, side)))) * w / (w + foot);
    m = max(m, cov);
  }
  return m;
}`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
{
  vec2 g = vDepthP.xy / 0.005;
  float foot = max(length(dFdx(g)), length(dFdy(g)));
  // (once a cell is under a couple of pixels the fibres are a haze the cloth's own sheen already draws: nothing to
  // search for)
  float fade = 1.0 - smoothstep(0.25, 0.7, foot);
  if (fade <= 0.0) discard;
  float c = fzFibres(g, vShell, foot) * fade;
  if (c < 0.003) discard;
  // (the fibres take the yarns' colour, a little paler: they are single fibres, seen against the light)
  diffuseColor = vec4(min(mix(uWeaveWarp, uWeaveWeft, 0.3) * 1.3 + 0.05, vec3(1.0)), min(c * 4.0, 1.0));
}`)
      .replace('#include <lights_fragment_begin>', patchAll(THREE.ShaderChunk.lights_fragment_begin, DIRECT, `${DIRECT}
reflectedLight.directDiffuse += directLight.color * BRDF_Lambert(material.diffuseColor) * (0.35 + 2.5 * pow(saturate(dot(-geometryViewDir, directLight.direction)), 3.0));`)).text;
  };
  m.customProgramCacheKey = () => `fuzz-${cloth.key()}`;
  const object = new THREE.InstancedMesh(mesh.geometry, m, layers * 2);
  object.frustumCulled = false;
  object.castShadow = object.receiveShadow = false;
  object.userData.noShadow = true;
  // (it follows the mesh: a child of it, drawing its geometry, after its uniforms are set for it)
  object.onBeforeRender = (r) => {
    if (object.geometry !== mesh.geometry) object.geometry = mesh.geometry;
    (mesh.material as THREE.Material).userData.depth?.prepare?.(mesh, r);
  };
  mesh.add(object);
  return { object, dispose: () => { mesh.remove(object); m.dispose(); } };
}
