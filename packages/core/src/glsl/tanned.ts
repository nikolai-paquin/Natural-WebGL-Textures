// Leathers whose surface is more than grain: ostrich, with its quill follicles, and tooled (carved and stamped)
// leather. Worked out in the object's own coordinates (LIVING, CRACK, NOISE3 and the depth layer's DEPTH_PARS first), in
// the plane q = (x + 0.7 z, y - 0.45 z) turned to the direction, their relief drawn by the shared depth layer.
// Uniforms (living/material.ts, packed by tanned/params.ts): uLvA (features per unit, variation, -, -), uLvB (the
// kind's four fields), uLvC (roughness, translucency, -, -), uLvD (direction as cos, sin; -, -); colours uLvK0 (the
// body) to uLvK3.
// One define names the kind: TN_OSTRICH, TN_TOOLED.
//
// Where the looks come from:
//  - Ostrich leather: the quill follicles of the bird's back stay in the tanned skin as raised round bumps ("crowns"),
//    each with the hole where the feather grew, dense in the crown area and sparser toward the flanks, over a fine
//    pebbled grain; the dye pools in the holes and the bumps burnish with use (Covington, "Tanning Chemistry: The
//    Science of Leather", RSC 2009, ch. 1 on skin structure; Haines, "The Fibre Structure of Leather", 1981).
//  - Tooled leather: vegetable-tanned leather, cased (dampened) and cut with a swivel knife along the design's
//    outlines, the background beside each cut pressed down with a beveller so the design stands up, the background
//    matted with a stippling tool, the design's veins cut lighter and a few seeder stamps punched; then antiqued, the
//    dark stain left in the cuts and the hollows and wiped off the high places (Stohlman, "How to Carve Leather",
//    Craftool 1952). The design here is the contours of a warped noise (its outlines), with scrolls (spiral cuts)
//    round some points, so the cuts flow and close on themselves as carved scrollwork does; distance to a contour is
//    the noise over its gradient's length, so the cuts keep their width.
// Written for this project from the sources cited; no third-party shader code.

import { LIVING } from './living';
import { CRACK } from './crack';

/** Lv lvAt(p, px): the kind's shapes, kept for the colour; lvHeight. */
export const TANNED_HEIGHT = /* glsl */ `${LIVING}${CRACK}
float tnField(vec2 q) {
  vec2 w = q + 0.5 * vec2(vnoise3(vec3(q * 0.45, 1.0)), vnoise3(vec3(q * 0.45, 2.0)));
  return 0.65 * vnoise3(vec3(w * 0.8, 3.0)) + 0.35 * vnoise3(vec3(w * 1.7, 5.0));
}
Lv lvAt(vec3 p, float px) {
  if (vec4(p, px) == lvKey) return lvLast;
  lvKey = vec4(p, px);
  Lv c = lvNew();
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
  vec2 pl = lvTurn(lvPlane(p)), q = pl * k;
  float lump = dpLumps(p, px) - 0.5;
  vec2 o, o2;
  float n2;
#if defined(TN_OSTRICH)
  // (follicles at uneven sites, kept where the crown's density allows; each a dome with its hole; a ring of
  // pulled skin round it; pebbled grain between)
  vec2 wq = q + 0.3 * vec2(vnoise3(vec3(q * 0.3, 1.0)), vnoise3(vec3(q * 0.3, 4.0)));
  vec4 Q = ckCell(wq, 0.95, 0.2, 2.0, o, n2);
  float dens = mix(0.35, 1.0, smoothstep(0.3, 0.7, vnoise3(vec3(q * 0.07, 1.0)) + 0.2 * (uLvB.y - 0.5)));
  float there = step(fract(Q.z * 7.0), uLvB.x * dens);
  float R = (0.3 + 0.1 * fract(Q.z * 3.0)) * (0.9 + 0.2 * var);
  float r = length(o * vec2(1.0, 0.9 + 0.2 * fract(Q.z * 5.0)));
  float bump = there * pow(dpSat(1.0 - lsq(r / R)), 0.8);
  float hole = there * smoothstep(R * 0.28, R * 0.14, r);
  float pull = there * exp(-lsq((r - R * 1.15) / (0.06 * R + 0.02)));
  vec4 G = ckCell(q * 3.5 + 7.0, 0.9, 0.25, 5.0, o2, n2);
  float gk = 1.0 - smoothstep(0.3, 0.8, qpx * 4.0);
  float grain = (1.0 - smoothstep(0.0, 0.08, G.x)) * gk * uLvB.z;
  c.a = bump; c.b = hole; c.c = grain; c.id = Q.z; c.e = vec3(pull, there, r / max(R, 1e-3));
  c.h = vec2(0.5 + 0.15 * lump + 0.35 * bump - 0.5 * hole,
             0.5 - 0.25 * grain * (1.0 - bump) - 0.15 * pull);
#elif defined(TN_TOOLED)
  // (the design's outlines as the field's contour; the background beside them bevelled down and matted; veins cut
  // lighter inside the design; scrolls; seeder stamps)
  float F = tnField(q);
  float e = 0.04;
  vec2 gF = vec2(tnField(q + vec2(e, 0.0)) - F, tnField(q + vec2(0.0, e)) - F) / e;
  float gl = max(length(gF), 0.05);
  float L = 0.5;
  float dist = (F - L) / gl;
  float cw = 0.035 + 0.5 * qpx;
  float cut = exp(-lsq(dist / cw));
  float design = smoothstep(-0.02, 0.02, dist);
  float bev = smoothstep(-0.28, -0.02, dist) * (1.0 - design);
  // (veins: lighter cuts along two inner contours, broken)
  float dv1 = (F - L - 0.09) / gl, dv2 = (F - L - 0.18) / gl;
  float vk = smoothstep(0.4, 0.6, vnoise3(vec3(q * 1.2, 4.0)));
  float vein = max(exp(-lsq(dv1 / (cw * 0.6))), exp(-lsq(dv2 / (cw * 0.6)))) * vk * design;
  // (scrolls: a spiral cut round some points, inside the design)
  vec4 S = lvCell2(q * 0.7 + 3.0, o2);
  float sr = length(o2), sa = atan(o2.y, o2.x);
  float spR = 0.4 + 0.15 * fract(S.z * 7.0);
  float spiral = step(fract(S.z * 5.0), uLvB.w) * smoothstep(spR, spR - 0.05, sr) * exp(-lsq((fract(sr * 7.0 - sa / 6.2832 * (fract(S.z * 3.0) > 0.5 ? 1.0 : -1.0)) - 0.5) / 0.12));
  float scroll = spiral * design;
  // (matting: a stipple of small pits over the background)
  vec4 M = lvCell2(q * 14.0 + 1.0, o2);
  float mk = 1.0 - smoothstep(0.3, 0.8, qpx * 14.0);
  float mat = (1.0 - design) * (1.0 - smoothstep(0.15, 0.32, length(o2))) * mk * uLvB.x;
  // (seeder stamps: small rings in the design)
  vec4 Sd = lvCell2(q * 3.0 + 8.0, o2);
  float seed = design * step(fract(Sd.z * 9.0), uLvB.z * 0.5) * exp(-lsq((length(o2) - 0.12) / 0.04)) * step(0.08, dist);
  // (the bevel pressed deepest against the cut, rising to the background's level away from it)
  float hdes = mix(0.36 - 0.14 * smoothstep(-0.28, -0.02, dist), 0.75, design);
  c.a = design; c.b = cut + 0.6 * vein + 0.8 * scroll; c.c = mat; c.id = S.z; c.e = vec3(bev, seed, dist);
  c.h = vec2(0.5 + 0.1 * lump + 0.5 * (hdes - 0.5) - 0.3 * cut,
             0.5 - 0.35 * (0.6 * vein + 0.8 * scroll) - 0.3 * mat - 0.3 * seed + 0.06 * (vnoise3(p * 40.0) - 0.5));
#endif
  lvLast = c;
  return c;
}
vec2 lvHeight(vec3 p, float px) { return lvAt(p, px).h; }
`;

