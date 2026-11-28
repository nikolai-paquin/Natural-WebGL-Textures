// Reptile skins and armour: a lizard's beaded skin, a chameleon's granules, an alligator's back, a turtle's carapace,
// a pangolin's scales, an armadillo's banded shell and shagreen (ray skin). Worked out in the object's own
// coordinates (LIVING, CRACK, NOISE3 and the depth layer's DEPTH_PARS first), in the plane q = (x + 0.7 z, y - 0.45 z)
// turned to the direction, their relief drawn by the shared depth layer.
// Uniforms (living/material.ts, packed by reptile/params.ts): uLvA (features per unit, variation, -, -), uLvB (the
// kind's four fields), uLvC (roughness, translucency, -, -), uLvD (direction as cos, sin; -, the pangolin's and the
// armadillo's disorder); colours uLvK0 (the body) to uLvK3.
// One define names the kind: RP_LIZARD, RP_CHAMELEON, RP_GATOR, RP_CARAPACE, RP_PANGOLIN, RP_ARMADILLO, RP_SHAGREEN.
//
// The scales are never a lattice: each kind lays them out as a power diagram (crack.ts ckCell: Aurenhammer 1987 over
// Worley's jittered sites, 1996), every site with its own weight, so neighbouring scales differ in size and shape and
// no row runs straight for long; the domain is warped first. Where the looks come from:
//  - Lizard (an agamid's or a monitor's back): small juxtaposed beaded scales, among them enlarged keeled or conical
//    tubercles scattered singly and in loose clusters; the skin creased across where the body bends; old skin
//    lifting in pale papery flakes before a slough (Maderson, "Keratinized epidermal derivatives as an aid to
//    climatic adaptation in reptiles", Am. Zool. 1972; Pough et al., "Herpetology", 4th ed. 2016, ch. 2). The
//    pattern is carried scale by scale, as each scale is one colour.
//  - Chameleon: granular, non-overlapping tubercles of mixed sizes with larger flat plates scattered among them; its
//    colour is laid granule by granule by the iridophores and chromatophores under each (Teyssier et al., "Photonic
//    crystals cause active colour change in chameleons", Nature Communications 2015), so its bands and spots break
//    into a mosaic at the granules' edges, the skin between them dark.
//  - Alligator back: transverse rows of bony osteoderms under keeled scutes, each a thick rough plate with a raised
//    keel along the body, the rows parted by deep folds; mud dried in the folds, algae in patches, the keels worn
//    paler (Grigg & Kirshner, "Biology and Evolution of Crocodylians", CSIRO 2015, ch. 5).
//  - Turtle carapace: keratin scutes over the bony shell, each grown at its margin so it keeps one growth annulus a
//    season parallel to its edges round a smooth first-year areola; the seams deep; the high middles worn smooth
//    (Zangerl, "The turtle shell", Biology of the Reptilia vol. 1, 1969; Wilson et al., "Growth rings in tortoise
//    scutes", 2003). The annuli are contours of the distance to the scute's walls, so they follow its outline.
//  - Pangolin: large overlapping keratin scales (modified hair, laid in rows down the body like roof tiles), each a
//    rounded shield with a blunt point, finely striated along its length, its free edge often worn or chipped (Chakraborty
//    et al., on pangolin scale structure, as summarised in Challender et al., "Pangolins", Academic Press 2020, ch.
//    2). Each scale whose base is nearer the head lies over the one behind it.
//  - Armadillo: a carapace of small osteoderm scutes in transverse movable bands, each band overlapping the next as a
//    telescope does, the folds between them showing pink-grey skin with sparse bristles (Vickaryous & Hall, "Osteoderm
//    morphology and development in the nine-banded armadillo", J. Morphology 2006).
//  - Shagreen: the skin of a stingray, whose placoid papillae are calcified into close-packed round beads of mixed
//    sizes, a few large ones in a "crown" down the back; dyed (traditionally green) and sanded so each bead's top shows
//    white through the dye that stays in the gaps (Wake, "Hyman's Comparative Vertebrate Anatomy", 1979, on placoid
//    scales).
// Written for this project from the sources cited; no third-party shader code.

