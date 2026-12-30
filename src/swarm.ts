/* SKYHENGE GUARDIANS / swarm.ts
   The Spark's sparks. Every hop of its Dart leaves one hanging where the ship was, and those that are near each other are joined by
   lightning that burns whatever touches it: a few hops plant a net. That much is in every Spark, and all it can be given comes out of it:
     swarm  hatch  what you beat leaves a spark where it fell
            cling  they land on enemies and ride them, so the net goes where the enemies go
     net    hold   what is caught can neither move nor shoot, and shots stop at the lines
            tow    it flies on both sides of the ship, to be swept through things
     storm  rods   the Storm strikes every spark at once
            wire   a shot that meets a line runs along it and out at the enemies nearby
   ways.ts owns one of these and says which of them are in use. */
import * as THREE from 'three';
import { TAU, clamp, hash2, rand } from './config';
import { PropBatch, weld } from './world';
import type { GameManager } from './main';
import type { Prop } from './world';
import type { WayId } from './upgrades';
import type { Bolt, Target } from './types';

export const NET = {
  most: 8,
  lasts: 6, // seconds a spark hangs before it comes back
  far: 40, // metres between two that still join
  lines: 12, // the most there are at once
  bite: 0.3, // seconds between one burn and the next on the same enemy
  hit: 1.3,
  bossHit: 0.6, // share of any of this that a boss takes
  wide: 1.2, // metres from a line at which it burns
  // from what you beat
  hatchLasts: 9,
  hatchFar: 110,
  // riding
  clingFar: 45, // metres a spark will go to land on something
  clingFor: 2.6, // seconds it rides before it comes back to the ship, if the net is towed
  // caught
  holdFor: 0.8,
  // towed
  towMost: 6,
  towLasts: 9,
  towIn: 9, // metres from the ship to the first on each side, and from each to the next
  towStep: 8,
  towWide: 2.6, // it is swept past them in a blink, so it catches a little more
  // struck
  rodWide: 12,
  rodHit: 7,
  rodCore: 14,
  rodMost: 84, // the most one bomb's strikes do to a boss's core...
  rodPart: 16, // ...and to one of the Dragon's shackles, which is short of breaking one
  // shot
  wireWide: 1.7,
  wireFar: 36,
  wireHit: 1.5, // how much harder a stinger is once it has been through the net
  wireEach: 3, // towed, the ship is part of the net: one shot in so many goes through it
} as const;

const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _c = new THREE.Vector3(),
  _f = new THREE.Vector3(),
  _r = new THREE.Vector3(),
  _u = new THREE.Vector3(),
  UP = new THREE.Vector3(0, 1, 0);

interface Spark {
  readonly p: THREE.Vector3;
  readonly body: Prop;
  /** Which one it is, counted from the first: the older go first. */
  n: number;
  /** Seconds left, and since it came. */
  life: number;
  age: number;
  /** What it rides or is on its way to, and for how long it has. */
  on: Target | null;
  rode: number;
  landed: boolean;
  /** On its way back to the ship. */
  home: boolean;
}
interface Line {
  readonly a: THREE.Vector3;
  readonly b: THREE.Vector3;
  /** Says how it is bent, and stays the same while it lasts. */
  readonly key: number;
}
type Laid = { start(cap?: number): void; to(x: number, y: number, z: number, wide: number, r: number, g: number, b: number, hot: number, solid: number): void; end(): void };

/** One spark: a splinter of crystal with three short blades round its middle. */
const SPLINTER = () => {
  const core = new THREE.OctahedronGeometry(0.42, 0).scale(1, 2.5, 1).toNonIndexed(),
    blades = [0, 1, 2].map(i => new THREE.OctahedronGeometry(0.24, 0).scale(3.4, 0.5, 0.7).translate(0.85, 0, 0).rotateY((i * TAU) / 3).toNonIndexed());
  return weld([core, ...blades].map(g => [g] as const), ['position']);
};
/** The place on a line nearest to `p`, left in `out`. */
const near = (l: Line, p: THREE.Vector3, out: THREE.Vector3) => {
  out.copy(l.b).sub(l.a);
  const k = clamp(_u.copy(p).sub(l.a).dot(out) / Math.max(out.lengthSq(), 1e-4), 0, 1);
  return out.multiplyScalar(k).add(l.a);
};
const boss = (c: Target) => c.kind === 'core' || c.kind === 'part' || (c.kind === 'sand' && c.role === 'boss');

