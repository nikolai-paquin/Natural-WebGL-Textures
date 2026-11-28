// Baked and ripened things: a loaf's crust, a croissant, sourdough's open crumb, a docked biscuit, a waffle, and
// cheese: a clothbound rind, blue cheese, parmesan's broken face. Worked out in the object's own coordinates (LIVING,
// GROUND, FOOD, NOISE3 and the depth layer's DEPTH_PARS first), in the plane q = (x + 0.7 z, y - 0.45 z) turned to the
// direction, so they suit the slab; their relief drawn by the shared depth layer, which bakes it into a map, marches
// it and shadows it.
// Uniforms (living/material.ts, packed by bakery/params.ts and living/food.ts): uLvA (features per unit, variation,
// browning, dusting), uLvB (the kind's four fields), uLvC (roughness, translucency, sparkle, -), uLvD (direction as
// cos, sin; glint exponent, -); colours uLvK0 (the body: dough, crumb, paste) to uLvK2, uLvK3 the dusting.
// One define names the kind: BK_CRUST, BK_LAMINATED, BK_CRUMB, BK_BISCUIT, BK_WAFFLE, BK_RIND, BK_BLUE, BK_PARMESAN.
//
// The kinds and where their looks come from:
//  - Bread crust: a hearth loaf's skin, swelling in broad lumps; the baker's scores opened by oven spring into
//    grooves with a raised lip (the ear) on one side and paler torn crumb (the bloom) inside, since the cut opened
//    after the rest had set and browned less; small blisters where gas gathered under the skin, browned at their
//    tops; a fine crackle as the crust cools and shrinks faster than the crumb under it ("singing"); flour in
//    patches (Cauvain, "Technology of Breadmaking", 2015; Hamelman, "Bread", 2004, on scoring and the ear).
//  - Croissant: dough rolled up from a laminated sheet, so its top is a few broad segments wound across it, each
//    made of many thin sheets of dough parted by butter, which show as fine peeling layers along each segment's
//    edge; flakes shattered and lifting; blisters; egg wash glossy and deepest brown on the crests, the creases pale
//    gold and matte (Cauvain
//    2015, on laminated doughs; McGee 2004, ch. 10).
//  - Sourdough crumb: the cut face of an open crumb: holes of every size, the large ones few, drawn out the way the
//    loaf rose; their walls thin and glossy where the starch gelatinised; the cut plane matte with torn fibres
//    (Scanlon & Zghal, "Bread properties and crumb structure", Food Res. Int. 2001, on the gas cells' sizes).
//  - Biscuit: rolled dough docked with a grid of holes so steam escapes and it bakes flat; low blisters between the
//    holes, browner at their tops and round each hole's rim; sugar crystals on top (Manley, "Technology of Biscuits,
//    Crackers and Cookies", 2000, on docking).
//  - Waffle: batter baked in a gridded iron: deep square pockets between ridges; the ridges, pressed hardest against
//    the hot iron, darkest; a pocket floor puffed a little; syrup pooled in some pockets; icing sugar dusted over.
//  - Cheese rind, clothbound: a hard natural rind with the weave of the cheesecloth pressed into it, lumpy, cracked
//    in places, with a bloom of grey-white mould and blue-green colonies (Fox et al., "Fundamentals of Cheese
//    Science", 2nd ed. 2017, ch. on ripening and surface flora).
//  - Blue cheese: a broken face of crumbly ivory paste with irregular openings, the blue-green Penicillium roqueforti
//    growing along the air channels and openings and spreading from them as veins (Fox et al. 2017, on blue-veined
//    cheeses).
//  - Parmesan: a grana's broken face: flakes and facets, tilted each its own way, as it splits along its grain when
//    the wedge is opened; white crunchy crystals of tyrosine in it that catch the light, and pinholes (Fox et al.
//    2017, on Parmigiano-Reggiano and its tyrosine crystals).
// Nothing lies on a lattice that shows but the biscuit's docking and the waffle's grid, which do: cells are jittered
// and warped, sizes and tones come from hashes, and detail finer than the footprint fades to its mean.
// Written for this project from the sources cited; no third-party shader code.

import { LIVING } from './living';
import { GROUND } from './ground';
import { FOOD } from './food';
import { CRACK } from './crack';

