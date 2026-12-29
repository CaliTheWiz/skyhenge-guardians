/* SKYHENGE GUARDIANS / peak.ts
   The shape of the volcano in the middle of the map, as plain numbers: its outside, the crater the main island lies in, and the vent
   that winds from a door at its foot up through that island. What is drawn (volcano.ts), what stops a ship or a shot, and what the
   Dragon flies round are all read from here, so they can't disagree. */
import * as THREE from 'three';
import { CFG, TAU, clamp, fbm, hash2, len, lerp, smooth, wrapAngle } from './config';
import { ISLANDS, shoreAt } from './layout';

/** The middle of it, how far out its rock reaches at the most, and the height of the crater's floor. */
export const PEAK = { x: 0, z: -17, reach: 138, floor: -7 } as const;
/** The door at its foot: which way it faces, its height, the radius of the opening, and how far out it is set. */
export const DOOR = { a: 1.43, y: -101, r: 25, out: 104 } as const;
/** Lava that runs down the outside: its angle, how wide it is, the height it starts at, and for those that start on the level ground in the
    two breaks, how far out. Something stands at the start of each for it to come out of (springs.ts). */
export const FLOWS: readonly (readonly [a: number, wide: number, top: number, from: number])[] = [
  [1.4, 0.052, -4, 84],
  [1.74, 0.036, -4, 84],
  [-1.5, 0.05, -4, 86],
  [0.62, 0.03, 8, 0],
  [2.62, 0.034, 12, 0],
  [-2.55, 0.03, 0, 0],
  [-0.35, 0.032, 4, 0],
];
/** Radius by height. */
const OUTLINE: readonly (readonly [y: number, r: number])[] = [
  [-142, 142],
  [-128, 124],
  [-112, 109],
  [-92, 101],
  [-60, 98],
  [-44, 106],
  [-32, 116],
  [-18, 106],
  [0, 95],
  [20, 88],
  [60, 80],
];
/** The way up, from outside the door to over the crater floor: x, y, z, and how wide it is there. It winds, but never turns back on itself:
    whoever holds the stick forward and looks along it gets through. The freed Dragon goes up it too, all 98 m of it, so it bends gently
    and is nowhere narrower than that needs. */
const WAY: readonly (readonly [x: number, y: number, z: number, r: number])[] = [
  [17.4, -101, 106, 25],
  [14.6, -101, 86, 24],
  [9, -102, 60, 21.5],
  [-1, -101, 36, 20],
  [-9, -95, 14, 19],
  [-9, -82, -4, 19],
  [-2, -66, -13, 19],
  [4, -52, -17, 19],
  [2, -39, -18, 19],
  [0, -26, -17, 18.8],
  [0, -10, -17, 18.8],
  [0, 5, -17, 18.8],
];
const STEP = 2,
  ROWS = 52,
  INNER = 16,
  /** The tables of the outside and the inside of the rim: every two metres of height, from here up. */
  LOW = -142,
  RISE = 2,
  HIGH = 104,
  /** And of the height of its top, every metre and a half outward from here. */
  NEAR = 50,
  OUT = 1.5,
  FAR = 60;
export const SIDES = 200;

const away = (a: number, b: number) => Math.abs(wrapAngle(a - b));
/** 1 in the two breaks in the rim, south and north, where you fly in and out. */
export const gap = (a: number) => Math.max(smooth(0.5, 0.3, away(a, Math.PI / 2)), smooth(0.52, 0.32, away(a, -Math.PI / 2)));
/** 1 in the break you see from the front, between the two flows. */
const front = (a: number) => (Math.sin(a) > 0 ? smooth(0, 0.25, gap(a)) : 0);
/** The least height of the rock behind the front break: level with the island's shore and just over it, so that no edge of the island shows,
    then down to the rim, which is `lip` metres out, and level again there. Under the island it drops away. */
