// Made metal: a plain rolled sheet, tread plate, corrugated sheet, perforated sheet, woven wire mesh, chainmail,
// diamond knurling, hand-engraved scrollwork and mokume-gane; over any of them a hot-dip zinc coat's spangle, brushing,
// tarnish and rust in the recesses, and fingerprints. Worked out in the mesh's UVs as paper and leather are (NOISE3,
// the depth layer's DEPTH_PARS first; SOLID and SMUDGE before the colour), so a sheet's holes go through it, front
// and back alike; the relief drawn by the shared depth layer (depth.ts), which bakes it into a 2D map, marches it for
// parallax and shadows each lug, wire and ring on what lies under it. Holes are cut (discarded, dithered at their
// edge, the stage's shadow pass cut the same way), so the floor shows through them and light falls through them.
// Uniforms, packed by metalwork/params.ts:
//   uMwA (pattern units per unit, size of the feature in its cell, fine marks' share of the fine relief, variation)
//   uMwB (brushing, brush lines per unit, spangle, spangles per unit)
//   uMwC (tarnish, rust, smudges, the surface's roughness)
//   uMwD (palette size 1 to 4, damage, grime, worn)
//   colours uMwK0..uMwK3 the metals (uMwK0 is surface.color), uMwT the tarnish, uMwR the rust, uMwG the grime.
// One define names the kind (MW_SHEET, MW_TREAD, MW_CORRUGATED, MW_PERFORATED, MW_MESH, MW_CHAIN, MW_KNURL,
// MW_ENGRAVED, MW_MOKUME); MW_SPANGLE and MW_SMUDGE compile in the finishes a preset uses.
//
// Where the shapes come from:
//  - Tread plate (diamond plate): lugs rolled up out of the plate, each a narrow lozenge with a flat top and sloped
//    flanks, alternate ones turned through a right angle so they cross in a herringbone (as EN 1386 and ASTM A786
//    describe the rolled pattern: lugs some 30 mm long and 1 to 2 mm high on a 3 to 6 mm plate).
//  - Corrugated sheet: a sine wave rolled across the sheet, ridges running along it (BS 3083's 76 mm pitch, 18 mm
//    deep), the troughs where water runs and rust begins.
//  - Perforated sheet: round holes punched on a 60 degree staggered pitch (the commonest, ISO 7806's R T pattern), the
//    sheet drawn down a little round each hole by the punch, the open area pi r^2 / (sqrt 3 / 2) of a pitch squared.
//  - Woven wire: a plain weave of round wires, each crimped over one and under the next (ISO 9044), the wire's top a
//    circle's arc riding on a cosine crimp; the gaps between are open.
//  - Chainmail: European four-in-one, rings in rows, each row's rings leaning one way and the next row's the other,
//    every ring through two above and two below (Sim, "European Swords and Armour", on riveted mail; the maille
//    makers' E4-1). Each ring is a torus in its own tilted plane, its height where the point lies on its wire; where
//    rings overlap the highest is seen, which leaves each ring over its neighbour at one crossing and under it at the
//    other, as linked rings lie. The holes between rings are open.
//  - Diamond knurling: two sets of helical grooves rolled into the work at plus and minus 30 degrees to its axis,
//    leaving four-sided pyramids (DIN 82 / BS 3683's RGE pattern); a part rolled short of full depth keeps flat crests.
//  - Hand engraving: scrolls cut with a graver, each a spiral whose V-cut swells in the middle of the stroke and
//    tapers at its ends, the ground between hatched with fine parallel cuts (Meek, "The Art of Engraving", 1973).
//    Bright-cut: the cut's walls are polished facets that catch the light at their own angle; tarnish settles in them.
//  - Mokume-gane: a stack of sheets of different alloys fused, carved and drilled through part of its depth, then
//    forged flat again, so the layers come to the face in contours of the carving: rings round each drilled dimple and
//    wandering wood-grain bands between (Midgett, "Mokume Gane: A Comprehensive Study", 2000). Each alloy patinated its
//    own colour; the darker alloys etch a little lower.
//  - Spangle: hot-dip zinc solidifies in grains a few millimetres to a few centimetres across, each grown as a
//    dendrite with six-fold arms from its nucleus (zinc is hexagonal), its face tilted a little its own way and its
//    boundary a shallow groove, so grains catch the light in a patchwork of bright and dull (Marder, "The metallurgy
//    of zinc-coated steel", Prog. Mater. Sci. 2000). Grains as Worley cells (SIGGRAPH 1996), warped.
// Each unit's tone, tilt and height come from a hash; detail finer than the footprint fades to its mean.
// Written for this project from the sources cited; no third-party shader code.

