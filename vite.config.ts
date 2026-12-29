import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative, resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

export type PlatformKind = 'web' | 'native' | 'crazygames';

const platformFor = (mode: string): PlatformKind =>
  mode === 'app' ? 'native' : mode === 'crazygames' ? 'crazygames' : 'web';

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

/** HTML tweaks per target, plus the precaching service worker for the website build. */
function target(platform: PlatformKind, demo: boolean): Plugin {
  let outDir = 'dist';
  return {
    name: 'bidbowl-target',
    configResolved(c) {
      outDir = resolve(c.root, c.build.outDir);
    },
    transformIndexHtml(html) {
      if (platform === 'crazygames') {
        return {
          html: html.replace(/\s*<!-- web-only -->[\s\S]*?<!-- \/web-only -->/g, ''),
          tags: [{ tag: 'script', attrs: { src: 'https://sdk.crazygames.com/crazygames-sdk-v3.js' }, injectTo: 'head' }],
        };
      }
      return platform === 'native' || demo ? html.replace(/\s*<!-- web-only -->[\s\S]*?<!-- \/web-only -->/g, '') : html;
    },
    closeBundle() {
      if (platform !== 'web' || demo) return;
      const files = walk(outDir)
        .map((f) => relative(outDir, f).split('\\').join('/'))
        .filter((f) => f !== 'sw.js' && !f.endsWith('.map') && !/latin-ext|vietnamese/.test(f));
      const hash = createHash('sha256');
      for (const f of files) hash.update(f).update(readFileSync(join(outDir, f)));
      const sw = readFileSync(resolve('scripts/sw.template.js'), 'utf8')
        .replace('__VERSION__', hash.digest('hex').slice(0, 12))
        .replace('__FILES__', JSON.stringify(files.map((f) => (f === 'index.html' ? '/' : `/${f}`))));
      writeFileSync(join(outDir, 'sw.js'), sw);
    },
  };
}

export default defineConfig(({ mode }) => {
  const platform = platformFor(mode);
  // the website without a server, for a static page in any folder
  const demo = mode === 'demo';
  return {
    base: platform === 'web' && !demo ? '/' : './',
    plugins: [react(), tailwindcss(), target(platform, demo)],
    define: { __PLATFORM__: JSON.stringify(platform) },
    server: { port: 5201, proxy: { '/api': { target: 'http://127.0.0.1:8095', ws: true } } },
    build: {
      outDir: demo ? 'dist-demo' : platform === 'crazygames' ? 'dist-crazygames' : platform === 'native' ? 'dist-app' : 'dist',
      emptyOutDir: true,
      target: 'es2022',
    },
    test: { environment: 'jsdom', include: ['tests/**/*.test.ts{,x}', 'src/**/*.test.ts{,x}'] },
  };
});
