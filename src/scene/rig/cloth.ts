import type { CanvasTexture } from 'three';
import { canvasTexture } from '../world/textures';

/**
 * One picture per person: the shirt all the way round on top, the head all the way round below it,
 * and a white strip that everything with a plain colour points at.
 */
const W = 512, H = 1024, SHIRT_H = 440, HEAD_Y = 456, HEAD_H = 440;
export const SHIRT = (u: number, v: number): [number, number] => [0.004 + u * 0.992, 1 - (4 + (1 - v) * (SHIRT_H - 8)) / H];
export const HEAD = (u: number, v: number): [number, number] => [0.004 + u * 0.992, 1 - (HEAD_Y + 4 + (1 - v) * (HEAD_H - 8)) / H];
export const PLAIN: [number, number] = [0.5, 0.05];

export interface Person { shirt: string; accent: string; skin: string; hair: string; name: string; number: number; seed: number; umpire: boolean; fine: boolean }

const FONT = "'Archivo Variable', 'Arial Black', system-ui, sans-serif";

export function mix(hex: string, to: string, k: number): string {
  const p = (h: string) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const a = p(hex), b = p(to);
  return `#${a.map((x, i) => Math.round(x + (b[i]! - x) * k).toString(16).padStart(2, '0')).join('')}`;
}
/** Same colour, `k` times as bright, a touch richer: how the same cloth looks when it is dyed darker. */
export function deep(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255], top = Math.max(...c);
  return `#${c.map((x) => Math.round(Math.max(0, x - (top - x) * 0.12) * k).toString(16).padStart(2, '0')).join('')}`;
}
export const light = (hex: string) => { const n = parseInt(hex.slice(1), 16); return (((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255; };

export function personTexture(p: Person): CanvasTexture {
  const k = p.fine ? 1 : 0.5;
  const t = canvasTexture(W * k, H * k, (c) => {
    c.scale(k, k);
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, W, H);
    shirt(c, p);
    c.save();
    c.translate(0, HEAD_Y);
    head(c, p);
    c.restore();
  });
  t.anisotropy = 8;
  return t;
}

// u: 0 left side, 0.25 back, 0.5 right side, 0.75 front
function shirt(c: CanvasRenderingContext2D, p: Person) {
  const dark = mix(p.shirt, '#000000', 0.3), pale = mix(p.shirt, '#ffffff', 0.22);
  c.save();
  c.beginPath(); c.rect(0, 0, W, SHIRT_H); c.clip();
  const g = c.createLinearGradient(0, 0, 0, SHIRT_H);
  g.addColorStop(0, pale); g.addColorStop(0.35, p.shirt); g.addColorStop(1, mix(p.shirt, '#000000', 0.12));
  c.fillStyle = g;
  c.fillRect(0, 0, W, SHIRT_H);
  if (!p.umpire) {
    // darker side panels with a thin accent edge
    for (const x of [0, W / 2, W]) {
      c.fillStyle = p.accent; c.beginPath(); c.moveTo(x - 34, 130); c.quadraticCurveTo(x - 20, 270, x - 44, SHIRT_H); c.lineTo(x + 44, SHIRT_H); c.quadraticCurveTo(x + 20, 270, x + 34, 130); c.fill();
      c.fillStyle = dark; c.beginPath(); c.moveTo(x - 28, 126); c.quadraticCurveTo(x - 14, 270, x - 37, SHIRT_H); c.lineTo(x + 37, SHIRT_H); c.quadraticCurveTo(x + 14, 270, x + 28, 126); c.fill();
    }
    // fading bars across the chest
    c.save();
    for (let i = 0; i < 9; i++) { c.globalAlpha = 0.3 - i * 0.03; c.fillStyle = dark; c.beginPath(); c.moveTo(296, 236 + i * 20); c.lineTo(472, 204 + i * 20); c.lineTo(472, 212 + i * 20); c.lineTo(296, 246 + i * 20); c.fill(); }
    c.restore();
  }
  // cloth: soft folds, a little weave
  for (let i = 0; i < 46; i++) {
    const x = (Math.sin(i * 91.7 + p.seed) * 0.5 + 0.5) * W, y = 170 + (Math.sin(i * 37.3) * 0.5 + 0.5) * 250, l = 40 + (i % 5) * 22;
    const f = c.createLinearGradient(x - 9, 0, x + 9, 0), on = i % 2 ? '0,0,0' : '255,255,255';
    f.addColorStop(0, `rgba(${on},0)`); f.addColorStop(0.5, `rgba(${on},.09)`); f.addColorStop(1, `rgba(${on},0)`);
    c.fillStyle = f; c.save(); c.translate(x, y); c.rotate(Math.sin(i * 7) * 0.4); c.translate(-x, -y); c.fillRect(x - 9, y - l / 2, 18, l); c.restore();
  }
  const ink = light(p.shirt) > 0.55 ? '#14201c' : '#ffffff', edge = ink === '#ffffff' ? '#14201c' : '#ffffff';
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  if (p.umpire) {
    c.fillStyle = mix(p.shirt, '#000000', 0.4); c.fillRect(W * 0.75 - 3, 40, 6, SHIRT_H);
    for (let y = 90; y < 400; y += 52) { c.fillStyle = '#ffffff'; c.beginPath(); c.arc(W * 0.75, y, 3.4, 0, 7); c.fill(); }
    c.strokeStyle = mix(p.shirt, '#000000', 0.35); c.lineWidth = 3; c.strokeRect(W * 0.75 + 26, 130, 50, 52);
  } else {
    c.font = `900 150px ${FONT}`; c.lineWidth = 12; c.strokeStyle = mix(p.shirt, edge, 0.55); c.strokeText(String(p.number), W * 0.25, 262); c.fillStyle = ink; c.fillText(String(p.number), W * 0.25, 262);
    c.font = `850 34px ${FONT}`; c.fillText(p.name.toUpperCase().slice(0, 12), W * 0.25, 150, 170);
    // placket, badge and a small number in front
    c.fillStyle = p.accent; c.fillRect(W * 0.75 - 7, 20, 14, 104);
    for (const y of [70, 104]) { c.fillStyle = dark; c.beginPath(); c.arc(W * 0.75, y, 3, 0, 7); c.fill(); }
    c.fillStyle = p.accent; c.beginPath(); c.moveTo(W * 0.75 + 34, 132); c.lineTo(W * 0.75 + 66, 132); c.lineTo(W * 0.75 + 66, 156); c.quadraticCurveTo(W * 0.75 + 62, 172, W * 0.75 + 50, 178); c.quadraticCurveTo(W * 0.75 + 38, 172, W * 0.75 + 34, 156); c.fill();
    c.font = `900 46px ${FONT}`; c.fillStyle = ink; c.fillText(String(p.number), W * 0.75 - 48, 156);
    c.fillStyle = ink; c.font = `900 30px ${FONT}`; c.fillText('BID & BOWL', W * 0.75, 268, 156);
  }
  const hem = c.createLinearGradient(0, SHIRT_H - 60, 0, SHIRT_H); hem.addColorStop(0, 'rgba(0,0,0,0)'); hem.addColorStop(1, 'rgba(0,0,0,.28)'); c.fillStyle = hem; c.fillRect(0, SHIRT_H - 60, W, 60);
  const neck = c.createLinearGradient(0, 0, 0, 70); neck.addColorStop(0, 'rgba(0,0,0,.34)'); neck.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = neck; c.fillRect(0, 0, W, 70);
  c.restore();
}

/** Unrolled head: x is the angle with the face in the middle, y goes from the crown to under the chin. */
function head(c: CanvasRenderingContext2D, p: Person) {
  const X = W / 2, Y = (h: number) => (Math.acos(h) / Math.PI) * HEAD_H; // h: 1 crown, -1 chin
  c.save();
  c.beginPath(); c.rect(0, 0, W, HEAD_H); c.clip();
  const skin = p.skin, shadow = mix(skin, '#4a1c10', 0.34), glow = mix(skin, '#ffd9b8', 0.26), red = mix(skin, '#c0503c', 0.3);
  c.fillStyle = skin; c.fillRect(0, 0, W, HEAD_H);
  const soft = (x: number, y: number, rx: number, ry: number, col: string, a: number) => {
    c.save(); c.translate(x, y); c.scale(rx, ry); c.globalAlpha = a;
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, col); g.addColorStop(1, `${col}00`); c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore();
  };
  // the head is widest at the middle: 1 unit of x here is an angle, a face covers about 1/3 of the width
  soft(X, Y(0.5), 90, 46, glow, 0.5);
  for (const s of [-1, 1]) { soft(X + s * 56, Y(-0.12), 38, 34, red, 0.4); soft(X + s * 84, Y(-0.3), 44, 60, shadow, 0.26); soft(X + s * 33, Y(0.17), 27, 20, shadow, 0.62); }
  soft(X, Y(-0.98), 230, 60, shadow, 0.5);
  soft(X, Y(-0.02), 9, 40, glow, 0.5);
  for (const s of [-1, 1]) soft(X + s * 12, Y(-0.21), 9, 8, shadow, 0.75);
  soft(X, Y(-0.25), 17, 7, shadow, 0.7);

  // hair painted on the scalp; caps and helmets cover most of it
  c.fillStyle = p.hair;
  c.beginPath(); c.moveTo(0, 0); c.lineTo(W, 0); c.lineTo(W, Y(-0.42)); c.lineTo(X + 170, Y(-0.4)); c.quadraticCurveTo(X + 140, Y(0.0), X + 122, Y(0.02)); c.lineTo(X + 104, Y(0.1)); c.quadraticCurveTo(X + 96, Y(0.5), X + 62, Y(0.66)); c.quadraticCurveTo(X, Y(0.76), X - 62, Y(0.66)); c.quadraticCurveTo(X - 96, Y(0.5), X - 104, Y(0.1)); c.lineTo(X - 122, Y(0.02)); c.quadraticCurveTo(X - 140, Y(0.0), X - 170, Y(-0.4)); c.lineTo(0, Y(-0.42)); c.fill();

  const beard = p.seed % 5; // 0 full, 1 moustache, 2 stubble, 3-4 clean
  const area = () => { c.beginPath(); c.moveTo(X - 112, Y(0.06)); c.quadraticCurveTo(X - 98, Y(-0.3), X - 56, Y(-0.38)); c.quadraticCurveTo(X - 30, Y(-0.34), X, Y(-0.33)); c.quadraticCurveTo(X + 30, Y(-0.34), X + 56, Y(-0.38)); c.quadraticCurveTo(X + 98, Y(-0.3), X + 112, Y(0.06)); c.lineTo(X + 122, Y(-0.9)); c.quadraticCurveTo(X, HEAD_H + 10, X - 122, Y(-0.9)); c.closePath(); };
  if (beard === 0 || beard === 2) {
    c.save(); c.globalAlpha = beard === 0 ? 0.82 : 0.24; c.filter = 'blur(3px)'; c.fillStyle = p.hair; area(); c.fill(); c.filter = 'none';
    c.globalAlpha = beard === 0 ? 0.35 : 0.16; c.fillStyle = p.hair; area(); c.clip();
    for (let i = 0; i < 1600; i++) { const x = X - 122 + ((i * 53.713) % 244), y = Y(-0.28) + ((i * 91.37) % (HEAD_H - Y(-0.28))); c.fillRect(x, y, 1.3, 1.9); }
    c.restore();
  }
  if (beard <= 1) { c.save(); c.fillStyle = p.hair; c.globalAlpha = 0.9; c.beginPath(); c.moveTo(X - 31, Y(-0.42)); c.quadraticCurveTo(X - 18, Y(-0.29), X, Y(-0.31)); c.quadraticCurveTo(X + 18, Y(-0.29), X + 31, Y(-0.42)); c.quadraticCurveTo(X, Y(-0.35), X - 31, Y(-0.42)); c.fill(); c.restore(); }

  // mouth
  const my = Y(-0.46), lip = mix(skin, '#8e2f2a', 0.46);
  c.fillStyle = lip; c.beginPath(); c.moveTo(X - 25, my); c.quadraticCurveTo(X - 9, my - 8, X, my - 4.5); c.quadraticCurveTo(X + 9, my - 8, X + 25, my); c.quadraticCurveTo(X, my + 14, X - 25, my); c.fill();
  c.strokeStyle = mix(lip, '#2a0b08', 0.6); c.lineWidth = 2.4; c.beginPath(); c.moveTo(X - 25, my); c.quadraticCurveTo(X, my + 4, X + 25, my); c.stroke();
  soft(X, my + 17, 18, 7, shadow, 0.5);

  // eyes and brows
  const ey = Y(0.125);
  for (const s of [-1, 1]) {
    c.save(); c.translate(X + s * 33, ey); c.scale(s * 1.14, 1.2);
    c.fillStyle = '#f4efe8'; c.beginPath(); c.moveTo(-16, 2); c.quadraticCurveTo(-3, -11, 16, -1); c.quadraticCurveTo(3, 9, -16, 2); c.closePath(); c.fill(); c.save(); c.clip();
    c.fillStyle = ['#3a2415', '#4b2f18', '#2b1b10', '#5b4326'][p.seed % 4]!; c.beginPath(); c.arc(0, -1.4, 7.2, 0, 7); c.fill();
    c.fillStyle = '#0c0705'; c.beginPath(); c.arc(0, -1.4, 3.5, 0, 7); c.fill(); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(-18, -12, 36, 7); c.fillStyle = '#ffffff'; c.beginPath(); c.arc(2.4 * s, -3.8, 1.7, 0, 7); c.fill(); c.restore();
    c.strokeStyle = '#1c0f0a'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(-16, 2); c.quadraticCurveTo(-3, -12, 17, -1.5); c.stroke();
    c.strokeStyle = shadow; c.globalAlpha = 0.7; c.lineWidth = 1.6; c.beginPath(); c.moveTo(-14, -8); c.quadraticCurveTo(0, -17, 17, -8); c.stroke(); c.globalAlpha = 0.45; c.beginPath(); c.moveTo(-13, 9); c.quadraticCurveTo(2, 15, 14, 7); c.stroke(); c.globalAlpha = 1;
    c.fillStyle = p.hair; c.beginPath(); c.moveTo(-20, -17); c.quadraticCurveTo(-2, -31, 24, -17); c.quadraticCurveTo(0, -22, -19, -10); c.closePath(); c.fill();
    c.restore();
  }
  c.restore();
}
