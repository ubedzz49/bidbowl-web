import { getPlayer, rating, suggestLineup, type GameView, type SquadEntry } from '@bidbowl/engine';

export interface Strength {
  batting: number;
  bowling: number;
  overall: number;
  grade: string;
}

const avg = (xs: number[]): number => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);

export function gradeFor(overall: number): string {
  return overall >= 89 ? 'A+' : overall >= 86 ? 'A' : overall >= 83 ? 'B+' : overall >= 79 ? 'B' : overall >= 73 ? 'C' : 'D';
}

export function strength(view: GameView, seat: number): Strength {
  const squad = view.teams[seat]!.squad.map((e) => getPlayer(e.playerId));
  const suggested = squad.length >= view.rules.xiSize ? suggestLineup(view, seat) : [];
  const xi = suggested.length ? suggested.map(getPlayer) : squad;
  const bats = xi.map((p) => p.bat).sort((a, b) => b - a).slice(0, Math.max(1, Math.ceil(view.rules.xiSize * 0.6)));
  const bowls = xi.filter((p) => p.role === 'BOWL' || p.role === 'AR').map((p) => p.bowl).sort((a, b) => b - a).slice(0, view.rules.minBowlersXi);
  const overall = avg(xi.map(rating));
  return { batting: avg(bats), bowling: avg(bowls), overall, grade: gradeFor(overall) };
}

/** Most quality for the money among players actually bid for. */
export function bestBuy(squad: readonly SquadEntry[]): SquadEntry | null {
  const value = (e: SquadEntry) => Math.max(0, rating(getPlayer(e.playerId)) - 70) / (e.price + 40);
  const bought = squad.filter((e) => !e.auto);
  return bought.length ? bought.reduce((a, b) => (value(b) > value(a) ? b : a)) : null;
}
