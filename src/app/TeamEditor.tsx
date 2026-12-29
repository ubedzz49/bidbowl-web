import { TEAM_COLORS, TEAM_EMBLEMS, validateTeamName } from '@bidbowl/engine';
import type { TeamPick } from '../api/types';
import { Emblem, TeamBadge } from '../ui';

export function nameProblem(name: string, others: string[] = []): string | null {
  const v = validateTeamName(name);
  if (!v.ok) return v.reason;
  return others.some((o) => o.trim().toLowerCase() === v.name.toLowerCase()) ? 'Another team already has that name.' : null;
}

export function TeamEditor({ team, onChange, others = [] }: { team: TeamPick; onChange(t: TeamPick): void; others?: TeamPick[] }) {
  const problem = nameProblem(team.name, others.map((o) => o.name));
  const taken = new Set(others.map((o) => o.color));
  return (
    <div className="editor">
      <div className="editor-name">
        <TeamBadge team={team} size={52} />
        <label>
          <span>Team name</span>
          <input
            className="field"
            value={team.name}
            maxLength={20}
            autoComplete="off"
            spellCheck={false}
            aria-invalid={!!problem}
            onChange={(e) => onChange({ ...team, name: e.target.value })}
          />
        </label>
      </div>
      <p className="hint" role="status" data-bad={!!problem}>
        {problem ?? '3 to 20 characters.'}
      </p>
      <div className="swatches" role="radiogroup" aria-label="Team colour">
        {TEAM_COLORS.map((c, i) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={team.color === c}
            aria-label={`Colour ${i + 1}`}
            disabled={taken.has(c)}
            style={{ background: c }}
            onClick={() => onChange({ ...team, color: c })}
          />
        ))}
      </div>
      <div className="emblems" role="radiogroup" aria-label="Emblem">
        {TEAM_EMBLEMS.map((e) => (
          <button key={e} type="button" role="radio" aria-checked={team.emblem === e} aria-label={e} onClick={() => onChange({ ...team, emblem: e })}>
            <Emblem id={e} size={24} />
          </button>
        ))}
      </div>
    </div>
  );
}
