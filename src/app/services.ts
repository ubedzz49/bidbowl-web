import type { GameEvent, GameSetup, GameState } from '@bidbowl/engine';
import { create } from 'zustand';
import { ApiClient, ApiError } from '../api/client';
import type { GameTicket, Room, TeamPick } from '../api/types';
import { sound } from '../audio';
import { platform } from '../platform';
import { LocalSession, type LocalSessionOptions, type SaveGame } from '../session/LocalSession';
import { OnlineSession } from '../session/OnlineSession';
import type { GameSession } from '../session/types';
import { parseJson } from '../store/json';
import { useCareer } from '../store/career';
import { useSettings } from '../store/settings';
import { toast } from '../ui/toast';
import { useNav } from './nav';
import { offlineSetup, type Difficulty } from './setup';

let client: ApiClient | null = null;
export const api = (): ApiClient => (client ??= new ApiClient({ base: import.meta.env.VITE_API_BASE, platform: platform(), rememberLogin: platform().shell !== 'portal' }));

export const errorText = (e: unknown): string => (e instanceof ApiError ? e.message : 'Something went wrong. Try again.');

export type GameKind = 'local' | 'queue' | 'room';
interface Active {
  session: GameSession;
  kind: GameKind;
  roomCode?: string;
  difficulty: Difficulty;
  /** new for every session, so the game screen starts fresh */
  id?: number;
}

export const useGame = create<{ active: Active | null; save: SaveGame | null; joining: boolean }>(() => ({ active: null, save: null, joining: false }));

const SAVE_KEY = 'save';

export async function loadSave(): Promise<void> {
  const save = parseJson<SaveGame>(await platform().loadItem(SAVE_KEY));
  if (save?.v === 1 && save.state?.v === 1) useGame.setState({ save });
}

const persist = (save: SaveGame | null): void => {
  useGame.setState({ save });
  void platform().saveItem(SAVE_KEY, save ? JSON.stringify(save) : null);
};

export const discardSave = (): void => persist(null);

const localOptions: LocalSessionOptions = {
  persist,
  onFinished(state: GameState, seats: number[]) {
    for (const name of useCareer.getState().record(state, seats)) toast(`Achievement: ${name}`, 'good');
    void import('./cloud').then((m) => m.syncCareer());
  },
};

/** Keeps the portal informed of play and pause, and shows ads only at the start of a later match. */
function wire(session: GameSession): void {
  const pause = session.pause?.bind(session);
  const resume = session.resume?.bind(session);
  session.pause = () => {
    platform().gameplayStop();
    pause?.();
  };
  session.resume = () => {
    platform().gameplayStart();
    resume?.();
  };
  let matches = 0;
  session.onEvents((events: GameEvent[], view) => {
    for (const e of events) {
      if (e.type === 'GAME_FINISHED' && session.localSeats.includes(view.awards?.champion ?? -1)) platform().happyTime();
      if (e.type === 'MATCH_STARTED' && session.mode === 'local' && matches++ > 0) void interstitial(session, pause, resume);
    }
  });
}

async function interstitial(session: GameSession, pause?: () => void, resume?: () => void): Promise<void> {
  let held = false;
  await platform().showInterstitial({
    onStart: () => {
      held = true;
      pause?.();
      sound.setMuted(true);
    },
    onEnd: () => sound.setMuted(useSettings.getState().mute || platform().muted()),
  });
  if (held && useGame.getState().active?.session === session) resume?.();
}

let sessions = 0;

function enter(active: Active): void {
  useGame.getState().active?.session.leave();
  wire(active.session);
  useGame.setState({ active: { ...active, id: ++sessions }, joining: false });
  platform().gameplayStart();
  const nav = useNav.getState();
  if (nav.route === 'game') return;
  nav.go('game');
}

export function startLocal(setup: GameSetup, difficulty: Difficulty = 'normal'): void {
  enter({ session: LocalSession.create(setup, localOptions), kind: 'local', difficulty });
}

export function resumeLocal(): void {
  const { save } = useGame.getState();
  if (!save) return;
  try {
    enter({ session: LocalSession.restore(save, localOptions), kind: 'local', difficulty: 'normal' });
  } catch {
    discardSave();
    toast('That saved game could not be opened. Start a new one.', 'bad');
  }
}

export async function joinOnline(ticket: GameTicket, kind: 'queue' | 'room', roomCode?: string): Promise<boolean> {
  if (useGame.getState().joining) return false;
  useGame.setState({ joining: true });
  try {
    const session = await OnlineSession.connect({
      ticket,
      url: (t) => api().wsUrl(t.wsPath, t.ticket),
      refreshTicket: async () => (await api().get<{ game: GameTicket | null }>('/play/active')).game,
    });
    enter({ session, kind, roomCode, difficulty: 'normal' });
    return true;
  } catch (e) {
    useGame.setState({ joining: false });
    toast(e instanceof Error ? e.message : errorText(e), 'bad');
    return false;
  }
}

function close(): Active | null {
  const { active } = useGame.getState();
  active?.session.leave();
  useGame.setState({ active: null });
  platform().gameplayStop();
  return active;
}

export function exitGame(reason?: string): void {
  close();
  if (reason) toast(reason);
  useNav.getState().reset('home');
}

/**
 * The player chose to leave from inside the game (the game screen has already asked them to confirm).
 * An unfinished online game is given up on the server, so they can queue again.
 * A reason means the game left them, and walking back with the browser keeps their seat.
 */
export async function leaveGame(reason?: string): Promise<void> {
  const session = useGame.getState().active?.session;
  const { view, connection } = session?.getSnapshot() ?? {};
  if (!reason && session?.mode === 'online' && view?.phase !== 'finished' && connection !== 'closed') {
    session.leave();
    try {
      await api().del('/play/active');
    } catch (e) {
      toast(errorText(e), 'bad');
    }
  }
  // home after the last ball also means leaving the room, or the host could start a rematch without us
  const { active } = useGame.getState();
  if (!reason && active?.kind === 'room' && active.roomCode && view?.phase === 'finished') {
    void api().post(`/play/rooms/${active.roomCode}/leave`).catch(() => {});
  }
  exitGame(reason);
}

export async function rematch(): Promise<void> {
  const active = useGame.getState().active;
  if (!active) return exitGame();
  const view = active.session.getSnapshot().view;
  const mine = view.teams[active.session.localSeats[0] ?? 0];
  close();
  await platform().showInterstitial({
    onStart: () => sound.setMuted(true),
    onEnd: () => sound.setMuted(useSettings.getState().mute || platform().muted()),
  });
  const nav = useNav.getState();
  if (active.kind === 'local') {
    const seats = view.teams.map((t) => ({ name: t.name, color: t.color, emblem: t.emblem, human: t.control === 'human' }));
    startLocal(offlineSetup({ format: view.rules.format, tournament: view.rules.tournament, seats, difficulty: active.difficulty }), active.difficulty);
  } else if (active.kind === 'room' && active.roomCode) {
    try {
      await api().post<Room>(`/play/rooms/${active.roomCode}/rematch`);
    } catch {
      /* someone else already reopened it; the room screen shows the truth */
    }
    nav.reset('home');
    useNav.getState().go('room', { code: active.roomCode });
  } else {
    const team: TeamPick = { name: mine?.name ?? 'Gully Giants', color: mine?.color ?? '#E5402A', emblem: mine?.emblem ?? 'star' };
    nav.reset('home');
    try {
      await api().post('/play/queue', { team });
      useNav.getState().go('queue');
    } catch (e) {
      toast(errorText(e), 'bad');
    }
  }
}
