// Fired clay and glaze, worked out in object space as the stones are (NOISE3, the depth layer's DEPTH_PARS and SOLID
// first), their relief drawn by the shared depth layer (depth.ts). Uniforms, packed by ceramic/params.ts:
//   uCeA (scale, firing, grog, grog per unit)       uCeB (grit, efflorescence, drag, smoke)
//   uCeC (coat, opacity, pooling, thin edges)       uCeD (runs, pinholes, crackle, crackle cells per unit)
//   uCeE (lustre, bare, throwing, glaze roughness)
//   colours uCeC0 glaze, uCeC1 clay body, uCeC2 flashing, uCeC3 grog, uCeC4 crackle stain, uCeC5 lustre.
// The clay: tone wandering with the kiln's flame (flashing), sand and iron specks, grog (crushed fired clay mixed in,
// angular: Worley cells with straight walls, as in glsl/earth.ts) standing proud or plucked out, salts blooming white
// (efflorescence), the drag marks a cutting wire leaves when it catches a grain and tears a groove behind it, and
// smoke, carbon driven into the open body (raku's post-firing reduction).
// The glaze: a glass coat whose colour is Beer-Lambert absorption over the body, its depth the glaze's thickness:
// thick where it pooled in hollows and the throwing grooves, thin on edges and ridges, where it ran off in the kiln
// (Hamer & Hamer, "The Potter's Dictionary of Materials and Techniques", 2004: "breaking" over edges, pooling, crawling,
// pinholing). An opacity term mixes in the glaze's own colour for opaque and milky glazes (celadon). Crackle is the
// glaze crazed on cooling (it shrinks more than the body): a cell network at two scales, the cracks taking stain.
// Raku's lustre is a thin metallic film whose colour is interference, the optical path 2nd cos(theta) through it
// (Born & Wolf, "Principles of Optics", ch. 7), as a cosine palette of the path, which varies with the film's thickness
// and the angle seen. Written for this project from the sources cited; no third-party shader code.

