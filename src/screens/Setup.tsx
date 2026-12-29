import { useState } from 'react';
import { rulesFor, type FormatId, type TournamentKind } from '@bidbowl/engine';
import { Button, Card, Icon, Sheet, Stepper, Tabs, TeamBadge, Toggle } from '../ui';
import { Screen } from '../app/layout';
import { useNav } from '../app/nav';
import { startLocal } from '../app/services';
import { offlineSetup, resizeSeats, type Difficulty, type SeatDraft } from '../app/setup';
import { nameProblem, TeamEditor } from '../app/TeamEditor';
import { readyTeam, useMyTeam } from '../app/useMyTeam';
import { useNewGame } from '../app/useNewGame';
import { useProfile } from '../store/profile';

export const FORMATS: { id: FormatId; label: string; text: string }[] = [
  { id: 'blitz', label: 'Blitz', text: '5 overs, 7 a side. About 10 minutes.' },
  { id: 'classic', label: 'Classic', text: '10 overs, 11 a side, one impact swap.' },
  { id: 'marathon', label: 'Marathon', text: '20 overs, 11 a side, rain can strike.' },
];

export default function Setup() {
  const device = useNav((s) => s.params.local) === 'device';
  const [team, setTeam] = useMyTeam();
  const { format, set } = useProfile();
  const [tournament, setTournament] = useState<TournamentKind>('knockout');
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [seats, setSeats] = useState<SeatDraft[]>(() => {
    const start = resizeSeats([{ ...team, human: true }], 4);
    if (device) start[1] = { ...start[1]!, human: true };
    return start;
  });
  const [editing, setEditing] = useState<number | null>(null);

  const problems = seats.map((s, i) => nameProblem(s.name, seats.filter((_, j) => j !== i).map((o) => o.name)));
  const humans = seats.filter((s) => s.human).length;
  const blocked = problems.find(Boolean) ?? (humans === 0 ? 'At least one team needs a human captain.' : null);
  const update = (i: number, patch: Partial<SeatDraft>) => setSeats((all) => all.map((s, j) => (j === i ? { ...s, ...patch } : s)));

  const [ask, newGameDialog] = useNewGame();
  const start = () => {
    const mine = seats.find((s) => s.human)!;
    setTeam(readyTeam({ name: mine.name, color: mine.color, emblem: mine.emblem }));
    startLocal(offlineSetup({ format, tournament, seats, difficulty }), difficulty);
  };

  return (
    <Screen
      wide
      title={device ? 'Same device' : 'Custom game'}
      footer={
        <>
          <p className="hint" data-bad={!!blocked}>
            {blocked ?? `${seats.length} teams, ${humans} ${humans === 1 ? 'person' : 'people'}, ${rulesFor(format).overs} overs`}
          </p>
          <Button variant="brass" size="lg" icon="gavel" disabled={!!blocked} onClick={() => ask(start)}>
            Start auction
          </Button>
        </>
      }
    >
      <div className="split">
        <Card tone="cream" className="stack options">
          <Stepper label="Teams" min={2} max={8} value={seats.length} onChange={(n) => setSeats((s) => resizeSeats(s, n))} />
          <h2 className="label">Format</h2>
          <Tabs tabs={FORMATS} value={format} onChange={(f) => set({ format: f })} />
          <p className="hint">{FORMATS.find((f) => f.id === format)!.text}</p>
          <h2 className="label">Tournament</h2>
          <Tabs
            tabs={[
              { id: 'knockout', label: 'Knockout' },
              { id: 'league', label: 'League' },
            ]}
            value={tournament}
            onChange={setTournament}
          />
          <h2 className="label">Computer difficulty</h2>
          <Tabs
            tabs={[
              { id: 'easy', label: 'Easy' },
              { id: 'normal', label: 'Normal' },
              { id: 'tough', label: 'Tough' },
            ]}
            value={difficulty}
            onChange={setDifficulty}
          />
        </Card>
        <ul className="seats">
          {seats.map((s, i) => (
            <li key={i} className="seat">
              <button type="button" className="seat-team" onClick={() => setEditing(i)} aria-label={`Edit ${s.name}`}>
                <TeamBadge team={s} size={40} />
                <span>
                  <strong>{s.name || 'Unnamed'}</strong>
                  <small data-bad={!!problems[i]}>{problems[i] ?? 'Tap to change'}</small>
                </span>
              </button>
              <div className="seat-control">
                <Toggle label={<Icon name={s.human ? 'users' : 'cpu'} />} checked={s.human} onChange={(human) => update(i, { human })} />
                <small>{s.human ? 'Human' : 'Computer'}</small>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <Sheet open={editing !== null} title="Team" onClose={() => setEditing(null)} footer={<Button variant="brass" onClick={() => setEditing(null)}>Done</Button>}>
        {editing !== null && seats[editing] && <TeamEditor team={seats[editing]} others={seats.filter((_, j) => j !== editing)} onChange={(t) => update(editing, t)} />}
      </Sheet>
      {newGameDialog}
    </Screen>
  );
}
