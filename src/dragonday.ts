/* SKYHENGE GUARDIANS / dragonday.ts
   A day in the life of the freed Dragon at home: what it does and in what order, where it does it, and the ways through the
   sky between those places. keeper.ts moves it. Under the clouds it finds its way as it did in the fight. */
import * as THREE from 'three';
import { CFG, clamp, lerp, rand } from './config';
import { judge } from './course';
import { AGAIN, BED, LAIRS, PORCH, PORTALS, VENTS } from './layout';
import { PEAK } from './peak';
import type { Top } from './crags';
import type { Collider } from './types';
import type { WorldBuilder } from './world';

/** In the sky: `soar` round the islands, `rest` on one of them, or go and see to something there: `stoke` the volcano, send
    `light` into a portal, `chime` the gongs or `look` over the ships. `down` through the clouds, to `bathe` in the lava, `sleep` on a
    broad roost and keep `watch` from a tall one, and `up` again. */
export type Errand = 'soar' | 'rest' | 'stoke' | 'light' | 'chime' | 'look' | 'down' | 'bathe' | 'sleep' | 'watch' | 'up';
const MEET: readonly Errand[] = ['stoke', 'light', 'chime', 'look'],
  /** Its day. A gap is something to see to: never the same thing twice running. It wakes in the sky, where you come in. */
  DAY: readonly (Errand | null)[] = ['soar', null, 'soar', 'rest', 'soar', null, 'soar', 'down', 'bathe', 'sleep', 'watch', 'up'];

/** Where a flight ends. `air`: nowhere, it flies straight on into the next. `over`: it hangs on its wings there, turned to `at`.
    `top`: on its feet. */
export type End = { kind: 'air' } | { kind: 'over'; at: THREE.Vector3; door?: number } | { kind: 'top'; top: Top };
/** An end, and the last of the way there. */
type Tail = { end: End; line: THREE.Vector3[] };

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  _p = V(),
  /** The way past the gongs, outside the island they hang off and level with the most of them, and the tower of ships. */
  GONGS = [V(204, 86, -112), V(188, 85, -158), V(180, 85, -198), V(172, 90, -250)],
  SHIPS = V(-138, 44, 104),
  /** It hangs this far from what it sees to: further than its wings reach. */
  OFF = 62,
  /** The first way it goes: up off the grass and out through the break in the rim, across in front of you, and up round the volcano. */
  FIRST = [
    [-12, 34, 74],
    [-9, 45, 108],
    [30, 57, 137],
    [78, 72, 120],
    [118, 88, 58],
    [128, 96, -20],
  ] as const;

export class DragonDay {
  /** Where it lies until you come home. */
  readonly bed: Top;
  /** What it is up to. */
  now: Errand = 'soar';
  private hour = 0;
  private last: Errand | null = null;
  private rested = -1;
  private tall: Collider[] = [];
  readonly ledges: Top[];

