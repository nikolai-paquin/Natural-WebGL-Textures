// Feathers seen close: a bed of down, and flight or tail feathers laid side by side (a macaw's, a pheasant's). Worked
// out in the object's own coordinates (LIVING, NOISE3 and the depth layer's DEPTH_PARS first), in the plane
// q = (x + 0.7 z, y - 0.45 z) turned to the direction, their relief drawn by the shared depth layer.
// Uniforms (living/material.ts, packed by plumage/params.ts): uLvA (features per unit, variation, -, -), uLvB (the
// kind's four fields), uLvC (roughness, translucency, -, -), uLvD (direction as cos, sin; -, -); colours uLvK0 (the
// body) to uLvK3.
// One define names the kind: PL_DOWN, PL_VANE.
//
// Where the looks come from:
//  - Down: plumulaceous feathers with no vane, their soft barbs springing from a short calamus in a loose tuft, the
//    barbules long and without hooks, so the tufts interlock into a loft that traps air (Lucas & Stettenheim, "Avian
//    Anatomy: Integument", USDA Handbook 362, 1972, ch. 6; Bonser & Dawson on down structure). Each tuft here is a
//    cluster of fine barbs radiating from its middle, the tufts overlapping, the fuzz lit at grazing angles by three's
//    sheen lobe (Estevez & Kulla, "Production Friendly Microfacet Sheen BRDF", 2017, as three implements it).
//  - Vane feathers: a rachis down the middle, barbs leaving it at an acute angle and curving toward the tip, held in
//    a closed vane by hooked barbules; where the hooks have let go the vane splits into gaps between barbs (Lucas &
//    Stettenheim 1972; Prum & Williamson, "Theory of the growth and evolution of feather shape", J. Exp. Zool. 2001).
//    A macaw's colour shades from one pigment to the next along the feather (psittacofulvins and structural blue);
//    a pheasant's tail is barred across in chevrons that follow the barbs, the bars laid down as the feather grew
//    (Prum & Williamson, "Reaction-diffusion models of within-feather pigmentation patterning", Proc. R. Soc. B 2002).
//    The barbs' fine ridges draw the highlight across the vane (three's anisotropy, turned per pixel).
// Written for this project from the sources cited; no third-party shader code.

import { LIVING } from './living';

