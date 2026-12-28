/* SKYHENGE GUARDIANS / gorge.ts
   The way in to Sandhenge: a ruined canyon five kilometres long, with walls, gaps, columns that come down and a gate at
   the end. It is one line with a width and a floor, like the lava tunnel, but open to the sky. Everything in it is placed by how
   far along the line it is (`s`), how far to the right (`a`) and how far over the floor (`b`), and the ship, the raiders and the
   swarms all fly by those three numbers. */
import * as THREE from 'three';
import { carveGeometry } from './bake';
import { TAU, clamp, fbm, lerp, seeded, smooth, wrapAngle } from './config';
import { REGAL, patinaMaterial } from './patina';
import { GL_NOISE, TIME } from './textures';
import { carving } from './titan';
import { GeoBatch, M, box, cyl } from './world';
import type { PlayerSkiff } from './entities';

/** Travelling from the start to the gate: metres, bend in radians (left is positive), height of the floor and half the width at the
    end of the stretch. The tops of the walls are all at one height, so a deep floor means tall walls. */
const LINE: readonly (readonly [long: number, bend: number, y: number, w: number])[] = [
  [90, 0, 62, 32], // the ledge they start from
  [150, 0, 30, 26], // over the edge
  [260, -1.2, 28, 24],
  [240, 1.7, 24, 22],
  [260, -0.2, 26, 34], // the first swarm
  [300, -0.9, 34, 40], // a ridge down the middle: two ways round
  [280, 1.5, 22, 26], // columns
  [200, 0, 16, 28], // two walls with gaps in them
  [260, -1.6, 18, 26],
  [420, 0.3, 26, 52], // wide open
  [300, 0.8, 14, 21], // under the temple
  [340, -0.9, 20, 26], // columns come down
  [300, 0.9, 26, 24],
  [240, -1.3, 70, 27], // up, nearly into the storm
  [180, 0, 72, 40],
  [130, 0, 10, 27], // and over the edge again, twice as far
  [350, 1.4, 14, 23],
  [560, 0, 30, 32], // straight for the gate
  [220, 0, 30, 70],
];
export const RIM = 100;
const STEP = 4,
  HULL = 1.7,
  START_Z = 7600,
  LEAN = 0.16; // how much wider it is at the top, as a share
export const START = 34,
  GATE = 4830,
  AGAIN = 4996;
/** A wall across the canyon and the openings in it. `slit` marks the narrow one, which is the quick way. */
export interface Hole {
  readonly a0: number;
  readonly a1: number;
  readonly b0: number;
  readonly b1: number;
  readonly slit?: boolean;
}
export interface Barrier {
  readonly s: number;
  readonly deep: number;
  readonly holes: readonly Hole[];
  /** An arch: only posts and a stone across them. */
  readonly arch?: boolean;
}
const hole = (a0: number, a1: number, b0: number, b1: number, slit = false): Hole => ({ a0, a1, b0, b1, slit });
const WALLS: readonly Barrier[] = [
  { s: 1620, deep: 5, holes: [hole(-12, -5.6, 3, 36, true), hole(4, 21, 5, 30)] },
  { s: 1722, deep: 5, holes: [hole(5, 11.4, 3, 36, true), hole(-21, -4, 13, 38)] },
  { s: 2008, deep: 5, holes: [hole(-17, 17, 5, 11.6, true), hole(-14, 14, 23, 44)] },
  { s: 3236, deep: 6, holes: [hole(-3.2, 3.2, 3, 38, true), hole(8, 21, 18, 42)] },
  { s: 4176, deep: 5, holes: [hole(-10.4, -4, 3, 36, true), hole(4, 19, 12, 36)] },
  { s: 4370, deep: 5, holes: [hole(-13.2, -6.8, 3, 36, true), hole(6.8, 13.2, 3, 36, true), hole(-14, 14, 44, 58)] },
];
const ARCHES = [166, 330, 470, 610, 716, 1310, 1572, 1860, 2070, 2440, 3340, 4010, 4520, 4660];
const UNDER = 27,
  BEAM = 5; // the clear height under an arch's lintel, and how thick that is
/** The ridge: from, to, its middle, and half its thickness. */
export const RIDGE = { s0: 1030, s1: 1284, a: -5, t: 7 } as const;
/** Standing columns: where, to which side, how thick. */
const PILLARS: readonly (readonly [s: number, a: number, r: number])[] = [
  [1352, -9, 3.4],
  [1402, 9, 3.4],
  [1452, -8, 3.4],
  [1502, 9, 3.4],
  [1542, -8, 3.2],
  [2150, -23, 5],
  [2206, 20, 5],
  [2272, -7, 5.4],
  [2330, 27, 5],
  [2392, -25, 5],
  [3700, -17, 4],
  [3746, 15, 4],
  ...[2510, 2556, 2602, 2648, 2694].flatMap(s => [[s, -13.5, 1.9] as const, [s, 13.5, 1.9] as const]),
];
/** The stone roof of the temple: from, to, and how high over the floor. */
const ROOF = { s0: 2484, s1: 2724, b: 25 } as const;
/** Columns that come down across the way: where, and the side they stand on. */
const LOGS: readonly (readonly [s: number, side: 1 | -1])[] = [
  [2806, -1],
  [2872, 1],
  [2938, -1],
  [3012, 1],
  [3078, -1],
  [3150, 1],
  [4074, -1],
];
const LOG = { r: 3.1, near: 185, fall: 1.35 } as const;
/** Sand pouring over the edge, on one side: where, which side, how wide. */
const FALLS: readonly (readonly [s: number, side: 1 | -1, wide: number])[] = [
  [410, 1, 26],
  [560, -1, 30],
  [900, 1, 40],
  [1790, 1, 30],
  [2120, 1, 44],
  [2360, -1, 44],
  [3190, -1, 28],
  [3890, 1, 34],
  [4460, 1, 34],
  [4590, -1, 34],
];
/** Gold arrows in the air. They mark the quickest line, and each one throws the ship forward. */
export const DARTS: readonly (readonly [s: number, a: number, b: number])[] = [
  [112, 0, 9],
  [204, 0, 9],
  [292, 9, 9],
  [372, 11, 9],
  [452, 7, 10],
  [545, -8, 9],
  [630, -10, 9],
  [720, -5, 10],
  [830, 0, 13],
  [930, 0, 10],
  [1020, -20, 9],
  [1110, -23, 9],
  [1200, -23, 9],
  [1377, 0, 9],
  [1477, 0, 11],
  [1596, -8.8, 14],
  [1696, 8.2, 15],
  [1800, 8, 11],
  [1900, 10, 10],
  [1986, 2, 8.4],
  [2100, 0, 13],
  [2220, -4, 17],
  [2310, 8, 15],
  [2420, 0, 12],
  [2532, 0, 9],
  [2625, 0, 10],
  [2716, 0, 9],
  [2838, 11, 7.5],
  [2906, -11, 7.5],
  [2972, 11, 7.5],
  [3046, -11, 7.5],
  [3112, 11, 7.5],
  [3212, 0, 15],
  [3310, -7, 10],
  [3490, 8, 9],
  [3580, 10, 9],
  [3670, 2, 9],
  [3760, -2, 9],
  [3846, 0, 8],
  [3930, 0, 9],
  [4040, -2, 8],
  [4106, 8, 8],
  [4152, -6, 13],
  [4250, -9, 10],
  [4344, -10, 13],
  [4460, 8, 10],
  [4550, -8, 10],
  [4640, 6, 11],
  [4730, 0, 15],
];

