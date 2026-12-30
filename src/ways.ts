/* SKYHENGE GUARDIANS / ways.ts
   What the upgrades do in flight (the list and the prices are in upgrades.ts), and the powers that freed bosses lend.
     Arrow   Its held Dive builds up until it breaks the sound barrier, with a boom that hurts what is near. That much is in every Arrow,
             and all it can be given comes out of it:
             dive    through  it goes straight through enemies and is filled up again by each
                     shave    a shot that just misses slows time and fills it up
             boom    ring     far wider, and again and again for as long as the Dive is held
                     wake     it stays in the air behind the ship and cuts what touches it
             strike  loaded   what the Dive built up goes into the bolts fired after it
                     great    letting go sends an arrow on ahead, which goes through what it hits, turns round and comes back
     Any     power   fire     the Sky Dragon's breath, on a button of its own
   GameManager asks this at the places where each of them matters. In the tutorial every ship flies plain. */
import * as THREE from 'three';
import { CFG, TAU, clamp, damp, hash2, rand } from './config';
import { Jet } from './dragonfire';
import { Fire } from './salvo';
import { PropBatch, weld } from './world';
import type { GameManager } from './main';
import type { Prop } from './world';
import type { Tier, WayId } from './upgrades';
import type { Bolt, PlasmaOrb, Target } from './types';

export const HOW = {
  // the held Dive and its boom
  machIn: 1.3, // seconds of Dive to the sound barrier
  machOut: 0.45, // and back to nothing once it is let go
  boomFar: 17,
  boomHit: 5,
  bossHit: 0.6, // share of any of this that a boss takes, for the boom and the wake
  // over and over, and wider
  ringFar: 46,
  ringHit: 8,
  ringGap: 1.15,
  // left in the air
  wakeLife: 4.5, // seconds it hangs there
  wakeStep: 0.07, // seconds of flight between two places on it
  wakeWide: 7,
  wakeHit: 6,
  wakeGap: 0.5, // seconds until it cuts the same enemy again
  // what is left in the guns
  loadFor: 3.6, // seconds
  loadHit: 0.7, // how much harder at most
  loadPace: 0.82, // time between shots, against the plain gun's
  // the great arrow
  greatSpeed: 128,
  greatPass: 3, // times it goes through something
  greatHit: 8, // what each does...
  greatCore: 12, // ...and to the Titan's core
  greatOn: 0.18, // seconds it flies straight on before it turns round
  // the Dive that goes through
  throughWide: 2.4, // metres further out than the hull that it hits
  // slow time
  shaveFor: 1.5,
  shaveRest: 3.5, // seconds from the end of one to the next
  shaveSlow: 0.22, // how fast everything else runs
  // the Dragon's fire
  fireFor: 3.2, // seconds in one breath
  fireRest: 25, // and from the end of it to the next
  fireFar: 56,
  fireWide: 0.1, // metres it opens for each metre it goes
  fireEvery: 0.1,
  fireHit: 1.6, // each time it burns...
  fireCore: 3, // ...and the Titan's core
  firePart: 36, // the most one breath does to the Dragon's shackles, which is short of breaking one
} as const;

const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _c = new THREE.Vector3(),
  _turn = new THREE.Quaternion(),
  Z = new THREE.Vector3(0, 0, 1);
/** Which tier each way belongs to. */
const TIER: Readonly<Record<WayId, Tier>> = { through: 'dive', shave: 'dive', ring: 'boom', wake: 'boom', loaded: 'strike', great: 'strike' };

/** The great arrow: a broad barbed head, a shaft, and three long feathers, nose along +z. */
const ARROW = () => {
  const flat = (pts: readonly (readonly [number, number, number])[]) => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)),
    head = [0, 1, 2].map(i => flat([[0, 0, 4.4], [0.95, 0, 1.3], [0, 0, 2], [0, 0, 4.4], [0, 0, 2], [-0.95, 0, 1.3]]).rotateZ((i * Math.PI) / 3)),
    feathers = [0, 1, 2].map(i => flat([[0, 0.1, -1.6], [0, 0.95, -3], [0, 0.95, -4.4], [0, 0.1, -1.6], [0, 0.95, -4.4], [0, 0.1, -3.6]]).rotateZ((i * TAU) / 3)),
    shaft = new THREE.CylinderGeometry(0.1, 0.1, 6, 5).rotateX(Math.PI / 2).toNonIndexed();
  return weld([...head, ...feathers, shaft].map(g => [g] as const), ['position']);
};
const PATH = 26;
/** A boom on its way out: a ring in the air ahead of the nose, square to the way the ship was going, that keeps ahead of it. */
interface Ring {
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  readonly u: THREE.Vector3;
  readonly w: THREE.Vector3;
  readonly wide: boolean;
  age: number;
}
const LOOP = 72;
/** One place on the wake: where the ship was, which way was across it, and how long ago. */
interface Slice {
  readonly p: THREE.Vector3;
  readonly side: THREE.Vector3;
  age: number;
  /** Which one it is, counted from the first. */
  readonly n: number;
  /** The Dive it belongs to. Two of them are two wakes. */
  readonly of: number;
}
interface Great {
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  readonly body: Prop;
  readonly trail: Float32Array;
  n: number;
  life: number;
  /** Times it may still go through something, and seconds before it turns back. */
  left: number;
  on: number;
  t: Target | null;
  /** What it went through last, so that one pass is one hit. */
  last: Target | null;
}

