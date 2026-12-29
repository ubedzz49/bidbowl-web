import type { ReactNode } from 'react';
import { Card } from '../ui';
import { Disclaimer, Screen } from '../app/layout';
import { useNav } from '../app/nav';

const PAGES: Record<'privacy' | 'terms' | 'disclaimer', { title: string; body: ReactNode }> = {
  privacy: {
    title: 'Privacy',
    body: (
      <>
        <h2>On your device</h2>
        <p>Your team, settings, career and saved games stay on your device. Playing against the computer sends nothing to us.</p>
        <h2>When you play online</h2>
        <p>We create a guest account with a random id, or use your portal account name if you are signed in there. We store that name, your team name, match results and leaderboard points. We do not ask for your email, phone number or location.</p>
        <h2>Tracking</h2>
        <p>There is no analytics and no advertising tracker of ours. A game portal that hosts Bid &amp; Bowl may show its own ads under its own privacy policy.</p>
        <h2>Deleting</h2>
        <p>Settings, then Reset everything, clears this device and forgets the guest account.</p>
      </>
    ),
  },
  terms: {
    title: 'Terms',
    body: (
      <>
        <h2>Play fair</h2>
        <p>Use team names you would be happy to read out to anyone. Do not cheat, attack the service or spoil games for others. Names and accounts that break this can be removed.</p>
        <h2>No money involved</h2>
        <p>Purses, prices and points are part of the game only. They have no cash value and there is no betting or gambling.</p>
        <h2>As it is</h2>
        <p>The game is offered as it is, without a guarantee that it will always be available or that online records will be kept for ever.</p>
      </>
    ),
  },
  disclaimer: {
    title: 'Disclaimer',
    body: <p>Every player, team and competition in this game is made up.</p>,
  },
};

export default function Legal() {
  const route = useNav((s) => s.route);
  const page = PAGES[route === 'terms' || route === 'disclaimer' ? route : 'privacy'];
  return (
    <Screen title={page.title}>
      <Card className="prose">
        {page.body}
        <Disclaimer />
      </Card>
    </Screen>
  );
}
