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

const GAVEL = `<svg viewBox="0 0 120 120" width="100%" overflow="visible"><g transform="rotate(${num('gr', -32)} 60 60)" stroke="#10231d" stroke-width="4" stroke-linejoin="round">
<rect x="55" y="42" width="11" height="74" rx="5.5" fill="#b9791c"/><rect x="55" y="42" width="4.5" height="74" rx="2" fill="#d79a35" stroke="none"/>
<rect x="24" y="8" width="73" height="36" rx="7" fill="#e8ae3c"/><rect x="26" y="10" width="69" height="10" rx="5" fill="#f6cd72" stroke="none"/>
<rect x="18" y="4" width="15" height="44" rx="5" fill="#c58a22"/><rect x="88" y="4" width="15" height="44" rx="5" fill="#c58a22"/></g></svg>`;
const [tx, ty, ts] = list('title', '6,8,17');
const [gx, gy, gs] = list('gavel', '70,6,30');
const stacked = q.has('stack');
document.getElementById('art')!.innerHTML = `
<div class="title" style="left:${tx}vw;top:${ty}vh;font-size:${ts}vmin;--o:${ts * 0.05}vmin;--d:${ts * 0.07}vmin">Bid <b>&amp;</b>${stacked ? '<br>' : ' '}Bowl</div>
<div class="prop" style="left:${gx}vw;top:${gy}vh;width:${gs}vmin">${GAVEL}</div>`;
if (q.has('noart')) document.getElementById('art')!.remove();
void document.fonts.load('900 40px "Archivo Variable"').then(() => {
  // the canvas is redrawn once when it is first measured, so the still comes after that
  setTimeout(() => {
    scene.still(list('pos', '3,1.6,-4'), list('at', '0,1.2,-9'), num('fov', 35));
    document.body.setAttribute('data-ready', '');
  }, 300);
});
