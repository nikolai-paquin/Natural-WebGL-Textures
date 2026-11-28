// Fur you can brush (`structure.type`: "fur"): a coat of hairs drawn as shells over any mesh with UVs (the shading
// and its sources are in glsl/fur.ts), and laid by a comb field (comb.ts) that the pointer brushes.
//
// The shells are one instanced draw of the body, one instance a layer, outermost first: one draw call however many
// layers, and the outer hairs, drawn first, hide the inner layers behind them from the depth test. Hairs are cut out
// by an alpha test, not blended (nothing to sort) and not alpha-to-coverage, which on this stage's transparent canvas
// would let the page show through at the hairs' edges. In place of fins (Lengyel et al. 2001), the hairs widen toward
// the outline, where shells are seen edge on. Overdraw: each covered pixel is shaded once per layer plus the skin
// (25 times at 24 layers, 13 at 12), less what the depth test saves.
import * as THREE from 'three';
import { FUR_PATTERNS, type FurStructure } from '../fur';
import { CombField } from './comb';
import { FixedStep } from '../physics/step';
import { motionOff } from '../prefs';
import { NOISE } from '../glsl/noise';
import { FUR, FUR_LIGHT, FUR_VERTEX } from '../glsl/fur';
import { edit } from '../patch';

// (a #rrggbb colour as linear RGB, as the shader works)
const lin = (hex: string) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);

/** A fur structure as the shader's numbers, defaults filled in. */
export function furParams(s: Partial<FurStructure>, color: string) {
  const tip = s.tipColor ?? color;
  return {
    length: s.length ?? 0.2,
    a: [s.length ?? 0.2, s.density ?? 60, s.thickness ?? 0.7, s.curl ?? 0],
    b: [s.clumping ?? 0.2, s.stiffness ?? 0.5],
    c: [Math.max(0, FUR_PATTERNS.indexOf(s.pattern ?? 'none')), s.patternScale ?? 1, s.guard ?? 0.1],
    band: [...lin(s.bandColor ?? s.patternColor ?? '#100c0a'), s.bands ?? 0],
    root: lin(s.rootColor ?? color), tip: lin(tip), guard: lin(s.guardColor ?? tip), mark: lin(s.patternColor ?? '#100c0a'),
  };
}

export interface FurOptions {
  structure: Partial<FurStructure>;
  /** The surface's colour and roughness (the highlights fade as it rises). */
  color?: string;
  roughness?: number;
  /** Shells (default 24; 12 suits the low quality tier). */
  layers?: number;
  /** The v span of a latitude-longitude UV map (the studio's sphere: 3), so hairs keep their spacing near the poles. */
  poles?: number;
}

export interface Fur {
  readonly object: THREE.Mesh;
  /** Moves the coat on by dt seconds: the lay springs back, the breeze stirs (fixed steps of 1/60 s). */
  step(dt: number): void;
  /** Starts brushing where the ray meets the coat; false when it misses, so the drag can turn the specimen. */
  press(ray: THREE.Ray): boolean;
  /** Brushes on to where the ray now meets the coat, laying the hairs along the way, more the quicker. */
  drag(ray: THREE.Ray): void;
  release(): void;
  dispose(): void;
}

const H = 1 / 60;

