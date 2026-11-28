// Scales as a height field with real overlap, for the shared depth layer (glsl/depth.ts), and their colour. Needs
// NOISE, NOISE3 and DEPTH_PARS before it, the uniforms declared by organic/scales.ts, and `#define SC_SHAPE n`
// (0 cycloid, 1 ctenoid, 2 ganoid, 3 keeled, 4 shell, 5 pointed). Read in the UVs: u runs head to tail. Written for
// this project; no third-party shader code.
//
// The lattice. In body coordinates q (u along the body, turned by the preset's angle and bent by a low-frequency flow
// field, in scales), rows stand across the body a pitch `a` apart, each scale a pitch 1 from the next in its row, odd
// rows half a scale over (quincunx). Each scale is a plate of radius R > a centred on its lattice point (jittered,
// sized, turned and lifted at random per scale), so a scale's disc reaches over the front of the next row: a point is
// covered by up to three or four plates, and the one on top is the one nearest the head (the lowest row; within a
// row, the one nearer the back). What shows of each scale is then its rear field, bounded behind by its own free edge
// and in front by the free edges of the scales before it: roof tiles. The search is Worley's cellular idea (Worley,
// "A Cellular Texture Basis Function", SIGGRAPH 1996) with a covering rule in place of the nearest point: the 15
// lattice points of five rows by three columns round q.
//
// The plate. Thin and low at its buried root, rising to its free edge (`t` runs 0 to 1 front to back), domed across,
// optionally keeled, and on plates (ganoid, keeled) bevelled down at the rim into the gap; so the height steps down
// sharply where a free edge overhangs the scale behind it, which the depth layer turns into a stepped outline
// (displacement), hidden and shadowed relief (parallax and its self-shadow toward the key light) and dark hollows.
// The fine relief on the plate: radii (grooves fanning from the focus, near the root), circuli (concentric growth
// ridges), a crenulated or comb-toothed edge, fan ribs (shell), or a keratin grain (reptile).
//
// Cost of one evaluation: 15 candidates, each 3 hash21 and a shape test (a length or a pow), plus the flow field's 2
// vnoise, plus off the march the fine relief (an atan, two lines, a vnoise); about 700 flops. The depth layer runs it
// 3 times a pixel on either tier, and on the high tier once per texel of its baked map, when the map is drawn (see
// glsl/depth.ts); the colour adds one more and a speckle cell. Displacement reads the map.
export const SCALES = /* glsl */ `
struct Scale { vec2 q; vec2 l; vec2 c; float s; float t; float id; float h; float fine; float under; float state; float bare; float scar; };
// (with grade or dislocations, the flow field's bend and the dislocations' shift, both smooth over a tenth of a scale,
// are worked out in full once a pixel and kept as one shift: a pixel's shading evaluates the scales three or four
// times within a pixel or so of each other (the relief, its slope by forward differences, the colour), and the later
// ones, closer than a tenth of a scale to the first, take the same shift instead of three noises, a hash and an atan.
// Only two vec2 are kept, as more state held through the shader cost more than it saved on the studio's fish. The
// bake, a texel a fragment, always evaluates in full.)
#if defined(SC_GRADE) || defined(SC_DISLOC)
vec2 scWk = vec2(1e9), scWf = vec2(0.0);
#endif
#if defined(SC_GRADE)
// (patches of colour are looked up as if there were no grade, only the taper, so the grade does not stretch a koi's
// blotches out of the frame along with the scales: the shift the grade makes beyond the taper, in scales, and its
// derivative beyond the taper's, a complex number, both kept from the full evaluation)
vec2 scWs = vec2(0.0), scWe = vec2(1.0, 0.0);
#endif
// (the body coordinates of a UV point, in scales: turned by the angle, bent and sheared by the flow field)
vec2 scBody(vec2 uv) {
#if defined(SC_GRADE) || defined(SC_DISLOC)
  vec2 wk = uv - scWk;
  float wr = 0.1 / uScA.x;
  bool near = dot(wk, wk) < wr * wr;
  if (!near) scWk = uv;
#endif
  // (belly: the rows broaden once round the body, widest at the least v, by a stretch along v alone, so the scales
  // there become wide plates, as a snake's lateral scales widen toward its ventral scutes)
#ifdef SC_BELLY
  {
    float w = 6.2832 / uScI.y;
    uv.y -= uScH.y * 0.45 * sin(w * (uv.y - uScI.z)) / w;
  }
#endif
  // (taper: the scales shrink along the body by the conformal map z -> (exp(g z) - 1) / g of the UVs taken as complex
  // numbers; conformal, so each scale keeps its shape while its size goes as exp(-g u), and the rows fan a little, as
  // they do toward a fish's tail (D'Arcy Thompson, "On Growth and Form", 1917, ch. 17, on such transformations))
#if defined(SC_GRADE)
  {
    // (grade: the same map with a complex rate c = (taper, grade), so the scales shrink as exp(-Re(c z)), along u and
    // across v at once: smaller toward the belly as well as toward the tail; the rows turn a little as they go, as
    // they do round a real fish's flank (D'Arcy Thompson's transformations again). cos and sin by their series, as
    // for taper: the phase stays near a radian on the studio's shapes, where they are good to a thousandth)
    // (about a pivot in v, uScJ.w, three quarters of the way round the mesh's v, so the scales keep their size there
    // and grade larger one way and smaller the other)
    vec2 uv0 = uv;
    uv.y -= uScJ.w;
    vec2 c = vec2(uScH.x, uScJ.y), cz = vec2(c.x * uv.x - c.y * uv.y, c.x * uv.y + c.y * uv.x);
    float t = cz.y, t2 = t * t;
    vec2 w = exp2(1.442695 * cz.x) * vec2(1.0 - t2 * (0.5 - t2 * 0.041667), t * (1.0 - t2 * (0.166667 - t2 * 0.008333))) - vec2(1.0, 0.0);
    uv = vec2(w.x * c.x + w.y * c.y, w.y * c.x - w.x * c.y) / dot(c, c);
    // (the taper alone at the same point, for the patches; with no taper, the point itself)
    float g = uScH.x, eT = 1.0;
    vec2 uvT = uv0;
    if (abs(g) > 1e-4) {
      float tt = g * uv0.y, tq = tt * tt;
      eT = exp2(1.442695 * g * uv0.x);
      uvT = vec2(eT * (1.0 - tq * (0.5 - tq * 0.041667)) - 1.0, eT * tt * (1.0 - tq * 0.166667)) / g;
    }
    vec2 e = (uv - uvT) * uScA.x;
    scWs = vec2(dot(e, uScB.xy), dot(e, vec2(-uScB.y, uScB.x)));
    scWe = (w + vec2(1.0, 0.0)) / eT;
  }
#elif defined(SC_TAPER)
  {
    // (cos and sin by their series: g v stays under a radian on any of the studio's shapes, and these are cheaper)
    float g = uScH.x, e = exp2(1.442695 * g * uv.x), t = g * uv.y, t2 = t * t;
    uv = vec2(e * (1.0 - t2 * (0.5 - t2 * 0.041667)) - 1.0, e * t * (1.0 - t2 * 0.166667)) / g;
  }
#endif
  vec2 q = uv * uScA.x;
  q = vec2(dot(q, uScB.xy), dot(q, vec2(-uScB.y, uScB.x)));
#if defined(SC_GRADE) || defined(SC_DISLOC)
  if (near) return q + scWf;
  vec2 q0 = q;
#endif
  float f = uScA.w;
  if (f > 0.0) {
    q.x += f * (2.2 * sin(q.y * 0.17 + 2.6 * vnoise(q * 0.045)) + 1.2 * (vnoise(q * 0.09 + 3.0) - 0.5));
    q.y += f * 1.4 * (vnoise(q * 0.07 + 7.0) - 0.5);
  }
#ifdef SC_DISLOC
  {
    // (dislocations: here and there two rows run in between the others and end, as where a growing fish adds rows,
    // so the rows split and merge. A pair of edge dislocations of opposite sign (the crystal's defect: Hull & Bacon,
    // "Introduction to Dislocations", 5th ed. 2011, ch. 1), as the winding of the rows' phase round two cores: the
    // difference of the angles about them (one atan of the angle between the two offsets), whole only round one,
    // times two rows (an even number, so the staggered rows meet their like across the cut between the cores),
    // faded out well inside its cell of sixteen scales, so it reaches no other. At most one pair a cell, by chance)
    vec2 dc = floor(q / 16.0);
    float dh = hash21(dc + 71.3);
    if (dh < uScJ.x * 0.8) {
      vec2 o = q - (dc + 0.35 + 0.3 * vec2(fract(dh * 13.7), fract(dh * 29.1))) * 16.0;
      float L = 0.8 + 0.8 * fract(dh * 7.3), r = length(o);
      if (r < 4.2) {
        vec2 e1 = vec2(o.x + L, o.y), e2 = vec2(o.x - L, o.y);
        float ph = atan(e2.x * e1.y - e1.x * e2.y, dot(e1, e2));
        q.x += uScS.x * 2.0 * ph / 6.2832 * (1.0 - smoothstep(L + 0.5, 4.2, r));
      }
    }
  }
#endif
#if defined(SC_GRADE) || defined(SC_DISLOC)
  scWf = q - q0;
#endif
  return q;
}
// (how far out a local point lies in its scale's outline: under 1 inside; l in radii, x toward the tail)
float scShape(vec2 l) {
#if SC_SHAPE == 2
  // ganoid: a diamond, corners a little rounded, the rows' diamonds meeting edge to edge
  vec2 a = abs(l);
  return pow(pow(a.x, 1.25) + pow(a.y, 1.25), 0.8);
#elif SC_SHAPE == 3
  // keeled: a long pointed oval, the lens between two circles (pointed both ends; the front one is hidden)
  return length(vec2(l.x * 1.1, abs(l.y) + 0.45)) / 1.45;
#elif SC_SHAPE == 5
  return length(vec2(l.x * 1.2, abs(l.y) + 0.9)) / 1.9;
#else
  return length(vec2(l.x, l.y * 0.96));
#endif
}
// (the free edge's notches: fine crenulations, or the comb teeth of a ctenoid scale, on the rear half only)
float scEdge(vec2 l, float s, float id) {
  if (s < 0.75 || s > 1.25 || l.x < -0.2) return s;
  float ph = atan(l.y, l.x) * (SC_SHAPE == 1 ? 9.0 : 7.0) + id * 6.0;
#if SC_SHAPE == 1
  float notch = pow(abs(fract(ph) - 0.5) * 2.0, 2.0);
  return s + uScC.z * 0.11 * notch * smoothstep(-0.2, 0.4, l.x);
#else
  float notch = abs(sin(ph * 3.14159));
  return s + uScC.z * 0.035 * notch * smoothstep(-0.2, 0.4, l.x);
#endif
}
Scale scFind(vec2 uv, float px) {
  Scale S;
  vec2 q = scBody(uv);
  S.q = q;
  float a = uScS.x, R0 = uScS.y, irr = uScA.z, dmg = uScF.w;
  // (damage gathers in patches, as where a fish has rubbed against something: thick in some, thin in others)
  // (by patches of some fourteen scales, a hash each: cheap, and its square edges never show, as they only decide
  // which scales are damaged)
  if (dmg > 0.0) dmg *= 0.25 + 1.75 * smoothstep(0.45, 0.85, hash21(floor(q / 14.0) + 41.0));
  float i0 = floor(q.x / a + 0.5), bi = 1e9, by = 1e9;
  float under[5];
  S.s = 2.0; S.l = vec2(0.0); S.c = q; S.id = 0.0; S.state = 0.0; S.bare = 1.0; S.t = 0.0; S.scar = 0.0;
  // (stretch: in patches the skin is pulled and each scale covers less of it, so skin shows between them)
#ifdef SC_STRETCH
  float shrink = 1.0 - 0.45 * uScH.z * smoothstep(0.35, 0.75, vnoise(q * 0.08 + 17.0));
#else
  const float shrink = 1.0;
#endif
  // (scars: now and then a healed cut a few scales long, wandering a little, across which the scales fused smooth)
#ifdef SC_SCARS
  {
    vec2 sg = floor(q / 9.0);
    float k1 = hash21(sg + 91.7);
    if (k1 < uScH.w * 0.7) {
      float an = 6.2832 * fract(k1 * 13.7);
      vec2 dir = vec2(cos(an), sin(an)), o = q - (sg + 0.5) * 9.0;
      float al = dot(o, dir), ac = dot(o, vec2(-dir.y, dir.x)) + 0.5 * sin(al * 0.6 + k1 * 20.0);
      float len = 2.0 + 2.5 * fract(k1 * 7.1);
      S.scar = (1.0 - smoothstep(0.12, 0.4, abs(ac))) * (1.0 - smoothstep(len - 1.2, len, abs(al)));
    }
  }
#endif
  float plateUnder = 9.0;
#ifdef SC_PLATES
  bool onPlate = false;
  {
    // Plates: armoured scutes (osteoderms, as on a crocodilian's back), grown, not printed: rows across the body of
    // uneven width (the row coordinate remapped by a slow wave whose slope stays under one, so the rows keep their
    // order), each row shifted along by its own amount and cut into cells of its own length, so no two rows line
    // up and there is no lattice to see; in each cell, by chance, a plate of its own size (a third to well over its
    // cell), shape (its own aspect, lobes and chipped rim), place and turn. A plate may reach back over the row
    // behind it, and the one nearer the head lies on top, as scales and osteoderms overlap toward the tail (Vickaryous
    // & Sire, "The integumentary skeleton of tetrapods", J. Anat. 214, 2009, on osteoderms imbricating in rows); so
    // the point's own cell and the cell ahead of it are searched, two candidates. Where a plate covers the point the
    // small scales under it are not searched at all.
    vec2 cs = vec2(8.0 * a, 4.4), pq = q / cs;
    float rx = pq.x + 0.22 * sin(pq.x * 1.9 + 1.3);
    float pr0 = floor(rx);
    for (int k = 0; k < 2; k++) {
      float pr = pr0 - float(k);
      float rw = hash21(vec2(pr, 3.7)), sh = hash21(vec2(pr, 9.1)), cl = 0.75 + 0.6 * hash21(vec2(pr, 5.3));
      float cj = floor((pq.y - sh) / cl);
      vec2 pc = vec2(pr, cj);
      float g1 = hash21(pc + 51.3), g2 = hash21(pc * 1.7 + 23.9), g3 = hash21(pc * 2.3 + 4.1);
      if (g3 > uScI.x) continue;
      float sz = 0.35 + 0.9 * g1 * g1, th = 0.7 * (g2 - 0.5), asp = 0.75 + 0.5 * fract(g3 * 13.7);
      vec2 RR = sz * cs * vec2(0.4 * asp, 0.38 * cl / asp);
      // (the centre anywhere in its cell, pulled toward the head when the plate is large, so its tail end is what
      // reaches over the row behind)
      // (its row coordinate taken back through the wave by two fixed-point steps, so the centre is the plate's own,
      // the same from every point)
      float xc = pr + 0.35 + 0.3 * g2, x1 = xc - 0.22 * sin(xc * 1.9 + 1.3);
      x1 = xc - 0.22 * sin(x1 * 1.9 + 1.3);
      vec2 ctr = vec2(x1 * cs.x, (sh + (cj + 0.25 + 0.5 * fract(g1 * 7.9)) * cl) * cs.y);
      vec2 d = q - ctr, l = vec2(cos(th) * d.x + sin(th) * d.y, cos(th) * d.y - sin(th) * d.x) / RR;
      float ps = pow(pow(abs(l.x), 2.8) + pow(abs(l.y), 2.8), 0.357), an = atan(l.y, l.x);
      // (each outline its own: lobed a little, and a few short bites chipped out of the rim)
      ps *= 1.0 + 0.07 * sin(3.0 * an + 6.0 * g1) + 0.05 * sin(5.0 * an + 6.0 * g2);
      float sec = floor(an * 2.2 + g1 * 9.0);
      ps += 0.12 * step(0.72, hash21(vec2(sec, g2 * 31.0))) * smoothstep(0.78, 0.96, ps);
      // (k = 1, the row ahead, is searched second but lies on top)
      if (ps < 1.0) {
        onPlate = true;
        S.s = ps; S.l = l; S.c = ctr; S.id = g1; S.state = 5.0; S.bare = 0.0; S.under = 9.0;
      } else {
        plateUnder = min(plateUnder, (ps - 1.0) * min(RR.x, RR.y));
        // (on a plate of this row, the edge of the plate ahead that overhangs it: its shadow and grime)
        if (k == 1 && onPlate) S.under = (ps - 1.0) * min(RR.x, RR.y);
      }
    }
  }
#else
  // (no plates: a constant, so the search below compiles as it did before plates were added)
  const bool onPlate = false;
#endif
  if (!onPlate) for (int di = 0; di < 5; di++) {
    float i = i0 + float(di - 2), off = 0.5 * mod(i, 2.0), j0 = floor(q.y - off + 0.5);
    under[di] = 9.0;
    for (int dj = -1; dj <= 1; dj++) {
      vec2 cell = vec2(i, j0 + float(dj));
      float h1 = hash21(cell + 0.37), h2 = hash21(cell * 1.31 + 7.7), h3 = hash21(cell * 0.77 + 13.1);
      // (damage: a few scales gone, so what lay under them shows; others lifted, regrown small, or chipped)
      float st = h3 < dmg * 0.05 ? 4.0 : h3 < dmg * 0.11 ? 1.0 : h3 < dmg * 0.18 ? 2.0 : h3 < dmg * 0.24 ? 3.0 : 0.0;
      if (st > 3.5) continue;
      vec2 c = vec2(i * a, cell.y + off) + irr * vec2(0.1, 0.14) * (vec2(h1, h2) - 0.5);
      float R = R0 * (1.0 + irr * 0.32 * (h2 - 0.5)) * (st == 2.0 ? 0.74 : 1.0) * shrink;
      float th = irr * 0.4 * (h1 - 0.5), cs = cos(th), sn = sin(th);
      vec2 d = q - c, l = vec2(cs * d.x + sn * d.y, cs * d.y - sn * d.x) / R;
      float s = scEdge(l, scShape(l), h1);
      if (st == 3.0) s += 0.25 * smoothstep(0.3, 0.0, length(l - vec2(0.75, 0.55 * (h2 - 0.5))));
      if (s < 1.0) {
        if (i < bi || (i == bi && c.y < by)) { bi = i; by = c.y; S.s = s; S.l = l; S.c = c; S.id = h1; S.state = st; S.bare = 0.0; }
      } else under[di] = min(under[di], (s - 1.0) * R);
    }
    // (the rows are searched from the head back, and the scale on top is in the first row that covers the point;
    // the rows behind it can neither be on top nor overhang it, so the search stops there: the same result for about
    // half the candidates, as the plates overlap and a point is mostly covered by the first or second row)
    if (S.bare < 0.5) break;
  }
  // (the nearest free edge overhanging this point: of a scale nearer the head than the one it lies on)
  if (!onPlate) {
    S.under = plateUnder;
    for (int di = 0; di < 5; di++) if (i0 + float(di - 2) < bi) S.under = min(S.under, under[di]);
  }
  vec2 l = S.l;
#if SC_SHAPE == 3
  S.t = clamp(l.x * 0.4 + 0.5, 0.0, 1.0);
#elif SC_SHAPE == 5
  S.t = clamp(l.x * 0.36 + 0.5, 0.0, 1.0);
#else
  S.t = clamp(l.x * 0.5 + 0.5, 0.0, 1.0);
#endif
  // The plate: a ramp from root to free edge, a dome across, a keel, a bevel at the rim on plates; a little lift.
  float s = S.s, dome = sqrt(max(1.0 - s * s, 0.0));
  float h = uScS.z * S.t + uScB.z * 0.55 * dome + 0.12;
  h += uScB.w * 0.4 * (1.0 - smoothstep(0.0, 0.2, abs(l.y))) * smoothstep(-0.8, 0.5, l.x);
  h *= mix(1.0, smoothstep(1.0, 0.78, s), uScS.w);
  h += irr * 0.12 * (hash21(S.c * 2.3 + 5.0) - 0.5) + (S.state == 1.0 ? 0.3 * S.t : 0.0);
  // (tilt: each scale seated a little askew in its pocket, so each takes the light its own way)
#ifdef SC_TILT
  h += uScI.w * 0.6 * dot(l, vec2(fract(S.id * 7.31), fract(S.id * 3.17)) - 0.5);
#endif
  // (the free edge's lip rolls off over the footprint: crisp up close, but a mesh's vertices, or a pixel far away,
  // see a slope they can follow instead of a sawtooth they would alias)
  float lip = clamp(2.5 * px * uScA.x / R0, 0.04, 0.6);
  h = mix(h, h * 0.6 + 0.04, smoothstep(1.0 - lip, 1.0, s) * (1.0 - uScS.w));
  if (onPlate) {
    // (a plate: a thick slab well above the small scales, domed, keeled along its length, bevelled to its foot)
    float hp = 1.05 + 0.4 * dome + 0.2 * S.t + 0.25 * (1.0 - smoothstep(0.0, 0.25, abs(l.y))) * (1.0 - abs(l.x));
    h = mix(0.45, hp, smoothstep(1.0, 0.72, s)) + irr * 0.15 * (S.id - 0.5);
  }
  // (a scar: the scales along it fused into a smooth low ridge of new skin)
#ifdef SC_SCARS
  h = mix(h, 0.5 + 0.2 * S.scar, S.scar);
#endif
  S.h = S.bare > 0.5 ? 0.0 : h;
  // The fine relief, off the march (it is too shallow to need parallax): radii and circuli about the focus near the
  // root, ribs on a shell, keratin grain on plates.
  S.fine = 0.0;
  if (!dpMarch && S.bare < 0.5) {
    float pxl = px * uScA.x / uScS.y;
    vec2 fo = l - vec2(-0.45, 0.0);
    float r = length(fo), ang = atan(fo.y, fo.x);
    float rad = dpLine(ang * 4.5, 0.1, pxl * 4.5 / max(r, 0.15)) * smoothstep(0.6, 1.1, r) * (1.0 - smoothstep(0.9, 1.0, s));
    float circ = dpLine(r * 14.0 + 0.3 * S.id, 0.14, pxl * 14.0) * (1.0 - smoothstep(0.75, 1.0, s));
    S.fine = -0.25 * uScC.x * rad + 0.25 * uScC.y * circ * (S.state == 2.0 ? 0.3 : 1.0);
#if SC_SHAPE == 4
    S.fine += uScC.x * 0.6 * (0.5 + 0.5 * cos(ang * 15.0)) * smoothstep(0.1, 0.8, r) * (1.0 - smoothstep(0.1, 0.5, pxl * 15.0));
#endif
    if (uScC.w > 0.0) S.fine += uScC.w * 0.8 * (dpGrit(vec3(q * 9.0, S.id * 7.0), px * uScA.x * 9.0) - 0.5);
#ifdef SC_SCARS
    S.fine *= 1.0 - S.scar;
#endif
  }
  return S;
}
// The structure's height for the depth layer: x the plates, y their fine relief (0.5 the mean).
vec2 scalesHeight(vec3 p, float px) {
  Scale S = scFind(p.xy, px);
  return vec2(min(0.08 + 0.5 * S.h, 1.0), 0.5 + S.fine);
}
`;