/** Lv lvAt(p, px): the kind's shapes, kept for the colour; lvHeight. */
export const PLUMAGE_HEIGHT = /* glsl */ `${LIVING}
Lv lvAt(vec3 p, float px) {
  if (vec4(p, px) == lvKey) return lvLast;
  lvKey = vec4(p, px);
  Lv c = lvNew();
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
  vec2 pl = lvTurn(lvPlane(p)), q = pl * k;
  float lump = dpLumps(p, px) - 0.5;
#if defined(PL_DOWN)
  // (tufts on jittered cells, each wider than its cell so they overlap; the highest at a point is seen; in each the
  // barbs radiate from the middle, wandering)
  vec2 wq = q + 0.4 * vec2(vnoise3(vec3(q * 0.4, 1.0)), vnoise3(vec3(q * 0.4, 4.0)));
  vec2 b = floor(wq);
  float H = 0.0, barbs = 0.5, rr = 1.0, tid = 0.0;
  float bk = 1.0 - smoothstep(0.3, 0.8, qpx * 12.0);
  vec2 bd = vec2(0.0);
  // (first the tuft on top, from its size alone; then its barbs, once)
  for (int j = 0; j < 9; j++) {
    vec2 g = vec2(float(j % 3) - 1.0, float(j / 3) - 1.0);
    float hh = hash31(vec3(b + g, 2.0));
    vec2 d = wq - (b + g + 0.5 + 0.8 * (vec2(hh, fract(hh * 37.1)) - 0.5));
    float R = 1.1 + 0.6 * fract(hh * 13.3) * (0.5 + var);
    float r = length(d) / R;
    if (r >= 1.0) continue;
    float fl = pow(1.0 - r, 0.5) * (0.6 + 0.4 * fract(hh * 5.7));
    if (fl > H) { H = fl; rr = r; tid = hh; bd = d; }
  }
  if (H > 0.0) {
    // (fine barbs as streaks of noise drawn out along the radius, wandering, rather than an even fan)
    // (read round a circle in the direction from the tuft's middle, not by angle, so there is no seam where the
    // angle wraps)
    vec2 dn = bd / max(length(bd), 1e-4);
    float wob = vnoise3(vec3(dn * 1.5, rr * 4.0 + tid * 30.0));
    float br = vnoise3(vec3(dn * (5.0 + 2.0 * tid) + 0.4 * wob, rr * 2.5 + tid * 30.0)) * 0.7 + 0.3 * vnoise3(vec3(dn * 13.0 + 0.6 * wob, rr * 6.0 + tid * 50.0));
    barbs = mix(0.5, mix(0.5, br, smoothstep(0.0, 0.3, rr)), bk);
    H *= 0.85 + 0.15 * barbs;
  }
  float loft = uLvB.x;
  c.a = H; c.b = barbs; c.c = rr; c.id = tid;
  c.h = vec2(0.5 + 0.1 * lump + 0.5 * loft * (H - 0.45), 0.5 + 0.18 * (barbs - 0.5) * (1.0 - rr * 0.5));
#elif defined(PL_VANE)
  // (a feather a lane, its rachis gently curved; barbs leaving it toward the tip and curving; splits where the
  // barbs part; the vane's edge ragged against the next feather's)
  float lane = floor(q.x), hl = hash31(vec3(lane, 1.0, 7.0));
  float xr = lane + 0.5 + 0.1 * (hl - 0.5) + 0.06 * sin(q.y * 0.6 + hl * 6.0);
  float ux = q.x - xr, ax = abs(ux), side = sign(ux);
  float rw = 0.028 * (1.0 + 0.3 * sin(q.y * 0.2 + hl * 4.0));
  float rach = sqrt(dpSat(1.0 - lsq(ux / rw)));
  float nb = 45.0;
  float sb = (q.y - ax * 1.0 - ax * ax * 0.5) * nb + side * 0.37 + 2.0 * vnoise3(vec3(ax * 3.0, q.y * 0.15, lane + side));
  // (splits: in stretches the barbs part from some way out to the edge)
  float sid = floor(sb / (11.0 + 6.0 * hl));
  float hs = hash31(vec3(sid, lane, side + 3.0));
  float split = step(hs, uLvB.x) * step(0.08 + 0.3 * fract(hs * 7.0), ax);
  float gap = split * (1.0 - smoothstep(0.0, 0.12 + 0.2 * fract(hs * 3.0), abs(fract(sb / (11.0 + 6.0 * hl)) - 0.5) * 2.0));
  float bk = 1.0 - smoothstep(0.2, 0.45, qpx * nb * 1.6);
  float barb = mix(0.5, 0.5 + 0.5 * cos(sb * 6.2832), bk);
  float edge = 0.52 - 0.04 * vnoise3(vec3(q.y * 3.0, lane, 2.0)) - 0.05 * gap;
#ifdef PL_BARRED
  // (a barred vane seen closer: each barb its own fibre, a little higher or lower than the next and its tip ending at
  // its own length, so the vane's edge is a fringe of barb ends rather than a line; here and there two barbs part,
  // a fine dark slit; toward the base of the feather (in stretches along the lane) the barbs near the rachis are
  // plumulaceous, loose and downy, without the hooked barbules that zip a vane shut (Lucas & Stettenheim 1972, ch. 6))
  float bi = floor(sb), hb = hash31(vec3(bi, lane, side + 9.0));
  edge += 0.06 * (fract(hb * 7.3) - 0.5);
  float part = step(fract(hb * 13.1), 0.12 * uLvB.x) * step(0.2 + 0.25 * fract(hb * 5.9), ax) * (1.0 - smoothstep(0.0, 0.12, abs(fract(sb) - 0.5) * 2.0 - 0.82)) * bk;
  float dn = smoothstep(0.55, 0.8, vnoise3(vec3(q.y * 0.15, lane, 5.0))) * (1.0 - smoothstep(0.08, 0.26, ax));
  barb = mix(barb, mix(0.5, vnoise3(vec3(q * vec2(30.0, 60.0), lane)), bk), dn);
  barb = mix(barb, barb * (0.8 + 0.4 * fract(hb * 3.7)), bk);
  gap = max(gap, 0.6 * part);
#endif
  float vane = smoothstep(edge, edge - 0.03, ax) * (1.0 - gap);
  c.a = vane; c.b = rach * step(ax, rw); c.c = barb; c.id = hl; c.e = vec3(ux, gap, sb / nb);
  c.h = vec2(mix(0.15, 0.5 + 0.12 * lump + 0.12 * (1.0 - ax * 2.0) + 0.25 * c.b, max(vane, c.b)),
             0.5 + 0.3 * (barb - 0.5) * vane);
#endif
  lvLast = c;
  return c;
}
vec2 lvHeight(vec3 p, float px) { return lvAt(p, px).h; }
`;

