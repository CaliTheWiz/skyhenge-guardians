/* SKYHENGE GUARDIANS / dynamo.ts
   The Spark's bomb as it is upgraded: two ways to go, each with three levels. The Storm bomb goes off just as it does without them, at the
   same moment, and all of this is what comes on top.
     zip     1  the lightning runs back along its chain and strikes everybody once more
             2  and there and back again, each time faster
             3  and it is a little dragonfly, which then goes looking for whoever is left
     charge  1  throwing the bomb charges the ship: for a while each Dart strikes harder and throws lightning into those who stand near
             2  the ship swallows the shots that come close, and each makes the next Dart harder
             3  and it has four wings of lightning, which cut whatever it flies past
   Nothing here comes back to the ship: the dragonfly goes up and away when it is done. It is all drawn by levin.ts. */
import * as THREE from 'three';
import { TAU, harder, rand } from './config';
import type { Flier, Levin } from './levin';
import type { GameManager } from './main';
import type { Target } from './types';

export interface Spool {
  readonly way: 'zip' | 'charge';
  readonly level: 1 | 2 | 3;
}
export const DYNAMO = {
  hit: 9, // what the plain Storm does to each, which the shares below are of
  laps: [0.5, 0.3, 0.25, 0.25],
  lap: [0.42, 0.32, 0.24, 0.17], // seconds at most for each time along the chain...
  leg: 0.055, // ...and for one enemy to the next
  // the dragonfly
  hunts: 6, // enemies it goes for by itself, and one more for each step of the bomb's size
  hunt: 0.8,
  pace: 250, // metres a second
  rest: 0.1, // seconds it hangs over each
  far: 115,
  waits: 1.8, // seconds it looks about when there is nobody
  // the ship
  lasts: 7, // seconds, and more for each step
  longer: 0.8,
  dart: 4,
  spread: [3, 4, 5], // how many more each Dart reaches...
  near: 30, // ...within this many metres
  beside: 4,
  rod: 17, // metres within which a shot is drawn in
  gulp: 0.12, // seconds between two of them, so that a whole volley still gets through
  fed: 1, // harder for each...
  full: 6, // ...up to this
  cut: 1.6, // what the wings do every `beat` to all within `span`
  beat: 0.14,
  span: 13,
  // big things take less, and a shackle next to nothing: no bomb thrown without holding may break one
  big: 0.5,
  part: 0.1,
} as const;

interface Run {
  readonly level: number;
  readonly dmg: number;
  readonly n: number;
  /** Who was struck, in order, and the places where they stood. */
  readonly who: readonly Target[];
  readonly at: readonly THREE.Vector3[];
  lap: number;
  leg: number;
  wait: number;
  /** Where the lightning is. */
  readonly p: THREE.Vector3;
  mode: 'laps' | 'hunt' | 'off';
  readonly flier: Flier | null;
  prey: Target | null;
  /** The end of the trail it draws now. */
  tail: THREE.Vector3 | null;
  left: number;
  idle: number;
  readonly goal: THREE.Vector3;
  readonly met: Map<Target, number>;
}
const _a = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  UP = new THREE.Vector3(0, 1, 0),
  big = (c: Target) => c.kind === 'core' || c.kind === 'node' || c.kind === 'crystal' || c.kind === 'fox' || (c.kind === 'sand' && c.role === 'boss');

export class Dynamo {
  arm: Spool | null = null;
  private readonly runs: Run[] = [];
  /** Seconds the ship is charged for yet, how long that was to start with, and how much harder the shots it swallowed have made the next Dart. */
  left = 0;
  private all = 1;
  fed = 0;
  private gulpT = 0;
  private cutT = 0;
  private arcT = 0;
  private quiet = 0;
  private readonly wings: Flier & { side: THREE.Vector3 } = { p: new THREE.Vector3(), d: new THREE.Vector3(), side: new THREE.Vector3(), size: 0, lit: 0 };

