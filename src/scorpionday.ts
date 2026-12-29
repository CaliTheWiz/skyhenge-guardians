/* SKYHENGE GUARDIANS / scorpionday.ts
   The days of the freed scorpion, on the flat rock in the middle of the oasis and the sand in front of it: what it does where, and which way it goes from one place to the next.
   scorpion.ts moves it. */
import * as THREE from 'three';
import { rand } from './config';
import { WATER, spot } from './pools';

/** `bask` with its tail laid round it, `groom` one claw and then the other, `drink`, `nap` dug into the sand up to its back, and `walk` on. */
export type Errand = 'bask' | 'groom' | 'drink' | 'nap' | 'walk';
/** Seconds each takes. A walk is over when it gets there. */
const LONG: Record<Errand, readonly [number, number]> = { bask: [7, 11], groom: [5, 7], drink: [9, 11], nap: [14, 20], walk: [60, 60] };
/** Its round, along and across from the middle of the oasis, to the last of these and back: where it stops and what it does there, and the way between. Home is the flat
    rock, and from there it goes over the causeway to the sand in front. */
const ROUND: readonly (readonly [x: number, u: number, does?: readonly Errand[]])[] = [
  [0, 4, ['groom', 'bask', 'nap', 'bask']],
  [-8, -52],
  [-10, -96],
  [-30, -128, ['groom', 'drink', 'bask']],
];
const V = () => new THREE.Vector3();

export class ScorpionDay {
  now: Errand = 'bask';
  /** Seconds left of that. */
  left = 0;
  /** Where it is going. */
  readonly to = V();
  /** The middle of the water nearest to where it is. */
  readonly water = V();
  private readonly spots: THREE.Vector3[];
  private at = 0;
  private way = 1;
  private done = 0;

  constructor() {
    // before anything knows where that is
    this.spots = ROUND.map(() => V());
  }
  /** Morning, at the place that is seen first from where one comes in, and with its tail up, or it could not be told from the sand. */
  begin(p: THREE.Vector3) {
    this.at = 0;
    this.way = 1;
    ROUND.forEach(([x, u], i) => spot(x, u, 0, this.spots[i]));
    p.copy(this.spots[0]);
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
  /** On along its round. */
  walk() {
    if (this.at + this.way < 0 || this.at + this.way >= ROUND.length) this.way = -this.way;
    this.at += this.way;
    this.to.copy(this.spots[this.at]);
    this.does('walk');
  }
  /** The next thing it does here, or on to the next place. */
  next(p: THREE.Vector3) {
    const what = ROUND[this.at][2]?.[++this.done];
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
    if (ROUND[this.at][2]) this.stop(p);
    else this.walk();
  }
}
const _w = V();
