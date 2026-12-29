import type { ReactNode } from 'react';

const s = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const f = { fill: 'currentColor' } as const;

const ICONS = {
  play: <path {...f} d="M7 4.5v15l13-7.5z" />,
  pause: <path {...f} d="M6 5h4.2v14H6zM13.8 5H18v14h-4.2z" />,
  gavel: (
    <g {...s}>
      <path d="m9 7 5-4 6 7-5 4z" />
      <path d="m12.5 10.5-8 7.5M13 21h8" />
    </g>
  ),
  bat: (
    <g {...s}>
      <path d="m14 4 6 6-9 9-6-6zM8 16l-4 4" />
    </g>
  ),
  ball: (
    <g {...s}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8 4.8c3.5 4 3.5 10.4 0 14.4M16 4.8c-3.5 4-3.5 10.4 0 14.4" />
    </g>
  ),
  users: (
    <g {...s}>
      <circle cx="9" cy="8" r="3.4" />
      <path d="M3 20c.5-4 3-5.8 6-5.8s5.5 1.8 6 5.8M16 5.2a3.2 3.2 0 0 1 0 5.8M17.5 14.5c2.2.6 3.4 2.4 3.7 5.5" />
    </g>
  ),
  globe: (
    <g {...s}>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" />
    </g>
  ),
  device: (
    <g {...s}>
      <rect x="3" y="6" width="18" height="12" rx="2.5" />
      <path d="M7 12h3M8.5 10.5v3M15.5 11h.01M17.5 13h.01" />
    </g>
  ),
  trophy: (
    <g {...s}>
      <path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1.5 4.5 3.5 4.5M17 6h3c0 3-1.5 4.5-3.5 4.5M12 14v4M8 20h8" />
    </g>
  ),
  chart: (
    <g {...s}>
      <path d="M4 20h16M6 20v-7h3v7M11 20V5h3v15M16 20v-10h3v10" />
    </g>
  ),
  gear: (
    <g {...s}>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1" />
    </g>
  ),
  help: (
    <g {...s}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.3a2.6 2.6 0 1 1 3.6 2.4c-.8.4-1.1.9-1.1 1.8M12 17h.01" />
    </g>
  ),
  home: <path {...s} d="M4 11 12 4l8 7M6 10v10h12V10M10 20v-5h4v5" />,
  back: <path {...s} d="M15 5 8 12l7 7" />,
  close: <path {...s} d="M6 6l12 12M18 6 6 18" />,
  check: <path {...s} d="m5 12.5 4.5 4.5L19 7.5" />,
  plus: <path {...s} d="M12 5v14M5 12h14" />,
  minus: <path {...s} d="M5 12h14" />,
  copy: (
    <g {...s}>
      <rect x="9" y="9" width="11" height="11" rx="2.5" />
      <path d="M15 5.5A2 2 0 0 0 13 4H6a2 2 0 0 0-2 2v7a2 2 0 0 0 1.5 2" />
    </g>
  ),
  share: (
    <g {...s}>
      <circle cx="6" cy="12" r="2.6" />
      <circle cx="17.5" cy="5.5" r="2.6" />
      <circle cx="17.5" cy="18.5" r="2.6" />
      <path d="m8.4 10.7 6.8-3.9M8.4 13.3l6.8 3.9" />
    </g>
  ),
  lock: (
    <g {...s}>
      <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    </g>
  ),
  star: <path {...f} d="m12 3 2.7 5.7 6.1.8-4.5 4.3 1.2 6.2L12 17l-5.5 3 1.2-6.2L3.2 9.5l6.1-.8z" />,
  crown: <path {...f} d="m3 7 5 4 4-7 4 7 5-4-2 12H5z" />,
  clock: (
    <g {...s}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.5 2" />
    </g>
  ),
  cpu: (
    <g {...s}>
      <rect x="6" y="6" width="12" height="12" rx="2.5" />
      <path d="M9.5 3v3M14.5 3v3M9.5 18v3M14.5 18v3M3 9.5h3M3 14.5h3M18 9.5h3M18 14.5h3" />
    </g>
  ),
  sound: <path {...s} d="M4 9.5h3.5L13 5v14l-5.5-4.5H4zM16.5 9a4.5 4.5 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11" />,
  mute: <path {...s} d="M4 9.5h3.5L13 5v14l-5.5-4.5H4zM17 9.5l5 5M22 9.5l-5 5" />,
  wifiOff: <path {...s} d="M3 3l18 18M8.5 14a5.5 5.5 0 0 1 6-.8M5 10.5a10 10 0 0 1 4-2.3M13 7.7a10 10 0 0 1 6 2.8M12 18.5h.01" />,
  info: (
    <g {...s}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6M12 7.5h.01" />
    </g>
  ),
  refresh: <path {...s} d="M20 11a8 8 0 1 0-1 5M20 4v7h-7" />,
  trash: <path {...s} d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13" />,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof ICONS;
export const isIconName = (v: unknown): v is IconName => typeof v === 'string' && v in ICONS;

export function Icon({ name, size = 20, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden focusable="false">
      {ICONS[name]}
    </svg>
  );
}
