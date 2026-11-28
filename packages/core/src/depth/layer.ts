// The shared depth and wear layer, three.js side: joins glsl/depth.ts to a family's physical shader. A family that
// wants relief calls depthLayer() once per material and, in its own onBeforeCompile:
//   vertex:   layer.vertex(shader.vertexShader) (which also reads a relief panel's `relief` attribute, if any)
//   fragment: after three's common chunk put prelude, layer.pars, height, its own shading code, layer.frag; run
//             `Depth dps = depthBegin(vDepthP, n, px, edge, normalize(vViewPosition));` where it works out its
//             colour, colour at dps.p, call `depthWear(dps, colour, roughness, metalness);`, set
//             `normal = depthNormal(dps, normal);` after three's normal_fragment_maps, then pass the whole shader
//             through layer.fragment() for the occlusion and the self-shadow
// where (given to depthLayer) prelude is NOISE3 and the family's uniforms, and height is GLSL declaring the
// structure's `vec2 <fn>(vec3 p, float px)`, safe in the vertex stage (no derivatives). The stage (stage.ts) asks each mesh's material for
// `userData.depth.prepare(mesh)`, which measures the mesh (is it dense enough to displace?) and returns the shadow
// pass's material, displaced the same way, so displaced relief casts its own shadow. On the high tier, prepare() also
// makes sure the relief is baked (depth/bake.ts) for that mesh, given the renderer: the stage passes it before each
// frame, and the material's own onBeforeRender does when it is drawn without the stage.
import * as THREE from 'three';
import { depthTier, type DepthBlock, type WearBlock } from '../depth';
import { depthParams } from './params';
import { DEPTH_PARS, DEPTH_VERTEX, DEPTH_FRAG } from '../glsl/depth';
import { patch, expand } from '../patch';
import { bake, hold, release, type Bake } from './bake';

/** What a family joins to its shader (see the comment above). */
export interface DepthLayer {
  uniforms: Record<string, THREE.IUniform>;
  /** Defines, varyings and DEPTH_PARS, the height bound to `fn`: between the prelude and the height function. */
  readonly pars: string;
  /** DEPTH_FRAG: after the height function. */
  readonly frag: string;
  /** The vertex stage with the prelude, the height, the varyings and the displacement joined in. */
  vertex(vs: string): string;
  /** The fragment stage with the normal, the occlusion and the self-shadow joined in (after the family's own edits). */
  fragment(fs: string): string;
  /** For customProgramCacheKey. */
  key(): string;
}

// (a mesh's mean spacing between vertices, in its own units: from its area and its triangle count, each triangle
// about half a square of side s. Kept per geometry)
const spacings = new WeakMap<THREE.BufferGeometry, number>();
export function meshSpacing(g: THREE.BufferGeometry): number {
  let s = spacings.get(g);
  if (s !== undefined) return s;
  const p = g.attributes.position, idx = g.index, tris = (idx ? idx.count : p?.count ?? 0) / 3;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let area = 0;
  for (let i = 0; i < tris; i++) {
    const [i0, i1, i2] = idx ? [idx.getX(i * 3), idx.getX(i * 3 + 1), idx.getX(i * 3 + 2)] : [i * 3, i * 3 + 1, i * 3 + 2];
    a.fromBufferAttribute(p, i0); b.fromBufferAttribute(p, i1); c.fromBufferAttribute(p, i2);
    area += b.sub(a).cross(c.sub(a)).length() / 2;
  }
  s = tris ? Math.sqrt((2 * area) / tris) : 1;
  spacings.set(g, s);
  return s;
}

// (a mesh coarser than this, in object units, is not displaced: its vertices are too far apart to carry the large
// relief, which then stays in the shading and the parallax)
const DENSE = 0.045;

/** The family's GLSL for the layer: the height function's name, and the code it needs (see the comment above). */
export interface HeightSource {
  fn: string;
  prelude: string;
  height: string;
  /** GLSL run first in the shadow pass's fragment stage, which may discard (it can read vDepthP): for a surface with
   * holes in it (open cloth, a frayed edge), so its shadow has them too. Given, the shadow pass always has its own
   * material on the high tier, displaced or not. */
  cut?: string;
  /** Where the height is read: 'object' (the object's own coordinates, a 3D map) or 'uv' (vDepthP.xy, a 2D map over
   * the mesh's UVs). Default object. */
  space?: 'object' | 'uv';
  /** Texels per unit of height space the map wants (about eight across the finest feature that should cast parallax);
   * the tier's largest map caps it. Default: as many as the cap allows. */
  density?: () => number;
  /** A smooth, shiny relief (hammered metal): its slope is evaluated exactly, two more evaluations, not taken from screen space. */
  smooth?: boolean;
}

