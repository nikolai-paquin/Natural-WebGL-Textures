// The weave worked into three's physical shader: registered for `structure.type` "weave" by the fabric entry.
import * as THREE from 'three';
import type { MaterialPreset } from '../preset';
import type { WeaveStructure } from '../weave';
import { weavePattern } from './pattern';
import { NOISE, NOISE3 } from '../glsl/noise';
import { WEAVE } from '../glsl/weave';
import { KNIT } from '../glsl/knit';
import { CLOTH } from '../glsl/cloth';
import { depthLayer } from '../depth/layer';
import { edit, patchAll } from '../patch';

// The cloth's yarns (glsl/weave.ts or glsl/knit.ts) and the cloth around them (glsl/cloth.ts) give one height field
// to the shared depth layer (depth/layer.ts, glsl/depth.ts), read in the cloth's UVs: the yarns are its fine relief,
// marched with parallax and self-shadow up close so they stand above the gaps and shade each other, darkened in the
// hollows between them; the creases, pressed folds and hem are its large relief, moved into the mesh where it is
// dense enough (the simulated cloth and the swatch are) so they catch a raking light. Injected into three's shader:
//  vertex                 the layer's displacement, with the height read at the UV;
//  after the normal       march the relief (high tier), work out the yarn at the point found and its colour, lay the
//                         cloth's and the layer's wear over it, cut the open gaps and the fray, tilt the normal by
//                         the relief, darken a pile looked straight into;
//  lights                 self-shadow toward the key light and occlusion in the hollows (the layer); light through
//                         the sheet from behind (translucency);
//  after the material set aim the anisotropic highlight along the fibres, add the fibres' own sheen and lustre.
// Velvet's pile follows the inverted, grazing-bright distributions of Ashikhmin, Premoze & Shirley, "A Microfacet-based
// BRDF Generator" (SIGGRAPH 2000), as the "Charlie" sheen of Estevez & Kulla (2017) already in three does; the pile here
// adds the matching darkening of the body colour seen face-on, where the eye looks down between the fibres, and takes
// away the woven ground's specular and Fresnel entirely (a pile has no smooth face to mirror anything).
// Pile and loose fibres also brighten towards the silhouette by asperity scattering: Koenderink & Pont, "The Secret of
// Velvety Skin", Machine Vision and Applications 2003 (light scattered by fibres standing off the surface, seen most
// where the eye's path through them is longest). Brushed velvet leans its pile one way in patches.
// Translucency: a thin sheet lit from behind passes some of the light through, diffused (the thin-slab case of
// Jensen et al.'s subsurface model, "A Practical Model for Subsurface Light Transport", SIGGRAPH 2001, reduced to a
// Lambert term on the back face), so a fold lit from behind glows in the yarn's colour.
// Fading (denim): the ring-dyed indigo rubs off first on the ridges of creases and folds and on the high yarns; folds
// of the hanging cloth are found from the screen-space change of the normal against the change of position.
//
// Cost per pixel, in evaluations H of clothHeight (a weave's height is the weave() call, about 15 weaveUp and 7 vnoise
// with its colour work dropped; a knit's 12 leg tests and 3 hash21; crumple adds 6 vnoise): 3 H at the marched point
// (relief, marks, slope) on either tier; on the high tier the march, its self-shadow and the cavity's ring read the
// relief baked once into a 2D map over the UVs (depth/bake.ts, about eight texels a yarn), some 25 taps. Then one more
// weave() or knit() for the colour, and up to 8 vnoise for wear and stray fibres. No extra passes besides the stage's
// shadow map (and the fibre halo, fabric/fuzz.ts, if added).
const KNITS: Record<string, number> = { stockinette: 1, rib: 2, garter: 3 };

/** What another entry adds to the woven cloth (the loom's: glsl/loom.ts): GLSL placed between the yarns and the cloth
 * (it may define lmYarns and lmCover, switched on by LM_YARNS and LM_COVER), its defines and uniforms, whether it cuts
 * holes, and how much deeper the fine relief is than a plain weave's. */
export interface WeaveExtra { glsl: string; defines: string[]; uniforms: Record<string, THREE.IUniform>; cover?: boolean; micro?: number }

