import { useState } from 'react';
import { Button, Card, Meter, Tabs } from '../ui';
import { Countdown, TeamName, Waiting, PlayerRow, Price, type Ctl } from './common';
import { SquadList } from './SquadViewer';
import { bestBuy, strength } from './lib/squad';

export function Squads({ ctl }: { ctl: Ctl }) {
  const { view, local, session } = ctl;
  const [seat, setSeat] = useState(local[0] ?? 0);
  const [tab, setTab] = useState<'squad' | 'compare'>('squad');
  const team = view.teams[seat]!;
  const s = strength(view, seat);
  const best = bestBuy(team.squad);
  const ready = view.ready ?? [];
  const pending = local.filter((x) => !ready.includes(x));
  const others = view.teams.filter((t) => t.control === 'human' && !t.away && !ready.includes(t.seat)).map((t) => t.seat);
  return (
    <div className="g-screen g-squads">
      <header className="g-head">
        <h1 className="bb-display">Squads are set</h1>
        <Tabs tabs={[{ id: 'squad', label: 'Squad' }, { id: 'compare', label: 'Compare teams' }]} value={tab} onChange={setTab} />
      </header>
      {tab === 'squad' ? (
        <div className="g-squads-body">
          <Card className="g-grade">
            <div className="g-chips" role="tablist">
              {view.teams.map((t) => (
                <button key={t.seat} type="button" role="tab" aria-selected={t.seat === seat} className="g-chip" onClick={() => setSeat(t.seat)}>
                  <TeamName team={t} size={20} />
                </button>
              ))}
            </div>
            <div className="g-grade-row">
              <div className="g-grade-letter bb-display" aria-label={`Squad grade ${s.grade}`}>
                {s.grade}
              </div>
              <div className="g-grade-meters">
                <label>
                  Batting <b className="bb-num">{s.batting}</b>
                  <Meter value={s.batting - 40} max={70} tone="brass" />
                </label>
                <label>
                  Bowling <b className="bb-num">{s.bowling}</b>
                  <Meter value={s.bowling - 40} max={70} tone="sky" />
                </label>
              </div>
            </div>
            {best && (
              <div className="g-best">
                <span className="g-label">Best buy so far</span>
                <PlayerRow id={best.playerId} teamColor={team.color} right={<Price lakhs={best.price} />} />
              </div>
            )}
          </Card>
          <Card className="g-scroll">
            <SquadList ctl={ctl} seat={seat} />
          </Card>
        </div>
      ) : (
        <Card className="g-scroll g-compare">
          <table className="g-table">
            <thead>
              <tr>
                <th>Team</th>
                <th>Grade</th>
                <th>Bat</th>
                <th>Bowl</th>
                <th>Left</th>
              </tr>
            </thead>
            <tbody>
              {view.teams
                .map((t) => ({ t, s: strength(view, t.seat) }))
                .sort((a, b) => b.s.overall - a.s.overall)
                .map(({ t, s }) => (
                  <tr key={t.seat} className={local.includes(t.seat) ? 'g-mine' : undefined}>
                    <td>
                      <TeamName team={t} size={20} />
                    </td>
                    <td>
                      <b>{s.grade}</b>
                    </td>
                    <td className="bb-num">{s.batting}</td>
                    <td className="bb-num">{s.bowling}</td>
                    <td className="bb-num">{t.purse >= 100 ? `${(t.purse / 100).toFixed(1)}Cr` : `${t.purse}L`}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </Card>
      )}
      <footer className="g-foot">
        {pending.length ? (
          <Button
            variant="brass"
            size="lg"
            data-testid="ready"
            onClick={() => pending.forEach((x) => session.send({ type: 'READY', seat: x }))}
          >
            {local.length > 1 ? 'Everyone ready' : 'Start the tournament'}
          </Button>
        ) : (
          <Waiting ctl={ctl} seats={others} what="to be ready" deadline={view.phaseDeadline} />
        )}
        {view.phaseDeadline !== null && pending.length > 0 && (
          <p className="g-waiting">
            Starts by itself in <Countdown endsAt={view.phaseDeadline} now={session.now} />
          </p>
        )}
      </footer>
    </div>
  );
}
