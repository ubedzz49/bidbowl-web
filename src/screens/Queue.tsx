import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Card, Icon, TeamBadge, useNow } from '../ui';
import type { Ticket } from '../api/types';
import { Offline, Screen } from '../app/layout';
import { useNav } from '../app/nav';
import { api, errorText, joinOnline, startLocal } from '../app/services';
import { offlineSetup, quickSeats } from '../app/setup';
import { readyTeam, useMyTeam } from '../app/useMyTeam';
import { useNewGame } from '../app/useNewGame';

const POLL_MS = 1500;

export default function Queue() {
  const { go, replace } = useNav();
  const [team] = useMyTeam();
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const matched = useRef(false);
  const mine = useRef(readyTeam(team));
  const now = useNow(Date.now, 4);

  const handle = useCallback((t: Ticket) => {
    setTicket(t);
    setError(null);
    if (t.status === 'matched' && t.game && !matched.current) {
      matched.current = true;
      void joinOnline(t.game, 'queue').then((ok) => {
        if (ok) return;
        matched.current = false;
        setError('The match was found but the game server did not answer.');
      });
    }
  }, []);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async (join: boolean) => {
      try {
        let t = join ? await api().post<Ticket>('/play/queue', { team: mine.current }) : await api().get<Ticket>('/play/queue');
        // the server drops players who stop polling (a sleeping phone); quietly rejoin
        if (!join && t.status === 'none') t = await api().post<Ticket>('/play/queue', { team: mine.current });
        if (!alive) return;
        handle(t);
        if (t.status === 'expired' || t.status === 'matched') return;
        timer = setTimeout(() => void poll(false), POLL_MS);
      } catch (e) {
        if (!alive) return;
        setError(errorText(e));
        timer = setTimeout(() => void poll(join), POLL_MS * 3);
      }
    };
    void poll(true);
    return () => {
      alive = false;
      clearTimeout(timer);
      if (!matched.current) void api().del('/play/queue').catch(() => {});
    };
  }, [attempt, handle]);

  const [ask, newGameDialog] = useNewGame();
  const computer = () =>
    ask(() => {
      replace('home');
      startLocal(offlineSetup({ format: 'blitz', tournament: 'knockout', seats: quickSeats(mine.current), difficulty: 'normal' }));
    });

  const players = ticket?.players ?? [];
  const max = ticket?.max ?? 6;
  const left = ticket ? Math.max(0, Math.ceil((ticket.startsAt - now) / 1000)) : null;
  const me = players.find((p) => p.you);

  let body;
  if (ticket?.status === 'expired') {
    body = (
      <Card className="empty">
        <Icon name="clock" size={40} />
        <p>{ticket.message ?? 'Not enough players online right now. Play against the computer or invite your friends.'}</p>
        <div className="row">
          <Button variant="brass" icon="play" onClick={computer}>
            Play vs computer
          </Button>
          <Button icon="users" onClick={() => replace('room')}>
            Invite friends
          </Button>
        </div>
        <Button variant="ghost" onClick={() => (setTicket(null), setAttempt((a) => a + 1))}>
          Search again
        </Button>
      </Card>
    );
  } else if (error && !ticket) {
    body = (
      <Offline message={error} onRetry={() => setAttempt((a) => a + 1)}>
        <Button variant="brass" onClick={computer}>
          Play vs computer
        </Button>
      </Offline>
    );
  } else {
    body = (
      <div className="stack center">
        <Card tone="night" className="countdown">
          <strong className="bb-display bb-num">{left === null ? '-' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}</strong>
          <span>
            {players.length} of {max} captains. Starts with at least {ticket?.needed ?? 4}.
          </span>
        </Card>
        <ol className="slots">
          {Array.from({ length: max }, (_, i) => {
            const p = players[i];
            return (
              <li key={i} className={p ? 'slot slot-full' : 'slot'}>
                {p ? <TeamBadge team={p} size={44} /> : <span className="slot-wait" />}
                <strong>{p ? p.name : 'Waiting'}</strong>
                <small>{p ? (p.you ? (p.ready ? 'You, ready' : 'You') : p.ready ? 'Ready' : 'Joined') : ''}</small>
              </li>
            );
          })}
        </ol>
        {error && <p className="hint" data-bad>{error}</p>}
      </div>
    );
  }

  return (
    <Screen
      wide
      title="Finding players"
      footer={
        ticket?.status === 'expired' || (error && !ticket) ? undefined : (
          <>
            <Button onClick={() => go('home')}>Leave</Button>
            <Button
              variant="brass"
              icon="check"
              disabled={!me || me.ready}
              onClick={() => void api().post<Ticket>('/play/queue/ready').then(handle, (e) => setError(errorText(e)))}
            >
              {me?.ready ? 'Ready' : 'Start early'}
            </Button>
          </>
        )
      }
    >
      {body}
      {newGameDialog}
    </Screen>
  );
}