/** The cloth's GLSL and uniforms as built for one material, kept on `material.userData.cloth` for the fibre halo. */
export interface ClothShader { uniforms: Record<string, THREE.IUniform>; vertex(vs: string): string; prelude: string; height: string; key(): string }

// (each geometry's UV extent, measured once: where its cut edges are)
const boxes = new WeakMap<THREE.BufferGeometry, THREE.Vector4>();
function uvBox(g: THREE.BufferGeometry) {
  let b = boxes.get(g);
  if (!b) {
    const uv = g.attributes.uv, lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
    for (let i = 0; uv && i < uv.count; i++) for (let k = 0; k < 2; k++) { const v = uv.getComponent(i, k); lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); }
    boxes.set(g, (b = uv ? new THREE.Vector4(lo[0], lo[1], hi[0], hi[1]) : new THREE.Vector4(0, 0, 1, 1)));
  }
  return b;
}

export function addWeave(m: THREE.MeshPhysicalMaterial, preset: MaterialPreset, base: string, extra?: WeaveExtra) {
  const w = preset.structure as WeaveStructure, wear = preset.wear ?? {}, depth = preset.depth ?? {};
  const warp = new THREE.Color(w.warpColor ?? base), weft = new THREE.Color(w.weftColor ?? w.warpColor ?? base);
  const knit = KNITS[w.pattern] ?? 0, T = w.threadsPerUnit, fading = Math.max(wear.fading ?? 0, w.wear ?? 0);
  const v = (x: number | undefined) => x ?? 0;
  // (what is compiled in: only what the preset uses)
  const flags: [string, unknown][] = [
    [`CL_KNIT ${knit}`, knit], ['CL_CRUMPLE', w.crumple], ['CL_PRESSED', w.pressed], ['CL_OPEN', w.openness && !knit],
    ['CL_FRAY', (w.fray || w.hem) && !knit], ['CL_PILL', wear.pilling], ['CL_PULL', wear.threadPulls], ['CL_FADE', fading],
    ['CL_TRANS', w.translucency], ['CL_STRAY', w.fuzz && w.fuzzLength],
  ];
  const defines = [...flags.filter(([, on]) => on).map(([d]) => d), ...(extra?.defines ?? [])].map((d) => `#define ${d}\n`).join('');
  const uniforms: Record<string, THREE.IUniform> = {
    uWeavePattern: { value: new THREE.Vector4(...(knit ? [1, 1, 0, 1] : weavePattern(w))) },
    uWeaveThreads: { value: T },
    uWeaveWarp: { value: warp },
    uWeaveWeft: { value: weft },
    uWeaveFleck: { value: new THREE.Color(w.fleckColor ?? w.weftColor ?? w.warpColor ?? base) },
    // (open cloth: the yarns as narrow as the holes between them, glsl/cloth.ts's clCover)
    uWeaveShape: { value: new THREE.Vector4(w.relief ?? 0.5, Math.max(w.gap ?? 0, 0.8 * v(w.openness)), v(w.irregularity), v(w.twist)) },
    uWeaveFibre: { value: new THREE.Vector4(v(w.fuzz), v(w.variation), v(w.lustre), v(w.pile)) },
    uCloth: { value: new THREE.Vector4(v(w.crumple), v(w.pressed), v(w.openness), v(w.translucency)) },
    uClothEdge: { value: new THREE.Vector4(v(w.fray), v(w.hem), v(w.fuzzLength), 0) },
    uClothBox: { value: new THREE.Vector4(0, 0, 1, 1) },
    uClothSides: { value: new THREE.Vector4() },
    uClothWear: { value: new THREE.Vector4(fading, v(wear.pilling), v(wear.threadPulls), 0) },
    ...extra?.uniforms,
  };
  // The cloth reads its height in its UVs and turns directions with its own tangent frame (dpTbn, set per pixel);
  // the cavity ring is a third of a yarn across.
  const prelude = `#define DP_VPOS vec3(uv, 0.0)
#define dpToSpace(v) normalize((v) * dpTbn)
#define dpFromSpace(g) (dpTbn * (g))
#define DP_RING (0.3 / uWeaveThreads)
#define DP_MACRO_SIGN clSide
${defines}uniform vec4 uWeavePattern, uWeaveShape, uWeaveFibre, uCloth, uClothEdge, uClothBox, uClothSides, uClothWear;
uniform float uWeaveThreads;
uniform vec3 uWeaveWarp, uWeaveWeft, uWeaveFleck;
mat3 dpTbn = mat3(1.0);
${NOISE}${NOISE3}`;
  const height = `${WEAVE}${knit ? KNIT : ''}${extra?.glsl ?? ''}${CLOTH}`;
  const cut = '{ vec2 g = fwidth(vDepthP.xy) * uWeaveThreads; if (clCover(vDepthP.xy, max(g.x, g.y)) < clDither(gl_FragCoord.xy)) discard; }';
  // (the baked map: about eight texels across each yarn, so the march sees the yarns' crowns and the gaps between)
  const layer = depthLayer(m, depth, wear, { fn: 'clothHeight', prelude, height, cut: w.openness || w.fray || extra?.cover ? cut : undefined, space: 'uv', density: () => 8 * T });
  Object.assign(layer.uniforms, uniforms);
  // The relief's depths, in units of cloth: creases up to about 4 cm, yarns about half a yarn's width (at the depth
  // block's default amount; its macro and micro scale each).
  const amount = (depth.amount ?? 0.5) * 2, uDepth = layer.uniforms.uDepth.value as THREE.Vector4;
  uDepth.x = 0.04 * amount * (depth.macro ?? 1);
  uDepth.y = ((knit ? 0.6 : 0.55) / T) * (0.1 + 0.9 * (w.relief ?? 0.5)) * amount * (depth.micro ?? 1) * (extra?.micro ?? 1);
  // (the cut edges: the geometry's UV extent, and which of its edges are cut, from geometry.userData.clothEdges)
  const prepare = m.userData.depth.prepare as (mesh: THREE.Mesh, r?: THREE.WebGLRenderer) => THREE.Material | undefined;
  const edges = (mesh: THREE.Mesh) => {
    const g = mesh.geometry as THREE.BufferGeometry, sides = g?.userData?.clothEdges as number[] | undefined;
    if (g?.attributes) (uniforms.uClothBox.value as THREE.Vector4).copy(uvBox(g));
    (uniforms.uClothSides.value as THREE.Vector4).fromArray(sides ?? [0, 0, 0, 0]);
  };
  // (more parallax steps than stone's: yarns are steep, and seen at a slant on every fold)
  m.userData.depth.prepare = (mesh: THREE.Mesh, r?: THREE.WebGLRenderer) => { edges(mesh); const s = prepare(mesh, r); uDepth.z *= 1.5; return s; };
  m.onBeforeRender = (r, _s, _c, _g, object) => { m.userData.depth.prepare(object as THREE.Mesh, r); };

  // (anisotropy on makes three build the tangent frame and the anisotropic highlight; its strength is set per pixel)
  m.anisotropy = 1;
  // (sheen always on, so loose fibres can add to it; a preset without sheen starts from none)
  if (!m.sheen) { m.sheen = 1; m.sheenColor.set(0x000000); m.sheenRoughness = 0.5; }
  const blended = THREE.ShaderChunk.lights_physical_fragment.includes('specularColorBlended');
  const DIRECT = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  const shared: ClothShader = { uniforms: layer.uniforms, vertex: layer.vertex, prelude: prelude + layer.pars, height, key: layer.key };
  m.userData.cloth = shared;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, layer.uniforms);
    shader.vertexShader = layer.vertex(shader.vertexShader);
    let f = edit(shader.fragmentShader)
      .replace('#include <common>', /* glsl */ `#include <common>
${prelude}
${layer.pars}
${height}
${layer.frag}`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
// (the cloth's frame for the depth layer: u and v as they run on this face, the normal toward the viewer)
dpTbn = mat3(normalize(tbn[0]) * faceDirection, normalize(tbn[1]) * faceDirection, normal);
clSide = faceDirection;
// (the pixel's footprint in the cloth, its long axis held to at most three times its short one, as a GPU's anisotropic
// texture filter holds its ratio: on a sharp fold seen edge-on the footprint is long across the fold only, and the
// longest axis alone would fade the yarns and their relief to a flat, pale mean along the crease, a seam line)
vec2 clUv = vDepthP.xy, clFw = fwidth(clUv) * uWeaveThreads;
float clPx0 = length(dFdx(clUv)), clPx1 = length(dFdy(clUv));
float clPx = min(max(clPx0, clPx1), 3.0 * min(clPx0, clPx1)), clFoot = min(max(clFw.x, clFw.y), 3.0 * min(clFw.x, clFw.y));
clFw = min(clFw, vec2(clFoot));
float clDiagW = fwidth((clUv.y - clUv.x * uWeavePattern.y) * uWeaveThreads);
Depth dps = depthBegin(vec3(clUv, 0.0), vec3(0.0, 0.0, 1.0), clPx, 0.0, normalize(vViewPosition));
vec2 clP = dps.p.xy;
#if defined(CL_OPEN) || defined(CL_FRAY) || defined(LM_COVER)
// (the open gaps and the frayed edge: holes the eye and the light pass through)
if (clCover(clP, clFoot) < clDither(gl_FragCoord.xy)) discard;
#endif
Weave wv = clYarns(clP, clFoot, clDiagW);
vec3 clCol = wv.color;
#ifdef CL_FRAY
{
  // (the fringe: the crossing yarns hanging free, each a round thread; the hem's stitches a lighter thread)
  vec4 fr = clFray(clP);
  vec3 th = clEdge(clP).y > 0.5 ? uWeaveWarp : uWeaveWeft;
  clCol = mix(clCol, th * (0.5 + 0.5 * sqrt(max(1.0 - fr.z * fr.z, 0.0))), fr.x);
  clCol = mix(clCol, min(uWeaveWarp * 1.15 + 0.04, vec3(1.0)), clStitch);
}
#endif
#ifdef CL_STRAY
// (stray fibres lying across the yarns, catching the light)
clCol = mix(clCol, min(clCol * 1.4 + 0.05, vec3(1.0)), 0.8 * clStray(clP * uWeaveThreads, clFoot));
#endif
#ifdef CL_PILL
clCol = mix(clCol, (uWeaveWarp + uWeaveWeft) * 0.55 + 0.04, 0.6 * clPill(clP, clPx));
#endif
#ifdef CL_PULL
clCol *= 1.0 + 0.25 * clPull(clP);
#endif
#ifdef CL_FADE
{
  // Fading: pale on the creases' ridges and the folds' edges, on the high yarns, and in streaks along the warp.
  vec3 wp = -vViewPosition, dpx = dFdx(wp), dpy = dFdy(wp);
  float curv = (dot(dFdx(normal), dpx) + dot(dFdy(normal), dpy)) / max(dot(dpx, dpx) + dot(dpy, dpy), 1e-10);
  float ridge = smoothstep(6.0, 20.0, curv * faceDirection) + 0.7 * smoothstep(0.55, 0.85, dps.h);
#ifdef CL_CRUMPLE
  ridge += 1.4 * smoothstep(0.15, 0.6, clSide * uCloth.x * clCrumple(clP, clPx));
#endif
  float m = saturate(uClothWear.x * ridge * (0.45 + 0.9 * vnoise(clP * vec2(9.0, 30.0))));
  clCol = mix(clCol, mix(clCol, vec3(dot(clCol, vec3(0.3, 0.45, 0.25))), 0.3) * 1.75 + 0.03, m);
}
#endif
float clRough = sqrt(sqrt(pow4(roughnessFactor) + wv.spread)), clMetal = 0.0;
depthWear(dps, clCol, clRough, clMetal);
#ifdef DP_FINISH
// (a dry, chalky face: paler, greyer, matte patches rather than an even sheen)
clCol = mix(clCol, vec3(dot(clCol, vec3(0.33))) * 1.12 + 0.02, uWearB.w * 0.35 * smoothstep(0.4, 0.75, fbm3f(vec3(clP * 2.3, 1.0), clPx * 2.3)));
#endif
diffuseColor.rgb = clCol;
roughnessFactor = clRough;
normal = depthNormal(dps, normal);
float wvPile = uWeaveFibre.w;
vec3 wvV = normalize(vViewPosition);
vec2 wvLean = vec2(0.0);
if (wvPile > 0.0) {
  // (brushed: the pile leans one way in patches tens of centimetres across, and stands up between them)
  vec2 wvUv = vUv * 1.6;
  wvLean = (vec2(vnoise(wvUv), vnoise(wvUv + 19.7)) - 0.5) * 2.0;
  normal = normalize(normal + tbn * vec3(wvPile * 0.35 * wvLean, 0.0));
}
float wvNV = saturate(dot(normal, wvV)), wvGlow = 1.0;
if (wvPile > 0.0) {
  // Face-on the eye looks down between the fibres (nearly black); at a slant it sees their lit flanks; the pile
  // leaning towards the eye shows its flanks sooner.
  float lean = dot(wvLean, vec2(dot(tbn[0], wvV), dot(tbn[1], wvV)));
  float flank = saturate(1.0 - wvNV + 0.3 * lean);
  diffuseColor.rgb *= mix(1.0, 0.22 + 1.4 * flank * flank * (1.0 - 0.35 * flank), wvPile) * (1.0 + 0.5 * wvPile * lean);
  // (the pile's sheen too: the fibres' flanks scatter it, so it is held back face-on and in the patches leaning away)
  wvGlow = mix(1.0, (0.1 + 1.6 * flank * flank) * (1.0 + 0.5 * lean), wvPile);
}
// (asperity scattering of loose fibres: a soft glow at the silhouette, in the fibres' own colour)
diffuseColor.rgb *= 1.0 + uWeaveFibre.x * 0.5 * pow2(1.0 - wvNV);
// Shot silk: warp and weft of two colours. Face-on the long warp floats hide the weft; towards grazing the floats'
// sides turn away and the weft between them takes over (Irawan & Marschner 2012's yarn visibility, as a blend).
diffuseColor.rgb = mix(diffuseColor.rgb, uWeaveWeft, uWeaveFibre.z * uWeaveFibre.z * 1.8 * pow2(1.0 - wvNV));`)
      .replace('#include <lights_physical_fragment>', /* glsl */ `#include <lights_physical_fragment>
{
  vec3 fib = tbn * vec3(wv.fibre, 0.0);
  fib = normalize(fib - normal * dot(fib, normal) + 1e-5);
  // (three stretches its highlight along anisotropyT: across the fibres, as a cylinder spreads light across itself)
  material.anisotropyB = fib;
  material.anisotropyT = cross(normal, fib);
  material.anisotropy = wv.aniso;
  material.alphaT = mix(pow2(material.roughness), 1.0, pow2(wv.aniso));
  // Natural fibres are matte with a soft sheen: their own gloss is weak unless they are lustrous (silk), and light
  // comes back from several fibre layers, a little of it taking the fibres' colour (Irawan & Marschner's
  // volume-scattering term, reduced here to a tint on the specular colour).
  float lustre = uWeaveFibre.z;
  vec3 tint = diffuseColor.rgb / max(max3(diffuseColor.rgb), 1e-3);
  // (a pile hides the woven ground's own gloss)
  material.specularColor = min(material.specularColor * (0.5 + 0.6 * lustre) + lustre * 0.3 * tint, vec3(1.0)) * (1.0 - uWeaveFibre.w);
  material.specularF90 *= (0.6 + 0.4 * lustre) * (1.0 - uWeaveFibre.w);
  #ifdef USE_CLEARCOAT
  material.clearcoat *= 1.0 - uWeaveFibre.w;
  #endif
  ${blended ? 'material.specularColorBlended = mix(material.specularColor, diffuseColor.rgb, metalnessFactor);' : ''}
  // Loose fibres: a soft grazing glow in the yarn's own colour (the Charlie sheen, fed per pixel).
  material.sheenColor += uWeaveFibre.x * 0.45 * sqrt(diffuseColor.rgb);
  material.sheenColor *= max(wvGlow, 0.0);
}`);
    // (the light loop written out here, so the layer can find its key light for the self-shadow (an include is only
    // expanded after onBeforeCompile), and so light through the sheet can be added: each direct light on the far
    // side of the cloth passes a share through, diffused)
    const loop = THREE.ShaderChunk.lights_fragment_begin;
    f = f.replace('#include <lights_fragment_begin>', w.translucency ? patchAll(loop, DIRECT,
      `${DIRECT}\nreflectedLight.directDiffuse += uCloth.w * directLight.color * saturate(-dot(geometryNormal, directLight.direction)) * BRDF_Lambert(material.diffuseColor);`) : loop);
    shader.fragmentShader = layer.fragment(f.text);
  };
  m.customProgramCacheKey = () => `weave${blended ? 1 : 0}${defines.length}-${defines}-${layer.key()}`;
}
