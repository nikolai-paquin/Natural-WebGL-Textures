# Natural Textures

An open-source WebGL engine and studio for natural materials (fabric, stone, wood, metal, glass, wax, liquids, organics). The full plan is `PLAN.md`; read it only when a task needs the wider picture.

## Layout

- `packages/core` — the runtime library (`@natural-textures/core`). three.js is a peer dependency, never bundled. The base entry (`src/index.ts`: stage, presets and validator, plain `createMaterial`, picture mode, the structure registry in `src/registry.ts`, code two or more families share) and one entry per family in `src/<family>/index.ts` (`fabric`, `solid`, `lucent`, `organic`, `liquid`, `fur`), each registering its structure types on import; `all` imports every family (the studio uses it). Code only one family uses goes in its folder. Shader chunks live in `src/glsl/` and are exported on their own from `@natural-textures/core/glsl`.
- `packages/bake` — the Node CLI that turns a picture into maps (`texture-bake`). Arithmetic in `src/maps.mjs` (pure), file handling in `src/index.mjs`.
- `apps/studio` — the museum showcase and test bench. Reads `core` from source.
- `materials/<family>/<id>/preset.json` — one folder per material. Format: `docs/PRESET.md`.
- `scripts/gate.mjs` — the gate. `loop/` — the agent loop's files.

## Commands

- `npm run dev` — the studio at http://localhost:5183
- `npm run gate` — every check. A change is done only when this prints `GATE PASSED`.
- `npm run material -- <command>` — edit, validate and photograph materials through the schema (`show`, `set`, `shot`…); see `docs/AGENTS.md`.
- `npm run gate -- --update` — accept the present screenshots as baselines. Only when the look was meant to change, and say so in the commit message.
- `npm run fps -- --check` — frame rates on this machine's real GPU (needs `npm run dev`); exits 1 if any material is under 240 fps (`--min n` for slower hardware, `--zoom 3` checks 120). Run it after any shader change: the gate's software renderer says nothing about speed.

## Rules

- **No copied shader code.** Never paste from Shadertoy or any source without a licence that allows MIT reuse. Implement from papers and cite them in a comment above the code.
- **Every asset has provenance.** Any picture or map under `materials/` needs an entry in `PROVENANCE.json` (`source`, `licence`: CC0 or original work). No third-party IP, no art from the portfolio.
- **Speed:** every material at least 240 fps by `npm run fps` at zoom 1 on the high tier (120 at `--zoom 3`) on the reference M4 Max. The reliefs, cotton-gauze, dragon-hide and the few just under the line were also accepted as they are on 2026-11-22: for those, `loop/shots/fps-after2.txt` is the floor. Cloth is the exception: the owner accepted its rates (95–198) on 2026-11-22 to keep the fibre halo, so do not thin the halo for speed and do not let cloth get slower than `loop/shots/fps-after2.txt`. Relief is baked into a map (`src/depth/bake.ts`), never evaluated in a loop per pixel; anything in a per-pixel loop has a cap.
- **Budgets** (the gate enforces them, gzipped, without three.js, measured from the built `dist` by following each entry's imports): the core base entry alone 16 KB; the base plus any one family entry (with every shared chunk it pulls in, each counted once) 40 KB; 400 KB per material folder.
- **Library guarantees:** honour reduced motion (`motionOff()`), pause off screen, cap pixel ratio at 2, return null instead of throwing when WebGL is missing, make no network calls.
- **No new dependencies** in `packages/core`. Elsewhere, ask in `loop/REVIEW.md` first.
- **Comments** say what a thing is and why, in plain English, as in the existing files. Tests go beside each package in `test/`.
- **Never** push, publish to npm, or change `PLAN.md`, `loop/ROUTER.md` or `scripts/gate.mjs` budgets unless the owner asks.
- Whether a material *looks* right is the owner's call at a review gate. Do not claim it does; show the screenshot.
