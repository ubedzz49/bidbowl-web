import { useEffect, useRef, useState } from 'react';
import { ballTime, formatOvers, thrives, type BallResult, type Innings, type MatchState } from '@bidbowl/engine';
import { Button, Icon, Portrait, TeamBadge } from '../../ui';
import { type Ctl } from '../common';
import { crowd, haptic, play } from '../lib/fx';
import { ballLabel, batAt, bowlAt, chase, overBalls, runRate, scoreAt } from '../lib/match';
import { usePrefs } from '../lib/prefs';
import { MOOD_TEXT, player, surname, WICKET_TEXT } from '../lib/text';
import { Balls, InningsBreak, OverBreak, Result } from './Breaks';
import { BallControls, Picker } from './Controls';
import { Stage } from './Stage';

/** LocalSession has no speed setting; the ball time is rule data the running game reads on every ball. */
function useSpeed(ctl: Ctl) {
  const speed = usePrefs((p) => p.speed);
  if (ctl.offline) ctl.view.rules.ms.ballAnim = speed === 2 ? 1400 : 3000;
  return speed;
}

function Scoreboard({ ctl, match, inn, shown, waitingBall }: { ctl: Ctl; match: MatchState; inn: Innings; shown: number; waitingBall: boolean }) {
  const score = scoreAt(inn, shown);
  const team = ctl.view.teams[inn.battingSeat]!;
  const other = ctl.view.teams[inn.bowlingSeat]!;
  const need = chase(inn, score);
  return (
    <div className="g-score" data-testid="scoreboard">
      <TeamBadge team={team} size={34} />
      <div className="g-score-main">
        <span className="g-ellipsis g-score-team">{team.name}</span>
        <span className="g-score-runs bb-display bb-num">
          <span key={`${score.runs}-${score.wickets}`} className="g-roll">
            {score.runs}/{score.wickets}
          </span>
          <small>
            {formatOvers(score.balls)}/{inn.maxOvers} ov
          </small>
        </span>
      </div>
      <div className="g-score-side">
        {need && (need.need === 0 || need.ballsLeft === 0 || match.phase === 'result') ? (
          <>
            <b>Innings over</b>
            <span className="bb-num">Target was {inn.target}</span>
          </>
        ) : need ? (
          <>
            <b className="bb-num">
              Need {need.need} off {need.ballsLeft}
            </b>
            <span className="bb-num">
              Target {inn.target} · RRR {need.required.toFixed(1)}
            </span>
          </>
        ) : (
          <>
            <b className="bb-num">Run rate {runRate(score).toFixed(1)}</b>
            <span className="g-ellipsis">v {other.name}</span>
          </>
        )}
      </div>
      <Balls balls={overBalls(inn.balls, shown, waitingBall)} />
      {match.rainNote && <span className="g-rain">{match.rainNote}</span>}
    </div>
  );
}

function Plates({ ctl, inn, shown, ball }: { ctl: Ctl; inn: Innings; shown: number; ball: BallResult | null }) {
  const striker = ball?.strikerId ?? inn.strikerId;
  const non = ball?.nonStrikerId ?? inn.nonStrikerId;
  const bowler = ball?.bowlerId ?? inn.bowlerId;
  const f = bowler === null ? null : bowlAt(inn.balls, shown, bowler);
  const batter = (id: number | null, on: boolean) => {
    if (id === null) return null;
    const b = batAt(inn.balls, shown, id);
    return (
      <span className={on ? 'g-plate-line g-on-strike' : 'g-plate-line'}>
        <Portrait playerId={id} size={26} teamColor={ctl.view.teams[inn.battingSeat]!.color} />
        <span className="g-ellipsis">{surname(id)}</span>
        <b className="bb-num">
          {b.runs} <small>({b.balls})</small>
        </b>
      </span>
    );
  };
  return (
    <>
      <div className="g-plate g-plate-bat">
        {batter(striker, true)}
        {batter(non, false)}
        <span className="g-plate-mood">
          {MOOD_TEXT[inn.batMood]}
          {striker !== null && thrives(player(striker).batTemper, inn.batMood) && ', striker in the zone'}
        </span>
      </div>
      <div className="g-plate g-plate-bowl">
        {bowler !== null && f ? (
          <>
            <span className="g-plate-line">
              <Portrait playerId={bowler} size={26} teamColor={ctl.view.teams[inn.bowlingSeat]!.color} />
              <span className="g-ellipsis">{surname(bowler)}</span>
              <b className="bb-num">
                {f.wickets}/{f.runs} <small>({formatOvers(f.balls)})</small>
              </b>
            </span>
            <span className="g-plate-mood">
              {player(bowler).bowlStyle ?? 'pace'} · {MOOD_TEXT[inn.bowlMood]}
              {thrives(player(bowler).bowlTemper, inn.bowlMood) && ', in the zone'}
            </span>
          </>
        ) : (
          <span className="g-plate-mood">New bowler coming up</span>
        )}
      </div>
    </>
  );
}

function Outcome({ ball }: { ball: BallResult }) {
  const kind = ball.wicket ? 'w' : ball.runs >= 4 ? String(ball.runs) : 'run';
  const big = ball.wicket ? 'Out!' : ball.runs === 6 ? 'Six!' : ball.runs === 4 ? 'Four!' : ball.runs === 0 ? 'Dot ball' : `${ball.runs} run${ball.runs > 1 ? 's' : ''}`;
  const read = ball.edge === 'bat' ? 'Batter read it' : ball.edge === 'bowl' ? 'Bowler outfoxed them' : 'Even contest';
  const delivery = ball.delivery === 'good' ? 'good length' : ball.delivery === 'slower' ? 'slower ball' : ball.delivery;
  const matchup = `${ball.intent.charAt(0).toUpperCase()}${ball.intent.slice(1)} v ${delivery}`;
  return (
    <div className={`g-outcome g-outcome-${kind}`} role="status" data-testid="outcome">
      <b className="bb-display">{big}</b>
      <span>
        {ball.wicket ? `${WICKET_TEXT[ball.wicket]}. ` : ''}
        {matchup}. {read}
      </span>
    </div>
  );
}

