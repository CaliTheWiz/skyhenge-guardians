/* SKYHENGE GUARDIANS / stoop.ts
   The Arrow's Dive as it is upgraded: two ways to go, each with three levels, and each level is the one before it and more. How near the ship is to
   the sound barrier, and the boom every Arrow has, are in ways.ts.
     ram     1  a cone of red-hot air stands over the nose, in a ruff of burning feathers: the ship goes through enemies and is filled up again by each
             2  past the barrier its rim throws off a ring of gold teeth, again and again
             3  and its feathers grow into two wings of fire, which cut what they touch: fly past somebody, or bank and sweep them
     slip    1  the wind peels off the hull in thin curled feathers. A shot that just misses is cut in two, slows time and fills the boost up
             2  past the barrier they stay behind in hoops, which cut whoever comes after the ship
             3  letting go calls all of those back: they sweep on ahead as a hawk's cry, shots drop out of the air and small enemies flee
   What it is all made of is featherwork.ts and kindling.ts. */
import * as THREE from 'three';
import { TAU, clamp, hash2, lerp, rand, smooth } from './config';
import { HOOP, PETALS, PLUME, PUNCH, SHEATH, SLASH, WIND } from './featherwork';
import { EMBER, GOLD, ball } from './kindling';
import type { Kindling } from './kindling';
import type { GameManager } from './main';
import type { PlasmaOrb, Target } from './types';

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
  // the hoops
  lay: 0.07, // seconds of flight between two places on the way they stand along
  each: 4, // and every so many of those there is one to see
  ahead: 20, // metres ahead of the ship that they are laid, so that it flies through them and they are seen
  stay: 4.5, // seconds
  wide: 7,
  cut: 6,
  again: 0.5,
  // the cry
  pace: 170, // metres a second that it goes
  far: 115,
  flee: 3.4, // seconds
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
/** One feather off the hull, blown away. */
interface Curl {
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  readonly turn: THREE.Quaternion;
  readonly axis: THREE.Vector3;
  spin: number;
  size: number;
  age: number;
  life: number;
  own: number;
}
/** One place on the way the ship has come. */
interface Place {
  readonly p: THREE.Vector3;
  readonly d: THREE.Vector3;
  readonly u: THREE.Vector3;
  readonly w: THREE.Vector3;
  /** Which one it is, counted from the first, and which Dive it is of. */
  readonly n: number;
  readonly of: number;
  age: number;
}
/** A hoop called back, or a band of the cry itself: `from` is where it was, and at `at` seconds it is where the ship let go. */
interface Band {
  readonly from: THREE.Vector3;
  readonly p: THREE.Vector3;
  readonly n: number;
  readonly at: number;
  readonly feathered: boolean;
}
interface Cry {
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  readonly d: THREE.Vector3;
  readonly u: THREE.Vector3;
  readonly w: THREE.Vector3;
  readonly bands: Band[];
  readonly heard: Set<Target>;
  readonly cut: Set<Target>;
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
  /** How far the wings, and the tail, are open. */
  private wing = 0;
  private fan = 0;
  private fanT = 0;
  private t = 0;
  private flare = 0;
  private dives = 0;
  private count = 0;
  private layT = 0;
  private peelT = 0;
  /** The hull as the wings and the cone follow it: a little behind, so that a turn sweeps them. */
  private readonly hang = new THREE.Quaternion();
  private readonly crowns: Crown[] = [];
  private readonly curls: Curl[] = [];
  /** Newest first. */
  private readonly way: Place[] = [];
  private readonly cuts = new Map<Target, number>();
  private readonly lashes: Lash[] = [];
  /** Where a shot was shaved off: which way it lay from the ship, and how long ago. */
  private readonly shave = { side: V(), age: 9 };
  private cry: Cry | null = null;

