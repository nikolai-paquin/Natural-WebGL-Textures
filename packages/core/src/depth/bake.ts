// The relief baked into a map, once, rather than evaluated a dozen times a pixel (glsl/depth.ts explains why and what
// the map holds). A family reading its height in UVs gets a 2D map over the mesh's UV box; one reading it in object
// space gets a low-resolution 3D texture over the mesh's bounding box (a 2D atlas would need UVs that never overlap,
// and a box's faces share theirs). Rendered with three's own renderer into an RGBA8 target, which every WebGL2
// device can render to and filter (no float targets needed); the 2D map is mip-mapped, so far away the march reads a
// relief filtered to the pixel, as the procedural height was.
//
// Maps are shared and counted: two materials with the same relief on the same mesh (an edit to a colour, the next
// frame of a slider dragged over a colour) use one map. A map is made again only when something it depends on
// changes: the height's code, a uniform that is not a colour, the mesh's box. While a slider that does change the
// relief is being dragged (a new map asked for within REDO ms of the last one for the same height and mesh), the map
// is drawn at half resolution each way, and drawn again in full once the edits pause. A lost graphics context loses
// the maps; they are drawn again when it is restored.
import * as THREE from 'three';
import { DEPTH_BAKE } from '../glsl/depth';

/** What a map is made from: the shader source that evaluates the height, and its uniforms. */
export interface BakeSource {
  /** GLSL before main(): defines, prelude, DEPTH_PARS and the height function. */
  head: string;
  uniforms: Record<string, THREE.IUniform>;
  /** 'uv': a 2D map over the UVs; 'object': a 3D map over the bounding box. */
  space: 'uv' | 'object';
  /** Texels per unit of height space wanted (capped by the tier's largest map). */
  density: number;
  /** Largest side in texels (2D) or along the longest axis (3D). */
  cap: number;
  /** Margin round the box, in height-space units (how far the march and the displacement may reach past it). */
  margin: number;
}

/** A made map: its texture, and the numbers the shader needs to find a point in it (uDpBox, uDpBoxS). */
export interface Bake {
  texture: THREE.Texture;
  box: THREE.Vector4;
  scale: THREE.Vector4;
  /** Bytes on the graphics card, and how long the last drawing of it took on the CPU side (ms). */
  bytes: number;
  ms: number;
}

interface Entry extends Bake { key: string; slot: string; target: THREE.WebGLRenderTarget | THREE.WebGL3DRenderTarget; users: number; draft: boolean; made: number; epoch: number }

const REDO = 180;
const maps = new Map<string, Entry>();
// (when a map was last drawn for a height on a mesh, whatever its settings: for spotting a slider being dragged)
const lastFor = new Map<string, number>();
let epoch = 0;
const watched = new WeakSet<HTMLCanvasElement>();
// (one quad and camera for every bake; programs are kept by three per shader source)
let quad: THREE.Mesh | null = null, scene: THREE.Scene | null = null;
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const programs = new Map<string, THREE.ShaderMaterial>();

// (each geometry's box in height space, measured once)
const uvBoxes = new WeakMap<THREE.BufferGeometry, THREE.Box2>();
function uvBox(g: THREE.BufferGeometry): THREE.Box2 {
  let b = uvBoxes.get(g);
  if (!b) {
    b = new THREE.Box2(new THREE.Vector2(0, 0), new THREE.Vector2(1, 1));
    const uv = g.attributes.uv;
    if (uv && uv.count) { b.makeEmpty(); const v = new THREE.Vector2(); for (let i = 0; i < uv.count; i++) b.expandByPoint(v.set(uv.getX(i), uv.getY(i))); }
    uvBoxes.set(g, b);
  }
  return b;
}
function objectBox(g: THREE.BufferGeometry): THREE.Box3 {
  if (!g.boundingBox) g.computeBoundingBox();
  return g.boundingBox!;
}

