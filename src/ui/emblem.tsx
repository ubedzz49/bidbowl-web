import type { ReactElement } from 'react';

const star = <path d="m12 3 2.7 5.7 6.1.8-4.5 4.3 1.2 6.2L12 17l-5.5 3 1.2-6.2-4.5-4.3 6.1-.8z" />;
const SHAPES: Record<string, ReactElement> = {
  star,
  falcon: <path d="M2 5c5 0 8 2 10 5 2-3 5-5 10-5-1 5-4 8-7 8l2 7-5-3-5 3 2-7c-3 0-6-3-7-8z" />,
  tiger: <path fillRule="evenodd" d="M4 3l5 3h6l5-3v9c0 5-4 9-8 9s-8-4-8-9zm4 8 3.5 2H8zm8 0-3.5 2H16zm-6 5 2 2.5 2-2.5z" />,
  bull: <path d="M2 4c1 4 3 5 6 5h8c3 0 5-1 6-5 1 6-1 9-5 9.5L15 21H9l-2-7.5C3 13 1 10 2 4z" />,
  comet: <path d="M15 4a5.5 5.5 0 1 1-4.5 8.5L3 21l4-9-5 1 9-7a6 6 0 0 1 4-2z" />,
  anchor: <path fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" d="M12 8v13M8 11h8M4 14c0 9 16 9 16 0M12 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" />,
  crown: <path d="m3 7 5 4 4-7 4 7 5-4-2 12H5z" />,
  bolt: <path d="M14 2 5 13.5h5.5L9 22l10-12h-6z" />,
  wolf: <path fillRule="evenodd" d="m3 2 6 5h6l6-5-1 11-8 9-8-9zm5 9 1 3 2.5-1zm8 0-3.5 2 2.5 1z" />,
  cobra: <path fillRule="evenodd" d="M12 2c6 0 9 4 8 8s-4 5-5 7c-1 2 0 4 3 5-5 1-9-1-8-5 .500-2-3-3-5-7S6 2 12 2zM9 7a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm6 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z" />,
  rhino: <path d="M2 17c0-6 4-10 10-10l2-4 1.5 4c2 1 3 2 4 4l2.5-6c1.5 5 0 9-1 11l-1 5h-5l-1-3c-2 1-4 1-6 0l-1 3H3z" />,
  flame: <path d="M12 2c1 5 7 6.5 7 12.5A7 7 0 0 1 5 15c0-3 1.5-4.5 3-6 .500 2 1.5 3 2.5 3C11 9 9.5 6 12 2z" />,
};
const FALLBACK = Object.values(SHAPES);

export function Emblem({ id, color = 'currentColor', size = 24 }: { id: string; color?: string; size?: number }) {
  const shape = SHAPES[id.toLowerCase()] ?? FALLBACK[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % FALLBACK.length];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={color} style={{ color }} role="img" aria-label={id}>
      {shape}
    </svg>
  );
}

const inkOn = (hex: string): string => {
  const n = parseInt(hex.replace('#', ''), 16);
  if (Number.isNaN(n)) return 'var(--cream)';
  const lum = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return lum > 150 ? 'var(--night)' : 'var(--cream)';
};

export function TeamBadge({ team, size = 40 }: { team: { name: string; color: string; emblem: string }; size?: number }) {
  return (
    <span className="bb-badge" style={{ width: size, height: size, background: team.color }} title={team.name}>
      <Emblem id={team.emblem} color={inkOn(team.color)} size={size * 0.62} />
    </span>
  );
}
