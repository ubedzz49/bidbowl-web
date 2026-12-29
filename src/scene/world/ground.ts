import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, NoColorSpace, PlaneGeometry, RepeatWrapping, RingGeometry, TorusGeometry } from 'three';
import { BOUNDARY, CREASE, PITCH_HALF } from '../field';
import { mulberry } from '../math';
import { canvasTexture } from './textures';

const OUTFIELD = BOUNDARY + 3;

export function buildGround(): Group {
  const g = new Group();
  const rnd = mulberry(7);

  const S = 2048;
  const grass = canvasTexture(S, S, (c) => {
    const px = S / (OUTFIELD * 2), bands = 22, w = S / bands;
    c.fillStyle = '#3f8a45';
    c.fillRect(0, 0, S, S);
    // mown light and dark, the edge between two passes of the roller never quite sharp
    for (let i = 0; i < bands; i++) {
      const g = c.createLinearGradient(i * w, 0, (i + 1) * w, 0), col = i % 2 ? '96,168,84' : '40,112,58';
      g.addColorStop(0, `rgba(${col},0)`); g.addColorStop(0.09, `rgba(${col},.62)`); g.addColorStop(0.91, `rgba(${col},.62)`); g.addColorStop(1, `rgba(${col},0)`);
      c.fillStyle = g; c.fillRect(i * w, 0, w, S);
      if (i % 2) { const h = c.createLinearGradient(0, i * w, 0, (i + 1) * w); h.addColorStop(0, 'rgba(210,240,150,0)'); h.addColorStop(0.1, 'rgba(210,240,150,.1)'); h.addColorStop(0.9, 'rgba(210,240,150,.1)'); h.addColorStop(1, 'rgba(210,240,150,0)'); c.fillStyle = h; c.fillRect(0, i * w, S, w); }
    }
    // dry and lush patches
    for (let i = 0; i < 150; i++) {
      const x = rnd() * S, y = rnd() * S, r = 40 + rnd() * 170, dry = rnd() > 0.55;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, dry ? 'rgba(178,176,92,.13)' : 'rgba(12,64,34,.16)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // worn turf round the square and where the bowlers run in
    for (const [y, ry] of [[0, 12], [15, 4.5], [-15, 4.5]] as const) {
      c.save(); c.translate(S / 2, S / 2 + y * px); c.scale(4.2 * px, ry * px);
      const g = c.createRadialGradient(0, 0, 0.2, 0, 0, 1); g.addColorStop(0, 'rgba(196,176,110,.3)'); g.addColorStop(1, 'rgba(196,176,110,0)');
      c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore();
    }
    c.globalAlpha = 0.62;
    c.strokeStyle = '#f4f1e0';
    c.lineWidth = 4;
    c.setLineDash([26, 20]);
    c.beginPath();
    c.arc(S / 2, S / 2, 17 * px, 0, Math.PI * 2);
    c.stroke();
  });
  grass.anisotropy = 8;
  // blades: a small tile repeated all over, so the turf has grain up close as well
  const blades = canvasTexture(256, 256, (c) => {
    c.fillStyle = '#808080'; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5200; i++) {
      const v = Math.floor(70 + rnd() * 130); c.strokeStyle = `rgba(${v},${v},${v},.5)`; c.lineWidth = 0.8 + rnd();
      const x = rnd() * 256, y = rnd() * 256, l = 3 + rnd() * 6;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + (rnd() - 0.5) * 4, y - l); c.stroke();
    }
  });
  blades.colorSpace = NoColorSpace; blades.wrapS = blades.wrapT = RepeatWrapping; blades.anisotropy = 8;
  const turf = new MeshLambertMaterial({ map: grass });
  turf.onBeforeCompile = (sh) => {
    sh.uniforms.blades = { value: blades };
    sh.fragmentShader = `uniform sampler2D blades;\n${sh.fragmentShader}`.replace('#include <map_fragment>', `#include <map_fragment>
      float near = texture2D(blades, vMapUv * 62.0).r, far = texture2D(blades, vMapUv * 17.0 + 0.37).r;
      diffuseColor.rgb *= 0.42 + near * 0.72 + far * 0.44;`);
  };
  const field = new Mesh(new CircleGeometry(OUTFIELD, 72).rotateX(-Math.PI / 2), turf);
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
      const shine = c.createLinearGradient(0, 0, 0, 64); shine.addColorStop(0, 'rgba(255,255,255,.22)'); shine.addColorStop(0.5, 'rgba(255,255,255,0)'); shine.addColorStop(1, 'rgba(0,0,0,.22)');
      c.fillStyle = shine; c.fillRect(i * w, 0, w, 64);
      c.fillStyle = fg;
      c.font = '900 34px system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(name, i * w + w / 2, 35, w - 24);
    });
  });
  tex.wrapS = RepeatWrapping;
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
  for (const [w, h, x, y] of [[6.8, 0.16, 0, 3.85], [6.8, 0.16, 0, 1.12], [0.16, 2.8, -3.35, 2.5], [0.16, 2.8, 3.35, 2.5]] as const) {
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
