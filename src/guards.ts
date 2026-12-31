/* SKYHENGE GUARDIANS / guards.ts
   What keeps a crystal: two or three of the stone fish of the rivers, larger, going round it like sharks. One at a time leaves the ring for a ship that comes near, with the dart
   that all of its kind have, and goes back. They belong to their crystal: when that breaks they go with it, and until then those that are left stay.
   `new Guards(scene, posts, keep)` takes any list of places. A place may move, as those on the whale do: its `at` and `up` are read every time. */
import * as THREE from 'three';
import { TAU, clamp, damp, rand, smooth } from './config';
import { School } from './pikes';
import type { Pike } from './pikes';
import type { PlayerSkiff } from './entities';
import type { SandMark } from './types';

export interface Post {
  /** Where the crystal is, and which way is clear of whatever it hangs over. */
  readonly at: THREE.Vector3;
  readonly up: THREE.Vector3;
  /** How many keep it. */
  readonly n: number;
  /** How far over it they go round, and how wide. */
  readonly over: number;
  readonly wide: number;
  /** Whether it is still whole. */
  whole(): boolean;
  /** Whether what keeps it can get at a ship there, if anything solid could be between. */
  sees?(p: THREE.Vector3): boolean;
}
export const GUARD = {
  hp: 4,
  size: 3,
  r2: 170,
  shine: 3.2, // out here there is little light but the crystal's
  seen: 1500, // m off a ship at which they are there at all
  near: 260, // m off one of them at which it goes for a ship
  pace: 62, // m/s round the crystal
  rest: [1.5, 2.6], // s between one and the next, at each crystal
} as const;
const V = () => new THREE.Vector3(),
  _x = V(),
  _y = V(),
  _to = V();

export class Guards extends School {
  /** Which crystal each keeps, and seconds until one of those there turns. */
  private readonly of: number[] = [];
  private readonly turnT: number[];
  /** Its crystal has broken, and it goes with it. */
  onGone: (m: SandMark) => void = () => {};

  constructor(
    scene: THREE.Object3D,
    private readonly posts: readonly Post[],
    /** Moves a place out of whatever is solid there. */
    private readonly clear: (p: THREE.Vector3) => void = () => {},
  ) {
    super(scene, posts.reduce((n, p) => n + p.n, 0), GUARD.size, GUARD.r2, GUARD.shine);
    posts.forEach((p, i) => {
      for (let k = 0; k < p.n; k++) this.of.push(i);
    });
    this.turnT = posts.map(() => 1);
  }
  /** All of them at their places. */
  override begin() {
    super.begin();
    this.list.forEach((q, i) => {
      q.mark.hp = GUARD.hp;
      q.mark.hit = 0;
      q.s = this.nth(i) / this.posts[this.of[i]].n;
    });
    this.turnT.fill(1);
  }
  /** Nobody is there. */
  clearOut() {
    super.begin();
    for (const m of this.marks) m.hp = 0;
  }
  /** Which one it is at its crystal. */
  private nth(i: number) {
    return i - this.of.indexOf(this.of[i]);
  }
  /** How many are left at a crystal. */
  at(post: number) {
    return this.marks.filter((m, i) => this.of[i] === post && m.hp > 0).length;
  }
  /** Whether any of them is after a ship. */
  get after() {
    return this.busy;
  }
  /** `tow` is how far the ship was taken along by something larger since the last time. */
  update(dt: number, s: PlayerSkiff, playing: boolean, tow: THREE.Vector3 | null = null) {
    if (!dt) return;
    const far = this.posts.map(p => p.at.distanceTo(s.pos));
    this.list.forEach((q, i) => {
      const m = q.mark,
        k = this.of[i],
        post = this.posts[k];
      if (m.hp <= 0) return;
      if (!post.whole()) {
        const shown = m.alive;
        m.hp = 0;
        this.hide(q);
        if (shown) this.onGone(m);
        return;
      }
      if (far[k] > GUARD.seen && q.mark.pos.distanceTo(s.pos) > GUARD.near) return this.hide(q);
      if (q.mood === 'gone') {
        this.mood(q, 'run');
        m.alive = true;
        this.ring(q, i, m.pos);
        q.dir.copy(_y);
        for (const w of q.was) w.copy(m.pos);
      }
      this.swim(q, i, dt, s, tow);
    });
    if (!playing || s.dead) return;
    this.posts.forEach((post, k) => {
      const mine = this.list.filter((q, i) => this.of[i] === k && q.mark.alive);
      if (!mine.length || mine.some(q => q.mood === 'aim' || q.mood === 'dart')) return;
      const can = mine.filter(q => q.mood === 'run' && q.mark.pos.distanceTo(s.pos) < GUARD.near);
      if (!can.length || post.sees?.(s.pos) === false || (this.turnT[k] -= dt) > 0) return;
      const q = can[(Math.random() * can.length) | 0];
      this.mood(q, 'aim');
      this.onAim(q.mark.pos);
      this.turnT[k] = rand(GUARD.rest[0], GUARD.rest[1]);
    });
  }
  /** Its place in the ring. Leaves the way it goes there in `_y`. */
  private ring(q: Pike, i: number, to: THREE.Vector3) {
    const { at, up, over, wide } = this.posts[this.of[i]],
      n = this.nth(i),
      a = q.s * TAU,
      R = wide * (1 + 0.16 * n);
    _x.set(0.31, 0.47, 0.83).cross(up).normalize();
    _y.crossVectors(up, _x);
    to.copy(at)
      .addScaledVector(up, over * (1 + 0.3 * n) + Math.sin(a * 2 + n * 2) * over * 0.3)
      .addScaledVector(_x, Math.cos(a) * R)
      .addScaledVector(_y, Math.sin(a) * R);
    _y.multiplyScalar(Math.cos(a)).addScaledVector(_x, -Math.sin(a));
    return to;
  }
  protected home(q: Pike, i: number, dt: number, _s: PlayerSkiff, k: number) {
    const { wide } = this.posts[this.of[i]],
      p = q.mark.pos;
    q.s = (q.s + (GUARD.pace * dt) / (TAU * wide)) % 1;
    this.ring(q, i, _to);
    // on its way back it hurries, but it does not jump
    const off = _to.sub(p),
      d = off.length(),
      go = d * (1 - Math.exp(-(1 + 11 * k * smooth(120, 20, d)) * dt));
    p.addScaledVector(off, Math.min(1, clamp(go, 0, (300 + GUARD.pace) * dt) / (d || 1)));
    q.a = damp(q.a, 14, 2, dt); // it leans into the turn
  }
  protected resume() {}
  protected off(p: THREE.Vector3, out: THREE.Vector3) {
    let best = Infinity;
    for (const { at, up } of this.posts) {
      const d = at.distanceToSquared(p);
      if (d < best) [best] = [d, out.copy(up)];
    }
    return out;
  }
  protected keep(p: THREE.Vector3) {
    this.clear(p);
  }
}
