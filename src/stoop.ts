/* SKYHENGE GUARDIANS / stoop.ts
   The Arrow's Dive as it is upgraded: two ways to go, each with three levels, and each level is the one before it and more. How near the ship is to
   the sound barrier, and the boom every Arrow has, are in ways.ts.
     ram     1  a cone of red-hot air stands over the nose, in a ruff of burning feathers: the ship goes through enemies and is filled up again by each
             2  past the barrier its rim throws off a ring of gold teeth, again and again
             3  and its fire runs back into two curved wings, which cut what they touch: fly past somebody, or bank and sweep them
     slip    1  Mach 1: the boom goes off the moment the Dive begins. It breaks every shot near by and throws small enemies back
             2  Mach 3: hold on and there is a second one, wider, and the ship goes a third faster
             3  Mach 5: and a third, wider again. The ship goes faster still, and nothing can hit it for as long as that lasts
   What it is all made of is featherwork.ts and kindling.ts. */
import * as THREE from 'three';
import { TAU, clamp, damp, hash2, lerp, rand, smooth } from './config';
import { HOOP, JET, PETALS, PLUME, PUNCH, SHEATH, SHOCK, VAPOUR, WALL } from './featherwork';
import { EMBER, GOLD } from './kindling';
import type { Kindling } from './kindling';
import type { GameManager } from './main';
import type { Target } from './types';

export interface Plunge {
  readonly way: 'ram' | 'slip';
  readonly level: 1 | 2 | 3;
}

export const STOOP = {
  boss: 0.6, // share of any of this that a boss takes
  // the wings
  span: [2, 25], // metres to either side of the ship that they reach
  deep: [-20, 8], // and from ahead of it to behind it
  thick: 8,
  rise: 0.25, // how much higher they are for each metre out
  hit: 6,
  gap: 0.45, // seconds until they cut the same enemy again
  open: 0.3, // seconds they take to open
  // the gears of the other way: one boom each
  gears: [0.12, 0.75, 1.6], // seconds from the start of the Dive to the first, and from there to the others
  rest: 1.6, // seconds from a first boom to the next first one, or tapping the boost would be a shield
  far: [20, 32, 48], // metres that each boom reaches
  haste: [1, 1.32, 1.7], // times the speed of a plain Dive
  flee: 1.6, // seconds that small enemies are thrown back for
  // the rings of cloud that it flies through
  apart: [0, 62, 44], // metres from one to the next, in each gear
  ahead: 105, // metres ahead that they gather
  cloud: 1.5, // seconds that one stands
} as const;

const V = () => new THREE.Vector3();
const _a = V(),
  _b = V(),
  _c = V(),
  _d = V(),
  _u = V(),
  _w = V(),
  _s = V(),
  _p = V(),
  _q = new THREE.Quaternion(),
  _turn = new THREE.Quaternion(),
  _m = new THREE.Matrix4(),
  Z = new THREE.Vector3(0, 0, 1);

/** A ring of teeth on its way out. */
interface Crown {
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  readonly d: THREE.Vector3;
  readonly u: THREE.Vector3;
  readonly w: THREE.Vector3;
  readonly far: number;
  readonly own: number;
  age: number;
}
const CROWN = 0.8;
/** A ring of cloud pressed out of the air: one that stands in the way, or the front of a boom, which goes along ahead of the ship. */
interface Cloud {
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  readonly d: THREE.Vector3;
  readonly far: number;
  readonly life: number;
  readonly own: number;
  readonly boom: boolean;
  age: number;
}
interface Lash {
  readonly c: Target;
  readonly side: number;
  age: number;
}

export class Stoop {
  /** What the Dive is. Null is the plain one. */
  arm: Plunge | null = null;
  /** How far through the barrier the ship is, 0 to 1, whether it is through, and whether it is diving at all. */
  private mach = 0;
  private over = false;
  private on = false;
  /** How far the wings are open. */
  private wing = 0;
  /** Which gear it is in, 0 to 3, and the same as it shows, a moment behind. */
  gear = 0;
  private shown = 0;
  private restT = 0;
  private layT = 0;
  private collar = 0;
  private t = 0;
  private flare = 0;
  /** The hull as the wings and the cone follow it: a little behind, so that a turn sweeps them. */
  private readonly hang = new THREE.Quaternion();
  private readonly crowns: Crown[] = [];
  private readonly clouds: Cloud[] = [];
  private readonly cuts = new Map<Target, number>();
  private readonly lashes: Lash[] = [];

