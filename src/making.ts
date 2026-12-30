/* SKYHENGE GUARDIANS / making.ts
   Building something big a piece at a time, so that the game goes on moving while it is done.
     Making   the work, written as a generator: every `yield` is a place where it may stop until the next picture,
            and has to if it says 'wait'
     Works    does as much of it as there is time for, or all that is left at once */
import { bench } from './bake';
import { carver } from './carver';

export type Making<T> = Generator<void | 'wait', T, void>;

export class Works<T> {
  /** What it came to, once it is done. */
  made: T | null = null;
  private last: { value: T } | null = null;
  constructor(private readonly work: Making<T>) {}
  /** Goes on for about `ms` milliseconds. True once there is nothing left. */
  step(ms: number, force = false) {
    const end = performance.now() + ms;
    while (!this.made) {
      if (bench.jobs.length) {
        // carving is the slowest part of anything, so it is put off and done here, a little at a time
        if (bench.jobs[0].next().done) bench.jobs.shift();
      } else {
        if (this.last) {
          // what is still being carved elsewhere comes before the end
          if (!carver.left) this.made = this.last.value;
          else if (force || carver.lost) carver.back();
          else break;
          continue;
        }
        bench.open = true;
        bench.aside = !force;
        let at;
        try {
          at = this.work.next();
        } finally {
          bench.open = bench.aside = false; // what the game itself carves meanwhile doesn't wait
        }
        // and so does what the last piece left to be carved here
        if (at.done) this.last = at;
        else if (at.value === 'wait' && !force) break;
      }
      if (performance.now() >= end) break;
    }
    return !!this.made;
  }
  /** Does all that is left, however long it takes. */
  finish(): T {
    while (!this.step(1e9, true));
    return this.made!;
  }
}