import { LIVING } from './living';
import { CRACK } from './crack';

/** Lv lvAt(p, px): the kind's shapes, kept for the colour; lvHeight. */
export const REPTILE_HEIGHT = /* glsl */ `${LIVING}${CRACK}
// (the kind's disorder, uLvD.w, only where its params ask for it (LV_DISORDER): elsewhere a constant 0, so the code
// it drives compiles away and the other materials draw as before, and as fast)
#ifdef LV_DISORDER
#define LV_DIS uLvD.w
#else
#define LV_DIS 0.0
#endif
// (a dome over a cell: 0 on its wall, rising to 1 at distance r in from it)
float rpDome(float x, float r) { float t = dpSat(x / max(r, 1e-4)); return 1.0 - (1.0 - t) * (1.0 - t); }
// (a crease along the noise's contours: thin wandering lines where n crosses a whole number of 1/f)
float rpCrease(float n, float f, float w) { return dpSat(1.0 - abs(fract(n * f + 0.5) - 0.5) / w); }
// (a round bead over a cell: o the offset to its site, x the distance to its wall; the radial share r / (r + x) runs
// 0 at the site to 1 on the wall, so the bead fills its cell whatever its shape, rounded rather than faceted)
float rpBead(vec2 o, float x) { float r = length(o), d = r / max(r + x, 1e-4); return sqrt(dpSat(1.0 - d * d)) * smoothstep(0.05, 0.35, r + x); }
Lv lvAt(vec3 p, float px) {
  if (vec4(p, px) == lvKey) return lvLast;
  lvKey = vec4(p, px);
  Lv c = lvNew();
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
  vec2 pl = lvTurn(lvPlane(p)), q = pl * k;
  float lump = dpLumps(p, px) - 0.5;
  float keep = 1.0 - smoothstep(0.3, 0.8, qpx * 1.5);
  vec2 wq = q + 0.35 * vec2(vnoise3(vec3(q * 0.3, 1.0)), vnoise3(vec3(q * 0.3, 4.0)));
  vec2 o;
  float n2;
#if defined(RP_LIZARD)
  // (beaded granules of uneven size; enlarged tubercles scattered, some in clusters; creases across; flakes of old
  // skin lifting)
  vec4 G = ckCell(wq, 0.95, 0.3, 3.0, o, n2);
  float gr = mix(0.6, rpBead(o, G.x), keep);
  vec2 o2;
  vec4 T = lvCell2(wq * 0.22 + 5.0, o2);
  float clus = smoothstep(0.35, 0.7, vnoise3(vec3(q * 0.08, 2.0)));
  float isT = step(fract(T.z * 13.0), uLvB.x * (0.4 + 0.8 * clus));
  float td = length(o2 * vec2(1.0, 0.8)) / (0.2 + 0.14 * fract(T.z * 7.0));
  float tub = isT * dpSat(1.0 - td);
  tub = tub * tub * (3.0 - 2.0 * tub);
  float fn = vnoise3(vec3(q.x * 0.06, q.y * 0.22, 7.0)) + 0.2 * vnoise3(vec3(q * 0.4, 2.0));
  float fold = rpCrease(fn, 3.0, 0.05 + qpx * 0.05) * uLvB.y * smoothstep(0.3, 0.6, vnoise3(vec3(q * 0.1, 9.0)));
  // (old skin: small flakes where a fine noise peaks, only where a coarse one lets them, more of them the more shed)
  float sn = vnoise3(p * 6.0 + 3.0) + 0.2 * vnoise3(p * 22.0) + 0.5 * (vnoise3(p * 1.3 + 8.0) - 0.5) - 0.3 * uLvB.z;
  float shed = smoothstep(0.66, 0.69, sn) * step(0.01, uLvB.z);
  float sedge = exp(-lsq((sn - 0.675) / 0.01)) * step(0.01, uLvB.z);
  // (the pattern read at each granule's site, so a granule is one colour)
  vec2 site = (wq + o) / k;
  float band = smoothstep(0.42, 0.58, (0.5 + 0.5 * sin(site.y * 7.0 + 3.0 * vnoise3(vec3(site * 1.5, 3.0)))) * (0.5 + 0.7 * vnoise3(vec3(site * 1.1, 5.0))) + 0.15 * (fract(G.z * 3.7) - 0.5));
  c.a = gr; c.b = tub; c.c = shed + 0.6 * sedge; c.id = G.z; c.e = vec3(band * uLvB.w, fold, isT);
  c.h = vec2(0.5 + 0.12 * lump + 0.42 * (tub - 0.15) - 0.25 * fold + 0.06 * shed,
             0.5 + 0.38 * (gr - 0.6) * (1.0 - 0.7 * tub) * (1.0 - 0.6 * shed) + 0.12 * sedge);
#elif defined(RP_CHAMELEON)
  // (round granules of mixed sizes, close, each domed to its own height; larger flat plates scattered among them,
  // each ringed by a rosette of granules; a row of larger conical tubercles along the flank; skin creased. The plates
  // take the cheaper four-cell search and the tubercles a one-dimensional row, to keep the cost down)
  vec4 G = ckCell(wq, 1.0, 0.32, 5.0, o, n2);
  float gr = mix(0.6, rpBead(o, G.x) * (0.75 + 0.5 * fract(G.z * 5.3)), keep);
  vec2 site = (wq + o) / k;
  vec2 o2;
  vec4 P = lvCell4(wq * 0.3 + 9.0, o2);
  float isP = step(fract(P.z * 11.0), uLvB.x * 0.5);
  float pr = 0.2 + 0.1 * fract(P.z * 5.0);
  float pd = length(o2) / pr, plate = isP * sqrt(dpSat(1.0 - pd * pd));
  // (the rosette: granules whose site lies in a ring round a plate, read at the site so it follows the granules)
  float ps = length(o2 + 0.3 * o) / pr;
  float ros = isP * step(1.0, ps) * step(ps, 1.6);
  // (the tubercles: one row along the body every 36 granules, wandering, a cone every three granules or so)
  float ty = mod(q.y + 3.0 * vnoise3(vec3(q.x * 0.04, 1.0, 7.0)) + 18.0, 36.0) - 18.0;
  float tx = q.x / 3.2, tc = floor(tx), th = hash21(vec2(tc, 4.7));
  float tr = length(vec2((fract(tx) - 0.5 - 0.2 * (th - 0.5)) * 3.2, ty)) / (1.5 + 0.6 * th);
  float tub = uLvB.x * dpSat(1.0 - tr);
  float fold = rpCrease(vnoise3(vec3(q.x * 0.05, q.y * 0.18, 4.0)), 3.0, 0.04 + qpx * 0.05) * uLvB.w;
  // (colour regions read at each granule's site, broad and soft, each granule's own share of the change set by its
  // number, so where one region gives way to the next it breaks into a mosaic over several granules rather than
  // along a line: a lateral band of pale granules, turquoise patches)
  float f1 = vnoise3(vec3(site * 1.4, 2.0)), f2 = vnoise3(vec3(site * 0.9 + 3.0, 8.0));
  float dz = 0.3 * (fract(G.z * 13.0) - 0.5);
  float wave = 0.5 + 0.5 * sin(site.y * 7.0 + 2.5 * f2);
  float stripe = smoothstep(0.6, 0.9, 0.45 * wave + 0.55 * f1 + dz);
  float teal = smoothstep(0.58, 0.88, 0.65 * f2 + 0.35 * (1.0 - wave) + 1.2 * dz) * uLvB.y;
  float speck = step(fract(G.z * 31.0), uLvB.z * 0.18);
  c.a = gr; c.b = max(plate, tub); c.c = speck + 0.5 * ros; c.id = G.z; c.e = vec3(stripe * uLvB.y, teal, fold);
  c.h = vec2(0.5 + 0.12 * lump + 0.2 * plate + 0.35 * tub * tub - 0.25 * fold,
             0.5 + 0.42 * (mix(gr, 0.75, plate) - 0.6) * (1.0 - tub));
#elif defined(RP_GATOR)
  // (osteoderm scutes in rough transverse rows, wider than long, keeled along the body; deep folds between; their
  // faces pitted; mud and algae)
  vec2 sq = vec2(wq.x * 0.85, wq.y * 1.3);
  vec4 S = ckCell(sq, 0.55, 0.24, 9.0, o, n2);
  float plate = rpDome(S.x, 0.2);
  float fold = 1.0 - smoothstep(0.0, 0.05 + qpx, S.x);
  float kw = 0.08 + 0.06 * fract(S.z * 5.0), kh = uLvB.x * (0.45 + 0.55 * fract(S.z * 9.0));
  float keel = exp(-lsq((o.x + 0.06 * (fract(S.z * 3.0) - 0.5)) / kw)) * plate * kh * (1.0 - 0.6 * smoothstep(0.15, 0.55, abs(o.y)));
  float pits = mix(0.5, vnoise3(vec3(q * 4.0, S.z * 9.0)) * 0.6 + 0.4 * vnoise3(vec3(q * 9.0, 3.0)), 1.0 - smoothstep(0.3, 0.8, qpx * 9.0));
  float mud = uLvB.y * smoothstep(0.45, 0.75, vnoise3(p * 1.4 + 2.0) + 0.6 * (1.0 - plate) - 0.3);
  c.a = plate; c.b = keel; c.c = mud; c.id = S.z; c.e = vec3(pits, fold, 0.0);
  c.h = vec2(0.5 + 0.1 * lump + 0.38 * (plate - 0.55) + 0.45 * keel + 0.06 * mud * (1.0 - plate),
             0.5 + 0.3 * (pits - 0.5) * plate * (1.0 - 0.5 * keel));
#elif defined(RP_CARAPACE)
  // (scutes: uneven polygons; annuli parallel to their walls round a smooth areola, closer toward the seam; seams
  // deep; the scute domed, each annulus a low terrace)
  vec2 sq = q + 0.12 * vec2(vnoise3(vec3(q * 0.6, 1.0)), vnoise3(vec3(q * 0.6, 3.0)));
  vec4 S = ckCell(sq, 0.85, 0.3, 4.0, o, n2);
  float r = length(o);
  float t = S.x / (S.x + 0.8 * r + 1e-4);
  float seam = 1.0 - smoothstep(0.0, 0.03 + qpx * 1.5, S.x);
  float N = 3.0 + 5.0 * uLvB.x + 2.0 * fract(S.z * 7.0);
  float ra = pow(1.0 - t, 0.8) * N + 0.5 * vnoise3(vec3(sq * 1.6, S.z * 10.0));
  float keepR = 1.0 - smoothstep(0.3, 0.8, qpx * N * 1.2);
  float areola = smoothstep(0.62, 0.75, t + 0.06 * (vnoise3(vec3(sq * 3.0, 2.0)) - 0.5));
  float ring = smoothstep(0.7, 0.92, abs(fract(ra) - 0.5) * 2.0) * keepR * (1.0 - areola);
  float terr = fract(ra) * keepR * (1.0 - areola);
  float dome = sqrt(dpSat(t * 1.4));
  float rub = uLvB.w * smoothstep(0.35, 0.85, t + 0.3 * (vnoise3(p * 2.0) - 0.5));
  c.a = seam * uLvB.y; c.b = ring; c.c = areola; c.id = S.z; c.e = vec3(t, atan(o.y, o.x), rub);
  c.h = vec2(0.5 + 0.08 * lump + 0.35 * (dome - 0.6) - 0.5 * c.a,
             0.5 + (0.12 * (terr - 0.5) - 0.2 * ring) * (1.0 - 0.8 * rub) + 0.06 * (vnoise3(p * 30.0) - 0.5) * keep);
#elif defined(RP_PANGOLIN)
  // (rows of shields, each overlapping the one behind it: of the scales round here the one nearest the head that
  // covers the point is on top; each rises to its free edge, is striated along its length and has its tip worn)
  // (disorder, uLvD.w: the rows follow the body's swell, so the slow warp, made stronger, bends them by a scale or so
  // and, where it stretches or squeezes, grades the scales larger and smaller across the animal (smaller toward the
  // limbs and the belly on a real pangolin: Challender et al. 2020, ch. 2); and turns the rows as it goes)
  float dis = LV_DIS;
  vec2 sq = q + (0.45 + 1.6 * dis) * vec2(vnoise3(vec3(q * 0.15, 1.0)), vnoise3(vec3(q * 0.15, 6.0))) + 0.12 * vec2(vnoise3(vec3(q * 0.6, 2.0)), 0.0);
  float row0 = floor(sq.y / 0.62);
  float best = -9.0, bu = 0.0, bv = 0.0, bid = 0.0, bf = 2.0;
  for (int j = 0; j < 12; j++) {
    float row = row0 + float(j / 3) - 1.0;
    // (each row slid along by its own amount, so the rows do not stagger evenly)
    float sl = hash31(vec3(row, 4.0, 9.0));
    float col = floor(sq.x - sl) + float(j % 3) - 1.0;
    float h = hash31(vec3(col, row, 2.0)), h2 = fract(h * 37.1), h3 = fract(h * 71.3);
    vec2 cen = vec2(col + 0.5 + sl + 0.36 * (h - 0.5) * var, row * 0.62 + 0.26 * (h2 - 0.5) * var);
    float W = 0.64 * (0.8 + 0.45 * h2 * var), H = 0.84 * (0.8 + 0.45 * h3 * var);
    vec2 d = sq - cen;
    float u = d.x / W, v = d.y / H;
    // (the free edge, toward -v, narrowing to a blunt point; chipped in some)
    float f = length(vec2(u * (1.0 + 0.55 * max(-v, 0.0)), v));
    if (f >= 1.0 || cen.y < best) continue;
    // (the chip's noise only for a scale that covers the point and would lie on top)
    f += uLvB.y * step(fract(h * 13.7), 0.4) * smoothstep(-0.4, -0.9, v) * (0.15 + 0.25 * vnoise3(vec3(u * 6.0, v * 3.0, h * 20.0)));
    if (f >= 1.0) continue;
    best = cen.y; bu = u; bv = v; bid = h; bf = f;
  }
  float on = step(bf, 1.0);
  float rise = 0.35 + 0.4 * dpSat((0.7 - bv) / 1.6) * (0.6 + 0.4 * uLvB.z) - 0.12 * bu * bu;
  float rim = smoothstep(0.82, 1.0, bf) * step(bv, 0.2);
  float stri = mix(0.5, 0.5 + 0.5 * sin(bu * 22.0 + 2.0 * vnoise3(vec3(bu * 2.0, bv * 1.5, bid * 30.0))), 1.0 - smoothstep(0.3, 0.8, qpx * 6.0));
  c.a = on; c.b = bv; c.c = rim; c.id = bid; c.e = vec3(bu, stri, bf);
  c.h = vec2(mix(0.1, 0.5 + 0.1 * lump + 0.5 * (rise - 0.5) - 0.25 * rim, on),
             0.5 + 0.2 * uLvB.x * (stri - 0.5) * on);
#elif defined(RP_ARMADILLO)
  // (transverse bands, each overlapping the next; in each a row of small scutes longer than wide, of uneven width;
  // the folds between with sparse bristles)
  float yb = wq.y * 0.42 + 0.3 * vnoise3(vec3(q.x * 0.2, 1.0, 2.0));
  // (disorder, uLvD.w: the bands are of uneven width and bow round the body, the scutes in each of uneven width (as
  // Vickaryous & Hall 2006 show them); the band count is remapped by waves at unrelated rates, slopes summing under
  // one, so bands never cross)
  float dis = LV_DIS;
#ifdef LV_DISORDER
  yb += dis * (0.5 * lvWave(yb * 0.11 + 0.3) + 0.12 * lvWave(yb * 0.29 + 0.6) + 0.25 * lvWave(q.x * 0.05 + yb * 0.02));
#endif
  float band = floor(yb), fb = fract(yb);
  float hb = hash31(vec3(band, 3.0, 1.0));
  float xs = wq.x * (1.7 + 0.5 * hb) + band * 0.37 + 0.25 * vnoise3(vec3(wq.x * 0.4, band, 4.0));
#ifdef LV_DISORDER
  xs += dis * 0.3 * lvWave(wq.x * 0.2 + band * 0.37);
#endif
  float col = floor(xs), fx = fract(xs), hc = hash31(vec3(col, band, 5.0));
  // (two scutes a band high in some bands, one in others)
  float two = step(0.8, fract(hb * 7.0));
  float fy = mix(fb, fract(fb * 2.0 + 0.2 * (hc - 0.5)), two);
  float ex = min(fx, 1.0 - fx) / 0.5, ey = min(fy, 1.0 - fy) / 0.5;
  float sc = smoothstep(0.0, 0.35, ex - 0.75 * lsq(smoothstep(0.45, 1.0, fy))) * smoothstep(0.0, 0.12, fy) * smoothstep(1.0, 0.96, fy);
  float fold = 1.0 - smoothstep(0.0, 0.07 + qpx * 0.4, min(fb, 1.0 - fb) * 2.38);
  float hairs = 0.0;
  {
    float hx = wq.x * 2.2 + band * 1.7, hcI = floor(hx), hh = hash31(vec3(hcI, band, 7.0));
    float along = (fb - 0.0) / (0.3 + 0.2 * hh);
    float off = (fract(hx) - 0.5 - 0.3 * (hh - 0.5)) - 0.4 * along * (fract(hh * 9.0) - 0.5);
    hairs = step(fract(hh * 5.3), uLvB.x) * (1.0 - smoothstep(0.03, 0.06 + qpx * 0.5, abs(off))) * step(0.0, along) * (1.0 - smoothstep(0.8, 1.0, along));
  }
  float pit = mix(0.5, vnoise3(vec3(q * 5.0, hc * 9.0)), 1.0 - smoothstep(0.3, 0.8, qpx * 5.0));
  c.a = sc; c.b = fold; c.c = hairs; c.id = hc; c.e = vec3(fb, pit, ex);
  c.h = vec2(0.5 + 0.1 * lump + 0.3 * (0.3 + 0.7 * fb) * sc - 0.4 * fold * uLvB.y - 0.15,
             0.5 + 0.2 * (pit - 0.5) * sc + 0.25 * hairs);
#elif defined(RP_SHAGREEN)
  // (close-packed round beads of mixed sizes, a few large crown beads; tops sanded flat)
  vec4 G = ckCell(wq, 1.0, 0.32, 6.0, o, n2);
  float r = length(o), sz = r + G.x;
  float d = r / max(sz, 1e-4);
  float bead = sqrt(dpSat(1.0 - d * d)) * smoothstep(0.08, 0.45, sz);
  vec2 o2;
  vec4 C = lvCell2(wq * 0.09 + 3.0, o2);
  float bigR = 0.17 + 0.09 * fract(C.z * 7.0);
  float bd = length(o2) / bigR;
  float big = step(fract(C.z * 17.0), uLvB.y * 0.7) * step(bd, 1.0);
  bead = mix(bead, sqrt(dpSat(1.0 - bd * bd)) * 1.15, big);
  float top = 1.0 - 0.55 * uLvB.x;
  float sanded = smoothstep(top - 0.04, top, bead) * step(0.01, uLvB.x);
  float hb = min(bead, top);
  c.a = hb; c.b = sanded; c.c = big; c.id = mix(G.z, C.z, big); c.e = vec3(d, sz, 0.0);
  c.h = vec2(0.5 + 0.1 * lump + 0.25 * big * (hb - 0.5),
             0.5 + mix(0.45, 0.15, big) * (hb - 0.55) * mix(keep, 1.0, big));
#endif
  lvLast = c;
  return c;
}
vec2 lvHeight(vec3 p, float px) { return lvAt(p, px).h; }
`;

