// Thick and wet skins and sea creatures: an elephant's or a rhino's wrinkled hide, a shark's denticles, an octopus's
// skin, a starfish's back, a sea urchin's test and a sponge. Worked out in the object's own coordinates (LIVING,
// NOISE3 and the depth layer's DEPTH_PARS first), their relief drawn by the shared depth layer.
// Uniforms (living/material.ts): uLvA (features per unit, variation), uLvB (the kind's four fields, hide/params.ts),
// uLvC (roughness, translucency), uLvD (direction as cos, sin); colours uLvK0 (the body) to uLvK3.
// One define names the kind: LV_WRINKLE, LV_DENTICLE, LV_OCTOPUS, LV_STARFISH, LV_URCHIN, LV_SPONGE.
// Nothing is laid on an even lattice that shows: cells are jittered and warped, rows wander.
//
// The kinds and where their looks come from:
//  - Wrinkled hide (elephant, rhino): a network of deep channels, as the African elephant's skin cracks in bending
//    where its outer layer is thick and curved (Martins et al., "Locally-curved geometry generates bending cracks in
//    the African elephant skin", Nature Communications 2018), the net laid in generations as a crack net is
//    (glsl/crack.ts) over a domain squeezed along the skin's run, so its long channels follow one direction; fine
//    cross-wrinkles inside each island; broad folds across the direction of movement; dried mud and dust left in the
//    channels (the elephant keeps it there to cool); sparse bristles. A rhino's hide is thicker: deep folds, coarse
//    rounded tubercles packed between them, the crease net shallow and few.
//  - Shark skin: placoid scales (dermal denticles), each a small enamel crown on a stalk, pointing tailward, its crown
//    ribbed with three to five ridges along the flow and ending in points, set in staggered, overlapping rows (Reif,
//    "Squamation and ecology of sharks", Courier Forschungsinstitut Senckenberg 1985; the riblets as Dean & Bhushan,
//    "Shark-skin surfaces for fluid-drag reduction", Phil. Trans. R. Soc. A 2010). Dark above, pale below
//    (countershading); healed scars paler.
//  - Octopus skin: soft papillae of every size, raised and lowered at will; fine wrinkles; chromatophores, small sacs
//    of red, brown and yellow pigment spread as dots of differing size over a pale ground, with white leucophore
//    spots (Messenger, "Cephalopod chromatophores: neurobiology and natural history", Biol. Rev. 2001); wet.
//  - Starfish (aboral surface, as Asterias): a net of calcite ossicles under the skin, bearing blunt white-tipped
//    spines and tubercles at its nodes, with soft gill papulae in the meshes (Hyman, "The Invertebrates, vol. IV:
//    Echinodermata", 1955).
//  - Sea urchin test (the skeleton, its spines shed): ten bands from mouth to apex, five broad interambulacra with
//    columns of large tubercles (a ball on a boss in a smooth sunken areole) and smaller ones between, five narrow
//    ambulacra with arcs of paired pores for the tube feet (Smith, "Echinoid palaeobiology", 1984). The bands are
//    laid out in a Mercator chart of the ball (x the longitude, y ln tan of hw2 the polar angle), in which plates
//    of a fixed size shrink toward the poles as a test's do.
//  - Sponge (a bath sponge, Spongia): an open, springy skeleton of spongin fibres round pores of every size, the
//    large exhalant oscula scattered over it (Bergquist, "Sponges", 1978): Worley cells as the pores, the fibre
//    walls between.
// Written for this project from the sources cited; no third-party shader code.

import { LIVING } from './living';
import { CRACK } from './crack';

