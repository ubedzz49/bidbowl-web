import { BoxGeometry, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshLambertMaterial, SphereGeometry, TorusGeometry, Vector2 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BOUNDARY } from '../field';
import { mulberry } from '../math';

const ROWS = 7;
const FIRST_R = BOUNDARY + 4;
const STEP_R = 1.25;
const FIRST_Y = 1.2;
const STEP_Y = 0.7;

export interface Stands {
  group: Group;
  setCount(n: number): void;
  setTeamColor(color: string): void;
  update(time: number, excitement: number, wave: number): void;
}

export function buildStands(maxCrowd: number): Stands {
  const group = new Group();
  const profile = [new Vector2(FIRST_R - 0.9, 0)];
  for (let i = 0; i < ROWS; i++) {
    const r = FIRST_R + i * STEP_R;
    profile.push(new Vector2(r - 0.6, FIRST_Y + i * STEP_Y - 0.35), new Vector2(r + 0.65, FIRST_Y + i * STEP_Y - 0.35));
  }
  const back = FIRST_R + ROWS * STEP_R;
  const top = FIRST_Y + ROWS * STEP_Y;
  profile.push(new Vector2(back, top + 0.6), new Vector2(back + 0.6, top + 0.6), new Vector2(back + 0.6, 0));
  const bowl = new Mesh(new LatheGeometry(profile, 80), new MeshLambertMaterial({ color: '#4a5666', side: DoubleSide, flatShading: true }));
  group.add(bowl);
  // A brass rail along the top of the bowl catches the floodlights.
  const rail = new Mesh(new TorusGeometry(back + 0.3, 0.22, 5, 120).rotateX(Math.PI / 2), new MeshLambertMaterial({ color: '#e8ae3c', emissive: '#4a3208' }));
  rail.position.y = top + 0.7;
  group.add(rail);

  const person = mergeGeometries([
    new BoxGeometry(0.52, 0.56, 0.34).translate(0, 0.28, 0),
    new SphereGeometry(0.19, 5, 4).translate(0, 0.74, 0),
    new BoxGeometry(0.1, 0.42, 0.1).translate(-0.33, 0.46, 0),
    new BoxGeometry(0.1, 0.42, 0.1).translate(0.33, 0.46, 0),
  ].map((g) => g.toNonIndexed())) as BufferGeometry;

  const uniforms = { uTime: { value: 0 }, uExcite: { value: 0 }, uWave: { value: -10 } };
  const material = new MeshLambertMaterial({ color: '#ffffff' });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `uniform float uTime; uniform float uExcite; uniform float uWave; attribute vec2 aSeat;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float hop = max(0.0, sin(uTime * (5.0 + aSeat.y * 3.0) + aSeat.y * 40.0));
      float d = atan(sin(aSeat.x - uWave), cos(aSeat.x - uWave));
      float wave = uWave < -9.0 ? 0.0 : exp(-d * d * 14.0);
      transformed.y += hop * (0.04 + uExcite * 0.5) + wave * 0.9;
      if (abs(position.x) > 0.27) transformed.y += clamp(uExcite * hop * 1.4 + wave, 0.0, 1.0) * 0.42;`,
    );
  };

  const rnd = mulberry(11);
  const seats: { x: number; y: number; z: number; a: number }[] = [];
  for (let row = 0; row < ROWS; row++) {
    const r = FIRST_R + row * STEP_R;
    const n = Math.floor((Math.PI * 2 * r) / 0.72);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.004 - Math.PI;
      // Aisles.
      if (Math.abs(((a * 12) / (Math.PI * 2)) % 1) < 0.06) continue;
      seats.push({ x: Math.sin(a) * r, y: FIRST_Y + row * STEP_Y - 0.35, z: Math.cos(a) * r, a });
    }
  }
  // Shuffle so a lower count thins the crowd evenly.
  for (let i = seats.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [seats[i], seats[j]] = [seats[j]!, seats[i]!];
  }
  const count = Math.min(maxCrowd, seats.length);
  const crowd = new InstancedMesh(person, material, count);
  crowd.instanceMatrix.setUsage(DynamicDrawUsage);
  const seatAttr = new Float32Array(count * 2);
  const m = new Matrix4();
  const neutral = ['#d9c7a1', '#c9674f', '#7fa9c9', '#e0b04f', '#8fbf8a', '#b98fb4', '#e9e2cf', '#56708a'];
  const teamSeats: number[] = [];
  const color = new Color();
  for (let i = 0; i < count; i++) {
    const s = seats[i]!;
    const scale = 0.9 + rnd() * 0.22;
    m.makeRotationY(s.a + Math.PI).scale({ x: scale, y: scale, z: scale } as never).setPosition(s.x, s.y, s.z);
    crowd.setMatrixAt(i, m);
    seatAttr[i * 2] = s.a;
    seatAttr[i * 2 + 1] = rnd();
    crowd.setColorAt(i, color.set(neutral[Math.floor(rnd() * neutral.length)]!));
    if (rnd() < 0.34) teamSeats.push(i);
  }
  person.setAttribute('aSeat', new InstancedBufferAttribute(seatAttr, 2));
  crowd.frustumCulled = false;
  group.add(crowd);

  return {
    group,
    setCount: (n) => { crowd.count = Math.min(n, count); },
    setTeamColor: (c) => {
      for (const i of teamSeats) crowd.setColorAt(i, color.set(c));
      if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true;
    },
    update: (time, excitement, wave) => {
      uniforms.uTime.value = time;
      uniforms.uExcite.value = excitement;
      uniforms.uWave.value = wave;
    },
  };
}
