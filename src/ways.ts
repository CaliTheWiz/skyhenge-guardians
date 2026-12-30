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
     Shadow  What it beats unseen rises on its side: shades.ts
     Spark   Its Dart strikes what it is aimed at, and the next, and the next: all of that is in chain.ts
     Any     power   fire     the Sky Dragon's breath: for crowds
                     sting    the Scorpion's tail, which comes out of the stern for one stab with venom in it: for one big thing
             They have a button of their own, and change nothing else about the ship
   GameManager asks this at the places where each of them matters. In the tutorial every ship flies plain. */
import * as THREE from 'three';
import { CFG, TAU, clamp, damp, hash2, rand } from './config';
import { Torrent } from './torrent';
import { Kindling } from './kindling';
import { Quills } from './quills';
import { Stoop } from './stoop';
import { Swoop } from './swoop';
import { Shades } from './shades';
import { Chain } from './chain';
import { BLOW, Tail, VENOM } from './tail';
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
  // what a freed boss lends: one great moment, and then a long wait
  rest: 75, // seconds from the end of one to the next
  // the Dragon's fire
  fireDraw: 0.7, // seconds it draws in first
  fireFor: 3, // seconds it pours out
  fireFar: 150,
  firePace: 170, // metres a second its front goes
  fireLick: [5, 0.22], // metres past its edge that it reaches out for what it can burn, and how much more for each metre it has gone
  fireEvery: 0.1,
  fireHit: 3, // each time it burns...
  fireCore: 8, // ...and the Titan's core...
  fireMost: 130, // ...up to this much. One big enemy is what the sting is for
  firePart: 36, // the most one of them does to the Dragon's shackles, which is short of breaking one
  // what it leaves burning where it met rock
  pyres: 14,
  pyreFor: 6, // seconds
  pyreWide: 11,
  pyreHit: 1.5,
  pyreGap: 9, // metres from one to the next
  // and what it touched and did not finish burns on
  alightFor: 4, // seconds
  alightHit: 1,
  alightCore: 4,
  // the Scorpion's sting
  stingFar: 85,
  stingWide: 4, // metres to either side of the way it goes
  stingHit: 40,
  stingCore: 110, // with its venom, as much as the biggest bomb does and no more
  stingPart: 26, // and with its venom, short of breaking a shackle
  splash: 15, // metres round its point that the venom flies
  sickFor: 8, // seconds it works
  sickGap: 0.5,
  sickHit: 1.4,
  sickCore: 5,
  sickPart: 0.6,
} as const;

const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _c = new THREE.Vector3(),
  _turn = new THREE.Quaternion(),
  Z = new THREE.Vector3(0, 0, 1);
