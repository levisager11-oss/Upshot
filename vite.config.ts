import { defineConfig } from 'vitest/config';

// The game is served from its own address on Toki, but relative paths keep it working from any folder.
export default defineConfig({
  base: './',
  // Kept inside the project folder so several copies of the repository never share a cache.
  cacheDir: '.vite',
  build: {
    target: 'es2022',
    // 2.0 grew past 900 kB (about 325 kB gzipped, inside the plan's 350 kB budget).
    chunkSizeWarningLimit: 1200,
    rollupOptions: { input: { main: 'index.html' } },
  },
  server: { host: true, port: 5173 },
  // The long simulation tests take a few seconds; allow for a busy machine.
  test: { include: ['tests/**/*.test.ts'], environment: 'node', testTimeout: 30000 },
});
