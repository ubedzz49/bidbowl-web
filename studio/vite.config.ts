import { defineConfig } from 'vite';

/** Dev only page that renders the store covers. Not part of any build. */
export default defineConfig({ root: import.meta.dirname, server: { port: 5204, strictPort: true, fs: { allow: ['../..'] } } });