export class Ways {
  /** The breath: a stream that bends as the ship turns, and the billows that roll down it. Seen from behind, along its length, the
      stream alone is next to nothing. */
  private readonly jet: Jet;
  private readonly fumes: Fire;
  /** Seconds into a breath, or below 0. */
  private burning = -1;
  private burnT = 0;
  /** What this breath has done to the Titan's core and to the nearest shackle. */
  private spent = 0;
  private quiet: (() => void) | null = null;
  private readonly mouth = new THREE.Vector3();
  private readonly face = new THREE.Vector3(0, 0, -1);
  /** Seconds of slowed time left, or below 0 the rest before the next. */
  private slowT = -9;
  /** How far the picture has gone over to slowed time, 0 to 1. */
  slowed = 0;
  /** How near the ship is to the sound barrier, 0 to 1, and whether this Dive has broken it. */
  mach = 0;
  private over = false;
  private beatT = 0;
  private dives = 0;
  /** Seconds the guns stay loaded, and how far. */
  private loadT = 0;
  private loadK = 0;
  private readonly rings: Ring[] = [];
  /** Newest first. */
  private readonly wake: Slice[] = [];
  private wakeT = 0;
  private slices = 0;
  private readonly cuts = new Map<Target, number>();
  private readonly greats: Great[];

  constructor(
    scene: THREE.Scene,
    private readonly game: GameManager,
  ) {
    this.jet = new Jet(scene, [8, 19]);
    this.fumes = new Fire(scene, 80, 12);
    const batch = new PropBatch(scene, ARROW(), new THREE.MeshBasicMaterial({ fog: false, side: THREE.DoubleSide }), 2, { tint: true });
    this.greats = [0, 1].map(() => {
      const body = batch.add();
      body.visible = false;
      body.tint.setRGB(2.6, 2.3, 1.1);
      return { p: new THREE.Vector3(), v: new THREE.Vector3(), body, trail: new Float32Array(PATH * 3), n: 0, life: 0, left: 0, on: 0, t: null, last: null };
    });
  }
  /** Whether the ship being flown works this way. */
  has(id: WayId) {
    const g = this.game;
    return !g.below && g.shop.way(g.ship, TIER[id]) === id;
  }
  /** A freed boss has lent something, and its button is there. */
  get lent() {
    return !this.game.below && !!this.game.shop.power;
  }
  reset() {
    this.hush();
    this.jet.clear();
    this.fumes.clear();
    this.slowT = -9;
    this.slowed = this.mach = this.loadT = this.loadK = 0;
    this.over = false;
    this.wake.length = this.rings.length = 0;
    this.cuts.clear();
    for (const a of this.greats) {
      a.life = a.n = 0;
      a.body.visible = false;
    }
  }

