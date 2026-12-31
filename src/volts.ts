/* SKYHENGE GUARDIANS / volts.ts
   The Spark's gun as it is upgraded: two ways to go, each with three levels, all of it quick green lightning (levin.ts).
     tree   1  a stinger that hits jumps on to one more enemy
            2  to two
            3  and from each of those to two more, so that one hit lights up everybody about
     blitz  1  the fifth stinger in an enemy sends a bolt right through it, whatever plate or shield it has
            2  the bolt turns round behind it and goes through again
            3  five times from every side, and what does it is a little dragonfly
   The stingers are the pool's own and fly as they always did, so no level lands later than the one before. */
import * as THREE from 'three';
import { clamp, rand } from './config';
import { Levin } from './levin';
import type { Flier } from './levin';
import type { GameManager } from './main';
import type { Target } from './types';

export interface Charge {
  readonly way: 'tree' | 'blitz';
  readonly level: 1 | 2 | 3;
}
export const VOLT = {
  // from one to the next
  far: 26, // metres, from the edge of one to the edge of the next
  jump: 0.5, // of what the stinger did
  twig: 0.35, // and once more from there
  // through and through
  through: [2, 1.2, 0.7, 0.7, 0.7], // each time it goes through
  beyond: 13, // metres it goes on past it
  beat: 0.07, // seconds from one time to the next
  beside: 0.5, // what somebody else in its way gets of that
  wide: 2, // metres to either side of it
  // big things take less of all this, and a shackle less again
  big: 0.6,
  part: 0.4,
} as const;
interface Pass {
  readonly c: Target;
  /** Its corners, each past the enemy on the other side from the one before. */
  readonly at: THREE.Vector3[];
  readonly done: Set<Target>;
  n: number;
  t: number;
  readonly flier: Flier | null;
}
const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _f = new THREE.Vector3(),
  _u = new THREE.Vector3(),
  _w = new THREE.Vector3(),
  big = (c: Target) => c.kind === 'core' || c.kind === 'part' || c.kind === 'node' || c.kind === 'crystal' || c.kind === 'fox' || (c.kind === 'sand' && c.role === 'boss');

export class Volts {
  arm: Charge | null = null;
  readonly levin: Levin;
  private readonly passes: Pass[] = [];
  private readonly ids = new WeakMap<Target, number>();
  private id = 0;
  private quiet = 0;

  constructor(private readonly game: GameManager) {
    this.levin = new Levin(game);
  }
  fit(arm: Charge | null) {
    this.arm = arm;
  }
  /** The gun this ship fires now, or null for the plain one. The tutorial is flown plain. */
  get on(): Charge | null {
    const g = this.game;
    return this.arm && !g.below && g.skiff.st.gun === 'sting' ? this.arm : null;
  }
  clear() {
    this.passes.length = 0;
    this.levin.clear();
  }
  private reach(c: Target) {
    return Math.sqrt(this.game.reachOf(c));
  }
  /** Whether lightning may find its way there by itself. Shackles are broken by whoever aims at them. */
  private open(c: Target) {
    return c.alive && c.kind !== 'gong' && c.kind !== 'seal' && c.kind !== 'part' && !('turned' in c && c.turned > 0);
  }
  private hurt(c: Target, dmg: number, d: THREE.Vector3) {
    const g = this.game,
      { x, y, z } = c.pos;
    // it is lightning: a plate in front does not stop it
    if ('face' in c) g.shotDir.copy(c.face as THREE.Vector3);
    else g.shotDir.copy(d);
    g.smite(c, x, y, z, -g.shotDir.x, -g.shotDir.z, dmg * g.skiff.st.dmg * (c.kind === 'part' ? VOLT.part : big(c) ? VOLT.big : 1));
  }
  private name(a: Target, b: Target) {
    const of = (c: Target) => this.ids.get(c) ?? (this.ids.set(c, ++this.id), this.id);
    return `${of(a)}-${of(b)}`;
  }