  constructor(
    private readonly game: GameManager,
    private readonly levin: Levin,
  ) {}
  fit(arm: Spool | null) {
    this.arm = arm;
    this.left = 0;
  }
  /** What the bomb of this ship does now, or null for the plain one. The tutorial is flown plain. */
  get on(): Spool | null {
    const g = this.game;
    return this.arm && !g.below && g.skiff.st.bomb === 'storm' ? this.arm : null;
  }
  clear() {
    this.runs.length = this.left = this.fed = this.wings.lit = 0;
  }
  private reach(c: Target) {
    return Math.sqrt(this.game.reachOf(c));
  }
  private open(c: Target) {
    return c.alive && c.kind !== 'gong' && c.kind !== 'seal' && c.kind !== 'part' && !('turned' in c && c.turned > 0);
  }
  private hurt(c: Target, dmg: number, d: THREE.Vector3) {
    const g = this.game,
      { x, y, z } = c.pos;
    g.shotDir.copy(d);
    g.smite(c, x, y, z, -d.x, -d.z, dmg * (c.kind === 'part' ? DYNAMO.part : big(c) ? DYNAMO.big : 1));
  }
  private shower(p: THREE.Vector3, n: number, pace: number) {
    for (let i = 0; i < n; i++) this.game.fx.spark(p.x + rand(-1, 1), p.y + rand(-1, 1), p.z + rand(-1, 1), rand(-pace, pace), rand(-pace * 0.3, pace), rand(-pace, pace), rand(0.25, 0.6), rand(0.07, 0.15), 1, 3.3, 0.7, 26, 0.8);
  }

  /* ---------- along the chain and back ---------- */
  /** The Storm has struck all of these, one after the other. */
  chained(from: THREE.Vector3, who: readonly Target[], n: number) {
    const arm = this.on;
    if (arm?.way !== 'zip' || (!who.length && arm.level < 3)) return;
    const last = who.at(-1)?.pos ?? from;
    this.runs.push({
      level: arm.level,
      dmg: DYNAMO.hit * harder(n),
      n,
      who: [...who],
      at: who.map(c => c.pos.clone()),
      lap: 0,
      leg: 0,
      wait: 0.09, // so that it can be told from the first time
      p: last.clone(),
      mode: who.length ? 'laps' : 'hunt',
      flier: arm.level > 2 ? { p: last.clone(), d: UP.clone(), size: 5, lit: 1 } : null,
      prey: null,
      tail: null,
      left: DYNAMO.hunts + n,
      idle: 0,
      goal: last.clone(),
      met: new Map(),
    });
  }
  /** From where it is to there. */
  private leap(o: Run, to: THREE.Vector3, sec: number, wide: number) {
    this.levin.strike({ from: o.p.clone(), to: to.clone(), wide, life: 0.3, stray: 0.09, forks: 1, run: Math.min(sec, 0.05) });
    if (o.flier) {
      o.flier.d.copy(to).sub(o.p).normalize();
      o.flier.p.copy(to);
    }
    o.p.copy(to);
  }
  private laps(o: Run, dt: number) {
    const N = o.who.length,
      laps = o.level > 1 ? 4 : 1;
    o.wait -= dt;
    while (o.wait <= 0) {
      if (o.lap >= laps) {
        o.mode = o.level > 2 ? 'hunt' : 'off';
        o.wait = DYNAMO.rest;
        o.goal.copy(o.p);
        return;
      }
      const alone = N < 2,
        legs = alone ? 2 : N - 1,
        sec = Math.min(DYNAMO.leg, DYNAMO.lap[o.lap] / legs);
      // back first, then there: whoever it is at has just been struck. With only one there is, it goes out past it and in again
      const i = alone ? 0 : o.lap % 2 ? o.leg + 1 : N - 2 - o.leg,
        c = o.who[i];
      if (c.alive) o.at[i].copy(c.pos);
      if (alone && !o.leg) {
        const a = 0.75 + o.lap * Math.PI * 0.8;
        _d.copy(o.at[0]).sub(this.game.skiff.pos).setY(0).normalize();
        const R = this.reach(c) + 13;
        this.leap(o, _a.set(-_d.z, 0, _d.x).multiplyScalar(Math.cos(a) * R).add(o.at[0]).setY(o.at[0].y + Math.sin(a) * R), sec, 0.5);
      } else {
        _d.copy(o.at[i]).sub(o.p).normalize();
        this.leap(o, o.at[i], sec, 0.5 + o.lap * 0.05);
        this.land(o, c, o.dmg * DYNAMO.laps[o.lap], o.lap * 2 + Math.floor((o.leg / legs) * 3));
      }
      o.wait += sec;
      if (++o.leg >= legs) {
        o.leg = 0;
        o.lap++;
      }
    }
  }
  private land(o: Run, c: Target, dmg: number, step: number) {
    const g = this.game;
    this.shower(o.p, 4, 15);
    g.fx.flash(o.p.x, o.p.y, o.p.z, 2.6, 0.09, 1, 2.8, 0.7);
    if (this.quiet <= 0) {
      this.quiet = 0.04;
      g.audio.zipped(o.p.x, o.p.z, step);
    }
    if (c.alive) this.hurt(c, dmg, _d.clone());
  }
  private hunt(o: Run, dt: number) {
    const g = this.game,
      f = o.flier!;
    o.wait -= dt;
    if (o.prey && !o.prey.alive) o.prey = null;
    if (o.prey) o.goal.copy(o.prey.pos);
    const far = _d.copy(o.goal).sub(f.p).length(),
      step = DYNAMO.pace * dt;
    if (far > 0.1) _d.divideScalar(far);
    if (o.wait > 0) return;
    if (far > step) {
      f.p.addScaledVector(_d, step);
      f.d.copy(_d);
      o.tail?.copy(f.p);
      return;
    }
    f.p.copy(o.goal);
    o.tail?.copy(f.p);
    o.tail = null;
    if (o.prey) {
      const c = o.prey;
      o.p.copy(f.p);
      this.land(o, c, o.dmg * DYNAMO.hunt, 8 + (o.left % 3));
      g.bay.salvo.crackle(c.pos, this.reach(c) + 0.4, 3, 0.2);
      o.met.set(c, (o.met.get(c) ?? 0) + 1);
      o.left--;
      o.idle = 0;
      o.wait = DYNAMO.rest;
      o.prey = null;
      return;
    }
    // whoever it has been to least, and of those the nearest
    let least = 1e9;
    if (o.left > 0)
      for (const c of g.targets) {
        const been = o.met.get(c) ?? 0,
          D = c.pos.distanceTo(f.p);
        if (!this.open(c) || D > DYNAMO.far || been >= (big(c) ? 2 : 4)) continue;
        const k = D + been * 200;
        if (k < least && g.world.sight(f.p, c.pos)) ((least = k), (o.prey = c));
      }
    const from = f.p.clone();
    if (!o.prey) {
      if (o.left <= 0 || o.idle > DYNAMO.waits) {
        o.mode = 'off';
        o.wait = 0;
        return;
      }
      // it looks about: here, there, and never still
      o.goal.copy(o.p).add(_a.set(rand(-13, 13), rand(-3, 9), rand(-13, 13)));
      o.wait = 0.12;
      o.idle += 0.2;
    }
    // its trail hangs on it as it goes
    o.tail = from.clone();
    this.levin.strike({ from, to: o.tail, wide: o.prey ? 0.5 : 0.22, life: o.prey ? 0.4 : 0.26, stray: 0.07, forks: o.prey ? 2 : 0 });
  }