/** Solid lvColour(p, px, crevice, n, v): the colour and roughness at p. */
export const TANNED_COLOUR = /* glsl */ `
Solid lvColour(vec3 p, float px, float crevice, vec3 n, vec3 v) {
  float k = uLvA.x, var = uLvA.y;
  Lv c = lvAt(p, px);
  Solid s = solidInit(uLvK0, uLvC.x);
  vec3 col = uLvK0;
  float rough = uLvC.x;
  float mot = vnoise3(p * 2.0 + 3.0) * 0.6 + 0.4 * vnoise3(p * 7.0);
  float h = fract(c.id * 7.3);
#if defined(TN_OSTRICH)
  // (dyed hide, mottled; the bumps a shade darker where the dye took, their tops burnished; holes dark; grain lines
  // darker)
  col = uLvK0 * (0.82 + 0.3 * mot);
  col = mix(col, uLvK1, 0.35 * smoothstep(0.1, 0.8, c.a) * (0.7 + 0.3 * h * var));
  col = mix(col, uLvK2, uLvB.w * 0.5 * smoothstep(0.6, 1.0, c.a));
  col = mix(col, uLvK3, 0.85 * c.b);
  col = mix(col, uLvK1 * 0.8, 0.5 * c.c);
  rough = mix(uLvC.x, uLvC.x * 0.55, uLvB.w * smoothstep(0.4, 1.0, c.a));
#elif defined(TN_TOOLED)
  // (tan leather; the antique stain dark in the cuts, the bevels and the matted background, wiped off the design's
  // high places, which are burnished)
  float stain = uLvB.y * dpSat(0.85 * c.b + 0.6 * (1.0 - c.a) + 0.4 * c.e.x + 0.6 * c.c + 0.5 * c.e.y);
  col = uLvK0 * (0.85 + 0.25 * mot);
  col = mix(col, uLvK2, 0.35 * c.a * smoothstep(0.1, 0.6, c.e.z) * (0.6 + 0.4 * mot));
  col = mix(col, uLvK1 * (0.8 + 0.3 * mot), stain);
  col = mix(col, uLvK3, 0.6 * dpSat(c.b) * uLvB.y);
  rough = mix(uLvC.x * 0.75, 0.85, 1.0 - c.a);
#endif
  s.color = col * (1.0 - 0.3 * crevice);
  s.rough = clamp(rough, 0.04, 1.0);
  return s;
}
`;
