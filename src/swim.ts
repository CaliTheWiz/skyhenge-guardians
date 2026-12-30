/* SKYHENGE GUARDIANS / swim.ts
   How something very large gets to where it has to be. It cannot stop or turn on the spot, and it is never put anywhere: a way is laid from where it is and how it
   lies to where it has to be and how it has to lie there, as short as it can be without a bend it could not take or a world it could not go through. */
import { Vector3 } from 'three';

export interface End {
  readonly at: Vector3;
  readonly way: Vector3;
  /** What it is worth to end up somewhere else, in metres it would swim for that. */
  readonly cost: number;
}
export interface Wall {
  readonly at: Vector3;
  readonly r: number;
}
export interface Rail {
  /** Places on it, so many metres apart. */
  readonly p: readonly Vector3[];
  readonly step: number;
  /** How far along it is. */
  s: number;
}
/** The tightest bend it takes, by the length from its middle. */
const BEND = 1150,
  N = 30,
  PULL = [0.7, 1.3, 2.2, 3.6, 5.6]; // how wide it swings out at either end
const bow = (a: Vector3, da: Vector3, b: Vector3, db: Vector3, ka: number, kb: number, t: number, to: Vector3) => {
  const t2 = t * t,
    t3 = t2 * t;
  return to
    .copy(a)
    .multiplyScalar(2 * t3 - 3 * t2 + 1)
    .addScaledVector(da, (t3 - 2 * t2 + t) * ka)
    .addScaledVector(b, 3 * t2 - 2 * t3)
    .addScaledVector(db, (t3 - t2) * kb);
};
/** The best way from `at`, headed `way`, to any of `ends`, clear of `walls`. */
export function swim(at: Vector3, way: Vector3, ends: readonly End[], walls: readonly Wall[]): { rail: Rail; end: End } {
  const p = Array.from({ length: N + 1 }, () => new Vector3());
  let best = Infinity,
    won: [End, number, number] = [ends[0], 1, 1];
  for (const end of ends) {
    const d = Math.max(2500, at.distanceTo(end.at));
    for (const ka of PULL)
      for (const kb of PULL) {
        let long = 0,
          bend = 0,
          hit = 0;
        for (let i = 0; i <= N; i++) {
          bow(at, way, end.at, end.way, ka * d, kb * d, i / N, p[i]);
          if (i > 0) long += _a.subVectors(p[i], p[i - 1]).length();
          if (i > 1) {
            const l = _b.subVectors(p[i - 1], p[i - 2]).length();
            bend = Math.max(bend, _a.angleTo(_b) / Math.max(1, (l + _a.length()) / 2));
          }
          for (const w of walls) hit = Math.max(hit, w.r - p[i].distanceTo(w.at));
        }
        const cost = long + end.cost + 14000 * Math.max(0, bend * BEND - 1) + 25 * hit;
        if (cost < best) [best, won] = [cost, [end, ka * d, kb * d]];
      }
  }
  // the same again, in even steps
  const [end, ka, kb] = won,
    fine = Array.from({ length: 401 }, (_, i) => bow(at, way, end.at, end.way, ka, kb, i / 400, new Vector3())),
    step = 40,
    out = [fine[0]];
  let far = 0;
  for (let i = 1; i < fine.length; i++) {
    const l = fine[i].distanceTo(fine[i - 1]);
    for (; far + l >= out.length * step; ) out.push(new Vector3().lerpVectors(fine[i - 1], fine[i], (out.length * step - far) / l));
    far += l;
  }
  return { rail: { p: out, step, s: 0 }, end };
}
const _a = new Vector3(),
  _b = new Vector3();
