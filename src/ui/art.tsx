import { useEffect, useState, type ReactElement } from 'react';
import { getPlayer, type Role, type Tier } from '@bidbowl/engine';

const night = 'var(--night)';

const hash = (n: number, salt: number) => {
  let h = Math.imul(n + 1, 2654435761) ^ Math.imul(salt + 7, 40503);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return (h ^ (h >>> 13)) >>> 0;
};

export const TIER_COLOR: Record<Tier, string> = { legend: '#e8ae3c', elite: '#c5352c', gold: '#c99a1d', silver: '#8fa393' };
const SKIN = ['#f3c9a0', '#e0a878', '#c98d5e', '#a56b45', '#7f4f33', '#5c3824'];
const HAIR = ['#1b1210', '#2e1d14', '#4a2c18', '#7a4a22', '#14141c'];

function playerTier(id: number): Tier {
  try {
    return getPlayer(id)?.tier ?? 'silver';
  } catch {
    return 'silver';
  }
}

const DARK = '#24364a';
const pictures = new Map<string, Promise<string> | string>();
let queue: Promise<unknown> = Promise.resolve();
let no3d = false;

/** One picture at a time, so a long list never holds up a frame for long. */
function takePicture(playerId: number, color: string, accent: string): Promise<string> | string {
  const key = `${playerId}|${color}`;
  const have = pictures.get(key);
  if (have) return have;
  const job = queue.then(async () => {
    const { portrait } = await import('../scene/portrait');
    const p = getPlayer(playerId)!;
    await new Promise((r) => setTimeout(r, 0));
    const url = await portrait({ name: p.name, role: p.role, color, accent });
    pictures.set(key, url);
    return url;
  });
  queue = job.catch(() => {});
  job.catch(() => { no3d = true; pictures.delete(key); });
  pictures.set(key, job);
  return job;
}

/** Head and shoulders of the same made-up cricketer who walks out in the match. Never a likeness of anybody. */
export function Portrait({ playerId, size = 64, teamColor }: { playerId: number; size?: number; teamColor?: string }) {
  const color = teamColor ?? DARK, accent = teamColor ? '#fbf1dc' : '#e8ae3c';
  const now = pictures.get(`${playerId}|${color}`);
  const [url, setUrl] = useState<string | null>(typeof now === 'string' ? now : null);
  const [plain, setPlain] = useState(no3d);
  useEffect(() => {
    if (no3d) return setPlain(true);
    let alive = true;
    const got = takePicture(playerId, color, accent);
    if (typeof got === 'string') setUrl(got);
    else {
      setUrl(null);
      got.then((u) => alive && setUrl(u), () => alive && setPlain(true));
    }
    return () => void (alive = false);
  }, [playerId, color, accent]);
  return (
    <span className="bb-portrait" style={{ width: size, ['--tier' as string]: TIER_COLOR[playerTier(playerId)] }} aria-hidden>
      {url ? <img src={url} alt="" draggable={false} /> : plain ? <Drawing playerId={playerId} teamColor={teamColor} /> : null}
    </span>
  );
}

