// A mark joined to a material that draws the shared depth layer (stone, wood, metal, ceramic, gem, timber, glass with
// relief, paper, leather, cloth, textiles): its distance field made into a texture once, and the material's shader
// patched (after the family's own onBeforeCompile) to add the mark's relief to the structure's (glsl/mark.ts). The
// family's code is not touched and pays nothing when no mark is set: the patch lives here, in the mark entry.
//
// Where it lies: on a solid, read in object space, on the face toward +z (a slab's front, a sphere's near side, the flat
// stage's plane), its middle at the object's origin; on a family reading its height in the UVs (a sheet, a cloth), in
// the UVs, its middle at the middle of the mesh's UVs (the card's face), or at a geometry's `userData.markOrigin` (the
// flat stage's tiles share one plane of UVs: the mark is in the middle of the whole cover, not of each tile), on the
// faces toward +z only (a slab's faces share their UVs: the mark is not repeated on its back and sides). Either way
// moved by the block's x and y. The studio's and the element's shapes have UVs in world units, so a mark keeps
// its proportions on them.
import * as THREE from 'three';
import { patch } from '../patch';
import { MARK_PARS, MARK_FOIL } from '../glsl/mark';
import { signedDistance, smoothField } from './field';
import { stitchField } from './stitch';
import { MARK_MODES, type MarkParams } from './params';
import type { Coverage } from './raster';

/** A mark's distance field on the graphics card, shared by every material it is applied to. */
export interface MarkField {
  readonly texture: THREE.DataTexture;
  /** The texture's size, and the mark's own (its ink's box), in texels. */
  readonly width: number; readonly height: number; readonly cw: number; readonly ch: number;
  /** The signed distance in texels, rows from the top, kept for a stitched outline to be traced from. */
  readonly sd: Float32Array;
  /** A stitched outline's own texture (mark/stitch.ts), made once for each stitch length and thread width. */
  stitches(length: number, width: number): THREE.DataTexture;
  dispose(): void;
}

/** The distance field of a coverage, as a half-float texture (filterable on every WebGL2 device), rows from the bottom
 * so the mark reads the right way round on a face seen from the front. */
export function markField(c: Coverage): MarkField {
  const sd = smoothField(signedDistance(c.data, c.width, c.height), c.width, c.height), data = new Uint16Array(sd.length);
  for (let y = 0; y < c.height; y++) {
    const from = (c.height - 1 - y) * c.width, to = y * c.width;
    for (let x = 0; x < c.width; x++) data[to + x] = THREE.DataUtils.toHalfFloat(sd[from + x]);
  }
  const texture = new THREE.DataTexture(data, c.width, c.height, THREE.RedFormat, THREE.HalfFloatType);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  // (a stitched outline's field: its distance to the nearest stitch and the position along it, rows flipped as above)
  const made = new Map<string, THREE.DataTexture>();
  const stitches = (length: number, width: number) => {
    const key = `${length.toFixed(1)}|${width.toFixed(2)}`;
    let t = made.get(key);
    if (!t) {
      const f = stitchField(sd, c.width, c.height, length, width / 2, 2 * width + 3), st = new Uint16Array(f.length);
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width * 2; x++) st[y * c.width * 2 + x] = THREE.DataUtils.toHalfFloat(f[(c.height - 1 - y) * c.width * 2 + x]);
      t = new THREE.DataTexture(st, c.width, c.height, THREE.RGFormat, THREE.HalfFloatType);
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.generateMipmaps = false;
      t.needsUpdate = true;
      made.set(key, t);
    }
    return t;
  };
  return { texture, width: c.width, height: c.height, cw: c.cw, ch: c.ch, sd, stitches, dispose: () => { texture.dispose(); for (const t of made.values()) t.dispose(); } };
}

/** How deep a mark of depth 1 is, in height-space units (a specimen is about 2 across): a deep carving. */
export const MARK_DEPTH = 0.05;

// (the middle of each geometry's UVs, kept per geometry)
const middles = new WeakMap<THREE.BufferGeometry, [number, number]>();
function uvMiddle(g: THREE.BufferGeometry): [number, number] {
  const at = g.userData?.markOrigin as [number, number] | undefined;
  if (at) return at;
  let m = middles.get(g);
  if (!m) {
    const uv = g.attributes?.uv, lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
    for (let i = 0; uv && i < uv.count; i++) for (let k = 0; k < 2; k++) { const v = uv.getComponent(i, k); lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); }
    middles.set(g, (m = uv && uv.count ? [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2] : [0.5, 0.5]));
  }
  return m;
}

