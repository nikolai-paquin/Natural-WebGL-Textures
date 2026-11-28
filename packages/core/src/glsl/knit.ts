// Knitted cloth from the yarn up, worked out per pixel with no textures: each stitch a loop of plied yarn whose two
// legs lean together in a V, plump enough to overlap the stitch below, heathered fibre by fibre.
//
// The loop's shape follows F. T. Peirce, "Geometrical Principles Applicable to the Design of Functional Fabrics"
// (Textile Research Journal 17, 1947), as used for rendering by J. M. Kaldor, D. L. James & S. Marschner, "Simulating
// Knitted Cloth at the Yarn Level" (SIGGRAPH 2008): a stitch is one loop of yarn, its head an arc over the top, its
// two legs running down and inward to where they pass through the head of the loop below. Seen on the face of
// stockinette only the legs show, each leaning in from the wale's edge to its middle, so every wale is a column of
// V's; a leg's lower end comes forward over the loop below (it was pulled through it from behind) and its upper end
// goes back behind the stitch above. Here each leg is a rounded yarn (an ellipse in the plane, a dome in height),
// tilted so its lower end stands higher than its upper end: where a leg's lower end meets the upper end of the leg
// below, the higher one wins, so the rows overlap as they do in the cloth. Purl stitches show the loop's head and
// the sinker loop between stitches instead: arcs lying across the wale, bowed up and down. Rib (1 x 1) alternates
// knit and purl wales, the purl ones sunk between the knit ones; garter alternates knit and purl courses, so ridges
// of purl arcs stand across the cloth with the knit rows half hidden between them.
// The yarn is two plies twisted together: bands slanting across each leg alternate ply and ply, with grooves between
// them. Marl and heather: each ply is spun from fibres of up to three colours (main, second, fleck), every fibre a
// short streak along its ply, so the colours mix at a distance and fleck up close.
// Written for this project from the papers cited; no third-party shader code.
//
// knit(vec2 p, float foot, float kind, vec3 main, vec3 second, vec3 fleck, vec4 shape, vec4 fibre) → Weave (glsl/
// weave.ts's struct, so the cloth's shading takes either). p is the uv times stitches (wales) per unit; foot the
// stitches in a pixel; kind 1 stockinette, 2 rib, 3 garter, 4 all purl (reverse stockinette: the loom's cable gutters); shape = (relief, -, thickness variation, twist), fibre =
// (fuzz, colour mix, lustre, -). Needs NOISE and WEAVE before it.
// Cost per pixel: up to 12 leg tests (an ellipse each, a dozen flops) and 3 hash21, one sqrt; no loops over
// distance, no textures. Stitches under about two pixels fade to their mean colour and height.

