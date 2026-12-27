/* SKYHENGE WARRIORS / keeper.ts
   The Gatekeeper: a carved stone sky serpent, older than the islands, shackled in corrupted crystal and made to hold the
   clouds shut. It has no path of its own. It comes up out of the lava somewhere near you, rears, turns its head to you and
   attacks from its mouth, then goes under and comes up somewhere else. What it does each time is drawn at random, so no two
   fights run alike. Break its four shackles, then the crystal on its brow, and it goes free: it tears the clouds open,
   circles the islands, and comes back for the last fight. */
import * as THREE from 'three';
import { CFG, TAU, clamp, damp, lerp, rand, seeded, smooth } from './config';
import { KEEPER, LAKES } from './layout';
import { TIME } from './textures';
import { GAP, HEAD, HELD, SEGS, SerpentLook, girth } from './serpent';
import type { Bearing } from './serpent';
import { Drops, Jet, Seals } from './serpentfire';
import { PropBatch } from './world';
import type { Prop, VFXPool, WorldBuilder } from './world';
import type { AudioEngine } from './audio';
import type { PlayerSkiff, SentinelSquad } from './entities';
import type { GameManager } from './main';
import type { BossPart, Collider } from './types';

const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _c = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  _up = new THREE.Vector3(),
  _e = new THREE.Vector3(),
  _f = new THREE.Vector3(),
  _g = new THREE.Vector3(),
  _h = new THREE.Vector3(),
  _k = new THREE.Vector3(),
  _t = new THREE.Triangle(),
  _q = new THREE.Quaternion(),
  UP = new THREE.Vector3(0, 1, 0);
const STEP = 1.5,
  TRAIL = Math.ceil((SEGS * GAP + 24) / STEP) + 3;
/** A tongue of fire: blunt where it flies toward (+y), with a tail that curls. */
const lick = () => {
  const g = new THREE.LatheGeometry([[0, 1], [0.6, 0.7], [0.78, 0.15], [0.42, -0.65], [0, -1.8]].map(([x, y]) => new THREE.Vector2(x, y)), 6).toNonIndexed(),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setX(i, p.getX(i) + p.getY(i) ** 2 * 0.28);
  g.computeVertexNormals();
  return g;
};
/** How long it takes to shake the last collar off before it goes, and its way out: under the clouds to the vent it sets off
    first, and up through them there. */
const AWAKE = 1.7,
  WAY_OUT = [92, -100] as const;
/** On foot: how far its head and its back keep off the rock, how much higher it stands on level ground than on a wall,
    how much level ground it wants in front of a pillar, how wide a curve it takes from one to the other, how long it stays
    at the top, how far from the pillar it lands, and how long it brakes for before that and crouches before it springs off. */
const STALK = 9.5,
  BACK = 8,
  STAND = 2.4,
  RUN = 74,
  CURVE = 28,
  CLING = 3,
  TOUCH = 48,
  BRAKE = 0.8,
  SPRING = 1;
/** Which marks of its path its front and its back feet are under, and which vertebra its hips are. */
const FORE = 19,
  HIND = 37,
  HIPS = 12;
/** Dust and broken rock off the canyon's pillars and floor: lighter than the rock itself, or it can't be seen against it. */
const DUST = [0.86, 0.66, 0.44] as const,
  CHIP = [0.62, 0.26, 0.2] as const;

type Mode = 'under' | 'rise' | 'rear' | 'lunge' | 'cross' | 'crawl' | 'dive' | 'exit' | 'roam';
/** What it can do once it is up. 'hunt' and 'storm' are the specials. */
export type SerpentMove = 'spit' | 'breath' | 'lob' | 'lunge' | 'hunt' | 'storm';
/** For each move: how far off it likes to come up, how high it rears, and how far the attack reaches. */
const MOVES: Record<SerpentMove, { want: number; high: number; reach: number }> = {
  spit: { want: 66, high: 24, reach: 150 },
  breath: { want: 50, high: 20, reach: 92 },
  lob: { want: 86, high: 29, reach: 420 },
  lunge: { want: 80, high: 22, reach: 135 },
  hunt: { want: 0, high: 38, reach: 999 },
  storm: { want: 100, high: 36, reach: 999 },
};
/** Ways round something in its path, tried in this order: a turn about the upright, and a lift. */
const DODGE: readonly (readonly [yaw: number, up: number])[] = [
  [0.5, 0],
  [-0.5, 0],
  [0, 0.6],
  [1, 0],
  [-1, 0],
  [0, 1.4],
  [1.6, 0],
  [-1.6, 0],
];
/** Lobbed lava: how many gobs can be in the air, how hard they fall, how wide each lands and how long it burns there. */
const GOBS = 12,
  FALL = 30,
  SPLASH = 9,
  BURN = 4.2;
/** How many loose flames can tear off the breath, how many lumps of lava can be in the air, and how far its light reaches
    in the last fight, which it joins from well outside it. */
const FLAMES = 36,
  LUMPS = 46,
  FAR = 260;
interface Flame {
  readonly v: THREE.Vector3;
  readonly p: Prop;
  /** Seconds left, how long it burns, how big it gets, and how it tumbles. */
  t: number;
  life: number;
  size: number;
  spin: number;
}
interface Gob {
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  /** Where it will land, for the ring that warns of it. */
  readonly to: THREE.Vector3;
  /** Seconds in the air; below zero it is not in use. And how long the whole fall takes. */
  t: number;
  air: number;
  /** Seconds its puddle has left to burn. */
  burn: number;
  readonly beads: Prop[];
  /** Its mark on the ground. */
  readonly seal: Prop;
}

/** A faceted lump, each face a shade of its own, so fire and lava keep their shape when they are one flat glow. */
const ember = (g: THREE.BufferGeometry, seed: number) => {
  const q = g.index ? g.toNonIndexed() : g,
    rng = seeded(seed),
    c = new Float32Array(q.attributes.position.count * 3);
  for (let i = 0; i < c.length; i += 9) c.fill(0.35 + rng() * 0.65, i, i + 9);
  return q.setAttribute('color', new THREE.BufferAttribute(c, 3));
};
/** Turns one unit vector toward another, no faster than `max` radians a second. It gathers into the turn and eases out of it,
    as something heavy does; `spin` is how it is turning now. */
const swing = (v: THREE.Vector3, want: THREE.Vector3, max: number, spin: THREE.Vector3, dt: number) => {
  const ang = v.angleTo(want);
  _b.crossVectors(v, want);
  if (_b.lengthSq() < 1e-6 && ang > 1) _b.set(1, 0, 0).cross(v);
  if (_b.lengthSq() < 1e-12) _b.set(0, 0, 0);
  else _b.setLength(Math.min(max, ang * Math.max(3.5, max * 1.6)));
  spin.lerp(_b, 1 - Math.exp(-(5 + max * 1.5) * dt));
  const w = spin.length();
  if (w > 1e-5) v.applyAxisAngle(_b.copy(spin).multiplyScalar(1 / w), w * dt).normalize();
};

export class Gatekeeper {
  readonly plates: BossPart[];
  readonly heart: BossPart;
  readonly targets: BossPart[];
  /** Head position; the body follows exactly where it has been. */
  readonly pos = new THREE.Vector3();
  /** The way the head is travelling. */
  readonly dir = new THREE.Vector3(0, 0, 1);
  /** The way the head is looking: along its flight, or at you when it rears. */
  readonly face = new THREE.Vector3(0, 0, 1);
  /** Where its attacks come from. */
  readonly mouth = new THREE.Vector3();
  private readonly world: WorldBuilder;
  private readonly fx: VFXPool;
  private readonly audio: AudioEngine;
  private readonly squad: SentinelSquad;
  /** Everything about how it looks, in serpent.ts. */
  readonly body: SerpentLook;
  private readonly head: Prop;
  private readonly throat: Prop;
  private readonly segs: Prop[];
  /** How far it leans into a turn. */
  private bank = 0;
  private readonly wasDir = new THREE.Vector3(0, 0, 1);
  private readonly bearing: Bearing = { mode: 'under', gape: 0, heat: 0, pull: 0, storm: false, stunned: false, winded: false, free: false, rage: 0, hurt: 0, grip: 0, top: false, flare: 0, reach: false };
  /** Lava deep and open enough to come up through, and the lake each stretch belongs to. */
  private readonly pools: { p: THREE.Vector3; lake: number }[] = [];
  /** Pillars and rock stacks under the clouds, to fly round. */
  private readonly rocks: Collider[];
  /** The ones it can climb, and the sides of each that have open ground in front to come up to it over. */
  private readonly climbs: { c: Collider; sides: THREE.Vector3[] }[] = [];
  private readonly gobs: Gob[];
  private readonly flames: Flame[];
  private readonly jet: Jet;
  private readonly seals: Seals;
  private readonly drops: Drops;
  private flameHead = 0;
  private readonly trail = new Float32Array(TRAIL * 3);
  private readonly goal = new THREE.Vector3();
  /** The lava it is making for, or boiling under. */
  readonly spot = new THREE.Vector3();
  private readonly perch = new THREE.Vector3();
  private readonly aim = new THREE.Vector3();
  private first = 0;
  private readonly slack = new Float32Array(TRAIL * 3);
  /** Which way is out of the rock where the head is, and where each mark was made: its back faces that way. Straight up in the air. */
  private readonly out = new THREE.Vector3(0, 1, 0);
  private readonly outs = new Float32Array(TRAIL * 3);
  /** How far each part is pushed off rock it would have passed through. */
  private readonly shove = Array.from({ length: SEGS + 1 }, () => new THREE.Vector3());
  /** On foot: the pillar it means to climb, which side of it it goes up, how far it has got, how long it has been at that, how
      firmly it has hold of the rock, 0 to 1, and whether it has climbed yet in this fight. */
  private tower: Collider | null = null;
  private readonly flank = new THREE.Vector3();
  private climb: 'land' | 'drop' | 'walk' | 'up' | 'top' | 'spring' = 'land';
  private climbT = 0;
  private grip = 0;
  private climbed = false;
  /** Coming down: how fast its body is falling, how many pairs of feet have hit the ground, and how long ago the first did. */
  private fell = 0;
  private rested = 9;
  private struck = 0;
  private closing = false;
  /** How low it crouches, how fast that is changing, and what it wants: 1 is right down, below 0 stretched out. */
  private squat = 0;
  private squatV = 0;
  private squatTo = 0;
  /** Its wings: 1 thrown open and high, to brake or before a push, and -1 swept down hard by the push. */
  private flare = 0;
  private flareT = 0;
  /** How far it leaned at each mark of the path, so that the lean runs back along the body as each part gets there. */
  private readonly leans = new Float32Array(TRAIL);
  /** How fast, and about which axis, its course and its gaze are turning now. */
  private readonly swerve = new THREE.Vector3();
  private readonly glance = new THREE.Vector3();
  /** How far it has swum, for the wave that runs down its body, and how strong that wave is now. */
  private swum = 0;
  private flow = 0;
  /** The line the body wants to lie on, and how far each part has been thrown off it by its own weight. */
  private readonly line = Array.from({ length: SEGS + 2 }, () => new THREE.Vector3());
  private readonly backs = Array.from({ length: SEGS + 1 }, () => new THREE.Vector3());
  private readonly was = Array.from({ length: SEGS + 1 }, () => new THREE.Vector3());
  private readonly went = Array.from({ length: SEGS + 1 }, () => new THREE.Vector3());
  private readonly off = Array.from({ length: SEGS + 1 }, () => new THREE.Vector3());
  private readonly offV = Array.from({ length: SEGS + 1 }, () => new THREE.Vector3());
  private settled = false;
  phase: 'off' | 'rise' | 'fight' | 'leaving' | 'free' = 'off';
  mode: Mode = 'under';
  t = 0;
  stun = 0;
  private modeT = 0;
  private speed = 0;
  /** What it means to do before it next goes under, in order. */
  private plan: SerpentMove[] = [];
  /** Moves still to come before the same ones can be drawn again. */
  private bag: SerpentMove[] = [];
  /** What it is doing now, and for how long. */
  move: SerpentMove | null = null;
  private moveT = 0;
  private last: SerpentMove | null = null;
  private shots = 0;
  private gap = 0;
  /** Breaches still to come in a hunt. */
  private hunts = 0;
  /** A special it will open its next appearance with. */
  private owed: SerpentMove | null = null;
  /** The lake it has fled to, and how many more times it will come up there before it comes looking for you. */
  private lair = -1;
  private hold = 0;
  private flee = false;
  private reeled = false;
  private bit = false;
  private crossShot = 0;
  /** The points it flies through on its way round the arena, and which one is next. */
  private readonly tour = Array.from({ length: 5 }, () => new THREE.Vector3());
  private tourN = 0;
  private stop = 0;
  /** Seconds of rest left after its attacks: head low, out of breath, and easier to hurt. */
  winded = 0;
  private puffT = 0;
  /** How far the jaw hangs open, how hot the throat glows, how far the head is drawn back, and how much it sways: 0 to 1. */
  private gape = 0;
  private heat = 0;
  private pull = 0;
  private reared = 0;
  private want = { gape: 0, heat: 0, pull: 0 };
  private lookRate = 6;
  /** It was reared up when it was freed, so it stands there a moment before it goes. */
  private stood = false;
  /** Nothing holds its body in the bends it lies in. */
  private loose = false;
  private leg = 0;
  private wet = false;
  private strikeT = 0;
  /** Seconds into helping you with a stream of light, or below zero. */
  private helpT = -1;
  /** Where the Warden is. */
  private readonly ally = new THREE.Vector3();
  /** It has gone through the clouds and torn them open. */
  private parted = false;

