import * as THREE from 'three';
import type { MaterialPreset } from '../preset';
import { NOISE, NOISE3 } from '../glsl/noise';
import { SOLID } from '../glsl/solid-core';
import { depthLayer } from '../depth/layer';
import { LC_ENV } from '../lc-env';
import { edit } from '../patch';

// The shading shared by the four entries of living surfaces drawn kind by kind with real relief: `hide` (thick and
// wet skins and sea creatures), `shell` (hard parts: shell, horn-like plates, antler, quills), `orchard` (fruit skins)
// and `foliage` (leaves, petals, a seed head, a cactus, needles). Each entry gives its kind's height and colour as GLSL
// and its numbers packed the same way, so one harness joins any of them to three's physical shader and to the shared
// depth layer (depth/layer.ts), as nature/material.ts does for its kinds:
//  vertex                 the layer's displacement by the large relief (high tier, dense mesh);
//  colour                 march the relief, then the kind's colour, roughness and metal at the point found, the
//                         layer's wear over them. A kind read in the object's own coordinates does this after three's
//                         base colour; one read in the mesh's UVs (a leaf's blade, a petal, a card) after the normal,
//                         with the UVs' frame worked out per pixel from the derivatives (Schüler, "Normal Mapping
//                         without Precomputed Tangents", ShaderX5 2006), as the sheets do;
//  outline                a kind whose outline is not the mesh's (a fern's pinnae, a maple's lobes, a lily pad's
//                         notch) discards outside it, and its shadow has the same holes (the layer's cut);
//  after the normal       tilted by the relief's slope;
//  lights                 diffuse light wrapped past the shadow line for the translucent kinds (Green, "Real-Time
//                         Approximations to Subsurface Scattering", GPU Gems 2004, ch. 16: N.L + w over 1 + w);
//                         self-shadow and occlusion (the layer);
//  after the material set fibres (quills, needles, a peel's strings) draw the highlight out along them (three's
//                         anisotropy, turned per pixel).
// Uniforms: uLvA (features per unit, variation, the kind's own two), uLvB (the kind's own four), uLvC (roughness, wrap,
// the kind's own two), uLvD (a direction as cos, sin; the kind's own two); colours uLvK0 (the body, surface.color) to
// uLvK3. The kind's GLSL declares `vec2 lvHeight(vec3 p, float px)` (large and fine relief, 0 to 1 about 0.5),
// `Solid lvColour(vec3 p, float px, float crevice, vec3 n, vec3 v)` and, if it cuts an outline, `float lvCut(vec3 p)`
// (negative outside). p is the object's point, or (u, v, 0) in the UVs.
// Cost per pixel: one evaluation of the kind's shapes at the marched point and one for the colour (each kind keeps
// the last, so the colour reuses it); on the high tier the march and the self-shadow read the relief baked into a map
// (depth/bake.ts). No passes besides the stage's shadow map.

/** What an entry gives the harness for one material (its params function fills it in from the preset). */
export interface LivingParams {
  /** The kind's define, as LV_<KIND>. */
  define: string;
  /** Read in the mesh's UVs rather than the object's own coordinates. */
  uv: boolean;
  /** uLvA to uLvD. */
  v: [number, number, number, number][];
  /** uLvK0 to uLvK3. */
  colors: [string, string, string, string];
  clearcoat: number;
  /** three's sheen lobe (fuzz, bloom): its strength and colour. */
  sheen: number;
  sheenColor: string;
  /** Diffuse light wrapped past the shadow line: light scattered through. */
  wrap: number;
  /** The highlight drawn out along fibres. */
  aniso: boolean;
  /** The kind cuts its own outline (lvCut). */
  cut: boolean;
  /** Grains that glint, one sharp lobe per light (the ground entries: sand, salt, snow): the kind's GLSL then declares
   * `vec3 lvGn` (the facet's normal, object space), and `vec3 lvFlash(vec3 L, vec3 V)`, view space. */
  glint?: boolean;
  /** Light carried through the body and out again, coloured (caramel, jelly, honey, butter): the kind's GLSL then
   * declares `vec3 lvGlowK`, the colour and strength of what comes through at this pixel, set in lvColour. */
  glow?: boolean;
  /** A clear coat whose gloss varies pixel by pixel (scuffed, smudged, worn): the kind's GLSL then declares
   * `vec2 lvCoat`, the coat's strength as a share of its own and the roughness added to it, set in lvColour. */
  coat?: boolean;
  /** See-through in places (a dragonfly's membrane, a jellyfish's bell): the kind's GLSL then declares
   * `float lvAlpha`, how opaque the body is at this pixel, set in lvColour; what the surface reflects stays. */
  alpha?: boolean;
  /** A body one sees into (polished rose quartz, moonstone, fluorite, glacier ice, icicles, silicone): the kind's GLSL then sets `vec4 lvClear` in
   * lvColour, the colour light takes on through the body and how much of it is seen through (0 to 1). */
  clear?: boolean;
}

