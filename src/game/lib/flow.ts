import type { Fixture, GameView } from '@bidbowl/engine';

const involves = (f: Fixture, seats: number[]): boolean => seats.some((s) => f.home === s || f.away === s);

/** Which match fills the screen: mine while it is on, else the one I chose to watch. null = tournament hub. */
export function focusMatch(view: GameView, localSeats: number[], watching: string | null): string | null {
  if (view.phase !== 'tournament') return null;
  const open = (id: string | null) => !!id && !!view.matches[id] && !view.matches[id].closed;
  const mine = view.fixtures.filter((f) => open(f.id) && involves(f, localSeats));
  if (mine.length) return (mine.find((f) => f.id === watching) ?? mine[0]!).id;
  return open(watching) ? watching : null;
}

/** The next fixture a local player can act on or watch: theirs first, then any ready one. */
export function nextFixture(view: GameView, localSeats: number[]): Fixture | null {
  const ready = view.fixtures.filter((f) => f.status === 'ready');
  return ready.find((f) => involves(f, localSeats)) ?? ready[0] ?? null;
}

export function stillIn(view: GameView, seat: number): boolean {
  if (view.rules.tournament === 'league') {
    const final = view.fixtures.at(-1);
    return !final || final.home === null || final.home === seat || final.away === seat;
  }
  return !view.fixtures.some((f) => f.status === 'done' && f.winner !== seat && (f.home === seat || f.away === seat));
}

export { involves };
