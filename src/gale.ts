/* SKYHENGE GUARDIANS / gale.ts
   The storm over the desert. How hard it blows (GUST) swings all the time, and everything that the wind can move goes by it: the haze,
   the sand on the ground, the brush, the banners and the sound. Drawn here is what flies past the lens, and the wall of sand that
   stands across the course until the race begins. The sky itself is in textures.ts. */
import * as THREE from 'three';
import { START, BAR } from './gorge';
import { clamp, damp, seeded, smooth } from './config';
import { GL_NOISE, GUST, TIME } from './textures';
import type { Gorge } from './gorge';

/** Which way it blows, everywhere: along the course and across it. */
export const WIND = new THREE.Vector3(0.75, 0, 0.66).normalize();
const SEEDS = 320,
  BOX = [130, 60, 130] as const;

export class Gale {
  private readonly grit: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly wall: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private t = 0;
  /** How far the wall has blown apart, 0 to 1. */
  private gone = 0;
  private blown = 0;

  constructor(g: Gorge) {
    const rng = seeded(77),
      q = new THREE.InstancedBufferGeometry(),
      at = new Float32Array(SEEDS * 4);
    q.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
    q.setIndex([0, 1, 2, 0, 2, 3]);
    for (let i = 0; i < at.length; i++) at[i] = rng();
    q.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4));
    q.instanceCount = SEEDS;
    this.grit = new THREE.Mesh(
      q,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { uBlown: { value: 0 }, uGust: GUST, uShow: { value: 1 }, uTime: TIME },
        vertexShader: `
          attribute vec4 aAt; uniform float uBlown, uGust, uShow, uTime; varying float vA; varying vec2 vU;
          const vec3 BOX = vec3(${BOX.map(v => v.toFixed(1)).join(',')}), W = vec3(${WIND.toArray().map(v => v.toFixed(4)).join(',')});
          void main(){
            float quick = .75 + .5 * aAt.w;
            vec3 p = aAt.xyz * BOX + W * uBlown * quick;
            p.y += sin(uTime * (1.1 + aAt.w) + aAt.x * 40.) * 1.6;
            p = mod(p - cameraPosition, BOX) - BOX * .5; // the same few hundred, wherever the lens goes
            float far = length(p);
            vec3 q = p + W * position.x * (3. + 7. * aAt.w) * (.6 + uGust), v = (viewMatrix * vec4(q, 0.)).xyz, w = (viewMatrix * vec4(W, 0.)).xyz;
            v += normalize(cross(w, v) + vec3(1e-5)) * position.y * (.018 + .035 * aAt.w + far * .0006);
            vA = smoothstep(5., 16., far) * smoothstep(62., 34., far) * smoothstep(30., 22., abs(p.y)) * uShow * (.30 + .5 * uGust);
            vU = vec2(position.x, position.y);
            gl_Position = projectionMatrix * vec4(v, 1.);
          }`,
        fragmentShader: 'varying float vA; varying vec2 vU; void main(){ gl_FragColor = vec4(1.12, .84, .54, vA * smoothstep(0., .35, vU.x) * smoothstep(1., .5, vU.x) * (1. - vU.y * vU.y)); }',
      }),
    );
    this.grit.frustumCulled = false;
    this.grit.renderOrder = 6;
    // three sheets, one behind the other, bowed toward whoever comes up to them
    const pos: number[] = [],
      uv: number[] = [],
      up: number[] = [], // above the sand
      idx: number[] = [],
      p = new THREE.Vector3(),
      n = 60,
      m = 8;
    for (let k = 0; k < 3; k++)
      for (let i = 0; i <= n; i++)
        for (let j = 0; j <= m; j++) {
          const a = (i / n - 0.5) * 840,
            bow = 49 + (Math.abs(a) - 210) * 0.3; // and straight on out over the dunes
          g.place(BAR + 6 + k * 9 + (Math.abs(a) < 210 ? (a * a) / 900 : bow), a, -14 + (j / m) * 150, p);
          pos.push(p.x, p.y, p.z);
          uv.push(i / n + k * 0.31, j / m);
          up.push((j / m) * 150 - 14 - g.main.bank(g.at(BAR + 6 + k * 9 + (Math.abs(a) < 210 ? (a * a) / 900 : bow)), a));
          if (!i || !j) continue;
          const o = pos.length / 3 - 1;
          idx.push(o, o - 1, o - m - 1, o - 1, o - m - 2, o - m - 1);
        }
    const w = new THREE.BufferGeometry();
    w.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    w.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    w.setAttribute('aUp', new THREE.Float32BufferAttribute(up, 1));
    w.setIndex(idx);
    this.wall = new THREE.Mesh(
      w,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { uTime: TIME, uGone: { value: 0 }, uMid: { value: g.place(BAR, 0, 16, new THREE.Vector3()) } },
        vertexShader: 'attribute float aUp; varying vec2 vU; varying vec3 vP; varying float vD, vH; void main(){ vU = uv; vH = aUp; vP = position; vec4 p = modelViewMatrix * vec4(position, 1.); vD = length(p.xyz); gl_Position = projectionMatrix * p; }',
        fragmentShader: `varying vec2 vU; varying vec3 vP; varying float vD, vH; uniform float uTime, uGone; uniform vec3 uMid; ${GL_NOISE}
          void main(){
            float x = vU.x * 9., y = vU.y * 4.;
            float n = fbm(vec2(x - uTime * 1.5 + vn(vec2(x * .7, y - uTime * .5)) * 1.4, y * 1.3 - uTime * .35)), f = vn(vec2(x * 5. - uTime * 9., y * 3.));
            float hole = length(vP - uMid) / 150. + (n - .5) * .7, a = smoothstep(.16, .5, n + .22 - vU.y * .55) * smoothstep(1., .55, vU.y);
            a *= smoothstep(uGone * 1.9 - .5, uGone * 1.9, hole + (1. - step(.001, uGone))) * smoothstep(2., 20., vD) * (.25 + .75 * smoothstep(0., 12., vH));
            vec3 c = mix(vec3(.40, .24, .13), vec3(1.10, .74, .40), smoothstep(.3, .75, n) * .75 + f * .25);
            gl_FragColor = vec4(c, a * .88);
          }`,
      }),
    );
    this.wall.renderOrder = 5;
    this.wall.frustumCulled = false;
    g.root.add(this.grit, this.wall);
  }
  reset(open: boolean) {
    this.gone = open ? 1 : 0;
    this.rise = false;
  }
  /** It comes up out of a clear sky, and stands there until the way is to open. */
  gather() {
    this.gone = 1;
    this.rise = true;
  }
  private rise = false;
  /** `clear` once the way is to open, `under` how much rock there is overhead, `s` how far along the course the lens is, `storm` how near the
      one behind is, `fair` how far all of it has blown over for good. */
  update(dt: number, clear: boolean, under: number, s: number, storm = 0, fair = 0) {
    this.t += dt;
    // long swells with a few hard gusts on top
    const t = this.t,
      k = 0.32 + 0.2 * Math.sin(t * 0.31) + 0.16 * Math.sin(t * 0.83 + 1) + 0.5 * smooth(0.55, 1, Math.sin(t * 0.47 + 2 * Math.sin(t * 0.13)));
    GUST.value = damp(GUST.value, clamp(k + 0.7 * storm, 0.05, 1) * (1 - under) * (1 - 0.8 * fair), 2, dt);
    this.blown += dt * (34 + 60 * GUST.value);
    const u = this.grit.material.uniforms;
    u.uBlown.value = this.blown % (BOX[0] * 400);
    u.uShow.value = (1 - under) * (1 - fair);
    this.grit.visible = u.uShow.value > 0.02;
    if (this.rise && !clear) this.gone = Math.max(0, this.gone - dt / 1.6);
    if (clear) this.gone = Math.min(1, this.gone + dt / 2.4);
    this.wall.material.uniforms.uGone.value = this.gone;
    this.wall.visible = this.gone < 1 && s > START - 1400 && s < BAR + 300;
  }
}