/** Which tier each way belongs to. */
const TIER: Readonly<Record<WayId, Tier>> = { through: 'dive', shave: 'dive', ring: 'boom', wake: 'boom', loaded: 'strike', great: 'strike', fork: 'dart', static: 'dart', rider: 'chain', rebound: 'chain', toll: 'clap', store: 'clap', stalk: 'hide', double: 'hide', haunt: 'turn', feud: 'turn', guard: 'rise', wraith: 'rise' };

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
  /** The breath: a stream that bends as the ship turns. Whatever it leaves burning is of the same fire. */
  private readonly jet: Torrent;
  /** Seconds into a breath, or below 0. */
  private burning = -1;
  private burnT = 0;
  /** Seconds until it has drawn in enough to let go. */
  private drawT = 0;
  /** What this breath has done to the Titan's core and to the nearest shackle. */
  private spent = 0;
  private quiet: (() => void) | null = null;
  /** Where it is still burning, oldest first. */
  private readonly pyres: { readonly p: THREE.Vector3; left: number }[] = [];
  private pyreT = 0;
  /** The sting: seconds into the blow or below 0, whether it is in, what it is meant for and where that is, and who has its venom. */
  private readonly tail: Tail;
  private stabT = -1;
  private stuck = false;
  private mark: Target | null = null;
  private readonly spot = new THREE.Vector3();
  private readonly stern = new THREE.Vector3();
  private readonly sick = new Map<Target, number>();
  private sickT = 0;
  /** What it set alight, and for how much longer. */
  private readonly alight = new Map<Target, number>();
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
  readonly chain: Chain;
  readonly shades: Shades;
  readonly quills: Quills;
  readonly swoop: Swoop;
  readonly stoop: Stoop;
  private readonly kindling: Kindling;

  constructor(
    scene: THREE.Scene,
    private readonly game: GameManager,
  ) {
    this.jet = new Torrent(scene, [10, 26], 240);
    this.tail = new Tail(scene);
    this.chain = new Chain(game, id => this.has(id));
    this.kindling = new Kindling(scene, game);
    this.quills = new Quills(scene, game, this.kindling);
    this.swoop = new Swoop(game, this.kindling);
    this.stoop = new Stoop(game, this.kindling);
    this.shades = new Shades(scene, game, id => this.has(id));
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
    this.chain.reset();
    this.shades.reset();
    this.quills.clear();
    this.swoop.clear();
    this.stoop.clear();
    this.kindling.clear();
    this.jet.clear();
    this.slowT = -9;
    this.slowed = this.mach = this.loadT = this.loadK = 0;
    this.over = false;
    this.wake.length = this.rings.length = this.pyres.length = 0;
    this.cuts.clear();
    this.alight.clear();
    this.sick.clear();
    this.stabT = -1;
    this.tail.hide();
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
        g.fx.spark(p.x + d.x * 8 + x * r, p.y + d.y * 8 + y * r, p.z + d.z * 8 + z * r, v.x * 0.72 + x * 9, v.y * 0.72 + y * 9, v.z * 0.72 + z * 9, 0.2, 0.05, ...this.own(2.1, 0.45), 0, 0);
      }
      if (this.mach >= 1 && (!this.over || (this.wide && this.beatT <= 0))) {
        this.boom(this.over);
        this.over = true;
        this.beatT = HOW.ringGap;
      }
    } else {
      this.mach = Math.max(0, this.mach - dt / HOW.machOut);
      if (this.over && playing && !s.dead) {
        if (this.has('great')) this.loose();
        this.stoop.letGo();
      }
      this.over = false;
    }
    s.brink = this.mach;
    this.tear(dt, on && this.over && this.has('wake'));
    this.stoop.drive(dt, on, this.mach, this.over);
  }
  /** The boom goes far, and again and again. */
  private get wide() {
    return this.has('ring') || this.stoop.has('ram', 2);
  }
  /** Through the sound barrier: a disc of cloud snaps open just ahead of the nose, square to the way the ship is going. Ahead,
      because round the hull it would sweep through the view. */
  private boom(again: boolean) {
    const g = this.game,
      { pos: p, vel: v } = g.skiff,
      wide = this.wide,
      R = wide ? HOW.ringFar : HOW.boomFar,
      d = _a.copy(v).normalize(),
      u = _b.set(d.z, 0, -d.x).normalize(),
      w = _c.crossVectors(d, u),
      n = this.stoop.has('ram') ? 20 : wide ? 84 : 44;
    this.dives += again ? 0 : 1;
    if (this.stoop.has('ram')) this.stoop.crown(R);
    else this.rings.push({ p: p.clone().addScaledVector(d, 12), v: v.clone().multiplyScalar(1.12), u: u.clone(), w: w.clone(), wide, age: 0 });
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
      if (i % 2 || tooth > 1) g.fx.spark(p.x + d.x * 12 + x * 5, p.y + d.y * 12 + y * 5, p.z + d.z * 12 + z * 5, x * out * 1.25 + v.x * 1.25, y * out * 1.25 + v.y * 1.25, z * out * 1.25 + v.z * 1.25, 0.3, tooth > 1 ? 0.16 : 0.08, ...(wide ? ([2.9, 2.4, 1.3] as const) : this.own(2.7, 0.3)), 0, 2);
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
  /** Something was beaten. */
  fell(c: Target) {
    this.shades.fell(c);
  }
  /** A bolt as it leaves the gun. */
  loaded(b: Bolt) {
    const k = this.load;
    this.quills.loose(b, 0);
    if (b.quill || k < 0.08) return;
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
  /** The ship's own colour, this bright, and this far toward white. */
  private own(bright: number, pale = 0): readonly [number, number, number] {
    const { glow } = this.game.skiff.st,
      top = Math.max(...glow),
      c = (i: number) => bright * (pale + ((1 - pale) * glow[i]) / top);
    return [c(0), c(1), c(2)];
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
    return this.game.skiff.boosting && (this.has('through') || this.stoop.has('ram'));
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
    g.rig.punch(6);
    if (this.stoop.has('ram')) return this.stoop.broke(at);
    g.audio.sonicBoom();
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
    const slip = this.stoop.has('slip');
    if ((!this.has('shave') && !slip) || this.slowT > -HOW.shaveRest) return;
    this.slowT = HOW.shaveFor;
    if (g.skiff.boosting) this.mach = 1; // it goes through the barrier there and then
    g.skiff.boost = g.skiff.st.cell;
    g.audio.shaved(HOW.shaveFor);
    if (slip) this.stoop.shaved(o);
    else g.fx.shock(o.p.x, o.p.y, o.p.z, 5, 0.5, 2.2, 1.9, 1.2, false);
  }
  /** How fast everything but the ship and its own shots runs. */
  get tempo() {
    return this.slowT > 0 ? HOW.shaveSlow : 1;
  }

  /* ---------- what a freed boss lends ---------- */
  /** The button was pressed: whichever is carried begins, if it has had its rest. */
  private call(playing: boolean) {
    const g = this.game;
    if (!playing || g.skiff.dead || g.powerBuffer <= 0 || !g.shop.power || this.using !== null) return;
    g.powerBuffer = 0;
    if (g.powerT > 0) {
      g.audio.empty();
      g.hud.dry(true);
    } else if (g.shop.power === 'fire') {
      this.drawT = HOW.fireDraw;
      g.audio.inhale(HOW.fireDraw);
    } else {
      this.stabT = 0;
      this.stuck = false;
      this.mark = g.lock?.alive ? g.lock : null;
      g.audio.tailOut(BLOW.up);
    }
  }

  /* ---------- the Dragon's fire ---------- */
  /** How much is left of the power being used, for the button's gauge, or null when none is. */
  get using() {
    if (this.stabT >= 0) return clamp(1 - this.stabT / BLOW.end, 0, 1);
    return this.drawT > 0 ? 1 : this.burning >= 0 ? clamp(1 - this.burning / HOW.fireFor, 0, 1) : null;
  }
  /** The mouth shuts. Its sound dies away and what has left it flies on. */
  private hush() {
    this.quiet?.();
    this.quiet = null;
    this.burning = -1;
    this.drawT = 0;
    this.jet.stop();
  }
  private breathe(dt: number, playing: boolean) {
    const g = this.game,
      s = g.skiff,
      { vel } = s;
    this.mouth.copy(s.muzzle[0]).add(s.muzzle[1]).multiplyScalar(0.5);
    g.aimFrom(this.mouth, _a);
    this.mouth.addScaledVector(_a, 1.5);
    if (this.drawT > 0) {
      this.face.copy(_a);
      if (!playing || s.dead) this.hush();
      else this.draw(dt);
    }
    if (this.burning >= 0) {
      // the head that breathes it is the ship: the stream swings after the crosshair and bends as it goes
      this.face.lerp(_a, 1 - Math.exp(-9 * dt)).normalize();
      this.burning += dt;
      this.burnT -= dt;
      const run = this.burning * HOW.firePace,
        far = Math.min(run, g.world.span(this.mouth, this.face, HOW.fireFar));
      // burning scraps fly out of the sides of it
      const v = rand(90, 170);
      g.fx.spark(this.mouth.x, this.mouth.y, this.mouth.z, this.face.x * v + vel.x + rand(-26, 26), this.face.y * v + vel.y + rand(-22, 26), this.face.z * v + vel.z + rand(-26, 26), rand(0.5, 1), rand(0.12, 0.3), 3.6, 1.6, 0.4, 8, 0.6);
      if (this.burnT <= 0) {
        this.burnT = HOW.fireEvery;
        this.scorch(far);
        g.rig.shake(0.1);
      }
      if (far < HOW.fireFar - 3 && run > far) {
        // it bursts against rock, spreads over it, and stays burning there
        _b.copy(this.mouth).addScaledVector(this.face, far - 1);
        this.jet.meets(far, _c.set(-this.face.x, 0.3, -this.face.z).normalize());
        if (!this.pyres.some(q => q.p.distanceToSquared(_b) < HOW.pyreGap ** 2)) {
          if (this.pyres.length >= HOW.pyres) this.pyres.shift();
          this.pyres.push({ p: _b.clone(), left: HOW.pyreFor });
        }
      } else this.jet.meets(Infinity);
      if (this.burning >= HOW.fireFor || !playing || s.dead) {
        g.powerT = HOW.rest;
        this.hush();
      }
    }
    this.smoulder(dt, playing);
    g.rig.perch = +(this.drawT > 0 || this.burning >= 0);
    this.jet.blaze.share = g.fx.density;
    this.jet.update(dt, this.mouth, this.face);
  }
  /** Drawing in: light and burning scraps stream into the nose from all round, faster and faster, and then it lets go. */
  private draw(dt: number) {
    const g = this.game,
      { vel } = g.skiff,
      k = 1 - this.drawT / HOW.fireDraw,
      m = this.mouth;
    for (let i = 0; i < 4; i++) {
      const life = rand(0.2, 0.34);
      _b.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(7, 13)).addScaledVector(this.face, rand(5, 14));
      g.fx.spark(m.x + _b.x, m.y + _b.y, m.z + _b.z, vel.x - _b.x / life, vel.y - _b.y / life, vel.z - _b.z / life, life, 0.08 + k * 0.14, 3.4, 1.5 + k, 0.4 + k * 0.6, 0, 0);
    }
    this.jet.blaze.add(m.x, m.y, m.z, vel.x, vel.y, vel.z, 0.16, 0.4 + k, 0.5 + k * 1.6, 1.2);
    if ((this.drawT -= dt) > 0) return;
    this.drawT = this.burnT = this.spent = this.burning = 0;
    this.quiet = g.audio.flame();
    this.jet.start(this.face, HOW.fireFar, HOW.firePace);
    g.rig.shake(0.7);
    g.rig.punch(11);
    g.fx.flash(m.x + this.face.x * 6, m.y + this.face.y * 6, m.z + this.face.z * 6, 13, 0.25, 3.4, 1.8, 0.6);
  }
  /** What it left burning. */
  private smoulder(dt: number, playing: boolean) {
    const g = this.game,
      l = this.pyres;
    if (!l.length && !this.alight.size) return;
    this.pyreT -= dt;
    const bite = playing && this.pyreT <= 0;
    if (bite) this.pyreT = 0.3;
    for (const q of l) {
      q.left -= dt;
      const k = Math.min(1, q.left / 1.5);
      this.jet.blaze.cling(dt, q.p, 6, k);
      if (Math.random() < dt * 9) g.fx.spark(q.p.x + rand(-7, 7), q.p.y, q.p.z + rand(-7, 7), rand(-4, 4), rand(8, 22), rand(-4, 4), rand(0.6, 1.2), rand(0.1, 0.2), 3.4, 1.4, 0.3, -4, 0.6);
    }
    for (const [c, left] of [...this.alight]) {
      if (!c.alive || left <= 0) {
        this.alight.delete(c);
        continue;
      }
      this.alight.set(c, left - dt);
      const r = Math.min(4, Math.sqrt(g.reachOf(c))),
        { x, y, z } = c.pos;
      this.jet.blaze.cling(dt, c.pos, r, Math.min(1, left));
      if (!bite || (c.kind === 'core' && this.spent >= HOW.fireMost)) continue;
      const dmg = c.kind === 'core' ? HOW.alightCore : HOW.alightHit;
      if (c.kind === 'core') this.spent += dmg;
      g.shotDir.set(0, -1, 0);
      g.smite(c, x, y, z, 0, 0, dmg);
    }
    if (bite)
      for (const c of [...g.targets]) {
        if (!c.alive || c.kind === 'part' || c.kind === 'core' || c.kind === 'gong') continue;
        const q = l.find(p => p.p.distanceTo(c.pos) - Math.sqrt(g.reachOf(c)) < HOW.pyreWide);
        if (!q) continue;
        g.shotDir.copy(c.pos).sub(q.p).normalize();
        const { x, y, z } = c.pos;
        g.smite(c, x, y, z, -g.shotDir.x, -g.shotDir.z, HOW.pyreHit);
      }
    while (l.length && l[0].left <= 0) l.shift();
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
      if (off > this.jet.wide(d) + HOW.fireLick[0] + d * HOW.fireLick[1]) continue;
      hit.push({ c, off });
      if (off > this.jet.wide(d) * 0.6) this.jet.lick(c.pos, Math.max(0, d - 8));
    }
    hit.sort((p, q) => p.off - q.off);
    const part = hit.find(h => h.c.kind === 'part')?.c;
    for (const { c } of hit) {
      if (c.kind === 'part' && c !== part) continue; // one shackle at a time, or a long breath would take all four
      const boss = c.kind === 'core' || c.kind === 'part',
        dmg = c.kind === 'core' ? HOW.fireCore : HOW.fireHit;
      if (boss && this.spent >= (c.kind === 'core' ? HOW.fireMost : HOW.firePart)) continue;
      if (boss) this.spent += dmg;
      if (c.kind !== 'part' && c.kind !== 'gong') this.alight.set(c, HOW.alightFor);
      g.shotDir.copy(this.face);
      const { x, y, z } = c.pos;
      g.asBomb(() => g.smite(c, x, y, z, -this.face.x, -this.face.z, dmg));
    }
    const inside = (p: THREE.Vector3) => {
      const d = _b.copy(p).sub(this.mouth).dot(this.face);
      return d > 0 && d < far && _c.copy(this.mouth).addScaledVector(this.jet.aim(d), d).distanceTo(p) < this.jet.wide(d) + HOW.fireLick[0] + d * HOW.fireLick[1];
    };
    for (const o of g.drones.orbs.items) if (o.life > 0 && !o.back && o.held === null && inside(o.p)) g.drones.fizz(o);
    for (const q of g.bay.barrels) if (q.alive && inside(q.p)) g.bay.light(q, 0.05);
    for (const h of g.bay.shells) if (h.hp > 0 && inside(h.p)) g.chip(h, 1);
  }

  /* ---------- the Scorpion's sting ---------- */
  private stab(dt: number, playing: boolean) {
    if (this.stabT < 0) return;
    const g = this.game,
      s = g.skiff,
      t = (this.stabT += dt),
      d = _a.copy(g.rig.aim).normalize(),
      side = _b.set(-d.z, 0, d.x).normalize(),
      up = _c.crossVectors(side, d).applyAxisAngle(d, s.over);
    if (!playing || s.dead || t >= BLOW.end) {
      this.stabT = -1;
      this.tail.hide();
      g.powerT = HOW.rest;
      return;
    }
    this.stern.copy(s.vent[0]).add(s.vent[1]).multiplyScalar(0.5);
    if (!this.stuck) {
      // it goes for what is under the crosshair, and for as long as it has not struck it follows that
      if (!this.mark?.alive) this.mark = g.lock?.alive ? g.lock : null;
      const c = this.mark;
      if (c && c.pos.distanceTo(this.stern) < HOW.stingFar + Math.sqrt(g.reachOf(c))) this.spot.copy(c.pos);
      else this.spot.copy(s.pos).addScaledVector(d, g.world.span(s.pos, d, HOW.stingFar));
    } else if (this.mark?.alive) this.spot.copy(this.mark.pos);
    this.tail.pose(t, this.stern, d, up, this.spot, clamp(g.camera.aspect, 0.42, 1));
    if (t >= BLOW.hit && !this.stuck) this.pierced();
    if (this.stuck && t < BLOW.stay) {
      // venom wells up round the wound and runs off it
      const { x, y, z } = this.tail.tip,
        [r, k, b] = VENOM;
      g.fx.spark(x, y, z, rand(-15, 15), rand(-4, 20), rand(-15, 15), rand(0.4, 0.8), rand(0.14, 0.3), r, k, b, 26, 0.6);
    }
  }
  /** It is in. */
  private pierced() {
    const g = this.game,
      from = this.stern.clone(),
      at = this.spot.clone(),
      way = at.clone().sub(from),
      L = way.length(),
      [r, k, b] = VENOM;
    this.stuck = true;
    way.divideScalar(Math.max(L, 1e-3));
    g.audio.tailHit(at.x, at.z);
    g.rig.shake(0.8);
    g.rig.punch(9);
    g.hitstop = Math.max(g.hitstop, CFG.hitstop * 2.2);
    g.fx.flash(at.x, at.y, at.z, 13, 0.22, r, k, b);
    g.fx.shock(at.x, at.y, at.z, HOW.splash, 0.45, r, k, b, false);
    for (let i = 0; i < 48; i++) {
      // the splash goes on past what it hit, in a fan
      _b.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(8, 30)).addScaledVector(way, rand(4, 34));
      if (i % 2) g.fx.puff(at.x, at.y, at.z, _b.x, _b.y, _b.z, rand(0.8, 1.7), rand(2.6, 5.4), 0.24, 0.8, 0.06);
      g.fx.spark(at.x, at.y, at.z, _b.x * 1.5, _b.y * 1.5 + 8, _b.z * 1.5, rand(0.5, 1.1), rand(0.16, 0.36), r, k, b, 30, 0.5);
    }
    let part: Target | null = null;
    for (const c of g.targets) if (c.alive && c.kind === 'part' && (!part || c.pos.distanceToSquared(at) < part.pos.distanceToSquared(at))) part = c;
    for (const c of [...g.targets]) {
      if (!c.alive || (c.kind === 'part' && c !== part)) continue;
      const size = Math.sqrt(g.reachOf(c)),
        on = clamp(_b.copy(c.pos).sub(from).dot(way), 0, L),
        hit = c === this.mark || _b.copy(from).addScaledVector(way, on).distanceTo(c.pos) - size < HOW.stingWide,
        near = c.pos.distanceTo(at) - size < HOW.splash;
      if ((hit || near) && c.kind !== 'gong') this.sick.set(c, HOW.sickFor);
      if (!hit) continue;
      g.shotDir.copy(way);
      const { x, y, z } = c.pos;
      g.asBomb(() => g.smite(c, x, y, z, -way.x, -way.z, c.kind === 'core' ? HOW.stingCore : c.kind === 'part' ? HOW.stingPart : HOW.stingHit));
    }
    this.sickT = HOW.sickGap;
  }
  /** Its venom at work in whatever has it. */
  private ail(dt: number, playing: boolean) {
    if (!this.sick.size) return;
    const g = this.game,
      bite = playing && (this.sickT -= dt) <= 0,
      [r, k, b] = VENOM;
    if (bite) this.sickT = HOW.sickGap;
    for (const [c, left] of [...this.sick]) {
      if (!c.alive || left <= 0) {
        this.sick.delete(c);
        continue;
      }
      this.sick.set(c, left - dt);
      const R = Math.min(5, Math.sqrt(g.reachOf(c))),
        { x, y, z } = c.pos;
      if (Math.random() < dt * 26) g.fx.spark(x + rand(-R, R) * 0.7, y + rand(-R, R) * 0.5, z + rand(-R, R) * 0.7, rand(-2, 2), rand(-1, 3), rand(-2, 2), rand(0.5, 0.9), rand(0.16, 0.34), r, k, b, 16, 0.6);
      if (Math.random() < dt * 7) g.fx.puff(x + rand(-R, R) * 0.5, y, z + rand(-R, R) * 0.5, rand(-2, 2), rand(3, 7), rand(-2, 2), rand(0.7, 1.2), R * rand(0.4, 0.7), 0.16, 0.5, 0.05);
      if (!bite) continue;
      g.shotDir.set(0, -1, 0);
      g.asBomb(() => g.smite(c, x, y, z, 0, 0, c.kind === 'core' ? HOW.sickCore : c.kind === 'part' ? HOW.sickPart : HOW.sickHit));
    }
  }

  /* ---------- every frame ---------- */
  /** In the game's own fixed steps. */
  step(dt: number) {
    for (const a of this.greats) if (a.life > 0) this.soar(a, dt);
    this.swoop.step(dt);
    this.stoop.step(dt);
  }
  /** What the Arrow's upgraded gun, bomb and boost look like now. `ahead` is the unspent part of a step. */
  paint(ahead: number) {
    this.kindling.draw(() => {
      this.quills.draw(ahead);
      this.swoop.draw(ahead);
      this.stoop.draw();
    });
  }
  update(dt: number, playing: boolean) {
    const g = this.game;
    this.dive(dt, playing);
    this.chain.update(dt, playing);
    this.shades.update(dt, playing);
    this.quills.update(dt, playing);
    this.swoop.update(dt);
    this.stoop.update(dt);
    this.kindling.update(dt);
    for (const q of this.rings) {
      q.age += dt;
      q.p.addScaledVector(q.v, dt);
    }
    while (this.rings.length && this.rings[0].age > (this.rings[0].wide ? 0.75 : 0.5)) this.rings.shift();
    this.call(playing);
    this.breathe(dt, playing);
    this.stab(dt, playing);
    this.ail(dt, playing);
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
      tone = q.wide ? ([2.6, 1.9, 0.75] as const) : this.own(2.2, 0.4), // the thunder ring is gold, whatever flies it
      flick = Math.floor(q.age * 30), // lightning jumps from one shape to the next
      to = (a: number, R: number, wide: number, hot: number, solid: number) => {
        const c = Math.cos(a) * R,
          n = Math.sin(a) * R;
        r.to(q.p.x + q.u.x * c + q.w.x * n, q.p.y + q.u.y * c + q.w.y * n, q.p.z + q.u.z * c + q.w.z * n, wide, ...tone, hot, solid);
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
  /** The great arrow's two ribbons, which wind round the way it came, the wake, the Spark's net, and the shades. */
  trails(r: { start(cap?: number): void; to(x: number, y: number, z: number, wide: number, r: number, g: number, b: number, hot: number, solid: number): void; end(): void }) {
    this.shades.trails(r);
    this.quills.trails(r);
    this.swoop.trails(r);
    for (const a of this.greats) {
      if (a.n < 2) continue;
      for (const s of [0, Math.PI]) {
        r.start();
        for (let i = 0; i < a.n; i++) {
          const k = 1 - i / a.n,
            w = Math.min(1.1, i * 0.3) * (0.4 + k * 0.6),
            t = s + i * 0.7;
          r.to(a.trail[i * 3] + Math.cos(t) * w, a.trail[i * 3 + 1] + Math.sin(t) * w, a.trail[i * 3 + 2] + Math.sin(t) * w * 0.4, 0.2 + 0.6 * k, ...this.own(0.7 + k, 0.2), k * k, 0.3 + 0.7 * k);
        }
        r.end();
      }
    }
    for (const q of this.rings) this.hoop(q, r);
    // the boom left standing in the air: one broken hoop after another, as wide as it cuts, and a crack that runs through them all
    const l = this.wake,
      rim = this.own(2.1, 0.12),
      crack = this.own(2.7, 0.6);
    for (const q of l) {
      if (q.n % 2 || q.age < 0.22) continue; // the camera has to be past it, or it would ring the ship
      const left = Math.min(1, (1 - q.age / HOW.wakeLife) * 1.5) * Math.min(1, (q.age - 0.22) * 8),
        w = this.gape(q);
      r.start(2.5);
      for (let j = 0; j <= 26; j++) {
        const a = q.n * 1.9 + (j / 26) * 5.4,
          R = w * (1 + (hash2(j, q.n) - 0.5) * 0.16);
        r.to(q.p.x + q.side.x * Math.cos(a) * R, q.p.y + Math.sin(a) * R, q.p.z + q.side.z * Math.cos(a) * R, 0.34, ...rim, 0.6, left * 0.85);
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
      r.to(q.p.x + q.side.x * jag, q.p.y - 0.5 + (hash2(q.of, i) - 0.5) * 1.4, q.p.z + q.side.z * jag, 0.4, ...crack, 1, left);
    }
    if (l.length > 1) r.end();
  }
}
