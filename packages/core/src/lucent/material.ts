import * as THREE from 'three';
import type { MaterialPreset, Surface } from '../preset';
import type { LucentStructure } from '../lucent';
import { lucentParams } from './params';
import { NOISE3 } from '../glsl/noise';
import { LUCENT, LUCENT_CUT } from '../glsl/lucent';
import { LC_ENV } from '../lc-env';
import { edit } from '../patch';
import { GLASS_HEIGHT } from '../glsl/glass';
import { FILM } from '../glsl/film';
import { depthLayer } from '../depth/layer';
import { motionOff } from '../prefs';

// Registered by the lucent entry for glass, crystal, wax and ice.
// Glass, crystal, wax and ice (lucent.ts, params.ts, glsl/lucent.ts). three's own transmission is left off: it
// draws the scene a second time behind the object, and on this stage there is nothing behind it but a dark room, so
// refractive things came out as tinted plastic. Instead the light through the object is taken straight from the
// environment map the stage gives light-carrying materials (a dark gallery with soft panels of differing warmth, see
// stage.ts, asked for through the registry's carryLight), along the
// ray refracted in and out again (lcThrough), once per colour channel when the surface has dispersion, so edges split
// white panels into fringes. This is environment-mapped refraction with chromatic dispersion as in Fernando & Kilgard,
// "The Cg Tutorial" (2003), ch. 7, with a second interface from Wyman (2005). On the way through, light is absorbed
// by Beer-Lambert's law over the path length (a sphere's chord: thin at the edges, thick face-on), as three does it.
// What the ray meets inside (cloud, veils, cracks, bubbles, specks) is mixed in, the cloudy part lit as a diffuse body
// by three's own lights; the part reflected (Schlick's Fresnel) is three's specular, unchanged.
// Wax: light carried through the body is the thickness trick of Barre-Brisebois & Bouchard, "Approximating
// Translucency for a Fast, Cheap and Convincing Subsurface Scattering Look" (GDC 2011): each direct light adds
// pow(V . -(L + N d), p), seen through the object, scaled by how thin it is there; with no thickness map, thinness is
// taken from the edge (1 - N.V), where a ray's path through the body is short. A second term lets edges turned towards
// a light glow, so the pointer's spotlight, which stands in front, moves the glow round the rim. Diffuse light wraps
// past the shadow line (Green, GPU Gems 2004, ch. 16), as for marble. The glow is added after the see-through mix, so
// a clear resin still glows inside.
// Crystal facets are Worley cells over the normal's direction (lcFacet); fire is dispersion; a thin film is three's
// iridescence. Frost blurs the refraction by reading a rougher level of the environment map.
// Cost per pixel: 1 environment lookup for the light through (3 with dispersion) and 1 for the light caught inside;
// the inside: up to 10 vnoise3 and 10 hash31; facets one cell3; waviness or frost 3 or 4 vnoise3. No extra passes.
// Glass's newer parts (glsl/glass.ts: flutes, etched frost, cracks, stained pieces and their cames, a dichroic coat)
// bring the shared depth layer with them (depth/layer.ts): their relief is displaced, marched, shaded, self-shadowed
// and worn as the solids' is, and its slope tilts the normal the refraction follows. Each costs an 8-cell search or
// two vnoise3 more, twice (the relief and the colour); cracks and the dichroic coat add a lobe to each direct light.

