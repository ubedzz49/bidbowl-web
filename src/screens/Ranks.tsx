import { useEffect, useState } from 'react';
import { Button, Card, Icon, Tabs } from '../ui';
import type { Leaderboard, LeaderRow } from '../api/types';
import { Offline, Screen } from '../app/layout';
import { useNav } from '../app/nav';
import { api, errorText } from '../app/services';
import { platform } from '../platform';

const Row = ({ r, you }: { r: LeaderRow; you?: boolean }) => (
  <li data-you={you}>
    <strong className="bb-display rank">{r.rank}</strong>
    <span>
      <strong>{r.name}</strong>
      <small>
        {r.titles} titles in {r.games} games
      </small>
    </span>
    <span className="bb-num points">{r.points}</span>
  </li>
);

export default function Ranks() {
  const go = useNav((s) => s.go);
  const [period, setPeriod] = useState<'week' | 'all'>('week');
  const [board, setBoard] = useState<Leaderboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setBoard(null);
    setError(null);
    void platform()
      .loadItem('auth')
      // signed in players also get their own row
      .then((a) => api().get<Leaderboard>(`/stats/leaderboard?period=${period}`, { public: !a }))
      .then((b) => alive && setBoard(b))
      .catch((e) => alive && setError(errorText(e)));
    return () => void (alive = false);
  }, [period, attempt]);

  return (
    <Screen title="Ranks">
      <div className="stack">
        <Tabs
          tabs={[
            { id: 'week', label: 'This week' },
            { id: 'all', label: 'All time' },
          ]}
          value={period}
          onChange={setPeriod}
        />
        {error ? (
          <Offline message={error} onRetry={api().enabled ? () => setAttempt((a) => a + 1) : undefined}>
            <Button onClick={() => go('career')}>See your career</Button>
          </Offline>
        ) : !board ? (
          <p className="empty">Fetching the table</p>
        ) : board.rows.length === 0 ? (
          <Card className="empty">
            <Icon name="trophy" size={36} />
            <p>No results yet. Win an online tournament to top the table.</p>
          </Card>
        ) : (
          <ul className="list">
            {board.rows.map((r) => (
              <Row key={r.userId} r={r} you={r.userId === board.you?.userId} />
            ))}
            {board.you && !board.rows.some((r) => r.userId === board.you!.userId) && <Row r={board.you} you />}
          </ul>
        )}
      </div>
    </Screen>
  );
}
