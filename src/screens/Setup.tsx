import { useState } from 'react';
import { rulesFor, type FormatId, type TournamentKind } from '@bidbowl/engine';
import { Button, Card, Icon, Sheet, Stepper, Tabs, TeamBadge } from '../ui';
import { Screen } from '../app/layout';
import { useNav } from '../app/nav';
import { startLocal } from '../app/services';
import { offlineSetup, quickSeats, resizeSeats, seatPeople, type Difficulty, type SeatDraft } from '../app/setup';
import { nameProblem, TeamEditor } from '../app/TeamEditor';
import { readyTeam, useMyTeam } from '../app/useMyTeam';
import { useNewGame } from '../app/useNewGame';
import { useProfile } from '../store/profile';

export const FORMATS: { id: FormatId; label: string; text: string }[] = [
  { id: 'blitz', label: 'Blitz', text: '5 overs, 7 a side. About 10 minutes.' },
  { id: 'classic', label: 'Classic', text: '10 overs, 11 a side, one impact swap.' },
  { id: 'marathon', label: 'Marathon', text: '20 overs, 11 a side, rain can strike.' },
];

const PEOPLE = ['2', '3', '4', '5', '6', '7', '8'].map((n) => ({ id: n, label: n }));

/** Custom game is you against the computer; Same device is several people sharing one screen. */
export default function Setup() {
  const device = useNav((s) => s.params.local) === 'device';
  const [team, setTeam] = useMyTeam();
  const { format, set } = useProfile();
  const [tournament, setTournament] = useState<TournamentKind>('knockout');
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [seats, setSeats] = useState<SeatDraft[]>(() => seatPeople(quickSeats(team), device ? 2 : 1));
  const [editing, setEditing] = useState<number | null>(null);

  const problems = seats.map((s, i) => nameProblem(s.name, seats.filter((_, j) => j !== i).map((o) => o.name)));
  const humans = seats.filter((s) => s.human).length;
  const blocked = problems.find(Boolean) ?? null;
  const update = (i: number, patch: Partial<SeatDraft>) => setSeats((all) => all.map((s, j) => (j === i ? { ...s, ...patch } : s)));

  const [ask, newGameDialog] = useNewGame();
  const start = () => {
    const mine = seats[0]!;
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
            {blocked ?? `${seats.length} teams, ${device ? `${humans} people` : `you against ${seats.length - 1} computer`}, ${rulesFor(format).overs} overs`}
          </p>
          <Button variant="brass" size="lg" icon="gavel" disabled={!!blocked} onClick={() => ask(start)}>
            Start auction
          </Button>
        </>
      }
    >
      <div className="split">
        <Card tone="cream" className="stack options">
          {device && (
            <>
              <h2 className="label">How many people are playing?</h2>
              <Tabs tabs={PEOPLE} value={String(humans)} onChange={(n) => setSeats((s) => seatPeople(s, Number(n)))} />
              <p className="hint">Each person gets a team. The computer plays the rest.</p>
            </>
          )}
          <Stepper label="Teams" min={device ? humans : 2} max={8} value={seats.length} onChange={(n) => setSeats((s) => resizeSeats(s, n))} />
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
                <Icon name={s.human ? 'users' : 'cpu'} />
                <small>{!s.human ? 'Computer' : device ? `Player ${i + 1}` : 'You'}</small>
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