/** Lv lvAt(p, px): the kind's shapes, kept for the colour; lvHeight. */
export const BAKERY_HEIGHT = /* glsl */ `${LIVING}${GROUND}${FOOD}
#if defined(BK_RIND)
${CRACK}
#endif
Lv lvAt(vec3 p, float px) {
  if (vec4(p, px) == lvKey) return lvLast;
  lvKey = vec4(p, px);
  Lv c = lvNew();
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
  vec2 pl = lvPlane(p), q = lvTurn(pl) * k;
#if defined(BK_CRUST)
  // (broad lumps; the scores in rows across the slab, each running out at its ends, its width wandering: a groove
  // with a torn floor, the ear a lip along one side; blisters; the crackle, short and broken, in the fine relief)
  float lump = dpLumps(p * k * 0.7, px * k * 0.7);
  float sv = q.y * 1.1 + 0.35 * vnoise3(vec3(q * 0.35, 1.0)), row = floor(sv), fs = sv - row - 0.5;
  float hr = hash31(vec3(row, 3.0, 7.0));
  float sx = q.x * 0.35 + 5.0 * hr, ft = fract(sx);
  float run = step(0.3, hash31(vec3(row, floor(sx), 9.0))) * smoothstep(0.0, 0.2, ft) * smoothstep(1.0, 0.8, ft);
  float w = (0.04 + 0.1 * uLvB.x) * (0.7 + 0.6 * vnoise3(vec3(q.x * 0.8, row, 2.0))) * run + 1e-3;
  float d = fs / w;
  float torn = dpGrit(p * k * 14.0, qpx * 14.0);
  float groove = run * dpSat(1.0 - abs(d)) * (0.75 + 0.5 * torn) * smoothstep(0.0, 0.5, w / max(qpx * 1.1, 1e-4));
  float ear = run * uLvB.x * exp(-lsq((fs - w - 0.035) / 0.045)) * (1.0 - smoothstep(0.0, 0.5, qpx * 1.1));
  vec4 B = dpCell4(p * k * 5.0 + 3.0);
  float blis = uLvB.y * smoothstep(0.42, 0.05, B.x) * step(0.4, B.z) * (0.6 + 0.4 * fract(B.z * 7.7)) * (1.0 - smoothstep(0.2, 0.6, qpx * 5.0));
  vec4 C = dpCellWarped(p + 2.0, k * 7.0);
  float crk = uLvB.z * (1.0 - smoothstep(0.0, 0.06 + qpx * 7.0, C.y - C.x)) * step(0.45, fract((C.z + C.w) * 7.3)) * (1.0 - smoothstep(0.1, 0.35, qpx * 7.0)) * (1.0 - smoothstep(0.0, 0.3, groove));
  c.a = smoothstep(0.0, 0.25, groove); c.b = ear; c.c = blis; c.e = vec3(crk, lump, d);
  c.h = vec2(0.55 + 1.1 * (lump - 0.5) - 0.7 * groove * (0.4 + uLvB.x) + 0.22 * ear + 0.25 * blis,
             0.5 + 0.3 * (mix(0.5, vnoise3(p * k * 30.0), 1.0 - smoothstep(0.25, 0.6, qpx * 30.0)) - 0.5) * (1.0 - 0.5 * groove) + 0.3 * groove * (torn - 0.5) - 0.3 * crk);
#elif defined(BK_LAMINATED)
  // (a croissant's top: a few broad segments, the turns of the rolled-up triangle of dough, wound across it and bowed
  // into crescents; each a fat rounded swell rising from the crease where it meets the next and leaning toward its
  // trailing edge, its width wandering. On that trailing flank, and less on the leading one, the dough's laminated
  // sheets come to the surface: many thin layers parted by the butter's steam, each a small step peeling a little
  // from the one under it, so the flank shows a run of fine lines parallel to the edge, some lifting further and
  // shattered into flakes; flakes lifting off the crest too; small blisters under the egg wash. The swells and
  // creases are broad enough for the baked relief to hold without stair-steps; the sheets and flakes, finer than its
  // texels, lie in the fine relief, drawn at full resolution where the march lands (Cauvain 2015 on lamination))
  float y = q.y * 0.5 - 0.055 * q.x * q.x + 0.3 * vnoise3(vec3(q * 0.3, 3.0)) + 0.04 * vnoise3(vec3(q * 2.0, 8.0));
  float row = floor(y), t = y - row;
  float hr = hash31(vec3(row, 3.0, 1.0));
  float sw = pow(sin(3.1416 * pow(t, 0.75 + 0.2 * hr)), 0.85);
  float dome = sw * (0.85 + 0.3 * hr) * (0.9 + 0.2 * vnoise3(vec3(q * 0.7, 5.0)));
  // (the sheets: on the trailing flank (t past the crest) and, fewer, on the leading one, counted from the crease)
  float trail = smoothstep(0.62, 0.82, t), lead = 1.0 - smoothstep(0.06, 0.2, t);
  float ns = 5.0 + 5.0 * uLvB.x + 2.0 * hr;
  float sv = (t > 0.5 ? (1.0 - t) : t) * ns * 2.4 + 0.7 * vnoise3(vec3(q.x * 0.9, row, 4.0)) + 0.25 * vnoise3(vec3(q * 3.0, 1.0));
  float keep = 1.0 - smoothstep(0.15, 0.45, qpx * ns);
  float saw = fract(sv), sid = floor(sv);
  float peel = hash31(vec3(sid, row, 7.0));
  float sheet = (trail + 0.6 * lead) * keep * uLvB.x;
  float step1 = sheet * (0.5 - 0.5 * cos(6.2832 * pow(saw, 0.7))) * (0.6 + 0.8 * peel);
  float edge = sheet * smoothstep(0.55, 0.0, abs(saw - 0.1) * 2.0);
  // (flakes: shattered pieces of the outer sheets, on the flanks and the crest, each lifted at its edge)
  vec2 fo;
  vec4 F = lvCell2(q * vec2(1.8, 3.2) + 2.0, fo);
  vec2 fa = lvRot(fo, 6.2832 * F.z) * vec2(1.0, 1.6);
  float fr = max(abs(fa.x), abs(fa.y)) * 0.8 + 0.25 * length(fa) + 0.12 * vnoise3(vec3(q * 6.0, 2.0));
  float fl = uLvB.y * step(0.6, fract(F.z * 5.3)) * smoothstep(0.36, 0.22, fr) * smoothstep(0.15, 0.5, dome) * (1.0 - smoothstep(0.2, 0.6, qpx * 3.0));
  float flEdge = fl * (1.0 - smoothstep(0.0, 0.08 + qpx * 3.0, 0.36 - fr));
  float blis = smoothstep(0.62, 0.9, vnoise3(p * k * 3.5 + 3.0)) * smoothstep(0.5, 0.9, sw) * (1.0 - smoothstep(0.2, 0.6, qpx * 3.5));
  c.a = dome; c.b = edge; c.c = fl; c.id = hr; c.e = vec3(flEdge, t, blis);
  c.h = vec2(0.06 + 0.8 * dome + 0.05 * (vnoise3(vec3(q * 0.6, 2.0)) - 0.5),
             0.45 + 0.35 * step1 + 0.25 * fl + 0.2 * flEdge + 0.1 * (dpGrit(p * k * 20.0, qpx * 20.0) - 0.5) + 0.15 * blis);
#elif defined(BK_CRUMB)
  // (holes of three sizes, the large few; stretched along the rise; each a cavity, the deepest wins)
  vec2 cq = q * vec2(1.0 - 0.35 * uLvB.z, 1.0);
  float wn = vnoise3(vec3(cq * 0.9, 1.0));
  vec2 wq = cq + 0.35 * vec2(wn, 1.0 - wn);
  float cav = 0.0, rim = 0.0;
  for (int i = 0; i < 2 * uDpOne; i++) {
    float fi = float(i), f = 1.0 + 2.2 * fi;
    vec4 H = dpCell4(vec3(wq * f + 0.3 * fi * vec2(1.7, 2.9), 3.0 + 5.0 * fi));
    float share = uLvB.x * (0.35 + 0.45 * fi);
    float r = (0.25 + 0.28 * fract(H.z * 7.3)) * (0.6 + 0.6 * uLvB.x);
    float on = step(1.0 - share, fract(H.z * 3.1)) * (1.0 - smoothstep(0.25, 0.7, qpx * f / r));
    float dd = H.x / r;
    float cv = on * sqrt(dpSat(1.0 - dd * dd)) * (1.0 - 0.25 * fi);
    rim = max(rim, on * smoothstep(1.15, 0.95, dd) * smoothstep(0.55, 0.95, dd));
    cav = max(cav, cv);
  }
  float fib = mix(0.5, vnoise3(vec3(q.x * 40.0, q.y * 16.0, 2.0)), 1.0 - smoothstep(0.2, 0.6, qpx * 40.0));
  c.a = cav; c.b = rim; c.e = vec3(fib, 0.0, 0.0);
  c.h = vec2(0.72 - 0.75 * cav + 0.05 * (vnoise3(vec3(q * 0.5, 7.0)) - 0.5),
             0.5 + 0.45 * (fib - 0.5) * (1.0 - cav) + 0.2 * (mix(0.5, vnoise3(p * k * 25.0), 1.0 - smoothstep(0.25, 0.6, qpx * 25.0)) - 0.5));
#elif defined(BK_BISCUIT)
  // (the docking holes on a grid, one a cell; low blisters between; sugar crystals on top)
  vec2 dq = pl * k, f = fract(dq) - 0.5;
  float rD = 0.05 + 0.07 * uLvB.x, rr = length(f);
  float hole = uLvB.x > 0.0 ? sqrt(dpSat(1.0 - lsq(rr / rD))) * (1.0 - smoothstep(0.3, 0.7, qpx / rD)) : 0.0;
  float ring = uLvB.x > 0.0 ? smoothstep(rD + 0.12, rD, rr) * (1.0 - hole) : 0.0;
  float lump = dpLumps(p * k * 0.9, px * k * 0.9);
  vec4 B = dpCell4(p * k * 1.6 + 1.0);
  float puff = uLvB.y * smoothstep(0.62, 0.05, B.x) * (0.5 + 0.5 * fract(B.z * 5.3)) * smoothstep(0.0, 0.2, rr - rD);
  vec4 S = dpCell4(p * k * 16.0 + 7.0);
  float sug = uLvB.z * smoothstep(0.3, 0.15, S.x) * step(0.6, S.z) * (1.0 - smoothstep(0.2, 0.6, qpx * 16.0));
  c.a = puff; c.b = ring; c.c = hole; c.id = S.z; c.e = vec3(sug, lump, 0.0);
  c.h = vec2(0.6 + 0.35 * (lump - 0.5) + 0.3 * puff - 0.6 * hole,
             0.5 + 0.4 * (mix(0.5, vnoise3(p * k * 14.0), 1.0 - smoothstep(0.25, 0.6, qpx * 14.0)) - 0.5) + 0.45 * sug);
#elif defined(BK_WAFFLE)
  // (square pockets between ridges, one a cell; ridge tops a little rounded; pocket floors puffed; syrup in some)
  vec2 dq = pl * k, cell = floor(dq), f = dq - cell - 0.5;
  float e = 0.5 - max(abs(f.x), abs(f.y));
  float rw = 0.05 + 0.1 * uLvB.y, wall = 0.05 + qpx;
  float ridge = 1.0 - smoothstep(rw, rw + wall, e);
  float cap = smoothstep(0.0, rw, e) * 0.5 + 0.5;
  float floorH = 0.08 * (1.0 - lsq(2.0 * max(abs(f.x), abs(f.y)))) + 0.06 * (vnoise3(vec3(dq * 2.0, 3.0)) - 0.5);
  float top = 0.95 - 0.05 * (1.0 - cap) + 0.03 * (vnoise3(vec3(dq * 3.0, 1.0)) - 0.5);
  float H = mix(0.5 - 0.48 * uLvB.x + floorH, top, ridge);
  float hc = hash31(vec3(cell, 4.0));
  float lv = 0.5 - 0.48 * uLvB.x + 0.25 + 0.2 * fract(hc * 7.0);
  float syrup = step(hc, uLvB.z) * step(H, lv);
  c.a = ridge; c.b = syrup; c.id = hc; c.e = vec3(e, floorH, 0.0);
  c.h = vec2(max(H, syrup * lv), 0.5 + (1.0 - syrup) * 0.35 * (dpGrit(p * k * 18.0, qpx * 18.0) - 0.5));
#elif defined(BK_RIND)
  // (lumps; the cloth's plain weave pressed in, faded where it held loosely; the mould's bloom a soft dusty film
  // over much of it, thicker in drifts, standing a little proud; colonies in round spots)
  float lump = dpLumps(p * k * 0.5, px * k * 0.5);
  float T = 16.0;
  float wg = vnoise3(vec3(q * 4.0, 3.0)) - 0.5;
  vec2 wq = lvTurn(pl) * k * T + 0.5 * vec2(vnoise3(vec3(q * 0.5, 1.0)), vnoise3(vec3(q * 0.5, 2.0))) + 0.2 * vec2(wg, -wg);
  vec2 ci = floor(wq), t = fract(wq) - 0.5;
  float over = mod(ci.x + ci.y, 2.0);
  float wv = over > 0.5 ? (1.0 - 4.0 * t.x * t.x) * (0.75 + 0.25 * cos(6.2832 * t.y)) : (1.0 - 4.0 * t.y * t.y) * (0.75 + 0.25 * cos(6.2832 * t.x));
  float cloth = uLvB.x * smoothstep(0.45, 0.8, vnoise3(p * k * 0.9 + 3.0) + 0.15 * wg) * (1.0 - smoothstep(0.2, 0.5, qpx * T));
  float mould = uLvB.y * smoothstep(0.3, 0.75, vnoise3(p * k * 1.1 + 9.0) + 0.35 * (vnoise3(p * k * 4.0) - 0.5) + 0.3 * wg);
  vec4 M = dpCell4(p * k * 5.0 + 5.0);
  float col = uLvB.w * smoothstep(0.3, 0.12, M.x) * step(0.72, M.z) * (1.0 - smoothstep(0.2, 0.6, qpx * 5.0));
  // (soft wrinkles where the rind shrank as it dried: long low ridges, wandering, across the turn; a few short
  // cracks in patches, from a crack net (glsl/crack.ts) whose later generation stays shut)
  float wr = 1.0 - lsq(2.0 * vnoise3(vec3(q.x * 0.9, q.y * 3.2, 7.0) + 0.6 * lump) - 1.0);
  float patchy = smoothstep(0.5, 0.7, vnoise3(vec3(q * 0.7, 6.0))), crk = 0.0;
  if (patchy * uLvB.z > 0.0) {
    vec4 N = ckNet(q * 1.2 + 4.0, 2.0, 0.0);
    float cw = 0.005 + 0.015 * uLvB.z * lump;
    crk = uLvB.z * patchy * smoothstep(cw + 0.015 + qpx * 1.2, cw * 0.3, N.x / 1.2) * (1.0 - smoothstep(0.15, 0.5, qpx * 2.0));
  }
  float fuzz = mix(0.5, vnoise3(p * k * 60.0), 1.0 - smoothstep(0.2, 0.6, qpx * 60.0));
  c.a = mould; c.b = col; c.c = crk; c.e = vec3(cloth * (wv - 0.5), lump, fuzz);
  c.h = vec2(0.5 + 0.6 * (lump - 0.5) + 0.25 * (wr - 0.5) - 0.3 * crk + 0.06 * mould + 0.1 * col,
             0.5 + 0.35 * cloth * (0.5 - wv) * (1.0 - mould) + 0.3 * (fuzz - 0.5) * max(mould, col) + 0.2 * (fuzz - 0.5));
#elif defined(BK_BLUE)
  // (crumbs of paste, each its own level and tilt; openings along the cell borders of a coarser net, some wide;
  // the mould in them and spreading out as veins)
  vec2 o;
  vec4 F = lvCell2(q * 1.6 + 0.35 * vec2(vnoise3(vec3(q, 1.0)), vnoise3(vec3(q, 4.0))), o);
  float a = 6.2832 * fract(F.z * 3.7);
  float crumb = uLvB.z * (0.3 * (F.z - 0.5) + 0.35 * dot(o, vec2(cos(a), sin(a))));
  float step0 = uLvB.z * (1.0 - smoothstep(0.0, 0.05 + qpx * 1.6, F.y - F.x));
  // (openings: irregular holes in some cells, their outlines warped; a few narrow fissures between)
  vec4 C = dpCellWarped(p + 7.0, k * 1.1);
  float keepC = step(1.0 - 0.75 * uLvB.y, fract(C.z * 6.1));
  float rC = (0.32 + 0.24 * fract(C.z * 9.7)) * (0.7 + 0.6 * vnoise3(p * k * 4.0 + 2.0));
  float hole = keepC * (1.0 - smoothstep(rC * 0.75, rC + 0.02 + qpx * 1.1, C.x));
  float gap = C.y - C.x;
  float fis = uLvB.y * step(0.7, fract((C.z + C.w) * 4.3)) * (1.0 - smoothstep(0.0, 0.025 + qpx * 1.1, gap));
  float cav = max(hole, fis);
  // (veins: the mould spreading out from the openings into the paste, and threads of it marbling through)
  float vn = 1.0 - abs(2.0 * vnoise3(p * k * 2.2 + 0.6 * vec3(vnoise3(p * k * 0.7), vnoise3(p * k * 0.7 + 3.0), 0.0)) - 1.0);
  float halo = keepC * (1.0 - smoothstep(rC, rC * 1.7, C.x + 0.08 * (vnoise3(p * k * 9.0) - 0.5)));
  float vein = uLvB.x * max(max(halo, 0.8 * fis), 0.85 * smoothstep(0.84, 0.96, vn));
  c.a = dpSat(cav); c.b = vein; c.c = step0; c.id = F.z; c.e = vec3(crumb, gap, 0.0);
  c.h = vec2(0.62 + 0.25 * crumb - 0.6 * dpSat(cav) - 0.05 * step0 + 0.12 * (vnoise3(vec3(q * 0.5, 9.0)) - 0.5),
             0.5 + 0.4 * (dpGrit(p * k * 16.0, qpx * 16.0) - 0.5) + 0.15 * vein * (vnoise3(p * k * 40.0) - 0.5));
#elif defined(BK_PARMESAN)
  // (a grana breaks granular, not flat: the face torn into rounded crumbly lumps of every size with sharp creases
  // between, as three octaves of billowed noise (|2n - 1|, each octave turned and stretched a little along the grain)
  // give, no cell outline to repeat; some lumps broken out to leave a hollow; a faint flaking along the grain; over
  // it fine crumbs and grit; the tyrosine crystals small white specks standing a little proud; pinholes)
  vec2 gq = q * vec2(0.8, 1.15) + 0.35 * vec2(vnoise3(vec3(q * 0.7, 1.0)), vnoise3(vec3(q * 0.7, 5.0)));
  float b1 = abs(2.0 * vnoise3(vec3(gq * 1.2, 1.0)) - 1.0), b2 = abs(2.0 * vnoise3(vec3(lvRot(gq, 0.7) * 2.6, 4.0)) - 1.0);
  float b3 = mix(0.5, abs(2.0 * vnoise3(vec3(lvRot(gq, 1.9) * 5.8, 7.0)) - 1.0), 1.0 - smoothstep(0.2, 0.6, qpx * 5.8));
  float lump = 0.5 * b1 + 0.32 * b2 + 0.18 * b3;
  float hollow = smoothstep(0.62, 0.78, vnoise3(vec3(gq * 0.9, 9.0))) * smoothstep(0.45, 0.2, b1);
  float flake = uLvB.x * 0.06 * sin(6.2832 * (gq.y * 1.7 + 0.6 * vnoise3(vec3(gq * 1.2, 4.0))));
  float crumb = b3;
  vec4 T = dpCell4(p * k * 9.0 + 2.0);
  float cr = uLvB.y * smoothstep(0.26, 0.14, T.x) * step(0.6, T.z) * step(T.z, 0.97) * (1.0 - smoothstep(0.2, 0.6, qpx * 9.0));
  float pin = smoothstep(0.18, 0.1, T.x) * step(0.97, T.z) * (1.0 - smoothstep(0.2, 0.6, qpx * 9.0));
  float facet = uLvB.x * (lump - 0.45 - 0.35 * hollow) + flake;
  c.a = cr; c.b = hollow; c.c = pin; c.id = T.z; c.e = vec3(lump, b2, crumb);
  c.h = vec2(0.5 + 0.8 * facet + 0.08 * (vnoise3(vec3(q * 0.4, 3.0)) - 0.5),
             0.5 + 0.3 * (crumb - 0.5) + 0.3 * (mix(0.5, vnoise3(p * k * 25.0), 1.0 - smoothstep(0.25, 0.6, qpx * 25.0)) - 0.5) + 0.3 * cr - 0.5 * pin);
#endif
  lvLast = c;
  return c;
}
vec2 lvHeight(vec3 p, float px) { return lvAt(p, px).h; }
`;