interface Spot {
  x: number;
  y: number;
  z: number;
  yaw: number;
  w: number;
  /** Height of the walls over the floor. */
  h: number;
  slope: number;
}
interface Log {
  readonly s: number;
  readonly side: 1 | -1;
  readonly long: number;
  /** Where its foot is, and the angle from upright it ends at. */
  readonly foot: number;
  readonly rest: number;
  readonly root: THREE.Object3D;
  /** Seconds since it let go, or below 0 while it stands. */
  t: number;
  tilt: number;
}
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export class Gorge {
  readonly root = new THREE.Group();
  readonly long: number;
  /** How far along the ship is, and where across. */
  s = START;
  a = 0;
  b = 0;
  /** Held on the line until the start. */
  held = true;
  /** How much the floor has tipped the view, still to be handed on. */
  nod = 0;
  /** What the ship has just flown into or through, for sand.ts to answer. */
  bump: 'wall' | 'stone' | null = null;
  through: Hole | null = null;
  /** How much of a push the raiders' slipstream gives, 0 to 1. */
  tow = 0;
  onFall: (l: { x: number; y: number; z: number }, down: boolean) => void = () => {};
  private tipped = 0;
  private readonly n: number;
  private readonly px: Float32Array;
  private readonly pz: Float32Array;
  private readonly py: Float32Array;
  private readonly yaw: Float32Array;
  private readonly w: Float32Array;
  private readonly spot: Spot = { x: 0, y: 0, z: 0, yaw: 0, w: 1, h: 1, slope: 0 };
  readonly barriers: readonly Barrier[];
  private readonly logs: Log[] = [];

  constructor() {
    const total = LINE.reduce((q, l) => q + l[0], 0),
      n = (this.n = Math.round(total / STEP) + 1),
      bend = new Float32Array(n),
      raw = [new Float32Array(n), new Float32Array(n)];
    this.long = (n - 1) * STEP;
    for (let i = 0, k = 0, from = 0; i < n; i++) {
      while (k < LINE.length - 1 && i * STEP > from + LINE[k][0]) from += LINE[k++][0];
      const l = LINE[k],
        was = LINE[Math.max(0, k - 1)],
        u = smooth(0, 1, (i * STEP - from) / l[0]);
      bend[i] = l[1] / l[0];
      raw[0][i] = lerp(was[2], l[2], u);
      raw[1][i] = lerp(was[3], l[3], u);
    }
    const soft = (a: Float32Array, reach: number) =>
        a.map((_, i) => {
          let q = 0;
          for (let k = -reach; k <= reach; k++) q += a[clamp(i + k, 0, n - 1)];
          return q / (reach * 2 + 1);
        }),
      turn = soft(bend, 8);
    this.py = soft(raw[0], 4);
    this.w = soft(raw[1], 3);
    this.px = new Float32Array(n);
    this.pz = new Float32Array(n);
    this.yaw = new Float32Array(n);
    this.pz[0] = START_Z;
    for (let i = 1; i < n; i++) {
      const a = (this.yaw[i] = this.yaw[i - 1] + turn[i] * STEP);
      this.px[i] = this.px[i - 1] - Math.sin(a) * STEP;
      this.pz[i] = this.pz[i - 1] - Math.cos(a) * STEP;
    }
    this.barriers = [
      ...WALLS,
      ...ARCHES.map(s => {
        const c = this.at(s);
        return { s, deep: 4, arch: true, holes: [hole(-c.w * 0.86, c.w * 0.86, -9, UNDER), hole(-99, 99, UNDER + BEAM, 99)] };
      }),
    ].sort((p, q) => p.s - q.s);
    this.rock();
    this.masonry();
    this.sandfalls();
    this.storm();
    this.gate();
  }

  /* ---------- where things are ---------- */
  /** The line itself, `s` metres along. The object is reused. */
  at(s: number) {
    const f = clamp(s / STEP, 0, this.n - 1.001),
      i = f | 0,
      k = f - i,
      o = this.spot;
    o.x = lerp(this.px[i], this.px[i + 1], k);
    o.y = lerp(this.py[i], this.py[i + 1], k);
    o.z = lerp(this.pz[i], this.pz[i + 1], k);
    o.yaw = lerp(this.yaw[i], this.yaw[i + 1], k);
    o.w = lerp(this.w[i], this.w[i + 1], k);
    o.h = RIM - o.y;
    o.slope = (this.py[i + 1] - this.py[i]) / STEP;
    return o;
  }
  place(s: number, a: number, b: number, out: THREE.Vector3) {
    const c = this.at(s);
    return out.set(c.x + Math.cos(c.yaw) * a, c.y + b, c.z - Math.sin(c.yaw) * a);
  }
  along(x: number, z: number, s: number) {
    for (let k = 0; k < 14; k++) {
      const c = this.at(s),
        d = -(x - c.x) * Math.sin(c.yaw) - (z - c.z) * Math.cos(c.yaw);
      s = clamp(s + clamp(d, -36, 36), 0, this.long);
      if (Math.abs(d) < 0.3) break;
    }
    return s;
  }
  side(x: number, z: number, c: Spot) {
    return (x - c.x) * Math.cos(c.yaw) - (z - c.z) * Math.sin(c.yaw);
  }
  /** How far either wall is from the middle, `b` over the floor. */
  wide(c: Spot, b: number) {
    return c.w * (1 + (LEAN * clamp(b, 0, c.h)) / c.h);
  }
  height(x: number, z: number) {
    return this.at(this.along(x, z, this.s)).y;
  }
  roof(x: number, z: number) {
    const s = this.along(x, z, this.s);
    return s > ROOF.s0 && s < ROOF.s1 ? this.at(s).y + ROOF.b : Infinity;
  }
  /** Half the ridge's thickness there, or nothing past its ends. */
  ridge(s: number) {
    return RIDGE.t * smooth(RIDGE.s0, RIDGE.s0 + 46, s) * smooth(RIDGE.s1, RIDGE.s1 - 46, s);
  }
  solid(x: number, y: number, z: number) {
    const s = this.along(x, z, this.s),
      c = this.at(s),
      a = this.side(x, z, c),
      b = y - c.y;
    if (b < 0 || Math.abs(a) > this.wide(c, b)) return true;
    if (s > ROOF.s0 && s < ROOF.s1 && b > ROOF.b && b < ROOF.b + 6) return true;
    if (Math.abs(a - RIDGE.a) < this.ridge(s)) return true;
    for (const w of this.barriers) if (Math.abs(s - w.s) < w.deep / 2 && !w.holes.some(h => a > h.a0 && a < h.a1 && b > h.b0 && b < h.b1)) return true;
    for (const [ps, pa, r] of PILLARS) if (Math.abs(ps - s) < r && (ps - s) ** 2 + (pa - a) ** 2 < r * r) return true;
    return false;
  }
  /** Where a good pilot would be there. Each of `who` takes openings and ways round of their own, and nobody (-1) takes the quick ones. */
  guide(s: number, who: number, out: { a: number; b: number }) {
    const c = this.at(s),
      bend = wrapAngle(this.at(s + 30).yaw - c.yaw);
    let a = clamp(-bend * 1.6, -0.4, 0.4) * this.at(s).w + (who < 0 ? 0 : (who - 1) * 7),
      b = 9 + (who < 0 ? 0 : who * 1.5);
    if (s > RIDGE.s0 - 70 && s < RIDGE.s1) a = who === 0 || who === 2 ? RIDGE.a + 22 + who * 2 : RIDGE.a - 18;
    for (const [ps, pa, r] of PILLARS)
      if (ps > s - r - 3 && ps < s + 34 && Math.abs(a - pa) < r + 4.5) a = pa + (a === pa ? 1 : Math.sign(a - pa)) * (r + 4.5);
    for (const l of this.logs)
      if (l.s > s - 6 && l.s < s + 36) {
        a = -l.side * c.w * 0.5;
        b = 6.5;
      }
    for (const w of this.barriers) {
      if (w.s < s - 6 || w.s > s + 62) continue;
      const h = w.arch ? w.holes[0] : who < 0 ? w.holes.find(q => q.slit)! : w.holes[who % w.holes.length];
      if (w.arch) b = Math.min(b, UNDER - 5);
      else {
        a = (h.a0 + h.a1) / 2;
        b = clamp(14, h.b0 + 3.2, h.b1 - 3.2);
      }
      break;
    }
    out.a = clamp(a, -c.w + 4, c.w - 4);
    out.b = s > ROOF.s0 - 40 && s < ROOF.s1 ? Math.min(b, 12) : b;
    return out;
  }

  /* ---------- the ship ---------- */
  /** Keeps the ship inside after each step has moved it, as the tunnel does: a wall turns speed into it into speed along it. */
  hold(k: PlayerSkiff, dt: number) {
    const p = k.pos,
      v = k.vel,
      was = this.s,
      s = this.along(p.x, p.z, this.s),
      c = this.at(s),
      slope = c.slope,
      S = Math.sin(c.yaw),
      C = Math.cos(c.yaw),
      pace = v.length();
    // everyone is quick in here: the wind between the walls carries a slow ship further than a fast one
    k.ease = (39 + 0.32 * k.st.cruise + this.tow * 10) / k.st.cruise;
    // and the stick steers all of them, on top of whatever else it does to each. The Arrow turns with it everywhere
    const lean = Math.abs(k.steer);
    if (k.st.trait !== 'stoop' && lean > 0.14 && !this.held) k.veer += Math.sign(k.steer) * ((lean - 0.14) / 0.86) * 1.15 * dt;
    let a = this.side(p.x, p.z, c),
      go = -v.x * S - v.z * C,
      va = v.x * C - v.z * S,
      vb = v.y,
      at = s;
    // the floor falls away and the ship goes with it: the view tips by some of the slope, and this is the rest
    let b = p.y - c.y + slope * go * 0.4 * dt;
    if (this.held) {
      at = START;
      go = va = vb = 0;
      a = 0;
      b = 9 + Math.sin(TIME.value * 2) * 0.3;
    }
    const slide = (na: number, nb: number, soft = false) => {
      // n points away from what was touched
      const into = va * na + (vb - slope * go) * nb;
      if (into >= 0) return;
      va -= na * into;
      vb -= nb * into;
      if (go > 6) go = Math.max(go, Math.sqrt(Math.max(0, pace * pace * (1 - (soft ? 0 : 0.5) * dt) - va * va - vb * vb)));
      if (into < -9 && !soft) this.bump = 'wall';
    };
    let on = 0;
    // the walls, with a cushion a few metres deep
    const wide = this.wide(c, b) - HULL,
      near = smooth(wide - 5, wide, Math.abs(a));
    if (near) {
      va -= Math.sign(a) * near * 34 * dt;
      on = near * 0.4;
      if (Math.abs(a) > wide) {
        a = Math.sign(a) * wide;
        slide(-Math.sign(a), 0);
        on = 1;
      }
    }
    // the floor, and the storm overhead
    if (b < 5) {
      vb += (5 - b) * 16 * dt;
      if (b < 1.7) {
        b = 1.7;
        slide(0, 1, true);
      }
    }
    const lid = at > ROOF.s0 - 4 && at < ROOF.s1 + 4 && b < ROOF.b ? ROOF.b - HULL : c.h - 9;
    if (b > lid - 5) {
      vb -= (b - lid + 5) * 20 * dt;
      if (b > lid) {
        b = lid;
        slide(0, -1, true);
      }
    }
    // the ridge
    const thick = this.ridge(at);
    if (thick > 0.4 && !k.phased) {
      const from = a - RIDGE.a,
        n = Math.sign(from) || 1;
      if (Math.abs(from) < thick + HULL + 4) va += n * 40 * dt;
      if (Math.abs(from) < thick + HULL) {
        a = RIDGE.a + n * (thick + HULL);
        slide(n, 0);
        on = Math.max(on, 0.5);
      }
    }
    if (!k.phased)
      for (const [ps, pa, r] of PILLARS) {
        const ds = at - ps,
          da = a - pa,
          R = r + HULL,
          d2 = ds * ds + da * da;
        if (d2 > R * R) continue;
        const d = Math.sqrt(d2) || 1,
          ns = ds / d,
          n = da / d || 0.1,
          into = go * ns + va * n;
        at = ps + ns * R;
        a = pa + n * R;
        if (into < 0) {
          if (into < -26) this.bump = 'stone';
          va -= n * into;
          go = Math.max(go - ns * into, Math.min(pace, 22) * (ns < 0 ? 0.5 : 1));
          va = n < 0 ? Math.min(va, -18) : Math.max(va, 18);
        }
      }
    // fallen columns, and falling ones
    if (!k.phased)
      for (const l of this.logs) {
        if (l.t < 0 || Math.abs(at - l.s) > LOG.r + HULL) continue;
        const ua = Math.sin(l.tilt) * -l.side,
          ub = Math.cos(l.tilt),
          q = clamp((a - l.foot) * ua + b * ub, 0, l.long),
          da = a - l.foot - ua * q,
          db = b - ub * q,
          d = Math.hypot(da, db) || 1,
          R = LOG.r + HULL - 0.3;
        if (d > R) continue;
        const na = da / d,
          nb = db / d;
        if (was < l.s - LOG.r) {
          go = Math.min(go, 20); // it met it nose first
          this.bump = 'stone';
        }
        a = l.foot + ua * q + na * R;
        b = ub * q + nb * R;
        va += na * 14;
        vb += nb * 14;
      }
    // walls with openings. Near one, an opening draws the ship in a little, or a thumb would never get through
    let edge = 0;
    for (const w of this.barriers) {
      const ahead = w.s - at;
      if (ahead > 46 || ahead < -8) continue;
      let best = w.holes[0],
        far = 1e9;
      for (const h of w.holes) {
        const d = Math.hypot(Math.max(h.a0 - a, a - h.a1, 0), Math.max(h.b0 - b, b - h.b1, 0));
        if (d < far) [best, far] = [h, d];
      }
      const ma = Math.min(HULL * 0.7, (best.a1 - best.a0) / 2 - 0.3),
        ca = clamp(a, best.a0 + ma, best.a1 - ma),
        cb = clamp(b, best.b0 + 1.5, best.b1 - 1.5),
        off = Math.hypot(ca - a, cb - b);
      if (ahead > 0 && off > 0 && off < 7) {
        const t = Math.max(0.12, ahead / Math.max(go, 20));
        va += clamp((ca - a) / t - va, -60, 60) * Math.min(1, 5 * dt);
        vb += clamp((cb - b) / t - vb + slope * go, -60, 60) * Math.min(1, 5 * dt);
      }
      if (best.slit && best.a1 - best.a0 < 9 && ahead < 40 && off < 3) edge = 1;
      if (Math.abs(ahead) > w.deep / 2 + HULL || k.phased) continue;
      if (off <= 0.01) {
        if (was < w.s && at >= w.s) this.through = best;
        continue;
      }
      if (off > 1.4 && ahead > 0 && was < w.s - w.deep / 2 - HULL + 1.5) {
        // into the stone: stopped, and pushed toward the nearest way through
        at = w.s - w.deep / 2 - HULL;
        if (go > 24) this.bump = 'stone';
        go = Math.min(go, 0);
        va = clamp((ca - a) * 3, -26, 26);
        vb = clamp((cb - b) * 3, -26, 26);
      } else {
        a = ca;
        b = cb;
        slide(Math.sign(ca - a) || 0, 0, true);
      }
    }
    k.edgeTo = edge * (k.steer > 0 ? 1 : -1);
    if (at < 8) {
      at = 8;
      go = Math.max(go, 0);
    }
    if (at > this.long - 24) {
      at = this.long - 24;
      go = Math.min(go, 0);
    }
    const o = this.at(at);
    p.set(o.x + Math.cos(o.yaw) * a, o.y + b, o.z - Math.sin(o.yaw) * a);
    v.set(-S * go + C * va, vb, -C * go - S * va);
    if (on && go > 8) {
      const off = wrapAngle(this.at(at + 14).yaw - k.yaw);
      if (Math.abs(off) < 1.7) k.veer += clamp(off * 2.4, -1.5, 1.5) * on * dt;
    }
    // the view tips with the floor ahead
    const tip = Math.atan(this.at(at + 20).slope) * 0.6,
      d = clamp(tip - this.tipped, -0.9 * dt, 0.9 * dt);
    this.tipped += d;
    this.nod += d;
    this.s = at;
    this.a = a;
    this.b = b;
    return this.at(at).y;
  }

  /* ---------- coming and going ---------- */
  reset() {
    this.s = START;
    this.a = this.b = this.nod = this.tipped = this.tow = 0;
    this.held = true;
    this.bump = this.through = null;
    for (const l of this.logs) {
      l.t = -1;
      l.tilt = 0;
      l.root.rotation.z = 0;
    }
  }
  /** Lets the columns go as somebody comes near. */
  update(dt: number, eye: THREE.Vector3) {
    this.sheet.position.set(eye.x, RIM + 13, eye.z);
    for (const l of this.logs) {
      if (l.t < 0) {
        if (this.held || l.s - this.s > LOG.near || l.s < this.s) continue;
        l.t = 0;
        this.onFall(this.place(l.s, l.foot, 3, V()), false);
      }
      const was = l.t;
      l.t += dt;
      const k = l.t / LOG.fall;
      l.tilt = k < 1 ? l.rest * k ** 2.4 : l.rest - Math.abs(Math.sin((k - 1) * 9)) * 0.05 * Math.exp(-(k - 1) * 6);
      l.root.rotation.z = l.tilt * l.side;
      if (was < LOG.fall && l.t >= LOG.fall) this.onFall(this.place(l.s, l.foot - l.side * Math.sin(l.rest) * l.long, Math.cos(l.rest) * l.long, V()), true);
    }
  }

  /* ---------- what is drawn ---------- */
  private readonly mat = this.rockMaterial();
  private readonly stone = patinaMaterial('stone', { metalness: 0.05, envMapIntensity: 0.9 }, REGAL, null, 'mesh');
  private sheet!: THREE.Mesh;
  private rockMaterial() {
    const m = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.75, vertexColors: true });
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vAt, vUpN;')
        .replace('#include <begin_vertex>', 'vec3 transformed = position; vAt = position; vUpN = normal;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vAt, vUpN;\n${GL_NOISE}\nfloat rRough, rSand; vec2 rBump;`)
        .replace(
          '#include <color_fragment>',
          `float far = length(vViewPosition), close = exp(-far * .014);
          vec2 flat2 = vAt.xz;
          float run = vAt.x * .7 + vAt.z, big = vn(flat2 * .045) * .6 + vn(vec2(run * .05, vAt.y * .12)) * .4, mid = vn(vec2(run * .3, vAt.y * .9)) * .6 + vn(vec2(run * .9 + 5., vAt.y * 2.3)) * .4;
          // beds of rock, one on another, worn into each other here and there
          float y = vAt.y + 3.4 * vn(vec2(run * .021, vAt.y * .03)) + .5 * mid, bed = vn(vec2(y * .33, 3.)) * .6 + vn(vec2(y * .95, 9.)) * .4;
          vec3 rock = mix(vec3(.40, .125, .062), vec3(.74, .36, .15), smoothstep(.22, .62, bed));
          rock = mix(rock, vec3(.88, .60, .34), smoothstep(.62, .80, bed));
          rock *= 1. - .42 * smoothstep(.10, .0, abs(fract(y * .125) - .5) - .02) * (.5 + .5 * mid);
          rock *= .74 + .5 * mid * close + .26 * (1. - close);
          float ripple = sin(vAt.z * 1.3 + vAt.x * .7 + vn(flat2 * .09) * 9.);
          vec3 sand = vec3(.78, .47, .205) * (.84 + .3 * big) * (1. + .12 * ripple * close + .1 * (vn(flat2 * .8) - .5));
          rSand = smoothstep(.62, .86, vUpN.y + (mid - .5) * .16);
          diffuseColor.rgb = mix(rock, sand, rSand) * vColor.rgb;
          rBump = vec2(mid - .5, ripple * .12) * close;`,
        )
        .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(rBump.x * (1. - rSand) * .9, rBump.x * (1. - rSand) * 1.1, rBump.y * rSand, 0.)).xyz);');
    };
    return m;
  }
  private rock() {
    const every = 7,
      rows = Math.ceil(this.long / every) + 1,
      half: (readonly [f: number, out: number])[] = [
        [0.02, 0.4],
        [0.1, 0.9],
        [0.24, 1.2],
        [0.27, 4],
        [0.46, 4.4],
        [0.5, 7],
        [0.7, 7.6],
        [0.73, 10.4],
        [0.92, 11],
        [1, 13.5],
      ],
      floor = [-0.96, -0.72, -0.4, 0, 0.4, 0.72, 0.96],
      wide = (half.length + 2) * 2 + floor.length,
      pos: number[] = [],
      col: number[] = [],
      idx: number[] = [],
      put = (s: number, a: number, b: number, shade: number) => {
        const c = this.at(s);
        pos.push(c.x + Math.cos(c.yaw) * a, c.y + b, c.z - Math.sin(c.yaw) * a);
        col.push(shade, shade * lerp(0.94, 1, shade), shade * lerp(0.92, 1, shade));
      };
    for (let i = 0; i < rows; i++) {
      const s = Math.min(this.long, i * every),
        c = { ...this.at(s) },
        shut = smooth(16, 0, s) + smooth(this.long - 16, this.long, s), // both ends close
        cave = s > ROOF.s0 && s < ROOF.s1 ? 0.6 : 1,
        side = (k: 1 | -1) => {
          const up = half.map(([f, out], j) => {
            const b = f * c.h,
              rough = fbm(s * 0.045 + k * 31, b * 0.07 + 7) * 7 + fbm(s * 0.16 + k * 9, b * 0.2) * 2.2; // only outward, so that nothing you see is in the way
            return [k * lerp(this.wide(c, b) + (out + rough) * smooth(0, 0.12, f), 1.5, shut), b, lerp(0.62, 1.08, smooth(0, 0.8, f)) * (j % 2 ? 1 : 0.9) * cave] as const;
          });
          const last = up[up.length - 1][0];
          return [...up, [last + k * 24, c.h + 3 * fbm(s * 0.02, k * 4), 1.05] as const, [last + k * 62, c.h - 2 + 8 * fbm(s * 0.013 + 6, k * 8), 1.05] as const];
        },
        L = side(-1).reverse(),
        F = floor.map(f => [f * c.w * (1 - shut), -0.15 - 0.75 * fbm(s * 0.05 + f * 3, f * 4 + 2) + Math.abs(f) ** 9 * 1.6, lerp(1, 0.7, Math.abs(f) ** 3) * cave] as const);
      for (const [a, b, q] of [...L, ...F, ...side(1)]) put(s, a, b, q);
      if (!i) continue;
      for (let j = 0; j < wide - 1; j++) {
        const o = (i - 1) * wide + j,
          p = o + wide;
        idx.push(o, o + 1, p, o + 1, p + 1, p);
      }
    }
    // the ridge
    const at0 = pos.length / 3,
      over = [-1, -0.92, -0.8, -0.72, -0.5, 0, 0.5, 0.72, 0.8, 0.92, 1],
      high = [-0.02, 0.2, 0.24, 0.6, 0.96, 1.02, 0.96, 0.6, 0.24, 0.2, -0.02],
      count = 40;
    for (let i = 0; i <= count; i++) {
      const s = lerp(RIDGE.s0, RIDGE.s1, i / count),
        c = { ...this.at(s) },
        t = this.ridge(s) * 1.05;
      over.forEach((f, j) => {
        const top = lerp(0.35, 0.94, smooth(0, 0.22, i / count) * smooth(1, 0.78, i / count));
        put(s, RIDGE.a + t * f * (1 - 0.18 * fbm(s * 0.09, j * 0.7)), high[j] * c.h * top, lerp(0.66, 1.08, clamp(high[j], 0, 1)));
      });
      if (!i) continue;
      for (let j = 0; j < over.length - 1; j++) {
        const o = at0 + (i - 1) * over.length + j,
          p = o + over.length;
        idx.push(o, o + 1, p, o + 1, p + 1, p);
      }
    }
    const whole = new THREE.BufferGeometry();
    whole.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    whole.setIndex(idx);
    whole.computeVertexNormals();
    whole.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    // in stretches, so that what is round a bend or behind is skipped
    const per = 24,
      faces = (wide - 1) * 6,
      put2 = (from: number, to: number) => {
        const q = new THREE.BufferGeometry(),
          used = new Map<number, number>(),
          order: number[] = [],
          own = idx.slice(from, to).map(i => {
            let k = used.get(i);
            if (k === undefined) {
              used.set(i, (k = order.length));
              order.push(i);
            }
            return k;
          });
        for (const name of ['position', 'normal', 'color']) {
          const all = whole.attributes[name].array,
            part = new Float32Array(order.length * 3);
          order.forEach((i, j) => part.set(all.subarray(i * 3, i * 3 + 3), j * 3));
          q.setAttribute(name, new THREE.BufferAttribute(part, 3));
        }
        q.setIndex(own);
        const m = new THREE.Mesh(q, this.mat);
        m.receiveShadow = true;
        this.root.add(m);
      },
      end = (rows - 1) * faces;
    for (let o = 0; o < end; o += per * faces) put2(o, Math.min(end, o + per * faces));
    put2(end, idx.length);
  }
  /** Axes at a point of the line: x to the right, y up from the floor, z back the way you came. */
  private frame(s: number) {
    const c = this.at(s);
    return M(c.x, c.y, c.z, 0, c.yaw);
  }
  private masonry() {
    const rng = seeded(808),
      TONES = [0xcfae7c, 0xc49d6c, 0xd9bd8e, 0xb98f60],
      tone = () => TONES[(rng() * 4) | 0],
      own = (s: number, build: (b: GeoBatch, at: THREE.Matrix4) => void, edge = 0.4) => {
        const b = carving(Math.round(s));
        b.round = 0;
        build(b, this.frame(s));
        const m = new THREE.Mesh(carveGeometry(b.build(), edge), this.stone);
        m.castShadow = m.receiveShadow = true;
        this.root.add(m);
      },
      gold = { gold: 1, jitter: 0.1 },
      rough = { rough: 0.45, jitter: 0.14 };
    for (const w of this.barriers) {
      const c = { ...this.at(w.s) };
      own(w.s, (b, at) => {
        const put = (g: THREE.BufferGeometry, x: number, y: number, z: number, o: object, colour = tone(), ry = 0, rz = 0) => b.add(g, at.clone().multiply(M(x, y, z, 0, ry, rz)), colour, o);
        if (w.arch) {
          const x = c.w * 0.95;
          for (const k of [-1, 1]) {
            for (let i = 0; i < 4; i++) put(box(6.4 - i * 0.35, UNDER / 4 + 0.1, w.deep + 1.4 - i * 0.2), k * x, UNDER * (i + 0.5) / 4 - 0.5, 0, rough, tone(), rng() * 0.05);
            put(box(6.6, 0.9, w.deep + 1.8), k * x, UNDER - 1.1, 0, gold, 0xffffff);
          }
          const n = Math.max(3, Math.round(c.w / 7));
          for (let i = 0; i < n; i++) put(box((x * 2 + 8) / n - 0.12, BEAM + rng() * 0.8, w.deep + 1.2), -x - 4 + ((x * 2 + 8) * (i + 0.5)) / n, UNDER + BEAM / 2, 0, rough, tone(), rng() * 0.03, rng() * 0.02 - 0.01);
          put(box(5, 5, w.deep + 2), 0, UNDER + BEAM / 2, 0, gold, 0xffffff, 0, Math.PI / 4);
          return;
        }
        // blocks everywhere but in the openings
        const X = this.wide(c, 50) + 7,
          top = c.h + 2,
          xs = [-X, X, ...w.holes.flatMap(h => [h.a0, h.a1])].sort((p, q) => p - q),
          ys = [-2, top, ...w.holes.flatMap(h => [h.b0, h.b1])].sort((p, q) => p - q);
        for (let i = 0; i + 1 < xs.length; i++)
          for (let j = 0; j + 1 < ys.length; j++) {
            const mx = (xs[i] + xs[i + 1]) / 2,
              my = (ys[j] + ys[j + 1]) / 2,
              dx = xs[i + 1] - xs[i],
              dy = ys[j + 1] - ys[j];
            if (dx < 0.05 || dy < 0.05 || w.holes.some(h => mx > h.a0 && mx < h.a1 && my > h.b0 && my < h.b1)) continue;
            const nx = Math.max(1, Math.round(dx / 9)),
              ny = Math.max(1, Math.round(dy / 7));
            for (let p = 0; p < nx; p++)
              for (let q = 0; q < ny; q++) put(box(dx / nx - 0.04, dy / ny - 0.04, w.deep + rng() * 0.8), xs[i] + (dx * (p + 0.5)) / nx, ys[j] + (dy * (q + 0.5)) / ny, 0, { rough: 0.12, jitter: 0.14 });
          }
        for (const h of w.holes) {
          const t = h.slit ? 0.9 : 0.55,
            d = w.deep + 1.7,
            o = h.slit ? gold : rough;
          for (const x of [h.a0 - t / 2, h.a1 + t / 2]) put(box(t, h.b1 - h.b0 + t * 2, d), x, (h.b0 + h.b1) / 2, 0, o, 0xffffff);
          for (const y of [h.b0 - t / 2, h.b1 + t / 2]) put(box(h.a1 - h.a0, t, d), (h.a0 + h.a1) / 2, y, 0, o, 0xffffff);
        }
      });
    }
    // standing columns, a few to a mesh
    for (let i = 0; i < PILLARS.length; i += 5) {
      const some = PILLARS.slice(i, i + 5);
      own(some[0][0] + 0.4, b => {
        for (const [s, a, r] of some) {
          const c = { ...this.at(s) },
            at = this.place(s, a, 0, V()),
            tall = s > ROOF.s0 && s < ROOF.s1 ? ROOF.b : c.h * (0.72 + rng() * 0.25),
            n = Math.ceil(tall / 9);
          for (let j = 0; j < n; j++) b.add(cyl(r * 0.96, r, tall / n, 10), M(at.x + rng() * 0.4 - 0.2, c.y + (tall * (j + 0.5)) / n, at.z, 0, rng() * 6), tone(), { rough: 0.2, jitter: 0.12 });
          b.add(cyl(r * 1.12, r * 1.12, 1, 10), M(at.x, c.y + tall * (r < 2 ? 0.93 : 0.3), at.z), 0xffffff, gold);
          b.add(cyl(r * 1.1, r * 1.5, 2.2, 8), M(at.x, c.y + 0.9, at.z), tone(), { rough: 0.2 });
        }
      });
    }
    // the temple's roof, and the front of it
    for (let s = ROOF.s0; s < ROOF.s1; s += 48)
      own(s + 0.2, b => {
        for (let q = s; q < s + 47; q += 12) {
          const at = this.frame(q + 6),
            c = { ...this.at(q + 6) },
            X = this.wide(c, 30) + 12;
          b.add(box(X * 2, 5.5, 12.6), at.clone().multiply(M(0, ROOF.b + 3.4, 0)), tone(), { rough: 0.25, jitter: 0.12 });
          b.add(box(X * 2, 1.6, 2.2), at.clone().multiply(M(0, ROOF.b + 0.3, 0)), tone(), { rough: 0.1 });
          for (const k of [-1, 1]) b.add(box(0.7, 0.7, 12.4), at.clone().multiply(M(k * 6.5, ROOF.b + 0.4, 0)), 0xffffff, gold);
        }
      });
    for (const s of [ROOF.s0, ROOF.s1])
      own(s + 0.6, (b, at) => {
        const c = { ...this.at(s) },
          X = this.wide(c, 40) + 10,
          put = (g: THREE.BufferGeometry, x: number, y: number, o: object, colour = tone()) => b.add(g, at.clone().multiply(M(x, y, 0)), colour, o);
        for (let i = 0; i < 5; i++) put(box(X * 2, 5, 8 - i), 0, ROOF.b + 3 + i * 5, { rough: 0.2, jitter: 0.16 });
        for (let i = -3; i <= 3; i++) put(new THREE.OctahedronGeometry(2.4, 0), (i * X) / 4.2, ROOF.b + 14, gold, 0xffffff);
        put(box(X * 2, 1.1, 8.8), 0, ROOF.b + 5.6, gold, 0xffffff);
      });
    // fronts of old buildings cut into the walls where the canyon is wide
    for (const [from, to] of [
      [770, 980],
      [2090, 2420],
      [4420, 4780],
    ])
      for (let s = from; s < to; s += 54) {
        if (this.barriers.some(w => Math.abs(w.s - s) < 16)) continue;
        own(s + 0.8, (b, at) => {
          for (const k of [-1, 1]) {
            const c = { ...this.at(s) },
              x = (y: number) => k * (this.wide(c, y) + 2.4),
              tall = 30 + rng() * 14;
            for (let i = -2; i <= 2; i++) {
              b.add(cyl(1.5, 1.8, tall, 8), at.clone().multiply(M(x(tall / 2), tall / 2, i * 7.4, 0, 0, k * -0.06)), tone(), { rough: 0.15, jitter: 0.1 });
              b.add(cyl(2.1, 1.5, 1.4, 8), at.clone().multiply(M(x(tall), tall, i * 7.4)), 0xffffff, gold);
            }
            for (const [y, h] of [[tall + 2.4, 3.6], [tall + 7, 5]] as const) b.add(box(7, h, 36 - (y - tall) * 1.6), at.clone().multiply(M(x(y) + k * 1.6, y, 0)), tone(), { rough: 0.2, jitter: 0.12 });
            b.add(box(3, 15, 7), at.clone().multiply(M(x(9) + k * 1.4, 9, 0)), 0x4a2a1c, { rough: 0.1 });
          }
        });
      }
    // the columns that come down
    for (const [s, side] of LOGS) {
      const c = { ...this.at(s) },
        foot = side * (c.w - 1.5),
        reach = c.w * 2 + 1,
        rest = 1.02,
        long = reach / Math.sin(rest),
        b = carving(s),
        n = 7,
        root = new THREE.Group();
      b.round = 0;
      for (let i = 0; i < n; i++) b.add(cyl(LOG.r * 0.96, LOG.r, long / n - 0.15, 10), M(0, (long * (i + 0.5)) / n, 0, 0, rng() * 6), tone(), { rough: 0.22, jitter: 0.14 });
      for (const y of [0.16, 0.5, 0.84]) b.add(cyl(LOG.r * 1.12, LOG.r * 1.12, 1.1, 10), M(0, long * y, 0), 0xffffff, gold);
      const m = new THREE.Mesh(carveGeometry(b.build(), 0.3), this.stone),
        at = new THREE.Group();
      m.castShadow = m.receiveShadow = true;
      root.add(m);
      at.applyMatrix4(this.frame(s).multiply(M(foot, 0, 0)));
      at.add(root);
      this.root.add(at);
      this.logs.push({ s, side, long, foot, rest, root, t: -1, tilt: 0 });
    }
  }
  private sandfalls() {
    const pos: number[] = [],
      uv: number[] = [],
      idx: number[] = [];
    for (const [s, side, wide] of FALLS) {
      const n = 6,
        o = pos.length / 3;
      for (let i = 0; i <= n; i++) {
        const q = s + (i / n - 0.5) * wide,
          c = { ...this.at(q) };
        for (const [j, f] of [1.01, 0.96, 0.6, 0].entries()) {
          const b = f * c.h,
            p = this.place(q, side * (this.wide(c, b) + [9, 1, -1.6, -3][j]), b, V());
          pos.push(p.x, p.y, p.z);
          uv.push((i / n) * (wide / 10), f * c.h * 0.1);
          if (i && j) {
            const k = o + i * 4 + j;
            idx.push(k - 5, k - 4, k - 1, k - 1, k - 4, k);
          }
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { uTime: TIME },
        vertexShader: 'varying vec2 vU; varying float vF; void main(){ vU = uv; vec4 p = modelViewMatrix * vec4(position, 1.); vF = exp(-pow(length(p.xyz) * .0021, 2.)); gl_Position = projectionMatrix * p; }',
        fragmentShader: `varying vec2 vU; varying float vF; uniform float uTime; ${GL_NOISE}
          void main(){ float n = vn(vec2(vU.x * 7., vU.y * 1.1 + uTime * 2.6)) * .6 + vn(vec2(vU.x * 19., vU.y * 2.2 + uTime * 3.7)) * .4, e = smoothstep(.05, .55, n + .25 * vn(vec2(vU.x * 1.6, 4.)));
          gl_FragColor = vec4(mix(vec3(.62, .35, .14), vec3(1.05, .74, .40), n), e * .82 * vF); }`,
      }),
    );
    this.root.add(m);
  }
  /** The sandstorm that shuts the canyon in from above: one thin sheet of it, which streams over the walls and moves with the lens. */
  private storm() {
    const g = new THREE.PlaneGeometry(900, 900, 8, 8).rotateX(Math.PI / 2);
    this.sheet = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { uTime: TIME },
        vertexShader: 'varying vec3 vW; varying float vD; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vD = length(position.xz) / 450.; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `varying vec3 vW; varying float vD; uniform float uTime; ${GL_NOISE}
          void main(){ vec2 q = vec2(vW.x * .9 - vW.z * .35, vW.z + vW.x * .35) * vec2(.006, .021) + vec2(-uTime * .23, uTime * .05);
          float n = vn(q) * .55 + vn(q * 2.7 + 7.) * .3 + vn(q * 7. + 3.) * .15;
          gl_FragColor = vec4(mix(vec3(.66, .40, .20), vec3(1.05, .76, .44), n), smoothstep(.32, .74, n) * .72 * smoothstep(1., .55, vD)); }`,
      }),
    );
    this.sheet.renderOrder = -1;
    this.root.add(this.sheet);
  }
  /** The gate at the end, a light over it that can be seen from far off, and past it the ring that starts the race again. */
  private gate() {
    const b = carving(77),
      at = this.frame(GATE),
      R = 25,
      up = 23,
      n = 22;
    b.round = 0;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU,
        big = i % 2 ? 1 : 1.18;
      b.add(box(6.6 * big, (TAU * R) / n - 0.25, 7 * big), at.clone().multiply(M(Math.cos(a) * R, up + Math.sin(a) * R, 0, 0, 0, a)), i % 2 ? 0xcfae7c : 0xdcc294, { rough: 0.25, jitter: 0.12 });
    }
    for (const z of [-3.9, 3.9]) b.add(new THREE.TorusGeometry(R - 3, 0.7, 6, 48), at.clone().multiply(M(0, up, z)), 0xffffff, { gold: 1 });
    for (const k of [-1, 1])
      for (let i = 0; i < 3; i++) b.add(box(9, 56 - i * 13, 9), at.clone().multiply(M(k * (33 + i * 9.4), 28 - i * 6.5 - 2, i * -2)), 0xc49d6c, { rough: 0.3, jitter: 0.12 });
    const m = new THREE.Mesh(carveGeometry(b.build(), 0.4), this.stone);
    m.castShadow = m.receiveShadow = true;
    this.root.add(m);
    const light = (top: number, power: string) =>
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          uniforms: { uTime: TIME },
          vertexShader: 'varying vec2 vU; varying float vR; void main(){ vU = uv; vec4 p = modelViewMatrix * vec4(position, 1.); vR = abs(dot(normalize(normalMatrix * normal), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }',
          fragmentShader: `varying vec2 vU; varying float vR; uniform float uTime; ${GL_NOISE} void main(){ float n = vn(vec2(vU.x * 9., vU.y * ${top.toFixed(1)} - uTime * .9)); gl_FragColor = vec4(vec3(2.2, 1.45, .55) * ${power} * (.55 + .7 * n), 1.); }`,
        }),
      c = this.at(GATE),
      beam = new THREE.Mesh(new THREE.CylinderGeometry(13, 9, 460, 24, 1, true), light(14, 'vR * vR * .5 * (1. - vU.y)')),
      veil = new THREE.Mesh(new THREE.CircleGeometry(R - 3, 48), light(3, '.13'));
    beam.position.set(c.x, 280, c.z);
    veil.position.set(c.x, c.y + up, c.z);
    veil.rotation.y = c.yaw;
    this.root.add(beam, veil);
    const o = this.place(AGAIN, 0, 17, V()),
      ring = carving(78),
      q = new THREE.Group();
    ring.round = 0;
    for (let i = 0; i < 16; i++) ring.add(box(3, 4.1, 3.4), M(Math.cos((i / 16) * TAU) * 12, Math.sin((i / 16) * TAU) * 12, 0, 0, 0, (i / 16) * TAU), i % 2 ? 0xcfae7c : 0xffffff, { gold: i % 2 ? 0 : 1, rough: 0.15 });
    const lens = new THREE.Mesh(new THREE.CircleGeometry(10.6, 40), light(3, '.4'));
    q.add(new THREE.Mesh(carveGeometry(ring.build(), 0.25), this.stone), lens);
    q.position.copy(o);
    q.rotation.y = this.at(AGAIN).yaw;
    this.again = q;
    q.visible = false;
    this.root.add(q);
  }
  /** The ring that starts it all again. It is only there once somebody has been through the gate. */
  again!: THREE.Group;
}
