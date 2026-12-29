import { BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, SphereGeometry, TorusGeometry, Vector2 } from 'three';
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
  const bowl = new Mesh(new LatheGeometry(profile, 80), new MeshLambertMaterial({ color: '#5a6474', side: DoubleSide, flatShading: true }));
  group.add(bowl);
  // A brass rail along the top of the bowl catches the floodlights.
  const rail = new Mesh(new TorusGeometry(back + 0.3, 0.22, 5, 120).rotateX(Math.PI / 2), new MeshLambertMaterial({ color: '#e8ae3c', emissive: '#4a3208' }));
  rail.position.y = top + 0.7;
  group.add(rail);

  // Roof over the back rows, open towards the field, on slim columns with a line of lights along its edge.
  const eave = FIRST_R + 1.6, roofY = top + 4.6;
  const roof = new Mesh(new LatheGeometry([new Vector2(eave, roofY + 1.1), new Vector2(eave, roofY + 0.75), new Vector2(back + 1.4, roofY - 0.5), new Vector2(back + 1.4, roofY - 0.1), new Vector2(eave, roofY + 1.1)], 80), new MeshLambertMaterial({ color: '#323b4d', side: DoubleSide, flatShading: true }));
  const strip = new Mesh(new TorusGeometry(eave - 0.02, 0.09, 4, 160).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: '#ffe9b8', fog: false }));
  strip.position.y = roofY + 0.9;
  const columns = new InstancedMesh(new CylinderGeometry(0.13, 0.16, roofY - top + 0.4, 6), new MeshLambertMaterial({ color: '#c9ced6' }), 48);
  const place = new Matrix4();
  for (let i = 0; i < 48; i++) {
    const a = ((i + 0.5) / 48) * Math.PI * 2;
    columns.setMatrixAt(i, place.makeTranslation(Math.sin(a) * (back + 0.3), (roofY + top) / 2, Math.cos(a) * (back + 0.3)));
  }
  // The wall behind the last row, warm from the lights under the roof.
  const wall = new Mesh(new CylinderGeometry(back + 1.2, back + 1.2, roofY - top - 0.4, 80, 1, true), new MeshLambertMaterial({ color: '#4c4358', emissive: '#4a2c1c', side: DoubleSide }));
  wall.position.y = (roofY + top) / 2 - 0.2;
  group.add(roof, strip, columns, wall);

  // part: 0 shirt, 1 skin, 2 hair, 3 arm
  const piece = (g: BufferGeometry, part: number) => {
    const n = g.toNonIndexed();
    n.setAttribute('aPart', new BufferAttribute(new Float32Array(n.getAttribute('position').count).fill(part), 1));
    return n;
  };
  const person = mergeGeometries([
    piece(new CylinderGeometry(0.17, 0.25, 0.5, 7, 1, true).scale(1, 1, 0.68).translate(0, 0.25, 0), 0),
    piece(new SphereGeometry(0.25, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.42, 0.68).translate(0, 0.47, 0), 0),
    piece(new SphereGeometry(0.145, 7, 5).scale(1, 1.18, 1).translate(0, 0.76, 0.01), 1),
    piece(new SphereGeometry(0.155, 7, 3, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(1, 1.15, 1.02).rotateX(-0.35).translate(0, 0.785, -0.012), 2),
    piece(new CylinderGeometry(0.05, 0.062, 0.42, 5, 1, true).rotateZ(-0.12).translate(-0.3, 0.33, 0.05), 3),
    piece(new CylinderGeometry(0.05, 0.062, 0.42, 5, 1, true).rotateZ(0.12).translate(0.3, 0.33, 0.05), 3),
  ]) as BufferGeometry;

  const uniforms = { uTime: { value: 0 }, uExcite: { value: 0 }, uWave: { value: -10 } };
  const material = new MeshLambertMaterial({ color: '#ffffff' });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `uniform float uTime; uniform float uExcite; uniform float uWave; attribute vec2 aSeat; attribute float aPart;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float hop = max(0.0, sin(uTime * (5.0 + aSeat.y * 3.0) + aSeat.y * 40.0));
      float d = atan(sin(aSeat.x - uWave), cos(aSeat.x - uWave));
      float wave = uWave < -9.0 ? 0.0 : exp(-d * d * 14.0);
      transformed.y += hop * (0.04 + uExcite * 0.5) + wave * 0.9;
      if (aPart > 2.5) transformed.y += clamp(uExcite * hop * 1.4 + wave, 0.0, 1.0) * 0.46;`,
    ).replace('#include <color_vertex>', `#include <color_vertex>
      float who = fract(aSeat.y * 57.3);
      vec3 skin = mix(vec3(0.36, 0.17, 0.085), vec3(0.62, 0.36, 0.21), who);
      if (aPart > 0.5 && aPart < 1.5) vColor.rgb = skin;
      else if (aPart > 1.5 && aPart < 2.5) { if (who < 0.72) vColor.rgb = vec3(0.022, 0.016, 0.014) + who * 0.03; }
      else if (aPart > 2.5 && position.y < 0.3) vColor.rgb = skin;
      vColor.rgb *= 0.62 + 0.38 * smoothstep(0.0, 0.5, position.y);`);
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
