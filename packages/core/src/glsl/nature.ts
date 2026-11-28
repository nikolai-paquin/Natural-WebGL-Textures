// Natural organics: feathers, moss, a beetle's wing cases, lichen, coral, seashell, a butterfly's wing, horn, bone,
// eggshell and the cut face of a citrus fruit. Worked out in object space as the coatings are (NOISE3, the depth
// layer's DEPTH_PARS and SOLID first), their relief drawn by the shared depth layer (depth.ts).
// Uniforms, packed by nature/params.ts:
//   uNaA (scale: features per unit, iridescence, variation, hue)   uNaB (the kind's own four fields)
//   uNaC (roughness, structural lobe strength, lobe exponent, translucency: the diffuse wrap)
//   uNaD (the feathers', scales' or streaks' direction as cos, sin; -, -)
//   colours uNaK0 the body (surface.color), uNaK1 and uNaK2 the kind's others.
// One define names the kind: NA_FEATHER, NA_MOSS, NA_BEETLE, NA_LICHEN, NA_CORAL, NA_SHELL, NA_WING, NA_HORN, NA_BONE,
// NA_EGG, NA_CITRUS. Marks that lie one way are laid out in a plane, q = (x + 0.7 z, y - 0.45 z), as the coatings'
// are, turned so that q.x runs along uNaD.
// Nothing is placed on an even lattice that shows: every repeated feature (feather, shoot, colony, pit, scale, sac)
// has its own size, place and turn from a hash, rows wander with a slow warp, and where two sets overlap they are at
// unrelated scales.
//
// The kinds and where their looks come from:
//  - Feathers (contour feathers, as on a bird's breast): each a vane either side of a rachis, rounded at the tip,
//    lying over the base of the next as shingles do, so each visible tip stands proud of the one below (the
//    overlap's sawtooth relief). Barbs leave the rachis angled toward the tip; the vane splits between barbs at its
//    edges. Barbs are fine cylinders, so the highlight is drawn out across them (three's anisotropy, as Kajiya &
//    Kay, "Rendering fur with three dimensional textures", SIGGRAPH 1989, for fibres). Iridescent barbules (a
//    pigeon's neck, a starling) are thin keratin and melanin layers: their colour is the thin-film reflection at the
//    light's half angle (Yin et al., "Iridescence in the neck feathers of domestic pigeons", Phys. Rev. E 2006).
//  - Moss: a cushion of tiny leafy shoots packed side by side (as in Bryum or Hypnum turfs: Glime, "Bryophyte
//    Ecology", vol. 1, ch. 4): broad swells, each shoot a small dome of leaves; the hollows between shaded and holding
//    water, darker and glossier when wet (Lekner & Dorf, Applied Optics 1988); some shoots dried brown at the tip.
//  - Beetle wing cases (elytra, as on jewel beetles and chafers): two domed cases meeting in a straight suture, each
//    with rows of punctures (striae) parallel to it, the intervals between a little raised. The colour is
//    structural: a stack of cuticle layers reflects the wavelength 2 n d cos(theta_t) (a Bragg multilayer: Seago et
//    al., "Gold bugs and beyond", J. R. Soc. Interface 2009), so green face-on turns blue toward the rim, and gold
//    where the layers run a little thicker; each light adds a lobe of the colour at its own half angle.
//  - Lichen (crustose and foliose, as Xanthoria or Lecanora on stone: Brodo, Sharnoff & Sharnoff, "Lichens of North
//    America", 2001): round colonies of differing age and size, their rims lobed and raised, their old middles cracked
//    into areoles, with fruiting cups (apothecia: a disc in a raised rim) scattered on them; the stone between.
//  - Coral: brain coral's meandering valleys between rounded walls, with fine septa across each valley (Veron,
//    "Corals of the World", 2000, on Diploria and Platygyra), or separate polyp cups; the skeleton porous all over.
//    The meanders are level lines of a warped noise; the septa run across them, along its gradient.
//  - Seashell (a cockle or scallop): ribs radiating from the hinge, growth lines round it at uneven spacing with a few
//    sharp growth checks, colour bands laid down along the growth lines and faint rays along the ribs (Meinhardt,
//    "The Algorithmic Beauty of Sea Shells", 2009, on bands following growth); where the outer layer is worn
//    through, the nacre below shows its thin-film colour.
//  - Butterfly wing: rows of tiny scales, each a flat blade with a scalloped tip and fine ridges along it, laid like
//    roof tiles (Ghiradella, "Light and color on the wing", Applied Optics 1991); veins radiating from the wing's base
//    with cross-veins between; a morpho's blue is structural, from the ridges' layered lamellae (Vukusic et al.,
//    Proc. R. Soc. B 1999), bright face-on and dark as the angle opens; scales rubbed off show the grey membrane.
//  - Horn (keratin, polished): long streaks of darker and paler keratin along the grain, seen at two depths through
//    the translucent body (the deeper sampled along the refracted view, so the streaks shift under the face), faint
//    growth rings across, a polished clear surface.
//  - Bone: the dense cortex smooth and ivory, with fine pores and the canals that carry its vessels running along its
//    length (Haversian and Volkmann canals: Currey, "Bones", 2002); where it is broken or cut, the spongy cancellous
//    bone, a lattice of thin plates and struts round open cells, stained darker deep inside.
//  - Eggshell: chalky calcite under a matt cuticle, pitted with fine pores; brown speckles of protoporphyrin, some
//    sharp on the surface and some blurred under it (Gosler et al., "Why are birds' eggs speckled?", Ecology Letters
//    2005); a little light through the shell.
//  - Citrus flesh, a cut face: segments of differing width parted by thin membranes, each full of juice sacs
//    (vesicles) drawn out along the radius, domed, wet and translucent; the white pith core and ring, and the zest
//    with its oil glands at the rim.
// Written for this project from the sources cited; no third-party shader code.

