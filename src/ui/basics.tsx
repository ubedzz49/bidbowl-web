import { useEffect, useRef, useState, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from 'react';
import { formatMoney, type Tier } from '@bidbowl/engine';
import { Icon, isIconName, type IconName } from './Icon';
import { useNow, useReducedMotion } from './hooks';
import { subscribeToasts, currentToasts } from './toast';

const cx = (...c: (string | false | undefined | null)[]) => c.filter(Boolean).join(' ');

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'brass' | 'turf' | 'cream' | 'leather' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  icon?: IconName | ReactNode;
  block?: boolean;
  loading?: boolean;
}

export function Button({ variant = 'cream', size = 'md', icon, block, loading, className, children, disabled, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={cx('bb-btn', `bb-btn-${variant}`, `bb-btn-${size}`, block && 'bb-block', className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <span className="bb-spin" /> : isIconName(icon) ? <Icon name={icon} size={size === 'lg' ? 24 : 18} /> : icon}
      {children != null && <span>{children}</span>}
    </button>
  );
}

export function Card({ tone = 'cream', tier, className, children, ...rest }: HTMLAttributes<HTMLDivElement> & { tone?: 'cream' | 'turf' | 'night'; tier?: Tier }) {
  return (
    <div className={cx('bb-card', `bb-card-${tone}`, tier && `bb-tier-${tier}`, className)} {...rest}>
      {children}
    </div>
  );
}

export function Money({ lakhs, className }: { lakhs: number; className?: string }) {
  return <span className={cx('bb-num', className)}>{formatMoney(lakhs)}</span>;
}

export function Meter({ value, max, tone = 'brass' }: { value: number; max: number; tone?: 'brass' | 'turf' | 'leather' | 'sky' }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className="bb-meter" role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
      <div className={`bb-meter-fill bb-fill-${tone}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: readonly { id: NoInfer<T>; label: ReactNode }[]; value: T; onChange(id: NoInfer<T>): void }) {
  return (
    <div className="bb-tabs" role="tablist">
      {tabs.map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={t.id === value} className="bb-tab" onClick={() => onChange(t.id)}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange(v: boolean): void; label: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} disabled={disabled} className="bb-toggle" onClick={() => onChange(!checked)}>
      <span>{label}</span>
      <span className="bb-toggle-track" aria-hidden>
        <span className="bb-toggle-knob" />
      </span>
    </button>
  );
}

export function Stepper({ value, min, max, step = 1, onChange, label }: { value: number; min: number; max: number; step?: number; onChange(v: number): void; label?: string }) {
  return (
    <div className="bb-stepper" role="group" aria-label={label}>
      {label && <span className="bb-stepper-label">{label}</span>}
      <Button size="sm" aria-label={`Fewer ${label ?? ''}`} icon="minus" disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))} />
      <output className="bb-num">{value}</output>
      <Button size="sm" aria-label={`More ${label ?? ''}`} icon="plus" disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))} />
    </div>
  );
}

export function RingTimer({ endsAt, total, now, size = 72 }: { endsAt: number; total: number; now: () => number; size?: number }) {
  const t = useNow(now, useReducedMotion() ? 4 : 30);
  const left = Math.max(0, endsAt - t);
  const frac = total > 0 ? Math.min(1, left / total) : 0;
  const urgent = left <= 3000;
  const r = 20;
  const c = 2 * Math.PI * r;
  return (
    <svg className={cx('bb-ring', urgent && 'bb-ring-urgent')} width={size} height={size} viewBox="0 0 48 48" role="timer" aria-label={`${Math.ceil(left / 1000)} seconds left`}>
      <circle cx="24" cy="24" r="22.5" fill="#0f1c1f" stroke="rgb(255 240 205 / .22)" strokeWidth="1" />
      <circle cx="24" cy="24" r={r} fill="none" stroke="rgb(255 246 222 / .12)" strokeWidth="4" />
      <circle
        cx="24"
        cy="24"
        r={r}
        fill="none"
        stroke={urgent ? '#ff6a57' : '#ffcf6b'}
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - frac)}
        transform="rotate(-90 24 24)"
      />
      <text x="24" y="29.5" textAnchor="middle" fontSize="16" fontWeight="900" fill={urgent ? '#ff9b8c' : 'var(--cream)'} className="bb-num">
        {Math.ceil(left / 1000)}
      </text>
    </svg>
  );
}

interface DialogProps {
  open: boolean;
  title: ReactNode;
  onClose(): void;
  footer?: ReactNode;
  children?: ReactNode;
}

function Dialog({ open, title, onClose, footer, children, kind }: DialogProps & { kind: 'modal' | 'sheet' }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('keydown', key);
      before?.focus?.();
    };
  }, [open]);
  if (!open) return null;
  return (
    <div className={`bb-scrim bb-scrim-${kind}`} onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} tabIndex={-1} className={`bb-${kind} bb-card bb-card-cream`} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}>
        <header className="bb-dialog-head">
          <h2 className="bb-display">{title}</h2>
          <Button variant="ghost" size="sm" icon="close" aria-label="Close" onClick={onClose} />
        </header>
        <div className="bb-dialog-body">{children}</div>
        {footer && <footer className="bb-dialog-foot">{footer}</footer>}
      </div>
    </div>
  );
}

export const Modal = (p: DialogProps) => <Dialog {...p} kind="modal" />;
/** Bottom sheet on portrait, side panel on landscape. */
export const Sheet = (p: DialogProps) => <Dialog {...p} kind="sheet" />;

export function Toaster() {
  const [list, setList] = useState(currentToasts);
  useEffect(() => subscribeToasts(setList), []);
  return (
    <div className="bb-toasts" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className={`bb-toast bb-toast-${t.tone}`}>
          {t.msg}
        </div>
      ))}
    </div>
  );
}