/** A furred copy of a mesh (or geometry) with UVs and normals. Its index and tangents are made if missing. */
export function createFur(source: THREE.Mesh | THREE.BufferGeometry, { structure, color = '#808080', roughness = 0.6, layers = 24, poles = 0 }: FurOptions): Fur {
  const base = (source as THREE.Mesh).isMesh ? (source as THREE.Mesh).geometry : (source as THREE.BufferGeometry);
  // (a geometry with no index, as a box of separate faces has, is given the plain one: its points in order;
  // tangents need it, and so does the one instanced draw)
  if (!base.index) base.setIndex(Array.from({ length: base.getAttribute('position').count }, (_, i) => i));
  if (!base.getAttribute('tangent')) base.computeTangents();
  base.computeBoundingBox();
  const uv = base.getAttribute('uv'), span = new THREE.Vector2();
  for (let i = 0; i < uv.count; i++) span.max(new THREE.Vector2(uv.getX(i), uv.getY(i)));
  const p = furParams(structure, color);

  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(base.index);
  g.setAttribute('position', base.getAttribute('position')).setAttribute('normal', base.getAttribute('normal'));
  g.setAttribute('furT', base.getAttribute('tangent')).setAttribute('furUv', uv).setAttribute('uv', uv); // ('uv' for the pointer's hits)
  // (outermost shell first, the skin last)
  g.setAttribute('furH', new THREE.InstancedBufferAttribute(Float32Array.from({ length: layers }, (_, i) => 1 - i / (layers - 1)), 1));
  g.instanceCount = layers;
  g.boundingBox = base.boundingBox!.clone().expandByScalar(p.length * 0.5);
  g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());

  // The comb: about eight cells a UV unit, in a small texture the vertex shader reads.
  const cols = Math.min(128, Math.ceil(span.x * 8)), rows = Math.min(128, Math.ceil(span.y * 8));
  const comb = new CombField(cols, rows), bytes = new Uint8Array(cols * rows * 4).fill(128);
  const tex = new THREE.DataTexture(bytes, cols, rows);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  const upload = () => { comb.write(bytes); tex.needsUpdate = true; };
  const cell = (u: THREE.Vector2) => [(u.x / span.x) * cols - 0.5, (u.y / span.y) * rows - 0.5];

  const time = new THREE.Vector4(...p.c, 0);
  const uniforms = {
    uFurA: { value: new THREE.Vector4(...p.a) }, uFurB: { value: new THREE.Vector4(...p.b, poles, span.x) }, uFurC: { value: time },
    uFurRoot: { value: new THREE.Vector3(...p.root) }, uFurTip: { value: new THREE.Vector3(...p.tip) },
    uFurGuard: { value: new THREE.Vector3(...p.guard) }, uFurMark: { value: new THREE.Vector3(...p.mark) }, uFurBand: { value: new THREE.Vector4(...p.band) },
    uComb: { value: tex }, uFurSpan: { value: span },
  };
  const material = new THREE.MeshStandardMaterial({ roughness });
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = edit(sh.vertexShader)
      .replace('#include <common>', `#include <common>\n${FUR_VERTEX}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = furShell(transformed, objectNormal);').text;
    sh.fragmentShader = edit(sh.fragmentShader)
      .replace('#include <common>', `#include <common>\n${NOISE}${FUR}`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${FUR_LIGHT}`)
      .replace('#include <emissivemap_fragment>', 'vec4 fs = furStrand(normal, normalize(vViewPosition));\nfurAO = fs.a;\ndiffuseColor.rgb = fs.rgb * fs.a;\n#include <emissivemap_fragment>').text;
  };
  material.customProgramCacheKey = () => 'fur';
  const object = new THREE.Mesh(g, material);

  // Brushing: the last point the ray met the coat (in UVs) and when.
  const caster = new THREE.Raycaster();
  let last: THREE.Vector2 | null = null, lastT = 0;
  const find = (ray: THREE.Ray) => {
    object.updateWorldMatrix(true, false);
    caster.ray.copy(ray);
    return caster.intersectObject(object, false)[0]?.uv?.clone() ?? null;
  };
  const brush = (to: THREE.Vector2 | null, now: number, strength?: number) => {
    if (to && last && Math.abs(to.x - last.x) < span.x / 2) {
      // (a slow stroke lays the hairs a little, one of about three UV units a second lays them flat)
      const [x0, y0] = cell(last), [x1, y1] = cell(to);
      comb.stroke(x0, y0, x1, y1, 2.8, strength ?? 0.2 + last.distanceTo(to) / Math.max(now - lastT, 0.008) / 3.5);
    }
    last = to; lastT = now;
  };

  // A stroke scripted once, the same every time, so a still picture shows a combed track: down and across the
  // front of the coat, at full speed, then half a second to spring back.
  for (let s = 0; s <= 20; s++) brush(new THREE.Vector2(span.x * (0.2 + 0.11 * s / 20), span.y * (0.3 + 0.38 * s / 20)), s, 1);
  last = null;
  for (let s = 0; s < 30; s++) comb.step(H);
  upload();

  const clock = new FixedStep(H, 4);
  return {
    object,
    step(dt) {
      if (clock.advance(dt, (h) => { comb.step(h); if (!motionOff()) time.w += h; })) upload();
    },
    press(ray) {
      last = find(ray); lastT = performance.now() / 1000;
      return !!last;
    },
    drag(ray) { brush(find(ray), performance.now() / 1000); },
    release() { last = null; },
    dispose() { g.dispose(); tex.dispose(); material.dispose(); },
  };
}
