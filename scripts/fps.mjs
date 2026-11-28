#!/usr/bin/env node
// Frame rates on this machine's real graphics card (the gate uses a software renderer and says nothing about speed).
//   node scripts/fps.mjs [id ...] [--zoom n] [--low] [--check] [--min n] [--out file] [--port n] [--wait s] [--shape s]
//   (npm run fps -- …; needs `npm run dev` running, on port 5183 unless --port says otherwise)
// Opens the live studio in headless Chromium on the GPU at 1440×900, 2× pixels, lets each material turn on the
// stage in the high quality tier (or the low with --low; never 'auto', which would drop the pixel ratio of a slow
// material and hide how slow it is), and counts the frames drawn, uncapped, over three seconds once the frame
// rate has settled (so shader compiling and baking are left out; close other programs that use the GPU). --check exits
// 1 when any material is under --min (default 240 at zoom 1, 120 at higher zoom). The threshold is relative to the
// hardware: 240 is for an Apple M4 Max; on a slower GPU pass a lower --min. --shape shows each on that shape (as the
// studio's ?shape); --shape flat (the background, which draws only when the light moves) has the pointer swept round
// the stage while it counts, so every frame is drawn.
import { chromium } from 'playwright';
import { readdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), flag = (n) => { const i = args.indexOf(`--${n}`); return i < 0 ? null : args[i + 1] ?? true; };
const zoom = Number(flag('zoom')) || 1, low = args.includes('--low'), check = args.includes('--check');
const min = Number(flag('min')) || (zoom > 1 ? 120 : 240), out = flag('out'), port = Number(flag('port')) || 5183;
// (--wait s: wait at least that long before counting, for a shader that compiles slowly; default 3)
const wait = (Number(flag('wait')) || 3) * 1000;
const shape = flag('shape'), sweep = shape === 'flat';
let ids = args.filter((a, i) => !a.startsWith('--') && !['--zoom', '--min', '--out', '--port', '--wait', '--shape'].includes(args[i - 1]));
if (!ids.length) ids = readdirSync('materials').flatMap((f) => readdirSync(`materials/${f}`, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name));
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit=false'] });
const errors = [];
let page;
// (with sweep, a pointer move round the stage's middle each frame, so a stage that draws only when the light moves draws every frame)
const count = (ms) => page.evaluate(([ms, sweep]) => new Promise((res) => {
  const r = document.querySelector('#stage canvas')?.getBoundingClientRect();
  let n = 0; const t0 = performance.now();
  const tick = () => {
    n++;
    if (sweep && r) { const a = n * 0.05; window.dispatchEvent(new PointerEvent('pointermove', { clientX: r.left + r.width * (0.5 + 0.35 * Math.cos(a)), clientY: r.top + r.height * (0.5 + 0.35 * Math.sin(a)) })); }
    performance.now() - t0 < ms ? requestAnimationFrame(tick) : res(n / ((performance.now() - t0) / 1000));
  };
  requestAnimationFrame(tick);
}), [ms, sweep]);
// (waits at least --wait seconds and until the frame rate holds steady, nine more at most after the last stall: the first
// frames include compiling the shaders and baking the relief and say nothing about the frame rate a visitor sees once
// it is drawing. A compile blocks the page outright: dragon-hide's second program stalls it for eight and a half
// seconds on a quiet machine, and the frames queued behind a stall then run at thousands per second for a moment.
// The nine seconds used to count from the start, so under load settle gave up in the middle of that stall and the count
// that followed took in the catch-up burst: V8-01's whole-library run read dragon-hide 228 fps that way, where it draws
// at about 68. Now a half-second with a stall in it starts the nine seconds again (two minutes at most in all).)
const settle = () => page.evaluate((wait) => new Promise((res) => {
  let n = 0, t = performance.now(), prev = 0, worst = 0;
  const t0 = t;
  let deadline = t0 + wait + 9000;
  const tick = () => {
    const now = performance.now();
    worst = Math.max(worst, now - (tick.last ?? now)); tick.last = now; n++;
    if (now - t >= 500) {
      const f = n / ((now - t) / 1000);
      if (worst >= 250) deadline = Math.min(now + 9000, t0 + 120000);
      if ((now - t0 > wait && prev && Math.abs(f - prev) < 0.2 * prev && worst < 250) || now > deadline) return res();
      // (a half-second with a stall in it is not a steady one to compare the next with)
      prev = worst < 250 ? f : 0; n = 0; t = now; worst = 0;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}), wait);
const rows = [];
for (const id of ids) {
  // (a fresh page for each, so one slow material cannot hold up the next one's loading)
  page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => errors.push(`${id}: ${e}`));
  await page.goto(`http://localhost:${port}/?m=${id}&zoom=${zoom}&quality=${low ? 'low' : 'high'}${shape ? `&shape=${shape}` : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
  await settle();
  // (counted over three seconds: the specimen turns, and what a frame costs changes with the side it shows. Counted
  // again until two counts in a row agree within a tenth, four at most, and the last one kept: a heavy shader
  // (dragon-hide) blocks the page for eight seconds or more while it compiles and is followed by a burst of frames at
  // 1000+ fps that do not draw it; under load that burst can outlast settle's two steady half-seconds. V8-01's
  // whole-library run read dragon-hide at 228 fps that way, where its true rate is about 68.)
  let fps = await count(3000), note = '';
  for (let k = 1, last = 0; ; k++) {
    if (last && Math.abs(fps - last) < 0.1 * Math.min(fps, last)) break;
    if (k === 4) { note = '  (unsteady: counts disagree)'; break; }
    last = fps; fps = await count(3000);
  }
  rows.push([id, Math.round(fps), note]);
  if (ids.length > 8) process.stderr.write(`${id} ${Math.round(fps)}${note}\n`);
  if (id !== ids.at(-1)) await page.close();
}
const gpu = await page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown'; });
await browser.close();
const lines = [`GPU: ${gpu} · zoom ${zoom}${low ? ' · low tier' : ' · high tier'}${shape ? ` · shape ${shape}` : ''} · 1440×900 @2×`];
for (const [id, fps, note] of rows.sort((a, b) => a[1] - b[1])) lines.push(`${String(fps).padStart(4)} fps  ${id}${fps < min ? '  (under ' + min + ')' : ''}${note}`);
for (const e of errors) lines.push(`page error: ${e}`);
console.log(lines.join('\n'));
if (out) writeFileSync(out, lines.join('\n') + '\n');
const slow = rows.filter(([, f]) => f < min);
if (check) {
  console.log(slow.length ? `FPS CHECK FAILED: ${slow.length} under ${min} fps (threshold for this GPU: --min n)` : `FPS CHECK PASSED: every material at ${min} fps or more`);
  process.exit(slow.length || errors.length ? 1 : 0);
}