/** Ce ceAt(p, px): the relief and masks shared by the colour and the height; clayHeight and glazeHeight. */
export const CERAMIC_HEIGHT = /* glsl */ `
struct Ce { float mac; float mic; float body; float grog; float gid; float drag; float crack; float crack2; float pin; float bare; float bead; float runs; };
// (8-cell Worley with the distance to the true wall between the nearest two cells, and their ids)
vec4 ceCell(vec3 q) {
  q = mat3(0.6486, 0.6821, -0.3376, -0.5740, 0.7297, 0.3715, 0.4998, -0.0472, 0.8649) * q;
  vec3 b = floor(q - 0.5), f = q - b, n1 = vec3(9.0), n2 = vec3(9.0);
  float d1 = 9.0, d2 = 9.0, id = 0.0, id2 = 0.0;
  for (int k = 0; k < 8; k++) {
    vec3 c = vec3(float(k & 1), float((k >> 1) & 1), float(k >> 2)), g = b + c;
    // (one hash per cell, spread into the jitter and the id: a quarter of the hashing)
    float h0 = hash31(g);
    vec3 o = c + 0.25 + 0.5 * fract(h0 * vec3(1.0, 17.13, 41.71)) - f;
    float d = dot(o, o), h = fract(h0 * 93.71);
    if (d < d1) { d2 = d1; id2 = id; n2 = n1; d1 = d; id = h; n1 = o; } else if (d < d2) { d2 = d; id2 = h; n2 = o; }
  }
  vec3 w = n2 - n1;
  return vec4(sqrt(d1), dot(0.5 * (n1 + n2), w) / max(length(w), 1e-5), id, id2);
}
vec3 ceWarp(vec3 q) { float a = vnoise3(q) - 0.5, b = vnoise3(q + 7.1) - 0.5; return vec3(a, b, a - b); }
// (three octaves, for slow drifts that cannot alias)
float ceF(vec3 q) { return 0.57 * vnoise3(q) + 0.29 * vnoise3(q * 2.03 + 5.3) + 0.14 * vnoise3(q * 4.1 + 11.7); }
float ceKeep(float fw) { return 1.0 - smoothstep(0.3, 0.9, fw); }
// (a crack network: walls of a warped cell field, some cracked, of width w in cells; fw the footprint in cells)
float ceCrack(vec3 q, float share, float w, float fw) {
  vec4 c = ceCell(q + 0.6 * ceWarp(q * 0.6));
  float on = step(fract((c.z + c.w) * 53.1 + c.z * c.w * 17.0), share);
  return on * (1.0 - smoothstep(0.0, w + fw, c.y)) * w / (w + fw);
}
Ce ceramic(vec3 p, float px) {
  Ce e = Ce(0.5, 0.5, 0.5, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
  vec3 q = p * uCeA.x; float qpx = px * uCeA.x;
  // the body: the large lumps of a pressed or thrown form, sand grit
  e.mac = 0.5 + 0.55 * (dpLumps(p, px) - 0.5);
  e.mic = 0.5 + 0.5 * uCeB.x * (dpGrit(q * 14.0 + 3.0, qpx * 14.0) - 0.5);
#ifdef CE_THROW
  {
    // throwing: the potter's fingers leave low spiral ridges round the wheel's axis (y)
    float k = 34.0 * uCeA.x, fw = px * k;
    float ph = p.y * k + 2.5 * ceF(p * 1.5) + atan(p.z, p.x);
    float r = sin(ph) * (0.35 + 0.65 * vnoise3(vec3(p.y * k * 0.12, p.x, p.z))) + 0.35 * sin(ph * 2.3 + 1.0) * ceKeep(fw * 1.2);
    e.mic += uCeE.z * 0.45 * r * ceKeep(fw * 0.5);
  }
#endif
#ifdef CE_GROG
  {
    float k = uCeA.w, fw = px * k;
    vec4 c = ceCell(p * k + 0.25 * ceWarp(p * k * 0.4));
    float gap = 0.08 + 0.25 * fract(c.z * 17.3);
    float g = step(c.z, 0.55 * uCeA.z) * smoothstep(gap - fw, gap + fw, c.y) * ceKeep(fw);
    e.grog = g; e.gid = c.z;
    // (most grains stand a little proud; some were plucked out, leaving a pit)
    e.mic += g * (fract(c.z * 7.9) < 0.15 ? -0.7 : 0.45);
  }
#endif
#ifdef CE_DRAG
  {
    // wire-cut: fine striations along x, and grooves torn behind a caught grain, deepest at the grain, running out
    float k = uCeA.w * 0.5, fw = px * k;
    vec3 sq = vec3(p.x * k * 0.1, p.y * k, p.z * k);
    float stri = vnoise3(vec3(p.x * k * 0.04, p.y * k * 3.0, p.z * k * 3.0));
    vec4 c = ceCell(sq);
    float tear = step(c.z, 0.35) * (1.0 - smoothstep(0.08, 0.22 + fw, c.x)) * ceKeep(fw);
    e.drag = tear;
    e.mic += uCeB.z * ((stri - 0.5) * 0.22 * ceKeep(fw * 3.0) - 0.9 * tear);
  }
#endif
  e.body = e.mic;
#ifdef CE_GLAZE
  {
    // bare patches where the glaze crawled back or was never dipped (raku), a thick rolled bead along their edge
    float bn = ceF(p * 1.6 + 17.0);
    float cut = 0.72 - 0.45 * uCeE.y;
    e.bare = uCeE.y > 0.0 ? smoothstep(cut + 0.01, cut + 0.03, bn + 0.15 * (vnoise3(p * 9.0) - 0.5)) : 0.0;
    e.bead = uCeE.y > 0.0 ? exp(-abs(bn + 0.15 * (vnoise3(p * 9.0) - 0.5) - cut - 0.005) * 90.0) : 0.0;
    float cover = (1.0 - e.bare) * smoothstep(0.0, 0.3, uCeC.x);
    // (the coat levels the body: the glassy surface follows its large forms, not its grit)
    e.mac = 0.5 + (e.mac - 0.5) * (1.0 - 0.5 * cover);
    e.mic = 0.5 + (e.mic - 0.5) * (1.0 - 0.85 * cover);
    // runs: the glaze sagging in the kiln into soft drips down the form
    float rn = vnoise3(vec3(p.x * 7.0, p.y * 1.2, p.z * 7.0) + 4.0);
    e.runs = uCeD.x * smoothstep(0.5, 0.85, rn) * cover;
    e.mic += cover * (0.12 * (vnoise3(p * 46.0) - 0.5) * ceKeep(px * 46.0) + 0.7 * e.runs) + 0.5 * e.bead;
#ifdef CE_CRACKLE
    float k = uCeD.w, fw = px * k;
    e.crack = ceCrack(p * k, 0.95, 0.035, fw) * cover * ceKeep(fw * 0.3);
    e.crack2 = ceCrack(p * k * 2.8 + 5.0, 0.7, 0.03, fw * 2.8) * cover * ceKeep(fw * 0.9);
    e.mic -= uCeD.z * (0.35 * e.crack + 0.15 * e.crack2);
#endif
#ifdef CE_PIN
    {
      // pinholes: bubbles burst through the coat as it fired, small craters with the body showing at the bottom
      float kp = 70.0, fwp = px * kp;
      vec4 c = ceCell(p * kp + 0.4 * ceWarp(p * kp * 0.3));
      float r = 0.08 + 0.12 * fract(c.z * 5.7);
      e.pin = step(c.z, 0.12 * uCeD.y) * smoothstep(r + fwp * 0.5, r * 0.4, c.x) * ceKeep(fwp) * cover;
      e.mic -= 1.1 * e.pin;
    }
#endif
  }
#endif
  return e;
}
// (kept by the point alone: the cavity's blurrier second look gets the same answer, which halves the cost)
vec3 ceKey = vec3(1e9); Ce ceVal;
Ce ceAt(vec3 p, float px) {
  if (p == ceKey) return ceVal;
  ceKey = p;
  // (at the pixel's own footprint when the cavity asks first: depth.ts's dpPxKeep)
  return ceVal = ceramic(p, dpPxKeep > 0.0 ? dpPxKeep : px);
}
vec2 clayHeight(vec3 p, float px) { Ce e = ceAt(p, px); return vec2(e.mac, e.mic); }
vec2 glazeHeight(vec3 p, float px) { Ce e = ceAt(p, px); return vec2(e.mac, e.mic); }
`;

