/* SKYHENGE GUARDIANS / gorge.ts
   The way in to Sandhenge: nine kilometres of open desert that can't be trusted. Over the flats, round a mesa, across ground that
   gives way into a cavern, up a shaft to the top of a plateau, down through a slot canyon and out over the flats again to the gate.
   It is one line with a width and a floor, like the lava tunnel, and two more lines that leave it and come back: a shortcut anybody
   can see and one that is hidden. Everything is placed by how far along a line it is (`s`), how far to the right (`a`) and how far
   over the floor (`b`), and the ship, the raiders and the swarms all fly by those three numbers. What it looks like is in strata.ts
   and wastes.ts. */
import * as THREE from 'three';
import { TAU, clamp, damp, hash2, lerp, noise2, seeded, smooth, wrapAngle } from './config';
import { HOLLOWS } from './hollows';
import { crag } from './pools';
import { TIME } from './textures';
import type { PlayerSkiff } from './entities';

/** Travelling from the start to the gate, a stretch at a time: metres, bend in radians (left is positive), and what it has become by
    its end: height of the floor, half the width of the floor, how high the sides rise and over how many metres outward they do it,
    and whether there is a roof. Sides that take longer than they are high are banks of sand, which carry a ship up instead of
    stopping it. */
type Stretch = readonly [long: number, bend: number, y: number, w: number, h: number, run: number, cave?: 1];
const LINE: readonly Stretch[] = [
  [340, 0.6, 66, 58, 22, 64], // far behind where you arrive, for whoever goes to look
  [360, -0.6, 70, 66, 22, 66],
  [224, 0, 96, 60, 26, 66],
  [76, 0, 94, 60, 26, 66], // before the line, where nothing counts yet: over the crest of a dune
  [320, 0, 66, 64, 26, 66],
  [360, 0, 62, 60, 26, 64],
  [140, 0, 62, 44, 14, 26],
  [120, 0, 62, 44, 14, 26], // between the stands
  [200, -0.4, 60, 42, 20, 52], // the valley between the dunes
  [210, 1.5, 72, 38, 26, 62],
  [210, -0.7, 58, 42, 24, 58],
  [230, -1.3, 50, 38, 26, 62],
  [230, 1.2, 68, 42, 24, 58],
  [300, -0.3, 74, 46, 22, 54],
  [260, 0, 58, 46, 62, 12], // the mesa closes in, with a door in it straight ahead
  [240, -1.6, 52, 28, 72, 6],
  [260, 0.8, 40, 24, 82, 6],
  [320, 2.1, 52, 26, 70, 6], // round the back of it
  [240, -1.3, 56, 28, 60, 8],
  [200, 0.2, 60, 44, 20, 50],
  [190, -0.9, 70, 40, 26, 62], // needles of rock, and the back of something under the sand
  [190, 1.4, 56, 42, 26, 62],
  [180, 0.3, 66, 46, 24, 58], // the first cracks
  [260, -1, 60, 50, 22, 56],
  [170, 0, -6, 44, 56, 6, 1], // the ground gives way
  [130, 0, -14, 46, 54, 6, 1],
  [300, 1.6, -20, 40, 52, 5, 1],
  [280, -1.7, -8, 34, 44, 5, 1],
  [240, 0, -28, 74, 86, 8, 1], // the great hall
  [280, -1.6, -34, 36, 48, 5, 1],
  [300, 1.8, -16, 30, 42, 5, 1],
  [160, 0, -6, 34, 54, 5, 1],
  [260, 0, 104, 32, 42, 5, 1], // the shaft
  [240, 0.3, 108, 50, 8, 30], // the top of the plateau
  [170, 0, 26, 26, 84, 6], // and off the edge of it
  [260, -1.6, 20, 20, 84, 5], // the slot canyon
  [240, 1.8, 32, 21, 76, 5],
  [260, -1.7, 16, 22, 82, 5],
  [260, 1.4, 34, 24, 64, 7],
  [220, 0, 50, 42, 20, 50],
  [170, -1.1, 64, 40, 26, 62], // everything it has left, out in the open
  [170, 1.5, 46, 42, 26, 62],
  [160, 0.4, 60, 46, 24, 60],
  [210, -1.3, 48, 42, 24, 58],
  [210, 0.7, 52, 42, 22, 56],
  [260, 0, 50, 46, 16, 30],
  [220, 0, 50, 60, 20, 50],
  [280, 0, 50, 60, 26, 66],
  [420, 0.4, 62, 62, 24, 64], // and on past the end
  [260, 0.35, 54, 58, 26, 64], // where the scorpion runs, and nobody else goes until it does
  [300, 0.5, 66, 54, 28, 64],
  [320, -0.7, 52, 52, 28, 62],
  [320, 0.6, 62, 48, 26, 58],
  [200, 0, 52, 44, 50, 26], // rock comes up on both sides
  [110, 0, 36, 40, 62, 7],
  [110, 0, 8, 38, 54, 6, 1], // and over
  [170, 0.25, -26, 37, 48, 5, 1],
  [150, 0, -40, 40, 46, 5, 1], // into its den
];
const STEP = 4,
  AT_LINE = { s: 34, b: 9 },
  AT_GATE = { s: 8722, b: 20 }, // clear of the ring, so that the lens is too
  OVER = 3.4, // this far over the open sand a ship is let down, and how far ahead, in seconds, it looks for dunes
  AHEAD = [0.2, 0.4, 0.65, 1],
  _tide = { slope: 0, bare: 0 },
  BACK = 1820, // how much of it lies before the line. A whole number of strata.ts's rows as well
  START_Z = 9800;
/** Where you arrive, the line and the gate. */
export const HULL = 1.7,
  REACH = 1.1, // seconds before a wall that a roll can begin to go through it
  IN = -836,
  START = 34,
  GATE = 8700,
  /** As far back and as far on as anybody can go, until the scorpion runs. Over the last stretch to either the wind blows against them. */
  FIRST = -1500,
  LAST = 9490,
  /** How high the desert lies, away from the line. */
  LAND = 58;
/** Once the scorpion is free the storm has buried the course (`buried`): from here on there is only open sand, right up to the den. Up to here it all stays as it
    is, since the race begins again from there. It has to be where one of strata.ts's pieces of ground ends. */
export const SEAM = 532,
  /** The hole in the den's roof then, which is the way in: how wide it is, how high its lip lies over the rock under it, and how far out the hill it is in goes. */
  SKYLIGHT = { r: 50, lip: 9, crest: 84, foot: 330 } as const;
/** The hollow between where you arrive and the line, where the oasis is once the desert is free: where the ruin stands in it, how high its floor lies,
    which is level, how much wider the valley is there, and from where to where it goes. */
export const LAKE = { s: -365, floor: 52, wide: 62, s0: -640, s1: -130 } as const;
const hollow = (s: number) => smooth(-625, -500, s) * smooth(-150, -262, s);
/** Where there is rock overhead, in the race and on the way down to the den, and where the ground that falls in begins. */
export const ROOF = { s0: 3985, s1: 5955 } as const,
  MOUTH = { s0: 11230, s1: 1e5 } as const,
  PIT = { s0: 3846, s1: 3988 } as const,
  CRACKS = { s0: 3380, s1: 3860 } as const;
/** Whether the main line has a roof there. */
export const roofed = (s: number) => (s > ROOF.s0 && s < ROOF.s1) || s > MOUTH.s0;
/** The first shortcut: where in it the sand comes down over its mouth, and the door. It leaves the canyon at a slant, so its right side is
    in the open for a long way. The mouth stands where the rock has closed in on that side as well, and the door well inside. */
export const FALL = 142,
  DOOR = 200;
/** The air that rises up the shaft. */
export const SHAFT = { s0: 5690, s1: 6000 } as const;

/** A wall across the way and the openings in it. `slit` marks a narrow one, which is the quick way. */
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
  holes: readonly Hole[];
  /** Built only this high. */
  readonly tall?: number;
  /** An arch: posts this far from the middle and a stone across them. */
  readonly arch?: number;
  /** A door, which opens by itself in front of whoever comes in (sand.ts). */
  readonly door?: boolean;
}
/** A roll through an opening, from where Space was pressed: the opening, the path into it, and how many turns the ship has made by the
    time it is in the wall and at the end. `turn` is positive to the left. */
interface Thread {
  readonly w: Barrier;
  readonly h: Hole;
  readonly lane: Lane;
  /** Where it goes through. */
  readonly a: number;
  readonly b: number;
  u0: number;
  long: number;
  a0: number;
  b0: number;
  /** Metres across and up for each metre forward, as it set out. */
  ma: number;
  mb: number;
  go: number;
  turn: number;
  inWall: number;
  end: number;
  /** It is out on the other side, and only levels out. */
  done?: boolean;
}
const hole = (a0: number, a1: number, b0: number, b1: number, slit = false): Hole => ({ a0, a1, b0, b1, slit });
const over = (b: number) => hole(-999, 999, b, 999);
const UP = 999;
const WALLS: readonly Barrier[] = [
  { s: 1424, deep: 4, tall: 26, holes: [hole(-15, -8.4, 0, 21, true), hole(16, 40, 0, UP), over(26)] },
  { s: 2140, deep: 5, holes: [hole(-10, -3.6, 3, 36, true), hole(3, 18, 6, 32)] },
  { s: 2520, deep: 5, holes: [hole(4.6, 11, 3, 36, true), hole(-19, -4, 13, 38)] },
  { s: 4640, deep: 5, holes: [hole(-17, 17, 4, 10.4, true), hole(-14, 14, 20, 34)] },
  { s: 5290, deep: 5, holes: [hole(-3.2, 3.2, 3, 30, true), hole(8, 24, 14, 32)] },
  { s: 6560, deep: 5, holes: [hole(-10, -3.6, 3, 36, true), hole(3, 16, 14, 38)] },
  { s: 6760, deep: 5, holes: [hole(4, 10.4, 3, 36, true), hole(-16, -2, 16, 40)] },
  { s: 7140, deep: 5, holes: [hole(-3.2, 3.2, 3, 38, true), hole(-20, 20, 42, 60)] },
  { s: 8010, deep: 4, tall: 24, holes: [hole(8, 14.4, 0, 19, true), hole(-38, -14, 0, UP), hole(40, 66, 0, UP), over(24)] },
];
/** Arches: where, and how far apart their posts are if not the whole width. */
const ARCHES: readonly (readonly [s: number, half?: number])[] = [[190], [860, 26], [1700], [1960], [2350], [2850], [2960, 30], [3300, 24], [4330], [5080], [6110, 24], [6450], [6660], [6930], [7300], [7700, 30], [8380, 28]];
export const UNDER = 27,
  BEAM = 5; // the clear height under an arch's lintel, and how thick that is

/** `bone` is what is left of something that died here; wastes.ts draws those. */
export type PillarKind = 'column' | 'spire' | 'tooth' | 'bone';
export interface Pillar {
  readonly s: number;
  readonly a: number;
  readonly r: number;
  readonly tall: number;
  readonly kind: PillarKind;
}
/** Columns that come down across the way: where, and the side they stand on. */
const LOGS: readonly (readonly [s: number, side: 1 | -1])[] = [
  [6810, -1],
  [6880, 1],
  [7030, -1],
  [7210, 1],
];
export const LOG = { r: 3.1, near: 185, fall: 1.35 } as const;
/** Teeth of the cavern's roof that come down: where across, and whether they wait for somebody to shoot them. */
const DROPS: readonly (readonly [s: number, a: number, gem?: 1])[] = [
  [4190, -14],
  [4300, 0, 1],
  [4420, 16],
  [4560, 3, 1],
  [4800, -26],
  [4850, 22],
  [4900, -4, 1],
  [5030, 12],
  [5200, 8],
  [5370, -9],
  [5500, 0, 1],
];
/** Where the storm stands across the way until the race begins. */
export const BAR = 128;
/** Rib cages to fly through: from where, how many pairs, and how far apart the feet are. */
export const RIBS: readonly { s: number; n: number; half: number; tall: number }[] = [
  { s: 1190, n: 8, half: 27, tall: 32 },
  { s: 3060, n: 5, half: 22, tall: 26 },
  { s: 7880, n: 7, half: 29, tall: 34 },
];
export const RIB_GAP = 15;
/** Wrecks of sky ships beside the way: where, how far out, how they are turned. */
export const WRECKS: readonly (readonly [s: number, a: number, turn: number])[] = [
  [780, 92, 0.5],
  [3330, -96, -0.7],
  [8290, 88, 2.4],
];
/** How many places the sand can be pushed up in at once. */
export const MOUNDS = 6;
export const DROP = { r: 4.4, long: 26, near: 190, fall: 0.95 } as const;
/** The two ways that leave the line and come back to it. */
const WAYS: readonly { from: number; to: number; w: number; h: number; run: number; sag: number }[] = [
  { from: 1770, to: 2810, w: 13, h: 24, run: 2, sag: 9 },
  { from: 4210, to: 5570, w: 13, h: 22, run: 4, sag: 20 },
];

export interface Spot {
  x: number;
  y: number;
  z: number;
  yaw: number;
  w: number;
  /** Height of the sides over the floor, and of the roof where there is one. */
  h: number;
  run: number;
  slope: number;
  /** How fast it turns there, in radians a metre, to the left above 0. */
  bend: number;
  /** 1 under rock, 0 in the open. */
  cave: number;
}
export interface Log {
  readonly lane: Lane;
  readonly s: number;
  readonly side: 1 | -1;
  readonly long: number;
  /** Where its foot is, and the angle from upright it ends at. */
  readonly foot: number;
  readonly rest: number;
  /** Seconds since it let go, or below 0 while it stands. */
  t: number;
  tilt: number;
}
export interface Drop {
  readonly s: number;
  readonly a: number;
  readonly gem: boolean;
  /** How high its point is over the floor. */
  b: number;
  readonly from: number;
  t: number;
}
/** Before each swarm, one in the open where the raiders fly close, and one in each shortcut. */
const BOMBS: readonly (readonly [s: number, a: number, b: number, way?: number])[] = [
  [2235, 11, 9],
  [2690, -12, 10],
  [3560, 24, 9],
  [4440, -14, 10],
  [5165, -12, 11],
  [6150, 14, 13],
  [6850, 9, 9],
  [7800, 14, 8],
  [8325, -12, 9],
  [330, 0, 9, 0],
  [480, 0, 9, 1],
  // and after the scorpion, high enough for it to run by underneath
  [9660, 17, 27],
  [10110, -18, 27],
  [10560, 18, 27],
  [10980, -14, 27],
];
export interface Dart {
  /** Only there while the scorpion runs. */
  readonly hunt?: boolean;
  readonly lane: Lane;
  readonly s: number;
  readonly a: number;
  readonly b: number;
}
/** How far the sun rings stand from each other. The push of one lasts about as long as it takes to the next (sand.ts). */
const APART = 162;
interface Stop {
  readonly s: number;
  readonly a: number;
  readonly b: number;
  /** Right before something that has to be got past. */
  readonly firm: boolean;
}
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const COLS = ['x', 'y', 'z', 'yaw', 'w', 'h', 'run', 'cave'] as const;
type Column = (typeof COLS)[number];

