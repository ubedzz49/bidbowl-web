import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react';
import { Button, Card, RoleIcon, Tabs } from '../ui';
import { sound } from '../audio';
import { Screen } from '../app/layout';

const tutorialModules = import.meta.glob<{ default: ComponentType<{ onDone(): void; onExit(): void }> }>('../tutorial/{index,Tutorial,TutorialRoot}.tsx');
const loadTutorial = Object.values(tutorialModules)[0];
const Tutorial = loadTutorial ? lazy(loadTutorial) : null;

type Topic = 'auction' | 'lineup' | 'match' | 'formats';

export default function HowTo() {
  const [topic, setTopic] = useState<Topic>('auction');
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    sound.music(false);
    return () => sound.music(true);
  }, [playing]);

  if (playing && Tutorial) {
    return (
      <div className="game-host">
        <Suspense fallback={<p className="empty">Opening the tutorial</p>}>
          <Tutorial onDone={() => setPlaying(false)} onExit={() => setPlaying(false)} />
        </Suspense>
      </div>
    );
  }

  return (
    <Screen
      title="How to play"
      actions={
        Tutorial && (
          <Button size="sm" variant="brass" icon="play" onClick={() => setPlaying(true)}>
            Tutorial
          </Button>
        )
      }
    >
      <div className="stack">
        <Tabs
          tabs={[
            { id: 'auction', label: 'Auction' },
            { id: 'lineup', label: 'Line-up' },
            { id: 'match', label: 'Match' },
            { id: 'formats', label: 'Formats' },
          ]}
          value={topic}
          onChange={setTopic}
        />
        <Card className="prose">
          {topic === 'auction' && (
            <>
              <h2>Buy your squad</h2>
              <p>Players come up one at a time. Tap Bid to raise by one step, or Pass to drop out of that player. When the ring runs out, the hammer falls and the highest bid wins.</p>
              <p>Watch your purse: you must keep enough aside to fill your remaining places. Overseas players are limited, and you need bowlers and a keeper.</p>
              <div className="roles">
                <span>
                  <RoleIcon role="BAT" /> Batter
                </span>
                <span>
                  <RoleIcon role="WK" /> Keeper
                </span>
                <span>
                  <RoleIcon role="AR" /> All-rounder
                </span>
                <span>
                  <RoleIcon role="BOWL" /> Bowler
                </span>
              </div>
            </>
          )}
          {topic === 'lineup' && (
            <>
              <h2>Pick your side</h2>
              <p>Choose who plays and the batting order. You need enough bowlers to cover all the overs, and no bowler may go over the limit. Win the toss and you choose to bat or bowl.</p>
              <p>Some players lift their game under pressure, others like a calm day. The mood of the innings changes how they perform.</p>
            </>
          )}
          {topic === 'match' && (
            <>
              <h2>Out-think the other captain</h2>
              <p>Every ball, the batting side picks an intent and the bowling side picks a delivery, both in secret.</p>
              <ul>
                <li>
                  <strong>Defend</strong> keeps your wicket safe. <strong>Rotate</strong> takes the easy runs.
                </li>
                <li>
                  <strong>Attack</strong> looks for boundaries. <strong>Slog</strong> goes for six and is limited.
                </li>
                <li>
                  <strong>Good length</strong>, <strong>yorker</strong>, <strong>bouncer</strong> and <strong>slower ball</strong> each beat some intents and lose to others. The hint under the buttons tells you which.
                </li>
              </ul>
              <p>Playing offline? Tap the timing bar in the brass zone while the bowler runs in for a cleaner hit.</p>
            </>
          )}
          {topic === 'formats' && (
            <>
              <h2>Three lengths</h2>
              <ul>
                <li>
                  <strong>Blitz</strong>: 5 overs, 7 a side.
                </li>
                <li>
                  <strong>Classic</strong>: 10 overs, 11 a side, one impact swap.
                </li>
                <li>
                  <strong>Marathon</strong>: 20 overs, 11 a side, rain can change the target.
                </li>
              </ul>
              <p>Play a knockout for a quick winner, or a league with a points table.</p>
            </>
          )}
        </Card>
      </div>
    </Screen>
  );
}
