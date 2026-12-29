import type { ReactNode } from 'react';
import { DISCLAIMER } from '@bidbowl/engine';
import { platform } from '../platform';
import { Button, Icon, type IconName } from '../ui';
import { useNav, type Route } from './nav';

export function Logo({ size = 48 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className="logo">
      <circle cx="32" cy="32" r="29" fill="var(--leather)" stroke="var(--night)" strokeWidth="3" />
      <path d="M14 11c13 12 13 30 0 42M50 11c-13 12-13 30 0 42" fill="none" stroke="var(--cream)" strokeWidth="1.8" strokeDasharray="3 3" />
      <g stroke="var(--night)" strokeWidth="2.5" strokeLinejoin="round">
        <g transform="rotate(45 32 32)">
          <rect x="29" y="6" width="6" height="15" rx="2.5" fill="var(--cream-2)" />
          <rect x="26" y="19" width="12" height="38" rx="4" fill="var(--cream)" />
        </g>
        <g transform="rotate(-45 32 32)">
          <rect x="29.5" y="20" width="5" height="37" rx="2.5" fill="#c58a22" />
          <rect x="19" y="8" width="26" height="15" rx="4" fill="var(--brass)" />
          <path d="M25 8v15M39 8v15" />
        </g>
      </g>
    </svg>
  );
}

export function Wordmark({ size = 34 }: { size?: number | string }) {
  return (
    <span className="wordmark bb-display" style={{ fontSize: size }}>
      Bid <em>&amp;</em> Bowl
    </span>
  );
}

/** Dusk sky, floodlights and a mown pitch: the stage behind every menu. */
export function Backdrop() {
  return (
    <div className="backdrop" aria-hidden>
      <div className="backdrop-sky" />
      {[0, 1].map((i) => (
        <svg key={i} className={`flood flood-${i}`} viewBox="0 0 60 200" preserveAspectRatio="xMidYMin meet">
          <path d="M26 40h8l4 160H22z" fill="#10231d" />
          <rect x="4" y="6" width="52" height="34" rx="6" fill="#10231d" />
          {[0, 1, 2, 3].flatMap((x) => [0, 1].map((y) => <circle key={`${x}${y}`} cx={13 + x * 11.5} cy={16 + y * 14} r="4.2" fill="#fff6d8" />))}
        </svg>
      ))}
      <svg className="backdrop-stand" viewBox="0 0 400 40" preserveAspectRatio="none">
        <path d="M0 40V22Q100 0 200 8t200 14v18z" fill="#143a2a" />
        <path d="M0 40V30q200-22 400 0v10z" fill="#10231d" />
      </svg>
      <div className="backdrop-turf" />
    </div>
  );
}

export function Screen({ title, actions, footer, children, back = true, wide }: { title: ReactNode; actions?: ReactNode; footer?: ReactNode; children: ReactNode; back?: boolean; wide?: boolean }) {
  const goBack = useNav((s) => s.back);
  return (
    <div className="screen">
      <header className="screen-head">
        {back && <Button size="sm" icon="back" aria-label="Back" onClick={goBack} />}
        <h1 className="bb-display">{title}</h1>
        <div className="screen-actions">{actions}</div>
      </header>
      <main className="screen-body">
        <div className={wide ? 'screen-inner screen-wide' : 'screen-inner'}>{children}</div>
      </main>
      {footer && <footer className="screen-foot">{footer}</footer>}
    </div>
  );
}

export const TABS: { route: Route; label: string; icon: IconName }[] = [
  { route: 'home', label: 'Play', icon: 'play' },
  { route: 'career', label: 'Career', icon: 'trophy' },
  { route: 'ranks', label: 'Ranks', icon: 'chart' },
  { route: 'settings', label: 'Settings', icon: 'gear' },
];

/** App shell only: bottom bar in portrait, side rail in landscape. */
export function TabBar() {
  const { route, reset, go } = useNav();
  return (
    <nav className="tabbar" aria-label="Main">
      {TABS.map((t) => (
        <button
          key={t.route}
          type="button"
          aria-current={route === t.route ? 'page' : undefined}
          onClick={() => {
            platform().haptic('tap');
            reset('home');
            if (t.route !== 'home') go(t.route);
          }}
        >
          <Icon name={t.icon} size={22} />
          <span>{t.label}</span>
        </button>
      ))}
    </nav>
  );
}

export const Disclaimer = ({ className = '' }: { className?: string }) => <p className={`disclaimer ${className}`}>{DISCLAIMER}</p>;

export function Offline({ message, onRetry, children }: { message: string; onRetry?(): void; children?: ReactNode }) {
  return (
    <div className="bb-card bb-card-cream empty">
      <Icon name="wifiOff" size={40} />
      <p>{message}</p>
      <div className="row">
        {onRetry && (
          <Button icon="refresh" onClick={onRetry}>
            Try again
          </Button>
        )}
        {children}
      </div>
    </div>
  );
}
