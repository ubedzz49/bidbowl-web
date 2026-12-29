import { useEffect } from 'react';
import type { MatchState } from '@bidbowl/engine';
import { Button, Card } from '../ui';
import { TeamName, Waiting, Countdown, type Ctl } from './common';
import { play } from './lib/fx';

export function Toss({ ctl, match }: { ctl: Ctl; match: MatchState }) {
  const winner = ctl.view.teams[match.tossWinner!]!;
  const mine = ctl.local.includes(winner.seat);
  useEffect(() => play('coin'), [match.id]);
  const choose = (choice: 'bat' | 'bowl') => ctl.session.send({ type: 'TOSS_CHOICE', matchId: match.id, seat: winner.seat, choice });
  return (
    <div className="g-screen g-center">
      <Card className="g-toss">
        <div className="g-toss-teams">
          <TeamName team={ctl.view.teams[match.home]!} size={28} />
          <span>v</span>
          <TeamName team={ctl.view.teams[match.away]!} size={28} />
        </div>
        <div className="g-coin" aria-hidden>
          <span className="bb-display">B&amp;B</span>
        </div>
        <h1 className="bb-display">{winner.name} won the toss</h1>
        {mine ? (
          <div className="g-toss-buttons">
            <Button variant="brass" size="lg" data-testid="toss-bat" onClick={() => choose('bat')}>
              Bat first
            </Button>
            <Button variant="turf" size="lg" data-testid="toss-bowl" onClick={() => choose('bowl')}>
              Bowl first
            </Button>
            <Countdown endsAt={match.deadline} now={ctl.session.now} />
          </div>
        ) : (
          <Waiting ctl={ctl} seats={[winner.seat]} what="to choose" deadline={match.deadline} />
        )}
      </Card>
    </div>
  );
}
