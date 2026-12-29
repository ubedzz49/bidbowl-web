import { ACESFilmicToneMapping, Fog, Material, Mesh, PCFShadowMap, Scene, Sprite, Texture, WebGLRenderer, type BufferGeometry } from 'three';
import type { BallResult } from '@bidbowl/engine';
import { CameraRig } from './camera';
import { Director, type FrameState } from './director';
import { FrameGovernor, QUALITY } from './quality';
import { buildTimeline } from './timeline';
import type { MatchSceneApi, MatchSceneOptions, Quality, ScenePlayers, TeamLook } from './types';
import { buildGround } from './world/ground';
import { buildFloodlights, buildLights, buildSky } from './world/sky';
import { buildStands } from './world/stands';

export type { MatchSceneApi, MatchSceneOptions, Quality, ScenePlayers, TeamLook } from './types';
export { buildTimeline } from './timeline';

export interface SceneStats { fps: number; triangles: number; calls: number; quality: Quality }

export function createMatchScene(canvas: HTMLCanvasElement, opts: MatchSceneOptions = {}): MatchSceneApi & { stats(): SceneStats; advance(seconds: number): void; still(pos: [number, number, number], target: [number, number, number], fov: number): void; where(who: 'striker' | 'nonStriker' | 'bowler' | 'keeper' | number): [number, number, number]; joints(): Record<string, [number, number, number][]> } {
  let quality: Quality = opts.quality ?? 'medium';
  const renderer = new WebGLRenderer({ canvas, antialias: QUALITY[quality].antialias, powerPreference: 'high-performance' });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.type = PCFShadowMap;

  const scene = new Scene();
  scene.fog = new Fog('#7a5578', 85, 230);
  const stands = buildStands(QUALITY.high.crowd);
  const lights = buildLights();
  const director = new Director();
  scene.add(buildSky(), buildGround(), stands.group, buildFloodlights(), lights.group, director.group);
  const rig = new CameraRig();
  const governor = new FrameGovernor();

  let raf = 0;
  let last = 0;
  let clock = 0;
  let disposed = false;
  let lost = false;
  let fps = 60;
  let excitement = 0;
  let waveAt = -10;
  let waveLeft = 0;
  let playing: { start: number } | null = null;
  let virtual = 0;
  const now = () => (opts.manual ? virtual : performance.now());

  const applyQuality = (q: Quality) => {
    quality = q;
    const s = QUALITY[q];
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, s.pixelRatio));
    renderer.shadowMap.enabled = s.shadows;
    lights.key.castShadow = s.shadows;
    if (lights.key.shadow.mapSize.x !== s.shadowSize) {
      lights.key.shadow.mapSize.set(s.shadowSize, s.shadowSize);
      lights.key.shadow.map?.dispose();
      lights.key.shadow.map = null;
    }
    stands.setCount(s.crowd);
    scene.traverse((o) => { if (o instanceof Mesh) (o.material as Material).needsUpdate = true; });
    resize();
  };

  const resize = () => {
    const w = canvas.clientWidth || canvas.width || 1;
    const h = canvas.clientHeight || canvas.height || 1;
    const k = canvas.clientWidth ? canvas.getBoundingClientRect().width / w || 1 : 1; // page zoom on big screens
    renderer.setPixelRatio(Math.min((window.devicePixelRatio || 1) * k, QUALITY[quality].pixelRatio));
    renderer.setSize(w, h, false);
    rig.camera.aspect = w / h;
    rig.camera.updateProjectionMatrix();
    if (!raf && !disposed && !lost) draw(0);
  };

  let frame: FrameState | null = null;
  const draw = (dt: number) => {
    clock += dt;
    const t = playing ? (now() - playing.start) / 1000 : 0;
    frame = director.update(t, clock, dt, rig.camera.position);
    if (frame.cut) rig.cut();
    rig.update(frame.framing, dt, frame.camSpeed);
    excitement *= Math.exp(-dt * 0.7);
    if (waveLeft > 0) {
      waveLeft -= dt;
      waveAt += dt * 2.6;
      if (waveLeft <= 0) waveAt = -10;
    }
    stands.update(clock, excitement, waveAt);
    renderer.render(scene, rig.camera);
  };

  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    const ms = last ? now - last : 16.7;
    last = now;
    fps += (1000 / Math.max(1, ms) - fps) * 0.05;
    const lower = governor.sample(ms, quality);
    if (lower) applyQuality(lower);
    draw(Math.min(0.1, ms / 1000));
  };

  const start = () => {
    if (!opts.manual && !raf && !disposed && !lost && !document.hidden) {
      last = 0;
      raf = requestAnimationFrame(loop);
    }
  };
  const stop = () => {
    cancelAnimationFrame(raf);
    raf = 0;
  };

  const onVisibility = () => (document.hidden ? stop() : start());
  const onLost = (e: Event) => {
    e.preventDefault();
    lost = true;
    stop();
  };
  const onRestored = () => {
    lost = false;
    applyQuality(quality);
    start();
  };
  document.addEventListener('visibilitychange', onVisibility);
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => resize());
  observer?.observe(canvas);

  const timers = new Set<ReturnType<typeof setTimeout>>();
  const after = (seconds: number, fn: () => void) => {
    const id = setTimeout(() => { timers.delete(id); fn(); }, Math.max(0, seconds * 1000));
    timers.add(id);
  };
  const clearTimers = () => {
    for (const id of timers) clearTimeout(id);
    timers.clear();
  };

  let pendingOutcome: (() => void) | null = null;
  let pendingResolve: (() => void) | null = null;
  /** Settle whatever the previous ball still owes its caller. */
  const settle = () => {
    clearTimers();
    const outcome = pendingOutcome, resolve = pendingResolve;
    pendingOutcome = pendingResolve = null;
    outcome?.();
    resolve?.();
  };

  let bowlStyle: ScenePlayers['bowlStyle'] = 'pace';

  applyQuality(quality);
  start();

  return {
    setTeams(batting: TeamLook, bowling: TeamLook) {
      director.setTeams(batting, bowling);
      stands.setTeamColor(batting.color);
      if (!raf) draw(0);
    },
    setPlayers(p) {
      bowlStyle = p.bowlStyle;
      director.setPlayers(p);
    },
    idle() {
      settle();
      playing = null;
      director.clear();
      rig.cut();
    },
    playBall(ball: BallResult, durationMs: number) {
      if (disposed) return Promise.resolve();
      settle();
      const tl = buildTimeline(ball, durationMs, { bowlStyle });
      director.play(tl, ball);
      rig.cut();
      playing = { start: now() };
      return new Promise<void>((resolve) => {
        // Callbacks and the promise run on timers so they hold even when the tab is hidden or the context is lost.
        pendingResolve = resolve;
        pendingOutcome = () => opts.onOutcome?.(ball);
        if (tl.hit) after(tl.tContact, () => opts.onContact?.());
        after(tl.tOutcome, () => {
          const fire = pendingOutcome;
          pendingOutcome = null;
          fire?.();
        });
        if (tl.cheer) {
          const level = tl.cheer.level;
          after(tl.cheer.t, () => {
            excitement = level / 3;
            if (ball.runs >= 6 && !ball.wicket) { waveAt = -Math.PI; waveLeft = 4; }
          });
        }
        if (ball.runs >= 6 && !ball.wicket) after(tl.tContact, () => rig.shake(0.16));
        if (tl.stumps) after(tl.stumps.t, () => rig.shake(0.05));
        after(tl.duration - 0.02, () => {
          const done = pendingResolve;
          pendingResolve = null;
          done?.();
        });
        // If nothing else is asked for, drift back to the waiting scene.
        if (!opts.manual) after(tl.duration + 2.5, () => {
          playing = null;
          director.clear();
        });
      });
    },
    celebrate(kind) {
      excitement = 1;
      if (kind === 'win' || kind === 'six') { waveAt = -Math.PI; waveLeft = kind === 'win' ? 7 : 4; }
      director.celebrate(kind);
    },
    setQuality: applyQuality,
    advance(seconds) {
      virtual += seconds * 1000;
      draw(seconds);
    },
    /** store art only: the current moment from any camera */
    still(pos, target, fov) {
      const c = rig.camera;
      c.position.set(...pos);
      c.fov = fov;
      c.updateProjectionMatrix();
      c.lookAt(...target);
      renderer.render(scene, c);
    },
    /** dev harness only */
    where: (who) => (typeof who === 'number' ? director.fielders[who]! : director[who]).position,
    /** dev harness only: hips, hands and feet of everybody in world space, to look for jumps */
    joints: () => Object.fromEntries((['striker', 'nonStriker', 'bowler', 'keeper', 'umpire'] as const).map((k) => [k, director[k]] as const).concat(director.fielders.map((f, i) => [`fielder${i}`, f] as never)).map(([k, c]) => [k, [0, 7, 8, 13, 14].map((i) => { const p = c.mesh.children[i]!.position; return c.toWorld([p.x, p.y, p.z]); })])),
    resize,
    stats: () => ({ fps: Math.round(fps), triangles: renderer.info.render.triangles, calls: renderer.info.render.calls, quality }),
    dispose() {
      if (disposed) return;
      settle();
      disposed = true;
      stop();
      observer?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      director.dispose();
      scene.traverse((o) => {
        if (o instanceof Sprite || o instanceof Mesh) {
          (o as Mesh<BufferGeometry>).geometry.dispose();
          for (const m of [(o as Mesh).material].flat()) {
            const map = (m as Material & { map?: Texture | null }).map;
            map?.dispose();
            m.dispose();
          }
        }
      });
      lights.key.shadow.map?.dispose();
      renderer.dispose();
    },
  };
}

