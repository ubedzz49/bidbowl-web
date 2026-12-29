import { keyOnControl } from '../../ui/keys';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../ui';
import { markerAt, timingValue } from '../lib/timing';

/** A marker sweeps while the bowler runs in; tap (or Space) with it in the brass zone. */
export function TimingBar({ sweepMs, onTap, onCancel }: { sweepMs: number; onTap(value: number): void; onCancel(): void }) {
  const marker = useRef<HTMLDivElement>(null);
  const start = useRef<number | null>(null);
  const pos = useRef(0);
  const [done, setDone] = useState(false);
  useEffect(() => {
    let raf = 0;
    const frame = (t: number) => {
      start.current ??= t;
      pos.current = markerAt(t - start.current, sweepMs);
      if (marker.current) marker.current.style.left = `${pos.current * 100}%`;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [sweepMs]);
  const tap = () => {
    if (done) return;
    setDone(true);
    onTap(timingValue(pos.current));
  };
  const handler = useRef(tap);
  handler.current = tap;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.code !== 'Space' && e.key !== 'Enter') || keyOnControl(e)) return;
      e.preventDefault();
      if (!e.repeat) handler.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div className="g-timing" data-coach="timing">
      <div className="g-timing-track" onPointerDown={tap}>
        <span className="g-timing-zone" />
        <span className="g-timing-sweet" />
        <div ref={marker} className="g-timing-marker" />
      </div>
      <div className="g-timing-actions">
        <Button variant="brass" size="lg" data-testid="swing" onPointerDown={tap}>
          Swing now
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Change shot
        </Button>
      </div>
    </div>
  );
}
