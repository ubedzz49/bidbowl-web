/** Intents, deliveries, and the sheets for picking the next bowler or batter. */
import { useEffect, useRef, useState } from 'react';
import { DELIVERIES, INTENTS, eligibleBatters, eligibleBowlers, matchupHint, thrives, type BatIntent, type Delivery, type Innings, type MatchState } from '@bidbowl/engine';
import { Card, RoleIcon } from '../../ui';
import { Countdown, PassCover, PlayerRow, TeamName, Waiting, type Ctl } from '../common';
import { haptic, play } from '../lib/fx';
import { usePrefs } from '../lib/prefs';
import { bowlAt } from '../lib/match';
import { DELIVERY_NAME, INTENT_NAME, INTENT_NOTE, MOOD_TEXT, player, TEMPER_TEXT } from '../lib/text';
import { TimingBar } from './TimingBar';

interface Common {
  ctl: Ctl;
  match: MatchState;
  inn: Innings;
}

const lower = (s: string) => s.toLowerCase();
const hintFor = (intent: BatIntent): string => {
  const beats = DELIVERIES.find((d) => matchupHint(intent, d) === 'bat');
  const loses = DELIVERIES.find((d) => matchupHint(intent, d) === 'bowl');
  return `Beats ${lower(DELIVERY_NAME[beats!])}, loses to ${lower(DELIVERY_NAME[loses!])}`;
};
const hintAgainst = (d: Delivery): string => {
  const beats = INTENTS.find((i) => matchupHint(i, d) === 'bowl');
  const loses = INTENTS.find((i) => matchupHint(i, d) === 'bat');
  return `Beats ${lower(INTENT_NAME[beats!])}, loses to ${lower(INTENT_NAME[loses!])}`;
};

function Choice({ n, label, note, hint, pips, total, disabled, onClick, testid }: {
  n: number;
  label: string;
  note: string;
  hint: string;
  pips?: number;
  total?: number;
  disabled?: boolean;
  onClick(): void;
  testid: string;
}) {
  return (
    <button type="button" className="g-choice" disabled={disabled} onClick={onClick} data-testid={testid} title={`${note}. ${hint}`}>
      <kbd>{n}</kbd>
      <b>{label}</b>
      <span className="g-choice-hint">{hint}</span>
      {pips !== undefined && (
        <span className="g-pips" aria-label={`${pips} left`}>
          {total! <= 8 ? Array.from({ length: total! }, (_, i) => <i key={i} className={i < pips ? 'on' : undefined} />) : <small>{pips} left</small>}
        </span>
      )}
    </button>
  );
}

