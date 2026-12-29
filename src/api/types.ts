import type { FormatId, TournamentKind } from '@bidbowl/engine';
import type { GameTicket } from '../session/OnlineSession';

export type { GameTicket };
export interface TeamPick {
  name: string;
  color: string;
  emblem: string;
}
export interface Ticket {
  status: 'waiting' | 'matched' | 'expired' | 'none';
  players: (TeamPick & { ready: boolean; you: boolean })[];
  needed: number;
  max: number;
  startsAt: number;
  game?: GameTicket;
  message?: string;
}
export interface Room {
  code: string;
  status: 'open' | 'playing' | 'closed';
  hostId: string;
  format: FormatId;
  tournament: TournamentKind;
  maxPlayers: number;
  fillWithCpu: boolean;
  players: { userId: string; name: string; team: TeamPick; ready: boolean; host: boolean; online: boolean }[];
  game?: GameTicket;
}
export interface LeaderRow {
  rank: number;
  userId: string;
  name: string;
  avatar: string | null;
  points: number;
  titles: number;
  games: number;
}
export interface Leaderboard {
  rows: LeaderRow[];
  you?: LeaderRow;
}
