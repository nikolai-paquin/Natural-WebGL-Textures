// Metal's newer parts, compiled in by defines only for the presets that use them (MT_X and one define per part), so
// the older metals compile as they always have. They read the solid uniforms and four of their own, packed by
// solid/params.ts:
//   uMtE (film, film thickness nm, its variation nm, how much thicker in recesses)
//   uMtF (grain, grains per unit, damascus, layers per unit)
//   uMtG (leaf, leaves per unit, wrinkles, wear-through)      uMtH (worn-through is metal 0..1, smudges, -, -)
//   uMtK0 the colour worn through to (gold leaf's bole, anodised aluminium's bare metal).
// Film: a thin transparent oxide or sulphide on the metal (a steel's temper colours, blueing, a silver's tarnish),
// coloured by interference: Airy's reflectance of a film between air and metal, R = |r1 + r2 e^(i delta)|^2 /
// |1 + r1 r2 e^(i delta)|^2 with delta = 4 pi n d cos(theta_t) / lambda (Born & Wolf, "Principles of Optics", 1.6.4,
// 7.6), at three wavelengths; r1 is air to film, r2 film to metal taken from the bare metal's own reflectance (so a
// film of no thickness gives back the bare metal). Real amplitudes only: the metal's phase is folded into r2's sign.
// Steel's sequence, straw, brown, purple, blue, grey, comes out of it as the film grows (as tempering charts show).
// Grain: a sand-cast or bead-blasted skin, rounded grains and pits at two scales. Damascus: pattern-welded steel, layers
// of two steels folded and forged, then etched: the carbon steel goes dark and matte and sinks a little, the nickel
// steel stays bright (Verhoeven, "Steel Metallurgy for the Non-Metallurgist", 2007, ch. 18): the layers are a warped
// stack of planes, bent by forging (fbm) and by a ladder of grooves ground in before the last forging. Leaf: squares of
// beaten leaf laid in rows, each overlapping the last (a raised seam with a fine edge), wrinkled where it was pressed
// down, broken here and there over the bole beneath (Cennino Cennini, "Il Libro dell'Arte", ch. 131-140, on water
// gilding). Wear-through: where edges and high points are rubbed (the depth layer's dpRub) the finish wears to what is
// under it, uMtK0. Smudges: fingerprints and wiped smears of skin oil (glsl/smudge.ts), a haze on the polish.
// Written for this project from the sources cited; no third-party shader code.

/** MtEx mtExAt(p, px): the newer parts' relief and masks, shared by the height and the colour. */
export const FORGE_HEIGHT = /* glsl */ `
struct MtEx { float mac; float mic; float layer; float brk; float seam; };
// (the last evaluation kept, by the point and the footprint: the colour asks for it at the point the relief just did)
vec4 mtExKey = vec4(1e9);
MtEx mtExLast;
MtEx mtExEval(vec3 p, float px);
MtEx mtExAt(vec3 p, float px) {
  if (vec4(p, px) == mtExKey) return mtExLast;
  mtExKey = vec4(p, px);
  return mtExLast = mtExEval(p, px);
}
MtEx mtExEval(vec3 p, float px) {
  MtEx e; e.mac = 0.0; e.mic = 0.0; e.layer = 0.0; e.brk = 0.0; e.seam = 0.0;
#ifdef MT_GRAIN
  {
    // (grains: a sand mould's or a blast's, rounded, with a coarser lumpiness for a casting)
    float k = uMtF.y, keep = 1.0 - smoothstep(0.25, 0.7, px * k);
    float g = vnoise3(p * k), g2 = vnoise3(p * k * 2.3 + 5.0);
    e.mic += uMtF.x * keep * (0.55 * (g - 0.5) + 0.3 * (g2 - 0.5) - 0.35 * smoothstep(0.72, 0.85, g2));
    // (the large lumps kept broad, a few to a unit: the baked map carries them, and it is coarse)
    e.mac += uMtF.x * 0.5 * (vnoise3(p * 2.5 + 3.0) - 0.5);
  }
#endif
#ifdef MT_DAMASCUS
  {
    float k = uMtF.w;
    // (the stack, bent by forging, with a ladder of ground grooves across it)
    float u = dot(p, vec3(0.12, 1.0, 0.08)) * k + 3.2 * (fbm3f(p * 1.1 + 2.0, px * 1.1) - 0.5) * k * 0.25
      + 1.0 * sin(6.2832 * p.x * 1.3 + 2.0 * vnoise3(p * 2.0)) + 0.5 * sin(6.2832 * (p.x + p.y) * 0.45) + 1.2 * (vnoise3(p * 5.0) - 0.5);
    float fw = px * k * 1.5, f = fract(u);
    e.layer = mix(smoothstep(0.42 - fw, 0.5 + fw, f) * (1.0 - smoothstep(0.88 - fw, 0.96 + fw, f)), 0.45, smoothstep(0.3, 0.8, fw));
    e.mic -= uMtF.z * 0.6 * (1.0 - e.layer);
  }
#endif
#ifdef MT_LEAF
  {
    // (rows of squares, each row shifted, each leaf a little askew; the later leaf's edge lies over the last)
    float k = uMtG.y, fw = px * k;
    float row = floor(p.y * k + 0.5 * p.z * k), sh = hash31(vec3(row, 4.0, 2.0));
    vec2 q = vec2(p.x * k + sh * 0.6 + 0.3 * p.z * k, p.y * k + 0.5 * p.z * k);
    float col = floor(q.x), sk = (hash31(vec3(row, col, 7.0)) - 0.5) * 0.08;
    vec2 f = fract(q + vec2(sk * (q.y - row), -sk * (q.x - col)));
    float ov = 0.07 + 0.03 * hash31(vec3(row, col, 3.0));
    float lap = max(1.0 - smoothstep(ov - fw, ov + fw, f.x), 1.0 - smoothstep(ov - fw, ov + fw, f.y));
    float edge = max(dpLine(f.x - ov, 0.012, fw), dpLine(f.y - ov, 0.012, fw));
    e.seam = edge;
    // (the seams, creases and tears are finer than the baked map: they shade, and stay out of the march)
    if (!dpMarch) e.mic += uMtG.x * (0.05 * lap + 0.05 * edge);
    // (wrinkles: thin creases where the leaf folded as it was laid)
    float wk = k * 9.0, wkeep = 1.0 - smoothstep(0.25, 0.7, px * wk);
    float cr = 1.0 - abs(2.0 * vnoise3(p * vec3(wk, wk * 0.35, wk) + sh * 9.0) - 1.0);
    if (!dpMarch) e.mic += uMtG.z * wkeep * 0.6 * (smoothstep(0.86, 0.97, cr) - 0.1);
    // (breaks: small tears, most along the seams and the creases, the bole beneath showing)
    float b = vnoise3(p * k * 3.0 + 1.3) * (0.7 + 0.3 * sh) + 0.12 * edge + 0.15 * cr * uMtG.z;
    e.brk = smoothstep(0.83, 0.88, b) * uMtG.x;
    if (!dpMarch) e.mic -= 0.25 * e.brk;
  }
#endif
  return e;
}
`;

