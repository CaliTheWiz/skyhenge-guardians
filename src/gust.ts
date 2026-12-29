/* SKYHENGE GUARDIANS / gust.ts
   The giant gusts over the desert. Between them the air is still and a ship goes where it is pointed. Then a wall of sand as high as the
   mesas stands up ahead of you and to one side, comes across the whole valley, and throws whatever it meets sideways, once. It is slow
   enough to be seen coming from a long way off, and a ship that rolls as it arrives goes through it unmoved and comes out with its boost
   full. Where the desert ends the same thing, only smaller, throws a ship back (gorge.ts says when). */
import * as THREE from 'three';
import { WIND } from './gale';
import { FIRST, START } from './gorge';
import { TAU, clamp, rand, smooth } from './config';
import { grain } from './grain';
import { SHEET } from './squall';
import { GL_NOISE, TIME } from './textures';
import { fill } from './raiders';
import type { AudioEngine } from './audio';
import type { Gorge } from './gorge';
import type { GameManager } from './main';
import type { Raider } from './raiders';
import type { VFXPool } from './world';

/** Where along the course one meets the ship: open ground, with room to come back before the next wall. The last ones are in the chase. */
export const GUSTS: readonly number[] = [640, 1130, 3170, 8190, 9450, 10380];
const LEAD = 4.4, // seconds from when it stands up until it is there
  SPEED = 72,
  HARD = 80, // how fast the ship is thrown, which is about half as many metres
  SKEW = 1.25, // how much more it comes from ahead than from the side, or whoever holds a phone upright would never see it
  IDLE = [16, 34] as const, // how long until the next one while nobody races
  WIDE = 1500,
  TALL = 104,
  SUNK = 34; // how much of it is under the course, for the ground beside that lies lower

interface Front {
  readonly o: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** Which way it blows, the spot it is measured from, and how far past that it is. */
  x: number;
  z: number;
  ox: number;
  oz: number;
  d: number;
  t: number;
  speed: number;
  /** Which way it throws: straight across the course, or it would only stop whoever meets it. */
  tx: number;
  tz: number;
  /** One at the end of the desert has done its work already. */
  met: boolean;
  /** Which of the raiders it has reached. */
  hit: number;
}

export class Gust {
  private readonly big: Front;
  private readonly small: Front;
  private next = 0;
  private wait = 0;
  /** How near the big one is, 0 to 1: for the wind, the haze and the sound. */
  near = 0;

