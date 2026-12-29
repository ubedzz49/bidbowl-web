import { useEffect, useState } from 'react';
import { formatOvers, type Awards as AwardsData, type PlayerTotals } from '@bidbowl/engine';
import { Button, Card, Icon, Portrait, Tabs, TeamBadge } from '../ui';
import { PlayerRow, Price, TeamName, type Ctl } from './common';
import { gameplayStop, haptic, play } from './lib/fx';
import { money, player, plural } from './lib/text';

const figures = (t: PlayerTotals): string =>
  [t.balls ? `${t.runs} runs` : '', t.ballsBowled ? `${plural(t.wickets, 'wicket')} in ${formatOvers(t.ballsBowled)} ov` : ''].filter(Boolean).join(', ') || 'Did not get a go';

function Buys({ ctl, list }: { ctl: Ctl; list: PlayerTotals[] }) {
  return (
    <ul className="g-list">
      {list.map((t) => (
        <li key={t.playerId}>
          <PlayerRow
            id={t.playerId}
            teamColor={ctl.view.teams[t.seat]!.color}
            note={<span className="g-temper">{figures(t)}</span>}
            right={
              <span className="g-fig">
                <Price lakhs={t.price} />
                <TeamBadge team={ctl.view.teams[t.seat]!} size={18} />
              </span>
            }
          />
        </li>
      ))}
      {!list.length && <li className="g-empty">Nobody to show.</li>}
    </ul>
  );
}

function Star({ ctl, label, t, stat }: { ctl: Ctl; label: string; t: PlayerTotals; stat: string }) {
  return (
    <div className="g-star">
      <Portrait playerId={t.playerId} size={52} teamColor={ctl.view.teams[t.seat]!.color} />
      <span>
        <span className="g-label">{label}</span>
        <b className="g-ellipsis">{player(t.playerId).name}</b>
        <span className="g-temper">{stat}</span>
      </span>
    </div>
  );
}

export function Awards({ ctl, awards, onHome, onRematch }: { ctl: Ctl; awards: AwardsData; onHome(): void; onRematch?: () => void }) {
  const [tab, setTab] = useState<'stars' | 'best' | 'flop' | 'table'>('stars');
  const champion = ctl.view.teams[awards.champion]!;
  const mine = ctl.local.includes(awards.champion);
  useEffect(() => {
    play(mine || !ctl.local.length ? 'win' : 'lose');
    haptic(mine ? 'success' : 'tap');
    gameplayStop();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const podium = [awards.ranking[1], awards.ranking[0], awards.ranking[2]];
  return (
    <div className="g-screen g-awards">
      <div className="g-confetti" aria-hidden>
        {Array.from({ length: 28 }, (_, i) => (
          <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 9) * 0.23}s`, background: [champion.color, 'var(--brass)', 'var(--cream)'][i % 3] }} />
        ))}
      </div>
      <header className="g-head g-awards-head">
        <h1 className="bb-display">{mine ? 'Champions, that is you' : `${champion.name} are champions`}</h1>
      </header>
      <div className="g-awards-body">
        <div className="g-podium">
          {podium.map((seat, i) =>
            seat === undefined ? null : (
              <div key={seat} className={`g-step g-step-${[2, 1, 3][i]}`}>
                {i === 1 && <Icon name="crown" size={30} className="g-crown" />}
                <TeamBadge team={ctl.view.teams[seat]!} size={i === 1 ? 64 : 44} />
                <span className="g-step-name">{ctl.view.teams[seat]!.name}</span>
                <span className="g-step-block bb-display">{[2, 1, 3][i]}</span>
              </div>
            ),
          )}
        </div>
        <Card className="g-awards-card">
          <Tabs
            tabs={[
              { id: 'stars', label: 'Stars' },
              { id: 'best', label: 'Best buys' },
              { id: 'flop', label: 'Flops' },
              { id: 'table', label: 'Ranking' },
            ]}
            value={tab}
            onChange={setTab}
          />
          <div className="g-scroll">
            {tab === 'stars' && (
              <div className="g-stars">
                <Star ctl={ctl} label="Player of the tournament" t={awards.playerOfTournament} stat={figures(awards.playerOfTournament)} />
                <Star ctl={ctl} label="Most runs" t={awards.topScorer} stat={`${awards.topScorer.runs} runs off ${awards.topScorer.balls}`} />
                <Star ctl={ctl} label="Most wickets" t={awards.topWickets} stat={`${plural(awards.topWickets.wickets, 'wicket')}, ${awards.topWickets.conceded} runs given`} />
              </div>
            )}
            {tab === 'best' && <Buys ctl={ctl} list={awards.bestBuys} />}
            {tab === 'flop' && <Buys ctl={ctl} list={awards.flopBuys} />}
            {tab === 'table' && (
              <ol className="g-list g-ranking">
                {awards.ranking.map((seat, i) => (
                  <li key={seat} className={ctl.local.includes(seat) ? 'g-mine' : undefined}>
                    <b className="bb-num">{i + 1}</b>
                    <TeamName team={ctl.view.teams[seat]!} size={22} />
                    <span className="bb-num g-temper">{money(ctl.view.teams[seat]!.purse)} unspent</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </Card>
      </div>
      <footer className="g-foot">
        {onRematch && (
          <Button variant="brass" size="lg" icon="refresh" data-testid="rematch" onClick={onRematch}>
            Rematch
          </Button>
        )}
        <Button size="lg" icon="home" data-testid="home" onClick={onHome}>
          Home
        </Button>
      </footer>
    </div>
  );
}
