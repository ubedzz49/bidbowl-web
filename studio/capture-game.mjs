// Records the real game frame by frame: node capture-game.mjs <outDir> <cssW> <cssH> <scale> [lots] [balls]
// The page clock is stepped by hand, so the video is smooth whatever the speed of this machine.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../e2e/', import.meta.url))('@playwright/test');
const [, , out, w, h, scale, lots = '2', balls = '5'] = process.argv;
const FPS = 30;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +scale });
page.on('pageerror', (e) => console.log('ERR', e.message));
await page.addInitScript(() => {
  localStorage.setItem('bidbowl-game-prefs', JSON.stringify({ hiddenChoices: false, autoTiming: true, speed: 1, coachSeen: [], coachOff: true }));
});
await page.clock.install({ time: 1_800_000_000_000 });
await page.goto(process.env.URL ?? 'http://localhost:8095/');
await page.addStyleTag({ content: '*{cursor:none!important}' });
let n = 0;
const marks = [];
const step = async (ms) => {
  await page.clock.runFor(ms);
  await page.evaluate((d) => {
    for (const a of document.getAnimations()) {
      a.pause();
      a.currentTime = Number(a.currentTime ?? 0) + d;
      const end = a.effect?.getComputedTiming().endTime;
      if (typeof end === 'number' && Number.isFinite(end) && a.currentTime >= end) a.finish();
    }
  }, ms);
};
const skip = async (ms) => { for (let t = 0; t < ms; t += 100) await step(100); };
const film = async (seconds) => {
  for (let i = 0; i < seconds * FPS; i++) {
    await step(1000 / FPS);
    await page.screenshot({ path: `${out}/${String(n++).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 95 });
  }
};
const mark = (what) => { marks.push({ frame: n, what }); console.log(n, what); };
const press = async (sel) => {
  const b = page.locator(sel).first();
  if (!(await b.isVisible().catch(() => false)) || !(await b.isEnabled().catch(() => false))) return false;
  await b.dispatchEvent('pointerdown').catch(() => {});
  await b.dispatchEvent('click').catch(() => {});
  return true;
};
await skip(600);
await page.getByRole('button', { name: /Play now/ }).first().dispatchEvent('click');
await skip(800);
await press('[aria-modal="true"] button.btn-brass, [aria-modal="true"] button');
await skip(400);
await press('.play-now');
await skip(1500);
for (let l = 0; l < +lots; l++) {
  mark(`lot ${l}`);
  // three quick bids, then let the hammer fall
  for (let i = 0; i < 3; i++) {
    await film(0.5);
    await press('[data-testid^=bid-]');
    await film(0.5);
  }
  mark(`hammer ${l}`);
  await film(8);
}
await press('[data-testid=auto-auction]');
await skip(1500);
for (let guard = 0, played = 0; guard < 400 && played < +balls; guard++) {
  if (await press('[data-testid=auto-auction]')) await skip(800);
  else if (await press('[data-testid=ready]')) await skip(800);
  else if (await press('[data-testid=next-match]')) await skip(800);
  else if (await press('[data-testid=lock-lineup]')) await skip(1200);
  else if (await press('[data-testid=toss-bat]')) await skip(1500);
  else if (await press('[data-testid=intent-slog]')) {
    mark(`ball ${played++}: ${(await page.getByTestId('scoreboard').innerText().catch(() => '')).replace(/\s+/g, ' ')}`);
    await film(4);
  } else if (await press('[data-testid^=delivery-]')) await skip(4000);
  else if (await press('[data-testid^=pick-]')) await skip(600);
  else if (await press('[data-testid=continue]')) await skip(800);
  else await skip(300);
}
writeFileSync(`${out}/marks.json`, JSON.stringify(marks, null, 1));
await browser.close();