export function Match({ ctl, match, onBack, onMenu, extra }: { ctl: Ctl; match: MatchState; onBack?: () => void; onMenu(): void; extra?: React.ReactNode }) {
  const inn = match.innings[match.current]!;
  const speed = useSpeed(ctl);
  const setPrefs = usePrefs((p) => p.set);
  const [autoPlay, setAutoPlay] = useState(false);
  const key = `${match.id}:${match.current}`;
  const total = inn.balls.length;
  const [reveal, setReveal] = useState({ key, shown: total });
  // balls that were already there when we arrived are not replayed
  if (reveal.key !== key) setReveal({ key, shown: 0 });
  const animating = match.phase === 'ballAnim';
  const shown = reveal.key !== key ? 0 : animating ? Math.min(reveal.shown, total) : total;
  const last = inn.balls[total - 1] ?? null;
  const inAir = animating && shown < total ? last : null;
  const mine = ctl.local.filter((s) => s === match.home || s === match.away);
  const durationMs = Math.max(600, ballTime(ctl.view.rules, last ?? undefined) - 200);

  useEffect(() => {
    if (!animating) setReveal({ key, shown: total });
  }, [animating, key, total]);

  const tight = inn.target !== null ? inn.target - inn.runs <= 20 : inn.legalBalls >= (inn.maxOvers - 1) * 6;
  useEffect(() => {
    crowd(match.phase === 'result' ? 3 : tight ? 2 : 1);
  }, [tight, match.phase]);
  useEffect(() => () => crowd(0), []);

  const sounded = useRef(match.phase);
  useEffect(() => {
    if (sounded.current === match.phase) return;
    sounded.current = match.phase;
    if (match.phase === 'overBreak') play('over');
    if (match.phase === 'result' && mine.length) {
      const won = mine.includes(match.winner!);
      play(won ? 'win' : 'lose');
      haptic(won ? 'success' : 'warning');
    }
  }, [match.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const onOutcome = (b: BallResult) => {
    setReveal({ key, shown: b.n });
    if (b.wicket) play('wicket');
    else if (b.runs === 6) play('six');
    else if (b.runs === 4) play('four');
    if (b.wicket || b.runs >= 4) haptic('heavy');
  };

  const paused = match.phase === 'overBreak' || match.phase === 'inningsBreak' || match.phase === 'result';
  const controls =
    match.phase === 'ball' ? (
      <BallControls ctl={ctl} match={match} inn={inn} autoPlay={autoPlay} />
    ) : match.phase === 'pickBowler' || match.phase === 'pickBatter' ? (
      <Picker ctl={ctl} match={match} inn={inn} />
    ) : null;

  return (
    <div className={`g-match g-phase-${match.phase}`}>
      <Stage ctl={ctl} match={match} inn={inn} ball={animating ? last : null} durationMs={durationMs} onContact={() => play('bat')} onOutcome={onOutcome} />
      <div className="g-hud">
        <div className="g-hud-top">
          <Scoreboard ctl={ctl} match={match} inn={inn} shown={shown} waitingBall={match.phase === 'ball' || match.phase === 'pickBowler'} />
          <div className="g-tools">
            {onBack && (
              <Button size="sm" data-testid="back-to-hub" onClick={onBack}>
                Matches
              </Button>
            )}
            {mine.length > 0 && !paused && (
              <button type="button" className="g-tool" aria-pressed={autoPlay} onClick={() => setAutoPlay(!autoPlay)} data-testid="autoplay" title="Repeat your last choice every ball">
                Auto
              </button>
            )}
            {ctl.offline && (
              <button type="button" className="g-tool" aria-pressed={speed === 2} onClick={() => setPrefs({ speed: speed === 2 ? 1 : 2 })} data-testid="speed" title="Match speed">
                {speed}x
              </button>
            )}
            {ctl.offline && !paused && (
              <button type="button" className="g-tool" data-testid="skip-innings" onClick={() => ctl.session.send({ type: 'SIM_INNINGS', matchId: match.id })} title="Play out the rest of this innings at once">
                Skip
              </button>
            )}
            {extra}
            <button type="button" className="g-tool" aria-label="Menu" onClick={onMenu} data-testid="menu">
              <Icon name="pause" size={18} />
            </button>
          </div>
        </div>
        <div className="g-hud-mid">{animating && !inAir && last && <Outcome ball={last} />}</div>
        {!paused && (
          <div className={`g-hud-bottom${controls && match.phase !== 'ball' ? ' g-picking' : ''}`}>
            <Plates ctl={ctl} inn={inn} shown={shown} ball={animating ? last : null} />
            <div className="g-controls">
              {controls ?? (
                <p className="g-waiting">
                  {inAir ? `${surname(inAir.bowlerId)} to ${surname(inAir.strikerId)}` : last ? `Last ball: ${ballLabel(last)}` : 'Here we go'}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
      {match.phase === 'overBreak' && <OverBreak ctl={ctl} match={match} />}
      {match.phase === 'inningsBreak' && <InningsBreak ctl={ctl} match={match} />}
      {match.phase === 'result' && <Result ctl={ctl} match={match} />}
    </div>
  );
}