/** Drawn stand-in for devices without 3D. */
function Drawing({ playerId, teamColor }: { playerId: number; teamColor?: string }) {
  const pick = <T,>(list: readonly T[], salt: number): T => list[hash(playerId, salt) % list.length]!;
  const tier = playerTier(playerId);
  const tc = TIER_COLOR[tier];
  const skin = pick(SKIN, 1);
  const hair = pick(HAIR, 2);
  const head = pick([12.5, 13.5, 14.5], 3);
  const shoulders = pick([22, 25, 28], 4);
  const headgear = hash(playerId, 5) % 3; // helmet, cap, hair
  const beard = hash(playerId, 6) % 4; // none, stubble, full, moustache
  const glasses = hash(playerId, 8) % 6 === 0;
  const shirt = teamColor ?? tc;
  return (
    <svg viewBox="0 0 64 64" aria-hidden>
      <rect x="1.5" y="1.5" width="61" height="61" rx="14" fill="var(--cream-2)" />
      <path d="M1.5 40 62.5 18v30.5a14 14 0 0 1-14 14h-33a14 14 0 0 1-14-14z" fill={tc} opacity=".28" />
      <path d={`M${32 - shoulders} 62.5c1-12 ${shoulders * 0.5}-17 ${shoulders}-17s${shoulders - 1} 5 ${shoulders} 17z`} fill={shirt} stroke={night} strokeWidth="2" />
      <path d="m26 46 6 7 6-7" fill="none" stroke="var(--cream)" strokeWidth="2.5" strokeLinecap="round" />
      <rect x="27" y="37" width="10" height="11" rx="4" fill={skin} />
      <ellipse cx="32" cy="29" rx={head} ry="14.5" fill={skin} stroke={night} strokeWidth="2" />
      {beard === 2 && <path d={`M${32 - head} 30c0 9 6 14 ${head} 14s${head}-5 ${head}-14c-3 6-7 5-${head} 5s-${head - 3} 1-${head}-5z`} fill={hair} />}
      {beard === 1 && <path d={`M${33 - head} 34c2 6 6 9.5 ${head - 1} 9.5s${head - 3}-3.5 ${head - 1}-9.5c-4 5-20 5-${(head - 1) * 2} 0z`} fill={hair} opacity=".35" />}
      {(beard === 2 || beard === 3) && <path d="M26.5 35.5c2-2 4-2 5.5-.6 1.5-1.4 3.5-1.4 5.5.6-2 1-4 .9-5.5.2-1.5.7-3.5.8-5.5-.2z" fill={hair} />}
      <circle cx="26.5" cy="28.5" r="1.8" fill={night} />
      <circle cx="37.5" cy="28.5" r="1.8" fill={night} />
      {glasses && (
        <g fill="none" stroke={night} strokeWidth="1.4">
          <circle cx="26.5" cy="28.5" r="4.2" />
          <circle cx="37.5" cy="28.5" r="4.2" />
          <path d="M30.7 28.5h2.6" />
        </g>
      )}
      <path d={hash(playerId, 9) % 2 ? 'M28.5 39c2.3 1.8 4.7 1.8 7 0' : 'M29 39.5h6'} fill="none" stroke={night} strokeWidth="1.8" strokeLinecap="round" />
      {headgear === 0 && (
        <g stroke={night} strokeWidth="2" strokeLinejoin="round">
          <path d={`M${31 - head} 26c-1-13 6-19 ${head + 1}-19s${head + 2} 6 ${head + 1} 19c-7-5-${head * 2 - 2}-5-${head * 2 + 2} 0z`} fill={tc} />
          <path d={`M${31 - head} 25v9M${33 + head} 25v9`} fill="none" />
          <path d="M29 9.5h6" fill="none" stroke="var(--cream)" />
        </g>
      )}
      {headgear === 1 && (
        <g stroke={night} strokeWidth="2" strokeLinejoin="round">
          <path d={`M${32 - head} 22c0-10 6-14 ${head}-14s${head} 4 ${head} 14z`} fill={tc} />
          <path d={`M${32 - head} 21c8-3 ${head + 6}-2 ${head * 2 + 6} 2.5-6 .5-10-.5-13-1z`} fill={tc} />
        </g>
      )}
      {headgear === 2 && <path d={`M${32 - head} 27c-2-13 4-19 ${head + 1}-19 7 0 ${head + 2} 5 ${head - 1} 19-1-6-3-8-5-10-5 4-11 4-${head + 2} 3-2 2-3 4-3 7z`} fill={hair} stroke={night} strokeWidth="1.5" />}
      <rect x="1.5" y="1.5" width="61" height="61" rx="14" fill="none" stroke={tier === 'legend' ? 'var(--brass)' : night} strokeWidth="3" />
    </svg>
  );
}

const ROLE_LABEL: Record<Role, string> = { BAT: 'Batter', WK: 'Wicketkeeper', AR: 'All-rounder', BOWL: 'Bowler' };
const BAT = <path d="m13.5 3 4 4-8 9.5-4-4zM7.5 14.5 3 19" />;
const BALL = (cx: number, cy: number, r: number) => (
  <>
    <circle cx={cx} cy={cy} r={r} fill="var(--leather)" />
    <path d={`M${cx - r * 0.6} ${cy - r * 0.6}l${r * 1.2} ${r * 1.2}`} stroke="var(--cream)" strokeWidth="1.2" />
  </>
);

export function RoleIcon({ role, size = 20 }: { role: Role; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label={ROLE_LABEL[role]}>
      {role === 'BAT' && BAT}
      {role === 'BOWL' && BALL(12, 12, 7.5)}
      {role === 'AR' && (
        <>
          {BAT}
          {BALL(17.5, 17.5, 4.5)}
        </>
      )}
      {role === 'WK' && <path d="M7 20v-4l-3-6c.500-1.5 2-1.5 3 0l1 2V5c0-2 2.5-2 2.5 0V4c0-2 2.8-2 2.8 0v1c0-2 2.7-2 2.7 0v2c0-1.8 2.5-1.8 2.5 0v7c0 3-1 4-2 6z" />}
    </svg>
  );
}

