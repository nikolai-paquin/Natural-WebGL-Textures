// Bare skins: a frog's wet skin, a toad's warts, a bat's wing membrane and a whale's skin with its barnacles and scars.
// Worked out in the object's own coordinates (LIVING, CRACK, NOISE3 and the depth layer's DEPTH_PARS first), in the
// plane q = (x + 0.7 z, y - 0.45 z) turned to the direction, their relief drawn by the shared depth layer.
// Uniforms (living/material.ts, packed by skin/params.ts): uLvA (features per unit, variation, -, -), uLvB (the kind's
// four fields), uLvC (roughness, translucency, -, -), uLvD (direction as cos, sin; -, -); colours uLvK0 (the body) to
// uLvK3. The frog's clear coat varies pixel by pixel (lvCoat).
// One define names the kind: SK_FROG, SK_TOAD, SK_BATWING, SK_WHALE.
//
// Where the looks come from:
//  - Frog (as Rana temporaria): smooth glandular skin kept wet by mucus, finely granular, with paired dorsolateral
//    folds running down the back; dark spots, some with pale rims; the mucus lying unevenly, so the gloss varies
//    (Duellman & Trueb, "Biology of Amphibians", 1986, ch. 13 on the integument).
//  - Toad (as Bufo bufo): dry keratinised skin covered in warts of every size, each a cluster of granular glands
//    capped with small dark keratinous spicules; large paired parotoid glands behind the head, pitted with the ducts'
//    pores; mottled dark round the warts (Duellman & Trueb 1986; Toledo & Jared, "Cutaneous granular glands and
//    amphibian venoms", Comp. Biochem. Physiol. 1995).
//  - Bat wing: a thin two-layered membrane stretched between the long finger bones, crossed by bundles of elastin
//    and muscle fibres that keep it taut and wrinkle it when furled, with blood vessels branching through it and a
//    few healed punctures (Swartz et al., "Wing structure and the aerodynamic basis of flight in bats", AIAA 2007;
//    Cheney et al., "Membrane muscle function in the compliant wings of bats", Bioinsp. Biomim. 2014). Light comes
//    through it.
//  - Whale skin (as a grey or humpback whale's): smooth, rubbery, finely creased; acorn barnacles (Coronula,
//    Cryptolepas) set in clusters, each a crater with ribbed plates; orange whale lice (cyamids) round them; white
//    scars: parallel rake marks left by orca teeth and pale rings where barnacles fell away; pale mottling (Jones,
//    Swartz & Leatherwood, "The Gray Whale", Academic Press 1984; Rice & Wolman 1971 on barnacle scars).
// Written for this project from the sources cited; no third-party shader code.

import { LIVING } from './living';
import { CRACK } from './crack';