/** Lv lvAt(p, px): the kind's shapes, kept for the colour; lvHeight. */
export const HIDE_HEIGHT = /* glsl */ `${LIVING}
#if defined(LV_WRINKLE)
${CRACK}
#endif
Lv lvAt(vec3 p, float px) {
  if (vec4(p, px) == lvKey) return lvLast;
  lvKey = vec4(p, px);
  Lv c = lvNew();
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
#if defined(LV_WRINKLE)
  vec2 q = lvTurn(lvPlane(p)) * k;
  float wn = vnoise3(vec3(q * 0.9, 3.0)), wm = vnoise3(vec3(q * 0.9, 7.0));
  float keep = 1.0 - smoothstep(0.2, 0.6, qpx * 0.5), keepB = 1.0 - smoothstep(0.15, 0.5, qpx * 3.0);
  float keepC = 1.0 - smoothstep(0.1, 0.3, qpx * 7.0);
  float ffv = q.x * 0.22 + 1.1 * vnoise3(p * 1.3);
  float ff = fract(ffv), fold = smoothstep(0.0, 0.3, min(ff, 1.0 - ff) * 2.0);
  float cr = uLvB.x, bristle = 0.0, tub = 0.0, creaseA, creaseB, dome, hatch;
  if (uLvB.w <= 0.0) {
    // (an elephant's: wrinkles at three scales. The deep ones two families of long grooves crossing at an angle, so
    // they part the skin into rhombic islands, as on an elephant's trunk and legs, where the skin is folded both ways
    // as it bends (Martins et al. 2018); each groove wanders (its phase warped by a slow noise), its spacing varies,
    // and it deepens and fades along its length (a noise that runs on smoothly from groove to groove, so nothing
    // jumps between them), so islands merge where one fades and no
    // lattice shows. Each island a pillow, its shoulder rounded and its top flat. A finer family runs with the
    // first, shallower; inside the islands a fine cross-hatch of shallow creases, as on the back of a hand; sparse
    // stiff bristles, dark and long enough to be seen. No cell search: cheaper than the crack net)
    vec2 qa = q + 0.55 * vec2(vnoise3(vec3(q * 0.45, 11.0)), vnoise3(vec3(q * 0.45, 13.0)));
    float uA = dot(qa, vec2(0.6, 0.8)) + 0.5 * wn, uB = dot(qa, vec2(0.6, -0.8)) * 1.15 + 0.5 * wm, uC = qa.x * 2.3 + 0.8 * wn;
    float dA = abs(fract(uA) - 0.5), dB = abs(fract(uB) - 0.5), dC = abs(fract(uC) - 0.5);
    float eA = smoothstep(0.25, 0.55, vnoise3(vec3(qa * 0.6, uA * 0.8 + 1.0)));
    float eB = smoothstep(0.25, 0.55, vnoise3(vec3(qa * 0.6, uB * 0.8 + 40.0)));
    float eC = smoothstep(0.45, 0.7, vnoise3(vec3(qa * 0.8, uC * 0.8 + 80.0)));
    float w1 = 0.17 + 0.06 * var * wn;
    float gA = eA * lsq(1.0 - smoothstep(0.0, w1 + qpx, 0.5 - dA)), gB = eB * lsq(1.0 - smoothstep(0.0, w1 + qpx * 1.15, 0.5 - dB));
    creaseA = max(gA, gB) * keep;
    creaseB = eC * lsq(1.0 - smoothstep(0.0, 0.18 + qpx * 2.3, 0.5 - dC)) * keepB * (1.0 - creaseA);
    float dmin = min(min(0.5 - dA + 0.5 * (1.0 - eA), 0.5 - dB + 0.5 * (1.0 - eB)), (0.5 - dC) / 2.3 + 0.5 * (1.0 - eC));
    dome = 1.0 - lsq(1.0 - smoothstep(0.0, 0.36, dmin));
    float g1 = 2.0 * vnoise3(vec3(q * 2.0, 4.0)), g2 = 2.0 * vnoise3(vec3(q * 2.0, 8.0));
    float h1 = q.x * 3.8 + q.y * 2.6 + g1, h2 = q.x * 3.8 - q.y * 2.6 + g2;
    // (short creases, each family broken into dashes by a noise of its own, so they cross in small diamonds rather
    // than running on as contour lines)
    float da = smoothstep(0.45, 0.65, vnoise3(vec3(q * 2.6, 21.0))), db = smoothstep(0.45, 0.65, vnoise3(vec3(q * 2.6, 27.0)));
    hatch = (lsq(lsq(1.0 - abs(sin(3.1416 * h1)))) * da + lsq(lsq(1.0 - abs(sin(3.1416 * h2)))) * db)
          * smoothstep(0.04, 0.14, dmin) * keepC;
    vec2 o;
    vec4 S = lvCell2(q * 0.8 + 4.0, o);
    vec2 ob = lvRot(o, 1.6 * (S.z - 0.5));
    float bt = dpSat((ob.x + 0.3) / 0.36);
    bristle = step(0.95, fract(S.z * 7.7)) * (1.0 - smoothstep(0.022 * (1.0 - 0.7 * bt), 0.022 * (1.0 - 0.7 * bt) + 0.02 + qpx, abs(ob.y + 0.06 * lsq(ob.x / 0.3)))) * step(0.0, ob.x + 0.3) * step(ob.x, 0.06) * keepB;
  } else {
    // (a rhino's: thick armour parted into big plates by a few deep folds, the plates Worley cells a few times larger
    // than an elephant's islands, with wandering walls; each fold a broad rounded
    // valley, each plate swelling a little over it; inside a plate fine irregular creases, some walls of finer
    // Worley cells opened, shallow; and small low tubercles, soft bumps rising out of the skin with
    // no groove round them, so no dark outline rings each (the Indian rhino's studded plates, Laurie, Lang & Groves,
    // "Rhinoceros unicornis", Mammalian Species 211, 1983))
    // (the plates as Worley cells, F2 - F1 halved standing in for the distance to their wall, and the cell across
    // it guessed from a hash of the two distances: cheaper than the power diagram, and the wander hides the
    // difference)
    vec2 o;
    vec4 P = lvCell2(q * 0.45 + 0.35 * vec2(wn, wm), o);
    P = vec4(0.5 * (P.y - P.x), 0.0, P.z, fract(P.z * 31.7 + 0.5));
    // (where two plates meet one overlaps the other: its edge stays high to a short drop, a lip, while the plate
    // under it dips gradually into the fold)
    float over = step(P.w, P.z);
    creaseA = mix(lsq(1.0 - smoothstep(0.0, 0.22 + qpx * 0.45, P.x)), 1.0 - smoothstep(0.0, 0.035 + qpx * 0.45, P.x), over) * keep;
    dome = 1.0 - lsq(1.0 - smoothstep(0.0, 0.2, P.x));
    // (Worley's F2 - F1 for the fine creases: a cheaper search than the plates')
    vec2 fo;
    vec4 F = lvCell2(q * 1.5 + 0.25 * vec2(wm, wn), fo);
    creaseB = 0.6 * (1.0 - smoothstep(0.0, 0.08 + qpx * 3.0, F.y - F.x)) * step(0.45, fract(F.z * 7.3)) * keepB * smoothstep(0.05, 0.2, P.x);
    vec4 T = dpCell4(p * k * 2.6 + 1.0);
    tub = uLvB.w * lsq(dpSat(1.0 - lsq(T.x / (0.42 + 0.12 * fract(T.z * 5.3))))) * (0.55 + 0.45 * fract(T.z * 3.7)) * (1.0 - smoothstep(0.2, 0.6, qpx * 2.6)) * smoothstep(0.03, 0.15, P.x);
    hatch = 0.0;
  }
  c.a = creaseA; c.b = max(creaseB, 0.5 * hatch); c.c = bristle; c.id = 0.0; c.e = vec3(fold, dome, tub);
  c.h = vec2(0.5 + 0.55 * uLvB.y * (fold - 0.7) + 0.18 * dome - 0.4 * cr * creaseA + 0.07 * tub,
             0.55 - 0.35 * cr * creaseB - 0.12 * hatch + 0.4 * tub);
#elif defined(LV_DENTICLE)
  // (rows across the flow, staggered by hw2 a crown and wandering; each crown leaf-shaped, pointing along +x of the
  // turned plane, overlapping the one behind; searched over its own cell and the one ahead)
  vec2 q = lvTurn(lvPlane(p)) * k + 0.6 * vec2(vnoise3(p * 3.0), vnoise3(p * 3.0 + 4.0));
  float keep = 1.0 - smoothstep(0.15, 0.5, qpx);
  float best = -1e9, s = 0.0, t = 0.0, id = 0.0;
  for (int j = 0; j < 3; j++) {
    float row = floor(q.y / 0.8);
    float r = row + float(j - 1);
    float stag = 0.5 * mod(r, 2.0) + 0.2 * (hash31(vec3(r, 2.0, 5.0)) - 0.5);
    float col = floor(q.x - stag);
    for (int i = 0; i < 2; i++) {
      float cc = col - float(i);
      vec3 h = vec3(hash31(vec3(r, cc, 1.0)), hash31(vec3(r, cc, 2.0)), hash31(vec3(r, cc, 3.0)));
      vec2 b = vec2(cc + stag + 0.15 * (h.x - 0.5), (r + 0.5) * 0.8 + 0.12 * (h.y - 0.5));
      vec2 o = lvRot(q - b, (h.z - 0.5) * 0.35 * var);
      float u = o.x / 1.25 + 0.05, w = 0.46 * sqrt(max(0.0, u)) * (1.0 - u * u * 0.6);
      if (u <= 0.0 || u >= 1.0 || abs(o.y) > w) continue;
      float key = b.x;
      if (key <= best) continue;
      best = key; s = u; t = o.y / w; id = h.z;
    }
  }
  float on = step(-1e8, best);
  // (the crown's ridges along the flow, three to five by crown, ending in the points of the trailing edge)
  float nr = 3.0 + floor(id * 2.99);
  float rib = lsq(cos(t * 3.1416 * nr * 0.5)) * keep;
  c.a = on; c.b = s; c.c = rib; c.id = id;
  c.h = vec2(0.5 + 0.1 * (vnoise3(p * 1.5) - 0.5), mix(0.2, 0.45 + 0.4 * s * (1.0 - t * t) + 0.25 * uLvB.x * rib * s, on * keep + (1.0 - keep) * 0.6));
#elif defined(LV_OCTOPUS)
  // (papillae of mixed size: a scatter of large soft cones, each rising out of the skin with no edge round it;
  // the common middling ones, each its own size, a few tall; fine wrinkles running every way, the level lines
  // of a noise's ridges; the skin folding loosely)
  vec4 A = dpCellWarped(p, k), L = dpCell4(p * k * 0.42 + 7.0);
  float tall = step(0.88, fract(A.z * 7.3));
  float pa = pow(dpSat(1.0 - A.x / (0.3 + 0.18 * fract(A.z * 3.1))), 2.0 + 0.8 * tall) * (0.5 + 0.6 * fract(A.z * 5.7) + 0.5 * tall);
  float pb = 0.0;
  float pl = step(0.45, fract(L.z * 3.3)) * lsq(dpSat(1.0 - lsq(L.x / (0.42 + 0.1 * fract(L.z * 9.1))))) * (0.6 + 0.4 * fract(L.z * 5.1));
  float wr = vnoise3(p * k * 0.55 + 2.0);
  float wrinkle = lsq(1.0 - abs(2.0 * wr - 1.0)) * (1.0 - smoothstep(0.2, 0.6, qpx * 1.5));
  c.a = max(pa, pl); c.b = pb; c.id = A.z; c.c = wrinkle;
  c.h = vec2(0.5 + 0.12 * (vnoise3(p * 1.7) - 0.5) + 0.4 * uLvB.x * (pa - 0.2) + 0.7 * uLvB.x * pl - 0.12 * uLvB.w * wrinkle, 0.5 + 0.4 * uLvB.x * pb - 0.3 * uLvB.w * wrinkle);
#elif defined(LV_STARFISH)
  // (the ossicles' net: walls along the cells' borders; at its nodes (where three cells meet, F3 close to F1 is not
  // available, so: the nearest point of a second, coarser set) the spines; papulae in the meshes)
  vec4 A = dpCellWarped(p, k);
  float keep = 1.0 - smoothstep(0.2, 0.6, qpx);
  float net = (1.0 - smoothstep(0.0, 0.16 + qpx, A.y - A.x)) * keep;
  vec4 S = dpCell4(p * k * 1.1 + 7.0);
  float r = 0.24 + 0.12 * fract(S.z * 5.3) * var;
  float spine = step(0.25, fract(S.z * 9.1)) * pow(dpSat(1.0 - S.x / r), 0.7) * (1.0 - smoothstep(0.3, 0.8, qpx * 1.1));
  vec4 P = dpCell4(p * k * 5.0 + 1.0);
  float pap = sqrt(dpSat(1.0 - P.x / 0.42)) * (1.0 - net) * (1.0 - smoothstep(0.2, 0.6, qpx * 5.0));
  c.a = net; c.b = spine; c.c = pap; c.id = A.z;
  c.h = vec2(0.5 + 0.2 * (vnoise3(p * 1.4) - 0.5) + 0.18 * uLvB.y * net + 0.75 * uLvB.x * spine, 0.4 + 0.3 * uLvB.z * pap + 0.1 * (vnoise3(p * k * 8.0) - 0.5));
#elif defined(LV_URCHIN)
  // (longitude and the Mercator latitude; ten bands, the ambulacra a third as wide as the interambulacra)
  vec3 d = normalize(p + vec3(0.0, 1e-4, 0.0));
  float lon = atan(d.z, d.x) / 6.2832 + 0.5, phi = acos(clamp(d.y, -0.999, 0.999));
  float mer = log(tan(0.5 * clamp(phi, 0.03, 3.11)));
  float band = lon * 5.0, bi = floor(band), bf = fract(band);
  // (bf: 0 to 0.25 ambulacrum, 0.25 to 1 interambulacrum, two columns of plates)
  float amb = step(bf, 0.25);
  float W = 6.2832 / 5.0;
  float keep = 1.0 - smoothstep(0.2, 0.6, px * k * 4.0);
  float tub = 0.0, are = 0.0, pore = 0.0, sec = 0.0, sut = 0.0;
  if (amb > 0.5) {
    // (arcs of pore pairs near each edge of the ambulacrum, small tubercles down its middle)
    float x = (bf / 0.25) * W * 0.25, y = mer;
    float rows = y * k * 2.2;
    float ry = fract(rows) - 0.5;
    float ex = min(x, W * 0.25 - x);
    float pp = (1.0 - smoothstep(0.012, 0.022, length(vec2(ex - 0.035 - 0.012 * abs(ry), ry / (k * 2.2))))) + (1.0 - smoothstep(0.012, 0.022, length(vec2(ex - 0.065 - 0.012 * abs(ry), ry / (k * 2.2)))));
    pore = min(pp, 1.0) * keep;
    vec2 tc = vec2(x - W * 0.125, (fract(y * k * 1.1) - 0.5) / (k * 1.1));
    sec = (1.0 - smoothstep(0.012, 0.03, length(tc))) * keep;
    sut = (1.0 - smoothstep(0.0, 0.006 + px, ex)) * keep;
  } else {
    // (two columns of plates, a zigzag suture between; each plate a large tubercle in its areole)
    float x = (bf - 0.25) / 0.75 * W * 0.75, hw2 = W * 0.375, colf = step(hw2, x);
    float xl = x - colf * hw2 - hw2 * 0.5;
    float ys = mer * k * 0.95 + colf * 0.5;
    float yr = (fract(ys) - 0.5) / (k * 0.95);
    float rr = length(vec2(xl, yr));
    float R = min(hw2, 1.0 / (k * 0.95)) * 0.5;
    tub = (1.0 - smoothstep(R * 0.22, R * 0.3, rr)) + 0.6 * smoothstep(R * 0.7, R * 0.3, rr);
    are = smoothstep(R * 0.62, R * 0.45, rr) * (1.0 - smoothstep(R * 0.3, R * 0.4, rr));
    vec2 sc = vec2(xl, yr) * 6.0 / R;
    vec2 si = floor(sc);
    float sh = hash31(vec3(si, bi + colf * 7.0));
    sec = (1.0 - smoothstep(0.18, 0.32, length(fract(sc) - 0.5 - 0.3 * (vec2(sh, fract(sh * 7.1)) - 0.5)))) * step(0.85, rr / R) * keep;
    float zig = abs(x - hw2) - 0.01 * abs(fract(ys) - 0.5);
    sut = max(1.0 - smoothstep(0.0, 0.006 + px, zig), 1.0 - smoothstep(0.0, 0.03 + px * k, 0.5 - abs(fract(ys) - 0.5))) * keep;
  }
  float poles = smoothstep(0.25, 0.05, min(phi, 3.1416 - phi));
  c.a = tub * (1.0 - poles); c.b = pore; c.c = sec; c.id = bi; c.e = vec3(are, sut, amb);
  c.h = vec2(0.5 + 0.08 * (vnoise3(p * 2.0) - 0.5) + 0.45 * uLvB.x * c.a - 0.2 * are * (1.0 - poles),
             0.5 - 0.5 * uLvB.y * pore + 0.35 * sec - 0.2 * uLvB.z * sut + 0.08 * (vnoise3(p * k * 12.0) - 0.5) * keep);
#elif defined(LV_SPONGE)
  // (pores of two unrelated sizes in warped cells; a few large oscula; spongin fibres between, their surface fuzzy)
  vec4 A = dpCellWarped(p, k), B = dpCell4(p * k * 2.4 + 9.0);
  float ra = 0.42 + 0.2 * fract(A.z * 7.7) * var, rb = 0.38 + 0.15 * fract(B.z * 3.3);
  float holeA = smoothstep(ra, ra * 0.45, A.x) * step(0.1, fract(A.z * 4.1));
  float holeB = smoothstep(rb, rb * 0.4, B.x) * (1.0 - smoothstep(0.2, 0.6, qpx * 2.4));
  vec4 O = dpCell4(p * k * 0.22 + 3.0);
  float osc = step(fract(O.z * 5.9), 0.35 * uLvB.y) * smoothstep(0.3, 0.12, O.x);
  float fib = mix(0.5, vnoise3(p * k * 9.0), 1.0 - smoothstep(0.2, 0.6, qpx * 9.0));
  float hole = max(max(holeA, 0.8 * holeB) * uLvB.x, osc);
  c.a = hole; c.b = osc; c.c = fib; c.id = A.z;
  c.h = vec2(0.55 + 0.35 * (dpLumps(p * 0.8, px) - 0.5) - 0.6 * hole, 0.5 + 0.35 * uLvB.z * (fib - 0.5) - 0.3 * holeB);
#endif
  lvLast = c;
  return c;
}
vec2 lvHeight(vec3 p, float px) { return lvAt(p, px).h; }
`;

