import { ACESFilmicToneMapping, DirectionalLight, Group, HemisphereLight, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { hash } from './math';
import { Character } from './rig/character';
import { pose } from './rig/pose';

export interface Sitter { name: string; role: 'BAT' | 'WK' | 'AR' | 'BOWL'; color: string; accent: string }

const SIZE = 320;
let studio: { renderer: WebGLRenderer; scene: Scene; camera: PerspectiveCamera; spot: Group } | null = null;
let closing: ReturnType<typeof setTimeout> | undefined;

function open() {
  if (studio) return studio;
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(SIZE, SIZE, false);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  const scene = new Scene(), spot = new Group();
  const key = new DirectionalLight('#fff1dc', 2.3), rim = new DirectionalLight('#ffc37a', 2.6), cool = new DirectionalLight('#9cc4ff', 1.5);
  key.position.set(-1.2, 2.2, 3.4); rim.position.set(2.4, 2.2, -2.2); cool.position.set(-2.6, 1.4, -1.6);
  scene.add(new HemisphereLight('#dfe8ff', '#8a7460', 1.7), key, rim, cool, spot);
  const camera = new PerspectiveCamera(16.5, 1, 0.1, 20);
  camera.position.set(0.12, 1.9, 2.55);
  camera.lookAt(0, 1.89, 0);
  studio = { renderer, scene, camera, spot };
  return studio;
}

/** Browsers allow only a few 3D contexts, so the studio is packed away when nobody has sat for a while. */
function closeSoon() {
  clearTimeout(closing);
  closing = setTimeout(() => {
    studio?.renderer.dispose();
    studio?.renderer.forceContextLoss();
    studio = null;
  }, 4000);
}

/** Head and shoulders of one player, the same face that walks out on the field. */
export async function portrait(p: Sitter): Promise<string> {
  await document.fonts?.ready;
  const { renderer, scene, camera, spot } = open();
  const seed = hash(p.name);
  const kit = (['bare', 'fielder', 'bare', 'bowler'] as const)[(seed >>> 4) % 4]!;
  const c = new Character(kit, seed, true);
  c.setLook({ color: p.color, accent: p.accent });
  const turn = ((seed >>> 6) % 2 ? 1 : -1) * 0.3;
  c.place([0, 0, 0], turn);
  const folded = (seed >>> 7) % 3 === 0;
  c.apply(pose({ headYaw: -turn * 0.7, lean: 0, headPitch: 0.02, yaw: 0, ...(folded ? { flare: 0.8, handL: [-0.12, 1.17, 0.2] as const, handR: [0.13, 1.11, 0.23] as const } : {}) } as never));
  c.step(0, false);
  spot.add(c.mesh);
  renderer.render(scene, camera);
  spot.remove(c.mesh);
  const blob = await new Promise<Blob | null>((ok) => renderer.domElement.toBlob(ok, 'image/webp', 0.9));
  c.dispose();
  closeSoon();
  if (!blob) throw new Error('no picture');
  return URL.createObjectURL(blob);
}
