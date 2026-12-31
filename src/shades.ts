/* SKYHENGE GUARDIANS / shades.ts
   What the Shadow makes of its enemies. What it beats while they can't see it rises again as a shade and fights on its side: that much
   is in every Shadow, whose Blink leaves them shooting at a decoy. All it can be given comes out of that:
     hide   stalk   a while without a shot and it is gone from sight, until its next Lance, which then hits far harder
            double  the decoy stays longer and fires its own Lance with each of yours
     turn   haunt   an enemy that hits the decoy is taken over
            feud    what the Vortex draws in fights itself
     rise   guard   everything beaten rises, flies in line with the ship and fires when it fires
            wraith  everything beaten rises and throws itself at the next enemy
   ways.ts owns one of these and says which of them are in use. An enemy that was taken over is `turned`: it is `held`, so that
   its own mind does nothing, and is moved and fired from here. */
import * as THREE from 'three';
import { TAU, clamp, rand } from './config';
import { M, PropBatch } from './world';
import { carving, mask } from './titan';
import { blade, sides } from './yard';
import type { GameManager } from './main';
import type { Prop } from './world';
import type { WayId } from './upgrades';
import type { Target } from './types';

export const DARK = {
  most: 6,
  grace: 0.6, // seconds after the ship is seen again in which what it beats still rises
  // a shade by itself
  lone: 2, // the most there are, plain
  lasts: 8,
  gap: 1.1, // seconds between two of its shots
  hit: 2,
  far: 95, // metres it will go from the ship for something to fight
  pace: 62,
  bossHit: 0.5, // share of any of this that a boss takes
  // in line with the ship
  guardMost: 4,
  guardLasts: 16,
  guardHit: 5, // with a full Lance
  // thrown
  wraithPace: 84,
  wraithWaits: 6, // seconds it stays by the ship when there is nobody to go for
  burst: 11,
  burstHit: 7,
  // out of sight
  stalkIn: 1.9, // seconds without a shot
  stalkHit: 2.2, // how much harder the Lance out of the dark is...
  stalkMost: 35, // ...but on a shackle no more than this, which is short of breaking one
  stalkWide: 1.5,
  // the decoy
  doubleLasts: 5,
  doubleHit: 0.6,
  // taken over
  hauntFor: 8,
  hauntMost: 3,
  hauntNear: 6, // of the decoy
  hauntLasts: 4, // the decoy then
  feudFor: 6,
  turnGap: 0.85,
  turnHit: 2,
  turnFar: 100,
  spent: 6, // what being let go of costs it
} as const;

const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _f = new THREE.Vector3(),
  _r = new THREE.Vector3(),
  _u = new THREE.Vector3(),
  _m = new THREE.Matrix4(),
  O = new THREE.Vector3(),
  UP = new THREE.Vector3(0, 1, 0);
type Laid = { start(cap?: number): void; to(x: number, y: number, z: number, wide: number, r: number, g: number, b: number, hot: number, solid: number): void; end(): void };
/** An enemy that can be taken over. */
type Host = Extract<Target, { turned: number }>;
interface Shade {
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  readonly face: THREE.Vector3;
  readonly body: Prop;
  n: number;
  life: number;
  age: number;
  cool: number;
  size: number;
  on: Target | null;
}

const boss = (c: Target) => c.kind === 'core' || c.kind === 'part' || (c.kind === 'sand' && c.role === 'boss');
const isHost = (c: Target): c is Host => c.kind === 'drone' || c.kind === 'flanker' || c.kind === 'turret' || c.kind === 'brute';
/** The mask it wore, torn loose, with two long hooks for arms. It is black with the light on it painted in, violet along its top, so that it reads as a thing
    of shadow against any sky. */
const WRAITH = () => {
  const b = carving(90);
  mask(b, M(0, 0, 0.2, 0, 0, 0, 1.35));
  for (const k of sides) {
    blade(b, 2.6, 0.5, 0.16, 0xffffff, M(k * 1.0, 0.25, 0.1, 0.5, k * 0.9, 0), -0.5, 0.3);
    blade(b, 1.7, 0.36, 0.12, 0xffffff, M(k * 0.55, 0.9, -0.1, -0.7, k * 0.35, 0), 0.3, 0.3);
  }
  const g = b.build(),
    n = g.attributes.normal,
    c = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) c.fill(0.025 + 0.5 * Math.max(0, n.getY(i)) ** 4 + 0.16 * Math.max(0, -n.getZ(i)) ** 3 + 0.3 * Math.max(0, n.getZ(i)) ** 6, i * 3, i * 3 + 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
};

