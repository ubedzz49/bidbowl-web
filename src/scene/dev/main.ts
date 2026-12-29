import type { BallResult } from '@bidbowl/engine';
import { buildTimeline, createMatchScene } from '..';

const base: BallResult = {
  n: 1, over: 0, ballInOver: 1, strikerId: 1, nonStrikerId: 2, bowlerId: 3, intent: 'attack', delivery: 'good',
  runs: 0, wicket: null, angle: 70, power: 0.7, edge: 'even', total: 0, wickets: 0,
};
export const CASES: Record<string, Partial<BallResult> & { style?: 'pace' | 'spin' }> = {
  dot: { intent: 'defend' },
  yorkerBlock: { intent: 'defend', delivery: 'yorker' },
  miss: { intent: 'attack', power: 0.2, edge: 'bowl', delivery: 'slower' },
  leave: { intent: 'defend', delivery: 'bouncer' },
  single: { intent: 'rotate', runs: 1, angle: 60 },
  two: { intent: 'rotate', runs: 2, angle: 250 },
  three: { intent: 'attack', runs: 3, angle: 140 },
  fourDrive: { runs: 4, angle: 40 },
  fourPull: { runs: 4, delivery: 'bouncer', angle: 260 },
  fourBehind: { runs: 4, angle: 200 },
  sixLoft: { intent: 'slog', runs: 6, angle: 160 },
  sixPull: { intent: 'slog', delivery: 'bouncer', runs: 6, angle: 250 },
  sixStraight: { intent: 'slog', runs: 6, angle: 10 },
  bowled: { wicket: 'bowled', delivery: 'yorker' },
  caught: { wicket: 'caught', intent: 'slog', angle: 120, power: 0.6 },
  edged: { wicket: 'caught', intent: 'defend', angle: 180 },
  lbw: { wicket: 'lbw', intent: 'defend' },
  stumped: { wicket: 'stumped', delivery: 'slower', style: 'spin' },
  runout: { wicket: 'runout', runs: 1, intent: 'rotate', angle: 75 },
  spinDrive: { runs: 1, style: 'spin', angle: 30 },
};

const canvas = document.getElementById('c') as HTMLCanvasElement;
const q = (new URLSearchParams(location.search).get('q') ?? 'high') as 'low' | 'medium' | 'high';
const log: string[] = [];
const scene = createMatchScene(canvas, { quality: q, manual: new URLSearchParams(location.search).has('manual'), onContact: () => log.push('contact'), onOutcome: () => log.push('outcome') });
scene.setTeams({ color: '#e8ae3c', accent: '#10231d' }, { color: '#2f6fb3', accent: '#fbf1dc' });

async function play(name: string, ms = 4000) {
  const { style = 'pace', ...rest } = CASES[name]!;
  scene.setPlayers({ striker: 'Veerat Kohly', nonStriker: 'Rohet Sharmaa', bowler: 'Jaspreet Bumraah', bowlStyle: style });
  log.length = 0;
  await scene.playBall({ ...base, ...rest }, ms);
  log.push('done');
}

const ui = document.getElementById('ui')!;
const button = (label: string, fn: () => void) => {
  const b = document.createElement('button');
  b.textContent = label;
  b.onclick = fn;
  ui.append(b);
};
for (const name of Object.keys(CASES)) button(name, () => void play(name));
for (const k of ['four', 'six', 'wicket', 'win'] as const) button(`celebrate ${k}`, () => scene.celebrate(k));
button('idle', () => scene.idle());
setInterval(() => {
  const s = scene.stats();
  document.getElementById('stats')!.textContent = `${s.fps} fps | ${s.triangles} tris | ${s.calls} calls | ${s.quality}`;
}, 500);
const timeline = (name: string, ms = 4000) => {
  const { style = 'pace', ...rest } = CASES[name]!;
  return buildTimeline({ ...base, ...rest }, ms, { bowlStyle: style });
};
Object.assign(window, { play, scene, log, timeline });