  /* ---------- the ship ---------- */
  /** A bomb has left the ship. */
  thrown(n: number) {
    if (this.on?.way !== 'charge') return;
    this.left = this.all = DYNAMO.lasts + DYNAMO.longer * n;
    this.fed = 0;
    this.game.audio.chargedUp(this.on.level);
    this.arcT = 0;
    this.burst(this.game.skiff.pos, 6, 7, 0.12);
  }
  /** Thick lightning out of a point on every side, but for upward, where the crosshair is. */
  private burst(p: THREE.Vector3, n: number, far: number, wide = 0.4) {
    const turn = rand(TAU);
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * TAU,
        R = far * rand(0.7, 1.1);
      this.levin.strike({ from: p, to: p.clone().add(_a.set(Math.cos(a) * R, rand(-0.5, 0.1) * far, Math.sin(a) * R)), wide, life: 0.26, stray: 0.13, forks: 2, run: 0.04, point: true });
    }
  }
  /** A Dart has struck. */
  dashed(c: Target, p: THREE.Vector3, d: THREE.Vector3) {
    const arm = this.on,
      g = this.game;
    if (arm?.way !== 'charge' || this.left <= 0) return;
    const more = DYNAMO.dart + this.fed;
    this.fed = 0;
    this.burst(p, 5, 13);
    this.shower(p, 14, 26);
    g.audio.forked(p.x, p.z, 5);
    const near = g.targets.filter(o => o !== c && this.open(o) && o.pos.distanceTo(p) - this.reach(o) < DYNAMO.near && g.world.spots(p, o.pos));
    near.sort((a, b) => a.pos.distanceToSquared(p) - b.pos.distanceToSquared(p));
    for (const o of near.slice(0, DYNAMO.spread[arm.level - 1])) {
      this.levin.strike({ from: p, to: o.pos, wide: 0.55, life: 0.32, stray: 0.1, forks: 2, run: 0.04 });
      this.shower(o.pos, 5, 15);
      this.hurt(o, DYNAMO.beside, _a.copy(o.pos).sub(p).normalize().clone());
    }
    if (c.alive) this.hurt(c, more, d);
  }
  private charged(dt: number, level: number) {
    const g = this.game,
      s = g.skiff;
    this.left -= dt;
    // it spits out of the hull to both sides and below, less and less as it runs out
    this.arcT -= dt;
    if (this.arcT <= 0) {
      this.arcT = 0.07 + 0.09 * (1 - this.left / this.all);
      const R = rand(2.6, 4) + level * 0.3,
        a = rand(-0.5, Math.PI + 0.5); // below, and out to the sides
      _a.set(Math.cos(a) * R, -Math.sin(a) * R * 0.7, rand(-3, 3)).applyQuaternion(s.root.getWorldQuaternion(_q));
      this.levin.strike({ from: s.pos, to: s.pos.clone().add(_a), wide: 0.07, life: 0.15, stray: 0.16, forks: 1, point: true });
    }
    this.gulpT -= dt;
    if (level > 1 && this.gulpT <= 0)
      for (const o of g.drones.orbs.items) {
        if (o.life <= 0 || o.back || o.held !== null || o.p.distanceTo(s.pos) > DYNAMO.rod) continue;
        this.gulpT = DYNAMO.gulp;
        this.fed = Math.min(DYNAMO.full, this.fed + DYNAMO.fed);
        this.levin.strike({ from: s.pos, to: o.p.clone(), wide: 0.2, life: 0.24, stray: 0.12, forks: 2 });
        g.fx.flash(o.p.x, o.p.y, o.p.z, 3, 0.1, 1, 2.9, 0.7);
        this.shower(o.p, 7, 18);
        g.audio.swallowed(o.p.x, o.p.z, this.fed);
        g.drones.fizz(o);
        break;
      }
    this.cutT -= dt;
    if (level < 3 || this.cutT > 0) return;
    this.cutT = DYNAMO.beat;
    let cut = 0;
    for (const c of [...g.targets]) {
      if (!this.open(c) || c.pos.distanceTo(s.pos) - this.reach(c) > DYNAMO.span) continue;
      cut++;
      this.levin.strike({ from: s.pos, to: c.pos, wide: 0.22, life: 0.18, stray: 0.14, forks: 2 });
      this.shower(c.pos, 3, 18);
      this.hurt(c, DYNAMO.cut, _a.copy(c.pos).sub(s.pos).normalize().clone());
    }
    if (cut) g.audio.buzzed(s.pos.x, s.pos.z);
  }

  /* ---------- every frame ---------- */
  update(dt: number) {
    this.quiet -= dt;
    for (let i = this.runs.length - 1; i >= 0; i--) {
      const o = this.runs[i];
      if (o.mode === 'laps') this.laps(o, dt);
      else if (o.mode === 'hunt') this.hunt(o, dt);
      else {
        // up and away
        const f = o.flier;
        o.wait += dt;
        if (!f || o.wait > 0.34) {
          this.runs.splice(i, 1);
          continue;
        }
        if (o.wait <= dt) this.levin.strike({ from: f.p.clone(), to: f.p, wide: 0.4, life: 0.34, stray: 0.05, forks: 0 });
        f.d.copy(UP);
        f.p.addScaledVector(f.d, 330 * dt);
        f.lit = 1 - o.wait / 0.34;
      }
    }
    const arm = this.on,
      w = this.wings;
    if (this.left > 0 && (arm?.way !== 'charge' || this.game.skiff.dead)) this.left = 0;
    if (this.left > 0) this.charged(dt, arm!.level);
    const open = this.left > 0 && arm!.level > 2;
    w.lit += ((open ? Math.min(1, 0.35 + this.left / 2) : 0) - w.lit) * Math.min(1, dt * 14);
    if (!open && w.lit < 0.02) w.lit = 0;
  }
  /** What of it has wings. */
  fly(all: Flier[]) {
    for (const o of this.runs) if (o.flier) all.push(o.flier);
    const w = this.wings;
    if (w.lit <= 0) return;
    const s = this.game.skiff;
    s.root.getWorldQuaternion(_q);
    w.p.copy(s.pos);
    w.d.set(0, 1, 0).applyQuaternion(_q);
    w.side.set(1, 0, 0).applyQuaternion(_q);
    w.size = 4.6 * (0.6 + 0.4 * w.lit);
    all.push(w);
  }
}