/** Na naAt(p, px): the kind's shapes, kept for the colour; natureHeight. */
export const NATURE_HEIGHT = /* glsl */ `
struct Na { vec2 h; float id; float a; float b; float c; vec2 dir; };
vec4 naKey = vec4(1e9);
Na naLast;
float nsq(float x) { return x * x; }
vec2 naPlane(vec3 p) { return vec2(p.x + 0.7 * p.z, p.y - 0.45 * p.z); }
vec2 naTurn(vec2 q) { return vec2(dot(q, uNaD.xy), dot(q, vec2(-uNaD.y, uNaD.x))); }
vec2 naRot(vec2 o, float a) { float c = cos(a), s = sin(a); return vec2(c * o.x + s * o.y, c * o.y - s * o.x); }
// (streaks: value noise summed in four octaves in a space stretched along the grain, each octave faded once finer
// than the footprint; fbm3f turns its axes each octave, which would undo the stretch)
float naStreak(vec3 a, float apx) {
  float s = 0.0, w = 0.5, f = 1.0;
  for (int i = 0; i < 4; i++) { s += w * mix(0.5, vnoise3(a * f + float(i) * 3.1), 1.0 - smoothstep(0.25, 0.6, apx * f)); f *= 2.3; w *= 0.55; }
  return s / 0.9;
}
Na naAt(vec3 p, float px) {
  if (vec4(p, px) == naKey) return naLast;
  naKey = vec4(p, px);
  Na c; c.h = vec2(0.5); c.id = 0.0; c.a = 0.0; c.b = 0.0; c.c = 0.0; c.dir = vec2(1.0, 0.0);
  float k = uNaA.x, var = uNaA.z, qpx = px * k;
#if defined(NA_FEATHER)
  // (feathers' bases in cells 0.38 along by 0.62 across; one reaches up to 1.45 along: search the four cells behind
  // and its own, one either side. The one whose base is farthest forward lies on top)
  // (laid out round the upright axis, arc length across and height up, so they keep their size on a body's flanks;
  // the seam is at the back)
  vec2 q = naTurn(vec2(atan(p.x, p.z) * length(p.xz), p.y)) * k + 0.25 * vec2(vnoise3(p * k * 0.3), vnoise3(p * k * 0.3 + 4.0));
  vec2 cs = vec2(0.38, 0.62), g0 = floor(q / cs);
  float best = 1e9;
  c.h = vec2(0.08, 0.5 + 0.2 * (vnoise3(p * k * 8.0) - 0.5));
  c.a = -1.0;
  for (int j = 0; j < 15; j++) {
    vec2 g = g0 - vec2(float(j / 3), float(j % 3) - 1.0);
    vec3 h = vec3(hash31(vec3(g, 1.0)), hash31(vec3(g, 2.0)), hash31(vec3(g, 3.0)));
    vec2 b = (g + vec2(0.5 + 0.8 * (h.x - 0.5), 0.5 + 0.9 * (h.y - 0.5))) * cs;
    float key = b.x + 0.12 * h.z;
    if (key >= best) continue;
    float L = 1.0 + 0.3 * h.z * (0.5 + var), W = 0.42 + 0.14 * fract(h.x * 7.3) * (0.5 + var);
    vec2 o = naRot(q - b, (fract(h.y * 5.1) - 0.5) * 0.6 * var);
    float s = o.x / L;
    if (s <= 0.0 || s >= 1.0) continue;
    float t = o.y / W, w = sqrt(s) * pow(1.0 - s, 0.25) * 1.45;
    if (abs(t) > w) continue;
    // (barbs leave the rachis angled toward the tip; the vane splits between them at its edges, a few barbs at a time)
    float bc = (s - 0.9 * abs(o.y) / L) * 80.0;
    float split = step(1.0 - 0.6 * uNaB.x, hash31(vec3(floor(bc * 0.12), h.x * 91.0, sign(t))));
    float edge = w * (1.0 - 0.3 * split * smoothstep(0.3, 0.9, s)) * (0.92 + 0.1 * vnoise3(vec3(bc * 0.3, h.y * 50.0, t)));
    if (abs(t) > edge) continue;
    best = key;
    c.a = s; c.b = t; c.id = h.z;
    c.h.x = 0.3 + 0.45 * s + 0.12 * (1.0 - t * t) + 0.08 * (h.x - 0.5);
    float keep = 1.0 - smoothstep(0.15, 0.5, qpx * 80.0 / L);
    float barb = nsq(0.5 + 0.5 * sin(bc * 6.2832)) * keep;
    float rach = exp(-nsq(o.y / (0.028 * (1.3 - s)))) * (1.0 - 0.5 * s);
    c.c = rach * smoothstep(0.95, 0.6, s); c.dir.y = barb;
    float down = smoothstep(0.3, 0.05, s) * (vnoise3(p * k * 14.0) - 0.5);
    c.h.y = 0.45 + 0.04 * barb * (1.0 - rach) + 0.45 * rach + 0.3 * down - 0.2 * split * smoothstep(0.6, 1.0, abs(t) / edge);
  }
#elif defined(NA_PEACOCK)
  // (the train: eye feathers in staggered rows, each eye at the end of its own feather, the feathers ahead lying over
  // those behind; laid out round the upright axis as the feathers are. In each, the eye's elliptical radius (c.a),
  // the barbs (c.dir.y) and the rachis (c.c); outside every eye, the loose barbs of the feathers' shafts)
  vec2 q = naTurn(vec2(atan(p.x, p.z) * length(p.xz), p.y)) * k + 0.2 * vec2(vnoise3(p * k * 0.3), vnoise3(p * k * 0.3 + 4.0));
  vec2 cs = vec2(1.0, 0.8);
  float row0 = floor(q.y / cs.y);
  float best = -1e9;
  c.a = 9.0; c.h = vec2(0.2, 0.5);
  for (int j = 0; j < 9; j++) {
    float r = row0 + float(j / 3 - 1);
    float stag = 0.5 * mod(r, 2.0);
    float col = floor(q.x / cs.x - stag) + float(j % 3 - 1);
    vec3 h = vec3(hash31(vec3(r, col, 1.0)), hash31(vec3(r, col, 2.0)), hash31(vec3(r, col, 3.0)));
    vec2 b = vec2((col + stag + 0.5 + 0.2 * (h.x - 0.5) * var) * cs.x, (r + 0.5 + 0.2 * (h.y - 0.5) * var) * cs.y);
    vec2 o = naRot(q - b, (h.z - 0.5) * 0.4 * var);
    // (the vane: an ellipse round the eye reaching back along the shaft)
    vec2 vo = (o + vec2(0.25, 0.0)) / vec2(0.78, 0.5);
    if (dot(vo, vo) > 1.0 || b.x <= best) continue;
    best = b.x;
    c.a = length(o / vec2(0.34, 0.27) * (1.0 + 0.06 * sin(atan(o.y, o.x) * 2.0 + h.x * 6.0)));
    c.id = h.z;
    float ang = atan(o.y, o.x + 0.45);
    float bc = ang * 26.0 + 3.0 * length(o);
    float keep = 1.0 - smoothstep(0.15, 0.5, qpx * 26.0);
    float barb = nsq(0.5 + 0.5 * sin(bc * 6.2832)) * keep;
    float rach = exp(-nsq(o.y / 0.025)) * step(o.x, -0.2);
    c.c = rach; c.dir.y = barb;
    float sv = clamp(dot(vo, vo), 0.0, 1.0);
    c.h = vec2(0.3 + 0.55 * (1.0 - sv) + 0.1 * h.x, 0.45 + 0.08 * barb + 0.3 * rach - 0.25 * uNaB.x * smoothstep(0.75, 1.0, sv) * step(0.5, barb));
  }
#elif defined(NA_MOSS)
  // (broad cushions; shoots packed side by side at two unrelated sizes, each a small dome; their leaves, a ridged
  // noise five times finer)
  float cush = dpLumps(p * k * 0.09, qpx * 0.09) + 0.4 * (vnoise3(p * k * 0.3 + 5.0) - 0.5);
  vec4 a = dpCellWarped(p, k), b = dpCell4(p * k * 1.87 + 3.1);
  float sa = sqrt(dpSat(1.0 - a.x / (0.62 + 0.36 * fract(a.z * 7.3))));
  float sb = 0.85 * sqrt(dpSat(1.0 - b.x / (0.6 + 0.35 * fract(b.z * 5.1))));
  float keep = 1.0 - smoothstep(0.2, 0.6, qpx * 5.0);
  // (the leaves: small pointed bumps, packed, each its own size)
  float ang = 6.2832 * (sa > sb ? a.z : b.z), ca = cos(ang), sn = sin(ang);
  vec3 lp = vec3(ca * p.x - sn * p.z, p.y, sn * p.x + ca * p.z) * k * 4.5 * vec3(2.2, 1.0, 1.0);
  vec4 lf = dpCell4(lp + 1.7);
  float leaf = dpSat(1.0 - lf.x / (0.5 + 0.2 * lf.z)) * keep;
  float shoot = max(sa, sb);
  c.id = sa > sb ? a.z : b.z; c.a = shoot; c.b = leaf;
  c.h = vec2(0.5 + 0.6 * (cush - 0.5) + 0.4 * (shoot - 0.5) + 0.2 * (leaf - 0.3), 0.5 + 0.4 * (leaf - 0.3) * (0.4 + shoot));
#elif defined(NA_BEETLE)
  // (rows of punctures parallel to the suture, x = 0, bending a little toward the apex; the pits in each row at
  // uneven spacing and of differing size, a few missing; the intervals between rows a little raised)
  float ax = abs(p.x);
  float u = ax * k * (1.0 + 0.22 * p.y + 0.15 * p.y * p.y) + 0.4 * var * vnoise3(p * 1.7);
  float row = floor(u), fu = fract(u);
  float v = p.y * k * 1.7 + hash31(vec3(row, 1.0, 2.0)) * 9.0;
  float pit = 0.0;
  for (int i = -1; i <= 1; i++) {
    float cv = floor(v) + float(i);
    vec3 h = vec3(hash31(vec3(row, cv, 1.0)), hash31(vec3(row, cv, 2.0)), hash31(vec3(row, cv, 3.0)));
    vec2 o = vec2(fu - 0.5 - 0.16 * (h.x - 0.5) * var, (v - cv - 0.5 - 0.5 * (h.y - 0.5) * var) / 1.7);
    float r = 0.07 + 0.07 * h.z * (0.4 + var);
    pit = max(pit, smoothstep(r, r * 0.35, length(o)) * step(0.12 * var, fract(h.z * 13.7)));
  }
  float keep = 1.0 - smoothstep(0.3, 0.8, qpx * 2.0);
  pit *= keep * uNaB.x * 2.0;
  float costa = sin(3.1416 * fu) * keep;
  float sut = exp(-nsq(ax * k * 3.0)), groove = exp(-nsq(ax / max(0.006, px * 1.5)));
  c.a = dpSat(pit); c.b = groove;
  c.h = vec2(0.5 + 0.12 * (vnoise3(p * 1.6) - 0.5), 0.55 + 0.12 * costa + 0.18 * sut - 0.3 * c.a - 0.35 * groove + 0.04 * (vnoise3(p * k * 14.0) - 0.5) * keep);
#elif defined(NA_LICHEN)
  // (the stone: lumps and grit; colonies of two unrelated sizes, each present or not, of its own radius, its rim
  // lobed by the grit's noise; areoles cracking its older middle; fruiting cups on it)
  float grit = mix(0.5, vnoise3(p * k * 6.0), 1.0 - smoothstep(0.25, 0.6, qpx * 6.0));
  float ground = 0.8 * dpLumps(p * k * 0.35, qpx * 0.35) + 0.2 * grit;
  vec4 A = dpCell4(p * k + 1.2 * (ground - 0.5)), B = vec4(9.0);
  float RA = (0.3 + 0.42 * fract(A.z * 7.7)) * (0.7 + 0.55 * grit), RB = 1.0;
  float pa = step(fract(A.z * 3.3), uNaB.y);
  float ta = pa * smoothstep(RA, RA - 0.04, A.x), tb = 0.0;
  // (the smaller colonies only where the large ones do not cover)
  if (ta < 1.0) {
    B = dpCell4(p * k * 2.3 + 7.0);
    RB = (0.25 + 0.35 * fract(B.z * 5.3)) * (0.7 + 0.55 * grit);
    tb = step(fract(B.z * 4.1), uNaB.y * 0.8) * smoothstep(RB, RB - 0.05, B.x);
  }
  bool onA = ta >= tb;
  float rel = onA ? A.x / RA : B.x / RB, th = max(ta, tb);
  float rim = smoothstep(0.72, 0.93, rel) * (1.0 - smoothstep(0.93, 1.0, rel));
  float crack = 0.0, cup = 0.0, ring = 0.0, disc = 0.0;
  // (the areoles and the cups only on a colony: the bare stone skips both searches)
  if (th > 0.0) {
    vec4 ar = dpCell4(p * k * 11.0);
    float keep = 1.0 - smoothstep(0.2, 0.6, qpx * 11.0);
    crack = (1.0 - smoothstep(0.0, 0.07 + qpx * 11.0, ar.y - ar.x)) * smoothstep(0.8, 0.35, rel) * keep;
    // (the cups sit on areoles, as Lecanora's do: some areoles are a cup, filling most of it)
    float cd = ar.x / (0.3 + 0.12 * fract(ar.z * 9.1));
    cup = step(fract(ar.z * 5.7), uNaB.x * 0.45) * step(rel, 0.85) * th * step(cd, 1.0);
    ring = smoothstep(0.55, 0.8, cd) * (1.0 - smoothstep(0.8, 1.0, cd)); disc = 1.0 - smoothstep(0.62, 0.75, cd);
  }
  c.a = th; c.b = cup * disc; c.c = crack; c.id = onA ? A.z : B.z; c.dir.x = grit;
  c.h = vec2(0.4 + 0.7 * (ground - 0.5) + th * (0.3 + 0.2 * rim + 0.1 * (1.0 - rel)), 0.4 + 0.5 * (grit - 0.5) * (1.0 - th) + th * (-0.35 * crack + cup * (0.5 * ring - 0.1 * disc) + 0.15 * (grit - 0.5)));
#elif defined(NA_CORAL)
  // (a warped space; brain coral: walls on the level lines of a noise in it, septa across the valleys along its
  // gradient; polyp cups: warped cells, a cup in each, walls between)
  vec3 w = p * k;
  w += 0.9 * vec3(vnoise3(w * 0.4), vnoise3(w * 0.4 + 7.1), vnoise3(w * 0.4 + 13.7));
  float wall, sep;
  float keep = 1.0 - smoothstep(0.1, 0.4, qpx * 5.0);
  if (uNaB.x > 0.5) {
    float f0 = vnoise3(w * 0.5), val = (f0 + 0.5 * vnoise3(w * 1.3 + 3.0)) * 10.0, fr = fract(val);
    wall = exp(-nsq(min(fr, 1.0 - fr) / 0.24));
    vec3 g = vec3(vnoise3(w * 0.5 + vec3(0.05, 0.0, 0.0)), vnoise3(w * 0.5 + vec3(0.0, 0.05, 0.0)), vnoise3(w * 0.5 + vec3(0.0, 0.0, 0.05))) - f0;
    vec3 tng = normalize(cross(g + 1e-6, normalize(p + 1e-4)));
    sep = pow(0.5 + 0.5 * sin(dot(w, tng) * 12.0), 3.0) * smoothstep(0.75, 0.2, wall) * keep;
    c.c = floor(val);
  } else {
    vec4 cc = dpCell4(w * 0.8);
    float r = cc.x / (0.35 + 0.2 * fract(cc.z * 7.3));
    wall = max(1.0 - smoothstep(0.0, 0.3, cc.y - cc.x), smoothstep(0.75, 1.0, r) * 0.6);
    sep = (1.0 - abs(2.0 * vnoise3(w * 4.0) - 1.0)) * smoothstep(1.0, 0.3, r) * keep;
    wall -= 0.5 * smoothstep(0.6, 0.0, r);
    c.c = cc.z;
  }
  vec4 po = dpCell4(p * k * 9.0);
  float pore = (1.0 - smoothstep(0.12, 0.28, po.x)) * (1.0 - smoothstep(0.2, 0.6, qpx * 9.0)) * uNaB.y;
  c.a = wall; c.b = pore;
  c.h = vec2(0.5 + 0.3 * (vnoise3(p * k * 0.25) - 0.5) + 0.6 * (wall - 0.5), 0.45 + 0.4 * sep - 0.45 * pore + 0.1 * wall);
#elif defined(NA_SHELL)
  // (the hinge at the top: ribs radiate from it round the shell's axis, growth lines circle it at uneven spacing,
  // each growth band raised a little at its margin, a few sharp checks; nodules where ribs cross growth lines)
  // (the umbo, where the shell began, up and toward the viewer, so the ribs fan out across the face)
  vec3 d = normalize(p + vec3(0.0, 0.0, 1e-4)), ax = vec3(0.0, 0.8, 0.6);
  float phi = acos(clamp(dot(d, ax), -1.0, 1.0)), th = atan(dot(d, vec3(0.0, 0.6, -0.8)), d.x);
  float N = floor(k * 6.0);
  float rc = th / 6.2832 * N + 0.6 * var * (vnoise3(p * 1.3) - 0.5);
  float space = sin(phi) * 6.2832 / N;
  float fade = smoothstep(px * 3.0, px * 7.0, space) * smoothstep(0.04, 0.3, phi);
  float rib = pow(0.5 + 0.5 * cos(6.2832 * rc), 0.6);
  float g = phi * 4.5 * (1.0 + 0.2 * var * (vnoise3(p * 2.2) - 0.5)) + 0.25 * vnoise3(p * 4.0);
  float band = smoothstep(0.0, 0.9, fract(g)) * (1.0 - smoothstep(0.9, 1.0, fract(g))), check = step(0.6, hash31(vec3(floor(g), 3.0, 1.0)));
  float lines = 0.5 + 0.5 * sin(g * 6.2832 * 4.0 + 2.0 * vnoise3(p * 9.0));
  float keep = 1.0 - smoothstep(0.1, 0.4, px * 18.0);
  float nod = rib * smoothstep(0.55, 0.95, lines) * fade * keep;
  c.a = g; c.b = rib * fade; c.c = rc;
  c.h = vec2(0.5 + (0.05 + 0.12 * check) * band + 0.7 * uNaB.y * (rib - 0.5) * fade, 0.5 + 0.12 * keep * (lines - 0.5) + 0.3 * nod * uNaB.y);
#elif defined(NA_WING)
  // (rows of scales across the wing, staggered, wandering; each scale a blade with a scalloped tip, laid over the
  // row beyond; lost scales skipped, showing the next, or the membrane)
  vec2 q = naTurn(naPlane(p)) * k + 2.0 * vec2(vnoise3(p * 2.5), vnoise3(p * 2.5 + 5.0));
  float lossF = 2.5 * (fbm3f(p * 2.2 + 1.0, px * 2.2) - 0.5) + 0.7 * uNaB.x;
  float best = 1e9;
  float keep = 1.0 - smoothstep(0.15, 0.5, qpx * 8.0), near = 1.0 - smoothstep(0.04, 0.15, qpx);
  // (a chink between scales, seen from afar, is not a pit: only where scales are lost does the membrane lie low)
  c.a = lossF > 0.85 ? -1.0 : 0.02;
  c.h = vec2(0.5, c.a < 0.0 ? 0.12 : 0.5 - 0.3 * near);
  for (int j = 0; j < 6; j++) {
    float row = floor(q.x) - float(j / 3);
    float stag = 0.5 * mod(row, 2.0) + 0.3 * (hash31(vec3(row, 5.0, 1.0)) - 0.5);
    float col = floor(q.y / 0.6 - stag) + float(j % 3) - 1.0;
    vec3 h = vec3(hash31(vec3(row, col, 1.0)), hash31(vec3(row, col, 2.0)), hash31(vec3(row, col, 3.0)));
    if (lossF + 0.25 * (h.z - 0.5) > 1.0) continue;
    vec2 b = vec2(row + 0.12 * (h.x - 0.5), (col + stag + 0.5 + 0.15 * (h.y - 0.5)) * 0.6);
    if (b.x >= best) continue;
    vec2 o = naRot(q - b, (h.z - 0.5) * 0.3 * var);
    float s = o.x / (1.3 + 0.25 * h.z * var), t = o.y / (0.29 + 0.05 * h.x * var);
    float tip = 1.0 - 0.05 * (0.5 + 0.5 * cos(t * 9.42));
    if (s <= 0.0 || s >= tip || abs(t) >= 1.0 - 0.35 * smoothstep(0.8, 1.0, s / tip)) continue;
    best = b.x;
    c.a = s; c.b = t; c.id = h.z;
    c.h.y = 0.5 + near * (0.4 * s - 0.18 + 0.12 * keep * (0.5 + 0.5 * cos(t * 3.1416 * 7.0)) * (1.0 - s * 0.5));
  }
  // (veins: borders of long cells radiating from the wing's base, below left)
  vec2 rp = p.xy - vec2(-0.95, -1.05);
  vec4 vc = dpCell4(vec3(atan(rp.y, rp.x) * 9.0, log(length(rp) + 0.05) * 1.1, 0.5) + 0.25 * vnoise3(p * 3.0));
  float vein = 1.0 - smoothstep(0.015, 0.04 + px * 8.0, vc.y - vc.x);
  c.c = vein;
  c.h = vec2(0.5 + 0.2 * vein, mix(c.h.y, 0.4, vein));
#elif defined(NA_HORN)
  // (streaks along the grain, q.x; growth rings across it, wavy, at uneven spacing)
  vec2 q = naTurn(naPlane(p)) * k;
  float st = naStreak(vec3(q.y * 7.0, q.x * 0.25, p.z * 3.0), qpx * 7.0) + 0.25 * (vnoise3(vec3(q.y * 45.0, q.x * 1.2, 0.0)) - 0.5) * (1.0 - smoothstep(0.1, 0.4, qpx * 45.0));
  float ring = sin(q.x * 8.0 + 4.0 * vnoise3(vec3(q.x * 0.5, q.y * 0.3, 1.0)));
  c.a = st; c.b = ring;
  c.h = vec2(0.5 + 0.12 * (vnoise3(p * 1.5) - 0.5), 0.5 + 0.2 * uNaB.y * ring + 0.08 * (st - 0.5));
#elif defined(NA_BONE)
  // (broken open where a slow field passes a threshold: there the spongy lattice, a warped cell's walls; elsewhere
  // the cortex with pin pores and canals drawn out along y)
  float lump = dpLumps(p * 0.45 + 4.0, px * 0.45);
  float brk = smoothstep(0.0, 0.05, lump + 0.12 * vnoise3(p * 7.0) - 0.78 + 0.45 * uNaB.x);
  float keep = 1.0 - smoothstep(0.2, 0.6, qpx * 7.0);
  float pore = 0.0, canal = 0.0, wall = 0.0, hole = 0.0;
  // (each part searched only where it shows)
  if (brk < 1.0) {
    vec4 ca = dpCell4(vec3(p.x * k * 5.0, p.y * k * 0.8, p.z * k * 5.0) + 3.0);
    pore = smoothstep(0.8, 0.86, vnoise3(p * k * 45.0)) * (1.0 - smoothstep(0.2, 0.6, qpx * 45.0));
    canal = (1.0 - smoothstep(0.05, 0.13, ca.x)) * step(0.7, ca.z) * keep;
  }
  if (brk > 0.0) {
    vec4 tr = dpCell4(p * k * 4.5 + 0.6 * vnoise3(p * k * 1.6));
    // (the plates perforated here and there, so the lattice is of rods as well as walls)
    float perf = smoothstep(0.6, 0.7, vnoise3(p * k * 11.0));
    wall = (1.0 - smoothstep(0.03, 0.12, tr.y - tr.x)) * (1.0 - perf);
    hole = max(smoothstep(0.1, 0.5, tr.x) * (0.6 + 0.4 * fract(tr.z * 7.1)), perf * 0.8);
  }
  c.a = brk; c.b = wall; c.c = hole; c.id = pore + canal;
  float cortex = 0.55 - 0.35 * (pore + canal) * uNaB.y + 0.12 * (mix(0.5, vnoise3(p * k * 3.0), keep) - 0.5);
  c.h = vec2(0.65 + 0.3 * (lump - 0.5) - brk * (0.25 + 0.4 * hole - 0.15 * wall), mix(cortex, 0.45 + 0.2 * wall, brk));
#elif defined(NA_EGG)
  // (pores of differing size, sparse; the cuticle's chalky bumps; the shell's gentle unevenness)
  vec4 po = dpCell4(p * k);
  float rp = 0.07 + 0.12 * fract(po.z * 7.1);
  float keep = 1.0 - smoothstep(0.2, 0.6, qpx);
  float pore = (1.0 - smoothstep(rp * 0.4, rp, po.x)) * step(1.0 - 0.6 * uNaB.x, fract(po.z * 3.3)) * keep;
  c.a = pore;
  c.h = vec2(0.5 + 0.25 * (vnoise3(p * 2.5) - 0.5), 0.5 + 0.35 * (dpGrit(p * k * 0.6, qpx * 0.6) - 0.5) - 0.5 * pore);
#elif defined(NA_CITRUS)
  // (the cut face across xy: segments of uneven width round the core, membranes between; in each, juice sacs drawn
  // out along the radius; the pith ring and the zest at the rim)
  float r = length(p.xy), th = atan(p.y, p.x), N = uNaB.y;
  float sc = (th + 0.14 * var * sin(3.0 * th + 1.3) + 0.08 * var * sin(5.0 * th + 4.1)) / 6.2832 * N;
  float seg = mod(floor(sc), N), fs = fract(sc);
  float arc = min(fs, 1.0 - fs) * 6.2832 * r / N;
  float memb = 1.0 - smoothstep(0.003, 0.008 + px, arc);
  float core = 1.0 - smoothstep(0.08, 0.13, r + 0.04 * vnoise3(p * 9.0));
  float pith = smoothstep(0.83, 0.86, r + 0.015 * vnoise3(p * 7.0)), zest = smoothstep(0.94, 0.955, r);
  vec4 ve = dpCell4(vec3(r * k * 1.1, fs * 6.2832 * r / N * k * 3.2, seg * 3.7));
  float sac = sqrt(dpSat(1.0 - ve.x / 0.6)), wall = 1.0 - smoothstep(0.0, 0.14, ve.y - ve.x);
  float flesh = (1.0 - pith) * (1.0 - core) * (1.0 - memb);
  vec4 og = dpCell4(p * k * 6.0);
  float gland = zest * (1.0 - smoothstep(0.12, 0.3, og.x)) * step(0.3, og.z);
  c.a = flesh; c.b = sac; c.c = max(pith, core) * (1.0 - zest); c.id = ve.z; c.dir = vec2(zest, memb);
  c.h = vec2(0.5 + 0.1 * (vnoise3(p * 2.0) - 0.5) + 0.06 * pith, mix(0.5 + 0.06 * (vnoise3(p * k * 4.0) - 0.5) - 0.25 * gland, 0.3 + 0.45 * sac - 0.12 * wall, flesh));
#endif
  naLast = c;
  return c;
}
vec2 natureHeight(vec3 p, float px) { return naAt(p, px).h; }
`;