// (light carried through a translucent body, per light: what comes out toward the eye from light that went in on the
// far side, pow(V . -(L + N d), p), after Barre-Brisebois & Bouchard, "Approximating Translucency for a Fast, Cheap and
// Convincing Subsurface Scattering Look", GDC 2011, as the wax does; and what went in on the lit side and came out
// again a little way off, the wrapped diffuse, tinted by the body it crossed)
const GLOW = `
  float lvThru = pow(saturate(dot(geometryViewDir, -normalize(directLight.direction + geometryNormal * 0.4))), 3.0);
  reflectedLight.directDiffuse += directLight.color * lvGlowK * (lvThru + 0.6 * lvWrapNL * lvWrapNL);`;

/** Joins one kind's height and colour (GLSL) to the material, with the depth layer. `name` keys the program cache. */
export function addLiving(m: THREE.MeshPhysicalMaterial, preset: MaterialPreset, p: LivingParams, name: string, height: string, colour: string) {
  const uvPre = p.uv ? '#define DP_VPOS vec3(uv, 0.0)\n#define dpToSpace(v) normalize((v) * dpTbn)\n#define dpFromSpace(g) (dpTbn * (g))\nmat3 dpTbn = mat3(1.0);\n' : '';
  const prelude = `#define ${p.define}\n${uvPre}uniform vec4 uLvA, uLvB, uLvC, uLvD;\nuniform vec3 uLvK0, uLvK1, uLvK2, uLvK3;\n${NOISE}${NOISE3}`;
  const cut = p.cut ? '{ if (lvCut(vDepthP) < 0.0) discard; }' : undefined;
  const layer = depthLayer(m, preset.depth, preset.wear, { fn: 'lvHeight', prelude, height, cut, space: p.uv ? 'uv' : 'object' });
  Object.assign(layer.uniforms, Object.fromEntries([
    ...p.v.map((v, i) => [`uLv${'ABCD'[i]}`, { value: new THREE.Vector4(...v) }]),
    ...p.colors.map((c, i) => [`uLvK${i}`, { value: new THREE.Color(c) }]),
  ]));
  if (p.clearcoat && !m.clearcoat) { m.clearcoat = p.clearcoat; m.clearcoatRoughness = 0.08; }
  if (p.sheen && !m.sheen) { m.sheen = p.sheen; m.sheenColor.set(p.sheenColor); m.sheenRoughness = 0.45; }
  if (p.aniso) m.anisotropy = 1;
  if (p.alpha) m.transparent = true;
  // (a coat whose gloss the kind varies: only where there is a clear coat to vary)
  const coat = !!p.coat && m.clearcoat > 0;
  const DIFFUSE = 'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );';
  const pars = THREE.ShaderChunk.lights_physical_pars_fragment;
  const lit = pars.includes(DIFFUSE) && (p.wrap > 0 || !!p.glint || !!p.glow);
  // (the march, the colour and the wear: in object space after the base colour, in the UVs after the normal, which
  // their frame needs)
  const shade = (begin: string) => `${p.cut ? 'if (lvCut(vDepthP) < 0.0) discard;\n' : ''}${begin}
Solid lv = lvColour(dps.p, lvPx, saturate(max(dps.cav, 0.5 - 0.1 * lvCurv)), dps.n, ${p.uv ? 'dpToSpace' : 'dpToObject'}(normalize(vViewPosition)));
depthWear(dps, lv.color, lv.rough, lv.metal);${p.glint ? `\nlvGn = normalize(${p.uv ? 'dpTbn' : 'normalMatrix'} * lvGn);` : ''}
diffuseColor.rgb = lv.color;`;
  const curv = (n: string) => `vec3 lvQ = -vViewPosition, lvDx = dFdx(lvQ), lvDy = dFdy(lvQ);
float lvCurv = (dot(dFdx(${n}), lvDx) + dot(dFdy(${n}), lvDy)) / max(dot(lvDx, lvDx) + dot(lvDy, lvDy), 1e-10);`;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, layer.uniforms);
    shader.vertexShader = layer.vertex(shader.vertexShader);
    let f = edit(shader.fragmentShader)
      .replace('#include <common>', `#include <common>
${prelude}
${layer.pars}
${height}
${SOLID}
${colour}
${layer.frag}`)
      .replace('#include <lights_physical_pars_fragment>', lit ? pars.replace(DIFFUSE, `{
  float lvWrapNL = saturate((dot(geometryNormal, directLight.direction) + uLvC.y) / (1.0 + uLvC.y));
  reflectedLight.directDiffuse += (dotNL > 1e-4 ? irradiance / dotNL : directLight.color) * lvWrapNL * diffuseBRDF * ( 1.0 - F );${p.glint ? '\n  reflectedLight.directSpecular += directLight.color * saturate(dotNL * 4.0) * lvFlash(directLight.direction, geometryViewDir);' : ''}${p.glow ? GLOW : ''}
}`) : '#include <lights_physical_pars_fragment>');
    if (p.uv) f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  // (the UVs' frame in view space, from the derivatives: Schüler 2006)
  vec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition);
  vec2 du1 = dFdx(vDepthP.xy), du2 = dFdy(vDepthP.xy);
  vec3 c1 = cross(dp2, normal), c2 = cross(normal, dp1);
  vec3 T = c1 * du1.x + c2 * du2.x, B = c1 * du1.y + c2 * du2.y;
  float k = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
  dpTbn = mat3(T * k, B * k, normal);
}
float lvPx = max(length(dFdx(vDepthP.xy)), length(dFdy(vDepthP.xy)));
${curv('normal')}
${shade('Depth dps = depthBegin(vec3(vDepthP.xy, 0.0), vec3(0.0, 0.0, 1.0), lvPx, smoothstep(4.0, 16.0, lvCurv), normalize(vViewPosition));')}
roughnessFactor = lv.rough;
metalnessFactor = lv.metal;
normal = depthNormal(dps, normal);`);
    else f = f.replace('#include <color_fragment>', `#include <color_fragment>
