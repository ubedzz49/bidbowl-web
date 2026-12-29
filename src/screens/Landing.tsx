import { lazy, Suspense, useEffect, useState } from 'react';
import { Button, Card, Icon, type IconName } from '../ui';
import { Backdrop, Disclaimer, Logo, Wordmark } from '../app/layout';
import { useNav } from '../app/nav';
import { startLocal } from '../app/services';
import { offlineSetup, quickSeats } from '../app/setup';
import { readyTeam, useMyTeam } from '../app/useMyTeam';
import { useNewGame } from '../app/useNewGame';

const Hero = lazy(() => import('./LandingHero'));

const STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'gavel', title: 'Win the auction', text: 'A fixed purse, a ticking hammer and rivals who want the same player.' },
  { icon: 'users', title: 'Pick your side', text: 'Set the batting order, hold back a bowler for the end, call the toss.' },
  { icon: 'bat', title: 'Captain every ball', text: 'Choose your shot or your delivery and read what the other captain will do.' },
];
const MODES: { icon: IconName; title: string; text: string }[] = [
  { icon: 'play', title: 'Solo', text: 'Against computer captains, no internet needed.' },
  { icon: 'device', title: 'Same device', text: 'Two to eight people round one screen.' },
  { icon: 'globe', title: 'Online', text: 'Bid against players from anywhere.' },
  { icon: 'users', title: 'Friends', text: 'A private room with a six-letter code.' },
];

export default function Landing() {
  const { go } = useNav();
  const [team] = useMyTeam();
  const [hero, setHero] = useState(false);
  // the 3D stage waits until the page is up and usable
  useEffect(() => {
    const t = setTimeout(() => setHero(true), 600);
    return () => clearTimeout(t);
  }, []);

  const [ask, newGameDialog] = useNewGame();
  const playNow = () => ask(() => startLocal(offlineSetup({ format: 'blitz', tournament: 'knockout', seats: quickSeats(readyTeam(team)), difficulty: 'normal' })));

  return (
    <div className="landing">
      {newGameDialog}
      <section className="hero">
        <Backdrop />
        {hero && (
          <Suspense fallback={null}>
            <Hero />
          </Suspense>
        )}
        <div className="hero-copy">
          <Logo size={76} />
          <h1>
            <Wordmark size="inherit" />
          </h1>
          <p className="hero-line">Buy your eleven under the hammer. Then captain them, ball by ball.</p>
          <div className="row">
            <Button variant="brass" size="lg" icon="play" onClick={playNow}>
              Play now
            </Button>
            <Button size="lg" onClick={() => go('home')}>
              All modes
            </Button>
          </div>
          <p className="hero-note">Free, in your browser. No sign up.</p>
        </div>
      </section>

      <section className="band">
        <h2 className="bb-display">How it works</h2>
        <ol className="steps">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <Card>
                <span className="step-icon">
                  <Icon name={s.icon} size={30} />
                </span>
                <h3 className="bb-display">
                  {i + 1}. {s.title}
                </h3>
                <p>{s.text}</p>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      <section className="band band-turf">
        <h2 className="bb-display">Ways to play</h2>
        <ul className="mode-grid">
          {MODES.map((m) => (
            <li key={m.title}>
              <Icon name={m.icon} size={28} />
              <strong className="bb-display">{m.title}</strong>
              <span>{m.text}</span>
            </li>
          ))}
        </ul>
        <Button variant="brass" size="lg" onClick={() => go('home')}>
          Start playing
        </Button>
      </section>

      <footer className="foot">
        <span className="brand">
          <Logo size={28} />
          <Wordmark size={18} />
        </span>
        <nav>
          <button type="button" onClick={() => go('howto')}>
            How to play
          </button>
          <button type="button" onClick={() => go('privacy')}>
            Privacy
          </button>
          <button type="button" onClick={() => go('terms')}>
            Terms
          </button>
        </nav>
        <Disclaimer />
      </footer>
    </div>
  );
}