/** void metalEx(inout Solid s, p, px, crevice, nv): the newer parts laid over metal()'s colour, nv the angle seen. */
export const FORGE_COLOUR = /* glsl */ `
// (a film of index 2.3 between air and a metal of reflectance f0, thickness d nm, seen at cosine ci)
vec3 mtFilm(vec3 f0, float d, float ci) {
  float n = 2.3, r1 = (1.0 - n) / (1.0 + n), ct = sqrt(1.0 - (1.0 - ci * ci) / (n * n));
  vec3 ra = -sqrt(clamp(f0, 0.0, 0.98));
  vec3 r2 = (ra - r1) / (1.0 - r1 * ra);
  vec3 c = cos(12.566 * n * d * ct / vec3(630.0, 532.0, 465.0));
  vec3 rr = r1 * r2;
  return (r1 * r1 + r2 * r2 + 2.0 * rr * c) / (1.0 + rr * rr + 2.0 * rr * c);
}
void metalEx(inout Solid s, vec3 p, float px, float crevice, float nv) {
  MtEx e = mtExAt(p, px);
#ifdef MT_GRAIN
  s.rough = mix(s.rough, max(s.rough, 0.45), 0.6 * uMtF.x);
  s.color *= 1.0 - 0.15 * uMtF.x * crevice;
  s.aniso *= 1.0 - uMtF.x;
#endif
#ifdef MT_DAMASCUS
  // (etched: the dark steel a deep grey, matte; the bright steel polished)
  float dk = uMtF.z * (1.0 - e.layer);
  s.color *= 1.0 - 0.8 * dk;
  s.rough = mix(s.rough, max(s.rough, 0.42), dk);
#endif
#ifdef MT_LEAF
  // (each leaf a slightly different tone and gloss; the seams' fine edge catches a little dirt)
  float lk = uMtG.y, lrow = floor(p.y * lk + 0.5 * p.z * lk);
  float lt = hash31(vec3(lrow, floor(p.x * lk + hash31(vec3(lrow, 4.0, 2.0)) * 0.6 + 0.3 * p.z * lk), 5.0));
  s.color *= 0.95 + 0.1 * lt - 0.06 * e.seam * uMtG.x;
  s.rough *= 0.85 + 0.3 * lt;
#endif
#ifdef MT_FILM
  {
    // (thicker where it has been left alone: in the hollows; rubbed thin on edges and high points)
    float d = uMtE.y + uMtE.z * 2.0 * (fbm3f(p * 1.5 + 11.0, px * 1.5) - 0.5) + uMtE.w * 160.0 * crevice;
    d = max(d, 0.0) * (1.0 - 0.9 * dpRub);
    vec3 film = mtFilm(s.color, d, nv) * exp(-d / 700.0);
    s.color = mix(s.color, film, uMtE.x);
  }
#endif
#ifdef MT_SMUDGE
  {
    // (the oil's droplets scatter: the reflection blurs and dims a little; rubbed edges are handled clean)
    float sm = uMtH.y * smudgeAt(p, px, 1.0) * (1.0 - 0.6 * dpRub);
    s.rough = mix(s.rough, max(s.rough, 0.3), sm);
    s.color *= 1.0 - 0.08 * sm;
    s.aniso *= 1.0 - 0.7 * sm;
  }
#endif
#ifdef MT_THROUGH
  {
    // (worn through to what is under the finish where rubbed, and in the leaf's breaks)
    float t = saturate(smoothstep(0.35, 0.8, dpRub * uMtG.w * 1.6 + 0.25 * vnoise3(p * 14.0) * uMtG.w) + e.brk);
    s.color = mix(s.color, uMtK0 * (0.8 + 0.4 * vnoise3(p * 40.0)), t);
    s.metal = mix(s.metal, uMtH.x, t);
    s.rough = mix(s.rough, mix(0.6, 0.3, uMtH.x), t);
    s.aniso *= 1.0 - t;
  }
#endif
}
`;
