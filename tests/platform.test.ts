// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCrazyGamesAdapter, type CrazySdk } from '../src/platform/crazygames';
import { createWebAdapter } from '../src/platform/web';

const sdk = (over: Partial<CrazySdk> = {}): CrazySdk => ({
  init: vi.fn(async () => {}),
  game: {
    loadingStart: vi.fn(),
    loadingStop: vi.fn(),
    gameplayStart: vi.fn(),
    gameplayStop: vi.fn(),
    happytime: vi.fn(),
    settings: { muteAudio: true },
    addSettingsChangeListener: vi.fn(),
    removeSettingsChangeListener: vi.fn(),
    inviteLink: vi.fn(() => 'https://portal/x?roomId=ABC234'),
    inviteParams: { roomId: 'abc234' },
    isInstantMultiplayer: true,
  },
  user: { isUserAccountAvailable: false, getUser: vi.fn(async () => ({ username: 'p' })), getUserToken: vi.fn(async () => 'tok') },
  data: { getItem: vi.fn(() => null), setItem: vi.fn(), removeItem: vi.fn() },
  ad: { requestAd: vi.fn((_t, cb) => cb.adError({ code: 'unfilled' })) },
  ...over,
});

afterEach(() => vi.useRealTimers());

describe('CrazyGames adapter', () => {
  it('works with no SDK at all', async () => {
    const a = createCrazyGamesAdapter(() => undefined);
    await a.init();
    a.gameplayStart();
    a.happyTime();
    expect(a.muted()).toBe(false);
    expect(a.incomingRoomCode()).toBeNull();
    await expect(a.getUserToken()).resolves.toBeNull();
    await expect(a.showInterstitial()).resolves.toBeUndefined();
    await a.saveItem('k', 'v');
    await expect(a.loadItem('k')).resolves.toBe('v');
  });

  it('survives an SDK that throws everywhere', async () => {
    const boom = () => {
      throw new Error('disabled');
    };
    const s = sdk({ data: { getItem: boom, setItem: boom, removeItem: boom }, ad: { requestAd: boom } });
    s.game.gameplayStart = boom;
    const a = createCrazyGamesAdapter(() => s);
    await a.init();
    expect(() => a.gameplayStart()).not.toThrow();
    await expect(a.saveItem('x', '1')).resolves.toBeUndefined();
    await expect(a.showRewarded()).resolves.toBe(false);
  });

  it('never shows one portal user the data another left in this browser', async () => {
    const disk = new Map([['bidbowl.career', 'of somebody else']]);
    vi.stubGlobal('localStorage', { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => void disk.set(k, v), removeItem: (k: string) => void disk.delete(k) });
    const s = sdk();
    const a = createCrazyGamesAdapter(() => s);
    await a.init();
    await expect(a.loadItem('career')).resolves.toBeNull();
    await a.saveItem('profile', 'mine');
    expect(s.data.setItem).toHaveBeenCalledWith('bidbowl.profile', 'mine');
    expect([...disk.keys()]).toEqual(['bidbowl.career']);
    vi.unstubAllGlobals();
  });

  it('gives up on an init that never answers', async () => {
    vi.useFakeTimers();
    const a = createCrazyGamesAdapter(() => sdk({ init: () => new Promise(() => {}) }));
    const done = a.init();
    await vi.advanceTimersByTimeAsync(7000);
    await expect(done).resolves.toBeUndefined();
  });

  it('reads settings, invites and the account check', async () => {
    const s = sdk();
    const a = createCrazyGamesAdapter(() => s);
    await a.init();
    expect(a.muted()).toBe(true);
    expect(a.incomingRoomCode()).toBe('ABC234');
    expect(a.instantMultiplayer()).toBe(true);
    await expect(a.getUser()).resolves.toBeNull();
    expect(s.user.getUser).not.toHaveBeenCalled();
    a.gameplayStart();
    a.gameplayStart();
    expect(s.game.gameplayStart).toHaveBeenCalledOnce();
  });

  it('mutes only around an ad that actually starts', async () => {
    const hooks = { onStart: vi.fn(), onEnd: vi.fn() };
    const failing = createCrazyGamesAdapter(() => sdk());
    await failing.init();
    await failing.showInterstitial(hooks);
    expect(hooks.onStart).not.toHaveBeenCalled();
    const playing = createCrazyGamesAdapter(() =>
      sdk({
        ad: {
          requestAd: (_t, cb) => {
            cb.adStarted();
            cb.adFinished();
          },
        },
      }),
    );
    await playing.init();
    await expect(playing.showRewarded(hooks)).resolves.toBe(true);
    expect(hooks.onStart).toHaveBeenCalledOnce();
    expect(hooks.onEnd).toHaveBeenCalledOnce();
  });
});

describe('web adapter', () => {
  it('reads a room code from the address and ignores junk', () => {
    history.replaceState(null, '', '/?room=abc234');
    expect(createWebAdapter().incomingRoomCode()).toBe('ABC234');
    history.replaceState(null, '', '/?room=<x>');
    expect(createWebAdapter().incomingRoomCode()).toBeNull();
  });
});