/** Solid lvColour(p, px, crevice, n, v): the colour and roughness at p. */
export const REPTILE_COLOUR = /* glsl */ `
Solid lvColour(vec3 p, float px, float crevice, vec3 n, vec3 v) {
  float k = uLvA.x, var = uLvA.y;
  Lv c = lvAt(p, px);
  Solid s = solidInit(uLvK0, uLvC.x);
  vec3 col = uLvK0;
  float rough = uLvC.x;
  float mot = vnoise3(p * 2.0 + 3.0) * 0.6 + 0.4 * vnoise3(p * 7.0);
  float h = fract(c.id * 7.3);
#if defined(RP_LIZARD)
  // (sandy granules, dark bands carried scale by scale; tubercles paler at their tips; dirt between; old skin pale
  // and dull where it lifts)
  col = mix(uLvK0, uLvK1, c.e.x) * (0.8 + 0.35 * h * var) * (0.88 + 0.2 * mot);
  col = mix(col, uLvK2, 0.55 * c.b * c.b);
  col = mix(uLvK3, col, 0.35 + 0.65 * smoothstep(0.0, 0.5, c.a + c.b));
  col = mix(col, uLvK3, 0.4 * c.e.y);
  col = mix(col, mix(uLvK2, col, 0.4) * 1.05, dpSat(c.c));
  rough = mix(uLvC.x, 0.9, dpSat(c.c) + 0.3 * (1.0 - c.a));
#elif defined(RP_CHAMELEON)
  // (green granules, each its own shade; the pale band and the turquoise one granule by granule; dark speckles;
  // dark skin between granules; the plates paler)
  // (the green itself drifting from yellow-green to blue-green over the flank, as the iridophores' spacing does)
  float sp = step(0.9, c.c), ros = 2.0 * (c.c - sp);
  col = uLvK0 * (0.78 + 0.4 * h * var) * mix(vec3(1.12, 1.04, 0.72), vec3(0.86, 1.0, 1.12), mot);
  col = mix(col, uLvK1 * (0.85 + 0.3 * h), 0.75 * c.e.y);
  col = mix(col, uLvK2 * (0.85 + 0.3 * h), 0.75 * c.e.x);
  col = mix(col, col * 0.25, sp);
  col = mix(col, col * 0.78, ros);
  col = mix(col, mix(col, uLvK2, 0.35) * 1.1, c.b);
  // (each granule a little darker toward its foot, the skin between showing only as a fine dark seam)
  col *= 0.8 + 0.2 * max(c.a, c.b);
  col = mix(uLvK3, col, smoothstep(0.0, 0.22, max(c.a, c.b)));
  col = mix(col, uLvK3, 0.5 * c.e.z);
#elif defined(RP_GATOR)
  // (near-black olive scutes, each a shade apart, the keels worn grey; mud brown in the folds; algae green in
  // patches; pits darker)
  col = uLvK0 * (0.75 + 0.45 * h * var) * (0.85 + 0.3 * c.e.x);
  col = mix(col, mix(uLvK0, vec3(0.42, 0.4, 0.36), 0.6), uLvB.w * smoothstep(0.05, 0.3, c.b) * (0.6 + 0.4 * mot));
  float alg = uLvB.z * smoothstep(0.55, 0.75, vnoise3(p * 1.1 + 7.0) + 0.2 * vnoise3(p * 6.0));
  col = mix(col, uLvK2 * (0.7 + 0.5 * vnoise3(p * 30.0)), alg * (0.5 + 0.5 * (1.0 - c.a)));
  col = mix(col, uLvK3, 0.85 * c.e.y);
  col = mix(col, uLvK1 * (0.75 + 0.5 * vnoise3(p * 25.0)), c.c);
  rough = mix(uLvC.x, 0.95, max(c.c, 0.5 * alg));
#elif defined(RP_CARAPACE)
  // (horn-yellow scutes with a dark blotch from the areola out, ragged; or yellow rays on dark; annuli dark lines;
  // seams near black; worn middles paler and smoother)
  float t = c.e.x;
  float blot = smoothstep(0.35, 0.55, t + 0.25 * (vnoise3(p * 3.0 + c.id * 9.0) - 0.5) + 0.15 * (h - 0.5));
  float rays = uLvB.z * smoothstep(0.55, 0.75, 0.5 + 0.5 * cos(c.e.y * (5.0 + floor(h * 3.0)) + h * 6.0)) * smoothstep(0.25, 0.45, t);
  vec3 base = mix(uLvK0, uLvK1, dpSat(blot - rays)) * (0.82 + 0.3 * h * var) * (0.88 + 0.2 * mot);
  base = mix(base, base * 0.45, 0.7 * c.b);
  base = mix(base, mix(base, uLvK2, 0.5), 0.4 * c.e.z);
  col = mix(base, uLvK3, c.a);
  rough = mix(uLvC.x, 0.35, c.e.z) + 0.2 * c.b;
#elif defined(RP_PANGOLIN)
  // (olive-brown keratin, each scale its own shade, paler and a little translucent toward the free edge; the
  // striations darker; the hidden base darker still; dirt where one scale meets the next)
  float edge = smoothstep(0.0, -0.9, c.b);
  col = uLvK0 * (0.78 + 0.4 * h * var) * (0.85 + 0.25 * mot);
  // (disorder: scale by scale some lighter, some darker and redder, as worn and new keratin differ)
  col *= 1.0 + LV_DIS * (0.6 * (fract(h * 13.1) - 0.5) + vec3(0.1, 0.0, -0.1) * (fract(h * 29.3) - 0.5));
  col = mix(col, uLvK1, 0.45 * edge * (0.6 + 0.4 * h));
  col *= 0.8 + 0.25 * c.e.y;
  col = mix(col, uLvK2, uLvB.w * smoothstep(0.2, 0.9, c.b) * 0.7);
  col = mix(col, uLvK3, 0.6 * c.c);
  col = mix(uLvK3, col, c.a);
  rough = mix(uLvC.x, uLvC.x * 0.7, edge);
#elif defined(RP_ARMADILLO)
  // (scutes leathery tan-grey, darker at their edges; the folds pink-grey skin, dirt in them; bristles pale)
  col = uLvK0 * (0.8 + 0.35 * h * var) * (0.85 + 0.3 * c.e.y);
  col *= 1.0 + 0.35 * LV_DIS * (fract(h * 13.1) - 0.5);
  col = mix(col, col * 0.7, 1.0 - smoothstep(0.0, 0.5, c.e.z));
  col = mix(uLvK1 * (0.8 + 0.3 * mot), col, c.a);
  col = mix(col, uLvK3, 0.6 * c.b * uLvB.z + 0.3 * c.b);
  col = mix(col, uLvK2, c.c);
  rough = mix(0.8, uLvC.x, c.a);
#elif defined(RP_SHAGREEN)
  // (dye in the gaps and on the beads' sides; the sanded tops white, polished; crown beads paler)
  vec3 dye = uLvK0 * (0.85 + 0.25 * mot) * (0.9 + 0.2 * h * var);
  col = mix(uLvK3, dye, smoothstep(0.05, 0.35, c.a));
  col = mix(col, mix(dye, uLvK1, 0.35), smoothstep(0.4, 0.9, c.a) * uLvB.z * 0.6);
  col = mix(col, uLvK1 * (0.9 + 0.1 * h), c.b);
  col = mix(col, uLvK2, 0.4 * c.c * (1.0 - c.b));
  rough = mix(uLvC.x, 0.25, c.b);
#endif
  s.color = col * (1.0 - 0.3 * crevice);
  s.rough = clamp(rough, 0.04, 1.0);
  return s;
}
`;