/** The small dunes away from the line, by where in the world you are. */
const dune = (x: number, z: number) => LAND - 5 + 11 * crest(x * 0.0061 + z * 0.0024, z * 0.0098) ** 1.6 + 4 * crest(x * 0.017 + 9, z * 0.026 + x * 0.006) - 2 * noise2(x * 0.05, z * 0.05);
/** And the great ones that stand further out. They run across the wind, and shut the view in on every side. */
const great = (x: number, z: number) => 78 * crest(x * 0.0031 + z * 0.0011 + 3 * noise2(x * 0.0012, z * 0.0016), z * 0.0021 - x * 0.0008) ** 1.8 + 26 * crest(x * 0.0074 - z * 0.003 + 5, z * 0.0062) ** 1.5;
const crest = (u: number, v: number) => 1 - Math.abs(noise2(u, v) * 2 - 1);

/** The scorpion's den: one great round room at the end of the way down. `r` is how wide it is, `wall` how high its sides go straight up, and
    `h` how high the roof is in the middle. */
/** How far into the den the sand in the way out comes. The scorpion keeps 46 m from the wall, so it never stands on it. */
export const DRIFT = 43,
  LAP = 58; // and past either side of the opening
export class Den {
  readonly r = 165;
  readonly wall = 50;
  readonly h = 122;
  x = 0;
  y = 0;
  z = 0;
  /** The direction in from the way down, as the line has it. */
  yaw = 0;
  /** How far the storm has filled the way out with sand, 0 to 1. */
  shut = 0;
  /** The way out where it meets the wall: how far it reaches to either side, and how high it is. */
  readonly gap = { w: 0, h: 0 };
  /** The things that stand in it. */
  readonly posts: { readonly x: number; readonly z: number; readonly r: number; readonly top: number }[] = [];
  far(x: number, z: number) {
    return Math.hypot(x - this.x, z - this.z);
  }
  has(x: number, z: number) {
    return this.far(x, z) < this.r;
  }
  /** Height of its floor, which is a shallow bowl of sand, and of its roof, over the lowest there is. */
  floor(x: number, z: number) {
    const d = this.far(x, z) / this.r;
    return this.y + 1.2 * noise2(x * 0.03, z * 0.03) * smooth(1, 0.85, d) + 7 * smooth(0.72, 1, d) * (1 - this.door(x, z)) + (this.shut && this.shut * this.drift(x, z));
  }
  /** Height of the sand that the storm leaves in the way out once that is full: over the top of it against the wall and past both sides,
      so that there is no gap to look or fly through, and down to the floor well inside. */
  drift(x: number, z: number) {
    const S = Math.sin(this.yaw),
      C = Math.cos(this.yaw),
      a = (x - this.x) * C - (z - this.z) * S;
    if ((x - this.x) * S + (z - this.z) * C < 0) return 0;
    const top = (this.gap.h + 11) * smooth(this.gap.w + LAP, this.gap.w + 4, Math.abs(a) + 12 * (noise2(x * 0.05, z * 0.05 + 11) - 0.5) * smooth(this.gap.w + 8, this.gap.w + 24, Math.abs(a)));
    if (!top) return 0;
    const in_ = this.r - 5 - this.far(x, z),
      f = clamp(in_ / (DRIFT - 16 + 11 * noise2(x * 0.045 + 2, z * 0.045)), 0, 1);
    return top * (1 - f) ** 1.35 * (1 + 0.16 * (noise2(x * 0.09, z * 0.09 + 7) - 0.5) * smooth(0, 0.25, f));
  }
  /** How high the roof is over the floor, so far from the middle. */
  dome(far: number) {
    return this.wall + (this.h - this.wall) * Math.sqrt(1 - Math.min(1, far / this.r) ** 2);
  }
  top(x: number, z: number) {
    const d = Math.min(1, this.far(x, z) / this.r);
    return this.y + this.wall + (this.h - this.wall) * Math.sqrt(1 - d * d) + 5 * (noise2(x * 0.05 + 3, z * 0.05) - 0.5) * smooth(1, 0.9, d);
  }
  /** 1 in front of the way out, 0 away from it. */
  door(x: number, z: number) {
    const S = Math.sin(this.yaw),
      C = Math.cos(this.yaw),
      a = (x - this.x) * C - (z - this.z) * S,
      on = (x - this.x) * S + (z - this.z) * C; // back the way one came
    return on > 0 ? smooth(62, 40, Math.abs(a)) : 0;
  }
  /** Some place in it: `u` to the right of the way in and `v` further in, from the middle. */
  put(u: number, b: number, v: number, out: THREE.Vector3) {
    const S = Math.sin(this.yaw),
      C = Math.cos(this.yaw),
      x = this.x + C * u - S * v,
      z = this.z - S * u - C * v;
    return out.set(x, this.floor(x, z) + b, z);
  }
}

/** One line through the desert, as rows of numbers every few metres. */
export class Lane {
  readonly long: number;
  readonly barriers: Barrier[] = [];
  readonly pillars: Pillar[] = [];
  private readonly n: number;
  private readonly spot: Spot = { x: 0, y: 0, z: 0, yaw: 0, w: 1, h: 1, run: 1, slope: 0, bend: 0, cave: 0 };
  /** Where it leaves the main line and comes back to it, in metres along that one. */
  constructor(
    private readonly col: Record<Column, Float32Array>,
    readonly from = 0,
    readonly to = 0,
    /** What `s` is at its first row: below 0 on the main line, which has some desert before the start. */
    readonly s0 = 0,
  ) {
    this.n = col.x.length;
    this.long = (this.n - 1) * STEP + s0;
  }
  /** The line itself, `s` metres along. The object is reused. */
  at(s: number) {
    const f = clamp((s - this.s0) / STEP, 0, this.n - 1.001),
      i = f | 0,
      k = f - i,
      o = this.spot,
      c = this.col;
    o.x = lerp(c.x[i], c.x[i + 1], k);
    o.y = lerp(c.y[i], c.y[i + 1], k);
    o.z = lerp(c.z[i], c.z[i + 1], k);
    o.yaw = lerp(c.yaw[i], c.yaw[i + 1], k);
    o.w = lerp(c.w[i], c.w[i + 1], k);
    o.h = lerp(c.h[i], c.h[i + 1], k);
    o.run = lerp(c.run[i], c.run[i + 1], k);
    o.cave = lerp(c.cave[i], c.cave[i + 1], k);
    o.slope = (c.y[i + 1] - c.y[i]) / STEP;
    o.bend = (c.yaw[i + 1] - c.yaw[i]) / STEP;
    return o;
  }
  place(s: number, a: number, b: number, out: THREE.Vector3) {
    const c = this.at(s);
    return out.set(c.x + Math.cos(c.yaw) * a, c.y + b, c.z - Math.sin(c.yaw) * a);
  }
  /** How far along the point nearest to a spot is, looking from `s`. A metre along the line is more than a metre out on the outside of a bend and
      less on the inside. Without that the steps got longer and longer from as far out as the bend is wide, and a ship there hung in the air. */
  along(x: number, z: number, s: number) {
    for (let k = 0; k < 14; k++) {
      const c = this.at(s),
        d = -(x - c.x) * Math.sin(c.yaw) - (z - c.z) * Math.cos(c.yaw);
      s = clamp(s + clamp(d / Math.max(0.25, 1 + this.side(x, z, c) * c.bend), -36, 36), this.s0, this.long);
      if (Math.abs(d) < 0.3) break;
    }
    return s;
  }
  side(x: number, z: number, c: Spot) {
    return (x - c.x) * Math.cos(c.yaw) - (z - c.z) * Math.sin(c.yaw);
  }
  /** How far either side is from the middle, `b` over the floor. */
  wide(c: Spot, b: number) {
    return c.w + c.run * clamp(b / c.h, 0, 1);
  }
  /** Height of the sand over the floor, `a` from the middle. */
  bank(c: Spot, a: number) {
    return c.run > c.h ? c.h * smooth(0, 1, (Math.abs(a) - c.w) / c.run) : 0;
  }
  /** How high a ship can go there. */
  lid(c: Spot, s: number, main: boolean) {
    const open = Math.max(c.h - 9, 56);
    if (!main) return c.h - HULL - 1;
    return lerp(open, c.h - 4, Math.max(smooth(ROOF.s0 - 70, ROOF.s0, s) * smooth(ROOF.s1 + 50, ROOF.s1, s), smooth(MOUTH.s0 - 70, MOUTH.s0, s)));
  }
}

interface Mark {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly r: number;
  readonly s: number;
  /** How high its banks are there and how far they reach out, or 0 where it isn't open. */
  readonly h: number;
  readonly run: number;
}
/** How much of its speed a gust's storm takes from whoever is in it. */
export const THICK = 0.36;
/** The squares of the sheet of desert under everything, and of the free sand over the course. */
export const GRID = 28,
  FINE = GRID / 2,
  /** How many of the finer ones there are to a side of one piece (strata.ts). */
  TILE = 28;
const EDGE = 460; // how far from the old course a ship can go out there
const GLIDE = 22; // metres a second, while there is something to look at in front of it
const STEP_UP = 3.4; // how much higher than a ship the rock at the oasis may be for the ship to be lifted onto it
/** Whether a thing is there while there is a course, once that lies under the sand, or both. */
export type When = 'race' | 'free' | 'both';
/** Something round that stands on the ground and can't be flown through. */
export interface Block {
  readonly x: number;
  readonly z: number;
  readonly r: number;
  readonly top: number;
}
/** Two slabs that lean together over the sand (wells.ts): something to fly between, from either end. `foot` is how far from the middle their
    inner faces are at the ground, `top` how high those meet, `deep` half of how far it is through, and `thick` how thick they are. */
export interface Tent {
  readonly s: number;
  readonly a: number;
  readonly at: THREE.Vector3;
  readonly foot: number;
  readonly top: number;
  readonly deep: number;
  readonly thick: number;
}
/** How much of the way from the crest of a bank to the lie of the land it is there, 0 to 1, `d` metres past it. `slant` is how far the bank
    reaches out for each metre it goes up. */
export const crestward = (d: number, slant: number) => {
  const steep = smooth(2.4, 1, slant);
  return smooth(lerp(4, 50, steep), lerp(60, 150, steep), d);
};
const NONE: readonly Block[] = [];
const ROOMY = 64; // the squares that rocks are sorted into
const CELL = 128,
  HIGH = 190, // how high over the floor a ship can climb in the open
  OUT = 260, // how far past the banks of an open stretch a ship can go
  EVERY = 16, // how often that is worked out
  WIDE = 330; // how far from the line's sides the great dunes are as high as they get

export class Gorge {
  readonly root = new THREE.Group();
  readonly main: Lane;
  /** The shortcut behind the door, and the one behind the falling sand. */
  readonly ways: readonly Lane[];
  readonly long: number;
  readonly den = new Den();
  /** How far on along the line anybody can go: past the end of it once the scorpion has run. */
  last: number = LAST;
  /** In the den, and past the end of the line. */
  inside = false;
  readonly logs: Log[] = [];
  readonly drops: Drop[] = [];
  readonly darts: Dart[] = [];
  /** Bomb charges, each a little before something worth a bomb, and a little off the quickest line. */
  readonly bombs: Dart[] = [];
  /** The line the ship is on, and how far along it. */
  lane: Lane;
  private u = START;
  /** How far along the whole way the ship is, and where across. On a shortcut it is what that is worth on the main line. */
  s = START;
  a = 0;
  b = 0;
  /** Held on the line until the start, and how firmly: a ship that has just come in is let run out and brought to its place. */
  held = true;
  /** Where it is held: on the line, or at the gate when the race is won. */
  private berth: { readonly s: number; readonly b: number } = AT_LINE;
  grip = 1;
  /** How far the ship is held back to a glide, 0 to 1. It turns and climbs as ever, and only goes slowly. */
  glide = 0;
  /** The storm stands across the way, and nobody gets past it. */
  barred = false;
  /** The course lies under the sand, and all that is left past `SEAM` is open desert. Set it before anything asks where the ground is. */
  buried = false;
  /** Nothing comes loose any more. */
  calm = false;
  /** How much the floor has tipped the view, still to be handed on. */
  nod = 0;
  /** What the ship has just flown into or through, for sand.ts to answer. */
  bump: 'wall' | 'stone' | null = null;
  through: Hole | null = null;
  /** How much of a push the raiders' slipstream gives, 0 to 1, and riding the sand that the scorpion throws up. */
  tow = 0;
  surf = 0;
  /** Where the sand itself is pushed up from below: x, z, how far out it reaches and how high. The ground's shader has the same. */
  readonly mounds = Array.from({ length: MOUNDS }, () => new THREE.Vector4(0, 0, 1, 0));
  /** Ready to be thrown upward, metres a second. */
  toss = 0;
  onFall: (l: { x: number; y: number; z: number }, what: 'cracks' | 'column' | 'tooth', drop?: Drop) => void = () => {};
  private tipped = 0;
  /** Nobody is on a course, and the ship goes where it is pointed and nowhere else. */
  free = false;
  /** It is a race, for the raiders or after the scorpion. */
  racing = false;
  /** A gust that has just thrown the ship back, for sand.ts to show: which way it blows. */
  blown: { x: number; z: number } | null = null;
  /** How deep in a gust's storm the ship is, 0 to 1 (gust.ts). */
  sand = 0;
  /** How long until the next one can, and how long this one still brings the nose round, and to where. */
  private calmT = -9;
  private turnT = 0;
  private turnTo = 0;
  private wayOut = 1;
  /** One hard gust, for whoever gets to where the desert ends: it throws the ship back and turns it round, and then it is over. Nothing out
      there leans on a ship all the time. `to` is where its nose is brought. */
  private blast(k: PlayerSkiff, x: number, z: number, hard: number, to: number | null) {
    if (this.calmT > 0) return;
    this.calmT = 2.2;
    this.blown = { x, z };
    k.blow(x * hard, z * hard);
    if (to === null) return;
    this.turnT = 1.8;
    this.turnTo = to;
  }
  /** The roll through an opening that is going on. */
  thread: Thread | null = null;
  /** The opening the ship is in or has just come out of, until the camera is through it too. */
  private gone: { w: Barrier; h: Hole; lane: Lane } | null = null;
  /** How the ship was moving after the last step: along, across, and up from the floor. */
  private readonly pace = { go: 0, va: 0, vb: 0 };
  /** The open parts of the line every few metres, and the parts with rock overhead. */
  private readonly rough: Mark[] = [];
  private readonly under: Mark[] = [];
  private readonly cells = new Map<number, Mark[]>();

