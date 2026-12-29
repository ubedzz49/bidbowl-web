import { useState } from 'react';
import type { Fixture } from '@bidbowl/engine';
import { Button, Card, Modal, Tabs, TeamBadge } from '../ui';
import { Countdown, TeamName, type Ctl } from './common';
import { ONLINE_LEAVE } from './PauseMenu';
import { SquadViewer } from './SquadViewer';
import { involves, nextFixture, stillIn } from './lib/flow';

function Side({ ctl, seat, from, won }: { ctl: Ctl; seat: number | null; from?: string; won: boolean }) {
  if (seat === null) {
    const source = ctl.view.fixtures.find((f) => f.id === from);
    return <span className="g-tbd">{source ? `Winner of ${source.label}` : 'Top two'}</span>;
  }
  return (
    <span className={won ? 'g-side g-side-won' : 'g-side'}>
      <TeamName team={ctl.view.teams[seat]!} size={20} />
    </span>
  );
}

function FixtureCard({ ctl, f, onWatch }: { ctl: Ctl; f: Fixture; onWatch(id: string): void }) {
  const { view, session, local, offline } = ctl;
  const mine = involves(f, local);
  const live = view.matches[f.id];
  const running = !!live && !live.closed;
  return (
    <Card className={`g-fixture${mine ? ' g-fixture-mine' : ''}`} data-testid={`fixture-${f.id}`}>
      <div className="g-fixture-head">
        <span>{f.label}</span>
        <span className={`g-tag g-tag-${f.status}`}>{running ? 'Live' : f.status === 'done' ? 'Done' : f.status === 'ready' ? 'Next' : 'Later'}</span>
      </div>
      <Side ctl={ctl} seat={f.home} from={f.homeFrom} won={f.winner !== null && f.winner === f.home} />
      <Side ctl={ctl} seat={f.away} from={f.awayFrom} won={f.winner !== null && f.winner === f.away} />
      {f.summary && <p className="g-fixture-sum">{f.summary}</p>}
      {running && (
        <Button size="sm" variant="turf" onClick={() => onWatch(f.id)}>
          {mine ? 'Back to my match' : 'Watch live'}
        </Button>
      )}
      {!running && live && (
        <Button size="sm" variant="ghost" onClick={() => onWatch(`card:${f.id}`)}>
          Scorecard
        </Button>
      )}
      {offline && f.status === 'ready' && (
        <div className="g-fixture-actions">
          <Button
            size="sm"
            variant={mine ? 'brass' : 'turf'}
            data-testid={`start-${f.id}`}
            onClick={() => {
              onWatch(f.id);
              session.send({ type: 'START_MATCH', matchId: f.id });
            }}
          >
            {mine ? 'Play' : 'Watch'}
          </Button>
          <Button size="sm" data-testid={`sim-${f.id}`} onClick={() => session.send({ type: 'SIM_MATCH', matchId: f.id })}>
            Skip
          </Button>
        </div>
      )}
    </Card>
  );
}