/** Solid natureColour(p, px, crevice, n, v): the colour, roughness and metal at p; its structural colour (into naGn,
 * naNd, naGlint) for naFlash(L, V). */
export const NATURE_COLOUR = /* glsl */ `
// (the structural colour at this pixel: the normal it is reflected about (view space once nature/material.ts has
// turned it), the layers' optical thickness in nm and the lobe's strength)
vec3 naGn = vec3(0.0, 0.0, 1.0);
float naNd = 140.0, naGlint = 0.0;
// (a multilayer's reflection: a stack of many layers reflects a narrow band about its first-order Bragg peak,
// lambda = 4 n d cos(theta_t) for quarter-wave layers (Land, "A survey of the physics and biology of animal
// reflectors", Prog. Biophys. 1972); taken as a Gaussian band 60 nm wide, sampled at 630, 532 and 465 nm, so it
// is saturated and walks toward blue as the angle opens)
vec3 naFilm(float nd, float c) {
  float l0 = 4.0 * nd * sqrt(1.0 - (1.0 - c * c) / 2.4);
  vec3 x = (vec3(630.0, 532.0, 465.0) - l0) / 60.0;
  return exp(-x * x);
}
// The structural colour from one light (direction L, the view V, both view space): add directLight.color times this.
vec3 naFlash(vec3 L, vec3 V) {
  vec3 H = normalize(L + V);
  float e = uNaC.z;
  return naFilm(naNd, saturate(dot(H, V))) * naGlint * pow(saturate(dot(naGn, H)), e) * (e + 2.0) * 0.03;
}
Solid natureColour(vec3 p, float px, float crevice, vec3 n, vec3 v) {
  float k = uNaA.x, iri = uNaA.y, var = uNaA.z, qpx = px * k, nv = saturate(dot(n, v));
  Na c = naAt(p, px);
  Solid s = solidInit(uNaK0, uNaC.x);
  naGn = n;
  naNd = mix(90.0, 200.0, uNaA.w);
#if defined(NA_FEATHER)
  // (each feather a shade apart; greyer down at its base, its tip banded; the rachis pale; the exposed vane
  // iridescent where its barbules are)
  float tone = 1.0 + 0.3 * var * (fract(c.id * 17.3) - 0.5);
  float vane = step(0.0, c.a);
  vec3 col = uNaK0 * tone;
  col = mix(col, mix(uNaK0, vec3(0.5), 0.3), smoothstep(0.2, 0.0, c.a) * vane) * (0.92 + 0.12 * c.dir.y);
  col = mix(col, uNaK2, smoothstep(0.78, 0.95, c.a) * 0.7 * vane);
  float rach = c.c * vane;
  col = mix(col, uNaK1, rach * 0.25) * (0.8 + 0.2 * c.h.y + 0.15 * (crevice - 0.5));
  // (bars across each feather, wavering, and a fine vermiculation between them, as on an owl's: dark in the tips' colour)
  if (uNaB.y > 0.0) {
    float bar = smoothstep(0.55, 0.8, sin(c.a * 6.2832 * 3.5 + 1.2 * vnoise3(p * k * 3.0) + c.id * 6.0) + 0.3 * (vnoise3(p * k * 9.0) - 0.5));
    float verm = smoothstep(0.6, 0.75, vnoise3(vec3(p.x * k * 18.0, p.y * k * 6.0, p.z * k * 18.0))) * (1.0 - smoothstep(0.2, 0.6, qpx * 18.0));
    col = mix(col, uNaK2 * 0.55, uNaB.y * vane * max(bar * smoothstep(0.1, 0.25, c.a), 0.45 * verm) * (1.0 - rach));
  }
  s.color = mix(uNaK0 * 0.3, col, vane);
  naNd *= 1.0 + 0.12 * (vnoise3(p * 2.0) - 0.5);
  float film = iri * vane * smoothstep(0.55, 0.85, c.a) * (1.0 - rach) * smoothstep(0.1, 0.6, nv);
  s.color = mix(s.color, naFilm(naNd, nv) * 0.7 + s.color * 0.3, film * 0.7);
  s.metal = film * 0.5;
  naGlint = film;
  // (barbs run at about 45 degrees out from the rachis: the highlight's direction, near enough, is across the feather)
  vec2 d = vec2(-uNaD.y, uNaD.x);
  s.dir = normalize(vec3(d, 0.0));
  s.aniso = 0.55 * vane * (1.0 - rach);
  s.rough = uNaC.x;
#elif defined(NA_PEACOCK)
  // (the rings of the eye, each a different thickness of the barbules' photonic layers (Zi et al., "Coloration
  // strategies in peacock feathers", PNAS 2003: a lattice of melanin rods whose spacing sets the colour): the navy
  // heart, a blue ring, bronze, gold-brown, green; the loose barbs between eyes green-gold; the pigment beneath dark
  // brown, which shows where the colour is weak)
  float e = c.a;
  float nd = e < 0.42 ? 112.0 : e < 0.62 ? 124.0 : e < 0.82 ? 162.0 : e < 1.0 ? 150.0 : e < 1.2 ? 136.0 : 142.0 + 8.0 * vnoise3(p * 6.0);
  float ring = e < 0.42 ? 0.55 : 1.0;
  naNd = nd * (1.0 + 0.04 * (vnoise3(p * 9.0) - 0.5));
  float vane = step(e, 8.0);
  float film = iri * vane * (0.6 + 0.4 * c.dir.y) * (1.0 - c.c) * smoothstep(0.05, 0.4, nv);
  vec3 col = mix(uNaK0, naFilm(naNd, nv) * ring * 0.85, film * 0.85);
  col = mix(col, uNaK1, c.c * 0.8);
  // (a thin pale ring between the bronze and the gold, as in the train's ocelli)
  col = mix(col, uNaK2, smoothstep(0.03, 0.0, abs(e - 0.82)) * vane * 0.6);
  s.color = mix(uNaK0 * 0.3, col * (0.75 + 0.3 * c.h.y), vane);
  s.metal = film * 0.6;
  naGlint = film;
  vec2 d = vec2(-uNaD.y, uNaD.x);
  s.dir = normalize(vec3(d, 0.0));
  s.aniso = 0.5 * vane * (1.0 - c.c);
  s.rough = uNaC.x;
#elif defined(NA_MOSS)
  // (dark and damp down in the hollows, the body's green up the shoots, fresher and yellower at the tips; some tips
  // dried brown)
  float up = c.a, tone = 1.0 + 0.35 * var * (fract(c.id * 23.1) - 0.5);
  vec3 col = mix(uNaK2, uNaK0 * tone * (0.85 + 0.35 * c.b), smoothstep(0.05, 0.65, up));
  col = mix(col, uNaK0 * vec3(1.25, 1.3, 0.75) * tone, smoothstep(0.75, 1.0, up) * 0.6);
  float dry = step(fract(c.id * 13.1), uNaB.y * 2.5 * smoothstep(0.45, 0.75, vnoise3(p * k * 0.25 + 3.0))) * smoothstep(0.45, 0.9, up);
  col = mix(col, uNaK1 * (0.85 + 0.3 * fract(c.id * 7.7)), dry);
  float damp = uNaB.x * saturate(smoothstep(0.45, 0.1, up) + 0.6 * (crevice - 0.5) + smoothstep(0.42, 0.3, c.h.x));
  s.color = col * (1.0 - 0.45 * damp);
  s.rough = mix(uNaC.x, 0.3, damp);
#elif defined(NA_BEETLE)
  // (the layers a little thicker or thinner from place to place, thinner in the pits; the colour reflected face-on
  // is the pigment's below where iridescence is less than full)
  naNd *= 1.0 + 0.2 * var * (fbm3f(p * 1.3 + 2.0, px * 1.3) - 0.5) - 0.08 * c.a;
  float film = iri * (1.0 - 0.75 * c.a) * (1.0 - 0.6 * c.b);
  s.color = mix(uNaK0, naFilm(naNd, nv) * 1.1, film);
  s.color = mix(s.color, uNaK1, 0.35 * c.a);
  s.metal = film;
  s.rough = uNaC.x + 0.35 * c.a;
  naGlint = film;
#elif defined(NA_LICHEN)
  // (the stone grey and gritty; each colony its own shade, some greyer; the rims paler; the cups their own colour,
  // darker in the middle; the cracks dark)
  vec3 stone = uNaK2 * (0.8 + 0.35 * c.dir.x) * (0.9 + 0.2 * crevice);
  float tone = fract(c.id * 11.3);
  vec3 th = mix(uNaK0, vec3(0.14, 0.17, 0.1), step(0.72, tone) * min(1.0, 1.6 * var)) * (0.8 + 0.35 * tone);
  th *= 1.0 + 0.2 * smoothstep(0.55, 0.75, c.h.y) - 0.5 * c.c;
  th = mix(th, uNaK1 * (0.8 + 0.2 * fract(c.id * 5.1)), c.b);
  s.color = mix(stone, th, c.a);
  s.rough = uNaC.x + 0.1 * (1.0 - c.a);
#elif defined(NA_CORAL)
  // (walls pale, valleys and cups darker, pores darker still; each valley or colony a shade apart)
  float tone = 1.0 + 0.2 * var * (fract(c.c * 0.37 + 0.1) - 0.5);
  s.color = mix(mix(uNaK1, uNaK0, smoothstep(0.05, 0.6, c.a)) * tone, uNaK2, 0.6 * c.b);
  s.color *= 0.85 + 0.3 * crevice;
  s.rough = uNaC.x;
#elif defined(NA_SHELL)
  // (bands laid down along the growth lines, uneven in width and strength; faint rays along some ribs; nacre
  // showing through where the outer layer is rubbed thin)
  float bandF = vnoise3(vec3(c.a * 2.2, 0.5, 3.0)) + 0.4 * vnoise3(vec3(c.a * 6.0, 1.5, 7.0));
  float band = smoothstep(0.55, 0.85, bandF) * uNaB.x;
  float ray = step(0.72, hash31(vec3(mod(floor(c.c + 0.5), floor(k * 6.0)), 2.0, 9.0))) * 0.4 * var;
  vec3 col = mix(uNaK0, uNaK1, saturate(band + ray * c.b));
  col *= 0.88 + 0.2 * c.b + 0.1 * fract(floor(c.a) * 0.37);
  float nac = iri * smoothstep(0.25, 0.8, dpRub);
  naNd *= 1.0 + 0.3 * (vnoise3(p * 6.0) - 0.5);
  s.color = mix(col, uNaK2 * (0.35 + naFilm(naNd, nv)), nac);
  s.metal = 0.6 * nac;
  s.rough = mix(uNaC.x, 0.12, nac);
  naGlint = nac;
#elif defined(NA_WING)
  // (scales: the structural blue, bright face-on and darkening as the angle opens, over a dark pigment; each scale
  // a shade apart and dimmer where the next row overlaps its base; the bare membrane grey; the veins dark)
  float sc = step(0.0, c.a);
  naNd *= 1.0 + 0.06 * (fract(c.id * 7.3) - 0.5) * var;
  vec3 blue = naFilm(naNd, nv) * smoothstep(0.05, 0.85, nv) * 1.3;
  float near = 1.0 - smoothstep(0.04, 0.15, qpx);
  vec3 col = mix(uNaK0, blue, iri) * (1.0 - near * (0.25 - 0.25 * smoothstep(0.0, 0.5, c.a) - 0.2 * var * (fract(c.id * 19.1) - 0.5)));
  s.color = mix(uNaK1 * (0.9 + 0.2 * vnoise3(p * k * 0.3)), col, sc);
  s.color = mix(s.color, uNaK2, c.c);
  s.metal = iri * sc * 0.8 * (1.0 - c.c);
  s.rough = mix(0.75, uNaC.x, sc);
  naGlint = iri * sc * (1.0 - c.c);
#elif defined(NA_HORN)
  // (two depths: the streaks near the face, sharp, and a second set deep, seen along the refracted view, softer)
  vec3 at = p + refract(-v, n, 0.65) * 0.1;
  vec2 q2 = naTurn(naPlane(at)) * k;
  float deep = naStreak(vec3(q2.y * 3.0 + 7.0, q2.x * 0.12, at.z * 1.5), qpx * 3.0);
  vec3 col = mix(uNaK0, uNaK2, smoothstep(0.42, 0.72, deep) * 0.7 * uNaB.x);
  col = mix(col, uNaK1, smoothstep(0.48, 0.7, c.a) * uNaB.x);
  s.color = col * (0.9 + 0.1 * c.b * uNaB.y);
  s.dir = normalize(vec3(uNaD.xy, 0.0));
  s.aniso = 0.35;
  s.rough = uNaC.x;
#elif defined(NA_BONE)
  // (the cortex ivory, a little uneven; the canals and pores darker; broken open, the lattice's walls pale and its
  // cells stained darker deep inside; the fresh broken edge paler)
  vec3 cortex = uNaK0 * (0.92 + 0.12 * vnoise3(p * k * 1.5)) * (1.0 - 0.35 * c.id);
  cortex = mix(cortex, uNaK2, 0.5 * c.id);
  vec3 spongy = mix(uNaK0 * 0.9, uNaK1, saturate(c.c * 1.1 + 0.4 * (0.5 - crevice)));
  spongy = mix(spongy, uNaK0, c.b * 0.7);
  s.color = mix(cortex, spongy, c.a) * (1.0 + 0.12 * c.a * (1.0 - c.a) * 4.0);
  s.rough = mix(uNaC.x, 0.85, c.a);
#elif defined(NA_EGG)
  // (speckles: blotches of differing size with ragged edges, fine dots, and a second colour blurred under the
  // cuticle)
  vec4 sp = dpCellWarped(p, k * 0.2);
  float rad = 0.06 + 0.4 * nsq(fract(sp.z * 7.7));
  float blot = smoothstep(rad, rad * 0.55, sp.x * (0.75 + 0.5 * vnoise3(p * k * 0.9))) * step(fract(sp.z * 5.3), uNaB.y);
  vec4 fd = dpCell4(p * k * 0.7 + 3.0);
  float dots = (1.0 - smoothstep(0.08 + 0.1 * fract(fd.z * 3.7), 0.2, fd.x)) * step(fract(fd.z * 9.1), uNaB.y) * (1.0 - smoothstep(0.3, 0.7, qpx * 0.7));
  float under = smoothstep(0.6, 0.8, fbm3f(p * k * 0.15 + 5.0, qpx * 0.15)) * uNaB.y;
  vec3 col = uNaK0 * (0.95 + 0.08 * vnoise3(p * 3.0));
  col = mix(col, mix(col, uNaK2, 0.55), under);
  col = mix(col, uNaK1, max(blot, dots) * 0.9);
  s.color = col * (1.0 - 0.25 * c.a);
  s.rough = uNaC.x;
#elif defined(NA_CITRUS)
  // (the flesh translucent: bright in each sac's middle, darker at its walls, each sac a shade apart; the membranes
  // and the pith pale; the zest with darker oil glands; the juice a mirror on the sacs)
  vec3 flesh = uNaK0 * (0.55 + 0.6 * c.b) * (0.9 + 0.2 * var * fract(c.id * 7.1));
  vec3 pith = uNaK1 * (0.92 + 0.08 * vnoise3(p * 20.0));
  vec3 col = mix(mix(pith, uNaK0 * 0.8 + 0.12, 0.55), flesh, c.a);
  col = mix(col, pith, c.c);
  col = mix(col, uNaK2 * (0.85 + 0.2 * vnoise3(p * k * 3.0)) * (1.0 - 0.3 * smoothstep(0.55, 0.4, c.h.y)), c.dir.x);
  s.color = col;
  s.rough = mix(mix(0.7, uNaC.x, c.dir.x), 0.05 + 0.25 * (1.0 - c.b), c.a * uNaB.x);
#endif
  return s;
}
`;