function Side({ ctl, match, inn, seat, batting, keys, split }: Common & { seat: number; batting: boolean; keys: boolean; split: boolean }) {
  const { session, view } = ctl;
  const autoTiming = usePrefs((p) => p.autoTiming);
  const speed = usePrefs((p) => p.speed);
  const [swinging, setSwinging] = useState<BatIntent | null>(null);
  const quota = Math.floor((inn.maxOvers * 6) / 5);
  const send = (choice: BatIntent | Delivery, timing?: number) => {
    haptic('tap');
    play('tap');
    if (batting) session.send({ type: 'BAT_CHOICE', matchId: match.id, seat, intent: choice as BatIntent, ...(timing === undefined ? {} : { timing }) });
    else session.send({ type: 'BOWL_CHOICE', matchId: match.id, seat, delivery: choice as Delivery });
  };
  const pick = (choice: BatIntent | Delivery) => {
    if (batting && ctl.offline && !autoTiming) setSwinging(choice as BatIntent);
    else send(choice);
  };
  const out = (i: BatIntent) => (i === 'slog' && inn.slogLeft <= 0) || (i === 'defend' && inn.defendLeft <= 0);
  const list: readonly string[] = batting ? INTENTS : DELIVERIES;

  const latest = useRef({ pick, swinging });
  latest.current = { pick, swinging };
  useEffect(() => {
    if (!keys) return;
    const onKey = (e: KeyboardEvent) => {
      const i = Number(e.key) - 1;
      const choice = list[i];
      if (!choice || e.repeat || latest.current.swinging || document.querySelector('[aria-modal="true"], .g-cover')) return;
      if (batting && out(choice as BatIntent)) return play('error');
      latest.current.pick(choice as BatIntent);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (swinging) {
    return (
      <div className="g-side-choices">
        <p className="g-ask">
          {INTENT_NAME[swinging]}. Time your shot.
        </p>
        <TimingBar sweepMs={speed === 2 ? 600 : 900} onTap={(v) => send(swinging, v)} onCancel={() => setSwinging(null)} />
      </div>
    );
  }
  return (
    <div className="g-side-choices" data-coach={batting ? 'intents' : 'deliveries'}>
      <p className="g-ask">
        {split && <TeamName team={view.teams[seat]!} size={16} />}
        {batting ? 'Your shot' : 'Your delivery'}
        <Countdown endsAt={match.deadline} now={session.now} />
      </p>
      <div className="g-choices">
        {batting
          ? INTENTS.map((i, n) => (
              <Choice
                key={i}
                n={n + 1}
                testid={`intent-${i}`}
                label={INTENT_NAME[i]}
                note={INTENT_NOTE[i]}
                hint={hintFor(i)}
                pips={i === 'slog' ? inn.slogLeft : i === 'defend' ? inn.defendLeft : undefined}
                total={quota}
                disabled={out(i)}
                onClick={() => pick(i)}
              />
            ))
          : DELIVERIES.map((d, n) => (
              <Choice key={d} n={n + 1} testid={`delivery-${d}`} label={DELIVERY_NAME[d]} note={DELIVERY_NAME[d]} hint={hintAgainst(d)} onClick={() => pick(d)} />
            ))}
      </div>
    </div>
  );
}

export function BallControls({ ctl, match, inn, autoPlay }: Common & { autoPlay: boolean }) {
  const hidden = usePrefs((p) => p.hiddenChoices);
  const [shownFor, setShownFor] = useState('');
  const todo = ctl.local.filter((s) => match.waitingOn.includes(s));
  const shared = ctl.local.filter((s) => s === match.home || s === match.away).length > 1;
  const ball = `${match.id}:${match.current}:${inn.balls.length}`;

  // auto-play repeats each captain's last call
  useEffect(() => {
    if (!autoPlay || !todo.length) return;
    const t = setTimeout(() => {
      for (const seat of todo) {
        if (seat === inn.battingSeat) {
          let intent = match.lastIntent[seat] ?? 'rotate';
          if ((intent === 'slog' && inn.slogLeft <= 0) || (intent === 'defend' && inn.defendLeft <= 0)) intent = 'rotate';
          ctl.session.send({ type: 'BAT_CHOICE', matchId: match.id, seat, intent });
        } else ctl.session.send({ type: 'BOWL_CHOICE', matchId: match.id, seat, delivery: match.lastDelivery[seat] ?? 'good' });
      }
    }, 500);
    return () => clearTimeout(t);
  }, [autoPlay, ball, todo.join()]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!todo.length) return <Waiting ctl={ctl} seats={match.waitingOn} what="to choose" deadline={match.deadline} />;
  if (autoPlay) return <p className="g-waiting">Auto-play is on</p>;
  if (shared && hidden) {
    const seat = todo[0]!;
    const key = `${ball}:${seat}`;
    if (shownFor !== key) return <PassCover team={ctl.view.teams[seat]!} what="Make your call in secret" onReady={() => setShownFor(key)} />;
    return <Side key={key} ctl={ctl} match={match} inn={inn} seat={seat} batting={seat === inn.battingSeat} keys split />;
  }
  return (
    <div className={todo.length > 1 ? 'g-split' : undefined}>
      {todo.map((seat) => (
        <Side key={`${ball}:${seat}`} ctl={ctl} match={match} inn={inn} seat={seat} batting={seat === inn.battingSeat} keys={todo.length === 1} split={shared} />
      ))}
    </div>
  );
}

export function Picker({ ctl, match, inn }: Common) {
  const bowling = match.phase === 'pickBowler';
  const seat = bowling ? inn.bowlingSeat : inn.battingSeat;
  if (!ctl.local.includes(seat)) return <Waiting ctl={ctl} seats={[seat]} what={bowling ? 'to pick a bowler' : 'to send in a batter'} deadline={match.deadline} />;
  const ids = bowling ? eligibleBowlers(ctl.view, match.id) : eligibleBatters(ctl.view, match.id);
  const mood = bowling ? inn.bowlMood : inn.batMood;
  return (
    <Card className="g-picker" data-coach={bowling ? 'bowler' : 'batter'}>
      <p className="g-ask">
        <TeamName team={ctl.view.teams[seat]!} size={18} />
        {bowling ? `Who bowls over ${Math.floor(inn.legalBalls / 6) + 1}?` : 'Who bats next?'}
        <Countdown endsAt={match.deadline} now={ctl.session.now} />
      </p>
      <p className="g-mood">
        Mood: <b>{MOOD_TEXT[mood]}</b>. A player marked "In the zone" plays better in it.
      </p>
      <ul className="g-list g-picker-list">
        {ids.map((id) => {
          const p = player(id);
          const temper = bowling ? p.bowlTemper : p.batTemper;
          const f = bowling ? bowlAt(inn.balls, inn.balls.length, id) : null;
          const left = ctl.view.rules.maxOversPerBowler - Math.floor((f?.balls ?? 0) / 6);
          return (
            <li key={id}>
              <PlayerRow
                id={id}
                testid={`pick-${id}`}
                note={
                  <>
                    {thrives(temper, mood) && <span className="g-tag g-tag-zone">In the zone</span>}
                    <span className="g-temper">{TEMPER_TEXT[temper]}</span>
                  </>
                }
                right={
                  f ? (
                    <span className="g-fig bb-num">
                      <b>
                        {f.wickets}/{f.runs}
                      </b>
                      <small>{left} left</small>
                    </span>
                  ) : (
                    <RoleIcon role={p.role} />
                  )
                }
                onClick={() => {
                  play('tap');
                  ctl.session.send({ type: bowling ? 'PICK_BOWLER' : 'PICK_BATTER', matchId: match.id, seat, playerId: id });
                }}
              />
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
