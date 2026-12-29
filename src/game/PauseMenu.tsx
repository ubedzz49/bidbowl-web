import { useEffect, useState } from 'react';
import { Button, Modal, Toggle, useSettings } from '../ui';
import type { Ctl } from './common';
import { usePrefs } from './lib/prefs';

export const ONLINE_LEAVE = 'Leaving is final: the computer takes your team and you cannot rejoin. Closing the tab instead keeps your seat.';

export function PauseMenu({ ctl, onClose, onLeave }: { ctl: Ctl; onClose(): void; onLeave(): void }) {
  const settings = useSettings();
  const prefs = usePrefs();
  const [confirm, setConfirm] = useState(false);
  const [help, setHelp] = useState(false);
  useEffect(() => {
    if (!ctl.offline) return;
    ctl.session.pause?.();
    return () => ctl.session.resume?.();
  }, [ctl.session, ctl.offline]);
  return (
    <Modal
      open
      title={confirm ? 'Leave this game?' : help ? 'How to play' : ctl.offline ? 'Paused' : 'Menu'}
      onClose={onClose}
      footer={
        confirm ? (
          <>
            <Button onClick={() => setConfirm(false)}>Stay</Button>
            <Button variant="leather" data-testid="leave-confirm" onClick={onLeave}>
              Leave
            </Button>
          </>
        ) : help ? (
          <Button onClick={() => setHelp(false)}>Back</Button>
        ) : (
          <>
            <Button variant="brass" data-testid="resume" onClick={onClose}>
              {ctl.offline ? 'Resume' : 'Back to the game'}
            </Button>
            <Button data-testid="leave" onClick={() => setConfirm(true)}>
              Leave game
            </Button>
          </>
        )
      }
    >
      {confirm ? (
        <p>{ctl.offline ? 'Your game is saved. You can continue it from the home screen.' : ONLINE_LEAVE}</p>
      ) : help ? (
        <div className="g-help">
          <p>
            <b>Auction.</b> Bid raises by one step, Pass drops out of that player. Keys: Space bids, P passes, 1 to 8 bid for a seat.
          </p>
          <p>
            <b>Line-up.</b> Pick your side and batting order. You need enough bowlers.
          </p>
          <p>
            <b>Match.</b> Batters pick a shot, bowlers a delivery. Each beats some and loses to others. Keys 1 to 4 choose, Space swings.
          </p>
          <Button
            size="sm"
            variant="turf"
            onClick={() => {
              prefs.set({ coachSeen: [], coachOff: false });
              onClose();
            }}
          >
            Show the coach tips again
          </Button>
        </div>
      ) : (
        <div className="g-menu">
          {ctl.local.length > 1 && <Toggle label="Hide ball choices (pass the device)" checked={prefs.hiddenChoices} onChange={(v) => prefs.set({ hiddenChoices: v })} />}
          {ctl.offline && <Toggle label="Time my shots for me" checked={prefs.autoTiming} onChange={(v) => prefs.set({ autoTiming: v })} />}
          <Toggle label="Sound" checked={!settings.mute} onChange={(v) => settings.set({ mute: !v })} />
          <Toggle label="Vibration" checked={settings.haptics} onChange={(v) => settings.set({ haptics: v })} />
          <Button size="sm" variant="ghost" icon="help" onClick={() => setHelp(true)}>
            How to play
          </Button>
        </div>
      )}
    </Modal>
  );
}
