import { formatMoney, getPlayer, type BatIntent, type Delivery, type Mood, type Role, type Temper, type WicketKind } from '@bidbowl/engine';

export const money = formatMoney;
export const player = getPlayer;
export const surname = (id: number): string => getPlayer(id).name.split(' ').slice(-1)[0]!;

export const ROLE_NAME: Record<Role, string> = { BAT: 'Batter', WK: 'Keeper', AR: 'All-rounder', BOWL: 'Bowler' };
export const INTENT_NAME: Record<BatIntent, string> = { defend: 'Defend', rotate: 'Rotate', attack: 'Attack', slog: 'Slog' };
export const DELIVERY_NAME: Record<Delivery, string> = { good: 'Good length', yorker: 'Yorker', bouncer: 'Bouncer', slower: 'Slower ball' };
export const INTENT_NOTE: Record<BatIntent, string> = {
  defend: 'Protect the wicket',
  rotate: 'Take the singles',
  attack: 'Look for fours',
  slog: 'Swing for six',
};
export const TEMPER_TEXT: Record<Temper, string> = {
  ice: 'Cool in any mood',
  flow: 'Best when things go well',
  steady: 'Solid unless it gets desperate',
  clutch: 'Shines under pressure',
};
export const MOOD_TEXT: Record<Mood, string> = { normal: 'Calm', tense: 'Tense', stressful: 'Under pressure', good: 'Going well', confident: 'Flying' };
export const WICKET_TEXT: Record<WicketKind, string> = { bowled: 'Bowled', caught: 'Caught', lbw: 'LBW', stumped: 'Stumped', runout: 'Run out' };

export const plural = (n: number, word: string, many = `${word}s`): string => `${n} ${n === 1 ? word : many}`;
export const listNames = (names: string[]): string => (names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
