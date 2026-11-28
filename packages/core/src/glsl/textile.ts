// Cloth that is not a plain interlacing of two yarns: corduroy's wales of cut pile, felt's matted fibres, the hexagonal
// net of tulle and the motifs of lace on it, sequins sewn in overlapping rows, satin-stitch embroidery on a linen
// ground, a quilt's stitched pillows and terry's loops. Each is worked out per pixel in the cloth's UVs (world units,
// as the woven cloth's are: glsl/cloth.ts), one kind compiled in by its define, and gives the shared depth layer
// (glsl/depth.ts) one height (x the large relief, carried by the drape's mesh; y the fine relief, marched) so the pile,
// loops, cords, stitches and pillows stand up, shade each other and cast their own shadow.
//
// Sources (written for this project from them, no third-party shader code):
// - Corduroy: a cut pile, shaded as velvet's is in glsl/weave.ts's material (Ashikhmin, Premoze & Shirley, "A
//   Microfacet-based BRDF Generator", SIGGRAPH 2000: dark looked into, bright at a slant), ridged into wales with a
//   round crest and a narrow groove where the ground weave shows (the cloth's construction as in Hatch, "Textile
//   Science", 1993). Worn corduroy has its pile crushed flat and pale along the crests first.
// - Felt: fibres matted every way, as short streaks of value noise stretched along a few random directions at three
//   scales (fibre-like noise after Perlin, "An Image Synthesizer", SIGGRAPH 1985, stretched; the felted look as in
//   Schröder, Zinke & Klein, "Image-Based Reverse Engineering and Visual Prototyping of Woven Cloth", 2015, for the
//   way loose fibre layers scatter), with the soft lumps of uneven density.
// - Tulle: bobbinet, a net of hexagonal meshes (the standard hexagonal tiling, two offset rectangular lattices and the
//   nearer centre), its threads round in section; the holes are cut by the same dithered test as open cloth
//   (glsl/cloth.ts, after Jimenez's interleaved gradient noise, SIGGRAPH 2014), at a distance an even screen.
// - Lace: flowers of dense cloth stitch on that net, outlined by a raised cord (the cordonnet of needle and bobbin
//   lace), their petals a polar rose r = a + b |cos(n θ / 2)|.
// - Sequins: discs sewn in rows, each hanging over the one below and the one beside it (the order of overlapping
//   scales), each a little tilted so it catches the light alone: a metallic mirror whose spread of normals turns to
//   roughness once the discs are under a pixel (Toksvig, "Mipmapping Normal Maps", JGT 2005).
// - Embroidery: padded satin stitch (parallel floss laid across each petal, a domed padding under it), fishbone
//   stitch on the leaves, stem stitch, French knots, on a plain-weave ground; the floss's highlight runs along it.
// - Quilted: two layers and wadding stitched in a diamond grid, the wadding puffing each diamond into a pillow
//   (sin u sin v, raised to a power below one so the pillows are full and the seams sharp), the cloth puckered in
//   fine wrinkles across the seams, the stitches dashes along them.
// - Terry: uncut loops of yarn standing up from the ground, each seen from above as a ring tilted its own way, two
//   offset rows of them per cell (Worley-style search over the four nearest cells, "A Cellular Texture Basis Function",
//   SIGGRAPH 1996).
//
// Uniforms: uTxA (features per unit S, pile, fuzz, relief), uTxB (variation, lustre, motif, openness), uTxC (wear,
// translucency, -, -), uTxK0 the body colour, uTxK1 the ground, uTxK2 the thread, uTxK3..6 a palette.
// Cost per pixel of textileHeight: corduroy 2 vnoise; felt 8 vnoise; net 1 hex lookup (lace adds a few
// trigonometric calls); sequins up to 6 disc tests and 4 hash21; embroidery 5 petals, 2 leaves and a stem, 3 vnoise
// and a plain weave; quilted 2 sines and 2 vnoise and a weave; terry 8 loop tests, 3 hash21 each.

/** struct Tx and Tx txAt(vec2 uv, float px): the cloth at uv (UV units), px the pixel's footprint there; txCover(uv,
 * px), txDither(frag), and the height for the depth layer, vec2 textileHeight(vec3 p, float px). Needs NOISE. */
