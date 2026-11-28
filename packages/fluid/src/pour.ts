// A small jug, tipped, pouring a liquid into the pool's dark dish, where it pools: the particle liquid of solver.ts,
// drawn as a continuous skin (surface.ts), shaded with the liquid's own material from @natural-textures/core/liquid (honey's
// amber by how much of it the light passes through, mercury's mirror, molten metal's glow by its heat, which fades
// as the particles slow and age). The dish is the pool's, so the scene sits in the pool's units: the dish's floor is
// y = -0.3 (1 - r²) inside radius 1.
//
// Pressed (anywhere on the stage) it pours, as long as the press is held; the pointer steers the spout a little.
// In a still stage it shows a scripted pour, a fixed number of steps from the same start, so the picture is the same
// every time; otherwise it starts from that pour too and then waits for a press.
//
// Cost: the solver at 90 steps a second (at most 3 a frame, so a slow frame slows the liquid rather than blowing it
// up), a millisecond or two a step at 1,200 particles; the skin rebuilt once a frame the liquid moved, a few
// milliseconds. Per pixel, the liquid's own shading (see core's liquid/material.ts: honey 2 environment lookups and 4 hash31,
// mercury 1 vnoise3, molten 1 cell3 and 2 vnoise3). No extra render pass.
import * as THREE from 'three';
import { FixedStep, motionOff } from '@natural-textures/core';
import { createLiquid } from '@natural-textures/core/liquid';
import { Fluid } from './solver';
import { Surface } from './surface';

export interface PourOptions {
  /** The preset's behaviour (viscosity and surfaceTension, 0..1, as for the pool). */
  behaviour?: Record<string, unknown>;
  /** The liquid's material (createMaterial of a honey, mercury or molten preset). Its shader is extended here. */
  material: THREE.Material;
  /** The preset's structure type: 'honey', 'mercury' or 'molten' (default honey). */
  liquid?: string;
  /** Steps of the scripted pour run at once (default 450, five seconds). Same count, same picture. */
  settle?: number;
}

export interface Pour {
  /** The dish, with the liquid and the jug in it. */
  readonly object: THREE.Object3D;
  readonly fluid: Fluid;
  step(dt: number): void;
  /** Starts pouring, the spout steered towards where the ray meets the pouring height. */
  press(ray: THREE.Ray): boolean;
  steer(ray: THREE.Ray): void;
  release(): void;
  dispose(): void;
}

const H = 1 / 90, TILT = (105 * Math.PI) / 180, SPOUT = new THREE.Vector3(-0.3, 0.55, 0), JUG = 1.25, LIP = new THREE.Vector3(0.185, 0.37, 0);

