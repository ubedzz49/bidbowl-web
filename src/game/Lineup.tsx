import { useState } from 'react';
import { suggestLineup, validateLineup, type MatchState } from '@bidbowl/engine';
import { Button, Card, Icon, RoleIcon, Portrait } from '../ui';
import { Countdown, PassCover, PlayerRow, TeamName, Waiting, type Ctl } from './common';
import { move, toggle } from './lib/lineup';
import { player } from './lib/text';

function Editor({ ctl, match, seat }: { ctl: Ctl; match: MatchState; seat: number }) {
  const { view, session } = ctl;
  const team = view.teams[seat]!;
  const size = view.rules.xiSize;
  const [order, setOrder] = useState<number[]>(() => suggestLineup(view, seat));
  const [drag, setDrag] = useState<number | null>(null);
  const check = validateLineup(view, seat, order);
  const bench = team.squad.map((e) => e.playerId).filter((id) => !order.includes(id));
  const chosen = order.map(player);
  const bowlers = chosen.filter((p) => p.role === 'BOWL' || p.role === 'AR').length;
  const overseas = chosen.filter((p) => p.overseas).length;
  const message = order.length < size ? `Pick ${size - order.length} more` : check.ok ? 'Good to go' : check.reason;
  const other = match.home === seat ? match.away : match.home;
  return (
    <div className="g-screen g-lineup" data-coach="lineup">
      <header className="g-head">
        <h1 className="bb-display">Pick your {size}</h1>
        <span className="g-head-vs">
          <TeamName team={team} size={20} /> v <TeamName team={view.teams[other]!} size={20} />
        </span>
        <Countdown endsAt={match.deadline} now={session.now} />
      </header>
      <div className="g-lineup-body">
        <Card className="g-scroll g-xi">
          <h3>Batting order</h3>
          <ol className="g-list" data-testid="xi">
            {order.map((id, i) => (
              <li
                key={id}
                draggable
                onDragStart={() => setDrag(i)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => drag !== null && setOrder(move(order, drag, i))}
                className="g-xi-item"
              >
                <PlayerRow id={id} index={i + 1} teamColor={team.color} />
                <span className="g-move">
                  <button type="button" aria-label={`Move ${player(id).name} up`} disabled={i === 0} onClick={() => setOrder(move(order, i, i - 1))}>
                    <Icon name="back" size={16} className="g-up" />
                  </button>
                  <button type="button" aria-label={`Move ${player(id).name} down`} disabled={i === order.length - 1} onClick={() => setOrder(move(order, i, i + 1))}>
                    <Icon name="back" size={16} className="g-down" />
                  </button>
                  <button type="button" aria-label={`Drop ${player(id).name}`} onClick={() => setOrder(toggle(order, id, size))}>
                    <Icon name="close" size={16} />
                  </button>
                </span>
              </li>
            ))}
          </ol>
        </Card>
        <Card className="g-scroll g-bench">
          <h3>Bench</h3>
          {bench.length === 0 && <p className="g-empty">Everyone is playing.</p>}
          <ul className="g-list">
            {bench.map((id) => (
              <li key={id}>
                <button type="button" className="g-bench-item" disabled={order.length >= size} onClick={() => setOrder(toggle(order, id, size))} data-testid="bench-player">
                  <Portrait playerId={id} size={32} teamColor={team.color} />
                  <span className="g-ellipsis">{player(id).name}</span>
                  <RoleIcon role={player(id).role} size={14} />
                  <Icon name="plus" size={16} />
                </button>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <footer className="g-foot">
        <p className={check.ok ? 'g-check g-check-ok' : 'g-check'} role="status">
          {message}
          <span className="bb-num">
            {' '}
            · {bowlers}/{view.rules.minBowlersXi} bowlers · {overseas}/{view.rules.maxOverseasXi} overseas
          </span>
        </p>
        <Button onClick={() => setOrder(suggestLineup(view, seat))}>Suggest</Button>
        <Button variant="brass" size="lg" disabled={!check.ok} data-testid="lock-lineup" onClick={() => session.send({ type: 'SET_LINEUP', matchId: match.id, seat, order })}>
          Lock line-up
        </Button>
      </footer>
    </div>
  );
}

export function Lineup({ ctl, match }: { ctl: Ctl; match: MatchState }) {
  const todo = ctl.local.filter((s) => match.waitingOn.includes(s));
  const shared = ctl.local.filter((s) => s === match.home || s === match.away).length > 1;
  const [shown, setShown] = useState<number | null>(null);
  const seat = todo[0];
  if (seat === undefined) {
    return (
      <div className="g-screen g-center">
        <Card className="g-wait-card">
          <Icon name="lock" size={40} />
          <h1 className="bb-display">Line-up locked</h1>
          <Waiting ctl={ctl} seats={match.waitingOn} what="to pick a side" deadline={match.deadline} />
        </Card>
      </div>
    );
  }
  if (shared && shown !== seat) return <PassCover team={ctl.view.teams[seat]!} what="Pick your line-up in secret" onReady={() => setShown(seat)} />;
  return <Editor key={seat} ctl={ctl} match={match} seat={seat} />;
}