/** Lv lvAt(p, px): the kind's shapes, kept for the colour; lvHeight. */
export const SKIN_HEIGHT = /* glsl */ `${LIVING}${CRACK}
vec2 lvCoat = vec2(1.0, 0.0);
vec2 lvTmp = vec2(0.0);
float skCrease(float n, float f, float w) { return dpSat(1.0 - abs(fract(n * f + 0.5) - 0.5) / w); }
Lv lvAt(vec3 p, float px) {
  if (vec4(p, px) == lvKey) return lvLast;
  lvKey = vec4(p, px);
  Lv c = lvNew();
  float k = uLvA.x, var = uLvA.y, qpx = px * k;
  vec2 pl = lvTurn(lvPlane(p)), q = pl * k;
  float lump = dpLumps(p, px) - 0.5;
  vec2 wq = q + 0.35 * vec2(vnoise3(vec3(q * 0.4, 1.0)), vnoise3(vec3(q * 0.4, 4.0)));
  vec2 o, o2;
  float n2;
#if defined(SK_FROG)
  // (fine granules; two dorsolateral folds along the back, raised, broken here and there; spots, some pale-rimmed)
  vec4 G = ckCell(wq * 7.0, 0.95, 0.25, 2.0, o, n2);
  float gk = 1.0 - smoothstep(0.3, 0.8, qpx * 9.0);
  float gd = length(o) / max(length(o) + G.x, 1e-4);
  float gran = mix(0.6, sqrt(dpSat(1.0 - gd * gd)), gk);
  float xr = pl.x * 1.3 + 0.18 * vnoise3(vec3(pl * 1.5, 3.0));
  float ridge = exp(-lsq((abs(fract(xr) - 0.5) - 0.32) / 0.05)) * uLvB.y * smoothstep(0.25, 0.45, vnoise3(vec3(pl * 2.0, 6.0)));
  vec4 S = lvCell2(wq * 0.8 + 3.0, o2);
  float R = 0.2 + 0.18 * fract(S.z * 7.0);
  float sd = length(o2 * vec2(1.0, 0.8 + 0.4 * fract(S.z * 3.0))) + 0.06 * (vnoise3(vec3(q * 3.0, S.z * 9.0)) - 0.5);
  float there = step(fract(S.z * 13.0), uLvB.x);
  float spot = there * smoothstep(R, R - 0.04, sd);
  float halo = there * step(0.5, fract(S.z * 5.0)) * smoothstep(R + 0.09, R + 0.03, sd) * (1.0 - spot);
  float wet = uLvB.w * smoothstep(0.3, 0.7, vnoise3(p * 1.6 + 2.0) + 0.2 * vnoise3(p * 7.0));
  lvCoat = vec2(0.25 + 0.75 * wet, 0.25 * (1.0 - wet));
  c.a = gran; c.b = spot; c.c = halo; c.id = S.z; c.e = vec3(ridge, wet, 0.0);
  c.h = vec2(0.5 + 0.2 * lump + 0.35 * ridge, 0.5 + 0.22 * uLvB.z * (gran - 0.6));
#elif defined(SK_TOAD)
  // (warts in uneven cells, some cells left as plain granular skin; tiny dark spicules on each wart's top; parotoid
  // glands as large pitted bulges)
  // (warts on jittered sites, many small and a few large, each with a lobed outline and its own height, some barely
  // risen; a second, finer set in the gaps and crowding the large ones, so they cluster and overlap. Each is the same
  // skin swollen: a low skirt round its foot, joined to the dome by a fillet (lvSmax), the skin creased radially
  // where it is drawn up into it)
  vec4 W = lvCell2(wq, o);
  float R = 0.15 + 0.22 * fract(W.z * 19.0);
  float ang = atan(o.y, o.x);
  float lob = 1.0 + 0.15 * lvLobe(ang, W.z);
  float r = length(o * vec2(1.0, 0.85 + 0.3 * fract(W.z * 2.7))), d = r / (R * lob);
  float there = step(fract(W.z * 7.0), 0.45 + 0.5 * uLvB.x);
  float hw = (0.45 + 0.55 * smoothstep(0.15, 0.4, R)) * (0.55 + 0.55 * fract(W.z * 3.3));
  // (the skin a wart draws up round it fades out before its cell's edge, so neighbouring cells meet without a seam;
  // the wart itself only at the very edge, so a large one crowded by its neighbour is pressed flat there, not cut)
  float ef = smoothstep(0.0, 0.35, W.y - W.x), cf = smoothstep(0.0, 0.05, W.y - W.x);
  float core = pow(dpSat(1.0 - d * d), 0.9) * hw, skirt = 0.28 * hw * lsq(dpSat(1.0 - (d - 0.6) / 1.0));
  float wart = there * lvSmax(core * cf, skirt * ef, 0.35 * hw * ef) * smoothstep(2.2, 0.9, d);
  vec2 o3;
  vec4 W2 = lvCell4(wq * 2.3 + 5.0, o3);
  float d2 = length(o3) / ((0.16 + 0.14 * fract(W2.z * 11.0)) * (1.0 + 0.12 * lvLobe(atan(o3.y, o3.x), W2.z)));
  float h2 = step(fract(W2.z * 5.0), 0.05 + 0.2 * uLvB.x) * (0.18 + 0.2 * fract(W2.z * 3.0)) * smoothstep(0.0, 0.3, W2.y - W2.x);
  float small = h2 * lvSmax(pow(dpSat(1.0 - d2 * d2), 0.9), 0.25 * lsq(dpSat(1.0 - (d2 - 0.6) / 0.8)), 0.35) * smoothstep(2.0, 0.9, d2);
  wart = max(wart, small);
  // (on some, the skin creased toward the foot where it is drawn up, the creases broken and uneven)
  float wrink = there * ef * step(fract(W.z * 29.0), 0.55) * smoothstep(0.8, 1.0, d) * smoothstep(1.6, 1.15, d)
    * smoothstep(-0.2, 0.6, lvLobe(ang * 1.7, W.z * 3.0)) * (0.5 + 0.5 * cos(ang * 13.0 + W.z * 40.0 + 2.0 * lvLobe(ang * 2.0, W.z)));
  // (spicules and pores looked up only where there can be any: the lookups are dear and most of the skin has neither)
  float spic = 0.0, pore = 0.0;
  if (there * cf > 0.0 && d < 0.6) spic = step(0.75, vnoise3(vec3(q * 7.0, W.z * 11.0))) * smoothstep(0.6, 0.2, d) * (1.0 - smoothstep(0.3, 0.8, qpx * 7.0));
  float gn = vnoise3(vec3(pl.x * 1.2, pl.y * 0.6, 8.0)) + 0.15 * vnoise3(vec3(pl * 4.0, 2.0));
  float gland = uLvB.y * smoothstep(0.62, 0.74, gn);
  if (gland > 0.0) {
    vec4 Pc = lvCell2(q * 2.5 + 7.0, o2);
    pore = gland * smoothstep(0.16, 0.08, length(o2)) * step(0.4, fract(Pc.z * 3.0)) * (1.0 - smoothstep(0.3, 0.8, qpx * 2.5));
  }
  float grit = dpGrit(vec3(q * 3.0, 1.0), qpx * 3.0);
  c.a = wart; c.b = spic; c.c = gland; c.id = W.z; c.e = vec3(d, pore, there * ef);
  c.h = vec2(0.5 + 0.18 * lump + 0.4 * (wart - 0.25) + 0.3 * smoothstep(0.62, 0.8, gn) * uLvB.y,
             0.5 + 0.35 * (grit - 0.5) * (1.0 - 0.45 * wart) + 0.2 * spic - 0.4 * pore - 0.1 * wrink * (1.0 - smoothstep(0.3, 0.8, qpx * 9.0)));
#elif defined(SK_BATWING)
  // (finger bones as long rods; elastin bundles crossing the membrane between them, wavering; vessels branching;
  // healed punctures)
  float xb = pl.x * k * 0.8 + 0.15 * pl.y * k * 0.35 + 0.08 * vnoise3(vec3(pl * 0.8, 1.0));
  float lane = floor(xb), fb = fract(xb) - 0.5 - 0.15 * (hash31(vec3(lane, 1.0, 2.0)) - 0.5);
  float bw = 0.06 * (0.7 + 0.5 * hash31(vec3(lane, 3.0, 2.0)));
  float bt = abs(fb) / bw;
  float joint = exp(-lsq(fract(pl.y * k * 0.18 + hash31(vec3(lane, 5.0, 1.0))) - 0.5) / 0.004);
  float bone = uLvB.x * sqrt(dpSat(1.0 - bt * bt / (1.0 + 0.8 * joint)));
  float fk = 1.0 - smoothstep(0.3, 0.8, qpx * 5.0);
  float fa = pl.y * k * 2.5 + 0.8 * vnoise3(vec3(pl * k * 0.6, 4.0)) + 0.3 * fb;
  float fibre = (0.5 + 0.5 * sin(fa * 6.2832)) * smoothstep(0.35, 0.6, vnoise3(vec3(pl * k * vec2(0.4, 1.5), 7.0)) + 0.2) * fk;
  float wr = vnoise3(vec3(pl * k * vec2(2.0, 0.6), 5.0));
  vec3 vq = vec3(pl * k * 1.4, 2.0);
  vq += 0.5 * vec3(vnoise3(vq * 0.6), vnoise3(vq * 0.6 + 3.0), 0.0);
  float vn = vnoise3(vq);
  float vessel = uLvB.z * (1.0 - smoothstep(0.0, 0.025 + qpx * 0.02, abs(vn - 0.5))) * smoothstep(0.3, 0.55, vnoise3(vq * 0.5 + 9.0));
  vec4 H = lvCell2(q * 0.9 + 4.0, o2);
  float hd = length(o2);
  float scar = step(fract(H.z * 9.0), uLvB.w * 0.6) * exp(-lsq((hd - 0.08) / 0.035)) * (1.0 - bone);
  c.a = bone; c.b = fibre; c.c = vessel; c.id = H.z; c.e = vec3(scar, wr, joint);
  c.h = vec2(0.5 + 0.12 * lump + 0.45 * bone + 0.08 * (wr - 0.5),
             0.5 + 0.6 * uLvB.y * (fibre - 0.5) * (1.0 - bone) + 0.12 * vessel + 0.2 * scar);
#elif defined(SK_WHALE)
  // (fine creases in two families; barnacles in clusters, each a ribbed crater; lice round them; rake scars in
  // parallel sets; rings where barnacles fell away; pale mottling)
  float cr1 = skCrease(vnoise3(vec3(pl * k * vec2(0.6, 2.2), 1.0)), 5.0, 0.06), cr2 = skCrease(vnoise3(vec3(pl * k * vec2(2.4, 0.5), 2.0)), 4.0, 0.05);
  float crease = 0.6 * max(cr1, 0.5 * cr2) * (1.0 - smoothstep(0.3, 0.8, qpx * 8.0));
  // (the barnacles, Coronula, sit sunk in the skin, which grows up round them in a collar: each shell a ribbed crown
  // standing out of that collar, joined to it by a fillet (lvSmax); sizes from young to old, outlines a little
  // lobed, some barely out of the skin; all of it faded before the cell's edge so neighbours meet without a seam)
  vec4 B = lvCell2(wq * 2.2 + 1.0, o2);
  float ang = atan(o2.y, o2.x);
  float R = (0.2 + 0.24 * fract(B.z * 7.0)) * (1.0 + 0.08 * lvLobe(ang, B.z));
  float bd = length(o2) / R;
  float clus = smoothstep(0.5, 0.62, vnoise3(vec3(q * 0.35, 3.0)) + 0.5 * uLvB.x - 0.2);
  float ef = smoothstep(0.0, 0.2, B.y - B.x);
  float there = clus * step(fract(B.z * 13.0), 0.85) * ef;
  float rise = 0.55 + 0.45 * fract(B.z * 3.1);
  float isB = there * smoothstep(1.0, 0.85, bd);
  float cone = rise * min(dpSat(1.0 - bd) * 1.6, 0.85);
  float collar = (0.18 + 0.12 * rise) * lsq(dpSat(1.0 - (bd - 0.75) / 0.75));
  float ribs = 0.5 + 0.5 * cos(ang * 12.0 + B.z * 20.0 + 3.0 * vnoise3(vec3(o2 * 8.0, B.z)));
  float crater = smoothstep(0.32, 0.2, bd + 0.08 * (ribs - 0.5));
  float barn = there * (lvSmax(cone * (0.8 + 0.2 * ribs * smoothstep(1.0, 0.8, bd)), collar, 0.12) - 0.7 * rise * crater) * smoothstep(1.9, 1.2, bd);
  // (the lice looked up only where there can be any, round a cluster and off the shells)
  float lice = smoothstep(0.35, 0.55, clus) * (1.0 - isB) * uLvB.z;
  if (lice > 0.0) {
    vec2 oL;
    vec4 Lc = lvCell2(q * 9.0 + 5.0, oL);
    lice *= step(fract(Lc.z * 7.0), 0.4) * smoothstep(0.24, 0.14, length(oL * vec2(1.0, 1.7)));
  }
  // (rakes: in some coarse cells, three or four parallel lines at the cell's own angle, over a stretch)
  vec4 Rk = lvCell2(q * 0.9 + 9.0, o2);
  float ra = Rk.z * 6.2832;
  vec2 rd = vec2(cos(ra), sin(ra));
  float along = dot(o2, rd), across = dot(o2, vec2(-rd.y, rd.x));
  float nl = 3.0 + floor(fract(Rk.z * 5.0) * 2.0);
  float sp = 0.05 + 0.02 * fract(Rk.z * 3.0);
  float lines = step(fract(Rk.z * 11.0), uLvB.y) * step(abs(across), 0.5 * sp * nl) * (1.0 - smoothstep(0.15, 0.32, abs(along) + 0.08 * (vnoise3(vec3(across * 30.0, Rk.z * 9.0, 1.0)) - 0.5)));
  float rake = lines * (1.0 - smoothstep(0.003, 0.008 + qpx * 0.6, abs(fract(across / sp + 0.5 * mod(nl, 2.0)) - 0.5) * sp));
  float ring = (1.0 - clus) * ef * step(fract(B.z * 23.0), uLvB.y * 0.2) * exp(-lsq((bd - 0.6) / 0.08)) * smoothstep(0.35, 0.6, vnoise3(vec3(ang * 1.5, B.z * 9.0, 1.0)));
  c.a = barn; c.b = isB; c.c = lice; c.id = B.z; c.e = vec3(rake, ring, crease);
  lvTmp = vec2(bd, there);
  c.h = vec2(0.5 + 0.15 * lump + 0.55 * barn - 0.08 * rake,
             0.5 - 0.18 * crease * (1.0 - isB) + 0.15 * isB * (ribs - 0.5) - 0.1 * rake + 0.08 * ring + 0.1 * lice);
#endif
  lvLast = c;
  return c;
}
vec2 lvHeight(vec3 p, float px) { return lvAt(p, px).h; }
`;

