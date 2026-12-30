/* SKYHENGE GUARDIANS / ways.ts
   What the choices at the forge do in flight (the list and the prices are in upgrades.ts), and the powers that freed bosses lend.
     Arrow   gun    skip    its bolts bounce off rock and enemies, on to the next enemy
                    race    they hit harder and come quicker the faster it flies
             bomb   wing    darts fly beside it, stop shots, and go one by one for whatever it fires at
                    great   one big dart goes through what it hits, turns round and comes back
             move   through its Dive goes straight through enemies and is filled up again by each
                    shave   time slows when a shot just misses it
     Any     bomb   fire    the Sky Dragon's breath, for as long as the bomb button is held
   GameManager asks this at the places where each of them matters. In the tutorial every ship flies plain. */
import * as THREE from 'three';
import { CFG, TAU, clamp, damp, rand } from './config';
import { Jet } from './dragonfire';
import { waysOf } from './upgrades';
import { Fire } from './salvo';
import { PropBatch, weld } from './world';
import type { GameManager } from './main';
import type { Prop } from './world';
import type { Part, WayId } from './upgrades';
import type { Bolt, Missile, PlasmaOrb, Target } from './types';

export const HOW = {
  // bolts that bounce
  skips: 2, // times each may go on
  skipFar: 52, // metres it looks for the next enemy
  skipKeep: 0.6, // share of its force it keeps each time
  skipLife: 0.32, // seconds it flies on
  // bolts that go by speed
  raceFrom: 24, // metres a second at which they start to gain
  raceHit: [0.7, 1.7], // force, slow and in a full Dive
  raceGap: [1.1, 0.74], // time between shots, against the plain gun's
  // darts that fly along
  wingLife: 30, // seconds they stay
  wingGap: 0.16, // seconds from one going to the next
  wingGuard: 15, // metres at which one gives itself up to stop a shot
  // the great arrow
  greatSpeed: 128,
  greatPass: 4, // times it goes through something, and one more for each charge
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
  fireFor: 2.2, // seconds in one breath...
  fireMore: 0.55, // ...and what each charge adds
  fireLeast: 0.4, // a tap breathes this long
  fireFar: 56,
  fireWide: 0.1, // metres it opens for each metre it goes
  fireEvery: 0.1,
  fireHit: 1.6, // each time it burns: a plain breath stays short of breaking one of the Dragon's shackles...
  fireCore: 2.2, // ...and the Titan's core
} as const;

const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _c = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  _turn = new THREE.Quaternion(),
  Z = new THREE.Vector3(0, 0, 1),
  SIDES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1)];
/** Which part of its ship each way belongs to. */
const PART: Readonly<Record<WayId, Part>> = { skip: 'gun', race: 'gun', wing: 'bomb', great: 'bomb', through: 'move', shave: 'move' };

