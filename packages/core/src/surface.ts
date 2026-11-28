// A flat picture lit as if it had depth: its colours, a normal map baked from it (see @natural-textures/bake), a soft key
// light from above left and a warm candle held at a point over it (the cursor), with a gloss on its saturated
// colours (gilt, wax, glaze). This is the portfolio's picture-lighting technique as a three.js material.
import * as THREE from 'three';
import { CANDLE } from './glsl/noise';

export interface SurfaceOptions {
  map: THREE.Texture;
  /** RGB normal, as written by `texture-bake normal`. Leave out for a flat surface. */
  normalMap?: THREE.Texture;
  /** How glossy the saturated colours are (0 matte, 1 wax or gilt). */
  gloss?: number;
  /** How much of the relief the light picks out (0 none, 1 all). */
  relief?: number;
}

/** A material for a plane. Move its light with `material.uniforms.uLight.value.set(u, v, strength)` (u, v in 0..1). */
export function createSurfaceMaterial({ map, normalMap, gloss = 1, relief = 1 }: SurfaceOptions) {
  const flat = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
  flat.needsUpdate = true;
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uMap: { value: map },
      uNormal: { value: normalMap ?? flat },
      uLight: { value: new THREE.Vector3(0.5, 0.5, 1) },
      uGloss: { value: gloss },
      uRelief: { value: relief },
      uReach: { value: 0.45 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform sampler2D uNormal;
      uniform vec3 uLight; uniform float uGloss; uniform float uRelief; uniform float uReach;
      varying vec2 vUv;
      ${CANDLE}
      void main() {
        vec4 c = texture2D(uMap, vUv);
        if (c.a < 0.004) discard;
        vec3 n = texture2D(uNormal, vUv).xyz * 2.0 - 1.0;
        // (the baked map's green runs down the picture; uv runs up)
        vec3 N = normalize(mix(vec3(0.0, 0.0, 1.0), vec3(n.x, -n.y, n.z), uRelief));
        vec3 K = normalize(vec3(-0.45, 0.8, 0.55));
        vec3 toL = vec3(uLight.xy - vUv, 0.25);
        float fall = uLight.z * candle(toL, uReach);
        vec3 L = normalize(toL);
        float key = max(dot(N, K), 0.0), lit = max(dot(N, L), 0.0) * fall * 0.75;
        vec3 V = vec3(0.0, 0.0, 1.0);
        float spec = pow(max(dot(N, normalize(L + V)), 0.0), 26.0) * fall + pow(max(dot(N, normalize(K + V)), 0.0), 26.0) * 0.3;
        float sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
        float gloss = (0.15 + 0.45 * smoothstep(0.2, 0.55, sat)) * uGloss;
        vec3 col = c.rgb * (0.5 + 0.75 * key) + c.rgb * vec3(1.0, 0.8, 0.55) * lit * 0.95 + vec3(1.0, 0.87, 0.68) * spec * gloss;
        gl_FragColor = vec4(col, c.a);
        #include <colorspace_fragment>
      }`,
  });
}
