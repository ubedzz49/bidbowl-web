// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { ApiClient, ApiError } from '../src/api/client';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const user = { id: 'u1', name: 'Guest', avatar: null, kind: 'guest', createdAt: '' };
const auth = (token: string, expiresAt = Date.now() + 3_600_000) => ({ token, expiresAt, user });

const platform = (portalToken: string | null = null) => {
  const items = new Map<string, string>();
  return {
    items,
    getUserToken: async () => portalToken,
    saveItem: async (k: string, v: string | null) => void (v === null ? items.delete(k) : items.set(k, v)),
    loadItem: async (k: string) => items.get(k) ?? null,
  };
};

const server = (handler: (path: string, init: RequestInit) => Response) => {
  const calls: { path: string; init: RequestInit }[] = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    const path = url.replace('https://api.test', '');
    calls.push({ path, init });
    return handler(path, init);
  }) as unknown as typeof fetch;
  return { calls, fetcher };
};
const make = (p: ReturnType<typeof platform>, fetcher: typeof fetch) => new ApiClient({ base: 'https://api.test/', platform: p, fetch: fetcher });
const auths = (calls: { path: string; init: RequestInit }[]) => calls.map((c) => (c.init.headers as Record<string, string>).authorization);

describe('ApiClient', () => {
  it('logs in as a guest once and keeps the same device identity', async () => {
    const p = platform();
    const s = server((path) => (path === '/identity/guest' ? json(auth('t1')) : json({ ok: true })));
    const api = make(p, s.fetcher);
    await Promise.all([api.get('/play/active'), api.get('/stats/me')]);
    expect(s.calls.filter((c) => c.path === '/identity/guest')).toHaveLength(1);
    const device = JSON.parse(p.items.get('device')!);
    expect(device.deviceSecret.length).toBeGreaterThanOrEqual(32);
    expect(auths(s.calls)).toContain('Bearer t1');
    await api.login(true);
    expect(JSON.parse(String(s.calls.at(-1)!.init.body))).toEqual(device);
  });

  it('refreshes an expired token and retries once after a 401', async () => {
    const p = platform();
    p.items.set('auth', JSON.stringify(auth('old', Date.now() - 1000)));
    let n = 0;
    const s = server((path, init) => {
      if (path === '/identity/guest') return json(auth(`new${++n}`));
      const token = (init.headers as Record<string, string>).authorization;
      return token === 'Bearer new1' ? json({ error: { code: 'UNAUTHORIZED', message: 'no' } }, 401) : json({ ok: 1 });
    });
    await expect(make(p, s.fetcher).get('/stats/me')).resolves.toEqual({ ok: 1 });
    expect(auths(s.calls).filter(Boolean)).toEqual(['Bearer new1', 'Bearer new2']);
  });

  it('uses the portal token when there is one, and falls back to a guest', async () => {
    const ok = server(() => json(auth('cg')));
    await make(platform('portal-token'), ok.fetcher).login();
    expect(ok.calls[0]!.path).toBe('/identity/crazygames');
    const bad = server((path) => (path === '/identity/crazygames' ? json({ error: { code: 'BAD_TOKEN', message: 'x' } }, 401) : json(auth('g'))));
    await expect(make(platform('portal-token'), bad.fetcher).login()).resolves.toMatchObject({ token: 'g' });
  });

  it('turns every kind of unreachable server into an offline error', async () => {
    const down = vi.fn().mockRejectedValue(new TypeError('failed')) as unknown as typeof fetch;
    const unset = new ApiClient({ base: undefined, platform: platform(), fetch: down });
    expect(unset.enabled).toBe(false);
    await expect(unset.get('/x', { public: true })).rejects.toMatchObject({ code: 'OFFLINE' });
    for (const fetcher of [down, server(() => new Response('<!doctype html>', { status: 200 })).fetcher]) {
      const e = (await make(platform(), fetcher).get("/x", { public: true }).catch((x) => x)) as ApiError;
      expect(e).toBeInstanceOf(ApiError);
      expect(e.offline).toBe(true);
    }
  });

  it('builds a socket address on the API host', () => {
    expect(make(platform(), server(() => json({})).fetcher).wsUrl('/api/game/ws', 'a.b')).toBe('wss://api.test/api/game/ws?ticket=a.b');
  });
});
