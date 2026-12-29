/* SKYHENGE GUARDIANS / dawn.ts
   The moment a won run turns into home, with nobody leaving it.
     Turn    one thing that changes: where it is, how long it takes, and how it looks part of the way
     Dawn    a ring of light that runs out over the map from where the Titan fell. Each thing turns as it gets there
   What the things are is up to whoever owns them: home.ts, world.ts, volcano.ts and pickups.ts each hand over theirs. Once all have
   turned, the place is just as it is when you come home by any other way. */
export interface Turn {
  readonly x: number;
  readonly z: number;
  /** Seconds it takes, or 0 for one that is over at once. */
  readonly long: number;
  /** How far it has got: more than 0 the first time, and exactly 1 the last. */
  go(k: number): void;
}
/** How fast the ring runs, in metres a second, and where whatever lies past the furthest island turns with it, such as the way in below. */
const PACE = 118,
  EDGE = 330;

export class Dawn {
  /** How far out the ring is. */
  r = 0;
  private readonly at = { x: 0, z: 0 };
  private readonly due: { turn: Turn; far: number; t: number }[] = [];
  /** Something has still to turn. */
  get on() {
    return this.due.length > 0;
  }
  begin(x: number, z: number, turns: readonly Turn[]) {
    this.at.x = x;
    this.at.z = z;
    this.r = 0;
    this.due.push(...turns.map(turn => ({ turn, far: Math.min(EDGE, Math.hypot(turn.x - x, turn.z - z)), t: 0 })));
  }
  /** True as the last of them is done. */
  update(dt: number) {
    if (!this.on || !dt) return false;
    this.r += PACE * dt;
    for (let i = this.due.length - 1; i >= 0; i--) {
      const q = this.due[i];
      if (q.far > this.r) continue;
      q.t += dt;
      const k = q.t < q.turn.long ? q.t / q.turn.long : 1;
      q.turn.go(k);
      if (k === 1) this.due.splice(i, 1);
    }
    return !this.on;
  }
  /** Somebody leaves before it is over: all that is left turns at once. */
  end() {
    for (const { turn } of this.due.splice(0)) turn.go(1);
  }
}