  constructor(private readonly world: WorldBuilder) {
    const level = ([x, z]: readonly [number, number, ...unknown[]]): Top => {
      const isl = world.islands.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a)),
        top = world.ground(x, z, isl.base + isl.rise + 8);
      return { c: { x, z, r: 18.5, top, low: top - 9, nm: 0, mono: false }, broad: true, sides: [] };
    };
    this.ledges = LAIRS.map(level);
    this.bed = this.ledges[LAIRS.indexOf(BED)];
  }
  /** Morning. */
  begin() {
    this.rested = 0; // where it got up from
    this.hour = 0;
    this.now = DAY[0]!;
    this.last = null;
    this.learn();
  }
  /** Has it look round again for all that stands on the islands. */
  learn() {
    this.tall.length = 0;
  }
  /** The way it goes from there. */
  first(from: THREE.Vector3) {
    const d = V(Math.sin(BED[2]), 0.4, Math.cos(BED[2]));
    return [V().copy(from).addScaledVector(d, -24), V().copy(from), V().copy(from).addScaledVector(d, 24), ...FIRST.map(([x, y, z]) => V(x, y, z))];
  }
  /** The next thing it does. */
  next(): Errand {
    this.hour = (this.hour + 1) % DAY.length;
    const e = DAY[this.hour];
    if (e) return (this.now = e);
    const any = MEET.filter(m => m !== this.last);
    return (this.now = this.last = any[(Math.random() * any.length) | 0]);
  }
  /** Back to going round, with whatever came next still to come. */
  soar() {
    this.now = 'soar';
  }
  /** Roughly how much open air there is round a point over the clouds: to the islands above and below, to the volcano, and to all that stands
      on them. */
  room(x: number, y: number, z: number) {
    const w = this.world;
    if (!this.tall.length) {
      this.tall = w.colliders.filter(c => c.top > CFG.seaY);
      // the rings and what flies round them, the ships in their tower, what Skyhenge is begun again from, and where you come in
      const ball = (x: number, y: number, z: number, r: number): Collider => ({ x, z, r, low: y - r, top: y + r, nm: 0, mono: false });
      PORTALS.forEach(({ isle, size }) => {
        const { x, z, base, rise } = w.islands[isle];
        if (isle) this.tall.push(ball(x, base + rise + 15 * size, z, 20 * size));
      });
      this.tall.push(ball(SHIPS.x, SHIPS.y, SHIPS.z, 27), ball(PORCH.x, PORCH.y, PORCH.z, 18), ball(AGAIN.x, AGAIN.y, AGAIN.z, 30));
    }
    let d = Math.min(y - w.ground(x, z, y + 6), w.roof(x, z, y - 6) - y, CFG.bounds - 20 - Math.hypot(x, z - CFG.middle));
    if (Math.hypot(x - PEAK.x, z - PEAK.z) < 160 && y < 60 + d) d = Math.min(d, w.peak.gap(x, y, z));
    return this.clear(x, y, z, d);
  }
  /** The same, only to what stands on the islands: `d` is as far as it looks. */
  private clear(x: number, y: number, z: number, d: number) {
    for (const c of this.tall) {
      if (y < c.low - d) continue;
      const dx = x - c.x,
        dz = z - c.z,
        q = c.r + d;
      if (dx * dx + dz * dz > q * q) continue;
      const side = Math.hypot(dx, dz) - c.r,
        above = Math.max(y - c.top, c.low - y);
      d = Math.min(d, side > 0 && above > 0 ? Math.hypot(side, above) : Math.max(side, above));
    }
    return d;
  }
  /** What it would cost to pass close to the old stones of an island as it sets off or comes down: `judge` lets the ends of a way off. */
  private brush(...line: [THREE.Vector3, THREE.Vector3, THREE.Vector3]) {
    let cost = 0;
    for (let i = 0; i < 2; i++)
      for (let t = 0; t <= 1; t += 0.2) {
        _p.lerpVectors(line[i], line[i + 1], t);
        cost += Math.max(0, 12 - this.clear(_p.x, _p.y, _p.z, 12)) * 40;
      }
    return cost;
  }
  /** The same for a stretch that begins or ends in the open air, and to everything that is in its way there. */
  private graze(a: THREE.Vector3, b: THREE.Vector3) {
    let cost = 0;
    for (let t = 0; t <= 1; t += 0.2) {
      _p.lerpVectors(a, b, t);
      if (_p.y > CFG.seaY + 20) cost += Math.max(0, 14 - this.room(_p.x, _p.y, _p.z)) * 40;
    }
    return cost;
  }
  /** Ways an errand can end. `under` is the room below the clouds, for the ways through them. */
  private tails(e: Errand, p: THREE.Vector3, you: THREE.Vector3, arrive: (top: Top, way: THREE.Vector3, out: THREE.Vector3[]) => void): Tail[] {
    const out: Tail[] = [],
      way = V();
    if (e === 'rest') {
      this.ledges.forEach((top, i) => {
        if (i === this.rested || Math.hypot(top.c.x - you.x, top.c.z - you.z) < 75) return; // it doesn't come down on top of you
        for (let k = 0; k < 8; k++) {
          const line: THREE.Vector3[] = [],
            a = LAIRS[i][2] + rand(-0.05, 0.05); // between the stones there is room for it one way round only
          arrive(top, way.set(Math.sin(a), 0, Math.cos(a)), line);
          out.push({ end: { kind: 'top', top }, line });
        }
      });
    } else if (e === 'down' || e === 'up') {
      // through the clouds where a vent keeps them open, steeply either way
      for (let k = 0; k < VENTS.length * 10; k++) {
        const [X, Z] = VENTS[k % VENTS.length],
          a = (k / 50) * Math.PI * 2 + rand(-0.06, 0.06),
          line = [
            [-62, -84],
            [-26, -80],
            [-2, -58],
            [8, -20],
            [16, 26],
            [28, 64],
            [52, 86],
            [88, 92],
          ].map(([w, y]) => V(X + Math.sin(a) * w, y, Z + Math.cos(a) * w));
        out.push({ end: { kind: 'air' }, line: e === 'up' ? line : line.reverse() });
      }
    } else if (e === 'chime') {
      for (const line of [GONGS, [...GONGS].reverse()]) out.push({ end: { kind: 'air' }, line: line.map(p => p.clone()) });
    } else {
      // hanging off to one side of it, so that the way in stays open
      const over = (at: THREE.Vector3, a: number, off: number, y: number, door?: number) => {
        const H = V(at.x + Math.sin(a) * off, y, at.z + Math.cos(a) * off);
        for (let k = -1; k <= 1; k++) {
          way.set(-Math.sin(a + k), 0, -Math.cos(a + k));
          out.push({ end: { kind: 'over', at, door }, line: [-60, -28, 0, 28].map(w => V(H.x + way.x * w, y - w * 0.08, H.z + way.z * w)) });
        }
      };
      if (e === 'stoke') for (let k = 0; k < 6; k++) over(V(PEAK.x, 6, PEAK.z), (k / 6) * Math.PI * 2, 50, 76);
      else if (e === 'look') for (const a of [0.4, 1.2, 2, 2.8, -0.4]) over(SHIPS, a, OFF, 56);
      else
        PORTALS.forEach(({ isle, size }, i) => {
          const { x, z, base, rise } = this.world.islands[isle],
            at = V(x, base + rise + 13 * size, z),
            face = Math.atan2(PORCH.x - x, PORCH.z - z);
          if (isle && i < PORTALS.length - 1) for (const s of [0.75, -0.75]) over(at, face + s, OFF, at.y - 8, i);
        });
    }
    return p.y < CFG.seaY && e !== 'up' ? [] : out;
  }
  /** Settles the way to an errand: from where it is and how it is going, by a few places in between. `below` says how much room there is under the clouds.
      Returns where it ends, or null if nothing is clear. */
  plan(e: Errand, you: THREE.Vector3, from: THREE.Vector3, going: THREE.Vector3, leap: boolean, below: (x: number, y: number, z: number) => number, arrive: (top: Top, way: THREE.Vector3, out: THREE.Vector3[]) => void) {
    const tails = e === 'soar' ? [] : this.tails(e, from, you, arrive),
      head = Math.atan2(going.x, going.z);
    if (e !== 'soar' && !tails.length) return null;
    const climb = leap ? 0.62 : clamp(going.y, -0.5, 0.5),
      room = (x: number, y: number, z: number) => (y > CFG.seaY - 8 ? this.room(x, y, z) - 4 : below(x, y, z)),
      sky = from.y > CFG.seaY,
      level = (y: number) => (sky ? clamp(y, 44, 150) : clamp(y, CFG.lavaY + 38, CFG.lid - 22));
    interface Idea {
      tail: Tail;
      by: THREE.Vector3[];
      head: number;
    }
    let best = Infinity,
      line: THREE.Vector3[] = [],
      idea: Idea | null = null;
    for (let i = 0; i < (e === 'soar' ? 150 : 110); i++) {
      let to: Idea;
      if (i < 60 || !idea) {
        const by: THREE.Vector3[] = [];
        let tail: Tail;
        if (e === 'soar') {
          // most of the way round the volcano, near it or far out, now high and now low
          const s = i & 1 ? 1 : -1,
            R = rand(105, 235),
            a = Math.atan2(from.x - PEAK.x, from.z - PEAK.z),
            n = 8;
          for (let k = 1; k <= n; k++) {
            const u = a + s * k * 0.72,
              r = lerp(Math.hypot(from.x - PEAK.x, from.z - PEAK.z), R, Math.min(1, k / 2)) + rand(-18, 18);
            by.push(V(PEAK.x + Math.sin(u) * r, level(72 + rand(-22, 40)), PEAK.z + Math.cos(u) * r));
          }
          tail = { end: { kind: 'air' }, line: by.splice(-2) };
        } else {
          tail = tails[(Math.random() * tails.length) | 0];
          const q = tail.line[0],
            w = Math.hypot(q.x - from.x, q.z - from.z) || 1,
            far = rand(-0.55, 0.55) * Math.max(w, 90);
          for (const t of w > 170 ? [0.33, 0.66] : [0.5]) by.push(V(lerp(from.x, q.x, t) - ((q.z - from.z) / w) * far, level(lerp(from.y, q.y, t) + rand(-6, 26)), lerp(from.z, q.z, t) + ((q.x - from.x) / w) * far));
        }
        to = { tail, by, head: head + rand(-1, 1) * (leap ? 1.2 : 0.5) };
      } else to = { tail: idea.tail, head: clamp(idea.head + rand(-0.25, 0.25), head - 1.3, head + 1.3), by: idea.by.map(q => V(q.x + rand(-28, 28), level(q.y + rand(-12, 12)), q.z + rand(-28, 28))) };
      const d = _p.set(Math.sin(to.head), climb, Math.cos(to.head)),
        c = [V().copy(from).addScaledVector(d, -24), V().copy(from), V().copy(from).addScaledVector(d, 24), ...to.by, ...to.tail.line],
        [u, v, w] = c.slice(-3),
        { kind } = to.tail.end,
        ends = this.brush(c[1], c[2], c[3]) + (leap ? 0 : this.graze(c[1], c[2])) + (kind === 'top' ? this.brush(u, v, w) : kind === 'air' ? this.graze(u, v) + this.graze(v, w) : 0),
        cost = ends < best ? ends + judge(c, room, best - ends) : Infinity;
      if (cost >= best) continue;
      best = cost;
      line = c;
      idea = to;
    }
    if (!idea) return null;
    if (idea.tail.end.kind === 'top') this.rested = this.ledges.indexOf(idea.tail.end.top);
    return { end: idea.tail.end, line, cost: best };
  }
}
