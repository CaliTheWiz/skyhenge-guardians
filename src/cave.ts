/* SKYHENGE / cave.ts
   The way out, which is also where a new player learns the game: the vault under the volcano where the ship sleeps, and the lava
   tunnels between it and the canyon. One centreline with a width and a height all along it is the whole of it. The rock you see,
   the walls the ship slides along, what stops a shot and where the lens may go are all read from that line, so they can't disagree.
   It lies outside the canyon's south wall and is only there while someone is in it: `on` hands every question about solid ground
   south of the mouth to it. `LESSONS` is what is said on the way, and `SEALS` what has to be broken to go on. */
import * as THREE from 'three';
import { CFG, TAU, clamp, fbm, hash2, lerp, rand, seeded, smooth, wrapAngle } from './config';
import { lavaMaterial } from './lava';
import { SURFACE } from './textures';
import { CARVED } from './patina';
import { carveGeometry, dressGeometry } from './bake';
import { gem, gemMaterial } from './titan';
import { MOUTH } from './layout';
import { Vault } from './vault';
import { Vents } from './vents';
import { ROW, carved, over } from './runes';
import { engraved } from './engrave';
import { ARCHES as WAY, MOUTHS, SHELL as SHELL_SAYS } from './carvings';
import { GeoBatch, M, PropBatch, box, cyl, isleOf, staticBatch } from './world';
import type { Prop, WorldBuilder } from './world';
import type { PlayerSkiff } from './entities';
import type { GameManager } from './main';
import type { CaveSeal, Draft, EnergyRing } from './types';

/** Travelling from the vault to the mouth: metres, bend in radians (left is positive), height of the middle at the end of the
    stretch, and half the width and height there. Gentle enough everywhere that a thumb held forward gets through. */
const LINE: readonly (readonly [long: number, bend: number, y: number, w: number, h: number])[] = [
  [58, 0, -88, 25, 17], // the vault
  [34, 0, -88, 12, 11], // its doorway
  [92, -0.1, -97, 17, 13],
  [130, -0.85, -111, 17, 14], // right, and down to the lava
  [110, 0.85, -116, 18, 15], // left, along it
  [80, 0.1, -113, 16, 14], // the first crystal
  [60, 0.1, -107, 32, 24],
  [90, 0.1, -106, 32, 24], // the hall
  [70, -0.4, -108, 17, 15], // the fallen rock, with jars at its foot
  [70, -0.3, -88, 22, 15], // up
  [96, -0.5, -86, 22, 15], // the dry chamber: the shell, and the great crystal round the bend, so the one never hides the other
  [90, 0.85, -112, 17, 14], // down again
  [40, 0.1, -96, 25, 32],
  [50, 0, -92, 25, 34], // the chimney, with the vent at its foot
  [16, 0.05, -70, 17, 17], // out near its top
  [24, 0.05, -70, 17, 17],
  [130, 0.05, -108, 17, 14], // and from here on the roof comes down
  [90, 0, -114, 17, 15],
  [270, 0, MOUTH.y, MOUTH.w, MOUTH.h], // straight for the light
];
const STEP = 4,
  /** How square the walls are: 2 is an ellipse. */
  E = 2.5,
  /** How many corners a ring of the drawn rock has. */
  SIDES = 26,
  /** Room the ship's hull takes. */
  HULL = 1.8,
  BOLD = 5; // metres between two rings of the drawn rock
/** Where things are, in metres along the line. */
const START = 22,
  /** The back wall of the vault: how big its runes are, how far behind the middle it stands and how far up, and how far apart the runes and the rows are. */
  WALL = { size: 0.85, z: 24, y: 1, step: 1.78, row: 3.2 },
  DOOR = 66,
  /** What bars the way: where, its middle, what breaks it, how much it takes, how wide a hit counts, and how near the ship gets. */
  SEALS: readonly { s: number; a: number; b: number; by: CaveSeal['by']; hp: number; r: number; near: number }[] = [
    { s: 470, a: 0, b: 0, by: 'gun', hp: 9, r: 5.4, near: 7 },
    { s: 712, a: 0, b: 0, by: 'jar', hp: 9, r: 1, near: 16 },
    { s: 876, a: 0, b: 1, by: 'bomb', hp: 9, r: 5.4, near: 7 },
    { s: 1152, a: 0, b: 0, by: 'back', hp: 1, r: 5.4, near: 42 }, // far enough off to see its shot coming
  ],
  /** The jars at the foot of the fallen rock, three on a pier on either side, and the shell on its pedestal: where, side, height. */
  PIERS: readonly (readonly [s: number, a: number, b: number])[] = [
    [707, -9, -5.2],
    [707, 9, -5.2],
  ],
  SHELL = { s: 812, a: 0, b: -3.6 },
  /** Where the vent is, its radius, how far up and down its air reaches, and the height it has to carry a ship to before the way on. */
  VENT = { s: 1044, r: 8, y0: -126, y1: -68, up: -84 },
  HOPS = [258, 306, 932, 1218, 1286, 1362, 1438], // speed rings
  ARCHES = [112, 152, 205, 262, 304, 346, 430, 508, 664, 698, 740, 776, 900, 936, 976, 1110, 1172, 1210, 1248, 1294, 1340, 1386, 1432, 1478, 1524],
  PILLARS: readonly (readonly [s: number, a: number, r: number])[] = [
    [540, -13, 3.4],
    [566, 14, 4],
    [592, -1, 3.2],
    [616, -16, 4],
    [634, 13, 3.4],
  ],
  /** Rocks that come down ahead: where they land, how far to the side, and how near the ship is when they let go. */
  FALLS: readonly (readonly [s: number, a: number, near: number, size: number])[] = [
    [290, -10, 62, 3],
    [392, 10, 60, 2.8],
    [552, 18, 74, 4],
    [600, -20, 78, 4.6],
    [916, -10, 60, 2.6],
    [1150, 9, 62, 2.6],
    [1194, -10, 70, 3],
    [1230, 10, 70, 2.8],
    [1276, -11, 74, 3.2],
    [1316, 11, 74, 3],
    [1360, -10, 76, 3.4],
    [1402, 11, 78, 3],
    [1450, -11, 78, 3.4],
    [1494, 11, 78, 3],
    [1536, -11, 78, 3.4],
  ];
/** The lessons, one after the other. Each has a line that stays up until the player has done what it says, and the way on is shut
    until then, however long that takes: nothing here is ever done for the player. `s` is how far along the line comes up. What is between stars is shown in gold. The words are for thumbs, for a controller, and for keys and a mouse. BOMB is the name on the ship's own bomb button. */
enum Step {
  fly,
  look,
  ring,
  gun,
  jar,
  shell,
  bomb,
  vent,
  send,
  boost,
  /** Nothing left to learn: out. */
  run,
}
type Say = readonly [touch: string, pad: string, keys: string];
/** `plane` is what the line says with the Plane controls, where the thing to do is another one. */
const LESSONS: readonly { s: number; say: Say; plane?: Say }[] = [
  {
    s: 0,
    say: ['*Push the left stick* to fly', '*Push the left stick* to fly', '*Hold W* to fly'],
    plane: ['*Push the lever up* to fly. All the way down is a hover', '*Hold A* to fly faster. *Hold B* to slow to a hover', '*Hold W* to fly faster. *Hold S* to slow to a hover'],
  },
  {
    s: 0,
    say: ['*Slide the right stick* to look around', '*Use the right stick* to look around', '*Move the mouse* to look around'],
    plane: ['*Steer with the left stick*. Up lifts the nose', '*Steer with the left stick*. Up lifts the nose', '*Move the mouse* to steer, or use the arrow keys'],
  },
  { s: 100, say: ['*Fly through rings* to speed up, refill boost and repair your hull', '*Fly through rings* to speed up, refill boost and repair your hull', '*Fly through rings* to speed up, refill boost and repair your hull'] },
  { s: 392, say: ['*Hold FIRE* to break the crystal. *Slide* to aim', '*Hold RT* to break the crystal. *Aim* with the right stick', '*Hold the mouse button* to break the crystal. *Move the mouse* to aim'] },
  { s: 626, say: ['Green jars blow up. *Shoot one*', 'Green jars blow up. *Shoot one*', 'Green jars blow up. *Shoot one*'] },
  { s: 736, say: ['*Shoot the shell* open. *Take the bomb* inside', '*Shoot the shell* open. *Take the bomb* inside', '*Shoot the shell* open. *Take the bomb* inside'] },
  {
    s: 800,
    say: ['This crystal needs a bomb. *Press and hold BOMB* to lock on and build it up, *let go* to throw', 'This crystal needs a bomb. *Press and hold RB* to lock on and build it up, *let go* to throw', 'This crystal needs a bomb. *Press and hold right click* to lock on and build it up, *let go* to throw'],
  },
  { s: 968, say: ['*Fly over the vent* and it lifts you', '*Fly over the vent* and it lifts you', '*Fly over the vent* and it lifts you'] },
  {
    s: 1078,
    say: ['*Tap BOOST* as the shot lands to send it back', '*Press LB* as the shot lands to send it back', '*Press Space* as the shot lands to send it back'],
    // the same move, thrown to a side
    plane: ['*Swipe on the right* as the shot lands to send it back', '*Press LB* as the shot lands to send it back', '*Press Space* as the shot lands to send it back'],
  },
  { s: 1088, say: ['*Hold BOOST* to open the door', '*Hold LT* to open the door', '*Hold Shift* to open the door'] },
];
/** Stone doors that slide apart. The first is for the rings, and parts as soon as one has been flown through; the next opens once boost's lesson is done. The
    other lessons have something of their own in the way. The last is the vault's own, which has not moved for an age and takes its time. It waits for no
    lesson: the push that breaks the ship out starts it, or the ship would be there first. */