export class Shades {
  private readonly all: Shade[];
  private count = 0;
  /** Seconds since the last shot of any kind, and since the enemies last saw the ship. */
  private quiet = 0;
  private seen = 9;
  private dark = false;
  /** Who is taken over, and when each of them fires next. */
  private readonly hosts = new Map<Host, number>();

  constructor(
    scene: THREE.Scene,
    private readonly game: GameManager,
    private readonly has: (id: WayId) => boolean,
  ) {
    const mat = new THREE.MeshBasicMaterial({ fog: false, vertexColors: true, side: THREE.DoubleSide }),
      batch = new PropBatch(scene, WRAITH(), mat, DARK.most, { tint: true });
    this.all = Array.from({ length: DARK.most }, () => {
      const body = batch.add();
      body.visible = false;
      return { p: new THREE.Vector3(), v: new THREE.Vector3(), face: new THREE.Vector3(0, 0, 1), body, n: 0, life: 0, age: 0, cool: 0, size: 1, on: null };
    });
  }
  get out() {
    return this.all.filter(q => q.life > 0);
  }
  /** How many are taken over. */
  get turned() {
    return this.hosts.size;
  }
  /** Gone from sight: nobody knows where the ship is. */
  get unseen() {
    return this.dark;
  }
  reset() {
    for (const q of this.all) {
      q.life = 0;
      q.body.visible = false;
      q.on = null;
    }
    for (const c of this.hosts.keys()) c.turned = 0;
    this.hosts.clear();
    this.quiet = 0;
    this.seen = 9;
    this.show(false);
  }
  private get mine() {
    return !this.game.below && this.game.skiff.st.trick === 'blink';
  }

  /* ---------- out of sight ---------- */
  private show(dark: boolean) {
    if (this.dark === dark) return;
    this.dark = dark;
    this.game.skiff.shroud(dark);
  }
  /** Seconds a decoy lasts, or null for the plain ship's. */
  get lure(): number | null {
    return this.has('double') ? DARK.doubleLasts : this.has('haunt') ? DARK.hauntLasts : null;
  }
  /** A bomb was thrown, which gives it away. */
  heard() {
    this.game.ways.veil.clear();
    this.quiet = 0;
    this.show(false);
  }
  /** The Lance goes off, charged this far. Returns how much harder and wider it is. */
  fired(k: number, power: number, aim: THREE.Vector3) {
    const g = this.game,
      s = g.skiff;
    if (!this.mine) return { hit: 1, wide: 1 };
    const out = this.dark ? { hit: DARK.stalkHit, wide: DARK.stalkWide } : { hit: 1, wide: 1 };
    if (this.dark) {
      // the dark it was in goes forward with the shot
      g.audio.ambush();
      g.rig.punch(6);
      for (let i = 0; i < 26; i++) {
        const a = rand(TAU);
        _u.set(-aim.z, 0, aim.x).normalize().multiplyScalar(Math.cos(a)).addScaledVector(UP, Math.sin(a)).multiplyScalar(rand(4, 9));
        g.fx.spark(s.pos.x + _u.x * 0.6, s.pos.y + _u.y * 0.6, s.pos.z + _u.z * 0.6, aim.x * 120 + _u.x, aim.y * 120 + _u.y, aim.z * 120 + _u.z, rand(0.2, 0.4), rand(0.1, 0.24), 1.6, 0.8, 3.4, 0, 1);
      }
      this.seen = 0;
    }
    this.quiet = 0;
    this.show(false);
    if (this.has('double') && s.lureT > 0) {
      const to = this.mark(aim);
      this.beam(s.lure, to, 0.7 * k, power * DARK.doubleHit);
      s.decoy.lookAt(_a.copy(s.lure).multiplyScalar(2).sub(to)); // a hull faces the other way from what lookAt turns
      g.audio.shadeShot(s.lure.x, s.lure.z, true);
    }
    if (this.has('guard'))
      for (const [i, q] of this.out.entries())
        g.bay.later(0.05 + i * 0.07, () => {
          if (q.life <= 0 || g.skiff.dead) return;
          const to = this.mark(aim);
          q.face.copy(to).sub(q.p).normalize();
          this.beam(q.p, to, 0.45 * k + 0.1, Math.max(1, DARK.guardHit * k * k));
          g.audio.shadeShot(q.p.x, q.p.z, false);
        });
    return out;
  }
  /** Where the ship's own shot is going: its target, or a place far ahead. */
  private mark(aim: THREE.Vector3) {
    const g = this.game;
    return g.lock?.alive ? g.lock.pos.clone() : g.skiff.pos.clone().addScaledVector(aim, 110);
  }
  /** A thin Lance from a friend. It hits the first enemy on the line, and rock stops it. */
  private beam(from: THREE.Vector3, to: THREE.Vector3, k: number, dmg: number, not: Target | null = null) {
    const g = this.game,
      d = _f.copy(to).sub(from),
      far = d.length() + 6;
    d.normalize();
    const L = g.world.span(from, d, far);
    let hit: Target | null = null,
      at = L;
    for (const c of g.targets) {
      if (!c.alive || c === not || c.kind === 'gong') continue;
      const t = clamp(_a.copy(c.pos).sub(from).dot(d), 0, L);
      if (t < at && _a.copy(from).addScaledVector(d, t).distanceTo(c.pos) < Math.sqrt(g.reachOf(c)) + 0.8) ((hit = c), (at = t));
    }
    const end = _b.copy(from).addScaledVector(d, hit ? at : L).clone();
    g.bay.salvo.ray(from, end, k);
    if (!hit) return;
    g.shotDir.copy(d);
    g.smite(hit, end.x, end.y, end.z, -d.x, -d.z, dmg * (boss(hit) ? DARK.bossHit : 1));
  }

