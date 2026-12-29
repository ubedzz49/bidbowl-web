import type { PlatformAdapter } from '../platform/types';

export interface User {
  id: string;
  name: string;
  avatar: string | null;
  kind: 'guest' | 'crazygames';
  createdAt: string;
}
export interface Auth {
  token: string;
  expiresAt: number;
  user: User;
}

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
  get offline(): boolean {
    return this.code === 'OFFLINE' || this.status >= 502;
  }
}

export interface ApiOptions {
  base: string | undefined;
  platform: Pick<PlatformAdapter, 'saveItem' | 'loadItem' | 'getUserToken'>;
  /** false on a portal: who is playing is asked again on every visit */
  rememberLogin?: boolean;
  fetch?: typeof fetch;
  now?: () => number;
}

const OFFLINE_MESSAGE = 'Cannot reach the server. Check your connection, or play against the computer.';
const TIMEOUT_MS = 10_000;

/** expiresAt may arrive as ISO text, seconds or milliseconds. */
export const toMillis = (v: unknown): number => {
  const n = typeof v === 'number' ? v : Date.parse(String(v));
  if (!Number.isFinite(n)) return 0;
  return n < 1e12 ? n * 1000 : n;
};

const randomHex = (bytes: number) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('');

export const uuid = (): string => {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const h = randomHex(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20)}`;
};

export class ApiClient {
  private auth: Auth | null = null;
  private pending: Promise<Auth> | null = null;
  private readonly fetcher: typeof fetch;
  private readonly now: () => number;
  readonly base: string | null;

  constructor(private readonly opts: ApiOptions) {
    this.base = opts.base ? opts.base.replace(/\/$/, '') : null;
    this.fetcher = opts.fetch ?? ((...a) => fetch(...a));
    this.now = opts.now ?? Date.now;
  }

  /** false when this build has no server configured: online screens say so, solo play is unaffected */
  get enabled(): boolean {
    return this.base !== null;
  }

  get user(): User | null {
    return this.auth?.user ?? null;
  }

  wsUrl(wsPath: string, ticket: string): string {
    const url = new URL(wsPath, new URL(this.base ?? '/', window.location.href));
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    url.searchParams.set('ticket', ticket);
    return url.toString();
  }

  async login(force = false): Promise<Auth> {
    if (!force) {
      if (this.opts.rememberLogin !== false) this.auth ??= parse<Auth>(await this.opts.platform.loadItem('auth'));
      if (this.auth && this.auth.expiresAt - this.now() > 60_000) return this.auth;
    }
    this.pending ??= this.freshLogin().finally(() => (this.pending = null));
    return this.pending;
  }

  get<T>(path: string, opts?: { public?: boolean }): Promise<T> {
    return this.call<T>('GET', path, undefined, opts);
  }
  post<T>(path: string, body: unknown = {}): Promise<T> {
    return this.call<T>('POST', path, body);
  }
  put<T>(path: string, body: unknown): Promise<T> {
    return this.call<T>('PUT', path, body);
  }
  patch<T>(path: string, body: unknown): Promise<T> {
    return this.call<T>('PATCH', path, body);
  }
  del<T>(path: string): Promise<T> {
    return this.call<T>('DELETE', path);
  }

  async rename(name: string): Promise<User> {
    const user = await this.patch<User>('/identity/me', { name });
    if (this.auth) await this.store({ ...this.auth, user });
    return user;
  }

  /** Forgets the account on this device. */
  async reset(): Promise<void> {
    this.auth = null;
    await this.opts.platform.saveItem('auth', null);
    await this.opts.platform.saveItem('device', null);
    await this.opts.platform.saveItem('online', null);
  }

  private async call<T>(method: string, path: string, body?: unknown, opts: { public?: boolean } = {}): Promise<T> {
    let token: string | undefined;
    if (!opts.public) token = (await this.login()).token;
    try {
      return await this.request<T>(method, path, body, token);
    } catch (e) {
      if (opts.public || !(e instanceof ApiError) || e.status !== 401) throw e;
      return this.request<T>(method, path, body, (await this.login(true)).token);
    }
  }

  private async freshLogin(): Promise<Auth> {
    const platformToken = await this.opts.platform.getUserToken();
    if (platformToken) {
      try {
        return await this.store(await this.request<Auth>('POST', '/identity/crazygames', { token: platformToken }));
      } catch (e) {
        if (e instanceof ApiError && e.offline) throw e;
        /* a rejected portal token still lets them play as a guest */
      }
    }
    let device = parse<{ deviceId: string; deviceSecret: string }>(await this.opts.platform.loadItem('device'));
    if (!device) {
      device = { deviceId: uuid(), deviceSecret: randomHex(32) };
      await this.opts.platform.saveItem('device', JSON.stringify(device));
    }
    return this.store(await this.request<Auth>('POST', '/identity/guest', device));
  }

  private async store(auth: Auth): Promise<Auth> {
    this.auth = { ...auth, expiresAt: toMillis(auth.expiresAt) };
    // lets the home screen look for a match to rejoin without logging in first-time visitors
    await this.opts.platform.saveItem('online', '1');
    if (this.opts.rememberLogin !== false) await this.opts.platform.saveItem('auth', JSON.stringify(this.auth));
    return this.auth;
  }

  private async request<T>(method: string, path: string, body?: unknown, token?: string): Promise<T> {
    if (this.base === null) throw new ApiError('OFFLINE', 'Online play is not set up in this build. Play against the computer instead.', 0);
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (token) headers.authorization = `Bearer ${token}`;
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
    let res: Response;
    let data: unknown;
    try {
      res = await this.fetcher(this.base + path, { method, headers, signal: abort.signal, body: body === undefined ? undefined : JSON.stringify(body) });
      const text = await res.text();
      data = text ? parse(text) : undefined;
    } catch {
      throw new ApiError('OFFLINE', OFFLINE_MESSAGE, 0);
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) {
      const err = (data as { error?: { code?: string; message?: string } } | undefined)?.error;
      throw new ApiError(err?.code ?? 'HTTP_ERROR', err?.message ?? (res.status >= 500 ? OFFLINE_MESSAGE : 'That did not work. Try again.'), res.status);
    }
    // a static host answers unknown paths with index.html; that is not our server
    if (data === null && res.status !== 204) throw new ApiError('OFFLINE', OFFLINE_MESSAGE, res.status);
    return data as T;
  }
}

function parse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}
