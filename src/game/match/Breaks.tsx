/** Over break, innings break and the result: the moments the match stops to breathe. */
import { useState, type ReactNode } from 'react';
import { impactOptions, type MatchState } from '@bidbowl/engine';
import { Button, Card, Modal, Portrait, Tabs } from '../../ui';
import { Countdown, PlayerRow, type Ctl } from '../common';
import { ballLabel, bowlAt, chase, overBalls } from '../lib/match';
import { player, plural } from '../lib/text';
import { Scorecard, Scorecards } from './Scorecard';

export function Balls({ balls }: { balls: { n: number; runs: number; wicket: unknown }[] }) {
  return (
    <span className="g-balls" aria-label="This over">
      {balls.map((b) => (
        <span key={b.n} className={`g-ball ${b.wicket ? 'g-ball-w' : b.runs >= 4 ? `g-ball-${b.runs}` : ''}`}>
          {ballLabel(b as Parameters<typeof ballLabel>[0])}
        </span>
      ))}
    </span>
  );
}

function Impact({ ctl, match }: { ctl: Ctl; match: MatchState }) {
  const [seat, setSeat] = useState<number | null>(null);
  const [out, setOut] = useState<number | null>(null);
  const eligible = ctl.local.filter((s) => (s === match.home || s === match.away) && impactOptions(ctl.view, match.id, s).length);
  const options = seat === null ? [] : impactOptions(ctl.view, match.id, seat);
  const inIds = options.find((o) => o.outId === out)?.inIds ?? [];
  const close = () => {
    setSeat(null);
    setOut(null);
    ctl.session.resume?.();
  };
  return (
    <>
      {eligible.map((s) => (
        <Button
          key={s}
          size="sm"
          variant="turf"
          data-testid="impact"
          onClick={() => {
            ctl.session.pause?.();
            setSeat(s);
          }}
        >
          Impact player{eligible.length > 1 ? `: ${ctl.view.teams[s]!.name}` : ''}
        </Button>
      ))}
      <Modal open={seat !== null} title={out === null ? 'Who goes off?' : 'Who comes on?'} onClose={close}>
        <p className="g-summary">One swap per match, only at a break.</p>
        <ul className="g-list">
          {(out === null ? options.map((o) => o.outId) : inIds).map((id) => (
            <li key={id}>
              <PlayerRow
                id={id}
                onClick={() => {
                  if (out === null) return setOut(id);
                  ctl.session.send({ type: 'IMPACT_SWAP', matchId: match.id, seat: seat!, outId: out, inId: id });
                  close();
                }}
              />
            </li>
          ))}
        </ul>
        {out !== null && (
          <Button size="sm" onClick={() => setOut(null)}>
            Back
          </Button>
        )}
      </Modal>
    </>
  );
}

/** Offline the player moves on; online the clock does, and says so. */
function Next({ ctl, match, label }: { ctl: Ctl; match: MatchState; label: string }) {
  const counting = match.deadline !== null && (
    <p className="g-waiting">
      {label} in <Countdown endsAt={match.deadline} now={ctl.session.now} />
    </p>
  );
  if (!ctl.offline) return <>{counting}</>;
  return (
    <>
      {counting}
      <Button variant="brass" size="lg" data-testid="continue" onClick={() => ctl.session.send({ type: 'CONTINUE', matchId: match.id })}>
        {label}
      </Button>
    </>
  );
}

const Panel = ({ title, children, foot }: { title: ReactNode; children: ReactNode; foot: ReactNode }) => (
  <div className="g-break">
    <Card className="g-break-card">
      <h2 className="bb-display">{title}</h2>
      <div className="g-break-body">{children}</div>
      <div className="g-foot">{foot}</div>
    </Card>
  </div>
);

export function OverBreak({ ctl, match }: { ctl: Ctl; match: MatchState }) {
  const inn = match.innings[match.current]!;
  const balls = overBalls(inn.balls, inn.balls.length, false);
  const last = balls.at(-1);
  const figures = last ? bowlAt(inn.balls, inn.balls.length, last.bowlerId) : null;
  const need = chase(inn, { runs: inn.runs, wickets: inn.wickets, balls: inn.legalBalls });
  return (
    <Panel
      title={`End of over ${(last?.over ?? 0) + 1}`}
      foot={
        <>
          <Impact ctl={ctl} match={match} />
          <Next ctl={ctl} match={match} label="Next over" />
        </>
      }
    >
      <Balls balls={balls} />
      <p className="g-big bb-num">
        {inn.runs}/{inn.wickets}
      </p>
      <p>
        <b>{plural(balls.reduce((a, b) => a + b.runs, 0), 'run')}</b> in the over
        {last && figures ? `. ${player(last.bowlerId).name}: ${figures.wickets} for ${figures.runs}` : ''}
      </p>
      {need && (
        <p>
          {ctl.view.teams[inn.battingSeat]!.name} need {need.need} from {need.ballsLeft} balls
        </p>
      )}
      <ol className="g-commentary">
        {[...balls].reverse().map((b) => (
          <li key={b.n}>
            <b>
              {b.over}.{b.ballInOver}
            </b>
            {player(b.bowlerId).name} to {player(b.strikerId).name}, {b.wicket ? 'out' : b.runs === 0 ? 'no run' : plural(b.runs, 'run')}
          </li>
        ))}
      </ol>
    </Panel>
  );
}

export function InningsBreak({ ctl, match }: { ctl: Ctl; match: MatchState }) {
  const first = match.innings[0]!;
  const chasing = ctl.view.teams[first.bowlingSeat]!;
  const overs = match.innings[1]?.maxOvers ?? first.maxOvers;
  return (
    <Panel
      title="Innings break"
      foot={
        <>
          <Impact ctl={ctl} match={match} />
          <Next ctl={ctl} match={match} label="Start the chase" />
        </>
      }
    >
      <p className="g-target">
        {chasing.name} need <b className="bb-num">{first.runs + 1}</b> from <b className="bb-num">{overs * 6}</b> balls
      </p>
      <Scorecard ctl={ctl} inn={first} />
    </Panel>
  );
}

export function Result({ ctl, match, onClose }: { ctl: Ctl; match: MatchState; onClose?: () => void }) {
  const [tab, setTab] = useState('0');
  const winner = ctl.view.teams[match.winner!]!;
  const star = match.playerOfMatch;
  return (
    <Panel
      title={ctl.local.includes(winner.seat) ? 'You won' : `${winner.name} won`}
      foot={
        onClose ? (
          <Button variant="brass" size="lg" onClick={onClose}>
            Close
          </Button>
        ) : (
          <Next ctl={ctl} match={match} label="Continue" />
        )
      }
    >
      <p>
        <b>{match.summary}</b>
      </p>
      {star !== null && (
        <div className="g-pom">
          <Portrait playerId={star} size={52} />
          <div>
            <span className="g-label">Player of the match</span>
            <b>{player(star).name}</b>
          </div>
        </div>
      )}
      <Tabs tabs={match.innings.map((i, n) => ({ id: String(n), label: ctl.view.teams[i.battingSeat]!.name }))} value={tab} onChange={setTab} />
      <Scorecards ctl={ctl} match={match} tab={Number(tab)} />
    </Panel>
  );
}