  constructor(
    private readonly game: GameManager,
    private readonly kin: Kindling,
  ) {}
  /** Makes what a Dive of this kind is drawn with, the first time a ship has it. */
  fit(arm: Plunge | null) {
    this.arm = arm;
    this.clear();
    if (!arm) return;
    this.kin.light();
    if (arm.way === 'ram') for (const s of ['pinion', 'flame', ...(arm.level > 1 ? (['tooth'] as const) : [])] as const) this.kin.mesh(s);
    if (arm.way === 'ram' && arm.level > 2) this.kin.wings();
    this.kin.mesh('quill');
  }
  /** Whether the ship being flown dives this way, and at least this far along it. The tutorial is flown plain. */
  has(way: Plunge['way'], level = 1) {
    const g = this.game;
    return !!this.arm && this.arm.way === way && this.arm.level >= level && !g.below && g.skiff.st.drive === 'afterburner';
  }
  clear() {
    this.crowns.length = this.clouds.length = this.lashes.length = 0;
    this.cuts.clear();
    this.wing = this.mach = this.flare = this.gear = this.shown = this.collar = this.restT = 0;
    this.on = this.over = false;
  }
  /** A place given as seen from the hull: `x` to its right, `y` up and `z` behind it. */
  private at(x: number, y: number, z: number, out: THREE.Vector3) {
    return out.set(x, y, z).applyQuaternion(this.hang).add(this.game.skiff.view);
  }
  /** Turns a feather that hangs from its root so that it points along `d`, with its face to `face`. */
  private lay(d: THREE.Vector3, face: THREE.Vector3, out: THREE.Quaternion) {
    _w.copy(d).multiplyScalar(-1).normalize();
    _u.crossVectors(face, _w);
    if (_u.lengthSq() < 1e-5) _u.set(1, 0, 0);
    _u.normalize();
    return out.setFromRotationMatrix(_m.makeBasis(_u, _s.crossVectors(_w, _u), _w));
  }
  private hurt(c: Target, d: THREE.Vector3, dmg: number) {
    const g = this.game,
      { x, y, z } = c.pos;
    g.shotDir.copy(d);
    g.smite(c, x, y, z, -d.x, -d.z, dmg * (c.kind === 'part' || c.kind === 'core' || c.kind === 'sand' ? STOOP.boss : 1));
  }