const FLAGS: Record<string, ReactElement> = {
  IN: (
    <>
      <path fill="#f4962f" d="M0 0h30v7H0z" />
      <path fill="#fff" d="M0 7h30v6H0z" />
      <path fill="#1f7a3a" d="M0 13h30v7H0z" />
      <circle cx="15" cy="10" r="2.4" fill="none" stroke="#1c3f8f" strokeWidth="1" />
    </>
  ),
  AU: (
    <>
      <path fill="#14286e" d="M0 0h30v20H0z" />
      <path stroke="#fff" strokeWidth="2.5" d="M0 0l13 9M13 0 0 9" />
      <path stroke="#c8202f" strokeWidth="2" d="M6.5 0v9M0 4.5h13" />
      <g fill="#fff">
        <circle cx="7" cy="15" r="2" />
        <circle cx="22" cy="4" r="1.2" />
        <circle cx="26" cy="9" r="1.2" />
        <circle cx="21" cy="11" r="1.2" />
        <circle cx="23" cy="16" r="1.4" />
      </g>
    </>
  ),
  'GB-ENG': (
    <>
      <path fill="#fff" d="M0 0h30v20H0z" />
      <path fill="#c8202f" d="M12.5 0h5v20h-5zM0 7.5h30v5H0z" />
    </>
  ),
  NZ: (
    <>
      <path fill="#14286e" d="M0 0h30v20H0z" />
      <path stroke="#fff" strokeWidth="2.5" d="M0 0l13 9M13 0 0 9" />
      <path stroke="#c8202f" strokeWidth="2" d="M6.5 0v9M0 4.5h13" />
      <g fill="#c8202f" stroke="#fff" strokeWidth=".600">
        <circle cx="22" cy="4" r="1.5" />
        <circle cx="26" cy="9" r="1.5" />
        <circle cx="19" cy="10" r="1.5" />
        <circle cx="22" cy="16" r="1.7" />
      </g>
    </>
  ),
  ZA: (
    <>
      <path fill="#de3831" d="M0 0h30v10H0z" />
      <path fill="#14286e" d="M0 10h30v10H0z" />
      <path stroke="#fff" strokeWidth="7" fill="none" d="m0 0 13 10L0 20M13 10h17" />
      <path stroke="#007a4d" strokeWidth="4.5" fill="none" d="m0 0 13 10L0 20M13 10h17" />
      <path fill="#111" d="M0 4v12l8-6z" />
    </>
  ),
  WI: (
    <>
      <path fill="#7b1532" d="M0 0h30v20H0z" />
      <circle cx="15" cy="10" r="6.5" fill="#e8ae3c" />
      <path stroke="#1c5a3e" strokeWidth="1.5" fill="none" d="M15 15V8m0 0c-2-2-4-1-4 0m4 0c2-2 4-1 4 0" />
    </>
  ),
  LK: (
    <>
      <path fill="#e8ae3c" d="M0 0h30v20H0z" />
      <path fill="#1f7a3a" d="M2 2h4v16H2z" />
      <path fill="#f4962f" d="M6 2h4v16H6z" />
      <path fill="#7b1532" d="M12 2h16v16H12z" />
      <path fill="#e8ae3c" d="M16 13c2-6 5-7 8-5l-2 1 2 5-3-2-2 2v-2z" />
    </>
  ),
  AF: (
    <>
      <path fill="#111" d="M0 0h10v20H0z" />
      <path fill="#c8202f" d="M10 0h10v20H10z" />
      <path fill="#1f7a3a" d="M20 0h10v20H20z" />
      <circle cx="15" cy="10" r="3.5" fill="none" stroke="#fff" strokeWidth="1.2" />
    </>
  ),
  PK: (
    <>
      <path fill="#0f5c30" d="M0 0h30v20H0z" />
      <path fill="#fff" d="M0 0h8v20H0z" />
      <circle cx="19" cy="10" r="5.5" fill="#fff" />
      <circle cx="20.8" cy="8.5" r="4.8" fill="#0f5c30" />
      <circle cx="23" cy="6" r="1.4" fill="#fff" />
    </>
  ),
  BD: (
    <>
      <path fill="#0f6b47" d="M0 0h30v20H0z" />
      <circle cx="13.5" cy="10" r="6" fill="#d4303f" />
    </>
  ),
};

export function Flag({ country, size = 18 }: { country: string; size?: number }) {
  return (
    <svg width={size * 1.5} height={size} viewBox="0 0 30 20" role="img" aria-label={country} className="bb-flag">
      {FLAGS[country] ?? <path fill="#888" d="M0 0h30v20H0z" />}
    </svg>
  );
}