/** The great arrow: a broad barbed head, a shaft, and three long feathers, nose along +z. */
const ARROW = () => {
  const flat = (pts: readonly (readonly [number, number, number])[]) => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)),
    head = [0, 1, 2].map(i => flat([[0, 0, 4.4], [0.95, 0, 1.3], [0, 0, 2], [0, 0, 4.4], [0, 0, 2], [-0.95, 0, 1.3]]).rotateZ((i * Math.PI) / 3)),
    feathers = [0, 1, 2].map(i => flat([[0, 0.1, -1.6], [0, 0.95, -3], [0, 0.95, -4.4], [0, 0.1, -1.6], [0, 0.95, -4.4], [0, 0.1, -3.6]]).rotateZ((i * TAU) / 3)),
    shaft = new THREE.CylinderGeometry(0.1, 0.1, 6, 5).rotateX(Math.PI / 2).toNonIndexed();
  return weld([...head, ...feathers, shaft].map(g => [g] as const), ['position']);
};
const PATH = 26;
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
  /** Seconds into a breath, or below 0; how long this one may last, and the charges in it. */
  private burning = -1;
  private most = 1;
  private charged = 0;
  private burnT = 0;
  /** What this breath has done to the Titan's core and to the nearest shackle. */
  private spent = 0;
  private quiet: (() => void) | null = null;
  private readonly mouth = new THREE.Vector3();
  private readonly face = new THREE.Vector3(0, 0, -1);
  private wasHeld = false;
  /** Seconds of slowed time left, or below 0 the rest before the next. */
  private slowT = -9;
  /** How far the picture has gone over to slowed time, 0 to 1. */
  slowed = 0;
  private goT = 0;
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
    return !g.below && !!waysOf(g.ship, PART[id]) && g.shop.way(g.ship, PART[id]) === id;
  }
  /** The bomb button breathes fire. */
  get fire() {
    return !this.game.below && this.game.shop.power === 'fire';
  }
  reset() {
    this.hush();
    this.jet.clear();
    this.fumes.clear();
    this.slowT = -9;
    this.slowed = this.goT = 0;
    this.wasHeld = false;
    for (const a of this.greats) {
      a.life = a.n = 0;
      a.body.visible = false;
    }
  }

  /* ---------- the gun ---------- */
  /** How far the ship's speed has brought the bolts on, 0 to 1. */
  get racing() {
    const s = this.game.skiff;
    return this.has('race') ? clamp((s.speed - HOW.raceFrom) / (s.st.boost - HOW.raceFrom), 0, 1) : 0;
  }
  /** Seconds between shots, against the plain gun's. */
  get pace() {
    return this.has('race') ? HOW.raceGap[0] + (HOW.raceGap[1] - HOW.raceGap[0]) * this.racing : 1;
  }
  /** A bolt as it leaves the gun. */
  loaded(b: Bolt) {
    b.skips = this.has('skip') ? HOW.skips : 0;
    if (!this.has('race')) return;
    const k = this.racing;
    b.dmg *= HOW.raceHit[0] + (HOW.raceHit[1] - HOW.raceHit[0]) * k;
    b.l *= 1 + k * 1.5;
    b.w *= 1 + k * 0.9;
    if (k > 0.55 && Math.random() < 0.5) {
      // fast enough, each one punches a little ring out of the air as it goes
      const d = _a.copy(b.v).normalize(),
        u = _b.set(d.z, 0, -d.x).normalize(),
        w = _c.crossVectors(d, u),
        v = this.game.skiff.vel;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU,
          x = u.x * Math.cos(a) + w.x * Math.sin(a),
          y = u.y * Math.cos(a) + w.y * Math.sin(a),
          z = u.z * Math.cos(a) + w.z * Math.sin(a);
        this.game.fx.spark(b.p.x + d.x * 6, b.p.y + d.y * 6, b.p.z + d.z * 6, x * 13 + v.x + d.x * 20, y * 13 + v.y + d.y * 20, z * 13 + v.z + d.z * 20, 0.16, 0.06, 1.9, 2.3, 2.3, 0, 3);
      }
    }
  }
  /** A bolt has hit `on`, or rock when that is null, at `at`. If it has a bounce left it goes on: to the nearest enemy it can see from
      there, or off the rock as a ball would. True if it did. */
  bounce(b: Bolt, at: THREE.Vector3, on: Target | null) {
    if (b.skips <= 0) return false;
    const g = this.game,
      sp = b.v.length(),
      out = _c.copy(b.v).multiplyScalar(-1 / sp); // away from what it hit
    if (!on) {
      // which way the rock faces: where there is air round the spot
      _a.set(0, 0, 0);
      for (const s of SIDES) if (!g.world.solid(at.x + s.x * 1.6, at.y + s.y * 1.6, at.z + s.z * 1.6)) _a.add(s);
      if (_a.lengthSq() > 0.1) out.copy(_a.normalize());
    }
    const from = _b.copy(at).addScaledVector(out, on ? 0 : 1.8),
      near = g.targets
        .filter(c => c !== on && c.alive && c.kind !== 'seal' && c.pos.distanceToSquared(from) < HOW.skipFar ** 2)
        .sort((p, q) => p.pos.distanceToSquared(from) - q.pos.distanceToSquared(from))
        .slice(0, 4)
        .find(c => g.world.sight(from, c.pos, 3));
    if (!near && on) return false;
    b.skips--;
    b.on = on;
    b.t = near ?? null;
    b.p.copy(from);
    b.life = HOW.skipLife;
    b.dmg *= HOW.skipKeep;
    if (near) b.v.copy(near.pos).sub(from).normalize().multiplyScalar(sp);
    else b.v.addScaledVector(out, -2 * b.v.dot(out)).setLength(sp);
    g.bolts.warm(b, HOW.skips - b.skips);
    // a little star flat against what it came off, and a ping that climbs with each bounce
    g.fx.flash(at.x, at.y, at.z, 2, 0.1, 2.4, 1.9, 0.7);
    _a.copy(b.v).multiplyScalar(1 / sp);
    for (let i = 0; i < 6; i++) g.fx.spark(at.x, at.y, at.z, _a.x * 30 + rand(-16, 16), _a.y * 30 + rand(-16, 16), _a.z * 30 + rand(-16, 16), rand(0.12, 0.24), 0.08, 3.4, 2.4, 0.7, 6, 2);
    g.audio.skip(at.x, at.z, HOW.skips - b.skips);
    return true;
  }

  /* ---------- the bomb ---------- */
  /** Darts that wait beside the ship. */
  private get wings() {
    return this.game.bay.missiles.items.filter(m => m.life > 0 && m.wing >= 0);
  }
  /** There are darts to send, so the bomb button has something to do whatever its clock says. */
  get waiting() {
    return this.has('wing') && this.game.bay.missiles.items.some(m => m.life > 0 && m.wing >= 0);
  }
  /** The bomb button, for a bomb that is one of these. With darts waiting it sends them all off together. False if there were none. */
  sendAll() {
    const all = this.wings,
      g = this.game;
    if (!all.length) return false;
    const prey = this.prey(g.lock);
    all.forEach((m, i) => this.go(m, prey.length ? prey[i % prey.length] : null));
    g.audio.fan(all.length);
    return true;
  }
  /** Throws whichever bomb the ship has been given, with `n` charges in it. False if it is the plain one. */
  throw(from: THREE.Vector3, dir: THREE.Vector3, target: Target | null, n: number) {
    const g = this.game;
    if (this.has('wing')) {
      const s = g.skiff;
      for (let i = 0; i < CFG.missiles + CFG.missilesMore * n; i++) {
        const m = g.bay.seek(s.pos, s.vel, null, 1 + n * 0.05, HOW.wingLife);
        m.wing = i;
        m.at.set(0, 0, 0);
      }
      g.audio.formUp();
      return true;
    }
    if (!this.has('great')) return false;
    const a = this.greats.find(q => q.life <= 0) ?? this.greats[0];
    a.p.copy(from);
    a.v.copy(dir).multiplyScalar(HOW.greatSpeed);
    a.t = target?.alive ? target : (this.prey(null)[0] ?? null);
    a.life = 5 + n * 0.7;
    a.left = HOW.greatPass + n;
    a.on = a.n = 0;
    a.last = null;
    a.body.visible = true;
    a.body.scale.setScalar(1.5 + n * 0.12);
    g.audio.greatArrow();
    return true;
  }
  /** Enemies ahead of the ship, nearest first, with `first` before all of them. */
  private prey(first: Target | null) {
    const g = this.game,
      { pos } = g.skiff,
      F = g.rig.sight(),
      list = g.targets
        .filter(c => c !== first && c.alive && c.pos.distanceToSquared(pos) < 120 ** 2 && _a.copy(c.pos).sub(pos).normalize().dot(F) > 0.3)
        .sort((p, q) => p.pos.distanceToSquared(pos) - q.pos.distanceToSquared(pos));
    return first?.alive ? [first, ...list] : list;
  }
  /** One dart leaves the ship's side for good, and from here on flies as any seeker does. */
  private go(m: Missile, t: Target | null) {
    const s = this.game.skiff,
      side = m.wing % 2 ? 1 : -1;
    m.wing = -1;
    m.life = 1.9;
    m.n = 0;
    m.t = t;
    m.v.copy(this.game.rig.sight()).multiplyScalar(70).addScaledVector(_a.set(Math.cos(s.yaw), 0, -Math.sin(s.yaw)), side * 26);
    m.v.y += 8;
  }
  /** Holds one dart in its place beside the ship: two lines that rise and sweep back over the wings, clear of the crosshair. */
  escort(m: Missile, dt: number) {
    const s = this.game.skiff,
      row = m.wing >> 1,
      side = m.wing % 2 ? 1 : -1,
      line = row % 4,
      deep = Math.floor(row / 4);
    _a.set(side * (2.6 + line * 0.95), 1.5 + line * 0.42 + deep * 0.9 + Math.sin(m.wing * 1.7 + m.life * 3) * 0.14, -2.4 + line * 0.9);
    m.at.lerp(_a, 1 - Math.exp(-7 * dt));
    m.p.copy(m.at).applyQuaternion(_q.setFromAxisAngle(_b.set(0, 1, 0), s.yaw)).add(s.pos);
    m.v.copy(s.vel);
    m.body.quaternion.setFromUnitVectors(Z, this.game.rig.sight()); // it points where it will go
    if (m.life <= 0 || s.dead) this.game.bay.spend(m);
  }
  /** Sends the next dart after what is being fired at, and one into the way of any shot that has come close. */
  private guard(dt: number, playing: boolean) {
    const g = this.game,
      s = g.skiff;
    this.goT -= dt;
    if (!playing || !this.waiting) return;
    for (const o of g.drones.orbs.items) {
      if (o.life <= 0 || o.back || o.held !== null || o.p.distanceToSquared(s.pos) > HOW.wingGuard ** 2) continue;
      _a.copy(o.v).sub(s.vel);
      if (_a.dot(_b.copy(s.pos).sub(o.p)) <= 0) continue; // it is on its way out
      const m = this.wings.sort((p, q) => p.p.distanceToSquared(o.p) - q.p.distanceToSquared(o.p))[0];
      if (!m) return;
      // a streak from its place to the shot, and both are gone
      const d = _a.copy(o.p).sub(m.p);
      for (let i = 0; i < 10; i++) g.fx.spark(m.p.x + (d.x * i) / 10, m.p.y + (d.y * i) / 10, m.p.z + (d.z * i) / 10, d.x * 2 + s.vel.x * 0.6, d.y * 2, d.z * 2 + s.vel.z * 0.6, 0.12 + i * 0.012, 0.13, 0.8, 3, 2.7, 0, 3);
      g.bay.spend(m);
      m.wing = -1;
      g.bay.salvo.split(o.p, d, 4, 0.9, 7);
      g.audio.seeker(o.p.x, o.p.z);
      g.drones.fizz(o);
    }
    if (!g.inp.fire || !g.lock?.alive || this.goT > 0) return;
    const m = this.wings.sort((p, q) => q.wing - p.wing)[0]; // from the back, so the lines stay whole
    if (!m) return;
    this.goT = HOW.wingGap;
    this.go(m, g.lock);
    g.audio.dartOff();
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

  /* ---------- the move ---------- */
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
    return this.burning >= 0 ? clamp(1 - this.burning / this.most, 0, 1) : null;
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
      held = playing && !s.dead && this.fire && g.bombHeld,
      fresh = held && !this.wasHeld;
    this.wasHeld = held;
    this.mouth.copy(s.muzzle[0]).add(s.muzzle[1]).multiplyScalar(0.5);
    g.aimFrom(this.mouth, _a);
    this.mouth.addScaledVector(_a, 1.5);
    if (this.burning < 0) {
      this.face.copy(_a);
      if (!held || (g.bombT > 0 && !g.charges)) {
        if (fresh) {
          g.audio.empty();
          g.hud.dry();
        }
      } else {
        this.charged = g.charges;
        g.charges = 0;
        this.most = HOW.fireFor + HOW.fireMore * this.charged;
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
      if (this.burning >= this.most || (!held && this.burning > HOW.fireLeast)) {
        // half a breath takes half as long to come back
        g.bombT = s.st.bombCool * clamp(this.burning / this.most, 0.3, 1);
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
        dmg = c.kind === 'core' ? HOW.fireCore * (1 + this.charged * 0.12) : HOW.fireHit;
      if (boss && this.spent >= (c.kind === 'core' ? CFG.bombMost : 60)) continue;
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
    this.guard(dt, playing);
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
  /** The great arrow's two ribbons, which wind round the way it came. */
  trails(r: { start(): void; to(x: number, y: number, z: number, wide: number, r: number, g: number, b: number, hot: number, solid: number): void; end(): void }) {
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
  }
}