  /** What stands about in the desert and stops a ship: round, and so high. In the world's own numbers. */
  /** The hull of the first racer, which can be flown through: a vault along the course, `r` wide inside. secrets.ts builds it. */
  readonly hulk = { s: -1150, a: -40, turn: 0.12, half: 46, r: (u: number) => 15 + 5.5 * Math.cos((u / 46) * 1.45), x: 1e6, y: 0, z: 1e6, yaw: 0 };
  /** Round places that nothing else may grow in. */
  readonly kept: readonly (readonly [s: number, a: number, r: number])[] = [
    [-1330, 34, 42],
    [-1150, -40, 78],
    [-1078, -70, 30],
    [8965, -112, 36],
    [9100, 116, 36],
    [9275, 0, 56],
    // the oasis, with the rock that stands round it
    [LAKE.s, 0, 128],
    [LAKE.s + 40, 120, 104],
    [LAKE.s - 60, 130, 70],
    [LAKE.s + 105, 10, 84],
    [LAKE.s + 8, -145, 84],
    [LAKE.s - 90, 0, 104],
    ...HOLLOWS.map(h => [h.s, h.a, h.r + 14] as const),
  ];
  /** Whether a spot is in one of them. */
  taken(x: number, z: number, pad = 0) {
    if (this.den.far(x, z) < this.den.r + 60 + pad) return true;
    return this.kept.some(([s, a, r]) => {
      const o = this.place(s, a, 0, _at);
      return (o.x - x) ** 2 + (o.z - z) ** 2 < (r + pad) ** 2;
    });
  }
  readonly blocks: Block[] = [];
  /** Rock that hangs free, so that there is a way under it. */
  /** The slabs of a well that is still shut, and a wall with one opening that stands for them when a ship rolls through. */
  private slabs: Tent | null = null;
  private slot: Barrier | null = null;
  readonly balls: { x: number; y: number; z: number; r: number }[] = [];
  /** The same for what the desert is strewn with, by the square it stands in: there is far too much of it to go through every time. Shots and
      the lens stop at these as well. */
  private readonly rocks = { race: new Map<number, Block[]>(), free: new Map<number, Block[]>() };
  /** `when` it is there: while the course is, once that is buried, or always. */
  rock(q: Block, when: When = 'both') {
    const far = q.r + HULL,
      to = (v: number) => Math.floor(v / ROOMY);
    for (const [w, to_] of Object.entries(this.rocks))
      if (when === 'both' || when === w)
        for (let i = to(q.x - far); i <= to(q.x + far); i++)
          for (let j = to(q.z - far); j <= to(q.z + far); j++) {
            const k = (i + 500) * 1024 + j;
            to_.get(k)?.push(q) ?? to_.set(k, [q]);
          }
  }
  /** The rocks that a ship there could be touching. */
  strewn(x: number, z: number): readonly Block[] {
    return this.rocks[this.buried ? 'free' : 'race'].get((Math.floor(x / ROOMY) + 500) * 1024 + Math.floor(z / ROOMY)) ?? NONE;
  }
  /** How far past the banks a ship can go, to the right and to the left, along the main line. */
  private readonly out: readonly [Float32Array, Float32Array];
  private readonly sheet = new Map<number, number>();
  /** The long rise and fall of the main line without any of its ripples, every few metres, and how open it is there. A ship is carried along
      this. Carried along the floor itself, flying straight ahead was a rocking chair. */
  private ride = new Float32Array(0);
  private bare = new Float32Array(0);
  /** How steep that is, and how open. */
  private tide(s: number, out: { slope: number; bare: number }) {
    const i = clamp(Math.round((s - this.main.s0) / STEP), 1, this.ride.length - 2);
    out.slope = (this.ride[i + 1] - this.ride[i - 1]) / (2 * STEP);
    out.bare = this.bare[i];
    return out;
  }

  constructor() {
    this.main = this.survey();
    this.lane = this.main;
    this.long = this.main.long;
    {
      const c = this.main.at(this.long),
        d = this.den,
        half = c.w + c.run,
        on = Math.sqrt(d.r * d.r - half * half) - 1;
      d.x = c.x - Math.sin(c.yaw) * on;
      d.y = c.y;
      d.z = c.z - Math.cos(c.yaw) * on;
      d.yaw = c.yaw;
      Object.assign(d.gap, { w: half, h: c.h });
      this.under.push({ x: d.x, y: d.y + d.h, z: d.z, r: d.r + 46, s: this.long, h: 0, run: 0 });
    }
    for (const r of RIBS) this.pin(r.s + (r.n * RIB_GAP) / 2 - 20, 0, (r.n * RIB_GAP) / 2 + 40);
    for (let s = this.main.s0; s <= this.long; s += 16) {
      const c = this.main.at(s);
      if ((s < ROOF.s0 + 4 || s > ROOF.s1 - 10) && s < MOUTH.s0 + 4) this.rough.push({ x: c.x, y: c.y, z: c.z, r: c.w + c.run, s, h: c.run > c.h ? c.h : 0, run: c.run });
      else this.under.push({ x: c.x, y: c.y + c.h, z: c.z, r: c.w + 40, s, h: 0, run: 0 });
    }
    for (const q of this.rough) {
      const n = Math.ceil((q.r + WIDE) / CELL),
        i = Math.floor(q.x / CELL),
        j = Math.floor(q.z / CELL);
      for (let u = -n; u <= n; u++)
        for (let v = -n; v <= n; v++) {
          const k = (i + u) * 4096 + j + v,
            l = this.cells.get(k);
          if (l) l.push(q);
          else this.cells.set(k, [q]);
        }
    }
    this.ways = WAYS.map(w => this.cut(w));
    for (const w of this.ways)
      for (let s = 40; s < w.long - 40; s += 12) {
        const c = w.at(s);
        this.under.push({ x: c.x, y: c.y + c.h, z: c.z, r: c.w + 34, s: -1, h: 0, run: 0 });
      }
    this.out = [this.reach(1), this.reach(-1)];
    this.main.barriers.push(
      ...WALLS,
      ...ARCHES.map(([s, half]) => {
        const c = this.main.at(s),
          x = half ?? c.w * 0.86;
        return { s, deep: 4, arch: x, holes: [hole(-x, x, -9, UNDER), over(UNDER + BEAM), ...(half ? [hole(x + 7, 999, -9, UP), hole(-999, -x - 7, -9, UP)] : [])] };
      }),
    );
    this.main.barriers.sort((p, q) => p.s - q.s);
    const [one, two] = this.ways;
    one.barriers.push(
      { s: DOOR, deep: 4, door: true, holes: [] },
      { s: 270, deep: 4, holes: [hole(-10, -3.6, 0, 22, true), hole(4, 12, 9, 20)] },
      { s: 380, deep: 4, holes: [hole(-12, 12, 1, 8.4, true), hole(-12, 12, 15, 22)] },
      { s: 490, deep: 4, holes: [hole(3.6, 10, 0, 22, true), hole(-12, -4, 9, 20)] },
    );
    two.barriers.push({ s: 420, deep: 4, holes: [hole(-3.2, 3.2, 0, 21, true)] }, { s: 660, deep: 4, holes: [hole(-12, 12, 1, 9, true), hole(-12, 12, 14, 20)] });
    this.stand();
    for (const [s, side] of LOGS) {
      const c = this.main.at(s),
        rest = 1.02;
      this.logs.push({ lane: this.main, s, side, long: (c.w * 2 + 1) / Math.sin(rest), foot: side * (c.w - 1.5), rest, t: -1, tilt: 0 });
    }
    for (const [s, a, gem] of DROPS) {
      const from = this.main.at(s).h - 17;
      this.drops.push({ s, a, gem: !!gem, from, b: from, t: -1 });
    }
    this.hoops();
    this.charges();
  }