/** Mw mwAt(q, qpx): the pattern at q (uv times its units per unit) and its relief; metalworkHeight for the layer. */
export const METALWORK_HEIGHT = /* glsl */ `
// (large and fine relief 0..1; cover 1 metal, 0 open; the unit's hash; the direction along the wire, groove or lug
// and how far the highlight is stretched along it; mokume's layer; how deep in the pattern, 0 top to 1 bottom)
struct Mw { float mac; float mic; float cover; float id; vec2 dir; float aniso; float band; float low; };
vec3 mwKey = vec3(1e9);
Mw mwLast;
float mwH(vec2 c, float s) { return hash31(vec3(c, s)); }
float mwKeep(float qpx, float k) { return 1.0 - smoothstep(0.25, 0.7, qpx * k); }
Mw mwAt(vec2 q, float qpx) {
  if (vec3(q, qpx) == mwKey) return mwLast;
  Mw m; m.mac = 0.5; m.mic = 0.5; m.cover = 1.0; m.id = 0.5; m.dir = vec2(1.0, 0.0); m.aniso = 0.0; m.band = 0.0; m.low = 0.0;
  float size = uMwA.y, var = uMwA.w, fw = 0.7 * qpx;
#if defined(MW_TREAD)
  {
    // (each cell a lug; alternate cells turned a right angle; along the lug and across it. With damage each lug its
    // own length, width, turn and a slight bow, as worn rolls leave them)
    vec2 c = floor(q), f = q - c - 0.5;
    float sg = mod(c.x + c.y, 2.0) < 0.5 ? 1.0 : -1.0, h = mwH(c, 1.3), dv = uMwD.y * var;
    float tw = 0.7854 + 0.1 * dv * (fract(h * 5.3) - 0.5);
    vec2 r = vec2(cos(tw) * f.x + sg * sin(tw) * f.y, cos(tw) * f.y - sg * sin(tw) * f.x);
    float L = 0.4 * (1.0 + 0.16 * dv * (fract(h * 9.1) - 0.5)), W = (0.06 + 0.1 * size) * (1.0 + 0.3 * dv * (fract(h * 3.7) - 0.5));
    r.y += 0.25 * dv * (fract(h * 7.7) - 0.5) * (r.x * r.x / (L * L) - 0.3) * W;
    float e = pow(abs(r.x) / L, 1.7) + (r.y / W) * (r.y / W);
    float keep = mwKeep(qpx, 0.5 / W);
    // (a rounded crown, steepest at its foot, as the rolls leave it)
    float lug = clamp(1.0 - e, 0.0, 1.0);
    lug = lug * (2.0 - lug) * (0.93 + 0.14 * var * (h - 0.5));
    // (worn: the crowns flattened where boots and wheels go, in a broad patch)
    if (uMwD.w > 0.0) lug = min(lug, 1.0 - 0.3 * uMwD.w * smoothstep(0.35, 0.7, vnoise3(vec3(q * 0.09, 6.0))));
    m.mic = mix(0.32 + 0.1 * (W / 0.11), 0.32 + 0.66 * lug, keep);
    m.id = h; m.low = 1.0 - lug; m.aniso = 0.35; m.band = lug;
  }
#elif defined(MW_CORRUGATED)
  {
    // (the wave across x, its ridges along y, a little uneven where the rolls wandered)
    float x = q.x + 0.05 * var * (vnoise3(vec3(0.3 * q.y, 1.0, 2.0)) - 0.5);
    float w = cos(6.2832 * x);
    m.mac = 0.5 + 0.5 * w;
    m.mic = 0.5 + 0.2 * mwKeep(qpx, 40.0) * (vnoise3(vec3(x * 40.0, q.y * 0.5, 3.0)) - 0.5);
    m.low = 0.5 - 0.5 * w; m.dir = vec2(0.0, 1.0); m.aniso = 0.3; m.id = mwH(vec2(floor(x), 0.0), 2.2);
  }
#elif defined(MW_PERFORATED)
  {
    // (the nearest hole on the staggered pitch: the nearer of two rectangular lattices)
    vec2 s = vec2(1.0, 1.7320508), a = mod(q, s) - 0.5 * s, b = mod(q - 0.5 * s, s) - 0.5 * s;
    vec2 f = dot(a, a) < dot(b, b) ? a : b;
    // (with damage each hole a little its own size and out of round, as a worn punch leaves them)
    float hh = mwH(q - f, 2.1), dv = uMwD.y * var;
    float R = (0.12 + 0.3 * size) * (1.0 + 0.1 * dv * (hh - 0.5)), d = length(f * vec2(1.0 + 0.08 * dv * (fract(hh * 7.0) - 0.5), 1.0)) - R, keep = mwKeep(qpx, 0.5 / R);
    m.cover = mix(1.0 - 3.6276 * R * R, smoothstep(-fw, fw, d), keep);
    // (drawn down round the hole by the punch; the burr a fine lip at its edge)
    float dish = exp(-max(d, 0.0) * 12.0);
    m.mic = d < 0.0 ? 0.0 : mix(0.55, 0.55 - 0.28 * dish + 0.12 * exp(-d * 90.0), keep);
    m.id = hh; m.low = dish; m.band = d;
    // (the sheet not quite flat: a slow waviness left by the punching and the leveller)
    m.mac = 0.5 + 0.9 * dv * (vnoise3(vec3(q * 0.035, 5.0)) - 0.5);
  }
#elif defined(MW_MESH)
  {
    // (warp wire i along y at x = i + 0.5, crimped by a cosine over and under the weft; the weft likewise across)
    float r = 0.08 + 0.17 * size, A = r, dmg = uMwD.y;
    vec2 c = floor(q), f = q - c - 0.5;
    float si = mod(c.x, 2.0) < 0.5 ? 1.0 : -1.0, sj = mod(c.y, 2.0) < 0.5 ? 1.0 : -1.0;
    // (with damage the wires wander a little off straight, each its own way along its length, and here and there
    // one is broken, its two ends sprung up out of the weave)
    float brk = 0.0, brkF = 0.0;
    if (dmg > 0.0) {
      f.x -= 0.12 * dmg * var * (vnoise3(vec3(c.x * 3.1, q.y * 0.3, 2.0)) - 0.5);
      f.y -= 0.12 * dmg * var * (vnoise3(vec3(q.x * 0.3, c.y * 3.1, 7.0)) - 0.5);
      float b1 = mwH(vec2(c.x, 0.0), 8.3), b2 = mwH(vec2(0.0, c.y), 9.7);
      if (b1 < 0.05 * dmg) brk = 1.0 - step(0.35, abs(q.y - (floor(q.y / 23.0) * 23.0 + 23.0 * fract(b1 * 41.0))));
      if (b2 < 0.05 * dmg) brkF = 1.0 - step(0.35, abs(q.x - (floor(q.x / 23.0) * 23.0 + 23.0 * fract(b2 * 37.0))));
    }
    float tw = A * si * cos(3.14159 * (q.y - 0.5)) + sqrt(max(r * r - f.x * f.x, 0.0));
    float tf = -A * sj * cos(3.14159 * (q.x - 0.5)) + sqrt(max(r * r - f.y * f.y, 0.0));
    if (brk > 0.0) tw = -9.0;
    if (brkF > 0.0) tf = -9.0;
    float inW = smoothstep(r + fw, r - fw, abs(f.x)) * (1.0 - brk), inF = smoothstep(r + fw, r - fw, abs(f.y)) * (1.0 - brkF);
    bool wTop = abs(f.x) < r && brk < 0.5 && (abs(f.y) >= r || brkF > 0.5 || tw > tf);
    if (abs(f.y) >= r && brk > 0.5) wTop = false;
    float top = wTop ? tw : tf, keep = mwKeep(qpx, 0.5 / r);
    float open = (1.0 - 2.0 * r) * (1.0 - 2.0 * r);
    m.cover = mix(1.0 - open, max(inW, inF), keep);
    bool onW = abs(f.x) < r && brk < 0.5, onF = abs(f.y) < r && brkF < 0.5;
    float h = (onW || onF) ? 0.5 + 0.5 * top / (A + r) : 0.0;
    m.mic = mix(0.5, h, keep);
    m.dir = wTop ? vec2(0.0, 1.0) : vec2(1.0, 0.0); m.aniso = 0.45;
    m.id = mwH(wTop ? vec2(c.x, 0.0) : vec2(0.0, c.y), 3.7); m.low = 1.0 - h;
    // (where the wires cross: water and dirt held there, where rust starts)
    m.band = float(onW && onF);
  }
#elif defined(MW_CHAIN)
  {
    // (rows half a pitch apart, odd rows shifted half a pitch, each row's rings leaning about y the other way; the
    // rings a point may lie on: three rows, the two centres either side in each)
    // With damage: the mail hangs, its rows sagging and wandering as a hung sheet of mail falls under its own weight
    // (a slow warp of the whole lattice, so linked rings stay linked); each ring at its own tilt both ways; riveted,
    // each ring's ends lapped and flattened round a rivet, so the wire swells there with the rivet's head on it; and
    // here and there a ring missing, one sprung open at its rivet, one bent out of round.
    float Rm = 0.5, rw = 0.07 + 0.08 * size, ta = 0.4, dmg = uMwD.y, E = Rm + 1.5 * rw + 0.02;
    float best = -9.0, cov = 0.0, zmax = Rm * tan(ta) + 1.5 * rw / cos(ta), n = 0.0;
    if (dmg > 0.0) q += dmg * vec2(0.25 * (vnoise3(vec3(q * 0.12, 3.0)) - 0.5), 0.3 * (vnoise3(vec3(q * 0.08, 8.0)) - 0.5) + 0.1 * sin(q.x * 0.4 + 2.0 * vnoise3(vec3(q * 0.05, 1.0))));
    vec2 bu = vec2(1.0, 0.0);
    for (int k = 0; k < 3; k++) {
      float j = ceil(2.0 * (q.y - E)) + float(k), sx = 0.5 * mod(j, 2.0), sg = sx > 0.25 ? -1.0 : 1.0;
      for (int l = 0; l < 2; l++) {
        vec2 c = vec2(floor(q.x - sx) + float(l) + sx, 0.5 * j);
        float h = mwH(c, 5.1), h2 = fract(h * 23.7), a = ta * sg * (1.0 + (0.3 * var + 0.5 * dmg) * (h - 0.5));
        if (h2 < 0.03 * dmg) continue;
        vec2 d = q - c, u = vec2(d.x / cos(a), d.y);
        if (h2 < 0.09 * dmg) u.y *= 1.25 + 0.2 * fract(h * 5.1);
        float e = length(u) - Rm, w = rw;
        if (dmg > 0.0 && abs(e) < 1.6 * rw) {
          // (the rivet: about the ring's top, each its own way; the opened ring's gap there)
          float an = atan(u.y, u.x), ad = abs(mod(an - 1.3 - 0.8 * (fract(h * 3.3) - 0.5) + 3.14159, 6.2832) - 3.14159);
          if (h2 < 0.06 * dmg && ad < 0.3) continue;
          w = rw * (1.0 + 0.45 * dmg * smoothstep(0.35, 0.1, ad));
        }
        cov = max(cov, smoothstep(w + fw, w - fw, abs(e)));
        if (abs(e) < w) {
          n += 1.0;
          float z = d.x * tan(a) + d.y * dmg * 0.25 * (fract(h * 9.7) - 0.5) + sqrt(w * w - e * e) / cos(a) + 0.05 * var * (h - 0.5);
          if (z > best) { best = z; bu = u; m.id = h; }
        }
      }
    }
    m.band = step(1.5, n);
    float keep = mwKeep(qpx, 0.5 / rw);
    m.cover = mix(0.82, cov, keep);
    float h = best > -8.0 ? 0.5 + 0.5 * best / zmax : 0.0;
    m.mic = mix(0.5, h, keep);
    m.dir = normalize(vec2(-bu.y, bu.x) + 1e-5); m.aniso = 0.3; m.low = 1.0 - h;
  }
#elif defined(MW_KNURL)
  {
    // (grooves at 30 degrees either side of the axis, y: the teeth between them pyramids, crests flat if not full)
    float t = 0.57735, u1 = q.x + t * q.y, u2 = q.x - t * q.y;
    float a1 = 1.0 - 2.0 * abs(fract(u1) - 0.5), a2 = 1.0 - 2.0 * abs(fract(u2) - 0.5);
    float crest = 0.55 + 0.45 * size, keep = mwKeep(qpx, 2.0);
    // (worn: in the grip, a band round the part where the hand holds it, the crests rubbed down flat; and the
    // teeth a little uneven in height, as the knurling wheel chattered: ripples running along the axis)
    if (uMwD.w > 0.0) crest -= 0.4 * uMwD.w * smoothstep(0.3, 0.75, vnoise3(vec3(q.x * 0.04, q.y * 0.1, 6.0)));
    float h = min(min(a1, a2), crest) / crest;
    if (uMwD.y > 0.0) h *= 1.0 - 0.12 * uMwD.y * (0.5 + 0.5 * sin(q.x * 0.9 + 3.0 * vnoise3(vec3(q * 0.04, 2.0))));
    m.band = smoothstep(0.97, 1.0, h) * step(min(a1, a2), crest + 0.02) * step(crest, 0.95);
    m.mic = mix(0.5, h, keep);
    m.dir = normalize(a1 < a2 ? vec2(t, -1.0) : vec2(t, 1.0)); m.aniso = 0.35 * keep;
    m.id = mwH(floor(vec2(u1, u2)), 3.3); m.low = 1.0 - h;
  }
#elif defined(MW_ENGRAVED)
  {
    // (scrolls in rows, odd rows shifted half; each a spiral cut, the nearer ones' cuts joined; hatching between)
    float cut = 0.0, ground = 1.0, w = 0.018 + 0.05 * size;
    vec2 bd = vec2(1.0, 0.0);
    for (int k = 0; k < 6; k++) {
      float r = floor(q.y) + float(k / 2) - 1.0, sx = 0.5 * mod(r, 2.0);
      float i = floor(q.x - sx) + float(k - 2 * (k / 2)) - 0.5;
      vec2 id = vec2(i, r), c = vec2(i + sx + 0.5, r + 0.5) + 0.3 * var * (vec2(mwH(id, 1.9), mwH(id, 2.7)) - 0.5);
      // (each scroll its own size and squash, as a hand lays them out)
      vec2 d = (q - c) * (1.0 + 0.3 * var * (mwH(id, 4.1) - 0.5)) * vec2(1.0, 1.0 + 0.35 * var * (mwH(id, 4.9) - 0.5));
      float rr = length(d);
      if (rr > 0.64) continue;
      ground = min(ground, smoothstep(0.44, 0.64, rr));
      float turn = mwH(id, 6.1) < 0.5 ? 1.0 : -1.0, T = 4.5 + var * (mwH(id, 8.3) - 0.5);
      float s = rr * T - turn * atan(d.y, d.x) / 6.2832 + mwH(id, 7.3);
      float dl = abs(fract(s + 0.5) - 0.5) / T;
      // (the stroke swells along its run and tapers in at the centre and out at the rim)
      float sw = w * smoothstep(0.03, 0.2, rr) * (1.0 - smoothstep(0.42, 0.62, rr)) * (0.75 + 0.5 * fract(s * 0.5 + 0.3));
      // (a hand's cut: each scroll cut a little wider or finer, the width and depth wavering along the stroke as the
      // graver's pressure does, the stroke ended where the hand lifted)
      float hand = uMwD.y;
      if (hand > 0.0) sw *= mix(1.0, (0.65 + 0.7 * mwH(id, 9.9)) * (0.7 + 0.6 * vnoise3(vec3(s * 1.7, mwH(id, 3.1) * 9.0, 4.0))) * smoothstep(0.0, 0.6, fract(s * 0.5 + mwH(id, 5.5))), hand);
      float v = (1.0 - smoothstep(0.0, sw + qpx, dl)) * sw / (sw + qpx);
      v *= mix(1.0, 0.6 + 0.6 * vnoise3(vec3(s * 0.9, 2.0, 7.0)), hand);
      // (leaves: sixteen short cuts fanning off the outer turn, curving with the scroll)
      float lf = dpLine(turn * atan(d.y, d.x) * 2.5465 + rr * 6.0, 0.06, qpx * 4.0) * smoothstep(0.34, 0.42, rr) * (1.0 - smoothstep(0.48, 0.58, rr));
      v = max(v, 0.7 * lf);
      if (v > cut) { cut = v; bd = vec2(-d.y, d.x); }
    }
    // (the ground hatched: fine cuts at 45 degrees, eighteen a pitch, shallower)
    float hatch = ground * dpLine(dot(q, vec2(9.0, 9.0)), 0.2, qpx * 13.0);
    m.mic = 0.5 - 0.5 * max(cut, 0.55 * hatch);
    m.low = max(cut, hatch); m.dir = normalize(bd + 1e-5); m.aniso = 0.25 * cut;
  }
#elif defined(MW_MOKUME)
  {
    // (the carved stack: dimples drilled through the layers, the carving's wander and its finer chisel cuts)
    vec3 cl = dpCell(vec3(q, 0.5));
    float dome = 1.0 - smoothstep(0.0, 0.8, cl.x);
    float L = 0.3 * dome + 0.8 * fbm3f(vec3(q * vec2(0.35, 0.6), 3.0), qpx * 0.6) + 0.1 * vnoise3(vec3(q * 2.6, 7.0));
    m.band = L * (20.0 + 50.0 * size);
    m.id = cl.z;
    // (the darker alloys etch lower than the bright ones: the odd layers sink)
    float keep = mwKeep(qpx, 12.0 + 30.0 * size);
    m.mic = 0.5 - 0.35 * keep * (step(0.5, mod(floor(m.band), 2.0)) - 0.5);
  }
#endif
  mwKey = vec3(q, qpx); mwLast = m;
  return m;
}
#ifdef MW_SPANGLE
// A zinc grain: the way to its nucleus, how far inside its boundary, its id. Grains warped so they are not polygons.
vec4 mwGrain(vec2 p) {
  vec2 q = p * uMwB.w;
  // (two octaves of warp: the grains' outlines wander and are ragged where neighbours grew into each other)
  q += 0.6 * vec2(vnoise3(vec3(q * 0.45, 1.0)), vnoise3(vec3(q * 0.45, 5.0))) + 0.12 * vec2(vnoise3(vec3(q * 3.1, 2.0)), vnoise3(vec3(q * 3.1, 6.0)));
#ifdef MW_SHEET
  // (on a plain sheet, where the grains are all there is to see, their outlines interlock further, as neighbouring
  // dendrites grew into each other)
  q += 0.07 * vec2(vnoise3(vec3(q * 8.0, 3.0)), vnoise3(vec3(q * 8.0, 7.0)));
#endif
  vec2 b = floor(q), f = q - b, o1 = vec2(0.0);
  float d1 = 9.0, d2 = 9.0, id = 0.0;
  for (int k = 0; k < 9; k++) {
    vec2 g = vec2(float(k % 3) - 1.0, float(k / 3) - 1.0), c = b + g;
    vec2 o = g + 0.5 + 0.8 * (vec2(mwH(c, 11.1), mwH(c, 12.7)) - 0.5) - f;
    float d = dot(o, o);
    if (d < d1) { d2 = d1; d1 = d; o1 = o; id = mwH(c, 13.3); } else if (d < d2) d2 = d;
  }
  return vec4(o1, sqrt(d2) - sqrt(d1), id);
}
// Its relief (a shallow cone or dish per grain, the boundary grooved, the dendrites' arms standing a little) and the
// dendrites' mask.
vec2 mwSpangle(vec2 p, float px, out vec4 g) {
  g = mwGrain(p);
  vec2 o = -g.xy;
  float a = 6.2832 * g.w, fern = 0.0, keep = 1.0 - smoothstep(0.2, 0.6, px * uMwB.w * 25.0);
  for (int i = 0; i < 3; i++) {
    float b = a + float(i) * 1.0472;
    vec2 ax = vec2(cos(b), sin(b));
    float al = dot(o, ax), ac = abs(dot(o, vec2(-ax.y, ax.x)));
    // (the arm, and its side branches at sixty degrees, shorter toward the arm's tip)
    float arm = 1.0 - smoothstep(0.0, 0.025 + 0.03 * abs(al), ac);
    float side = smoothstep(0.55, 0.95, 0.5 + 0.5 * cos(6.2832 * (abs(al) * 9.0 + ac * 5.2))) * (1.0 - smoothstep(0.05, 0.4 - 0.25 * abs(al), ac));
    fern = max(fern, max(arm, 0.6 * side));
  }
  fern = mix(0.3, fern, keep);
  float edge = 1.0 - smoothstep(0.0, 0.03, g.z);
  return vec2(0.15 * length(o) * (g.w - 0.5) - 0.12 * edge + 0.4 * fern, fern);
}
#ifdef MW_SHEET
// A grain as frost: six arms from the nucleus, the grain's own way round, each feathered with side branches at sixty
// degrees, thinner and shorter toward its tip. Returns the feather's mask and, in d, the way the crystal runs here:
// the grain's own, turned a little toward the arm or branch it lies on, so the feathers show faintly in the sheen
// (Marder 2000: the spangle's contrast is the grains' and dendrites' orientation, not relief).
float mwFeather(vec2 p, float px, out vec4 g, out vec2 d) {
  g = mwGrain(p);
  vec2 o = -g.xy;
  float a = 6.2832 * g.w, keep = 1.0 - smoothstep(0.15, 0.4, px * uMwB.w * 16.0), best = 9.0, al = 0.0, ac = 0.0;
  vec2 ax = vec2(1.0, 0.0);
  for (int i = 0; i < 3; i++) {
    float b = a + float(i) * 1.0472;
    vec2 x = vec2(cos(b), sin(b));
    float c = dot(o, vec2(-x.y, x.x));
    if (abs(c) < best) { best = abs(c); ax = x; al = dot(o, x); ac = c; }
  }
  ax *= sign(al + 1e-5);
  float L = abs(al);
  float arm = 1.0 - smoothstep(0.0, 0.012 + 0.02 * L, abs(ac));
  // (the branches: lines at sixty degrees to the arm, leaning outward, on the arm's side the point is)
  vec2 bd = mat2(0.5, 0.866 * sign(ac), -0.866 * sign(ac), 0.5) * ax;
  float v = dot(o, vec2(-bd.y, bd.x)) * 16.0 + 1.5 * vnoise3(vec3(p * uMwB.w * 3.0, 4.0));
  float br = (1.0 - smoothstep(0.08, 0.3, abs(fract(v) - 0.5) * 2.0)) * (1.0 - smoothstep(0.25 * (1.2 - L), 0.45 * (1.2 - L), abs(ac)));
  float f = mix(0.35, max(arm, 0.8 * br), keep);
  d = mix(vec2(cos(a), sin(a)), arm > br ? ax : bd, 0.35 * f);
  return f;
}
#endif
#endif
vec2 metalworkHeight(vec3 p, float px) {
  Mw m = mwAt(p.xy * uMwA.x, px * uMwA.x);
  float mac = m.mac + 0.3 * (dpLumps(vec3(p.xy, 0.0), px) - 0.5), mic = m.mic;
  // (the finishes, at their own depth whatever the pattern's: uMwA.z is their share of the fine relief)
  float k = uMwB.y, keep = 1.0 - smoothstep(0.25, 0.7, px * k);
  if (uMwB.x > 0.0) mic += uMwB.x * uMwA.z * keep * (0.5 * (vnoise3(vec3(p.x * k * 0.02, p.y * k, 1.0)) - 0.5) - 0.6 * smoothstep(0.75, 0.92, vnoise3(vec3(p.x * k * 0.01, p.y * k * 0.2, 4.0))));
// (the spangle is shading only, on a sheet as on a pattern: hot-dip zinc's grains differ in how their crystals lie,
// not in height, so no relief or edge is drawn between them, and its cell search stays out of the relief)
  return vec2(mac, mic);
}
`;