export class Swarm {
  private readonly all: Spark[];
  private lines: Line[] = [];
  private count = 0;
  /** Who was burnt just now, and the seconds until they can be again. */
  private readonly bit = new Map<Target, number>();
  private heardT = 0;
  private joined = 0;
  private fed = 0;

  constructor(
    scene: THREE.Scene,
    private readonly game: GameManager,
    private readonly has: (id: WayId) => boolean,
  ) {
    const batch = new PropBatch(scene, SPLINTER(), new THREE.MeshBasicMaterial({ fog: false }), NET.most, { tint: true });
    this.all = Array.from({ length: NET.most }, () => {
      const body = batch.add();
      body.visible = false;
      return { p: new THREE.Vector3(), body, n: 0, life: 0, age: 0, on: null, rode: 0, landed: false, home: false };
    });
  }
  /** Those that are out and not on their way back. */
  get out() {
    return this.all.filter(q => q.life > 0 && !q.home);
  }
  get strung() {
    return this.lines.length;
  }
  reset() {
    for (const q of this.all) {
      q.life = 0;
      q.body.visible = false;
      q.on = null;
    }
    this.lines = [];
    this.bit.clear();
    this.joined = this.fed = 0;
  }
  private get mine() {
    return !this.game.below && this.game.skiff.st.trick === 'dart';
  }

  /* ---------- where they come from ---------- */
  /** A hop leaves one behind. */
  drop(at: THREE.Vector3) {
    if (this.mine) this.add(at, this.has('tow') ? NET.towLasts : NET.lasts);
  }
  /** Something was beaten there. */
  fell(c: Target) {
    if (!this.mine || !this.has('hatch') || c.pos.distanceTo(this.game.skiff.pos) > NET.hatchFar) return;
    this.add(c.pos, NET.hatchLasts);
    this.game.fx.flash(c.pos.x, c.pos.y, c.pos.z, 5, 0.2, 1, 2.6, 0.5);
  }
  private add(at: THREE.Vector3, lasts: number) {
    const g = this.game,
      out = this.out.sort((p, q) => p.n - q.n);
    if (out.length >= (this.has('tow') ? NET.towMost : NET.most)) out[0].home = true;
    const q = this.all.find(s => s.life <= 0) ?? this.all.reduce((p, s) => (s.n < p.n ? s : p));
    q.p.copy(at);
    q.n = ++this.count;
    q.life = lasts;
    q.age = q.rode = 0;
    q.on = null;
    q.landed = q.home = false;
    q.body.visible = true;
    g.audio.sparkOut(Math.min(this.out.length, NET.most));
  }