float lvFace = gl_FrontFacing ? 1.0 : -1.0;
vec3 lvN = normalize(vNormal) * lvFace;
${curv('lvN')}
float lvPx = max(length(dFdx(vDepthP)), length(dFdy(vDepthP)));
${shade('Depth dps = depthBegin(vDepthP, normalize(vDepthN) * lvFace, lvPx, smoothstep(4.0, 16.0, lvCurv), normalize(vViewPosition));')}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = lv.rough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = lv.metal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = depthNormal(dps, normal);');
    if (p.aniso) f = f.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
{
  vec3 along = ${p.uv ? 'dpTbn' : 'normalMatrix'} * lv.dir;
  along = normalize(along - normal * dot(along, normal) + 1e-5);
  material.anisotropyB = along;
  material.anisotropyT = cross(normal, along);
  material.anisotropy = lv.aniso;
  material.alphaT = mix(pow2(material.roughness), 1.0, pow2(lv.aniso));
}`);
    // (a see-through body: its own opacity, with what the surface reflects kept, as a thin clear film's would be)
    if (p.alpha) f = f.replace('#include <opaque_fragment>', `diffuseColor.a = saturate(lvAlpha + dot(reflectedLight.directSpecular + reflectedLight.indirectSpecular, vec3(0.3333)));
#include <opaque_fragment>`);
    // (a body seen into: the room seen through it, refracted in at the front and out at a back taken to be a sphere
    // touching the surface (Wyman's two interfaces, SIGGRAPH 2005, as lucent's lcThrough), blurred by the scattering
    // inside and tinted by the body, laid over the lit body as far as the kind says it is clear; the glow and the
    // reflections stay)
    if (p.clear) f = f.replace('void main() {', `${LC_ENV}
void main() {`).replace('#include <transmission_fragment>', `#include <transmission_fragment>
{
  vec3 wN = (vec4(normal, 0.0) * viewMatrix).xyz, wI = -(vec4(normalize(vViewPosition), 0.0) * viewMatrix).xyz;
  vec3 d = refract(wI, wN, 0.65), n2 = wN - 2.0 * dot(wN, d) * d, o = refract(d, -n2, 1.55);
  vec3 seen = lcEnv(dot(o, o) < 1e-4 ? reflect(d, -n2) : o, 0.12 + 0.35 * (1.0 - lvClear.a));
  totalDiffuse = totalDiffuse * (1.0 - 0.7 * lvClear.a) + seen * lvClear.rgb * lvClear.a;
}`);
    if (coat) f = f.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
