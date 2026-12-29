// Fails when the first load or a whole build grows past the budget.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const INITIAL_GZIP_MAX = 250 * 1024;
const TOTAL_MAX = 6 * 1024 * 1024;

const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
let failed = false;
let checked = 0;
for (const dir of ['dist', 'dist-crazygames', 'dist-app']) {
  if (!existsSync(join(dir, 'index.html'))) continue;
  checked++;
  const html = readFileSync(join(dir, 'index.html'), 'utf8');
  const initial = [...html.matchAll(/<(?:script[^>]*\ssrc|link rel="modulepreload"[^>]*\shref)="\.?\/?(assets\/[^"]+\.js)"/g)].map((m) => m[1]);
  const gz = initial.reduce((n, f) => n + gzipSync(readFileSync(join(dir, f))).length, 0);
  const total = walk(dir).reduce((n, f) => n + statSync(f).size, 0);
  const ok = initial.length > 0 && gz <= INITIAL_GZIP_MAX && total <= TOTAL_MAX;
  failed ||= !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${dir}: initial JS ${(gz / 1024).toFixed(1)} KB gzip, total ${(total / 1024 / 1024).toFixed(2)} MB`);
}
if (!checked) {
  console.error('nothing to check: build first');
  process.exit(1);
}
process.exit(failed ? 1 : 0);