  constructor(
    private readonly g: Gorge,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
  ) {
    const pos: number[] = [],
      uv: number[] = [],
      idx: number[] = [],
      n = 56,
      m = 10;
    // three sheets, one behind the other. x is along it and z the way it blows
    for (let k = 0; k < 3; k++)
      for (let i = 0; i <= n; i++)
        for (let j = 0; j <= m; j++) {
          pos.push(i / n - 0.5, j / m, k);
          uv.push((i / n) * 13 + k * 3.7, j / m);
          if (!i || !j) continue;
          const o = pos.length / 3 - 1;
          idx.push(o, o - 1, o - m - 1, o - 1, o - m - 2, o - m - 1);
        }
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    q.setIndex(idx);
    const make = (wide: number, tall: number): Front => {
      const o = new THREE.Mesh(
        q,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          uniforms: { uTime: TIME, uPuff: { value: grain('puff') }, uK: { value: 0 }, uRun: { value: 1.5 }, uSize: { value: new THREE.Vector2(wide, tall) } },
          vertexShader: `uniform float uTime; uniform vec2 uSize; varying vec2 vU; varying float vD, vR;
            void main(){
              vU = uv;
              vR = abs(position.x) * 2.;
              float y = position.y, k = position.z, a = position.x * uSize.x;
              // its crest is ragged and falls forward over its foot, and it is bowed like anything that is blown
              float top = uSize.y * (1. + .16 * sin(a * .021 + k * 2. + uTime * .5) + .10 * sin(a * .053 - uTime * .8 + k)) * (1. - .45 * vR * vR);
              vec3 p = vec3(a, y * top - ${SUNK.toFixed(1)}, -k * 15. - vR * vR * uSize.x * .10 + uSize.y * .30 * y * y * y + 5. * sin(a * .034 + uTime * 1.1 + k * 1.7));
              vec4 q = modelViewMatrix * vec4(p, 1.);
              vD = length(q.xyz);
              gl_Position = projectionMatrix * q;
            }`,
          fragmentShader: `varying vec2 vU; varying float vD, vR; uniform float uTime, uK, uRun; uniform sampler2D uPuff; ${GL_NOISE}
            void main(){
              ${SHEET}
              // darker than the sky behind it down where it is thick, and lit along the crest
              c *= mix(.52, 1.12, smoothstep(.25, .95, y + (n - .5) * .5));
              float a = smoothstep(.12, .46, n + .50 - y * .78) * smoothstep(1., .66, y) * smoothstep(1., .72, vR + (n - .5) * .3) * smoothstep(4., 34., vD) * uK * .95;
              if (a < .004) discard;
              gl_FragColor = vec4(c, a);
            }`,
        }),
      );
      o.frustumCulled = o.visible = false;
      o.renderOrder = 5;
      g.root.add(o);
      return { o, x: 0, z: 0, tx: 0, tz: 0, ox: 0, oz: 0, d: 0, t: -1, speed: SPEED, met: true, hit: 0 };
    };
    this.big = make(WIDE, TALL + SUNK);
    this.small = make(300, 58 + SUNK);
  }
  reset() {
    this.near = this.next = 0;
    this.wait = 7;
    for (const f of [this.big, this.small]) {
      f.t = -1;
      f.o.visible = false;
    }
  }
  private start(f: Front, x: number, y: number, z: number, dx: number, dz: number, back: number, speed: number, met: boolean) {
    Object.assign(f, { x: dx, z: dz, ox: x, oz: z, d: -back, t: 0, speed, met, hit: 0 });
    f.o.position.y = y;
    f.o.rotation.y = Math.atan2(dx, dz);
  }
  /** `on` how it goes: along the course while there is one, now and then while nobody races, or not at all. */
  update(dt: number, game: GameManager, on: 'course' | 'idle' | null, raiders: readonly Raider[]) {
    const { g, big } = this,
      k = game.skiff,
      quick = clamp(k.speed, 45, 110);
    if (on === 'course' && !g.aside) {
      while (this.next < GUSTS.length && GUSTS[this.next] < g.s) this.next++;
      const s = GUSTS[this.next];
      if (s !== undefined && big.t < 0 && s - g.s < quick * LEAD) {
        this.next++;
        this.raise(s);
      }
    } else if (on === 'idle' && !k.dead && (this.wait -= dt) < 0 && big.t < 0) {
      const s = g.s + (Math.cos(k.yaw - g.at(g.s).yaw) > 0 ? 1 : -1) * k.speed * LEAD * 0.8;
      this.wait = rand(...IDLE);
      if (s > FIRST + 160 && s < START - 60) this.raise(s);
    }
    if (g.blown) {
      const { x, z } = g.blown;
      g.blown = null;
      this.start(this.small, k.pos.x, g.at(g.s).y, k.pos.z, x, z, 46, 120, true);
      this.strike(game, x, z, 0.3);
    }
    this.near = 0;
    for (const f of [big, this.small]) {
      if (f.t < 0) continue;
      f.t += dt;
      f.d += f.speed * dt;
      const far = f === big ? 330 : 130,
        gap = (k.pos.x - f.ox) * f.x + (k.pos.z - f.oz) * f.z - f.d; // to go until it is here
      f.o.position.x = f.ox + f.x * f.d;
      f.o.position.z = f.oz + f.z * f.d;
      const show = (f === big ? smooth(0, 1.1, f.t) : 1) * smooth(far, far * 0.55, f.d);
      f.o.material.uniforms.uK.value = show;
      f.o.visible = show > 0.01;
      if (f.d > far) f.t = -1;
      if (f !== big) continue;
      this.near = show * (gap > 0 ? smooth(300, 30, gap) : smooth(-120, -10, gap));
      this.foam(dt, f, k.pos, gap);
      if (!f.met && gap <= 0) {
        f.met = true;
        if (!g.aside && !g.held && !k.dead) this.meet(game, f);
      }
      for (const r of raiders) {
        const p = r.mark.pos;
        if (f.hit & (1 << r.i) || r.wrecked || (p.x - f.ox) * f.x + (p.z - f.oz) * f.z > f.d) continue;
        f.hit |= 1 << r.i;
        const c = g.at(r.s);
        r.shove = (f.tx * Math.cos(c.yaw) - f.tz * Math.sin(c.yaw)) * 62;
      }
    }
  }
  /** Stands one up so that it crosses the course at `s` when the ship gets there. It comes with the wind, from ahead. */
  private raise(s: number) {
    const c = this.g.at(s),
      C = Math.cos(c.yaw),
      S = Math.sin(c.yaw),
      side = C * WIND.x - S * WIND.z > 0 ? 1 : -1,
      l = Math.hypot(1, SKEW);
    this.big.tx = side * C;
    this.big.tz = -side * S;
    this.start(this.big, c.x, c.y, c.z, (side * C + S * SKEW) / l, (-side * S + C * SKEW) / l, SPEED * LEAD, SPEED, false);
  }
  private meet(game: GameManager, f: Front) {
    const k = game.skiff;
    if (k.safe > 0) {
      // rolled into it: it parts round the ship
      fill(k, 1);
      k.kick(0.9);
      this.audio.surge(5);
      game.rig.punch(5);
    } else k.blow(f.tx * HARD, f.tz * HARD);
    this.strike(game, f.tx, f.tz, 0.35);
  }
  /** Sand all round the lens, going its way, and the noise of it. */
  private strike(game: GameManager, x: number, z: number, shake: number) {
    const p = game.skiff.pos,
      v = game.skiff.vel;
    this.audio.gust();
    game.rig.shake(shake);
    for (let i = 0; i < 34; i++) {
      const a = rand(TAU),
        r = rand(4, 16);
      this.fx.puff(p.x - x * rand(4, 26) + z * Math.cos(a) * r, p.y + Math.sin(a) * r, p.z - z * rand(4, 26) - x * Math.cos(a) * r, v.x * 0.8 + x * rand(50, 100), rand(-3, 6), v.z * 0.8 + z * rand(50, 100), rand(0.4, 0.8), rand(1, 2.6), 0.95, 0.68, 0.4);
    }
  }
  /** What it kicks up along its foot. */
  private foam(dt: number, f: Front, p: THREE.Vector3, gap: number) {
    if (gap > 260 || gap < -60) return;
    const y = f.o.position.y;
    for (let i = dt * 90 * smooth(260, 60, gap); i > 0; i--) {
      if (Math.random() > i) break;
      const a = rand(-80, 80),
        on = f.d + rand(-6, 10),
        u = (p.x - f.ox) * f.z - (p.z - f.oz) * f.x + a; // abreast of the ship
      this.fx.puff(f.ox + f.x * on + f.z * u, y + rand(0, 14), f.oz + f.z * on - f.x * u, f.x * rand(50, 90), rand(4, 22), f.z * rand(50, 90), rand(0.6, 1.2), rand(2, 5), 0.93, 0.66, 0.38);
    }
  }
}
