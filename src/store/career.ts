import { getPlayer, type GameState } from '@bidbowl/engine';
import { create } from 'zustand';

export interface HistoryEntry {
  at: number;
  team: string;
  format: string;
  teams: number;
  rank: number;
  wins: number;
  losses: number;
}
export interface CareerData {
  games: number;
  titles: number;
  wins: number;
  losses: number;
  bestRank: number | null;
  history: HistoryEntry[];
  achievements: Record<string, number>;
}

export const EMPTY_CAREER: CareerData = { games: 0, titles: 0, wins: 0, losses: 0, bestRank: null, history: [], achievements: {} };

export const ACHIEVEMENTS = [
  { id: 'debut', name: 'First hammer', text: 'Finish your first tournament.' },
  { id: 'champion', name: 'Lifting the cup', text: 'Win a tournament.' },
  { id: 'dynasty', name: 'Dynasty', text: 'Win three tournaments.' },
  { id: 'unbeaten', name: 'Clean sweep', text: 'Win a tournament without losing a match.' },
  { id: 'legend', name: 'Signed a legend', text: 'Buy a legend-tier player.' },
  { id: 'marquee', name: 'Marquee signing', text: 'Spend a quarter of your purse on one player.' },
  { id: 'saver', name: 'Careful with money', text: 'Win with 15% of your purse unspent.' },
  { id: 'sixes', name: 'Over the stands', text: 'Hit 8 sixes in one tournament.' },
  { id: 'wickets', name: 'Stumps everywhere', text: 'One bowler of yours takes 6 wickets in a tournament.' },
  { id: 'runs', name: 'Run machine', text: 'One batter of yours scores 80 runs in a tournament.' },
  { id: 'star', name: 'Star of the show', text: 'Own the player of the tournament.' },
  { id: 'long', name: 'Long haul', text: 'Finish a 20-over tournament.' },
  { id: 'crowd', name: 'Full house', text: 'Win a tournament with 8 teams.' },
] as const;

/** Pure: the career after one finished game, seen from the best placed local seat. */
export function recordGame(career: CareerData, state: GameState, localSeats: number[], at: number): CareerData {
  const awards = state.awards;
  const seats = localSeats.filter((s) => state.teams[s]);
  if (!awards || seats.length === 0) return career;
  const rankOf = (s: number) => awards.ranking.indexOf(s) + 1 || state.teams.length;
  const seat = seats.reduce((a, b) => (rankOf(b) < rankOf(a) ? b : a));
  const team = state.teams[seat]!;
  const matches = Object.values(state.matches).filter((m) => m.winner !== null && (m.home === seat || m.away === seat));
  const wins = matches.filter((m) => m.winner === seat).length;
  const losses = matches.length - wins;
  const champion = awards.champion === seat;
  const mine = state.totals.filter((t) => t.seat === seat);
  const titles = career.titles + (champion ? 1 : 0);

  const earned: Record<string, boolean> = {
    debut: true,
    champion,
    dynasty: titles >= 3,
    unbeaten: champion && losses === 0,
    legend: team.squad.some((e) => getPlayer(e.playerId).tier === 'legend'),
    marquee: team.squad.some((e) => e.price >= state.rules.purse * 0.25),
    saver: champion && team.purse >= state.rules.purse * 0.15,
    sixes: mine.reduce((n, t) => n + t.sixes, 0) >= 8,
    wickets: mine.some((t) => t.wickets >= 6),
    runs: mine.some((t) => t.runs >= 80),
    star: awards.playerOfTournament.seat === seat,
    long: state.rules.format === 'marathon',
    crowd: champion && state.teams.length === 8,
  };
  const achievements = { ...career.achievements };
  for (const a of ACHIEVEMENTS) if (earned[a.id] && !achievements[a.id]) achievements[a.id] = at;

  const entry: HistoryEntry = { at, team: team.name, format: state.rules.format, teams: state.teams.length, rank: rankOf(seat), wins, losses };
  return {
    games: career.games + 1,
    titles,
    wins: career.wins + wins,
    losses: career.losses + losses,
    bestRank: Math.min(career.bestRank ?? entry.rank, entry.rank),
    history: [entry, ...career.history].slice(0, 20),
    achievements,
  };
}

export const useCareer = create<{ career: CareerData; record(state: GameState, seats: number[]): string[]; replace(c: CareerData): void }>((set, get) => ({
  career: EMPTY_CAREER,
  record(state, seats) {
    const before = get().career;
    const career = recordGame(before, state, seats, Date.now());
    set({ career });
    return ACHIEVEMENTS.filter((a) => career.achievements[a.id] && !before.achievements[a.id]).map((a) => a.name);
  },
  replace: (career) => set({ career }),
}));
