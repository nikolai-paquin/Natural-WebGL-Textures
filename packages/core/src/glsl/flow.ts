// Water and what flows slowly: the open sea's surface, a river's rapids, tar and a tree's sap running down its bark.
// Each is a still moment of the flow, its relief drawn by the shared depth layer. Worked out in the object's own
// coordinates (LIVING, CRACK, NOISE3 and the depth layer's DEPTH_PARS first), in the plane q = (x + 0.7 z,
// y - 0.45 z) turned to the direction (the wind, the flow, or down the trunk).
// Uniforms (living/material.ts, packed by flow/params.ts): uLvA (features per unit, variation, -, -), uLvB (the
// kind's four fields), uLvC (roughness, translucency, -, -), uLvD (direction as cos, sin; -, -); colours uLvK0 (the
// body) to uLvK3. The tar's clear coat varies pixel by pixel (lvCoat); the sap carries light through (lvGlowK).
// One define names the kind: FW_SEA, FW_RAPIDS, FW_TAR, FW_SAP.
//
// Where the looks come from:
//  - Sea surface: a wind sea as a sum of wave trains, their directions spread round the wind's and their heights
//    falling with their frequency as a fully developed sea's spectrum does (Pierson & Moskowitz, "A proposed spectral
//    form for fully developed wind seas based on the similarity theory of S. A. Kitaigorodskii", J. Geophys. Res. 69,
//    1964; summed in the manner of Tessendorf, "Simulating Ocean Water", SIGGRAPH course notes 2001, but as a handful
//    of trains, not an FFT); crests sharpened as a trochoid's are; whitecaps where the crests are highest, their foam
//    trailing down the wind in streaks and windrows (Langmuir, "Surface motion of water induced by wind", Science 87,
//    1938); green where light comes through a crest; the sky in it from the clear coat.
//  - Rapids: water over a rough bed: standing waves in trains across the flow where it is fast and shallow, breaking
//    white on their upstream faces; boulders breaking the surface with a pillow of white water above them and a dark
//    smooth eddy below; glassy tongues between; streaks along the flow (Chanson, "The Hydraulics of Open Channel
//    Flow", 2nd ed., 2004, ch. 3 on hydraulic jumps and standing waves; Leopold, Wolman & Miller, "Fluvial Processes
//    in Geomorphology", 1964).
//  - Tar (as at a natural seep): a viscous skin wrinkled into folds bowed down the slope where the surface cooled
//    faster than the tar beneath, as a viscous layer under a stiffer skin folds (Fink & Fletcher, "Ropy pahoehoe:
//    surface folding of a viscous fluid", J. Volcanol. Geotherm. Res. 4, 1978); gas bubbles risen to domes, some burst
//    to craters; gravel and sand sunk into it; dust settled on the older parts, dulling them; an oil film's colours in
//    the hollows (Born & Wolf, "Principles of Optics", ch. 7).
//  - Tree sap (a conifer's resin): resin bleeds from wounds in the bark and runs down in rivulets of every length and
//    width that wander with the bark's furrows (Huppert, "Flow and instability of a viscous current down a slope",
//    Nature 300, 1982), thin where they run and pooled into a drop where each stopped; a clear amber body, the bark
//    seen through it darkened and warmed by absorption over the path in and out (Beer-Lambert), deep red-amber and
//    glowing where thick; older runs crystallised white, opaque and matt as the volatile terpenes evaporate; bubbles
//    and bits of bark trapped in it (Langenheim, "Plant Resins: Chemistry, Evolution, Ecology and Ethnobotany", Timber
//    Press 2003, ch. 1 and 4); the bark's plates and fissures between the runs.
// Written for this project from the sources cited; no third-party shader code.

import { LIVING } from './living';
import { CRACK } from './crack';