// The patches into the depth layer's fragment stage, each on a line of code (no comment or indentation in it: the
// built engine strips both from its shader text). In order: the mark's functions; its height in the full relief and
// in the map's (the structure's relief pressed flatter under a die); its depth in the march's reach, on and near the
// mark only (one tap of the field at the pixel says; elsewhere the march is as long as without it); near its edges
// (where its steep walls are), more steps and bisections
// in the march and more steps toward the light, as one tap of the field says, so the walls do not show the march's
// layers; the shadow's softness; the footprint and the face's weight first
// thing in depthBegin; the height at the marched point kept out of the structure's own level (so a deep letter is
// not read as a hollow of the stone) and its cavity and edge added to the layer's; in the normal, the mark taken out
// of the structure's slope (screen-space derivatives, or differences of the relief) and its own exact slope added;
// the foil, first thing in depthWear.
export const MARK_PATCHES: [string, string][] = [
  ['float dpRelief(vec3 p, float px, float big, out Marks m) {', `${MARK_PARS}\nfloat dpRelief(vec3 p, float px, float big, out Marks m) {`],
  ['return (s.x - 0.5) * uDepth.x * big + w.y * uDepth.x + (s.y - 0.5 + w.x) * uDepth.y;', 'float mk = dpMarkH(p);\nreturn ((s.x - 0.5) * uDepth.x * big + w.y * uDepth.x + (s.y - 0.5 + w.x) * uDepth.y) * dpMkF + mk;'],
  ['return (2.0 * t.r - 1.0) * DP_MACRO_SIGN * uDepth.x * big', 'float mk = dpMarkB(p);\nreturn dpMkF * ((2.0 * t.r - 1.0) * DP_MACRO_SIGN * uDepth.x * big'],
  ['(2.8 * t.a - 2.5) * (uDepth.x + uDepth.y);', '(2.8 * t.a - 2.5) * (uDepth.x + uDepth.y)) + mk;'],
  ['float total = uDepth.x * d.big + uDepth.y;', 'float mkS0 = dpMkW > 0.0 ? dpMkDist(dpMkQ(p)) : 1e3;\ndpMkFar = mkS0 > 1.5 * dpMkBevel() + 8.0 * uMkB.x + 2.0 * px;\nfloat total = uDepth.x * d.big + uDepth.y + (dpMkFar ? 0.0 : 2.0 * uMkB.x);'],
  ['int steps = int(clamp(min(mix(uDepth.z, uDepth.z * 0.4, nv), D / px + 1.0), 1.0, 32.0));', 'float mkNear = abs(mkS0) < 1.5 * dpMkBevel() + D * length(shift) ? 1.6 : 1.0;\nint steps = int(clamp(min(mix(uDepth.z, uDepth.z * 0.4, nv) * mkNear, D / px + 1.0), 1.0, 32.0));'],
  ['for (int i = 0; i < 2; i++) {', 'for (int i = 0; i < (mkNear > 1.0 ? 3 : 2); i++) {'],
  ['dpEdge = edge; d.px = px;', 'dpEdge = edge; d.px = px; dpMkPx = px; dpMkW = smoothstep(0.3, 0.6, normalize(vDepthN).z);'],
  ['d.r = dpRelief(d.p, px, 1.0, d.m);', 'd.r = dpRelief(d.p, px, 1.0, d.m); dpMkS0 = dpMkS; dpMkR0 = dpMkR; dpMkT0 = dpMkT; dpMkDeep = clamp(-dpMkR0 / max(uMkB.x, 1e-6), 0.0, 1.0);'],
  ['d.h = dpSat(0.5 + d.r / tot);', 'd.h = dpSat(0.5 + (d.r - dpMkR0) / tot);'],
  ['d.baked = baked; d.rb = d.r;', '{ vec2 mk = dpMarkCurve(); d.cav = max(d.cav, mk.x); d.edge = max(d.edge, mk.y); }\nd.baked = baked; d.rb = d.r;'],
  ['d.ao = clamp(1.0 - 0.55 * d.cav', 'd.ao = clamp(1.0 - 0.3 * dpMkDeep - 0.55 * d.cav'],
  ['vec3 gs = (dFdx(d.r) * r1 + dFdy(d.r) * r2)', 'float mkR = d.r - dpMkR0;\nvec3 gs = (dFdx(mkR) * r1 + dFdy(mkR) * r2)'],
  ['float e = max(0.75 * px, 1.5e-4);', 'float e = max(0.75 * px, 1.5e-4); dpMkOn = 0.0;'],
  ['g += (dpRelief(d.p + dir * e, px, 1.0) - d.r) * dir;', 'g += (dpRelief(d.p + dir * e, px, 1.0) - (d.r - dpMkR0)) * dir;'],
  ['g = dpFromSpace(g);', 'dpMkOn = 1.0;\ng += dpMarkG(d.p);\ng = dpFromSpace(g);'],
  ['0.12 * (uDepth.x * big + uDepth.y)', '0.12 * (uDepth.x * big + uDepth.y + uMkB.x)'],
  ['for (int i = 1; i <= 6; i++) {', 'int mkN = dpMkW > 0.0 && dpMkS0 < 1.5 * dpMkBevel() + rise * length(shift) ? 10 : 6;\nfor (int i = 1; i <= 10; i++) {\nif (i > mkN) break;'],
  ['float f = float(i) / 6.0, z = rise * f;', 'float f = float(i) / float(mkN), z = rise * f;'],
  ['void depthWear(Depth d, inout vec3 color, inout float rough, inout float metal) {', `void depthWear(Depth d, inout vec3 color, inout float rough, inout float metal) {\n${MARK_FOIL}`],
];
// (a line not every build of the layer need have: the screen-space normal, only for a solid's 3D map; patched where present)
const OPTIONAL = new Set(['vec3 gs = (dFdx(d.r) * r1 + dFdy(d.r) * r2)']);

