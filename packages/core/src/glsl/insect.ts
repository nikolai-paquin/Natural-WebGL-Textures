// What insects and spiders build and wear: a hornet's paper nest, a spider's orb web, a dragonfly's wing, a silk
// cocoon and a moth's wing. Worked out in the object's own coordinates, in the plane q = (x + 0.7 z, y - 0.45 z)
// turned to the direction (the nest, the cocoon), or in the mesh's UVs (the web on the swatch, the dragonfly's wing on
// the long wing shape, the moth's on the broad one); LIVING, CRACK, NOISE3 and the depth layer's DEPTH_PARS first; their relief drawn by the shared depth layer.
// Uniforms (living/material.ts, packed by insect/params.ts): uLvA (features per unit, variation, -, -), uLvB (the
// kind's four fields), uLvC (roughness, translucency, -, -), uLvD (direction as cos, sin; -, -); colours uLvK0 (the
// body) to uLvK3. The web and the dragonfly's wing cut their own holes (lvCut); the dragonfly's membrane is see-through
// (lvAlpha).
// One define names the kind: IK_NEST, IK_WEB, IK_DRAGONFLY, IK_COCOON, IK_MOTH.
//
// Where the looks come from:
//  - Hornet's nest (as Vespa crabro's or Dolichovespula's envelope): the workers chew weathered wood into pulp and lay
//    it in overlapping scalloped shells, each shell built up in narrow arcs, one load of pulp at a time, so each arc is
//    the colour of the wood it came from: grey, buff, brown; the arcs follow the shell's free edge; fibres show in the
//    paper; here and there the envelope is torn to the dark cells within (Hansell, "Animal Architecture", Oxford
//    2005, ch. 2 and 6, on paper nests).
//  - Orb web (as an Araneus's): frame threads, radii from a hub at uneven angles, a free zone round the hub, and the
//    capture spiral laid sector by sector from the outside in, so its spacing differs between neighbouring sectors and
//    it turns back on itself in places; the glue on the capture thread beads up into droplets at even spacing
//    (Foelix, "Biology of Spiders", 3rd ed., Oxford 2011, ch. 5; the beading is the Rayleigh-Plateau instability of a
//    liquid film on a fibre: Rayleigh, "On the instability of jets", Proc. London Math. Soc. 10, 1878). Dew on it;
//    some sectors torn. Everything else is cut away.
//  - Dragonfly wing: a thin membrane held by a net of veins: the thick costa along the leading edge with the nodus
//    half way, long veins from the base to the tip, the leading field divided by cross-veins into small four-sided
//    cells, the trailing field into five- and six-sided ones that grow smaller toward the margin; the pterostigma, a
//    dark thickened cell near the tip; the wing pleated along its long veins (Wootton, "Functional morphology of insect
//    wings", Annu. Rev. Entomol. 37, 1992). The membrane is clear, faintly smoky, with interference colours where it
//    is thinnest (Shevtsova et al., "Stable structural color patterns displayed on transparent insect wings", PNAS 108,
//    2011): here a thin film whose colour shifts with the angle (Born & Wolf, "Principles of Optics", ch. 7).
//  - Silk cocoon (as Bombyx mori's): the larva lays its silk in figure-of-eight loops, layer over layer, gluing them
//    with sericin into a non-woven wall; loose floss on the outside, the loops' curves showing, some stained (Chen,
//    Porter & Vollrath, "Structure and physical properties of silkworm cocoons", J. R. Soc. Interface 9, 2012). The
//    silk's sheen is three's sheen lobe.
//  - Moth wing: scales in rows like roof tiles over a thin membrane, each scale its own shade (a salt-and-pepper
//    speckle); veins fanning from the base; the ground plan's wavy cross-lines, a discal spot and the dark fringe at the
//    margin between the veins (Nijhout, "The Development and Evolution of Butterfly Wing Patterns", Smithsonian 1991,
//    whose ground plan moths share); scales rubbed off in places, leaving the grey membrane with its rows of sockets.
// Written for this project from the sources cited; no third-party shader code.

import { LIVING } from './living';
import { CRACK } from './crack';

