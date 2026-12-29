import { canBid, getPlayer, nextBid, type GameView } from '@bidbowl/engine';

export interface Paddle {
  amount: number;
  canBid: boolean;
  leading: boolean;
  passed: boolean;
  /** why BID is blocked, or what just happened, in plain words */
  note: string | null;
}

const REASONS: Record<string, string> = {
  'No lot is open': 'Waiting for the next player',
  'You already hold the highest bid': 'You hold the top bid',
  'Squad is full': 'Your squad is full',
  'Overseas limit reached': 'You have all the overseas players allowed',
  'Not enough purse': 'Not enough money left',
  'You must keep money for the rest of your squad': 'Save money for your empty places',
  'You need the remaining slots for bowlers, a keeper or home players': 'Your last places are needed for bowlers, a keeper or home players',
  'Other teams still need this kind of player': 'Held back: other teams still need this kind of player',
};

export function paddle(view: GameView, seat: number): Paddle {
  const lot = view.auction.lot;
  const open = lot?.status === 'open';
  const leading = !!open && lot.leader === seat;
  const passed = !!open && !leading && lot.passed.includes(seat);
  const check = canBid(view, seat);
  const note = leading ? 'You hold the top bid' : check.ok ? (passed ? 'You passed. Bid to jump back in' : null) : (REASONS[check.reason ?? ''] ?? check.reason ?? null);
  return { amount: nextBid(view), canBid: check.ok, leading, passed, note };
}

export interface Needs {
  have: number;
  min: number;
  max: number;
  keepers: number;
  bowlers: number;
  bowlersMin: number;
  overseas: number;
  overseasMax: number;
  purse: number;
}

export function needs(view: GameView, seat: number): Needs {
  const team = view.teams[seat]!;
  const squad = team.squad.map((e) => getPlayer(e.playerId));
  return {
    have: squad.length,
    min: view.rules.squadMin,
    max: view.rules.squadMax,
    keepers: squad.filter((p) => p.role === 'WK').length,
    bowlers: squad.filter((p) => p.role === 'BOWL' || p.role === 'AR').length,
    bowlersMin: view.rules.minBowlersSquad,
    overseas: squad.filter((p) => p.overseas).length,
    overseasMax: view.rules.maxOverseasSquad,
    purse: team.purse,
  };
}

/** The auction seat a number key stands for: key 1 is the first seat of the table. */
export function seatForKey(key: string, localSeats: number[]): number | null {
  const n = Number(key);
  if (!Number.isInteger(n) || n < 1 || n > 8) return null;
  return localSeats.includes(n - 1) ? n - 1 : null;
}