export function addLucent(m: THREE.MeshPhysicalMaterial, st: LucentStructure, s: Surface, carryLight: (see: number, tint: string) => void, preset?: MaterialPreset) {
  const p = lucentParams(st, s.color, s.attenuationColor ?? s.color, !!preset?.depth, preset?.specimen);
  // (a crystal on a cut stone's shape: the light followed through its faces, glsl/lucent.ts LUCENT_CUT)
  const cut = p.cut;
  // (a clear wax on the card is a cast sheet: seen straight through, its two faces parallel, and the light it takes in
  // carried inside it by total internal reflection to its polished edges, which glow, as acrylic does (light piping;
  // Hecht, "Optics", 2002, ch. 4). The card's face, as shapes/index.ts card() turns it)
  const sheet = st.type === 'wax' && preset?.specimen === 'card' ? new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(-0.22, -0.5, 0, 'XYZ')) : null;
  const ex = p.ex, decl = 'uniform vec4 uLcA, uLcB, uLcC, uLcD, uLcAbs, uLcOpt;\nuniform vec3 uLcTint;\n';
  const prelude = ex ? `${ex.defines.map((d) => `#define ${d}\n`).join('')}${decl}uniform vec4 uLcE, uLcF, uLcG, uLcH;\nuniform vec3 uLcK0, uLcK1, uLcK2, uLcK3, uLcK4;\n${NOISE3}` : '';
  const layer = ex && preset ? depthLayer(m, preset.depth, preset.wear, { fn: 'glassHeight', prelude, height: GLASS_HEIGHT, space: 'object', smooth: true }) : null;
  const clarity = p.d[2] * (s.transmission ?? 1), abs = new THREE.Color(s.attenuationColor ?? '#ffffff');
  const uniforms = {
    uLcA: { value: new THREE.Vector4(...p.a) },
    uLcB: { value: new THREE.Vector4(...p.b) },
    uLcC: { value: new THREE.Vector4(...p.c) },
    uLcD: { value: new THREE.Vector4(p.d[0], p.d[1], clarity, 0) },
    uLcTint: { value: new THREE.Color(p.tint) },
    uLcAbs: { value: new THREE.Vector4(abs.r, abs.g, abs.b, s.attenuationDistance ?? 1e4) },
    uLcOpt: { value: new THREE.Vector4(s.ior ?? 1.5, s.dispersion ?? 0, s.thickness ?? 1, 0) },
    // (the cut: its faces; half the spread of index over the three colours, as three and glTF's dispersion take it,
    // (ior - 1) / 20 times dispersion across C to F; silk and zoning; the stone's axis)
    ...(sheet ? { uLcSheet: { value: sheet } } : {}),
    ...(cut ? {
      uLcP: { value: cut.planes.map((v) => new THREE.Vector4(...v)) },
      uLcQ: { value: new THREE.Vector4(((s.ior ?? 1.5) - 1) * 0.025 * (s.dispersion ?? 0), cut.silk, cut.zoning, 0) },
      uLcAx: { value: new THREE.Vector3(...cut.axis) },
    } : {}),
    ...(layer && ex ? {
      ...layer.uniforms,
      uLcE: { value: new THREE.Vector4(...ex.v[0]) }, uLcF: { value: new THREE.Vector4(...ex.v[1]) },
      uLcG: { value: new THREE.Vector4(...ex.v[2]) }, uLcH: { value: new THREE.Vector4(...ex.v[3]) },
      ...Object.fromEntries(ex.colors.map((c, i) => [`uLcK${i}`, { value: new THREE.Color(c) }])),
    } : {}),
  };
  m.transmission = 0;
  m.dispersion = 0;
  if (p.film) { m.iridescence = Math.max(m.iridescence, p.film); m.iridescenceIOR = 1.7; m.iridescenceThicknessRange = [250, 600]; }
  if (p.bloom) { m.sheen = Math.max(m.sheen, p.bloom); m.sheenColor.set(s.color); m.sheenRoughness = 0.85; }
  // (for the stage: how much light gets through, to lighten the floor shadow, and the colour of the bright patch)
  carryLight(st.type === 'wax' ? Math.max(clarity * 0.8, p.d[0] * 0.3) : clarity * (1 - 0.4 * p.c[0]) * (1 - 0.3 * (ex?.v[1][0] ?? 0)), st.type === 'wax' ? p.tint : s.attenuationColor ?? s.color);
  const wax = st.type === 'wax';
  const DIFFUSE = 'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );';
  const pars = THREE.ShaderChunk.lights_physical_pars_fragment;
  const glows = wax && pars.includes(DIFFUSE);
  // (glass's newer parts: the lobes that cracks and a dichroic coat add to each direct light)
  const glints = !!layer && pars.includes(DIFFUSE) && /LC_CRACK|LC_DICHRO|LC_SOAP/.test(prelude);
  // (a soap film's clock: on while the material is drawn and motion is allowed, at most a twentieth of a second a
  // frame, so it stands still off screen and under reduced motion and does not jump when it comes back)
  if (layer && ex?.defines.includes('LC_SOAP')) {
    const h = uniforms.uLcH!.value as THREE.Vector4, before = m.onBeforeRender;
    let last = 0;
    m.onBeforeRender = function (...a) {
      const now = performance.now();
      if (last && !motionOff()) h.w += Math.min(0.05, (now - last) / 1000);
      last = now;
      before.apply(this, a);
    };
  }
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    const vs = edit(shader.vertexShader)
      .replace('#include <common>', '#include <common>\nvarying vec3 vLcP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLcP = position;').text;
    shader.vertexShader = layer ? layer.vertex(vs) : vs;
    const fs = edit(shader.fragmentShader)
      .replace('#include <common>', layer ? `#include <common>
varying vec3 vLcP;
${prelude}
${layer.pars}
${GLASS_HEIGHT}
uniform mat4 modelMatrix;
vec3 lcGlow, lcPiece = vec3(1.0), lcTilt = vec3(0.0), lcCkN = vec3(0.0, 0.0, 1.0);
float lcCame = 0.0, lcCk = 0.0;
${LUCENT}
${layer.frag}
// (a dichroic coat's reflectance at the cosine ci, three wavelengths: a stack of thin layers of index about 2)
${FILM}
vec3 lcDichro(float ci, float k) {
  vec3 r = filmPhase(uLcF.w * k, ci, 4.0);
  return min(r * r * 1.8 * uLcF.z, vec3(0.95));
}
float lcDk = 1.0, lcRi = 0.0, lcMist = 0.0, lcSoapNd = 0.0;
// (a soap film's reflectance at the cosine ci: one film of index 1.33, both faces)
vec3 lcSoap(float ci) { return filmPhase(lcSoapNd, ci, 1.77) * 0.3 * uLcH.y; }` : `#include <common>
varying vec3 vLcP;
uniform vec4 uLcA, uLcB, uLcC, uLcD, uLcAbs, uLcOpt;
uniform vec3 uLcTint;
uniform mat4 modelMatrix;
vec3 lcGlow;
${NOISE3}
${LUCENT}`)
      .replace('#include <lights_physical_pars_fragment>', `${glints ? pars.replace(DIFFUSE, `${DIFFUSE}
{
  vec3 lcH = normalize(directLight.direction + geometryViewDir);
#ifdef LC_CRACK
  // (a crack is a mirror inside the glass: it flashes when the light stands at its angle)
  reflectedLight.directSpecular += directLight.color * lcCk * pow(abs(dot(lcCkN, lcH)), 24.0) * 3.0;
#endif
#ifdef LC_SOAP
  {
    float lcSe = min(2.0 / max(pow4(material.roughness), 1e-4) - 2.0, 4000.0);
    reflectedLight.directSpecular += irradiance * lcSoap(saturate(dot(lcH, directLight.direction))) * pow(saturate(dot(geometryNormal, lcH)), lcSe) * (lcSe + 2.0) * 0.125;
  }
#endif
#ifdef LC_DICHRO
  float lcE = 2.0 / max(pow4(material.roughness), 1e-4) - 2.0;
  reflectedLight.directSpecular += irradiance * lcDichro(saturate(dot(lcH, directLight.direction)), lcDk) * pow(saturate(dot(geometryNormal, lcH)), min(lcE, 4000.0)) * (min(lcE, 4000.0) + 2.0) * 0.125;
#endif
}`) : glows ? pars.replace(DIFFUSE, `{
  // (light carried through the body: seen through it, round the rim turned to the light, and re-emerging deeper in
  // colour all over the lit side)
  vec3 lt = directLight.direction + geometryNormal * 0.45;
  float edge = 1.0 - saturate(dot(geometryNormal, geometryViewDir));
  float through = pow(saturate(dot(geometryViewDir, -lt)), 3.0);
  float side = pow2(saturate(dot(geometryNormal, directLight.direction) * 0.5 + 0.5));
${sheet ? `  // (a frosted sheet scatters forward: a light behind it shows through as a soft bright patch where the lamp stands
  // behind it, the lobe of light transmitted through a rough face (Walter et al. 2007), fading away from it; little
  // comes back from a light in front)
  float fw = saturate(dot(geometryViewDir, -directLight.direction));
  lcGlow += directLight.color * uLcTint * uLcD.x * (0.35 * pow(fw, 4.0) + 3.0 * pow(fw, 40.0) + 0.1 * side);` : `  lcGlow += directLight.color * uLcTint * uLcD.x * ((0.1 + 0.9 * edge * edge) * (4.0 * through + 1.2 * side * edge + 0.1) + 0.3 * side);`}
  float wrapNL = saturate((dot(geometryNormal, directLight.direction) + uLcD.y) / (1.0 + uLcD.y));
  reflectedLight.directDiffuse += (dotNL > 1e-4 ? irradiance / dotNL : directLight.color) * wrapNL * diffuseBRDF * ( 1.0 - F );
}`) : '#include <lights_physical_pars_fragment>'}
${LC_ENV}${sheet ? '\nuniform vec3 uLcSheet;' : ''}${cut ? `
#define LC_PLANES ${cut.planes.length}
uniform vec4 uLcP[LC_PLANES], uLcQ;
uniform vec3 uLcAx;
${LUCENT_CUT}` : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
lcGlow = vec3(0.0);
float lcTip = uLcC.z * smoothstep(0.6, 2.0, length(vLcP));
diffuseColor.rgb = mix(diffuseColor.rgb, uLcTint, lcTip * 0.6);
float lcFrost = uLcC.x;
if (uLcC.w > 0.0) lcFrost = max(lcFrost, uLcC.w * smoothstep(0.42, 0.62, vnoise3(vLcP * uLcA.x * 0.8 + 5.0)));${layer ? `
float lcFace = gl_FrontFacing ? 1.0 : -1.0;
vec3 lcGn = normalize(vNormal) * lcFace, lcPos = -vViewPosition;
vec3 lcDx = dFdx(lcPos), lcDy = dFdy(lcPos);
float lcCurv = (dot(dFdx(lcGn), lcDx) + dot(dFdy(lcGn), lcDy)) / max(dot(lcDx, lcDx) + dot(lcDy, lcDy), 1e-10);
float lcPx = max(length(dFdx(vDepthP)), length(dFdy(vDepthP)));
Depth dps = depthBegin(vDepthP, normalize(vDepthN) * lcFace, lcPx, smoothstep(4.0, 16.0, lcCurv), normalize(vViewPosition));
float lcR = roughness, lcM = 0.0;
vec3 lcCol = diffuseColor.rgb;
#ifdef LC_STAIN
{
  // (the piece: its colour from the palette, its own tone and tilt; the came: dull lead, opaque)
  vec3 dir;
  vec4 c = lcStainAt(dps.p, dir);
  float w = 0.022 + 0.006 * vnoise3(dps.p * 9.0), i = floor(c.y * 4.0);
  lcCame = uLcF.x * (1.0 - smoothstep(w * 0.8, w * 1.02 + lcPx, c.x));
  lcPiece = (i < 1.0 ? uLcK0 : i < 2.0 ? uLcK1 : i < 3.0 ? uLcK2 : uLcK3) * (0.75 + 0.5 * fract(c.y * 7.31));
  lcPiece *= 0.9 + 0.2 * vnoise3(dps.p * vec3(2.0, 8.0, 2.0) + c.y * 40.0);
  lcTilt = (fract(c.y * vec3(17.1, 31.3, 7.7)) - 0.5) * 0.16 * uLcF.x;
  lcCol = mix(lcCol, uLcK4 * (0.75 + 0.5 * vnoise3(dps.p * 30.0)), lcCame);
  lcR = mix(lcR, 0.42, lcCame); lcM = 0.75 * lcCame;
}
#endif
#ifdef LC_CRACK
{
  vec3 dir;
  vec4 c = lcCrackAt(dps.p, dir);
  lcCk = uLcE.z * (1.0 - smoothstep(0.0, 0.0025 + 1.5 * lcPx, c.x));
  lcCkN = normalize(normalMatrix * dir);
  lcTilt += (fract(c.y * vec3(17.1, 31.3, 7.7)) - 0.5) * 0.08 * uLcE.z;
}
#endif
#ifdef LC_DICHRO
lcDk = 0.85 + 0.3 * fbm3f(dps.p * uLcA.x + 3.0, lcPx * uLcA.x);
#endif
#ifdef LC_DROPS
lcMist = lcDrops(dps.p, lcPx).y;
lcFrost = max(lcFrost, 0.6 * lcMist);
#endif
#ifdef LC_RIME
lcRi = lcRime(dps.p, lcPx);
lcCol = mix(lcCol, vec3(0.92, 0.95, 0.98), lcRi);
lcR = mix(lcR, 0.6, lcRi);
#endif
#ifdef LC_SOAP
{
  // (the film drains: thin at the top, thicker below, stirred into swirls that drift and turn with its clock)
  float t = uLcH.w;
  vec3 q = vLcP * 2.2 + vec3(0.0, -0.04 * t, 0.0);
  q += 0.7 * vec3(vnoise3(q * 0.8 + vec3(0.0, 0.0, 0.02 * t)), vnoise3(q * 0.8 + 9.0), vnoise3(q * 0.8 + 17.0));
  float sw = fbm3f(q, lcPx * 2.2), y = 0.5 - 0.5 * normalize(vLcP).y;
  lcSoapNd = 1.33 * uLcH.z * (smoothstep(0.0, 0.12, y) * (0.3 + 0.7 * y)) * (0.6 + 0.8 * sw) * (0.88 + 0.12 * cos(0.07 * t));
}
#endif
depthWear(dps, lcCol, lcR, lcM);
diffuseColor.rgb = lcCol;
// (wear that dulls the face, dust and scratches, scatters light as frost does)
lcFrost = max(lcFrost, saturate((lcR - roughness) * 1.5) * (1.0 - lcCame));` : ''}`)
      .replace('#include <roughnessmap_fragment>', layer ? '#include <roughnessmap_fragment>\nroughnessFactor = max(lcR, lcFrost * 0.6);' : '#include <roughnessmap_fragment>\nroughnessFactor = max(roughnessFactor, lcFrost * 0.6);')
      .replace('#include <metalnessmap_fragment>', layer ? '#include <metalnessmap_fragment>\nmetalnessFactor = lcM;' : '#include <metalnessmap_fragment>')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${layer ? `
normal = depthNormal(dps, normal);
normal = normalize(normal + mat3(viewMatrix) * mat3(modelMatrix) * lcTilt);` : ''}
{
  mat3 lcToView = mat3(viewMatrix) * mat3(modelMatrix);
  if (uLcB.z > 0.0) {
    vec3 on = normalize(normal * lcToView);
    // (cells over direction and, more weakly, position: a smooth shape is cut into faces, and a flat face shows
    // several, as one sees other faces reflected inside a cut stone)
    vec3 lcF = lcFacet(on + vLcP * 0.35, uLcB.w) - vLcP * 0.35;
    normal = normalize(mix(normal, normalize(lcToView * normalize(lcF)), uLcB.z));
  }
  // (hand-blown waviness; a frosted or tumbled surface is pitted finer)
  float lcWave = uLcC.y + lcFrost * 0.3;
  if (lcWave > 0.0) {
    vec3 q = vLcP * uLcA.x * (1.0 + 5.0 * lcFrost);
    vec3 g = lcToView * (vec3(vnoise3(q), vnoise3(q + 17.3), vnoise3(q + 41.1)) - 0.5);
    normal = normalize(normal + lcWave * 0.7 * (g - normal * dot(normal, g)));
  }
}`)
      .replace('#include <transmission_fragment>', `{
  vec3 lcV = normalize(vViewPosition);
  float lcNV = saturate(dot(normal, lcV)), ior = uLcOpt.x, spread = (ior - 1.0) * 0.15 * uLcOpt.y;
  vec3 wN = (vec4(normal, 0.0) * viewMatrix).xyz, wI = -(vec4(lcV, 0.0) * viewMatrix).xyz;
  float blur = max(roughnessFactor, lcFrost * 0.75);
${cut ? '' : `  vec3 lcSeen = lcEnv(${sheet ? 'wI' : 'lcThrough(wI, wN, ior)'}, blur);${sheet ? `
  // (a frosted sheet: what is behind it seen straight through, each ray spread by the two frosted faces into a cone,
  // so the room behind is a blur of its bright panels; the gallery's dim walls stand for the stage's dark backdrop,
  // so their level is taken out and only the panels show through, as soft light, as a frosted sheet in front of a
  // dark field shows only the lamps behind it (forward scattering by a rough face: Walter et al., "Microfacet Models
  // for Refraction through Rough Surfaces", EGSR 2007, the transmitted lobe widening with roughness))
  lcSeen = lcEnv(wI, 0.3);
  lcSeen *= smoothstep(0.2, 0.9, dot(lcSeen, vec3(0.3, 0.55, 0.15)) / max(envMapIntensity, 1e-3));` : ''}
  if (spread > 0.0) { lcSeen.r = lcEnv(lcThrough(wI, wN, ior - spread), blur).r; lcSeen.b = lcEnv(lcThrough(wI, wN, ior + spread), blur).b; }
`}  vec3 lcD = refract(wI, wN, 1.0 / ior);
  float lcLen = uLcOpt.z * max(-dot(wN, lcD), 0.08);
  vec3 lcAtt = mix(uLcAbs.rgb, uLcTint, lcTip);
  vec3 lcT = exp(log(max(lcAtt, vec3(1e-3))) * lcLen / uLcAbs.w);${cut ? `
  vec3 lcSeen, lcD0 = normalize(lcD * mat3(modelMatrix));
  float lcOn = step(lcCutOut(vLcP), 0.06);
  if (lcOn > 0.5) {
    // (the cut stone: the body's absorption per unit, deeper and paler in bands across the stone (colour zoning),
    // as read where the first run inside crosses them; then the light followed through the faces)
    vec3 sig = -log(max(uLcAbs.rgb, vec3(1e-3))) / uLcAbs.w;
    vec3 zq = vLcP + lcD0 * 0.4;
    float zb = 0.5 + 0.5 * sin(dot(zq, normalize(cross(uLcAx, vec3(1.0, 0.0, 0.0)))) * 11.0 + 2.5 * vnoise3(zq * 2.0));
    sig *= 1.0 + uLcQ.z * (1.4 * smoothstep(0.2, 0.8, zb) - 0.7);
    lcSeen = lcCut(vLcP, lcD0, ior, uLcQ.x, sig, mat3(modelMatrix), lcLen);
    lcT = vec3(1.0);
  } else lcSeen = lcEnv(lcThrough(wI, wN, ior), blur);` : ''}${layer ? `
  lcT *= pow(lcPiece, vec3(1.0 + 0.5 * lcLen));
#ifdef LC_DICHRO
  // (the coat reflects its colour and passes the rest)
  vec3 lcDr = lcDichro(lcNV, lcDk);
  lcT *= 1.0 - lcDr;
  totalSpecular += lcDr * lcEnv(reflect(wI, wN), roughnessFactor);
#endif
#ifdef LC_SOAP
  vec3 lcSr = lcSoap(lcNV);
  lcT *= 1.0 - lcSr;
  totalSpecular += lcSr * lcEnv(reflect(wI, wN), 0.02) * 2.0;
#endif` : ''}
  vec3 lcIn = lcInside(vLcP, normalize(lcD * mat3(modelMatrix)), lcLen, ${cut ? 'vec4(uLcA.xyz, 0.0), vec4(0.0, uLcB.yzw)' : 'uLcA, uLcB'});${cut ? `
  // (a cut stone's feathers and veils are its own small ones, at depth (lcJardin), not the two large crack planes and
  // three veil planes through the middle a rough crystal has; a feather mirrors the room)
  vec3 lcFn;
  vec2 lcJ = lcOn * lcJardin(vLcP, lcD0, lcLen, uLcA.x, uLcA.w, uLcB.x, lcFn);
  lcIn.x += lcJ.x;
  // (silk: a soft sheen of needles, lit as the cloud is, and bright where they catch the light)
  if (uLcQ.y > 0.0) lcIn.xz += lcOn * uLcQ.y * vec2(0.06, 0.35 * lcSilk(vLcP, lcD0, lcLen, uLcAx, max(length(dFdx(vLcP)), length(dFdy(vLcP)))));` : ''}
  float f0 = pow2((ior - 1.0) / (ior + 1.0)), lcF = f0 + (1.0 - f0) * pow4(1.0 - lcNV) * (1.0 - lcNV);
  float lcScatter = saturate(lcIn.x + lcFrost * 0.2 + 1.0 - uLcD.z);${layer ? `
  lcScatter = max(lcScatter, lcCame);
#ifdef LC_FROST
  // (an etched face scatters as much as it passes: milky, lit by the lamps as well as the room behind)
  lcScatter = max(lcScatter, uLcC.x * 0.45);
#endif
  // (fern frost is white ice; a mist of fine drops scatters as a frosted face does)
  lcScatter = max(lcScatter, max(lcRi * 0.92, lcMist * 0.6));` : ''}
  vec3 lcLit = totalDiffuse;
  totalDiffuse = mix(lcSeen * lcT * (1.0 - lcF) * (1.0 - 0.85 * lcIn.y), lcLit, lcScatter) * (1.0 - 0.6 * lcIn.y * lcScatter)
    + lcIn.z * (lcLit + lcEnv(wN, 1.0)) * 1.5 + lcGlow * lcT;${cut ? `
  // (the feather's mirror, the light it sends up crossing the coloured body there and back)
  totalDiffuse += lcJ.y * uLcA.w * lcOutLight(reflect(lcD0, lcFn), mat3(modelMatrix)) * exp(log(max(lcAtt, vec3(1e-3))) * 2.0 * lcLen / uLcAbs.w) * 0.4;
  // (the room mirrored in the crown's faces, as crisp as the faces are: its panels bright, its dim walls black, as in
  // a dark-field photograph; and toned down by half, as a stone is photographed with its lamps kept small and off the
  // table so the table shows the pavilion below it rather than a pale wash of the room's large back panel)
  totalSpecular += lcOn * (0.5 * lcF * lcDark(lcEnv(reflect(wI, wN), roughnessFactor)) - reflectedLight.indirectSpecular);` : ''}${sheet ? `
  {
    // (the edges: the light the sheet takes in on both faces, from the room and the lamps, piped out at its rim)
    vec3 ax = normalize(mat3(modelMatrix) * uLcSheet), on = normalize(wN * mat3(modelMatrix));
    float edge = smoothstep(0.55, 0.9, 1.0 - abs(dot(on, uLcSheet)));
    vec3 dl = vec3(0.0);
#if NUM_DIR_LIGHTS > 0
    for (int i = 0; i < NUM_DIR_LIGHTS; i++) dl += directionalLights[i].color;
#endif
    totalDiffuse += edge * uLcTint * uLcD.x * 2.5 * (lcEnv(ax, 1.0) + lcEnv(-ax, 1.0) + 0.15 * dl);
  }` : ''}${layer ? `
  // (the cracks: the room mirrored in their planes)
  totalDiffuse += lcCk * lcEnv(reflect(wI, (vec4(lcCkN, 0.0) * viewMatrix).xyz), 0.15) * 0.8;` : ''}
}`).text;
    shader.fragmentShader = layer ? layer.fragment(fs) : fs;
  };
  m.customProgramCacheKey = () => `lucent-${st.type}${glows ? 'g' : ''}${sheet ? 's' : ''}${cut ? `-cut${cut.planes.length}` : ''}${layer && ex ? `-${ex.defines.join('')}-${layer.key()}` : ''}`;
}
