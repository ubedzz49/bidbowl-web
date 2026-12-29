import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormatId, TournamentKind } from '@bidbowl/engine';
import { Button, Card, Stepper, Tabs, TeamBadge, Toggle, toast } from '../ui';
import { ROOM_CODE, cleanRoomCode } from '../platform/common';
import { platform } from '../platform';
import { ApiError } from '../api/client';
import type { Room } from '../api/types';
import { Offline, Screen } from '../app/layout';
import { useNav } from '../app/nav';
import { api, errorText, joinOnline, useGame } from '../app/services';
import { TeamEditor, nameProblem } from '../app/TeamEditor';
import { readyTeam, useMyTeam } from '../app/useMyTeam';
import { useProfile } from '../store/profile';
import { FORMATS } from './Setup';

const POLL_MS = 1500;
/** games already entered, so coming back to the room does not drag you in again */
const joined = new Set<string>();

function Lobby() {
  const { replace } = useNav();
  const auto = useNav((s) => s.params.code) === 'new';
  const [team, setTeam] = useMyTeam();
  const format = useProfile((s) => s.format);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'create' | 'join' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const create = useCallback(async () => {
    const problem = nameProblem(team.name);
    if (problem && !auto) return setError(`Team name: ${problem}`);
    setBusy('create');
    setError(null);
    try {
      const room = await api().post<Room>('/play/rooms', { team: readyTeam(team), format, maxPlayers: 6, fillWithCpu: true, tournament: 'knockout' });
      replace('room', { code: room.code });
    } catch (e) {
      setError(errorText(e));
      setBusy(null);
    }
  }, [team, format, replace, auto]);

  // portal "instant multiplayer": the player expects a lobby at once
  const autoDone = useRef(false);
  useEffect(() => {
    if (auto && !autoDone.current) {
      autoDone.current = true;
      void create();
    }
  }, [auto, create]);

  const join = () => {
    const clean = cleanRoomCode(code);
    if (!clean) return setError('A room code is 6 letters and numbers.');
    const problem = nameProblem(team.name);
    if (problem) return setError(`Team name: ${problem}`);
    replace('room', { code: clean });
  };

  return (
    <Screen wide title="Play with friends">
      {error && <p className="banner" role="alert">{error}</p>}
      <div className="split">
        <Card className="stack">
          <h2 className="bb-display">Your team</h2>
          <TeamEditor team={team} onChange={setTeam} />
        </Card>
        <div className="stack">
          <Card className="stack">
            <h2 className="bb-display">Host a room</h2>
            <p className="hint">You get a code to read out or share.</p>
            <Button variant="brass" size="lg" icon="plus" block loading={busy === 'create'} onClick={() => void create()}>
              Create room
            </Button>
          </Card>
          <Card tone="turf" className="stack">
            <h2 className="bb-display">Join a room</h2>
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault();
                join();
              }}
            >
              <input
                className="field code-input"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 6))}
                placeholder="CODE"
                aria-label="Room code"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
              />
              <Button type="submit" disabled={!ROOM_CODE.test(code)}>
                Join
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </Screen>
  );
}