  /* ---------- laying it out ---------- */
  private survey() {
    const total = LINE.reduce((q, l) => q + l[0], 0),
      n = Math.round(total / STEP) + 1,
      fresh = () => new Float32Array(n),
      bend = fresh(),
      raw = [fresh(), fresh(), fresh(), fresh(), fresh()];
    this.ride = fresh();
    this.bare = fresh();
    for (let i = 0, k = 0, from = 0; i < n; i++) {
      while (k < LINE.length - 1 && i * STEP > from + LINE[k][0]) from += LINE[k++][0];
      const l = LINE[k],
        was = LINE[Math.max(0, k - 1)],
        u = smooth(0, 1, (i * STEP - from) / l[0]);
      bend[i] = l[1] / l[0];
      for (let j = 0; j < 5; j++) raw[j][i] = lerp(was[j + 2] ?? 0, l[j + 2] ?? 0, u);
    }
    const soft = (a: Float32Array, reach: number) =>
        a.map((_, i) => {
          let q = 0;
          for (let k = -reach; k <= reach; k++) q += a[clamp(i + k, 0, n - 1)];
          return q / (reach * 2 + 1);
        }),
      turn = soft(bend, 8),
      col = { x: fresh(), y: soft(raw[0], 4), z: fresh(), yaw: fresh(), w: soft(raw[1], 3), h: soft(raw[2], 3), run: soft(raw[3], 3), cave: soft(raw[4], 3) };
    col.z[0] = START_Z;
    for (let i = 1; i < n; i++) {
      const a = (col.yaw[i] = col.yaw[i - 1] + turn[i] * STEP);
      col.x[i] = col.x[i - 1] - Math.sin(a) * STEP;
      col.z[i] = col.z[i - 1] - Math.cos(a) * STEP;
      // the flats roll
      const s = i * STEP - BACK,
        open = smooth(1, 2.5, col.run[i] / col.h[i]),
        flat = open * (s < 0 ? smooth(-1700, -1400, s) * smooth(-150, -320, s) : (s < GATE ? smooth(150, 400, s) * smooth(GATE - 60, GATE - 300, s) : smooth(LAST + 60, LAST + 260, s)));
      const h = hollow(s);
      this.bare[i] = open;
      this.ride[i] = col.y[i];
      col.y[i] = lerp(col.y[i] + flat * (1.6 * Math.sin(s * 0.031) + 0.9 * Math.sin(s * 0.057 + 1)), LAKE.floor, h);
      col.w[i] += LAKE.wide * h;
    }
    const near = soft(soft(this.ride, 24 / STEP), 24 / STEP),
      far = soft(soft(this.ride, 76 / STEP), 76 / STEP);
    for (let i = 0; i < n; i++) this.ride[i] = lerp(near[i], far[i], this.bare[i]);
    // the line itself is where the numbers start
    const o = BACK / STEP,
      dx = col.x[o],
      dz = col.z[o] - START_Z;
    for (let i = 0; i < n; i++) {
      col.x[i] -= dx;
      col.z[i] -= dz;
    }
    return new Lane(col, 0, 0, -BACK);
  }
  /** A way of its own from one place on the line to another, leaving and arriving in the line's own direction. */
  private cut({ from, to, w, h, run, sag }: (typeof WAYS)[number]) {
    const m = this.main,
      p = { ...m.at(from) },
      q = { ...m.at(to) },
      far = Math.hypot(q.x - p.x, q.z - p.z) * 0.36,
      curve = new THREE.CubicBezierCurve3(V(p.x, 0, p.z), V(p.x - Math.sin(p.yaw) * far, 0, p.z - Math.cos(p.yaw) * far), V(q.x + Math.sin(q.yaw) * far, 0, q.z + Math.cos(q.yaw) * far), V(q.x, 0, q.z));
    curve.arcLengthDivisions = 400;
    const n = Math.round(curve.getLength() / STEP) + 1,
      col = Object.fromEntries(COLS.map(k => [k, new Float32Array(n)])) as Record<Column, Float32Array>;
    let was = p.yaw;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1),
        o = curve.getPointAt(t),
        d = curve.getTangentAt(t),
        near = Math.min(i, n - 1 - i) * STEP;
      was += wrapAngle(Math.atan2(-d.x, -d.z) - was);
      col.x[i] = o.x;
      col.z[i] = o.z;
      col.yaw[i] = was;
      // level with the line at both ends, and lower in between
      const y = t < 0.5 ? m.at(from + near).y : m.at(to - near).y,
        mid = lerp(p.y, q.y, smooth(0.15, 0.85, t)) - sag * Math.sin(Math.PI * t) ** 2;
      col.y[i] = lerp(y, mid, smooth(70, 170, near));
      col.w[i] = w;
      col.h[i] = h;
      col.run[i] = run;
      col.cave[i] = 1;
    }
    return new Lane(col, from, to);
  }
  /** Needles of rock out on the flats, columns where there were halls, and teeth in the cavern. The quick line is kept clear. */
  private stand() {
    const rng = seeded(4411),
      m = this.main,
      _o = { a: 0, b: 0 },
      put = (s: number, a: number, r: number, tall: number, kind: PillarKind) => {
        if (m.barriers.some(w => Math.abs(w.s - s) < (w.arch ? 26 : 60)) || LOGS.some(l => Math.abs(l[0] - s) < 24) || DROPS.some(l => Math.abs(l[0] - s) < 22)) return;
        this.guide(s, -1, _o);
        if (Math.abs(_o.a - a) < r + 7) a = _o.a + (Math.sign(a - _o.a) || 1) * (r + 7);
        if (Math.abs(a) < m.at(s).w - 2) m.pillars.push({ s, a, r, tall, kind });
      };
    const bare = (s: number) => RIBS.some(r => s > r.s - 40 && s < r.s + r.n * RIB_GAP + 20);
    for (const [from, to, gap, kind] of [
      [620, 1560, 190, 'spire'],
      [3040, 3800, 110, 'spire'],
      [4060, 4180, 46, 'tooth'],
      [4340, 4620, 50, 'tooth'],
      [5010, 5260, 52, 'tooth'],
      [5330, 5560, 54, 'tooth'],
      [7640, 8480, 170, 'spire'],
    ] as const)
      for (let s = from, k = 0; s < to; s += gap * (0.75 + rng() * 0.5), k++) {
        const c = m.at(s),
          a = (k % 2 ? 1 : -1) * (0.12 + rng() * 0.72) * c.w,
          big = kind === 'spire' ? 4 + rng() * 5 : 2.6 + rng() * 2;
        if (!bare(s)) put(s, a, big, kind === 'spire' ? 26 + rng() * 34 : 18 + rng() * 22, kind);
      }
    for (const r of RIBS) for (let i = 0; i < r.n; i++) for (const k of [-1, 1]) m.pillars.push({ s: r.s + i * RIB_GAP, a: k * r.half, r: 1.5, tall: r.tall * 0.55, kind: 'bone' });
    for (const [s, a] of WRECKS) m.pillars.push({ s, a, r: 13, tall: 15, kind: 'bone' });
    // the great hall was built, once
    for (const s of [4752, 4806, 4860, 4914]) for (const k of [-1, 1]) m.pillars.push({ s, a: k * 44, r: 5.4, tall: 78, kind: 'column' });
    for (const [s, a] of [[1790, -26], [1880, 24], [7560, -30], [7600, 34]] as const) m.pillars.push({ s, a, r: 4, tall: 34, kind: 'column' });
    for (const L of this.ways.slice(0, 1)) for (let s = 170; s < L.long - 150; s += 36) if (!L.barriers.some(w => Math.abs(w.s - s) < 20)) for (const k of [-1, 1]) L.pillars.push({ s, a: k * 13.2, r: 1.5, tall: 22, kind: 'column' }); // half in the wall, with no room behind it
  }
  /** Sun rings along the quickest line, and along both shortcuts. */
  private hoops() {
    const o = { a: 0, b: 0 },
      put = (lane: Lane, s: number, a: number, b: number) => this.darts.push({ lane, s, a, b });
    // one at everything that has to be got past, and more to fill the open stretches between
    const m = this.main,
      must = [...this.logs.map(l => l.s - 3), ...this.drops.filter(d => !d.gem).map(d => d.s - 3), ...m.barriers.filter(w => !w.arch).map(w => w.s - 10)].sort((p, q) => p - q),
      at: number[] = [];
    for (const s of [...must, GATE - 20]) {
      const from = at[at.length - 1] ?? 26,
        n = Math.round((s - from) / 80);
      for (let i = 1; i < n; i++) at.push(from + ((s - from) * i) / n);
      if (s < GATE - 30 && s - from > 34) at.push(s);
    }
    // and one beside a needle that a straight line from one to the next would fly into
    for (const p of m.pillars) {
      if (p.kind === 'bone' || at.some(s => Math.abs(s - p.s) < 16)) continue;
      const i = at.findIndex(s => s > p.s),
        [s0, s1] = [at[i - 1], at[i]];
      if (s0 === undefined || s1 === undefined) continue;
      const a0 = this.guide(s0, -1, o).a,
        a1 = this.guide(s1, -1, o).a;
      if (Math.abs(lerp(a0, a1, (p.s - s0) / (s1 - s0)) - p.a) < p.r + 5) at.splice(i, 0, p.s);
    }
    let was = 0;
    const all: Stop[] = [];
    for (const [k, s] of at.entries()) {
      if (s > SHAFT.s0 && s < SHAFT.s1 - 20) continue;
      this.guide(s, -1, o);
      const c = this.main.at(s),
        lift = c.cave || c.run < c.h ? 1.5 * Math.sin(k * 1.3) : 4 * Math.sin(k * 0.9),
        firm = must.some(q => Math.abs(q - s) < 45),
        a = firm ? o.a : clamp(o.a, was - 26, was + 26);
      was = a;
      all.push({ s, a, b: clamp(o.b + (firm ? 0 : lift), 5, 20), firm: must.includes(s) });
    }
    for (const q of this.pick(all)) put(m, q.s, q.a, q.b);
    for (let s = SHAFT.s0 + 20, k = 0; s < SHAFT.s1; s += APART * 0.6, k++) put(m, s, Math.sin(k * 2.8) * 9, 13);
    // from where you arrive to the line, for whoever wants to follow them. One is under the rock bridge
    for (const [s, a, b] of [[-700, 0, 12], [-540, -12, 10], [-268, -2, 19], [-150, 8, 11]] as const) put(m, s, a, b);
    // and after the scorpion, over its back, now to one side and now to the other
    for (let s = LAST + 60, k = 0; s < this.long - 260; s += APART * 1.15, k++) this.darts.push({ lane: m, s, a: (k % 2 ? 1 : -1) * Math.min(12, m.at(s).w * 0.3), b: m.at(s).cave ? 24 : 28, hunt: true });
    for (const L of this.ways)
      for (let s = L === this.ways[0] ? 92 : 150; s < L.long - 90; s += s < 100 ? 138 : 128) {
        this.guide(s, -1, o, L);
        put(L, s, o.a, o.b);
      }
  }
  /** Which of the places where a ring could stand get one: about `APART` from each other, sooner where there is something to get past, and
      so that a straight line from one to the next has no needle in it. Too many, and nobody looks at them any more. */
  private pick(all: readonly Stop[]) {
    const clear = (p: Stop, q: Stop) => !this.main.pillars.some(o => o.kind !== 'bone' && o.s > p.s && o.s < q.s && Math.abs(lerp(p.a, q.a, (o.s - p.s) / (q.s - p.s)) - o.a) < o.r + 4),
      best = all.map((q, i) => {
        return { cost: ((q.s - 180) / 45) ** 2, from: -1, i };
      });
    for (const [i, q] of all.entries()) {
      for (let j = i - 1; j >= 0 && q.s - all[j].s < APART * 2; j--) {
        const cost = best[j].cost + ((q.s - all[j].s - APART) / 45) ** 2 + (clear(all[j], q) ? 0 : 3);
        if (cost < best[i].cost) Object.assign(best[i], { cost, from: j });
      }
      if (q.firm) best[i].cost -= 2;
    }
    const out: Stop[] = [];
    for (let i = all.length - 1; i >= 0; i = best[i].from) out.unshift(all[i]);
    return out;
  }
  private charges() {
    for (const [s, a, b, way] of BOMBS) {
      const lane = way === undefined ? this.main : this.ways[way],
        w = lane.at(s).w - 7;
      // the nearest to where it is meant to be that has no needle or column in front of it
      let best = a;
      for (let k = 0; k < 40; k++) {
        const x = a + (k % 2 ? 1 : -1) * Math.ceil(k / 2);
        if (Math.abs(x) > w || lane.pillars.some(p => Math.abs(p.s - s) < p.r + 26 && Math.abs(p.a - x) < p.r + 6)) continue;
        best = x;
        break;
      }
      this.bombs.push({ lane, s, a: best, b });
    }
  }
  /** How far it is from a spot to the side of the nearest open part of the line. Below 0 is in it. */
  room(x: number, z: number) {
    let d = WIDE;
    _near = null;
    for (const q of this.cells.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)) ?? []) {
      const far = Math.hypot(q.x - x, q.z - z) - q.r;
      if (far < d) [d, _near] = [far, q];
    }
    return d;
  }
  /** Whether a spot is clear of the open parts of the line, by `pad` metres. */
  clear(x: number, z: number, pad: number) {
    return this.room(x, z) >= pad;
  }
  /** Height of the desert away from the line. */
  land(x: number, z: number) {
    const d = this.room(x, z);
    return dune(x, z) + great(x, z) * smooth(40, WIDE, d);
  }
  /** The same for the sheet that lies under everything: down out of the way beside the line, which has ground of its own there, and
      over the top of what is hollow. */
  bed(x: number, z: number) {
    const d = this.room(x, z),
      near = _near as Mark | null;
    let y = dune(x, z) + great(x, z) * smooth(40, WIDE, d);
    if (near?.h) {
      // it goes on from the crest of the bank as the line's own ground does, a little under that. On the inside of a bend there is only this
      const { h, run } = near,
        u = 1 + d / run;
      if (d > 0) y = lerp(h + near.y + 1.5, y, crestward(d, run / h)) - 2 * smooth(162, 140, d);
      else y = near.y + h * smooth(0, 1, u) - lerp(15, 3, smooth(0.4, 1, u));
    } else if (near) y = lerp(Math.min(y, near.y) - 16, y, smooth(64, 165, d));
    if (d > 60) for (const q of this.under) if ((q.x - x) ** 2 + (q.z - z) ** 2 < q.r * q.r) y = Math.max(y, q.y + 16);
    return y;
  }
  /** Height of that sheet at one of its corners. */
  corner(i: number, j: number) {
    const k = (i + 5000) * 16384 + j;
    let v = this.sheet.get(k);
    if (v === undefined) this.sheet.set(k, (v = this.bed(i * GRID, j * GRID)));
    return v;
  }
  /** How far out it is open on one side. Nothing where there is rock at the sides, and closing in at a slant before that, so that
      nobody is stopped short. The inside of a sharp bend is kept too: from beyond its middle there is no telling how far along one is. */
  private reach(k: 1 | -1) {
    const m = this.main,
      n = Math.ceil((m.long - m.s0) / EVERY) + 1,
      out = new Float32Array(n),
      middle = this.middle,
      p = V();
    for (let i = 0; i < n; i++) {
      const s = m.s0 + i * EVERY,
        c = { ...m.at(s) },
        rim = c.w + c.run,
        turn = -k * wrapAngle(m.at(s + 40).yaw - m.at(s - 40).yaw) / 80;
      if (c.run < c.h * 1.6 || c.y > LAND + 42) continue;
      let d = 20;
      for (; d < OUT; d += 20) {
        m.place(s, k * (rim + d + 40), 0, p);
        const from = middle.some(q => Math.abs((q as Mark).s - s) > 420 && (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < ((q as Mark).r + 30) ** 2);
        if (from) break;
      }
      out[i] = Math.max(0, Math.min(d - 20, turn > 1e-4 ? 0.72 / turn - rim : OUT));
    }
    for (let i = 1; i < n; i++) out[i] = Math.min(out[i], out[i - 1] + EVERY * 0.9);
    for (let i = n - 2; i >= 0; i--) out[i] = Math.min(out[i], out[i + 1] + EVERY * 0.9);
    return out;
  }
  private open(s: number, side: number) {
    const o = this.out[side > 0 ? 0 : 1],
      f = clamp((s - this.main.s0) / EVERY, 0, o.length - 1.001),
      i = f | 0;
    return lerp(o[i], o[i + 1], f - i);
  }
  /** How much of the high sky over the open desert there is: none between walls or under a roof, and it comes down to those from far off, so that
      nobody is pressed down into them. */
  private sky(s: number) {
    const m = this.main,
      o = (this.high ??= Array.from({ length: Math.ceil((m.long - m.s0) / EVERY) + 1 }, (_, i) => {
        const at = m.s0 + i * EVERY,
          c = m.at(at);
        return roofed(at) || c.run <= c.h ? 0 : 1e4;
      }));
    if (o[0] === 1e4) {
      for (let i = 1; i < o.length; i++) o[i] = Math.min(o[i], o[i - 1] + EVERY);
      for (let i = o.length - 2; i >= 0; i--) o[i] = Math.min(o[i], o[i + 1] + EVERY);
    }
    const f = clamp((s - m.s0) / EVERY, 0, o.length - 1.001),
      i = f | 0;
    return smooth(20, 520, lerp(o[i], o[i + 1], f - i));
  }
  private high: number[] | null = null;
  /** Height of the sand over the floor anywhere abreast of the main line: its bank, the stands there, and past them the desert, as drawn. */
  rise(c: Spot, s: number, a: number, x: number, z: number) {
    return Math.max(this.lie(c, s, a, x, z), s > LAKE.s0 && s < LAKE.s1 ? crag(x, z) - c.y : -1e3);
  }
  /** The same without the rock at the oasis. */
  private lie(c: Spot, s: number, a: number, x: number, z: number) {
    const m = this.main,
      d = Math.abs(a) - c.w,
      up = m.bank(c, a);
    if ((s > 14 && s < 152) || (s > GATE - 196 && s < GATE - 28)) {
      if (d > 0 && d < 36) return Math.max(up, 3.4 + 3.1 * ((d / 6) | 0));
      if (d >= 36 && d < 46) return 46;
    }
    const e = d - c.run;
    if (e <= 0 || c.run <= c.h) return up;
    const i = Math.floor(x / GRID),
      j = Math.floor(z / GRID),
      u = x / GRID - i,
      v = z / GRID - j,
      q = this.corner(i + 1, j),
      w = this.corner(i, j + 1),
      sheet = u + v < 1 ? lerp(this.corner(i, j), q, u) + (w - this.corner(i, j)) * v : this.corner(i + 1, j + 1) + (w - this.corner(i + 1, j + 1)) * (1 - u) + (q - this.corner(i + 1, j + 1)) * (1 - v);
    return Math.max(sheet - c.y, e < 170 ? lerp(c.h + 1.5 * smooth(0, 20, e), this.land(x, z) - c.y, crestward(e, c.run / c.h)) : -99);
  }
  /* ---------- the desert once the course is buried ---------- */
  /** The line every so often, with what lies under rock marked. */
  private spine: { readonly x: number; readonly z: number; readonly s: number; readonly deep: boolean }[] | null = null;
  /** Round places where the free sand lies just as high as the course did, for what stands there in both. */
  private readonly pins: { readonly x: number; readonly z: number; readonly r: number }[] = [];
  /** Keeps the ground there as it is in the race. Before anybody asks for `wild`. */
  pin(s: number, a: number, r: number) {
    const p = this.place(s, a, 0, _at);
    this.pins.push({ x: p.x, z: p.z, r });
  }
  /** The nearest part of the line, wherever one is: how far along that is and how far off. */
  near(x: number, z: number) {
    this.spine ??= Array.from({ length: Math.floor((this.long - this.main.s0) / 16) + 1 }, (_, i) => {
      const s = this.main.s0 + i * 16,
        c = this.main.at(s);
      return { x: c.x, z: c.z, s, deep: (s > ROOF.s0 - 60 && s < ROOF.s1 + 30) || s > MOUTH.s0 - 30 };
    });
    let far = 1e12,
      deep = 1e12,
      s = 0;
    for (const q of this.spine) {
      const d = (q.x - x) ** 2 + (q.z - z) ** 2;
      if (d < far) [far, s] = [d, q.s];
      if (q.deep && d < deep) deep = d;
    }
    _by.s = s;
    _by.far = Math.sqrt(far);
    _by.deep = Math.sqrt(deep);
    return _by;
  }
  /** Height of the course's own ground there, with its banks and the desert past them. */
  private course(x: number, z: number, s: number) {
    const at = this.main.along(x, z, s),
      c = { ...this.main.at(at) };
    return c.y + this.lie(c, at, this.main.side(x, z, c), x, z);
  }
  private valley(x: number, z: number, deep: number) {
    return dune(x, z) + great(x, z) * smooth(40, WIDE, Math.min(this.room(x, z), deep - 60));
  }
  private lows: { readonly x: number; readonly z: number; readonly y: number; readonly r: number }[] | null = null;
  /** The level places in the free sand (hollows.ts), in the world's own numbers: the middle, and how high the bottom lies. */
  get hollows() {
    return (this.lows ??= HOLLOWS.map(({ s, a, r, floor }) => {
      const { x, z } = this.place(s, a, 0, V());
      let y = 0;
      for (let i = 0; i < 12; i++) {
        const u = x + Math.cos((i / 12) * TAU) * (r + 50),
          v = z + Math.sin((i / 12) * TAU) * (r + 50);
        y += this.valley(u, v, this.near(u, v).deep) / 12;
      }
      return { x, z, r, y: y - floor };
    }));
  }
  /** Low dunes where the course was, with the great ones to either side as before; level where there is to be water; and a hill over the den. */
  private sown(x: number, z: number) {
    const { s, deep } = this.near(x, z),
      e = this.den.far(x, z),
      { r, lip, crest, foot } = SKYLIGHT;
    let y = this.valley(x, z, deep);
    if (e < foot) y = lerp(this.den.y + this.den.dome(r) + lip + 5 * smooth(r, crest, e), y, smooth(crest, foot, e));
    for (const h of this.hollows) {
      const d = Math.hypot(h.x - x, h.z - z);
      if (d < h.r + 80) y = lerp(h.y, y, smooth(h.r, h.r + 80, d));
    }
    for (const q of this.pins) {
      const d = Math.hypot(q.x - x, q.z - z);
      if (d < q.r + 70) y = lerp(this.course(x, z, s), y, smooth(q.r, q.r + 70, d));
    }
    if (s < SEAM + 280) {
      const at = this.main.along(x, z, s);
      // under the last of the course it goes on a little lower, so that the two never lie in each other
      y = lerp(this.course(x, z, s) - 1.5 * smooth(SEAM, SEAM - 14, at), y, smooth(SEAM, SEAM + 260, at));
    }
    return y;
  }
  private readonly drifts = new Map<number, number>();
  /** Height of the free sand at a corner of its squares, `FINE` metres apart. */
  heap(i: number, j: number): number {
    const k = (i + 5000) * 16384 + j;
    let v = this.drifts.get(k);
    if (v !== undefined) return v;
    // where one piece of it ends another may begin with squares twice as wide, and they have to meet
    if (i % TILE === 0 && j % 2) v = (this.heap(i, j - 1) + this.heap(i, j + 1)) / 2;
    else if (j % TILE === 0 && i % 2) v = (this.heap(i - 1, j) + this.heap(i + 1, j)) / 2;
    else v = this.sown(i * FINE, j * FINE);
    this.drifts.set(k, v);
    return v;
  }
  /** Height of the free sand anywhere past `SEAM`, just as it is drawn. The ship, the water and all that stands out there go by this. */
  wild(x: number, z: number) {
    const i = Math.floor(x / FINE),
      j = Math.floor(z / FINE),
      u = x / FINE - i,
      v = z / FINE - j,
      q = this.heap(i + 1, j),
      w = this.heap(i, j + 1);
    if (u + v < 1) return lerp(this.heap(i, j), q, u) + (w - this.heap(i, j)) * v;
    const o = this.heap(i + 1, j + 1);
    return o + (w - o) * (1 - u) + (q - o) * (1 - v);
  }
  /** Whether a spot lies in the part of the desert where the course was, once that is buried. */
  healed(x: number, z: number) {
    return this.buried && this.near(x, z).s >= SEAM;
  }

  /** Whether that sheet has to be left open there: in the line itself, and where a way under the ground comes out beside it. */
  holed(x: number, z: number) {
    const d = this.room(x, z);
    const near = _near as Mark | null;
    return d < (near?.h ? near.run * -0.45 : 0) || (d < 120 && this.under.some(q => (q.x - x) ** 2 + (q.z - z) ** 2 < q.r * q.r));
  }
  /** Where the middle of the line is, every so often. */
  get middle(): readonly { readonly x: number; readonly z: number }[] {
    return [...this.rough, ...this.under];
  }

  /* ---------- where things are, on the main line ---------- */
  at(s: number) {
    return this.main.at(s);
  }
  place(s: number, a: number, b: number, out: THREE.Vector3) {
    return this.main.place(s, a, b, out);
  }
  wide(c: Spot, b: number) {
    return this.main.wide(c, b);
  }
  /** On a shortcut, out of reach of everything on the main line. */
  get aside() {
    return this.lane !== this.main;
  }
  /** The lane a spot is in, looking from where the ship is. Leaves how far along and across it is in `_h`. */
  private find(x: number, y: number, z: number) {
    const m = this.main,
      L = this.lane,
      see = (l: Lane, s: number, slack: number) => {
        const u = l.along(x, z, s),
          c = l.at(u),
          a = l.side(x, z, c),
          b = y - c.y;
        _h.lane = l;
        _h.s = u;
        _h.a = a;
        _h.b = b;
        return Math.abs(a) < l.wide(c, b) + slack && (l === m || (u > 3 && u < l.long - 3 && b > -4 && b < l.at(u).h + 2));
      };
    if (L === m) {
      if (see(m, this.u, -HULL - 0.6)) return _h;
      const s = _h.s,
        a = _h.a,
        b = _h.b,
        door = this.door;
      for (const w of this.ways) {
        // nobody slips in behind a shut door
        if (s > w.from - 10 && s < w.from + 210 && see(w, s - w.from, -0.5) && (w !== this.ways[0] || door.holes.length || _h.s < door.s - door.deep / 2 - HULL)) return _h;
        if (s > w.to - 210 && s < w.to + 10 && see(w, w.long - (w.to - s), -0.5)) return _h;
      }
      _h.lane = m;
      _h.s = s;
      _h.a = a;
      _h.b = b;
      return _h;
    }
    const inside = see(L, this.u, 0),
      { s, a, b } = _h,
      first = s < L.long / 2;
    if (first ? s < 230 : s > L.long - 230) {
      if (see(m, first ? L.from + s : L.to - (L.long - s), -HULL - 3) || !inside) return _h;
    }
    _h.lane = L;
    _h.s = s;
    _h.a = a;
    _h.b = b;
    return _h;
  }
  /** How high the sand lies abreast of the main line, whatever stands on it. */
  sandAt(s: number, a: number) {
    const c = { ...this.main.at(s) },
      p = this.main.place(s, a, 0, _at);
    return c.y + this.lie(c, s, a, p.x, p.z);
  }
  /** How far something underneath has pushed the sand up, there. */
  swell(x: number, z: number) {
    let h = 0;
    for (const m of this.mounds) if (m.w) h += m.w * Math.max(0, 1 - ((x - m.x) ** 2 + (z - m.y) ** 2) / m.z ** 2) ** 2;
    return h;
  }
  height(x: number, z: number) {
    if (this.buried && (this.inside ? !this.den.has(x, z) : this.den.far(x, z) > SKYLIGHT.r) && this.healed(x, z)) return this.wild(x, z);
    if (this.den.has(x, z)) return this.den.floor(x, z) + this.swell(x, z);
    const L = this.lane,
      s = L.along(x, z, this.u),
      c = L.at(s),
      a = L.side(x, z, c);
    return c.y + (L === this.main ? this.rise({ ...c }, s, a, x, z) + this.swell(x, z) : 0);
  }
  roof(x: number, z: number) {
    if (this.buried && (!this.inside || this.den.far(x, z) < SKYLIGHT.r)) return Infinity;
    if (this.den.has(x, z)) return this.den.top(x, z) - 1;
    const L = this.lane,
      s = L.along(x, z, this.u),
      c = L.at(s);
    return L !== this.main || roofed(s) ? c.y + c.h - 1 : Infinity;
  }
  /** Something alive that shots stop at, once there is one. */
  bulk: ((x: number, y: number, z: number) => boolean) | null = null;
  solid(x: number, y: number, z: number) {
    if (this.bulk?.(x, y, z)) return true;
    const den = this.den;
    if (this.buried && this.healed(x, z)) {
      const far = den.far(x, z);
      if (far < SKYLIGHT.r && y > den.floor(x, z)) return false;
      if (far > den.r || y > den.y + den.dome(far) + 4) return y < this.wild(x, z) || this.strewn(x, z).some(q => y < q.top && (q.x - x) ** 2 + (q.z - z) ** 2 < q.r * q.r);
    }
    if (den.has(x, z)) return y < den.floor(x, z) || y > den.top(x, z) || den.posts.some(q => y < q.top && (q.x - x) ** 2 + (q.z - z) ** 2 < q.r * q.r);
    const h = this.find(x, y, z),
      L = h.lane,
      c = L.at(h.s),
      { s, a, b } = h;
    if (b < (L === this.main ? this.rise({ ...c }, s, a, x, z) : 0) || (c.run <= c.h && Math.abs(a) > L.wide(c, b))) return true;
    if ((L !== this.main || roofed(s)) && b > c.h) return true;
    for (const w of L.barriers) if (Math.abs(s - w.s) < w.deep / 2 && (c.run <= c.h || Math.abs(a) < c.w + c.run) && !w.holes.some(q => a > q.a0 && a < q.a1 && b > q.b0 && b < q.b1)) return true;
    if (this.leans(x, y, z)) return true;
    if (this.balls.some(q => (q.x - x) ** 2 + (q.y - y) ** 2 + (q.z - z) ** 2 < q.r * q.r)) return true;
    if (L === this.main) for (const q of this.strewn(x, z)) if (y < q.top && (q.x - x) ** 2 + (q.z - z) ** 2 < q.r * q.r) return true;
    for (const p of L.pillars) if (b < p.tall && Math.abs(p.s - s) < p.r && (p.s - s) ** 2 + (p.a - a) ** 2 < p.r * p.r) return true;
    return false;
  }
  /** Where a good pilot would be there. Each of `who` takes openings and ways round of their own, and nobody (-1) takes the quick ones. */
  guide(s: number, who: number, out: { a: number; b: number }, L = this.main) {
    const c = { ...L.at(s) },
      bend = wrapAngle(L.at(s + 40).yaw - c.yaw);
    let a = clamp(-bend * 1.3, -0.5, 0.5) * c.w + (who < 0 ? 0 : (who - 1) * Math.min(9, c.w * 0.3)),
      b = (L === this.main ? 9 : 8) + (who < 0 ? 0 : who * 1.5);
    for (const p of L.pillars)
      if (p.s > s - p.r - 3 && p.s < s + 40 && Math.abs(a - p.a) < p.r + 5) a = p.a + (a === p.a ? 1 : Math.sign(a - p.a)) * (p.r + 5);
    if (L === this.main) {
      for (const l of this.logs)
        if (l.s > s - 6 && l.s < s + 36) {
          a = -l.side * c.w * 0.5;
          b = 6.5;
        }
      for (const d of this.drops)
        if ((!d.gem || d.t >= 0) && d.s > s - 6 && d.s < s + 40 && Math.abs(a - d.a) < DROP.r + 6) a = d.a - (Math.sign(d.a) || 1) * (DROP.r + 6);
    }
    for (const w of L.barriers) {
      if (w.s < s - 6 || w.s > s + 62 || w.door) continue;
      const h = w.arch ? w.holes[0] : who < 0 ? w.holes.find(q => q.slit)! : w.holes[who % w.holes.length];
      if (w.arch) {
        b = Math.min(b, UNDER - 5);
        a = clamp(a, -w.arch + 5, w.arch - 5);
      } else {
        a = clamp((h.a0 + h.a1) / 2, -c.w, c.w);
        b = clamp(12, h.b0 + 3.2, h.b1 - 3.2);
      }
      break;
    }
    out.a = clamp(a, -c.w + 4, c.w - 4);
    out.b = b;
    return out;
  }
  /** The air going up the shaft, as `draftAt` has it for the wind columns. */
  air(x: number, y: number, z: number) {
    if (this.aside || this.held) return 0;
    const m = this.main,
      s = m.along(x, z, this.u),
      c = m.at(s);
    return smooth(SHAFT.s0, SHAFT.s0 + 60, s) * smooth(SHAFT.s1, SHAFT.s1 - 40, s) * smooth(30, 16, y - c.y) * 0.55;
  }

  /* ---------- rolling through ---------- */
  /** The opening a roll would go through from here: the next wall has to be about a second away or less, and the ship headed for one of
      its openings or nearly so. */
  aim(): Thread | null {
    const L = this.lane,
      { go, va, vb } = this.pace,
      fast = Math.max(go, 50),
      u = this.u;
    if (this.held || go < 14 || (this.buried && u >= SEAM - 90)) return null;
    for (const w of this.slot && L === this.main ? [...L.barriers, this.slot] : L.barriers) {
      const gap = w.s - w.deep / 2 - u;
      if (gap < 3 || gap > fast * REACH || w.arch || w.door) continue;
      const t = (gap / fast) * 0.7,
        pa = this.a + va * t,
        pb = this.b + vb * t;
      let best: Thread | null = null,
        least = 1e9;
      for (const h of w.holes) {
        if (h.b1 > 900) continue;
        const wide = h.a1 - h.a0,
          tall = h.b1 - h.b0,
          a = clamp(pa, h.a0 + Math.min(wide / 2, 6), h.a1 - Math.min(wide / 2, 6)),
          b = clamp(pb, h.b0 + Math.min(tall / 2, 6), h.b1 - Math.min(tall / 2, 6)),
          off = Math.hypot(a - pa, b - pb) - (h.slit ? 2 : 0);
        if (off > 3 + gap * 0.13 || Math.hypot(a - this.a, b - this.b) > 3 + gap * 0.32 || off > least) continue;
        least = off;
        best = { w, h, lane: L, a, b, u0: u, long: Math.max(gap - 4, gap * 0.6), a0: this.a, b0: this.b, ma: clamp(va / go, -0.5, 0.5), mb: clamp(vb / go, -0.5, 0.5), go: fast, turn: 0, inWall: 0, end: 0 };
      }
      if (best) {
        const q = best;
        for (let x = 0; x < gap; x += 3) {
          this.path(q, x);
          if (L.pillars.some(c => (c.s - u - x) ** 2 + (c.a - _path.a) ** 2 < (c.r + HULL + 0.4) ** 2 && _path.b < c.tall + HULL)) return null;
        }
      }
      return best;
    }
    return null;
  }
  /** Starts it, if there is one to go through. `side` is the way to turn when the path itself does not say. */
  roll(side: number) {
    if (this.thread) return true;
    const q = this.aim();
    if (!q) return false;
    const t = q.long / q.go,
      slim = q.h.a1 - q.h.a0 < 9;
    q.turn = Math.abs(q.a - q.a0) > 1.5 ? -Math.sign(q.a - q.a0) : side;
    // on its edge through a tall slit, on its back through a low one, and always at about the same rate
    q.inWall = slim ? (t > 0.85 ? 1.75 : t > 0.36 ? 0.75 : 0.25) : t > 0.75 ? 1.5 : 0.5;
    q.end = Math.ceil(q.inWall);
    this.thread = q;
    return true;
  }
  /** Where the path is `x` metres on from where it began, and its slope there: a curve that ends level in the middle of the opening. */
  private path(q: Thread, x: number) {
    const D = q.long,
      u = clamp(x / D, 0, 1),
      h = u * u * (3 - 2 * u),
      k = u * (1 - u) ** 2 * D,
      dh = (6 * u * (1 - u)) / D,
      dk = (1 - u) * (1 - 3 * u);
    _path.a = q.a0 + (q.a - q.a0) * h + q.ma * k;
    _path.b = q.b0 + (q.b - q.b0) * h + q.mb * k;
    _path.da = u < 1 ? (q.a - q.a0) * dh + q.ma * dk : 0;
    _path.db = u < 1 ? (q.b - q.b0) * dh + q.mb * dk : 0;
    return _path;
  }
  /** The camera goes through the same opening as the ship, instead of through the stone round it. */
  lens(p: THREE.Vector3) {
    if (this.inside) {
      const d = this.den,
        dx = p.x - d.x,
        dz = p.z - d.z,
        far = Math.hypot(dx, dz),
        end = d.r - 5;
      if (this.buried && p.y > d.y + d.dome(SKYLIGHT.r) - 6) {
        // the ship is on its way in through the roof, and the lens comes in after it the same way
        if (far > SKYLIGHT.r - 2 && p.y < this.wild(p.x, p.z) + 2) {
          p.x = d.x + (dx / far) * (SKYLIGHT.r - 2);
          p.z = d.z + (dz / far) * (SKYLIGHT.r - 2);
        }
        return;
      }
      if (far > end && d.door(p.x, p.z) * (1 - d.shut) < 0.5) {
        p.x = d.x + (dx / far) * end;
        p.z = d.z + (dz / far) * end;
      }
      p.y = Math.min(Math.max(p.y, d.floor(p.x, p.z) + 1.5), d.top(p.x, p.z) - 3);
      return;
    }
    if (this.nave > 0) this.dome(p);
    if (this.within > 0) this.keepIn(p);
    const q = this.gone;
    if (!q) return;
    const L = q.lane,
      s = L.along(p.x, p.z, this.u - 12),
      off = s - q.w.s,
      half = q.w.deep / 2;
    if (off > half + 12 || this.lane !== L) return void (this.gone = null);
    const k = smooth(-half - 16, -half - 2, off) * smooth(half + 12, half + 1, off);
    if (!k) return;
    const c = L.at(s),
      a = (p.x - c.x) * Math.cos(c.yaw) - (p.z - c.z) * Math.sin(c.yaw),
      b = p.y - c.y,
      { a0, a1, b0, b1 } = q.h,
      da = (clamp(a, a0 + 1.2, a1 - 1.2) - a) * k;
    p.x += Math.cos(c.yaw) * da;
    p.z -= Math.sin(c.yaw) * da;
    p.y += (clamp(b, Math.max(b0, 0) + 1.2, b1 - 1.2) - b) * k;
  }
  /** Under the vault of the old hull, and for a moment after the ship is out of it. */
  private nave = 0;
  private dome(p: THREE.Vector3) {
    const h = this.hulk,
      dx = p.x - h.x,
      dz = p.z - h.z,
      u = dx * Math.sin(h.yaw) + dz * Math.cos(h.yaw),
      d = Math.hypot(dx * Math.cos(h.yaw) - dz * Math.sin(h.yaw), p.y - h.y),
      k = smooth(h.half + 14, h.half + 2, Math.abs(u)) * smooth(0, 0.4, this.nave),
      over = d - h.r(clamp(u, -h.half, h.half)) + 2.4;
    if (over <= 0 || !k) return;
    const w = (dx * Math.cos(h.yaw) - dz * Math.sin(h.yaw)) / d,
      go = -over * k;
    p.x += w * go * Math.cos(h.yaw);
    p.z -= w * go * Math.sin(h.yaw);
    p.y += ((p.y - h.y) / d) * go;
  }
  /** Turns the hull along with it. Gives how far the path still holds the ship, which is until it is out of the wall. */
  private turning(q: Thread, k: PlayerSkiff, at: number) {
    const x = at - q.u0,
      out = q.w.s + q.w.deep / 2 + 3 - q.u0,
      rest = q.end - q.inWall,
      after = q.go * (0.14 + 0.44 * rest),
      m = k.weave;
    if (x > out + after) {
      this.thread = null;
      k.weave = null;
      return false;
    }
    const w = m ?? (k.weave = { turn: 0, mix: 0, yaw: 0, nose: 0 }),
      p = this.path(q, x),
      off = smooth(out, out + after, x);
    w.turn = q.turn * TAU * (q.inWall * (1 - (1 - clamp(x / q.long, 0, 1)) ** 1.7) + rest * off);
    w.mix = smooth(0, q.long * 0.45, x) * (1 - off);
    w.yaw = -Math.atan(p.da) * 0.9 * smooth(0, q.long * 0.25, x);
    w.nose = Math.atan(p.db) * 0.9 * smooth(0, q.long * 0.25, x);
    return x < out;
  }

  /* ---------- the ship ---------- */
  /** Keeps the ship inside after each step has moved it, as the tunnel does: a wall turns speed into it into speed along it. */
  hold(k: PlayerSkiff, dt: number) {
    const p = k.pos,
      v = k.vel;
    if (this.buried) {
      if (this.indoors(p)) return this.round(k, dt);
      if (this.near(p.x, p.z).s >= SEAM) return this.rove(k, dt);
    } else if (this.den.has(p.x, p.z) && (this.inside || this.last > LAST)) return this.round(k, dt);
    this.inside = false;
    const was = this.u,
      from = this.lane;
    let at: number, a: number;
    {
      const h = this.find(p.x, p.y, p.z);
      this.lane = h.lane;
      at = h.s;
      a = h.a;
    }
    const L = this.lane,
      main = L === this.main,
      last = L === from ? was : at,
      c = { ...L.at(at) },
      slope = c.slope,
      S = Math.sin(c.yaw),
      C = Math.cos(c.yaw),
      pace = v.length();
    // everyone is quick in here: the wind over the sand carries a slow ship further than a fast one
    k.ease = (39 + 0.32 * k.st.cruise + this.tow * 10 + this.surf * 16) / k.st.cruise;
    // In the race a stick pushed half way is flat out. A thumb that steers slides off to the side of its ring, and used to pay for every bend with
    // half its speed
    if (this.racing && k.reach > 0.25) k.ease *= clamp(0.98 / k.reach, 1, 2);
    if (this.sand) {
      // in the thick of a gust it is slowed, down to a pace that it keeps
      k.ease *= 1 - THICK * this.sand;
      const most = (39 + 0.32 * k.st.cruise) * (1 - THICK * 0.7),
        f = pace > most ? Math.max(most / pace, Math.exp(-4 * this.sand * dt)) : 1;
      v.multiplyScalar(f);
    }
    if (this.glide) {
      const most = lerp(90, GLIDE, this.glide);
      k.ease *= lerp(1, 0.4, this.glide);
      if (pace > most) v.multiplyScalar(Math.max(most / pace, Math.exp(-2.6 * this.glide * dt)));
    }
    // and the stick steers all of them, on top of whatever else it does to each. The Arrow turns with it everywhere
    if (!this.held) this.lean(k, dt);
    let go = -v.x * S - v.z * C,
      va = v.x * C - v.z * S,
      vb = v.y;
    // the floor falls away and the ship goes with it: between walls the view tips by some of the slope, and this is the rest. In the open the
    // view is left alone, and the ship is carried up and down with the course so slowly that nobody feels it. With no course to follow, or
    // high up, it is not carried at all. The chase after the scorpion keeps low, with the storm behind it
    const loose = main && this.last === LAST && c.run > c.h,
      low = this.free && loose ? 0 : loose ? smooth(64, 26, p.y - c.y) : 1,
      tide = main ? this.tide(at, _tide) : null,
      bare = tide ? tide.bare : 0;
    let b = p.y - c.y + (tide ? tide.slope : slope) * go * lerp(0.4, 1, bare) * low * dt;
    this.calmT -= dt;
    if (this.toss) {
      vb += this.toss;
      this.toss = 0;
    }
    if (this.held) {
      this.grip = Math.min(1, this.grip + dt * 0.9);
      const q = this.grip,
        near = q < 1 ? 1 - Math.exp(-dt * 16 * q * q) : 1,
        keep = q < 1 ? Math.exp(-dt * 9 * q) : 0;
      at = lerp(at, this.berth.s, near);
      a = lerp(a, 0, near);
      b = lerp(b, this.berth.b + Math.sin(TIME.value * 2) * 0.3, near);
      go *= keep;
      va *= keep;
      vb *= keep;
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
    let on = 0,
      up0 = 0;
    const out = Math.sign(a) || 1;
    if (c.run > c.h) {
      // a bank of sand: it lifts the ship, and a long way past its crest a gust throws it back
      const rim = c.w + c.run,
        free = main ? this.open(at, out) : 0,
        end = rim * 1.02 + free,
        o = _at;
      let up = main ? this.lie(c, at, a, p.x, p.z) : L.bank(c, a);
      if (up + HULL > b + 6 && last !== at && Math.abs(this.a - a) < 9) {
        // the back or the side of the stands: too steep to be carried up
        a = this.a;
        va = 0;
        up = this.lie(c, at, a, L.place(at, a, 0, o).x, o.z);
      }
      // a ledge under it carries it as sand does. One beside it is a wall, and that comes later
      const ledge = main ? crag(p.x, p.z) - c.y : -1,
        stone = ledge > up && ledge < b + STEP_UP;
      if (stone) up = ledge;
      up0 = up;
      if (b < up + HULL) {
        b = up + HULL;
        const tilt = Math.atan2(c.h, c.run);
        if (stone) slide(0, 1, true);
        else if (Math.abs(a) < rim) slide(-out * Math.sin(tilt), Math.cos(tilt), true);
        else vb = Math.max(vb, slope * go);
      }
      vb = Math.max(vb, this.over(p, v, at, go, c.y + b, c.y + up, main ? null : L));
      // on its way out, or held there with its nose to it
      if (Math.abs(a) > end - 6 - Math.min(16, free * 0.1) && (va * out > 4 || (Math.cos(k.yaw) * S - Math.sin(k.yaw) * C) * out > 0.1)) {
        // the way it was going, or the other way if that has just brought it back here
        const on = this.calmT > -5 && this.calmT <= 0 ? -this.wayOut : go < 0 ? -1 : 1,
          x = -out * C - S * on * 0.5,
          z = out * S - C * on * 0.5;
        if (free > 30 && this.calmT <= 0) this.wayOut = on;
        if (free > 30) this.blast(k, -out * C, out * S, 95, Math.atan2(-x, -z));
        else va *= Math.exp(-6 * dt);
      }
      if (Math.abs(a) > end) {
        a = out * end;
        slide(-out, 0, true);
      }
    } else {
      // the walls, with a cushion a few metres deep
      const wide = L.wide(c, b) - HULL,
        near = smooth(wide - 5, wide, Math.abs(a));
      if (near) {
        if (va * out > -3) va -= out * near * 34 * dt;
        on = near * 0.4;
        if (Math.abs(a) > wide) {
          a = out * wide;
          slide(-out, 0);
          on = 1;
        }
      }
    }
    // up over the scorpion's back
    const rise = main ? this.swell(p.x, p.z) : 0;
    if (rise > 0.3 && b < rise + 3.4) {
      b = damp(b, rise + 3.4, 14, dt);
      vb = Math.max(vb, slope * go);
    }
    // the floor, and whatever is overhead
    if (b < 5 && Math.abs(a) < c.w + c.run) {
      if (c.run <= c.h) vb += (5 - b) * 16 * dt;
      if (b < 1.7) {
        b = 1.7;
        slide(0, 1, true);
      }
    }
    const lid = loose ? L.lid(c, at, main) + (HIGH - 56) * this.sky(at) + Math.max(0, up0 - 40) : Math.max(L.lid(c, at, main), c.run > c.h && Math.abs(a) > c.w + c.run * 0.6 ? this.rise(c, at, a, p.x, p.z) + 48 : 0);
    if (loose && b > lid - 40 && vb > 0) vb *= Math.exp(-2.4 * smooth(lid - 40, lid, b) * dt); // it only climbs slower and slower
    if (b > lid - 5) {
      vb -= (b - lid + 5) * (loose ? 3 : 20) * dt;
      if (b > lid) {
        b = Math.max(lid, b - 60 * dt);
        slide(0, -1, true);
      }
    }
    if (!k.phased) {
      for (const q of L.pillars) {
        const ds = at - q.s;
        if (Math.abs(ds) > 14 || b > q.tall + HULL) continue;
        const da = a - q.a,
          R = q.r + HULL,
          d2 = ds * ds + da * da;
        if (d2 > R * R) continue;
        const d = Math.sqrt(d2) || 1,
          ns = ds / d,
          n = da / d || 0.1,
          into = go * ns + va * n;
        if (c.run <= c.h && Math.abs(q.a) + R > L.wide(c, b) - HULL) {
          // no way through between it and the wall: whatever gets there is let past on the open side, or it would hang in the corner
          const in_ = -Math.sign(q.a);
          if (into < -26 && Math.abs(da) < q.r) this.bump = 'stone';
          a = q.a + in_ * Math.max(in_ * da, Math.sqrt(R * R - ds * ds));
          va = in_ * Math.max(in_ * va, 14);
          go = Math.sign(go || 1) * Math.max(Math.abs(go) * Math.exp(-2 * dt), Math.min(pace, 22));
          continue;
        }
        at = q.s + ns * R;
        a = q.a + n * R;
        if (into < 0) {
          if (into < -26) this.bump = 'stone';
          va -= n * into;
          go = Math.max(go - ns * into, Math.min(pace, 22) * (ns < 0 ? 0.5 : 1));
          va = n < 0 ? Math.min(va, -18) : Math.max(va, 18);
        }
      }
      if (main) {
        // fallen columns, and falling ones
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
          if (last < l.s - LOG.r) {
            go = Math.min(go, 20); // it met it nose first
            this.bump = 'stone';
          }
          a = l.foot + ua * q + na * R;
          b = ub * q + nb * R;
          va += na * 14;
          vb += nb * 14;
        }
        // teeth of the roof, on their way down or standing in the floor. They get wider toward the top
        for (const q of this.drops) {
          if (q.t < 0 || Math.abs(at - q.s) > 9 || b < q.b || b > q.b + DROP.long) continue;
          const R = DROP.r * (0.35 + 0.65 * smooth(0, 12, b - q.b)) + HULL,
            ds = at - q.s,
            da = a - q.a,
            d = Math.hypot(ds, da) || 1;
          if (d > R) continue;
          if (ds < 0 && go > 26) this.bump = 'stone';
          a = q.a + (Math.sign(da) || 1) * Math.sqrt(Math.max(0, R * R - ds * ds));
          va = (Math.sign(da) || 1) * 20;
          go *= 0.8;
        }
      }
    }
    // a roll through an opening has the ship until it is out of the wall. Something solid in the way ends it
    let mine = false;
    const q = this.thread;
    if (q && (q.lane !== L || this.held || this.bump === 'stone')) this.thread = k.weave = null;
    else if (q && !(mine = this.turning(q, k, at))) {
      if (!q.done) this.through = q.h; // only now, so that nothing flares up over the ship while it is in the wall
      q.done = true;
    } else if (q) {
      const o = this.path(q, at - q.u0);
      go = Math.max(go, q.go);
      a = o.a;
      b = o.b;
      va = o.da * go;
      vb = (o.db + slope) * go;
      k.safe = Math.max(k.safe, 0.12);
    }
    // walls with openings. Near one, an opening draws the ship in a little, or a thumb would never get through
    let edge = 0;
    for (const w of L.barriers) {
      const ahead = w.s - at;
      if (ahead > 46 || ahead < -8) continue;
      if (w.door && w.holes.length) continue;
      // past the end of the wall there is only desert, and whoever comes back from there finds the end of it closed
      if (c.run > c.h && Math.abs(this.a) > c.w + c.run) {
        if (Math.abs(ahead) < w.deep / 2 + HULL) a = Math.sign(this.a) * Math.max(Math.abs(a), c.w + c.run + 0.5);
        continue;
      }
      let best: Hole | null = null,
        far = 1e9;
      for (const h of w.holes) {
        const d = Math.hypot(Math.max(h.a0 - a, a - h.a1, 0), Math.max(h.b0 - b, b - h.b1, 0));
        if (d < far) [best, far] = [h, d];
      }
      if (!best) {
        // a shut door
        if (Math.abs(ahead) > w.deep / 2 + HULL || k.phased) continue;
        at = w.s - w.deep / 2 - HULL;
        if (go > 24) this.bump = 'stone';
        go = Math.min(go, -14);
        continue;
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
      if (best.b1 < 900 && ahead < w.deep / 2 + 4 && ahead > 0 && off <= 0.01) this.gone = { w, h: best, lane: L };
      if (best.slit && best.a1 - best.a0 < 9 && ahead < 40 && off < 3) edge = 1;
      if (Math.abs(ahead) > w.deep / 2 + HULL || (k.phased && !mine)) continue;
      if (off <= 0.01) {
        if (!mine && last < w.s && at >= w.s) this.through = best;
        continue;
      }
      if (off > 1.4 && ahead > 0 && last < w.s - w.deep / 2 - HULL + 1.5) {
        // into the stone: stopped, and pushed toward the nearest way through
        at = w.s - w.deep / 2 - HULL;
        if (go > 24) this.bump = 'stone';
        go = Math.min(go, 0);
        va = clamp((ca - a) * 3, -26, 26);
        vb = clamp((cb - b) * 3, -26, 26);
        // and along it whatever the ship is doing, or one that keeps pushing would be there for good
        a += clamp(ca - a, -13 * dt, 13 * dt);
        b += clamp(cb - b, -13 * dt, 13 * dt);
      } else {
        a = ca;
        b = cb;
        slide(Math.sign(ca - a) || 0, 0, true);
      }
    }
    k.edgeTo = this.thread ? 0 : edge * (k.steer > 0 ? 1 : -1);
    if (main) {
      const yaw = L.at(at).yaw;
      if (at < FIRST + 26 && (go < -4 || Math.cos(k.yaw - yaw) < -0.1)) this.blast(k, -Math.sin(yaw), -Math.cos(yaw), 95, yaw);
      if (at > this.last - 26 && (go > 4 || Math.cos(k.yaw - yaw) > 0.1)) this.blast(k, Math.sin(yaw), Math.cos(yaw), 95, yaw + Math.PI);
      if (at < FIRST) {
        at = FIRST;
        go = Math.max(go, 0);
      }
      if (at > this.last) {
        at = this.last;
        go = Math.min(go, 0);
      }
    }
    if (main && this.barred) {
      // whoever goes round the ring meets the front of the storm: one blast of it, which throws them back to where they can see the ring
      if (at > BAR - 26 && (go > 4 || Math.cos(k.yaw - c.yaw) > 0.1)) this.blast(k, S, C, 170, null);
      if (at > BAR - 4) {
        at = BAR - 4;
        go = Math.min(go, 0);
      }
    }
    const o = L.at(at);
    p.set(o.x + Math.cos(o.yaw) * a, o.y + b, o.z - Math.sin(o.yaw) * a);
    v.set(-S * go + C * va, vb, -C * go - S * va);
    this.nave -= dt;
    if (main && at < -1000 && !k.phased) this.vault(p, v, dt);
    if (main) this.meet(k);
    if (main && !k.phased) this.cling(p, v);
    this.within -= dt;
    if (main && !k.phased && !mine) this.squeeze(k, dt);
    if (on && pace > 8 && c.run <= c.h) {
      // along a wall the nose comes round to where the wall goes
      const off = wrapAngle(L.at(at + 14).yaw - k.yaw);
      k.veer += clamp(off * 2.4, -1.5, 1.5) * on * dt;
    }
    if (this.turnT > 0) this.bring(k, dt);
    // the view tips with the floor ahead
    const tip = Math.atan(main ? this.tide(at + 20, _tide).slope : L.at(at + 20).slope) * 0.6 * low * (1 - bare),
      d = clamp(tip - this.tipped, -0.9 * dt, 0.9 * dt);
    this.tipped += d;
    this.nod += d;
    this.u = at;
    this.pace.go = go;
    this.pace.va = va;
    this.pace.vb = vb - slope * go;
    this.s = main ? at : lerp(L.from, L.to, at / L.long);
    this.a = a;
    this.b = b;
    return L.at(at).y;
  }
  /** Turns a ship that the stick would only slide sideways. */
  private lean(k: PlayerSkiff, dt: number) {
    const lean = Math.abs(k.steer);
    if (k.st.trait !== 'stoop' && lean > 0.14) k.bank += Math.sign(k.steer) * ((lean - 0.14) / 0.86) * 1.15 * dt;
  }
  /** Whatever stands about out there, which a ship slides off. */
  private meet(k: PlayerSkiff) {
    const p = k.pos,
      v = k.vel;
    let met = false;
    if (k.phased) return;
    for (const q of [...this.strewn(p.x, p.z), ...this.blocks]) {
      const dx = p.x - q.x,
        dz = p.z - q.z,
        d2 = dx * dx + dz * dz,
        R = q.r + HULL;
      if (d2 > R * R || p.y > q.top + HULL) continue;
      const d = Math.sqrt(d2) || 1,
        into = (v.x * dx + v.z * dz) / d;
      p.x = q.x + (dx / d) * R;
      p.z = q.z + (dz / d) * R;
      if (into < 0) {
        if (into < -26) this.bump = 'stone';
        v.x -= (dx / d) * into;
        v.z -= (dz / d) * into;
        if (!met && Math.sin(k.yaw) * dx + Math.cos(k.yaw) * dz > d * 0.3) {
          // met head on, it slips off to one side. Without that it would hang there for as long as the stick is held
          const by = (v.z * dx - v.x * dz) / d,
            slip = 14 - Math.abs(by);
          if (slip > 0) {
            v.x -= (dz / d) * slip * (by < 0 ? -1 : 1);
            v.z += (dx / d) * slip * (by < 0 ? -1 : 1);
          }
        }
      }
      // between two of them there is nowhere to go, and a ship thrown from one to the other would shake: it is sent back out, nose first
      if (met && v.x * _met.x + v.z * _met.z < 0) {
        const nx = dx / d + _met.x,
          nz = dz / d + _met.z,
          n = Math.hypot(nx, nz) || 1;
        v.x = (nx / n) * 16;
        v.z = (nz / n) * 16;
        this.turnT = 0.9;
        this.turnTo = Math.atan2(-nx, -nz);
      }
      met = true;
      _met.set(dx / d, 0, dz / d);
    }
  }
  /* ---------- over the open sand ---------- */
  /** Whether a ship is in the den once its roof is open: in by the hole, and out again only when it is right over that. */
  private indoors(p: THREE.Vector3) {
    const d = this.den,
      over = p.y > d.y + d.dome(SKYLIGHT.r) + SKYLIGHT.lip;
    return (this.inside = d.has(p.x, p.z) && !over && (this.inside || d.far(p.x, p.z) < SKYLIGHT.r));
  }
  /** Where the course was. There is no line to keep to: only the sand below, the sky above, and one hard gust a long way out to either side. */
  private rove(k: PlayerSkiff, dt: number) {
    const p = k.pos,
      v = k.vel,
      L = this.main,
      d = this.den,
      at = L.along(p.x, p.z, _by.s),
      c = { ...L.at(at) },
      a = L.side(p.x, p.z, c),
      S = Math.sin(c.yaw),
      C = Math.cos(c.yaw),
      sand = (x: number, z: number) => (d.far(x, z) < SKYLIGHT.r ? d.y : this.wild(x, z)),
      under = sand(p.x, p.z);
    this.lane = L;
    this.thread = this.gone = k.weave = null;
    k.edgeTo = 0;
    k.ease = (39 + 0.32 * k.st.cruise) / k.st.cruise;
    this.lean(k, dt);
    this.calmT -= dt;
    if (this.toss) {
      v.y += this.toss;
      this.toss = 0;
    }
    // it sees a dune coming and is over it in one long curve
    if (p.y < under + 70) {
      const flat = Math.hypot(v.x, v.z);
      let up = (under + OVER - p.y) / 0.16;
      for (const t of AHEAD) {
        const h = sand(p.x + v.x * t, p.z + v.z * t);
        if (h - under > flat * t * 0.75) continue; // the lip of the hole in the den's roof, from inside
        const need = (h + OVER - p.y) / t;
        if (need > 0) up = Math.max(up, need);
      }
      v.y = Math.max(v.y, up);
      if (p.y < under + HULL) p.y = under + HULL;
    }
    const lid = LAND + HIGH;
    if (p.y > lid - 40 && v.y > 0) v.y *= Math.exp(-2.4 * smooth(lid - 40, lid, p.y) * dt);
    if (p.y > lid) {
      p.y = Math.max(lid, p.y - 60 * dt);
      v.y = Math.min(v.y, 0);
    }
    // the ends of it: on both sides of the way, and all round past the den
    const last = at > this.long - 2,
      out = last ? 1 : Math.sign(a) || 1,
      far = last ? d.far(p.x, p.z) : Math.abs(a),
      end = lerp((c.w + c.run) * 1.02 + this.open(Math.min(at, SEAM), out), EDGE, smooth(SEAM, SEAM + 260, at)),
      ox = last ? (p.x - d.x) / far : out * C,
      oz = last ? (p.z - d.z) / far : -out * S;
    if (far > end - 16 && (v.x * ox + v.z * oz > 4 || -Math.sin(k.yaw) * ox - Math.cos(k.yaw) * oz > 0.1)) {
      // back in and on, the way it was going along the course
      const on = last ? 0 : v.x * -S + v.z * -C < 0 ? -1 : 1;
      this.blast(k, -ox, -oz, 95, Math.atan2(ox + S * on * 0.5, oz + C * on * 0.5));
    }
    if (far > end) {
      p.x -= ox * (far - end);
      p.z -= oz * (far - end);
      const into = v.x * ox + v.z * oz;
      if (into > 0) {
        v.x -= ox * into;
        v.z -= oz * into;
      }
    }
    this.meet(k);
    if (this.turnT > 0) this.bring(k, dt);
    this.tipped = damp(this.tipped, 0, 3, dt);
    this.u = this.s = at;
    this.a = a;
    this.b = p.y - under;
    this.pace.go = 0;
    return under;
  }
  /** Brings the nose round after a gust has thrown the ship back. */
  private bring(k: PlayerSkiff, dt: number) {
    this.turnT -= dt;
    k.veer += clamp(wrapAngle(this.turnTo - k.yaw) * 3, -1.5, 1.5) * smooth(0, 0.4, this.turnT) * smooth(1.8, 1.5, this.turnT) * dt;
  }
  /* ---------- between two slabs ---------- */
  get tent() {
    return this.slabs;
  }
  set tent(t: Tent | null) {
    this.slabs = t;
    this.slot = t && { s: t.s, deep: t.deep * 2, holes: [hole(t.a - 4.2, t.a + 4.2, 9.5, 17, true)] };
  }
  /** Whether that is what the ship is about to roll through, or doing so. It has no frame to light. */
  slotted(q: { readonly w: Barrier } | null) {
    return !!q && q.w === this.slot;
  }
  /** Seconds that the camera still stays between them. */
  private within = 0;
  /** A spot as they see it: across, up and along, and how far from the middle they are at that height. */
  private seen(t: Tent, p: { x: number; y: number; z: number }) {
    const yaw = this.main.at(t.s).yaw,
      dx = p.x - t.at.x,
      dz = p.z - t.at.z,
      up = p.y - t.at.y;
    _under.x = dx * Math.cos(yaw) - dz * Math.sin(yaw);
    _under.y = up;
    _under.z = -dx * Math.sin(yaw) - dz * Math.cos(yaw);
    _under.wide = t.foot * (1 - up / t.top);
    _under.yaw = yaw;
    return _under;
  }
  /** Which end of them a ship is nearer to while it is between them, above 0 past the middle, or 0 if it isn't there. */
  between(p: THREE.Vector3) {
    if (!this.slabs) return 0;
    const q = this.seen(this.slabs, p);
    return Math.abs(q.z) > this.slabs.deep + 9 || Math.abs(q.x) > q.wide ? 0 : q.z || 0.01;
  }
  private leans(x: number, y: number, z: number) {
    const t = this.slabs;
    if (!t) return false;
    const q = this.seen(t, { x, y, z });
    return Math.abs(q.z) < t.deep && q.y < t.top + 2 && Math.abs(q.x) > q.wide && Math.abs(q.x) < q.wide + t.thick;
  }
  /** A ship slides along them, over them and off their edges, and near an end it is drawn in a little. Nothing about them stops it dead. */
  private squeeze(k: PlayerSkiff, dt: number) {
    const t = this.slabs;
    if (!t) return;
    const { pos: p, vel: v } = k,
      q = this.seen(t, p),
      { x, y, z, yaw } = q,
      S = Math.sin(yaw),
      C = Math.cos(yaw),
      side = Math.sign(x) || 1,
      end = Math.sign(z) || 1,
      ahead = Math.abs(z) - t.deep,
      wide = q.wide - 1.6, // for the middle of a ship
      on = -v.x * S - v.z * C, // along the way through
      move = (dx: number, dy: number, dz: number) => {
        p.x += dx * C - dz * S;
        p.y += dy;
        p.z -= dx * S + dz * C;
      },
      /** Takes away what goes into something that faces this way. */
      off = (nx: number, ny: number, nz: number) => {
        const wx = nx * C - nz * S,
          wz = -nx * S - nz * C,
          into = v.x * wx + v.y * ny + v.z * wz;
        if (into >= 0) return;
        if (into < -20) this.bump ??= 'wall';
        v.x -= wx * into;
        v.y -= ny * into;
        v.z -= wz * into;
      };
    if (ahead > 46 || y > t.top + 2 + HULL) return;
    if (ahead < 3 && Math.abs(x) < q.wide) this.within = 0.5;
    if (on * end < -12 || ahead < 0) {
      const lost = Math.abs(x) - wide;
      if (lost < 3 && q.wide < 6.5 && y < t.top - 4) k.edgeTo = k.steer > 0 ? 1 : -1;
      if (ahead > HULL && (lost > 0 || y > t.top * 0.62) && lost < 8) {
        const time = Math.max(0.12, ahead / Math.max(Math.abs(on), 20)),
          va = v.x * C - v.z * S,
          to = Math.min(1, 5 * dt),
          by = lost > 0 ? clamp((-side * (lost + 1)) / time - va, -60, 60) * to : 0;
        v.x += C * by;
        v.z -= S * by;
        if (y > t.top * 0.62) v.y += clamp((t.top * 0.55 - y) / time - v.y, -60, 0) * to;
      }
    }
    if (ahead > HULL || Math.abs(x) <= wide || Math.abs(x) > q.wide + t.thick + HULL) return;
    // in it: out again by the shortest way, which is square to a face or back off its edge
    const h = Math.hypot(t.foot, t.top),
      nx = t.top / h,
      ny = t.foot / h,
      inner = (Math.abs(x) - wide) * nx,
      outer = (q.wide + t.thick + HULL - Math.abs(x)) * nx,
      front = HULL - ahead;
    if (front < inner && front < outer) {
      move(0, 0, end * front);
      off(0, 0, end);
      // and past it, on whichever side is nearer
      const way = Math.abs(x) < q.wide + t.thick * 0.6 ? -side : side,
        slip = 24 - (v.x * C - v.z * S) * way;
      if (slip > 0) {
        v.x += C * way * slip;
        v.z -= S * way * slip;
      }
    } else if (inner < outer) {
      move(-side * inner * nx, -inner * ny, 0);
      off(-side * nx, -ny, 0);
    } else {
      move(side * outer * nx, outer * ny, 0);
      off(side * nx, ny, 0);
    }
  }
  /** The camera follows the ship between them and not through them. */
  private keepIn(p: THREE.Vector3) {
    const t = this.slabs;
    if (!t) return;
    const q = this.seen(t, p),
      k = smooth(t.deep + 14, t.deep + 2, Math.abs(q.z)) * smooth(0, 0.3, this.within);
    if (!k || q.y > t.top) return;
    const over = Math.abs(q.x) - Math.max(0.5, q.wide - 1.6);
    if (over <= 0) return;
    const by = -Math.sign(q.x) * over * k;
    p.x += by * Math.cos(q.yaw);
    p.z -= by * Math.sin(q.yaw);
  }
  /** The faces of the rock at the oasis, and the bridge there, which is made of balls: a ship is put outside them and slides along. */
  private cling(p: THREE.Vector3, v: THREE.Vector3) {
    const off = (x: number, y: number, z: number) => {
        const into = v.x * x + v.y * y + v.z * z;
        if (into >= 0) return;
        if (into < -26) this.bump = 'stone';
        v.x -= x * into;
        v.y -= y * into;
        v.z -= z * into;
        // met head on, it slips off to one side
        const by = v.x * z - v.z * x,
          slip = 14 - Math.abs(by);
        if (slip > 0 && Math.abs(y) < 0.7) {
          v.x += z * slip * (by < 0 ? -1 : 1);
          v.z -= x * slip * (by < 0 ? -1 : 1);
        }
      },
      wall = p.y + STEP_UP - HULL;
    if (crag(p.x, p.z) > -900)
      for (let i = 0; i < 5; i++) {
        let x = 0,
          z = 0;
        for (let j = 0; j < 8; j++) {
          const t = (j / 8) * TAU,
            up = crag(p.x + Math.cos(t) * 3, p.z + Math.sin(t) * 3) - wall;
          if (up <= 0) continue;
          const w = Math.min(up, 6);
          x -= Math.cos(t) * w;
          z -= Math.sin(t) * w;
        }
        const n = Math.hypot(x, z);
        if (n < 0.4) break;
        p.x += (x / n) * 0.5;
        p.z += (z / n) * 0.5;
        off(x / n, 0, z / n);
      }
    for (const q of this.balls) {
      const x = p.x - q.x,
        y = p.y - q.y,
        z = p.z - q.z,
        d2 = x * x + y * y + z * z,
        R = q.r + HULL;
      if (d2 > R * R) continue;
      const d = Math.sqrt(d2) || 1;
      p.set(q.x + (x / d) * R, q.y + (y / d) * R, q.z + (z / d) * R);
      off(x / d, y / d, z / d);
    }
  }
  /** How fast a ship has to be going up for it to clear the open sand in the next second. It sees a dune coming and is over it in one long
      curve, and otherwise the sand leaves it alone. `y` is where it is, `sand` what is under it. */
  private over(p: THREE.Vector3, v: THREE.Vector3, at: number, go: number, y: number, sand: number, lane: Lane | null) {
    const L = lane ?? this.main,
      flat = Math.hypot(v.x, v.z);
    let up = (sand + OVER - y) / 0.16; // however steeply it comes down, it rounds out
    if (y > sand + 70) return up;
    for (const t of AHEAD) {
      const f = L.at(at + go * t),
        x = p.x + v.x * t,
        z = p.z + v.z * t,
        a = L.side(x, z, f),
        h = f.y + (lane ? L.bank(f, a) : this.lie(f, at + go * t, a, x, z));
      if (h - sand > flat * t * 0.75) continue; // that is a wall and not a dune
      const need = (h + OVER - y) / t;
      if (need > 0) up = Math.max(up, need);
    }
    return up;
  }
  /** The same in the den, where there is no line to follow: a wall all round but for the way in, sand below and rock above. */
  private round(k: PlayerSkiff, dt: number) {
    const p = k.pos,
      v = k.vel,
      d = this.den;
    this.inside = true;
    this.lane = this.main;
    this.u = this.s = this.long;
    this.thread = this.gone = k.weave = null;
    k.ease = (36 + 0.34 * k.st.cruise) / k.st.cruise;
    k.edgeTo = 0;
    if (this.toss) {
      v.y += this.toss;
      this.toss = 0;
    }
    const slide = (x: number, y: number, z: number, soft: boolean) => {
      const into = v.x * x + v.y * y + v.z * z;
      if (into >= 0) return;
      if (into < -26 && !soft) this.bump = 'wall';
      v.x -= x * into;
      v.y -= y * into;
      v.z -= z * into;
    };
    // the way out, while it is open
    const door = d.door(p.x, p.z) * (1 - d.shut);
    let dx = p.x - d.x,
      dz = p.z - d.z,
      far = Math.hypot(dx, dz) || 1;
    // the roof comes down to the sides, and they meet it at a slope
    const low = d.floor(p.x, p.z) + this.swell(p.x, p.z);
    if (door < 0.5) {
      const end = d.r - 7 - HULL,
        near = smooth(end - 12, end, far);
      v.x -= (dx / far) * near * 60 * dt;
      v.z -= (dz / far) * near * 60 * dt;
      if (far > end) {
        p.x = d.x + (dx / far) * end;
        p.z = d.z + (dz / far) * end;
        slide(-dx / far, 0, -dz / far, false);
        dx = p.x - d.x;
        dz = p.z - d.z;
        far = end;
      }
    }
    for (const q of d.posts) {
      const x = p.x - q.x,
        z = p.z - q.z,
        R = q.r + HULL,
        e = Math.hypot(x, z) || 1;
      if (e > R || p.y > q.top + HULL || k.phased) continue;
      p.x = q.x + (x / e) * R;
      p.z = q.z + (z / e) * R;
      slide(x / e, 0, z / e, false);
    }
    const b = p.y - low;
    if (b < 5) {
      v.y += (5 - b) * 16 * dt;
      if (b < 1.7) {
        p.y = low + 1.7;
        slide(0, 1, 0, true);
      }
    }
    const top = d.top(p.x, p.z) - 9;
    // the hole in the roof has a side of its own, and nothing over it
    const hole = this.buried && far < SKYLIGHT.r + 2 && p.y > d.y + d.dome(SKYLIGHT.r) - 12;
    if (hole && far > SKYLIGHT.r - HULL) {
      p.x -= (dx / far) * (far - SKYLIGHT.r + HULL);
      p.z -= (dz / far) * (far - SKYLIGHT.r + HULL);
      slide(-dx / far, 0, -dz / far, true);
    }
    if (p.y > top - 6 && !hole && !(this.buried && far < SKYLIGHT.r)) {
      v.y -= (p.y - top + 6) * 20 * dt;
      if (p.y > top) {
        p.y = Math.max(top, p.y - 60 * dt);
        slide(0, -1, 0, true);
      }
    }
    this.a = (p.x - d.x) * Math.cos(d.yaw) - (p.z - d.z) * Math.sin(d.yaw);
    this.b = p.y - low;
    this.tipped = damp(this.tipped, 0, 3, dt);
    this.pace.go = 0;
    return low;
  }
  /** How far along the line it is on the ship is. */
  get along() {
    return this.u;
  }
  /** The old hull keeps a ship on the side of its planks that it is on. */
  private vault(p: THREE.Vector3, v: THREE.Vector3, dt: number) {
    const h = this.hulk,
      S = Math.sin(h.yaw),
      C = Math.cos(h.yaw),
      dx = p.x - h.x,
      dz = p.z - h.z,
      u = dx * S + dz * C;
    if (Math.abs(u) > h.half + 9) return;
    const w = dx * C - dz * S,
      y = p.y - h.y,
      d = Math.hypot(w, y) || 1,
      r = h.r(u),
      lo = r - HULL - 0.4,
      hi = r + 4 + HULL;
    if (d < lo + 1) this.nave = 0.7;
    if (d < lo || d > hi || Math.abs(u) > h.half + 1) return;
    const to = d < (lo + hi) / 2 ? lo : hi,
      go = clamp(to - d, -70 * dt, 70 * dt) / d,
      into = ((v.x * C - v.z * S) * w + v.y * y) / d;
    p.x += w * go * C;
    p.z -= w * go * S;
    p.y += y * go;
    if (into * (to - d) >= 0) return;
    if (Math.abs(into) > 26) this.bump = 'stone';
    v.x -= ((into * w) / d) * C;
    v.z += ((into * w) / d) * S;
    v.y -= (into * y) / d;
  }
  /** Puts the ship's place somewhere else, for the start and for tests. */
  jump(s: number, lane = this.main) {
    this.lane = lane;
    this.u = this.s = s;
  }

  /** Brings the ship to a stop in front of the gate it has just come through, until `held` is off again. */
  halt() {
    this.berth = AT_GATE;
    this.held = true;
    this.grip = 0.3;
  }

  /* ---------- coming and going ---------- */
  reset() {
    this.jump(START);
    this.berth = AT_LINE;
    this.a = this.b = this.nod = this.tipped = this.tow = this.surf = this.toss = 0;
    this.turnT = 0;
    this.calmT = -9;
    this.glide = 0;
    this.blown = null;
    this.grip = 1;
    for (const m of this.mounds) m.w = 0;
    this.held = true;
    this.inside = false;
    this.last = LAST;
    this.den.shut = 0;
    this.thread = this.gone = null;
    this.bump = this.through = null;
    for (const l of this.logs) {
      l.t = -1;
      l.tilt = 0;
    }
    for (const d of this.drops) {
      d.t = -1;
      d.b = d.from;
    }
    const door = this.door;
    door.holes = [];
  }
  /** The door in the mesa, and whether it is open. */
  get door() {
    return this.ways[0].barriers[0];
  }
  /** Lets go of a tooth of the roof. */
  drop(d: Drop) {
    if (d.t >= 0) return;
    d.t = 0;
    this.onFall(this.main.place(d.s, d.a, d.from + 14, V()), 'cracks');
  }
  /** Lets things go as somebody comes near. */
  update(dt: number) {
    for (const l of this.logs) {
      if (l.t < 0) {
        if (this.calm || this.held || this.aside || l.s - this.s > LOG.near || l.s < this.s) continue;
        l.t = 0;
        this.onFall(this.main.place(l.s, l.foot, 3, V()), 'cracks');
      }
      const was = l.t;
      l.t += dt;
      const k = l.t / LOG.fall;
      l.tilt = k < 1 ? l.rest * k ** 2.4 : l.rest - Math.abs(Math.sin((k - 1) * 9)) * 0.05 * Math.exp(-(k - 1) * 6);
      if (was < LOG.fall && l.t >= LOG.fall) this.onFall(this.main.place(l.s, l.foot - l.side * Math.sin(l.rest) * l.long, Math.cos(l.rest) * l.long, V()), 'column');
    }
    for (const d of this.drops) {
      if (d.t < 0) {
        if (this.calm || d.gem || this.held || this.aside || d.s - this.s > DROP.near || d.s < this.s) continue;
        this.drop(d);
      }
      const was = d.t;
      d.t += dt;
      const k = Math.max(0, d.t - 0.25) / DROP.fall; // it shivers first
      d.b = k < 1 ? d.from * (1 - k * k) - 5 * k * k : -5;
      if ((was - 0.25) / DROP.fall < 1 && k >= 1) this.onFall(this.main.place(d.s, d.a, 1, V()), 'tooth', d);
    }
  }
}
let _near: Mark | null = null;
const _met = new THREE.Vector3(),
  _by = { s: 0, far: 0, deep: 0 };
const _h: { lane: Lane; s: number; a: number; b: number } = { lane: null as unknown as Lane, s: 0, a: 0, b: 0 };
/** A number from 0 to 1 that is always the same for the same place. */
export const lot = (s: number, k: number) => hash2(Math.round(s * 7) + k * 131, k * 17 + 5);
const _at = V();
const _path = { a: 0, b: 0, da: 0, db: 0 };
const _under = { x: 0, y: 0, z: 0, wide: 0, yaw: 0 };
