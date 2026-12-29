import { keyOnControl } from '../../ui/keys';
import { zoomOf } from '../../ui/zoom';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Lot, Team } from '@bidbowl/engine';
import { Button, Card, Flag, Icon, Meter, Money, Portrait, RingTimer, RoleIcon, Sheet, TeamBadge, useNow } from '../../ui';
import { TeamName, type Ctl } from '../common';
import { SquadViewer } from '../SquadViewer';
import { needs, paddle, seatForKey } from '../lib/auction';
import { haptic, play } from '../lib/fx';
import { player, ROLE_NAME, TEMPER_TEXT } from '../lib/text';

function HammerRing({ ctl, lot }: { ctl: Ctl; lot: Lot }) {
  const quick = ctl.view.auction.round === 'accelerated' ? 0.6 : 1;
  const total = Math.round((lot.bid === null ? ctl.view.rules.ms.lotOpen : ctl.view.rules.ms.lotBid) * quick);
  const now = useNow(ctl.session.now, 10);
  const secs = lot.status === 'open' ? Math.ceil((lot.endsAt - now) / 1000) : 0;
  useEffect(() => {
    if (secs === 2 || secs === 1) play('tick');
  }, [secs, lot.endsAt]);
  if (lot.status !== 'open') return null;
  const urgent = lot.endsAt - now <= 2000;
  return (
    <div className={urgent ? 'g-hammer-ring g-urgent' : 'g-hammer-ring'}>
      <RingTimer endsAt={lot.endsAt} total={total} now={ctl.session.now} size={64} />
      <span>{urgent ? 'Going' : 'Hammer'}</span>
    </div>
  );
}

function LotCard({ ctl, lot }: { ctl: Ctl; lot: Lot }) {
  const p = player(lot.playerId);
  const leader = lot.leader === null ? null : ctl.view.teams[lot.leader]!;
  return (
    <Card tier={p.tier} className="g-lot" key={lot.playerId}>
      <div className="g-lot-face">
        <Portrait playerId={p.id} size={128} />
        <span className={`g-tier g-tier-${p.tier}`}>{p.tier}</span>
      </div>
      <div className="g-lot-info">
        <LotName name={p.name} />
        <p className="g-lot-role">
          <RoleIcon role={p.role} size={18} />
          {ROLE_NAME[p.role]}
          {p.bowlStyle ? `, ${p.bowlStyle}` : ''}
          <Flag country={p.country} size={13} />
          {p.overseas && <span className="g-tag">Overseas</span>}
        </p>
        <dl className="g-stats">
          <div>
            <dt>Bat</dt>
            <dd className="bb-num">{p.bat}</dd>
            <Meter value={p.bat} max={110} tone="brass" />
          </div>
          <div>
            <dt>Bowl</dt>
            <dd className="bb-num">{p.bowl}</dd>
            <Meter value={p.bowl} max={110} tone="sky" />
          </div>
        </dl>
        <p className="g-lot-temper">{TEMPER_TEXT[p.role === 'BOWL' ? p.bowlTemper : p.batTemper]}</p>
      </div>
      <div className="g-lot-money">
        <div className="g-price">
          <span className="g-label">{leader ? 'Top bid' : 'Base price'}</span>
          <span key={lot.bid ?? 'base'} className="g-stamp bb-display">
            <Money lakhs={lot.bid ?? p.basePrice} />
          </span>
          <span className="g-holder">{leader ? <TeamName team={leader} size={20} /> : 'No bids yet'}</span>
        </div>
        <HammerRing ctl={ctl} lot={lot} />
      </div>
    </Card>
  );
}