material.clearcoat *= lvCoat.x;
material.clearcoatRoughness = clamp(material.clearcoatRoughness + lvCoat.y, 0.0525, 1.0);`);
    shader.fragmentShader = layer.fragment(f.text);
  };
  m.customProgramCacheKey = () => `${name}-${p.define}${lit ? 'l' : ''}${p.aniso ? 'a' : ''}${p.uv ? 'u' : ''}${p.glint ? 'g' : ''}${p.glow ? 'w' : ''}${coat ? 'c' : ''}${p.alpha ? 't' : ''}${p.clear ? 'k' : ''}-${layer.key()}`;
}

const HEX = /^#[0-9a-f]{6}$/i;

/** The checks every living kind shares: its kind among `kinds`, the 0-to-1 fields, scale's range and up to three
 * extra colours. One line per problem. */
export function validateLiving(s: Record<string, unknown>, kinds: readonly string[], unit: string[], scale: [number, number]): string[] {
  const e: string[] = [];
  const bad = (k: string, lo: number, hi: number) => s[k] !== undefined && !(typeof s[k] === 'number' && (s[k] as number) >= lo && (s[k] as number) <= hi);
  if (!kinds.includes(s.kind as string)) e.push(`structure.kind must be one of ${kinds.join(', ')}`);
  for (const k of unit) if (bad(k, 0, 1)) e.push(`structure.${k} must be 0 to 1`);
  if (bad('scale', scale[0], scale[1])) e.push(`structure.scale must be ${scale[0]} to ${scale[1]}`);
  const c = s.colors;
  if (c !== undefined && !(Array.isArray(c) && c.length <= 3 && c.every((x) => HEX.test(String(x))))) e.push('structure.colors must be one to three #rrggbb colours');
  if (s.fuzzColor !== undefined && !HEX.test(String(s.fuzzColor))) e.push('structure.fuzzColor must be a #rrggbb colour');
  return e;
}

/** A colour scaled by k (clamped), for defaults given as a share of the body colour. */
export const shade = (hex: string, k: number) => '#' + [1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k)).toString(16).padStart(2, '0')).join('');

/** One kind's make: its define, whether it is read in the UVs, features per unit, its three other colours (a #rrggbb,
 * or a multiple of the body colour), clear coat, sheen, translucency, whether fibres draw the highlight out, whether
 * it cuts its own outline, and up to four fields of its own with their defaults (packed into uLvB in order). */
export interface KindMake { d: string; uv?: boolean; k: number; c: (string | number)[]; cc?: number; sh?: number; tl?: number; an?: boolean; cut?: boolean; f?: [string, number][] }

/** A living structure as shader inputs, defaults filled in from the kind's make. `color` and `roughness` are the
 * surface's. Read by every kind: scale, variation, colors, direction (0 to 1 of a turn from the right) and
 * translucency. */
export function livingParams(s: Record<string, unknown>, color: string, roughness: number, make: KindMake): LivingParams {
  const n = (k: string, d: number) => (typeof s[k] === 'number' ? (s[k] as number) : d);
  const given = (s.colors as string[] | undefined) ?? [];
  const c = [0, 1, 2].map((i) => given[i] ?? (typeof make.c[i] === 'string' ? (make.c[i] as string) : shade(color, (make.c[i] as number) ?? 1)));
  const f = [...(make.f ?? []).map(([k, d]) => n(k, d)), 0, 0, 0, 0].slice(0, 4) as [number, number, number, number];
  const a = n('direction', 0.75) * 2 * Math.PI, tl = n('translucency', make.tl ?? 0);
  return {
    define: make.d, uv: !!make.uv,
    v: [[n('scale', make.k), n('variation', 0.5), 0, 0], f, [roughness, tl, 0, 0], [Math.cos(a), Math.sin(a), 0, 0]],
    colors: [color, c[0], c[1], c[2]],
    clearcoat: make.cc ?? 0, sheen: make.sh ?? 0, sheenColor: typeof s.fuzzColor === 'string' ? s.fuzzColor : c[2], wrap: tl, aniso: !!make.an, cut: !!make.cut,
  };
}
