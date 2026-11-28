import { defineConfig, type Plugin } from 'vite';
import { resolve } from 'node:path';

// The shader chunks are written with a comment above every step (what it is, which paper it follows), which is what
// a reader of the source needs and what a browser does not: in the built files each `/* glsl */` template keeps its
// code and loses its `//` comments, indentation and blank lines. GLSL has no strings, so `//` always starts a comment;
// a comment holding `${` is left alone, so no interpolation is ever cut. The shaders compile to the same programs.
const glslComments = (): Plugin => ({
  name: 'glsl-comments',
  enforce: 'pre',
  transform(code, id) {
    if (!/[\\/]src[\\/].*\.ts$/.test(id) || !code.includes('/* glsl */')) return null;
    return code.replace(/\/\* glsl \*\/ `([^`]*)`/g, (_, body: string) => '`' + body
      .split('\n')
      .map((line) => { const at = line.indexOf('//'); return (at >= 0 && !line.slice(at).includes('${') ? line.slice(0, at) : line).trim(); })
      .filter(Boolean)
      .join('\n') + '\n`');
  },
});

// One entry per part a site can take (see package.json "exports"): the base engine, each family, all of them, and the
// bare shader chunks. Code that more than one entry uses goes into shared chunks, so a page that imports the base and
// one family downloads each piece once. three.js stays the user's own copy.
const FAMILIES = ['fabric', 'solid', 'lucent', 'organic', 'liquid', 'fur', 'sheet', 'ceramic', 'gem', 'textile', 'timber', 'coating', 'nature', 'masonry', 'metalwork', 'loom', 'hide', 'shell', 'orchard', 'foliage', 'terrain', 'litter', 'frozen', 'bakery', 'confection', 'pantry', 'technical', 'polymer', 'interior', 'lumber', 'grove', 'fungus', 'cordage', 'reptile', 'skin', 'plumage', 'tanned', 'insect', 'marine', 'flow', 'mineral', 'rock', 'jewel', 'relief', 'flat', 'mark', 'shapes', 'blend', 'unlit', 'norepeat', 'all', 'glsl'];
export default defineConfig({
  plugins: [glslComments()],
  build: {
    target: 'es2022',
    lib: { entry: { index: resolve(__dirname, 'src/index.ts'), ...Object.fromEntries(FAMILIES.map((f) => [f, resolve(__dirname, `src/${f}/index.ts`)])) }, formats: ['es'] },
    rollupOptions: { external: [/^three($|\/)/], output: { chunkFileNames: 'chunks/[name]-[hash].js' } },
  },
});