function Rival({ ctl, team, lot, onOpen }: { ctl: Ctl; team: Team; lot: Lot | null; onOpen(): void }) {
  const leading = lot?.leader === team.seat;
  const passed = !!lot && !leading && lot.passed.includes(team.seat);
  const bids = lot?.history.filter((h) => h.seat === team.seat).length ?? 0;
  const n = needs(ctl.view, team.seat);
  const offline = !ctl.offline && team.control === 'human' && !ctl.online.includes(team.seat);
  return (
    <button
      type="button"
      data-seat={team.seat}
      className={`g-rival${leading ? ' g-rival-lead' : ''}${passed ? ' g-rival-passed' : ''}`}
      onClick={onOpen}
      title={`${team.name}: ${n.have} of ${n.max} players, ${n.bowlers} bowlers, ${n.keepers} keepers. Tap to see the squad`}
    >
      <span key={bids} className={bids ? 'g-raise' : undefined}>
        <TeamBadge team={team} size={30} />
      </span>
      <span className="g-rival-text">
        <span className="g-ellipsis">{team.name}</span>
        <span className="g-rival-sub bb-num">
          <Money lakhs={team.purse} /> · {n.have}/{n.max}
        </span>
      </span>
      {(leading || passed || team.away || offline) && (
        <span className="g-rival-flag">{team.away || offline ? 'Away' : leading ? 'Leads' : 'Out'}</span>
      )}
    </button>
  );
}

function NeedsPanel({ ctl, seat, onSquad }: { ctl: Ctl; seat: number; onSquad(): void }) {
  const n = needs(ctl.view, seat);
  const item = (label: string, value: string, ok: boolean) => (
    <li className={ok ? 'g-ok' : undefined}>
      <span>{label}</span>
      <b className="bb-num">{value}</b>
      {ok && <Icon name="check" size={12} />}
    </li>
  );
  return (
    <aside className="g-needs" data-coach="needs">
      <h3>Your needs</h3>
      <ul>
        {item('Squad', `${n.have}/${n.min}${n.max > n.min ? `-${n.max}` : ''}`, n.have >= n.min)}
        {item('Keeper', `${n.keepers}/1`, n.keepers >= 1)}
        {item('Bowlers', `${n.bowlers}/${n.bowlersMin}`, n.bowlers >= n.bowlersMin)}
        {item('Overseas', `${n.overseas}/${n.overseasMax}`, false)}
        <li>
          <span>Purse</span>
          <b>
            <Money lakhs={n.purse} />
          </b>
        </li>
      </ul>
      <Button size="sm" onClick={onSquad} icon="users">
        Squads
      </Button>
    </aside>
  );
}

function SaleLog({ ctl, limit }: { ctl: Ctl; limit?: number }) {
  const log = [...ctl.view.auction.log].reverse().slice(0, limit);
  if (!log.length) return <p className="g-empty">No sales yet.</p>;
  // an unsold player comes round again, so the key is the place in the log, not the player
  const total = ctl.view.auction.log.length;
  return (
    <ul className="g-sales">
      {log.map((s, i) => {
        const team = s.seat === null ? null : ctl.view.teams[s.seat]!;
        return (
          <li key={total - i}>
            {team ? <TeamBadge team={team} size={20} /> : <span className="g-unsold-dot" />}
            <span className="g-ellipsis">{player(s.playerId).name}</span>
            <b className="bb-num">{s.price === null ? 'Unsold' : <Money lakhs={s.price} />}</b>
          </li>
        );
      })}
    </ul>
  );
}

/** The name in the largest size at which its longest word still fits on one line. */
function LotName({ name }: { name: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.setProperty('--fit', '1');
      const over = el.scrollWidth / Math.max(1, el.clientWidth);
      if (over > 1) el.style.setProperty('--fit', String(Math.max(0.5, 0.98 / over)));
    };
    fit();
    void document.fonts?.ready.then(fit);
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [name]);
  return (
    <h2 ref={ref} className="bb-display g-lot-name">
      {name}
    </h2>
  );
}

