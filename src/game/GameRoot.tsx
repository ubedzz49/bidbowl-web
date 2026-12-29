import './game.css';
import { useEffect, useMemo, useState } from 'react';
import type { GameSession } from '../session/types';
import { Button, Icon, toast, useSession } from '../ui';
import { Coach } from '../tutorial/Coach';
import { Auction } from './auction/Auction';
import { Awards } from './Awards';
import type { Ctl } from './common';
import { Emotes } from './Emotes';
import { haptic, play } from './lib/fx';
import { focusMatch } from './lib/flow';
import { Lineup } from './Lineup';
import { Result } from './match/Breaks';
import { Match } from './match/Match';
import { PauseMenu } from './PauseMenu';
import { Squads } from './Squads';
import { Toss } from './Toss';
import { Tournament } from './Tournament';

export interface GameRootProps {
  session: GameSession;
  onExit(reason?: string): void;
  onRematch?(): void;
}

/** Sounds for what happens at the auction and around the table. The match screen voices the balls. */
function useGameSounds(session: GameSession) {
  useEffect(
    () =>
      session.onEvents((events, view) => {
        for (const e of events) {
          if (e.type === 'BID_PLACED') {
            const before = view.auction.lot?.history.at(-2)?.seat;
            const outbid = before !== undefined && session.localSeats.includes(before) && !session.localSeats.includes(e.seat);
            play(outbid ? 'outbid' : 'bid');
            if (outbid) haptic('warning');
          } else if (e.type === 'LOT_SOLD') {
            play('hammer');
            setTimeout(() => play('sold'), 180);
            if (session.localSeats.includes(e.seat)) haptic('success');
          } else if (e.type === 'LOT_UNSOLD') play('unsold');
          else if (e.type === 'LOT_OPENED') play('whoosh');
          else if (e.type === 'AUCTION_ENDED') {
            const signed = e.autoFilled.filter((a) => session.localSeats.includes(a.seat)).length;
            if (signed) toast(`${signed} free ${signed === 1 ? 'player' : 'players'} added to fill your squad`);
          } else if (e.type === 'SEAT_AWAY' && !session.localSeats.includes(e.seat)) {
            toast(e.away ? `${view.teams[e.seat]!.name} dropped out. The computer is playing for them` : `${view.teams[e.seat]!.name} is back`);
          }
        }
      }),
    [session],
  );
}

export default function GameRoot({ session, onExit, onRematch }: GameRootProps) {
  const { view, online, connection } = useSession(session);
  const ctl = useMemo<Ctl>(
    () => ({ session, view, online, local: session.localSeats, offline: session.mode === 'local' }),
    [session, view, online],
  );
  const [watching, setWatching] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  useGameSounds(session);

  // Escape, and the Android back button that the app turns into Escape, open the menu
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('[aria-modal="true"]')) setMenu(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const card = watching?.startsWith('card:') ? view.matches[watching.slice(5)] : undefined;
  const matchId = focusMatch(view, ctl.local, card ? null : watching);
  const match = matchId ? view.matches[matchId]! : null;
  const spectating = !!match && !ctl.local.some((s) => s === match.home || s === match.away);
  const openMenu = () => setMenu(true);

  let screen: React.ReactNode;
  let ownMenu = false;
  if (view.phase === 'finished' && view.awards) {
    screen = <Awards ctl={ctl} awards={view.awards} onHome={() => onExit()} onRematch={onRematch} />;
    ownMenu = true;
  } else if (view.phase === 'auction') screen = <Auction ctl={ctl} />;
  else if (view.phase === 'squads') screen = <Squads ctl={ctl} />;
  else if (match && match.phase === 'lineup') screen = <Lineup ctl={ctl} match={match} />;
  else if (match && match.phase === 'toss') screen = <Toss ctl={ctl} match={match} />;
  else if (match) {
    screen = <Match key={match.id} ctl={ctl} match={match} onMenu={openMenu} onBack={spectating ? () => setWatching(null) : undefined} extra={ctl.offline ? undefined : <Emotes ctl={ctl} inline />} />;
    ownMenu = true;
  } else {
    screen = <Tournament ctl={ctl} onWatch={setWatching} onLeave={() => onExit()} />;
  }

  return (
    <div className="g-root" data-phase={view.phase} data-online={ctl.offline ? undefined : true}>
      {screen}
      {!ownMenu && (
        <button type="button" className="g-tool g-menu-btn" aria-label="Menu" data-testid="menu" onClick={openMenu}>
          <Icon name="pause" size={18} />
        </button>
      )}
      {card && !match && (
        <div className="g-overlay">
          <Result ctl={ctl} match={card} onClose={() => setWatching(null)} />
        </div>
      )}
      {!ctl.offline && view.phase !== 'finished' && !(match && match.innings.length) && <Emotes ctl={ctl} />}
      {connection !== 'ok' && (
        <div className="g-banner" role="alert">
          <Icon name="wifiOff" />
          {connection === 'reconnecting' ? 'Reconnecting. Your seat is safe.' : 'The connection is closed.'}
          {connection === 'closed' && (
            <Button size="sm" variant="brass" onClick={() => onExit('The game connection closed')}>
              Home
            </Button>
          )}
        </div>
      )}
      {menu && <PauseMenu ctl={ctl} onClose={() => setMenu(false)} onLeave={() => onExit()} />}
      {ctl.offline && !menu && view.phase !== 'finished' && <Coach session={session} />}
    </div>
  );
}
