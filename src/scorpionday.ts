/* SKYHENGE GUARDIANS / scorpionday.ts
   The days of the freed scorpion, on the sand between the pools: what it does where, and which way it goes from one place to the next.
   scorpion.ts moves it. */
import * as THREE from 'three';
import { rand } from './config';
import { BLOBS } from './pools';
import type { Gorge } from './gorge';

/** `bask` with its tail laid round it, `groom` one claw and then the other, `drink`, `nap` dug into the sand up to its back, and `walk` on. */
export type Errand = 'bask' | 'groom' | 'drink' | 'nap' | 'walk';
/** Seconds each takes. A walk is over when it gets there. */
const LONG: Record<Errand, readonly [number, number]> = { bask: [7, 11], groom: [5, 7], drink: [9, 11], nap: [14, 20], walk: [60, 60] };
/** Its round, along and across, to the last of these and back: where it stops and what it does there, and the way between. All of it is on the level
    sand, and far enough from the palms, the ruin and the water for something that wide. */
const ROUND: readonly (readonly [s: number, a: number, does?: readonly Errand[]])[] = [
  [-375, -78, ['groom', 'bask', 'drink']],
  [-343, -36],
  [-310, -18],
  [-250, -35, ['nap', 'groom']],
  [-290, -2],
  [-322, 32],
  [-345, 80, ['groom', 'bask']],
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

  constructor(g: Gorge) {
    this.spots = ROUND.map(([s, a]) => g.place(s, a, 0, V()));
  }
  /** Morning, at the place that is seen first from where one comes in, and with its tail up, or it could not be told from the sand. */
  begin(p: THREE.Vector3) {
    this.at = 0;
    this.way = 1;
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
    for (const b of BLOBS.value) {
      const d = Math.hypot(b.x - p.x, b.y - p.z) - b.z;
      if (b.z < 6 || d > best) continue;
      best = d;
      this.water.set(b.x, 0, b.y);
    }
  }
  /** It has got to where it was going. */
  there(p: THREE.Vector3) {
    if (ROUND[this.at][2]) this.stop(p);
    else this.walk();
  }
}