const apron = (a: number, r: number, lip: number) => {
  const shore = shoreAt(0, a),
    level = ISLANDS[0][3] + 0.3;
  return r < shore - 2 ? level - (shore - 2 - r) * 0.5 : lerp(level, -9, smooth(shore + 1, lip, r));
};
const around = (a: number, k: number, s: number) => fbm(Math.cos(a) * k + s, Math.sin(a) * k + s * 1.7);
/** Height of the rim. */
export const rimAt = (a: number) => {
  const teeth = Math.abs(around(a, 5.5, 3) * 2 - 1),
    big = around(a, 1.6, 9);
  return lerp(14 + big * 34 + (1 - teeth) * 12 + (hash2(Math.floor(a * 9), 3) - 0.5) * 6, -9, gap(a));
};
/** Where a flow's middle is at a height. The shader has the same sum. */
export const flowAt = (k: number, y: number) =>
  FLOWS[k][0] + 0.05 * Math.sin(y * 0.06 + k * 2.1) + 0.03 * Math.sin(y * 0.15 + k) + (k === 0 ? smooth(-40, -80, y) * 0.28 : 0);
/** 1 in the bed of a flow. */
export const flowing = (a: number, y: number) => {
  let m = 0;
  FLOWS.forEach(([, wide, top], k) => {
    if (y < top + 3) m = Math.max(m, smooth(wide * 1.7, wide * 0.7, away(a, flowAt(k, y))));
  });
  return m;
};
const outline = (y: number) => {
  for (let i = 1; i < OUTLINE.length; i++)
    if (y <= OUTLINE[i][0]) {
      const [a, r] = OUTLINE[i - 1],
        [b, s] = OUTLINE[i];
      return lerp(r, s, clamp((y - a) / (b - a), 0, 1));
    }
  return 80;
};

export class Peak {
  /** The rock from its foot up over the rim and down to the crater floor, ring by ring. `rim` is the ring at the top. */
  readonly rows: THREE.Vector3[][] = [];
  readonly rim = ROWS;
  /** The middle of the way up, every couple of metres, and how wide it is there. */
  readonly line: THREE.Vector3[];
  readonly wide: Float32Array;
  /** How far along that the door is, and the crater floor. */
  readonly door: number;
  readonly mouth: number;
  /** The door is stopped. */
  shut = false;
  private readonly outer = new Float32Array(SIDES * HIGH);
  private readonly inner = new Float32Array(SIDES * HIGH);
  private readonly top = new Float32Array(SIDES);
  private readonly over = new Float32Array(SIDES * FAR);

