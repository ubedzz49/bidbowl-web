import { useEffect, useState } from 'react';
import { Card, Icon, Tabs } from '../ui';
import { Screen } from '../app/layout';
import { syncCareer } from '../app/cloud';
import { platform } from '../platform';
import { ACHIEVEMENTS, useCareer } from '../store/career';

export default function Career() {
  const c = useCareer((s) => s.career);
  const [tab, setTab] = useState<'awards' | 'history'>('awards');
  useEffect(() => {
    void platform()
      .loadItem('auth')
      .then((a) => (a ? syncCareer() : undefined));
  }, []);
  const stats = [
    ['Tournaments', c.games],
    ['Titles', c.titles],
    ['Matches won', c.wins],
    ['Matches lost', c.losses],
    ['Best finish', c.bestRank ?? '-'],
  ] as const;
  const unlocked = ACHIEVEMENTS.filter((a) => c.achievements[a.id]).length;

  return (
    <Screen wide title="Career">
      <div className="stack">
        <div className="stats">
          {stats.map(([label, value]) => (
            <Card key={label} tone="night">
              <strong className="bb-display bb-num">{value}</strong>
              <small>{label}</small>
            </Card>
          ))}
        </div>
        <Tabs
          tabs={[
            { id: 'awards', label: `Achievements ${unlocked}/${ACHIEVEMENTS.length}` },
            { id: 'history', label: 'History' },
          ]}
          value={tab}
          onChange={setTab}
        />
        {tab === 'awards' ? (
          <ul className="achievements">
            {ACHIEVEMENTS.map((a) => (
              <li key={a.id} data-done={!!c.achievements[a.id]}>
                <span>
                  <Icon name={c.achievements[a.id] ? 'trophy' : 'lock'} size={24} />
                </span>
                <div>
                  <strong>{a.name}</strong>
                  <small>{a.text}</small>
                </div>
              </li>
            ))}
          </ul>
        ) : c.history.length === 0 ? (
          <Card className="empty">
            <Icon name="clock" size={36} />
            <p>Nothing here yet. Finish a tournament and it shows up.</p>
          </Card>
        ) : (
          <ul className="list">
            {c.history.map((h) => (
              <li key={h.at}>
                <strong className="bb-display rank">{h.rank}</strong>
                <span>
                  <strong>{h.team}</strong>
                  <small>
                    {h.format}, {h.teams} teams, {new Date(h.at).toLocaleDateString()}
                  </small>
                </span>
                <span className="bb-num">
                  {h.wins} won, {h.losses} lost
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Screen>
  );
}