function Members({ code }: { code: string }) {
  const { replace, reset } = useNav();
  const [team] = useMyTeam();
  const [room, setRoom] = useState<Room | null>(null);
  const [me, setMe] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const left = useRef(false);
  const inside = useRef(false);
  const mine = useRef(readyTeam(team));

  const enterGame = useCallback((r: Room) => {
    if (r.status === 'playing' && r.game && !joined.has(r.game.gameId)) {
      joined.add(r.game.gameId);
      void joinOnline(r.game, 'room', r.code).then((ok) => !ok && joined.delete(r.game!.gameId));
    }
  }, []);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const { user } = await api().login();
        let r = await api().get<Room>(`/play/rooms/${code}`);
        if (!r.players.some((p) => p.userId === user.id)) {
          if (inside.current) {
            // we were here and now we are not: the host removed us
            left.current = true;
            toast('You are no longer in that room.', 'bad');
            return reset('home');
          }
          r = await api().post<Room>(`/play/rooms/${code}/join`, { team: mine.current });
        }
        if (!alive) return;
        inside.current = true;
        setMe(user.id);
        setRoom(r);
        setError(null);
        enterGame(r);
      } catch (e) {
        if (!alive) return;
        setError(errorText(e));
        // a wrong code or a full room will not fix itself
        if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 429) return;
      }
      if (alive) timer = setTimeout(() => void poll(), POLL_MS);
    };
    void poll();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [code, attempt, enterGame, reset]);

  // walking away from the room leaves it; going into the game does not
  useEffect(
    () => () => {
      queueMicrotask(() => {
        const nav = useNav.getState();
        const stillHere = nav.route === 'game' || nav.route === 'room' || useGame.getState().joining;
        if (!stillHere && inside.current && !left.current) void api().post(`/play/rooms/${code}/leave`).catch(() => {});
      });
    },
    [code],
  );

  const act = (path: string, body?: unknown, method: 'post' | 'patch' = 'post') =>
    api()
      [method]<Room>(`/play/rooms/${code}${path}`, body ?? {})
      .then((r) => {
        if (r?.players) {
          setRoom(r);
          enterGame(r);
        }
      })
      .catch((e) => toast(errorText(e), 'bad'));

  const share = async () => {
    const result = await platform().invite(code);
    if (result === 'copied') toast('Invite link copied', 'good');
    else if (result === 'failed') toast(`Tell your friends the code ${code}`);
  };

  if (!room) {
    return (
      <Screen title={`Room ${code}`}>
        {error ? (
          <Offline message={error} onRetry={() => (setError(null), setAttempt((a) => a + 1))}>
            <Button onClick={() => replace('room')}>Enter another code</Button>
          </Offline>
        ) : (
          <p className="empty">Joining the room</p>
        )}
      </Screen>
    );
  }

  const host = room.hostId === me;
  const self = room.players.find((p) => p.userId === me);
  const set = (patch: Partial<Pick<Room, 'format' | 'tournament' | 'maxPlayers' | 'fillWithCpu'>>) => void act('/settings', patch, 'patch');

  return (
    <Screen
      wide
      title="Friends room"
      footer={
        <>
          <Button
            onClick={() => {
              left.current = true;
              void api().post(`/play/rooms/${code}/leave`).catch(() => {});
              reset('home');
            }}
          >
            Leave room
          </Button>
          {room.status === 'playing' && room.game ? (
            <Button variant="brass" onClick={() => void joinOnline(room.game!, 'room', code)}>
              Rejoin match
            </Button>
          ) : (
            <>
              <Button variant={self?.ready ? 'turf' : 'cream'} icon="check" onClick={() => void act('/ready')}>
                {self?.ready ? 'Ready' : "I'm ready"}
              </Button>
              {host && (
                <Button variant="brass" icon="gavel" disabled={room.players.length < 2} onClick={() => void act('/start')}>
                  {room.players.length < 2 ? 'Waiting for a friend' : 'Start'}
                </Button>
              )}
            </>
          )}
        </>
      }
    >
      {error && <p className="banner" role="alert">{error}</p>}
      <div className="split">
        <div className="stack">
          <Card tone="night" className="code-card">
            <small>Room code</small>
            <strong className="bb-display room-code" aria-label={code.split('').join(' ')}>
              {code}
            </strong>
            <Button variant="brass" icon="share" onClick={() => void share()}>
              Share invite
            </Button>
          </Card>
          <Card className="stack">
            {host ? (
              <>
                <Tabs tabs={FORMATS} value={room.format} onChange={(format: FormatId) => set({ format })} />
                <Tabs
                  tabs={[
                    { id: 'knockout', label: 'Knockout' },
                    { id: 'league', label: 'League' },
                  ]}
                  value={room.tournament}
                  onChange={(tournament: TournamentKind) => set({ tournament })}
                />
                <Stepper label="Teams" min={Math.max(2, room.players.length)} max={8} value={room.maxPlayers} onChange={(maxPlayers) => set({ maxPlayers })} />
                <Toggle label="Computer fills empty seats" checked={room.fillWithCpu} onChange={(fillWithCpu) => set({ fillWithCpu })} />
              </>
            ) : (
              <p>
                {FORMATS.find((f) => f.id === room.format)?.label}, {room.tournament}, up to {room.maxPlayers} teams
                {room.fillWithCpu ? ', computer fills the gaps' : ''}. The host chooses.
              </p>
            )}
          </Card>
        </div>
        <ul className="seats">
          {room.players.map((p) => (
            <li key={p.userId} className="seat">
              <div className="seat-team">
                <TeamBadge team={p.team} size={40} />
                <span>
                  <strong>{p.team.name}</strong>
                  <small>
                    {p.name}
                    {p.host ? ', host' : ''}
                    {!p.online ? ', offline' : p.ready ? ', ready' : ''}
                  </small>
                </span>
              </div>
              {host && p.userId !== me && (
                <Button size="sm" icon="close" aria-label={`Remove ${p.name}`} onClick={() => void act('/kick', { userId: p.userId })} />
              )}
            </li>
          ))}
          {Array.from({ length: Math.max(0, room.maxPlayers - room.players.length) }, (_, i) => (
            <li key={i} className="seat seat-empty">
              {room.fillWithCpu ? 'Computer unless a friend joins' : 'Open seat'}
            </li>
          ))}
        </ul>
      </div>
    </Screen>
  );
}

export default function RoomScreen() {
  const code = useNav((s) => s.params.code);
  if (!api().enabled) {
    return (
      <Screen title="Play with friends">
        <Offline message="Online play is not available in this build. Play now works without internet." />
      </Screen>
    );
  }
  const clean = cleanRoomCode(code);
  return clean ? <Members key={clean} code={clean} /> : <Lobby />;
}
