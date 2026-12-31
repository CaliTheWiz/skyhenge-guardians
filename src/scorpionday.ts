/* SKYHENGE GUARDIANS / scorpionday.ts
   The days of the freed scorpion, all over the oasis: what it does where, and which way it goes from one place to the next.
   scorpion.ts moves it. */
import * as THREE from 'three';
import { clamp, rand } from './config';
import { WATER, spot } from './pools';

/** `bask` with its tail laid round it, `groom` one claw and then the other, `drink`, and `walk` on. */
export type Errand = 'bask' | 'groom' | 'drink' | 'walk';
/** Seconds each takes. A walk is over when it gets there. */
const LONG: Record<Errand, readonly [number, number]> = { bask: [6, 9], groom: [5, 7], drink: [7, 9], walk: [60, 60] };
type Place = readonly [x: number, u: number, does?: readonly Errand[]];
/** Home, along and across from the middle of the oasis: the flat rock there. */
const HOME: Place = [0, 2, ['groom', 'bask']];
/** Its ways round, each from the rock and back to it. It takes a different one each time, from either end, and wades where there is water. They keep it on ground
    that all its feet can reach, off the ledges and clear of the bridge, which its tail would not go under. */
const ROUNDS: readonly (readonly Place[])[] = [
  // over the causeway to the sand in front, and back through the lake on the left
  [[-8, -52], [-10, -96], [-30, -130, ['drink', 'groom']], [-72, -112], [-66, -76], [-42, -40]],
  // and on the right, past the falls
  [[-8, -52], [-8, -100], [52, -136, ['groom', 'drink']], [60, -96], [57, -54], [36, -20]],
  // through the lake to the far side, round behind the bridge
  [[-64, 10, ['groom']], [-92, 46], [-110, 72], [-111, 104], [-94, 148], [-70, 175], [-8, 186, ['bask', 'groom']], [-72, 174], [-95, 146], [-111, 102], [-106, 62], [-74, 16], [-62, -26]],
];
/** Metres from there to the nearest of its ways, so that nothing large is planted on them. */
export const trodden = (x: number, u: number) => {
  let best = 1e9;
  for (const r of ROUNDS)
    r.forEach(([a, b], i) => {
      const [c, d] = r[i + 1] ?? HOME,
        k = clamp(((x - a) * (c - a) + (u - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2), 0, 1);
      best = Math.min(best, Math.hypot(x - a - (c - a) * k, u - b - (d - b) * k));
    });
  return best;
};
const V = () => new THREE.Vector3();

export class ScorpionDay {
  now: Errand = 'bask';
  /** Seconds left of that. */
  left = 0;
  /** Where it is going. */
  readonly to = V();
  /** The middle of the water nearest to where it is. */
  readonly water = V();
  /** Where it is, or is on its way to, and what is still to come before it is home again. */
  private at: Place = HOME;
  private ahead: Place[] = [];
  private round = -1;
  private done = 0;

  /** Morning, at the place that is seen first from where one comes in, and with its tail up, or it could not be told from the sand. */
  begin(p: THREE.Vector3) {
    this.at = HOME;
    this.ahead = [];
    this.round = -1;
    spot(HOME[0], HOME[1], 0, p);
    this.stop(p);
  }
  private stop(p: THREE.Vector3) {
    this.done = -1;
    this.next(p);
  }
  private does(e: Errand) {
    this.now = e;
    this.left = rand(...LONG[e]);
  }
  /** On along its way, or out on another one. */
  walk() {
    if (this.at === HOME && !this.ahead.length) {
      // not the one it has just come back from
      const n = ROUNDS.length;
      this.round = this.round < 0 ? Math.floor(rand(n)) : (this.round + 1 + Math.floor(rand(n - 1))) % n;
      this.ahead = [...ROUNDS[this.round]];
      if (Math.random() < 0.5) this.ahead.reverse();
      this.ahead.push(HOME);
    }
    this.at = this.ahead.shift() ?? HOME;
    spot(this.at[0], this.at[1], 0, this.to);
    this.does('walk');
  }
  /** The next thing it does here, or on to the next place. */
  next(p: THREE.Vector3) {
    const what = this.at[2]?.[++this.done];
    if (!what) return this.walk();
    this.does(what);
    if (what !== 'drink') return;
    let best = 1e9;
    for (const [x, u, r] of WATER.slice(0, 3).flatMap(w => w.blobs)) {
      const b = spot(x, u, 0, _w),
        d = Math.hypot(b.x - p.x, b.z - p.z) - r;
      if (d > best) continue;
      best = d;
      this.water.copy(b);
    }
  }
  /** It has got to where it was going. */
  there(p: THREE.Vector3) {
    if (this.at[2]) this.stop(p);
    else this.walk();
  }
}
const _w = V();