/** The depth layer's fragment stage with a mark joined in (see MARK_PATCHES), for mode index `mode`. */
export function markShader(fs: string, mode: number): string {
  const edits = MARK_PATCHES.filter(([find]) => !OPTIONAL.has(find) || fs.includes(find));
  return `#define MK_MODE ${mode}\n${patch(fs, ...edits)}`;
}

/** Joins a mark to a material made by createMaterial, if it draws the depth layer (returns false and leaves it as it
 * was if not: a liquid, fur, or plain material). The field may be shared; the material does not free it. */
export function joinMark(m: THREE.Material, p: MarkParams, field: MarkField): boolean {
  const depth = m.userData?.depth as { prepare(mesh: THREE.Mesh, r?: THREE.WebGLRenderer): THREE.Material | undefined } | undefined;
  if (!depth) return false;
  const mode = MARK_MODES.indexOf(p.mode);
  // (units per texel: the ink's longer side is `size` units; the bevel is a share of its shorter side, the letters' height)
  const unit = p.size / Math.max(field.cw, field.ch), span = [field.width * unit, field.height * unit];
  const bevel = (0.004 + 0.06 * p.bevel) * Math.min(field.cw, field.ch) * unit;
  const stitch = p.mode === 'stitch';
  const uniforms: Record<string, THREE.IUniform> = {
    uMkT: { value: field.texture },
    uMkA: { value: new THREE.Vector4(p.x, p.y, 1 / span[0], 1 / span[1]) },
    // (z: the foil's roughness)
    uMkO: { value: new THREE.Vector4(p.x, p.y, p.foilRoughness, 0) },
    uMkB: { value: new THREE.Vector4(p.depth * MARK_DEPTH, bevel, p.mode === 'foil' ? 1 : 0, unit) },
    uMkC: { value: new THREE.Color(stitch ? p.threadColor : p.foilColor) },
  };
  // (a stitched outline reads its stitches from a texture of their own, traced from the field: mark/stitch.ts)
  // (each stitch `stitchLength` thread widths long, the thread as wide as the bevel)
  if (stitch) uniforms.uMkS = { value: field.stitches((p.stitchLength * bevel) / unit, bevel / unit) };
  // (each mesh's UVs' middle, set as it is drawn, as the layer sets its baked map)
  const place = (mesh: THREE.Mesh) => {
    const g = mesh?.geometry as THREE.BufferGeometry | undefined;
    if (!g) return;
    const [u, v] = uvMiddle(g);
    uniforms.uMkO.value.set(u + p.x, v + p.y, p.foilRoughness, 0);
  };
  const prepare = depth.prepare;
  depth.prepare = (mesh, r) => { place(mesh); return prepare(mesh, r); };
  const before = m.onBeforeRender;
  m.onBeforeRender = function (r, s, c, g, object, group) { place(object as THREE.Mesh); before.call(this, r, s, c, g, object, group); };
  const compile = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = function (shader, r) {
    compile.call(this, shader, r);
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = markShader(shader.fragmentShader, mode);
  };
  m.customProgramCacheKey = function () { return `${key.call(this)}-mark${mode}`; };
  m.userData.mark = uniforms;
  m.needsUpdate = true;
  return true;
}
