import { defineConfig } from 'vite';

// Standalone build for the prototype only: `npx vite build -c prototypes/neellu/vite.config.ts`.
export default defineConfig({
  root: new URL('.', import.meta.url).pathname,
  base: './',
  build: { outDir: '../../dist-neellu', emptyOutDir: true, target: 'es2022' },
});