/** Solid lvColour(p, px, crevice, n, v): the colour and roughness at p. */
export const SKIN_COLOUR = /* glsl */ `
Solid lvColour(vec3 p, float px, float crevice, vec3 n, vec3 v) {
  float k = uLvA.x, var = uLvA.y;
  Lv c = lvAt(p, px);
  Solid s = solidInit(uLvK0, uLvC.x);
  vec3 col = uLvK0;
  float rough = uLvC.x;
  float mot = vnoise3(p * 2.0 + 3.0) * 0.6 + 0.4 * vnoise3(p * 7.0);
  float h = fract(c.id * 7.3);
#if defined(SK_FROG)
  // (olive-brown, mottled; the folds paler; dark spots, pale rims round some; the granules' tops a touch lighter)
  col = uLvK0 * (0.8 + 0.35 * mot);
  col = mix(col, uLvK2, 0.2 * c.e.x);
  col = mix(col, uLvK2, 0.7 * c.c);
  col = mix(col, uLvK1 * (0.8 + 0.3 * h * var), c.b);
  col *= 0.92 + 0.12 * c.a;
  rough = mix(uLvC.x, 0.25, c.e.y);
#elif defined(SK_TOAD)
  // (dull olive-brown, the same skin and its mottling running over the warts; dark blotches round the feet of some,
  // broken and fading out into the skin; the crowns warmer, the lower flanks and the creases at the foot darker;
  // spicules dark; the glands paler, their pores dark)
  float d = c.e.x, on = c.e.z;
  float blot = step(0.6, fract(c.id * 17.0)) * on * smoothstep(0.2, 0.9, d) * smoothstep(1.9, 1.0, d);
  if (blot > 0.0) blot *= smoothstep(0.25, 0.65, vnoise3(p * k * 2.5 + c.id * 9.0));
  col = uLvK0 * (0.78 + 0.4 * mot) * (0.9 + 0.2 * h * var);
  col = mix(col, uLvK1, 0.5 * blot);
  col = mix(col, uLvK2, 0.35 * smoothstep(0.2, 0.7, c.a) * (1.0 - 0.6 * blot));
  col *= 1.0 - 0.22 * on * smoothstep(0.45, 0.95, d) * smoothstep(1.35, 0.95, d);
  col *= 1.0 - 0.55 * lvContact(p, n, 0.07);
  col = mix(col, mix(uLvK0, uLvK2, 0.5) * 1.1, 0.5 * c.c);
  col = mix(col, uLvK3, max(c.b * 0.8, c.e.y));
  rough = mix(uLvC.x, 0.95, c.b);
#elif defined(SK_BATWING)
  // (dark brown-grey membrane, a little paler on the fibres; bones paler; vessels dark red-brown; scars pale)
  col = uLvK0 * (0.85 + 0.25 * mot) * (0.9 + 0.2 * c.b);
  col = mix(col, uLvK1 * (0.8 + 0.3 * mot), smoothstep(0.0, 0.5, c.a));
  col = mix(col, uLvK2, 0.75 * c.c);
  col = mix(col, uLvK1 * 1.1, 0.6 * c.e.x);
#elif defined(SK_WHALE)
  // (slate grey, pale mottling; white scars; barnacles cream-grey, their craters dark; lice orange)
  float mo = uLvB.w * smoothstep(0.55, 0.75, vnoise3(p * 1.2 + 5.0) + 0.25 * vnoise3(p * 6.0));
  col = uLvK0 * (0.85 + 0.25 * mot);
  col = mix(col, mix(uLvK0, uLvK1, 0.55), mo);
  col = mix(col, uLvK1, max(c.e.x * 0.85, c.e.y * 0.7));
  // (the shell cream-grey, its lower flanks and its foot darker, the crater dark; the skin's mottling carried onto
  // it faintly; a pale stained ring on the collar where the base plate spreads under the skin; dirt in the crease
  // round the foot)
  vec2 bt = lvTmp;
  vec3 bc = mix(uLvK2, uLvK0, 0.35 * vnoise3(p * 40.0) + 0.2 * mo) * (0.7 + 0.35 * h) * (0.8 + 0.3 * mot);
  bc *= 1.0 - 0.3 * smoothstep(0.55, 0.95, bt.x);
  col = mix(col, mix(uLvK0, uLvK1, 0.3) * (0.85 + 0.3 * mot), 0.4 * bt.y * smoothstep(0.88, 1.0, bt.x) * smoothstep(1.35, 1.08, bt.x) * smoothstep(0.3, 0.6, vnoise3(p * k * 4.0 + c.id * 7.0)));
  col = mix(col, mix(bc, uLvK0 * 0.15, smoothstep(0.1, -0.2, c.a)), c.b);
  col *= 1.0 - 0.6 * lvContact(p, n, 0.07);
  col = mix(col, uLvK3 * (0.8 + 0.4 * mot), c.c);
  rough = mix(uLvC.x, 0.9, max(c.b, c.c));
#endif
  s.color = col * (1.0 - 0.3 * crevice);
  s.rough = clamp(rough, 0.04, 1.0);
  return s;
}
`;
