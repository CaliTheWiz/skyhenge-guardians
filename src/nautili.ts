/* SKYHENGE GUARDIANS / nautili.ts
   What lives over the frozen sea and keeps the void's crystals there: nautiluses of carved stone with a gold seam down the spiral and arms of ink. They swim in strokes, shell
   first, and turn to face a ship. Then one swells, glowing through its seams, and lobs a ball of ink in a high arc at where the ship is headed. It bursts there and hangs
   in the air for a while: a stain to fly round, or to roll through, which tears it up and throws the ball back.
   Some belong to a crystal and go with it. The others come down out of the ink in twos and threes, keep ahead of the ship for a time, and go up into it again. */
import * as THREE from 'three';
import { carveGeometry } from './bake';
import { TAU, clamp, damp, rand, smooth } from './config';
import { GL_AIRY, aired } from './icelook';
import { REGAL, patinaMaterial } from './patina';
import { TIME } from './textures';
import { REGALIA, carving, lump, voidMaterial } from './titan';
import { M, PropBatch } from './world';
import type { Air } from './icelook';
import type { PlayerSkiff } from './entities';
import type { SandMark } from './types';
import type { Prop } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const NAUTILUS = {
  size: 4.6,
  r2: 88,
  hp: { guard: 4, wild: 3 },
  /** Seconds it swells before it throws, and between one throw and the next of those that are about. */
  swell: 0.85,
  rest: [1.5, 2.5],
  near: 300,
  hurt: { ball: 9, stain: 5 },
  fall: 24, // m/s² on a ball of ink
  lasts: 4.6, // s that a stain hangs there
  wide: 11, // m from its middle to its edge
} as const;
/** Twos and threes that come down along the way: how far along, and how many. */
const PACKS: readonly (readonly [s: number, n: number])[] = [
  [690, 2],
  [1120, 2],
  [1790, 3],
  [2340, 3],
  [3200, 2],
  [3660, 3],
  [4440, 3],
  [4780, 3],
];
const WILD = 6,
  BALLS = 8,
  STAINS = 8,
  LOBES = 5;
/** A crystal as they see it. */
export interface Kept {
  readonly at: THREE.Vector3;
  readonly n: number;
  whole(): boolean;
}
/** What it has to ask of the place. */
export interface Waters {
  /** A place `s` along the course, `a` to the right and `y` over the sea, and how far along something is. */
  spot(s: number, a: number, y: number, to: THREE.Vector3): THREE.Vector3;
  along(z: number): number;
  /** How far on one may go before a gate that is shut. */
  until(s: number): number;
  /** Puts something out of the ice. */
  clear(p: THREE.Vector3, r: number): void;
}
type Mood = 'gone' | 'swim' | 'swell' | 'leave';
interface Nautilus {
  readonly mark: SandMark;
  readonly body: Prop;
  readonly arms: Prop;
  readonly eyes: Prop;
  /** Which crystal it keeps, or -1. */
  readonly of: number;
  readonly nth: number;
  readonly own: THREE.Vector3;
  readonly q: THREE.Quaternion;
  mood: Mood;
  t: number;
  /** Where in a stroke it is, and how long it has been about. */
  stroke: number;
  age: number;
  swollen: number;
}
interface Ball {
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  readonly body: Prop;
  t: number;
  /** Seconds it flies, and who threw it. */
  T: number;
  from: Nautilus | null;
  back: boolean;
}
interface Stain {
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  readonly lobes: { body: Prop; off: THREE.Vector3; r: number }[];
  t: number;
  torn: boolean;
}

