// The stage and what stands on it: the chosen material built and put on its specimen (a mesh of the chosen shape,
// a relief panel carved from a picture, the simulated cloth, the pool or the pour of a liquid, a fur coat, the visitor's model,
// or, on the flat shape, the material edge to edge over a flat stage as a background), the
// neighbours either side in the museum view, and the presses that pull, stir, pour and brush. Edits either swap the
// material on the specimen that is there (rebuild('material'), cheap) or build the specimen again
// (rebuild('specimen'), for what a simulation or a geometry depends on); both at most once a frame.
import * as THREE from 'three';
import { createStage, createCloth, drapeOf, createFuzz, createLiquid, createFur, createMaterial, createCover, createMark, hasMark, markParams, rasterKey, joinBlend, unlit, type Mark, type Cover, type Fuzz, type Fur, type Cloth, type Liquid, type Lighting, type MaterialPreset, type Quality, type Stage, type HeightImage, type Finish } from '@natural-textures/core/all';
import type { Pour } from '@natural-textures/fluid';
import { SHAPES, THIN, FACING, TILT, geometry, reliefGeometry, pictureRelief, type Shape } from './specimens';
import { rake } from '@natural-textures/core/shapes';
import { fileOf, order } from './catalog';
import { own, YOURS, yoursMaterial, yoursRelief, pictureMaterial, dressModel } from './yours';
import { prepare, fitSize } from './bake';
import { meshesOf } from './own';
import { flatFits } from './share';

/** The liquids' own two specimens, offered only for a viscous preset. */
export const LIQUID_SHAPES = ['pool', 'pour'] as const;
/** The background: the material edge to edge over a flat stage (createStage's `flat`), for a preset that can be flat
 * (flatFits: a cloth is laid taut; a liquid, a fur and a picture keep their own specimens). */
export const FLAT = 'flat';
export const ALL_SHAPES: readonly string[] = [...SHAPES, ...LIQUID_SHAPES, FLAT];
export type ShapeChoice = Shape | 'yours' | typeof FLAT | (typeof LIQUID_SHAPES)[number];

const pick = <T extends string>(all: readonly T[], v: string | null | undefined, fallback: T) => (all.includes(v as T) ? (v as T) : fallback);
/** A viscous preset is shown as a pool in its dish (or poured), as a picture is on its plane. */
export const viscous = (p: MaterialPreset) => !p.picture && p.behaviour?.type === 'viscous';
export const furry = (p: MaterialPreset) => !p.picture && p.structure?.type === 'fur';
/** A cloth, a pool, a fur and a picture keep their own specimens even when the visitor's model is the chosen shape. */
export const special = (p: MaterialPreset) => furry(p) || !!p.picture || viscous(p) || p.behaviour?.type === 'cloth';
export const preferred = (p: MaterialPreset | undefined) => pick(SHAPES, p?.specimen, 'sphere') as Shape;
/** The mesh shape a preset is drawn on under the chosen shape (a cloth hangs on the drape when the chosen one is not a mesh). */
export const shapeOf = (p: MaterialPreset, shape: ShapeChoice): Shape => (shape !== 'yours' && shape !== 'pool' && shape !== 'pour' && shape !== FLAT ? shape : p.behaviour?.type === 'cloth' ? 'drape' : preferred(p));

export interface SpecimenContext {
  /** The material being shown, as edited. */
  current(): { id: string; preset: MaterialPreset } | null;
  /** A neighbour's preset, as edited if it has been. */
  neighbour(id: string): MaterialPreset;
  shape(): ShapeChoice;
  museum(): boolean;
  /** A neighbour was clicked. */
  pick(which: 'prev' | 'next'): void;
  /** Something could not be built (an edit the engine cannot draw yet): said in the inspector's help strip. */
  trouble(message: string): void;
  /** The finish the stage shows the material in ('as-made': the preset's own). */
  finish(): Finish;
  /** The unlit view: off (lit), on (colour only) or ao (colour darkened by the relief's occlusion). */
  unlit(): Unlit;
}
export type Unlit = 'off' | 'on' | 'ao';

