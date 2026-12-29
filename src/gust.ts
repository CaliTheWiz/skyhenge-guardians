/* SKYHENGE GUARDIANS / gust.ts
   The giant gusts over the desert. Between them the air is still and a ship goes where it is pointed. Then a bank of storm rolls down the
   course at you, as wide as the valley and boiling at the top, and you are in it: sand streams past from ahead, there is nothing to see
   but what is near, and everybody who races is slowed until they are out on the other side, a second or so later. A ship that rolls as it
   goes in cuts through at full speed and comes out with its boost full. Where the desert ends, the same storm swallows a ship for a
   moment while it is turned round (gorge.ts says when). */
import * as THREE from 'three';
import { FIRST, START } from './gorge';
import { clamp, damp, rand, smooth } from './config';
import { grain } from './grain';
import { SHEET } from './squall';
import { GL_NOISE, TIME } from './textures';
import { fill } from './raiders';
import type { AudioEngine } from './audio';
import type { Gorge } from './gorge';
import type { GameManager } from './main';
import type { Raider } from './raiders';
import type { VFXPool } from './world';

/** Where along the course one meets the ship: open ground. The last ones are in the chase. */
export const GUSTS: readonly number[] = [640, 1130, 3170, 8190, 9450, 10380];
const LEAD = 4.4, // seconds from when it can be seen until it is there
  SPEED = 34, // how fast it comes
  DEEP = 90, // how far it is through it
  IDLE = [16, 34] as const, // how long until the next one while nobody races
  WIDE = 1100,
  TALL = 150,
  SUNK = 34, // how much of it is under the course, for the ground beside that lies lower
  SHEETS = 3; // each of them fills the screen up close, so no more than it takes

