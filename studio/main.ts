import '@fontsource-variable/archivo/wdth.css';
import type { BallResult } from '@bidbowl/engine';
import { buildTimeline, createMatchScene } from '../src/scene';

const q = new URLSearchParams(location.search);
const num = (k: string, d: number) => Number(q.get(k) ?? d);
const list = (k: string, d: string) => (q.get(k) ?? d).split(',').map(Number) as [number, number, number];

const canvas = document.getElementById('c') as HTMLCanvasElement;
const scene = createMatchScene(canvas, { quality: 'high', manual: true });
scene.setTeams({ color: '#e8ae3c', accent: '#c5352c' }, { color: '#2f6fb3', accent: '#fbf1dc' });
scene.setPlayers({ striker: q.get('who') ?? 'asha', nonStriker: 'bilal', bowler: 'chen', bowlStyle: 'pace' });

const ball: BallResult = {
  n: 1, over: 0, ballInOver: 1, strikerId: 1, nonStrikerId: 2, bowlerId: 3, intent: 'slog', delivery: 'good',
  runs: 6, wicket: null, angle: 160, power: 1, edge: 'bat', total: 6, wickets: 0,
};
const tl = buildTimeline(ball, 4000, { bowlStyle: 'pace' });
void scene.playBall(ball, 4000);
const until = tl.tContact + num('dt', 0.12);
for (let t = 0; t < until; t += 1 / 60) scene.advance(1 / 60);

const GAVEL = `<svg viewBox="0 0 120 120" width="100%" overflow="visible"><defs>
<linearGradient id="wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c98a4b"/><stop offset=".25" stop-color="#a8642e"/><stop offset="1" stop-color="#4d2810"/></linearGradient>
<linearGradient id="brass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0bd"/><stop offset=".3" stop-color="#f0b745"/><stop offset="1" stop-color="#8d5712"/></linearGradient>
<linearGradient id="stick" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5a3014"/><stop offset=".35" stop-color="#c07f43"/><stop offset="1" stop-color="#5a3014"/></linearGradient></defs>
<g transform="rotate(${num('gr', -32)} 60 60)">
<path d="M56 42h9l1.5 62a6 7 0 0 1-12 0z" fill="url(#stick)"/><rect x="54.5" y="94" width="12" height="4" rx="1.5" fill="url(#brass)"/><rect x="53" y="43" width="15" height="6" rx="2" fill="url(#brass)"/>
<rect x="28" y="8" width="65" height="36" rx="5" fill="url(#wood)"/><rect x="54" y="7" width="13" height="38" rx="2" fill="url(#brass)"/>
<rect x="17" y="4" width="16" height="44" rx="5" fill="url(#wood)"/><rect x="88" y="4" width="16" height="44" rx="5" fill="url(#wood)"/>
<rect x="31" y="5.500" width="4.500" height="41" rx="1.500" fill="url(#brass)"/><rect x="85.500" y="5.500" width="4.500" height="41" rx="1.500" fill="url(#brass)"/>
</g></svg>`;
const [tx, ty, ts] = list('title', '6,8,17');
const [gx, gy, gs] = list('gavel', '70,6,30');
const stacked = q.has('stack');
document.getElementById('art')!.innerHTML = `
<div class="title" style="left:${tx}vw;top:${ty}vh;font-size:${ts}vmin"><span>Bid</span> <b>&amp;</b>${stacked ? '<br>' : ' '}<span>Bowl</span></div>
<div class="prop" style="left:${gx}vw;top:${gy}vh;width:${gs}vmin">${GAVEL}</div>`;
if (q.has('noart')) document.getElementById('art')!.remove();
void document.fonts.load('900 40px "Archivo Variable"').then(() => {
  // the canvas is redrawn once when it is first measured, so the still comes after that
  setTimeout(() => {
    scene.still(list('pos', '3,1.6,-4'), list('at', '0,1.2,-9'), num('fov', 35));
    document.body.setAttribute('data-ready', '');
  }, 300);
});
