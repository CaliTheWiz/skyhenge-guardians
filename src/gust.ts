/* SKYHENGE GUARDIANS / gust.ts
   The giant gusts over the desert. Between them the air is still and a ship goes where it is pointed. Then a bank of storm rolls down the
   course at you, as wide as the valley and boiling at the top, and you are in it: the air itself is full of sand that streams by, things
   fade out a little way off, sand breaks on your nose and streams off over the hull, and everybody who races is slowed until it thins out again, a second or so later. A ship that rolls as it
   goes in cuts through at full speed and comes out with its boost full. Where the desert ends, the same storm swallows a ship for a
   moment while it is turned round (gorge.ts says when). */
import * as THREE from 'three';
import { WIND } from './gale';
import { FIRST, START } from './gorge';
import { clamp, damp, rand, smooth } from './config';
import { grain } from './grain';
import { SHEET } from './squall';
import { BLOW, DEEP_STORM as DEEP, GL_NOISE, MURK, STORM, TIME, VEIL } from './textures';
import { fill } from './raiders';
import type { AudioEngine } from './audio';
import type { Gorge } from './gorge';
import type { GameManager } from './main';
import type { Raider } from './raiders';
import type { VFXPool } from './world';

/** Where along the course one meets the ship: open ground, and far enough apart that the last one is gone before the next is seen. The last ones are in the chase. */
export const GUSTS: readonly number[] = [560, 1160, 3170, 8190, 9450, 10380];
const LEAD = 4.4, // seconds from when it can be seen until it is there
  SPEED = 34, // how fast it comes
  IDLE = [16, 34] as const, // how long until the next one while nobody races
  WIDE = 1100,
  TALL = 150,
  SUNK = 34, // how much of it is under the course, for the ground beside that lies lower
  SHEETS = 3; // each of them fills the screen up close, so no more than it takes

export class Gust {
  /** Which way the big one goes, the spot it is measured from, and how far its front is past that. */
  readonly big = { x: 0, z: 1, ox: 0, oz: 0, d: 0, t: -1, met: true, out: true };
  private readonly bank: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** The sand that breaks on the ship's nose and streams off over it. */
  private readonly shroud: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly rush = new THREE.Vector3();
  private next = 0;
  private wait = 0;
  /** How long the one at the desert's end goes on. */
  private left = 0;
  private cut = false;
  private all = 0;
  /** How near the big one is, 0 to 1: for the wind, the haze and the sound. */
  near = 0;
  /** How thick it is round the ship, 0 to 1. */
  thick = 0;

