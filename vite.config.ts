import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative asset paths so the built site also works from a plain file:// open.
  base: './',
  build: {
    outDir: 'dist',
    target: 'es2022',
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts', 'src/**/*.test.ts'],
  },
});