export const TEXTILE = /* glsl */ `
struct Tx { vec3 color; float rough; float metal; vec2 fibre; float aniso; float pile; float h; float mac; float cover; };
mat2 txRot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float txKeep(float foot) { return 1.0 - smoothstep(0.25, 0.6, foot); }
// A plain weave of round yarns, g in threads: x its height (0 the gaps, 1 a crown), y 1 where the warp is up.
vec2 txWeave(vec2 g, float foot) {
  vec2 c = floor(g), f = fract(g) - 0.5;
  float up = mod(c.x + c.y, 2.0);
  float a = up > 0.5 ? f.x : f.y, s = up > 0.5 ? f.y : f.x;
  float h = sqrt(max(1.0 - 3.6 * a * a, 0.0)) * (0.55 + 0.45 * cos(3.1416 * s));
  return vec2(mix(0.55, h, txKeep(foot)), up);
}
// The hexagonal mesh at q (cells one unit apart): x the distance in from its edge (0 on it, 0.5 at the centre), yz its
// centre (an id).
vec3 txHex(vec2 q) {
  vec2 s = vec2(1.0, 1.7320508), h = s * 0.5;
  vec2 a = mod(q, s) - h, b = mod(q - h, s) - h;
  vec2 g = dot(a, a) < dot(b, b) ? a : b, ag = abs(g);
  return vec3(0.5 - max(dot(ag, vec2(0.5, 0.8660254)), ag.x), q - g);
}
Tx txAt(vec2 uv, float px) {
  float S = uTxA.x, foot = px * S, keep = txKeep(foot);
  Tx t;
  t.color = uTxK0; t.rough = 1.0; t.metal = 0.0; t.fibre = vec2(0.0, 1.0); t.aniso = 0.0; t.pile = 0.0;
  t.h = 0.5; t.mac = 0.0; t.cover = 1.0;
  float vary = uTxB.x;
#ifdef TX_CORD
  {
    // Wales along v: a round crest of pile, a narrow groove between where the ground weave shows.
    vec2 q = uv * S;
    float id = floor(q.x), gw = 0.06 + 0.1 * uTxB.w;
    float x = (fract(q.x) - 0.5) / (0.5 - gw), crest = pow(max(1.0 - x * x, 0.0), 0.5);
    float groove = smoothstep(0.92, 1.12, abs(x));
    // (the cut tufts: about ten across a wale, stippled; crushed flat and pale in worn patches along the crests)
    float tk = 1.0 - smoothstep(0.03, 0.08, foot), tuft = mix(0.5, vnoise(q * vec2(10.0, 12.0) + id * 3.7), tk);
    float worn = uTxC.x * smoothstep(0.35, 0.75, vnoise(q * vec2(0.6, 0.04) + 2.0)) * smoothstep(0.4, 0.9, crest);
    float top = min(0.3 + 0.7 * crest, 1.0 - 0.3 * worn) + uTxA.y * 0.14 * (tuft - 0.5) * (1.0 - worn);
    t.h = mix(0.6, mix(top, 0.2, groove), keep);
    vec3 c = uTxK0 * (1.0 + vary * 0.3 * (hash21(vec2(id, 1.3)) - 0.5)) * (1.0 + 0.18 * (tuft - 0.5));
    c = mix(c, min(c * 1.5 + 0.05, vec3(1.0)), 0.6 * worn);
    t.color = mix(mix(c, uTxK1 * 0.55, groove), uTxK0 * (1.0 - 0.25 * gw), 1.0 - keep);
    t.pile = uTxA.y * (1.0 - groove) * (1.0 - 0.7 * worn);
    t.rough = 0.9; t.fibre = vec2(0.0, 1.0); t.aniso = 0.25 * uTxB.y;
  }
#endif
#ifdef TX_FELT
  {
    // Fibres matted every way: ridged streaks of noise along three directions, at three scales.
    vec2 q = uv * S;
    float m = 0.0, a = 0.5, f = 1.0;
    for (int i = 0; i < 3; i++) {
      vec2 r = txRot(2.1 * float(i) + 0.7) * q * f;
      float n = vnoise(r * vec2(1.0, 3.5) + float(i) * 13.0), n2 = vnoise(txRot(1.3) * r * vec2(3.5, 1.0) + 7.0);
      float k = 1.0 - smoothstep(0.25, 0.6, foot * f * 6.0);
      m += a * mix(0.5, max(1.0 - abs(2.0 * n - 1.0), 1.0 - abs(2.0 * n2 - 1.0)), k);
      f *= 2.3; a *= 0.5;
    }
    m /= 0.875;
    // (uneven density: soft lumps a few centimetres across, and the fibres' colour mottled with them)
    float lump = 0.6 * vnoise(uv * 3.0 + 5.0) + 0.4 * vnoise(uv * 9.0 + 1.0);
    t.mac = (lump - 0.5) * 0.8;
    t.h = 0.5 + 0.9 * (m - 0.6);
    // (flecks: now and then a fibre of the paler colour, a streak a few fibres long, faded once under a pixel)
    vec2 fr = txRot(0.9 + 2.0 * vnoise(q * 0.2)) * q * 0.5;
    float fn = vnoise(fr * vec2(1.0, 8.0) + 3.0), fl = smoothstep(0.9, 0.98, 1.0 - abs(2.0 * fn - 1.0)) * smoothstep(0.55, 0.7, vnoise(q * 0.3 + 9.0));
    fl *= 1.0 - smoothstep(0.1, 0.3, foot * 4.0);
    float cloud = vnoise(uv * 22.0 + 2.0);
    t.color = mix(uTxK0 * (0.86 + 0.28 * lump) * (0.9 + 0.2 * cloud) * (0.88 + 0.34 * (m - 0.5) * keep), uTxK1, vary * fl);
    t.pile = uTxA.y * 0.4; t.rough = 0.95;
  }
#endif
#ifdef TX_NET
  {
    // The net: hexagonal meshes stretched a little lengthwise, round threads along their edges, thicker where they
    // cross and twist at the corners.
    vec2 q = uv * S * vec2(1.0, 0.87);
    vec3 hx = txHex(q);
    float tw = mix(0.12, 0.04, uTxB.w), aa = foot + 0.02;
    float onT = 1.0 - smoothstep(tw - aa, tw + aa, hx.x);
    float far = 1.0 - pow((0.5 - tw) / 0.5, 2.0);
    float hT = sqrt(max(1.0 - pow(hx.x / tw, 2.0), 0.0));
    t.cover = mix(far, onT, 1.0 - smoothstep(0.3, 0.6, foot));
    t.h = mix(0.55, 0.3 + 0.45 * hT * onT, keep);
    t.color = uTxK0 * (0.92 + 0.12 * hT);
    t.rough = 0.7; t.aniso = 0.0;
#ifdef TX_LACE
    // Lace: flowers of dense cloth stitch on the net, five to eight petals, each outlined by a raised cord.
    vec2 mq = uv * S * 0.085;
    mq.x += 0.5 * mod(floor(mq.y), 2.0);
    vec2 mc = floor(mq), mf = txRot(hash21(mc) * 6.2832) * (fract(mq) - 0.5);
    float n = 5.0 + floor(hash21(mc + 7.0) * 3.0), r = length(mf), th = atan(mf.y, mf.x);
    float size = 0.25 + 0.2 * uTxB.z;
    float petal = size * (0.55 + 0.45 * abs(cos(0.5 * n * th)));
    float d = r - petal, mfoot = foot * 0.085, ma = mfoot + 0.004;
    float inside = 1.0 - smoothstep(-ma, ma, d);
    // (the open eye at the centre, net showing through, ringed by its own cord; veins of cord down each petal)
    float eye = 0.06 + 0.03 * hash21(mc + 2.0), hole = 1.0 - smoothstep(eye - ma, eye + ma, r);
    float cw = 0.014, cord = max(1.0 - smoothstep(cw - ma, cw + ma, abs(d)), 1.0 - smoothstep(cw - ma, cw + ma, abs(r - eye)));
    float vein = (1.0 - smoothstep(0.004, 0.006 + ma, abs(sin(0.5 * n * th + 1.5708)) * r)) * step(eye, r) * step(r, petal * 0.8);
    cord = max(cord, 0.7 * vein * inside);
    float solid = inside * (1.0 - hole);
    // (cloth stitch: a fine close weave of the lace thread)
    vec2 cs = txWeave(uv * S * 2.2, foot * 2.2);
    float mk = 1.0 - smoothstep(0.3, 0.6, mfoot * 8.0);
    t.cover = max(t.cover, max(solid, cord));
    t.h = mix(t.h, mix(0.6, 0.45 + 0.2 * cs.x, mk), solid);
    t.h = mix(t.h, 0.95, cord * mk);
    t.color = mix(t.color, uTxK0 * (0.95 + 0.1 * cs.x), solid);
    t.color = mix(t.color, min(uTxK0 * 1.12 + 0.03, vec3(1.0)), cord * mk);
#endif
  }
#endif
#ifdef TX_SEQ
  {
    // Sequins in rows, each over the one below and the one to its left; the first disc found covering the point, in
    // that order, is the one seen.
    vec2 q = uv * S;
    float j = floor(q.y), R = 0.64;
    vec2 o = vec2(9.0), cell = vec2(0.0);
    for (int dj = 1; dj >= -1; dj--) {
      float row = j + float(dj), off = 0.5 * mod(row, 2.0), cx = floor(q.x - off);
      for (int dc = 1; dc >= 0; dc--) {
        vec2 c = vec2(cx + float(dc), row), oo = q - (c + vec2(off + 0.5, 0.5));
        if (o.x > 8.0 && dot(oo, oo) < R * R) { o = oo; cell = c; }
      }
    }
    float on = step(o.x, 8.0), r = length(o);
    float h1 = hash21(cell + 0.7), h2 = hash21(cell + 5.1), h3 = hash21(cell + 9.3);
    // (each disc tilted its own way, the lower and left part lifted where it lies over its neighbours)
    vec2 tilt = (vec2(h1, h2) - 0.5) * 1.1 + vec2(-0.25, -0.35);
    float hole = 1.0 - smoothstep(0.08, 0.12, r);
    float disc = 0.6 + dot(o, tilt) * 0.45 - 0.12 * smoothstep(R - 0.1, R, r);
    vec2 g = txWeave(uv * S * 6.0, foot * 6.0);
    t.h = mix(0.55, mix(0.12 + 0.2 * g.x, mix(disc, 0.25, hole), on), keep);
    vec3 metal = h3 < 0.5 ? uTxK3 : h3 < 0.8 ? uTxK4 : uTxK5;
    metal *= 0.85 + 0.3 * hash21(cell + 2.2) * vary;
    float m = on * (1.0 - hole);
    t.color = mix(mix(uTxK1, metal, m), mix(metal, uTxK1, 0.06), 1.0 - keep);
    t.color = mix(t.color, uTxK2, on * hole * 0.8 * keep);
    t.metal = mix(m, 0.94, 1.0 - keep);
    // (far off, the discs' spread of tilts becomes a broad, sparkling sheen rather than single flashes)
    t.rough = mix(mix(0.8, 0.12 + 0.25 * (1.0 - uTxB.y), m), 0.42, smoothstep(0.15, 0.7, foot));
  }
#endif
#ifdef TX_EMB
  {
    // A flower in padded satin stitch on each repeat, French knots at its heart, a stem in stem stitch and two
    // leaves in fishbone, on a plain-weave linen ground.
    vec2 g = txWeave(uv * 110.0, px * 110.0);
    t.h = 0.3 + 0.22 * g.x;
    t.color = uTxK1 * (0.9 + 0.12 * g.x) * (1.0 + vary * 0.15 * (vnoise(uv * vec2(110.0, 3.0)) - 0.5));
    t.rough = 0.85; t.fibre = g.y > 0.5 ? vec2(0.0, 1.0) : vec2(1.0, 0.0);
    vec2 q = uv * S;
    q.x += 0.5 * mod(floor(q.y), 2.0);
    vec2 c = floor(q);
    float ang = (hash21(c) - 0.5) * 1.0, sz = 0.85 + 0.3 * hash21(c + 3.1) * (0.5 + uTxB.z);
    vec2 f = txRot(ang) * (fract(q) - 0.5) / sz, fc = f - vec2(0.0, 0.1);
    float tw = 0.028, mf = foot / sz, ek = 1.0 - smoothstep(0.02, 0.05, mf);
    float best = 0.0, hh = 0.0; vec3 col = vec3(0.0); vec2 dir = vec2(1.0, 0.0);
    for (int k = 0; k < 5; k++) {
      float a = float(k) * 1.2566 + 0.3 + 0.4 * hash21(c + float(k));
      vec2 u = vec2(cos(a), sin(a)), v = vec2(-u.y, u.x);
      float al = dot(fc, u) - 0.12, ac = dot(fc, v), e = al * al / 0.0081 + ac * ac / 0.0025;
      if (e < 1.0 && 1.0 - e > best) {
        best = 1.0 - e;
        // (satin stitch: floss laid across the petal, side by side along it)
        float s = fract(al / tw) * 2.0 - 1.0;
        hh = 0.62 + 0.28 * sqrt(1.0 - e) + 0.1 * ek * sqrt(max(1.0 - s * s, 0.0));
        col = uTxK3 * (0.86 + 0.16 * ek * sqrt(max(1.0 - s * s, 0.0))) * (1.0 - 0.15 * float(k & 1) * vary);
        dir = v;
      }
    }
    // (the leaves, either side of the stem, in fishbone stitch: slanted floss meeting at a centre vein)
    for (int k = 0; k < 2; k++) {
      float sd = float(k) * 2.0 - 1.0;
      vec2 o = f - vec2(0.03 * sd, -0.26 + 0.05 * sd), u = normalize(vec2(sd, 0.85)), v = vec2(-u.y, u.x);
      float al = dot(o, u) - 0.09, ac = dot(o, v), e = al * al / 0.0072 + ac * ac / 0.0016;
      if (e < 1.0 && 1.0 - e > best) {
        best = 1.0 - e;
        vec2 fd = normalize(u * 0.7 + v * sign(ac) * 0.7);
        float s = fract(dot(o, vec2(-fd.y, fd.x)) / tw) * 2.0 - 1.0;
        hh = 0.6 + 0.22 * sqrt(1.0 - e) + 0.1 * ek * sqrt(max(1.0 - s * s, 0.0)) - 0.12 * (1.0 - smoothstep(0.0, 0.008, abs(ac)));
        col = uTxK5 * (0.85 + 0.18 * ek * sqrt(max(1.0 - s * s, 0.0)));
        dir = fd;
      }
    }
    // (the stem: stem stitch, short slanted stitches overlapping along a gentle curve)
    float sx = f.x - 0.035 * sin(f.y * 7.0), sw = 0.014;
    if (abs(sx) < sw && f.y < 0.02 && f.y > -0.44 && best < 0.2) {
      float s = fract((f.y + sx * 1.5) / 0.035) * 2.0 - 1.0, x = sx / sw;
      best = 1.0; hh = 0.6 + 0.25 * sqrt(1.0 - x * x) * (0.7 + 0.3 * ek * sqrt(max(1.0 - s * s, 0.0)));
      col = uTxK2 * (0.85 + 0.2 * ek * sqrt(max(1.0 - s * s, 0.0))); dir = normalize(vec2(0.5, 1.0));
    }
    // (French knots: tight round knots crowded at the flower's heart)
    float rc = length(fc);
    if (rc < 0.055) {
      vec2 kq = fc * 45.0, kc = floor(kq), kf = fract(kq) - 0.5 - (vec2(hash21(kc + c), hash21(kc + c + 4.0)) - 0.5) * 0.3;
      float kn = sqrt(max(1.0 - 4.0 * dot(kf, kf), 0.0));
      best = 1.0; hh = 0.72 + 0.25 * mix(0.6, kn, ek) * (1.0 - smoothstep(0.045, 0.055, rc));
      col = uTxK4 * (0.75 + 0.3 * mix(0.6, kn, ek)); dir = normalize(kf + 1e-4);
    }
    float on = smoothstep(0.0, 0.05 + mf * 0.3, best) * step(1e-4, best);
    t.h = mix(t.h, hh, on);
    t.color = mix(t.color, col, on);
    t.rough = mix(t.rough, 0.55 - 0.25 * uTxB.y, on);
    t.fibre = normalize(mix(t.fibre, txRot(-ang) * dir, on) + 1e-4);
    t.aniso = on * uTxB.y * 0.8;
    t.h = mix(0.45, t.h, keep);
  }
#endif
#ifdef TX_QUILT
  {
    // Diamonds of wadding between stitched seams, each puffed into a pillow; fine wrinkles across the seams.
    vec2 d = vec2(uv.x + uv.y, uv.y - uv.x) * 0.70710678 * S, fq = fract(d);
    float pil = pow(max(sin(3.1416 * fq.x) * sin(3.1416 * fq.y), 0.0), 0.5);
    vec2 e = min(fq, 1.0 - fq);
    float el = min(e.x, e.y), along = e.x < e.y ? d.y : d.x;
    float sk = 1.0 - smoothstep(0.1, 0.3, foot * 20.0);
    float stitch = (1.0 - smoothstep(0.006, 0.012 + foot, el)) * step(0.4, fract(along * 16.0)) * sk;
    float wr = sin(along * 70.0 + 5.0 * vnoise(d * 8.0)) * exp(-el * 14.0) * (1.0 - 0.5 * pil);
    vec2 g = txWeave(uv * 160.0, px * 160.0);
    t.mac = (pil - 0.6) * 1.6 * uTxA.w;
    t.h = 0.45 + 0.22 * g.x * (1.0 - stitch) + 0.18 * wr * (1.0 - smoothstep(0.3, 0.6, foot * 10.0)) + 0.25 * stitch;
    t.color = uTxK0 * (0.94 + 0.1 * g.x) * (1.0 + vary * 0.2 * (vnoise(uv * 2.0) - 0.5));
    t.color = mix(t.color, uTxK2, stitch);
    t.rough = 0.75; t.fibre = g.y > 0.5 ? vec2(0.0, 1.0) : vec2(1.0, 0.0); t.aniso = 0.4 * uTxB.y;
  }
#endif
#ifdef TX_TERRY
  {
    // Uncut loops: in each cell two rings of yarn standing up, each tilted its own way; the highest one is seen.
    vec2 q = uv * S;
    float best = 0.0, id = 0.0;
    for (int l = 0; l < 2; l++) {
      vec2 ql = q + float(l) * vec2(0.5, 0.37), b = floor(ql - 0.5);
      for (int i = 0; i < 4; i++) {
        vec2 c = b + vec2(float(i & 1), float(i >> 1)) + float(l) * 17.0;
        float h1 = hash21(c), h2 = hash21(c + 3.3);
        vec2 o = txRot(h1 * 3.1416) * (ql - (b + vec2(float(i & 1), float(i >> 1)) + 0.5 + (vec2(h1, h2) - 0.5) * 0.45));
        float rr = length(o * vec2(1.0, 1.6)), w = 0.11;
        float ring = exp(-pow((rr - 0.28) / w, 2.0)) * (0.75 + 0.25 * hash21(c + 8.1));
        float yarn = ring * (0.85 + 0.15 * cos(atan(o.y, o.x) * 2.0 + h2 * 6.0));
        if (yarn > best) { best = yarn; id = h2; }
      }
    }
    t.h = mix(0.55, 0.05 + 0.95 * best, keep);
    t.color = uTxK0 * mix(0.82, (0.55 + 0.5 * best) * (1.0 + vary * 0.35 * (id - 0.5)), keep);
    t.rough = 0.97; t.pile = uTxA.y * 0.3;
  }
#endif
  return t;
}
// How much of the cloth there is at uv (only the net has holes), for the dithered cut and the shadow pass's.
float txCover(vec2 uv, float px) {
#ifdef TX_NET
  return txAt(uv, px).cover;
#else
  return 1.0;
#endif
}
float txDither(vec2 px) { return fract(52.9829189 * fract(dot(px, vec2(0.06711056, 0.00583715)))); }
// (which face is drawn: the back face sees the large relief inverted)
float txSide = 1.0;
vec2 textileHeight(vec3 p, float px) {
  Tx t = txAt(p.xy, px);
  return vec2(0.5 + 0.5 * txSide * t.mac, t.h);
}
`;
