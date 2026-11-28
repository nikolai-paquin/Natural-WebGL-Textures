// Glass's newer parts (fluted, frosted, cracked, stained and dichroic glass), compiled in by defines only for the
// presets that use them (LC_X and one define per part), with their relief drawn by the shared depth layer (depth.ts), so
// flutes, lead cames and cracks are real relief: displaced where the mesh is dense enough, marched, self-shadowed,
// and, through the normal they give, refracting what is seen through the glass. Uniforms, packed by lucent/params.ts:
//   uLcA, uLcC as for all glass (scale, frost)       uLcE (flutes, flutes per unit, cracks, crack cells per unit)
//   uLcF (stain, pieces per unit, dichroic, the coating's thickness nm)
//   uLcG (droplets, drops per unit, runs, frost ferns)   uLcH (fern seeds per unit, soap film, its thickness nm, time s)
//   colours uLcK0..uLcK3 the stained pieces' colours, uLcK4 the lead came.
// Flutes (reeded glass): parallel half-round reeds pressed into the face, along y. Each reed is a cylindrical lens, so
// what is behind is squeezed and repeated reed by reed, as in a real reeded pane. Frost: a sandblasted or acid-etched
// face, pits at two scales, which the lucent shader also blurs (it reads a rougher level of the room's light).
// Cracks: a pane cracked in a network of shards (Worley 1996 cells, with the distance to the true wall between the
// nearest two, as in glsl/ceramic.ts); each crack is a plane through the glass, a mirror that flashes when a light
// stands at its angle, and each shard sits a little askew, so it bends the view behind by its own amount.
// Stained glass: pieces of coloured glass in a network of H-section lead cames, soldered (cells again, irregular:
// warped), each piece its own colour from the palette and slightly uneven, so it catches the light at its own angle
// (Lee, Seddon & Stephens, "Stained Glass", 1976, on antique glass and leading). Dichroic glass: a stack of thin oxide
// layers whose reflectance is interference, 2 n d cos(theta_t) (Born & Wolf, "Principles of Optics", ch. 7), as for a
// single film, squared for a stack: it reflects one colour and lets the rest through, and both shift toward blue as one
// looks across it.
// Condensation: water condensed on a cold pane as drops, each a spherical cap held by surface tension (its contact
// angle on glass well under ninety degrees, so a low lens: de Gennes, Brochard-Wyart & Quere, "Capillarity and
// Wetting Phenomena", 2004, ch. 1), large ones scattered among a mist of tiny ones (breath figures: Beysens, "Dew
// nucleation and growth", C. R. Physique 2006); the mist scatters, a large drop is a clear lens that bends the view
// behind (its slope tilts the normal the refraction follows), and where one has grown heavy and run it has swept a
// clear trail and stopped as a drop at its foot.
// Fern frost: ice grows over cold glass as dendrites, branching at sixty degrees as the hexagonal crystal does,
// finer branches off the branches (Libbrecht, "The physics of snow crystals", Rep. Prog. Phys. 2005); drawn as stems
// from scattered seeds with side branches every so far along them, shorter towards the tip. The ice is fine relief and
// scatters light white.
// Soap film: a film of water between two layers of soap, a few hundred nanometres thick, coloured by interference as
// a single film (glsl/film.ts, about 8% at the peaks for an index of 1.33). It drains under gravity, thin at the top,
// where it goes black once thinner than a quarter of the shortest wavelength, thicker below (Isenberg, "The Science of
// Soap Films and Soap Bubbles", 1978, ch. 3), and stirred into swirls; its clock stands still under reduced motion.
// Written for this project from the sources cited; no third-party shader code.

