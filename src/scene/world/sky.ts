import { AdditiveBlending, BackSide, BoxGeometry, Color, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshLambertMaterial, ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial } from 'three';
import { BOUNDARY } from '../field';
import { canvasTexture } from './textures';

export function buildSky(): Group {
  const g = new Group();
  const sky = new Mesh(
    new SphereGeometry(300, 24, 16),
    new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      uniforms: { top: { value: new Color('#1a2350') }, mid: { value: new Color('#6b4a7e') }, low: { value: new Color('#f0875a') } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 low; varying vec3 vP;
        float h21(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
        void main(){
          float h = vP.y;
          vec3 c = mix(low, mid, smoothstep(0.0, 0.16, h));
          c = mix(c, top, smoothstep(0.14, 0.55, h));
          vec2 cell = floor(vec2(atan(vP.z, vP.x) * 260.0, h * 400.0));
          c += step(0.9975, h21(cell)) * smoothstep(0.18, 0.5, h) * 0.7;
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  sky.renderOrder = -1;
  g.add(sky);
  return g;
}

export interface Lights { group: Group; key: DirectionalLight }

export function buildLights(): Lights {
  const group = new Group();
  group.add(new HemisphereLight('#c9d6ff', '#3d6a45', 1.35));
  const key = new DirectionalLight('#fff4e0', 1.9);
  key.position.set(14, 30, 16);
  key.target.position.set(0, 0, -3);
  const cam = key.shadow.camera;
  cam.left = -20; cam.right = 20; cam.top = 22; cam.bottom = -22; cam.near = 5; cam.far = 80;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.03;
  const dusk = new DirectionalLight('#ff9a63', 0.9);
  dusk.position.set(-30, 8, -20);
  group.add(key, key.target, dusk);
  return { group, key };
}

export function buildFloodlights(): Group {
  const g = new Group();
  const glow = canvasTexture(128, 128, (c) => {
    const grad = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,250,225,0.95)');
    grad.addColorStop(0.25, 'rgba(255,230,170,0.35)');
    grad.addColorStop(1, 'rgba(255,220,150,0)');
    c.fillStyle = grad;
    c.fillRect(0, 0, 128, 128);
  });
  const steel = new MeshLambertMaterial({ color: '#3b4453' });
  const lamp = new MeshBasicMaterial({ color: '#fffbe8', fog: false });
  const r = BOUNDARY + 19;
  for (const a of [0.68, -0.68, 2.3, -2.3]) {
    const tower = new Group();
    const pole = new Mesh(new CylinderGeometry(0.3, 0.6, 26, 8), steel);
    pole.position.y = 12;
    const head = new Mesh(new BoxGeometry(5.6, 3, 0.5), steel);
    head.position.y = 25.8;
    tower.add(pole, head);
    for (let x = 0; x < 6; x++) for (let y = 0; y < 3; y++) {
      const l = new Mesh(new BoxGeometry(0.66, 0.66, 0.1), lamp);
      l.position.set(-2.15 + x * 0.86, 24.95 + y * 0.85, 0.3);
      tower.add(l);
    }
    const halo = new Sprite(new SpriteMaterial({ map: glow, blending: AdditiveBlending, depthWrite: false, fog: false }));
    halo.position.set(0, 25.8, 0.8);
    halo.scale.setScalar(17);
    tower.add(halo);
    tower.position.set(Math.sin(a) * r, 0, Math.cos(a) * r);
    tower.rotation.y = a + Math.PI;
    g.add(tower);
  }
  return g;
}
