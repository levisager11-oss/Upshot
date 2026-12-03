import { defineConfig } from 'vitest/config';

// The game is served from its own address on Toki, but relative paths keep it working from any folder.
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rollupOptions: { input: { main: 'index.html' } },
  },
  server: { host: true, port: 5173 },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