/** Solid lvColour(p, px, crevice, n, v): the colour, roughness and metal at p, and the glint. */
export const BAKERY_COLOUR = /* glsl */ `
Solid lvColour(vec3 p, float px, float crevice, vec3 n, vec3 v) {
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
  Lv c = lvAt(p, px);
  Solid s = solidInit(uLvK0, uLvC.x);
  vec2 q = lvTurn(lvPlane(p)) * k;
  float tone = vnoise3(p * k * 1.3 + 7.0) - 0.5;
  float fine = mix(0.5, vnoise3(p * k * 40.0), 1.0 - smoothstep(0.2, 0.6, qpx * 40.0)) - 0.5;
  float dust = 0.0;
#if defined(BK_CRUST)
  // (browned most on the lumps' tops, the ear and the blisters; the bloom inside the cut paler; crackle lines
  // a shade lighter, the inner crust showing; floured in patches)
  float b = uLvA.z * (1.0 + 0.7 * (c.e.y - 0.5) + 0.5 * c.b + 0.45 * c.c + 0.15 * tone * var + 0.12 * fine);
  b = mix(b, uLvA.z * (0.25 + 0.3 * smoothstep(0.5, 1.0, abs(c.e.z))), c.a);
  vec3 col = fdBake(b - 0.25 * c.e.x);
  s.color = col * (1.0 - 0.25 * crevice);
  s.rough = mix(uLvC.x, 0.85, c.a);
  dust = fdDust(p, c.h.x, crevice, px);
#elif defined(BK_LAMINATED)
  // (egg wash glossy and deepest brown on the crests, fading to pale gold down into the creases where the heat reached
  // less and the wash ran thin, and matte there; each sheet's edge on the flanks a fine darker line with the dough
  // paler between; the flakes' rims browner and their undersides pale)
  float b = uLvA.z * (0.3 + 0.85 * smoothstep(0.1, 0.95, c.a) + 0.15 * tone * var + 0.08 * fine) + 0.12 * c.b - 0.12 * c.c + 0.12 * c.e.x + 0.08 * c.e.z;
  s.color = fdBake(b) * (1.0 - 0.3 * crevice) * (1.0 - 0.1 * c.b);
  s.rough = mix(0.8, uLvC.x * 0.8, uLvB.z * smoothstep(0.45, 0.9, c.a) * (1.0 - 0.6 * c.c));
  dust = fdDust(p, c.h.x, crevice, px);
#elif defined(BK_CRUMB)
  // (creamy crumb; the holes' walls a shade darker and glossy where the starch gelatinised; the odd speck of bran)
  vec3 col = uLvK0 * (1.0 + 0.12 * tone * var + 0.12 * (c.e.x - 0.5));
  col = mix(col, uLvK1, 0.6 * smoothstep(0.1, 0.8, c.a));
  float bran = smoothstep(0.9, 0.97, c.e.x + 0.4 * fine);
  col = mix(col, uLvK2, 0.6 * bran * (1.0 - c.a));
  s.color = col;
  s.rough = mix(uLvC.x, mix(0.75, 0.22, uLvB.y), max(smoothstep(0.05, 0.4, c.a), 0.6 * c.b));
#elif defined(BK_BISCUIT)
  // (golden, browner on the blisters and round each hole's rim; the holes' insides paler; sugar white, glinting)
  float b = uLvA.z * (0.6 + 0.9 * c.a + 0.4 * c.b + 0.4 * (c.e.y - 0.5) + 0.25 * tone * var + 0.15 * fine);
  b *= 1.0 - 0.55 * c.c;
  vec3 col = fdBake(b) * (1.0 - 0.2 * crevice);
  col = mix(col, vec3(0.95, 0.93, 0.88), 0.85 * smoothstep(0.1, 0.5, c.e.x));
  s.color = col;
  s.rough = mix(uLvC.x, 0.3, smoothstep(0.1, 0.5, c.e.x));
  float fz = fract(c.id * 9.7);
  lvGn = normalize(n + 1.2 * (fract(fz * vec3(17.1, 31.7, 47.3)) - 0.5));
  lvGlint = uLvC.z * smoothstep(0.1, 0.5, c.e.x) * step(0.4, fz);
  dust = fdDust(p, c.h.x, crevice, px);
#elif defined(BK_WAFFLE)
  // (the ridges darkest where they met the iron; the pockets golden, paler toward their middles; syrup amber,
  // clear and glossy, darker where deep; icing sugar)
  float b = uLvA.z * (0.95 + 0.3 * c.a + 0.2 * smoothstep(0.35, 0.15, c.e.x) + 0.2 * tone * var + 0.12 * fine);
  vec3 col = fdBake(b) * (1.0 - 0.2 * crevice);
  vec3 syr = vec3(0.42, 0.16, 0.03) * (0.7 + 0.6 * smoothstep(0.2, 0.0, c.e.x));
  s.color = mix(col, syr, c.b);
  s.rough = mix(uLvC.x, 0.06, c.b);
  dust = fdDust(p, c.h.x, crevice, px) * (1.0 - c.b);
#elif defined(BK_RIND)
  // (the rind tan, mottled ochre and brown; the weave's threads a shade darker; cracks dark; the bloom grey-white,
  // the colonies blue-green with paler rims)
  vec3 col = uLvK0 * (1.0 + 0.25 * tone * var + 0.18 * (c.e.y - 0.5) + 0.1 * fine);
  col *= 1.0 - 0.1 * c.e.x;
  col = mix(col, col * 0.35, c.c);
  col = mix(col, uLvK1 * (0.85 + 0.3 * c.e.z), smoothstep(0.0, 0.8, c.a) * (0.75 + 0.25 * c.e.z));
  col = mix(col, mix(uLvK2, uLvK1, 0.4 * smoothstep(0.6, 1.0, c.e.z)), c.b);
  s.color = col * (1.0 - 0.25 * crevice);
  s.rough = mix(uLvC.x, 0.95, max(c.a, c.b));
#elif defined(BK_BLUE)
  // (ivory paste, each crumb a shade apart; the mould blue-green, speckled, darkest deep in the openings)
  vec3 col = uLvK0 * (1.0 + 0.1 * tone * var + 0.06 * (fract(c.id * 7.3) - 0.5) + 0.08 * fine);
  float sp = mix(0.5, vnoise3(p * k * 30.0), 1.0 - smoothstep(0.2, 0.6, qpx * 30.0));
  vec3 mould = mix(uLvK1, uLvK2, smoothstep(0.35, 0.75, sp));
  col = mix(col, mould, dpSat(c.b * (0.8 + 0.7 * sp)));
  col = mix(col, uLvK2 * 0.6, c.a);
  s.color = col * (1.0 - 0.2 * crevice);
  s.rough = mix(uLvC.x, 0.85, c.b);
#elif defined(BK_PARMESAN)
  // (pale straw, warmer and a shade deeper down in the hollows between lumps, the tops of the lumps and crumbs a
  // little paler and drier; each lump a shade apart; crystals white, glinting)
  vec3 col = uLvK0 * (1.0 + 0.08 * tone * var + 0.06 * (c.e.y - 0.5) + 0.05 * fine);
  col = mix(col, col * vec3(1.0, 0.9, 0.72), 0.6 * smoothstep(0.3, 0.05, c.e.x) + 0.4 * c.b);
  col = mix(col, uLvK2, 0.12 * smoothstep(0.5, 1.0, c.e.z));
  col = mix(col, uLvK1, c.a);
  col *= 1.0 - 0.5 * c.c;
  s.color = col * (1.0 - 0.3 * crevice);
  s.rough = mix(uLvC.x, 0.45, c.a);
  float fz = fract(c.id * 11.3);
  lvGn = normalize(n + 1.1 * (fract(fz * vec3(17.1, 31.7, 47.3)) - 0.5));
  lvGlint = uLvC.z * smoothstep(0.2, 0.6, c.a) * step(0.35, fz);
#endif
  // (a dusting of flour or icing sugar over it all: matte)
  s.color = mix(s.color, uLvK3 * (0.92 + 0.16 * fine), dust);
  s.rough = mix(s.rough, 0.95, dust);
  return s;
}
`;
