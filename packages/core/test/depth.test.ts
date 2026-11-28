import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { shadowed } from '../src/stage';
import { meshSpacing } from '../src/depth/layer';
import { validateDepth, setDepthTier, depthTier, TOOLS } from '../src/depth';
import { depthParams, MACRO_DEPTH, MICRO_DEPTH } from '../src/depth/params';
import { validatePreset } from '../src/preset';
import { DEPTH_PARS, DEPTH_VERTEX, DEPTH_FRAG, DEPTH_BAKE, SOLID_HEIGHT } from '../src/glsl/index';

const preset = { version: 1, id: 'x', name: 'X', family: 'stone', description: 'd', technique: 't', surface: { color: '#808080', roughness: 0.5 }, structure: { type: 'stone' } };

describe('depth and wear blocks', () => {
  it('passes sound blocks, and none at all', () => {
    expect(validateDepth(undefined, undefined)).toEqual([]);
    expect(validateDepth({ amount: 0.6, mode: 'parallax', macro: 0.2, micro: 1 }, { toolMarks: 0.5, tool: 'claw', toolScale: 30, toolAngle: 45, dustColor: '#ffeedd', pitSize: 80 })).toEqual([]);
  });
  it('names what is wrong', () => {
    expect(validateDepth({ amount: 2 }, undefined)[0]).toMatch(/depth.amount/);
    expect(validateDepth({ mode: 'deep' }, undefined)[0]).toMatch(/depth.mode/);
    expect(validateDepth(5, undefined)[0]).toMatch(/depth must be an object/);
    expect(validateDepth(undefined, { chips: -1 })[0]).toMatch(/wear.chips/);
    expect(validateDepth(undefined, { tool: 'saw' })[0]).toMatch(/wear.tool/);
    expect(validateDepth(undefined, { toolAngle: 200, pitSize: 1 })).toHaveLength(2);
    expect(validateDepth(undefined, { stainColor: 'brown' })[0]).toMatch(/stainColor/);
  });
  it('is checked as part of any preset', () => {
    expect(validatePreset({ ...preset, depth: { amount: 0.5 }, wear: { dust: 0.3 } })).toEqual([]);
    expect(validatePreset({ ...preset, wear: { dust: 3 } })[0]).toMatch(/wear.dust/);
  });
  it('fills in defaults and lays out the shader inputs', () => {
    const p = depthParams();
    expect(p.mode).toBe('auto');
    expect(p.relief[0]).toBeCloseTo(0.5 * MACRO_DEPTH);
    expect(p.relief[1]).toBeCloseTo(0.5 * MICRO_DEPTH);
    expect(p.a).toEqual([0, 0, 0, 0]);
    const q = depthParams({ amount: 1, macro: 0.5, micro: 0 }, { tool: 'smear', toolAngle: 0, edgeWear: 0.7, pitting: 0.4, raisedGrain: 0.9 });
    expect(q.relief).toEqual([0.5 * MACRO_DEPTH, 0]);
    expect(q.c[0]).toBe(TOOLS.indexOf('smear'));
    expect(q.c[2]).toBeCloseTo(1);
    expect(q.a[3]).toBe(0.7);
    expect(q.b[2]).toBe(0.4);
    expect(q.e[0]).toBe(0.9);
  });
  it('keeps the quality tier the stage sets', () => {
    setDepthTier('low');
    expect(depthTier()).toBe('low');
    setDepthTier('high');
    expect(depthTier()).toBe('high');
  });
  it('exports the shared shader chunks', () => {
    expect(DEPTH_PARS).toMatch(/float dpRelief\(/);
    expect(DEPTH_PARS).toMatch(/vec2 structureHeight\(vec3 p, float px\);/);
    expect(DEPTH_VERTEX).toMatch(/DEPTH_DISPLACE/);
    expect(DEPTH_FRAG).toMatch(/Depth depthBegin\(/);
    expect(DEPTH_FRAG).toMatch(/float depthShadow\(/);
    expect(SOLID_HEIGHT).toMatch(/vec2 stoneHeight\(/);
    expect(SOLID_HEIGHT).toMatch(/vec2 woodHeight\(/);
    expect(SOLID_HEIGHT).toMatch(/vec2 metalHeight\(/);
    // (the vertex stage cannot take derivatives: the heights must not use them, nor the bake, which runs them)
    expect(SOLID_HEIGHT + DEPTH_PARS + DEPTH_VERTEX + DEPTH_BAKE).not.toMatch(/dFd|fwidth/);
  });
  it('reads the relief from the baked map wherever it is read more than a few times a pixel', () => {
    // (the march, the self-shadow and the displacement read the map; the height is evaluated in full only at the
    // marched point and, on a 3D map, on the cavity's ring, each in one loop so the compiled shader holds one copy)
    expect(DEPTH_BAKE).toMatch(/void main\(\)/);
    expect(DEPTH_BAKE).toMatch(/structureHeight\(p, px\)/);
    expect(DEPTH_VERTEX).toMatch(/dpBakeTap\(/);
    expect(DEPTH_VERTEX).not.toMatch(/structureHeight\(/);
    const march = DEPTH_FRAG.slice(DEPTH_FRAG.indexOf('Depth depthBegin('), DEPTH_FRAG.indexOf('d.r = dpRelief('));
    expect(march).toMatch(/dpReliefB\(/);
    expect(march).not.toMatch(/dpRelief\(/);
    const shadow = DEPTH_FRAG.slice(DEPTH_FRAG.indexOf('float depthShadow('), DEPTH_FRAG.indexOf('float dpSpecOcc('));
    expect(shadow).not.toMatch(/dpRelief\(|structureHeight\(/);
    expect(DEPTH_FRAG.match(/dpRelief\(/g)?.length).toBe(2);
  });
});

describe('the stage shadow and the mesh measure', () => {
  const box = new THREE.BoxGeometry(1, 1, 1, 10, 10, 10);
  it('casts only from opaque, solid surfaces', () => {
    expect(shadowed(new THREE.Mesh(box, new THREE.MeshPhysicalMaterial()))).toBe(true);
    expect(shadowed(new THREE.Mesh(box, new THREE.MeshPhysicalMaterial({ transmission: 1 })))).toBe(false);
    expect(shadowed(new THREE.Mesh(box, new THREE.MeshStandardMaterial({ transparent: true })))).toBe(false);
    expect(shadowed(new THREE.Mesh(box, new THREE.MeshStandardMaterial({ alphaTest: 0.5 })))).toBe(false);
    expect(shadowed(new THREE.Mesh(new THREE.InstancedBufferGeometry(), new THREE.MeshStandardMaterial()))).toBe(false);
  });
  it('measures how far apart the vertices of a mesh are', () => {
    // (a unit cube cut 10 to a side: squares of 0.1, two triangles each)
    expect(meshSpacing(box)).toBeCloseTo(0.1, 3);
    expect(meshSpacing(new THREE.BoxGeometry(1, 1, 1))).toBeCloseTo(1, 3);
  });
});