  /* ---------- where they are ---------- */
  /** The nearest enemy that a spark could land on and none has. */
  private seat(q: Spark) {
    let best: Target | null = null,
      d: number = NET.clingFar;
    for (const c of this.game.targets) {
      if (!c.alive || c.kind === 'gong' || c.kind === 'fox' || c.kind === 'seal' || c.kind === 'crystal') continue;
      const far = c.pos.distanceTo(q.p);
      if (far < d && !this.all.some(s => s !== q && s.life > 0 && !s.home && s.on === c)) ((d = far), (best = c));
    }
    return best;
  }
  private fly(q: Spark, dt: number, side: number, rank: number) {
    const g = this.game,
      s = g.skiff;
    q.age += dt;
    q.life -= dt;
    if (q.home || q.life < 0.7) {
      // back into the ship it came from
      q.home = true;
      q.life = Math.max(q.life, 0.01);
      q.p.addScaledVector(s.vel, dt).lerp(s.pos, 1 - Math.exp(-7 * dt));
      if (q.p.distanceToSquared(s.pos) < 9 || q.age > 14) {
        q.life = 0;
        q.body.visible = false;
      }
      return;
    }
    const tow = this.has('tow');
    if (this.has('cling')) {
      if (!q.on?.alive) {
        q.landed = false;
        q.on = tow && q.rode > NET.clingFor ? null : this.seat(q);
      } else if (tow && q.rode > NET.clingFor) q.on = null;
    } else q.on = null;
    if (q.on) {
      const r = Math.sqrt(g.reachOf(q.on)) * 0.8 + 0.6,
        t = q.age * 5 + q.n;
      _a.set(Math.cos(t) * r, r * 0.55, Math.sin(t) * r).add(q.on.pos);
      const d = q.p.distanceTo(_a);
      if (q.landed) q.p.copy(_a);
      else if (d < 2.5) {
        q.landed = true;
        g.audio.sparkOn(_a.x, _a.z);
        g.bay.salvo.crackle(q.on.pos, r, 4, 0.3);
      } else q.p.lerp(_a, Math.min(1, (90 * dt) / d));
      q.rode += q.landed ? dt : 0;
    } else if (tow) {
      // on either side of the ship and a little behind it, and later round a turn the further out they are
      _a.copy(s.pos).addScaledVector(_r, side * (NET.towIn + rank * NET.towStep)).addScaledVector(_f, 2 - rank * 3.5);
      _a.y += Math.sin(q.age * 2.4 + q.n) * 0.5 + rank * 0.8;
      q.p.addScaledVector(s.vel, dt).lerp(_a, 1 - Math.exp(-(7 - rank * 1.6) * dt));
      if (q.age > 1) q.rode = Math.max(0, q.rode - dt * 0.8);
    }
  }
  /** Joins those that are near each other, the nearest first. Towed, they make a wing on each side of the ship instead. */
  private string(wings: readonly Spark[][]) {
    const out = this.out,
      s = this.game.skiff,
      lines: Line[] = [];
    if (this.has('tow')) {
      for (const w of wings) {
        let last: { p: THREE.Vector3; n: number } = { p: s.pos, n: 0 };
        for (const q of w) {
          lines.push({ a: last.p, b: q.p, key: last.n * 31 + q.n });
          last = q;
        }
      }
      for (const q of out) if (q.on && q.landed && q.p.distanceTo(s.pos) < NET.far * 1.5) lines.push({ a: s.pos, b: q.p, key: q.n });
    } else {
      const pairs: { l: Line; d: number }[] = [];
      for (const [i, a] of out.entries())
        for (const b of out.slice(i + 1)) {
          const d = a.p.distanceTo(b.p);
          if (d < NET.far) pairs.push({ l: { a: a.p, b: b.p, key: a.n * 31 + b.n }, d });
        }
      pairs.sort((p, q) => p.d - q.d);
      for (const { l } of pairs.slice(0, NET.lines)) lines.push(l);
    }
    if (lines.length > this.joined) this.game.audio.netUp(lines.length);
    this.joined = lines.length;
    this.lines = lines;
  }