// (the uniforms' values that shape the relief, as text: everything but colours and textures)
function valuesOf(u: Record<string, THREE.IUniform>): string {
  const out: string[] = [];
  for (const k of Object.keys(u).sort()) {
    const v = u[k].value;
    if (v == null || (v as THREE.Color).isColor || (v as THREE.Texture).isTexture || k.startsWith('uDp')) continue;
    if (typeof v === 'number') out.push(`${k}${v}`);
    else if (typeof (v as THREE.Vector4).toArray === 'function') out.push(`${k}${(v as THREE.Vector4).toArray().join(',')}`);
  }
  return out.join(';');
}

function program(head: string, space: 'uv' | 'object') {
  const frag = `${space === 'object' ? '#define DP_BAKE3\n' : ''}${head}\n${DEPTH_BAKE}`;
  let m = programs.get(frag);
  if (!m) {
    m = new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vBakeUv;\nvoid main() { vBakeUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: frag,
      depthTest: false, depthWrite: false,
      uniforms: { uBakeBox: { value: new THREE.Vector4() }, uBakeSize: { value: new THREE.Vector4() } },
    });
    programs.set(frag, m);
    // (a handful of heights at most: drop the oldest beyond that)
    if (programs.size > 24) { const [k, old] = programs.entries().next().value!; old.dispose(); programs.delete(k); }
  }
  return m;
}

/** The map for a source on a geometry, drawn now if it is missing or stale. `slot` names the height and the mesh
 * (for spotting a dragged slider); the caller holds the returned map until it calls release(). */
export function bake(renderer: THREE.WebGLRenderer, src: BakeSource, g: THREE.BufferGeometry, slot: string): Bake {
  if (!watched.has(renderer.domElement)) {
    watched.add(renderer.domElement);
    renderer.domElement.addEventListener('webglcontextrestored', () => { epoch++; });
  }
  // The box and the map's size.
  let lo: number[], size: number[], dims: number[];
  if (src.space === 'uv') {
    const b = uvBox(g);
    lo = [b.min.x - src.margin, b.min.y - src.margin, 0];
    size = [b.max.x - b.min.x + 2 * src.margin, b.max.y - b.min.y + 2 * src.margin, 1];
    const k = Math.min(src.density, src.cap / Math.max(size[0], size[1]));
    dims = [Math.max(8, Math.ceil(size[0] * k)), Math.max(8, Math.ceil(size[1] * k)), 1];
  } else {
    const b = objectBox(g);
    lo = [b.min.x - src.margin, b.min.y - src.margin, b.min.z - src.margin];
    size = [b.max.x - b.min.x + 2 * src.margin, b.max.y - b.min.y + 2 * src.margin, b.max.z - b.min.z + 2 * src.margin];
    const k = Math.min(src.density, src.cap / Math.max(...size));
    dims = size.map((s) => Math.max(4, Math.ceil(s * k)));
  }
  const key = `${src.space}|${src.head.length}:${hashOf(src.head)}|${valuesOf(src.uniforms)}|${lo.map((x) => x.toFixed(4))}|${dims}`;
  const now = performance.now();
  let e = maps.get(key);
  if (e && e.epoch === epoch && !(e.draft && now - (lastFor.get(slot) ?? 0) > REDO)) return e;
  // (dragged: a cheap draft now, the full map once the edits pause)
  const draft = !e && now - (lastFor.get(slot) ?? -1e9) < REDO;
  const d = draft ? dims.map((n, i) => (src.space === 'uv' || i < 3 ? Math.max(4, Math.ceil(n / 2)) : n)) : dims;
  if (src.space === 'uv') d[2] = 1;
  if (e && (e.target.width !== d[0] || e.target.height !== d[1] || e.draft !== draft)) { e.target.dispose(); e = undefined; maps.delete(key); }
  const t0 = performance.now();
  const target = e?.target ?? makeTarget(src.space, d);
  draw(renderer, src, target, lo, size, d);
  const ms = performance.now() - t0;
  const texel = Math.max(...size.slice(0, src.space === 'uv' ? 2 : 3).map((s, i) => s / d[i]));
  const bytes = d[0] * d[1] * d[2] * 4 * (src.space === 'uv' ? 4 / 3 : 1);
  if (e) Object.assign(e, { ms, epoch, draft, made: now });
  else {
    e = {
      key, slot, target, texture: target.texture, users: 0, draft, made: now, epoch, ms, bytes,
      box: new THREE.Vector4(lo[0], lo[1], lo[2], 0),
      scale: new THREE.Vector4(1 / size[0], 1 / size[1], 1 / size[2], 1 / texel),
    };
    maps.set(key, e);
  }
  lastFor.set(slot, now);
  return e;
}