/** Solid metalwork(p, px, crevice): the colour, roughness, metalness and anisotropy at uv p. */
export const METALWORK_COLOUR = /* glsl */ `
vec3 mwPal(float i) {
  float k = mod(i, uMwD.x);
  return k < 0.5 ? uMwK0 : k < 1.5 ? uMwK1 : k < 2.5 ? uMwK2 : uMwK3;
}
Solid metalwork(vec2 p, float px, float crevice) {
  Mw m = mwAt(p * uMwA.x, px * uMwA.x);
  vec3 col = uMwK0;
  float rough = uMwC.w;
#ifdef MW_MOKUME
  {
    // (each layer its alloy's patinated colour, the boundary softened once the layers are finer than the pixel)
    float aw = clamp(px * uMwA.x * (20.0 + 50.0 * uMwA.y), 0.04, 1.0), b = floor(m.band);
    col = mix(mwPal(b), mwPal(b + 1.0), smoothstep(1.0 - aw, 1.0, fract(m.band)));
    rough *= 1.15 - 0.5 * dot(col, vec3(0.3, 0.5, 0.2));
  }
#else
  col = mwPal(floor(m.id * 7.0));
#endif
  col *= 1.0 + 0.18 * uMwA.w * (fract(m.id * 13.7) - 0.5);
  Solid s = solidInit(col, rough);
  s.metal = 1.0; s.dir = vec3(m.dir, 0.0); s.aniso = m.aniso;
  float k = uMwB.y, keep = 1.0 - smoothstep(0.25, 0.7, px * k);
  if (uMwB.x > 0.0) {
    // (brushed or mill-finished along x, as metal() in solid.ts: grooves, streaks, the spread turned to roughness)
    vec3 sp = vec3(p.x * k * 0.02, p.y * k, 2.0);
    float fine = vnoise3(sp), streak = vnoise3(sp * vec3(0.04, 0.06, 1.0) + 7.0);
    s.color *= 1.0 + uMwB.x * (0.25 * (fine - 0.5) * keep + 0.2 * (streak - 0.5));
    s.rough *= 1.0 + uMwB.x * 0.5 * (streak - 0.5);
    s.rough = sqrt(s.rough * s.rough + uMwB.x * 0.04 * (1.0 - keep));
    if (uMwB.x > m.aniso) { s.dir = vec3(1.0, 0.0, 0.0); s.aniso = uMwB.x; }
  }
#if defined(MW_SPANGLE) && defined(MW_SHEET)
  {
    // (each grain its own brightness and gloss; the sheen drawn out along the way its crystal runs, its own for
    // each grain, so each catches the light its own way; the feathers a little brighter and glossier. The grains
    // differ little (a fresh coat is an even bright silver whose grains show only as the light moves), and toward
    // its boundary each grain's own way fades to the sheet's mean over a ragged band, so neighbours meet in a soft,
    // feathery seam rather than a hard edge (Marder 2000: the dendrites of neighbouring grains interpenetrate))
    vec4 g;
    vec2 d;
    float fern = mwFeather(p, px, g, d), z = uMwB.z;
    float own = (0.45 + 0.55 * smoothstep(0.0, 0.25, g.z + 0.15 * (vnoise3(vec3(p * uMwB.w * 9.0, 3.0)) - 0.5))) * (0.6 + 0.4 * fern);
    s.color *= 1.0 + z * (0.08 * own * (fract(g.w * 7.31) - 0.5) + 0.12 * (fern - 0.35));
    s.rough = mix(s.rough, s.rough * (1.0 + own * (0.2 * fract(g.w * 3.17) - 0.1)) * (1.0 - 0.25 * fern), z);
    s.dir = mix(s.dir, vec3(normalize(mix(vec2(1.0, 0.0), d, own) + 1e-4), 0.0), z); s.aniso = mix(s.aniso, (0.06 + 0.12 * fract(g.w * 5.9)) * own, z);
  }
#elif defined(MW_SPANGLE)
  {
    // (each grain its own brightness, gloss and grain direction; the dendrites a little darker and duller)
    vec4 g;
    float fern = mwSpangle(p, px, g).y, z = uMwB.z;
    float a = 6.2832 * g.w;
    s.color *= 1.0 + z * (0.08 * (fract(g.w * 7.31) - 0.5) - 0.25 * fern);
    s.rough = mix(s.rough, s.rough * (0.85 + 0.3 * fract(g.w * 3.17)) + 0.12 * fern, z);
    s.dir = mix(s.dir, vec3(cos(a), sin(a), 0.0), z); s.aniso = mix(s.aniso, 0.15, z);
  }
#endif
  vec3 bare = s.color;
  float rec = clamp(max(crevice, 0.85 * m.low), 0.0, 1.0);
  float n = fbm3f(vec3(p * 2.3, 9.0), px * 2.3), grit = vnoise3(vec3(p * 70.0, 2.0));
  if (uMwC.x > 0.0) {
    // (tarnish: a dark oxide or sulphide grown in the recesses and in patches, rubbed off what is handled)
    float t = uMwC.x * clamp(1.1 * rec + 0.6 * (n - 0.45) + 0.15 * grit, 0.0, 1.0) * (1.0 - dpRub);
    t = smoothstep(0.05, 0.75, t);
    s.color = mix(s.color, uMwT * (0.7 + 0.6 * n), t);
    s.rough = mix(s.rough, max(s.rough, 0.45), t);
    s.metal = mix(1.0, 0.75, t);
  }
  if (uMwC.y > 0.0) {
    // (rust: in the recesses and troughs, where water lies, and in patches; matte, no longer metal; streaked downward)
    float run = vnoise3(vec3(p.x * 30.0, p.y * 1.2, 5.0));
    float r = uMwC.y * clamp(0.6 * rec + 0.9 * (n - 0.45) + 0.35 * (run - 0.5) + 0.2 * grit, 0.0, 1.0);
    float c = smoothstep(0.25, 0.5, r);
    vec3 tone = uMwR * (0.55 + 0.7 * mix(0.5, vnoise3(vec3(p * 11.0, 4.0)), 1.0 - smoothstep(0.25, 0.6, px * 11.0))) * (0.8 + 0.4 * grit);
    s.color = mix(s.color, tone, c);
    s.rough = mix(s.rough, 0.88, c); s.metal = mix(s.metal, 0.0, c); s.aniso *= 1.0 - c;
  }
  if (uMwD.z > 0.0) {
    // (grime: dark oil and dirt packed where a cloth does not reach: the recesses, and by kind the overlaps of rings,
    // the crossings of wires, a ring round each punched hole; patchy, rubbed off the high points)
#if defined(MW_CHAIN) || defined(MW_MESH)
    float gz = max(rec, 0.8 * m.band);
#elif defined(MW_PERFORATED)
    float gz = max(0.5 * rec, exp(-max(m.band, 0.0) * 7.0));
#else
    float gz = rec;
#endif
    // (each hole or ring its own share; elsewhere the units are cells whose edges would show, so smooth patches only)
#if defined(MW_PERFORATED) || defined(MW_CHAIN)
    float own = 0.6 + 0.8 * fract(m.id * 17.3);
#else
    float own = 1.0;
#endif
    float g = smoothstep(0.2, 0.7, uMwD.z * gz * (0.1 + 2.0 * n * n) * own + 0.1 * (grit - 0.5)) * (1.0 - dpRub);
    s.color = mix(s.color, uMwG * (0.75 + 0.5 * grit), g);
    s.rough = mix(s.rough, 0.7, g); s.metal = mix(s.metal, 0.3, g); s.aniso *= 1.0 - g;
  }
  if (uMwD.w > 0.0) {
    // (worn: the faces that rub, a ring's outer face, a lug's crown, a knurl's flattened crests, an engraving's flats,
    // back to bright polished metal through whatever lay on them, in streaks along the rubbing)
#ifdef MW_KNURL
    float top = m.band;
#else
    float top = smoothstep(0.72, 0.95, 1.0 - m.low);
#endif
    float wr = uMwD.w * top * smoothstep(0.25, 0.65, 0.6 * n + 0.4 * vnoise3(vec3(p * vec2(90.0, 9.0), 3.0)));
    s.color = mix(s.color, bare * 1.18, wr); s.rough = mix(s.rough, uMwC.w * 0.45, wr); s.metal = mix(s.metal, 1.0, wr);
  }
#ifdef MW_SMUDGE
  {
    float sm = uMwC.z * smudgeAt(vec3(p, 0.0), px, 1.0) * (1.0 - 0.6 * dpRub);
    s.rough = mix(s.rough, max(s.rough, 0.3), sm);
    s.color *= 1.0 - 0.08 * sm;
    s.aniso *= 1.0 - 0.7 * sm;
  }
#endif
  return s;
}
`;