  /* ---------- what rises ---------- */
  /** Something was beaten there. */
  fell(c: Target) {
    if (isHost(c)) {
      this.hosts.delete(c);
      c.turned = 0;
    }
    if (!this.mine || this.game.ways.gloom.fell(c)) return;
    const always = this.has('guard') || this.has('wraith');
    if (!always && !(this.dark || this.game.skiff.lureT > 0 || this.seen < DARK.grace)) return;
    if (c.pos.distanceTo(this.game.skiff.pos) > 150) return;
    const at = c.pos.clone(),
      size = c.kind === 'brute' ? 1.2 : c.kind === 'turret' ? 0.95 : 0.8;
    this.game.bay.later(0.35, () => this.rise(at, size));
  }
  private rise(at: THREE.Vector3, size: number) {
    const g = this.game,
      guard = this.has('guard'),
      wraith = this.has('wraith'),
      out = this.out.sort((p, q) => p.n - q.n);
    if (!this.mine || g.skiff.dead) return;
    if (out.length >= (guard ? DARK.guardMost : wraith ? DARK.most : DARK.lone)) this.fade(out[0]);
    const q = this.all.find(s => s.life <= 0);
    if (!q) return;
    q.p.copy(at);
    q.v.set(0, 16, 0);
    q.face.copy(g.rig.sight());
    q.n = ++this.count;
    q.life = guard ? DARK.guardLasts : DARK.lasts;
    q.age = 0;
    q.cool = 0.7;
    q.size = size;
    q.on = null;
    q.body.visible = true;
    g.audio.shadeUp(at.x, at.z);
    // it is drawn up out of where the other fell, in one thin column
    for (let i = 0; i < 22; i++) {
      const a = i * 0.9,
        r = 2.6 * (1 - i / 22) + 0.3;
      g.fx.spark(at.x + Math.cos(a) * r, at.y - 3 + i * 0.12, at.z + Math.sin(a) * r, -Math.sin(a) * 7, rand(8, 20), Math.cos(a) * 7, rand(0.5, 0.9), rand(0.12, 0.26), 1.3, 0.6, 3.2, 0, 1.4);
    }
  }
  private fade(q: Shade) {
    q.life = 0;
    q.body.visible = false;
    for (let i = 0; i < 12; i++) this.game.fx.spark(q.p.x + rand(-1, 1), q.p.y + rand(-1, 1), q.p.z + rand(-1, 1), rand(-4, 4), rand(2, 12), rand(-4, 4), rand(0.4, 0.9), rand(0.1, 0.22), 1.1, 0.55, 2.8, 0, 1.4);
  }
  /** The nearest thing to `p` worth fighting, but for `not` and those already on this side. Enemies come before what does not move, and those
      that `met` counts the fewest times before the rest. */
  foe(p: THREE.Vector3, far: number, not: Target | null = null, all = false, met?: ReadonlyMap<Target, number>) {
    const g = this.game;
    let best: Target | null = null,
      d = met ? 1e9 : far;
    for (const c of g.targets) {
      if (!c.alive || (met && c.pos.distanceTo(p) > far) || c === not || c.kind === 'gong' || c.kind === 'fox' || c.kind === 'seal' || (!all && isHost(c) && c.turned > 0)) continue;
      const q = c.pos.distanceTo(p) * (isHost(c) || c.kind === 'sand' ? 1 : 1.8) + (met?.get(c) ?? 0) * far;
      if (q < d) ((d = q), (best = c));
    }
    return best;
  }
  private fly(q: Shade, dt: number, rank: number, playing: boolean) {
    const g = this.game,
      s = g.skiff,
      guard = this.has('guard'),
      wraith = this.has('wraith');
    q.age += dt;
    q.life -= dt;
    q.cool -= dt;
    if (q.life <= 0) return this.fade(q);
    if (q.age < 0.6) {
      q.p.addScaledVector(q.v, dt);
      q.v.multiplyScalar(Math.exp(-3 * dt));
      return;
    }
    if (!q.on?.alive || (isHost(q.on) && q.on.turned > 0)) q.on = guard ? null : this.foe(q.p, DARK.far);
    const side = rank % 2 ? 1 : -1,
      out = 1 + (rank >> 1);
    if (wraith && q.on) {
      _a.copy(q.on.pos).sub(q.p);
      const D = _a.length();
      q.v.lerp(_a.multiplyScalar(DARK.wraithPace / Math.max(D, 0.1)), 1 - Math.exp(-(2.5 + q.age * 3) * dt));
      q.p.addScaledVector(q.v, dt);
      q.face.copy(q.v).normalize();
      q.life = Math.max(q.life, 1);
      if (playing && D < Math.sqrt(g.reachOf(q.on)) + 2.5) this.burst(q);
      return;
    }
    if (wraith) q.life = Math.min(q.life, DARK.wraithWaits);
    if (guard || !q.on) {
      // in line on both sides of the ship and a little behind
      _a.copy(s.pos).addScaledVector(_r, side * (5 + out * 6.5)).addScaledVector(_f, 14 - out * 2);
      _a.y += 0.6 + Math.sin(q.age * 2.1 + q.n) * 0.7;
      q.p.addScaledVector(s.vel, dt).lerp(_a, 1 - Math.exp(-(4.5 - out * 0.8) * dt));
      q.v.copy(s.vel);
      q.face.lerp(_f, 1 - Math.exp(-5 * dt)).normalize();
      return;
    }
    // by itself it circles whatever it has picked, and shoots at it
    const a = q.age * 1.3 + q.n * 2.1;
    _a.set(Math.cos(a) * 17, 4 + Math.sin(a * 1.7) * 3, Math.sin(a) * 17).add(q.on.pos).sub(q.p);
    const D = _a.length();
    q.v.lerp(_a.multiplyScalar(Math.min(DARK.pace, D * 3) / Math.max(D, 0.1)), 1 - Math.exp(-4 * dt));
    q.p.addScaledVector(q.v, dt);
    q.face.lerp(_b.copy(q.on.pos).sub(q.p).normalize(), 1 - Math.exp(-8 * dt)).normalize();
    if (!playing || q.cool > 0 || q.p.distanceTo(q.on.pos) > 34) return;
    q.cool = DARK.gap;
    this.beam(q.p, q.on.pos, 0.3, DARK.hit);
    g.audio.shadeShot(q.p.x, q.p.z, false);
  }
  /** It throws itself into what it was after and comes apart, as a flat star of black slivers with violet edges. */
  private burst(q: Shade) {
    const g = this.game,
      { x, y, z } = q.p;
    q.life = 0;
    q.body.visible = false;
    g.audio.shadeBurst(x, z);
    g.fx.flash(x, y, z, 7, 0.16, 1.3, 0.7, 3);
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * TAU,
        v = i % 3 ? 26 : 52;
      g.fx.shard(x, y, z, Math.cos(a) * v, rand(-4, 4), Math.sin(a) * v, rand(0.3, 0.55), rand(0.4, 1), 0.3, 0.14, 0.8);
      g.fx.spark(x, y, z, Math.cos(a) * v * 1.5, rand(-6, 6), Math.sin(a) * v * 1.5, rand(0.25, 0.4), 0.18, 1.5, 0.8, 3.4, 0, 2);
    }
    for (const c of [...g.targets]) {
      if (!c.alive || c.kind === 'gong' || (c !== q.on && (c.kind === 'part' || (isHost(c) && c.turned > 0)))) continue;
      if (c !== q.on && c.pos.distanceTo(q.p) - Math.sqrt(g.reachOf(c)) > DARK.burst) continue;
      g.shotDir.copy(c.pos).sub(q.p).normalize();
      g.smite(c, c.pos.x, c.pos.y, c.pos.z, -g.shotDir.x, -g.shotDir.z, DARK.burstHit * (q.size / 0.8) * (boss(c) ? DARK.bossHit : 1));
    }
  }

  /* ---------- who is taken over ---------- */
  private take(c: Host, secs: number, loud: boolean) {
    const g = this.game;
    if (!c.turned) {
      this.hosts.set(c, rand(0.25, 0.6));
      if (loud) g.audio.turned(c.pos.x, c.pos.z);
      g.fx.flash(c.pos.x, c.pos.y, c.pos.z, 6, 0.2, 1.3, 0.6, 3);
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * TAU;
        g.fx.spark(c.pos.x + Math.cos(a) * 5, c.pos.y + rand(-2, 2), c.pos.z + Math.sin(a) * 5, -Math.cos(a) * 16 - Math.sin(a) * 12, 0, -Math.sin(a) * 16 + Math.cos(a) * 12, 0.34, 0.2, 1.4, 0.7, 3.4, 0, 0.5);
      }
    }
    c.turned = Math.max(c.turned, secs);
  }
  /** The Vortex has hold of it. */
  drawn(c: Target) {
    if (this.mine && this.has('feud') && isHost(c)) this.take(c, DARK.feudFor, !c.turned && this.hosts.size < 2);
  }
  /** An enemy's shot spent itself on the decoy. */
  fooled(c: Target | null) {
    if (!this.mine || !this.has('haunt') || !c?.alive || !isHost(c) || c.turned > 0 || this.hosts.size >= DARK.hauntMost) return;
    this.take(c, DARK.hauntFor, true);
    this.game.bay.salvo.ray(_a.copy(this.game.skiff.lure), _b.copy(c.pos), 0.4); // it goes back up the way the shot came
  }
  /** How near a shot has to pass to be spent on the decoy, squared. */
  get draws() {
    return this.has('haunt') ? DARK.hauntNear ** 2 : 9;
  }
  private lead(c: Host, dt: number, playing: boolean) {
    const g = this.game;
    c.turned -= dt;
    if (!c.alive || c.turned <= 0) {
      this.hosts.delete(c);
      c.turned = 0;
      if (!c.alive || !playing) return;
      // what drove it goes out of it, and takes most of it along
      const { x, y, z } = c.pos;
      g.shotDir.set(0, 1, 0);
      g.smite(c, x, y, z, 0, 0, DARK.spent);
      return;
    }
    c.held = 0.2; // its own mind does nothing meanwhile
    const feud = this.has('feud'),
      on = this.foe(c.pos, DARK.turnFar, c, feud) ?? null;
    if (!on) return;
    _u.copy(on.pos).sub(c.pos);
    const D = _u.length();
    _u.divideScalar(Math.max(D, 0.1));
    if (c.kind === 'drone') c.grp.quaternion.slerp(_q.setFromRotationMatrix(_m.lookAt(on.pos, c.pos, UP)), 1 - Math.exp(-7 * dt));
    else c.face.lerp(_u, 1 - Math.exp(-6 * dt)).normalize();
    if (c.kind !== 'turret' && D > 24) {
      const v = Math.min(c.kind === 'brute' ? 11 : 30, (D - 20) * 2) * dt;
      _a.copy(c.pos).addScaledVector(_u, v);
      if (!g.world.solid(_a.x, _a.y, _a.z)) c.pos.copy(_a);
    }
    const cool = this.hosts.get(c)! - dt;
    this.hosts.set(c, cool);
    if (!playing || cool > 0) return;
    this.hosts.set(c, DARK.turnGap * rand(0.85, 1.2));
    const from = _r2.copy(c.pos).addScaledVector(_u, 2);
    this.beam(from, on.pos, 0.35, DARK.turnHit * (c.kind === 'brute' ? 2 : 1), c);
    g.audio.shadeShot(c.pos.x, c.pos.z, false);
  }

  /* ---------- every frame ---------- */
  update(dt: number, playing: boolean) {
    const g = this.game,
      s = g.skiff;
    if (!this.mine || s.dead) {
      if (this.dark || this.hosts.size || this.all.some(q => q.life > 0)) this.reset();
      return;
    }
    this.quiet = playing ? this.quiet + dt : 0;
    if (this.has('stalk') && playing && this.quiet > DARK.stalkIn && !this.dark) {
      this.show(true);
      g.audio.unseen();
      g.fx.flash(s.pos.x, s.pos.y, s.pos.z, 4, 0.2, 0.5, 0.25, 1.3);
    }
    this.seen = this.dark || s.lureT > 0 ? 0 : this.seen + dt;
    for (const c of [...this.hosts.keys()]) this.lead(c, dt, playing);
    _f.copy(g.rig.aim).normalize();
    _r.set(-_f.z, 0, _f.x).normalize().applyAxisAngle(_f, s.over);
    const [x, y, z] = s.st.glow;
    for (const [i, q] of this.out.sort((p, t) => p.n - t.n).entries()) {
      _f.copy(g.rig.aim).normalize(); // a shot fired on the way uses it too
      this.fly(q, dt, i, playing);
      if (q.life <= 0) continue;
      const come = Math.min(1, q.age * 1.8),
        go = Math.min(1, q.life * 1.2);
      q.body.position.copy(q.p);
      q.body.quaternion.setFromRotationMatrix(_m.lookAt(q.face, O, UP));
      q.body.scale.set(q.size * come, q.size * (2 - come), q.size * come);
      const k = 0.62 * go * (0.85 + 0.15 * Math.sin(q.age * 13 + q.n));
      q.body.tint.setRGB((0.35 + x) * k, (0.3 + y) * k, (0.4 + z) * k);
    }
  }
  /** Each shade's cloak: seven tatters that hang back from its shoulders. And over who is taken over, a crown of violet light. */
  trails(r: Laid) {
    const [cr, cg, cb] = this.game.skiff.st.glow,
      t = performance.now() / 1000;
    for (const q of this.out) {
      const f = q.face,
        side = _r2.set(f.z, 0, -f.x).normalize(),
        go = Math.min(1, q.life * 1.2) * Math.min(1, q.age * 1.8);
      for (let i = -3; i <= 3; i++) {
        r.start(2);
        for (let j = 0; j <= 7; j++) {
          const k = j / 7,
            sway = Math.sin(t * 5 - j * 0.8 + i * 1.3 + q.n) * k * 0.9,
            out = i * (0.36 + k * 0.2) + sway;
          r.to(q.p.x + side.x * out * q.size - f.x * k * 5.5, q.p.y + (0.5 - Math.abs(i) * 0.1 - k * (1.5 + Math.abs(i) * 0.3)) * q.size, q.p.z + side.z * out * q.size - f.z * k * 5.5, 0.42 * (1 - k) + 0.04, cr * 0.32, cg * 0.28, cb * 0.36, 0, 0.75 * go * (1 - k * 0.7));
        }
        r.end();
      }
    }
    for (const c of this.hosts.keys()) {
      const R = Math.sqrt(this.game.reachOf(c)) * 0.75 + 0.6,
        up = R + 1.4,
        left = Math.min(1, c.turned * 1.5);
      r.start(3);
      for (let i = 0; i <= 24; i++) {
        const a = (i / 24) * TAU + t * 1.6,
          tooth = i % 4 === 0 ? 1.3 : 0;
        r.to(c.pos.x + Math.cos(a) * R, c.pos.y + up + tooth, c.pos.z + Math.sin(a) * R, 0.16, cr * 0.8, cg * 0.8, cb * 0.8, 0.2, 0.95 * left);
      }
      r.end();
    }
  }
}
const _q = new THREE.Quaternion(),
  _r2 = new THREE.Vector3();