  /* ---------- from one to the next ---------- */
  /** The nearest to `c` that nobody has been to yet. */
  private near(c: Target, been: Set<Target>): Target | null {
    const near = this.game.targets.filter(o => !been.has(o) && this.open(o) && o.pos.distanceTo(c.pos) - this.reach(o) - this.reach(c) < VOLT.far).sort((a, b) => a.pos.distanceToSquared(c.pos) - b.pos.distanceToSquared(c.pos));
    return near.find(o => this.game.world.spots(c.pos, o.pos)) ?? null;
  }
  /** A stinger went into something. */
  met(c: Target) {
    const arm = this.on,
      g = this.game;
    if (arm?.way !== 'tree' || c.kind === 'gong' || c.kind === 'seal') return;
    const been = new Set<Target>([c]),
      legs: [Target, Target, number][] = [];
    const grow = (a: Target, n: number, hit: number) => {
      const to: Target[] = [];
      for (let i = 0; i < n; i++) {
        const b = this.near(a, been);
        if (!b) break;
        been.add(b);
        to.push(b);
        legs.push([a, b, hit]);
      }
      return to;
    };
    const first = grow(c, arm.level > 1 ? 2 : 1, VOLT.jump),
      last = arm.level > 2 ? first.flatMap(o => grow(o, 2, VOLT.twig)) : [];
    if (!legs.length) return;
    for (const [a, b, hit] of legs) {
      const thick = hit === VOLT.jump;
      this.levin.strike({ from: a.pos, to: b.pos, wide: (thick ? 0.42 : 0.32) + arm.level * 0.06, stray: 0.11, forks: arm.level, name: this.name(a, b) });
      this.shower(b.pos, 2 + arm.level);
      this.hurt(b, hit, _a.copy(b.pos).sub(a.pos).normalize());
    }
    // the ends of the tree reach on into the air
    if (arm.level > 2)
      for (const o of last.length ? last : first)
        for (let i = 0; i < 2; i++) {
          _a.copy(o.pos).sub(c.pos).normalize().multiplyScalar(rand(6, 11));
          this.levin.strike({ from: o.pos, to: o.pos.clone().add(_a).add(_b.set(rand(-5, 5), rand(-4, 6), rand(-5, 5))), wide: 0.26, life: 0.15, stray: 0.16, forks: 1, point: true, name: `${this.name(o, o)}${i}` });
        }
    if (this.quiet <= 0) {
      this.quiet = 0.09;
      g.audio.forked(c.pos.x, c.pos.z, legs.length);
    }
  }
  /** Sparks that drip from where it lands. */
  private shower(p: THREE.Vector3, n: number, pace = 13) {
    for (let i = 0; i < n; i++) this.game.fx.spark(p.x + rand(-1, 1), p.y + rand(-1, 1), p.z + rand(-1, 1), rand(-pace, pace), rand(-pace * 0.3, pace), rand(-pace, pace), rand(0.25, 0.6), rand(0.07, 0.15), 1, 3.3, 0.7, 26, 0.8);
  }