/** Solid lvColour(p, px, crevice, n, v): the colour and roughness at p. */
export const PLUMAGE_COLOUR = /* glsl */ `
Solid lvColour(vec3 p, float px, float crevice, vec3 n, vec3 v) {
  float k = uLvA.x, var = uLvA.y;
  Lv c = lvAt(p, px);
  Solid s = solidInit(uLvK0, uLvC.x);
  vec3 col = uLvK0;
  float rough = uLvC.x;
  float mot = vnoise3(p * 2.0 + 3.0) * 0.6 + 0.4 * vnoise3(p * 7.0);
  float h = fract(c.id * 7.3);
#if defined(PL_DOWN)
  // (white or grey down, each tuft its own shade, greyer toward its middle; shadow between tufts)
  col = uLvK0 * (0.85 + 0.25 * h * var) * (0.92 + 0.12 * mot);
  col = mix(mix(uLvK1, col, 0.4), col, smoothstep(0.0, 0.3 + 0.4 * uLvB.y, c.c));
  col = mix(col, uLvK2, 0.3 * smoothstep(0.7, 1.0, c.c));
  col *= 0.9 + 0.15 * c.b;
  col = mix(uLvK3, col, smoothstep(0.0, 0.35, c.a));
#elif defined(PL_VANE)
  // (the vane shading from the body colour to the second along the feather (and a little across it); pheasant bars
  // in chevrons following the barbs; the rachis pale; splits and the gaps between feathers dark; barbs' ridges
  // lighter; a sheen toward grazing)
  float along = c.e.z;
  float sh = step(0.01, uLvB.z) * smoothstep(0.85 - 0.35 * uLvB.z, 0.95 - 0.35 * uLvB.z, vnoise3(vec3(along * 0.18, c.id * 13.0, 1.0)) + 0.3 * abs(c.e.x) + 0.1 * (mot - 0.5));
  vec3 base = mix(uLvK0, uLvK1, sh) * (0.88 + 0.2 * h * var) * (0.92 + 0.12 * mot);
#ifdef PL_BARRED
  // (the bars as the feather grew them (Prum & Williamson 2002), but read barb by barb: each barb's piece of a bar
  // starts and ends a little apart from its neighbours' (its own phase), and the bar's edge leans across the barbs,
  // so it is serrated at the barbs rather than ruled; soft-edged, its darkness uneven along it and paler toward the
  // vane's edge; the downy base pale and grey. The dark melanin parts carry a thin-film sheen whose hue turns with
  // the view, copper to violet to green (structural colour of barbules: Prum, "Anatomy, physics and evolution of
  // structural colours", in Hill & McGraw, "Bird Coloration" vol. 1, 2006, ch. 7; the hue as a cosine palette of the
  // path difference, as fwFilm and the iridescence chunk do))
  float hb = hash31(vec3(floor(along * 45.0), floor(c.id * 1e3), sign(c.e.x) + 9.0));
  float ax = abs(c.e.x);
  float ph = along * 6.5 + c.id * 6.0 + 2.0 * ax + 0.5 * vnoise3(p * 3.0) + 0.35 * (hb - 0.5);
  float bar = uLvB.y * smoothstep(0.58, 0.72, 0.5 + 0.5 * sin(ph)) * (0.75 + 0.35 * vnoise3(vec3(along * 9.0, ax * 6.0, c.id * 7.0))) * (1.0 - 0.25 * smoothstep(0.3, 0.5, ax));
  base = mix(base, uLvK3 * (1.2 + 0.8 * mot), min(1.3 * bar, 1.0));
  base *= 0.82 + 0.3 * c.c;
  vec2 qq = lvTurn(lvPlane(p)) * k;
  float dn = smoothstep(0.55, 0.8, vnoise3(vec3(qq.y * 0.15, floor(qq.x), 5.0))) * (1.0 - smoothstep(0.08, 0.26, ax));
  base = mix(base, mix(uLvK2, vec3(0.6, 0.58, 0.55), 0.5) * (0.8 + 0.3 * mot), 0.8 * dn);
  bar *= 1.0 - dn;
  float cv = abs(dot(n, v));
  vec3 film = 0.5 + 0.5 * cos(6.2832 * (0.15 + 0.7 * cv + 0.25 * mot + vec3(0.0, 0.33, 0.67)));
  float gl = uLvB.w * (0.35 + 0.65 * pow(1.0 - cv, 1.5));
  base += film * uLvK0 * 0.5 * gl * (0.2 + 0.8 * bar);
  base = mix(base, uLvK2, 0.3 * uLvB.w * pow(1.0 - cv, 3.0));
#else
  float bar = uLvB.y * smoothstep(0.55, 0.62, 0.5 + 0.5 * sin(along * 3.6 + c.id * 6.0 + 0.6 * vnoise3(p * 3.0)));
  base = mix(base, uLvK3 * 1.6, bar);
  base *= 0.82 + 0.3 * c.c;
  float gl = uLvB.w * pow(1.0 - abs(dot(n, v)), 2.0);
  base = mix(base, uLvK2, gl);
#endif
  col = mix(uLvK3, base, c.a);
#ifdef PL_BARRED
  // (the rachis horn-coloured, not white: a little of the vane's colour through it, darker at its sides)
  col = mix(col, mix(uLvK2 * 0.8, base, 0.45) * (0.8 + 0.2 * mot), c.b * c.b);
#else
  col = mix(col, uLvK2 * (0.85 + 0.2 * mot), c.b);
#endif
  s.dir = vec3(uLvD.x, uLvD.y, 0.0);
  s.aniso = 0.5 * c.a;
#endif
  s.color = col * (1.0 - 0.3 * crevice);
  s.rough = clamp(rough, 0.04, 1.0);
  return s;
}
`;