/** A shell: a tube that winds in on itself, in ribs, with a seam of gold between them and horns down its back. Its mouth is at the bottom in front, toward +z. */
function shell() {
  const b = carving(311),
    tone = [REGALIA.lit, REGALIA.plate, REGALIA.stone, REGALIA.plate].map(c => new THREE.Color(c)),
    gold = new THREE.Color(0xffffff),
    SIDES = 12,
    RIB = 0.3,
    ring = (f: number, k: number) => {
      const r = 1.18 * Math.exp(-0.178 * f),
        y = -r * Math.cos(f),
        z = -r * Math.sin(f);
      return Array.from({ length: SIDES }, (_, i) => {
        const a = (i / SIDES) * TAU,
          out = Math.cos(a) * 0.74 * r * k, // along its own radius
          side = Math.sin(a) * 0.66 * r * k;
        return V(side, y - Math.cos(f) * out, z - Math.sin(f) * out);
      });
    },
    skin = (p: THREE.Vector3[], q: THREE.Vector3[], c: THREE.Color, g: number) => {
      for (let i = 0; i < SIDES; i++) {
        const j = (i + 1) % SIDES;
        b.tri(p[i], p[j], q[i], c, g);
        b.tri(p[j], q[j], q[i], c, g);
      }
    };
  for (let n = 0; n * RIB < TAU * 1.9; n++) {
    const f = n * RIB,
      seam = n % 2 ? 0.05 : 0.075;
    skin(ring(f, 0.93), ring(f + seam, 0.93), gold, 1);
    skin(ring(f + seam, 0.93), ring(f + seam + 0.05, 1.03), tone[n % 4], 0);
    skin(ring(f + seam + 0.05, 1.03), ring(f + RIB - 0.05, 1), tone[n % 4], 0);
    skin(ring(f + RIB - 0.05, 1), ring(f + RIB, 0.93), tone[n % 4], 0);
    if (n % 2 === 0 && n < 17) {
      // a horn on its back, laid toward the way it swims
      const r = 1.18 * Math.exp(-0.178 * (f + 0.15)),
        a = f + 0.15,
        h = 0.62 * r;
      b.add(new THREE.ConeGeometry(0.15 * r, h, 4), M(0, -Math.cos(a) * r * 1.9, -Math.sin(a) * r * 1.9, Math.PI - a + 0.45), 0xffffff, { gold: n % 4 ? 0.2 : 1, jitter: 0.1 });
    }
  }
  // the lip, and the hood over it
  skin(ring(-0.1, 1.1), ring(0, 1.1), gold, 1);
  skin(ring(0, 1.1), ring(0.04, 0.93), gold, 1);
  skin(ring(-0.1, 0.9), ring(-0.1, 1.1), gold, 1);
  return carveGeometry(b.build(), 0.05);
}
/** Its arms, all in one: `aOut` is how far along one a corner is. */
function tentacles() {
  const pos: number[] = [],
    nor: number[] = [],
    out: number[] = [],
    N = 9,
    RINGS = 9,
    SIDES = 5;
  for (let n = 0; n < N; n++) {
    const a = (n / N) * TAU + 0.3,
      long = 1.9 + 0.7 * ((n * 5) % 3) * 0.5,
      cx = Math.cos(a) * 0.42,
      cy = Math.sin(a) * 0.4,
      at = (i: number, j: number) => {
        const u = i / RINGS,
          r = 0.15 * (1 - u) ** 0.7 + 0.012,
          w = (j / SIDES) * TAU;
        return [V(cx * (1 + u * 1.5) + Math.cos(w) * r, cy * (1 + u * 1.5) + Math.sin(w) * r, u * long), V(Math.cos(w), Math.sin(w), 0.2).normalize(), u + n] as const;
      };
    for (let i = 0; i < RINGS; i++)
      for (let j = 0; j < SIDES; j++)
        for (const [di, dj] of [[0, 0], [0, 1], [1, 0], [0, 1], [1, 1], [1, 0]]) {
          const [p, m, u] = at(i + di, j + dj);
          pos.push(p.x, p.y - 1.18, p.z);
          nor.push(m.x, m.y, m.z);
          out.push(u);
        }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aOut', new THREE.Float32BufferAttribute(out, 1));
  return g;
}
const armMaterial = (air: Air) =>
  new THREE.ShaderMaterial({
    uniforms: air.u,
    vertexShader: /* glsl */ `
      attribute float aOut; attribute vec3 aSwim; uniform float uTime; varying vec3 vN, vO; varying float vU;
      void main(){ float n = floor(aOut + 1e-3), u = clamp(aOut - n, 0., 1.), t = uTime * 2.6 + n * 1.7 + aSwim.y; vec3 p = position; vec2 c = normalize(vec2(p.x, p.y + 1.18) + 1e-4);
        // wide open before a stroke, drawn together by it, and never quite still
        p.xy += c * u * u * (1.1 - 1.9 * aSwim.x) + vec2(sin(t - u * 4.), cos(t * .8 - u * 3.4)) * .30 * u; p.z *= .78 + .38 * aSwim.x - .35 * aSwim.z; p.xy += c * aSwim.z * u * .7;
        vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.); vO = w.xyz; vN = mat3(modelMatrix) * mat3(instanceMatrix) * normal; vU = u; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vN, vO; varying float vU; ${GL_AIRY}
      void main(){ vec3 N = normalize(vN), V = normalize(cameraPosition - vO); float F = 1. - abs(dot(N, V)); vec3 c = mix(vec3(.02, .010, .045), vec3(.10, .03, .16), vU) + vec3(.30, .14, .85) * F * F * F + vec3(1.5, .16, .8) * smoothstep(.75, 1., vU) * .7 + skyAt(reflect(-V, N), 3.) * .06; gl_FragColor = vec4(hazed(c, vO), 1.); }`,
  });
/** Ink in the air. `aInk` is how far it has gone, from 0 to 1, a number of its own, and how hot its edge is. */
export const inkMaterial = (air: Air) =>
  new THREE.ShaderMaterial({
    uniforms: air.u,
    vertexShader: /* glsl */ `
      attribute vec3 aInk; uniform float uTime; varying vec3 vN, vO, vP; varying vec3 vI;
      void main(){ vec3 p = position; float t = uTime * 2.2 + aInk.y * 20.; p *= 1. + .10 * sin(p.x * 4. + t) + .10 * sin(p.y * 5. - t * 1.3) + .08 * sin(p.z * 6. + t * .8); vec3 q0 = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz; float big = length(instanceMatrix[0].xyz); p *= smoothstep(.7 * big, 2.3 * big, distance(cameraPosition, q0)); vP = position + aInk.y * 3.; vI = aInk;
        vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.); vO = w.xyz; mat3 m = mat3(instanceMatrix); vN = mat3(modelMatrix) * m * (1. / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2])) * normalize(position + .25 * vec3(cos(p.x * 4. + t), cos(p.y * 5. - t * 1.3), cos(p.z * 6. + t * .8)))); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vN, vO, vP, vI; ${GL_AIRY} uniform sampler2D uPage; uniform float uTime;
      void main(){ vec3 N = normalize(vN), V = normalize(cameraPosition - vO), a = abs(normalize(vN)); float n = texture2D(uPage, vP.xy * .13 + uTime * .01).r * (a.z + .2) + texture2D(uPage, vP.zy * .13 - uTime * .008).r * a.x + texture2D(uPage, vP.xz * .13).r * a.y; n /= a.x + a.y + a.z + .2;
        float F = 1. - clamp(abs(dot(N, V)), 0., 1.), gone = vI.x * 1.25 - .12 + F * F * .30 * step(.001, vI.x) + 1.3 * smoothstep(17., 6., distance(cameraPosition, vO)), e = n - gone * .9; if (e < 0.) discard;
        float curl = abs(fract(n * 5. + uTime * .05) - .5) * 2.; vec3 c = vec3(.012, .005, .03) + vec3(.10, .03, .19) * curl * curl * curl * (1. - F) + vec3(.16, .05, .27) * F * F + vec3(.25, .12, .7) * F * F * F * F + (vec3(2.4, .24, 1.3) * smoothstep(.06, .0, e) * step(.001, vI.x) * .7 + vec3(3., .34, 1.7) * F * F * F * vI.z) + skyAt(reflect(-V, N), 2.) * .05; gl_FragColor = vec4(hazed(c, vO), 1.); }`,
  });

export class Nautili {
  readonly root = new THREE.Group();
  readonly list: Nautilus[] = [];
  readonly marks: SandMark[] = [];
  readonly balls: Ball[] = [];
  readonly stains: Stain[] = [];
  private turnT = 2;
  private pack = 0;
  onSwell: (at: THREE.Vector3) => void = () => {};
  onThrow: (at: THREE.Vector3) => void = () => {};
  /** A ball has burst into a stain, or a ship has torn one up. */
  onBurst: (at: THREE.Vector3) => void = () => {};
  onTorn: (at: THREE.Vector3) => void = () => {};
  onHurt: (way: THREE.Vector3, much: number) => void = () => {};
  /** Thrown back at it, and it is dead of that. */
  onFelled: (m: SandMark) => void = () => {};
  /** Its crystal has broken, and it goes with it. */
  onGone: (m: SandMark) => void = () => {};

  constructor(
    air: Air,
    private readonly kept: readonly Kept[],
    private readonly sea: Waters,
  ) {
    const guards = kept.flatMap((k, i) => Array.from({ length: k.n }, (_, nth) => ({ of: i, nth }))),
      all = [...guards, ...Array.from({ length: WILD }, (_, nth) => ({ of: -1, nth }))],
      n = all.length,
      bodies = new PropBatch(this.root, shell(), patinaMaterial('obsidian', { envMapIntensity: 2.6 }, REGAL, aired(air), 'prop-iced'), n, { still: true }),
      flesh = new PropBatch(this.root, lump(0.62, 0.62, 1.1), voidMaterial(), n),
      arms = new PropBatch(this.root, tentacles(), armMaterial(air), n, { data: { aSwim: 3 }, still: false, own: true }),
      eyes = new PropBatch(
        this.root,
        (() => {
          const g = new THREE.SphereGeometry(0.17, 10, 8),
            m = new THREE.BufferGeometry(),
            p: number[] = [],
            s = g.toNonIndexed().attributes.position;
          for (const k of [-1, 1]) for (let i = 0; i < s.count; i++) p.push(s.getX(i) * 0.7 + k * 0.6, s.getY(i) * 1.25 - 0.95, s.getZ(i) + 0.34);
          m.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
          return m;
        })(),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.6, 1.9) }),
        n,
      );
    for (const { of, nth } of all) {
      const body = bodies.add(),
        mark: SandMark = { kind: 'sand', role: 'guard', pos: V(), vel: V(), r2: NAUTILUS.r2, alive: false, sh: 0, hp: 0, hit: 0 },
        q: Nautilus = { mark, body, arms: arms.add(body), eyes: eyes.add(body), of, nth, own: V(), q: new THREE.Quaternion(), mood: 'gone', t: 0, stroke: Math.random(), age: 0, swollen: 0 };
      flesh.add(body).position.set(0, -1.18, 0.1);
      body.visible = false;
      this.list.push(q);
      this.marks.push(mark);
    }
    const blobs = new PropBatch(this.root, new THREE.IcosahedronGeometry(1, 3), inkMaterial(air), BALLS + STAINS * LOBES, { data: { aInk: 3 }, still: false, own: true });
    for (let i = 0; i < BALLS; i++) this.balls.push({ p: V(), v: V(), body: blobs.add(), t: -1, T: 1, from: null, back: false });
    for (let i = 0; i < STAINS; i++) this.stains.push({ p: V(), v: V(), lobes: Array.from({ length: LOBES }, () => ({ body: blobs.add(), off: V(), r: 1 })), t: -1, torn: false });
  }
  /** Everybody at their crystal. What is behind `from` has been and gone. */
  begin(from = 0) {
    for (const q of this.list) {
      this.hide(q);
      q.mark.hp = q.of >= 0 && this.kept[q.of].whole() ? NAUTILUS.hp.guard : 0;
      q.mark.hit = 0;
    }
    for (const b of this.balls) this.end(b);
    for (const s of this.stains) this.fade(s);
    this.turnT = 2;
    this.pack = PACKS.filter(p => p[0] < from).length;
  }
  private hide(q: Nautilus) {
    q.mood = 'gone';
    q.mark.alive = q.body.visible = false;
  }
  private end(b: Ball) {
    b.t = -1;
    b.body.visible = false;
  }
  private fade(s: Stain) {
    s.t = -1;
    for (const l of s.lobes) l.body.visible = false;
  }
  private come(q: Nautilus, at: THREE.Vector3) {
    q.mood = 'swim';
    q.t = q.age = q.swollen = 0;
    q.mark.pos.copy(at);
    q.mark.vel.set(0, 0, 0);
    q.own.set(0, 0, 0);
    q.mark.alive = true;
  }
  update(dt: number, s: PlayerSkiff, playing: boolean) {
    if (!dt) return;
    const { sea } = this,
      here = sea.along(s.pos.z);
    // the next of those that belong to nobody
    const next = PACKS[this.pack];
    if (playing && next && here > next[0] - 60) {
      this.pack++;
      const free = this.list.filter(q => q.of < 0 && q.mood === 'gone').slice(0, next[1]);
      free.forEach((q, i) => {
        q.mark.hp = NAUTILUS.hp.wild;
        this.come(q, sea.spot(Math.min(here + 260, sea.until(here) - 60), (i - (free.length - 1) / 2) * 46, 138, _a));
      });
    }
    for (const q of this.list) this.swim(q, dt, s, here);
    for (const b of this.balls) if (b.t >= 0) this.fly(b, dt, s);
    for (const c of this.stains) if (c.t >= 0) this.hang(c, dt, s);
    if (!playing || s.dead) return;
    const busy = this.list.some(q => q.mood === 'swell');
    if (busy || (this.turnT -= dt) > 0) return;
    // only those in front throw: what comes from behind nobody can dodge
    const can = this.list.filter(q => q.mood === 'swim' && q.age > 1.2 && q.mark.alive && sea.along(q.mark.pos.z) > here + 35 && q.mark.pos.distanceTo(s.pos) < NAUTILUS.near);
    if (!can.length) return;
    const q = can[(Math.random() * can.length) | 0];
    q.mood = 'swell';
    q.t = 0;
    this.onSwell(q.mark.pos);
    this.turnT = rand(NAUTILUS.rest[0], NAUTILUS.rest[1]) + (can.length < 2 ? 0.5 : 0);
  }
  private swim(q: Nautilus, dt: number, s: PlayerSkiff, here: number) {
    const m = q.mark,
      p = m.pos,
      guard = q.of >= 0,
      post = guard ? this.kept[q.of] : null;
    if (m.hp <= 0) return;
    if (post) {
      if (!post.whole()) {
        const shown = m.alive;
        m.hp = 0;
        this.hide(q);
        if (shown) this.onGone(m);
        return;
      }
      if (post.at.distanceTo(s.pos) > 1300) return this.hide(q);
      if (q.mood === 'gone') this.come(q, _a.copy(post.at).add(_b.set(rand(-20, 20), 10, 20)));
    } else if (q.mood === 'gone') return;
    q.t += dt;
    q.age += dt;
    m.hit = Math.max(0, m.hit - dt);
    const T = TIME.value,
      w = T * 0.55 + q.nth * 2.3 + q.of;
    // where it means to be, and what it is carried along with
    if (post) {
      const n = (q.nth / post.n) * TAU + T * 0.42;
      _a.copy(post.at).add(_b.set(Math.cos(n) * 21, Math.sin(n) * 13 + 2, 17 + 7 * Math.sin(w)));
      _b.set(0, 0, 0);
    } else {
      const side = (q.nth % 3) - 1,
        on = Math.min(here + 96 + 20 * (q.nth % 2) + 14 * Math.sin(w * 0.7), this.sea.until(here) - 34);
      if (q.mood !== 'leave' && (q.age > 17 || (q.age > 2 && this.sea.along(p.z) < here - 20))) q.mood = 'leave';
      this.sea.spot(on, 0, 0, _a);
      _a.x += side * 30 + Math.sin(w) * 12;
      _a.y += clamp(s.pos.y - _a.y + Math.sin(w * 1.3 + q.nth) * 13 + 5, 17, 96);
      if (q.mood === 'leave') _a.y += 190;
      _b.copy(s.vel).multiplyScalar(0.9 * smooth(0, 1.2, q.age));
      if (p.y > this.sea.spot(here, 0, 150, _c).y && q.mood === 'leave') {
        m.hp = 0;
        return this.hide(q);
      }
    }
    // in strokes: a push, and then it glides
    const was = q.stroke;
    q.stroke = (q.stroke + dt * (post ? 0.85 : 1.15)) % 1;
    _c.subVectors(_a, p);
    const far = _c.length();
    if (q.stroke < was) q.own.addScaledVector(_c.normalize(), Math.min(far * 1.5, post ? 34 : 95));
    q.own.multiplyScalar(Math.exp(-1.25 * dt)).addScaledVector(_c.subVectors(_a, p), 0.5 * dt);
    _d.copy(p);
    p.addScaledVector(q.own, dt).addScaledVector(_b, dt);
    this.sea.clear(p, 9);
    m.vel.subVectors(p, _d).divideScalar(dt);
    // it faces the ship, and swims on with its back first
    _c.subVectors(s.pos, p);
    const look = post && far > 90 ? _c.copy(q.own).negate() : _c;
    _m.lookAt(look, O, UP);
    _q.setFromRotationMatrix(_m).multiply(_r.setFromEuler(_e.set(Math.sin(w * 2.1) * 0.12 - 0.5 * smooth(0, 0.5, q.swollen), Math.sin(w * 1.7) * 0.14, clamp(-q.own.x * 0.012, -0.5, 0.5))));
    q.q.slerp(_q, 1 - Math.exp(-5 * dt));
    q.swollen = damp(q.swollen, q.mood === 'swell' ? 1 : 0, q.mood === 'swell' ? 5 : 16, dt);
    const b = q.body,
      squeeze = smooth(0, 0.14, q.stroke) * smooth(0.75, 0.2, q.stroke),
      k = NAUTILUS.size * (1 + 0.2 * q.swollen + m.hit * 0.8) * smooth(0, 0.5, q.age);
    b.visible = true;
    b.position.copy(p);
    b.quaternion.copy(q.q);
    b.scale.set(k * (1 - 0.05 * squeeze + 0.12 * q.swollen), k * (1 - 0.05 * squeeze), k * (1 + 0.07 * squeeze));
    const a = q.arms.data.aSwim;
    a[0] = squeeze;
    a[1] = q.nth * 3.1 + q.of;
    a[2] = q.swollen;
    if (q.mood !== 'swell' || q.t < NAUTILUS.swell) return;
    q.mood = 'swim';
    q.t = 0;
    this.lob(q, s);
  }
  private lob(q: Nautilus, s: PlayerSkiff) {
    const b = this.balls.find(k => k.t < 0);
    if (!b) return;
    _a.set(0, -1.18, 1.6).applyQuaternion(q.q).multiplyScalar(NAUTILUS.size).add(q.mark.pos);
    b.p.copy(_a);
    // the two of them close in on each other, so it is thrown to where they will meet
    const close = Math.max(60, 75 + _b.subVectors(q.mark.pos, s.pos).normalize().dot(s.vel));
    b.T = clamp(q.mark.pos.distanceTo(s.pos) / close, 0.75, 1.7);
    _b.copy(s.pos).addScaledVector(s.vel, b.T);
    b.v.subVectors(_b, b.p).divideScalar(b.T);
    b.v.y += (NAUTILUS.fall * b.T) / 2;
    b.t = 0;
    b.from = q;
    b.back = false;
    b.body.visible = true;
    // the throw sends it backward
    q.own.addScaledVector(_c.copy(b.v).normalize(), -30);
    this.onThrow(b.p);
  }
  private fly(b: Ball, dt: number, s: PlayerSkiff) {
    b.t += dt;
    const was = _d.copy(b.p);
    if (b.back && b.from) {
      if (!b.from.mark.alive) return this.end(b);
      b.p.add(_a.subVectors(b.from.mark.pos, b.p).clampLength(0, 210 * dt));
      if (b.p.distanceTo(b.from.mark.pos) < 9) {
        this.onBurst(b.p);
        if (this.hurt(b.from.mark, 4)) this.onFelled(b.from.mark);
        return this.end(b);
      }
    } else {
      b.v.y -= NAUTILUS.fall * dt;
      b.p.addScaledVector(b.v, dt);
    }
    const r = 2.5 * smooth(0, 0.12, b.t) * (1 + 0.14 * Math.sin(b.t * 17)),
      o = b.body;
    o.position.copy(b.p);
    _e.set(b.t * 2, b.t * 3, 0);
    o.quaternion.setFromEuler(_e);
    o.scale.set(r, r * (1 + 0.16 * Math.sin(b.t * 13)), r);
    o.data.aInk[0] = 0;
    o.data.aInk[1] = (b.T * 7.7) % 1;
    o.data.aInk[2] = 0.9;
    if (b.back) return;
    // how near it came between one moment and the next, both of them moving
    _a.subVectors(b.p, was).addScaledVector(s.vel, -dt);
    _b.subVectors(s.pos, was).addScaledVector(s.vel, -dt);
    const k = clamp(_b.dot(_a) / (_a.lengthSq() || 1), 0, 1),
      d = _b.addScaledVector(_a, -k).length();
    if (d < 8 && s.parryT > 0) {
      b.back = true;
      b.t = 0;
      return this.onTorn(b.p);
    }
    if (d < 5.2 && !s.dead) {
      this.onHurt(_a.copy(b.v).normalize(), NAUTILUS.hurt.ball);
      this.stain(b.p, s);
      return this.end(b);
    }
    _a.copy(b.p);
    this.sea.clear(_a, 1.5);
    if (b.t > b.T * 1.02 || _a.distanceToSquared(b.p) > 0.01) {
      this.stain(b.p, s);
      this.end(b);
    }
  }
  private stain(p: THREE.Vector3, s: PlayerSkiff) {
    const c = this.stains.find(k => k.t < 0) ?? this.stains.reduce((a, k) => (k.t > a.t ? k : a));
    c.t = 0;
    c.torn = false;
    c.p.copy(p);
    c.v.copy(s.vel).multiplyScalar(0.1);
    c.lobes.forEach((l, i) => {
      const a = (i / (LOBES - 1)) * TAU;
      if (i) l.off.set(Math.cos(a) * 6.4, Math.sin(a) * 5.2, rand(-3.5, 3.5));
      else l.off.set(0, 0, 0);
      l.r = i ? rand(4, 5.6) : 6.6;
      l.body.data.aInk[1] = Math.random();
      l.body.quaternion.setFromEuler(_e.set(rand(TAU), rand(TAU), 0));
      l.body.visible = true;
    });
    this.onBurst(p);
  }
  private hang(c: Stain, dt: number, s: PlayerSkiff) {
    c.t += dt * (c.torn ? 5 : 1);
    c.v.multiplyScalar(Math.exp(-2 * dt));
    c.p.addScaledVector(c.v, dt);
    const u = c.t / NAUTILUS.lasts;
    if (u >= 1) return this.fade(c);
    const open = 1 - (1 - clamp(c.t / 0.45, 0, 1)) ** 3,
      wide = (c.torn ? 1 + u * 0.9 : 1) * (1 + u * 0.16);
    for (const l of c.lobes) {
      l.body.position.copy(c.p).addScaledVector(l.off, open * wide);
      l.body.scale.setScalar(l.r * (0.35 + 0.65 * open) * (1 + u * 0.1));
      l.body.data.aInk[0] = 0.0011 + smooth(0.45, 1, u) * 0.95;
      l.body.data.aInk[2] = Math.exp(-c.t * 5);
    }
    if (c.torn || u > 0.72 || s.dead || c.p.distanceTo(s.pos) > NAUTILUS.wide * 0.85 + 1.5 || c.t < 0.1) return;
    c.torn = true;
    c.v.copy(s.vel).multiplyScalar(0.35);
    c.t = Math.max(c.t, NAUTILUS.lasts * 0.35);
    if (s.parryT > 0) return this.onTorn(c.p);
    s.vel.multiplyScalar(0.72);
    this.onHurt(_a.subVectors(s.pos, c.p).normalize(), NAUTILUS.hurt.stain);
  }
  /** True if that was the end of it. */
  hurt(m: SandMark, dmg: number) {
    const q = this.list.find(k => k.mark === m);
    if (!q || !m.alive) return false;
    m.hp -= dmg;
    m.hit = 0.14;
    if (m.hp > 0) return false;
    this.hide(q);
    return true;
  }
  /** A bomb clears the air. */
  blown(at: THREE.Vector3, R: number) {
    for (const c of this.stains) if (c.t >= 0 && c.p.distanceTo(at) < R + NAUTILUS.wide) c.torn = true;
    for (const b of this.balls)
      if (b.t >= 0 && b.p.distanceTo(at) < R) {
        this.onTorn(b.p);
        this.end(b);
      }
  }
}
const _a = V(),
  _b = V(),
  _c = V(),
  _d = V(),
  O = V(),
  UP = V(0, 1, 0),
  _q = new THREE.Quaternion(),
  _r = new THREE.Quaternion(),
  _m = new THREE.Matrix4(),
  _e = new THREE.Euler();