const POOL_TILT = 0.7, POUR_TILT = 0.45;

export function createSpecimens(host: HTMLElement, ctx: SpecimenContext, opts: { still: boolean; solo: boolean; zoom: number; light: Lighting; quality: Quality; poster?: string }) {
  const { still, solo } = opts;
  let light = opts.light, quality = opts.quality, zoomNow = opts.zoom;
  let stage: Stage | null = null;

  // (pictures still on their way: the gate's screenshot waits for them)
  const loading: Promise<unknown>[] = [];
  // Picture maps, loaded once each and kept: an edit that swaps the material reuses them rather than loading again.
  const loader = new THREE.TextureLoader(), textures = new Map<string, THREE.Texture>();
  const texture = (url: string | undefined, colour: boolean) => {
    const key = `${url}|${colour}`;
    let t = textures.get(key);
    if (t) return t;
    t = loader.load(url ?? '', () => stage?.render());
    if (colour) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    textures.set(key, t);
    loading.push(new Promise((done) => {
      const img = new Image();
      img.onload = img.onerror = () => done(null);
      img.src = url ?? '';
    }));
    return t;
  };
  const kept = new Set<THREE.Texture>();
  // Marks (core/mark): each word or SVG set or decoded once and kept (the last few), shared by every material that
  // shows it. Until one is ready its material is drawn without it; then the material is swapped (the gate's
  // screenshot waits for that, as for a picture).
  const marks = new Map<string, Mark | null>(), drawing = new Set<string>();
  function marked(m: THREE.MeshPhysicalMaterial, p: MaterialPreset): THREE.MeshPhysicalMaterial {
    if (!hasMark(p.mark)) return m;
    const key = rasterKey(markParams(p.mark)), mk = marks.get(key);
    if (mk) return mk.apply(m, p.mark);
    if (marks.has(key) || drawing.has(key)) return m;
    drawing.add(key);
    loading.push(createMark(p.mark).catch((err) => { ctx.trouble(`The mark cannot be drawn: ${(err as Error).message}`); return null; }).then((made) => {
      drawing.delete(key);
      marks.delete(key); marks.set(key, made);
      if (marks.size > 8) { const [k, old] = marks.entries().next().value!; marks.delete(k); old?.dispose(); }
      swap(); sides();
    }));
    return m;
  }
  // A preset's own material: createMaterial's in the stage's finish (the preset's own when 'as made'), with its blend's
  // layer grown over it (core/blend) and its mark joined. Not unlit: the stage's build() does that, the exports want it lit.
  const made = (p: MaterialPreset, finish: Finish = ctx.finish()) => {
    const m = createMaterial(p, finish === 'as-made' ? {} : { finish }); joinBlend(m, p.blend); return marked(m, p);
  };
  // (the unlit view: the material's colour only, by its own shader: core/unlit)
  const look = <M extends THREE.Material>(m: M): M => (ctx.unlit() === 'off' ? m : unlit(m, ctx.unlit() === 'ao'));
  // A preset as a material: a picture's colours on the panel carved from it if it has one, else the physical one;
  // null if it cannot be built.
  function build(id: string, p: MaterialPreset): THREE.Material | null {
    try {
      if (id === YOURS && own.mine) return look(yoursMaterial());
      if (!p.picture) return look(made(p));
      const map = texture(fileOf(p, p.picture.map), true);
      kept.add(map);
      return look(pictureMaterial(map, p.picture.gloss ?? 0.2, p.picture.aspect ?? 1));
    } catch (err) {
      ctx.trouble(`This cannot be drawn yet: ${(err as Error).message}`);
      return null;
    }
  }
  const dispose = (m: THREE.Material | null) => {
    if (m instanceof THREE.ShaderMaterial) for (const u of Object.values(m.uniforms)) if (u.value instanceof THREE.Texture && !kept.has(u.value)) u.value.dispose();
    const map = (m as THREE.MeshPhysicalMaterial | null)?.map;
    if (map && !kept.has(map)) map.dispose();
    m?.dispose();
  };
  // A picture preset is carved as a relief panel from its picture's height, baked in the page from its shading as
  // Your picture's is (bake.ts), once per picture; until that is ready it stands as a flat slab of the same shape.
  const heights = new Map<string, HeightImage>(), baking = new Map<string, Promise<void>>();
  const bakeHeight = (p: MaterialPreset) => {
    let job = baking.get(p.id);
    if (!job) {
      job = (async () => {
        const img = new Image();
        img.src = fileOf(p, p.picture!.map) ?? '';
        await img.decode();
        const { w, h } = fitSize(img.naturalWidth, img.naturalHeight, 512), canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        const g = canvas.getContext('2d', { willReadFrequently: true })!;
        g.drawImage(img, 0, 0, w, h);
        const prep = prepare(g.getImageData(0, 0, w, h).data, w, h);
        heights.set(p.id, { width: w, height: h, data: prep.height });
      })().catch(() => undefined);
      baking.set(p.id, job);
    }
    return job;
  };
  const pictureShape = (m: THREE.Mesh, p: MaterialPreset): THREE.BufferGeometry => {
    const low = !!stage?.low, aspect = p.picture?.aspect ?? 1;
    m.userData.picture = p.id;
    if (p.id === YOURS && own.mine) {
      const y = own.mine;
      return pictureRelief(`yours${y.stamp}`, { width: y.prep.w, height: y.prep.h, data: y.prep.height }, yoursRelief(y), low);
    }
    const found = heights.get(p.id);
    if (found) return pictureRelief(p.id, found, { depth: 0.6 * (p.picture?.relief ?? 1) }, low);
    loading.push(bakeHeight(p).then(() => {
      if (m.userData.picture !== p.id || !heights.has(p.id)) return;
      m.geometry = pictureShape(m, p);
      stage?.render();
    }));
    const w = Math.max(1, Math.round(8 * aspect));
    return pictureRelief(`flat${aspect}`, { width: w, height: 8, data: new Float32Array(w * 8) }, { depth: 0 }, low);
  };
  // (a relief is built from the preset's own relief block, more coarsely on the low tier)
  const aim = (m: THREE.Mesh, p: MaterialPreset) => {
    const s = shapeOf(p, ctx.shape());
    if (!p.picture) m.userData.picture = null;
    m.geometry = p.picture ? pictureShape(m, p) : s === 'relief' ? reliefGeometry(p.relief, !!stage?.low) : geometry(s);
  };

  // (a relief panel is lit with the key raking across its face: core/shapes' rake)
  const raking = (on: boolean) => { if (stage) rake(stage, light, on); };
  const raked = (p: MaterialPreset) => !flatStage && !p.picture && ctx.shape() !== 'yours' && shapeOf(p, ctx.shape()) === 'relief';

  const mesh = new THREE.Mesh();
  let material: THREE.Material | null = null;
  const sideMeshes = [new THREE.Mesh(), new THREE.Mesh()];
  const sideMaterials: (THREE.Material | null)[] = [null, null];
  const sideLiquids: (Liquid | null)[] = [null, null];
  const sideFurs: (Fur | null)[] = [null, null];


  // A cloth preset on the drape hangs as a simulated cloth that can be taken hold of. In a still stage (the gate,
  // posters) it is only settled, a fixed number of steps with no breeze, and never stepped again.
  let cloth: Cloth | null = null, stopCloth: (() => void) | null = null;
  function hang(p: MaterialPreset) {
    stopCloth?.(); stopCloth = null;
    cloth?.dispose(); cloth = null;
    if (p.picture || p.behaviour?.type !== 'cloth' || shapeOf(p, ctx.shape()) !== 'drape' || !stage) return;
    // (how softly it hangs is the preset's sag: stiff canvas in broad folds, silk in many liquid ones)
    const c = (cloth = createCloth({ selfCollision: !stage.low, ...drapeOf((p.structure as { sag?: number } | undefined)?.sag) }));
    mesh.geometry = c.geometry;
    if (!still) stopCloth = stage.onFrame((dt) => c.step(dt));
  }

  // A viscous preset is a pool in its dish, seen from about 40° above: the pointer moving over it stirs it, a press
  // dents it. On the `pour` shape it is poured instead (@natural-textures/fluid, loaded only then): a jug tipped over the same
  // dish, pouring while the stage is pressed. In a still stage neither is stepped, so the picture is the same each time.
  let liquid: Liquid | null = null, stopLiquid: (() => void) | null = null, hoverRay: THREE.Ray | null = null, grabbing = false;
  // (the pool steps the clock of the material it was made with; a material swapped in later is kept on that clock)
  let poolClock: { value: number } | null = null, stopClock: (() => void) | null = null;
  let poured: Pour | null = null, pourToken = 0;
  function pour(p: MaterialPreset, m: THREE.Material): { object: THREE.Object3D } | null {
    stopLiquid?.(); stopLiquid = null;
    stopClock?.(); stopClock = null;
    liquid?.dispose(); liquid = null; poolClock = null;
    poured?.dispose(); poured = null;
    const token = ++pourToken;
    if (!viscous(p) || !stage) return null;
    if (ctx.shape() === 'pour') {
      const s = stage;
      loading.push(import('@natural-textures/fluid').then(({ createPour }) => {
        if (token !== pourToken || s !== stage) return;
        const f = (poured = createPour({ behaviour: p.behaviour, material: m, liquid: String(p.structure?.type ?? 'honey') }));
        if (!still) stopLiquid = s.onFrame((dt) => f.step(dt));
        s.setSpecimen(f.object, { tilt: POUR_TILT });
        s.render();
      }));
      return { object: new THREE.Group() };
    }
    const l = (liquid = createLiquid({ behaviour: p.behaviour, material: m }));
    poolClock = (m.userData.liquid?.time as { value: number } | undefined) ?? null;
    if (!still) stopLiquid = stage.onFrame((dt) => { if (!grabbing) l.hover(hoverRay); l.step(dt); });
    return l;
  }

  // A fur preset grows its coat on its shape (twelve shells in the low quality tier, twenty-four otherwise). The
  // pointer dragged across it brushes it. In a still stage it shows its own scripted stroke and is never stepped.
  const grow = (p: MaterialPreset, m: THREE.Mesh, layers: number) => createFur(m, {
    structure: p.structure as object, color: p.surface.color, roughness: p.surface.roughness, layers, poles: shapeOf(p, ctx.shape()) === 'sphere' ? 3 : 0,
  });
  let fur: Fur | null = null, stopFur: (() => void) | null = null;
  function coat(p: MaterialPreset) {
    stopFur?.(); stopFur = null;
    fur?.dispose(); fur = null;
    if (!furry(p) || !stage) return null;
    const f = (fur = grow(p, mesh, stage.low ? 12 : 24));
    if (!still) stopFur = stage.onFrame((dt) => f.step(dt));
    return f;
  }

  // A cloth with stray fibres wears a halo of them (fabric/fuzz.ts), made afresh with each material; not on the low tier.
  let halo: Fuzz | null = null;

  // The flat stage and its cover (made again when the flat shape is chosen or left: a stage is flat from when it is made).
  let flatStage = false, cover: Cover | null = null;
  const fibres = () => {
    halo?.dispose(); halo = null;
    // (and not in the unlit view, which shows the cloth's colour only)
    if (stage && !stage.low && mesh.material === material && ctx.unlit() === 'off') halo = createFuzz(mesh);
  };

  /** Builds the chosen material's specimen afresh (and the neighbours, in the museum view). */
  function show() {
    const cur = ctx.current();
    if (!cur || !stage) return;
    const { preset } = cur, shape = ctx.shape();
    const flat = shape === FLAT && flatFits(preset);
    if (flat !== flatStage) { clear(); stage.dispose(); flatStage = flat; make(); if (!stage) return; }
    if (flat) {
      const next = build(cur.id, preset);
      if (!next) return;
      dispose(material);
      mesh.material = material = next;
      cover?.dispose();
      // (a material for each tile, see core/flat; `material` stands for them where one is asked for)
      cover = createCover(() => look(made(preset)));
      stage.setIdleTurn(false);
      stage.setLighting(light);
      stage.setSpecimen(cover.object);
      stage.render();
      return;
    }
    const useModel = shape === 'yours' && !!own.model && !special(preset);
    const next = build(cur.id, preset);
    if (!next) return;
    dispose(material);
    material = next;
    // (a cloth is seen from both sides, and so is a picture, which can be turned right round)
    material.side = useModel || (!preset.picture && THIN.includes(shapeOf(preset, shape))) ? THREE.DoubleSide : THREE.FrontSide;
    aim(mesh, preset);
    hang(preset);
    mesh.material = material;
    fibres();
    dressModel(material, useModel && (material as THREE.MeshPhysicalMaterial).anisotropy > 0);
    const pool = pour(preset, material), coated = coat(preset);
    // (a picture and a relief panel face the visitor, as on a wall; a drag still turns them)
    stage.setIdleTurn(!preset.picture && !pool && (useModel || !FACING.includes(shapeOf(preset, shape))));
    stage.setLighting(light);
    stage.setSpecimen(pool ? pool.object : coated ? coated.object : useModel ? own.model : mesh, { tilt: pool ? POOL_TILT : useModel ? 0 : TILT[shapeOf(preset, shape)] ?? 0 });
    raking(raked(preset) || !!preset.picture);
    sides(useModel);
    stage.render();
  }

  // The neighbours: the previous and next materials in list order (wrapping), on the same shape, only in the museum view.
  function sides(useModel = ctx.shape() === 'yours' && !!own.model) {
    if (!stage || flatStage) return;
    const cur = ctx.current(), all = order(), at = all.findIndex((e) => e.preset.id === cur?.id);
    const around = ctx.museum() && !solo && all.length >= 3 && at >= 0 && !useModel ? [all[(at - 1 + all.length) % all.length], all[(at + 1) % all.length]] : [];
    sideMeshes.forEach((m, i) => {
      dispose(sideMaterials[i]);
      sideMaterials[i] = null;
      sideLiquids[i]?.dispose(); sideLiquids[i] = null;
      sideFurs[i]?.dispose(); sideFurs[i] = null;
      if (!around[i]) return;
      const p = ctx.neighbour(around[i].preset.id), mat = build(p.id, p);
      if (!mat) return;
      mat.side = !p.picture && THIN.includes(shapeOf(p, ctx.shape())) ? THREE.DoubleSide : THREE.FrontSide;
      aim(m, p);
      m.material = sideMaterials[i] = mat;
      if (furry(p)) sideFurs[i] = grow(p, m, 10);
      if (viscous(p)) sideLiquids[i] = createLiquid({ behaviour: p.behaviour, material: mat });
    });
    const side = (i: number) => sideLiquids[i]?.object ?? sideFurs[i]?.object ?? sideMeshes[i];
    stage.setNeighbours(around[0] && sideMaterials[0] ? side(0) : null, around[1] && sideMaterials[1] ? side(1) : null);
    stage.render();
  }

  /** A new material on the specimen that is there: the mesh, the model, or the pool's surface. */
  function swap() {
    const cur = ctx.current();
    if (!cur || !stage || !material) return;
    const next = build(cur.id, cur.preset);
    if (!next) return;
    next.side = material.side;
    const old = material;
    if (mesh.material === old) mesh.material = next;
    if (cover) cover.setMaterial(() => look(made(cur.preset)));
    if (own.model) for (const m of meshesOf(own.model)) if (m.material === old) m.material = next;
    if (liquid && liquid.object.material === old) {
      liquid.object.material = next;
      const clock = next.userData.liquid?.time as { value: number } | undefined, src = poolClock;
      stopClock?.(); stopClock = null;
      if (clock && src && !still) stopClock = stage.onFrame(() => { clock.value = src.value; });
    }
    material = next;
    fibres();
    dispose(old);
    stage.render();
  }

  // Rebuilds at most once a frame, the bigger one winning; a pour (which settles a few hundred steps) waits until the
  // edits pause.
  let queued: 'material' | 'specimen' | null = null, frame = 0, pourTimer = 0;
  function rebuild(level: 'material' | 'specimen') {
    const cur = ctx.current();
    const slow = level === 'specimen' && !!cur && viscous(cur.preset) && ctx.shape() === 'pour';
    if (slow) { clearTimeout(pourTimer); pourTimer = window.setTimeout(() => { pourTimer = 0; show(); }, 220); return; }
    if (queued !== 'specimen') queued = level;
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const l = queued; queued = null;
      if (l === 'specimen') show(); else if (l === 'material') swap();
    });
  }

  // Presses: a press on the fur brushes it; on the pour, steers it; on a pool, dents it; on the cloth, takes hold;
  // anywhere else the drag turns the specimen. Over a pool, the pointer's ray is kept for the pool to stir along.
  function wire(s: Stage) {
    const canvas = s.renderer.domElement, at = new THREE.Raycaster(), ndc = new THREE.Vector2();
    canvas.addEventListener('pointermove', (ev) => {
      const r = canvas.getBoundingClientRect();
      at.setFromCamera(ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, 1 - ((ev.clientY - r.top) / r.height) * 2), s.camera);
      hoverRay = at.ray.clone();
    });
    canvas.addEventListener('pointerleave', () => { hoverRay = null; });
    s.onPress((r) => {
      const f = fur;
      if (f?.press(r)) return { move: (x) => f.drag(x), release: () => f.release() };
      const q = poured;
      if (q?.press(r)) return { move: (x) => q.steer(x), release: () => q.release() };
      const l = liquid;
      if (l?.press(r)) {
        grabbing = true;
        return { move: (x) => l.hover(x), release: () => { grabbing = false; l.release(); } };
      }
      const c = cloth;
      if (!c || !c.grab(r, mesh)) return null;
      return { move: (x) => c.drag(x), release: () => c.release() };
    });
    s.onPick((which) => ctx.pick(which));
  }

  // The zoom slider brings the camera closer by narrowing its view (the stage's own ?zoom moves it in instead).
  const applyZoom = () => { if (!stage) return; stage.camera.zoom = zoomNow / opts.zoom; stage.camera.updateProjectionMatrix(); stage.render(); };

  // (what stands on the stage now, as given to setSpecimen: the export's loop turns the pivot it hangs in)
  let shown: THREE.Object3D | null = null;
  function make() {
    stage = createStage(host, { lighting: light, still, zoom: opts.zoom, poster: opts.poster, quality, flat: flatStage });
    if (stage) {
      const put = stage.setSpecimen;
      stage.setSpecimen = (o, v) => { shown = o; put(o, v); };
      wire(stage); applyZoom();
    }
  }
  make();

  /** Frees everything that stands on the stage (before the stage itself goes). */
  function clear() {
    hang({ surface: {} } as MaterialPreset);
    stopLiquid?.(); stopLiquid = null; stopClock?.(); stopClock = null;
    liquid?.dispose(); liquid = null; poured?.dispose(); poured = null; pourToken++;
    stopFur?.(); stopFur = null; fur?.dispose(); fur = null;
    halo?.dispose(); halo = null;
    cover?.dispose(); cover = null;
    own.model?.removeFromParent();
    for (let i = 0; i < 2; i++) { dispose(sideMaterials[i]); sideMaterials[i] = null; sideLiquids[i]?.dispose(); sideLiquids[i] = null; sideFurs[i]?.dispose(); sideFurs[i] = null; }
    dispose(material); material = null;
  }

  return {
    get stage() { return stage; },
    get material() { return material; },
    /** The object on the stage now (null when none). */
    get shown() { return shown; },
    /** A preset as its own material, as the stage builds it (in the stage's finish unless one is given, its blend grown
     * over it, its mark joined once drawn), always lit: for the exports. */
    made,
    loading,
    show, sides, swap, rebuild,
    render: () => stage?.render(),
    setLighting(l: Lighting) { light = l; const cur = ctx.current(); raking(!!cur && (raked(cur.preset) || !!cur.preset.picture)); stage?.render(); },
    get zoom() { return zoomNow; },
    setZoom(z: number) { zoomNow = z; applyZoom(); },
    get quality() { return quality; },
    get low() { return !!stage?.low; },
    /** The stage made again in another quality tier (the tier is fixed when a stage is made). */
    setQuality(q: Quality) {
      if (q === quality) return;
      quality = q;
      clear();
      stage?.dispose();
      for (const t of textures.values()) t.dispose();
      textures.clear(); kept.clear();
      make();
      show();
    },
    /** The meshes a model export writes (each geometry in its own space, as it is shaded, and where it stands in the
     * model), or why there are none: a liquid's pool or pour and a fur coat are simulations or instanced shells, not
     * meshes with a surface to map; the flat background has no shape; a picture's maps are its own files. A cloth on
     * the drape is written at rest (hung and settled afresh, as a still stage shows it), not as the pointer left it. */
    exportMeshes(): { meshes: { name: string; geometry: THREE.BufferGeometry; matrix: THREE.Matrix4 }[]; why?: string; doubleSided?: boolean } {
      const cur = ctx.current(), none = (why: string) => ({ meshes: [], why });
      if (!cur) return none('Nothing is on the stage.');
      const p = cur.preset, shape = ctx.shape();
      if (flatStage) return none('The flat background is a surface with no shape: choose a shape (sphere, slab, knot…) to export a model.');
      if (viscous(p)) return none('A liquid is a simulation in its dish, not a model: export its maps instead (Maps for 3D tools).');
      if (furry(p)) return none('Fur is a coat of thousands of shells drawn from one instanced mesh, not a surface a map can hold: export its maps instead.');
      if (p.picture || cur.id === YOURS) return none('A picture material is its picture on a carved panel: its maps are its own files (Download maps).');
      if (shape === 'yours' && own.model && !special(p)) {
        own.model.updateMatrixWorld(true);
        const inv = own.model.matrixWorld.clone().invert();
        return { meshes: meshesOf(own.model).map((m, i) => ({ name: m.name || `mesh-${i + 1}`, geometry: m.geometry, matrix: inv.clone().multiply(m.matrixWorld) })), doubleSided: true };
      }
      const s = shapeOf(p, shape);
      // (a hanging cloth at rest: a fresh one, settled as it is when first hung, whatever the pointer has done since)
      if (p.behaviour?.type === 'cloth' && s === 'drape') {
        const c = createCloth({ selfCollision: true, ...drapeOf((p.structure as { sag?: number } | undefined)?.sag) }), g = c.geometry.clone();
        c.dispose();
        return { meshes: [{ name: `${p.id}-drape`, geometry: g, matrix: new THREE.Matrix4() }], doubleSided: true };
      }
      return { meshes: [{ name: `${p.id}-${s}`, geometry: mesh.geometry, matrix: new THREE.Matrix4() }], doubleSided: THIN.includes(s) };
    },
    /** The stage drawn now and read back as a PNG data URL (in the same task, so the picture is not yet cleared). */
    screenshot(): string {
      if (!stage) return '';
      stage.render();
      return stage.renderer.domElement.toDataURL('image/png');
    },
  };
}
export type Specimens = ReturnType<typeof createSpecimens>;
