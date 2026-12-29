import { defineConfig } from 'vite';

export default defineConfig({
  root: import.meta.dirname,
  server: { port: 5203, strictPort: true, fs: { allow: ['../../../..'] } },
  build: { outDir: '/private/tmp/bidbowl-scene-dev-dist', emptyOutDir: true },
});
