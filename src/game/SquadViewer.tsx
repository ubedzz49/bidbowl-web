import { useState } from 'react';
import { Modal, Money } from '../ui';
import { PlayerRow, Price, TeamName, type Ctl } from './common';
import { needs } from './lib/auction';
import { player, TEMPER_TEXT } from './lib/text';

const ORDER = { WK: 0, BAT: 1, AR: 2, BOWL: 3 } as const;

export function SquadList({ ctl, seat }: { ctl: Ctl; seat: number }) {
  const team = ctl.view.teams[seat]!;
  const squad = [...team.squad].sort((a, b) => ORDER[player(a.playerId).role] - ORDER[player(b.playerId).role]);
  if (!squad.length) return <p className="g-empty">No players yet.</p>;
  return (
    <ul className="g-list">
      {squad.map((e) => {
        const p = player(e.playerId);
        const temper = p.role === 'BOWL' ? p.bowlTemper : p.batTemper;
        return (
          <li key={e.playerId} title={TEMPER_TEXT[temper]}>
            <PlayerRow id={e.playerId} teamColor={team.color} note={<span className="g-temper">{TEMPER_TEXT[temper]}</span>} right={<Price lakhs={e.price} auto={e.auto} />} />
          </li>
        );
      })}
    </ul>
  );
}

export function SquadViewer({ ctl, seat, onClose }: { ctl: Ctl; seat: number | null; onClose(): void }) {
  const [picked, setPicked] = useState<number | null>(null);
  if (seat === null) return null;
  const current = picked ?? seat;
  const n = needs(ctl.view, current);
  return (
    <Modal
      open
      title="Squads"
      onClose={() => {
        setPicked(null);
        onClose();
      }}
    >
      <div className="g-chips" role="tablist">
        {ctl.view.teams.map((t) => (
          <button key={t.seat} type="button" role="tab" aria-selected={t.seat === current} className="g-chip" onClick={() => setPicked(t.seat)}>
            <TeamName team={t} size={20} />
          </button>
        ))}
      </div>
      <p className="g-summary">
        {n.have} of {n.max} players, {n.bowlers} can bowl, {n.keepers} keep, {n.overseas} overseas. <Money lakhs={n.purse} /> left.
      </p>
      <SquadList ctl={ctl} seat={current} />
    </Modal>
  );
}
