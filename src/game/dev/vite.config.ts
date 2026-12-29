// Dev harness only: the normal config without hot reload, so a long scripted game is not reset
// by someone saving a file. Run: npx vite --config src/game/dev/vite.config.ts
import { fileURLToPath } from 'node:url';
import { defineConfig, mergeConfig } from 'vite';
import base from '../../../vite.config';

export default defineConfig((env) =>
  mergeConfig(base(env), { root: fileURLToPath(new URL('../../..', import.meta.url)), server: { port: 5212, strictPort: true, hmr: false } }),
);
