import { useState, type ReactNode } from 'react';
import { Button, Modal } from '../ui';
import { useGame } from './services';

/** Starting a local game replaces the saved one, so that is asked first. */
export function useNewGame(): [(start: () => void) => void, ReactNode] {
  const save = useGame((s) => s.save);
  const [waiting, setWaiting] = useState<{ start(): void } | null>(null);
  const ask = (start: () => void) => (save ? setWaiting({ start }) : start());
  const dialog = (
    <Modal
      open={!!waiting}
      title="Start a new tournament?"
      onClose={() => setWaiting(null)}
      footer={
        <>
          <Button onClick={() => setWaiting(null)}>Keep the old one</Button>
          <Button
            variant="brass"
            data-testid="replace-save"
            onClick={() => {
              const start = waiting?.start;
              setWaiting(null);
              start?.();
            }}
          >
            Start new
          </Button>
        </>
      }
    >
      <p>You have a saved tournament. A new one takes its place.</p>
    </Modal>
  );
  return [ask, dialog];
}