  constructor(
    private readonly g: Gorge,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
  ) {
    const pos: number[] = [],
      uv: number[] = [],
      idx: number[] = [],
      n = 60,
      m = 12;
    // sheets of it, one behind the other. x is along it and z how far in
    for (let k = SHEETS - 1; k >= 0; k--)
      for (let i = 0; i <= n; i++)
        for (let j = 0; j <= m; j++) {
          pos.push(i / n - 0.5, j / m, k);
          uv.push((i / n) * 21 + k * 3.7, j / m);
          if (!i || !j) continue;
          const o = pos.length / 3 - 1;
          idx.push(o, o - 1, o - m - 1, o - 1, o - m - 2, o - m - 1);
        }
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    q.setIndex(idx);
    // Seen from far off it has a face, with heads that catch the light. That melts away as you come up to it, into the sand in the air (GL_STORM)
    this.bank = new THREE.Mesh(
      q,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { uTime: TIME, uPuff: { value: grain('puff') }, uK: { value: 0 }, uRun: { value: 0.22 } },
        vertexShader: `uniform float uTime; varying vec2 vU; varying float vD, vR, vL; ${GL_NOISE}
        void main(){
          vU = uv;
          vR = abs(position.x) * 2.;
          float y = position.y, k = position.z, a = position.x * ${WIDE.toFixed(1)};
          // it bulges in heads as big as hills, which swell and sink, and each sheet has its own
          vec2 h = vec2(a * .013 + k * 5.3, y * 2.2 - uTime * .16);
          float head = vn(h) * .68 + vn(h * 2.3 + 4.) * .32;
          vL = head;
          float top = ${(TALL + SUNK).toFixed(1)} * (.62 + .60 * vn(vec2(a * .011 + k * 2.1, uTime * .1)) + .12 * k) * (1. - .35 * vR * vR);
          vec3 p = vec3(a, y * top - ${SUNK.toFixed(1)}, -k * 26. + (head - .5) * 62. * smoothstep(0., .25, y) - y * y * 26. - vR * vR * 150.);
          vec4 q = modelViewMatrix * vec4(p, 1.);
          vD = length(q.xyz);
          gl_Position = projectionMatrix * q;
        }`,
        fragmentShader: `varying vec2 vU; varying float vD, vR, vL; uniform float uTime, uK, uRun; uniform sampler2D uPuff; ${GL_NOISE}
        void main(){
          ${SHEET}
          // the heads catch the light, and it is dark in between and down at the foot
          c = mix(c * .46 + vec3(.07, .03, .01), c * 1.22, smoothstep(.12, .82, y * .8 + (vL - .5) * 1.1 + (n - .5) * .7));
          // no edge anywhere: it frays out above, and to the sides
          float a = smoothstep(.10, .46, n + .60 - y * y * .95) * smoothstep(1., .70, y + (n - .5) * .5) * smoothstep(1., .55, vR + (n - .5) * .4) * smoothstep(70., 250., vD) * uK * .95;
          if (a < .004) discard;
          gl_FragColor = vec4(c, a);
        }`,
      }),
    );
    this.bank.frustumCulled = this.bank.visible = false;
    this.bank.renderOrder = 5;
    g.root.add(this.bank);
    this.shroud = this.over();
    g.root.add(this.shroud);
  }
  /** Two skins of sand round the ship, closed in front of the nose and open behind it, where they fray out. z runs back along the way the sand goes. */
  private over() {
    const pos: number[] = [],
      uv: number[] = [],
      idx: number[] = [],
      n = 26,
      m = 14;
    for (const k of [0, 1])
      for (let i = 0; i <= n; i++)
        for (let j = 0; j <= m; j++) {
          const a = (i / n) * Math.PI * 2,
            v = (j / m) ** 1.5,
            z = -5.6 - k * 1.3 + v * (30 + k * 6),
            r = (3.5 + k * 1.1) * Math.sqrt(Math.min(1, v * 4.2)) + v * (2.4 + k * 2.6);
          pos.push(Math.cos(a) * r * 1.2, Math.sin(a) * r * 0.72, z);
          uv.push(i / n, z + k * 90);
          if (!i || !j) continue;
          const o = pos.length / 3 - 1;
          idx.push(o, o - 1, o - m - 1, o - 1, o - m - 2, o - m - 1);
        }
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    q.setIndex(idx);
    const o = new THREE.Mesh(
      q,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { uTime: TIME, uK: { value: 0 } },
        vertexShader: `uniform float uTime; varying vec2 vU; varying float vZ, vD; ${GL_NOISE}
        void main(){
          vU = uv; vZ = position.z;
          float a = uv.x * 6.2832, back = smoothstep(2., 24., vZ);
          vec3 p = position;
          p.xy *= 1. + (vn(vec2(cos(a) * 1.7 + 9., sin(a) * 1.7 + vZ * .16 - uTime * 6.)) - .5) * (.25 + .8 * back); // it flaps, more the further back
          vec4 q = modelViewMatrix * vec4(p, 1.);
          vD = -q.z;
          gl_Position = projectionMatrix * q;
        }`,
        fragmentShader: `uniform float uTime, uK; varying vec2 vU; varying float vZ, vD; ${GL_NOISE}
        void main(){
          float a = vU.x * 6.2832, back = smoothstep(-6., 26., vZ), on = vU.y * .1 - uTime * 7.;
          vec2 r = vec2(cos(a), sin(a));
          // long thin streaks, finer and finer ones on top
          float n = vn(r * 3.4 + vec2(on * .55, on * .3)) * .30 + vn(vec2(vU.x * 46., on)) * .40 + vn(vec2(vU.x * 118., on * 2.1)) * .30;
          float nose = smoothstep(3., -5., vZ), k = smoothstep(.46 + .16 * back - .14 * nose, .80, n) * (.62 + .38 * nose) * smoothstep(1., .55, back) * uK * smoothstep(5., 11., vD);
          if (k < .01) discard;
          gl_FragColor = vec4(mix(vec3(.66, .44, .23), vec3(1.10, .86, .56), smoothstep(.45, .85, n + .2 * r.y)), k);
        }`,
      }),
    );
    o.frustumCulled = o.visible = false;
    o.renderOrder = 6;
    return o;
  }
  /** Keeps it on the ship, lying the way the sand comes at it: its own speed and the storm's together. */
  private wrap(game: GameManager) {
    const k = game.skiff,
      o = this.shroud;
    o.visible = this.thick > 0.04 && !k.dead;
    if (!o.visible) return;
    const [x, z] = BLOW.value;
    this.rush.set(x * SPEED - k.vel.x, -k.vel.y, z * SPEED - k.vel.z);
    if (this.rush.lengthSq() < 1) this.rush.set(x, 0, z);
    o.position.copy(k.pos);
    o.lookAt(this.rush.add(k.pos)); // its open end is downwind
    o.material.uniforms.uK.value = Math.min(1, this.thick * 1.15) * (this.cut ? 0.6 : 1);
  }
  reset() {
    this.near = this.next = this.thick = this.left = this.all = 0;
    this.wait = 7;
    this.big.t = -1;
    this.bank.visible = this.shroud.visible = false;
    STORM.value[3] = BLOW.value[2] = MURK.value[0] = VEIL.value = 0;
    this.g.sand = 0;
  }
  /** Metres from a spot to its front, below 0 once that is by. */
  gap(p: THREE.Vector3) {
    const f = this.big;
    return (p.x - f.ox) * f.x + (p.z - f.oz) * f.z - f.d;
  }
  /** `on` how it goes: along the course while there is one, now and then while nobody races, or not at all. `deep` is how thick the great storm is round the ship. */
  update(dt: number, game: GameManager, on: 'course' | 'idle' | null, raiders: readonly Raider[], deep = 0) {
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
      const way = Math.cos(k.yaw - g.at(g.s).yaw) > 0 ? 1 : -1,
        s = g.s + way * k.speed * LEAD * 0.8;
      this.wait = rand(...IDLE);
      if (s > FIRST + 160 && s < START - 60) this.raise(s, way);
    }
    if (g.blown) {
      this.stream(g.blown.x, g.blown.z);
      BLOW.value[3] = g.at(g.s).y;
      g.blown = null;
      this.left = 1.1;
      this.audio.gust();
      game.rig.shake(0.25);
    }
    this.left -= dt;
    let thick = this.left > 0 ? 1 : 0;
    this.near = g.sand = 0;
    // The raiders pay for each of them where it meets the course, wherever you are by then: it is the same race for everybody
    for (const r of raiders) {
      r.sand = 0;
      if (on === 'course') for (const s of GUSTS) r.sand = Math.max(r.sand, smooth(s - 14, s + 34, r.s) * smooth(s + 156, s + 62, r.s));
    }
    if (big.t >= 0) {
      big.t += dt;
      big.d += SPEED * dt;
      const gap = this.gap(k.pos),
        show = smooth(0, 1.3, big.t) * smooth(-DEEP - 200, -DEEP - 90, gap), // long after it has thinned out by itself
        o = this.bank;
      o.position.x = big.ox + big.x * big.d;
      o.position.z = big.oz + big.z * big.d;
      o.material.uniforms.uK.value = show * smooth(0.5, 0, deep); // nothing of it is seen from inside the great storm
      STORM.value.set([big.x, big.z, big.ox * big.x + big.oz * big.z + big.d, big.t < 0 ? 0 : show]);
      this.near = show * (gap > 0 ? smooth(320, 20, gap) : smooth(-DEEP - 170, -DEEP + 60, gap));
      this.foam(dt, k.pos, gap);
      if (!big.met && gap <= 0) {
        big.met = true;
        if (!g.aside && !g.held && !k.dead) this.meet(game);
      }
      if (!big.out && !g.aside && gap < 26) {
        const deep = smooth(26, -56, gap) * smooth(-DEEP - 110, -DEEP + 50, gap);
        thick = Math.max(thick, deep);
        if (!this.cut) g.sand = deep;
        if (gap < -DEEP - 110) big.out = true;
      }
      if (gap < -DEEP - 200 || big.t > 20) {
        big.t = -1;
        STORM.value[3] = 0;
      }
      o.visible = big.t >= 0 && show > 0.01;
    }
    this.thick = damp(this.thick, thick, thick > this.thick ? 8 : 5, dt);
    this.all = damp(this.all, this.left > 0 ? 1.1 : 0, this.left > 0 ? 4.5 : 1.5, dt);
    if (deep > 0 && this.left <= 0 && big.t < 0) {
      const c = g.at(g.s);
      this.stream(-0.5 * Math.sin(c.yaw) + Math.cos(c.yaw), -0.5 * Math.cos(c.yaw) - Math.sin(c.yaw));
      BLOW.value[3] = c.y;
    }
    BLOW.value[2] = this.all < 0.002 && !deep ? 0 : Math.max(this.all, 2.6 * deep);
    this.near = Math.max(this.near, this.thick);
    MURK.value[0] = Math.min(1, deep * 2.5);
    VEIL.value = Math.max(this.thick, deep);
    if (this.thick > 0.3) this.grit(dt, game);
    this.wrap(game);
  }
  /** Stands one up so that it is at `s` when the ship gets there. It comes down the course, or up it to whoever flies back. */
  private raise(s: number, way = 1) {
    const c = this.g.at(s),
      x = way * Math.sin(c.yaw),
      z = way * Math.cos(c.yaw);
    Object.assign(this.big, { x, z, ox: c.x, oz: c.z, d: -SPEED * LEAD, t: 0, met: false, out: false });
    this.cut = false;
    this.bank.position.y = c.y;
    this.bank.rotation.y = Math.atan2(x, z);
    BLOW.value[3] = c.y;
    // its sand goes by from one side to the other rather than straight at you, or it would all seem to come out of one hole
    const side = z * WIND.x - x * WIND.z > 0 ? 1 : -1;
    this.stream(x * 0.45 + side * z, z * 0.45 - side * x);
  }
  private stream(x: number, z: number) {
    const l = Math.hypot(x, z) || 1;
    BLOW.value[0] = x / l;
    BLOW.value[1] = z / l;
  }
  private meet(game: GameManager) {
    const k = game.skiff;
    this.audio.gust();
    if ((this.cut = k.safe > 0)) {
      // rolled into it: it parts round the ship
      fill(k, 1);
      k.kick(0.9);
      this.audio.surge(5);
      game.rig.punch(5);
    } else game.rig.shake(0.18);
  }
  /** Sand that goes by close to the lens. */
  private grit(dt: number, game: GameManager) {
    const [x, z] = BLOW.value,
      p = game.skiff.pos,
      v = game.skiff.vel;
    for (let i = dt * 70 * this.thick; i > Math.random(); i--) {
      const a = rand(-26, 26),
        far = rand(20, 60),
        go = rand(30, 70);
      this.fx.puff(p.x - x * far + z * a, p.y + rand(-9, 15), p.z - z * far - x * a, v.x * 0.3 + x * go, rand(-3, 5), v.z * 0.3 + z * go, rand(0.3, 0.6), rand(0.25, 0.7), 0.9, 0.7, 0.44);
    }
  }
  /** What it kicks up along its foot. */
  private foam(dt: number, p: THREE.Vector3, gap: number) {
    if (gap > 300 || gap < 130) return;
    const f = this.big,
      y = this.bank.position.y;
    for (let i = dt * 50 * smooth(300, 160, gap); i > Math.random(); i--) {
      const a = rand(-90, 90),
        on = f.d + rand(-4, 22),
        u = (p.x - f.ox) * f.z - (p.z - f.oz) * f.x + a; // abreast of the ship
      this.fx.puff(f.ox + f.x * on + f.z * u, y + rand(0, 12), f.oz + f.z * on - f.x * u, f.x * rand(20, 50) + rand(-12, 12), rand(6, 24), f.z * rand(20, 50) + rand(-12, 12), rand(0.6, 1.1), rand(2, 4), 0.93, 0.7, 0.42);
    }
  }
}