/** The scales' colour, roughness and how silver they are, at the point the depth layer found. After DEPTH_FRAG
 * (it reads the Depth struct) and SCALES; needs the varying vScY (the object's height, for counter-shading). */
export const SCALES_COLOUR = /* glsl */ `
struct ScaleLook { vec3 color; float rough; float silver; float rim; float pool; float coat; };
ScaleLook scLook(Scale sc, Depth d, float rough) {
  ScaleLook o;
  // (counter-shading: dark along the back, pale on the belly; each scale a shade different)
  vec3 col = mix(uScC0, uScC1, smoothstep(-0.55, 0.75, vScY)) * (0.9 + 0.2 * sc.id);
  // (patches, whole scales at a time: looked up at the scale's centre)
  float blot = 0.0;
  if (uScE.z > 0.0) {
    // (blotches, or with bands, rings round the body a few scales wide, their edges wandering)
#if defined(SC_GRADE)
    // (the scale's centre taken back through the grade: this point less the grade's shift, plus the way to the centre
    // shrunk back by the grade's derivative, so the whole scale takes one colour)
    vec2 dq = sc.c - sc.q;
    dq = vec2(dq.x * scWe.x + dq.y * scWe.y, dq.y * scWe.x - dq.x * scWe.y) / dot(scWe, scWe);
    vec2 pc = (sc.q - scWs + dq) * 0.16 / uScE.w;
#else
    vec2 pc = sc.c * 0.16 / uScE.w;
#endif
    float n = fbm(pc + 3.0), band = 0.5 + 0.5 * sin(pc.x * 2.2 + 1.5 * (n - 0.5) * 2.0);
    blot = smoothstep(0.0, 0.04, mix(n, band, uScG.y) - 0.8 + 0.55 * uScE.z);
  }
  col = mix(col, uScC2 * (0.92 + 0.16 * sc.id), blot);
  float regrown = 0.0;
#ifdef SC_MOTTLE
  {
    // (mottle: scale by scale a different tone and a slightly different hue, and in slow patches lighter or darker,
    // as on any real fish, looked up at the scale's centre so each scale is one colour; a regrown scale (a damaged
    // one, smaller) plain, paler and without the silver, as replacement scales grow back (Sire & Akimenko, "Scale
    // development in fish: a review", J. Fish Biol. 2004, on regenerated scales))
    // (the patches by blocks of some five scales, a hash each, as damage's are: cheap, and their square edges hardly
    // show, as they only decide the shade of whole scales)
    float m = uScJ.z, n = hash21(floor(sc.c * 0.2) + 3.1), h2 = fract(sc.id * 37.7), h3 = fract(sc.id * 71.3);
    col *= 1.0 + m * (0.5 * (n - 0.5) + 0.35 * (h2 - 0.5) + vec3(0.14, 0.0, -0.14) * (h3 - 0.5));
    regrown = m * step(1.5, sc.state) * step(sc.state, 2.5);
    col = mix(col, mix(uScC0, uScC1, 0.4) * 1.1 + 0.04, 0.7 * regrown);
  }
#endif
#ifdef SC_MARKS
  // (marks laid over the scales on the back, above the lateral line, smooth across them: a salmon's black spots, some
  // drawn into an X, and a mackerel's wavy dark bars, forking and joining (as Bolker & Hill on teleost pigment
  // patterns, and Kondo & Asai, "A reaction-diffusion wave on the skin of the marine angelfish Pomacanthus", Nature
  // 1995, on stripes that fork); in the UVs, where the fish's u runs head to tail)
  {
    vec2 mp = sc.q / uScA.x;
    float backF = smoothstep(-0.08, 0.22, vScY + 0.08 * (vnoise(mp * 3.0) - 0.5));
    vec4 mc = dpCell4(vec3(mp * 4.5, 1.0));
    vec2 mo = vec2(vnoise(mp * 23.0), vnoise(mp * 23.0 + 4.0)) - 0.5;
    float spot = uScG.z * step(mc.z, 0.6) * smoothstep(0.26, 0.17, mc.x + 0.08 * mo.x - 0.05 * abs(mo.y));
    float bv = mp.x * 8.0 + 1.6 * vnoise(mp * vec2(1.5, 2.5)) + 0.6 * vnoise(mp * 6.0 + 2.0);
    float bar = uScG.w * smoothstep(0.32, 0.2, abs(fract(bv) - 0.5)) * smoothstep(0.35, 0.6, vnoise(mp * vec2(2.0, 5.0) + 7.0) + 0.3);
    float mk = max(spot, bar) * backF;
    col = mix(col, uScC6, 0.92 * mk);
    blot = max(blot, mk);
  }
#endif
  float under = (1.0 - smoothstep(0.0, 0.08, sc.under)) * (1.0 - sc.bare);
  float rim = smoothstep(0.8, 1.0, sc.s) * (1.0 - sc.bare);
  // (chromatophores: dark speckles, thickest toward the root of the exposed field)
  if (uScE.y > 0.0) {
    vec4 cl = dpCell4(vec3(sc.l * 8.0, sc.id * 13.0));
    float dens = uScE.y * smoothstep(1.05, 0.5, sc.t) * (1.0 - rim) * (1.0 - sc.bare);
    col = mix(col, uScC3, smoothstep(0.26, 0.1, cl.x) * step(cl.z, dens) * 0.85);
  }
  // (the thin margin along the free edge: paler, as light gets through it to the scale beneath)
  col = mix(col, min(col * 1.3 + 0.07, vec3(1.0)), uScD.x * rim * 0.65);
  // (worn or coloured tips: along the free edge and the high rear of each plate, broken up; optionally in a band)
  float tip = 0.0;
  if (uScF.x > 0.0) {
    float n = vnoise(sc.q * 2.3 + sc.id * 5.0);
    tip = smoothstep(0.92 - 0.3 * uScF.x, 1.0, sc.s + 0.18 * (n - 0.5) + 0.08 * sc.t) * smoothstep(-0.3, 0.4, sc.l.x) * (1.0 - sc.bare);
    float band = 1.0 - smoothstep(0.08, 0.2, abs(fract(dot(sc.q, vec2(0.03, 0.045)) + 0.25 * vnoise(sc.q * 0.06)) - 0.5));
    tip *= mix(1.0, band, uScF.y);
    col = mix(col, uScC4 * (0.75 + 0.5 * n), tip);
  }
  // (where a scale is missing, or the skin is stretched between them: the skin of the scale pocket, a duller,
  // pinker shade of the body, the free edges round it casting their shadow on it)
  col = mix(col, mix(uScC0, uScC1, 0.35) * vec3(0.8, 0.68, 0.66) + vec3(0.05, 0.025, 0.02), sc.bare * 0.85);
  // (the hollow under each free edge, and the overlaps' cavities)
  float pool = max(under, d.cav);
  col *= 1.0 - uScD.y * (0.45 * under + 0.3 * d.cav);
  rough = mix(rough, min(rough + 0.2, 1.0), 0.6 * under) * (1.0 - 0.45 * tip);
  // (grime: dark matter and algae settled in the overlaps and the pockets, patchy)
  float g = 0.0;
  if (uScF.z > 0.0) {
    float n = fbm(sc.q * 0.3 + 11.0);
    g = smoothstep(0.45, 0.9, (0.9 * under + 0.7 * d.cav + 0.6 * sc.bare + 0.2 * (1.0 - sc.t)) * (0.2 + 1.2 * n * n)) * uScF.z;
    vec3 gc = mix(uScC5, uScC5 * vec3(0.6, 0.45, 0.35) + vec3(0.04, 0.02, 0.0), vnoise(sc.q * 0.5 + 2.0));
    col = mix(col, gc, g * 0.85);
    rough = mix(rough, 0.8, g);
  }
  float scar = 0.0;
#ifdef SC_SCARS
  {
    // (a scar: new skin, paler and pinker, smooth and a little glossy, without silver; on keeled reptile scales also
    // patches of old skin gone dull and milky before it is shed)
    scar = sc.scar;
    col = mix(col, col * 1.25 + vec3(0.1, 0.06, 0.055), 0.8 * scar);
    rough = mix(rough, rough * 0.75, scar);
#if SC_SHAPE == 3
    // (on smooth snake skin only: a plated, grained hide does not slough in sheets)
    if (uScC.w == 0.0) {
      float shed = uScH.w * smoothstep(0.66, 0.76, vnoise(sc.q * 0.06 + 31.0)) * (1.0 - sc.bare);
      col = mix(col, vec3(0.6, 0.58, 0.54) * (0.85 + 0.3 * sc.t), 0.55 * shed);
      rough = mix(rough, 0.9, shed);
    }
#endif
  }
#endif
  o.silver = (1.0 - regrown) * (1.0 - scar) * uScD.w * (1.0 - 0.7 * blot) * (1.0 - 0.6 * rim * uScD.x) * (1.0 - 0.7 * under) * (1.0 - 0.6 * sc.bare) * (1.0 - g) * (1.0 - tip);
  // (the wet film: thicker where it pools in the overlaps; slime in streaks along the body)
  float slime = uScG.x * smoothstep(0.45, 0.75, vnoise(sc.q * vec2(0.12, 0.45) + 4.0));
  col = mix(col, col * 0.85 + 0.06, 0.5 * slime);
  o.coat = clamp(uScE.x * (0.7 + 0.3 * pool) + slime, 0.0, 1.0) * (1.0 - 0.5 * g);
  o.color = col; o.rough = rough; o.rim = rim; o.pool = max(pool, slime);
  return o;
}
`;