/** Holds a map (a material using it); release() lets it go, and the last to let go frees it. */
export function hold(b: Bake) { (b as Entry).users++; }
export function release(b: Bake) {
  const e = b as Entry;
  if (--e.users > 0) return;
  e.target.dispose();
  if (maps.get(e.key) === e) maps.delete(e.key);
}

function makeTarget(space: 'uv' | 'object', d: number[]) {
  const opts = { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, magFilter: THREE.LinearFilter } as const;
  if (space === 'uv') {
    const t = new THREE.WebGLRenderTarget(d[0], d[1], { ...opts, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true });
    t.texture.wrapS = t.texture.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  }
  const t = new THREE.WebGL3DRenderTarget(d[0], d[1], d[2]);
  Object.assign(t.texture, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  t.texture.wrapS = t.texture.wrapT = t.texture.wrapR = THREE.ClampToEdgeWrapping;
  t.depthBuffer = false;
  return t;
}

// Draws the map: the quad once (2D) or once per slice (3D), with the renderer's own state put back after, so a bake
// may run in the middle of drawing the scene (as three's own Reflector does).
function draw(renderer: THREE.WebGLRenderer, src: BakeSource, target: THREE.WebGLRenderTarget, lo: number[], size: number[], d: number[]) {
  if (!quad) { quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; scene = new THREE.Scene(); scene.add(quad); }
  const m = program(src.head, src.space);
  // (the source's uniforms are put into the program's own uniforms object, never a new one: three.js keeps the object
  // a material had when its program was first made and uploads from that one ever after, so a new object given to the
  // second map drawn with a program was ignored, and that map was drawn with the first map's box and relief. The flat
  // cover's tiles, which share one program, each showed the first tile's relief: the seams at their joins)
  Object.assign(m.uniforms, src.uniforms);
  const box = m.uniforms.uBakeBox.value as THREE.Vector4, sz = m.uniforms.uBakeSize.value as THREE.Vector4;
  quad.material = m;
  const texel = Math.max(...size.slice(0, src.space === 'uv' ? 2 : 3).map((s, i) => s / d[i]));
  const rt = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel();
  const xr = renderer.xr.enabled, auto = renderer.autoClear, needs = renderer.shadowMap.needsUpdate;
  renderer.xr.enabled = false; renderer.autoClear = false;
  if (src.space === 'uv') {
    box.set(lo[0], lo[1], lo[0] + size[0], lo[1] + size[1]); sz.set(size[0], size[1], 1, texel);
    renderer.setRenderTarget(target);
    renderer.render(scene!, camera);
  } else {
    sz.set(size[0], size[1], size[2], texel);
    for (let z = 0; z < d[2]; z++) {
      box.set(lo[0], lo[1], lo[2], (z + 0.5) / d[2]);
      renderer.setRenderTarget(target, z);
      renderer.render(scene!, camera);
    }
  }
  renderer.setRenderTarget(rt, face, mip);
  renderer.xr.enabled = xr; renderer.autoClear = auto; renderer.shadowMap.needsUpdate = needs;
}

// (a short hash of the shader source, for the cache key (FNV-1a); the last one remembered, as the same source is asked
// for several times a frame)
let lastSrc = '', lastHash = '';
function hashOf(s: string) {
  if (s === lastSrc) return lastHash;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (lastSrc = s, lastHash = (h >>> 0).toString(36));
}

/** Every map held now: for reporting memory and bake times. */
export function bakes(): readonly Bake[] { return [...maps.values()]; }
