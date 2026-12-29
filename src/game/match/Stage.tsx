/** The ground under the HUD: the 3D scene when the device can draw it, a flat drawing when not. */
import { useEffect, useRef, useState } from 'react';
import type { BallResult, Innings, MatchState } from '@bidbowl/engine';
import type { MatchSceneApi } from '../../scene/types';
import { useSettings } from '../../ui';
import type { Ctl } from '../common';
import { player } from '../lib/text';

interface Props {
  ctl: Ctl;
  match: MatchState;
  inn: Innings;
  /** the ball to animate, null when the field is at rest */
  ball: BallResult | null;
  durationMs: number;
  onContact(b: BallResult): void;
  onOutcome(b: BallResult): void;
}

const webglWorks = (): boolean => {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch {
    return false;
  }
};

export function Stage({ ctl, match, inn, ball, durationMs, onContact, onOutcome }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<MatchSceneApi | null>(null);
  const [flat, setFlat] = useState(() => !webglWorks());
  const [ready, setReady] = useState(false);
  const quality = useSettings((s) => s.quality);
  const handlers = useRef({ onContact, onOutcome, ball });
  handlers.current = { onContact, onOutcome, ball };
  const played = useRef<string | null>(null);

  useEffect(() => {
    if (flat) return;
    let gone = false;
    const canvas = document.createElement('canvas');
    canvas.className = 'g-canvas';
    host.current!.appendChild(canvas);
    const watcher = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => scene.current?.resize());
    void import('../../scene')
      .then(({ createMatchScene }) => {
        if (gone) return;
        scene.current = createMatchScene(canvas, {
          quality,
          onContact: () => handlers.current.ball && handlers.current.onContact(handlers.current.ball),
          onOutcome: (b) => handlers.current.onOutcome(b),
        });
        watcher?.observe(host.current!);
        scene.current.resize();
        setReady(true);
      })
      .catch(() => !gone && setFlat(true));
    return () => {
      gone = true;
      watcher?.disconnect();
      scene.current?.dispose();
      scene.current = null;
      canvas.remove();
      setReady(false);
    };
  }, [flat]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => scene.current?.setQuality(quality), [quality, ready]);

  const batColor = ctl.view.teams[inn.battingSeat]!.color;
  const bowlColor = ctl.view.teams[inn.bowlingSeat]!.color;
  useEffect(() => {
    scene.current?.setTeams({ color: batColor, accent: '#fbf1dc' }, { color: bowlColor, accent: '#10231d' });
  }, [batColor, bowlColor, ready]);

  const striker = ball?.strikerId ?? inn.strikerId;
  const nonStriker = ball?.nonStrikerId ?? inn.nonStrikerId;
  const bowler = ball?.bowlerId ?? inn.bowlerId;
  useEffect(() => {
    if (striker === null || nonStriker === null || bowler === null) return;
    scene.current?.setPlayers({ striker: player(striker).name, nonStriker: player(nonStriker).name, bowler: player(bowler).name, bowlStyle: player(bowler).bowlStyle ?? 'pace' });
  }, [striker, nonStriker, bowler, ready]);

  const key = ball ? `${match.id}:${match.current}:${ball.n}` : null;
  useEffect(() => {
    if (!ball || played.current === key || (!flat && !ready)) return;
    played.current = key;
    if (scene.current) void scene.current.playBall(ball, durationMs);
    // the flat drawing has no callbacks of its own; the timer also covers a scene that lost its context
    const contact = flat && setTimeout(() => handlers.current.onContact(ball), durationMs * 0.4);
    const outcome = setTimeout(() => handlers.current.onOutcome(ball), durationMs * (flat ? 0.65 : 0.85));
    return () => {
      if (contact) clearTimeout(contact);
      clearTimeout(outcome);
      played.current = null;
    };
  }, [key, ready, flat]); // eslint-disable-line react-hooks/exhaustive-deps

  const win = match.phase === 'result';
  useEffect(() => {
    if (win) scene.current?.celebrate('win');
  }, [win, ready]);

  return (
    <div ref={host} className="g-ground">
      {flat && <FlatGround ball={ball} durationMs={durationMs} batColor={batColor} bowlColor={bowlColor} />}
    </div>
  );
}

function FlatGround({ ball, durationMs, batColor, bowlColor }: { ball: BallResult | null; durationMs: number; batColor: string; bowlColor: string }) {
  const reach = !ball ? 0 : ball.runs === 6 ? 150 : ball.runs === 4 ? 128 : ball.wicket === 'caught' ? 100 : ball.wicket ? 8 : 25 + ball.runs * 22;
  const rad = (((ball?.angle ?? 0) - 90) * Math.PI) / 180;
  const style = { ['--dx' as string]: `${Math.cos(rad) * reach}px`, ['--dy' as string]: `${Math.sin(rad) * reach}px`, animationDuration: `${durationMs}ms` };
  return (
    <svg className="g-flat" viewBox="0 0 320 320" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <rect width="320" height="320" fill="#163f2d" />
      <circle cx="160" cy="160" r="140" fill="var(--turf)" stroke="var(--cream)" strokeWidth="3" />
      {[110, 80, 50].map((r) => (
        <circle key={r} cx="160" cy="160" r={r} fill="none" stroke="var(--turf-lit)" strokeWidth="14" opacity=".35" />
      ))}
      <rect x="150" y="112" width="20" height="96" rx="3" fill="#d8b878" />
      <circle cx="160" cy="200" r="8" fill={batColor} stroke="var(--cream)" strokeWidth="2" />
      <circle cx="160" cy="116" r="8" fill={bowlColor} stroke="var(--cream)" strokeWidth="2" />
      {ball && <circle key={ball.n} className="g-flat-ball" cx="160" cy="192" r="5" fill="var(--leather)" stroke="var(--cream)" strokeWidth="1.5" style={style} />}
    </svg>
  );
}