/** glassHeight(p, px) and the masks it shares with the colour: lcStainAt, lcCrackAt. */
export const GLASS_HEIGHT = /* glsl */ `
// (8-cell Worley: x the distance to the true wall between the nearest two cells, y the nearest cell's id, zw spare;
// dir the wall's normal, object space)
vec4 lcCell(vec3 q, out vec3 dir) {
  vec3 b = floor(q - 0.5), f = q - b, n1 = vec3(9.0), n2 = vec3(9.0);
  float d1 = 9.0, d2 = 9.0, id = 0.0;
  for (int k = 0; k < 8; k++) {
    vec3 c = vec3(float(k & 1), float((k >> 1) & 1), float(k >> 2));
    float h = hash31(b + c);
    vec3 o = c + 0.25 + 0.5 * fract(h * vec3(1.0, 17.13, 41.71)) - f;
    float d = dot(o, o);
    if (d < d1) { d2 = d1; n2 = n1; d1 = d; n1 = o; id = fract(h * 93.71); } else if (d < d2) { d2 = d; n2 = o; }
  }
  vec3 w = n2 - n1;
  dir = w / max(length(w), 1e-5);
  return vec4(dot(0.5 * (n1 + n2), dir), id, sqrt(d1), 0.0);
}
// (stained glass's pieces, in object units: x the distance to the nearest came's middle, y the piece's id)
vec4 lcStainAt(vec3 p, out vec3 dir) {
  vec3 q = p * uLcF.y;
  q += 0.35 * (vec3(vnoise3(q * 0.8), vnoise3(q * 0.8 + 7.1), vnoise3(q * 0.8 + 3.7)) - 0.5);
  vec4 c = lcCell(q * vec3(1.0, 1.0, 0.35), dir);
  c.x /= uLcF.y;
  return c;
}
vec4 lcCrackAt(vec3 p, out vec3 dir) {
  vec4 c = lcCell(p * uLcE.w + 0.15 * vnoise3(p * uLcE.w * 3.0), dir);
  c.x /= uLcE.w;
  return c;
}
// (condensation: drops at two sizes, each a spherical cap, a lens; where a large drop has run down it has swept the
// mist from a trail behind it. x the drops' height 0..1, y how misted the glass is here, 0 to 1)
vec2 lcDrops(vec3 p, float px) {
  float k = uLcG.y, cov = uLcG.x;
  vec2 q = vec2(p.x + 0.7 * p.z, p.y - 0.45 * p.z);
  // (runs: in some columns a drop has slid from where it started down to where it stopped)
  float col = floor(q.x * k * 0.5), hc = hash31(vec3(col, 3.0, 7.0));
  float run = step(1.0 - uLcG.z * 0.6, hc), top = 1.2 - 2.4 * fract(hc * 13.7), stop = top - 0.4 - 0.9 * fract(hc * 5.3);
  float cx = (col + 0.5 + 0.3 * (fract(hc * 31.1) - 0.5)) / (k * 0.5) + 0.01 * sin(q.y * 23.0 + hc * 9.0);
  float w = (0.35 + 0.25 * fract(hc * 71.3)) / k;
  float inTrail = run * step(stop, q.y) * step(q.y, top) * (1.0 - smoothstep(w * 0.5, w * 0.62, abs(q.x - cx)));
  float endDrop = run * sqrt(dpSat(1.0 - (pow(q.x - cx, 2.0) + pow((q.y - stop) * 0.8, 2.0)) / (w * w * 0.8)));
  // (the drops: one per cell where the cell's hash says, sized by it; the mist: a finer field of them)
  vec4 c = dpCell4(vec3(q * k, 0.5));
  float r = (0.18 + 0.32 * fract(c.z * 7.3)) * step(1.0 - cov, c.z);
  float big = sqrt(dpSat(1.0 - c.x * c.x / max(r * r, 1e-4))) * step(1e-4, r);
  vec4 m = dpCell4(vec3(q * k * 11.0, 2.5));
  float mr = 0.25 + 0.2 * fract(m.z * 5.1), keep = 1.0 - smoothstep(0.2, 0.6, px * k * 11.0);
  float mist = sqrt(dpSat(1.0 - m.x * m.x / (mr * mr))) * keep * (1.0 - inTrail) * (1.0 - step(0.01, big));
  float misty = cov * (1.0 - inTrail) * (1.0 - step(0.01, big)) * (1.0 - step(0.01, endDrop));
  return vec2(max(max(big * (1.0 - inTrail), endDrop), 0.15 * mist * step(0.5, m.z)), misty);
}
// (fern frost: from seeds, stems at their own angles, side branches at sixty degrees to them, and finer branches off
// those, tapering along the stem: the dendrites of ice growing over cold glass. 0 to 1, how much ice is here)
float lcRime(vec3 p, float px) {
  float k = uLcH.x;
  vec2 q = vec2(p.x + 0.7 * p.z, p.y - 0.45 * p.z) * k;
  q += 0.25 * vec2(vnoise3(vec3(q * 1.3, 1.0)), vnoise3(vec3(q * 1.3, 7.0)));
  vec4 c = dpCell4(vec3(q, 0.5));
  float ice = 0.0, fw = px * k;
  vec2 b = floor(q - 0.5);
  for (int i = 0; i < 4; i++) {
    vec2 cc = b + vec2(float(i & 1), float(i >> 1));
    vec3 h = vec3(hash31(vec3(cc, 0.5)), hash31(vec3(cc, 0.5) + 19.3), hash31(vec3(cc, 0.5) + 41.9));
    vec2 o = q - (cc + 0.25 + 0.5 * h.xy);
    for (int j = 0; j < 2; j++) {
      float a = h.z * 6.2832 + float(j) * 2.5;
      vec2 d = vec2(cos(a), sin(a));
      float u = dot(o, d), v = dot(o, vec2(-d.y, d.x)), len = 0.9 + 0.5 * fract(h.z * 9.1 + float(j));
      if (u < 0.0 || u > len) continue;
      float taper = 1.0 - u / len, av = abs(v);
      float stem = 1.0 - smoothstep(0.006, 0.012 + fw, av);
      // (side branches every s along the stem, leaning out at sixty degrees, reaching out as far as the taper lets them)
      float s = 0.09, wb = u - av * 0.577;
      float br = (1.0 - smoothstep(0.004, 0.009 + fw, abs(fract(wb / s) - 0.5) * s * 0.866)) * step(av, 0.32 * taper);
      float s2 = 0.025, wf = u + av * 0.577;
      float fine = (1.0 - smoothstep(0.002, 0.005 + fw, abs(fract(wf / s2) - 0.5) * s2 * 0.866)) * step(av, 0.25 * taper) * step(0.03, av);
      ice = max(ice, max(stem, max(br, 0.6 * fine * (1.0 - smoothstep(0.3, 0.8, fw / s2)))) * (0.6 + 0.4 * taper));
    }
  }
  return ice * uLcG.w;
}
vec2 glassHeight(vec3 p, float px) {
  float mac = 0.5, mic = 0.5;
#ifdef LC_FLUTES
  {
    // (half-round reeds: the height of a circle across each, the valleys sharp where two meet)
    float k = uLcE.y, f = fract(p.x * k) - 0.5, keep = 1.0 - smoothstep(0.3, 0.8, px * k);
    mac += uLcE.x * keep * (sqrt(max(0.25 - f * f, 0.0)) * 2.0 - 0.785);
  }
#endif
#ifdef LC_FROST
  {
    float k = 220.0 * uLcA.x, keep = 1.0 - smoothstep(0.25, 0.7, px * k);
    mic += uLcC.x * (0.45 * keep * (vnoise3(p * k) - 0.5) + 0.3 * (dpGrit(p * k * 0.25, px * k * 0.25) - 0.5));
  }
#endif
#ifdef LC_CRACK
  {
    vec3 dir;
    float e = lcCrackAt(p, dir).x;
    mic -= uLcE.z * 0.9 * (1.0 - smoothstep(0.0, 0.004 + px, e));
  }
#endif
#ifdef LC_STAIN
  {
    // (the lead cames: rounded, standing proud of the glass, a little wider where the solder ran at the joints)
    vec3 dir;
    float e = lcStainAt(p, dir).x, w = 0.022 + 0.006 * vnoise3(p * 9.0);
    float r = clamp(1.0 - e / w, 0.0, 1.0);
    mac += uLcF.x * (sqrt(r) * 0.9 - 0.15);
    mic += uLcF.x * 0.3 * (vnoise3(p * 40.0) - 0.5) * (1.0 - r);
  }
#endif
#ifdef LC_DROPS
  mac += 0.22 * lcDrops(p, px).x - 0.03;
#endif
#ifdef LC_RIME
  mic += 0.7 * lcRime(p, px);
#endif
  return vec2(mac, mic);
}
`;
