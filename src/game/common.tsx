import type { ReactNode } from 'react';
import type { GameView, Team } from '@bidbowl/engine';
import type { GameSession } from '../session/types';
import { Button, Flag, Icon, Money, Portrait, RoleIcon, TeamBadge, useNow } from '../ui';
import { listNames, player } from './lib/text';

/** Everything a game screen gets. Screens read the view and send commands, nothing else. */
export interface Ctl {
  session: GameSession;
  view: GameView;
  local: number[];
  online: number[];
  offline: boolean;
}

export function Countdown({ endsAt, now }: { endsAt: number | null; now: () => number }) {
  const t = useNow(now, 4);
  if (endsAt === null) return null;
  return <span className="g-count bb-num">{Math.max(0, Math.ceil((endsAt - t) / 1000))}s</span>;
}

/** Never block silently: who are we waiting for, and for how long. */
export function Waiting({ ctl, seats, what, deadline }: { ctl: Ctl; seats: number[]; what: string; deadline: number | null }) {
  const names = seats.filter((s) => !ctl.local.includes(s)).map((s) => ctl.view.teams[s]!.name);
  if (!names.length) return null;
  return (
    <p className="g-waiting" role="status">
      <span className="g-dots" aria-hidden />
      Waiting for {listNames(names)} {what}
      <Countdown endsAt={deadline} now={ctl.session.now} />
    </p>
  );
}

export function TeamName({ team, size = 24, away }: { team: Team; size?: number; away?: boolean }) {
  return (
    <span className="g-teamname">
      <TeamBadge team={team} size={size} />
      <span className="g-ellipsis">{team.name}</span>
      {(away ?? team.away) && <span className="g-tag g-tag-away">Away</span>}
    </span>
  );
}

export function PlayerRow({ id, teamColor, right, note, onClick, selected, disabled, index, testid }: {
  testid?: string;
  id: number;
  teamColor?: string;
  right?: ReactNode;
  note?: ReactNode;
  onClick?: () => void;
  selected?: boolean;
  disabled?: boolean;
  index?: number;
}) {
  const p = player(id);
  const body = (
    <>
      {index !== undefined && <span className="g-index bb-num">{index}</span>}
      <Portrait playerId={id} size={36} teamColor={teamColor} />
      <span className="g-row-main">
        <span className="g-row-name">
          <span className="g-ellipsis">{p.name}</span>
          {p.overseas && <Flag country={p.country} size={11} />}
        </span>
        <span className="g-row-sub">
          <RoleIcon role={p.role} size={14} />
          <span className="bb-num">Bat {p.bat}</span>
          <span className="bb-num">Bowl {p.bowl}</span>
          {note}
        </span>
      </span>
      {right !== undefined && <span className="g-row-right">{right}</span>}
    </>
  );
  return onClick ? (
    <button type="button" className="g-row" data-testid={testid} aria-pressed={selected} disabled={disabled} onClick={onClick}>
      {body}
    </button>
  ) : (
    <div className="g-row">{body}</div>
  );
}

export function Price({ lakhs, auto }: { lakhs: number; auto?: boolean }) {
  return auto ? <span className="g-tag">Signed free</span> : <Money lakhs={lakhs} />;
}

/** Hides one captain's choices from the other on a shared device. */
export function PassCover({ team, what, onReady }: { team: Team; what: string; onReady(): void }) {
  return (
    <div className="g-cover" role="dialog" aria-label={`Pass the device to ${team.name}`}>
      <TeamBadge team={team} size={84} />
      <h2 className="bb-display">Pass the device to {team.name}</h2>
      <p>{what}. The other captain, look away.</p>
      <Button variant="brass" size="lg" icon={<Icon name="check" />} onClick={onReady} data-testid="pass-ready" autoFocus>
        I am {team.name}
      </Button>
    </div>
  );
}