/** Lv lvAt(p, px): the kind's shapes, kept for the colour; lvHeight. */
export const FLOW_HEIGHT = /* glsl */ `${LIVING}${CRACK}
vec2 lvCoat = vec2(1.0, 0.0);
vec3 lvGlowK = vec3(0.0);
#if defined(FW_SEA) || defined(FW_RAPIDS)
// Foam as a bubble raft: films meeting in a network (Plateau's laws; Weaire & Hutzler, "The Physics of Foams",
// 1999, ch. 2), drawn out along the flow by the shear (read in coordinates stretched along x). Where foam is fresh
// and thick the films are wide and the holes close up into white; as it drains and decays the films thin and the
// holes open, so the edge of a patch is lace, not a line. The network is the ridges of two octaves of value noise
// (1 - |2n - 1|, the "ridged" sum of Musgrave, in Ebert et al., "Texturing and Modeling", 3rd ed. 2003, ch. 16),
// whose ridges branch and join at every size, thresholded lower the fresher the foam. cover 0 to 1 is how fresh and
// thick it is here; px the pixel in the stretched coordinates, beyond which the lace fades to its mean.
float fwLace(vec2 q, float cover, float px) {
  float n1 = vnoise3(vec3(q, 3.0)), n2 = mix(0.5, vnoise3(vec3(q * 2.7, 5.0)), 1.0 - smoothstep(0.3, 0.8, px * 2.7));
  float r = 0.65 * (1.0 - abs(2.0 * n1 - 1.0)) + 0.35 * (1.0 - abs(2.0 * n2 - 1.0));
  float t = 0.95 - 0.75 * cover;
  float lace = smoothstep(t, t + 0.08 + px, r);
  return mix(lace, cover, smoothstep(0.3, 0.8, px)) * smoothstep(0.03, 0.2, cover);
}
#endif
Lv lvAt(vec3 p, float px) {
  if (vec4(p, px) == lvKey) return lvLast;
  lvKey = vec4(p, px);
  Lv c = lvNew();
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
  vec2 pl = lvTurn(lvPlane(p)), q = pl * k;
  float lump = dpLumps(p, px) - 0.5;
  vec2 o;
  float n2;
#if defined(FW_SEA)
  // (twelve wave trains round the wind, x down the wind, from the long swell to short chop, the shorter ones spread
  // wider round the wind, as a directional spectrum spreads (Mitsuyasu et al., J. Phys. Oceanogr. 5, 1975); each a
  // sharpened crest; their sum; a fine chop; whitecaps on the highest crests, foam drawn down the wind)
  vec2 wq = q + 0.4 * vec2(vnoise3(vec3(q * 0.3, 1.0)), vnoise3(vec3(q * 0.3, 2.0)));
  float H = 0.0, amp = 0.0;
  for (int i = 0; i < 12; i++) {
    float fi = float(i);
    float a = (hash31(vec3(fi, 1.0, 3.0)) - 0.5) * (1.2 + 0.12 * fi);
    float f = 1.0 + 0.55 * fi + 0.4 * hash31(vec3(fi, 2.0, 3.0));
    float A = pow(f, -1.5);
    float ph = dot(wq, vec2(cos(a), sin(a))) * f * 3.0 + 6.2832 * hash31(vec3(fi, 4.0, 3.0));
    // (a trochoid's sharp crest and flat trough, roughly: the sine raised and pinched toward its top)
    float w = 0.5 + 0.5 * sin(ph);
    H += A * (pow(w, 1.6) - 0.4);
    amp += A;
  }
  H /= amp;
  float chop = vnoise3(vec3(q * 6.0, 1.0)) + 0.5 * vnoise3(vec3(q * 13.0, 2.0));
  chop = mix(0.75, chop, 1.0 - smoothstep(0.2, 0.6, qpx * 13.0));
  // (foam: fresh on the highest crests, then streaks and windrows drawn out down the wind from crests past, older
  // and thinner the farther they run (Langmuir 1938); both as lace (fwLace) in cells stretched down the wind)
  float cap = uLvB.z * smoothstep(0.22, 0.42, H + 0.15 * (vnoise3(vec3(q * 1.5, 5.0)) - 0.5));
  float st = uLvB.w * smoothstep(0.5, 0.8, vnoise3(vec3(q.x * 0.25, q.y * 3.0, 7.0)) + 0.25 * (vnoise3(vec3(q * vec2(0.6, 6.0), 8.0)) - 0.5));
  float cover = max(cap, 0.55 * st);
  float foam = fwLace(q * vec2(2.5, 7.0), cover, qpx * 7.0);
  c.a = H; c.b = cap; c.c = st; c.id = foam;
  c.h = vec2(0.5 + 0.55 * uLvB.x * H, 0.5 + 0.22 * uLvB.y * (chop - 0.75) + 0.12 * foam);
#elif defined(FW_RAPIDS)
  // (x along the flow: three trains of standing waves across it, each its own wavelength, slant and bend, so their
  // crests cross and break up; boulders, some breaking the surface with a pillow of white water above them and an
  // eddy below, some just under it as glassy humps; white water where the waves break, bubbly with dark holes)
  vec2 wq = q + vec2(0.3 * vnoise3(vec3(q * 0.5, 1.0)), 0.4 * vnoise3(vec3(q * 0.35, 2.0)));
  float wave = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float f = 1.6 + 0.9 * fi + 0.4 * hash31(vec3(fi, 1.0, 7.0));
    float a = 0.6 * (hash31(vec3(fi, 2.0, 7.0)) - 0.5);
    float ph = dot(wq, vec2(cos(a), sin(a))) * f + 0.8 * vnoise3(vec3(wq * 0.6, fi + 3.0)) + hash31(vec3(fi, 3.0, 7.0));
    wave += pow(0.5 + 0.5 * sin(ph * 6.2832), 2.0) / (1.0 + 0.5 * fi);
  }
  wave /= 2.17;
  float train = uLvB.z * smoothstep(0.25, 0.6, vnoise3(vec3(q * 0.3, 3.0)));
  vec4 R = lvCell2(q * 0.9 + 3.0, o);
  float rs = 0.15 + 0.1 * fract(R.z * 5.0);
  float rr = length(o * vec2(0.9, 1.15)) / rs;
  float isR = step(fract(R.z * 7.0), uLvB.y * 0.55);
  float above = step(0.45, fract(R.z * 3.0));
  float dome = isR * sqrt(dpSat(1.0 - rr * rr)) * (0.8 + 0.3 * vnoise3(vec3(o * 9.0, R.z)));
  float rock = dome * above;
  float hump = dome * (1.0 - above);
  // (the pillow upstream of a rock; the eddy below it, smooth and dark)
  float pillow = isR * smoothstep(1.7, 0.9, length((o + vec2(0.6 * rs, 0.0)) * vec2(1.3, 0.8)) / rs) * (1.0 - step(1e-3, rock));
  float eddy = isR * smoothstep(1.8, 0.8, length((o - vec2(1.2 * rs, 0.0)) * vec2(0.7, 1.0)) / rs) * (1.0 - step(1e-3, rock));
  float streak = vnoise3(vec3(q.x * 0.5, q.y * 9.0, 5.0));
  float rough = 0.65 * vnoise3(vec3(q * vec2(0.8, 1.6), 6.0)) + 0.35 * vnoise3(vec3(q * 2.1, 7.0));
  float pre = wave * train * 1.3 + 0.35 * smoothstep(0.55, 0.9, wave) + 0.6 * uLvB.x * rough + 0.55 * pillow + 0.3 * hump - 0.6 * eddy;
  // (white water as lace (fwLace): solid where the water breaks hardest, opening into a bubbly net toward its edges
  // and torn into streaks that trail down the flow from it, drawn out along x as the current stretches them)
  float cover = smoothstep(0.42, 0.9, pre + 0.2 * (vnoise3(vec3(q * 6.0, 9.0)) - 0.5));
  float trail = smoothstep(0.5, 0.85, vnoise3(vec3(q.x * 0.7, q.y * 16.0, 8.0)) + 0.3 * (streak - 0.5)) * smoothstep(0.15, 0.45, pre);
  cover = max(cover, 0.4 * trail) * (1.0 - step(1e-3, rock));
  float white = fwLace(q * vec2(6.0, 17.0), cover, qpx * 17.0);
  float bub = mix(1.0, smoothstep(0.3, 0.65, 0.6 * vnoise3(vec3(q * 14.0, 2.0)) + 0.4 * vnoise3(vec3(q * 31.0, 3.0))), uLvB.w);
  c.a = white; c.b = rock; c.c = eddy; c.id = R.z;
  c.e = vec3(smoothstep(0.35, 0.55, pre), streak, bub);
  c.h = vec2(max(0.45 + 0.16 * wave * train + 0.06 * hump + 0.05 * pillow - 0.04 * eddy + 0.05 * lump + 0.04 * cover, 0.35 + 0.5 * rock),
             0.5 + (1.0 - step(1e-3, rock)) * (0.1 * (streak - 0.5) * (1.0 - white) + 0.3 * white * (bub - 0.5)) + 0.25 * rock * (vnoise3(vec3(q * 4.0, 1.0)) - 0.5));
#elif defined(FW_TAR)
  // (x down the slope: folds of the skin bowed downstream, in lobes; bubbles, some burst; grit sunk in; dust)
  vec2 wq = q + 0.3 * vec2(vnoise3(vec3(q * 0.4, 1.0)), vnoise3(vec3(q * 0.4, 2.0)));
  float bow = 0.35 * lsq(sin(wq.y * 0.8 + 0.5 * vnoise3(vec3(wq * 0.3, 4.0))));
  float fx = (wq.x - bow) * 3.5 + 0.4 * vnoise3(vec3(wq * 1.2, 3.0));
  float fold = uLvB.x * pow(0.5 + 0.5 * sin(fx * 6.2832), 2.0) * smoothstep(0.3, 0.6, vnoise3(vec3(wq * 0.5, 6.0)) + 0.2);
  vec4 Bb = lvCell2(q * 1.4 + 2.0, o);
  float br = 0.18 + 0.2 * fract(Bb.z * 7.0);
  float bd = length(o) / br;
  float isB = step(fract(Bb.z * 3.0), uLvB.y * 0.7);
  float burst = step(0.6, fract(Bb.z * 11.0));
  float dome = isB * (1.0 - burst) * sqrt(dpSat(1.0 - bd * bd));
  float crater = isB * burst * (exp(-lsq((bd - 0.75) / 0.18)) * 0.8 - 0.6 * smoothstep(0.7, 0.2, bd));
  vec4 G = ckCell(q * 5.0 + 5.0, 0.9, 0.2, 9.0, o, n2);
  float gr = length(o) / max(length(o) + G.x, 1e-4);
  float isG = step(fract(G.z * 5.0), uLvB.z * 0.3);
  float grit = isG * sqrt(dpSat(1.0 - lsq(gr / 0.8))) * (1.0 - smoothstep(0.3, 0.8, qpx * 5.0));
  float dust = uLvB.w * smoothstep(0.5, 0.72, vnoise3(p * 1.4 + 7.0) + 0.25 * fold + 0.15 * vnoise3(p * 6.0));
  float sand = uLvB.z * step(0.86, hash31(floor(vec3(q * 60.0, 1.0)))) * (1.0 - smoothstep(0.2, 0.6, qpx * 60.0));
  c.a = fold; c.b = dome + max(crater, 0.0); c.c = dust; c.id = G.z;
  c.e = vec3(grit, sand, crater);
  c.h = vec2(0.45 + 0.12 * lump + 0.3 * dome + 0.15 * crater,
             0.5 + 0.3 * fold + 0.35 * grit + 0.1 * sand + 0.08 * dust * (vnoise3(vec3(q * 20.0, 2.0)) - 0.5));
#elif defined(FW_SAP)
  // (x across the trunk, y down it: bark plates and fissures; resin runs down from wounds, each its own width and
  // length, swelling at the wound and beading at its end; old resin crusted white)
  vec2 bq = q * vec2(1.6, 0.45);
  bq.x += 0.3 * vnoise3(vec3(bq * 0.8, 1.0));
  vec4 Pb = ckCell(bq, 0.85, 0.25, 4.0, o, n2);
  float fiss = 1.0 - smoothstep(0.0, 0.12 + qpx * 2.0, Pb.x);
  float plate = 0.35 + 0.15 * fract(Pb.z * 7.0) + 0.1 * (vnoise3(vec3(bq * vec2(3.0, 0.8), 2.0)) - 0.5) - 0.25 * fiss;
  // (the runs: in columns across the trunk, each from a wound: a small irregular pool where it bled, a thin body that
  // thickens as it goes down (the resin drains toward the front of the run), and a drop at its foot where it has
  // pooled and stopped, a tear longer above than below. Lengths from a short tear to a long run, most short (the
  // square of a uniform); widths from a thread to a finger. The body wanders across the trunk, drawn into the
  // fissure it starts in and out round the plates, as a viscous film down a rough incline follows its low ground
  // (Huppert, "Flow and instability of a viscous current down a slope", Nature 300, 1982). Each part is a distance
  // to a capsule or a disc, so the ends are round, with no hook or crossbar.)
  float th = 0.0, end = 0.0, id = 0.0;
  for (int i = -1; i <= 1; i++) {
    float col = floor(q.x * 3.0) + float(i);
    float h = hash31(vec3(col, 5.0, 2.0));
    if (h > 0.35 + 0.6 * uLvB.x) continue;
    float u = fract(h * 3.7), w = fract(h * 17.0);
    float W0 = 0.02 + 0.11 * w * w, L = 0.2 + 3.2 * u * u;
    float y0 = 2.0 - 2.8 * fract(h * 7.1), y1 = y0 - L;
    float rD = W0 * (1.6 + 0.9 * fract(h * 23.0)), rW = W0 * (0.9 + 0.8 * fract(h * 31.0));
    if (q.y > y0 + 2.0 * rW || q.y < y1 - 1.6 * rD) continue;
    float x0 = (col + 0.5 + 0.5 * (fract(h * 13.0) - 0.5)) / 3.0;
    // (the wander, slow down the trunk, and a pull toward the fissure the run is in)
    float xc = x0 + 0.2 * (vnoise3(vec3(col * 7.0, q.y * 1.4, 3.0)) - 0.5) + 0.03 * fiss * sign(fract(h * 41.0) - 0.5);
    float tt = dpSat((y0 - q.y) / L);
    float Wb = W0 * (0.45 + 0.55 * tt);
    float dy = max(q.y - y0, 0.0) + max(y1 - q.y, 0.0);
    float body = dpSat(1.0 - lsq(length(vec2(q.x - xc, dy)) / Wb)) * (0.16 + 0.3 * tt);
    // (the wound's pool: a low smear a little longer than wide, ragged, where the run begins)
    vec2 dw = vec2(q.x - xc + (fract(h * 53.0) - 0.5) * rW, (q.y - y0 + 0.5 * rW) * 0.8);
    float wound = dpSat(1.0 - dot(dw, dw) / (rW * rW * (0.3 + 1.0 * vnoise3(vec3(q * 11.0, h * 9.0))))) * 0.35;
    vec2 dd = vec2(q.x - xc, q.y - y1 + 0.35 * rD);
    dd.y *= dd.y > 0.0 ? 0.55 : 1.0;
    float drop = dpSat(1.0 - dot(dd, dd) / (rD * rD)) * (0.75 + 0.25 * w);
    float tk = max(body, max(wound, drop));
    if (tk > th) { th = tk; end = tt; id = h; }
  }
  // (old runs crystallised: the volatile terpenes gone, the resin turns white, opaque and matt, from the wound down
  // and in patches; a fresh run stays clear, with only a little bloom at its edges. Which runs are old is the run's
  // own, so a run is clear or crusted, not spotted at random)
  float old = step(fract(id * 29.0), uLvB.y * 0.9);
  float crust = step(1e-3, th) * max(old * smoothstep(0.45, 0.7, vnoise3(vec3(q * 6.0, 8.0)) + 0.4 * (1.0 - end)),
                                      uLvB.y * 0.6 * smoothstep(0.12, 0.0, th) * step(0.55, vnoise3(vec3(q * 11.0, 9.0))));
  c.a = th; c.b = crust; c.c = fiss; c.id = id;
  c.e = vec3(end, Pb.z, 0.0);
  // (resin is a liquid that wets the bark: it fills the fissure it runs over to a level surface, its edge thins to
  // nothing at a low contact angle (the cross-section a meniscus, not a half-cylinder), and it meets the bark in a
  // fillet (lvSmax), so a run lies in the bark rather than on it)
  float wr = smoothstep(0.0, 0.2, th);
  float top = plate + 0.25 * fiss + 0.02 + 0.34 * th - 0.6 * (1.0 - wr);
  c.h = vec2(lvSmax(plate + 0.06 * lump, top + 0.04 * lump, 0.05),
             0.5 + (1.0 - step(1e-3, th)) * 0.35 * (vnoise3(vec3(bq * 3.0, 1.0)) - 0.5) + crust * 0.35 * (vnoise3(vec3(q * 6.0, 2.0)) - 0.4));
#endif
  lvLast = c;
  return c;
}
vec2 lvHeight(vec3 p, float px) { return lvAt(p, px).h; }
`;