  constructor(
    private readonly game: GameManager,
    private readonly kin: Kindling,
  ) {}
  /** Makes what a Dive of this kind is drawn with, the first time a ship has it. */
  fit(arm: Plunge | null) {
    this.arm = arm;
    if (!arm) return;
    this.kin.light();
    for (const s of arm.way === 'ram' ? (['pinion', 'flame', ...(arm.level > 1 ? (['tooth'] as const) : []), ...(arm.level > 2 ? (['covert'] as const) : [])] as const) : (['shaving', ...(arm.level > 2 ? (['pinion', 'covert'] as const) : [])] as const)) this.kin.mesh(s);
    this.kin.mesh('quill');
  }
  /** Whether the ship being flown dives this way, and at least this far along it. The tutorial is flown plain. */
  has(way: Plunge['way'], level = 1) {
    const g = this.game;
    return !!this.arm && this.arm.way === way && this.arm.level >= level && !g.below && g.skiff.st.drive === 'afterburner';
  }
  clear() {
    this.crowns.length = this.curls.length = this.way.length = this.lashes.length = 0;
    this.cuts.clear();
    this.cry = null;
    this.wing = this.fan = this.fanT = this.mach = this.flare = 0;
    this.shave.age = 9;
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
      this.dives++;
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
    this.fanT -= dt;
    const fan = this.fanT > 0 ? 1 : over && on && this.has('slip', 3) ? 0.3 : 0;
    this.fan += (fan - this.fan) * (1 - Math.exp((fan > this.fan ? -15 : -7) * dt));
    for (const [c, t] of this.cuts)
      if (t > dt) this.cuts.set(c, t - dt);
      else this.cuts.delete(c);
    if (on && this.has('ram')) this.heat(dt);
    if (this.has('slip')) this.peel(dt, on);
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
  /** A shot went by so close that the wind off the hull cut it in two. */
  shaved(o: PlasmaOrb) {
    const g = this.game,
      { pos, vel } = g.skiff,
      side = this.shave.side.copy(o.p).sub(pos).normalize();
    this.shave.age = 0;
    const d = _d.copy(o.v).normalize();
    // the two halves fly on, one to each side, and burn out
    _c.crossVectors(d, side).normalize();
    for (const k of [-1, 1]) {
      this.kin.burn(o.p, _b.copy(d).addScaledVector(_c, k * 0.5), 5, 46, 1.5, 0.35);
      this.kin.grit(o.p, _b, 9, 60, 0.3);
    }
    this.kin.open(PUNCH, o.p, _c, 4.2, 0.4, 0.05);
    for (let i = 0; i < 16; i++) {
      const a = rand(-1.3, 1.3);
      _a.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(_c, Math.sin(a));
      this.curl(_p.copy(pos).addScaledVector(_a, rand(1.6, 2.6)), _b.copy(vel).multiplyScalar(0.86).addScaledVector(_a, rand(6, 20)).addScaledVector(_c, rand(-9, 9)), rand(0.55, 0.95), rand(0.5, 1));
    }
    g.drones.fizz(o);
    g.audio.sliced();
  }
  private curl(p: THREE.Vector3, v: THREE.Vector3, size: number, life: number) {
    if (this.curls.length >= 44) this.curls.shift();
    const axis = ball(V());
    this.curls.push({ p: p.clone(), v: v.clone(), turn: new THREE.Quaternion().setFromUnitVectors(Z, _s.copy(this.game.skiff.vel).normalize()), axis, spin: rand(2, 7), size, age: 0, life, own: rand() });
  }
  /** The wind takes thin feathers off the edges of the hull, more the faster it goes, and past the barrier they are laid along the way in hoops. */
  private peel(dt: number, on: boolean) {
    const s = this.game.skiff,
      { vel: v } = s;
    if (on && (this.peelT -= dt) <= 0) {
      this.peelT = 1 / (26 + 26 * this.mach);
      const side = Math.random() < 0.5 ? 1 : -1,
        out = rand(0.5, 2.7);
      this.at(side * out, rand(0, 0.35), rand(-1.6, 0.4) + out * 0.3, _p);
      _b.set(side * rand(3, 11), rand(1, 9), 0).applyQuaternion(this.hang).addScaledVector(v, rand(0.62, 0.76));
      this.curl(_p, _b, rand(0.36, 0.62) * (0.7 + 0.5 * this.mach), rand(0.4, 0.7));
    }
    this.layT -= dt;
    if (!on || !this.over || !this.has('slip', 2) || this.layT > 0) return;
    this.layT = STOOP.lay;
    const d = v.clone().normalize(),
      u = V().set(d.z, 0, -d.x).normalize(),
      n = ++this.count;
    this.way.unshift({ p: s.pos.clone().addScaledVector(d, STOOP.ahead), d, u, w: V().crossVectors(d, u), n, of: this.dives, age: 0 });
    if (n % STOOP.each === 0) this.game.audio.hooped(Math.floor(n / STOOP.each));
  }
  /** The ship pulls out of a Dive that went through the barrier. */
  letGo() {
    if (!this.has('slip', 3)) return;
    const g = this.game,
      s = g.skiff,
      d = g.rig.sight().clone(),
      u = V().set(-d.z, 0, d.x).normalize(),
      old = this.way.filter(q => q.n % STOOP.each === 0 && q.age > 0.1).slice(0, 9),
      bands: Band[] = [];
    old.forEach((q, i) => bands.push({ from: q.p.clone(), p: q.p.clone(), n: q.n, at: 0.12 + i * 0.075, feathered: true }));
    for (let i = 0; i < 4; i++) bands.push({ from: s.pos.clone(), p: s.pos.clone(), n: i * 3 + 1, at: 0.02 + i * 0.1, feathered: false });
    this.way.length = 0;
    this.cry = { p: s.pos.clone(), v: s.vel.clone().multiplyScalar(0.8), d, u, w: V().crossVectors(u, d), bands, heard: new Set(), cut: new Set(), age: 0 };
    this.fanT = 0.95;
    g.audio.hawkCry();
    g.rig.shake(0.35);
    g.rig.punch(8);
    this.kin.open(PUNCH, _p.copy(s.pos).addScaledVector(d, 8), d, 9, 0.4, 0.25, s.vel);
  }

  /* ---------- every step ---------- */
  /** In the game's own fixed steps. */
  step(dt: number) {
    if (!this.arm) return;
    if (this.wing > 0.6 && this.over) this.sweep();
    this.guard(dt);
    if (this.cry) this.roll(this.cry, dt);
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
  /** The hoops cut whoever flies along the way they stand on. */
  private guard(dt: number) {
    const g = this.game,
      l = this.way;
    if (!l.length) return;
    for (const q of l) q.age += dt;
    while (l.length && l[l.length - 1].age > STOOP.stay) l.pop();
    const at = (p: THREE.Vector3, r: number) => l.find(q => q.age > 0.05 && q.p.distanceToSquared(p) < (STOOP.wide + r) ** 2);
    for (const c of [...g.targets]) {
      if (!c.alive || this.cuts.has(c) || c.kind === 'gong') continue;
      const q = at(c.pos, Math.sqrt(g.reachOf(c)));
      if (!q) continue;
      this.cuts.set(c, STOOP.again);
      this.snick(c.pos, _d.copy(q.d));
      this.hurt(c, _d, STOOP.cut);
    }
    for (const o of g.drones.orbs.items) if (o.life > 0 && !o.back && o.held === null && at(o.p, 0.5)) g.drones.fizz(o);
  }
  /** Thin feathers close on somebody. */
  private snick(at: THREE.Vector3, d: THREE.Vector3) {
    this.kin.open(PUNCH, at, d, 5, 0.34, 0.06);
    this.kin.grit(at, d, 14, 55, 0.9);
    this.kin.shed(at, 6, 24);
    for (let i = 0; i < 3; i++) this.curl(at, ball(_b).multiplyScalar(rand(14, 26)), 0.8, 0.5);
    this.game.audio.snick(at.x, at.z);
  }
  /** The cry on its way. */
  private roll(o: Cry, dt: number) {
    const g = this.game;
    o.age += dt;
    o.p.addScaledVector(o.v, dt);
    let more = false;
    for (const b of o.bands) {
      const t = o.age - b.at,
        far = t < 0 ? 0 : 6 + t * STOOP.pace;
      if (far > STOOP.far + 40) continue;
      more = true;
      if (t < 0) b.p.lerpVectors(b.from, o.p, smooth(0, 1, o.age / b.at));
      else b.p.copy(o.p).addScaledVector(o.d, far);
      if (!b.feathered || t < 0) continue;
      for (const c of [...g.targets]) {
        if (!c.alive || o.cut.has(c) || c.kind === 'gong' || c.kind === 'part' || c.kind === 'core' || c.pos.distanceTo(b.p) - Math.sqrt(g.reachOf(c)) > this.mouth(t)) continue;
        o.cut.add(c);
        this.snick(c.pos, _d.copy(o.d));
        this.hurt(c, _d, STOOP.cut);
      }
    }
    const reach = Math.min(STOOP.far, o.age * STOOP.pace),
      near = (p: THREE.Vector3) => {
        const D = _a.copy(p).sub(o.p).length();
        return D < reach && (D < 34 || _a.dot(o.d) > D * 0.35);
      };
    if (o.age < 0.9) {
      for (const q of g.drones.orbs.items)
        if (q.life > 0 && !q.back && q.held === null && near(q.p)) {
          this.kin.shed(q.p, 1, 6);
          g.drones.fizz(q);
        }
      for (const c of g.targets) {
        if (!c.alive || o.heard.has(c) || !near(c.pos)) continue;
        o.heard.add(c);
        if (c.kind !== 'drone' && c.kind !== 'flanker' && c.kind !== 'turret' && c.kind !== 'brute') continue;
        _b.copy(c.pos).sub(g.skiff.pos).normalize();
        c.fright(STOOP.flee, _b);
        this.kin.open(PUNCH, c.pos, null, 3.4, 0.3, 0.05);
      }
    } else if (!more) this.cry = null;
  }
  /** How wide a band of the cry is, `t` seconds after it passed the ship. */
  private mouth(t: number) {
    return lerp(6, 24, smooth(0, 0.7, t));
  }
  update(dt: number) {
    if (!this.arm) return;
    this.shave.age += dt;
    for (let i = this.crowns.length - 1; i >= 0; i--) {
      const q = this.crowns[i];
      q.p.addScaledVector(q.v, dt);
      if ((q.age += dt) > CROWN) this.crowns.splice(i, 1);
    }
    for (let i = this.lashes.length - 1; i >= 0; i--) if ((this.lashes[i].age += dt) > 0.24) this.lashes.splice(i, 1);
    for (let i = this.curls.length - 1; i >= 0; i--) {
      const o = this.curls[i];
      o.p.addScaledVector(o.v, dt);
      o.turn.premultiply(_q.setFromAxisAngle(o.axis, o.spin * dt));
      if ((o.age += dt) > o.life) this.curls.splice(i, 1);
    }
  }

  /* ---------- what it looks like ---------- */
  /** Lays out everything for the picture. */
  draw() {
    if (!this.arm) return;
    if (this.has('ram')) this.cone();
    for (const q of this.crowns) this.teeth(q);
    if (this.wing > 0.01) this.wings();
    for (const o of this.curls) this.kin.put('shaving', o.p, o.turn, o.size * smooth(0, 0.08, o.age) * this.lensed(o.p), 0.55, o.age > o.life * 0.45 ? (o.age / o.life - 0.45) * 1.8 : 0, o.own);
    if (this.has('slip')) this.wind();
    for (const q of this.way) if (q.n % STOOP.each === 0) this.hoop(q.p, q.u, q.w, q.d, STOOP.wide * (0.35 + 0.65 * smooth(0, 0.16, q.age)), q.n, smooth(0, 0.08, q.age), Math.max(0, (q.age / STOOP.stay - 0.7) / 0.3), 0.35);
    if (this.cry) this.waves(this.cry);
    if (this.fan > 0.02) this.tail();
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

  /* the wings: a shoulder by the hull, a wrist up and out from there, and the feathers fanned from down beside the ship to up and out. An upright
     screen shows little of what is beside the ship, so there they are carried higher */
  private get lift() {
    return lerp(1.05, 0.42, smooth(0.6, 1.5, this.game.camera.aspect));
  }
  /** A place along the arm of one wing, `u` from the shoulder to the end of the hand. */
  private root(side: number, u: number, out: THREE.Vector3) {
    const o = this.wing,
      a = this.lift + 0.3 * (1 - o),
      far = 8.5 * u * (0.3 + 0.7 * o),
      bend = Math.sin(u * Math.PI) * 0.9;
    return this.at(side * (1.7 + Math.cos(a) * far - Math.sin(a) * bend * 0.6), 0.1 + Math.sin(a) * far + Math.cos(a) * bend, -3 - 4 * u, out);
  }
  /** The way the feather there points. */
  private way_(side: number, u: number, out: THREE.Vector3) {
    const o = this.wing,
      a = lerp(this.lift - 1.15, this.lift + 0.12, u ** 0.9) + Math.sin(this.t * 6 - u * 4) * 0.05 * o;
    return out.set(side * Math.cos(a) * o, Math.sin(a) * o, lerp(1.6, 0.45, o)).normalize().applyQuaternion(this.hang);
  }
  private wings() {
    const o = this.wing,
      kin = this.kin,
      S = kin.streams,
      N = 13;
    for (const side of [-1, 1]) {
      for (let i = 0; i < N; i++) {
        const u = i / (N - 1);
        this.root(side, 0.08 + u * 0.92, _p);
        this.way_(side, u, _d);
        _c.set(-side * 0.2, 0.25, 1).applyQuaternion(this.hang); // its face is turned to the lens
        this.lay(_d, _c, _q);
        const long = lerp(0.62, 1.5, Math.sin(Math.min(1, 0.25 + u * 0.85) * 1.6)) * (0.2 + 0.8 * o);
        kin.put('flame', _p, _q, long, 0.3 + 0.7 * this.flare, 0, (i * 0.37 + (side > 0 ? 0.5 : 0)) % 1);
        _p.addScaledVector(_c, 0.4);
        kin.put('covert', _p, _q, 0.55 + 0.35 * long * o, 0.6, 0, (i * 0.31) % 1);
      }
      // the arm itself burns from the shoulder to past its end
      S.start(PLUME, side * 3 + 5);
      for (let i = 0; i <= 12; i++) {
        const k = 1 - i / 12;
        this.root(side, k * 1.1, _p);
        S.to(_p.x, _p.y, _p.z, 0.55 + 0.5 * Math.sin(k * 3), 0.9, o * smooth(0, 0.2, k));
      }
      S.end();
    }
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

  /** Air streaming over the hull, and the arc where it took off a shot. */
  private wind() {
    const S = this.kin.streams,
      k = (this.on ? 1 : 0.6) * smooth(0.05, 0.5, this.mach),
      { age, side } = this.shave;
    if (k > 0.02)
      for (const [x, y] of [[-1, 0.12], [1, 0.12], [-0.6, -0.4], [0.6, -0.4]]) {
        S.start(WIND, x * 5 + y * 3);
        for (let i = 0; i <= 12; i++) {
          const u = 1 - i / 12,
            out = 0.25 + 2.7 * Math.sin(u * 1.75) + 0.12 * Math.sin(this.t * 11 + u * 7 + x);
          this.at(x * out, y * out + 0.1, -4.6 + 9 * u, _p);
          S.to(_p.x, _p.y, _p.z, (0.12 + 0.3 * u) * (0.5 + 0.5 * k), 0.2 + 0.4 * this.mach, k * 0.7 * smooth(0, 0.2, 1 - u));
        }
        S.end();
      }
    if (age > 0.45) return;
    const f = age / 0.45,
      { view, vel } = this.game.skiff;
    _d.copy(vel).normalize();
    _c.crossVectors(_d, side).normalize();
    for (const lag of [0, 1]) {
      const R = 2.9 + lag * 1.1 + f * 3.4;
      _a.copy(view).addScaledVector(side, R);
      S.start(SLASH, this.kin.edge(_a, _c, side));
      for (let i = 0; i <= 18; i++) {
        const a = (i / 18 - 0.5) * 3.4 + f * 1.3 - lag * 0.5;
        _p.copy(view).addScaledVector(side, Math.cos(a) * R).addScaledVector(_c, Math.sin(a) * R).addScaledVector(_d, 1.2 - lag * 2.5);
        S.to(_p.x, _p.y, _p.z, (1.15 - lag * 0.4) * Math.sin((i / 18) * Math.PI) ** 0.6, 0.8, (1 - f) ** 0.8);
      }
      S.end();
    }
  }
  /** How much is left of a feather here: right in front of the lens a single one would hide everything. */
  private lensed(p: THREE.Vector3) {
    return smooth(6, 15, p.distanceTo(this.game.rig.eye));
  }
  /** Thin feathers one behind the other round a hoop that never quite closes, with the wind still running along them. */
  private hoop(p: THREE.Vector3, u: THREE.Vector3, w: THREE.Vector3, d: THREE.Vector3, R: number, n: number, on: number, burnt: number, hot: number, fire = 0) {
    const S = this.kin.streams,
      N = 8,
      spin = n * 1.9 + this.t * (0.5 + fire * 5),
      big = 1.15 * (0.6 + R / 17);
    for (let i = 0; i < N; i++) {
      if (i === n % N && !fire) continue;
      const a = (i / N) * TAU + spin;
      _a.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a));
      _b.crossVectors(d, _a).multiplyScalar(-1).addScaledVector(d, -0.25).normalize();
      this.lay(_b, _c.copy(_a).multiplyScalar(-1), _q);
      this.kin.put('shaving', _p.copy(p).addScaledVector(_a, R), _q, big * on * this.lensed(_p), hot, burnt, (i * 0.37 + n * 0.13) % 1);
    }
    _a.copy(u).multiplyScalar(Math.cos(spin)).addScaledVector(w, Math.sin(spin));
    _b.crossVectors(d, _a);
    _p.copy(p).addScaledVector(_a, R);
    S.start(fire ? HOOP : WIND, fire ? this.kin.edge(_p, _b, _a) : n);
    for (let i = 0; i <= 36; i++) {
      const a = spin + (i / 36) * (fire ? TAU : 5.3);
      _p.copy(p).addScaledVector(u, Math.cos(a) * R).addScaledVector(w, Math.sin(a) * R);
      S.to(_p.x, _p.y, _p.z, fire ? 0.8 + R * 0.05 : 0.5, hot, on * (1 - burnt) * (fire || 0.8));
    }
    S.end();
  }
  /** The bands of the cry, one behind the other, each wider the further it has gone. */
  private waves(o: Cry) {
    const S = this.kin.streams;
    for (const b of o.bands) {
      const t = o.age - b.at,
        far = Math.max(0, t) * STOOP.pace;
      if (far > STOOP.far + 30) continue;
      const left = 1 - smooth(STOOP.far * 0.5, STOOP.far + 30, far);
      if (b.feathered) {
        this.hoop(b.p, o.u, o.w, o.d, t < 0 ? STOOP.wide : this.mouth(t), b.n, 1, Math.min(0.9, (1 - left) * 0.9), 0.9, left * smooth(-0.05, 0.05, t));
        continue;
      }
      if (t < 0) continue;
      const R = this.mouth(t) * 0.62;
      _a.copy(b.p).addScaledVector(o.w, -R);
      S.start(HOOP, this.kin.edge(_a, o.u, _b.copy(o.w).multiplyScalar(-1)));
      for (let i = 0; i <= 30; i++) {
        // the sound itself: broken bands, thickest below, where the tail that made it is
        const a = -Math.PI / 2 + (i / 30 - 0.5) * 5.2;
        _p.copy(b.p).addScaledVector(o.u, Math.cos(a) * R).addScaledVector(o.w, Math.sin(a) * R);
        S.to(_p.x, _p.y, _p.z, 1.7 * Math.sin((i / 30) * Math.PI) ** 0.5, 1, left * 0.9);
      }
      S.end();
    }
  }
  /** A hawk's red tail opens low behind the ship, clear of the middle of the picture. */
  private tail() {
    const k = this.fan,
      kin = this.kin,
      N = 9;
    for (let j = 0; j < N; j++) {
      const i = j - (N - 1) / 2,
        a = i * 0.26 * k + Math.sin(this.t * 14 + i) * 0.015 * k;
      this.at(i * 0.1, -0.75 - 0.02 * Math.abs(i), 1 - Math.abs(i) * 0.05, _p);
      _d.set(Math.sin(a), -Math.cos(a) * (0.35 + 0.55 * k), 0.55 - 0.3 * k).normalize().applyQuaternion(this.hang);
      _c.set(0, 0.5, 1).applyQuaternion(this.hang);
      const long = (0.32 + 0.33 * k) * (1 - Math.abs(i) * 0.03);
      kin.put('pinion', _p, this.lay(_d, _c, _q), long, 0.2 + 0.25 * k, 0, (j * 0.37) % 1);
      if (j % 2) continue;
      _p.addScaledVector(_c, 0.18);
      kin.put('covert', _p, _q, long * 0.72, 0.4 + 0.5 * k, 0, (j * 0.21) % 1);
    }
  }
}
