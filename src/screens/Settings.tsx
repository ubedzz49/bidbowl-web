import { useState, type ReactNode } from 'react';
import { Button, Card, Modal, Tabs, Toggle, toast } from '../ui';
import { Disclaimer, Screen } from '../app/layout';
import { useNav } from '../app/nav';
import { api, discardSave } from '../app/services';
import { platform } from '../platform';
import { EMPTY_CAREER, useCareer } from '../store/career';
import { useProfile } from '../store/profile';
import { DEFAULT_SETTINGS, useSettings } from '../store/settings';

function Slider({ label, value, onChange }: { label: ReactNode; value: number; onChange(v: number): void }) {
  return (
    <label className="slider">
      <span>{label}</span>
      <input type="range" min={0} max={100} step={5} value={Math.round(value * 100)} onChange={(e) => onChange(Number(e.target.value) / 100)} />
      <output className="bb-num">{Math.round(value * 100)}</output>
    </label>
  );
}

export default function Settings() {
  const s = useSettings();
  const go = useNav((n) => n.go);
  const [confirm, setConfirm] = useState(false);

  const resetAll = async () => {
    discardSave();
    useCareer.getState().replace(EMPTY_CAREER);
    useProfile.getState().set({ team: null, seenIntro: false, format: 'blitz' });
    s.set(DEFAULT_SETTINGS);
    await api().reset();
    setConfirm(false);
    toast('Everything on this device was cleared', 'good');
  };

  return (
    <Screen wide title="Settings">
      <div className="split">
        <Card className="stack">
          <h2 className="bb-display">Sound and feel</h2>
          <Slider label="Effects" value={s.sfx} onChange={(sfx) => s.set({ sfx })} />
          <Slider label="Music" value={s.music} onChange={(music) => s.set({ music })} />
          <Toggle label="Mute everything" checked={s.mute} onChange={(mute) => s.set({ mute })} />
          {platform().shell !== 'portal' && <Toggle label="Vibration" checked={s.haptics} onChange={(haptics) => s.set({ haptics })} />}
          <Toggle label="Left-handed layout" checked={s.leftHanded} onChange={(leftHanded) => s.set({ leftHanded })} />
          <Toggle label="Reduce motion" checked={s.reducedMotion} onChange={(reducedMotion) => s.set({ reducedMotion })} />
          <h2 className="label">Graphics</h2>
          <Tabs
            tabs={[
              { id: 'low', label: 'Low' },
              { id: 'medium', label: 'Medium' },
              { id: 'high', label: 'High' },
            ]}
            value={s.quality}
            onChange={(quality) => s.set({ quality })}
          />
        </Card>
        <div className="stack">
          <Card className="stack">
            <h2 className="bb-display">About</h2>
            <Disclaimer />
            <div className="row">
              <Button size="sm" onClick={() => go('privacy')}>
                Privacy
              </Button>
              <Button size="sm" onClick={() => go('terms')}>
                Terms
              </Button>
              <Button size="sm" onClick={() => go('howto')}>
                How to play
              </Button>
            </div>
          </Card>
          <Card className="stack">
            <h2 className="bb-display">Your data</h2>
            <p className="hint">Clears your team, career, saved game and guest account on this device.</p>
            <Button variant="leather" icon="trash" onClick={() => setConfirm(true)}>
              Reset everything
            </Button>
          </Card>
        </div>
      </div>
      <Modal
        open={confirm}
        title="Reset everything?"
        onClose={() => setConfirm(false)}
        footer={
          <>
            <Button onClick={() => setConfirm(false)}>Cancel</Button>
            <Button variant="leather" onClick={() => void resetAll()}>
              Reset
            </Button>
          </>
        }
      >
        <p>Your career and achievements on this device will be gone for good.</p>
      </Modal>
    </Screen>
  );
}