/** Lv lvAt(p, px): the kind's shapes, kept for the colour; lvHeight; lvCut for the web and the dragonfly's wing. */
export const INSECT_HEIGHT = /* glsl */ `${LIVING}${CRACK}
float lvAlpha = 1.0;
float ikLine(float d, float w, float f) { return (1.0 - smoothstep(w, w + f + 1e-5, abs(d))) * min(1.0, w / max(f * 0.5, 1e-5)); }
#if defined(IK_DRAGONFLY) || defined(IK_MOTH)
// (the wing's outline as shapes/index.ts makes it, the dragonfly's on the long wing, the moth's on the broad one: its
// length, its leading edge and its width along it; from the UVs, the wing's plane in world units, the place along it
// (t, 0 at the base), across it (s, -1 at the leading edge to 1 at the trailing) and its half width there)
#if defined(IK_DRAGONFLY)
const float ikL = 2.4;
float ikLead(float t) { return 0.02 * sin(3.1416 * t); }
float ikWd(float t) { return 0.44 * pow(sin(3.1416 * min(1.0, pow(t, 0.55))), 0.75) + 0.05 * (1.0 - t); }
#else
const float ikL = 2.0;
float ikLead(float t) { return 0.05 * sin(3.1416 * t); }
float ikWd(float t) { return 1.1 * pow(sin(1.5708 * min(1.0, t / 0.74)), 0.8) * pow(cos(1.5708 * max(0.0, (t - 0.74) / 0.26)), 0.55) + 0.06 * (1.0 - t); }
#endif
vec3 ikWing(vec2 uv) { float t = clamp(uv.x / ikL, 0.0, 1.0), w = max(0.5 * ikWd(t), 1e-3); return vec3(t, (ikLead(t) - w - uv.y) / w, w); }
#endif
Lv lvAt(vec3 p, float px) {
  if (vec4(p, px) == lvKey) return lvLast;
  lvKey = vec4(p, px);
  Lv c = lvNew();
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
#if defined(IK_NEST)
  // (scalloped shells in rows that do not line up, each upper one's free edge lying over the one below, so what
  // shows of a shell is what the arcs above leave; within each shell, arcs of pulp following its free edge; e.x the
  // place across the shell, 0 at its middle to 1 at its free edge)
  vec2 pl = lvTurn(lvPlane(p));
  vec2 q = pl * k;
  q += 0.35 * vec2(vnoise3(vec3(q * 0.4, 1.0)), vnoise3(vec3(q * 0.4, 4.0))) - 0.175;
  float yy = -q.y, best = 1e9, t = 1.0, ang = 0.0, id = 0.0;
  for (int j = -1; j <= 1; j++) {
    float row = floor(yy) + float(j);
    float sh = hash31(vec3(row, 3.0, 1.0)) * 1.7;
    for (int i = 0; i < 3; i++) {
      float col = floor((q.x - sh) / 1.7) + float(i) - 1.0;
      float h = hash31(vec3(col, row, 7.0));
      vec2 ce = vec2(sh + (col + 0.5) * 1.7 + 0.5 * (fract(h * 13.1) - 0.5), row + 0.55 * (fract(h * 7.7) - 0.5));
      vec2 o = vec2(q.x - ce.x, yy - ce.y);
      float R = 1.0 + 0.45 * fract(h * 3.3) * (0.5 + var);
      float d = length(o * vec2(0.6 + 0.15 * fract(h * 5.9), 1.0)) / R;
      // (the shell's free edge ragged with the loads of pulp)
      d += 0.04 * (vnoise3(vec3(atan(o.x, o.y) * 4.0, h * 20.0, 2.0)) - 0.5);
      float key = row + 0.3 * fract(h * 2.1);
      if (d < 1.0 && key < best) { best = key; t = d; ang = atan(o.x, o.y); id = h; }
    }
  }
  float nb = 7.0 + 5.0 * fract(id * 5.3);
  float bt = t * nb + 0.35 * vnoise3(vec3(ang * 3.0, t * 4.0, id * 9.0));
  float arc = floor(bt);
  float ridge = 1.0 - smoothstep(0.0, 0.18 + qpx * nb, abs(fract(bt) - 0.5) - 0.32);
  float fib = mix(0.5, vnoise3(vec3(ang * 40.0, t * 90.0, id * 3.0)), 1.0 - smoothstep(0.2, 0.6, qpx * 40.0));
  // (torn places, where the cells inside show dark)
  float hole = uLvB.w * smoothstep(0.7, 0.76, vnoise3(vec3(q * 0.45, 9.0)) + 0.25 * uLvB.w - 0.05);
  float edge = smoothstep(0.9, 1.0, t);
  c.a = t; c.b = arc; c.c = hole; c.id = id; c.e = vec3(fib, ridge, ang);
  c.h = vec2(mix(0.3 + uLvB.y * 0.45 * pow(t, 0.7) * (1.0 - 0.35 * edge) + 0.06 * (dpLumps(p * 1.5, px * 1.5) - 0.5), 0.05, hole),
             0.5 + 0.12 * ridge + 0.35 * uLvB.z * (fib - 0.5) * (1.0 - hole));
#elif defined(IK_WEB)
  // (on the swatch's UVs, in its own units: the hub a little off the middle; radii at uneven angles, the capture
  // spiral laid sector by sector, each segment at its own phase; glue droplets along it; frame threads; e.x the cut)
  vec2 uv = p.xy - vec2(0.74, 1.0);
  float fw = max(px, 1e-4);
  float r = length(uv), a = atan(uv.y, uv.x) + 3.1416;
  float N = floor(20.0 + 16.0 * uLvB.x);
  float sec = floor(a / 6.2832 * N);
  // (the nearest radius: each its own jittered angle, so sectors differ in width)
  float dr = 9.0, sa = 0.0;
  for (int i = -1; i <= 1; i++) {
    float si = sec + float(i);
    float th = (si + 0.5 + 0.7 * (hash31(vec3(mod(si, N), 2.0, 5.0)) - 0.5)) * 6.2832 / N;
    float d = r * abs(sin(a - th));
    if (d < dr && cos(a - th) > 0.0) { dr = d; sa = th; }
  }
  float hs = hash31(vec3(mod(sec, N), 1.0, 9.0));
  float Rout = 0.62 + 0.12 * hs + 0.05 * vnoise3(vec3(a * 2.0, 1.0, 1.0));
  float radius = ikLine(dr, 0.0028, fw) * step(r, Rout + 0.06);
  // (the spiral: the gap grows a little outward; each sector's segment its own phase, so neighbours step)
  float gap = (0.028 + 0.02 * (1.0 - uLvB.y)) * (0.8 + 0.4 * r);
  float u = r / gap - a / 6.2832 + 0.35 * hs + 0.15 * vnoise3(vec3(r * 30.0, sec, 3.0));
  float lane = floor(u + 0.5);
  float ds = abs(u - lane) * gap;
  float onSp = step(0.13, r) * step(r, Rout) * step(hash31(vec3(lane, sec, 4.0)), 1.0 - 0.35 * uLvB.w);
  // (glue beads at an even spacing along the thread, each its own size: Rayleigh-Plateau)
  float al = r * a;
  float bd = abs(fract(al / 0.012 + hash31(vec3(lane, sec, 6.0))) - 0.5) * 0.012;
  float bead = onSp * (1.0 - smoothstep(0.0032, 0.0048 + fw * 0.5, length(vec2(bd, ds))));
  float spiral = onSp * ikLine(ds, 0.0022, fw);
  // (dew: larger drops at a few places on the threads)
  vec2 o;
  vec4 Dw = lvCell2(uv * 55.0, o);
  float dew = uLvB.z * step(fract(Dw.z * 7.0), 0.5 * uLvB.z) * (1.0 - smoothstep(0.006, 0.008 + fw, length(o) / 55.0)) * step(0.5, max(spiral, radius) + bead);
  // (the hub: a tangle of short threads; the frame: a few long straight lines round the web)
  vec4 Hb = lvCell2(uv * 70.0 + 3.0, o);
  float hub = (1.0 - smoothstep(0.07, 0.11, r)) * ikLine((Hb.y - Hb.x) / 70.0, 0.002, fw);
  float frame = 0.0;
  for (int i = 0; i < 5; i++) {
    float th = (float(i) + 0.3 * hash31(vec3(float(i), 8.0, 1.0))) * 1.2566;
    vec2 n = vec2(cos(th), sin(th));
    frame = max(frame, ikLine(dot(uv, n) - (0.66 + 0.06 * hash31(vec3(float(i), 9.0, 1.0))), 0.0032, fw));
  }
  // (torn places: everything gone but the frame)
  float torn = smoothstep(0.62, 0.68, vnoise3(vec3(uv * 3.0, 5.0)) + 0.4 * uLvB.w - 0.2);
  float on = max(max(radius, spiral), max(hub, bead));
  on = max(on * (1.0 - torn), frame);
  on = max(on, dew);
  c.a = on; c.b = bead + dew; c.c = dew; c.id = hs;
  c.e = vec3(on - 0.35, frame, spiral);
  c.h = vec2(0.45 + 0.2 * on + 0.15 * (bead + dew), 0.5 + 0.3 * (bead + dew));
#elif defined(IK_DRAGONFLY)
  // (on the long wing's UVs: the leading edge on one side, the long veins, cross-veins in the leading field, polygonal
  // cells behind, the pterostigma near the tip; e.x the cut, negative where the membrane is torn away)
  vec3 W = ikWing(p.xy);
  float t = W.x, s = W.y, w = W.z;
  vec2 q = vec2(s * w, t * ikL);
  float fw = max(px * 1.5, 1e-4);
  float sw = 0.04 * (vnoise3(vec3(q * 3.0, 1.0)) - 0.5);
  // (the long veins at fixed shares across, closing toward the tip; alternately raised and sunk: the pleats)
  float lv = 0.0, pleat = 0.0;
  for (int i = 0; i < 7; i++) {
    float f = float(i);
    float at = -1.0 + 0.13 * f + 0.06 * f * f * 0.33 + 0.03 * sin(t * 6.0 + f);
    float d = (s + sw - at) * w;
    float wd = (i == 0 ? 0.0055 : 0.003 - 0.0003 * f) * (1.3 - 0.6 * t);
    float ln = ikLine(d, wd, fw);
    lv = max(lv, ln);
    pleat += (mod(f, 2.0) < 0.5 ? 1.0 : -1.0) * exp(-lsq(d / 0.04));
  }
  // (the leading field: cross-veins between the long ones, each band its own spacing, so they do not line up)
  float band = floor((s + sw + 1.0) / 0.13);
  float lead = step(s + sw, -0.2);
  float cv = lead * ikLine(fract(q.y * (20.0 + 8.0 * hash31(vec3(band, 1.0, 2.0))) * k / 14.0 + hash31(vec3(band, 3.0, 2.0)) + 0.1 * vnoise3(vec3(q * 9.0, band))) - 0.5, 0.06, fw * 30.0);
  // (the trailing field: power-diagram cells, smaller toward the margin)
  vec2 o;
  float n2;
  float cs = k * 1.3 * (1.0 + 1.0 * smoothstep(0.3, 1.0, s));
  vec4 C = ckCell(q * cs, 0.9, 0.2, 3.0, o, n2);
  float poly = (1.0 - lead) * ikLine(C.x / cs, 0.0016, fw);
  float nodus = (1.0 - smoothstep(0.003, 0.006, abs(t - 0.45))) * step(s, -0.8);
  float stig = (1.0 - smoothstep(0.0, 0.01, abs(t - 0.84) - 0.035)) * (1.0 - smoothstep(0.0, 0.015, (s + 1.0) * w - 0.028));
  float vein = max(max(lv, cv), max(poly, nodus));
  vein = max(vein, ikLine((1.0 - abs(s)) * w, 0.003, fw));
  // (torn: the trailing margin frayed near the tip, and a few cells broken out)
  float tear = uLvB.w * smoothstep(0.6, 0.7, vnoise3(vec3(q * 6.0, 4.0)) * smoothstep(0.5, 1.0, t + 0.3 * s));
  float gone = tear * (1.0 - vein);
  c.a = vein; c.b = stig; c.c = C.z; c.id = C.z;
  c.e = vec3(0.5 - gone - 0.6 * smoothstep(0.98, 1.0, abs(s)) * (1.0 - vein), pleat, t);
  c.h = vec2(0.5 + 0.12 * pleat, 0.5 + 0.35 * vein + 0.2 * stig);
#elif defined(IK_COCOON)
  // (layers of silk: in each, the threads are the contour lines of a warped noise, so they wander and close into
  // loops of every size, as the larva's figure-of-eight bave does; four layers at differing scales and turns, the
  // topmost thread at a point winning; under them the glued felt)
  vec2 pl = lvTurn(lvPlane(p));
  vec2 q = pl * k;
  float H = 0.42 + 0.05 * (dpLumps(p * 1.3, px * 1.3) - 0.5), on = 0.0, id = 0.0;
  for (int L = 0; L < 4; L++) {
    float fl = float(L), sL = 1.0 + 0.45 * fl;
    vec2 ql = lvRot(q, fl * 1.7) * sL + fl * vec2(3.1, 1.7);
    float n = vnoise3(vec3(ql, fl * 7.0)) + 0.45 * vnoise3(vec3(ql * 2.3, fl * 7.0 + 3.0));
    float u = n * 4.0 + fl * 0.37;
    float d = abs(fract(u) - 0.5);
    float wd = 0.07, fw = qpx * sL * 6.0;
    float m = 1.0 - smoothstep(wd, wd + fw + 1e-4, d);
    float ht = 0.46 + 0.035 * fl + 0.05 * sqrt(dpSat(1.0 - d * d / (wd * wd))) * step(d, wd);
    if (m > 0.3 && ht > H) { H = ht; on = mix(0.5, 1.0, uLvB.x) * m; id = hash31(vec3(floor(u), fl, 1.0)); }
  }
  // (floss: fine loose fibres, a fuzz over the loops)
  float floss = uLvB.y * mix(0.5, vnoise3(vec3(q * 5.0, 7.0)) * vnoise3(vec3(q * 11.0, 2.0)) * 2.0, 1.0 - smoothstep(0.2, 0.6, qpx * 11.0));
  float stain = uLvB.w * smoothstep(0.58, 0.8, vnoise3(p * 1.7 + 5.0) + 0.15 * vnoise3(p * 6.0));
  c.a = on; c.b = floss; c.c = stain; c.id = id;
  c.h = vec2(0.5 + 0.35 * uLvB.z * (dpLumps(p * 0.8, px * 0.8) - 0.5), 0.5 + 1.2 * uLvB.x * (H - 0.47) + 0.12 * (floss - 0.25));
#elif defined(IK_MOTH)
  // (on the broad wing's UVs, from the wing's base: veins fanning out, scales in rows across them like tiles, the
  // cross-lines, a discal spot, the fringe; patches rubbed bare)
  vec3 W = ikWing(p.xy);
  float t = W.x, s = W.y, w = W.z;
  vec2 q = vec2(s * w, t * ikL);
  float r = length(q + vec2(0.0, 0.05)), a = atan(q.x, q.y + 0.05);
  float fw = max(px * 1.5, 1e-4);
  float va = a * 5.5 + 0.12 * vnoise3(vec3(r * 3.0, 1.0, 1.0));
  float vein = ikLine((fract(va + 0.5) - 0.5) / 5.5 * r, 0.004 * (1.4 - r * 0.4), fw) * smoothstep(0.08, 0.2, r);
  // (the discal cell's closing vein)
  vein = max(vein, ikLine(r - 0.85 - 0.05 * vnoise3(vec3(a * 4.0, 2.0, 1.0)), 0.003, fw) * step(abs(a), 0.35));
  // (scales: rows across the wing, each scale overlapping the next outward; each its own shade)
  float sk = k * 6.0;
  float row = r * sk + 0.15 * vnoise3(vec3(a * 30.0, 1.0, 1.0));
  float ri = floor(row);
  float cl = a * r * sk * 1.4 + 0.5 * hash31(vec3(ri, 1.0, 1.0));
  float ci = floor(cl);
  float sh = hash31(vec3(ri, ci, 3.0));
  float along = fract(row), across = fract(cl) - 0.5;
  float keep = 1.0 - smoothstep(0.25, 0.6, px * sk * 1.5);
  float tile = mix(0.5, along * (1.0 - smoothstep(0.38, 0.5, abs(across) + 0.3 * along * along)), keep);
  // (rubbed bare: the scales gone in patches, most at the wing's edges and middle)
  float rub = uLvB.w * smoothstep(0.58, 0.72, vnoise3(vec3(q * 2.2, 5.0)) + 0.15 * vnoise3(vec3(q * 9.0, 2.0)) + 0.1 * smoothstep(0.7, 1.0, abs(s)));
  float socket = (1.0 - smoothstep(0.08, 0.16 + fw * sk, length(vec2(along - 0.2, across)))) * keep;
  c.a = vein; c.b = sh; c.c = rub; c.id = sh;
  c.e = vec3(r, a, socket);
  c.h = vec2(0.5 + 0.05 * (dpLumps(vec3(q, 0.0), px) - 0.5) + 0.03 * vein,
             0.5 + (1.0 - rub) * (0.35 * uLvB.z * (tile - 0.5) + 0.06) + rub * (0.12 * vein - 0.08 - 0.1 * socket));
#endif
  lvLast = c;
  return c;
}
vec2 lvHeight(vec3 p, float px) { return lvAt(p, px).h; }
#if defined(IK_WEB) || defined(IK_DRAGONFLY)
float lvCut(vec3 p) { return lvAt(p, 0.0).e.x; }
#endif
`;