  constructor() {
    for (let i = 0; i <= ROWS; i++)
      this.rows.push(
        Array.from({ length: SIDES }, (_, j) => {
          const a = (j / SIDES) * TAU,
            y = lerp(LOW, rimAt(a), (i / ROWS) ** 0.92),
            rib = around(a, 9, 21) - 0.5,
            fold = 1 - Math.abs(around(a, 4.2, 5 + y * 0.006) * 2 - 1);
          let r = outline(y) * (0.97 + fold * 0.12 * smooth(60, -10, y) + rib * 0.1) + (fbm(a * 14 + 3, y * 0.09) - 0.5) * 7;
          if (((y + 400) / 11) % 1 < 0.25) r += 2.2 * smooth(-34, -60, y); // ledges, low down
          r -= flowing(a, y) * 4.5;
          r = lerp(r, DOOR.out, smooth(DOOR.r + 17, DOOR.r + 6, Math.hypot(wrapAngle(a - DOOR.a) * 107, y - DOOR.y)));
          return this.spot(a, r, y + (i && i < ROWS ? (hash2(j, i) - 0.5) * 1.4 : 0));
        }),
      );
    for (let i = 1; i <= INNER; i++)
      this.rows.push(
        Array.from({ length: SIDES }, (_, j) => {
          const a = (j / SIDES) * TAU,
            q = this.rows[ROWS][j],
            t = i / INNER,
            r = lerp(len(q.x - PEAK.x, q.z - PEAK.z) - 3, 56, t) + (fbm(a * 12, t * 5) - 0.5) * 8 * Math.sin(t * Math.PI);
          let y = lerp(q.y, PEAK.floor, 1 - (1 - t) ** 1.9) + (hash2(j, i) - 0.5) * 1.6 * (1 - t) * (1 - gap(a));
          if (front(a)) y = Math.max(y, lerp(PEAK.floor, apron(a, r, len(q.x - PEAK.x, q.z - PEAK.z) - 3), front(a)));
          return this.spot(a, r, y);
        }),
      );
    this.tabulate();
    const curve = new THREE.CatmullRomCurve3(WAY.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'centripetal'),
      n = Math.round(curve.getLength() / STEP);
    this.line = curve.getSpacedPoints(n);
    this.wide = new Float32Array(n + 1);
    // the width goes by which stretch of the way a point is on
    let k = 0;
    this.line.forEach((p, i) => {
      const at = (q: number) => _a.set(WAY[q][0], WAY[q][1], WAY[q][2]);
      while (k < WAY.length - 2 && p.distanceTo(at(k + 1)) < STEP) k++;
      const u = p.distanceTo(at(k)),
        v = p.distanceTo(at(Math.min(k + 1, WAY.length - 1)));
      this.wide[i] = lerp(WAY[k][3], WAY[Math.min(k + 1, WAY.length - 1)][3], u / (u + v || 1));
    });
    const nearest = (y: number, z: number) => this.line.reduce((b, p, i) => (Math.hypot(p.y - y, p.z - z) < Math.hypot(this.line[b].y - y, this.line[b].z - z) ? i : b), 0);
    this.door = nearest(DOOR.y, PEAK.z + Math.sin(DOOR.a) * DOOR.out);
    this.mouth = nearest(3, PEAK.z);
  }
  private spot(a: number, r: number, y: number) {
    return new THREE.Vector3(PEAK.x + Math.cos(a) * r, y, PEAK.z + Math.sin(a) * r);
  }
  /** Reads the drawn rock into tables that can be looked up in no time. */
  private tabulate() {
    const R = (p: THREE.Vector3) => len(p.x - PEAK.x, p.z - PEAK.z);
    for (let j = 0; j < SIDES; j++) {
      const col = this.rows.map(r => ({ r: R(r[j]), y: r[j].y })),
        up = col.slice(0, ROWS + 1),
        down = col.slice(ROWS),
        crest = (this.top[j] = up[ROWS].y),
        find = (list: { r: number; y: number }[], y: number) => {
          for (let i = 1; i < list.length; i++) {
            const a = list[i - 1],
              b = list[i];
            if ((a.y - y) * (b.y - y) <= 0 && a.y !== b.y) return lerp(a.r, b.r, (y - a.y) / (b.y - a.y));
          }
          return null;
        };
      for (let k = 0; k < HIGH; k++) {
        const y = LOW + k * RISE;
        this.outer[j * HIGH + k] = y >= crest ? up[ROWS].r : (find(up, y) ?? up[0].r);
        this.inner[j * HIGH + k] = y >= crest ? down[0].r : (find(down, y) ?? 56);
      }
      for (let k = 0; k < FAR; k++) {
        const r = NEAR + k * OUT;
        let h = r < down[INNER].r ? PEAK.floor : -999;
        for (let i = 1; i < col.length; i++) {
          const a = col[i - 1],
            b = col[i];
          if ((a.r - r) * (b.r - r) <= 0 && a.r !== b.r) h = Math.max(h, lerp(a.y, b.y, (r - a.r) / (b.r - a.r)));
        }
        this.over[j * FAR + k] = h;
      }
    }
  }
  private read(table: Float32Array, n: number, a: number, k: number) {
    const u = ((((a / TAU) % 1) + 1) % 1) * SIDES,
      i = u | 0,
      i1 = (i + 1) % SIDES,
      i0 = i % SIDES,
      q = clamp(k, 0, n - 1.001),
      j = q | 0,
      f = q - j;
    return lerp(lerp(table[i0 * n + j], table[i0 * n + j + 1], f), lerp(table[i1 * n + j], table[i1 * n + j + 1], f), u - i);
  }
  /** Whether a point is near enough for any of this to matter. */
  has(x: number, y: number, z: number, pad = 0) {
    const dx = x - PEAK.x,
      dz = z - PEAK.z,
      r = PEAK.reach + 12 + pad;
    return y < 66 + pad && dx * dx + dz * dz < r * r;
  }
  /** Height of the rock over a point seen from above, or -Infinity off it and over the island. */
  height(x: number, z: number) {
    const dx = x - PEAK.x,
      dz = z - PEAK.z,
      d = len(dx, dz);
    if (d < NEAR + 6 || d > PEAK.reach) return -Infinity;
    return this.read(this.over, FAR, Math.atan2(dz, dx), (d - NEAR) / OUT);
  }
  /** The nearest place on the way up: which point of the line. */
  along(x: number, y: number, z: number) {
    let best = 0,
      d = Infinity;
    for (let i = 0; i < this.line.length; i++) {
      const p = this.line[i],
        q = (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2;
      if (q < d) ((d = q), (best = i));
    }
    return best;
  }
  /** Metres to the wall of the way up from a point in it: below zero outside it. */
  private void(x: number, y: number, z: number) {
    if (y > 6 || len(x - PEAK.x, z - PEAK.z) > DOOR.out + 14) return -99;
    const i = this.along(x, y, z);
    return this.wide[i] - this.off(i, x, y, z);
  }
  /** How far a point is from the line, square to it. */
  off(i: number, x: number, y: number, z: number) {
    const p = this.line[i],
      t = this.way(i, _b),
      s = (x - p.x) * t.x + (y - p.y) * t.y + (z - p.z) * t.z;
    return Math.hypot(x - p.x - t.x * s, y - p.y - t.y * s, z - p.z - t.z * s);
  }
  /** Which way the line goes at a point of it. */
  way(i: number, out: THREE.Vector3) {
    const n = this.line.length - 1;
    return out.subVectors(this.line[Math.min(i + 1, n)], this.line[Math.max(i - 1, 0)]).normalize();
  }
  /** Roughly how many metres of open air there are to the rock: below zero inside it. */
  gap(x: number, y: number, z: number) {
    const dx = x - PEAK.x,
      dz = z - PEAK.z,
      d = len(dx, dz);
    if (d > PEAK.reach + 12) return d - PEAK.reach;
    const a = Math.atan2(dz, dx),
      u = ((((a / TAU) % 1) + 1) % 1) * SIDES,
      i = u | 0,
      crest = lerp(this.top[i % SIDES], this.top[(i + 1) % SIDES], u - i),
      k = (y - LOW) / RISE;
    let open = Math.max(d - this.read(this.outer, HIGH, a, k), y - crest);
    if (y > PEAK.floor) open = Math.max(open, d < 56 ? 99 : Math.min(this.read(this.inner, HIGH, a, k) - d, y - PEAK.floor + 3));
    // behind the front break the rock lies higher than the rim, so there it is the height over it that counts
    if (y > -9 && y < 2 && d > 56 && front(a) && d < this.read(this.inner, HIGH, a, HIGH)) open = Math.min(open, y - this.read(this.over, FAR, a, (d - NEAR) / OUT));
    if (open < 2) open = Math.max(open, this.void(x, y, z));
    // the stones round the door stand out from the rock
    if (y < DOOR.y + DOOR.r + 9 && dz > 60 && Math.abs(dx) < 50) {
      const S = Math.sin(DOOR.a),
        C = Math.cos(DOOR.a),
        deep = dx * C + dz * S - DOOR.out,
        side = dx * S - dz * C,
        ring = Math.hypot(side, y - DOOR.y);
      open = Math.min(open, Math.max(Math.abs(ring - DOOR.r - 3) - 2.8, Math.abs(deep - 2.5) - 4.5));
      if (this.shut) open = Math.min(open, Math.max(ring - DOOR.r, Math.abs(deep) - 2.5));
    }
    return open;
  }
  /** The way out of the rock at a point. */
  normal(x: number, y: number, z: number, out: THREE.Vector3) {
    const e = 1.2;
    out.set(this.gap(x + e, y, z) - this.gap(x - e, y, z), this.gap(x, y + e, z) - this.gap(x, y - e, z), this.gap(x, y, z + e) - this.gap(x, y, z - e));
    if (out.lengthSq() < 1e-6) out.set(x - PEAK.x, 0, z - PEAK.z);
    return out.normalize();
  }
  /** How far out from the middle the rock is at a height, on the side a point is. */
  foot(x: number, z: number, y: number) {
    return this.read(this.outer, HIGH, Math.atan2(z - PEAK.z, x - PEAK.x), (y - LOW) / RISE);
  }
  /** Which point of the way up a spot is in, or -1: from the door to just under the crater floor. */
  inside(x: number, y: number, z: number, pad = 2) {
    if (y > 1 || y < CFG.lavaY || len(x - PEAK.x, z - PEAK.z) > DOOR.out - 4) return -1;
    const i = this.along(x, y, z);
    return this.off(i, x, y, z) < this.wide[i] + pad ? i : -1;
  }
}
const _a = new THREE.Vector3(),
  _b = new THREE.Vector3();