/** The hammer comes down and the card flies to the buyer's paddle. */
function Slam({ ctl, lot }: { ctl: Ctl; lot: Lot }) {
  const card = useRef<HTMLDivElement>(null);
  const sold = lot.status === 'sold';
  const team = sold && lot.leader !== null ? ctl.view.teams[lot.leader]! : null;
  useEffect(() => {
    const el = card.current;
    const target = team && document.querySelector(`[data-seat="${team.seat}"]`);
    if (!el?.animate || !target) return;
    const from = el.getBoundingClientRect();
    const to = target.getBoundingClientRect();
    const k = zoomOf(el);
    const dx = (to.left + to.width / 2 - (from.left + from.width / 2)) / k;
    const dy = (to.top + to.height / 2 - (from.top + from.height / 2)) / k;
    const run = el.animate(
      [{ transform: 'none', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) scale(.12)`, opacity: 0.3 }],
      { duration: 450, delay: Math.max(0, ctl.view.rules.ms.lotResult - 550), easing: 'cubic-bezier(.5,0,.8,.4)', fill: 'forwards' },
    );
    return () => run.cancel();
  }, [lot.playerId, team?.seat]); // eslint-disable-line react-hooks/exhaustive-deps
  const p = player(lot.playerId);
  return (
    <div className="g-slam" role="status">
      <div ref={card} className="g-slam-card">
        {sold && (
          <svg className="g-gavel" viewBox="0 0 64 64" aria-hidden>
            <path d="m24 10 12-7 16 24-12 8z" fill="var(--brass)" stroke="var(--night)" strokeWidth="3" />
            <path d="M32 28 8 54" stroke="var(--night)" strokeWidth="10" strokeLinecap="round" />
            <path d="M32 28 8 54" stroke="var(--brass)" strokeWidth="5" strokeLinecap="round" />
          </svg>
        )}
        <Portrait playerId={p.id} size={72} teamColor={team?.color} />
        <strong className={sold ? 'g-verdict bb-display' : 'g-verdict g-verdict-unsold bb-display'}>{sold ? 'Sold' : 'Unsold'}</strong>
        <span className="g-ellipsis g-slam-name">{p.name}</span>
        {team && (
          <span className="g-slam-to">
            <TeamName team={team} size={22} />
            <Money lakhs={lot.bid!} />
          </span>
        )}
      </div>
    </div>
  );
}

function BidPaddle({ ctl, seat, multi, lot }: { ctl: Ctl; seat: number; multi: boolean; lot: Lot | null }) {
  const team = ctl.view.teams[seat]!;
  const p = paddle(ctl.view, seat);
  // feels instant online: the button reacts before the server answers
  const [sent, setSent] = useState<number | null>(null);
  useEffect(() => setSent(null), [lot?.playerId, lot?.bid, lot?.leader]);
  useEffect(() => {
    if (sent === null) return;
    const t = setTimeout(() => setSent(null), 1500);
    return () => clearTimeout(t);
  }, [sent]);
  const bid = () => {
    if (!p.canBid || sent !== null) return;
    haptic('tap');
    setSent(p.amount);
    ctl.session.send({ type: 'BID', seat, amount: p.amount });
  };
  const pass = () => ctl.session.send({ type: 'PASS', seat });
  const open = lot?.status === 'open';
  return (
    <div className={`g-paddle${multi ? ' g-paddle-multi' : ''}${p.leading ? ' g-paddle-lead' : ''}`} data-seat={multi ? seat : undefined} style={{ ['--team' as string]: team.color }}>
      {multi && (
        <div className="g-paddle-head">
          <kbd>{seat + 1}</kbd>
          <TeamName team={team} size={18} />
          <span className="bb-num">
            <Money lakhs={team.purse} />
          </span>
        </div>
      )}
      <div className="g-paddle-buttons">
        <Button variant="brass" size={multi ? 'md' : 'lg'} className="g-bid" disabled={!p.canBid} onClick={bid} data-coach="bid" data-testid={`bid-${seat}`}>
          {sent !== null ? 'Bidding' : p.leading ? 'You lead' : <>Bid <Money lakhs={p.amount} /></>}
        </Button>
        <Button size={multi ? 'md' : 'lg'} className="g-pass" disabled={!open || p.leading || p.passed} onClick={pass} data-coach="pass" data-testid={`pass-${seat}`}>
          {p.passed ? 'Passed' : 'Pass'}
        </Button>
      </div>
      <p className="g-paddle-note" role="status">
        {p.note ?? ''}
      </p>
    </div>
  );
}

export function Auction({ ctl }: { ctl: Ctl }) {
  const { view, local, session } = ctl;
  const lot = view.auction.lot;
  const [squadOf, setSquadOf] = useState<number | null>(null);
  const [needsOf, setNeedsOf] = useState(local[0] ?? 0);
  const [sales, setSales] = useState(false);
  const [finish, setFinish] = useState(false);
  const me = local.includes(needsOf) ? needsOf : (local[0] ?? 0);
  const multi = local.length > 1;
  const rivals = useMemo(() => view.teams.filter((t) => multi || !local.includes(t.seat)), [view.teams, local, multi]);

  const keys = useRef({ view, local });
  keys.current = { view, local };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('[aria-modal="true"], .g-cover, .g-coach')) return;
      const { view, local } = keys.current;
      const bid = (seat: number) => {
        const p = paddle(view, seat);
        if (p.canBid) session.send({ type: 'BID', seat, amount: p.amount });
        else play('error');
      };
      const only = local.length === 1 ? local[0]! : null;
      const seat = seatForKey(e.key, local);
      if (seat !== null) bid(seat);
      else if (only !== null && (e.code === 'Space' || e.key === 'Enter')) {
        if (keyOnControl(e)) return;
        e.preventDefault();
        bid(only);
      } else if (only !== null && e.key.toLowerCase() === 'p' && view.auction.lot?.status === 'open') session.send({ type: 'PASS', seat: only });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [session]);

  return (
    <div className={`g-auction${multi ? ' g-auction-multi' : ''}`}>
      <div className="g-rivals">
        {rivals.map((t) => (
          <Rival key={t.seat} ctl={ctl} team={t} lot={lot} onOpen={() => setSquadOf(t.seat)} />
        ))}
      </div>
      <NeedsPanel ctl={ctl} seat={me} onSquad={() => setSquadOf(me)} />
      <main className="g-stage">
        <p className="g-round">
          {view.auction.round === 'accelerated' ? 'Quick round for unsold players' : 'Auction'}
          <span className="bb-num"> · {view.auction.remaining} more to come</span>
        </p>
        {lot && <LotCard ctl={ctl} lot={lot} />}
        {lot && lot.status !== 'open' && <Slam key={lot.playerId} ctl={ctl} lot={lot} />}
      </main>
      <aside className="g-log">
        <h3>Last sales</h3>
        <SaleLog ctl={ctl} limit={12} />
      </aside>
      <footer className="g-paddles">
        {multi && (
          <label className="g-needs-pick">
            Needs for
            <select value={me} onChange={(e) => setNeedsOf(Number(e.target.value))}>
              {local.map((s) => (
                <option key={s} value={s}>
                  {view.teams[s]!.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="g-paddle-grid" data-count={local.length}>
          {local.map((seat) => (
            <BidPaddle key={seat} ctl={ctl} seat={seat} multi={multi} lot={lot} />
          ))}
        </div>
        <div className="g-paddle-extra">
          {!multi && local[0] !== undefined && (
            <span className="g-my-purse" data-seat={local[0]}>
              <TeamName team={view.teams[local[0]]!} size={20} />
            </span>
          )}
          <Button size="sm" variant="ghost" className="g-sales-btn" onClick={() => setSales(true)}>
            Sales
          </Button>
          {ctl.offline && (
            <Button size="sm" variant="ghost" data-testid="auto-auction" onClick={() => (finish ? session.send({ type: 'AUTO_AUCTION' }) : setFinish(true))} onBlur={() => setFinish(false)}>
              {finish ? 'Tap again to finish' : 'Finish auction for me'}
            </Button>
          )}
        </div>
      </footer>
      <Sheet open={sales} title="Sold so far" onClose={() => setSales(false)}>
        <SaleLog ctl={ctl} />
      </Sheet>
      <SquadViewer ctl={ctl} seat={squadOf} onClose={() => setSquadOf(null)} />
    </div>
  );
}