const GATES: readonly { s: number; ring?: boolean; after?: Step; slow?: number }[] = [
  { s: 348, ring: true },
  { s: 1174, after: Step.boost },
  { s: DOOR, slow: 1.1 },
];
/** How long the others take to part, and how far short of the last one the ship is brought to a stop: a boost begun there, or anywhere
    before it, finds it wide open. */
const PART = 0.45,
  WAIT = 62,
  /** Seconds between the ship breaking free and the vault's door starting to move, so that the two are heard apart. */
  STIR = 0.2;
/** The crystal that shoots: seconds between two shots, how long it glows before one, how fast they fly, and what one that hits takes. A good deal
    slower and weaker than a sentinel's, since this is where they are met for the first time. */
const SPIT = { every: 3.4, glow: 1.2, pace: 40, dmg: 6 };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _p = V(),
  _q = V(),
  _n = V();
interface Spot {
  x: number;
  y: number;
  z: number;
  yaw: number;
  w: number;
  h: number;
  /** Metres it climbs for each metre along. */
  slope: number;
}
interface Fall {
  s: number;
  a: number;
  near: number;
  size: number;
  o: Prop;
  /** 0 hanging out of sight, 1 falling, 2 down. */
  at: 0 | 1 | 2;
  y: number;
  v: number;
  spin: THREE.Vector3;
}

export class Cave {
  /** Somebody is in it: the rock south of the mouth is this. */
  on = false;
  /** They have come out, and the way back is shut. */
  out = false;
  /** How long it is, how far along it the ship is, and how far the collapse behind has got. */
  long = 0;
  s = 0;
  front = -1;
  /** Seconds since the player was given the ship. */
  t = 0;
  /** Where it slept, and how it is woken. */
  readonly vault: Vault;
  open = false;
  readonly seals: CaveSeal[];
  readonly lessons = LESSONS;
  /** Where the jars and the shell stand, for pickups.ts to make. */
  readonly jars: THREE.Vector3[] = [];
  readonly shell: THREE.Vector3;
  private readonly airway: Vents;
  private readonly draft: Draft;
  /** How much the walls are turning the view this step, for the pitch: the yaw goes through the ship's own `veer`. */
  nod = 0;
  private readonly n: number;
  private readonly px: Float32Array;
  private readonly pz: Float32Array;
  private readonly py: Float32Array;
  private readonly yaw: Float32Array;
  private readonly w: Float32Array;
  private readonly h: Float32Array;
  private readonly spot: Spot = { x: 0, y: 0, z: 0, yaw: 0, w: 1, h: 1, slope: 0 };
  /** What is drawn only while it is on, and what stands in for the way out while it is not. */
  private readonly inside: THREE.Object3D[] = [];
  private readonly plug: THREE.Object3D;
  private away: THREE.Object3D[] = [];
  private hid = false;
  private readonly falls: Fall[];
  private readonly rubble: { o: Prop; a: number; b: number; back: number }[] = [];
  /** The fall of rock further on. */
  private readonly heap: { o: Prop; v: THREE.Vector3; at: THREE.Vector3; size: number }[] = [];
  private readonly shafts: { o: Prop; seal: CaveSeal; core: boolean; size: THREE.Vector3 }[] = [];
  private bumpT = 0;
  private dustT = 0;
  private rumbleT = 0;
  /** Which lesson it is, seconds since its line went up (below 0 while it has not), the breath before the next one, how much of what
      it asks has been done, and the line itself. */
  step: Step = Step.fly;
  line = '';
  private since = -1;
  private rest = 0;
  private effort = 0;
  /** How far the player had turned the view by the last step. */
  private turned = 0;
  /** One of the first two rings has been flown through, whichever line was up. */
  private hopped = false;
  /** The stone doors, two halves each, and how far each is open. */
  private readonly gates: { s: number; ring?: boolean; after?: Step; slow?: number; wide: number; open: number; halves: Prop[] }[];
  /** The furthest they have been, and how long ago they last got any further. */
  private far = 0;
  private lost = 0;
  private bright = 0;
  /** Seconds until the crystal that shoots does so again. */
  private spitT = 0;

  constructor(private readonly world: WorldBuilder) {
    const total = LINE.reduce((q, l) => q + l[0], 0),
      n = (this.n = Math.round(total / STEP) + 1),
      bend = new Float32Array(n),
      raw = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
    this.long = (n - 1) * STEP;
    for (let i = 0, k = 0, from = 0; i < n; i++) {
      while (k < LINE.length - 1 && i * STEP > from + LINE[k][0]) from += LINE[k++][0];
      const l = LINE[k],
        was = LINE[Math.max(0, k - 1)],
        u = smooth(0, 1, (i * STEP - from) / l[0]);
      bend[i] = l[1] / l[0];
      for (let j = 0; j < 3; j++) raw[j][i] = lerp(was[j + 2], l[j + 2], u);
    }
    const soft = (a: Float32Array, reach: number) =>
      a.map((_, i) => {
        let q = 0;
        for (let k = -reach; k <= reach; k++) q += a[clamp(i + k, 0, n - 1)];
        return q / (reach * 2 + 1);
      });
    const turn = soft(bend, 6);
    this.py = soft(raw[0], 4);
    this.w = soft(raw[1], 2);
    this.h = soft(raw[2], 2);
    this.px = new Float32Array(n);
    this.pz = new Float32Array(n);
    this.yaw = new Float32Array(n);
    // laid backwards from the mouth, where it has to point straight out into the canyon
    this.px[n - 1] = MOUTH.x;
    this.pz[n - 1] = MOUTH.z;
    for (let i = n - 2; i >= 0; i--) {
      const a = (this.yaw[i] = this.yaw[i + 1] - turn[i] * STEP);
      this.px[i] = this.px[i + 1] + Math.sin(a) * STEP;
      this.pz[i] = this.pz[i + 1] + Math.cos(a) * STEP;
    }
    this.seals = SEALS.map((q, i) => {
      const c = this.at(q.s);
      return { kind: 'seal', i, by: q.by, s: q.s, pos: this.place(q.s, q.a, q.b, V()), yaw: c.yaw, r2: q.r * q.r, alive: false, sh: 0, hp: 0, hit: 0, age: 0 };
    });
    for (const [s, a, b] of PIERS) for (const k of [-1, 0, 1]) this.jars.push(this.place(s + (k ? 0.8 : -0.9), a + k * 1.4, b + 1.1, V()));
    this.shell = this.place(SHELL.s, SHELL.a, SHELL.b, V());
    const mark = world.scene.children.length,
      vent = this.at(VENT.s);
    this.draft = { x: vent.x, z: vent.z, r: VENT.r, y0: VENT.y0, y1: VENT.y1 };
    const cone: THREE.BufferGeometry[] = [],
      collar: THREE.BufferGeometry[] = [];
    this.airway = new Vents(world.scene, [this.draft], () => CFG.lavaY, cone, collar);
    this.inside.push(...world.scene.children.slice(mark));
    this.vault = new Vault(world, this.frame(START));
    this.rock(cone);
    this.masonry(collar);
    this.plug = this.mouth();
    // loose rock: what falls, what fills the tunnel behind, and what comes down in the vault. One draw between them
    const lump = new GeoBatch(seeded(61), SURFACE.stone.scale);
    lump.patina = true;
    lump.add(new THREE.IcosahedronGeometry(1, 1), M(0, 0, 0, 0, 0, 0, 1, 0.86, 0.94), 0xffffff, { rough: 0.5 });
    const rocks = new PropBatch(world.scene, carveGeometry(lump.build(), 0.12), world.ruinMat, FALLS.length + 72, { shadow: true, tint: true }),
      rng = seeded(77),
      rockTint = (o: Prop) => o.tint.setHex([0x8d7078, 0x7d6272, 0x9a7470][(rng() * 3) | 0]);
    this.falls = FALLS.map(([s, a, near, size]) => {
      const o = rocks.add();
      rockTint(o);
      o.visible = false;
      return { s, a, near, size, o, at: 0, y: 0, v: 0, spin: V(rng() * 3 - 1.5, rng() * 3 - 1.5, rng() * 3 - 1.5) };
    });
    for (let i = 0; i < 30; i++) {
      const o = rocks.add(),
        k = i / 30,
        r = Math.sqrt(k);
      rockTint(o);
      o.visible = false;
      o.scale.setScalar(4.4 + rng() * 2.6);
      o.rotation.set(rng() * 6, rng() * 6, rng() * 6);
      this.rubble.push({ o, a: Math.cos(i * 2.4) * r, b: Math.sin(i * 2.4) * r, back: rng() * 5 + (1 - r) * 6 });
    }
    const loose = Array.from({ length: 14 }, () => {
      const o = rocks.add();
      rockTint(o);
      o.visible = false;
      return o;
    });
    // the drawn rock's own corners, a hand's breadth off it
    this.vault.furnish(world.scene, (i, j) => this.ring(i)[j].lerp(this.place(i * BOLD, 0, 0, _p), 0.02), loose);
    for (let i = 0; i < 28; i++) {
      const o = rocks.add(),
        r = Math.sqrt((i + 0.3) / 28),
        c = this.at(SEALS[1].s);
      rockTint(o);
      o.visible = false;
      this.heap.push({ o, v: V(), at: this.place(SEALS[1].s + rng() * 5, Math.cos(i * 2.4) * r * c.w, Math.sin(i * 2.4) * r * c.h, V()), size: 4.4 + rng() * 2.2 });
    }
    this.gates = this.slabs(world.scene);
    this.crystals(world.scene);
    for (const s of HOPS) {
      const c = this.at(s);
      world.addRing(c.x, Math.max(c.y, CFG.lavaY + 13), c.z, c.yaw, 7.4);
    }
    this.show(false);
  }