/** Solid lvColour(p, px, crevice, n, v): the colour, roughness, coat and glow at p. */
export const FLOW_COLOUR = /* glsl */ `
vec3 fwFilm(float x) { return 0.5 + 0.5 * cos(6.2832 * (x + vec3(0.0, 0.33, 0.67))); }
Solid lvColour(vec3 p, float px, float crevice, vec3 n, vec3 v) {
  float k = uLvA.x, var = uLvA.y;
  Lv c = lvAt(p, px);
  Solid s = solidInit(uLvK0, uLvC.x);
  vec3 col = uLvK0;
  float rough = uLvC.x;
  float mot = vnoise3(p * 2.0 + 3.0) * 0.6 + 0.4 * vnoise3(p * 7.0);
  float cv = abs(dot(n, v));
#if defined(FW_SEA)
  // (deep blue, green where light comes through a high crest, foam white and broken, the streaks thinner)
  // (deep blue, darker in the troughs, green where light comes through a high crest; under fresh foam the water
  // milky green-blue with the bubbles below the surface; the foam's lace white, thinning to grey-blue where it is old)
  col = uLvK0 * (0.8 + 0.3 * mot);
  col = mix(col, uLvK2, 0.6 * smoothstep(0.1, 0.45, c.a) * (1.0 - c.b));
  col = mix(col, uLvK3, 0.6 * smoothstep(0.05, -0.3, c.a));
  col = mix(col, mix(uLvK2, uLvK1, 0.3), 0.4 * smoothstep(0.1, 0.7, c.b));
  float foam = c.id;
  col = mix(col, uLvK1 * (0.75 + 0.25 * mot) * (0.7 + 0.3 * max(c.b, c.c)), foam);
  rough = mix(uLvC.x, 0.7, foam);
#elif defined(FW_RAPIDS)
  // (green-brown water, paler and greener where it is full of air, darker in the eddies, streaked along the flow;
  // white water with dark holes between its bubbles; wet dark boulders)
  // (the water's tone wandering with depth: tea-dark in the deep runs and eddies, greener and paler over the shallows
  // and where it is full of air, streaked along the flow)
  col = uLvK0 * (0.6 + 0.6 * mot) * (0.75 + 0.5 * c.e.y);
  col = mix(col, uLvK0 * vec3(1.5, 1.8, 1.6), 0.5 * c.e.x);
  col = mix(col, uLvK3, 0.55 * c.c);
  col = mix(col, uLvK1 * (0.75 + 0.25 * mot) * (0.55 + 0.45 * c.e.z) * (0.75 + 0.25 * c.e.x), c.a);
  vec3 rk = uLvK2 * (0.6 + 0.7 * vnoise3(p * 5.0 + c.id * 9.0));
  col = mix(col, rk, step(1e-3, c.b));
  rough = mix(mix(uLvC.x, 0.55, c.a), 0.3, step(1e-3, c.b));
#elif defined(FW_TAR)
  // (black, a faint brown where thin; oil colours in the hollows; grit and sand pale and dusty; dust dulling it)
  col = uLvK0 * (0.8 + 0.4 * mot);
  float hol = smoothstep(0.55, 0.2, c.h.y) * (1.0 - c.c);
  col += 0.05 * uLvK1 * fwFilm(0.4 + 2.0 * vnoise3(p * 3.0) + 0.6 * (1.0 - cv)) * hol;
  vec3 gv = uLvK2 * (0.6 + 0.7 * fract(c.id * 7.3)) * (0.8 + 0.3 * mot);
  col = mix(col, gv, max(c.e.x, c.e.y * 0.8));
  col = mix(col, uLvK2 * 0.45, 0.75 * c.c);
  lvCoat = vec2(1.0 - 0.9 * max(c.c, c.e.x), 0.3 * c.c);
  rough = mix(uLvC.x, 0.8, max(c.c, max(c.e.x, c.e.y)));
#elif defined(FW_SAP)
  // (bark grey-brown, the fissures darker; the resin amber, deeper with its thickness, pale where thin; white crust;
  // bubbles and specks trapped in it; light carried through it)
  vec3 bark = uLvK1 * (0.75 + 0.45 * fract(c.e.y * 5.3) * var + 0.2 * mot);
  bark = mix(bark, uLvK3, 0.7 * c.c);
  float th = c.a;
  // (the resin is a clear amber body over the bark: what is seen is the bark, lit through the resin and back out,
  // its light taken away by the resin's absorption over twice the thickness (Beer-Lambert: the body colour,
  // surface.color, is what one unit of thickness lets through, raised to the path length), and a little light
  // scattered in the resin itself. Thin: the bark's own colour, warmed; thick: deep red-amber; a pooled drop glows
  // with the light it carries through (lvGlowK))
  vec3 T = pow(max(uLvK0, vec3(1e-3)), vec3(0.4 + 3.2 * th));
  vec3 res = bark * T * 1.25 + uLvK0 * T * 0.35 * smoothstep(0.1, 0.8, th);
  // (bubbles and specks looked up only where there is resin to hold them)
  if (th > 0.0) {
    vec2 o;
    vec4 bb = lvCell2(lvPlane(p) * k * 14.0, o);
    float bub = step(0.75, fract(bb.z * 7.0)) * (1.0 - smoothstep(0.0, 0.08, abs(length(o) - 0.16))) * uLvB.z * 0.6 * smoothstep(0.15, 0.4, th);
    float speck = uLvB.z * step(0.94, fract(bb.z * 13.0)) * smoothstep(0.3, 0.2, length(o));
    res = mix(res, uLvK0 * 0.9 + 0.1, bub);
    res = mix(res, uLvK3, speck);
  }
  // (round each run the bark darkened where resin has soaked in; dirt and shadow in the crease where a drop or a
  // thick run meets the bark)
  float on = smoothstep(0.0, 0.06, th);
  bark *= 1.0 - 0.3 * smoothstep(0.0, 0.06, th + 0.03 * (mot - 0.2)) * (1.0 - on);
  col = mix(bark, res, on);
  // (the crust: white, a little grey and yellowed, powdery)
  col = mix(col, uLvK2 * (0.8 + 0.25 * mot), c.b);
  col *= 1.0 - 0.45 * lvContact(p, n, 0.04);
  lvGlowK = 0.6 * uLvK0 * uLvK0 * on * (1.0 - c.b) * smoothstep(0.15, 0.9, th);
  // (gloss and the clear coat on the resin only: the bark and the crust are dry)
  lvCoat = vec2(on * (1.0 - c.b), 0.0);
  rough = mix(0.85, uLvC.x, on);
  rough = mix(rough, 0.9, c.b);
#endif
  s.color = col * (1.0 - 0.3 * crevice);
  s.rough = clamp(rough, 0.04, 1.0);
  return s;
}
`;
