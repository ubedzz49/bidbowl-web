import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, RingGeometry, TorusGeometry } from 'three';
import { BOUNDARY, CREASE, PITCH_HALF } from '../field';
import { mulberry } from '../math';
import { canvasTexture } from './textures';

const OUTFIELD = BOUNDARY + 3;

export function buildGround(): Group {
  const g = new Group();
  const rnd = mulberry(7);

  const grass = canvasTexture(1024, 1024, (c) => {
    const px = 1024 / (OUTFIELD * 2);
    for (let i = 0; i < 22; i++) {
      c.fillStyle = i % 2 ? '#2f8a55' : '#267548';
      c.fillRect((i * 1024) / 22, 0, 1024 / 22 + 1, 1024);
    }
    // Cross-cut bands and speckle so the turf is not flat plastic.
    c.globalAlpha = 0.09;
    c.fillStyle = '#d8ffb0';
    for (let i = 0; i < 22; i += 2) c.fillRect(0, (i * 1024) / 22, 1024, 1024 / 22);
    for (let i = 0; i < 9000; i++) {
      c.globalAlpha = 0.04 + rnd() * 0.1;
      c.fillStyle = rnd() > 0.5 ? '#0d3f27' : '#9ad67a';
      c.fillRect(rnd() * 1024, rnd() * 1024, 2, 3);
    }
    c.globalAlpha = 0.5;
    c.strokeStyle = '#f4f1e0';
    c.lineWidth = 2;
    c.setLineDash([12, 10]);
    c.beginPath();
    c.arc(512, 512, 17 * px, 0, Math.PI * 2);
    c.stroke();
  });
  const field = new Mesh(new CircleGeometry(OUTFIELD, 72).rotateX(-Math.PI / 2), new MeshLambertMaterial({ map: grass }));
  field.receiveShadow = true;
  g.add(field);

  const apron = new Mesh(new RingGeometry(OUTFIELD - 0.05, 90, 72).rotateX(-Math.PI / 2), new MeshLambertMaterial({ color: '#27313a' }));
  apron.position.y = -0.01;
  g.add(apron);

  const length = PITCH_HALF * 2 + 3.2;
  const clay = canvasTexture(128, 1024, (c) => {
    c.fillStyle = '#cfae78';
    c.fillRect(0, 0, 128, 1024);
    for (let i = 0; i < 2600; i++) {
      c.globalAlpha = 0.05 + rnd() * 0.12;
      c.fillStyle = rnd() > 0.5 ? '#8d6b3f' : '#f0d9a8';
      c.fillRect(rnd() * 128, rnd() * 1024, 2, 2 + rnd() * 5);
    }
    // Scuffed patches where the ball lands and where feet go.
    for (const [y, a] of [[220, 0.24], [330, 0.2], [820, 0.12], [110, 0.3], [915, 0.26]] as const) {
      const grad = c.createRadialGradient(64, y, 2, 64, y, 60);
      grad.addColorStop(0, `rgba(122,88,48,${a})`);
      grad.addColorStop(1, 'rgba(122,88,48,0)');
      c.globalAlpha = 1;
      c.fillStyle = grad;
      c.fillRect(0, y - 60, 128, 120);
    }
  });
  const pitch = new Mesh(new PlaneGeometry(3.3, length).rotateX(-Math.PI / 2), new MeshLambertMaterial({ map: clay }));
  pitch.position.y = 0.012;
  pitch.receiveShadow = true;
  g.add(pitch);

  const chalk = new MeshBasicMaterial({ color: '#fbf6e6' });
  const line = (w: number, d: number, x: number, z: number) => {
    const m = new Mesh(new PlaneGeometry(w, d).rotateX(-Math.PI / 2), chalk);
    m.position.set(x, 0.02, z);
    g.add(m);
  };
  for (const end of [-1, 1]) {
    line(3.6, 0.09, 0, end * CREASE);
    line(2.8, 0.09, 0, end * PITCH_HALF);
    for (const x of [-1.34, 1.34]) line(0.08, 2.4, x, end * (PITCH_HALF - 0.3));
  }

  const rope = new Mesh(new TorusGeometry(BOUNDARY, 0.16, 6, 180).rotateX(Math.PI / 2), new MeshLambertMaterial({ color: '#f6efda' }));
  rope.position.y = 0.14;
  g.add(rope);

  g.add(buildBoards());
  g.add(sightscreen(-(BOUNDARY + 1.9)), sightscreen(BOUNDARY + 1.9));
  return g;
}

/** Perimeter boards with made-up village sponsors. */
function buildBoards(): Mesh {
  const ads: [string, string, string][] = [
    ['KITE COLA', '#c5352c', '#fbf1dc'], ['CHAI STOP', '#e8ae3c', '#10231d'], ['MONSOON MOTORS', '#10231d', '#fbf1dc'],
    ['PEPPERCORN TEA', '#fbf1dc', '#1c5a3e'], ['BRASS GAVEL CO', '#4c9bd6', '#10231d'], ['MANGO CYCLES', '#f0875a', '#10231d'],
  ];
  const tex = canvasTexture(2048, 64, (c) => {
    const w = 2048 / ads.length;
    ads.forEach(([name, bg, fg], i) => {
      c.fillStyle = bg;
      c.fillRect(i * w, 0, w, 64);
      c.fillStyle = fg;
      c.font = '900 34px system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(name, i * w + w / 2, 35, w - 24);
    });
  });
  tex.wrapS = 1000; // RepeatWrapping
  tex.repeat.set(-4, 1);
  const r = BOUNDARY + 1.7;
  const mesh = new Mesh(new CylinderGeometry(r, r, 0.95, 120, 1, true), new MeshBasicMaterial({ map: tex, side: DoubleSide, color: '#cfcfcf' }));
  mesh.position.y = 0.5;
  return mesh;
}

function sightscreen(z: number): Group {
  const g = new Group();
  const frame = new MeshLambertMaterial({ color: '#d9d2bd' });
  const screen = new Mesh(new BoxGeometry(6.6, 3.2, 0.3), new MeshLambertMaterial({ color: '#243a4a' }));
  screen.position.set(0, 2.2, z);
  g.add(screen);
  for (const [w, h, x, y] of [[6.8, 0.16, 0, 3.85], [6.8, 0.16, 0, 0.55], [0.16, 3.4, -3.35, 2.2], [0.16, 3.4, 3.35, 2.2]] as const) {
    const bar = new Mesh(new BoxGeometry(w, h, 0.45), frame);
    bar.position.set(x, y, z);
    g.add(bar);
  }
  for (let i = -2; i <= 2; i++) {
    const slat = new Mesh(new BoxGeometry(0.06, 3.1, 0.36), new MeshLambertMaterial({ color: '#31495c' }));
    slat.position.set(i * 1.1, 2.2, z);
    g.add(slat);
  }
  return g;
}