  /* ---------- through and through ---------- */
  /** The fifth stinger went in. */
  fifth(c: Target) {
    const arm = this.on,
      g = this.game;
    if (arm?.way !== 'blitz' || !c.alive || c.kind === 'gong' || c.kind === 'seal') return;
    const s = g.skiff,
      R = this.reach(c) + VOLT.beyond,
      n = [1, 2, 5][arm.level - 1],
      flip = rand() < 0.5 ? -1 : 1;
    _f.copy(c.pos).sub(s.pos).normalize();
    _u.set(-_f.z, 0, _f.x).normalize();
    _w.crossVectors(_u, _f);
    const at = [s.pos.clone().addScaledVector(_f, 9)];
    for (let i = 0; i < n; i++) {
      // straight on past it at first, then back and forth, a little further round each time: the corners of a star
      const a = 0.75 + i * Math.PI * 0.8;
      at.push(c.pos.clone().addScaledVector(_u, Math.cos(a) * R * flip).addScaledVector(_w, Math.sin(a) * R).addScaledVector(_f, i ? (i % 2 ? -5 : 5) : R * 0.8));
    }
    this.passes.push({ c, at, done: new Set([c]), n: 0, t: 0, flier: arm.level > 2 ? { p: at[0].clone(), d: _f.clone(), size: 4.6, lit: 0 } : null });
    this.step(0);
  }
  /** The bolt goes through once more. */
  private pierce(o: Pass) {
    const g = this.game,
      { c } = o,
      a = o.at[o.n],
      b = o.at[o.n + 1],
      d = _b.copy(b).sub(a),
      L = d.length(),
      way = d.divideScalar(L).clone(),
      dmg = VOLT.through[o.n] / g.skiff.st.dmg;
    // it bends at the enemy, so that it always goes through the very middle
    const mid = c.pos;
    this.levin.strike({ from: a, to: mid, wide: 0.46, life: 0.3, stray: 0.05, forks: 2, run: VOLT.beat * 0.4 });
    this.levin.strike({ from: mid, to: b, wide: 0.46, life: 0.34, stray: 0.06, forks: 2, run: VOLT.beat * 0.8, point: true });
    for (const q of [...g.targets]) {
      if (o.done.has(q) || !this.open(q)) continue;
      const k = clamp(_a.copy(q.pos).sub(a).dot(way), 0, L);
      if (_a.copy(a).addScaledVector(way, k).distanceTo(q.pos) > this.reach(q) + VOLT.wide) continue;
      o.done.add(q);
      this.hurt(q, dmg * VOLT.beside, way);
    }
    this.shower(c.pos, 7, 24);
    g.fx.flash(c.pos.x, c.pos.y, c.pos.z, 3.2, 0.09, 1, 2.9, 0.7);
    g.bay.salvo.crackle(c.pos, this.reach(c) + 0.4, 3, 0.2);
    g.audio.zapped(c.pos.x, c.pos.z, o.n);
    if (!o.n) g.rig.shake(0.08);
    if (c.alive) this.hurt(c, dmg, way);
  }
  private step(dt: number) {
    for (let i = this.passes.length - 1; i >= 0; i--) {
      const o = this.passes[i],
        end = (o.at.length - 1) * VOLT.beat;
      while (o.n < o.at.length - 1 && o.t >= o.n * VOLT.beat) {
        this.pierce(o);
        o.n++;
      }
      o.t += dt;
      if (!o.flier) {
        if (o.t > end) this.passes.splice(i, 1);
        continue;
      }
      // where the dragonfly is: along its way, and at the end of it off and up and out
      const f = o.flier,
        left = o.t - end;
      if (left > 0.3) {
        this.passes.splice(i, 1);
        continue;
      }
      if (left < 0) {
        const n = Math.min(o.at.length - 2, Math.floor(o.t / VOLT.beat)),
          k = o.t / VOLT.beat - n;
        f.d.copy(o.at[n + 1]).sub(o.at[n]).normalize();
        // by way of the enemy, as its bolt goes
        if (k < 0.5) f.p.copy(o.at[n]).lerp(o.c.pos, k * 2);
        else f.p.copy(o.c.pos).lerp(o.at[n + 1], k * 2 - 1);
        f.lit = 1;
      } else {
        // it hangs there for a blink, so that it can be seen, and is gone
        const go = Math.max(0, left - 0.16);
        f.d.lerp(_a.set(0, 1, 0).addScaledVector(this.game.rig.sight(), 0.3), 1 - Math.exp(-20 * dt)).normalize();
        f.p.addScaledVector(f.d, go * 700 * dt);
        f.lit = 1 - go / 0.14;
      }
    }
  }

  /* ---------- every frame ---------- */
  update(dt: number) {
    this.quiet -= dt;
    this.levin.update(dt);
    if (this.passes.length) this.step(dt);
  }
  /** The list of what has wings now, begun anew with its own. */
  fliers(): Flier[] {
    const all = this.levin.fliers;
    all.length = 0;
    for (const o of this.passes) if (o.flier) all.push(o.flier);
    return all;
  }
}