  /* ---- the shape ---- */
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
    o.h = lerp(this.h[i], this.h[i + 1], k);
    o.slope = (this.py[i + 1] - this.py[i]) / STEP;
    return o;
  }
  /** A point `a` metres right and `b` metres up from the line. */
  place(s: number, a: number, b: number, out: THREE.Vector3) {
    const c = this.at(s);
    return out.set(c.x + Math.cos(c.yaw) * a, c.y + b, c.z - Math.sin(c.yaw) * a);
  }
  /** How far along the line a point is, starting the search from `s`. */
  along(x: number, z: number, s: number) {
    for (let k = 0; k < 14; k++) {
      const c = this.at(s),
        d = -(x - c.x) * Math.sin(c.yaw) - (z - c.z) * Math.cos(c.yaw);
      s = clamp(s + clamp(d, -36, 36), 0, this.long);
      if (Math.abs(d) < 0.3) break;
    }
    return s;
  }
  private side(x: number, z: number, c: Spot) {
    return (x - c.x) * Math.cos(c.yaw) - (z - c.z) * Math.sin(c.yaw);
  }
  /** Half the height of the opening `a` metres to one side. */
  private half(c: Spot, a: number) {
    const u = Math.abs(a) / c.w;
    return u < 1 ? c.h * (1 - u ** E) ** (1 / E) : 0;
  }
  /** The questions the world hands over for anything south of the mouth. */
  has(z: number) {
    return this.on && z > MOUTH.z;
  }
  floor(x: number, z: number) {
    const c = this.at(this.along(x, z, this.s));
    return Math.max(c.y - this.half(c, this.side(x, z, c)), CFG.lavaY, this.airway.height(x, z), this.vault.floor(x, z));
  }
  roof(x: number, z: number) {
    const c = this.at(this.along(x, z, this.s));
    return c.y + this.half(c, this.side(x, z, c));
  }
  solid(x: number, y: number, z: number) {
    const s = this.along(x, z, this.s),
      c = this.at(s),
      a = this.side(x, z, c);
    if (y < CFG.lavaY || Math.abs(y - c.y) > this.half(c, a)) return true;
    if (s < 1 || (!this.open && s > DOOR) || this.gates.some(g => g.open < 0.7 && s > g.s && s < g.s + 3) || (this.seals[1].alive && s > SEALS[1].s - 2)) return true;
    if (y < Math.max(this.airway.height(x, z), this.vault.floor(x, z))) return true;
    return PILLARS.some(q => Math.abs(q[0] - s) < q[2] && (q[0] - s) ** 2 + (q[1] - a) ** 2 < q[2] ** 2);
  }

  /** The air over the vent, as `draftAt` and `ventAt` have it for the canyon's. */
  draftAt(x: number, y: number, z: number) {
    const d = this.draft,
      q = Math.hypot(x - d.x, z - d.z);
    // the whole chimney is full of it: nobody should have to look for it
    return q < 26 && y > d.y0 && this.airway.list[0].blow > 0.2 ? lerp(0.7, 1, smooth(d.r * 1.6, d.r, q)) * smooth(26, 22, q) * smooth(d.y1, d.y1 - 12, y) : 0;
  }
  ventAt(x: number, y: number, z: number) {
    const v = this.airway.list[0];
    return v.blow > 0.35 && y > v.y - 2 && y < VENT.y1 - 10 && Math.hypot(x - v.x, z - v.z) < v.r * 1.5 ? v : null;
  }

  /** Keeps the ship inside, after each step has moved it. A wall never stops it: what was speed into the rock becomes speed along
      it, and for as long as the hull is on the rock the view is eased round toward the way out. */
  hold(k: PlayerSkiff, dt: number) {
    k.ease = this.calm ? Math.min(1, 25 / (k.st.cruise + (k.st.trait === 'flywheel' ? 18 : 0))) : 1;
    const p = k.pos,
      v = k.vel,
      s = this.along(p.x, p.z, this.s),
      c = this.at(s),
      S = Math.sin(c.yaw),
      C = Math.cos(c.yaw),
      W = c.w - HULL,
      H = c.h - HULL,
      pace = this.calm ? Math.min(v.length(), 32) : v.length(); // the vent's lift must not turn into a rush at the last door
    let a = this.side(p.x, p.z, c),
      b = p.y - c.y,
      go = -v.x * S - v.z * C,
      va = v.x * C - v.z * S,
      vb = v.y,
      on = 0;
    const wall = (na: number, nb: number) => {
      const into = va * na + (vb - c.slope * go) * nb;
      if (into > 0) {
        va -= na * into;
        vb -= nb * into;
        if (go > 6) go = Math.max(go, Math.sqrt(Math.max(0, pace * pace * (1 - 0.35 * dt) - va * va - vb * vb)));
      }
    };
    const q = (Math.abs(a) / W) ** E + (Math.abs(b) / H) ** E;
    if (q > 0.62) {
      let na = (Math.sign(a) * (Math.abs(a) / W) ** (E - 1)) / W,
        nb = (Math.sign(b) * (Math.abs(b) / H) ** (E - 1)) / H;
      const l = Math.hypot(na, nb) || 1;
      na /= l;
      nb /= l;
      const near = smooth(0.62, 1, q);
      va -= na * near * 26 * dt; // a cushion of air a few metres deep, as over the ground
      vb -= nb * near * 26 * dt;
      if (q > 1) {
        const f = q ** (-1 / E);
        a *= f;
        b *= f;
        wall(na, nb);
        on = 1;
      } else on = near * 0.5;
    }
    // lava: the cushion over it is soft, and it can be flown into, which burns. The vent's chimney stands up out of it
    const up = c.y + b - Math.max(CFG.lavaY, this.airway.height(p.x, p.z), this.vault.loose ? this.vault.floor(p.x, p.z) + 1 : -1e9);
    if (up < 9) {
      vb += (9 - up) * 8 * dt;
      on = Math.max(on, smooth(9, 6, up) * 0.6);
    }
    if (up < 1) {
      b += 1 - up;
      vb = Math.max(vb, 0);
    }
    let at = s;
    for (const [ps, pa, r] of PILLARS) {
      const ds = at - ps,
        da = a - pa,
        R = r + HULL,
        d2 = ds * ds + da * da;
      if (d2 > R * R || k.phased) continue;
      const d = Math.sqrt(d2) || 1,
        ns = ds / d,
        n = da / d || 0.1,
        into = go * ns + va * n;
      at = ps + ns * R;
      a = pa + n * R;
      if (into < 0) {
        va -= n * into;
        go = Math.max(go - ns * into, Math.min(pace, 14) * (ns < 0 ? 0.4 : 1));
        va = n < 0 ? Math.min(va, -16) : Math.max(va, 16); // and round it rather than against it
      }
    }
    // it lies still until the first push breaks it out of its cradle, and then lifts off the dais
    const { vault } = this;
    if (!vault.loose) {
      at = START;
      a = go = va = vb = 0;
      b = vault.height;
    } else if (vault.since < 0.7) vb = Math.max(vb, 5 * (1 - vault.since));
    // what bars the way
    let stop = !this.open ? DOOR - 6 : Infinity;
    for (const g of this.gates) if (g.open < 0.7 && at < g.s + 3) stop = Math.min(stop, g.s - 7);
    if (this.step === Step.boost && !k.boosting) go = Math.min(go, Math.max(0, (GATES[1].s - WAIT - at) * 1.5));
    const thin = k.phased && !this.calm; // slipping out of phase is no way round a lesson
    if (at > stop && !thin) {
      at = stop;
      go = Math.min(go, 0);
    }
    // the far wall of the chimney: the way on is over it
    if (at > VENT.s + 5 && at < VENT.s + 20 && c.y + b < VENT.up && !k.phased) {
      at = VENT.s + 5;
      go = Math.min(go, 0);
    }
    if (at > VENT.s - 20 && at < VENT.s + 60 && c.y + b > VENT.up + 6) k.lift *= Math.exp(-7 * dt); // and no higher, or the lens has no room
    for (const g of this.seals)
      if (g.alive && at > g.s - SEALS[g.i].near && at < g.s + 3 && !thin) {
        at = g.s - SEALS[g.i].near;
        if (go > 12) g.hit = 1;
        go = Math.min(go, -go * 0.35);
      }
    const back = this.out ? this.long : Math.max(7, this.front + 7);
    if (at < back) {
      at = back;
      go = Math.max(go, 0);
    }
    // back to the world
    const o = this.at(at);
    p.set(o.x + Math.cos(o.yaw) * a, o.y + b, o.z - Math.sin(o.yaw) * a);
    v.set(-S * go + C * va, vb, -C * go - S * va);
    if (on && go > 8) {
      const ahead = this.at(at + 14),
        off = wrapAngle(ahead.yaw - k.yaw);
      if (Math.abs(off) < 1.7) k.veer += clamp(off * 2.4, -1.5, 1.5) * on * dt;
      this.nod += clamp((Math.atan(ahead.slope) * 0.9 - k.nose * 0.85) * 1.4, -0.7, 0.7) * on * dt;
    }
    if (on === 1 && go > 16) this.bumpT = 0.12;
    this.s = at;
    return Math.max(o.y - this.half(o, a), CFG.lavaY);
  }

  /* ---- what is drawn ---- */
  /** One ring of corners of the drawn rock. It is rough only outward, so what the ship slides along is never inside what you see. In the vault it was cut by hand. */
  private ring(i: number) {
    const s = Math.min(i * BOLD, this.long + 4),
      c = { ...this.at(Math.min(s, this.long)) },
      bare = smooth(this.long, this.long - 14, s) * lerp(0.22, 1, smooth(DOOR - 14, DOOR + 10, s));
    return Array.from({ length: SIDES }, (_, j) => {
      const th = (j / SIDES) * TAU,
        u = Math.cos(th),
        v = Math.sin(th),
        r = (Math.abs(u) ** E + Math.abs(v) ** E) ** (-1 / E),
        big = fbm(s * 0.031 + 40, u * 1.7 + v * 2.3 + 9),
        f = 1.05 + bare * (0.62 * big * big + 0.13 * hash2(i * 3 + 1, j * 7 + 2)),
        a = c.w * r * u * f,
        b = c.h * r * v * f,
        q = s > this.long ? s - this.long : 0;
      return V(c.x + Math.cos(c.yaw) * a, c.y + b, c.z - Math.sin(c.yaw) * a - q);
    });
  }
  private rock(more: THREE.BufferGeometry[]) {
    const rng = seeded(512),
      N = SIDES,
      rings = Math.round(this.long / BOLD) + 1,
      basalt = new THREE.Color(0x6d5568),
      ledge = new THREE.Color(0x9a7470),
      hot = new THREE.Color(0xd06a3a),
      col = new THREE.Color();
    let was = this.ring(0),
      b = new GeoBatch(rng, SURFACE.cliff.scale);
    const geos: THREE.BufferGeometry[] = [],
      face = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3, mid: THREE.Vector3) => {
        _n.crossVectors(_p.subVectors(q, p), _q.subVectors(r, p)).normalize();
        const flip = _n.dot(_p.subVectors(mid, p)) < 0;
        if (flip) _n.negate();
        const y = (p.y + q.y + r.y) / 3;
        col.copy(basalt).lerp(ledge, smooth(0.3, 0.95, _n.y) * 0.6);
        col.lerp(hot, smooth(CFG.lavaY + 15, CFG.lavaY + 1, y) * 0.8);
        col.multiplyScalar((0.72 + rng() * 0.4) * lerp(0.62, 1.25, fbm((p.x + p.z) * 0.045, p.y * 0.09 + p.z * 0.02)));
        if (y > mid.y && this.vault.opens(p, q, r)) return; // the well
        if (flip) b.tri(p, r, q, col);
        else b.tri(p, q, r, col);
      };
    const c0 = this.at(0),
      end = V(c0.x + Math.sin(c0.yaw) * 7, c0.y, c0.z + Math.cos(c0.yaw) * 7);
    for (let j = 0; j < N; j++) face(was[j], was[(j + 1) % N], end, V(this.at(12).x, c0.y, this.at(12).z));
    for (let i = 1; i <= rings; i++) {
      const now = this.ring(i),
        c = this.at((i - 0.5) * BOLD),
        mid = V(c.x, c.y, c.z);
      for (let j = 0; j < N; j++) {
        const k = (j + 1) % N;
        if (Math.max(was[j].y, was[k].y, now[j].y, now[k].y) < CFG.lavaY - 2) continue;
        face(was[j], was[k], now[j], mid);
        face(was[k], now[k], now[j], mid);
      }
      was = now;
      if (i % 9 === 0 || i === rings) {
        geos.push(isleOf(b.build(), -1));
        b = new GeoBatch(rng, SURFACE.cliff.scale);
      }
    }
    // the hall's pillars, and teeth hanging from the roof, all of them clear of the way through
    const rough = [0x7d6272, 0x8d6e74, 0x6a5266],
      stack = new GeoBatch(rng, SURFACE.cliff.scale);
    for (const [s, a, r] of PILLARS) {
      const c = { ...this.at(s) },
        tall = c.h * 2.5,
        at = this.place(s, a, 0, V());
      [1.7, 1, 1.05, 1.8].forEach((k, i, all) => {
        if (i < 3) stack.add(cyl(r * all[i + 1], r * k, tall / 3 + 0.5, 9), M(at.x, c.y - tall / 2 + (tall * (i + 0.5)) / 3, at.z, 0, rng() * 6), rough[(rng() * 3) | 0], { rough: r * 0.3, jitter: 0.14 });
      });
    }
    for (let s = 110; s < this.long - 20; s += 7 + rng() * 9) {
      const c = { ...this.at(s) },
        a = (rng() * 1.5 - 0.75) * c.w,
        top = this.half(c, a) * 1.24,
        long = top - this.half(c, a) + 1.5 + rng() * 2.4,
        at = this.place(s, a, top - long / 2, V());
      stack.add(new THREE.ConeGeometry(0.8 + rng() * 1.5, long, 5), M(at.x, at.y, at.z, Math.PI + rng() * 0.2, rng() * 6), rough[(rng() * 3) | 0], { rough: 0.4, jitter: 0.14 });
    }
    this.vault.bore(stack);
    geos.push(isleOf(stack.build(), -1), ...more.map(g => isleOf(g, -1)));
    const shell = staticBatch(this.world.scene, geos, this.world.cliffMat, true);
    shell.castShadow = false;
    let x0 = 1e9,
      x1 = -1e9,
      z1 = -1e9;
    for (let i = 0; i < this.n; i++) {
      x0 = Math.min(x0, this.px[i] - 50);
      x1 = Math.max(x1, this.px[i] + 50);
      z1 = Math.max(z1, this.pz[i] + 30);
    }
    const lava = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - MOUTH.z), lavaMaterial());
    lava.rotation.x = -Math.PI / 2;
    lava.position.set((x0 + x1) / 2, CFG.lavaY, (MOUTH.z + z1) / 2);
    this.world.scene.add(lava);
    this.inside.push(shell, lava);
  }
  /** Axes at a point of the line: x to the right, y up, z back the way you came. */
  private frame(s: number) {
    const c = this.at(s);
    return M(c.x, c.y, c.z, 0, c.yaw);
  }
  /** An arch of dressed stone round the tunnel, open where the lava is, with a rune of `line` on each block for whoever comes along the tunnel, and of `back` for whoever looks the other way. */
  private arch(b: GeoBatch, g: GeoBatch, at: THREE.Matrix4, w: number, h: number, rng: () => number, line = '', back = '', thick = 2.4, deep = 2.6) {
    const n = 13,
      [out, home] = [over(line, n), over(back, n)],
      ring = (f: number, th: number) => {
        const u = Math.cos(th),
          v = Math.sin(th),
          r = (Math.abs(u) ** E + Math.abs(v) ** E) ** (-1 / E);
        return [w * r * u * f, h * r * v * f] as const;
      };
    for (let i = 0; i < n; i++) {
      const t0 = lerp(-0.72, Math.PI + 0.72, i / n),
        t1 = lerp(-0.72, Math.PI + 0.72, (i + 1) / n),
        p = ring(1, t0),
        q = ring(1, t1),
        long = Math.hypot(q[0] - p[0], q[1] - p[1]),
        tilt = Math.atan2(q[1] - p[1], q[0] - p[0]),
        key = i === 6,
        T = key ? thick * 1.35 : thick,
        D = key ? deep * 1.25 : deep,
        m = at.clone().multiply(M((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 0, 0, 0, tilt)).multiply(M(0, -thick / 2 - 0.3, 0, rng() * 0.05, 0, rng() * 0.05));
      b.add(box(long * 0.95, T, D), m, CARVED.stone[(rng() * 4) | 0], { rough: 0.22 });
      if (key || i % 4 === 0) b.add(box(long * 0.97, 0.3, D + 0.24), m.clone().multiply(M(0, T * 0.3, 0)), 0xe0a356, { gold: 1 });
      if (!line) continue;
      for (let k = 0; k < 37; k++) rng(); // what it took before: the rest of the stones are dealt from the same numbers
      const own = g.rng;
      g.rng = seeded(i);
      for (const [c, s] of [[out[n - 1 - i], 0], [home[i], 1]] as const)
        carved(g, c, m.clone().multiply(M(0, thick * -0.08, 0, 0, s * Math.PI, Math.PI)).multiply(M(0, 0, D / 2 + 0.05, 0, 0, 0, thick * 0.25, thick * 0.25, 1)), 0xffffff, 0.12, { jitter: 0.3 });
      g.rng = own;
    }
  }
  /** What was built down here: the arches along the way, the vault with its ring of stones, and what the jars and the shell stand on. */
  private masonry(more: THREE.BufferGeometry[]) {
    const rng = seeded(907),
      b = new GeoBatch(rng),
      g = new GeoBatch(rng);
    b.patina = true;
    for (const [i, s] of ARCHES.entries()) {
      const c = this.at(s);
      this.arch(b, g, this.frame(s), c.w * 0.99, c.h * 0.99, rng, WAY[i]);
    }
    const c = this.at(DOOR);
    this.arch(b, g, this.frame(DOOR), c.w, c.h, rng, '', '', 3.4, 5);
    this.vault.masonry(b);
    for (const [s, a, up, r] of [...PIERS.map(q => [...q, 3.1]), [SHELL.s, SHELL.a, SHELL.b - 1.4, 3.6]]) {
      const q = { ...this.at(s) },
        deep = this.half(q, a) + 3,
        tall = up + deep,
        at = this.place(s, a, 0, V()),
        put = (y: number) => M(at.x, q.y + y, at.z, 0, q.yaw);
      b.add(cyl(r * 0.8, r * 1.05, tall, 8), put(up - tall / 2 - 0.6), 0xbfa58c, { rough: 0.3 });
      b.add(cyl(r, r * 0.86, 0.9, 8), put(up - 0.45), CARVED.stone[1], { rough: 0.1 });
      b.add(cyl(r * 0.88, r * 0.84, 0.35, 8), put(up - 1.05), 0xe0a356, { gold: 1 });
      if (s !== SHELL.s) continue;
      // the shell's own stand is lit, since the shell itself is as dark as the rock
      g.add(new THREE.TorusGeometry(r * 0.96, 0.16, 4, 32), put(up + 0.05).multiply(M(0, 0, 0, Math.PI / 2)), 0xffffff);
      for (let k = 0; k < 8; k++) carved(g, SHELL_SAYS[k], put(up - 2.9).multiply(M(0, 0, 0, 0, ((k + 0.5) / 8) * TAU)).multiply(M(0, 0, r * 0.86, 0, 0, 0, 0.72, 0.72, 1)), 0xffffff, 0.3);
    }
    const stones = [b.build(), ...more];
    for (const g of stones) dressGeometry(isleOf(g, -1), { edge: 0.3, gold: g.userData.gold });
    const walls = staticBatch(this.world.scene, [...stones, isleOf(this.wall(), -1)], this.world.ruinMat, true),
      runes = staticBatch(this.world.scene, [g.build()], this.world.glyphMat, false);
    this.inside.push(walls, runes);
  }
  /** The vault's back wall: a slab of the mountain dressed smooth, with two rows of runes cut into it. Nothing on it shines. */
  private wall() {
    const n = ROW.length / 2,
      { size, z, y, step, row } = WALL,
      runes = [...ROW].map((rune, i) => ({ rune, x: ((i % n) - (n - 1) / 2) * step, y: (i < n ? 0.5 : -0.5) * row })),
      w = (n / 2) * step + 0.35,
      h = row + 0.35;
    return engraved(
      {
        face: [[-w - 0.9, -h - 0.2], [-w + 3.1, -h - 0.85], [w - 5.4, -h - 1.2], [w + 0.7, -h - 0.75], [w + 1.5, -h + 2.2], [w + 0.9, h + 0.3], [w - 2.6, h + 0.95], [1.8, h + 1.35], [-w + 4.7, h + 1.25], [-w - 0.8, h + 0.5], [-w - 1.6, 0.8]],
        lines: [-1, 1].map(k => [[-w, k * h], [w, k * h], 0.22] as const),
        // they run between the runes, so that none of them can be misread
        cracks: [
          [[-4.7, 9], [-4.45, h], [-4.45, -h], [-3.6, -9]],
          [[2.2, -9], [2.7, -h], [2.68, 0], [5.4, 0.04], [8.6, -0.04]],
          [[14, 0.9], [w - 0.9, h + 0.45], [w - 3.4, h + 0.75]],
        ],
        runes,
        size,
        colour: new THREE.Color(0xaeb0ba).multiplyScalar(1.75),
      },
      this.frame(START).multiply(M(0, y, z, 0, Math.PI)),
      seeded(26),
    );
  }
  /** The way out as the canyon sees it. The arch is always there; the canyon's own rock fills it unless someone is coming through. */
  private mouth() {
    const rng = seeded(33),
      b = new GeoBatch(rng),
      g = new GeoBatch(rng),
      c = this.at(this.long);
    b.patina = true;
    this.arch(b, g, M(MOUTH.x, c.y, MOUTH.z - 1), c.w * 1.02, c.h * 1.02, rng, '', '', 4.6, 7);
    this.arch(b, g, M(MOUTH.x, c.y, MOUTH.z - 5), c.w * 1.24, c.h * 1.24, rng, MOUTHS.out, MOUTHS.back, 3.4, 3);
    this.world.still.ruin.push(b.build());
    this.world.still.glyph.push(g.build());
    // the piece of cliff inside the arch was left out of the canyon's floor for this
    const fill = new GeoBatch(rng, SURFACE.cliff.scale);
    fill.pos = this.world.doorway.pos;
    fill.col = this.world.doorway.col;
    return staticBatch(this.world.scene, [isleOf(fill.build(), this.world.islands.length)], this.world.cliffMat, true);
  }
  /** The stone doors: courses of cut block out to the shape of the tunnel, gold down the edge where the halves meet. */
  private slabs(scene: THREE.Scene) {
    const rng = seeded(411),
      b = new GeoBatch(rng, SURFACE.stone.scale),
      rows = 9;
    b.patina = true;
    for (let i = 0; i < rows; i++) {
      const v = ((i + 0.5) / rows) * 2 - 1,
        wide = (1 - Math.min(1, Math.abs(v)) ** E) ** (1 / E) * 1.04 + 0.06,
        cut = 0.34 + rng() * 0.32;
      // one unit wide and high, two and a half metres deep: each door stretches it to its own place
      for (const [from, to] of [
        [0.012, cut * wide],
        [cut * wide, wide],
      ])
        b.add(box((to - from) * 0.985, (2 / rows) * 0.97, 2.4 + rng() * 0.3), M((from + to) / 2, v, 0), CARVED.stone[(rng() * 4) | 0], { rough: 0 });
    }
    b.add(box(0.05, 1.9, 2.9), M(0.03, 0, 0), 0xe0a356, { gold: 1 });
    for (const v of [-0.42, 0.42]) b.add(box(0.92, 0.035, 2.8), M(0.47, v, 0), 0xe0a356, { gold: 1 });
    const geo = b.build();
    dressGeometry(geo, { edge: 0.3, gold: geo.userData.gold });
    const batch = new PropBatch(scene, isleOf(geo, -1), this.world.ruinMat, GATES.length * 2, { tint: true });
    return GATES.map(q => ({ ...q, wide: this.at(q.s).w, open: 0, halves: [batch.add(), batch.add()] }));
  }
  private slide(i: number) {
    const g = this.gates[i],
      c = { ...this.at(g.s) },
      off = smooth(0, 1, g.open) * c.w * 1.15;
    for (const [k, h] of g.halves.entries()) {
      const e = k ? -1 : 1;
      this.place(g.s + 1.4, e * off, 0, h.position);
      h.rotation.y = c.yaw + (k ? Math.PI : 0);
      h.scale.set(c.w, c.h, 1);
      h.visible = g.open < 1;
    }
  }
  /** The crystals grown across the way: a heart to break, and spikes from every side that go with it. The great one is twice as thick. */
  private crystals(scene: THREE.Scene) {
    const batch = new PropBatch(scene, gem(1.9, 6, 12, 3), gemMaterial(), 80, { tint: true }),
      rng = seeded(19);
    for (const [i, seal] of this.seals.entries()) {
      if (seal.by === 'jar') continue; // that one is rock
      const great = seal.by === 'bomb' ? 1.75 : 1,
        heart = batch.add();
      heart.position.copy(seal.pos);
      this.shafts.push({ o: heart, seal, core: true, size: V(2.5, 2.9, 2.5).multiplyScalar(great) });
      const c = { ...this.at(seal.s) },
        q = SEALS[i],
        n = great > 1 ? 24 : 17;
      for (let k = 0; k < n; k++) {
        const th = ((k + rng() * 0.6) / n) * TAU,
          u = Math.cos(th),
          v = Math.sin(th),
          r = (Math.abs(u) ** E + Math.abs(v) ** E) ** (-1 / E),
          root = this.place(seal.s + (rng() - 0.5) * 4, c.w * r * u * 1.12, c.h * r * v * 1.12, V()),
          // each reaches from the wall most of the way to the heart
          tip = this.place(seal.s - 1 + rng() * 2, q.a + u * 3.4, q.b + v * 4, V()),
          far = root.distanceTo(tip) * (0.72 + rng() * 0.28),
          o = batch.add(),
          way = tip.sub(root).normalize();
        o.position.copy(root).addScaledVector(way, far * 0.42);
        o.quaternion.setFromUnitVectors(V(0, 1, 0), way);
        const fat = (1 + rng() * 0.9) * great;
        this.shafts.push({ o, seal, core: false, size: V(fat, far / 3.6, fat) });
      }
    }
  }

  /* ---- coming and going ---- */
  private show(on: boolean) {
    for (const o of this.inside) o.visible = on;
    this.airway.set(false);
    this.plug.visible = !on;
  }
  /** Everything of the world outside is left undrawn while the rock hides it. */
  private hide(on: boolean) {
    if (on === this.hid) return;
    this.hid = on;
    if (on) {
      this.away = this.world.outside.filter(o => o.visible);
      for (const o of this.away) o.visible = false;
    } else for (const o of this.away) o.visible = true;
  }
  /** Puts the ship to sleep in the vault. */
  begin(k: PlayerSkiff) {
    this.on = true;
    this.out = this.open = false;
    this.s = START;
    this.front = -1;
    this.far = this.lost = 0;
    this.t = this.nod = this.bumpT = this.dustT = this.effort = this.rest = 0;
    this.step = Step.fly;
    this.since = -1;
    this.spitT = SPIT.every;
    this.line = '';
    for (const g of this.gates) {
      g.open = 0;
      for (const h of g.halves) h.visible = true;
    }
    this.hopped = false;
    this.rumbleT = 2.4;
    const c = this.at(START);
    k.reset(c.x, c.z, c.yaw, c.y - 30);
    k.pos.y = k.mark.y = c.y + this.vault.height;
    for (const [i, q] of this.seals.entries()) {
      q.alive = true;
      q.hp = SEALS[i].hp;
      q.hit = q.age = 0;
    }
    for (const f of this.falls) {
      f.at = 0;
      f.v = 0;
      f.o.visible = false;
    }
    for (const r of this.rubble) r.o.visible = false;
    for (const [i, d] of this.heap.entries()) {
      d.o.visible = true;
      d.o.position.copy(d.at);
      d.o.scale.setScalar(d.size);
      d.o.rotation.set(i, i * 2, i * 3);
      d.v.set(0, 0, 0);
    }
    this.show(true);
    this.hide(true);
    this.bright = this.world.sun.intensity;
    this.daylight();
    this.vault.begin(k);
  }
  /** While the story before it is told somewhere else, none of this is there. */
  veil(on: boolean) {
    this.show(!on);
    this.abroad(false);
    if (!on) this.daylight();
  }
  /** Part of that story is told out in the world over it, by the light there. */
  abroad(on: boolean) {
    this.hide(!on);
    this.world.sun.shadow.autoUpdate = on;
    if (on) this.world.sun.intensity = this.bright;
  }
  /** No sun gets in, except at the mouth. */
  private daylight() {
    const k = smooth(this.long - 90, this.long + 4, this.s);
    this.world.sun.intensity = this.bright * k;
    this.world.sun.shadow.autoUpdate = k > 0;
  }
  /** Takes it all away again: the ship is well out, or the run is over. */
  end() {
    if (!this.on) return;
    this.on = false;
    this.world.sun.intensity = this.bright;
    this.world.sun.shadow.autoUpdate = true;
    for (const q of this.seals) q.alive = false;
    for (const list of [this.falls, this.rubble, this.heap]) for (const f of list) f.o.visible = false;
    for (const g of this.gates) for (const h of g.halves) h.visible = false;
    this.pose(0);
    this.vault.end();
    this.hide(false);
    this.show(false);
  }
  /** The next thing to face for someone who has lost their way: what has to be shot or collected here, or else the way on. */
  ahead(out: THREE.Vector3, game: GameManager) {
    const g = this.seals.find(q => q.alive && q.s > this.s && q.s < this.s + 70),
      { barrels, shells, charges } = game.bay;
    if (g?.by === 'jar') {
      const jar = barrels.find(b => b.deep && b.alive);
      if (jar) return out.copy(jar.p);
    }
    if (this.step === Step.shell && this.s > 740 && (shells.some(h => h.deep && h.hp > 0) || charges.some(c => c.deep && !c.away))) return out.copy(this.shell);
    if (!this.hopped && this.s > 200) return this.place(HOPS[this.s > HOPS[0] ? 1 : 0], 0, 0, out);
    return g ? out.copy(g.pos) : this.place(Math.min(this.s + 45, this.long), 0, 0, out);
  }
  /** What a shot fired along `dir` was probably meant for, if that is a jar or the shell: down here they draw fire a little, so
      that a first try with a thumb comes off. */
  meant(from: THREE.Vector3, dir: THREE.Vector3, wide: number, game: GameManager) {
    let best: THREE.Vector3 | null = null;
    for (const q of [...game.bay.barrels.filter(b => b.deep && b.alive), ...game.bay.shells.filter(h => h.deep && h.hp > 0)]) {
      const d = _p.subVectors(q.p, from).length(),
        a = Math.acos(clamp(_p.dot(dir) / d, -1, 1)) - 1.5 / d;
      if (d < CFG.lockRange && a < wide) [best, wide] = [q.p, a];
    }
    return best;
  }
  /** Whether the crosshair may settle on it: only where shooting at it is the thing to do. */
  fair(g: CaveSeal) {
    return g.by === 'gun' || g.by === 'wall' || (g.by === 'bomb' && this.step >= Step.bomb);
  }
  get rings(): EnergyRing[] {
    return this.world.rings.slice(-HOPS.length);
  }

  /** Once a frame while it is on. */
  update(dt: number, game: GameManager) {
    if (!this.on) return;
    const k = game.skiff,
      { fx, audio, rig } = game;
    this.vault.update(dt, game, this.s - START);
    for (let i = 0; i < this.gates.length; i++) this.slide(i);
    if (this.vault.asleep) return this.pose(0);
    this.t += dt;
    this.daylight();
    if (this.long - this.s < 330) this.hide(false);
    // the ground shakes
    this.rumbleT -= dt;
    if (this.rumbleT < 0) {
      this.rumbleT = rand(2.2, 3.6);
      rig.shake(this.open ? 0.3 : 0.42);
      if (this.open) audio.crumble();
      else audio.strain();
    }
    for (const d of this.heap)
      if (d.o.visible && !this.seals[1].alive) {
        d.v.y -= 30 * dt;
        d.o.position.addScaledVector(d.v, dt);
        d.o.rotation.x += d.v.z * dt * 0.1;
        d.o.scale.multiplyScalar(1 - 0.9 * dt);
        if (d.o.scale.x < 0.5) d.o.visible = false;
      }
    for (const [i, g] of this.gates.entries()) {
      if ((g.ring ? this.hopped : g.after === undefined ? this.open : this.step > g.after) && g.open < 1) {
        g.open = Math.min(1, g.open + dt / (g.slow ?? PART));
        // grit runs down the edges as they part
        const c = this.at(g.s);
        for (const e of [-1, 1]) if (Math.random() < dt * 40) {
          this.place(g.s, e * g.wide * g.open, rand(-0.6, 0.9) * c.h, _p);
          fx.puff(_p.x, _p.y, _p.z, rand(-3, 3), rand(-6, 0), rand(-3, 3), rand(0.5, 1), rand(1, 2.2), 0.42, 0.3, 0.25);
        }
        this.slide(i);
      }
    }
    this.crush(dt, game);
    this.drop(dt, game);
    this.spit(dt, game);
    for (const g of this.seals) {
      if (!g.alive) continue;
      g.hit = Math.max(0, g.hit - dt * 5);
      if (this.s > g.s - 90) g.age += dt;
      if (g.hp <= 0 || (this.s > g.s + 3 && !k.phased)) this.shatter(g, game);
    }
    this.pose(this.t);
    this.bumpT = Math.max(0, this.bumpT - dt);
    if (this.bumpT > 0 && Math.random() < dt * 60) {
      // stone against stone
      const c = this.at(this.s),
        a = this.side(k.pos.x, k.pos.z, c),
        r = Math.hypot(a, k.pos.y - c.y) || 1,
        x = k.pos.x + (Math.cos(c.yaw) * a * 1.7) / r,
        z = k.pos.z - (Math.sin(c.yaw) * a * 1.7) / r,
        y = k.pos.y + ((k.pos.y - c.y) * 1.7) / r;
      for (let i = 0; i < 3; i++) fx.spark(x, y, z, k.vel.x * 0.5 + rand(-7, 7), rand(-5, 8), k.vel.z * 0.5 + rand(-7, 7), rand(0.15, 0.4), rand(0.06, 0.13), 3.6, 2, 0.7);
    }
    // grit sifts down everywhere ahead
    this.dustT += dt * 26;
    while (this.dustT > 1) {
      this.dustT--;
      const s = this.s + rand(10, 80),
        c = this.at(s),
        a = rand(-0.8, 0.8) * c.w,
        y = this.half(c, a);
      this.place(s, a, y, _p);
      if (Math.random() < 0.3) fx.puff(_p.x, _p.y, _p.z, 0, rand(-9, -4), 0, rand(0.7, 1.3), rand(0.7, 1.6), 0.36, 0.25, 0.22);
      else fx.shard(_p.x, _p.y, _p.z, rand(-2, 2), rand(-12, -3), rand(-2, 2), rand(0.8, 1.5), rand(0.12, 0.42), 0.2, 0.14, 0.15);
    }
    // the vent holds until a ship is near enough to see it go
    const v = this.airway.list[0];
    if (!v.blow && v.fuse === Infinity && this.s > VENT.s - 92) {
      v.fuse = 0;
      this.airway.update(0, false, k.pos);
      game.ventBlown(v);
    }
    this.airway.update(dt, false, k.pos);
    // light leaks up out of the shell
    const nest = this.shell;
    if (Math.abs(this.s - SHELL.s) < 110 && Math.random() < dt * 40) {
      const a = rand(TAU);
      fx.spark(nest.x + Math.cos(a) * 3, nest.y + rand(0, 2), nest.z + Math.sin(a) * 3, -Math.cos(a), rand(3, 9), -Math.sin(a), rand(0.7, 1.4), rand(0.12, 0.26), 0.5, 1.4, 3.6, 0, 0.4);
    }
    // a player who is flying, yet gets no further on for a good while: the view is brought round to what is next, once in a while
    const { inp, helm } = game;
    // with the Plane controls the lever stays up with nobody there, so only the stick counts: turning the view would fly the ship on by itself
    if ((helm.plane ? helm.stick.length() : Math.abs(inp.throttle) + Math.abs(inp.steer) + Math.abs(inp.lift)) > 0.2) this.lost += dt;
    if (this.s > this.far + 4) {
      this.far = this.s;
      this.lost = 0;
    } else if (this.lost > 14 && this.open && !this.out) {
      this.lost = 0;
      game.faceNext();
    }
    this.teach(dt, game);
  }
  /** One lesson after the other: its line goes up where it is needed, and comes down when it is done. */
  private teach(dt: number, game: GameManager) {
    const { hud, rig, inp } = game;
    // only what the player turns: the bends take the view round as well, and that teaches nobody to look about
    const turned = rig.turned - this.turned;
    this.turned = rig.turned;
    if (Math.abs(inp.throttle) + Math.abs(inp.steer) + Math.abs(inp.lift) > 0.25) this.vault.burst(game);
    if (!this.open && this.vault.since > STIR) this.unbar(game);
    // whatever line is up: a ring speeds the ship at the door past it
    if (!this.hopped && this.rings.some((r, i) => i < 2 && r.cool > 0)) {
      this.hopped = true;
      this.grind(game);
    }
    if (this.t < 0.4 || this.step === Step.run) return; // not in the same breath
    const l = LESSONS[this.step];
    if (this.since < 0) {
      this.rest -= dt;
      if (this.s >= l.s && this.rest <= 0) {
        this.since = this.effort = 0;
        this.word(game);
      }
    } else this.since += dt;
    hud.hold(this.line);
    if (this.since >= 0) {
      if (this.step === Step.fly && Math.abs(inp.throttle) + Math.abs(inp.steer) > 0.3 && this.vault.loose) this.effort += dt;
      if (this.step === Step.look) this.effort += turned;
    }
    if (this.did(game)) this.next(game);
  }
  /** Puts the line that is up in the words for the controls in hand. */
  word(game: GameManager) {
    if (this.since < 0 || this.step === Step.run) return;
    const { say, plane } = LESSONS[this.step];
    this.line = ((game.helm.plane && plane) || say)[game.pad.on ? 1 : game.touch.on ? 0 : 2].replace('BOMB', game.skiff.st.bombName.toUpperCase());
  }
  private did(game: GameManager) {
    // whatever was done before its line came up counts, but a line that is up stays long enough to be read
    const read = this.since > 2;
    switch (this.step) {
      case Step.fly:
        return read && this.effort > 0.9;
      case Step.look:
        return read && this.effort > 0.9;
      case Step.ring:
        return this.since > 5 && this.hopped; // a long line, and somebody slow to look about has the rings behind them by now
      case Step.gun:
        // it breaks in a second, and the line has two things to say: the rest of it can be tried on the way to the next
        return this.since > 5 && !this.seals[0].alive;
      case Step.jar:
        // the jars break what they stand by. If every one is gone and it still stands, there would be nothing left to do it with
        if (this.seals[1].alive && !game.bay.barrels.some(b => b.deep && b.alive)) this.shatter(this.seals[1], game);
        return !this.seals[1].alive;
      case Step.shell:
        return game.bay.charges.some(c => c.deep && c.away > 0);
      case Step.bomb:
        return !this.seals[2].alive;
      case Step.vent:
        return this.s > VENT.s + 22;
      case Step.send:
        return !this.seals[3].alive;
      case Step.boost:
        return game.skiff.boosting; // the door has to be gone before the ship is there, so the press itself opens it
      default:
        return false;
    }
  }
  private next(game: GameManager) {
    const { audio } = game;
    audio.chime(this.step % 5);
    if (this.step === Step.boost) this.grind(game);
    this.step++;
    this.since = -1;
    this.rest = 1.1;
    this.lost = Math.max(this.lost, 9); // if it is not found soon, the view is brought round to it
    this.line = '';
    game.hud.hold('');
    if (this.step === Step.run) game.hud.toast('The tunnel is falling in. *Get out*');
  }
  /** A stone door starting to part. */
  private grind({ audio, rig }: GameManager) {
    audio.crumble();
    rig.shake(0.35);
  }
  /** The vault's own door grinds open, wide before the ship is there. */
  private unbar(game: GameManager) {
    this.open = true;
    game.audio.crumble();
    game.rig.shake(0.7);
    this.rumbleT = 2;
  }
  /** Still learning: the ship is held to a gentle pace, and boost and bombs wait for their own lesson. */
  get calm() {
    return this.on && !this.out && this.step < Step.run;
  }
  may(what: 'boost' | 'bomb') {
    return !this.calm || this.step >= Step[what];
  }
  /** Whether its button is lit. The one for boost does the Space move too, which comes a lesson earlier. */
  lit(what: 'boost' | 'bomb') {
    return this.may(what) || (what === 'boost' && this.step === Step.send);
  }
  /** The crystal that only its own shot breaks. It goes on shooting for as long as that takes, once its line has been up long enough to be read. */
  private spit(dt: number, game: GameManager) {
    const g = this.seals[3],
      k = game.skiff;
    if (this.step !== Step.send || this.since < 0 || !g.alive) return;
    const was = this.spitT;
    this.spitT -= dt;
    if (this.spitT > SPIT.glow) return;
    if (was > SPIT.glow) game.audio.charge(0.2, 0);
    g.hit = Math.max(g.hit, 1 - this.spitT / SPIT.glow);
    if (this.spitT > 0) return;
    this.spitT = SPIT.every;
    const o = game.drones.launch(g.pos, k.mark, g, SPIT.dmg);
    o.v.setLength(SPIT.pace);
    game.audio.plasma(0.7, 0);
    game.fx.flash(o.p.x, o.p.y, o.p.z, 8, 0.16, 2.6, 1, 0.3);
    game.fx.shock(o.p.x, o.p.y, o.p.z, 8, 0.25, 2.4, 0.8, 0.25, false);
  }
  /** The roof coming down behind. While there is something to learn it only shuts the way back, a good way behind the ship. After
      the last lesson it comes after it: it keeps to a distance it can be heard from, gains on a ship that dawdles, and shoves it on. */
  private crush(dt: number, game: GameManager) {
    const k = game.skiff,
      { fx, rig } = game,
      hunt = this.step === Step.run,
      shut = [DOOR, GATES[0].s, ...SEALS.map(q => q.s)].filter(s => this.s > s + 46).pop();
    if (shut === undefined) return;
    if (this.front < 0) this.front = shut - 40;
    const gap = this.s - this.front,
      go = Math.max(0, -k.vel.x * Math.sin(this.at(this.s).yaw) - k.vel.z * Math.cos(this.at(this.s).yaw));
    let want = 0;
    if (hunt) {
      if (gap > 90) this.front = this.s - 90;
      want = gap > 62 ? go + (gap - 62) * 1.2 : lerp(17, Math.max(17, go), smooth(24, 62, gap));
    } else if (this.front < shut - 6) {
      if (this.front < shut - 40) this.front = shut - 40;
      want = 50;
    }
    this.front = Math.min(this.front + want * dt, this.long + (this.out ? 0 : -20));
    if (hunt && gap < 13 && !this.out) {
      const yaw = this.at(this.s).yaw;
      k.boost = k.st.cell;
      if (Math.abs(wrapAngle(yaw - k.yaw)) < 1.2) k.kick(0.6);
      else {
        // turned round and flying into it: it throws the ship back, and the view comes round to the way out
        k.vel.set(-Math.sin(yaw) * 40, 4, -Math.cos(yaw) * 40);
        game.faceNext();
      }
      rig.shake(0.6);
      this.front -= 10;
      if (k.hull > k.st.hull * 0.4) k.damage(k.st.hull * 0.06, 0, 0);
    }
    const c = { ...this.at(this.front) };
    for (const r of this.rubble) {
      r.o.visible = true;
      this.place(Math.max(0, this.front - r.back), r.a * c.w, r.b * c.h, r.o.position);
      r.o.rotation.x += dt * want * 0.02;
    }
    if (want && Math.random() < dt * 60) {
      this.place(this.front + rand(0, 9), rand(-0.9, 0.9) * c.w, rand(-0.6, 0.9) * c.h, _p);
      fx.puff(_p.x, _p.y, _p.z, rand(-6, 6), rand(-8, 3), rand(-6, 6), rand(0.7, 1.5), rand(3, 6), 0.42, 0.28, 0.24);
      fx.shard(_p.x, _p.y, _p.z, rand(-9, 9), rand(-12, 2), rand(-9, 9), rand(0.7, 1.4), rand(0.5, 1.6), 0.24, 0.17, 0.18);
    }
  }
  /** Rocks let go ahead, always to one side of the way, and go into the lava. */
  private drop(dt: number, game: GameManager) {
    const k = game.skiff,
      { fx, audio, rig } = game;
    for (const f of this.falls) {
      if (f.at === 2) {
        if (f.o.visible && f.s < this.s - 40) f.o.visible = false;
        continue;
      }
      const c = { ...this.at(f.s) },
        half = this.half(c, f.a);
      if (!f.at) {
        if (!this.open || f.s - this.s > f.near || f.s < this.s) continue;
        f.at = 1;
        f.y = c.y + half + f.size * 0.6;
        f.v = 0;
        f.o.visible = true;
        f.o.scale.setScalar(f.size);
        this.place(f.s, f.a, half, _p);
        for (let i = 0; i < 8; i++) fx.puff(_p.x + rand(-2, 2), _p.y, _p.z + rand(-2, 2), rand(-4, 4), rand(-9, -2), rand(-4, 4), rand(0.6, 1.2), rand(1.4, 3), 0.42, 0.3, 0.25);
      }
      f.v += 34 * dt;
      f.y -= f.v * dt;
      this.place(f.s, f.a, f.y - c.y, f.o.position);
      f.o.rotation.x += f.spin.x * dt;
      f.o.rotation.z += f.spin.z * dt;
      const low = Math.max(c.y - half, CFG.lavaY);
      // one that catches the ship knocks it aside and costs it a little, never the last of its hull
      if (f.o.position.distanceTo(k.pos) < f.size + 1.6 && !k.phased) {
        _p.subVectors(k.pos, f.o.position).normalize();
        k.vel.addScaledVector(_p, 14);
        if (k.hull > k.st.hull * 0.45 && k.damage(k.st.hull * 0.08, _p.x, _p.z)) rig.shake(0.4);
      }
      if (f.y > low + f.size * 0.2) continue;
      f.at = 2;
      const p = f.o.position,
        wet = low <= CFG.lavaY;
      if (wet) f.o.visible = false;
      rig.shake(clamp(0.5 - p.distanceTo(k.pos) / 160, 0, 0.4));
      if (audio.ctx) audio.tone('sine', 90, 34, 0.5, 0.35);
      for (let i = 0; i < (wet ? 46 : 14); i++) {
        const a = rand(TAU),
          v = rand(2, 13);
        if (wet) fx.spark(p.x + Math.cos(a) * 2, low + 0.4, p.z + Math.sin(a) * 2, Math.cos(a) * v, rand(10, 30), Math.sin(a) * v, rand(0.7, 1.5), rand(0.16, 0.42), 3.6, rand(0.8, 1.9), 0.2, 30, 0.5);
        else fx.shard(p.x, low + 0.5, p.z, Math.cos(a) * v, rand(3, 14), Math.sin(a) * v, rand(0.6, 1.2), rand(0.3, 0.9), 0.3, 0.2, 0.2);
      }
      fx.shock(p.x, low + 0.6, p.z, 13, 0.5, wet ? 2.6 : 0.6, wet ? 0.9 : 0.4, wet ? 0.2 : 0.3);
    }
  }
  /** Shots and blasts end here. Only a blast counts against rock and the great crystal, and nothing against the one that shoots; the rest just rings on them. */
  hurt(g: CaveSeal, dmg: number, game: GameManager, blast: boolean) {
    if (!g.alive) return;
    g.hit = 1;
    game.audio.tick();
    if (g.by === 'back' || (g.by !== 'gun' && !blast)) return;
    g.hp -= dmg;
    if (g.hp <= 0) this.shatter(g, game);
  }
  /** Its own shot has come back to it. */
  returned(g: CaveSeal, game: GameManager) {
    if (g.by === 'back') this.shatter(g, game);
  }
  /** Throws the rocks of a pile down the tunnel, away from the ship. */
  private burst({ fx }: GameManager) {
    const { yaw } = this.at(SEALS[1].s);
    for (const d of this.heap) {
      d.v.set(rand(-7, 7), rand(-2, 9), 0).addScaledVector(_p.set(-Math.sin(yaw), 0, -Math.cos(yaw)), rand(16, 38));
      for (let i = 0; i < 2; i++) fx.puff(d.at.x + rand(-3, 3), d.at.y + rand(-3, 3), d.at.z + rand(-3, 3), rand(-9, 9), rand(-2, 6), rand(-9, 9), rand(0.8, 1.6), rand(2, 4), 0.5, 0.34, 0.28);
    }
  }
  private shatter(g: CaveSeal, game: GameManager) {
    if (!g.alive) return;
    g.alive = false;
    const { fx, audio, rig } = game,
      p = g.pos,
      rock = g.by === 'jar';
    if (rock) this.burst(game);
    for (const q of this.shafts)
      if (q.seal === g) {
        const at = q.o.position;
        for (let i = 0; i < (q.core ? 20 : 4); i++)
          fx.shard(at.x + rand(-1.5, 1.5), at.y + rand(-2, 2), at.z + rand(-1.5, 1.5), rand(-16, 16) - Math.sin(g.yaw) * 20, rand(-8, 14), rand(-16, 16) - Math.cos(g.yaw) * 20, rand(0.9, 1.8), rand(0.4, 1.3), i % 2 ? 0.9 : 0.12, 0.12, i % 2 ? 0.4 : 0.18);
      }
    if (rock) fx.shock(p.x, p.y, p.z, 26, 0.5, 2.6, 1.1, 0.4, false);
    else {
      fx.shock(p.x, p.y, p.z, 30, 0.5, 2, 0.6, 1.3, false);
      fx.flash(p.x, p.y, p.z, 16, 0.22, 2, 0.8, 1.3);
      fx.light(p.x, p.y, p.z, 0xff5a9c, 700, 0.6);
      audio.crack(p.x, p.z);
    }
    audio.crumble();
    rig.shake(0.6);
    rig.punch(4);
    if (game.lock === g) game.lock = null;
  }
  private pose(t: number) {
    for (const q of this.shafts) {
      const g = q.seal;
      q.o.visible = this.on && g.alive && Math.abs(g.s - this.s) < 260;
      if (!q.o.visible) continue;
      const beat = q.core ? 1 + 0.05 * Math.sin(t * 5) + g.hit * 0.16 : 1;
      q.o.scale.copy(q.size).multiplyScalar(beat);
      if (q.core) {
        q.o.rotation.y = t * 0.5;
        // the one that shoots heats to the colour of its shot, as the sentinels do
        if (g.by === 'back') q.o.tint.setRGB(2.4 + g.hit * 3, 0.5 + g.hit * 1.9, 1.35 - g.hit * 0.9);
        else q.o.tint.setRGB(2.4 + g.hit * 3, 0.5 + g.hit * 1.4, 1.35 + g.hit * 2);
      } else q.o.tint.setRGB(0.85 + g.hit * 0.7, 0.16 + g.hit * 0.2, 0.5 + g.hit * 0.4);
    }
  }
}
