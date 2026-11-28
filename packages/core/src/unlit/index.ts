// @natural-textures/core/unlit: a material drawn as one of its own channels instead of its lit colour, by the
// material's own shader: its base colour (albedo) before any light, optionally darkened by the relief's ambient
// occlusion, or the shading normal, the roughness and metalness it settled on, the depth layer's height and occlusion,
// or its glow. The unlit view (`unlit()`: the studio's Unlit, the element's lighting="unlit") is the albedo channel, so
// it shows exactly the colour the maps and the model export write; the studio's maps and model export use the rest.
//
// How: a few lines joined to the very end of the fragment shader (after three's tone mapping and colour space, so
// neither touches them) write the channel as the pixel. The albedo is sRGB-encoded there, as a PNG holds it; every
// other channel is linear data. The height and occlusion are taken where the depth layer worked out the colour (at the
// marched point), black to white spanning the relief (and, blended, the layer's thickness above and below it).
import type * as THREE from 'three';
import { patch } from '../patch';

/** The channels a material can be drawn as (the value of `channel.value`). */
export const CHANNELS = { albedo: 0, normal: 1, roughness: 2, metalness: 3, height: 4, ao: 5, emissive: 6, albedoAo: 7 } as const;

const WEAR = 'void depthWear(Depth d, inout vec3 color, inout float rough, inout float metal) {';

/** Makes a material draw one channel (CHANNELS) chosen by `channel.value`, a uniform that can change between draws
 * without a recompile. `emissiveScale.value` divides the glow before it is written (glow can exceed 1). Wraps the
 * material's own onBeforeCompile; returns the material. */
export function channelMaterial<M extends THREE.Material>(m: M, channel: { value: number }, emissiveScale = { value: 1 }): M {
  const compile = m.onBeforeCompile, key = m.customProgramCacheKey;
  const depth = !!m.userData.depth, blended = !!m.userData.blend;
  m.onBeforeCompile = function (shader, r) {
    compile.call(this, shader, r);
    shader.uniforms.uNtCh = channel;
    shader.uniforms.uNtEm = emissiveScale;
    let f = shader.fragmentShader;
    f = patch(f, ['#include <common>', '#include <common>\nuniform int uNtCh;\nuniform float uNtEm;\nfloat ntH = 0.5, ntAO = 1.0;']);
    if (depth && f.includes(WEAR)) f = patch(f, [WEAR, `${WEAR}\nntH = clamp(0.5 + d.r / (uDepth.x + uDepth.y + ${blended ? '2.0 * uBlA.y' : '0.0'} + 1e-6), 0.0, 1.0); ntAO = d.ao;`]);
    shader.fragmentShader = patch(f, ['#include <dithering_fragment>', `#include <dithering_fragment>
if (uNtCh == 0 || uNtCh == 7) gl_FragColor = vec4(sRGBTransferOETF(vec4(clamp(diffuseColor.rgb * (uNtCh == 7 ? ntAO : 1.0), 0.0, 1.0), 1.0)).rgb, 1.0);
else if (uNtCh == 1) gl_FragColor = vec4(normalize(normal) * 0.5 + 0.5, 1.0);
else if (uNtCh == 2) gl_FragColor = vec4(vec3(clamp(roughnessFactor, 0.0, 1.0)), 1.0);
else if (uNtCh == 3) gl_FragColor = vec4(vec3(clamp(metalnessFactor, 0.0, 1.0)), 1.0);
else if (uNtCh == 4) gl_FragColor = vec4(vec3(ntH), 1.0);
else if (uNtCh == 5) gl_FragColor = vec4(vec3(ntAO), 1.0);
else gl_FragColor = vec4(sRGBTransferOETF(vec4(clamp(totalEmissiveRadiance / uNtEm, 0.0, 1.0), 1.0)).rgb, 1.0);`]);
  };
  m.customProgramCacheKey = function () { return `${key.call(this)}-ch`; };
  m.needsUpdate = true;
  return m;
}

/** The unlit view of a material: its albedo only, no lights or highlights (and, with `ao`, darkened by the relief's
 * baked ambient occlusion), the same colour the maps export writes. Changes the material in place; returns it. */
export function unlit<M extends THREE.Material>(m: M, ao = false): M {
  m.userData.unlit = true;
  return channelMaterial(m, { value: ao ? CHANNELS.albedoAo : CHANNELS.albedo });
}