  /* ---------- what they do ---------- */
  /** Every step, or a net that flies with the ship would pass through things between one burn and the next. */
  private burn(dt: number) {
    const g = this.game,
      hold = this.has('hold'),
      wide = this.has('tow') ? NET.towWide : NET.wide,
      { pos } = g.skiff;
    this.heardT -= dt;
    for (const [c, t] of this.bit)
      if (t > dt) this.bit.set(c, t - dt);
      else this.bit.delete(c);
    let part: Target | null = null;
    for (const c of g.targets) if (c.alive && c.kind === 'part' && (!part || c.pos.distanceToSquared(pos) < part.pos.distanceToSquared(pos))) part = c;
    for (const c of [...g.targets]) {
      if (!c.alive || c.kind === 'gong' || this.bit.has(c) || (c.kind === 'part' && c !== part)) continue;
      const r = wide + Math.sqrt(g.reachOf(c)),
        l = this.lines.find(q => near(q, c.pos, _a).distanceToSquared(c.pos) < r * r);
      if (l) near(l, c.pos, _a);
      else {
        const q = this.all.find(s => s.life > 0 && !s.home && s.landed && s.on === c);
        if (!q) continue;
        _a.copy(q.p);
      }
      this.bit.set(c, NET.bite);
      const stuck = hold && (c.kind === 'drone' || c.kind === 'flanker' || c.kind === 'turret' || c.kind === 'brute' || (c.kind === 'sand' && c.role === 'mite'));
      if (stuck) c.held = NET.holdFor;
      const { x, y, z } = c.pos;
      g.bay.salvo.crackle(c.pos, Math.min(r, 4), stuck ? 4 : 2, 0.24);
      g.bay.salvo.jolt(_a, c.pos);
      if (this.heardT <= 0) {
        this.heardT = 0.12;
        g.audio.netBite(x, z, stuck);
      }
      g.shotDir.copy(c.pos).sub(_a).normalize();
      g.smite(c, x, y, z, -g.shotDir.x, -g.shotDir.z, NET.hit * (boss(c) ? NET.bossHit : 1));
    }
  }
  /** The Storm went off: lightning comes down on every spark, one after the other, and each of them bursts. */
  struck(more: number) {
    if (!this.mine || !this.has('rods')) return;
    const g = this.game,
      left = { core: NET.rodMost as number, part: NET.rodPart as number };
    for (const [i, q] of this.out.sort((p, s) => p.n - s.n).entries())
      g.bay.later(0.12 + i * 0.09, () => {
        if (q.life <= 0) return;
        const p = q.p.clone();
        q.life = 0;
        q.body.visible = false;
        g.bay.salvo.strike(_a.set(p.x + rand(-16, 16), p.y + 58, p.z + rand(-16, 16)), p, 7, false, true);
        g.bay.salvo.shed(p, NET.rodWide * 0.8, 9);
        g.fx.flash(p.x, p.y, p.z, 8, 0.2, 1.2, 2.8, 0.7);
        g.audio.rod(p.x, p.z, i);
        g.rig.shake(0.12);
        for (const c of [...g.targets]) {
          if (!c.alive || c.kind === 'gong' || c.pos.distanceTo(p) - Math.sqrt(g.reachOf(c)) > NET.rodWide) continue;
          let dmg = (boss(c) && c.kind !== 'part' ? NET.rodCore : NET.rodHit) * more;
          if (boss(c)) {
            const from = c.kind === 'part' ? 'part' : 'core';
            dmg = Math.min(dmg, left[from]);
            left[from] -= dmg;
            if (dmg <= 0) continue;
          }
          g.shotDir.copy(c.pos).sub(p).normalize();
          const { x, y, z } = c.pos;
          g.asBomb(() => g.smite(c, x, y, z, -g.shotDir.x, -g.shotDir.z, dmg));
        }
      });
  }
  /** A stinger on its way from `from` to where it is now. True if a line took it. */
  caught(b: Bolt, from: THREE.Vector3) {
    if (!this.lines.length || !this.mine || !this.has('wire') || this.has('tow')) return false;
    for (const l of this.lines) {
      // where the two pass closest, near enough: the shot's middle against the line, then the line against the shot
      _c.copy(from).add(b.p).multiplyScalar(0.5);
      near(l, _c, _a);
      near({ a: from, b: b.p, key: 0 }, _a, _b);
      if (near(l, _b, _a).distanceToSquared(_b) > NET.wireWide ** 2) continue;
      if (this.shock(_a.clone(), l, b.dmg)) return true;
    }
    return false;
  }
  /** A shot leaves the gun. Towed, the ship is part of the net, so some go into that instead of out of the nose. */
  fired(b: Bolt) {
    if (!this.lines.length || !this.has('wire') || !this.has('tow') || ++this.fed % NET.wireEach) return;
    const l = this.lines[Math.floor(this.fed / NET.wireEach) % this.lines.length];
    if (this.shock(l.b.clone(), l, b.dmg)) b.life = 0;
  }
  /** Runs along a line from `at`, and out of it at the two enemies nearest to that. */
  private shock(at: THREE.Vector3, l: Line, dmg: number) {
    const g = this.game,
      hit = g.targets
        .filter(c => c.alive && c.kind !== 'gong' && near(l, c.pos, _a).distanceTo(c.pos) - Math.sqrt(g.reachOf(c)) < NET.wireFar)
        .sort((p, q) => p.pos.distanceToSquared(at) - q.pos.distanceToSquared(at))
        .slice(0, 2);
    if (!hit.length) return false;
    g.fx.flash(at.x, at.y, at.z, 2.4, 0.1, 1.2, 2.8, 0.7);
    g.audio.netWire(at.x, at.z);
    for (const c of hit) {
      if (!c.alive) continue;
      const out = near(l, c.pos, new THREE.Vector3()),
        { x, y, z } = c.pos;
      g.bay.salvo.jolt(at, out);
      g.bay.salvo.jolt(out, c.pos);
      g.shotDir.copy(c.pos).sub(out).normalize();
      g.smite(c, x, y, z, -g.shotDir.x, -g.shotDir.z, dmg * NET.wireHit * (boss(c) ? NET.bossHit : 1));
      g.sting(c, x, y, z);
    }
    return true;
  }