export class Gust {
  /** Which way the big one goes, the spot it is measured from, and how far its front is past that. */
  readonly big = { x: 0, z: 1, ox: 0, oz: 0, d: 0, t: -1, met: true, out: true };
  private readonly bank: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly inner: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private next = 0;
  private wait = 0;
  /** How long the one at the desert's end goes on. */
  private left = 0;
  private cut = false;
  /** How near the big one is, 0 to 1: for the wind, the haze and the sound. */
  near = 0;
  /** How thick it is round the lens, 0 to 1. */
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
    const sand = (more: Record<string, THREE.IUniform>, side: THREE.Side, vertexShader: string, fragmentShader: string) =>
        new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side, uniforms: { uTime: TIME, uPuff: { value: grain('puff') }, uK: { value: 0 }, ...more }, vertexShader, fragmentShader }),
      add = (q: THREE.BufferGeometry, m: THREE.ShaderMaterial, order: number) => {
        const o = new THREE.Mesh(q, m);
        o.frustumCulled = o.visible = false;
        o.renderOrder = order;
        g.root.add(o);
        return o;
      };
    this.bank = add(
      q,
      sand(
        { uRun: { value: 0.22 } },
        THREE.DoubleSide,
        `uniform float uTime; varying vec2 vU; varying float vD, vR, vL; ${GL_NOISE}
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
        `varying vec2 vU; varying float vD, vR, vL; uniform float uTime, uK, uRun; uniform sampler2D uPuff; ${GL_NOISE}
        void main(){
          ${SHEET}
          // the heads catch the light, and it is dark in between and down at the foot
          c = mix(c * .46 + vec3(.07, .03, .01), c * 1.22, smoothstep(.12, .82, y * .8 + (vL - .5) * 1.1 + (n - .5) * .7));
          // no edge anywhere: it frays out above, and to the sides
          float a = smoothstep(.10, .46, n + .60 - y * y * .95) * smoothstep(1., .70, y + (n - .5) * .5) * smoothstep(1., .55, vR + (n - .5) * .4) * smoothstep(8., 70., vD) * uK * .95;
          if (a < .004) discard;
          gl_FragColor = vec4(c, a);
        }`,
      ),
      5,
    );
    // What one is inside of: always round the lens, a few ship lengths off, so that whatever is nearer can still be seen in it
    this.inner = add(
      new THREE.SphereGeometry(1, 24, 16),
      sand(
        { uW: { value: new THREE.Vector3(0, 0, 1) }, uOn: { value: 0 } },
        THREE.BackSide,
        'varying vec3 vP; uniform float uK; void main(){ vP = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position * mix(190., 74., uK), 1.); }',
        `varying vec3 vP; uniform vec3 uW; uniform float uTime, uK, uOn; uniform sampler2D uPuff;
        float turn(float a){ float b = fract(a + .5) - .5; return fwidth(a) <= fwidth(b) + 1e-5 ? a : b; } // one way round has no seam where the other has
        void main(){
          vec3 p = normalize(vP), s = normalize(vec3(uW.z, 0., -uW.x));
          // it all comes from one spot straight up the wind, and opens out from there
          float c = dot(p, -uW), r = max(.02, sqrt(max(0., 1. - c * c))), a = turn(atan(p.y, dot(p, s)) / 6.2832), z = c / r;
          float far = texture2D(uPuff, vec2(a * 3. + z * .05, z * .16 + uOn * .55)).b, mid = texture2D(uPuff, vec2(a * 5. - z * .04, z * .10 + uOn * .8)).b, fine = texture2D(uPuff, vec2(a * 17., z * .03 + uOn * 1.1)).b;
          float n = mix(.62, far * .45 + mid * .35 + fine * .2, smoothstep(.04, .35, r));
          vec3 col = mix(vec3(.50, .30, .15), vec3(1.06, .73, .41), smoothstep(.38, .82, n) * .8 + p.y * .28);
          gl_FragColor = vec4(col, uK * clamp(.72 + (n - .5) * 1.1 + .16 * smoothstep(.5, .1, r), 0., .97));
        }`,
      ),
      6,
    );
  }
  reset() {
    this.near = this.next = this.thick = this.left = 0;
    this.wait = 7;
    this.big.t = -1;
    this.bank.visible = this.inner.visible = false;
    this.g.sand = 0;
  }
  /** Metres from a spot to its front, below 0 once that is by. */
  gap(p: THREE.Vector3) {
    const f = this.big;
    return (p.x - f.ox) * f.x + (p.z - f.oz) * f.z - f.d;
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
      const way = Math.cos(k.yaw - g.at(g.s).yaw) > 0 ? 1 : -1,
        s = g.s + way * k.speed * LEAD * 0.8;
      this.wait = rand(...IDLE);
      if (s > FIRST + 160 && s < START - 60) this.raise(s, way);
    }
    const w = this.inner.material.uniforms.uW.value as THREE.Vector3;
    if (g.blown) {
      w.set(g.blown.x, 0, g.blown.z);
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
      if (on === 'course') for (const s of GUSTS) r.sand = Math.max(r.sand, smooth(s - 8, s + 6, r.s) * smooth(s + 58, s + 46, r.s));
    }
    if (big.t >= 0) {
      big.t += dt;
      big.d += SPEED * dt;
      const gap = this.gap(k.pos),
        show = smooth(0, 1.3, big.t) * smooth(-DEEP - 170, -DEEP - 40, gap),
        o = this.bank;
      o.position.x = big.ox + big.x * big.d;
      o.position.z = big.oz + big.z * big.d;
      o.material.uniforms.uK.value = show;
      this.near = show * (gap > 0 ? smooth(320, 20, gap) : smooth(-DEEP - 90, -DEEP, gap));
      this.foam(dt, k.pos, gap);
      if (!big.met && gap <= 0) {
        big.met = true;
        if (!g.aside && !g.held && !k.dead) this.meet(game);
      }
      if (big.met && !big.out && !g.aside) {
        const deep = smooth(18, -14, gap) * smooth(-DEEP, -DEEP + 26, gap);
        if (deep > 0 && this.left <= 0) w.set(big.x, 0, big.z);
        thick = Math.max(thick, deep);
        if (!this.cut) g.sand = deep;
        if (gap < -DEEP) big.out = true;
      }
      if (gap < -DEEP - 180 || big.t > 16) big.t = -1;
      o.visible = big.t >= 0 && show > 0.01;
    }
    this.thick = damp(this.thick, thick, thick > this.thick ? 9 : 4.5, dt);
    const u = this.inner.material.uniforms;
    u.uK.value = this.thick * (this.cut && this.left <= 0 ? 0.72 : 1);
    u.uOn.value = (u.uOn.value + dt * (0.6 + k.speed * 0.012)) % 100;
    this.inner.visible = this.thick > 0.01;
    this.near = Math.max(this.near, this.thick);
    if (this.thick > 0.3) this.grit(dt, game, w);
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
  private grit(dt: number, game: GameManager, w: THREE.Vector3) {
    const p = game.skiff.pos,
      v = game.skiff.vel;
    for (let i = dt * 70 * this.thick; i > Math.random(); i--) {
      const a = rand(-26, 26),
        far = rand(20, 60),
        go = rand(30, 70);
      this.fx.puff(p.x - w.x * far + w.z * a, p.y + rand(-9, 15), p.z - w.z * far - w.x * a, v.x * 0.3 + w.x * go, rand(-3, 5), v.z * 0.3 + w.z * go, rand(0.4, 0.8), rand(0.8, 2.2), 0.95, 0.68, 0.4);
    }
  }
  /** What it kicks up along its foot. */
  private foam(dt: number, p: THREE.Vector3, gap: number) {
    if (gap > 300 || gap < 0) return;
    const f = this.big,
      y = this.bank.position.y;
    for (let i = dt * 80 * smooth(300, 80, gap); i > Math.random(); i--) {
      const a = rand(-90, 90),
        on = f.d + rand(-4, 22),
        u = (p.x - f.ox) * f.z - (p.z - f.oz) * f.x + a; // abreast of the ship
      this.fx.puff(f.ox + f.x * on + f.z * u, y + rand(0, 12), f.oz + f.z * on - f.x * u, f.x * rand(20, 50) + rand(-12, 12), rand(6, 24), f.z * rand(20, 50) + rand(-12, 12), rand(0.7, 1.4), rand(3, 7), 0.93, 0.66, 0.38);
    }
  }
}
