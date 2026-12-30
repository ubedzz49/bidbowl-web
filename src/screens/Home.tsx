import { useEffect, useState } from 'react';
import { TeamBadge, Button, Card, Icon, Modal, Sheet, toast, type IconName } from '../ui';
import { platform } from '../platform';
import type { GameTicket } from '../api/types';
import { useNav } from '../app/nav';
import { api, discardSave, joinOnline, resumeLocal, startLocal, useGame } from '../app/services';
import { offlineSetup, quickSeats } from '../app/setup';
import { Disclaimer, Logo, Screen, TABS, Wordmark } from '../app/layout';
import { TeamEditor, nameProblem } from '../app/TeamEditor';
import { readyTeam, useMyTeam } from '../app/useMyTeam';
import { useNewGame } from '../app/useNewGame';
import { useProfile } from '../store/profile';

function Mode({ icon, title, text, onClick, tone = 'cream', note }: { icon: IconName; title: string; text: string; onClick(): void; tone?: 'cream' | 'turf'; note?: string }) {
  return (
    <button type="button" className={`mode mode-${tone}`} onClick={onClick}>
      <span className="mode-icon">
        <Icon name={icon} size={26} />
      </span>
      <span className="mode-text">
        <strong className="bb-display">{title}</strong>
        <small>{note ?? text}</small>
      </span>
    </button>
  );
}

export default function Home() {
  const go = useNav((s) => s.go);
  const save = useGame((s) => s.save);
  const [team, setTeam] = useMyTeam();
  const { seenIntro, set } = useProfile();
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [live, setLive] = useState<{ game: GameTicket; roomCode?: string } | null>(null);
  const [ask, newGameDialog] = useNewGame();
  const doneEditing = () => {
    const problem = nameProblem(team.name);
    if (problem) {
      const usable = readyTeam(team);
      setTeam(usable);
      toast(`${problem}. Your team is now ${usable.name}`, 'bad');
    }
    setEditing(false);
  };
  const shell = platform().shell;
  const online = api().enabled;

  useEffect(() => {
    if (!online) return;
    let alive = true;
    // only for people who have played online before: a first visit makes no requests
    void platform()
      .loadItem('online')
      .then((a) => (a ? api().get<{ game: GameTicket | null; roomCode?: string }>('/play/active') : null))
      .then((r) => alive && setLive(r?.game ? { game: r.game, roomCode: r.roomCode } : null))
      .catch(() => {});
    return () => void (alive = false);
  }, [online]);

  const playNow = () => {
    platform().haptic('heavy');
    ask(() => startLocal(offlineSetup({ format: 'blitz', tournament: 'knockout', seats: quickSeats(readyTeam(team)), difficulty: 'normal' })));
  };
  const onlineRoute = (route: 'queue' | 'room') => () => {
    if (!online) return toast('Online play is not available in this build. Play now works without internet.');
    go(route);
  };

  return (
    <Screen
      back={false}
      wide
      title={
        <span className="brand">
          <Logo size={40} />
          <Wordmark size={24} />
        </span>
      }
      actions={
        <button type="button" className="team-chip" onClick={() => setEditing(true)} aria-label="Edit your team">
          <TeamBadge team={team} size={30} />
          <span>{team.name}</span>
        </button>
      }
    >
      <div className="home">
        {(live || save) && (
          <Card tone="night" className="resume">
            <Icon name="clock" size={24} />
            <p>
              <strong>{live ? 'You have a match in progress' : 'Saved tournament'}</strong>
              {!live && save && <small>{save.state.teams[save.localSeats[0] ?? 0]?.name}</small>}
            </p>
            {!live && <Button size="sm" variant="ghost" icon="trash" aria-label="Delete saved tournament" onClick={() => setConfirm(true)} />}
            <Button size="sm" variant="brass" onClick={live ? () => void joinOnline(live.game, live.roomCode ? 'room' : 'queue', live.roomCode) : resumeLocal}>
              {live ? 'Rejoin' : 'Resume'}
            </Button>
          </Card>
        )}
        <button type="button" className="play-now" onClick={playNow}>
          <span className="play-disc">
            <Icon name="play" size={34} />
          </span>
          <strong className="bb-display">Play now</strong>
          <small>5 overs, you against 3 computer teams. No internet needed.</small>
        </button>
        <div className="modes">
          <Mode icon="device" title="Same device" text="2 to 8 people share this screen" onClick={() => go('setup', { local: 'device' })} />
          <Mode icon="globe" title="Online" text="Bid against other players" note={online ? undefined : 'Not available here'} onClick={onlineRoute('queue')} />
          <Mode icon="users" title="Friends" text="Private room with a code" note={online ? undefined : 'Not available here'} onClick={onlineRoute('room')} />
          <Mode icon="gear" title="Custom game" text="You against the computer, your rules" tone="turf" onClick={() => go('setup', { local: 'solo' })} />
        </div>
        <div className="home-links">
          {shell !== 'app' &&
            TABS.slice(1).map((t) => (
              <Button key={t.route} size="sm" icon={t.icon} onClick={() => go(t.route)}>
                {t.label}
              </Button>
            ))}
          <Button size="sm" icon="help" onClick={() => go('howto')}>
            How to play
          </Button>
        </div>
      </div>

      <Sheet open={editing} title="Your team" onClose={doneEditing} footer={<Button variant="brass" disabled={!!nameProblem(team.name)} onClick={doneEditing}>Done</Button>}>
        <TeamEditor team={team} onChange={setTeam} />
      </Sheet>
      <Modal
        open={confirm}
        title="Delete saved game?"
        onClose={() => setConfirm(false)}
        footer={
          <>
            <Button onClick={() => setConfirm(false)}>Keep it</Button>
            <Button variant="leather" onClick={() => (discardSave(), setConfirm(false))}>
              Delete
            </Button>
          </>
        }
      >
        <p>This tournament cannot be brought back.</p>
      </Modal>
      <Modal
        open={!seenIntro && shell !== 'web'}
        title="Welcome to the auction"
        onClose={() => set({ seenIntro: true })}
        footer={
          <Button variant="brass" block onClick={() => set({ seenIntro: true })}>
            Let's play
          </Button>
        }
      >
        <p>Buy a squad under the hammer, then captain it through the tournament.</p>
        <Disclaimer />
      </Modal>
      {newGameDialog}
    </Screen>
  );
}
