import { useEffect, useState } from 'react';
import type { EmoteKey } from '../session/types';
import { Button, TeamBadge } from '../ui';
import type { Ctl } from './common';

export const EMOTES: Record<EmoteKey, string> = { gg: 'Good game', wow: 'Wow', sweat: 'Phew', laugh: 'Ha ha', fire: 'On fire', clap: 'Well played' };

export function Emotes({ ctl, inline }: { ctl: Ctl; inline?: boolean }) {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState<{ id: number; seat: number; key: EmoteKey }[]>([]);
  useEffect(() => {
    let id = 0;
    return ctl.session.onEmote?.((seat, key) => {
      const mine = ++id;
      setShown((s) => [...s.slice(-2), { id: mine, seat, key }]);
      setTimeout(() => setShown((s) => s.filter((e) => e.id !== mine)), 2500);
    });
  }, [ctl.session]);
  if (!ctl.session.emote) return null;
  return (
    <div className={inline ? 'g-emotes g-emotes-inline' : 'g-emotes'}>
      <div className="g-emote-feed" aria-live="polite">
        {shown.map((e) => (
          <span key={e.id} className="g-emote">
            <TeamBadge team={ctl.view.teams[e.seat]!} size={20} />
            {EMOTES[e.key]}
          </span>
        ))}
      </div>
      {open && (
        <div className="g-emote-pick">
          {(Object.keys(EMOTES) as EmoteKey[]).map((k) => (
            <Button
              key={k}
              size="sm"
              onClick={() => {
                ctl.session.emote!(k);
                setOpen(false);
              }}
            >
              {EMOTES[k]}
            </Button>
          ))}
        </div>
      )}
      <Button size="sm" variant="turf" className="g-cheer" aria-expanded={open} onClick={() => setOpen(!open)}>
        Cheer
      </Button>
    </div>
  );
}