  constructor(scene: THREE.Scene, world: WorldBuilder, fx: VFXPool, audio: AudioEngine, squad: SentinelSquad) {
    this.world = world;
    this.fx = fx;
    this.audio = audio;
    this.squad = squad;
    this.body = new SerpentLook(scene, fx);
    this.head = this.body.head;
    this.body.rock = (p, n) => this.rock(p, n);
    this.segs = this.body.segs;
    const fires = new PropBatch(scene, ember(new THREE.OctahedronGeometry(1, 1), 7), new THREE.MeshBasicMaterial({ vertexColors: true }), 2 + GOBS * 3 + LUMPS, { tint: true });
    this.throat = fires.add(this.head);
    this.throat.position.set(0, -1.75, 3.4);
    this.jet = new Jet(scene);
    this.seals = new Seals(scene, GOBS);
    this.gobs = Array.from({ length: GOBS }, (_, i) => ({
      p: new THREE.Vector3(),
      v: new THREE.Vector3(),
      to: new THREE.Vector3(),
      t: -1,
      air: 1,
      burn: 0,
      beads: [0, 1, 2].map(() => fires.add()),
      seal: this.seals.all[i],
    }));
    this.drops = new Drops(fires, LUMPS);
    const licks = new PropBatch(
      scene,
      ember(lick(), 11),
      new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false }),
      FLAMES,
      { tint: true, order: 3 },
    );
    this.flames = Array.from({ length: FLAMES }, () => {
      const f = licks.add();
      f.visible = false;
      return { v: new THREE.Vector3(), p: f, t: 0, life: 1, size: 1, spin: 0 };
    });
    // lava it can come up through: deep, well clear of the shore and of anything standing in it, with nothing low overhead
    this.rocks = world.colliders.filter(c => c.low < CFG.seaY - 20);
    // it climbs only the broad, tall ones, with nothing over them, and from sides where the ground in front is dry, open and
    // even: anywhere else its feet would find nothing to hold
    for (const c of this.rocks) {
      if (c.r < 10.5 || !c.faces || c.top < CFG.lavaY + 48 || c.top > this.world.lid - 10 || world.roof(c.x, c.z, c.top) < c.top + 40) continue;
      const sides: THREE.Vector3[] = [];
      for (let a = 0; a < TAU - 0.1; a += TAU / 16) {
        const x = Math.cos(a),
          z = Math.sin(a);
        let was = world.floor(c.x + x * (c.r + 3), c.z + z * (c.r + 3)),
          // enough of a wall to climb
          ok = c.top - was > 38;
        for (let q = c.r + 3; ok && q < c.r + RUN + 34; q += 5) {
          const X = c.x + x * q,
            Z = c.z + z * q,
            h = world.floor(X, Z),
            on = q < c.r + RUN;
          ok =
            (!on || (h > CFG.lavaY + 1 && Math.abs(h - was) < 7)) &&
            world.roof(X, Z, h + 3) > h + (on ? 24 : 34) &&
            Math.hypot(X, Z - CFG.middle) < CFG.bounds - 12 &&
            !this.rocks.some(o => o !== c && o.top > h + 3 && Math.hypot(o.x - X, o.z - Z) < o.r + 9);
          was = h;
        }
        if (ok) sides.push(new THREE.Vector3(x, 0, z));
      }
      if (sides.length) this.climbs.push({ c, sides });
    }
    const sunk = (x: number, z: number) => world.lavaDepth(x, z) > 3;
    for (let x = -330; x <= 330; x += 12)
      for (let z = CFG.middle - 330; z <= CFG.middle + 330; z += 12) {
        if (Math.hypot(x, z - CFG.middle) > CFG.bounds - 34 || world.lavaDepth(x, z) < 6) continue;
        if (!sunk(x + 9, z) || !sunk(x - 9, z) || !sunk(x, z + 9) || !sunk(x, z - 9) || world.roof(x, z, -115) < -62) continue;
        if (this.rocks.some(c => Math.hypot(c.x - x, c.z - z) < c.r + 12)) continue;
        if (world.rings.some(r => r.y < CFG.seaY && Math.hypot(r.x - x, r.z - z) < r.R + 9)) continue;
        let lake = 0;
        LAKES.forEach(([lx, lz], i) => {
          if (Math.hypot(lx - x, lz - z) < Math.hypot(LAKES[lake][0] - x, LAKES[lake][1] - z)) lake = i;
        });
        this.pools.push({ p: new THREE.Vector3(x, CFG.lavaY, z), lake });
      }
    const part = (role: BossPart['role'], r2: number): BossPart => ({
      kind: 'part',
      role,
      pos: new THREE.Vector3(),
      r2,
      alive: false,
      sh: 0,
      hp: 0,
      hit: 0,
    });
    this.plates = HELD.map(() => part('plate', 42));
    this.heart = part('heart', 90);
    this.targets = [...this.plates, this.heart];
    this.reset();
  }
  /** Still shackled and fighting. */
  get active() {
    return this.phase === 'rise' || this.phase === 'fight';
  }
  get freed() {
    return this.phase === 'free';
  }
  get platesLeft() {
    let n = 0;
    for (const p of this.plates) if (p.hp > 0) n++;
    return n;
  }
  get health() {
    return clamp(this.heart.hp / CFG.keeperHP, 0, 1);
  }
  /** How hard it is pressing: 0 with three or four shackles on, 1 with one or two, 2 once they are all gone. */
  get rage() {
    const n = this.platesLeft;
    return n > 2 ? 0 : n > 0 ? 1 : 2;
  }
  /** Set free, and starting up over the vent it leaves by. It may pass others on the way, but those stay shut. */
  get leaving() {
    return this.phase === 'leaving' && (this.leg > 0 || Math.hypot(WAY_OUT[0] - this.pos.x, WAY_OUT[1] - this.pos.z) < 56);
  }
  /** Where to look for it: the head, or the lava it is about to come up through. */
  get focus() {
    return this.mode === 'under' ? this.spot : this.pos;
  }
  private show(on: boolean) {
    this.body.show(on);
  }
  reset() {
    this.phase = 'off';
    this.show(false);
    for (const p of this.targets) {
      p.alive = false;
      p.hp = p.hit = 0;
    }
    this.stun = 0;
    this.calm();
    for (const g of this.gobs) {
      g.t = -1;
      g.burn = 0;
      for (const b of g.beads) b.visible = false;
      g.seal.visible = false;
    }
    this.jet.clear();
    this.drops.clear();
    this.helpT = -1;
    for (const f of this.flames) {
      f.t = 0;
      f.p.visible = false;
    }
  }
  /** Drops whatever it was doing. */
  private calm() {
    this.move = null;
    this.winded = 0;
    this.plan.length = 0;
    this.hunts = 0;
    this.owed = null;
    this.flee = this.reeled = false;
    this.lair = -1;
    this.hold = 0;
    this.want.gape = this.want.heat = this.want.pull = 0;
    this.lookRate = 6;
    this.jet.stop();
  }
  /** Lays the body out in a straight line behind the head. */
  private lay(x: number, y: number, z: number, dx: number, dy: number, dz: number) {
    this.pos.set(x, y, z);
    this.dir.set(dx, dy, dz).normalize();
    this.face.copy(this.dir);
    this.first = 0;
    this.leans.fill(0);
    this.out.copy(UP);
    this.grip = 0;
    for (let i = 0; i < TRAIL * 3; i++) this.outs[i] = i % 3 === 1 ? 1 : 0;
    this.swerve.set(0, 0, 0);
    this.glance.set(0, 0, 0);
    this.settled = false;
    for (let i = 0; i < TRAIL; i++)
      _a.copy(this.pos)
        .addScaledVector(this.dir, -i * STEP)
        .toArray(this.trail, i * 3);
  }
  private to(mode: Mode) {
    this.mode = mode;
    this.modeT = 0;
    if (mode !== 'crawl') this.fell = this.squatTo = this.flare = this.flareT = 0;
  }
  /** Picks the lava to come up through: about `want` metres from a point, preferring somewhere you are looking, somewhere
      it can see you from, its lair while it is holding one, and never the place it has just been. Chance settles the rest. */
  private choose(skiff: PlayerSkiff, from: THREE.Vector3, want: number, high: number) {
    let best = 1e9;
    const fx = -Math.sin(skiff.yaw),
      fz = -Math.cos(skiff.yaw),
      was = _d.copy(this.spot);
    for (const q of this.pools) {
      const dx = q.p.x - from.x,
        dz = q.p.z - from.z,
        d = Math.hypot(dx, dz) || 1;
      let c = Math.abs(d - want) + rand(want ? 24 : 6);
      if (want) c -= ((dx * fx + dz * fz) / d) * 24;
      if (want && d < 30) c += 50;
      if (this.hold > 0 && q.lake !== this.lair) c += 220;
      if (Math.hypot(q.p.x - was.x, q.p.z - was.z) < 34) c += want ? 45 : 12;
      if (c >= best) continue;
      if (want && !this.world.sight(_a.copy(q.p).setY(CFG.lavaY + high), skiff.mark) && (c += 60) >= best) continue;
      best = c;
      this.spot.copy(q.p);
    }
    return this.spot;
  }
  /** The nearest lava that lies ahead along a heading, to dive into. */
  private ahead(d: THREE.Vector3) {
    const { x, z } = d; // kept apart: callers pass a scratch vector that is reused below
    let b = 1e9;
    for (const q of this.pools) {
      _a.copy(q.p).sub(this.pos).setY(0);
      const far = _a.length(),
        c = far + (1 - (_a.x * x + _a.z * z) / (far || 1)) * 60 + (far < 34 ? 200 : 0);
      if (c < b) {
        b = c;
        this.spot.copy(q.p);
      }
    }
  }
  /** Draws the next move from the bag, refilling it when it runs out. The specials go in once it has been hurt. */
  private draw(only?: readonly SerpentMove[]) {
    for (let tries = 0; tries < 12; tries++) {
      if (!this.bag.length) {
        const rage = this.rage;
        this.bag.push('spit', 'breath', 'lob', 'lunge', 'spit');
        if (rage > 0) this.bag.push('breath', 'lunge', 'hunt');
        if (rage > 1) this.bag.push('storm', 'lob');
        for (let i = this.bag.length - 1; i > 0; i--) {
          const j = (Math.random() * (i + 1)) | 0;
          [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
        }
      }
      const i = this.bag.findIndex(m => m !== this.last && (!only || only.includes(m)));
      if (i >= 0) return (this.last = this.bag.splice(i, 1)[0]);
      this.bag.length = 0;
    }
    return (this.last = 'spit');
  }
  /** Under the lava and out of sight: decides what it will do next and where it will come up to do it. */
  private surface(skiff: PlayerSkiff) {
    const rage = this.rage,
      s = skiff.mark;
    if (this.hunts > 0) {
      this.hunts--;
      this.plan = ['hunt'];
    } else if (this.owed === 'hunt') {
      this.owed = null;
      this.plan = ['hunt'];
      this.hunts = rage > 1 ? 1 : 0;
    } else {
      if (this.flee) {
        // hurt, it makes for another lake, a long way from you if there is one
        this.flee = false;
        const far = LAKES.map((_, i) => i).filter(i => i !== this.lair && Math.hypot(LAKES[i][0] - s.x, LAKES[i][1] - s.z) > 150),
          any = LAKES.map((_, i) => i).filter(i => i !== this.lair),
          from = far.length ? far : any;
        this.lair = from[(Math.random() * from.length) | 0];
        this.hold = 3;
      }
      if (this.owed) {
        this.plan = [this.owed];
        this.owed = null;
      } else {
        this.plan = [this.draw()];
        // a hunt is one breach right under you, or two at the end
        if (this.plan[0] === 'hunt') this.hunts = rage > 1 ? 1 : 0;
        // one thing at a time, until it is angry: then sometimes two. A lunge carries it away, so it comes last
        else if (this.plan[0] !== 'storm' && Math.random() < rage * 0.2) {
          const more = this.draw(['spit', 'breath', 'lob', 'lunge']);
          if (this.plan[0] === 'lunge') this.plan.unshift(more);
          else this.plan.push(more);
        }
      }
    }
    const first = this.plan[0];
    if (first === 'hunt') {
      // it comes up as near under you as the lava allows
      this.choose(skiff, _c.copy(s).addScaledVector(skiff.markV, 0.9), 0, 0);
      if (Math.hypot(this.spot.x - s.x, this.spot.z - s.z) > 80) {
        // you are too far from any lava to be reached from below
        this.hunts = 0;
        this.plan = ['lunge'];
        this.choose(skiff, s, MOVES.lunge.want, MOVES.lunge.high);
      }
    } else this.choose(skiff, s, MOVES[first].want, MOVES[first].high);
    if (this.hold > 0 && --this.hold === 0) this.lair = -1;
  }
  summon(skiff: PlayerSkiff) {
    this.reset();
    this.phase = 'rise';
    this.t = 0;
    this.wet = true;
    this.bag.length = 0;
    this.last = null;
    this.climbed = false;
    this.plan = ['spit'];
    this.spot.set(1e4, 0, 1e4);
    const p = this.choose(skiff, skiff.mark, 62, 30);
    this.lay(p.x, CFG.lavaY - 60, p.z, 0, 1, 0);
    this.to('under');
    this.show(true);
    this.heart.hp = CFG.keeperHP;
    for (const q of this.plates) q.hp = CFG.keeperPlate;
    this.body.bind(true);
    this.audio.song(false);
    this.audio.roar();
  }
  /** For the story: it bursts out of the great lake in its shackles, turns to `skiff`, and does nothing more. */
  parade(skiff: PlayerSkiff) {
    this.summon(skiff);
    this.spot.set(KEEPER[0], CFG.lavaY, KEEPER[2]);
    this.lay(KEEPER[0], CFG.lavaY - 22, KEEPER[2], 0, 1, 0);
    this.to('rise');
  }
  /** For the story: as it was before the chains, already on its way round the islands. */
  glide() {
    this.roam();
    this.lay(34, 104, 262, -1, 0, 0);
  }
  /** For a run picked up after it was freed. */
  roam() {
    this.reset();
    this.phase = 'free';
    this.to('roam');
    this.strikeT = 3.85;
    this.lay(0, 110, 262, 1, 0, 0);
    this.show(true);
    this.body.bind(false);
  }
  /** Returns true when this hit frees it. */
  hurt(p: BossPart, dmg: number) {
    p.hit = 1;
    if (p.role === 'plate') {
      this.body.hit(this.plates.indexOf(p));
      p.hp -= dmg * (this.winded > 0 ? 1.5 : 1);
      if (p.hp > 0) return false;
      p.alive = false;
      this.body.snap(this.plates.indexOf(p));
      this.audio.song(true);
      // losing a shackle enrages it. One and three left: it goes under and hunts you from below, then makes for another
      // lake. Two and none: it flees to another lake at once and rains fire from there
      this.flee = true;
      this.move = null;
      this.jet.stop();
      this.plan.length = 0;
      this.hunts = 0;
      this.owed = this.platesLeft % 2 ? 'hunt' : 'storm';
      this.audio.shriek();
      return false;
    }
    // the shackles feed the brow crystal: full damage only lands once they are gone
    p.hp -= dmg * (this.platesLeft ? 0.35 : 1) * (this.stun > 0 || this.winded > 0 ? 1.5 : 1);
    if (p.hp > 0 || !p.alive) return false;
    this.phase = 'leaving';
    this.parted = false;
    this.t = 0;
    this.leg = 0;
    this.stun = 0;
    this.calm();
    this.stood = this.mode === 'rear' || (this.mode === 'crawl' && (this.climb === 'top' || this.climb === 'spring'));
    this.loose = this.mode === 'rear'; // wound round a pillar, it can't be drawn straight
    // it stands up from right where it is: drawn back down to its perch first, it would kink its own neck
    this.perch.copy(this.pos).addScaledVector(this.dir, Math.min(5, this.speed * 0.2));
    this.perch.y = Math.max(this.perch.y, this.pos.y + 2);
    this.to('exit');
    for (const q of this.targets) q.alive = false;
    this.body.release();
    this.audio.song(true);
    return true;
  }
  /** Pushes out of the body: fills `n` with the way out and returns how deep the point is. */
  touch(p: THREE.Vector3, n: THREE.Vector3) {
    let deep = 0;
    for (let i = -1; i < SEGS; i++) {
      const s = i < 0 ? this.head : this.segs[i],
        r = (i < 0 ? 5 : 3 * girth(i)) + 1.6;
      _a.copy(p).sub(s.position);
      const d = _a.length();
      if (r - d > deep && d > 0.01) {
        deep = r - d;
        n.copy(_a).multiplyScalar(1 / d);
      }
    }
    return deep;
  }

  update(dt: number, skiff: PlayerSkiff, game: GameManager, live: boolean) {
    if (this.phase === 'off') return;
    this.t += dt;
    this.modeT += dt;
    this.stun = Math.max(0, this.stun - dt);
    this.steer(dt, skiff, game, live);
    if (this.phase === 'leaving' && !this.parted && this.pos.y > CFG.seaY - 6) {
      this.parted = true;
      game.keeperDown();
    }
    if (this.phase === 'fight' && this.mode === 'rear') this.act(dt, skiff, game, live);
    this.look(dt, skiff);
    if (this.flareT > 0 && (this.flareT -= dt) <= 0) this.flare = 0;
    this.squatV += ((this.squatTo - this.squat) * 95 - this.squatV * 10) * dt;
    this.squat = clamp(this.squat + this.squatV * dt, -0.6, 1.15);
    this.pose(dt);
    this.jet.update(dt, this.mouth, this.face);
    this.drops.update(dt);
    this.burn(dt, game.rig.eye);
    this.rain(dt, skiff, game, live);
    if (this.phase === 'free') this.help(dt, game, live);
  }

  /** How far a point is from the nearest rock under the clouds, below zero inside it, with the way out in `n`: the ground where
      it is dry, the three shelves, and the pillars. `only` leaves out everything but one pillar,
      or but the ground. */
  private rock(p: THREE.Vector3, n: THREE.Vector3, only?: Collider | 'ground') {
    const w = this.world,
      { x, y, z } = p,
      h = only && only !== 'ground' ? -999 : w.ground(x, z, y),
      over = only ? 999 : w.roof(x, z, y) - y;
    let near = 99;
    n.set(0, 1, 0);
    if (h > CFG.lavaY + 0.4) {
      n.set(w.ground(x - 3, z, y) - w.ground(x + 3, z, y), 6, w.ground(x, z - 3, y) - w.ground(x, z + 3, y)).normalize();
      if (n.y < 0.45) n.setY(0.45).normalize();
      near = (y - h) * n.y;
    }
    if (over < near) {
      near = over;
      n.set(0, -1, 0);
    }
    for (const c of this.rocks) {
      if (only && c !== only) continue;
      const dx = x - c.x,
        dz = z - c.z,
        q = dx * dx + dz * dz;
      if (q > (c.r + 24) ** 2 || y > c.top + 24 || y < c.low - 2) continue;
      if (c.faces) {
        // the nearest point on the rock as it is drawn, so that a claw set down there is seen to touch it
        const f = c.faces;
        let best = near * near,
          sure = 0;
        for (let i = 0; i < f.length; i += 9) {
          _t.a.fromArray(f, i);
          _t.b.fromArray(f, i + 3);
          _t.c.fromArray(f, i + 6);
          _t.closestPointToPoint(p, _e);
          const d2 = _e.distanceToSquared(p);
          if (d2 > best + 1e-3) continue;
          // nearest to an edge or a corner, several faces are as near: the one most square on to the point knows which side it is
          const d = Math.sqrt(d2),
            lean = _t.getNormal(_f).dot(_g.subVectors(p, _e)) / (d || 1),
            inside = lean < 0;
          if (d2 > best - 1e-3 && Math.abs(lean) <= sure) continue;
          best = Math.min(best, d2);
          sure = Math.abs(lean);
          near = inside ? -d : d;
          if (d > 0.05) n.copy(_g).multiplyScalar((inside ? -1 : 1) / d);
          else n.copy(_f);
        }
        continue;
      }
      const flat = Math.sqrt(q) || 0.01,
        side = flat - c.r,
        above = y - c.top,
        d = side > 0 && above > 0 ? Math.hypot(side, above) : Math.max(side, above);
      if (d >= near) continue;
      near = d;
      if (side > 0 && above > 0) n.set((dx / flat) * side, above, (dz / flat) * side).multiplyScalar(1 / (d || 1));
      else if (side > above) n.set(dx / flat, 0, dz / flat);
      else n.set(0, 1, 0);
    }
    return near;
  }
  /** The same, as its body sees it on foot: the corner where the ground meets the pillar it climbs is filled in with a wide
      curve, so its neck and its back bend up on to the pillar a little at a time and not all in one place. */
  private slope(p: THREE.Vector3, n: THREE.Vector3) {
    const d = this.rock(p, n),
      c = this.tower;
    if (!c || p.y > c.top) return d;
    const wall = this.rock(p, _h, c),
      flat = this.rock(p, _k, 'ground'),
      near = Math.max(0, 1 - Math.abs(wall - flat) / CURVE);
    if (!near || Math.min(wall, flat) > d + 0.5) return d;
    n.copy(wall < flat ? _h : _k).lerp(wall < flat ? _k : _h, near / 2).normalize();
    return Math.min(wall, flat) - (near * near * CURVE) / 4;
  }
  /** Looks for a pillar worth climbing, near you and not far from here, and for the side of it that you will see it climb in
      profile. Returns false if there is none. */
  private scale(skiff: PlayerSkiff) {
    const s = skiff.mark,
      p = this.pos;
    let best = 1e9;
    this.tower = null;
    for (const { c, sides } of this.climbs) {
      const off = Math.hypot(c.x - s.x, c.z - s.z) || 1;
      if (off > 230) continue;
      for (const f of sides) {
        const x = c.x + f.x * (c.r + TOUCH) - p.x,
          z = c.z + f.z * (c.r + TOUCH) - p.z,
          far = Math.hypot(x, z) || 1,
          seen = ((s.x - c.x) * f.x + (s.z - c.z) * f.z) / off;
        // far enough off to be clear of the lava and level by the time it gets there
        if (far < 75 || far > 280) continue;
        // it should not have to turn right round to land, nor go up the far side
        let k = far * 0.6 + Math.abs(off - 90) * 0.5 + Math.abs(seen - 0.25) * 60 + ((x * f.x + z * f.z) / far + 1) * 45 + rand(40);
        if (!this.world.sight(_a.set(c.x + f.x * (c.r + 12), c.top - 12, c.z + f.z * (c.r + 12)), s)) k += 60;
        if (k >= best) continue;
        best = k;
        this.tower = c;
        this.flank.copy(f);
      }
    }
    if (!this.tower) return false;
    this.climb = 'land';
    this.closing = false;
    this.climbT = 0;
    this.crossShot = 0;
    return true;
  }
  /** True if the head can pass `far` metres along a heading without meeting rock, a pillar, the clouds or the lava. */
  private clear(d: THREE.Vector3, far: number) {
    const p = this.pos,
      w = this.world;
    for (let s = 9; s <= far; s += 9) {
      const x = p.x + d.x * s,
        y = p.y + d.y * s,
        z = p.z + d.z * s;
      if (y > Math.max(w.lid - 4, p.y + 1) || y < CFG.lavaY + 5 || w.solid(x, y - 4.5, z) || w.solid(x, y + 4.5, z)) return false;
      for (const c of this.rocks) if (y < c.top + 5 && y > c.low - 5 && (x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + 6.5) ** 2) return false;
    }
    return true;
  }
  /** Bends a heading round whatever is in the way. True if it had to. */
  private dodge(want: THREE.Vector3, far: number) {
    if (this.clear(want, far)) return false;
    for (const [yaw, up] of DODGE) {
      _c.copy(want).applyAxisAngle(UP, yaw);
      _c.y += up;
      if (this.clear(_c.normalize(), far)) {
        want.copy(_c);
        return true;
      }
    }
    want.set(want.x * 0.3, 1, want.z * 0.3).normalize();
    return true;
  }
  /** Picks where the head is going, turns toward it, moves, and records the path for the body. */
  private steer(dt: number, skiff: PlayerSkiff, game: GameManager, live: boolean) {
    const p = this.pos,
      g = this.goal,
      rage = this.rage;
    let pace = 24,
      turn = 1.6,
      weave = false,
      settle = false;
    if (this.mode === 'under') {
      // out of sight, so it can cut straight to where it will come up; the lava boils there to warn you
      const hunt = this.plan[0] === 'hunt',
        boil = hunt ? 1.7 : 1.5;
      g.copy(this.spot).setY(CFG.lavaY - 34);
      _a.copy(g).sub(p);
      const d = _a.length();
      pace = Math.min(120, 4 + d * 3);
      turn = 9;
      if (Math.floor(this.modeT / 0.28) !== Math.floor((this.modeT - dt) / 0.28))
        this.fx.shock(this.spot.x, CFG.lavaY + 1.5, this.spot.z, 26 - Math.min(1, this.modeT / boil) * 14, 0.5, 0.7, 2.6, 2.4);
      this.fx.spark(
        this.spot.x + rand(-9, 9),
        CFG.lavaY + 1,
        this.spot.z + rand(-9, 9),
        rand(-4, 4),
        rand(12, 36),
        rand(-4, 4),
        rand(0.5, 1.1),
        rand(0.12, 0.3),
        0.8,
        2.6,
        2.4,
        24,
        1,
      );
      this.drops.swell(this.spot, clamp(this.modeT / boil, 0, 1));
      if (this.modeT > boil && d < 16) {
        this.dir.set(0, 1, 0);
        this.drops.swell(null);
        this.to('rise');
        this.audio.roar();
      }
    } else if (this.mode === 'rise') {
      const high = MOVES[this.plan[0] ?? 'spit'].high;
      g.set(this.spot.x, CFG.lavaY + high + 14, this.spot.z);
      if (p.y < CFG.lavaY - 30) g.set(this.spot.x, CFG.lavaY + 4, this.spot.z);
      pace = 44;
      turn = 2.2;
      if (p.y > CFG.lavaY + high - 3 || this.modeT > 2.6) this.risen(skiff);
    } else if (this.mode === 'rear') {
      // it holds its head still, over the lava it came out of and a little toward you
      g.copy(this.perch);
      const d = p.distanceTo(g);
      pace = Math.min(40, 6 + d * 2.4);
      turn = 3.2;
      settle = d < 7;
      if (this.modeT > 20 && !this.move) this.leave(skiff, false); // never stuck up there
    } else if (this.mode === 'lunge') {
      g.copy(this.aim);
      pace = 74 + rage * 4;
      turn = this.modeT < 0.4 ? 1.1 : 0.25;
      if (!this.bit && live && !skiff.phased && this.mouth.distanceTo(skiff.pos) < 8.5) {
        this.bit = true;
        game.scorch(p, 11, 46, 14);
      }
      if (_a.copy(g).sub(p).dot(this.dir) < 6 || this.modeT > 2.4 || !this.clear(this.dir, 18)) {
        this.ahead(this.dir);
        this.to('dive');
      }
    } else if (this.mode === 'cross') {
      // round the arena through the points of its tour, slowly and on show, then into the lava at the end of it. It only
      // spits on the way in the last phase: flying is your time to chase it and shoot
      const end = Math.hypot(this.spot.x - p.x, this.spot.z - p.z),
        q = this.tour[this.stop];
      if (this.stop < this.tourN && Math.hypot(q.x - p.x, q.z - p.z) < 24) this.stop++;
      if (this.modeT > 17) this.stop = this.tourN;
      if (this.stop < this.tourN) g.copy(this.tour[this.stop]);
      else g.set(this.spot.x, CFG.lavaY + 34, this.spot.z);
      g.y += Math.sin(this.modeT * 0.9) * 7;
      pace = 27 + rage * 2;
      turn = 1.25;
      weave = true;
      if (this.flare < 0) {
        // thrown clear of the pillar, up and out, before it bends round on to its way
        g.copy(p).addScaledVector(this.aim, 30);
        g.y = Math.min(p.y + 9, this.world.lid + 1);
        pace = 58;
      }
      if ((this.stop >= this.tourN && end < 44) || this.modeT > 24) this.to('dive');
      else if (this.phase === 'fight' && live && this.stun <= 0 && rage > 1) this.strafe(dt, skiff);
    } else if (this.mode === 'crawl') {
      // it flies in and lands in front of a pillar, walks up to it, climbs it, and looks round at you from the top before it
      // springs back into the air. Like a flight, it is your time to chase it and shoot
      const c = this.tower!,
        f = this.flank,
        out = (p.x - c.x) * f.x + (p.z - c.z) * f.z,
        aside = (p.x - c.x) * f.z - (p.z - c.z) * f.x,
        floor = this.world.floor(p.x, p.z);
      this.climbT += dt;
      this.rested += dt;
      const next = (to: 'drop' | 'walk' | 'up' | 'top' | 'spring') => {
        this.climb = to;
        this.climbT = 0;
      };
      // where the shore is too narrow to drop onto it glides in, wings up to brake, and still comes down with its weight
      if ((this.climb === 'walk' || this.climb === 'up') && this.struck < 2) {
        this.flare = this.struck ? 0 : 1;
        this.strike(dt, game, 26);
      }
      if (this.climb === 'land') {
        const far = c.r + TOUCH;
        g.set(c.x + f.x * far, this.world.floor(c.x + f.x * far, c.z + f.z * far) + 27, c.z + f.z * far);
        const d = Math.hypot(g.x - p.x, g.z - p.z);
        pace = 28;
        turn = 1.6;
        weave = true;
        // (once it is there, it keeps coming in)
        if (d < 22) this.closing = true;
        if (this.closing) {
          // on in until its shoulders are over dry ground. If they never are, it only glides down
          this.mark(FORE, _a);
          const dry = this.above(_a) > 5 && this.world.floor(_a.x, _a.z) > CFG.lavaY + 0.4;
          this.fell = this.struck = 0;
          if (dry || out < c.r + 43) next(dry ? 'drop' : 'walk');
          else g.set(p.x - f.x * 20 - f.z * aside * 0.4, floor + lerp(14, 27, smooth(c.r + 43, far + 12, out)), p.z - f.z * 20 + f.x * aside * 0.4);
        } else if (this.climbT > 14) return this.lift(skiff);
      } else if (this.climb === 'drop') {
        // it means to land, and you can see it: over the spot its wings are thrown up to brake, its head goes down to look and
        // its legs reach for the ground. Then it lets itself fall the last of the way, all of it at once, and hits hard
        const T = this.climbT,
          low = Math.max(floor, CFG.lavaY) + STALK + STAND;
        this.flare = T < BRAKE + 0.25 ? 1 : 0;
        g.set(p.x - f.x * 14 - f.z * aside * 0.4, T < BRAKE ? Math.max(p.y, low + 14) + 1 : p.y, p.z - f.z * 14 + f.x * aside * 0.4);
        pace = T < BRAKE ? 11 : 6;
        turn = 1.9;
        if (T > BRAKE) {
          this.fell = Math.min(56, this.fell + 95 * dt);
          p.y = Math.max(Math.min(p.y, low), p.y - this.fell * dt);
          this.strike(dt, game);
          if (this.struck > 1 || T > BRAKE + 1.5) {
            next('walk');
            this.fell = this.flare = 0;
          }
        }
      } else if (this.climb === 'walk') {
        // down onto the ground, and straight for the foot of the pillar
        const h = (q: number) => this.world.floor(p.x - f.x * q, p.z - f.z * q),
          up = p.y - floor - STALK - STAND;
        g.set(p.x - f.x * 14 - f.z * aside * 0.6, Math.max(h(0), h(7) - 1, h(14) - 2) + STALK + STAND, p.z - f.z * 14 + f.x * aside * 0.6);
        // it takes the weight of the fall first, and then walks on
        pace = up > 7 ? 24 : lerp(2, 15, smooth(0.3, 0.9, this.rested));
        turn = 1.9;
        if (out < c.r + STALK + CURVE) next('up');
        else if (this.climbT > 12) return this.lift(skiff);
      } else if (this.climb === 'up') {
        // along the ground, round the corner in one wide curve, and straight up, with its belly to the rock
        const d = this.slope(p, _b),
          wall = 1 - Math.max(0, _b.y);
        _a.copy(f).multiplyScalar(-Math.max(0, _b.y)).addScaledVector(UP, Math.max(0.15, _b.x * f.x + _b.z * f.z));
        _a.addScaledVector(_b, clamp((STALK + STAND * _b.y - d) * 0.14, -0.7, 0.7) - _a.dot(_b)).addScaledVector(_d.set(-f.z, 0, f.x), clamp(aside * 0.06, -0.3, 0.3));
        g.copy(p).addScaledVector(_a, 20);
        // it heaves itself up, a pull at a time
        pace = lerp(lerp(2, 15, smooth(0.3, 0.9, this.rested)), 11 + 5 * Math.sin(this.climbT * 5), wall);
        turn = 2.2;
        if (p.y > Math.min(c.top - 1, this.world.lid - 12)) {
          next('top');
          this.audio.roar();
        } else if (this.climbT > 16) return this.lift(skiff);
      } else if (this.climb === 'spring') {
        // off again: it looks where it is going, crouches against the rock with its wings thrown up, the rock starting to give
        // under its claws, and then pushes off so hard that the edge comes away
        const T = this.climbT;
        g.copy(p);
        pace = 0;
        settle = true;
        this.aim.copy(this.tour[0]).sub(p).setY(0).normalize();
        if (T > 0.35 && Math.random() < dt * 16) this.crumble(this.body.legs[Math.random() < 0.5 ? 0 : 1].foot, 1, 5);
        if (T > SPRING) return this.push(skiff, game);
      } else {
        // it hauls its shoulders over the edge, plants its front claws on the top, and raises its head to look round at you
        g.set(c.x + f.x * c.r * 0.15, Math.min(c.top + 19, this.world.lid + 2), c.z + f.z * c.r * 0.15);
        if (p.y < c.top + 5) g.set(p.x - f.x * 3, p.y + 20, p.z - f.z * 3);
        const d = p.distanceTo(g);
        pace = Math.min(12, 3 + d * 1.3);
        turn = 2.4;
        settle = d < 5;
        const T = this.climbT;
        this.want.gape = 0.85 * smooth(0.5, 0.9, T) * (1 - smooth(1.9, 2.4, T));
        this.aim.copy(this.face).setY(0).normalize();
        // near its end it spits from up there as well, once
        if (T > 1.5 && this.crossShot >= 0 && this.phase === 'fight' && live && rage > 1) {
          this.crossShot = -1;
          if (this.world.sight(this.mouth, skiff.mark)) this.volley(skiff, 3);
        }
        if (T > CLING) {
          next('spring');
          this.chart(skiff);
          this.squatTo = this.flare = 1;
          this.audio.strain();
        }
      }
    } else if (this.mode === 'dive') {
      const d = Math.hypot(this.spot.x - p.x, this.spot.z - p.z);
      // nose over early enough to go in steeply, and tighter the closer it is, so it never circles the place
      const over = d < 26 + Math.max(0, p.y - CFG.lavaY) * 0.45;
      if (over) g.copy(this.spot).setY(CFG.lavaY - 30);
      else g.copy(this.spot).setY(Math.max(CFG.lavaY + 26, Math.min(p.y, CFG.lavaY + 40)));
      pace = 42;
      turn = (over ? 4.5 : 2.6) * (1 - 0.55 * this.grip);
      weave = !over;
      if (p.y < CFG.lavaY - 14 || this.modeT > 7) {
        this.surface(skiff);
        this.to('under');
        if (live) game.warnLeap();
      }
    } else if (this.mode === 'exit') {
      // first it draws itself up and opens out where it is. Then it springs away over your head, the way it faces, and comes
      // round to its way out in one wide, level sweep: it never turns back over itself, or a body this long would curl up
      const go = this.t - AWAKE,
        x = WAY_OUT[0] - p.x,
        z = WAY_OUT[1] - p.z,
        far = Math.hypot(x, z) || 1;
      pace = lerp(22, 74, smooth(0, 2.4, go));
      turn = 2.6 * smooth(-0.2, 1.8, go);
      if (go < 0) {
        if (this.stood) {
          settle = true;
          g.copy(this.perch);
          g.y += 9 * smooth(0, AWAKE, this.t);
          // but not into the clouds, if it was on top of a pillar: it leaves through those over its vent
          g.y = Math.min(g.y, this.world.lid + 2);
        } else {
          pace = 18;
          turn = 0.7;
          g.copy(p).addScaledVector(_a.copy(this.dir).setY(0.1).normalize(), 30);
          weave = true;
        }
      } else {
        if (this.leg === 0) {
          // level out under the clouds and any shelf in the way, and start up as it reaches the vent
          let level = -70;
          for (const s of [0, 30, 60]) level = Math.min(level, this.world.roof(p.x + this.dir.x * s, p.z + this.dir.z * s, -100) - 11);
          const rise = far < 56 ? clamp(Math.atan2(-34 - p.y, Math.max(8, far - 10)), 0.2, 0.95) : clamp((level - p.y) / (level < -70 ? 30 : 60), -0.35, 0.3);
          // always round to the side: the shortest way to face what is behind it would be over its own back
          const yaw = Math.atan2(this.dir.x, this.dir.z),
            off = Math.atan2(Math.sin(Math.atan2(x, z) - yaw), Math.cos(Math.atan2(x, z) - yaw)),
            to = yaw + clamp(off, -1.1, 1.1);
          g.set(p.x + Math.sin(to) * 40 * Math.cos(rise), p.y + 40 * Math.sin(rise), p.z + Math.cos(to) * 40 * Math.cos(rise));
          weave = far > 56;
          // never leave the player waiting below
          if (far < 26 || this.t > 9 + AWAKE) this.leg = 1;
        } else {
          // up through the clouds on the heading it has, and out into the open sky
          _a.copy(this.dir).setY(0).normalize();
          g.copy(p).addScaledVector(_a, 18).setY(p.y + 32);
          if (p.y > 85) {
            this.phase = 'free';
            this.strikeT = 2.85;
            this.to('roam');
          }
        }
      }
    } else {
      // free: wide circles outside the islands, and a tighter one for the last stand, still well outside the fight
      const close = game.warden.phase === 'last',
        R = close ? 205 : 306,
        cz = close ? -17 : -45,
        u = Math.atan2(p.z - cz, p.x) + (close ? 0.2 : 0.14);
      g.set(Math.cos(u) * R, close ? 118 + Math.sin(u * 3) * 10 : 104 + Math.sin(u * 2) * 26, cz + Math.sin(u) * R);
      if (this.helpT >= 0) g.lerp(this.ally, 0.3); // it leans in toward the fight while it helps
      pace = p.distanceTo(g) > 90 ? 95 : close ? 34 : 30;
    }
    if (this.stun > 0) pace *= 0.22;
    this.speed = damp(this.speed, pace, 3.2, dt);
    if (settle) {
      // close enough: ease onto the spot and turn to you, instead of circling it
      this.speed = Math.min(this.speed, 12);
      p.lerp(g, 1 - Math.exp(-2.4 * dt));
      // freed, it gets ready to go straight on up, the way its neck already points, as far as there is room under the clouds
      if (this.mode === 'exit') swing(this.dir, _a.copy(this.face).setY(0).normalize().setY(0.75 * smooth(0, 28, this.world.lid - p.y)).normalize(), 1.2, this.swerve, dt);
      else if (this.mode === 'crawl') swing(this.dir, _a.copy(this.aim).setY(this.climb === 'spring' ? 0.45 : 0.8).normalize(), 1.6, this.swerve, dt);
      else swing(this.dir, _a.copy(this.face).setY(this.face.y * 0.4).normalize(), 2, this.swerve, dt);
    } else {
      _a.copy(g).sub(p).normalize();
      // no tighter than a body this long can follow, unless there is rock in the way
      const blocked = weave && this.dodge(_a, this.mode === 'exit' ? 66 : 30);
      if (this.mode === 'cross') turn = Math.min(turn, Math.max(0.5, this.speed / 15));
      else if (this.mode === 'exit') {
        if (blocked) _a.setY(clamp(_a.y, -0.4, p.y > -66 ? 0 : 0.4)).normalize(); // round it, not up into the clouds
        turn = blocked ? 2.6 : Math.min(turn, Math.max(0.3, this.speed / 30));
      }
      swing(this.dir, _a, turn, this.swerve, dt);
      p.addScaledVector(this.dir, this.speed * dt);
    }
    // rock is solid to it. On foot its back faces away from whatever it is on, and it lets go again gently
    const foot = this.mode === 'crawl';
    if (p.y > CFG.lavaY + 1 && p.y < this.world.lid + 10 && this.mode !== 'rise') {
      const d = this.rock(p, _b),
        room = this.mode === 'dive' ? 4 : 5.5;
      if (d < room) p.addScaledVector(_b, (room - d) * (1 - Math.exp(-9 * dt)));
      const held = foot && (d < 14 || this.climb === 'up' || this.climb === 'top' || this.climb === 'spring');
      this.grip = damp(this.grip, held ? 1 : 0, 3, dt);
      this.out.lerp(held && this.climb !== 'top' && this.climb !== 'spring' ? _b : UP, 1 - Math.exp(-3.2 * dt)).normalize();
    } else {
      this.grip = damp(this.grip, 0, 3, dt);
      this.out.lerp(UP, 1 - Math.exp(-3.2 * dt)).normalize();
    }
    // breaking the surface, either way
    const wet = p.y < CFG.lavaY;
    if (wet !== this.wet && this.phase !== 'free') {
      this.wet = wet;
      this.splash(p, wet ? 0.6 : 1);
      if (!wet && live) {
        game.rig.shake(0.45);
        const q = skiff.pos;
        if (this.phase === 'fight' && Math.hypot(q.x - p.x, q.z - p.z) < 23 && q.y < CFG.lavaY + 48) game.scorch(p, 7);
      }
    }
    // the body follows the exact path, one mark every step
    const n = this.trail;
    for (let k = 0; k < 8; k++) {
      _a.fromArray(n, this.first * 3);
      const d = _a.distanceTo(p);
      if (d < STEP) break;
      _a.lerp(p, STEP / d);
      this.first = (this.first + TRAIL - 1) % TRAIL;
      _a.toArray(n, this.first * 3);
      this.leans[this.first] = this.bank;
      this.out.toArray(this.outs, this.first * 3);
    }
    if (this.mode === 'exit' && this.loose && this.t < AWAKE + 1.6) this.uncoil();
    else if (foot && this.climb !== 'land' && (this.climb !== 'drop' || this.fell)) this.sink(dt);
  }
  /** Eases the bends out of the path the body lies on, a little each frame, so that a neck arched over to strike opens into
      one long line instead of keeping its kink. */
  private uncoil() {
    const q = this.slack;
    for (let i = 0; i < TRAIL; i++) {
      this.mark(i, _a);
      if (i < TRAIL - 1) _a.lerp((i ? this.mark(i - 1, _b) : _b.copy(this.pos)).add(this.mark(i + 1, _c)).multiplyScalar(0.5), 0.5);
      _a.toArray(q, i * 3);
    }
    this.space();
  }
  /** On foot the body comes down after the head: whatever part of its path hangs in the air sinks until it lies on the rock, or
      goes under the lava. Lying on top of the lava, its shackles would lure you down to where it burns. What is on a pillar stays there. */
  private sink(dt: number) {
    const q = this.slack;
    for (let i = 0; i < TRAIL; i++) {
      this.mark(i, _a);
      const high = this.above(_a);
      if (high > 0) _a.y -= this.fell ? Math.min(high, this.fell * dt) : Math.min(high, 22 * smooth(0, 16, high) + 1) * Math.min(1, dt * smooth(0, 14, i));
      _a.toArray(q, i * 3);
    }
    this.space();
  }
  /** How far a mark of its path hangs over where the body would lie: on the rock, or just under the lava. */
  private above(p: THREE.Vector3) {
    const h = this.world.floor(p.x, p.z);
    return h > CFG.lavaY + 0.4 ? Math.min(p.y - h, this.slope(p, _b) * 1.4) - (BACK + STAND - 1) : p.y - CFG.lavaY + 2;
  }
  private mark(i: number, out: THREE.Vector3) {
    return out.fromArray(this.trail, ((this.first + i) % TRAIL) * 3);
  }
  /** Lays the marks of a path that has been changed one step apart again. As it gets shorter, more of the body is drawn up out
      of the lava. */
  private space() {
    const n = this.trail,
      q = this.slack,
      at = _a.fromArray(q, 0);
    let k = 1;
    at.toArray(n, this.first * 3);
    for (let i = 1; i < TRAIL; i++) {
      let left = STEP;
      while (k < TRAIL) {
        const d = at.distanceTo(_b.fromArray(q, k * 3));
        if (d >= left) break;
        at.copy(_b);
        left -= d;
        k++;
      }
      if (k < TRAIL) at.lerp(_b, left / at.distanceTo(_b));
      else at.y -= left; // past the end: on down into the lava
      at.toArray(n, ((this.first + i) % TRAIL) * 3);
    }
  }
  /** Out of the lava and up to its full height: on to whatever it came up to do. */
  private risen(skiff: PlayerSkiff) {
    if (this.phase === 'rise') {
      this.phase = 'fight';
      this.audio.song(false);
    }
    const s = skiff.mark;
    if (this.plan[0] === 'hunt') {
      // a breach: it spits at you from the top of its leap and falls back into the lava beyond you
      this.plan.shift();
      this.face.copy(_a.copy(s).sub(this.pos).normalize());
      this.mouth.copy(this.pos).addScaledVector(this.face, 14);
      if (this.pos.distanceTo(s) < 140 && this.world.sight(this.pos, s)) this.volley(skiff, this.rage ? 3 : 1);
      this.ahead(_a.copy(s).sub(this.pos).setY(0).normalize());
      this.to('dive');
      return;
    }
    // the head comes to rest high and forward, so the neck curves up behind it
    _a.set(s.x - this.spot.x, 0, s.z - this.spot.z).setLength(17);
    this.perch.set(this.spot.x + _a.x, Math.min(this.pos.y + 9, this.world.lid - 9), this.spot.z + _a.z);
    const near = this.rock(this.perch, _b);
    if (near < 9) this.perch.addScaledVector(_b, 9 - near);
    this.gap = 1.1;
    this.move = null;
    this.to('rear');
  }
  /** Plans a flight: either a wide loop round you, or a longer one round the arena that passes beside you on the way. */
  private chart(skiff: PlayerSkiff) {
    const s = skiff.mark,
      p = this.pos,
      turn = Math.random() < 0.5 ? 1 : -1,
      loop = Math.random() < 0.55,
      cx = loop ? s.x : 0,
      cz = loop ? s.z : CFG.middle,
      from = Math.atan2(p.z - cz, p.x - cx),
      R = loop ? rand(50, 62) : rand(125, 165),
      add = (x: number, z: number) => {
        // kept inside the walls, and level with where you fly
        const out = Math.hypot(x, z - CFG.middle),
          k = Math.min(1, (CFG.bounds - 60) / (out || 1));
        this.tour[this.tourN++].set(x * k, clamp(s.y + rand(2, 14), CFG.lavaY + 26, this.world.lid - 16), CFG.middle + (z - CFG.middle) * k);
      };
    this.tourN = this.stop = 0;
    if (!loop) {
      const L = Math.hypot(s.x - p.x, s.z - p.z) || 1;
      add(s.x - ((s.z - p.z) / L) * turn * 32, s.z + ((s.x - p.x) / L) * turn * 32);
    }
    for (let i = 1; i <= (loop ? 4 : 3); i++) add(cx + Math.cos(from + i * turn * (loop ? 1.15 : 0.8)) * R, cz + Math.sin(from + i * turn * (loop ? 1.15 : 0.8)) * R);
    this.choose(skiff, _c.copy(this.tour[this.tourN - 1]), 0, 0);
    this.crossShot = 0;
  }
  /** Off the rock and back into the air, for a short flight past you to the lava. */
  private lift(skiff: PlayerSkiff) {
    this.want.gape = this.fell = this.squatTo = 0;
    if (this.climb !== 'spring') this.chart(skiff);
    this.tourN = 1;
    this.choose(skiff, _c.copy(this.tour[0]), 60, 34);
    this.to('cross');
  }
  /** The push off a pillar: the crouch let go all at once, the wings swept down, and loose rock left falling behind it. */
  private push(skiff: PlayerSkiff, game: GameManager) {
    this.lift(skiff);
    this.speed = 62;
    this.squatV = -9;
    this.flare = -1;
    this.flareT = 0.75;
    for (const l of this.body.legs) this.crumble(l.foot, l.fore ? 16 : 9, 18);
    this.jolt(this.pos, 0.8, game);
  }
  /** Landing: each pair of feet that reaches the ground hits it with the speed of the fall. */
  private strike(dt: number, game: GameManager, v = this.fell) {
    const at = this.struck ? HIND : FORE;
    this.mark(at, _a);
    const h = Math.max(this.world.floor(_a.x, _a.z), CFG.lavaY),
      dry = h > CFG.lavaY + 0.4;
    if (this.above(_a) > 1 + v * dt) return;
    const k = clamp(v / 45, 0.4, 1) * (this.struck ? 0.6 : 1),
      y = h;
    if (!this.struck++) this.rested = 0;
    this.squatV += 13 * k;
    this.grip = Math.max(this.grip, 0.75);
    if (!dry) {
      // into the shallows: lava thrown up instead
      for (let i = 0; i < 30 * k; i++) {
        const a = rand(TAU),
          v = rand(10, 30) * k;
        this.fx.shard(_a.x + Math.cos(a) * 5, y + 1, _a.z + Math.sin(a) * 5, Math.cos(a) * v, rand(18, 44) * k, Math.sin(a) * v, rand(0.9, 1.6), rand(0.8, 2), 2.4, 0.8, 0.16);
      }
      return this.jolt(_a, k, game);
    }
    // dust thrown out low along the ground in a ring, chips of rock over the top of it
    for (let i = 0; i < 34 * k; i++) {
      const a = (i / (34 * k)) * TAU + rand(-0.12, 0.12),
        v = rand(26, 52) * k;
      this.fx.puff(_a.x + Math.cos(a) * 6, y + 2, _a.z + Math.sin(a) * 6, Math.cos(a) * v, rand(3, 13), Math.sin(a) * v, rand(1.1, 2), rand(4, 8) * k, ...DUST);
    }
    this.fx.shock(_a.x, y + 1, _a.z, 40 * k, 0.45, 0.55, 0.34, 0.22);
    for (let i = 0; i < 26 * k; i++) {
      const a = rand(TAU),
        v = rand(8, 24) * k;
      this.fx.shard(_a.x + Math.cos(a) * 5, y + 1, _a.z + Math.sin(a) * 5, Math.cos(a) * v, rand(16, 38) * k, Math.sin(a) * v, rand(1.2, 2.2), rand(0.8, 2.2), ...CHIP);
    }
    this.jolt(_a, k, game);
  }
  /** Rock that comes away from under a claw and falls. */
  private crumble(at: THREE.Vector3, n: number, v: number) {
    for (let i = 0; i < n; i++) {
      this.fx.shard(at.x + rand(-3, 3), at.y + rand(-2, 1), at.z + rand(-3, 3), rand(-v, v) * 0.6, rand(-2, v * 0.6), rand(-v, v) * 0.6, rand(1.4, 2.4), rand(0.6, n > 1 ? 2.6 : 1.1), ...CHIP);
      this.fx.puff(at.x + rand(-3, 3), at.y + rand(-3, 2), at.z + rand(-3, 3), rand(-v, v) * 0.6, rand(-7, 4), rand(-v, v) * 0.6, rand(0.8, 1.6), n > 1 ? rand(3.5, 6.5) : 1.6, ...DUST);
    }
  }
  /** Its weight, heard, and felt through the ship if it is near. */
  private jolt(at: THREE.Vector3, k: number, game: GameManager) {
    this.audio.slam(at.x, at.z);
    game.rig.shake(0.42 * k * (1 - smooth(50, 170, at.distanceTo(game.rig.eye))));
  }
  /** Done up here: it dives back in close by, or flies off across the canyon to other lava. */
  private leave(skiff: PlayerSkiff, cross: boolean) {
    this.move = null;
    this.jet.stop();
    this.reeled = false;
    this.winded = 0;
    this.plan.length = 0;
    this.want.gape = this.want.heat = this.want.pull = 0;
    this.lookRate = 6;
    if (cross) {
      // on foot over the rock as often as not, or by air. The first time is on foot, so that every fight has a climb in it
      if ((!this.climbed || Math.random() < 0.5) && this.scale(skiff)) {
        this.climbed = true;
        return this.to('crawl');
      }
      this.chart(skiff);
      this.to('cross');
      return;
    }
    this.ahead(_a.copy(this.face).setY(0).normalize());
    this.to('dive');
  }
  /** Crescents from the mouth, fanned out and led onto your course. */
  private volley(skiff: PlayerSkiff, n: number) {
    const from = this.mouth;
    this.squad.intercept(from, skiff, 0, _a);
    _a.sub(from);
    for (let i = 0; i < n; i++) {
      _b.copy(_a)
        .applyAxisAngle(UP, (i - (n - 1) / 2) * 0.2)
        .add(from);
      this.squad.launch(from, _b, this.heart, 5, 'fang').v.multiplyScalar(0.6);
    }
    this.audio.spit();
    this.fx.flash(from.x, from.y, from.z, 12, 0.2, 3, 2.7, 2.2);
    this.heat = 1.6;
  }
  /** Flying past: if its nose comes round onto you, it spits once on the way. */
  private strafe(dt: number, skiff: PlayerSkiff) {
    if (this.crossShot < 0) return;
    _a.copy(skiff.mark).sub(this.mouth);
    const d = _a.length();
    if (d < 34 || d > 120 || _a.dot(this.dir) < d * 0.93 || !this.world.sight(this.mouth, skiff.mark)) {
      this.crossShot = 0;
      this.want.gape = this.want.heat = 0;
      return;
    }
    this.crossShot += dt;
    this.want.gape = this.want.heat = 1;
    if (this.crossShot < 0.9) return;
    this.volley(skiff, 3);
    this.crossShot = -1;
    this.want.gape = this.want.heat = 0;
  }
  /** Reared up and facing you: works through what it came up to do. */
  private act(dt: number, skiff: PlayerSkiff, game: GameManager, live: boolean) {
    const w = this.want,
      rage = this.rage,
      s = skiff.mark,
      from = this.mouth;
    if (!live || skiff.dead) {
      w.gape = w.heat = w.pull = 0;
      return;
    }
    if (this.stun > 0) {
      // staggered: whatever it was winding up is lost, and when it comes round it goes under
      this.move = null;
      this.jet.stop();
      this.reeled = true;
      w.gape = 0.5;
      w.heat = w.pull = 0;
      return;
    }
    if (this.reeled || (this.flee && !this.move)) return this.leave(skiff, false);
    if (this.winded > 0) {
      // out of breath: the head sinks, the jaw hangs, and it turns after you only slowly. This is your opening
      this.winded -= dt;
      w.gape = 0.45 + 0.2 * Math.sin(this.modeT * 7);
      w.heat = 0;
      w.pull = 0.15;
      this.lookRate = 0.7;
      if (Math.random() < 0.3) this.fx.puff(from.x, from.y, from.z, this.face.x * 5, 3, this.face.z * 5, rand(0.7, 1.1), rand(1, 1.8), 0.4, 0.34, 0.36);
      if (this.winded <= 0) this.leave(skiff, Math.random() < 0.85);
      return;
    }
    if (!this.move) {
      w.gape = w.heat = w.pull = 0;
      this.lookRate = 3;
      if ((this.gap -= dt) > 0) return;
      let m = this.plan.shift();
      if (!m) {
        this.winded = 3 - rage * 0.4;
        game.serpentWinded();
        return;
      }
      // no room to lunge: rock stands between you
      if (m === 'lunge' && !this.clear(_d.copy(s).sub(this.pos).normalize(), Math.min(45, this.pos.distanceTo(s)))) m = 'spit';
      const d = from.distanceTo(s),
        blind = m !== 'storm' && !this.world.sight(from, s);
      if (d > MOVES[m].reach || blind) {
        // it can't reach you from here, so it comes over, unless you are far off across the canyon: then it lobs
        if (!blind && this.hold > 0 && m !== 'lob') this.plan.unshift('lob');
        else return this.leave(skiff, d < 260);
        return;
      }
      this.move = m;
      this.moveT = 0;
      this.shots = 0;
      game.serpentTip(m);
      if (m === 'breath') this.audio.inhale(1.7);
      if (m === 'lunge') this.audio.shriek();
      if (m === 'storm') this.audio.roar();
      return;
    }
    const T = (this.moveT += dt);
    if (this.move === 'spit') {
      // the jaw drops and the throat lights, then a fan of crescents: once, or twice when it is angry
      const each = 1.8 - rage * 0.1,
        k = T - this.shots * each;
      w.gape = smooth(0, 0.8, k);
      w.heat = smooth(0.1, 1.15, k);
      if (k < 1.15) return;
      this.volley(skiff, rage > 1 ? 5 : 3);
      if (++this.shots >= (rage ? 2 : 1)) this.done(1.3);
    } else if (this.move === 'breath') {
      // a long breath in, with the air streaming into its mouth, and then fire: a ragged cone that swings after you
      // slower than you can fly across it
      const IN = 1.7,
        OUT = 1.9 + rage * 0.25;
      w.gape = 1;
      if (T < IN) {
        w.pull = smooth(0, IN, T) * 0.6;
        w.heat = T / IN;
        this.lookRate = 2.6;
        for (let i = 0; i < 2; i++) {
          _a.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(7).addScaledVector(this.face, rand(10, 22));
          this.fx.spark(from.x + _a.x, from.y + _a.y, from.z + _a.z, -_a.x * 2.6, -_a.y * 2.6, -_a.z * 2.6, 0.36, 0.12, 2.6, 1.7, 0.9, 0, 0.2);
        }
        return;
      }
      if (T - dt < IN) {
        this.audio.breath(OUT);
        this.jet.start(this.face, MOVES.breath.reach, 120, 0.105, false);
      }
      const B = T - IN;
      w.pull = -0.25;
      w.heat = 1.5;
      this.lookRate = 0.24 + rage * 0.05;
      const F = this.face,
        reach = Math.min(MOVES.breath.reach, B * 120);
      for (this.puffT += dt * 24; this.puffT > 1; this.puffT--) {
        const f = this.flames[this.flameHead++ % FLAMES],
          v = rand(74, 96);
        f.v.set(F.x * v + rand(-10, 10), F.y * v + rand(-10, 10), F.z * v + rand(-10, 10));
        f.p.position.copy(from);
        f.p.rotation.set(rand(TAU), rand(TAU), 0);
        f.t = f.life = rand(0.85, 1.15);
        f.size = rand(1.4, 3);
        f.spin = rand(-7, 7);
        this.fx.spark(from.x, from.y, from.z, f.v.x * 1.1, f.v.y * 1.1, f.v.z * 1.1, 0.6, rand(0.1, 0.22), 3.4, 1.9, 0.6, -7, 0.5);
      }
      if (Math.random() < 0.35) {
        const at = rand(0.3, 0.9) * reach;
        this.fx.puff(from.x + F.x * at, from.y + F.y * at, from.z + F.z * at, F.x * 12, rand(4, 9), F.z * 12, rand(0.7, 1.2), rand(1.6, 3), 0.22, 0.1, 0.08);
      }
      _a.copy(skiff.pos).sub(from);
      const along = _a.dot(F),
        off = Math.sqrt(Math.max(0, _a.lengthSq() - along * along));
      if (along > 3 && along < reach && off < 2.4 + along * 0.11 && !skiff.phased && this.world.sight(from, skiff.pos)) game.scorch(from, 6, 22, 8);
      if (B > OUT) {
        this.jet.stop();
        this.done(1.4);
      }
    } else if (this.move === 'lob' || this.move === 'storm') {
      // head back, and gobs of lava coughed up into the air to fall where you are going. A storm is the same thrown wide:
      // half a dozen or more, all round you
      const storm = this.move === 'storm',
        W = storm ? 1.8 : 1.2,
        each = storm ? 0.5 : 0.75,
        n = storm ? 6 + rage : 2 + rage,
        k = (T - W) / each - this.shots;
      w.pull = 0.35;
      w.gape = T < W ? smooth(0, W, T) : 0.45 + 0.55 * smooth(-0.6, 0, k);
      w.heat = w.gape;
      if (T < W || k < 0) return;
      const direct = storm ? this.shots % 3 === 0 : !this.shots,
        a = rand(TAU),
        r = direct ? 0 : storm ? rand(12, 48) : rand(9, 20),
        lead = clamp(from.distanceTo(s) / 60, 0.8, 2.2);
      this.hurl(s.x + skiff.markV.x * lead + Math.cos(a) * r, s.z + skiff.markV.z * lead + Math.sin(a) * r, s.y);
      if (++this.shots >= n) this.done(1.4);
    } else if (this.move === 'lunge') {
      // the head draws back, jaw wide, and then it comes straight for where you are
      const W = 1.7 - rage * 0.1;
      w.gape = 1;
      w.pull = smooth(0, W * 0.8, T);
      w.heat = 0.4;
      this.lookRate = 4;
      if (T < W) return;
      _a.copy(s).addScaledVector(skiff.markV, 0.15).sub(this.pos);
      const d = _a.length();
      _a.multiplyScalar(1 / d);
      this.aim.copy(this.pos).addScaledVector(_a, d + 46);
      this.aim.y = clamp(this.aim.y, CFG.lavaY + 9, this.world.lid - 8);
      this.dir.copy(_a);
      this.move = null;
      this.plan.length = 0;
      this.bit = false;
      w.pull = -0.4;
      this.speed = 40;
      this.audio.roar();
      this.to('lunge');
    }
  }
  private done(gap: number) {
    this.move = null;
    this.gap = gap;
  }
  /** Coughs one gob of lava out of the mouth, to come down at a spot on the ground. */
  private hurl(x: number, z: number, near: number) {
    const g = this.gobs.find(q => q.t < 0 && q.burn <= 0) ?? this.gobs.find(q => q.t < 0);
    if (!g) return;
    const from = this.mouth,
      y = this.world.ground(x, z, near + 6),
      flat = Math.hypot(x - from.x, z - from.z),
      time = clamp(flat / 36, 2.2, 4);
    g.p.copy(from);
    g.to.set(x, y, z);
    g.v.set((x - from.x) / time, (y - from.y) / time + 0.5 * FALL * time, (z - from.z) / time);
    g.t = 0;
    g.air = time;
    g.burn = 0;
    this.heat = 1.6;
    this.audio.hurl();
    this.fx.flash(from.x, from.y, from.z, 8, 0.18, 3.2, 1.6, 0.5);
  }
  /** The fire in the air: each flame leaves the mouth small and yellow, swells as it flies, and dies dark red. */
  private burn(dt: number, lens: THREE.Vector3) {
    for (const f of this.flames) {
      if (f.t <= 0) continue;
      f.t -= dt;
      // close to the lens they shrink away, so the fire never hides the ship or the way out
      const k = clamp(1 - f.t / f.life, 0, 1),
        size = f.size * (0.2 + 0.8 * k) * (1 - smooth(0.75, 1, k)) * smooth(9, 26, f.p.position.distanceTo(lens));
      f.p.visible = f.t > 0;
      f.v.multiplyScalar(1 - 0.35 * dt);
      f.v.y += 7 * dt;
      f.p.position.addScaledVector(f.v, dt);
      // a tongue of fire lies along the way it flies, turning about its own length, and draws out as it goes
      f.p.quaternion.setFromUnitVectors(UP, _c.copy(f.v).normalize()).multiply(_q.setFromAxisAngle(UP, f.spin * f.t));
      f.p.scale.set(size * 0.62, size * (1.5 + 0.9 * k), size * 0.62);
      f.p.tint.setRGB(lerp(3.4, 0.9, k), lerp(2.3, 0.07, smooth(0, 0.8, k)), lerp(0.9, 0.03, smooth(0, 0.4, k)));
    }
  }
  /** Lava in the air, the rings on the ground that say where it will land, and the puddles it leaves burning. */
  private rain(dt: number, skiff: PlayerSkiff, game: GameManager, live: boolean) {
    const s = skiff.pos;
    for (const g of this.gobs) {
      const [b0, b1, b2] = g.beads;
      b0.visible = b1.visible = b2.visible = g.t >= 0;
      const mark = g.seal.data.aSeal;
      g.seal.visible = g.t >= 0 || g.burn > 0;
      g.seal.position.set(g.to.x, g.to.y + 0.7, g.to.z);
      g.seal.scale.setScalar(SPLASH);
      mark[1] = g.t < 0 ? clamp(g.burn / BURN, 0, 1) : 0;
      if (g.burn > 0) {
        // what is left of it burns on the ground: stay out of the flames
        g.burn -= dt;
        if (Math.random() < 0.55) {
          const a = rand(TAU),
            r = Math.sqrt(Math.random()) * SPLASH;
          this.fx.spark(g.to.x + Math.cos(a) * r, g.to.y + 0.4, g.to.z + Math.sin(a) * r, 0, rand(9, 20), 0, rand(0.35, 0.6), rand(0.3, 0.6), 3.2, 1.3, 0.3, -6, 1.2);
        }
        if (live && !skiff.phased && Math.hypot(s.x - g.to.x, s.z - g.to.z) < SPLASH && s.y > g.to.y - 3 && s.y < g.to.y + 11) game.scorch(g.to, 4, 12, 14);
      }
      if (g.t < 0) continue;
      g.t += dt;
      g.v.y -= FALL * dt;
      g.p.addScaledVector(g.v, dt);
      // a string of three beads, the big one leading
      const sp = g.v.length() || 1,
        wob = 1 + Math.sin(g.t * 17) * 0.12;
      b0.position.copy(g.p);
      b0.scale.set(2.1 * wob, 2.1 / wob, 2.1 * wob);
      b1.position.copy(g.p).addScaledVector(g.v, -3.3 / sp);
      b1.scale.setScalar(1.3);
      b2.position.copy(g.p).addScaledVector(g.v, -5.6 / sp);
      b2.scale.setScalar(0.75);
      b0.tint.setRGB(3.4, 1.5, 0.35);
      b1.tint.setRGB(3, 0.9, 0.2);
      b2.tint.setRGB(2.4, 0.5, 0.12);
      if (Math.random() < 0.5) this.fx.puff(g.p.x, g.p.y, g.p.z, 0, 2, 0, rand(0.5, 0.9), rand(0.8, 1.4), 0.2, 0.1, 0.08);
      // the ring that warns of it, closing in as it falls: the mark on the ground, and sparks for where the ground hides it
      mark[0] = clamp(g.t / g.air, 0, 1);
      const a = rand(TAU),
        left = Math.max(0, (g.p.y - g.to.y) / 60),
        R = SPLASH * (1 + Math.min(1, left) * 0.8);
      this.fx.spark(g.to.x + Math.cos(a) * R, g.to.y + 0.8, g.to.z + Math.sin(a) * R, -Math.sin(a) * 5, 0.5, Math.cos(a) * 5, 0.3, 0.22, 3.4, 1.1, 0.25, 0, 0);
      if (g.t > 0.25 && (g.p.y < g.to.y + 1 || this.world.solid(g.p.x, g.p.y, g.p.z) || g.t > 6)) {
        g.t = -1;
        g.burn = this.phase === 'fight' ? BURN : 0;
        g.to.set(g.p.x, Math.max(g.p.y, g.to.y), g.p.z);
        this.audio.splat();
        this.fx.shock(g.to.x, g.to.y + 1, g.to.z, SPLASH * 2.3, 0.45, 3.2, 1.2, 0.3);
        for (let i = 0; i < 26; i++) {
          const q = rand(TAU),
            v = rand(5, 22);
          this.fx.spark(g.to.x, g.to.y + 1, g.to.z, Math.cos(q) * v, rand(10, 34), Math.sin(q) * v, rand(0.5, 1.1), rand(0.16, 0.4), 3.4, 1.4, 0.3, 30, 0.8);
        }
        if (live && !skiff.phased && s.distanceTo(g.to) < SPLASH + 1.5) game.scorch(g.to, 8, 26, 20);
      }
    }
  }
  private splash(p: THREE.Vector3, k: number) {
    this.audio.boom(p.x, p.z);
    this.fx.shock(p.x, CFG.lavaY + 2, p.z, 40 * k, 0.9, 3.4, 1.4, 0.4);
    this.drops.crown(p.x, p.z, k);
    for (let i = 0; i < 40 * k; i++) {
      const a = rand(TAU),
        v = rand(6, 30);
      this.fx.spark(
        p.x + Math.cos(a) * 4,
        CFG.lavaY + 1,
        p.z + Math.sin(a) * 4,
        Math.cos(a) * v,
        rand(18, 66) * k,
        Math.sin(a) * v,
        rand(0.7, 1.6),
        rand(0.14, 0.36),
        4,
        1.6,
        0.4,
        30,
        1,
      );
    }
  }
  /** Where the body is, a distance behind the nose. */
  private along(d: number, out: THREE.Vector3) {
    const n = this.trail;
    out.fromArray(n, this.first * 3);
    const lead = out.distanceTo(this.pos);
    if (d < lead) return out.lerp(this.pos, 1 - d / lead);
    const q = (d - lead) / STEP,
      i = Math.min(TRAIL - 2, Math.floor(q));
    out.fromArray(n, ((this.first + i) % TRAIL) * 3);
    return out.lerp(_c.fromArray(n, ((this.first + i + 1) % TRAIL) * 3), Math.min(1, q - i));
  }
  /** Turns the head: along its flight, or onto you while it is reared up. A lob looks up, over your head. */
  private look(dt: number, skiff: PlayerSkiff) {
    const rear = this.mode === 'rear' && this.active;
    let rate = 7;
    if (rear) {
      _a.copy(skiff.mark).sub(this.mouth).normalize();
      if (this.move === 'lob') _a.setY(_a.y + 0.9).normalize();
      else if (this.move === 'storm') _a.multiplyScalar(0.3).setY(1).normalize();
      if (this.stun > 0) _a.setY(_a.y - 0.8).normalize();
      rate = this.lookRate;
    } else if (this.mode === 'crawl' && this.climb === 'top') {
      _a.copy(skiff.mark).sub(this.pos).normalize();
      rate = 2.4;
    } else if (this.mode === 'crawl' && this.climb === 'drop') {
      _a.set(this.dir.x, this.fell ? -0.35 : -0.75, this.dir.z).normalize();
      rate = 4;
    } else if (this.mode === 'crawl' && this.climb === 'spring') {
      _a.copy(this.aim).setY(-0.1).normalize();
      rate = 5;
    } else if (this.helpT >= 0) {
      // the head comes round onto the Warden, wherever the body is going
      _a.copy(this.ally).sub(this.pos).normalize();
      rate = 2.6;
    } else if (this.mode === 'exit') {
      // the head goes up and back as the collar bursts, and then comes round slowly onto its way
      const go = this.t - AWAKE;
      if (go < 0) _a.copy(this.face).setY(0).normalize().setY(0.32).normalize();
      else _a.copy(this.dir);
      rate = go < 0 ? 1.4 : lerp(1.2, 7, smooth(0, 1.6, go));
    } else _a.copy(this.dir);
    swing(this.face, _a, rate, this.glance, dt);
    this.reared = damp(this.reared, rear ? 1 : 0, 2.5, dt);
    const w = this.want,
      off = !rear && this.mode !== 'cross' && this.mode !== 'crawl' && this.mode !== 'lunge';
    const aid = this.helpT < 0 ? 0 : smooth(0, 1.2, this.helpT);
    this.gape = damp(this.gape, aid || (off ? 0 : this.mode === 'lunge' ? 1 : w.gape), 9, dt);
    this.heat = damp(this.heat, aid || (off ? 0 : w.heat), 7, dt);
    this.pull = damp(this.pull, rear ? w.pull : 0, 6, dt);
  }
  private pose(dt: number) {
    const T = TIME.value,
      free = this.phase === 'free' || this.phase === 'leaving',
      quake = this.stun > 0 ? Math.sin(T * 45) * 0.3 : 0,
      F = this.face,
      // reared up, the head and neck sway from side to side, and draw back before a strike
      side = _d.set(F.z, 0, -F.x).normalize(),
      sway = (i: number, out: THREE.Vector3) => {
        const k = this.reared * Math.max(0, 1 - i / 8);
        return out
          .addScaledVector(side, Math.sin(T * 1.15 - i * 0.4) * 3.4 * k)
          .addScaledVector(F, -this.pull * 8 * k)
          .setY(out.y + Math.sin(T * 1.9 - i * 0.4) * 1.1 * k + this.pull * 3 * k);
      };
    // on foot it carries its head up off the rock
    sway(0, this.head.position.copy(this.pos)).addScaledVector(this.out, 3.2 * this.grip);
    this.head.position.y += quake;
    // in a crouch the neck is drawn back and down
    if (this.squat) this.head.position.addScaledVector(_a.copy(this.segs[4].position).sub(this.head.position).normalize(), this.squat * 9).y -= this.squat * (this.climb === 'spring' ? 2 : 6);
    // it leans into a turn, the more the harder it turns
    this.bank = damp(this.bank, this.mode === 'rear' || this.mode === 'crawl' ? 0 : clamp(_a.crossVectors(this.wasDir, this.dir).y / Math.max(dt, 1e-3), -1.1, 1.1) * -0.85, 2.2, dt);
    this.wasDir.copy(this.dir);
    this.body.face(F, this.bank, dt, this.out);
    this.head.scale.setScalar(HEAD);
    this.mouth.set(0, -1.1, 8.6).multiplyScalar(HEAD).applyQuaternion(this.head.quaternion).add(this.head.position);
    const fire = this.heat;
    this.throat.visible = fire > 0.04;
    this.throat.scale.set(1.5 * Math.min(1, fire * 2), 0.85 * Math.min(1.4, fire * 1.5), 3);
    if (free) this.throat.tint.setRGB(0.6 * fire, 2.6 * fire, 2.7 * fire);
    else this.throat.tint.setRGB(3.6 * fire, 1.5 * fire, 0.4 * fire);
    this.heart.hit = damp(this.heart.hit, 0, 9, dt);
    this.drape(dt, sway);
    for (let i = 0; i < 4; i++) {
      const c = this.plates[i];
      c.hit = damp(c.hit, 0, 9, dt);
      c.pos.copy(this.segs[HELD[i]].position);
      c.alive = this.phase === 'fight' && c.hp > 0 && c.pos.y > CFG.lavaY + 1;
    }
    const k = this.bearing;
    k.mode = this.mode;
    k.grip = this.grip;
    k.top = this.mode === 'crawl' && (this.climb === 'top' || this.climb === 'spring');
    k.flare = this.flare;
    k.reach = this.mode === 'crawl' && !this.struck && (this.climb === 'drop' || this.climb === 'walk' || this.climb === 'up');
    k.gape = this.gape;
    k.heat = this.heat;
    k.pull = this.pull;
    k.storm = this.move === 'storm';
    k.stunned = this.stun > 0;
    k.winded = this.winded > 0;
    k.free = free;
    k.rage = this.rage;
    k.hurt = this.heart.hit;
    this.body.update(dt, k);
    this.heart.pos.copy(this.body.nape);
    this.heart.alive = this.phase === 'fight' && this.heart.hp > 0 && this.pos.y > CFG.lavaY + 1;
  }
  /** Lays the body out behind the head. It follows where the head has been, but not like a train on rails: corners are rounded
      off, the neck arches down to the chest, a wave runs back along it as it swims, each part leans where the head leaned,
      the wingbeat lifts it, and its own weight carries it wide of a turn, the tail most of all. */
  private drape(dt: number, sway: (i: number, out: THREE.Vector3) => THREE.Vector3) {
    const L = this.line,
      mode = this.mode,
      calm = mode === 'rear' || mode === 'rise';
    this.flow = damp(this.flow, calm ? 0.25 : mode === 'crawl' ? lerp(1, 0.3, this.grip) : mode === 'lunge' ? 0.3 : mode === 'dive' ? 0.6 : this.stun > 0 ? 0.3 : 1, 1.4, dt);
    this.swum += dt * (0.8 + this.speed * 0.088);
    L[0].copy(this.head.position);
    for (let i = 0; i <= SEGS; i++) {
      const d = 6.4 + i * GAP,
        e = 2 + 1.2 * smooth(0, 4, i) + 2.8 * smooth(4, 14, i),
        p = L[i + 1].set(0, 0, 0);
      for (let q = -2; q <= 2; q++) p.addScaledVector(this.along(d + q * e, _b), (3 - Math.abs(q)) / 9);
    }
    // which way its back faces, part by part. Each keeps its own from frame to frame and eases toward level, leaning as the
    // head leaned there, wherever it isn't upright; and none may twist far from the one before it
    const lead = _up.copy(this.body.crown);
    for (let i = 0; i <= SEGS; i++) {
      const z = _b.subVectors(L[i], L[Math.min(i + 2, SEGS + 1)]).normalize(),
        n = this.backs[i];
      lead.addScaledVector(z, -lead.dot(z)).normalize();
      if (!this.settled) n.copy(lead);
      n.addScaledVector(z, -n.dot(z));
      if (n.lengthSq() < 1e-4) n.copy(lead);
      n.normalize();
      _a.fromArray(this.outs, ((this.first + Math.min(TRAIL - 1, Math.round((6.4 + i * GAP) / STEP))) % TRAIL) * 3);
      _a.addScaledVector(z, -_a.dot(z));
      const flat = _a.length();
      if (flat > 0.05) {
        _a.multiplyScalar(1 / flat).applyAxisAngle(z, this.lean(6.4 + i * GAP));
        n.applyAxisAngle(z, Math.atan2(_c.crossVectors(n, _a).dot(z), n.dot(_a)) * (1 - Math.exp(-(3 + 3 * this.grip) * flat * dt)));
      }
      const twist = Math.atan2(_c.crossVectors(lead, n).dot(z), lead.dot(n)),
        most = i ? 0.3 : 0.5;
      if (Math.abs(twist) > most) n.copy(lead).applyAxisAngle(z, clamp(twist, -most, most));
      lead.copy(n);
    }
    for (let i = 0; i <= SEGS; i++) {
      const p = L[i + 1],
        n = this.backs[i],
        z = _b.subVectors(L[i], L[Math.min(i + 2, SEGS + 1)]).normalize(),
        a = this.flow * (0.25 + 3.4 * smooth(1, SEGS, i)),
        at = this.swum - i * 0.36,
        arch = this.flow * -4.6 * smooth(0, 5, i) * lerp(1, 0.35, smooth(8, SEGS, i));
      _c.crossVectors(n, z);
      sway(i + 1, p);
      p.addScaledVector(this.out, 3.2 * this.grip * Math.max(0, 1 - (i + 1) / 6) ** 2);
      p.addScaledVector(_c, Math.sin(at) * a).addScaledVector(n, Math.sin(at + 1.2) * a * 0.6 + arch * (1 - this.grip) + this.body.bob(i));
    }
    const foot = mode === 'crawl' && this.climb !== 'land' ? this.grip : 0;
    // its weight: what is thrown off the line swings back to it, loosely at the tail
    for (let i = 0; i <= SEGS; i++) {
      const p = L[i + 1],
        o = this.off[i],
        v = this.offV[i];
      if (!this.settled || p.distanceToSquared(this.was[i]) > 400) {
        o.set(0, 0, 0);
        v.set(0, 0, 0);
        this.went[i].set(0, 0, 0);
      } else if (dt) {
        const k = lerp(11, 3.6, smooth(0, SEGS, i));
        _a.subVectors(p, this.was[i]).multiplyScalar(1 / dt); // how fast the line itself moves here
        _c.copy(this.went[i]);
        this.went[i].lerp(_a, 1 - Math.exp(-14 * dt));
        _c.sub(this.went[i]).clampLength(0, 90 * dt);
        if (this.wet) _c.multiplyScalar(0.2); // lava holds it
        v.add(_c).addScaledVector(o, -k * k * dt).multiplyScalar(Math.exp(-1.15 * k * dt));
        o.addScaledVector(v, dt).clampLength(0, 7);
      }
      this.was[i].copy(p);
      p.add(o);
      // a crouch draws the front of it back along itself, toward its hips
      if (this.squat && i < HIPS) p.addScaledVector(_a.subVectors(L[HIPS + 1], p).normalize(), this.squat * 9 * (1 - i / HIPS));
      // and rock is solid: no part of it goes through. On foot its back is carried level over the rock, close to it, and its
      // tail lies along it
      const push = this.shove[i],
        // near a shore it keeps clear of the bank even while it is still in the lava, or it would come up through the ground
        wade = mode === 'crawl' ? smooth(CFG.lavaY - 12, CFG.lavaY - 4, p.y) : 1,
        d = p.y > CFG.lavaY - (mode === 'crawl' ? 12 : 1) && p.y < this.world.lid + 10 ? (foot ? this.slope(p, _a) : this.rock(p, _a)) : 99,
        room = 3.1 * girth(i),
        walk = i < 3 ? 0 : lerp(BACK + STAND * smooth(0.5, 0.85, _a.y) - 3.2 * this.squat, 2.2 * girth(i) + 0.4, smooth(12, 17, i)),
        hold = foot * smooth(walk + 12, walk + 5, d) * smooth(2, 5, i);
      if (!this.settled) push.set(0, 0, 0);
      push.lerp(_a.multiplyScalar(((d < room ? room - d : 0) * (1 - hold) + (walk - d) * hold) * smooth(-14, -6, d) * wade), dt ? 1 - Math.exp(-14 * dt) : 1);
      p.add(push);
    }
    this.settled = true;
    for (let i = 0; i < SEGS; i++) {
      this.segs[i].position.copy(L[i + 1]);
      const z = _a.subVectors(L[i], L[i + 2]),
        far = z.length() / (i ? 2 : 1.7);
      this.body.frame(i, z.normalize(), this.backs[i], far);
    }
  }
  /** How far it leaned as it passed the place a distance behind the nose. */
  private lean(d: number) {
    return this.leans[(this.first + Math.min(TRAIL - 1, Math.round(d / STEP))) % TRAIL];
  }
  /** Free, and on your side: during the last stand it circles far outside the fight, and every so often it turns its head,
      draws a breath and sends a long stream of sky light across into the Warden's core. */
  private help(dt: number, game: GameManager, live: boolean) {
    const w = game.warden,
      on = live && w.phase === 'last' && w.core.alive;
    this.ally.copy(w.home);
    if (this.helpT >= 0) {
      // a breath in, the stream, and the blow when it lands
      const was = this.helpT,
        IN = 1.5,
        there = IN + this.pos.distanceTo(w.home) / 300;
      this.helpT += dt;
      if (was < IN && this.helpT >= IN) {
        this.jet.start(this.face, Math.min(FAR, this.mouth.distanceTo(w.home)), 300, 0.02, true);
        this.audio.song(true);
      }
      if (was < there && this.helpT >= there && on) {
        this.fx.flash(w.home.x, w.home.y, w.home.z, 15, 0.25, 0.7, 2.6, 2.4);
        game.allyStrike();
      }
      if (this.helpT > there + 1 || !on) {
        this.jet.stop();
        this.strikeT = 9 - this.helpT; // one blow every nine seconds
        this.helpT = -1;
      }
      return;
    }
    if (!on) return;
    this.strikeT -= dt;
    if (this.strikeT > 0 || this.pos.distanceTo(w.home) > FAR - 10) return;
    this.helpT = 0;
  }
}