/** Solid lvColour(p, px, crevice, n, v): the colour, roughness and metal at p. */
export const HIDE_COLOUR = /* glsl */ `
Solid lvColour(vec3 p, float px, float crevice, vec3 n, vec3 v) {
  float k = uLvA.x, var = uLvA.y;
  Lv c = lvAt(p, px);
  Solid s = solidInit(uLvK0, uLvC.x);
#if defined(LV_WRINKLE)
  // (grey, in broad soft patches; the channels darker, the fine creases only a little; dried mud caked in the
  // channels and dusting the folds' hollows, pale and matt; the islands' tops a little rubbed, paler and smoother; a
  // rhino's tubercles no darker round their feet; the bristles near black)
  float tone = 1.0 + 0.14 * var * (vnoise3(p * 3.1 + 2.0) - 0.5) + 0.12 * (vnoise3(p * 1.1) - 0.5);
  vec3 col = uLvK0 * tone * (0.88 + 0.16 * c.e.y);
  col = mix(col, uLvK1, 0.7 * c.a + 0.25 * c.b);
  float mud = uLvB.z * smoothstep(0.35, 0.75, max(c.a, 0.5 * c.b) * 0.8 + (1.0 - c.e.x) * 0.5 + 0.6 * (vnoise3(p * 2.3 + 4.0) - 0.5));
  col = mix(col, uLvK2 * (0.85 + 0.25 * vnoise3(p * k * 3.0)), mud);
  col = mix(col, uLvK0 * 1.1, 0.25 * c.e.z);
  col = mix(col, uLvK1 * 0.35, 0.9 * c.c);
  s.color = col * (0.85 + 0.25 * crevice);
  s.rough = mix(uLvC.x - 0.1 * c.e.y, 0.95, mud);
#elif defined(LV_DENTICLE)
  // (countershading: the back's colour above, the belly's below, the line between soft and wandering; the crowns a
  // shade paler on their ridges, the gaps between darker; healed scars as pale streaks)
  float belly = smoothstep(0.05, -0.2, p.y + 0.12 * (vnoise3(p * 2.0) - 0.5)) * uLvB.z;
  vec3 col = mix(uLvK0, uLvK1, belly) * (0.92 + 0.12 * vnoise3(p * 0.9));
  col *= 0.8 + 0.2 * c.a + 0.12 * c.c * c.a;
  vec2 q = lvTurn(lvPlane(p));
  float sc = vnoise3(vec3(q.x * 0.6, q.y * 7.0, 3.0)) + 0.5 * vnoise3(p * 3.0);
  float scar = uLvB.y * smoothstep(0.86, 0.95, sc) * smoothstep(0.4, 0.6, vnoise3(p * 0.7 + 9.0));
  col = mix(col, uLvK2, scar * 0.8);
  s.color = col * (0.85 + 0.25 * crevice);
  s.rough = uLvC.x + 0.15 * (1.0 - c.a);
#elif defined(LV_OCTOPUS)
  // (Messenger 2001: the skin's ground is pale (leucophores and iridophores beneath); over it lie thousands of
  // chromatophores, tiny elastic sacs of yellow, red and brown-black pigment, each opened or shut by its own muscles.
  // Shut, a sac is a speck; opened, a disc; where a patch of them opens together the skin darkens there in a mottle.
  // So: a pale ground; a dense speckle of the three pigments at two sizes, each sac's size set by how open its patch
  // is; mottled patches where they open together; the papillae's tips stretched a little paler; wet over all)
  float open = uLvB.y * smoothstep(0.2, 0.85, 0.65 * vnoise3(p * 1.3 + 3.0) + 0.35 * vnoise3(p * 4.0 + 9.0));
  float keep = 1.0 - smoothstep(0.2, 0.6, px * k * 5.0);
  vec4 ch = dpCell4(p * k * 2.6 + 2.0);
  float s1 = 0.08 + 0.36 * open * (0.4 + fract(ch.z * 7.1));
  float dot1 = smoothstep(s1, s1 * 0.45, ch.x);
  vec4 ch2 = dpCell4(p * k * 5.0 + 5.0);
  float s2 = 0.08 + 0.3 * open;
  float dot2 = smoothstep(s2, s2 * 0.4, ch2.x) * step(0.3, fract(ch2.z * 3.7));
  // (which pigment: brown-black most, then red; the yellow sacs lie deeper and only warm the ground)
  vec3 pig1 = fract(ch.z * 13.7) < 0.6 ? uLvK0 * 0.3 : uLvK1 * 0.8;
  vec3 pig2 = fract(ch2.z * 5.9) < 0.5 ? uLvK0 * 0.4 : uLvK1 * 1.2;
  float mot = smoothstep(0.3, 0.8, open + 0.25 * vnoise3(p * 7.0));
  vec3 col = mix(uLvK2 * (0.9 + 0.12 * vnoise3(p * 5.0)), uLvK0, 0.85 * mot);
  float avg = 0.25 + 0.35 * open;
  col = mix(col, pig2, (keep * dot2 + (1.0 - keep) * avg * 0.5) * 0.85);
  col = mix(col, pig1, (keep * dot1 + (1.0 - keep) * avg) * 0.9);
  vec4 sp = dpCellWarped(p, k * 0.35);
  float spot = uLvB.z * smoothstep(0.32, 0.18, sp.x) * step(0.6, fract(sp.z * 3.3));
  col = mix(col, uLvK2, 0.85 * spot);
  col = mix(col, uLvK2 * 0.85 + uLvK0 * 0.15, 0.25 * smoothstep(0.5, 1.0, c.a));
  s.color = col * (0.82 + 0.28 * crevice);
  s.rough = uLvC.x + 0.1 * c.c;
#elif defined(LV_STARFISH)
  // (the body colour; the spines' tips pale; the meshes between the net darker, the papulae a little translucent)
  float tone = 1.0 + 0.15 * var * (fract(c.id * 9.7) - 0.5);
  vec3 col = mix(uLvK2, uLvK0 * tone, 0.35 + 0.65 * max(c.a, 0.5 * c.c));
  col = mix(col, uLvK1, smoothstep(0.35, 0.85, c.b));
  s.color = col * (0.8 + 0.3 * crevice);
  s.rough = uLvC.x - 0.15 * c.c;
#elif defined(LV_URCHIN)
  // (the test's colour, paler on the tubercles' balls and the bosses, the areoles smooth and a little darker; pores dark;
  // each band a shade apart; the ambulacra greener or bluer as in many species)
  vec3 col = uLvK0 * (1.0 + 0.08 * (fract(c.id * 0.37 + 0.2) - 0.5)) * (0.94 + 0.1 * vnoise3(p * 4.0));
  col = mix(col, uLvK2 * 1.1, 0.4 * c.e.z);
  col = mix(col, uLvK1, saturate(c.a * 0.9 + 0.5 * c.c));
  col *= 1.0 - 0.15 * c.e.x;
  col = mix(col, uLvK2 * 0.35, 0.85 * c.b);
  s.color = col * (0.82 + 0.25 * crevice);
  s.rough = uLvC.x - 0.3 * c.e.x - 0.2 * smoothstep(0.5, 1.0, c.a);
#elif defined(LV_SPONGE)
  // (the fibres tan, sun-bleached paler on top, darker down the pores, which hold shadow and a little silt)
  float deep = c.a;
  vec3 col = uLvK0 * (0.85 + 0.3 * c.c) * (1.0 + 0.12 * var * (fract(c.id * 7.3) - 0.5));
  col = mix(col, uLvK2, 0.3 * smoothstep(0.55, 0.8, c.h.x + 0.2 * c.c));
  col = mix(col, uLvK1, 0.85 * deep);
  s.color = col * (0.7 + 0.4 * crevice);
  s.rough = uLvC.x;
#endif
  return s;
}
`;