function Table({ ctl }: { ctl: Ctl }) {
  return (
    <Card className="g-league">
      <table className="g-table">
        <thead>
          <tr>
            <th>Team</th>
            <th>P</th>
            <th>W</th>
            <th>L</th>
            <th>Pts</th>
            <th>NRR</th>
          </tr>
        </thead>
        <tbody>
          {ctl.view.table.map((r) => (
            <tr key={r.seat} className={ctl.local.includes(r.seat) ? 'g-mine' : undefined}>
              <td>
                <TeamName team={ctl.view.teams[r.seat]!} size={20} />
              </td>
              <td className="bb-num">{r.played}</td>
              <td className="bb-num">{r.won}</td>
              <td className="bb-num">{r.lost}</td>
              <td className="bb-num">
                <b>{r.points}</b>
              </td>
              <td className="bb-num">
                {r.nrr > 0 ? '+' : ''}
                {r.nrr.toFixed(2)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

export function Tournament({ ctl, onWatch, onLeave }: { ctl: Ctl; onWatch(id: string): void; onLeave(): void }) {
  const { view, local, offline, session } = ctl;
  const league = view.rules.tournament === 'league';
  const [tab, setTab] = useState<'table' | 'fixtures'>('fixtures');
  const [leaving, setLeaving] = useState(false);
  const [squadOf, setSquadOf] = useState<number | null>(null);
  const next = nextFixture(view, local);
  const alive = local.filter((s) => stillIn(view, s));
  const liveOthers = view.fixtures.filter((f) => view.matches[f.id] && !view.matches[f.id]!.closed);
  const rounds = [...new Set(view.fixtures.map((f) => f.round))];
  const ready = view.fixtures.filter((f) => f.status === 'ready');
  const mineNext = next && involves(next, local);
  const stage = (round: number) => {
    const inRound = view.fixtures.filter((f) => f.round === round);
    return league ? (inRound[0]!.label === 'Final' ? 'Final' : `Round ${round + 1}`) : inRound[0]!.label.replace(/ \d+$/, 's');
  };
  const deadline = liveOthers.map((f) => view.matches[f.id]!.deadline).find((d) => d !== null) ?? null;

  return (
    <div className="g-screen g-tour">
      <header className="g-head">
        <h1 className="bb-display">{league ? 'League' : 'Knockout'}</h1>
        {league && <Tabs tabs={[{ id: 'fixtures', label: 'Matches' }, { id: 'table', label: 'Table' }]} value={tab} onChange={setTab} />}
        <span className="g-head-actions">
          <Button size="sm" icon="users" onClick={() => setSquadOf(local[0] ?? 0)}>
            Squads
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setLeaving(true)}>
            Leave
          </Button>
        </span>
      </header>
      <div className="g-cta">
        {local.length > 0 && alive.length === 0 && <p>You are out of the running.</p>}
        {offline && next && (
          <>
            <Button
              variant="brass"
              size="lg"
              data-testid="next-match"
              onClick={() => {
                onWatch(next.id);
                session.send({ type: 'START_MATCH', matchId: next.id });
              }}
            >
              {mineNext ? `Play ${next.label}` : `Watch ${next.label}`}
            </Button>
            {!mineNext && (
              <Button size="lg" data-testid="skip-all" onClick={() => ready.forEach((f) => session.send({ type: 'SIM_MATCH', matchId: f.id }))}>
                Skip {ready.length > 1 ? 'the round' : 'it'}
              </Button>
            )}
          </>
        )}
        {!offline && (
          <p className="g-waiting" role="status">
            <span className="g-dots" aria-hidden />
            {liveOthers.length ? `Next round starts when ${liveOthers.map((f) => f.label).join(' and ')} finish` : 'Setting up the next match'}
            <Countdown endsAt={deadline} now={session.now} />
          </p>
        )}
      </div>
      {league && tab === 'table' ? (
        <div className="g-tour-body">
          <Table ctl={ctl} />
        </div>
      ) : (
        <div className={`g-tour-body ${league ? 'g-rounds-list' : 'g-bracket'}`}>
          {rounds.map((round) => (
            <section key={round}>
              <h3>{stage(round)}</h3>
              <div className="g-round-cards">
                {view.fixtures
                  .filter((f) => f.round === round)
                  .map((f) => (
                    <FixtureCard key={f.id} ctl={ctl} f={f} onWatch={onWatch} />
                  ))}
              </div>
            </section>
          ))}
          {!league && (
            <section className="g-cup" aria-hidden>
              <TeamBadge team={{ name: 'Cup', color: '#e8ae3c', emblem: 'crown' }} size={56} />
              <span>Cup</span>
            </section>
          )}
        </div>
      )}
      <Modal
        open={leaving}
        title="Leave this game?"
        onClose={() => setLeaving(false)}
        footer={
          <>
            <Button onClick={() => setLeaving(false)}>Stay</Button>
            <Button variant="leather" data-testid="leave-confirm" onClick={onLeave}>
              Leave
            </Button>
          </>
        }
      >
        <p>{offline ? 'Your game is saved. You can continue it from the home screen.' : ONLINE_LEAVE}</p>
      </Modal>
      <SquadViewer ctl={ctl} seat={squadOf} onClose={() => setSquadOf(null)} />
    </div>
  );
}