  /* ---------- the held Dive ---------- */
  private dive(dt: number, playing: boolean) {
    const g = this.game,
      s = g.skiff,
      on = playing && !g.below && s.st.drive === 'afterburner' && s.boosting && s.speed > CFG.hitSpeed;
    this.loadT -= dt;
    this.loadK = on ? this.mach : this.loadT > 0 ? this.loadK : damp(this.loadK, 0, 9, dt);
    if (on) {
      this.mach = Math.min(1, this.mach + dt / HOW.machIn);
      this.loadT = HOW.loadFor;
      this.beatT -= dt;
      const { pos: p, vel: v } = s;
      // the air packs up in front of it: a thin cone of streaks closing in on the nose
      if (!this.over && Math.random() < this.mach * 1.4) {
        const a = rand(0, TAU),
          d = _a.copy(v).normalize(),
          u = _b.set(d.z, 0, -d.x).normalize(),
          w = _c.crossVectors(d, u),
          r = 7 - this.mach * 3.4,
          x = u.x * Math.cos(a) + w.x * Math.sin(a),
          y = u.y * Math.cos(a) + w.y * Math.sin(a),
          z = u.z * Math.cos(a) + w.z * Math.sin(a);
        g.fx.spark(p.x + d.x * 8 + x * r, p.y + d.y * 8 + y * r, p.z + d.z * 8 + z * r, v.x * 0.72 + x * 9, v.y * 0.72 + y * 9, v.z * 0.72 + z * 9, 0.2, 0.05, 1.5, 2, 2.1, 0, 0);
      }
      if (this.mach >= 1 && (!this.over || (this.has('ring') && this.beatT <= 0))) {
        this.boom(this.over);
        this.over = true;
        this.beatT = HOW.ringGap;
      }
    } else {
      this.mach = Math.max(0, this.mach - dt / HOW.machOut);
      if (this.over && playing && !s.dead && this.has('great')) this.loose();
      this.over = false;
    }
    s.brink = this.mach;
    this.tear(dt, on && this.over && this.has('wake'));
  }
  /** Through the sound barrier: a disc of cloud snaps open just ahead of the nose, square to the way the ship is going. Ahead,
      because round the hull it would sweep through the view. */
  private boom(again: boolean) {
    const g = this.game,
      { pos: p, vel: v } = g.skiff,
      wide = this.has('ring'),
      R = wide ? HOW.ringFar : HOW.boomFar,
      d = _a.copy(v).normalize(),
      u = _b.set(d.z, 0, -d.x).normalize(),
      w = _c.crossVectors(d, u),
      n = wide ? 84 : 44;
    this.dives += again ? 0 : 1;
    this.rings.push({ p: p.clone().addScaledVector(d, 12), v: v.clone().multiplyScalar(1.12), u: u.clone(), w: w.clone(), wide, age: 0 });
    g.audio.sonicBoom(wide);
    g.rig.shake(wide ? 0.3 : 0.16);
    g.rig.punch(wide ? 7 : 4);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU,
        // a thunder ring has teeth: every seventh part of it runs on ahead of the rest
        tooth = wide && i % 7 === 0 ? 1.3 : 1,
        c = Math.cos(a),
        q = Math.sin(a),
        x = u.x * c + w.x * q,
        y = u.y * c + w.y * q,
        z = u.z * c + w.z * q,
        out = (wide ? 118 : 56) * rand(0.92, 1.06) * tooth;
      g.fx.puff(p.x + d.x * 11 + x * 4, p.y + d.y * 11 + y * 4, p.z + d.z * 11 + z * 4, x * out + v.x * 1.25, y * out + v.y * 1.25, z * out + v.z * 1.25, rand(0.24, 0.4), rand(1, 1.7) * (wide ? 1.5 : 1), 1.3, 1.35, 1.4);
      if (i % 2 || tooth > 1) g.fx.spark(p.x + d.x * 12 + x * 5, p.y + d.y * 12 + y * 5, p.z + d.z * 12 + z * 5, x * out * 1.25 + v.x * 1.25, y * out * 1.25 + v.y * 1.25, z * out * 1.25 + v.z * 1.25, 0.3, tooth > 1 ? 0.16 : 0.08, wide ? 2.9 : 1.6, 2.4, wide ? 1.3 : 2.7, 0, 2);
    }
    const near = (q: THREE.Vector3) => q.distanceToSquared(p) < R * R,
      part = this.nearest(c => c.kind === 'part');
    for (const c of [...g.targets]) {
      if (!c.alive || c.pos.distanceTo(p) - Math.sqrt(g.reachOf(c)) > R || (c.kind === 'part' && c !== part)) continue;
      const boss = c.kind === 'part' || c.kind === 'core';
      g.shotDir.copy(c.pos).sub(p).normalize();
      if (c.kind === 'flanker' || c.kind === 'brute') c.vel.addScaledVector(g.shotDir, c.kind === 'brute' ? 14 : 34);
      g.smite(c, c.pos.x, c.pos.y, c.pos.z, -g.shotDir.x, -g.shotDir.z, (wide ? HOW.ringHit : HOW.boomHit) * (boss ? HOW.bossHit : 1));
    }
    for (const o of g.drones.orbs.items) if (o.life > 0 && !o.back && o.held === null && near(o.p)) g.drones.fizz(o);
    for (const h of g.bay.shells) if (h.hp > 0 && near(h.p)) g.chip(h, 3);
    for (const q of g.bay.barrels) if (q.alive && near(q.p)) g.bay.light(q, 0.05);
  }
  private nearest(ok: (c: Target) => boolean) {
    const { pos } = this.game.skiff;
    let best: Target | null = null;
    for (const c of this.game.targets) if (c.alive && ok(c) && (!best || c.pos.distanceToSquared(pos) < best.pos.distanceToSquared(pos))) best = c;
    return best;
  }

  /* ---------- the wake ---------- */
  /** Lays the wake while `on`, ages it, and cuts whatever it touches. */
  private tear(dt: number, on: boolean) {
    const g = this.game,
      l = this.wake,
      { pos, vel } = g.skiff;
    this.wakeT -= dt;
    if (on && this.wakeT <= 0) {
      this.wakeT = HOW.wakeStep;
      l.unshift({ p: pos.clone(), side: new THREE.Vector3(vel.z, 0, -vel.x).normalize(), age: 0, n: ++this.slices, of: this.dives });
    }
    if (!l.length) return;
    for (const q of l) q.age += dt;
    while (l.length && l[l.length - 1].age > HOW.wakeLife) l.pop();
    for (const [c, t] of this.cuts)
      if (t > dt) this.cuts.set(c, t - dt);
      else this.cuts.delete(c);
    const at = (p: THREE.Vector3, r: number) => l.find(q => q.age > 0.05 && q.p.distanceToSquared(p) < (this.gape(q) + r) ** 2);
    for (const c of [...g.targets]) {
      if (!c.alive || this.cuts.has(c)) continue;
      const q = at(c.pos, Math.sqrt(g.reachOf(c)));
      if (!q) continue;
      this.cuts.set(c, HOW.wakeGap);
      g.shotDir.copy(c.pos).sub(q.p).normalize();
      const { x, y, z } = c.pos;
      g.bay.salvo.split(c.pos, _a.copy(q.side).multiplyScalar(60), 7, 0.25, 12);
      g.smite(c, x, y, z, -g.shotDir.x, -g.shotDir.z, HOW.wakeHit * (c.kind === 'part' || c.kind === 'core' ? HOW.bossHit : 1));
    }
    for (const o of g.drones.orbs.items) if (o.life > 0 && !o.back && o.held === null && at(o.p, 0.5)) g.drones.fizz(o);
  }
  /** How far the wake has opened at one place on it, each way from the middle. */
  private gape(q: Slice) {
    return HOW.wakeWide * (1 - Math.exp(-q.age * 5));
  }

  /* ---------- the strike ---------- */
  /** How much of the Dive is in the guns, 0 to 1. */
  get load() {
    return this.has('loaded') ? this.loadK : 0;
  }
  /** Seconds between shots, against the plain gun's. */
  get pace() {
    return 1 + (HOW.loadPace - 1) * this.load;
  }
  /** A bolt as it leaves the gun. */
  loaded(b: Bolt) {
    const k = this.load;
    if (k < 0.08) return;
    b.dmg *= 1 + HOW.loadHit * k;
    b.l *= 1 + k * 1.5;
    b.w *= 1 + k * 0.9;
    this.game.bolts.warm(b, k);
    if (k < 0.7 || Math.random() < 0.5) return;
    // a full load punches a little ring out of the air as it goes
    const d = _a.copy(b.v).normalize(),
      u = _b.set(d.z, 0, -d.x).normalize(),
      w = _c.crossVectors(d, u),
      v = this.game.skiff.vel;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU,
        x = u.x * Math.cos(a) + w.x * Math.sin(a),
        y = u.y * Math.cos(a) + w.y * Math.sin(a),
        z = u.z * Math.cos(a) + w.z * Math.sin(a);
      this.game.fx.spark(b.p.x + d.x * 6, b.p.y + d.y * 6, b.p.z + d.z * 6, x * 13 + v.x + d.x * 20, y * 13 + v.y + d.y * 20, z * 13 + v.z + d.z * 20, 0.16, 0.06, 2.6, 2.1, 1.1, 0, 3);
    }
  }
  /** The ship pulls out of the Dive, and a great arrow goes on where it was going. */
  private loose() {
    const g = this.game,
      s = g.skiff,
      a = this.greats.find(q => q.life <= 0) ?? this.greats[0];
    a.p.copy(s.muzzle[0]).add(s.muzzle[1]).multiplyScalar(0.5);
    g.aimFrom(a.p, a.v);
    a.v.multiplyScalar(HOW.greatSpeed);
    a.t = g.lock?.alive ? g.lock : this.prey();
    a.life = 4.6;
    a.left = HOW.greatPass;
    a.on = a.n = 0;
    a.last = null;
    a.body.visible = true;
    a.body.scale.setScalar(1.6);
    g.audio.greatArrow();
  }
  /** The nearest enemy ahead of the ship. */
  private prey() {
    const g = this.game,
      { pos } = g.skiff,
      F = g.rig.sight();
    return this.nearest(c => c.pos.distanceToSquared(pos) < 120 ** 2 && _a.copy(c.pos).sub(pos).normalize().dot(F) > 0.3);
  }
  /** One step of the great arrow. */
  private soar(a: Great, dt: number) {
    const g = this.game;
    a.life -= dt;
    a.on -= dt;
    if (a.on <= 0 && (a.last || !a.t?.alive)) {
      // it has flown on far enough: round to the nearest enemy but the one it just went through, or back to that if there is no other
      a.t = g.nextPrey(a.p, a.last) ?? (a.last?.alive ? a.last : null);
      a.last = null;
    }
    if (a.t && a.on <= 0) {
      // it turns harder the longer it has been at it, or it would circle
      _a.copy(a.t.pos).sub(a.p).normalize().multiplyScalar(HOW.greatSpeed);
      a.v.lerp(_a, 1 - Math.exp((-10 + a.on * 45) * dt)).setLength(HOW.greatSpeed);
    }
    const seg = HOW.greatSpeed * dt;
    _b.copy(a.v).multiplyScalar(1 / HOW.greatSpeed);
    for (const c of g.targets) {
      if (!c.alive || c === a.last) continue;
      const t = clamp(_a.copy(c.pos).sub(a.p).dot(_b), 0, seg);
      if (_c.copy(a.p).addScaledVector(_b, t).distanceToSquared(c.pos) > g.reachOf(c) + 5) continue;
      this.pierce(a, c, _c);
      if (a.life <= 0) return;
    }
    a.p.addScaledVector(a.v, dt);
    // rock in front of the first enemy stops it. Once it has struck it flies through anything, or it could never turn round among the islands
    const fresh = a.left >= HOW.greatPass && !a.last;
    if (a.life <= 0 || (fresh && (g.world.solid(a.p.x, a.p.y, a.p.z) || g.world.inGate(a.p.x, a.p.y, a.p.z, 0.4)))) this.snap(a);
  }
  private pierce(a: Great, c: Target, at: THREE.Vector3) {
    const g = this.game,
      { x, y, z } = at,
      d = a.v;
    a.last = c;
    a.on = HOW.greatOn;
    a.left--;
    if (!a.t) a.t = c;
    g.shotDir.copy(d).normalize();
    g.asBomb(() => g.smite(c, x, y, z, -g.shotDir.x, -g.shotDir.z, c.kind === 'core' ? HOW.greatCore : HOW.greatHit));
    g.audio.pierced(x, z, a.left);
    g.rig.shake(0.16);
    g.hitstop = Math.max(g.hitstop, CFG.hitstop * 0.7);
    // it comes out of the far side with a sheaf of splinters
    g.bay.salvo.split(at, d, 9, 0.35, 10);
    g.fx.flash(x, y, z, 5, 0.12, 2.2, 1.9, 0.9);
    if (a.left <= 0 || (c.kind === 'part' && !c.alive)) this.snap(a); // breaking a shackle spends it: each is a chapter of the fight
  }
  private snap(a: Great) {
    a.life = 0;
    a.body.visible = false;
    this.game.bay.salvo.split(a.p, a.v, 8, 1.1, 14);
    this.game.fx.flash(a.p.x, a.p.y, a.p.z, 5, 0.16, 1.8, 1.8, 1.1);
    this.game.audio.seeker(a.p.x, a.p.z);
  }

  /* ---------- the two Dives ---------- */
  /** The ship is diving in a way that goes through enemies. */
  get through() {
    return this.game.skiff.boosting && this.has('through');
  }
  /** It went through one: the boost is full again, and the air claps shut behind it. */
  broke(at: THREE.Vector3) {
    const g = this.game,
      s = g.skiff,
      d = _a.copy(s.vel).normalize(),
      u = _b.set(d.z, 0, -d.x).normalize(),
      w = _c.crossVectors(d, u),
      go = s.vel;
    s.boost = s.st.cell;
    g.audio.sonicBoom();
    g.rig.punch(6);
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * TAU,
        x = u.x * Math.cos(a) + w.x * Math.sin(a),
        y = u.y * Math.cos(a) + w.y * Math.sin(a),
        z = u.z * Math.cos(a) + w.z * Math.sin(a),
        out = rand(38, 48);
      g.fx.puff(at.x + x * 3, at.y + y * 3, at.z + z * 3, x * out + go.x * 0.5, y * out + go.y * 0.5, z * out + go.z * 0.5, rand(0.18, 0.3), rand(0.35, 0.6), 0.95, 1, 1.05);
    }
  }
  /** A shot went by without touching the ship. */
  missed(o: PlasmaOrb) {
    const g = this.game;
    if (!this.has('shave') || this.slowT > -HOW.shaveRest) return;
    this.slowT = HOW.shaveFor;
    if (g.skiff.boosting) this.mach = 1; // it goes through the barrier there and then
    g.skiff.boost = g.skiff.st.cell;
    g.audio.shaved(HOW.shaveFor);
    g.fx.shock(o.p.x, o.p.y, o.p.z, 5, 0.5, 2.2, 1.9, 1.2, false);
  }
  /** How fast everything but the ship and its own shots runs. */
  get tempo() {
    return this.slowT > 0 ? HOW.shaveSlow : 1;
  }

  /* ---------- the Dragon's fire ---------- */
  /** How much of the breath in hand is left, for the button's gauge, or null when there is none. */
  get breath() {
    return this.burning >= 0 ? clamp(1 - this.burning / HOW.fireFor, 0, 1) : null;
  }
  /** The mouth shuts. Its sound dies away and what has left it flies on. */
  private hush() {
    this.quiet?.();
    this.quiet = null;
    this.burning = -1;
    this.jet.stop();
  }
  private breathe(dt: number, playing: boolean) {
    const g = this.game,
      s = g.skiff,
      asked = playing && !s.dead && g.powerBuffer > 0 && g.shop.power === 'fire';
    this.mouth.copy(s.muzzle[0]).add(s.muzzle[1]).multiplyScalar(0.5);
    g.aimFrom(this.mouth, _a);
    this.mouth.addScaledVector(_a, 1.5);
    if (this.burning < 0) {
      this.face.copy(_a);
      if (asked && g.powerT > 0) {
        g.powerBuffer = 0;
        g.audio.empty();
        g.hud.dry(true);
      } else if (asked) {
        g.powerBuffer = 0;
        this.burning = this.burnT = this.spent = 0;
        this.quiet = g.audio.flame();
        this.jet.start(this.face, HOW.fireFar, 130, HOW.fireWide, false);
        g.rig.shake(0.2);
      }
    }
    if (this.burning >= 0) {
      // the head that breathes it is the ship: the stream swings after the crosshair and bends as it goes
      this.face.lerp(_a, 1 - Math.exp(-16 * dt)).normalize();
      this.burning += dt;
      this.burnT -= dt;
      const far = Math.min(this.burning * 130, g.world.span(this.mouth, this.face, HOW.fireFar));
      const { vel } = s;
      for (let i = 0; i < 2; i++) {
        // thrown hard, and slowed by the air so that each is nearly still when it reaches as far as the stream does
        const v = far * rand(3.4, 4.1),
          loose = far * 0.2;
        this.fumes.add(this.mouth.x, this.mouth.y, this.mouth.z, this.face.x * v + vel.x + rand(-loose, loose), this.face.y * v + vel.y + rand(-loose, loose), this.face.z * v + vel.z + rand(-loose, loose), rand(0.42, 0.62), 0.45, rand(2.4, 3.6), 1.15);
      }
      if (this.burnT <= 0) {
        this.burnT = HOW.fireEvery;
        this.scorch(far);
      }
      if (far < HOW.fireFar - 3 && this.burning * 130 > far) {
        // it splashes up where it meets rock
        _b.copy(this.mouth).addScaledVector(this.face, far - 1);
        g.bay.salvo.fire.add(_b.x, _b.y, _b.z, rand(-14, 14), rand(2, 16), rand(-14, 14), rand(0.25, 0.5), 1.2, rand(2, 3.4), 1);
      }
      if (this.burning >= HOW.fireFor || !playing || s.dead) {
        g.powerT = HOW.fireRest;
        this.hush();
      }
    }
    this.jet.update(dt, this.mouth, this.face);
    this.fumes.update(dt);
  }
  /** Burns whatever is in the stream now, out to `far`. */
  private scorch(far: number) {
    const g = this.game,
      hit: { c: Target; off: number }[] = [];
    for (const c of g.targets) {
      if (!c.alive) continue;
      const d = _b.copy(c.pos).sub(this.mouth).dot(this.face),
        size = Math.sqrt(g.reachOf(c)) + (c.kind === 'core' ? 2 : 0);
      if (d < -size || d - size > far) continue;
      const off = _c.copy(this.mouth).addScaledVector(this.jet.aim(d), d).distanceTo(c.pos) - size;
      if (off < 1.6 + d * HOW.fireWide * 1.3) hit.push({ c, off });
    }
    hit.sort((p, q) => p.off - q.off);
    const part = hit.find(h => h.c.kind === 'part')?.c;
    for (const { c } of hit) {
      if (c.kind === 'part' && c !== part) continue; // one shackle at a time, or a long breath would take all four
      const boss = c.kind === 'core' || c.kind === 'part',
        dmg = c.kind === 'core' ? HOW.fireCore : HOW.fireHit;
      if (boss && this.spent >= (c.kind === 'core' ? CFG.bombMost : HOW.firePart)) continue;
      if (boss) this.spent += dmg;
      g.shotDir.copy(this.face);
      const { x, y, z } = c.pos;
      g.asBomb(() => g.smite(c, x, y, z, -this.face.x, -this.face.z, dmg));
      g.bay.salvo.fire.add(x + rand(-1, 1), y + rand(-1, 1), z + rand(-1, 1), rand(-3, 3), rand(3, 9), rand(-3, 3), rand(0.3, 0.5), 0.8, rand(1.2, 2), 1);
    }
    const inside = (p: THREE.Vector3) => {
      const d = _b.copy(p).sub(this.mouth).dot(this.face);
      return d > 0 && d < far && _c.copy(this.mouth).addScaledVector(this.jet.aim(d), d).distanceTo(p) < 2.4 + d * HOW.fireWide;
    };
    for (const o of g.drones.orbs.items) if (o.life > 0 && !o.back && o.held === null && inside(o.p)) g.drones.fizz(o);
    for (const q of g.bay.barrels) if (q.alive && inside(q.p)) g.bay.light(q, 0.05);
    for (const h of g.bay.shells) if (h.hp > 0 && inside(h.p)) g.chip(h, 1);
  }

  /* ---------- every frame ---------- */
  /** In the game's own fixed steps. */
  step(dt: number) {
    for (const a of this.greats) if (a.life > 0) this.soar(a, dt);
  }
  update(dt: number, playing: boolean) {
    const g = this.game;
    this.dive(dt, playing);
    for (const q of this.rings) {
      q.age += dt;
      q.p.addScaledVector(q.v, dt);
    }
    while (this.rings.length && this.rings[0].age > (this.rings[0].wide ? 0.75 : 0.5)) this.rings.shift();
    this.breathe(dt, playing);
    if (this.slowT > 0) {
      this.slowT = playing ? this.slowT - dt : 0;
      if (this.slowT <= 0 && playing) g.audio.slow(false); // when the run has just ended, its own slow motion has the sound
    } else this.slowT = Math.max(-99, this.slowT - dt);
    this.slowed = damp(this.slowed, this.slowT > 0 ? 1 : 0, this.slowT > 0 ? 12 : 5, dt);
    if (this.slowT > 0) {
      // dust hangs still in the air, and the ship flies through it
      const { pos: p, vel: v } = g.skiff;
      for (let i = 0; i < 2; i++) {
        const k = rand(0.3, 1.1);
        g.fx.spark(p.x + v.x * k + rand(-16, 16), p.y + v.y * k + rand(-9, 9), p.z + v.z * k + rand(-16, 16), 0, 0, 0, 1, 0.1, 2.4, 2, 1.3, 0, 0);
      }
    }
    for (const a of this.greats) {
      if (a.life > 0) {
        a.body.position.copy(a.p).addScaledVector(a.v, g.acc);
        a.body.quaternion.setFromUnitVectors(Z, _a.copy(a.v).normalize()).multiply(_turn.setFromAxisAngle(Z, a.life * 9));
        const q = a.body.position,
          l = a.trail;
        if (!a.n || (q.x - l[0]) ** 2 + (q.y - l[1]) ** 2 + (q.z - l[2]) ** 2 > 2) {
          l.copyWithin(3, 0, (PATH - 1) * 3);
          q.toArray(l, 0);
          a.n = Math.min(a.n + 1, PATH);
        }
      } else if (a.n) a.n--;
    }
  }
  /** A boom: one hard edge with a soft one running after it. A thunder ring is jagged like lightning, and throws spikes out ahead. */
  private hoop(q: Ring, r: Parameters<Ways['trails']>[0]) {
    const k = q.age / (q.wide ? 0.75 : 0.5),
      out = 1 - (1 - k) ** 2.4,
      from = q.wide ? 8 : 4.5, // open from the start, so that the crosshair is never behind it
      left = (1 - k) ** 1.3 * (q.wide ? 0.72 : 0.9),
      flick = Math.floor(q.age * 30), // lightning jumps from one shape to the next
      to = (a: number, R: number, wide: number, hot: number, solid: number) => {
        const c = Math.cos(a) * R,
          n = Math.sin(a) * R;
        r.to(q.p.x + q.u.x * c + q.w.x * n, q.p.y + q.u.y * c + q.w.y * n, q.p.z + q.u.z * c + q.w.z * n, wide, q.wide ? 2.6 : 1.5, q.wide ? 1.9 : 2, q.wide ? 0.75 : 2.2, hot, solid);
      };
    for (const [lag, wide, hot] of [
      [1, 0.5, 1],
      [0.86, 1.5, 0.15],
      [0.7, 0.9, 0],
    ]) {
      r.start(4);
      for (let i = 0; i <= LOOP + 2; i++) {
        const n = i % LOOP,
          tooth = q.wide ? (n % 2 ? 0.045 : -0.03) * (1 + hash2(n, flick) * 1.6) + (n % 6 === 0 ? 0.09 : 0) : Math.sin(n * 1.7 + lag * 9) * 0.012;
        to((n / LOOP) * TAU, (from + ((q.wide ? HOW.ringFar : HOW.boomFar) - from) * out) * lag * (1 + tooth), wide * (q.wide ? 1.5 : 1) * (0.5 + out), hot, left * (hot ? 1 : 0.55));
      }
      r.end();
    }
    if (!q.wide) return;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU,
        R = from + (HOW.ringFar - from) * out;
      r.start(4);
      for (let j = 0; j < 5; j++) to(a + (hash2(i * 5 + j, flick) - 0.5) * 0.09, R * (1.02 + j * 0.085), 0.7 * (1 - j / 5), 1, left);
      r.end();
    }
  }
  /** The great arrow's two ribbons, which wind round the way it came, and the wake. */
  trails(r: { start(cap?: number): void; to(x: number, y: number, z: number, wide: number, r: number, g: number, b: number, hot: number, solid: number): void; end(): void }) {
    for (const a of this.greats) {
      if (a.n < 2) continue;
      for (const s of [0, Math.PI]) {
        r.start();
        for (let i = 0; i < a.n; i++) {
          const k = 1 - i / a.n,
            w = Math.min(1.1, i * 0.3) * (0.4 + k * 0.6),
            t = s + i * 0.7;
          r.to(a.trail[i * 3] + Math.cos(t) * w, a.trail[i * 3 + 1] + Math.sin(t) * w, a.trail[i * 3 + 2] + Math.sin(t) * w * 0.4, 0.2 + 0.6 * k, 0.5 + 1 * k, 0.7 + 0.5 * k, 0.5, k * k, 0.3 + 0.7 * k);
        }
        r.end();
      }
    }
    for (const q of this.rings) this.hoop(q, r);
    // the boom left standing in the air: one broken hoop after another, as wide as it cuts, and a crack that runs through them all
    const l = this.wake;
    for (const q of l) {
      if (q.n % 2 || q.age < 0.22) continue; // the camera has to be past it, or it would ring the ship
      const left = Math.min(1, (1 - q.age / HOW.wakeLife) * 1.5) * Math.min(1, (q.age - 0.22) * 8),
        w = this.gape(q);
      r.start(2.5);
      for (let j = 0; j <= 26; j++) {
        const a = q.n * 1.9 + (j / 26) * 5.4,
          R = w * (1 + (hash2(j, q.n) - 0.5) * 0.16);
        r.to(q.p.x + q.side.x * Math.cos(a) * R, q.p.y + Math.sin(a) * R, q.p.z + q.side.z * Math.cos(a) * R, 0.34, 0.9, 1.9, 2.1, 0.6, left * 0.85);
      }
      r.end();
    }
    for (let i = 1; i < l.length; i++) {
      if (i === 1 || l[i].of !== l[i - 1].of) {
        if (i > 1) r.end();
        r.start(2);
      }
      const q = l[i],
        left = Math.min(1, (1 - q.age / HOW.wakeLife) * 1.5),
        jag = (hash2(i, q.of) - 0.5) * 1.8;
      r.to(q.p.x + q.side.x * jag, q.p.y - 0.5 + (hash2(q.of, i) - 0.5) * 1.4, q.p.z + q.side.z * jag, 0.4, 2, 2.6, 2.6, 1, left);
    }
    if (l.length > 1) r.end();
  }
}
