/* SKYHENGE GUARDIANS / regard.ts
   How a boss keeps an eye on you: not all the time. It looks where you are, comes round to there, stays like that for a while, and only then looks again.
   What you do meanwhile it finds out late, so there is a way round behind it. When it means to strike it does come after you, and with you at its
   back for long it loses patience (`lost`), which each of them answers in its own way. How fast they turn is theirs too. */
import { rand, wrapAngle } from './config';

/** Further round than this it can no longer strike at you, and you are on your way behind it. */
const BACK = 1.25;

export class Regard {
  /** The way it means to face now. */
  yaw = 0;
  /** How long it has had you at its back. */
  lost = 0;
  private wait = 0;
  /** `rest`: the least and the most seconds it stays as it is before it looks again. `wide`: how far out of its front you may be for it not to mind. */
  constructor(
    private readonly rest: readonly [number, number],
    private readonly wide: number,
  ) {}
  set(yaw: number, wait = rand(...this.rest)) {
    this.yaw = yaw;
    this.wait = wait;
    this.lost = 0;
  }
  /** `you` is the way to you from where it is, `now` the way it faces. `keen`: it is about to strike, and doesn't take its eyes off you. */
  look(dt: number, you: number, now: number, keen = false) {
    const off = Math.abs(wrapAngle(you - now));
    if (off > BACK) this.lost += dt;
    else if (off < 1) this.lost = 0;
    if (keen || this.lost > this.rest[1]) {
      this.yaw = you;
      this.wait = rand(...this.rest);
    } else if (Math.abs(wrapAngle(this.yaw - now)) < 0.15 && (this.wait -= dt) < 0) {
      if (off > this.wide) this.yaw = you;
      this.wait = rand(...this.rest);
    }
    return this.yaw;
  }
}