export function createPour({ behaviour = {}, material, liquid: type = 'honey', settle = 450 }: PourOptions): Pour {
  const viscosity = Number(behaviour.viscosity ?? 0.3), tension = Number(behaviour.surfaceTension ?? 0.3);
  const fluid = new Fluid({ viscosity: 0.02 + 0.5 * viscosity, cohesion: 0.1 + 0.45 * tension, gravity: 3, seed: 7 });
  const skin = new Surface(0.032, 0.105, 0.35, 150000, type === 'honey');
  const time = (material.userData.liquid?.time ?? { value: 0 }) as { value: number };

  // The dish: the pool's own, with its liquid surface left undrawn.
  const pool = createLiquid({ behaviour, material });
  const object = pool.object;
  (object.geometry as THREE.BufferGeometry).setDrawRange(0, 0);

  // The liquid's skin, sharing the liquid's material, extended: honey takes the light's path through it from the
  // skin (fThick) instead of from the dish's floor below, so a thin thread is pale and the pool deep.
  const geometry = new THREE.BufferGeometry();
  const attr = (a: Float32Array, n: number) => new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage);
  const attrs = [attr(skin.position, 3), attr(skin.normal, 3), attr(skin.heat, 1), attr(skin.thick, 1)];
  geometry.setAttribute('position', attrs[0]).setAttribute('normal', attrs[1]).setAttribute('lqHeat', attrs[2]).setAttribute('fThick', attrs[3]);
  const base = material.onBeforeCompile.bind(material), key = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer);
    if (type !== 'honey') return;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float fThick;\nvarying float vFThick;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFThick = fThick;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFThick;').replace(/float down = [^;]*;/, 'float down = vFThick * 0.5;');
  };
  material.customProgramCacheKey = () => `pour-${key()}`;
  material.needsUpdate = true;
  const skinMesh = new THREE.Mesh(geometry, material);
  skinMesh.frustumCulled = false;
  object.add(skinMesh);

  // The jug: a lathe of one profile (foot, belly, neck, a rolled lip, and back down inside), cream glaze, tipped
  // about z so its lip's lowest point is the spout.
  const profile = [[0, 0], [0.15, 0], [0.19, 0.04], [0.215, 0.14], [0.2, 0.25], [0.168, 0.32], [0.18, 0.36], [0.19, 0.372], [0.178, 0.378], [0.165, 0.35], [0.18, 0.25], [0.19, 0.12], [0.15, 0.03], [0, 0.025]];
  const jugGeo = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 48);
  const jugMat = new THREE.MeshPhysicalMaterial({ color: 0xd8cfbf, roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.25, side: THREE.DoubleSide });
  const jug = new THREE.Mesh(jugGeo, jugMat);
  jug.rotation.z = -TILT;
  jug.scale.setScalar(JUG);
  object.add(jug);

  const spout = SPOUT.clone(), aim = SPOUT.clone(), lip = LIP.clone().multiplyScalar(JUG).applyEuler(jug.rotation);
  // (the flow leaves over the lip: along the jug's axis and out past its rim, then gravity takes it)
  const flow = new THREE.Vector3(1, 0.4, 0).normalize().applyEuler(jug.rotation);
  // (fast enough that gravity stretches the stream to no more than about two and a half times its spacing on the way
  // down, so the blobs of the skin still meet in a thread; a thinner liquid runs faster)
  const speed = 1.1 + 0.25 * (1 - viscosity), radius = 0.06;
  let pouring = false, run = 0;
  const place = () => { jug.position.copy(spout).sub(lip); };
  place();

  const one = (h: number) => {
    spout.lerp(aim, 0.08);
    place();
    if (pouring) {
      run += speed * h;
      while (run >= fluid.spacing) {
        run -= fluid.spacing;
        const v = flow.clone().multiplyScalar(speed), p = spout.clone().addScaledVector(flow, 0.03);
        fluid.emit([p.x, p.y, p.z], [v.x, v.y, v.z], radius);
      }
    }
    fluid.step(h);
    if (!motionOff()) time.value += h;
  };
  const frame = () => {
    skin.build(fluid.pos, fluid.heat, fluid.count);
    const n = skin.vertices;
    for (const [k, a] of attrs.entries()) { a.clearUpdateRanges(); a.addUpdateRange(0, n * (k < 2 ? 3 : 1)); a.needsUpdate = true; }
    geometry.setDrawRange(0, n);
  };

  // The scripted pour: poured the whole time, so the picture holds a stream and the pool it has made.
  pouring = true;
  for (let s = 0; s < settle; s++) one(H);
  pouring = false;
  time.value = 0;
  frame();

  const clock = new FixedStep(H, 3), toLocal = new THREE.Matrix4(), local = new THREE.Ray(), level = new THREE.Plane(), hit = new THREE.Vector3();
  const steer = (ray: THREE.Ray) => {
    object.updateWorldMatrix(true, false);
    local.copy(ray).applyMatrix4(toLocal.copy(object.matrixWorld).invert());
    level.set(new THREE.Vector3(0, 1, 0), -SPOUT.y);
    if (!local.intersectPlane(level, hit)) return;
    // (the spout follows the pointer, but only a little way from where it began)
    hit.sub(SPOUT).setY(0);
    if (hit.length() > 0.25) hit.setLength(0.25);
    aim.copy(SPOUT).add(hit);
  };
  return {
    object, fluid,
    step(dt) { if (clock.advance(dt, one)) frame(); },
    press(ray) { pouring = true; steer(ray); return true; },
    steer,
    release() { pouring = false; },
    dispose() { pool.dispose(); geometry.dispose(); jugGeo.dispose(); jugMat.dispose(); },
  };
}