/** Solid lvColour(p, px, crevice, n, v): the colour and roughness at p (and the membrane's opacity). */
export const INSECT_COLOUR = /* glsl */ `
vec3 ikFilm(float x) { return 0.5 + 0.5 * cos(6.2832 * (x + vec3(0.0, 0.33, 0.67))); }
Solid lvColour(vec3 p, float px, float crevice, vec3 n, vec3 v) {
  float k = uLvA.x, var = uLvA.y;
  Lv c = lvAt(p, px);
  Solid s = solidInit(uLvK0, uLvC.x);
  vec3 col = uLvK0;
  float rough = uLvC.x;
  float mot = vnoise3(p * 2.0 + 3.0) * 0.6 + 0.4 * vnoise3(p * 7.0);
  float h = fract(c.id * 7.3);
#if defined(IK_NEST)
  // (each arc the colour of the wood its pulp came from: grey, buff, brown, a few dark; the fibres a shade apart;
  // the torn places dark, the cells' walls faintly paler within)
  float ah = hash31(vec3(c.b, c.id * 31.0, 2.0));
  vec3 arc = ah < 0.4 ? uLvK0 : ah < 0.7 ? uLvK2 : ah < 0.92 ? uLvK1 : uLvK1 * 0.55;
  arc = mix(uLvK0, arc, uLvB.x) * (0.88 + 0.24 * fract(ah * 13.0) * var);
  col = arc * (0.85 + 0.3 * c.e.x);
  col *= 0.8 + 0.25 * smoothstep(0.0, 0.8, c.a);
  vec2 o;
  vec4 cells = lvCell2(lvPlane(p) * k * 3.0, o);
  col = mix(col, mix(uLvK3, uLvK0 * 0.4, smoothstep(0.08, 0.02, cells.y - cells.x)), c.c);
  rough = mix(uLvC.x, 1.0, 0.5 * c.c);
#elif defined(IK_WEB)
  // (the silk pale and dull; beads and dew clear and bright, catching the light)
  col = uLvK0 * (0.85 + 0.25 * mot);
  col = mix(col, uLvK1, 0.7 * saturate(c.b));
  rough = mix(uLvC.x, 0.05, saturate(c.b));
#elif defined(IK_DRAGONFLY)
  // (veins near black, browner toward the base; the pterostigma dark red-brown; the membrane faintly smoky, its
  // colour the thin film's, shifting with the angle; mostly see-through)
  float cv = abs(dot(n, v));
  vec3 film = ikFilm(0.55 + 1.6 * vnoise3(vec3(p.xy * 3.0, 1.0)) + 0.9 * (1.0 - cv));
  vec3 mem = mix(uLvK0, film, 0.55 * uLvB.z) * (0.9 + 0.2 * mot);
  vec3 vn = mix(uLvK1 * 1.6, uLvK1, smoothstep(0.0, 0.3, c.e.z));
  col = mix(mem, vn, c.a);
  col = mix(col, uLvK2 * (0.8 + 0.3 * mot), c.b * uLvB.y);
  lvAlpha = max(max(c.a, c.b * uLvB.y), 0.1 + 0.25 * uLvB.x * (1.0 - cv) + 0.08 * mot);
  rough = mix(0.12, uLvC.x, c.a);
#elif defined(IK_COCOON)
  // (cream silk, the loops' threads a touch brighter, the felt between a shade darker; floss paler; stains brown)
  col = uLvK0 * (0.86 + 0.18 * mot) * (0.9 + 0.12 * h * var);
  col = mix(col * 0.9, col * 1.06, c.a);
  col = mix(col, uLvK2, 0.4 * c.b);
  col = mix(col, uLvK1, 0.55 * c.c * (0.6 + 0.4 * mot));
#elif defined(IK_MOTH)
  // (buff ground speckled scale by scale and mottled in darker clouds; jagged dark cross-lines, a pale edge on their
  // outer side; a shaded median band; a discal spot; the dark fringe between the veins at the margin; the veins
  // hidden under the scales but showing where they are rubbed off, the grey membrane with its sockets)
  float r = c.e.x, a = c.e.y;
  vec2 q = vec2(r * sin(a), r * cos(a));
  float spk = (c.b - 0.5) * 0.7 * var + step(0.9, c.b) * 0.35 - step(c.b, 0.05) * 0.3;
  float cloud = smoothstep(0.5, 0.8, vnoise3(vec3(q * 4.0, 3.0)) + 0.3 * vnoise3(vec3(q * 11.0, 4.0)) - 0.15);
  vec3 dark = uLvK1 * (0.8 + 0.4 * mot);
  vec3 g = uLvK0 * (0.85 + 0.25 * mot) * (1.0 + spk);
  g = mix(g, mix(g, dark, 0.55), cloud);
  float lines = 0.0, pale = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    // (each line zigzags between the veins and wanders)
    float zz = abs(fract(a * 5.5 + 0.5 + 0.2 * fi) - 0.5) * 2.0;
    float at = 0.5 + 0.43 * fi + 0.06 * sin(a * 2.5 + fi * 2.0) + 0.04 * zz * (1.0 + fi * 0.5) + 0.03 * vnoise3(vec3(a * 8.0, fi, 1.0));
    float d = r - at;
    float wl = 0.007 + 0.006 * vnoise3(vec3(a * 12.0, fi, 2.0));
    lines = max(lines, uLvB.x * (1.0 - smoothstep(wl, wl + 0.008, abs(d))));
    pale = max(pale, uLvB.x * (1.0 - smoothstep(0.006, 0.014, abs(d - wl - 0.016))));
  }
  float med = uLvB.x * 0.45 * smoothstep(0.56, 0.6, r - 0.03 * sin(a * 3.0)) * (1.0 - smoothstep(0.88, 0.93, r - 0.04 * sin(a * 2.0)));
  g = mix(g, mix(g, dark, 0.5), med);
  g = mix(g, uLvK2 * (0.9 + 0.2 * mot), 0.45 * pale);
  g = mix(g, dark * 0.7, lines);
  vec2 sp = vec2(r * cos(a) - 0.75, r * sin(a) * 1.4 - 0.02);
  float disc = uLvB.y * (1.0 - smoothstep(0.03, 0.045, length(sp * vec2(1.0, 0.7))));
  float ring = uLvB.y * (1.0 - smoothstep(0.006, 0.014, abs(length(sp * vec2(1.0, 0.7)) - 0.055)));
  g = mix(g, uLvK2, ring * 0.5);
  g = mix(g, uLvK3, disc);
  // (the fringe along the outer and inner margins, the trailing edge)
  float sx = ikWing(p.xy).y;
  float fringe = smoothstep(0.92, 0.98, sx) * (0.4 + 0.6 * step(0.5, fract(a * 5.5 + 0.5)));
  g = mix(g, uLvK3 * 1.8, 0.7 * fringe);
  g = mix(g, dark * 0.85, 0.25 * c.a);
  vec3 mem = vec3(0.3, 0.29, 0.27) * (0.8 + 0.3 * mot) * (1.0 - 0.5 * c.e.z);
  mem = mix(mem, uLvK3, 0.8 * c.a);
  col = mix(g, mem, c.c);
  rough = mix(uLvC.x, 0.4, c.c);
#endif
  s.color = col * (1.0 - 0.3 * crevice);
  s.rough = clamp(rough, 0.04, 1.0);
  return s;
}
`;