/** Solid ceramicColour(p, px, crevice, edge, nv): the clay body, and the glaze over it when CE_GLAZE. */
export const CERAMIC_COLOUR = /* glsl */ `
vec3 ceBody(vec3 p, float px, float crevice, Ce e, inout float rough) {
  vec3 q = p * uCeA.x; float qpx = px * uCeA.x;
  vec3 c = uCeC1 * (0.92 + 0.16 * ceF(q * 0.8 + 4.1));
  // flashing: the flame's path through the kiln, darker and warmer in drifts, paler elsewhere
  float fl = ceF(q * 0.45 + 9.0);
  c = mix(c, uCeC2 * (0.85 + 0.3 * ceF(q * 2.0)), uCeA.y * smoothstep(0.42, 0.78, fl));
  c *= 1.0 + uCeA.y * 0.18 * smoothstep(0.45, 0.2, fl);
  // sand and iron: fine pale and dark specks
  float k = 90.0 * uCeA.x, keep = ceKeep(px * k), n = vnoise3(p * k);
  c *= 1.0 + uCeB.x * keep * (0.12 * smoothstep(0.74, 0.88, n) - 0.2 * smoothstep(0.18, 0.06, n));
  float iron = smoothstep(0.86, 0.93, vnoise3(p * k * 0.45 + 31.0)) * ceKeep(px * k * 0.45);
  c *= 1.0 - 0.35 * iron * uCeB.x;
  c = mix(c, uCeC3 * (0.8 + 0.4 * fract(e.gid * 7.7)), 0.45 * e.grog);
  c *= 1.0 - 0.25 * e.drag * uCeB.z;
  if (uCeB.y > 0.0) {
    // efflorescence: salts drawn out as the clay dried, a white bloom low down, in hollows, powdery
    float m = smoothstep(0.6, 0.85, ceF(p * 3.1 + 2.0) - 0.15 * p.y + 0.25 * crevice) * uCeB.y;
    m *= smoothstep(0.25, 0.8, mix(0.5, vnoise3(p * 55.0), ceKeep(px * 55.0)) * 0.6 + 0.4 * vnoise3(p * 11.0));
    c = mix(c, vec3(0.9, 0.89, 0.85), m);
    rough = mix(rough, 1.0, m);
  }
  if (uCeB.w > 0.0) {
    // smoke: carbon soaked into the open clay, near black in clouds, deepest in the hollows
    float m = uCeB.w * smoothstep(0.25, 0.65, ceF(p * 1.8 + 23.0) + 0.3 * crevice);
    c = mix(c, vec3(0.035, 0.032, 0.03) * (0.7 + 0.6 * vnoise3(p * 20.0)), m);
  }
  return c;
}
Solid ceramicColour(vec3 p, float px, float crevice, float edge, float nv) {
  Ce e = ceAt(p, px);
  Solid s = solidInit(uCeC1, uCeE.w);
  float br = uCeE.w;
#ifdef CE_GLAZE
  br = 0.88;
#endif
  vec3 body = ceBody(p, px, crevice, e, br);
  s.color = body; s.rough = br;
#ifdef CE_GLAZE
  {
    // thickness: pooled in hollows and the throwing grooves, broken thin over edges and ridges
    float hollow = dpSat(0.6 * crevice + (0.5 - e.body) * 1.3 * uCeE.z);
    float thin = dpSat(max(dpEdge, edge * 1.4));
    float t = uCeC.x * max(1.0 + uCeC.z * 1.7 * hollow - uCeC.w * 1.2 * thin, 0.04) + 0.8 * e.runs;
    vec3 clear = body * pow(max(uCeC0, vec3(0.01)), vec3(t));
    float op = 1.0 - exp(-3.0 * uCeC.y * t);
    vec3 g = mix(clear, uCeC0 * (0.94 + 0.12 * vnoise3(p * 5.0)), op);
#ifdef CE_CRACKLE
    {
      vec3 stain = uCeC4, fine = mix(uCeC4, uCeC0, 0.5) * vec3(1.15, 1.0, 0.75);
      g = mix(g, stain * (0.8 + 0.4 * vnoise3(p * 13.0)), min(uCeD.z * 1.7 * e.crack, 1.0));
      g = mix(g, fine, min(uCeD.z * 1.4 * e.crack2, 0.9));
    }
#endif
    g = mix(g, body * 0.75, e.pin);
    float rough = uCeE.w * (1.0 + 0.5 * (vnoise3(p * 3.0) - 0.5)) + 0.25 * e.pin;
    float metal = 0.0;
    if (uCeE.x > 0.0) {
      // lustre: patches of a thin metallic film, its colour the interference of the film's path at this angle
      float m = uCeE.x * smoothstep(0.45, 0.5, ceF(p * 1.6 + 41.0)) * (0.6 + 0.4 * smoothstep(0.3, 0.6, ceF(p * 6.0 + 3.0)));
      float path = 1.2 * ceF(p * 4.0 + 5.0) + 0.9 * nv;
      vec3 film = 0.5 + 0.5 * cos(6.2832 * (path + vec3(0.0, 0.33, 0.67)));
      g = mix(g, uCeC5 * mix(vec3(1.0), 0.4 + 1.2 * film, 0.55), m);
      metal = 0.95 * m; rough = mix(rough, 0.07, m);
    }
    float cover = 1.0 - e.bare;
    s.color = mix(body, g, cover);
    s.color = mix(s.color, s.color * 0.85, e.bead);
    s.rough = mix(br, rough, cover);
    s.metal = metal * cover;
  }
#endif
  return s;
}
`;