  /* ---------- what ways.ts tells it ---------- */
  /** Once a frame: whether the ship is diving, how near the barrier it is, and whether it is through. */
  drive(dt: number, on: boolean, mach: number, over: boolean) {
    const g = this.game,
      s = g.skiff;
    if (!this.arm) return;
    this.t += dt;
    if (over && !this.over) {
      this.flare = 1;
      if (this.has('ram', 3)) g.audio.wingsOut();
    }
    if (on && !this.on && this.has('ram')) g.audio.heating();
    this.on = on;
    this.mach = mach;
    this.over = over;
    this.hang.slerp(s.root.quaternion, on ? 1 - Math.exp(-9 * dt) : 1);
    this.flare = Math.max(0, this.flare - dt * 2.6);
    const open = over && on && this.has('ram', 3);
    this.wing = clamp(this.wing + (open ? dt / STOOP.open : -dt / 0.35), 0, 1);
    this.restT -= dt;
    if (!on) this.gear = 0;
    this.shown = damp(this.shown, this.gear, this.gear > this.shown ? 9 : 5, dt);
    this.collar = damp(this.collar, this.gear ? 0.32 : 0, this.collar > 0.4 ? 3.2 : 7, dt);
    for (const [c, t] of this.cuts)
      if (t > dt) this.cuts.set(c, t - dt);
      else this.cuts.delete(c);
    if (on && this.has('ram')) this.heat(dt);
    if (on && this.gear) this.rush(dt);
  }
  /** Sparks and tongues of fire off the rim of the cone, and off the wings. */
  private heat(dt: number) {
    const g = this.game,
      { vel: v } = g.skiff,
      k = this.mach,
      many = (n: number) => Math.floor(n * dt + Math.random());
    for (let i = many(14 + 46 * k); i > 0; i--) {
      const a = rand(TAU),
        R = this.girth;
      this.at(Math.cos(a) * R, Math.sin(a) * R, rand(-1.5, 1), _p);
      _a.set(Math.cos(a), Math.sin(a), 0).applyQuaternion(this.hang).multiplyScalar(rand(4, 14));
      const c = i % 3 ? EMBER : GOLD;
      g.fx.spark(_p.x, _p.y, _p.z, v.x * 0.55 + _a.x, v.y * 0.55 + _a.y, v.z * 0.55 + _a.z, rand(0.15, 0.4), rand(0.05, 0.13), c[0], c[1], c[2], 4, 1);
    }
    if (this.wing < 0.3) return;
    for (let i = many(60); i > 0; i--) {
      const side = Math.random() < 0.5 ? 1 : -1;
      this.root(side, rand(0.25, 1), _p);
      this.way_(side, rand(0.3, 1), _a);
      const far = rand(3, 9) * this.wing;
      _p.addScaledVector(_a, far);
      this.kin.blaze.add(_p.x, _p.y, _p.z, v.x * 0.8 + _a.x * 12, v.y * 0.8 + _a.y * 12, v.z * 0.8 + _a.z * 12, rand(0.22, 0.42), 0.5, rand(1, 2.1), 1.05);
      if (i % 2) g.fx.spark(_p.x, _p.y, _p.z, v.x * 0.6 + _a.x * 16, v.y * 0.6 + _a.y * 16, v.z * 0.6 + _a.z * 16, rand(0.3, 0.6), rand(0.08, 0.16), EMBER[0], EMBER[1], EMBER[2], 8, 1);
    }
  }
  /** How wide the cone is at its rim. */
  private get girth() {
    return 1.6 + 1.7 * this.mach + 0.9 * this.flare;
  }
  /** Going through somebody: the cone bursts open on them, and what is left of them is thrown out to all sides of the way through. */
  broke(at: THREE.Vector3) {
    const g = this.game,
      d = _d.copy(g.skiff.vel).normalize(),
      { vel } = g.skiff,
      go = _w.copy(vel).multiplyScalar(0.45).clone();
    this.flare = 0.4; // what is beaten blows up right there, and that is light enough
    this.kin.open(PUNCH, _p.copy(at).addScaledVector(d, 10), d, 9, 0.34, 0.1, vel);
    const u = _u.set(d.z, 0, -d.x).normalize().clone(),
      w = new THREE.Vector3().crossVectors(d, u);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      _c.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a));
      if (i % 2) this.kin.burn(at, _c, 1, 44, 1.4, 0.3, go);
    }
    this.kin.grit(at, d, 26, 80, 0.8);
    this.kin.chips(at, d, 8, 60);
    this.kin.shed(at, 6, 26);
    g.audio.burstThrough();
  }
  /** The boom goes off, and the rim of the cone goes out with it as a hoop of flame. From the second level on it has teeth. */
  crown(far: number) {
    const s = this.game.skiff,
      d = s.vel.clone().normalize(),
      u = V().set(d.z, 0, -d.x).normalize();
    this.flare = 1;
    this.crowns.push({ p: s.pos.clone().addScaledVector(d, 9), v: s.vel.clone().multiplyScalar(1.16), d, u, w: V().crossVectors(d, u), far, own: rand(), age: 0 });
    if (this.has('ram', 2)) this.game.audio.ringOff();
  }
  /** How many seconds this Dive takes to the barrier, if not as long as a plain one. */
  get quick() {
    return this.has('slip') && this.restT <= 0 ? STOOP.gears[0] : null;
  }
  /** Whether a Dive is due its next boom, `held` seconds after its first. */
  due(held: number) {
    const n = this.gear;
    return n > 0 && n < 3 && this.has('slip', n + 1) && held >= STOOP.gears[n];
  }
  /** The next gear, with its boom. The first is the one that every Arrow has. Returns how far it reaches. */
  shift() {
    const g = this.game,
      s = g.skiff,
      n = this.gear++,
      far = STOOP.far[n],
      d = s.vel.clone().normalize();
    if (!n) this.restT = STOOP.rest;
    this.collar = 1 + n * 0.25;
    this.layT = 0;
    // two fronts, one close behind the other, as a boom is heard
    for (const lag of [0, 1]) this.clouds.push({ p: s.pos.clone().addScaledVector(d, 13 - lag * 5), v: s.vel.clone().multiplyScalar(1.1 + n * 0.1), d, far: far * (1 - lag * 0.38), life: 0.62 + n * 0.12, own: rand(), boom: true, age: 0 });
    g.wave(_p.copy(s.pos).addScaledVector(d, 14), 0.8 + n * 0.5);
    g.rig.shake(0.16 + n * 0.14);
    g.rig.punch(5 + n * 4);
    g.audio.gearUp(n);
    return far;
  }
  /** Somebody small was near the boom, off along `d`. */
  thrown(c: Target, d: THREE.Vector3) {
    if (c.kind !== 'drone' && c.kind !== 'flanker' && c.kind !== 'turret' && c.kind !== 'brute') return;
    c.fright(STOOP.flee, d);
  }
  /** The air it goes through: rings of cloud gather ahead, and drops stream off the hull. */
  private rush(dt: number) {
    const g = this.game,
      { pos: p, vel: v, speed } = g.skiff,
      gap = STOOP.apart[this.gear - 1],
      d = _d.copy(v).normalize();
    if (gap && (this.layT -= dt * speed) <= 0) {
      this.layT = gap;
      this.clouds.push({ p: p.clone().addScaledVector(d, STOOP.ahead), v: V(), d: d.clone(), far: 8.5 + this.gear, life: STOOP.cloud, own: rand(), boom: false, age: 0 });
    }
    for (let i = Math.floor(this.gear * 22 * dt + Math.random()); i > 0; i--) {
      const a = rand(TAU),
        r = rand(2.2, 4.2);
      this.at(Math.cos(a) * r, Math.sin(a) * r, rand(-3, 1), _p);
      g.fx.spark(_p.x, _p.y, _p.z, v.x * 0.35, v.y * 0.35, v.z * 0.35, rand(0.16, 0.3), rand(0.04, 0.09), 2.1, 2, 2.3, 0, 0);
    }
  }

  /* ---------- every step ---------- */
  /** In the game's own fixed steps. */
  step() {
    if (!this.arm) return;
    if (this.wing > 0.6 && this.over) this.sweep();
    const s = this.game.skiff;
    s.haste = this.gear && !this.game.world.dunes?.gorge.racing ? STOOP.haste[this.gear - 1] : 1; // in the race it would jump the queue
    if (this.gear > 2) s.safe = Math.max(s.safe, 0.1);
  }
  /** Cuts what is in the wings. */
  private sweep() {
    const g = this.game,
      s = g.skiff,
      [near, far] = STOOP.span,
      [front, back] = STOOP.deep;
    _turn.copy(this.hang).invert();
    let part: Target | null = null;
    for (const c of [...g.targets]) {
      if (!c.alive || this.cuts.has(c) || c.kind === 'gong') continue;
      const r = Math.sqrt(g.reachOf(c)),
        p = _a.copy(c.pos).sub(s.pos).applyQuaternion(_turn),
        x = Math.abs(p.x);
      if (x < near - r || x > far + r || p.z < front - r || p.z > back + r || Math.abs(p.y - x * STOOP.rise) > STOOP.thick + r) continue;
      if (c.kind === 'part') {
        if (part) continue; // one shackle at a time
        part = c;
      }
      const side = Math.sign(p.x) || 1,
        at = c.pos.clone();
      this.cuts.set(c, STOOP.gap);
      this.lashes.push({ c, side, age: 0 });
      _d.set(side * 0.7, 0.15, -0.7).applyQuaternion(this.hang).normalize();
      this.kin.open(PETALS, at, null, 5.5, 0.4, 0);
      this.kin.burn(at, _d, 7, 40, 2.4, 0.45);
      this.kin.grit(at, _d, 14, 60, 0.6);
      this.kin.shed(at, 4, 22);
      this.hurt(c, _b.copy(_d), STOOP.hit);
      g.audio.seared(at.x, at.z);
      g.rig.shake(0.1);
    }
    for (const o of g.drones.orbs.items) {
      if (o.life <= 0 || o.back || o.held !== null) continue;
      const p = _a.copy(o.p).sub(s.pos).applyQuaternion(_turn),
        x = Math.abs(p.x);
      if (x > near && x < far && p.z > front && p.z < back && Math.abs(p.y - x * STOOP.rise) < STOOP.thick) g.drones.fizz(o);
    }
  }
  update(dt: number) {
    if (!this.arm) return;
    for (let i = this.crowns.length - 1; i >= 0; i--) {
      const q = this.crowns[i];
      q.p.addScaledVector(q.v, dt);
      if ((q.age += dt) > CROWN) this.crowns.splice(i, 1);
    }
    for (let i = this.lashes.length - 1; i >= 0; i--) if ((this.lashes[i].age += dt) > 0.24) this.lashes.splice(i, 1);
    for (let i = this.clouds.length - 1; i >= 0; i--) {
      const q = this.clouds[i];
      q.p.addScaledVector(q.v, dt);
      if ((q.age += dt) > q.life) this.clouds.splice(i, 1);
    }
  }

  /* ---------- what it looks like ---------- */
  /** Lays out everything for the picture. */
  draw() {
    if (!this.arm) return;
    if (this.has('ram')) this.cone();
    for (const q of this.crowns) this.teeth(q);
    if (this.arm.way === 'ram' && this.arm.level > 2) this.wings();
    if (this.arm.way === 'slip') this.barrier();
  }
  /** The cone, and the ruff of feathers that stands in its rim. */
  private cone() {
    const k = this.on ? smooth(0.02, 0.35, this.mach) : smooth(0.3, 1, this.mach);
    if (k <= 0.01) return;
    const heat = this.mach,
      R = this.girth,
      kin = this.kin;
    _a.set(0, 0, -1).applyQuaternion(this.hang);
    kin.bells.add(_m.compose(this.at(0, 0.1, -5.4 - 1.6 * heat, _p), _q.setFromUnitVectors(Z, _a), _s.set(R * 1.12, R * 1.12, 5.6 + 1.6 * heat)), SHEATH, heat, 0.31, k);
    // none stands over the nose, where it would hide what the ship is aimed at
    const N = 12,
      long = (0.24 + 0.36 * heat + 0.12 * this.flare) * k;
    for (let i = 0; i < N; i++) {
      const a = Math.PI * (0.5 + 0.3) + (i / (N - 1)) * Math.PI * 1.4 + Math.sin(this.t * 9 + i * 2.4) * 0.03,
        c = Math.cos(a),
        s = Math.sin(a),
        out = lerp(0.2, 0.46, heat) + 0.08 * Math.sin(this.t * 13 + i * 1.7) + 0.4 * this.flare;
      this.at(c * R * 0.72, s * R * 0.72 + 0.1, -2.6 - heat, _p);
      _d.set(c * out, s * out, 1).normalize().applyQuaternion(this.hang);
      _c.set(c, s, -out).applyQuaternion(this.hang);
      kin.put(i % 2 ? 'pinion' : 'flame', _p, this.lay(_d, _c, _q), long * (i % 2 ? 0.86 : 0.8), 0.25 + 0.4 * heat, 0, i * 0.17);
    }
  }
  /** A ring of teeth: closed as it leaves the rim, and then they fly apart with a hoop of flame between them. */
  private teeth(q: Crown) {
    const k = q.age / CROWN,
      R = lerp(3.8, q.far, 1 - (1 - k) ** 2.2),
      size = 1.1 + 3 * smooth(0, 0.5, k),
      S = this.kin.streams,
      left = (1 - k) ** 0.7;
    for (let i = 0; i < 12 && this.has('ram', 2); i++) {
      const a = (i / 12) * TAU + q.own * 6 + k * 0.5;
      _a.copy(q.u).multiplyScalar(Math.cos(a)).addScaledVector(q.w, Math.sin(a));
      _b.crossVectors(_a, q.d).normalize();
      _q.setFromRotationMatrix(_m.makeBasis(_b, _a, q.d));
      this.kin.put('tooth', _p.copy(q.p).addScaledVector(_a, R), _q, size, 0.08, smooth(0.5, 1, k), (i * 0.37) % 1);
    }
    const N = 60;
    _a.copy(q.p).addScaledVector(q.u, R);
    S.start(HOOP, this.kin.edge(_a, q.w, q.u));
    for (let i = 0; i <= N + 1; i++) {
      const a = (i / N) * TAU;
      _p.copy(q.p).addScaledVector(q.u, Math.cos(a) * R).addScaledVector(q.w, Math.sin(a) * R);
      S.to(_p.x, _p.y, _p.z, (0.8 + 1.6 * k) * (0.7 + 0.5 * hash2(i % N, 3)), 0.9 - k * 0.6, left);
    }
    S.end();
  }

  /* the wings: two curved blades that begin in the cone's fire and run back past the lens. An upright screen shows little of what is beside the
     ship, so there they are carried higher */
  private get lift() {
    return lerp(0.52, 0.18, smooth(0.6, 1.5, this.game.camera.aspect));
  }
  /** A place along the front edge of one wing, `u` from the shoulder to its point. The same curve as in the shader. */
  private root(side: number, u: number, out: THREE.Vector3) {
    const o = 0.3 + 0.7 * this.wing,
      l = this.lift,
      x = 2 + (9 + 4 * (1 - l)) * u * o,
      y = 3 * Math.sin(u * 2.5) * o - u * u * 1.2;
    return this.at(side * (x * Math.cos(l) - y * Math.sin(l)), x * Math.sin(l) + y * Math.cos(l), -4.4 + u * u * 6.5 + (1 - o) * 3, out);
  }
  /** The way the fire runs off it there. */
  private way_(side: number, u: number, out: THREE.Vector3) {
    const a = this.lift - 1.25 + u * 0.75;
    return out.set(side * Math.cos(a) * 0.74, Math.sin(a) * 0.74, 0.68).applyQuaternion(this.hang);
  }
  private wings() {
    const { mesh } = this.kin.wings(),
      { uOpen, uLift, uFlare, uBend } = mesh.material.uniforms,
      S = this.kin.streams;
    mesh.visible = this.wing > 0.01;
    if (!mesh.visible) return;
    mesh.position.copy(this.game.skiff.view);
    mesh.quaternion.copy(this.hang);
    uOpen.value = smooth(0, 1, this.wing);
    uLift.value = this.lift;
    uFlare.value = this.flare;
    uBend.value = this.game.skiff.motion.turn;
    for (const l of this.lashes) {
      // the wing reaches out for what it cuts
      const k = l.age / 0.24;
      this.root(l.side, 0.8, _p);
      _a.copy(l.c.pos);
      _b.copy(_p).lerp(_a, 0.5);
      _b.y += 2.5;
      S.start(PLUME, 1.7);
      for (let i = 0; i <= 8; i++) {
        const u = 1 - i / 8,
          v = 1 - u;
        S.to(_p.x * v * v + _b.x * 2 * u * v + _a.x * u * u, _p.y * v * v + _b.y * 2 * u * v + _a.y * u * u, _p.z * v * v + _b.z * 2 * u * v + _a.z * u * u, 1.2 * (0.4 + 0.6 * u), 1 - k, (1 - k) * (0.4 + 0.6 * u));
      }
      S.end();
    }
  }

  /** The air as it gives way: a cone from the nose that closes the faster the ship goes, a collar of cloud round its waist, fire in beads
      behind it, and the rings of cloud. */
  private barrier() {
    const { kin, shown: n } = this,
      { bells, streams: S } = kin,
      s = this.game.skiff,
      ahead = _a.set(0, 0, -1).applyQuaternion(this.hang).clone(),
      k = smooth(0.1, 0.9, n),
      hot = smooth(2, 3, n);
    if (k > 0.01) {
      const R = lerp(lerp(8.5, 5.6, smooth(1, 2, n)), 4.4, hot),
        L = lerp(lerp(6, 11, smooth(1, 2, n)), 17, hot);
      _q.setFromUnitVectors(Z, ahead);
      bells.add(_m.compose(this.at(0, 0.1, -6.5 - hot * 1.5, _p), _q, _s.set(R, R, L)), SHOCK, hot, 0.2, k);
      if (hot > 0.02) bells.add(_m.compose(this.at(0, 0.1, -5.2, _p), _q, _s.set(R * 0.62, R * 0.62, L * 0.7)), SHOCK, 1, 0.7, hot);
    }
    if (this.collar > 0.02) {
      const R = 5.4 + 1.6 * Math.max(0, this.collar - 0.32);
      bells.add(_m.compose(this.at(0, 0.1, -0.8, _p), _q.setFromUnitVectors(Z, ahead), _s.set(R, R, 3.4)), VAPOUR, clamp(this.collar, 0, 1), 0.4, Math.min(1, this.collar * 1.2));
    }
    const jet = smooth(1.2, 2, n);
    if (jet > 0.02)
      for (const at of s.vent) {
        S.start(JET, 1.5 + n);
        for (let i = 0; i <= 14; i++) {
          const u = i / 14;
          _p.copy(at).addScaledVector(ahead, -0.2 - u * (5 + 3 * hot));
          S.to(_p.x, _p.y, _p.z, (0.62 + 0.2 * hot) * (1 - u * 0.55), hot, jet * (1 - u * u));
        }
        S.end();
      }
    for (const q of this.clouds) {
      const t = q.age / q.life,
        R = q.boom ? lerp(4, q.far, 1 - (1 - t) ** 2.2) : q.far * lerp(0.75, 1.1, t);
      bells.add(_m.compose(q.p, _q.setFromUnitVectors(Z, q.d), _s.set(R, R, q.boom ? R * 0.22 : 1.2)), WALL, t, q.own, q.boom ? 1 : 0.8 * smooth(0, 0.25, t));
    }
  }
}
