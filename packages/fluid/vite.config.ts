import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Library build: one ES module, with three.js and the engine left for the user's bundler (as packages/element).
export default defineConfig({
  build: {
    target: 'es2022',
    lib: { entry: resolve(__dirname, 'src/index.ts'), formats: ['es'], fileName: 'index' },
    rollupOptions: { external: [/^three($|\/)/, /^@natural-textures\/core($|\/)/] },
  },
});
