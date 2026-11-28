// Shader patching for the families: find and replace in three's shader source from onBeforeCompile. At that moment
// the source holds only three's top-level `#include <chunk>` lines; what is inside a chunk appears only after
// onBeforeCompile returns, so a patch aimed at a line inside one finds nothing unless the chunk is written out first
// (expand). A patch that finds nothing leaves its feature silently off (the solids' relief self-shadow was, for a
// while), so in development and in tests it throws, naming what it looked for; in a production build it warns once.
// Kept out of the base entry: only the families patch shaders.
import * as THREE from 'three';

// (Vite and Vitest set import.meta.env.DEV; a production build, or a bundler that sets nothing, leaves it false)
const strict = (import.meta as { env?: { DEV?: boolean } }).env?.DEV === true;
const warned = new Set<string>();

/** `src` with each `[find, put]` applied (the first occurrence of `find` replaced by `put`, as String.replace does).
 * Throws in development and tests when a `find` is not there. */
export function patch(src: string, ...edits: [find: string, put: string][]): string {
  for (const [find, put] of edits) {
    if (!src.includes(find)) {
      const what = `shader patch found nothing to replace: ${find.slice(0, 80)}`;
      if (strict) throw new Error(what);
      if (!warned.has(find)) { warned.add(find); console.warn(`@natural-textures/core: ${what}`); }
      continue;
    }
    src = src.replace(find, () => put);
  }
  return src;
}

/** `src` with every occurrence of `find` replaced by `put` (a line repeated for each kind of light). Strict as patch(). */
export function patchAll(src: string, find: string, put: string): string {
  return patch(src, [find, find]).split(find).join(put);
}

/** A shader source to patch in a chain, `edit(s).replace(a, b).replace(c, d).text`, each step as patch() (strict). */
export interface Edit { replace(find: string, put: string): Edit; readonly text: string }
export function edit(text: string): Edit {
  const e: Edit = { replace: (find, put) => { text = patch(text, [find, put]); return e; }, get text() { return text; } };
  return e;
}

/** `src` with three's `#include <name>` written out, so lines inside that chunk can be patched (see above). Leaves
 * the source as it is when the include is not there (it was written out already). */
export function expand(src: string, name: keyof typeof THREE.ShaderChunk): string {
  const inc = `#include <${name}>`;
  return src.includes(inc) ? src.split(inc).join(THREE.ShaderChunk[name] as string) : src;
}