  /* ---------- every frame ---------- */
  update(dt: number, playing: boolean) {
    const g = this.game;
    if (!this.mine || g.skiff.dead) {
      if (this.all.some(q => q.life > 0)) this.reset();
      return;
    }
    _f.copy(g.rig.aim).normalize();
    _r.set(-_f.z, 0, _f.x).normalize().applyAxisAngle(_f, g.skiff.over);
    const wings: Spark[][] = [[], []],
      tow = this.has('tow');
    for (const q of this.out.sort((p, s) => p.n - s.n)) if (!q.on) wings[wings[0].length > wings[1].length ? 1 : 0].push(q);
    for (const q of this.all) {
      if (q.life <= 0) continue;
      const side = wings[0].includes(q) ? 0 : 1;
      this.fly(q, dt, side ? 1 : -1, Math.max(0, wings[side].indexOf(q)));
      q.body.position.copy(q.p);
      q.body.quaternion.setFromAxisAngle(UP, q.age * 6 + q.n);
      q.body.scale.setScalar((q.on ? 0.8 : 1.1) * Math.min(1, q.age * 6) * (1 + 0.16 * Math.sin(q.age * 21)));
      const [x, y, z] = g.skiff.st.glow,
        k = tow && !q.on ? 0.42 : 1; // beside the ship they are close to the lens, and would drown it in their glow
      q.body.tint.setRGB((0.7 + x) * k, (0.7 + y) * k, (0.6 + z) * k);
    }
    this.string(wings);
    if (playing) this.burn(dt);
    if (this.lines.length && this.has('hold'))
      for (const o of g.drones.orbs.items) if (o.life > 0 && !o.back && o.held === null && this.lines.some(l => near(l, o.p, _a).distanceToSquared(o.p) < 6)) g.drones.fizz(o);
  }
  /** The lines: each a crooked stroke that takes a new shape many times a second, with a thin one wound round it. */
  trails(r: Laid) {
    if (!this.lines.length) return;
    const g = this.game,
      [cr, cg, cb] = g.skiff.st.glow,
      dim = this.has('tow') ? 0.5 : 0.72,
      tick = Math.floor(performance.now() / 55),
      hold = this.has('hold');
    for (const l of this.lines) {
      const d = _f.copy(l.b).sub(l.a),
        L = d.length();
      if (L < 1) continue;
      d.divideScalar(L);
      const u = _r.set(d.z, 0, -d.x);
      if (u.lengthSq() < 1e-4) u.set(1, 0, 0);
      u.normalize();
      const w = _c.crossVectors(d, u),
        n = clamp(Math.round(L / 3), 4, 12),
        strands = hold ? 3 : 2;
      for (let s = 0; s < strands; s++) {
        r.start(2);
        for (let i = 0; i <= n; i++) {
          const k = i / n,
            loose = Math.sin(k * Math.PI) * (0.5 + L * 0.035) * (s ? 1.5 : 1),
            x = (hash2(i + s * 17, l.key + tick) - 0.5) * 2 * loose,
            y = (hash2(i + s * 17 + 50, l.key + tick) - 0.5) * 2 * loose;
          r.to(l.a.x + d.x * L * k + u.x * x + w.x * y, l.a.y + d.y * L * k + u.y * x + w.y * y, l.a.z + d.z * L * k + u.z * x + w.z * y, s ? 0.14 : 0.32, (0.3 + cr) * dim, (0.3 + cg) * dim, (0.25 + cb) * dim, s ? 0.3 : dim, s ? 0.6 : 0.95);
        }
        r.end();
      }
    }
  }
}