// (the largest map on the high tier: a 2D map's longer side, a 3D map's longest axis, in texels)
const CAP_2D = 2048, CAP_3D = 128;

/** The layer for one material, from the preset's depth and wear blocks and the structure's height. */
export function depthLayer(m: THREE.MeshPhysicalMaterial, depth: DepthBlock | undefined, wear: WearBlock | undefined, { fn, prelude, height, cut, space = 'object', density, smooth }: HeightSource): DepthLayer {
  const p = depthParams(depth, wear);
  const high = () => depthTier() === 'high';
  const displace = () => high() && (p.mode === 'auto' || p.mode === 'displace') && p.relief[0] > 0;
  const parallax = () => high() && (p.mode === 'auto' || p.mode === 'parallax');
  const uniforms: Record<string, THREE.IUniform> = {
    uDepth: { value: new THREE.Vector4(p.relief[0], p.relief[1], 12, 1) },
    uDepthV: { value: new THREE.Vector4(0, 1, 0, 0) },
    uWearA: { value: new THREE.Vector4(...p.a) },
    uWearB: { value: new THREE.Vector4(...p.b) },
    uWearC: { value: new THREE.Vector4(...p.c) },
    uWearD: { value: new THREE.Vector4(...p.d) },
    uWearE: { value: new THREE.Vector4(...p.e) },
    uWearDust: { value: new THREE.Color(p.dust) },
    uWearStain: { value: new THREE.Color(p.stain) },
    // (the baked relief: the 2D or the 3D map, set by prepare())
    [space === 'uv' ? 'uDpBake2' : 'uDpBake3']: { value: null },
    uDpBox: { value: new THREE.Vector4() },
    uDpBoxS: { value: new THREE.Vector4(1, 1, 1, 1) },
    uDpOne: { value: 1 },
  };
  // (each mark compiled in only when the preset uses it)
  const marks: [string, boolean][] = [
    ['DP_TOOL', p.a[0] > 0], ['DP_CHIPS', p.a[1] > 0], ['DP_SCRATCH', p.a[2] > 0], ['DP_EDGE', p.a[3] > 0],
    ['DP_DUST', p.b[0] > 0], ['DP_STAINS', p.b[1] > 0], ['DP_PITS', p.b[2] > 0], ['DP_FINISH', p.b[3] > 0],
    ['DP_CHECKS', p.e[1] > 0], ['DP_DENTS', p.e[2] > 0],
    // (a smooth, polished relief shows the screen-space slope's 2x2 blocks in its highlights: it keeps the exact slope)
    ['DP_SLOPE_EXACT', !!smooth],
  ];
  const defines = () => [...marks.filter(([, on]) => on).map(([d]) => d), ...(space === 'object' ? ['DP_BAKE3'] : []), ...(displace() ? ['DEPTH_DISPLACE'] : []), ...(parallax() ? ['DEPTH_POM'] : [])]
    .map((d) => `#define ${d}\n`).join('') + `#define structureHeight ${fn}\n`;

  // The shadow pass's material: three's depth material moved by the same displacement.
  let shadowMaterial: THREE.MeshDepthMaterial | null = null;
  const shadow = () => {
    if (!shadowMaterial) {
      shadowMaterial = new THREE.MeshDepthMaterial();
      shadowMaterial.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, uniforms);
        s.vertexShader = layer.vertex(s.vertexShader);
        if (cut) s.fragmentShader = patch(s.fragmentShader, ['#include <common>', `#include <common>\n${prelude}${layer.pars}${height}`], ['void main() {', `void main() {\n${cut}`]);
      };
      shadowMaterial.customProgramCacheKey = () => `depth-shadow-${fn}-${layer.key()}`;
      m.addEventListener('dispose', () => shadowMaterial?.dispose());
    }
    return shadowMaterial;
  };
  // The baked relief, one map per mesh this material is drawn on, held until the material is disposed.
  const held = new Map<THREE.BufferGeometry, Bake>();
  // (the bake's shader source, made again only when the defines change: prepare() runs a few times a frame)
  let head = '', headOf = '';
  const source = () => ({
    head: headOf === defines() ? head : (head = `${(headOf = defines())}${prelude}${DEPTH_PARS}${height}${m.userData.depth.h}`),
    uniforms: Object.fromEntries(Object.entries(uniforms).filter(([k]) => !k.startsWith('uDp') && k !== 'uDepthV')),
    space, cap: space === 'uv' ? CAP_2D : CAP_3D, density: density?.() ?? Infinity,
    margin: space === 'uv' ? 0 : 1.5 * (p.relief[0] + p.relief[1]) + 0.02,
  });
  const prepare = (mesh: THREE.Mesh, renderer?: THREE.WebGLRenderer) => {
    const g = mesh.geometry as THREE.BufferGeometry;
    const s = g && !(g as THREE.InstancedBufferGeometry).isInstancedBufferGeometry ? meshSpacing(g) : 1;
    const v = uniforms.uDepthV.value as THREE.Vector4;
    v.x = s <= DENSE ? 1 : 0; v.y = s; v.z = g?.attributes?.relief ? 1 : 0;
    (uniforms.uDepth.value as THREE.Vector4).z = high() ? 12 : 0;
    if (g && renderer && (parallax() || displace())) {
      // (the slot is the height on this mesh, whichever material asks: an edit makes a new material each step)
      const b = bake(renderer, source(), g, `${fn}-${g.uuid}`), was = held.get(g);
      if (b !== was) { hold(b); if (was) release(was); held.set(g, b); }
      m.userData.depth.bake = b;
    }
    const b = g && held.get(g);
    v.w = b && high() ? 1 : 0;
    if (b) {
      uniforms[space === 'uv' ? 'uDpBake2' : 'uDpBake3'].value = b.texture;
      (uniforms.uDpBox.value as THREE.Vector4).copy(b.box);
      (uniforms.uDpBoxS.value as THREE.Vector4).copy(b.scale);
    }
    return (displace() && v.x > 0) || (cut && high()) ? shadow() : undefined;
  };
  // (uniforms and h, more GLSL after the height in the bake, are for an add-on that changes the relief itself, the
  // blend entry's over-layer: it sets them once, before the material is first drawn)
  m.userData.depth = { prepare, uniforms, h: '' };
  m.onBeforeRender = (r, _s, _c, _g, object) => { prepare(object as THREE.Mesh, r); };
  m.addEventListener('dispose', () => { for (const b of held.values()) release(b); held.clear(); });

  const LIGHT_DIR = 'getDirectionalLightInfo( directionalLight, directLight );';
  const layer: DepthLayer = {
    uniforms,
    get pars() { return `${defines()}varying vec3 vDepthP;\nvarying vec3 vDepthN;\nvarying vec4 vDpRel;\n${DEPTH_PARS}`; },
    frag: DEPTH_FRAG,
    vertex(vs) {
      return patch(vs,
        ['#include <common>', `#include <common>\nattribute vec4 relief;\n${prelude}${layer.pars}${height}`],
        ['#include <begin_vertex>', `#include <begin_vertex>\n${DEPTH_VERTEX}`]);
    },
    fragment(fs) {
      // (self-shadow toward the key light, the first directional light, which three lists first as it casts the
      // stage's shadow; the other lights, fills, are not shadowed by the relief, to keep the cost down. The line it
      // follows is inside three's light loop, which is only an #include at this point: written out first, unless the
      // family has already done so)
      return patch(expand(fs, 'lights_fragment_begin'),
        [LIGHT_DIR, `${LIGHT_DIR}\n#if UNROLLED_LOOP_INDEX == 0\ndirectLight.color *= depthShadow(dps, directLight.direction);\n#endif`],
        ['#include <aomap_fragment>', `#include <aomap_fragment>
{
  reflectedLight.indirectDiffuse *= dps.ao;
  reflectedLight.indirectSpecular *= dpSpecOcc(saturate(dot(geometryNormal, geometryViewDir)), dps.ao, material.roughness);
#ifdef USE_SHEEN
  sheenSpecularIndirect *= dps.ao;
#endif
#ifdef USE_CLEARCOAT
  clearcoatSpecularIndirect *= dps.ao;
#endif
}`]);
    },
    key: () => `${high() ? 'h' : 'l'}${displace() ? 'd' : ''}${parallax() ? 'p' : ''}${marks.map(([, on]) => (on ? 1 : 0)).join('')}`,
  };
  return layer;
}