export const KNIT = /* glsl */ `
// (the best leg so far: its height, the point in its own frame (along, across), its direction in the cloth, its
// random id and its half-width)
struct Leg { float h; vec2 q; vec2 dir; float id; float w; };
// One leg (or a purl arc when bow is not 0): an ellipse of half-length L and half-width W about q = 0, along dir,
// its height a dome raised by lift and tilted by tilt (lower end higher), bowed sideways by bow along its length.
void knitLeg(inout Leg k, vec2 q, vec2 dir, float L, float W, float lift, float tilt, float bow, float id) {
  vec2 a = vec2(dot(q, dir), dot(q, vec2(-dir.y, dir.x)));
  a.y -= bow * (a.x * a.x / (L * L) - 0.4);
  float e = a.x * a.x / (L * L) + a.y * a.y / (W * W);
  if (e >= 1.0) return;
  // (the yarn's round sides run down to the gap, so its outline is a slope rather than a cliff)
  float h = (lift + 0.6 * sqrt(1.0 - e) - tilt * a.x / L) * smoothstep(0.0, 0.3, 1.0 - e);
  if (h > k.h) k = Leg(h, a, dir, id, W);
}
Weave knit(vec2 p, float foot, float kind, vec3 c0, vec3 c1, vec3 c2, vec4 shape, vec4 fib) {
  float relief = shape.x, slub = shape.z, twist = shape.w, fuzz = fib.x, vary = fib.y;
  float detail = 1.0 - smoothstep(0.22, 0.55, foot), fine = 1.0 - smoothstep(0.06, 0.2, foot);
  // (a course is 0.72 of a wale wide: stockinette has more rows than columns to the inch)
  const float C = 0.72;
  float wi = floor(p.x), cj = floor(p.y / C), side = fract(p.x) < 0.5 ? -1.0 : 1.0;
  Leg k = Leg(0.0, vec2(0.0), vec2(0.0, 1.0), 0.0, 0.25);
  vec2 lean = normalize(vec2(0.3, 1.0));
  // (this wale and the nearer neighbour, each over the course here and those above and below: legs reach across)
  for (int n = 0; n < 2; n++) {
    float w = wi + float(n) * side;
    float purlWale = kind == 2.0 ? mod(w, 2.0) : 0.0;
    for (int m = -1; m <= 1; m++) {
      float c = cj + float(m);
      float purlRow = kind == 3.0 ? mod(c, 2.0) : step(3.5, kind);
      vec2 o = p - vec2(w + 0.5, (c + 0.5) * C);
      float id = hash21(vec2(w, c) + 0.5);
      // (thickness variation: each stitch's yarn a little plumper or thinner)
      float th = 1.0 + slub * 0.4 * (id - 0.5);
      if (purlWale + purlRow > 0.5) {
        // purl: the loop's head over the wale's middle, bowed up, and the sinker loop at its edge, bowed down,
        // sunk behind the knit wales in a rib, standing as a ridge in garter
        float lift = kind == 2.0 ? -0.05 : 0.22;
        knitLeg(k, o - vec2(0.0, 0.1 * C), vec2(1.0, 0.0), 0.52, 0.2 * th, lift, 0.0, -0.09, id);
        knitLeg(k, o - vec2(0.5, -0.12 * C), vec2(1.0, 0.0), 0.5, 0.18 * th, lift - 0.04, 0.0, 0.09, id + 0.3);
      } else {
        // knit: two legs leaning in to the V's point at the bottom of the stitch, overlapping the stitch below
        float lift = kind == 2.0 ? 0.22 : kind == 3.0 ? -0.08 : 0.12;
        knitLeg(k, o - vec2(-0.25, -0.02 * C), vec2(-lean.x, lean.y), 0.76 * C, 0.24 * th, lift, 0.14, 0.0, id);
        knitLeg(k, o - vec2(0.25, -0.02 * C), lean, 0.76 * C, 0.24 * th, lift, 0.14, 0.0, id + 0.5);
      }
    }
  }
  float on = step(0.001, k.h);
  // Two plies: bands slanting across the leg (a Z twist), each ply its own colour in a marl, grooves between them.
  float b = (k.q.x * 2.4 + k.q.y * 1.1 / k.w) * (0.6 + 0.8 * twist), ply = step(0.5, fract(b));
  float groove = 1.0 - abs(sin(6.2832 * b));
  groove *= groove * groove;
  // Fibres: thin streaks along each ply band, a few to a band, short (wool's staple), each one of three colours.
  float fid = floor(b * 9.0), seg = floor(dot(k.q, vec2(-1.1 / k.w, 2.4)) * 1.6 + hash21(vec2(fid, k.id)) * 4.0);
  float r = hash21(vec2(fid + k.id * 131.0, seg));
  // (heather in patches a few stitches across, as the dyed fibres were unevenly blended)
  float mottle = vary * 0.5 * (vnoise(p * vec2(0.22, 0.3) + 7.0) - 0.4);
  vec3 plyC = mix(c0, c1, clamp(ply * vary * 0.6 + mottle, 0.0, 1.0));
  float pFleck = 0.08 * vary, pSecond = 0.32 * vary;
  vec3 fibreC = r < pFleck ? c2 : r < pFleck + pSecond ? c1 : plyC;
  fibreC *= 0.84 + 0.32 * hash21(vec2(seg, fid) + 7.0);
  // (the mean of all that, for the distance: what the eye mixes)
  vec3 mean = mix(mix(c0, c1, 0.3 * vary + mottle), c2, pFleck * 0.8);
  vec3 yarn = mix(mean, mix(plyC, fibreC, fine), detail) * (1.0 + slub * 0.25 * (k.id - 0.5));
  // Height: the dome of the leg, the grooves between plies, loose fibres softening both; between stitches the loop
  // heads deep behind. Shade: the bottom of the gaps nearly black, the sides of a leg a little darker.
  float h = on * (k.h - twist * 0.12 * groove * fine);
  float ao = mix(0.3, 1.0, smoothstep(0.02, 0.62, h + 0.12 * fuzz));
  Weave wv;
  wv.color = mix(mean * mix(0.86, 0.62, relief), yarn * mix(1.0, ao, relief), detail);
  wv.h = mix(0.45, h, detail);
  // (the fibres run along the leg, slanted by the twist; a purl arc's run across)
  vec2 fd = k.dir * cos(0.5 * twist) + vec2(-k.dir.y, k.dir.x) * sin(0.5 * twist);
  wv.fibre = normalize(mix(vec2(0.0, 1.0), fd, detail) + 1e-4);
  wv.aniso = min(0.9, fib.z * 1.4) * detail * on;
  wv.spread = (1.0 - detail) * relief * relief * 0.4;
  return wv;
}
`;
