/* SKYHENGE GUARDIANS / keeper.ts
   The Sky Dragon: the old dragon that guards the sky, older than the islands, shackled in corrupted crystal and made to hold the
   clouds shut. This file is its mind: where it goes and what it does there. dragon.ts turns that into a moving body.

   It is always either at a place or on its way to one. A place is the air over the lava it came up through, or one of its
   roosts; there it faces you and attacks from its mouth, gets its breath back, and leaves. A way is one smooth course
   settled before it sets off (course.ts) and always flown to its end, so it is never caught between two minds. What it does and
   where it goes next are drawn at random, so no two fights run alike. Break its four shackles, then the crystal at its nape, and
   it goes free: it flies up through the volcano (uprush.ts), circles the islands, and comes back for the last fight. */
import * as THREE from 'three';
import { CFG, TAU, clamp, damp, lerp, rand, smooth } from './config';
import { Course, judge } from './course';
import { Crags, STAND } from './crags';
import { Dragon, drive, turned } from './dragon';
import { DragonDay } from './dragonday';
import { Drift, Spring, Turn } from './follow';
import { BED, ISLANDS, LAIRS, PORTALS, REACHES } from './layout';
import { PEAK } from './peak';
import { Regard } from './regard';
import { Drops, Jet, Seals, Tails, Walls, molten } from './dragonfire';
import { HELD } from './shackles';
import { Surge } from './surge';
import { TIME } from './textures';
import { Uprush } from './uprush';
import { PropBatch } from './world';
import type { AudioEngine } from './audio';
import type { Pool, Top } from './crags';
import type { Leg } from './dragon';
import type { End, Errand } from './dragonday';
import type { PlayerSkiff, SentinelSquad } from './entities';
import type { GameManager } from './main';
import type { BossPart } from './types';
import type { Ribbons } from './salvo';
import type { Prop, VFXPool, WorldBuilder } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  _a = V(),
  _b = V(),
  _c = V(),
  _d = V(),
  _n = V(),
  _q = new THREE.Quaternion(),
  UP = V(0, 1, 0);
/** Home, how long after you come it opens its wings and roars. */
const ROAR = 2.6;
/** How long it opens itself out before it goes, once it is free. */
const AWAKE = 2.3;
/** How far from where it went under it comes up again, at the least. */
const SWIM = 110;
/** On its feet: half of how far its hips are behind its chest, how far up the ladder its chest is when it takes hold of a wall,
    how fast it walks, and how long it crouches before it springs off. */
const HALF = 9.5,
  HAUNCH = 9, // how far behind that its back legs hang, which go down when it rears
  HOLD_AT = 26,
  WALK = 10,
  CROUCH = 0.95;
/** Lying down, how high its chest and its hips are carried: its belly just touches. */
const LYING = { chest: 8.6, hips: 8.9 } as const;
/** Flying with you: how far ahead of you and to one side it keeps, how near you have to come for that, how long it stays, and how long until it
    will again. */
const LEAD = 68,
  ABREAST = 27,
  JOIN = 105,
  // places in the picture for it, as how far to its side and how high over you
  SPOTS = [
    [1, 14],
    [1, 34],
    [0, 38],
    [-1, 34],
    [-1, 14],
    [1, -18],
  ] as const,
  WITH = 24,
  APART = 34;
/** What it does on its wings at home, and for how long: over the volcano, before a portal, by the ships, and wet from the lava. */
const HANG = { stoke: 8.5, light: 7.5, look: 7, shake: 3.6 } as const;
/** Dust and broken rock off the canyon's pillars and floor: lighter than the rock itself, or it can't be seen against it. */
const DUST = [0.86, 0.66, 0.44] as const,
  CHIP = [0.62, 0.26, 0.2] as const;

/** Places: 'under' the lava, 'hold' in the air over it, 'stand' on rock. Ways between them: the rest. */
type Mode = 'under' | 'rise' | 'hold' | 'cross' | 'lunge' | 'breach' | 'dive' | 'land' | 'climb' | 'stand' | 'spring' | 'exit' | 'roam' | 'beside' | 'leap' | 'mired' | 'slam';
/** What it can do once it is up. 'hunt' and 'storm' are the specials. A 'leap' starts under the lava, and a 'wave' needs lava to drop on to. */
export type DragonMove = 'spit' | 'breath' | 'lob' | 'lunge' | 'hunt' | 'storm' | 'scythe' | 'leap' | 'wave';

/** For each move: how far off it likes to come up, how high over the lava it holds its chest, and how far the attack reaches. */
const MOVES: Record<DragonMove, { want: number; high: number; reach: number }> = {
  spit: { want: 96, high: 34, reach: 150 },
  breath: { want: 90, high: 30, reach: 92 },
  lob: { want: 108, high: 38, reach: 420 },
  lunge: { want: 104, high: 32, reach: 135 },
  hunt: { want: 0, high: 46, reach: 999 },
  storm: { want: 112, high: 42, reach: 999 },
  scythe: { want: 92, high: 31, reach: 105 },
  leap: { want: 80, high: 16, reach: 999 },
  wave: { want: 84, high: 40, reach: 130 },
};
/** How near it has to be for some of its attacks. It sweeps in to there on its wings, at `pace` and for `last` seconds at most, and strikes;
    between attacks it keeps its distance, backing off at `back` from `far`, and from `full` at full speed. */
const CLOSE: Partial<Record<DragonMove, number>> = { spit: 84, breath: 66, scythe: 72 },
  ROOM = { far: 92, full: 62, back: 26, pace: 52, last: 1.5 } as const;
/** How fast it comes round in the air, in radians a second: as a rule, when it means to strike, once it has had you behind it for `patience` seconds,
    and out of breath. It strikes at nobody further round than `aim`, except with what comes down from above or goes out all round it. */
const TURN = { slow: 0.45, keen: 0.75, whirl: 1.6, spent: 0.25, aim: 1.4, patience: 3 } as const,
  ROUND: readonly DragonMove[] = ['storm', 'wave', 'lob'];
/** Its breath swung across you: how far to either side of you it starts and ends, how long it draws breath, and how long each swing takes. */
const SWEEP = { arc: 1, breath: 1.5, swing: 1.9, turn: 0.55, pace: 170 } as const;
/** The wave it throws up by dropping on to the lava: how high it stands, how fast it rolls and how far. */
const WAVE = { high: 30, pace: 46, far: 150 } as const;
/** Stuck in the crust after a leap that missed, and after one that didn't; and how high its chest is held there. */
const STUCK = { miss: 4.6, hit: 1.2, high: 7 } as const;
/** How fast it goes in the fight, where every move is a blow: up out of the lava, down into it, from place to place, and how hard it stops. */
const FIERCE = { rise: 60, dive: 68, cross: 40, brake: 90, poise: 3.2 } as const;
/** As high as the tip of its crystal and the top of its head may come in the fight: the clouds hang in rags to a little above this. */
const ROOF = CFG.seaY - 13;
/** Somewhere to end a flight. */
type Site = { kind: 'lava'; pool: Pool } | { kind: 'top'; top: Top } | { kind: 'wall'; top: Top; side: THREE.Vector3; ladder: Course } | Exclude<End, { kind: 'top' }>;
/** Lobbed lava: how many gobs can be in the air, how hard they fall, how wide each lands and how long it burns there. */
const GOBS = 12,
  FALL = 30,
  SPLASH = 9,
  BURN = 4.2;
/** How wide a fireball is, how many lumps of lava can be in the air, and how far its light reaches in the last fight, which it
    joins from well outside it. */
const BALL = 2.7,
  LUMPS = 96,
  FAR = 260;
/** Where that tighter circle comes by a portal, and rises over it: which way it is from the middle. */
const OVER = (([x, z]) => Math.atan2(z + 17, x))(ISLANDS[PORTALS[3].isle]);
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
  readonly ball: Prop;
  readonly tail: Prop;
  /** Its mark on the ground, and the flames that stand round where it lands. */
  readonly seal: Prop;
  readonly wall: Prop;
  readonly pillar: Prop;
  puff: number;
  roll: number;
}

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

/** How far round it looks to either side, and from how far round you are behind it. */
const NAPE = 1.55,
  BEHIND = 2.5;
const flat = (yaw: number, out: THREE.Vector3) => out.set(Math.sin(yaw), 0, Math.cos(yaw)),
  bearing = (v: THREE.Vector3) => Math.atan2(v.x, v.z),
  apart = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export class SkyDragon {
  readonly plates: BossPart[];
  readonly heart: BossPart;
  readonly targets: BossPart[];
  readonly body: Dragon;
  /** Everything it asks of its body. */
  readonly k = drive();
  /** Where its chest is: the rest of it is worked out from there. */
  readonly pos = this.k.at;
  private readonly crags: Crags;
  private readonly throat: Prop;
  /** The fireball it is gathering between its jaws. */
  private readonly coal: Prop;
  private readonly gobs: Gob[];
  private readonly jet: Jet;
  /** Seconds until its fire flickers again on what is near it. */
  private glare = 0;
  private readonly seals: Seals;
  private readonly drops: Drops;
  /** What it does to the lava. */
  private readonly surge: Surge;
  /** The wave it has thrown up: where from, how far out it has got (0 for none), and whether it has already caught you. */
  private readonly tide = { x: 0, z: 0, r: 0, hit: false };
  /** Where its breath is pointed while it swings it across: the bearing and the slope to where you were, and which side it started from. */
  private readonly slash = V();
  private readonly mark = { yaw: 0, slope: 0, side: 1 };
  /** The lava it is making for, or boiling under. */
  readonly spot = V();
  /** How long it is under this time. */
  private trip = 1.5;
  /** Where it last went under. */
  private readonly went = V();

  phase: 'off' | 'rise' | 'fight' | 'leaving' | 'free' = 'off';
  mode: Mode = 'under';
  t = 0;
  stun = 0;
  private modeT = 0;
  /* on its way */
  readonly course = new Course();
  private speed = 0;
  private site: Site | null = null;
  /** How far along a lunge its teeth are, at the place it was thrown at. */
  private past = 0;
  /** Which way it is turned, eased: round, up and over. */
  private readonly yaw = new Turn(5, 0.95);
  private readonly pitch = new Spring(4.4, 0.9);
  private readonly roll = new Spring(3, 0.8);
  private readonly aim = { yaw: 0, pitch: 0, roll: 0, most: 3 };
  /** How far it is eased off its course by rock closer than it looked from far away. */
  private readonly aside = new Drift(3);
  /* in one place */
  private readonly perch = V();
  private readonly float = new Drift(1.7, 0.95);
  /** On rock: the middle of its feet, which way it stands, where it is walking to, and the pillar it is on. */
  private readonly mid = V();
  private stance = 0;
  private turning = false;
  private readonly stroll = V();
  private walking = false;
  private top: Top | null = null;
  private readonly chest = new Drift(7, 0.85);
  private readonly rump = new Drift(7, 0.85);
  private fell = 0;
  private stamp = 0;
  /** It has landed at least once in this fight, and what kind of place it went to last. */
  /** The roost it was on last. */
  private before: Top | null = null;
  private lastSite = '';
  private landed = false;
  /** At home it is free and has come to live here: how sleepy it is, how long it has lain there, and whether it has greeted you. */
  settled = false;
  private readonly day: DragonDay;
  private doze = 0;
  /** How far it has lain down. It stays down with its head up when you come by. */
  private laid = 0;
  /** Where its day begins, on the grass of the crater; and how long ago you came home, or below 0 while it still waits for you. */
  private waits = false;
  private roused = -1;
  /** Which way round it curls up to sleep, and how far. */
  private curl = 0;
  private lazed = 0;
  private greeted = false;
  /** What it hangs there for, and the thing it is turned to. */
  private hang: keyof typeof HANG = 'shake';
  private readonly toward = V();
  /** Which side of you it flies on, how long until it will again, and seconds into a roll after yours. */
  private flank = 1;
  private side = 1;
  /** How fast it slides across to stay in the picture, to your right. */
  private slip = 0;
  /** Which way the picture looked a moment ago. */
  private eye = 0;
  /** How far right of the middle of the picture it is. */
  private wide = 0;
  /** Seconds it has been out of the picture. */
  private lost = 0;
  /** How clear each of SPOTS is, the one it keeps to, and how high that is. */
  private readonly free: number[] = SPOTS.map(() => 0);
  private seat = 0;
  private looked = 0;
  private high = 14;
  /** The way it takes you to be heading, and how long you have been turning. */
  private heed = 0;
  private bent = 0;
  private crossed = false;
  private shy = 0;
  private twirl = -1;
  private rang = false;

  /** What it means to do before it next leaves, in order. */
  private plan: DragonMove[] = [];
  /** Moves still to come before the same ones can be drawn again. */
  private bag: DragonMove[] = [];
  /** What it is doing now, and for how long. */
  move: DragonMove | null = null;
  private moveT = 0;
  private last: DragonMove | null = null;
  private shots = 0;
  private gap = 0;
  /** Breaches still to come in a hunt. */
  private hunts = 0;
  /** The leap it had in mind when it chose where to come up. */
  private way: { line: THREE.Vector3[]; D: number; yaw: number } | null = null;
  /** How many times it has come up since it last leapt at you. */
  private dry = 0;
  /** A special it will open its next appearance with. */
  private owed: DragonMove | null = null;
  /** The reach of the lava it has fled to, and how many more times it will come up there before it comes looking for you. */
  private lair = -1;
  private hold = 0;
  private flee = false;
  private reeled = false;
  private bit = false;
  private spat = false;
  private wet = false;
  private wetHips = false;
  private wetHead = false;
  /** Seconds that lava still pours off it. */
  private pour = 0;
  /** Seconds of rest left after its attacks: head low, out of breath, and easier to hurt. */
  winded = 0;
  private puffT = 0;
  private want = { gape: 0, heat: 0, pull: 0 };
  private heat = 0;
  /** Where it thinks you are: what its body goes by, and its head, which is quicker to look. */
  private readonly regard = new Regard([1, 2.8], 0.5);
  private readonly peer = new Regard([0.5, 1.5], 0.3);
  /** Which move it is sweeping in for, and for how long it has. */
  private coming: DragonMove | null = null;
  private comeT = 0;
  /** It means to strike and has to come round first. */
  private turns = false;
  /** Where its head is meant to be facing, how that is turning, and how fast it may. */
  private readonly gaze = V(0, 0, 1);
  /** The side it looks round to, while you are behind it. */
  private over = 0;
  /** Stuck in the crust, how hard it is pulling: 0 to 1. */
  private tug = 0;
  private readonly glance = V();
  private lookRate = 6;
  /** Seconds into helping you with a stream of light, or below zero. */
  private helpT = -1;
  private strikeT = 0;
  /** Where the Void Titan is. */
  private readonly ally = V();
  /** Set off from where it was freed; gone through the clouds and torn them open. */
  private away = false;
  /** Where its jaw and its wingtips have just been, newest first, and how brightly that burns: the wake of a lunge. */
  private readonly wake = [0, 1, 2].map(() => Array.from({ length: 18 }, () => V()));
  private lit = 0;
  /** The fire its whole head is wrapped in as it comes. */
  private readonly mane: Prop;
  private parted = false;
  /** Its way out through the volcano. */
  private readonly rush: Uprush;

  constructor(
    scene: THREE.Scene,
    private readonly world: WorldBuilder,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
    private readonly squad: SentinelSquad,
  ) {
    this.crags = new Crags(world);
    this.rush = new Uprush(world, this.course);
    this.day = new DragonDay(world);
    this.body = new Dragon(scene, fx);
    this.body.rock = (p, n, within) => this.crags.near(p, n, undefined, within);
    this.body.onStep = l => this.pad(l);
    const fires = new PropBatch(scene, new THREE.IcosahedronGeometry(1, 2), molten(), 2 + GOBS + LUMPS, { tint: true, still: false });
    this.throat = fires.add();
    this.coal = fires.add();
    this.jet = new Jet(scene, [9, 30], 180);
    this.seals = new Seals(scene, GOBS);
    const tails = new Tails(scene, GOBS + 1, FALL),
      walls = new Walls(scene, GOBS * 2);
    this.mane = tails.all[GOBS];
    this.gobs = Array.from({ length: GOBS }, (_, i) => ({
      p: V(),
      v: V(),
      to: V(),
      t: -1,
      air: 1,
      burn: 0,
      ball: fires.add(),
      tail: tails.all[i],
      seal: this.seals.all[i],
      wall: walls.all[i],
      pillar: walls.all[i + GOBS],
      puff: 0,
      roll: 0,
    }));
    this.drops = new Drops(fires, LUMPS);
    this.surge = new Surge(scene, world, fx, this.drops);
    const part = (role: BossPart['role'], r2: number): BossPart => ({ kind: 'part', role, pos: V(), r2, alive: false, sh: 0, hp: 0, hit: 0 });
    this.plates = HELD.map(z => part('plate', z > -20 ? 62 : 46));
    this.heart = part('heart', 90);
    this.targets = [...this.plates, this.heart];
    this.reset();
  }
  get mouth() {
    return this.body.mouth;
  }
  get face() {
    return this.body.face;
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
  /** Shackled and fighting, and not at home: it moves with all its weight. */
  private get fierce() {
    return this.active && !this.settled && (this.phase === 'rise' || this.phase === 'fight');
  }
  /** Quicker with every shackle that breaks: 1 with all four on, a third more with none. */
  private get tempo() {
    return 1 + 0.085 * (4 - this.platesLeft);
  }
  /** Set free, and about to go in at the volcano's door. */
  get leaving() {
    return this.phase === 'leaving' && this.away && this.mode === 'exit' && this.rush.close;
  }
  /** Set free and still to be seen from a point under the clouds: not in the volcano yet, nor behind it. */
  going(from: THREE.Vector3) {
    if (this.phase !== 'leaving' || (this.away && this.mode === 'exit' && this.rush.in) || !this.sees(from)) return false;
    for (let t = 0.1; t < 0.95; t += 0.1) {
      const [x, y, z] = [lerp(from.x, this.pos.x, t), lerp(from.y, this.pos.y, t), lerp(from.z, this.pos.z, t)];
      if (this.world.peak.gap(x, y, z) < 0 || this.crags.room(x, y, z) < 0) return false;
    }
    return true;
  }
  /** Where to look for it: its chest, or the lava it is about to come up through. */
  get focus() {
    return this.mode === 'under' ? this.spot : this.pos;
  }

  /* ---------------------------------------------------------------- setting it up */
  reset(stirred = false) {
    this.phase = 'off';
    this.settled = false;
    this.doze = this.laid = this.shy = this.said = 0;
    this.twirl = -1;
    this.body.show(false);
    this.throat.visible = this.coal.visible = this.mane.visible = false;
    this.lit = 0;
    for (const p of this.targets) {
      p.alive = false;
      p.hp = p.hit = 0;
    }
    this.stun = 0;
    this.calm();
    for (const g of this.gobs) {
      g.t = -1;
      g.burn = 0;
      g.ball.visible = g.tail.visible = g.seal.visible = g.wall.visible = g.pillar.visible = false;
    }
    this.jet.clear();
    this.tide.r = 0;
    this.helpT = -1;
    if (stirred) return; // the lava it threw up goes on rolling, and `update` sees it out
    this.drops.clear();
    this.surge.clear();
    this.fx.fire.clear();
  }
  /** Drops whatever it was doing. */
  private calm() {
    this.move = this.coming = null;
    this.turns = false;
    this.winded = 0;
    this.plan.length = 0;
    this.hunts = 0;
    this.owed = null;
    this.flee = this.reeled = this.away = false;
    this.lair = -1;
    this.hold = 0;
    this.rest();
  }
  private rest() {
    this.want.gape = this.want.heat = this.want.pull = 0;
    this.lookRate = 6;
    this.jet.stop();
  }
  /** Puts it somewhere else altogether, facing along a direction. */
  lay(x: number, y: number, z: number, dx: number, dy: number, dz: number) {
    const k = this.k,
      d = _a.set(dx, dy, dz).normalize();
    k.at.set(x, y, z);
    k.v.set(0, 0, 0);
    k.foot = 0;
    this.yaw.set(bearing(d));
    this.pitch.set(Math.asin(clamp(d.y, -1, 1)));
    this.roll.set(0);
    this.aim.yaw = this.yaw.x;
    this.aim.pitch = this.pitch.x;
    this.aim.roll = 0;
    this.gaze.copy(d);
    this.glance.set(0, 0, 0);
    this.aside.set(_b.set(0, 0, 0));
    this.speed = 0;
    this.body.jump();
  }
  private to(mode: Mode) {
    this.mode = mode;
    this.modeT = 0;
  }
  summon(skiff: PlayerSkiff) {
    this.reset();
    this.phase = 'rise';
    this.t = 0;
    this.wet = this.wetHips = this.wetHead = true;
    this.bag.length = 0;
    this.last = null;
    this.landed = false;
    this.lastSite = '';
    this.plan = ['spit'];
    this.dry = 0;
    this.spot.set(1e4, 0, 1e4);
    const p = this.choose(skiff, skiff.mark, 66, 34);
    this.lay(p.x, CFG.lavaY - 60, p.z, 0, 1, 0);
    this.course.long = this.course.s = 0;
    this.to('under');
    this.body.show(true);
    this.heart.hp = CFG.keeperHP;
    for (const q of this.plates) q.hp = CFG.keeperPlate;
    this.body.bind(true);
    this.audio.lament();
    this.audio.roar();
  }
  /** For the way out of the tunnel: it bursts out of the lava in its shackles and does nothing more, until `sink` drags it back under. Nothing about it can be shot. */
  vision(skiff: PlayerSkiff, x: number, z: number) {
    this.summon(skiff);
    for (const p of this.targets) p.alive = false;
    this.spot.set(x, CFG.lavaY, z);
    this.emerge(skiff);
    this.course.s = 8;
    this.speed = 40;
  }
  sink() {
    if (this.mode === 'dive' || this.mode === 'under') return;
    const p = this.pos,
      f = flat(this.stance, _b);
    this.course.lay([V(p.x, p.y - 6, p.z), V(p.x, p.y, p.z), V(p.x + f.x * 14, p.y + 7, p.z + f.z * 14), V(p.x + f.x * 32, p.y - 4, p.z + f.z * 32), V(p.x + f.x * 38, CFG.lavaY - 20, p.z + f.z * 38), V(p.x + f.x * 38, CFG.lavaY - 60, p.z + f.z * 38), V(p.x + f.x * 38, CFG.lavaY - 90, p.z + f.z * 38)]);
    this.audio.roar();
    this.to('dive');
  }
  /** Out of sight again. */
  get gone() {
    return this.mode === 'under';
  }
  /** For a run picked up after it was freed. */
  roam() {
    this.reset();
    this.phase = 'free';
    this.to('roam');
    this.strikeT = 3.85;
    this.body.show(true);
    this.body.bind(false);
    this.lay(0, 110, 262, 1, 0, 0);
    this.speed = 30;
  }
  /** For home, where it is free to live as it likes: see dragonday.ts. It never attacks, and nothing hurts it. */
  settle() {
    this.reset();
    this.phase = 'free';
    this.settled = true;
    this.body.show(true);
    this.body.bind(false);
    this.wet = this.wetHips = false;
    this.shy = 8;
    this.day.begin();
    // it lies on the grass of the crater, which is where you find it behind the menu too
    const { bed } = this.day,
      yaw = BED[2],
      { x, z, top } = bed.c;
    this.lay(x + Math.sin(yaw) * HALF, top + LYING.chest, z + Math.cos(yaw) * HALF, Math.sin(yaw), 0, Math.cos(yaw));
    this.k.hipsAt.set(x - Math.sin(yaw) * HALF, top + LYING.hips, z - Math.cos(yaw) * HALF);
    this.top = bed;
    this.mid.set(x, top, z);
    this.stance = yaw;
    this.k.foot = 1;
    this.land();
    this.laid = 1;
    this.waits = true;
    this.roused = -1;
  }
  /** The run it was fighting in turns into home round it: it goes on from where it flies, into a day of its own. */
  stay() {
    if (this.phase !== 'free' || this.mode !== 'roam') return this.settle();
    this.settled = true;
    this.wet = this.wetHips = this.wetHead = false;
    this.helpT = -1;
    this.shy = 8;
    this.day.begin();
    this.day.soar();
    this.set('soar');
  }
  /** What it may meet in the air has changed. */
  relearn() {
    this.day.learn();
  }
  /** You have come home: it gets up and greets you, and its day begins. */
  rouse() {
    if (this.waits && this.roused < 0) this.roused = 0;
  }
  /** It lies there; and once you have come, it gets up, opens its wings and roars, and flies off across in front of you. */
  private greet(dt: number) {
    this.laid = damp(this.laid, this.roused < 0.5 ? 1 : 0, 2.6, dt);
    this.plant(dt);
    if (this.roused < 0) return;
    const was = this.roused,
      T = (this.roused += dt);
    if (was < ROAR && T >= ROAR) this.audio.roar();
    this.want.gape = smooth(ROAR - 0.2, ROAR + 0.2, T) * smooth(ROAR + 1.9, ROAR + 1.5, T);
    if (T > ROAR + 2.1) this.outward();
  }
  /** Out of the crater, which it leaves by the break in the rim every time. */
  private outward() {
    this.day.soar();
    this.rest();
    this.course.lay(this.day.first(this.pos));
    this.site = { kind: 'air' };
    this.rang = false;
    this.depart();
  }
  /** Whether it and somebody are on the same side of the clouds. */
  private sees(s: THREE.Vector3) {
    return s.y < CFG.seaY === this.pos.y < CFG.seaY;
  }
  /** Sets off on an errand through the sky, or through the clouds. */
  private set(e: Errand): void {
    const leap = this.mode === 'stand',
      way = leap ? flat(this.yaw.x, V()) : V().copy(this.k.v),
      to = this.day.plan(e, this.you, this.pos, way.lengthSq() > 1 || leap ? way.normalize() : flat(this.yaw.x, way), leap, this.space, (top, w, out) => this.arrive({ kind: 'top', top }, w, out));
    if (!to || (to.cost > 900 && e !== 'soar')) {
      if (e === 'soar') {
        // nowhere clear to go: it waits on its wings
        this.hover();
        this.perch.copy(this.pos);
        return;
      }
      this.day.soar();
      return this.set('soar');
    }
    this.rest();
    this.course.lay(to.line);
    this.site = to.end;
    this.rang = false;
    if (to.end.kind === 'over') this.toward.copy(to.end.at);
    this.depart();
  }
  /** On to the next thing in its day. */
  private onward(skiff: PlayerSkiff) {
    if (this.mode === 'stand' && this.top === this.day.bed) return this.outward(); // and only then on to the next
    const e = this.day.next();
    if (e !== 'bathe' && e !== 'sleep' && e !== 'watch') return this.set(e);
    const p = this.pos;
    if (e === 'bathe') {
      const off = (q: Pool) => Math.abs(Math.hypot(q.p.x - p.x, q.p.z - p.z) - 150);
      this.chart(
        skiff,
        [...this.crags.pools]
          .sort((a, b) => off(a) - off(b))
          .slice(0, 12)
          .map((pool): Site => ({ kind: 'lava', pool })),
        false,
      );
    } else {
      const far = (t: Top) => Math.abs(Math.hypot(t.c.x - p.x, t.c.z - p.z) - 130);
      this.chart(
        skiff,
        this.crags.tops
          .filter(t => t !== this.before && t.broad === (e === 'sleep'))
          .sort((a, b) => far(a) - far(b))
          .slice(0, 3)
          .map((top): Site => ({ kind: 'top', top })),
        false,
      );
    }
    this.depart();
  }
  /** Hanging before something at home, on its wings. */
  private tend(dt: number, skiff: PlayerSkiff, game: GameManager) {
    const T = this.modeT,
      a = this.aim,
      was = T - dt,
      at = (t: number) => was < t && T >= t,
      { hang, toward: to } = this,
      W = this.want;
    this.lift(dt, null);
    if (hang === 'shake') {
      // the lava runs off it in drops
      const k = smooth(0.2, 0.8, T) * smooth(2.6, 2, T);
      a.roll = Math.sin(T * 15) * 0.34 * k;
      if (Math.random() < k) {
        const b = this.body.bones[(Math.random() * this.body.bones.length) | 0].position;
        this.fx.spark(b.x, b.y, b.z, rand(-22, 22), rand(-4, 16), rand(-22, 22), rand(0.7, 1.4), rand(0.18, 0.4), 3.4, 1.3, 0.3, 26, 0.6);
      }
      if (at(2.5)) this.call();
    } else {
      a.yaw = bearing(_a.subVectors(to, this.pos));
      a.most = 0.9;
      if (hang === 'look') {
        // its head goes from one to another
        if (at(2.2)) this.call();
      } else {
        // a breath in, and a long stream of light
        W.gape = smooth(0.9, 1.6, T) * smooth(5.4, 5, T);
        W.pull = smooth(0.7, 1.5, T) * (T < 1.9 ? 1 : 0) - 0.3 * smooth(1.9, 2.1, T) * smooth(5.4, 5, T);
        W.heat = smooth(1, 1.9, T) * smooth(5.4, 5, T);
        if (at(2)) {
          this.jet.start(this.face, this.mouth.distanceTo(to), 150, 0.05, true);
          this.call();
        }
        if (T > 2.4 && T < 5.2 && Math.floor(T / 0.55) !== Math.floor(was / 0.55)) {
          const s = this.site;
          if (hang === 'stoke') game.world.airways?.feed();
          else if (s?.kind === 'over' && s.door !== undefined) game.home.lit(s.door);
        }
        if (at(5)) this.jet.stop();
      }
    }
    if (T < HANG[hang]) return;
    this.rest();
    this.k.v.copy(flat(this.yaw.x, _a)).multiplyScalar(8);
    this.onward(skiff);
  }
  /** Its voice at home, for whoever is near enough to hear it, fainter from further off. It does so much there that a voice for all of it would
      wear thin, so it keeps quiet for a while after each. */
  private call() {
    if (this.near > 190 || this.said > 0) return;
    this.said = 20;
    this.audio.croon(lerp(1, 0.25, smooth(40, 190, this.near)), this.audio.panOf(this.pos.x, this.pos.z));
  }
  private said = 0;
  /** Where you are, and how far off. */
  private readonly you = V();
  private near = 0;
  /** Beside you, a little way ahead, wherever you go: round you while you wait, rolling when you do. False once it has had enough or you are gone. */
  private accompany(dt: number, skiff: PlayerSkiff, cam: THREE.PerspectiveCamera) {
    const s = skiff.mark,
      v = skiff.markV,
      k = this.k,
      p = k.at,
      a = this.aim,
      pace = Math.hypot(v.x, v.z),
      fast = smooth(9, 22, pace),
      T = TIME.value * 0.42 * this.flank;
    // it goes by the way you have been heading for a while, not by every twitch
    const turn = apart(pace > 1 ? bearing(v) : skiff.yaw + Math.PI, this.heed),
      f = flat((this.heed += turn * (1 - Math.exp(-2.6 * dt))), _b),
      round = turn * 2.6 * fast;
    // in a long bend it crosses over to the inside, where you are looking
    if (Math.abs(round) < 0.22) this.bent = 0;
    else if ((this.bent += dt) > 0.8 && !this.crossed) {
      this.flank = round > 0 ? 1 : -1;
      this.crossed = true;
    }
    if (!this.bent) this.crossed = false;
    // one of the places is looked over at a time, there and on the way on from it, so that it passes an island before it comes to it
    const lead = LEAD * lerp(1.35, 1.18, smooth(0.6, 1.4, cam.aspect)), // far enough that its tail doesn't hang right before you, above all in a narrow picture
      next = (this.looked = (this.looked + 1) % SPOTS.length),
      look = (far: number) => {
        const [side, high] = SPOTS[next],
          out = ABREAST * side * this.flank;
        return this.day.room(s.x + f.x * far + f.z * out, s.y + high, s.z + f.z * far - f.x * out);
      };
    this.free[next] = Math.min(look(lead), look(lead + 36), look(lead + 74), 34) - (next && 3 + next);
    this.free.forEach((d, i) => d > this.free[this.seat] + 6 && (this.seat = i));
    this.side = damp(this.side, this.flank * SPOTS[this.seat][0], 1.6, dt);
    this.high = damp(this.high, SPOTS[this.seat][1], 1.6, dt);
    // ahead and to one side, or out on a ring round you
    const x = f.x * lead + f.z * ABREAST * this.side,
      z = f.z * lead - f.x * ABREAST * this.side;
    _a.set(x, this.high, z).lerp(_c.set(Math.sin(T) * 58, 12 + Math.sin(T * 1.7) * 8, Math.cos(T) * 58), 1 - fast).add(s);
    _a.sub(p).multiplyScalar(0.75).addScaledVector(v, fast);
    _a.x += z * round;
    _a.z -= x * round;
    if (fast < 0.5) _a.add(_c.set(Math.cos(T), 0, -Math.sin(T)).multiplyScalar(24 * this.flank));
    // clear of rock: off to whichever side, over or under, is the most open, and pushed out of anything it is about to brush
    const way = _c.copy(k.v).normalize(),
      { day } = this,
      room = (turn: number, up: number) => day.room(p.x + (way.x * Math.cos(turn) + way.z * Math.sin(turn)) * 46, p.y + way.y * 46 + up, p.z + (way.z * Math.cos(turn) - way.x * Math.sin(turn)) * 46),
      here = day.room(p.x, p.y, p.z),
      ahead = room(0, 0),
      tight = smooth(34, 15, Math.min(ahead, here, day.room(p.x + way.x * 23, p.y + way.y * 23, p.z + way.z * 23)));
    if (tight > 0) {
      let most = ahead,
        best: readonly [number, number] = [0, 0];
      for (const q of [
        [0.8, 0],
        [-0.8, 0],
        [0, 30],
        [0, -26],
      ] as const) {
        // over or under it stays in the picture, on a screen held upright above all, and so it does on the side towards the middle
        const r = room(q[0], q[1]) + (q[1] ? lerp(16, 0, smooth(0.6, 1.4, cam.aspect)) : clamp(Math.sign(q[0]) * this.wide * 0.6, -20, 12));
        if (r <= most + 2) continue;
        most = r;
        best = q;
      }
      _d.set(way.x, 0, way.z).applyAxisAngle(UP, best[0]).setY(best[1] / 40).multiplyScalar(Math.max(24, _a.length()));
      _a.lerp(_d, tight);
    }
    if (here < 20) {
      _d.set(day.room(p.x + 5, p.y, p.z) - day.room(p.x - 5, p.y, p.z), day.room(p.x, p.y + 5, p.z) - day.room(p.x, p.y - 5, p.z), day.room(p.x, p.y, p.z + 5) - day.room(p.x, p.y, p.z - 5));
      if (_d.lengthSq() > 0.01) p.addScaledVector(_d.normalize(), (20 - Math.max(here, 0)) * 3 * dt);
    }
    this.speed = damp(this.speed, clamp(_a.length(), 15, 104), 2.2, dt);
    const off = apart(bearing(_a), this.yaw.x);
    a.yaw = bearing(_a);
    a.most = clamp(60 / this.speed, 0.8, 1.5);
    a.pitch = clamp(Math.atan2(_a.y, Math.hypot(_a.x, _a.z)), -0.6, 0.6);
    a.roll = clamp(off * 1.2, -1, 1);
    turned(this.yaw.x, this.pitch.x, 0, _q);
    k.v.set(0, 0, 1).applyQuaternion(_q).multiplyScalar(this.speed * (1 + 0.16 * this.body.drive));
    p.addScaledVector(k.v, dt);
    // it is too big to turn as fast as you do, so before it is left out of the picture it slips sideways back into it, unless there is rock
    cam.getWorldDirection(_b).setY(0).normalize();
    _d.subVectors(p, cam.position);
    const deep = _d.x * _b.x + _d.z * _b.z,
      wide = _d.z * _b.x - _d.x * _b.z,
      edge = deep * Math.tan((cam.fov * Math.PI) / 360) * cam.aspect,
      over = Math.abs(wide) - edge * 0.45,
      eye = bearing(_b),
      // how fast the picture sweeps away from it: as long as everything in it slides past, so may the Dragon
      sweep = clamp((apart(eye, this.eye) * Math.sign(wide)) / Math.max(dt, 0.004), 0, 2) * deep,
      gone = smooth(18, 40, Math.abs(wide) - edge); // out of sight from nose to tail: there it can hurry
    this.eye = eye;
    this.wide = wide;
    this.lost = deep < 0 || gone > 0.5 ? this.lost + dt : 0;
    if (deep > 20 && over > 0) {
      const to = -Math.sign(wide),
        side = day.room(p.x - _b.z * to * 14, p.y, p.z + _b.x * to * 14),
        open = smooth(12, 24, side) * (1 - tight * 0.6 * smooth(36, 24, side)),
        slip = Math.min(over * 1.6 + sweep * 0.8, lerp(58 + sweep * 0.6, 120, gone)) * Math.max(open, gone);
      this.slip = damp(this.slip, slip * to, 7, dt);
    } else this.slip = damp(this.slip, 0, 4, dt);
    p.x -= _b.z * this.slip * dt;
    p.z += _b.x * this.slip * dt;
    a.roll = clamp(a.roll - this.slip * 0.02, -1.1, 1.1);
    if (skiff.rollT > 0 && this.twirl < 0) this.twirl = 0;
    return this.modeT < WITH && this.lost < 2.5 && this.near < 190 && this.sees(s) && !skiff.dead;
  }
  /** Flying free above the clouds, it falls in with whoever comes up to it. */
  private join(skiff: PlayerSkiff, live: boolean) {
    if (!live || skiff.dead || this.shy > 0 || this.near > JOIN || this.pos.y < CFG.seaY + 40 || skiff.mark.y < CFG.seaY + 20) return false;
    if (this.day.now !== 'soar' || Math.hypot(skiff.markV.x, skiff.markV.z) < 12) return false;
    const { x, z } = skiff.markV;
    this.slip = this.lost = this.wide = 0;
    this.free.fill(0);
    this.seat = 0;
    this.high = 14;
    this.side = this.flank = (this.pos.x - skiff.mark.x) * z - (this.pos.z - skiff.mark.z) * x >= 0 ? 1 : -1;
    this.heed = Math.atan2(x, z);
    this.to('beside');
    this.call();
    return true;
  }
  /** On its feet at home, with nothing to do. */
  private land() {
    this.to('stand');
    this.plant(0, true);
    this.walking = this.turning = this.greeted = false;
    this.lazed = this.laid = this.doze = 0;
    const lair = LAIRS.find(([x, z]) => Math.hypot(x - this.mid.x, z - this.mid.z) < 30);
    this.curl = this.top && this.top.c.top > CFG.seaY && lair ? lair[3] : Math.random() < 0.5 ? 1.5 : -1.5;
  }
  /** How far it can open its wings where it stands: the rim of the crater is close. */
  private get broad() {
    return this.top === this.day.bed ? 0.4 : 1;
  }
  /** How far it drops off: right off to sleep on a broad roost, and only its head goes down a little on a tall one, which is too narrow to lie on. */
  private get sleepy() {
    return this.top?.broad ? 1 : 0.3;
  }
  /** Dozing with its head down, or awake and watching you. When it has lain there long enough it goes for a flight round the mountain. */
  private idle(dt: number, skiff: PlayerSkiff) {
    const s = skiff.mark,
      off = s.distanceTo(this.pos),
      here = this.sees(s),
      up = here && off < (this.greeted ? 95 : 62), // close enough to have had a good look at it asleep
      // it sleeps longer with nobody about, and takes its time before it goes from under your nose
      done = this.lazed > (this.top?.broad ? 34 : 20) + (off < 60 ? 30 : 0);
    this.lazed += here ? dt : dt * 0.7;
    this.doze = damp(this.doze, up || done || this.modeT < 3 ? 0 : this.sleepy, up || done ? 2 : 0.7, dt);
    if (up && !this.greeted) {
      this.greeted = true;
      this.call();
    }
    this.laid = damp(this.laid, done || this.modeT < 2.2 || !this.top?.broad ? 0 : 1, 1.3, dt);
    this.plant(dt);
    if (done && this.laid < 0.04) this.onward(skiff); // up on its feet first
  }

  /* ---------------------------------------------------------------- what hits it, and what it hits */
  /** Returns true when this hit frees it. */
  hurt(p: BossPart, dmg: number) {
    p.hit = 1;
    if (p.role === 'plate') {
      this.body.shackles.hit(this.plates.indexOf(p));
      p.hp -= dmg * (this.winded > 0 ? 1.5 : 1);
      if (p.hp > 0) return false;
      p.alive = false;
      this.body.snap(this.plates.indexOf(p));
      this.audio.croon(1, 0, true);
      // losing a shackle enrages it, and each one brings out something worse: it leaps at you out of the lava, flees and rains fire,
      // hunts you from below, and at the last throws its whole weight on the lava
      this.flee = true;
      this.move = null;
      this.rest();
      this.plan.length = 0;
      this.hunts = 0;
      this.owed = (['wave', 'hunt', 'storm', 'leap'] as const)[this.platesLeft];
      this.audio.shriek();
      return false;
    }
    // the shackles feed the crystal at its nape: full damage only lands once they are gone
    p.hp -= dmg * (this.platesLeft ? 0.35 : 1) * (this.stun > 0 || this.winded > 0 ? 1.5 : 1);
    if (p.hp > 0 || !p.alive) return false;
    this.phase = 'leaving';
    this.parted = false;
    this.t = 0;
    this.stun = 0;
    this.calm();
    for (const q of this.targets) q.alive = false;
    this.body.release();
    this.audio.croon(1, 0, true);
    // on rock it finishes getting its feet under it and opens out there, and a jump that has begun it finishes first (`push`)
    const { mode } = this,
      rock = mode === 'land' || (this.k.foot >= 0.5 && (mode === 'stand' || mode === 'climb'));
    if (!rock && mode !== 'spring') this.pull();
    return true;
  }
  /** In the air when the last crystal breaks: it pulls up a little further on, and opens out there. */
  private pull() {
    const on = this.mode !== 'hold' && this.mode !== 'under';
    if (on) this.course.at(Math.min(this.course.s + 14, this.course.long), this.perch);
    else this.perch.copy(this.pos);
    this.perch.y = clamp(this.perch.y + 6, CFG.lavaY + 40, this.world.lid - 27);
    for (let i = 0; i < 4; i++) {
      const d = this.crags.near(this.perch, _n);
      if (d < 24) this.perch.addScaledVector(_n.setY(_n.y * 0.3), 24 - d);
    }
    this.float.set(this.pos);
    this.float.v.copy(this.k.v).clampLength(0, 46);
    this.to('exit');
  }
  /** Pushes out of the body: fills `n` with the way out and returns how deep the point is. */
  touch(p: THREE.Vector3, n: THREE.Vector3) {
    return this.body.touch(p, n);
  }

  update(dt: number, skiff: PlayerSkiff, game: GameManager, live: boolean) {
    if (this.phase === 'off') {
      this.drops.update(dt);
      this.surge.update(dt);
      return;
    }
    this.t += dt;
    this.modeT += dt;
    this.stun = Math.max(0, this.stun - dt);
    this.near = this.pos.distanceTo(this.you.copy(skiff.mark));
    this.shy = Math.max(0, this.shy - dt);
    this.said = Math.max(0, this.said - dt);
    if (this.phase === 'fight' && (this.mode === 'hold' || (this.mode === 'stand' && !this.walking && this.modeT > 0.7))) this.act(dt, skiff, game, live);
    this.steer(dt, skiff, game, live);
    if (this.phase === 'leaving' && !this.parted && this.away && this.mode === 'exit' && this.rush.out) {
      this.parted = true;
      game.keeperDown();
    }
    this.look(dt, skiff);
    this.pose(dt);
    this.jet.blaze.share = this.fx.density;
    this.jet.update(dt, this.mouth, this.face);
    if (this.jet.live && this.phase === 'fight' && (this.glare -= dt) < 0) {
      // it flickers on its own chest, and on the rock it is held over
      this.glare = rand(0.06, 0.1);
      _a.copy(this.mouth).addScaledVector(this.jet.aim(20), rand(12, 24));
      this.fx.light(_a.x, _a.y, _a.z, 0xff9a3c, rand(260, 420), 0.24);
    }
    this.streak(dt);
    this.drops.update(dt);
    this.surge.update(dt);
    if (this.mode !== 'mired') this.surge.grip(null);
    this.wash(dt, skiff, game, live);
    this.rain(dt, skiff, game, live);
    if (this.phase === 'free') this.help(dt, game, live);
  }

  /* ---------------------------------------------------------------- where to go */
  /** Picks the lava to come up through: about `want` metres from a point, preferring somewhere you are looking, somewhere
      it can see you from, its lair while it is holding one, and always well away from where
      it went in: what comes up has swum there out of sight, and must not look as if it had only turned round. Chance settles the rest. */
  private choose(skiff: PlayerSkiff, from: THREE.Vector3, want: number, high: number) {
    let best = 1e9;
    const fx = -Math.sin(skiff.yaw),
      fz = -Math.cos(skiff.yaw),
      was = this.went;
    for (const q of this.crags.pools) {
      const dx = q.p.x - from.x,
        dz = q.p.z - from.z,
        d = Math.hypot(dx, dz) || 1;
      let c = Math.abs(d - want) + rand(want ? 24 : 6);
      if (want) c -= ((dx * fx + dz * fz) / d) * 24;
      if (want && d < 38) c += 50;
      if (this.hold > 0 && q.reach !== this.lair) c += 220;
      const swum = Math.hypot(q.p.x - was.x, q.p.z - was.z);
      if (swum < (want ? SWIM : 85)) c += 400 - swum;
      if (c >= best) continue;
      if (want) {
        const y = CFG.lavaY + high;
        // room to open its wings where it comes up, and nothing between it and you
        c += Math.max(0, 26 - this.crags.room(q.p.x, y, q.p.z)) * 3;
        if (c >= best || (!this.world.sight(_a.copy(q.p).setY(y + 14), skiff.mark) && (c += 60) >= best)) continue;
      }
      best = c;
      this.spot.copy(q.p);
    }
    return this.spot;
  }
  /** A few places worth flying to, of one kind. A roost is best where you are already looking. */
  private sites(kind: Site['kind'], skiff: PlayerSkiff): Site[] {
    const s = skiff.mark,
      p = this.pos,
      fx = -Math.sin(skiff.yaw),
      fz = -Math.cos(skiff.yaw),
      out: { site: () => Site; c: number }[] = [],
      // not so near that it has to turn on the spot, and near enough to you to be seen
      rate = (x: number, z: number, near: number, y = -999) => {
        const far = Math.hypot(x - p.x, z - p.z);
        const blind = kind !== 'lava' && !this.world.sight(_a.set(x, Math.max(this.world.floor(x, z) + 34, y), z), s) ? 70 : 0;
        return Math.max(0, 75 - far) * 4 + Math.max(0, far - 190) + Math.abs(Math.hypot(x - s.x, z - s.z) - near) + blind + rand(50) - (((x - s.x) * fx + (z - s.z) * fz) / (Math.hypot(x - s.x, z - s.z) || 1)) * 35;
      };
    if (kind === 'lava')
      for (const q of this.crags.pools) {
        let c = rate(q.p.x, q.p.z, 95);
        if (this.hold > 0 && q.reach !== this.lair) c += 160;
        out.push({ c, site: () => ({ kind, pool: q }) });
      }
    else
      for (const top of this.crags.tops) {
        const { c } = top,
          near = rate(c.x, c.z, 80, c.top + 34) + (top === this.before ? 60 : 0);
        if (top === this.top) continue;
        if (kind === 'top' && this.owed === 'storm' && !top.broad) continue;
        if (kind === 'top') out.push({ c: near, site: () => ({ kind, top }) });
        else if (kind === 'wall')
          for (const side of top.sides) {
            // up a side you can see, best of all from beside it, and one it doesn't have to fly round to
            const seen = ((s.x - c.x) * side.x + (s.z - c.z) * side.z) / (Math.hypot(s.x - c.x, s.z - c.z) || 1),
              round = ((c.x - p.x) * side.x + (c.z - p.z) * side.z) / (Math.hypot(c.x - p.x, c.z - p.z) || 1);
            out.push({ c: near + Math.abs(seen - 0.35) * 60 + (round + 1) * 25, site: () => ({ kind, top, side, ladder: this.crags.rail(top, side) }) });
          }
      }
    return out
      .sort((a, b) => a.c - b.c)
      .filter((o, i) => kind !== 'lava' || !i || o.c < 260) // the best there is, however poor, since it has to go somewhere
      .slice(0, kind === 'wall' ? 3 : 5)
      .map(o => o.site());
  }
  /** Where the middle of it comes down on a roost: near the edge it comes in over if there is room to walk on from there. */
  private touchdown({ c, broad }: Top, way: THREE.Vector3, out: THREE.Vector3) {
    return out.set(c.x, c.top, c.z).addScaledVector(way, broad ? 18.5 - c.r : 0);
  }
  /** Control points for the end of a flight, from its last approach on, for a place and the way it comes in. */
  private arrive(site: Site, way: THREE.Vector3, out: THREE.Vector3[]) {
    const L = CFG.lavaY,
      put = (o: THREE.Vector3, w: number, y: number) => out.push(V(o.x + way.x * w, y, o.z + way.z * w));
    if (site.kind === 'air' || site.kind === 'over') return;
    if (site.kind === 'lava') {
      // level, then nose over and in steeply, and on down until its tail is under too
      const q = site.pool.p;
      put(q, -58, L + 42);
      put(q, -24, L + 36);
      put(q, -3, L + 6);
      put(q, 5, L - 40);
      put(q, 8, L - 92);
      put(q, 9, L - 128);
    } else if (site.kind === 'wall') {
      const W = site.ladder.at(HOLD_AT, V());
      way.copy(site.side).negate();
      put(W, -66, W.y + 9);
      put(W, -36, W.y + 5);
      put(W, -13, W.y + 1);
      put(W, 10, W.y - 3);
    } else {
      const at = this.touchdown(site.top, way, _b),
        S = V().copy(at).addScaledVector(way, HALF),
        y = at.y + STAND,
        low = site.top.broad ? 1 : 0.6, // on to a tall one it comes in flatter: the clouds are just above it
        over = site.top === this.day.bed ? 1 : 0; // into the crater, high enough over the rim
      put(S, -62, y + 14 * low + 44 * over);
      put(S, -30, y + 12 * low + 24 * over);
      put(S, -7, y + 9 * low + 7 * over);
      put(S, 16, y + 4);
    }
  }
  /** Open air round a point on its way. Close over the lava only counts against it where it doesn't mean to go in, and it only
      comes that low to do that. */
  private readonly space = (x: number, y: number, z: number) => {
    if (y >= CFG.lavaY + 28) return this.crags.room(x, y, z);
    // on its way in or out of the lava only the shore and the pillars count, not the lava itself
    const shore = this.world.ground(x, z, y + 12);
    return Math.min(shore > CFG.lavaY ? Math.max(0, y - shore) : 40, this.crags.room(x, CFG.lavaY + 40, z));
  };
  /** Settles a flight from here: past you or round you on the way if there is time for it, to the best of some places. */
  private chart(skiff: PlayerSkiff, sites: readonly Site[], tour: boolean) {
    const p = V().copy(this.pos),
      s = skiff.mark,
      up = this.k.foot > 0.5,
      room = this.space;
    /** One idea of a way there: how it sets off, points to pass, and the way it comes in at the end. */
    interface Idea {
      site: Site;
      head: number;
      by: THREE.Vector3[];
      way: number;
    }
    const level = (y: number) => clamp(y, CFG.lavaY + 38, (this.settled ? CFG.lid : this.world.lid) - 22), // at home it keeps under the clouds, open or not
      draw = ({ site, head, by, way }: Idea) => {
        const d = flat(head, _d).setY(up ? 0.62 : 0.14),
          c = [V().copy(p).addScaledVector(d, -24), V().copy(p), V().copy(p).addScaledVector(d, 24), ...by];
        this.arrive(site, flat(way, V()), c);
        return c;
      };
    let best = Infinity,
      line: THREE.Vector3[] = [],
      idea: Idea | null = null;
    // a good many quite different ones first, and then the best of them nudged this way and that until it runs clean
    for (let i = 0; i < 190; i++) {
      let to: Idea;
      if (i < 70 || !idea) {
        const site = sites[(Math.random() * sites.length) | 0],
          end = site.kind === 'lava' ? site.pool.p : 'top' in site ? _b.set(site.top.c.x, 0, site.top.c.z) : p,
          turn = i & 1 ? 1 : -1,
          by: THREE.Vector3[] = [],
          w = Math.hypot(end.x - p.x, end.z - p.z) || 1,
          across = (tx: number, tz: number, t: number, far: number) => {
            const L = Math.hypot(tx - p.x, tz - p.z) || 1;
            by.push(V(lerp(p.x, tx, t) - ((tz - p.z) / L) * far, level(s.y + rand(4, 18)), lerp(p.z, tz, t) + ((tx - p.x) / L) * far));
          };
        // some go round you, some past you, and some straight there
        if (tour && i % 4 < 2) {
          const from = Math.atan2(p.z - s.z, p.x - s.x),
            R = rand(74, 106);
          for (let j = 1; j <= 1 + i % 3; j++) by.push(V(s.x + Math.cos(from + j * turn) * R, level(s.y + rand(4, 18)), s.z + Math.sin(from + j * turn) * R));
        } else if (tour && i % 4 === 2) across(s.x, s.z, 1, rand(52, 74) * turn);
        else {
          const far = rand(-0.4, 0.4) * w;
          for (const t of w > 150 ? [0.35, 0.65] : [0.5]) across(end.x, end.z, t, far);
        }
        const last = by[by.length - 1];
        to = { site, by, head: this.yaw.x + rand(-1, 1) * (up ? 0.5 : 0.9), way: Math.atan2(end.x - last.x, end.z - last.z) + rand(-0.5, 0.5) };
      } else {
        const k = i < 130 ? 1 : 0.4;
        to = {
          site: idea.site,
          head: this.yaw.x + clamp(idea.head - this.yaw.x + rand(-0.3, 0.3) * k, -1.1, 1.1),
          way: idea.way + rand(-0.5, 0.5) * k,
          by: idea.by.map(q => V(q.x + rand(-26, 26) * k, level(q.y + rand(-8, 8) * k), q.z + rand(-26, 26) * k)),
        };
      }
      const c = draw(to),
        cost = judge(c, room, best);
      if (cost >= best) continue;
      best = cost;
      line = c;
      idea = to;
    }
    const site = idea!.site;
    this.course.lay(line);
    this.site = site;
    if (site.kind === 'lava') this.spot.copy(site.pool.p);
    return best;
  }
  /** Done here: off somewhere else. `cross`: with a flight past you on the way, or as short a one as there is. */
  private leave(skiff: PlayerSkiff, cross: boolean) {
    this.move = this.coming = null;
    this.turns = this.reeled = false;
    this.winded = 0;
    this.plan.length = 0;
    this.rest();
    const storm = this.owed === 'storm',
      r = Math.random();
    let kind: Site['kind'] = 'lava';
    // the first time it leaves by air it goes to climb, so that every fight has that in it. After that, rock as often as not,
    // and never the same kind of place twice running. For a rain of fire it throws its head right back, so it takes a broad
    // roost for that: on a tall one its head would be up in the clouds
    if (storm || (cross && !this.flee && !this.owed)) {
      if (storm) kind = 'top';
      else if (!this.landed) kind = 'wall';
      else if (this.mode === 'stand') kind = r < 0.65 ? 'lava' : 'top';
      else kind = r < 0.3 ? 'lava' : r < 0.6 ? 'wall' : 'top';
      if (kind === this.lastSite && !storm) kind = 'lava';
    } else if (r < 0.4) {
      // hurt, it may drag itself on to a roost instead of going under
      kind = r < 0.2 ? 'wall' : 'top';
      if (kind === this.lastSite) kind = 'lava';
    }
    let sites = this.sites(kind, skiff);
    if (!sites.length) sites = this.sites((kind = 'lava'), skiff);
    let cost = this.chart(skiff, sites, cross);
    if (kind !== 'lava' && cost > 130) cost = this.chart(skiff, this.sites((kind = 'lava'), skiff), cross);
    this.lastSite = kind;
    this.depart();
  }
  /** Sets off along the course: at once in the air, and with a crouch and a leap from rock. */
  private depart() {
    this.waits = false;
    this.aside.set(_a.set(0, 0, 0));
    if (this.mode === 'stand') {
      this.to('spring');
      this.audio.strain();
      return;
    }
    this.speed = clamp(this.k.v.dot(this.course.way(2, _a)), 2, 40);
    this.to('cross');
  }

  /* ---------------------------------------------------------------- what to do there */
  /** Draws the next move from the bag, refilling it when it runs out. The specials go in once it has been hurt. */
  private draw(only?: readonly DragonMove[]) {
    for (let tries = 0; tries < 12; tries++) {
      if (!this.bag.length) {
        const rage = this.rage;
        this.bag.push('spit', 'breath', 'lob', 'lunge', 'scythe', 'wave');
        if (rage > 0) this.bag.push('scythe', 'hunt');
        if (rage > 1) this.bag.push('storm', 'wave');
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
    this.went.copy(this.spot);
    if (this.settled) return void this.choose(skiff, this.sees(skiff.mark) ? skiff.mark : this.went, 105, 34);
    const rage = this.rage,
      s = skiff.mark;
    if (this.hunts > 0) {
      this.hunts--;
      this.plan = ['hunt'];
    } else if (this.owed === 'leap' && s.y < CFG.lavaY + 62 && this.ambush(skiff)) {
      this.owed = null;
      this.flee = false;
      this.dry = 0;
      this.plan = ['leap'];
      return;
    } else if (this.owed === 'hunt' || this.owed === 'leap') {
      this.owed = null;
      this.plan = ['hunt'];
      this.hunts = rage > 1 ? 1 : 0;
    } else {
      if (this.flee) {
        // hurt, it makes for another reach, a long way from you if there is one
        this.flee = false;
        const far = REACHES.map((_, i) => i).filter(i => i !== this.lair && Math.hypot(REACHES[i][0] - s.x, REACHES[i][1] - s.z) > 150),
          any = REACHES.map((_, i) => i).filter(i => i !== this.lair),
          from = far.length ? far : any;
        this.lair = from[(Math.random() * from.length) | 0];
        this.hold = 3;
      }
      if (this.owed) {
        this.plan = [this.owed];
        this.owed = null;
      } else if (++this.dry > 1 && Math.random() < 0.7 && s.y < CFG.lavaY + 62 && this.ambush(skiff)) {
        // every second or third time it comes at you straight out of the lava, if there is a clear way
        this.dry = 0;
        this.plan = ['leap'];
        return;
      } else {
        this.plan = [this.draw()];
        // a hunt is one breach right under you, or two at the end
        if (this.plan[0] === 'hunt') this.hunts = rage > 1 ? 1 : 0;
        // one thing at a time, until it is angry: then sometimes two. A lunge carries it away, so it comes last
        else if (this.plan[0] !== 'storm' && Math.random() < rage * 0.25) {
          const more = this.draw(['spit', 'lob', 'scythe', 'wave', 'lunge']);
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
  /** Bursts up out of the lava: to its full height, or in a hunt right over and back in somewhere beyond you. */
  private emerge(skiff: PlayerSkiff) {
    const L = CFG.lavaY,
      P = this.spot,
      s = skiff.mark,
      room = this.space,
      up = (h: THREE.Vector3, rows: readonly (readonly [number, number])[]) => rows.map(([w, y]) => V(P.x + h.x * w, L + y, P.z + h.z * w));
    if (!this.settled || this.near < 190) this.audio.roar();
    this.site = null;
    if (this.plan[0] === 'hunt') {
      let best = Infinity,
        line: THREE.Vector3[] = [],
        end = P;
      for (const q of this.crags.pools) {
        const h = V(q.p.x - P.x, 0, q.p.z - P.z),
          D = h.length();
        if (D < 62 || D > 125) continue;
        h.multiplyScalar(1 / D);
        const c = [
            ...up(h, [
              [0, -66],
              [0, -42],
              [0, -14],
              [2, 18],
              [D * 0.27, 50],
              [D * 0.6, 50],
              [D - 9, 20],
              [D, -14],
              [D + 5, -56],
              [D + 7, -100],
              [D + 8, -130],
            ]),
          ],
          // over your head, or near it
          cost = judge(c, room, best) + (1 - (h.x * (s.x - P.x) + h.z * (s.z - P.z)) / (Math.hypot(s.x - P.x, s.z - P.z) || 1)) * 12 + rand(12);
        if (cost >= best) continue;
        best = cost;
        line = c;
        end = q.p;
      }
      if (line.length) {
        this.plan.shift();
        this.course.lay(line);
        this.spat = false;
        this.start('breach', 50);
        this.spot.copy(end);
        return;
      }
      this.plan = ['spit'];
      this.hunts = 0;
    }
    if (this.plan[0] === 'leap') {
      if (this.vault(skiff)) return;
      this.plan = ['spit'];
    }
    const high = MOVES[this.plan[0] ?? 'spit'].high,
      h = V(s.x - P.x, 0, s.z - P.z).normalize();
    this.course.lay(
      up(h, [
        [0, -66],
        [0, -42],
        [0, -14],
        [0, high - 22],
        [2, high],
        [11, high + 3],
        [21, high - 2],
      ]),
    );
    this.start('rise', this.fierce ? 56 : 40);
  }
  /** A way low and flat out of the lava at a place, straight through where you are, and down on its belly in the lava beyond; or none, if there is
      no room for that. */
  private lane(P: THREE.Vector3, skiff: PlayerSkiff, tries: number) {
    const L = CFG.lavaY,
      s = _d.copy(skiff.mark).addScaledVector(skiff.markV, 0.3),
      D = Math.hypot(s.x - P.x, s.z - P.z),
      y = clamp(s.y - L, 13, 52);
    if (D < 34 || D > 130) return null;
    const hx = (s.x - P.x) / D,
      hz = (s.z - P.z) / D;
    let best = 260,
      line: THREE.Vector3[] | null = null;
    for (let i = 0; i < tries; i++) {
      const a = rand(-0.65, 0.65) * (i / tries),
        ex = hx * Math.cos(a) - hz * Math.sin(a),
        ez = hz * Math.cos(a) + hx * Math.sin(a),
        E = 46 + y * 0.7 + rand(0, 46),
        at = (w: number, e: number, h: number) => V(P.x + hx * w + ex * e, L + h, P.z + hz * w + ez * e);
      let ok = true;
      for (let q = E - 16; ok && q < E + 34; q += 8) {
        const g = at(D, q, 0);
        ok = this.world.lavaDepth(g.x, g.z) > 4 && this.crags.room(g.x, L + 34, g.z) > 13;
      }
      if (!ok) continue;
      const c = [at(-40, 0, -58), at(-28, 0, -40), at(-13, 0, -17), at(D * 0.16, 0, 9), at(D * 0.6, 0, y * 0.8 + 3), at(D, 0, y), at(D, E * 0.3, y + 1), at(D, E * 0.66, lerp(y, 8, 0.5)), at(D, E, STUCK.high + 2), at(D, E + 14, STUCK.high), at(D, E + 30, STUCK.high)],
        cost = judge(c, this.space, best);
      if (cost >= best) continue;
      best = cost;
      line = c;
    }
    return line && { line, D, yaw: Math.atan2(hx, hz) };
  }
  /** Picks lava to leap at you out of. False if there is none with a clear way to you and through. */
  private ambush(skiff: PlayerSkiff) {
    const s = skiff.mark,
      far = (q: Pool) => Math.hypot(q.p.x - s.x, q.p.z - s.z),
      near = this.crags.pools.filter(q => far(q) > 64 && far(q) < 116 && Math.hypot(q.p.x - this.went.x, q.p.z - this.went.z) > 60);
    for (let i = 0; i < 14 && near.length; i++) {
      const [q] = near.splice((Math.random() * near.length) | 0, 1);
      if (!this.world.sight(_a.copy(q.p).setY(CFG.lavaY + 12), s)) continue;
      const way = this.lane(q.p, skiff, 24);
      if (!way) continue;
      this.way = way;
      this.spot.copy(q.p);
      return true;
    }
    return false;
  }
  /** Leaps. False if it has no way to. */
  private vault(skiff: PlayerSkiff) {
    // if you got to where it can't follow, it goes where you were: running is a way to dodge it, and it ends up just as stuck
    const way = this.lane(this.spot, skiff, 70) ?? this.way;
    this.way = null;
    if (!way) return false;
    this.plan.length = 0;
    this.course.lay(way.line);
    this.past = way.D + 26;
    this.bit = false;
    this.start('leap', 58);
    this.yaw.set((this.aim.yaw = way.yaw));
    this.audio.shriek();
    return true;
  }
  private start(mode: Mode, speed: number) {
    this.course.at(0, _c);
    const d = this.course.way(20, _d);
    this.lay(_c.x, _c.y, _c.z, d.x * 0.01 + Math.sin(this.yaw.x) * 1e-4, 1, d.z * 0.01);
    // it comes up belly to you
    this.course.at(this.course.long, _a).sub(_c);
    this.yaw.set((this.aim.yaw = bearing(_a)));
    this.speed = speed;
    this.to(mode);
  }

  /* ---------------------------------------------------------------- moving */
  /** One step along the course: gathering speed, slower uphill than down, and easing to `end` by the time it gets there. True
      once it has. */
  private follow(dt: number, pace: number, end: number, push = 26, through = false) {
    const c = this.course,
      k = this.k,
      way = c.way(c.s, _a),
      hard = this.fierce,
      // every stroke shoves it along, and in a fight it falls faster than it climbs by a good deal
      most = Math.min(pace * (1 - (through ? 0 : hard ? 0.42 : 0.28) * way.y) * (1 + (hard ? 0.13 : through ? 0 : 0.16) * this.body.drive) * (this.stun > 0 ? 0.55 : 1), Math.sqrt(end * end + (hard ? FIERCE.brake : 44) * Math.max(0, c.left)));
    this.speed += clamp(most - this.speed, -70 * dt, (hard ? push * 1.5 : push) * dt);
    c.s += Math.max(this.speed, 1) * dt;
    c.at(c.s, k.at);
    k.v.copy(way).multiplyScalar(this.speed);
    // it turns with the way ahead of it, and leans the harder it turns
    const ahead = c.way(c.s + 3 + this.speed * 0.12, _b),
      a = this.aim,
      level = Math.hypot(ahead.x, ahead.z),
      bend = level > 0.25 && Math.hypot(way.x, way.z) > 0.25 ? apart(bearing(ahead), bearing(way)) / (3 + this.speed * 0.12) : 0;
    if (level > 0.2) a.yaw = bearing(ahead);
    a.pitch = Math.asin(clamp(ahead.y, -1, 1)) * 0.94;
    a.roll = clamp(Math.atan((bend * this.speed * this.speed) / 26), -1.15, 1.15);
    a.most = 3.4;
    // rock nearer than it reckoned
    if (k.at.y < this.world.lid + 8 && this.mode !== 'rise' && !through) {
      const d = way.y < -0.5 || k.at.y < CFG.lavaY + 14 ? 99 : this.crags.near(k.at, _n);
      this.aside.to(d < 10 ? _n.multiplyScalar(10 - d) : _n.set(0, 0, 0), dt);
      k.at.add(this.aside.x);
    }
    return c.left <= 0;
  }
  /** Standing on its wings at one spot: never quite still, and sinking when it is spent. */
  private lift(dt: number, skiff: PlayerSkiff | null, sink = 0) {
    const T = TIME.value,
      k = this.k,
      a = this.aim;
    _a.copy(this.perch);
    _a.x += Math.sin(T * 0.62) * 2.6;
    _a.z += Math.sin(T * 0.47 + 1) * 2.6;
    _a.y += Math.sin(T * 0.8) * 1.3 - sink;
    // it draws back to strike with its whole body, not only its neck, and in a fight throws all of it forward as it lets go
    const hard = this.fierce;
    _a.addScaledVector(this.face, (hard ? -10 : -7) * Math.max(0, this.want.pull) + (hard ? 8 * k.snap : 0));
    this.float.k = hard ? FIERCE.poise + 3 * k.snap : 1.7;
    this.float.to(_a, dt);
    k.at.copy(this.float.x);
    k.v.copy(this.float.v);
    if (skiff) {
      const to = _b.subVectors(skiff.mark, k.at),
        off = Math.hypot(to.x, to.z);
      // crowded, it backs away on its wings, so that you can see the whole of it
      // and comes in for what it can only do close by. Attacking and out of breath it gives way less, or there would be no getting at it
      const calm = !this.move && this.winded <= 0,
        near = this.coming ? -ROOM.pace * smooth(0, 0.35, this.comeT) : calm ? smooth(ROOM.far, ROOM.full, to.length()) * ROOM.back : smooth(58, 36, to.length()) * 15;
      if (near && this.stun <= 0 && off > 1) {
        const e = Math.sign(near) * 12,
          x = this.perch.x - (to.x / off) * near * dt,
          z = this.perch.z - (to.z / off) * near * dt,
          wx = x - (to.x / off) * e,
          wz = z - (to.z / off) * e;
        if (this.crags.room(wx, this.perch.y, wz) > 22 && this.world.lavaDepth(wx, wz) > 4) {
          this.perch.x = x;
          this.perch.z = z;
        } else this.comeT = ROOM.last;
      }
      if (off > 12) {
        const you = bearing(to);
        a.yaw = this.regard.look(dt, you, this.yaw.x, !!this.coming || this.turns) + (this.move === 'scythe' ? 0.5 * apart(bearing(this.slash), you) : 0);
      }
    }
    if (!skiff) a.most = hard ? 1.8 : 1.15;
    else a.most = this.stun > 0 ? 0.2 : this.move === 'breath' ? 0.35 : this.winded > 0 ? TURN.spent : this.regard.lost > TURN.patience ? TURN.whirl : this.move === 'scythe' ? 1.8 : this.move || this.coming || this.turns ? TURN.keen : TURN.slow;
    a.pitch = 0.62 - sink * 0.02;
    a.roll = clamp(apart(a.yaw, this.yaw.x) * 0.3, -0.25, 0.25);
  }
  /** The ground it stands on, here. The islands are not level, so each end of it goes by what is under that. */
  private under(x: number, z: number) {
    const top = this.top?.c.top;
    if (top === undefined) return this.world.floor(x, z);
    return top > CFG.seaY ? clamp(this.world.ground(x, z, top + 9), top - 4, top + 4) : top;
  }
  /** On its feet: carries its chest and its hips over the ground each is above. */
  private plant(dt: number, cut = false) {
    const k = this.k,
      d = flat(this.stance, _d),
      lie = this.settled ? smooth(0, 1, this.laid) : 0,
      high = (x: number, z: number, laid: number) => this.under(x, z) + lerp(STAND, laid, lie) + Math.sin(TIME.value * 1.3) * lerp(0.25, 0.12, lie);
    k.lie = lie;
    k.nap = lie * this.doze;
    k.curl = this.curl;
    _a.copy(this.mid).addScaledVector(d, HALF);
    _a.y = high(_a.x, _a.z, LYING.chest);
    _b.copy(this.mid).addScaledVector(d, -HALF);
    _b.y = high(_b.x, _b.z, LYING.hips) - 0.8 * (1 - lie);
    if (this.settled && !lie) _b.y += Math.max(0, Math.sin(this.pitch.x - Math.atan2(_a.y - _b.y, HALF * 2))) * HAUNCH;
    if (cut) {
      this.chest.set(k.at);
      this.chest.v.copy(k.v).multiplyScalar(0.4).setY(Math.max(-26, k.v.y));
      this.rump.set(this.settled ? k.hipsAt : _b);
    }
    this.chest.to(_a, dt);
    this.rump.to(_b, dt);
    k.at.copy(this.chest.x);
    k.v.copy(this.chest.v).setY(0);
    k.hipsAt.copy(this.rump.x);
    k.out.copy(UP);
    k.outHips.copy(UP);
    const a = this.aim;
    a.yaw = this.stance;
    a.pitch = 0.06 * (1 - lie) + Math.atan2(_a.y - _b.y, HALF * 2) * (this.settled ? 0.8 : 0);
    a.roll = 0;
    a.most = 3;
  }
  private steer(dt: number, skiff: PlayerSkiff, game: GameManager, live: boolean) {
    const k = this.k,
      p = k.at,
      L = CFG.lavaY,
      rage = this.rage,
      c = this.course,
      a = this.aim,
      T = this.modeT,
      W = this.want;
    // what the body is asked for, unless the moment says otherwise
    let hover = 0,
      effort = 0.5,
      spread = 1,
      raise = 0,
      flare = 0,
      arch = 0.42,
      crouch = 0,
      limp = this.stun > 0 ? 0.8 : 0,
      foot = 0,
      footRate = 6;
    k.legs = 'trail';
    k.threat = k.sleek = k.held = 0;
    switch (this.mode) {
      case 'under': {
        // still going down, out of sight. The lava boils where it will come up, to warn you
        const s = this.spot;
        if (T <= dt) this.trip = this.settled ? Math.max(3, c.left / 48) : { hunt: 2.1, leap: 2.7 }[this.plan[0] as string] ?? 2.1;
        if (c.left > 0) this.follow(dt, this.fierce ? 60 : 48, 30);
        spread = 0.1;
        effort = 0;
        k.legs = 'tuck';
        // its back shoves up the lava all the way there, and then the lava heaves over it
        const run = this.trip * 0.8;
        if (T <= dt) {
          this.surge.swim(this.went, s, run);
          if (this.plan[0] === 'leap' && !this.settled && live) {
            this.audio.rush(this.trip);
          }
        }
        this.surge.boil(s, smooth(run - 0.35, this.trip, T));
        if (T > this.trip && c.left <= 0) this.emerge(skiff);
        break;
      }
      case 'rise': {
        // nose first, wings shut; then they are thrown open over the lava and it hauls itself up on them
        const end = this.follow(dt, this.fierce ? FIERCE.rise : 46, 6, 60),
          out = smooth(L + 2, L + 14, p.y);
        spread = 0.06 + 0.98 * out;
        effort = out;
        flare = out * (1 - smooth(0.7, 1, c.s / c.long));
        hover = smooth(0.45, 0.9, c.s / c.long);
        a.pitch = lerp(a.pitch, 0.62, hover);
        arch = lerp(0.1, 0.9, hover);
        k.legs = hover > 0.4 ? 'hang' : 'tuck';
        if (end) this.risen();
        break;
      }
      case 'hold': {
        if (this.settled) {
          this.tend(dt, skiff, game);
          hover = 1;
          effort = this.hang === 'shake' ? 1 : 0.8;
          arch = 0.92;
          k.legs = 'hang';
          break;
        }
        const spent = this.winded > 0 ? 1 : 0;
        const gather = this.move === 'wave' ? smooth(0, 0.85, this.moveT) : 0;
        this.lift(dt, skiff, spent * 7 + (this.stun > 0 ? 9 : 0) - gather * 11);
        raise = 0.95 * gather;
        flare = 0.5 * gather;
        hover = 1;
        effort = lerp(0.85, 0.6, spent) + 0.15 * Math.max(0, W.pull);
        limp = Math.max(limp, spent * 0.55);
        arch = 0.92;
        k.legs = this.move === 'lunge' ? 'strike' : gather > 0.3 ? 'reach' : 'hang';
        k.threat = this.move ? 1 : 0;
        if (T > 24 && !this.move) this.leave(skiff, false); // never stuck up there
        break;
      }
      case 'cross': {
        // on show, and yours to chase and shoot at: it attacks from places, not on the way between them
        const s = this.site!,
          lava = s.kind === 'lava',
          sky = p.y > CFG.seaY,
          pace = this.phase === 'leaving' ? 60 : this.settled ? (s.kind === 'air' ? 34 : sky ? 32 : 27) : FIERCE.cross * this.tempo;
        const end = this.follow(dt, pace, lava ? 40 : s.kind === 'air' ? pace : (s.kind === 'wall' ? 15 : 9) * (this.fierce ? 1.7 : 1));
        // a few strokes and a glide, hard work uphill, and none at all well downhill
        effort = clamp(0.48 + k.v.y / 26 + (this.speed < pace * 0.7 ? 0.3 : 0), 0.08, 1);
        spread = lerp(0.62, 1, smooth(9, 26, this.crags.near(c.at(c.s + 14, _b), _n)));
        if (sky) {
          // it draws its wings in where there is little room for them; most of all over the crater, and in the break in its rim, which it leaves by
          const over = smooth(114, 96, Math.hypot(p.x - PEAK.x, p.z - PEAK.z));
          spread = lerp(0.68, 1, smooth(14, 34, this.day.room(_b.x, _b.y, _b.z)));
          spread = Math.min(spread, lerp(1, 0.5, smooth(98, 76, p.y) * over));
          spread = lerp(spread, 0.35, smooth(66, 46, p.y) * over);
        }
        if (lava) {
          if (c.left < 176) {
            this.to('dive');
          }
        } else if (s.kind === 'air') {
          // it never stops, and the rest of its day goes on from there
          if (this.day.now === 'chime' && !this.rang && game.home.chime(p)) this.rang = true;
          if (this.join(skiff, live)) break;
          if (end) this.day.now === 'soar' && !sky ? this.set('up') : this.onward(skiff);
        } else {
          // coming in: up go the wings to brake, and its feet reach for the rock
          const near = smooth(34, 8, c.left);
          flare = near;
          hover = near * 0.8;
          effort = Math.max(effort, near);
          arch = lerp(0.42, 0.7, near);
          a.pitch = lerp(a.pitch, s.kind === 'top' && !s.top.broad ? 0.32 : 0.6, near);
          a.roll *= 1 - near;
          if (c.left < 30 && s.kind !== 'over') k.legs = 'reach';
          if (end) this.arriveOn(s);
        }
        break;
      }
      case 'dive': {
        // wings shut, over and in
        const end = this.follow(dt, this.fierce ? FIERCE.dive : 46, 30, 34),
          down = smooth(170, 142, c.left);
        spread = lerp(1, 0.08, down);
        effort = 0.4 * (1 - down);
        arch = lerp(0.42, 0.05, down);
        if (down > 0.5) k.legs = 'tuck';
        if (p.y < L - 30 || end) {
          this.surface(skiff);
          this.to('under');
        }
        break;
      }
      case 'lunge': {
        // thrown at where you were, and on past you into the lava beyond
        const end = this.follow(dt, 76 + rage * 4, 40, 150),
          there = c.s < this.past + 20;
        effort = there ? 1 : 0.4;
        spread = there ? 0.8 : lerp(1, 0.08, smooth(170, 142, c.left));
        arch = -0.1;
        W.gape = there ? 1 : 0;
        W.pull = there ? -0.7 : 0;
        k.legs = there ? 'strike' : c.left < 150 ? 'tuck' : 'trail';
        k.threat = 1;
        if (!this.bit && live && !skiff.phased && this.mouth.distanceTo(skiff.pos) < 9) {
          this.bit = true;
          game.scorch(p, 11, 46, 14);
        }
        if (p.y < L - 30 || end) {
          this.surface(skiff);
          this.to('under');
        }
        break;
      }
      case 'leap': {
        // low and flat, right through where you were. Miss, and it comes down so hard that the lava has set round it before it can get out
        const end = this.follow(dt, 84, 30, 190),
          there = c.s < this.past + 34,
          down = smooth(46, 12, c.left),
          out = smooth(L + 1, L + 10, p.y);
        effort = there ? 0.5 * out : 0.9;
        spread = lerp(0.06 + 0.7 * out, 1, down);
        raise = 0.5 * down;
        flare = down;
        arch = lerp(-0.15, 0.4, down);
        W.gape = there ? 1 : 0.35;
        W.pull = there ? -0.8 : 0;
        W.heat = 0;
        k.legs = down > 0.3 ? 'reach' : 'strike';
        k.threat = 1;
        if (!this.bit && live && !skiff.phased && this.mouth.distanceTo(skiff.pos) < 9) {
          this.bit = true;
          k.snap = 1;
          game.scorch(p, 11, 46, 14);
        }
        if (end) {
          this.to('mired');
          this.float.set(p);
          this.float.v.copy(k.v);
          this.stance = this.yaw.x;
          this.surge.burst(p.x + k.v.x * 0.12, p.z + k.v.z * 0.12, 0.9, false);
          this.jolt(p, 1, game);
          this.audio.boom(p.x, p.z);
        }
        break;
      }
      case 'mired': {
        // held to the belly in crust: it hauls at it, slowly and with all of itself, and between two pulls it hangs there. Up and back,
        // and only a little to one side and then the other: quick wrenches from side to side looked like a fit
        const hold = (this.bit ? STUCK.hit : STUCK.miss - rage * 0.45) + (this.stun > 0 ? 1 : 0),
          left = hold - T,
          beat = 1.9,
          n = T / beat,
          tug = left > 0 ? smooth(0.2, 0.55, n % 1) * smooth(1, 0.68, n % 1) : 0,
          side = Math.floor(n) & 1 ? 1 : -1;
        this.float.k = 4;
        _a.copy(this.float.x).addScaledVector(this.float.v, 0.08).setY(L + STUCK.high - 1 + tug * 3.2);
        if (left < 0) {
          // and at last it lets the lava have it, and swims out from under
          this.fell = Math.min(60, this.fell + 80 * dt);
          p.y -= this.fell * dt;
          k.v.set(0, -this.fell, 0);
        } else {
          this.fell = 0;
          this.float.to(_a, dt);
          this.float.v.x *= Math.exp(-3.5 * dt);
          this.float.v.z *= Math.exp(-3.5 * dt);
          p.copy(this.float.x);
          k.v.copy(this.float.v);
        }
        // which side of it you are on, once, for the glance it gives you
        if (T <= dt) this.over = apart(Math.atan2(skiff.mark.x - p.x, skiff.mark.z - p.z), this.stance) < 0 ? -1 : 1;
        this.tug = tug;
        a.pitch = left < 0 ? 0.75 : 0.2 + tug * 0.34;
        a.yaw = this.stance + side * tug * 0.07;
        a.roll = side * tug * 0.15;
        a.most = 4;
        hover = 0.5;
        effort = left < 0 ? 0 : 0.25 + 0.75 * tug;
        spread = left < 0 ? 0.1 : 1;
        raise = left < 0 ? 0 : 0.35;
        arch = 0.5 + 0.35 * tug;
        limp = left > 0 ? Math.max(limp, 0.5 * (1 - tug)) : 0;
        k.legs = 'reach';
        this.winded = Math.max(0, left); // easier to hurt, as when it is out of breath
        W.gape = 0.35 + 0.6 * tug;
        W.heat = W.pull = 0;
        if (T > 0.5 && left > 0.2 && Math.floor((T - dt) / beat + 0.7) !== Math.floor(T / beat + 0.7)) this.audio.stuck();
        this.surge.grip(left > 0 ? p : null, smooth(0.15, 0.9, T), tug);
        if (left < 0 && (p.y < L - 30 || T > hold + 3)) {
          this.surface(skiff);
          this.to('under');
          c.s = c.long;
        }
        break;
      }
      case 'slam': {
        // wings thrown up, it drops on to the lava belly first, and a wave as high as a tower rolls out from under it
        const flatOut = L + STUCK.high - 1;
        spread = 1;
        k.legs = 'reach';
        k.threat = 1;
        arch = 0.6;
        a.pitch = 0.08;
        a.roll = 0;
        a.most = 3;
        if (this.fell > 0) {
          this.fell = Math.min(90, this.fell + 170 * dt);
          p.y = Math.max(flatOut, p.y - this.fell * dt);
          k.v.set(0, -this.fell, 0);
          raise = 0.95;
          hover = 0.4;
          if (p.y <= flatOut) {
            this.fell = 0;
            this.modeT = 0;
            this.float.set(p);
            this.float.v.set(0, -30, 0);
            this.surge.burst(p.x, p.z, 1.1, false);
            Object.assign(this.tide, { x: p.x, z: p.z, r: 10, hit: false });
            this.audio.surf(p.x, p.z);
            this.jolt(p, 1.3, game);
          }
        } else {
          // it wallows there a moment, and then hauls itself out on its wings
          this.float.k = 5;
          this.float.to(_a.copy(p).setY(flatOut), dt);
          p.copy(this.float.x);
          p.y = Math.max(p.y, L + 1.5);
          k.v.copy(this.float.v);
          hover = 0.3;
          raise = lerp(-0.35, 0.8, smooth(0.35, 0.85, T));
          limp = Math.max(limp, 0.6 * (1 - smooth(0.4, 0.8, T)));
          if (T > 0.95) {
            this.pour = 1.7;
            this.surge.burst(p.x, p.z, 0.5, true);
            this.float.v.set(0, 52, 0);
            this.to('hold');
            this.done(1);
          }
        }
        break;
      }
      case 'breach': {
        // straight up at you out of the lava, over the top, and back in
        const end = this.follow(dt, 56, 30, 40),
          out = smooth(L + 2, L + 14, p.y),
          over = smooth(150, 118, c.left);
        spread = lerp(0.06 + out, 0.08, over);
        effort = out * (1 - over);
        k.legs = over > 0.5 ? 'tuck' : 'strike';
        k.threat = 1;
        arch = 0.3;
        W.gape = W.heat = this.spat ? 0 : out;
        if (!this.spat && c.way(c.s, _b).y < 0.2) {
          this.spat = true;
          const s = skiff.mark;
          if (live && this.phase === 'fight' && this.pos.distanceTo(s) < 140 && this.world.sight(this.mouth, s)) this.volley(skiff, rage ? 3 : 1);
        }
        if (this.phase === 'rise') this.phase = 'fight';
        if ((p.y < L - 30 && c.s > c.long / 2) || end) {
          this.surface(skiff);
          this.to('under');
        }
        break;
      }
      case 'land': {
        const d = flat(this.stance, _d);
        if (this.settled) {
          // at home it has time: tail low, it brakes on its wings, feels for the ground with its feet, back ones first, and gives its weight to them
          _a.copy(this.mid).addScaledVector(d, HALF);
          this.float.to(_a.setY(p.y), dt);
          k.hipsAt.copy(this.float.x).addScaledVector(d, -HALF * 2).setY(p.y - Math.sin(this.pitch.x) * HALF * 2);
          const h = Math.min(p.y - this.under(p.x, p.z), k.hipsAt.y + 0.8 - Math.sin(this.pitch.x) * HAUNCH - this.under(k.hipsAt.x, k.hipsAt.z)) - STAND;
          this.fell = Math.min(this.fell + 60 * dt, 4 + Math.max(0, h) * 1.3);
          p.set(this.float.x.x, p.y - this.fell * dt, this.float.x.z);
          k.v.set(this.float.v.x, -this.fell, this.float.v.z);
          a.pitch = lerp(0.08, 0.4, smooth(5, 20, h));
          a.roll = 0;
          a.yaw = this.stance;
          hover = 0.7;
          flare = 1;
          effort = lerp(0.5, 0.9, smooth(18, 6, h));
          k.legs = 'reach';
          arch = 0.6;
          spread = lerp(this.broad, 1, smooth(4, 24, h));
          foot = smooth(7, 2, h);
          footRate = 12;
          if (h < 0.5) this.strike(game, skiff);
          break;
        }
        // in a fight it lets itself fall the last of the way, all of it at once, and hits hard
        this.fell = Math.min(68, this.fell + 130 * dt);
        const low = (this.top ? this.top.c.top : this.world.floor(p.x, p.z)) + STAND;
        _a.copy(this.mid).addScaledVector(d, HALF);
        this.float.to(_a.setY(p.y), dt);
        p.set(this.float.x.x, p.y - this.fell * dt, this.float.x.z);
        k.v.set(this.float.v.x, -this.fell, this.float.v.z);
        k.hipsAt.copy(p).addScaledVector(d, -HALF * 2);
        a.pitch = this.top?.broad ? 0.4 : 0.3;
        a.roll = 0;
        a.yaw = this.stance;
        hover = 0.7;
        flare = 1;
        effort = 0.3;
        k.legs = 'reach';
        arch = 0.6;
        if (p.y <= low + 1.5) this.strike(game, skiff);
        break;
      }
      case 'climb': {
        // it slams on to the wall and hangs there a moment, then hauls itself up it, a pull at a time, over the edge and on to the top
        const s = this.site as Extract<Site, { kind: 'wall' }>,
          rail = s.ladder,
          GRAB = this.fierce ? 0.3 : 0.42,
          on = smooth(0, GRAB, T);
        if (T > GRAB && T - dt <= GRAB) {
          this.stamp = 0.4;
          for (const l of this.body.legs) this.crumble(l.fore || l.on > 0 ? l.foot : p, 9, 16);
          this.burstOff(p, s.side, 1);
          this.jolt(p, 0.9, game);
        }
        if (T > GRAB + 0.55) {
          const heave = 0.5 + 0.5 * Math.sin(T * 4.6);
          rail.s = Math.min(rail.s + dt * (this.fierce ? 7 + 21 * heave : 6 + 13 * heave) * (this.stun > 0 ? 0.3 : 1), rail.long);
          crouch = 0.35 * (1 - heave);
        }
        const u = rail.s,
          t = rail.way(u, _d),
          tip = -(t.x * s.side.x + t.z * s.side.z),
          hips = rail.way(u - HALF * 2, V());
        rail.at(u, _a);
        if (on < 1) p.copy(this.float.x).lerp(_a, on * on);
        else p.copy(_a);
        k.v.copy(t).multiplyScalar(on < 1 ? 0 : 9);
        rail.at(u - HALF * 2, k.hipsAt);
        // out of the rock is square to the way it climbs
        k.out.copy(s.side).multiplyScalar(t.y).addScaledVector(UP, tip).normalize();
        k.outHips.copy(s.side).multiplyScalar(hips.y).addScaledVector(UP, -(hips.x * s.side.x + hips.z * s.side.z)).normalize();
        _b.subVectors(p, k.hipsAt);
        a.pitch = Math.atan2(_b.y, -(_b.x * s.side.x + _b.z * s.side.z));
        a.yaw = Math.atan2(-s.side.x, -s.side.z);
        a.roll = 0;
        foot = T > GRAB * 0.7 ? 1 : 0;
        footRate = 14;
        k.legs = 'reach';
        flare = T < 0.9 ? 1 - smooth(0.4, 0.9, T) : 0;
        spread = lerp(1, 0.12, smooth(0.5, 1.6, T));
        effort = 0;
        arch = 0.55;
        const m = s.top.c;
        // on top, with its hips over the edge: from here on it is standing
        if ((k.hipsAt.x - m.x) * s.side.x + (k.hipsAt.z - m.z) * s.side.z < HALF + 0.8 && tip > 0.95) {
          this.top = s.top;
          this.mid.addVectors(p, k.hipsAt).multiplyScalar(0.5);
          this.stance = a.yaw;
          this.upright(skiff);
        }
        break;
      }
      case 'stand': {
        if (this.settled && this.waits) {
          this.greet(dt);
          // its wings up first, and then open: the rim stands close on either side
          const proud = smooth(ROAR - 0.6, ROAR + 0.3, this.roused);
          foot = 1;
          footRate = 14;
          spread = lerp(0.1, 1, proud);
          raise = 0.9 * smooth(ROAR - 1.3, ROAR - 0.5, this.roused);
          effort = 0;
          arch = 0.9;
          k.legs = 'hang';
          break;
        }
        if (this.settled) {
          this.idle(dt, skiff);
          const z = this.doze,
            stretch = smooth(0.4, 1.1, T) * smooth(3, 2, T) * (this.lazed < 4 ? 1 : 0); // it opens its wings once as it settles
          foot = 1;
          footRate = 14;
          spread = 0.1 + 0.8 * stretch * this.broad;
          raise = 0.6 * stretch;
          effort = 0;
          arch = lerp(this.top?.broad ? 0.9 : 0.45, 0.25, z);
          limp = 0.56 * z; // its eyes half shut
          k.legs = 'hang';
          break;
        }
        this.footwork(dt, skiff);
        const spent = this.winded > 0 ? 1 : 0;
        foot = 1;
        footRate = 14;
        this.stamp = Math.max(0, this.stamp - dt);
        crouch = this.stamp > 0 ? 1 : spent * 0.5 + (this.stun > 0 ? 0.8 : 0) + Math.max(0, W.pull) * 0.45;
        // its first moment there it opens its wings and roars; attacking, it holds them half up
        const proud = this.modeT > 0.5 && this.modeT < 2.1 ? 1 : 0;
        spread = this.stun > 0 ? 0.5 : proud || this.phase === 'leaving' ? 1 : this.move ? 0.62 : this.stamp > 0 ? 0.9 : 0.12;
        raise = proud || this.move || this.phase === 'leaving' ? 0.75 : 0;
        effort = 0;
        arch = lerp(this.top?.broad ? 0.95 : 0.4, 0.35, spent);
        limp = Math.max(limp, spent * 0.5);
        k.legs = 'hang';
        k.threat = this.move ? 1 : proud * 0.6;
        if (this.phase === 'leaving') {
          if (T < 0.05) this.audio.roar();
          if (this.t > AWAKE && T > 1.6) this.escape();
        } else if (T > 26 && !this.move) this.leave(skiff, false);
        break;
      }
      case 'spring': {
        // it looks where it is going, and gathers itself with its wings thrown up, the rock starting to give under its claws
        const way = c.way(14, _d);
        this.stance += clamp(apart(bearing(way), this.stance), -0.7 * dt, 0.7 * dt);
        this.laid = damp(this.laid, 0, 5, dt);
        this.plant(dt);
        foot = 1;
        footRate = 14;
        crouch = smooth(0, this.fierce ? 0.45 : 0.7, T) * (this.settled ? 0.3 : 1);
        flare = smooth(0.15, 0.8, T);
        raise = 0.4 * flare;
        spread = smooth(0, 0.5, T) * this.broad;
        effort = 0;
        arch = 0.5;
        k.legs = 'hang';
        if (T > 0.35 && Math.random() < dt * 16) this.crumble(this.body.legs[Math.random() < 0.5 ? 0 : 2].foot, 1, 5);
        if (T > CROUCH / (this.fierce ? 1.35 : 1)) this.push(game);
        break;
      }
      case 'exit':
        if (!this.away) {
          // free: it pulls up and opens out all of itself where it is, wings, frill and voice
          this.lift(dt, null);
          a.pitch = 0.95 * smooth(0.2, 1, T);
          a.roll = 0;
          hover = 1;
          flare = 0.75 * smooth(0.5, 1.2, T);
          effort = lerp(1, 0.45, smooth(0.5, 1.2, T));
          arch = 1;
          k.legs = 'hang';
          W.gape = smooth(0.7, 1.1, T) * (1 - smooth(2, 2.3, T));
          if (T > 0.7 && T - dt <= 0.7) this.audio.roar();
          if (T > AWAKE) this.escape();
        } else {
          // and away: round to the volcano, up through it with all of it laid back, and wide open over the crater
          const { rush } = this,
            { sleek, held } = rush,
            was = c.s,
            end = this.follow(dt, rush.pace, 46, held ? 120 : 34, held > 0),
            burst = smooth(rush.mouth + 20, rush.mouth + 70, c.s) * smooth(rush.mouth + 190, rush.mouth + 120, c.s);
          k.sleek = sleek;
          k.held = held;
          k.rail = rush.rail;
          k.legs = sleek > 0.2 ? 'dart' : 'trail';
          spread = 1 - sleek;
          effort = lerp(clamp(0.55 + k.v.y / 40, 0.2, 1), 1, burst) * (1 - sleek);
          raise = 0.4 * burst;
          arch = 0.3 * (1 - held);
          W.gape = burst;
          if (was < rush.door - 112 && c.s >= rush.door - 112) this.audio.whoosh(1);
          if (was < rush.mouth + 24 && c.s >= rush.mouth + 24) this.audio.roar();
          if (sleek > 0.5) this.embers(dt);
          if (end) {
            this.phase = 'free';
            this.strikeT = 2.85;
            this.to('roam');
          }
        }
        break;
      case 'beside':
        if (!this.accompany(dt, skiff, game.camera)) {
          this.shy = this.lost < 2.5 ? APART : 5; // it only lost you: it comes again when you do
          this.set('soar');
        }
        effort = clamp(0.42 + (this.speed - 30) / 90 + k.v.y / 40, 0.1, 1);
        arch = 0.4;
        break;
      case 'roam':
        effort = this.circle(dt, game);
        arch = 0.4;
    }
    k.hover = hover;
    k.heft = damp(k.heft, this.fierce ? 1 : 0, 2, dt);
    k.effort = effort;
    k.spread = spread;
    k.raise = raise;
    k.flare = flare;
    k.arch = arch;
    k.crouch = crouch;
    if (this.mode !== 'stand' && this.mode !== 'spring') (k.lie = damp(k.lie, 0, 6, dt)), (k.nap = 0);
    k.limp = limp;
    k.foot = damp(k.foot, foot, foot ? footRate : 9, dt);
    if (k.foot < 0.01) k.foot = 0;
    // turned toward where it is meant to face, with weight
    this.yaw.most = a.most;
    this.yaw.to(a.yaw, dt);
    this.pitch.to(a.pitch, dt);
    this.roll.to(a.roll * (1 - k.foot), dt);
    if (this.twirl >= 0 && (this.twirl += dt / 1.7) >= 1) this.twirl = -1;
    turned(this.yaw.x, this.pitch.x, this.roll.x + (this.twirl < 0 ? 0 : TAU * smooth(0, 1, this.twirl) * this.flank), k.turn);
    if (k.rail && k.held) (k.rail(0, _a, _q), k.turn.slerp(_q, k.held));
    this.breakSurface(skiff, game, live);
    if (this.pour > 0) {
      this.pour -= dt;
      // off the trailing edges of its wings, its feet, its belly and its chin
      const { tips, legs } = this.body,
        i = (Math.random() * 7) | 0;
      if (i < 4) _a.lerpVectors(p, tips[i & 1], rand(0.35, 1));
      else _a.copy(i < 6 ? legs[(i & 1) * 2].foot : this.mouth);
      if (Math.random() < this.pour) this.surge.shed(_a, k.v, rand(0.4, 1.1));
    }
  }
  /** Through the surface of the lava, either way: its chest, and then its hips. */
  private breakSurface(skiff: PlayerSkiff, game: GameManager, live: boolean) {
    if (this.phase === 'free' && !this.settled) return;
    const p = this.pos,
      wet = p.y < CFG.lavaY,
      h = _c.set(0, 0, -HALF * 2).applyQuaternion(this.k.turn).add(p),
      wetHips = h.y < CFG.lavaY;
    const wetHead = this.mouth.y < CFG.lavaY - 1;
    if (wetHead !== this.wetHead) {
      // the nose is first through, and the whole swelling tears open over it
      this.wetHead = wetHead;
      if (this.mode !== 'slam' && this.mode !== 'mired') this.surge.burst(this.mouth.x, this.mouth.z, wetHead ? 0.5 : 0.8, !wetHead);
    }
    if (wet !== this.wet) {
      this.wet = wet;
      this.splash(p, wet ? 0.8 : 1, !wet);
      if (!wet) this.pour = 1.7;
      if (!wet && live) {
        if (!this.settled || this.near < 150) game.rig.shake(0.45);
        const q = skiff.pos;
        if (this.phase === 'fight' && Math.hypot(q.x - p.x, q.z - p.z) < 23 && q.y < CFG.lavaY + 48) game.scorch(p, 7);
      }
    }
    if (wetHips !== this.wetHips) {
      this.wetHips = wetHips;
      this.splash(h, 0.45, false);
    }
  }
  /** Out of the lava and up to its full height: on to whatever it came up to do. */
  private risen() {
    if (this.phase === 'rise') {
      this.phase = 'fight';
      this.audio.lament();
    }
    this.hover();
    this.gap = 1.1 / this.tempo;
  }
  private hover() {
    this.course.at(this.course.long, this.perch);
    this.float.set(this.pos);
    this.float.v.copy(this.k.v);
    this.move = this.coming = null;
    this.regard.set(this.yaw.x);
    this.peer.set(this.yaw.x, 0);
    const { now } = this.day;
    this.hang = now === 'stoke' || now === 'light' || now === 'look' ? now : 'shake';
    this.to('hold');
  }
  /** At the end of a flight to rock. */
  private arriveOn(s: Site) {
    this.landed = true;
    this.float.set(this.pos);
    this.float.v.copy(this.k.v);
    if (s.kind === 'wall') {
      s.ladder.s = HOLD_AT;
      return this.to('climb');
    }
    if (s.kind === 'over') return this.hover();
    if (!('top' in s)) return;
    this.top = s.top;
    this.stance = bearing(this.course.way(this.course.long, _a));
    this.touchdown(s.top, _a.setY(0).normalize(), this.mid);
    this.fell = 4;
    this.to('land');
  }
  /** All four feet hit the ground. */
  private strike(game: GameManager, skiff: PlayerSkiff) {
    const y = this.top ? this.top.c.top : this.world.floor(this.mid.x, this.mid.z);
    this.stamp = 0.42;
    if (this.settled) {
      // set down softly: the dust its wings blow out along the ground
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * TAU + rand(-0.12, 0.12),
          v = rand(12, 24);
        this.fx.puff(this.mid.x + Math.cos(a) * 10, y + 1.5, this.mid.z + Math.sin(a) * 10, Math.cos(a) * v, rand(2, 6), Math.sin(a) * v, rand(1, 1.8), rand(3, 6), ...DUST);
      }
      this.jolt(this.mid, 0.35, game);
      return this.land();
    }
    // dust thrown out low along the ground in a ring, with chips of rock over the top of it
    for (let i = 0; i < 44; i++) {
      const a = (i / 44) * TAU + rand(-0.12, 0.12),
        v = rand(22, 46);
      this.fx.puff(this.mid.x + Math.cos(a) * 9, y + 2, this.mid.z + Math.sin(a) * 9, Math.cos(a) * v, rand(3, 13), Math.sin(a) * v, rand(1.1, 2), rand(4, 8), ...DUST);
      if (i % 2) this.fx.shard(this.mid.x + Math.cos(a) * 8, y + 1, this.mid.z + Math.sin(a) * 8, Math.cos(a) * v * 0.45, rand(16, 38), Math.sin(a) * v * 0.45, rand(1.2, 2.2), rand(0.8, 2.2), ...CHIP);
    }
    this.fx.shock(this.mid.x, y + 1, this.mid.z, 42, 0.45, 0.55, 0.34, 0.22);
    this.jolt(this.mid, 1, game);
    this.k.foot = 0.8;
    this.upright(skiff);
  }
  /** On its feet: sees where you are, and where there is room walks a few steps that way first. */
  private upright(skiff: PlayerSkiff) {
    if (this.settled) return this.land();
    this.to('stand');
    this.plant(0, true);
    this.audio.roar();
    this.move = null;
    this.gap = 1.9;
    this.coming = null;
    this.regard.set(this.stance);
    this.peer.set(this.stance, 0);
    this.walking = this.turning = false;
    this.plan.length = 0;
    if (this.phase === 'leaving') return;
    const storm = this.owed === 'storm' && this.top?.broad;
    this.plan = [storm ? 'storm' : this.draw(['spit', 'breath', 'lob', 'lunge', 'scythe'])];
    if (storm) this.owed = null;
    this.flee = this.reeled = false;
    if (!this.top?.broad || this.plan[0] === 'storm') return;
    // across to the side you are on
    const c = this.top.c;
    _a.set(skiff.mark.x - c.x, 0, skiff.mark.z - c.z).setLength(c.r - 19);
    this.stroll.set(c.x + _a.x, c.top, c.z + _a.z);
    this.walking = this.stroll.distanceTo(this.mid) > 7;
  }
  /** Walking, or turning round where it stands to keep you in front of it. */
  private footwork(dt: number, skiff: PlayerSkiff) {
    const T = this.modeT;
    if (this.walking && T > 1.9 && this.stun <= 0) {
      _a.subVectors(this.stroll, this.mid).setY(0);
      const far = _a.length(),
        off = apart(bearing(_a), this.stance);
      this.stance += clamp(off, -0.75 * dt, 0.75 * dt);
      this.speed = damp(this.speed, (this.fierce ? WALK * 1.4 : WALK) * smooth(1.3, 0.4, Math.abs(off)) * smooth(0, 8, far), 3, dt);
      this.mid.addScaledVector(flat(this.stance, _b), this.speed * dt);
      if (far < 5 || T > 9 || this.flee) {
        this.walking = false;
        this.gap = Math.min(this.gap, 0.5);
      }
    } else {
      this.speed = damp(this.speed, 0, 5, dt);
      this.mid.addScaledVector(flat(this.stance, _b), this.speed * dt);
      const you = bearing(_a.subVectors(skiff.mark, this.mid)),
        off = apart(this.regard.look(dt, you, this.stance, this.turns), this.stance);
      if (Math.abs(off) > 0.9) this.turning = true;
      if (Math.abs(off) < 0.12) this.turning = false;
      const quick = this.turns ? 0.85 : 0.55;
      if (this.turning && T > 0.8 && this.stun <= 0 && this.move !== 'breath' && this.winded <= 0) this.stance += clamp(Math.abs(off) > BEHIND ? this.over || off : off, -quick * dt, quick * dt);
    }
    this.plant(dt);
  }
  /** The push off rock: the crouch let go all at once, the wings swept down, and loose rock left falling behind it. */
  private push(game: GameManager) {
    const p = this.pos,
      from = _d.copy(p);
    // from exactly where it is now
    this.course.at(0, _a);
    this.aside.set(from.sub(_a));
    this.speed = this.fierce ? 48 : 34;
    for (const l of this.body.legs) this.crumble(l.foot, l.fore ? 10 : 14, 18);
    this.burstOff(this.mid.setY(p.y - STAND), UP, 0.7);
    this.jolt(p, 0.8, game);
    this.before = this.top;
    this.top = null;
    if (this.phase === 'leaving' && !this.away) this.pull();
    else this.to(this.away ? 'exit' : 'cross');
  }
  /** Free, and off: round to the volcano's door, up through it, and out of the crater (uprush.ts). */
  private escape() {
    const up = this.mode === 'stand';
    this.rush.lay(this.pos, this.yaw.x, up, (x, y, z) => this.crags.room(x, y, z), (x, y, z) => this.day.room(x, y, z));
    this.site = null;
    this.away = true;
    this.aside.set(_a.set(0, 0, 0));
    if (up) {
      this.to('spring');
      this.audio.strain();
      return;
    }
    this.speed = clamp(this.k.v.dot(this.course.way(2, _a)), 4, 40);
    this.to('exit');
    this.modeT = AWAKE;
  }
  /** The fire it drags along with it up the vent. */
  private embers(dt: number) {
    const v = this.k.v;
    for (this.puffT += dt * 90; this.puffT > 1; this.puffT--) {
      const b = this.body.bones[(Math.random() * this.body.bones.length) | 0].position;
      this.fx.spark(b.x + rand(-3, 3), b.y + rand(-3, 3), b.z + rand(-3, 3), v.x * 0.35 + rand(-9, 9), v.y * 0.35 + rand(-9, 9), v.z * 0.35 + rand(-9, 9), rand(0.4, 1), rand(0.14, 0.34), 3.2, 1.4, 0.35, 0, 0.8);
    }
  }
  /** Free: wide circles outside the islands, and a tighter one for the last stand, still well outside the fight. */
  private circle(dt: number, game: GameManager) {
    const k = this.k,
      p = k.at,
      a = this.aim,
      close = game.warden.phase === 'last',
      R = close ? 205 : 306,
      cz = close ? -17 : -45,
      u = Math.atan2(p.z - cz, p.x) + (close ? 0.2 : 0.14),
      g = _c.set(Math.cos(u) * R, close ? 118 + Math.sin(u * 3) * 10 + 36 * smooth(0.6, 0, Math.abs(apart(u, OVER))) : 104 + Math.sin(u * 2) * 26, cz + Math.sin(u) * R);
    if (this.helpT >= 0) g.lerp(this.ally, 0.3); // it leans in toward the fight while it helps
    const far = p.distanceTo(g);
    this.speed = damp(this.speed, far > 100 ? 60 : close ? 34 : 30, 0.8, dt);
    _a.subVectors(g, p);
    const off = apart(bearing(_a), this.yaw.x);
    a.yaw = bearing(_a);
    a.most = clamp(this.speed / 46, 0.3, 1.2);
    a.pitch = clamp(Math.atan2(_a.y, Math.hypot(_a.x, _a.z)), -0.5, 0.5);
    a.roll = clamp(off * 1.1, -0.95, 0.95);
    // it goes the way it faces
    turned(this.yaw.x, this.pitch.x, 0, _q);
    k.v.set(0, 0, 1).applyQuaternion(_q).multiplyScalar(this.speed * (1 + 0.16 * this.body.drive));
    p.addScaledVector(k.v, dt);
    return clamp(0.45 + a.pitch * 1.4, 0.06, 1);
  }

  /* ---------------------------------------------------------------- weight */
  /** Rock that comes away from under a claw and falls. */
  private crumble(at: THREE.Vector3, n: number, v: number) {
    for (let i = 0; i < n; i++) {
      this.fx.shard(at.x + rand(-3, 3), at.y + rand(-2, 1), at.z + rand(-3, 3), rand(-v, v) * 0.6, rand(-2, v * 0.6), rand(-v, v) * 0.6, rand(1.4, 2.4), rand(0.6, n > 1 ? 2.6 : 1.1), ...CHIP);
      this.fx.puff(at.x + rand(-3, 3), at.y + rand(-3, 2), at.z + rand(-3, 3), rand(-v, v) * 0.6, rand(-7, 4), rand(-v, v) * 0.6, rand(0.8, 1.6), n > 1 ? rand(3.5, 6.5) : 1.6, ...DUST);
    }
  }
  /** Dust and chips thrown off rock it has just hit or left, away from it all round. */
  private burstOff(at: THREE.Vector3, out: THREE.Vector3, k: number) {
    for (let i = 0; i < 30 * k; i++) {
      _a.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize();
      _a.addScaledVector(out, 0.35 - _a.dot(out) * 0.7).multiplyScalar(rand(16, 40));
      const x = at.x - out.x * 9 + _a.x * 0.25,
        y = at.y + _a.y * 0.25,
        z = at.z - out.z * 9 + _a.z * 0.25;
      this.fx.puff(x, y, z, _a.x, _a.y, _a.z, rand(1, 1.9), rand(3.5, 7.5), ...DUST);
      if (i % 2) this.fx.shard(x, y, z, _a.x * 0.6, _a.y * 0.6 + 8, _a.z * 0.6, rand(1.3, 2.2), rand(0.8, 2.4), ...CHIP);
    }
  }
  /** Its weight, heard, and felt through the ship if it is near. */
  private jolt(at: THREE.Vector3, k: number, game: GameManager) {
    this.audio.slam(at.x, at.z);
    game.rig.shake(0.42 * k * (1 - smooth(50, 170, at.distanceTo(game.rig.eye))));
  }
  /** A foot put down: a little dust, nothing you would notice from far off. */
  private pad(l: Leg) {
    if (this.mode === 'climb') return this.crumble(l.foot, 2, 7);
    for (let i = 0; i < 4; i++) this.fx.puff(l.foot.x + rand(-2, 2), l.foot.y + 0.6, l.foot.z + rand(-2, 2), rand(-7, 7), rand(1, 4), rand(-7, 7), rand(0.6, 1.1), rand(1.6, 3), ...DUST);
  }

  /* ---------------------------------------------------------------- attacks */
  /** Crescents from the mouth, fanned out and led onto your course. */
  private volley(skiff: PlayerSkiff, n: number) {
    const from = this.mouth;
    this.k.snap = 1;
    this.squad.intercept(from, skiff, 0, _a);
    _a.sub(from);
    for (let i = 0; i < n; i++) {
      _b.copy(_a)
        .applyAxisAngle(UP, (i - (n - 1) / 2) * 0.2)
        .add(from);
      this.squad.launch(from, _b, this.heart, 5, 'fang').v.multiplyScalar(0.6);
    }
    this.audio.spit();
    for (let i = 0; i < 6; i++) {
      const v = rand(14, 40);
      this.jet.blaze.add(from.x, from.y, from.z, this.face.x * v + rand(-9, 9), this.face.y * v + rand(-5, 9), this.face.z * v + rand(-9, 9), rand(0.25, 0.45), 0.8, rand(1.6, 2.6), 1.1);
    }
    this.fx.flash(from.x, from.y, from.z, 12, 0.2, 3, 2.7, 2.2);
    this.heat = 1.6;
  }
  /** Somewhere to fight from, and facing you: works through what it came to do. */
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
      this.move = this.coming = null;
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
    this.turns = false;
    if (!this.move) {
      w.gape = w.heat = w.pull = 0;
      this.lookRate = 3;
      if (this.coming) {
        // it comes in with its jaws parting, and strikes from there
        w.gape = 0.35;
        w.pull = -0.3;
        if ((this.comeT += dt) < ROOM.last && from.distanceTo(s) > CLOSE[this.coming]!) return;
        const m = this.coming;
        this.coming = null;
        if (from.distanceTo(s) < MOVES[m].reach && this.world.sight(from, s)) return this.begin(m);
        return this.begin('lob'); // you got away from it
      }
      if ((this.gap -= dt) > 0) return;
      const next = this.plan[0];
      if (next && !ROUND.includes(next) && Math.abs(apart(Math.atan2(s.x - this.pos.x, s.z - this.pos.z), this.mode === 'stand' ? this.stance : this.yaw.x)) > TURN.aim) {
        // you are behind it. It comes round, and if you stay there it gives you something that gets there too, or moves on
        this.turns = true;
        if (this.regard.lost < TURN.patience + 1.5) return;
        if (this.mode !== 'hold' || this.last === 'wave') return this.leave(skiff, true);
        this.regard.lost = 0;
        this.plan.unshift((this.last = 'wave'));
      }
      let m = this.plan.shift();
      if (!m) {
        this.winded = 3 - rage * 0.4;
        return;
      }
      // no room to lunge: rock stands between you
      if (m === 'lunge' && !this.pounce(skiff)) m = 'spit';
      if (m === 'wave' && this.mode !== 'hold') m = 'scythe';
      if (m === 'leap') m = 'spit';
      const d = from.distanceTo(s),
        blind = m !== 'storm' && !this.world.sight(from, s);
      if (d > MOVES[m].reach + (this.mode === 'hold' && CLOSE[m] ? ROOM.pace * 0.9 : 0) || blind) {
        // it can't reach you from here, so it comes over, unless you are far off across the canyon: then it lobs
        if (!blind && this.hold > 0 && m !== 'lob') this.plan.unshift('lob');
        else return this.leave(skiff, d < 260);
        return;
      }
      if (this.mode === 'hold' && d > (CLOSE[m] ?? 999) + 6) {
        this.coming = m;
        this.comeT = 0;
        this.audio.whoosh(1);
        return;
      }
      return this.begin(m);
    }
    const T = (this.moveT += dt);
    if (this.move === 'spit') {
      // the jaw drops and the throat lights, then a fan of crescents: once, or twice when it is angry
      const each = 1.8 - rage * 0.1,
        k = T - this.shots * each;
      w.gape = smooth(0, 0.8, k);
      w.heat = smooth(0.1, 1.15, k);
      if (Math.random() < dt * 60 * w.heat) {
        // sparks wheel round the open mouth, the way the blades will
        const a = this.moveT * 11 + (Math.random() < 0.5 ? 0 : Math.PI);
        _c.set(this.face.z, 0, -this.face.x).normalize();
        _d.crossVectors(this.face, _c);
        _a.copy(from).addScaledVector(_c, Math.cos(a) * 3.2).addScaledVector(_d, Math.sin(a) * 3.2);
        this.fx.spark(_a.x, _a.y, _a.z, (from.x - _a.x) * 2.4 - _c.x * Math.sin(a) * 14 + _d.x * Math.cos(a) * 14, (from.y - _a.y) * 2.4 - _c.y * Math.sin(a) * 14 + _d.y * Math.cos(a) * 14, (from.z - _a.z) * 2.4 - _c.z * Math.sin(a) * 14 + _d.z * Math.cos(a) * 14, 0.35, 0.2, 3, 1.9, 0.8, 0, 0.5);
      }
      if (k < 1.15) return;
      this.volley(skiff, rage > 1 ? 5 : 3);
      if (++this.shots >= (rage ? 2 : 1)) this.done(1.3);
    } else if (this.move === 'wave') {
      // up on its wings as high as they will take it, a roar, and then it lets go
      w.gape = smooth(0, 0.3, T) * smooth(1.15, 0.9, T);
      w.pull = 0.3;
      this.k.tense = 1;
      if (T < 1.15) return;
      this.move = null;
      w.gape = w.pull = 0;
      this.fell = 1;
      this.to('slam');
    } else if (this.move === 'scythe') this.scythe(T, dt, skiff, game);
    else if (this.move === 'breath') {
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
      for (this.puffT += dt * 30; this.puffT > 1; this.puffT--) {
        // burning spit thrown down it, faster than the fire itself
        _a.copy(F).multiplyScalar(rand(80, 105)).add(_b.set(rand(-10, 10), rand(-10, 10), rand(-10, 10)));
        this.fx.spark(from.x, from.y, from.z, _a.x, _a.y, _a.z, 0.6, rand(0.1, 0.22), 3.4, 1.9, 0.6, -7, 0.5);
      }
      // where it meets rock or the lava it splashes up and spreads
      const hits = this.strikes(F, MOVES.breath.reach);
      if (hits < reach - 1 && Math.random() < dt * 32) {
        _b.copy(from).addScaledVector(F, hits - 1);
        for (let i = 0; i < 3; i++) this.fx.spark(_b.x, _b.y + 0.5, _b.z, rand(-20, 20), rand(12, 34), rand(-20, 20), rand(0.4, 0.8), rand(0.14, 0.3), 3.4, 1.4, 0.3, 32, 0.8);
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
      // it gathers between the jaws first: sparks and flame drawn in from all round
      this.gather(smooth(-1, -0.05, T < W ? (T - W) / (W * 0.8) : k), dt);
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
      w.heat = 0.4 + 0.8 * w.pull;
      // fire licks out between its teeth
      if (Math.random() < dt * 34 * w.pull) {
        const F = this.face;
        this.jet.blaze.add(from.x + rand(-1, 1), from.y + rand(-0.8, 0.8), from.z + rand(-1, 1), F.x * 7 + rand(-5, 5), rand(3, 10), F.z * 7 + rand(-5, 5), rand(0.4, 0.7), 0.9, rand(1.7, 2.6), 1);
      }
      this.lookRate = 4;
      if (T < W) return;
      this.k.snap = 1;
      this.move = null;
      this.plan.length = 0;
      if (!this.pounce(skiff)) {
        // you got behind something: it snaps at the air and thinks again
        w.pull = 0;
        return this.done(1);
      }
      this.audio.roar();
      this.speed = 40;
      this.aside.set(_a.set(0, 0, 0));
      if (this.mode === 'stand') for (const l of this.body.legs) this.crumble(l.foot, 6, 14);
      this.top = null;
      this.to('lunge');
    }
  }
  private begin(m: DragonMove) {
    this.move = m;
    this.moveT = 0;
    this.shots = 0;
    if (m === 'breath') this.audio.inhale(1.7);
    if (m === 'lunge') this.audio.shriek();
    if (m === 'storm' || m === 'wave') this.audio.roar();
    if (m === 'scythe') {
      // it turns its head right away from you first, to the side it will come from
      this.mark.side = Math.random() < 0.5 ? -1 : 1;
      this.audio.inhale(SWEEP.breath);
    }
  }
  /** Its breath swung right across where you are, level, from one side to the other: over it or under it is safe. Angry, it swings it back
      as well, at the height you have got to by then. */
  private scythe(T: number, dt: number, skiff: PlayerSkiff, game: GameManager) {
    const w = this.want,
      m = this.mark,
      from = this.mouth,
      { arc, breath, swing: D, turn, pace } = SWEEP,
      reach = MOVES.scythe.reach,
      passes = this.rage > 0 ? 2 : 1,
      B = T - breath;
    _a.subVectors(skiff.mark, from);
    const slope = clamp(_a.y / (Math.hypot(_a.x, _a.z) || 1), -0.9, 0.8);
    if (B < -0.3 || T <= dt) {
      m.yaw = bearing(_a);
      m.slope = slope;
    }
    w.gape = 1;
    this.lookRate = 7;
    // where it points: out to one side while it draws breath, then across, and back
    const each = D + turn,
      i = clamp(Math.floor(B / each), 0, passes - 1),
      t = B - i * each,
      way = m.side * (i & 1 ? -1 : 1);
    if (i === 0 && B > D) {
      // at the end of the first swing it picks its height for the next
      m.slope = damp(m.slope, slope, 7, dt);
    }
    flat(m.yaw + way * arc * (B < 0 ? smooth(0, breath * 0.6, T) : 1 - 2 * clamp(t / D, 0, 1)), this.slash);
    this.slash.setY(m.slope).normalize();
    if (B < 0) {
      w.pull = 0.6 * smooth(0, breath, T);
      w.heat = T / breath;
      const F = this.face;
      for (let q = 0; q < 2; q++) {
        _a.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(8).addScaledVector(F, rand(8, 18));
        this.fx.spark(from.x + _a.x, from.y + _a.y, from.z + _a.z, -_a.x * 2.8, -_a.y * 2.8, -_a.z * 2.8, 0.34, 0.14, 3.2, 1.5, 0.4, 0, 0.2);
      }
      return;
    }
    if (!this.jet.live) {
      this.jet.start(this.face, reach, pace, 0.085, false);
      this.audio.sweep(D, m.side);
    } else if (i && t <= dt) this.audio.sweep(D, -m.side);
    this.k.snap = 0.6;
    w.pull = -0.4;
    w.heat = 1.5;
    this.strikes(this.jet.aim(reach * 0.6), reach);
    // flames fall off it all along, so that the way it has come hangs in the air behind it
    const out = Math.min(reach, B * pace);
    for (this.puffT += dt * 34; this.puffT > 1; this.puffT--) {
      const at = rand(0.15, 0.95) * out,
        F = this.jet.aim(at);
      this.jet.blaze.add(from.x + F.x * at, from.y + F.y * at, from.z + F.z * at, F.x * 14, rand(-14, -2), F.z * 14, rand(0.5, 0.9), 1 + at * 0.012, 1.8 + at * 0.03, rand(0.8, 1.1));
      this.fx.spark(from.x + F.x * at, from.y + F.y * at, from.z + F.z * at, F.x * 20 + rand(-6, 6), rand(-6, 6), F.z * 20 + rand(-6, 6), rand(0.6, 1.1), rand(0.14, 0.3), 3.4, 1.6, 0.35, 26, 0.5);
    }
    _a.subVectors(skiff.pos, from);
    const far = _a.length();
    if (far > 3 && far < out && !skiff.phased && far * this.jet.aim(far).angleTo(_a) < 2.2 + far * 0.085 && this.world.sight(from, skiff.pos)) game.scorch(from, 6, 22, 8);
    if (B > passes * each - turn) {
      this.jet.stop();
      this.done(1.4);
    }
  }
  /** Finds where its stream meets rock or lava, and has the fire spread out along that. Returns how far off it is. */
  private strikes(F: THREE.Vector3, reach: number) {
    const at = this.world.span(this.mouth, F, reach);
    if (at >= reach) this.jet.meets(Infinity);
    else if (this.mouth.y + F.y * at < CFG.lavaY + 5) this.jet.meets(at, UP);
    else this.jet.meets(at, _n.set(-F.x, 0.3, -F.z).normalize());
    return at;
  }
  /** Throws itself at you: straight through where you are, and round into the lava beyond. False if there is no room to. */
  private pounce(skiff: PlayerSkiff) {
    const p = V().copy(this.pos),
      s = V().copy(skiff.mark).addScaledVector(skiff.markV, 0.15);
    s.y = clamp(s.y, CFG.lavaY + 15, this.world.lid - 16);
    const d = V().subVectors(s, p),
      far = d.length(),
      room = this.space;
    d.multiplyScalar(1 / far);
    for (let q = 14; q < far + 24; q += 9) if (room(p.x + d.x * q, p.y + d.y * q, p.z + d.z * q) < 8) return false;
    const n = Math.max(2, Math.round(far / 26));
    let best = 160,
      line: THREE.Vector3[] | null = null;
    for (const q of this.crags.pools) {
      const away = V(q.p.x - s.x, 0, q.p.z - s.z),
        D = away.length();
      if (D < 85 || D > 230 || (away.x * d.x + away.z * d.z) / D < 0.45) continue;
      away.multiplyScalar(1 / D);
      const c = [V().copy(p).addScaledVector(d, -26)];
      for (let i = 0; i <= n; i++) c.push(V().copy(p).addScaledVector(d, (far / n) * i));
      c.push(V().copy(s).addScaledVector(d, 28));
      this.arrive({ kind: 'lava', pool: q }, away, c);
      const cost = judge(c, (x, y, z) => room(x, y, z) + 8, best) + rand(10);
      if (cost >= best) continue;
      best = cost;
      line = c;
      this.spot.copy(q.p);
    }
    if (!line) return false;
    this.course.lay(line);
    this.site = null;
    this.past = far;
    this.bit = false;
    return true;
  }
  private done(gap: number) {
    this.move = null;
    this.gap = gap / this.tempo;
  }
  /** A ball of fire growing in the open mouth. `k` runs from 0 to 1. */
  private gather(k: number, dt: number) {
    const m = this.mouth,
      r = 2.1 * k * (1 + 0.07 * Math.sin(this.moveT * 31));
    this.coal.visible = k > 0.03;
    this.coal.position.copy(m).addScaledVector(this.face, 0.6);
    this.coal.quaternion.copy(this.body.skullTurn);
    this.coal.scale.setScalar(r);
    this.coal.tint.setRGB(3.1, 1.25, 0.24);
    if (Math.random() < dt * 26 * k) this.jet.blaze.add(m.x + rand(-1, 1), m.y + rand(-1, 1), m.z + rand(-1, 1), rand(-4, 4), rand(2, 9), rand(-4, 4), rand(0.3, 0.5), 0.8, 1.2 + k * 0.9, 1);
    if (Math.random() < dt * 60) {
      _a.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).setLength(rand(7, 11));
      this.fx.spark(m.x + _a.x, m.y + _a.y, m.z + _a.z, -_a.x * 2.7, -_a.y * 2.7, -_a.z * 2.7, 0.34, 0.16, 3.2, 1.5, 0.4, 0, 0);
    }
  }
  /** Coughs one gob of lava out of the mouth, to come down at a spot on the ground. */
  private hurl(x: number, z: number, near: number) {
    const g = this.gobs.find(q => q.t < 0 && q.burn <= 0) ?? this.gobs.find(q => q.t < 0);
    if (!g) return;
    this.k.snap = 0.8;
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
    g.puff = 0;
    this.heat = 1.6;
    this.audio.hurl();
    this.fx.flash(from.x, from.y, from.z, 8, 0.18, 3.2, 1.6, 0.5);
    // it leaves the mouth in a gout of flame, with spit flying after it
    _c.copy(g.v).normalize();
    for (let i = 0; i < 7; i++) {
      const v = rand(10, 34);
      this.jet.blaze.add(from.x, from.y, from.z, _c.x * v + rand(-7, 7), _c.y * v + rand(-7, 7), _c.z * v + rand(-7, 7), rand(0.35, 0.65), 0.9, rand(2, 3.2), rand(0.9, 1.15));
    }
    for (let i = 0; i < 14; i++) this.fx.spark(from.x, from.y, from.z, g.v.x * rand(0.4, 1) + rand(-9, 9), g.v.y * rand(0.4, 1) + rand(-9, 9), g.v.z * rand(0.4, 1) + rand(-9, 9), rand(0.5, 1), rand(0.14, 0.3), 3.4, 1.5, 0.35, 26, 0.6);
  }
  /** The wave rolls out, and catches whatever is lower than its crest, unless rock stands in between. */
  private wash(dt: number, skiff: PlayerSkiff, game: GameManager, live: boolean) {
    const w = this.tide,
      s = skiff.pos;
    if (w.r <= 0) return;
    w.r += WAVE.pace * dt;
    const high = WAVE.high * smooth(10, 52, w.r) * smooth(WAVE.far, WAVE.far - 45, w.r);
    this.surge.roll(w.x, w.z, w.r, high);
    if (w.r > WAVE.far) return void (w.r = 0);
    const far = Math.hypot(s.x - w.x, s.z - w.z);
    if (w.hit || !live || skiff.phased || this.phase !== 'fight' || Math.abs(far - w.r) > 5 || s.y > CFG.lavaY + high * 0.9) return;
    if (!this.world.sight(_a.set(w.x, CFG.lavaY + 9, w.z), s)) return;
    w.hit = true;
    game.scorch(_a, 10, 30, 34);
  }
  /** Lava in the air, the rings on the ground that say where it will land, and the puddles it leaves burning. */
  private rain(dt: number, skiff: PlayerSkiff, game: GameManager, live: boolean) {
    const s = skiff.pos;
    for (const g of this.gobs) {
      const flying = g.t >= 0,
        mark = g.seal.data.aSeal;
      g.ball.visible = g.tail.visible = flying;
      g.seal.visible = flying || g.burn > 0;
      g.wall.visible = g.pillar.visible = false;
      g.seal.position.set(g.to.x, g.to.y + 0.7, g.to.z);
      g.seal.scale.setScalar(SPLASH);
      mark[1] = flying ? 0 : clamp(g.burn / BURN, 0, 1);
      if (g.burn > 0) {
        // what is left of it burns on the ground, and the flames stand where it is not safe to be: high as it lands, then low
        const old = BURN - (g.burn -= dt),
          hit = Math.exp(-old * 3);
        _a.copy(g.to).y -= 0.4;
        Walls.set(g.wall, _a, SPLASH * (0.25 + 0.72 * (1 - Math.exp(-old * 8))), (7 + 7 * hit) * smooth(0, 0.09, old) * (0.5 + 0.5 * smooth(0, 1.2, g.burn)), (0.95 + 0.35 * hit) * smooth(0, 0.9, g.burn));
        // and in the first moment a pillar of it straight up
        if (old < 0.95) Walls.set(g.pillar, _a, 2.2 + old * 3.4, 25 * smooth(0, 0.2, old) * (1 - 0.6 * smooth(0.3, 0.95, old)), 1.35 * (1 - smooth(0.35, 0.95, old)));
        if (Math.random() < dt * 15 * smooth(0, 1, g.burn)) {
          const a = rand(TAU),
            r = Math.sqrt(Math.random()) * SPLASH * 0.75;
          this.jet.blaze.add(g.to.x + Math.cos(a) * r, g.to.y + 0.8, g.to.z + Math.sin(a) * r, 0, rand(5, 13), 0, rand(0.6, 1.1), 1.2, rand(2, 3.4), rand(0.8, 1.1));
        }
        if (Math.random() < dt * 24) {
          const a = rand(TAU),
            r = Math.sqrt(Math.random()) * SPLASH;
          this.fx.spark(g.to.x + Math.cos(a) * r, g.to.y + 0.4, g.to.z + Math.sin(a) * r, rand(-2, 2), rand(9, 20), rand(-2, 2), rand(0.5, 1), rand(0.12, 0.26), 3.2, 1.3, 0.3, -6, 1.2);
        }
        if (live && !skiff.phased && Math.hypot(s.x - g.to.x, s.z - g.to.z) < SPLASH && s.y > g.to.y - 3 && s.y < g.to.y + 11) game.scorch(g.to, 4, 12, 14);
      }
      if (!flying) continue;
      g.t += dt;
      g.v.y -= FALL * dt;
      g.p.addScaledVector(g.v, dt);
      // the ball, spinning about the way it flies, inside its coat of flame
      const born = smooth(0, 0.16, g.t),
        r = BALL * (0.45 + 0.55 * born),
        way = g.tail.data.aWay,
        look = g.tail.data.aBall,
        sp = g.v.length() || 1;
      g.ball.position.copy(g.p);
      g.ball.quaternion.setFromUnitVectors(_n.set(0, 0, 1), _c.copy(g.v).multiplyScalar(1 / sp));
      g.ball.scale.set(r * 0.94, r * 0.94, r * 1.12);
      g.ball.tint.setRGB(3.1, 1.25, 0.24);
      g.tail.position.copy(g.p);
      way[0] = g.v.x;
      way[1] = g.v.y;
      way[2] = g.v.z;
      look[0] = r;
      look[1] = g.t;
      // it is a knot of fire and not a stone: billows roll off it all the way, hang where they were, and go to smoke
      for (g.roll += dt * 20; g.roll > 1; g.roll--) {
        _a.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).setLength(r * 0.55);
        this.jet.blaze.add(g.p.x + _a.x, g.p.y + _a.y, g.p.z + _a.z, g.v.x * 0.92 + _a.x * 3, g.v.y * 0.92 + _a.y * 3, g.v.z * 0.92 + _a.z * 3, rand(0.35, 0.6), r * 0.75, r * 1.05, rand(0.9, 1.15));
      }
      // smoke rolls off the end of the tail, and drops of it fall away
      for (g.puff += dt * 13; g.puff > 1; g.puff--) {
        const back = Math.min(0.5, g.t * 0.8);
        _a.copy(g.p).addScaledVector(g.v, -back);
        _a.y -= 0.5 * FALL * back * back;
        this.jet.blaze.add(_a.x + rand(-1, 1), _a.y + rand(-1, 1), _a.z + rand(-1, 1), g.v.x * 0.3, g.v.y * 0.3, g.v.z * 0.3, rand(0.8, 1.4), 2, rand(3.2, 4.8), rand(0.5, 1));
        this.fx.spark(g.p.x + rand(-1.6, 1.6), g.p.y + rand(-1.6, 1.6), g.p.z + rand(-1.6, 1.6), g.v.x * 0.45, g.v.y * 0.45, g.v.z * 0.45, rand(0.5, 1), rand(0.14, 0.3), 3.4, 1.3, 0.25, 22, 0.5);
      }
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
        this.burst(g.to);
        if (live && !skiff.phased && s.distanceTo(g.to) < SPLASH + 1.5) game.scorch(g.to, 8, 26, 20);
      }
    }
  }
  /** A fireball coming down: a pillar of fire, lumps of lava thrown out on long arcs, and dark smoke rolling up after it. The ring
      of flame round it is `wall`. */
  private burst(p: THREE.Vector3) {
    const y = p.y + 1;
    this.fx.flash(p.x, y + 2, p.z, 15, 0.16, 2.6, 1.3, 0.4);
    this.fx.light(p.x, y + 5, p.z, 0xff8a3a, 300, 0.5);
    for (let i = 0; i < 9; i++) this.jet.blaze.add(p.x + rand(-1.5, 1.5), y + i * 0.5, p.z + rand(-1.5, 1.5), rand(-5, 5), 10 + i * 6, rand(-5, 5), rand(0.6, 1.2), 2.6, rand(4.4, 6.2) - i * 0.16, 1.2);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + rand(-0.4, 0.4);
      this.jet.blaze.add(p.x + Math.cos(a) * 3, y + 1, p.z + Math.sin(a) * 3, Math.cos(a) * rand(10, 18), rand(9, 18), Math.sin(a) * rand(10, 18), rand(1.1, 1.9), 2.4, rand(4.5, 6.5), rand(0.45, 0.8));
    }
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * TAU + rand(-0.25, 0.25),
        v = rand(9, 21);
      this.drops.add(p.x, y + 1, p.z, Math.cos(a) * v, rand(16, 36), Math.sin(a) * v, rand(0.7, 1.6), 2.2);
    }
    for (let i = 0; i < 24; i++) {
      const q = rand(TAU),
        v = rand(5, 24);
      this.fx.spark(p.x, y, p.z, Math.cos(q) * v, rand(12, 40), Math.sin(q) * v, rand(0.6, 1.3), rand(0.16, 0.4), 3.4, 1.4, 0.3, 30, 0.8);
    }
  }
  /** Throwing itself at you, or up out of the lava: its jaws trail fire and its wingtips draw lines of light. */
  private streak(dt: number) {
    const on = this.phase === 'fight' && (this.mode === 'lunge' || this.mode === 'breach' || this.mode === 'leap') && this.pos.y > CFG.lavaY + 4,
      m = this.mouth,
      v = this.k.v;
    this.lit = damp(this.lit, on ? 1 : 0, on ? 6 : 3, dt);
    this.mane.visible = this.phase === 'fight' && this.lit > 0.05 && v.lengthSq() > 100;
    if (this.mane.visible) {
      const { aWay, aBall } = this.mane.data;
      this.mane.position.copy(m);
      aWay[0] = v.x;
      aWay[1] = v.y;
      aWay[2] = v.z;
      aBall[0] = 3.3 * this.lit;
      aBall[1] = 0.26 * this.lit;
    }
    if (this.lit < 0.02) return;
    for (const [i, w] of this.wake.entries()) {
      const p = w.pop()!.copy(i ? this.body.tips[i - 1] : m);
      // a line from somewhere else entirely is a new one
      if (p.distanceToSquared(w[0]) > 400) for (const q of w) q.copy(p);
      w.unshift(p);
    }
    if (!on) return;
    for (this.puffT += dt * 46; this.puffT > 1; this.puffT--) {
      _a.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).setLength(rand(2.6, 4)).add(m);
      this.jet.blaze.add(_a.x, _a.y, _a.z, v.x * 0.55 + rand(-6, 6), v.y * 0.55 + rand(-4, 7), v.z * 0.55 + rand(-6, 6), rand(0.4, 0.75), 1.5, rand(2.2, 3.4), rand(0.85, 1.15));
      this.fx.spark(_a.x, _a.y, _a.z, v.x * 0.4 + rand(-14, 14), v.y * 0.4 + rand(-8, 14), v.z * 0.4 + rand(-14, 14), rand(0.4, 0.8), rand(0.14, 0.28), 3.4, 1.5, 0.35, 8, 1);
    }
  }
  /** Those lines, drawn with everything else that is one. */
  trails(r: Ribbons) {
    if (this.lit < 0.03 || this.phase !== 'fight') return;
    for (const [i, w] of this.wake.entries()) {
      if (!i) continue; // the jaw's is the fire itself
      r.start(1.8);
      for (let q = 0; q < w.length; q++) {
        const k = q / (w.length - 1);
        r.to(w[q].x, w[q].y, w[q].z, 0.75 * (1 - k * 0.75), 2.1, 0.95 - 0.6 * k, 0.24 * (1 - k), 0.85 * (1 - k), this.lit * (1 - k) ** 0.8);
      }
      r.end();
    }
  }
  private splash(p: THREE.Vector3, k: number, out: boolean) {
    this.audio.boom(p.x, p.z);
    this.surge.burst(p.x, p.z, k, out);
  }
  /** Turns its head: to you while it is somewhere to fight from, and otherwise along its way. A lob looks up, over your head. */
  private look(dt: number, skiff: PlayerSkiff) {
    const m = this.mode,
      k = this.k,
      s = skiff.mark,
      pet = this.settled && this.sees(s) && this.near < 130, // at home it watches you when you are near
      here = (m === 'hold' || m === 'stand' || (m === 'rise' && this.settled) || m === 'slam') && (this.active || (pet && this.greeted));
    let rate = 3.2;
    if (this.settled && m === 'hold') {
      // at what it came for: down into the crater, into the ring, or along the ships one by one
      if (this.hang === 'shake') flat(this.yaw.x, _a).setY(0.1);
      else _a.copy(this.toward).sub(this.mouth);
      if (this.hang === 'look') _a.y += Math.sin(this.modeT * 1.1) * 13;
      _a.normalize();
      if (this.jet.live) _a.addScaledVector(_b.copy(_a).sub(this.face), 1.3).normalize(); // its neck gives a little under the stream, and it makes up for that
      rate = 2;
    } else if (m === 'beside') {
      // where it is going, and across at you, by turns
      _a.copy(k.v).normalize();
      _b.copy(s).sub(this.mouth).normalize();
      if (this.modeT % 5 < 2.4) _a.lerp(_b, 0.62).normalize();
      rate = 2;
    } else if (m === 'stand' && this.waits) {
      // at you; and until you come, slowly about, over its islands
      _a.copy(s).sub(this.mouth).normalize();
      if (this.roused < 0) _a.applyAxisAngle(UP, 0.45 * Math.sin(this.modeT * 0.31)).setY(_a.y + 0.08 * Math.sin(this.modeT * 0.47)).normalize();
      rate = 1.8;
    } else if (here) {
      _a.copy(s).sub(this.mouth).normalize();
      if (!this.settled && !this.move && !this.coming && !this.turns) {
        // with nothing in mind it looks about for you, and then away to where it thinks you are
        const wide = Math.hypot(_a.x, _a.z),
          at = this.peer.look(dt, bearing(_a), bearing(this.gaze));
        _a.set(Math.sin(at) * wide, _a.y, Math.cos(at) * wide);
      }
      if (this.move === 'lob') _a.setY(_a.y + (m === 'stand' && !this.top?.broad ? 0.3 : 0.9)).normalize();
      else if (this.move === 'storm') _a.multiplyScalar(0.3).setY(1).normalize();
      else if (this.move === 'wave') _a.setY(_a.y + 0.6).normalize();
      else if (this.move === 'scythe') _a.copy(this.slash);
      if (this.stun > 0 || this.winded > 0) _a.setY(_a.y - (this.stun > 0 ? 0.8 : 0.35)).normalize();
      if (this.walking && m === 'stand') _a.lerp(flat(this.stance, _b), 0.5).normalize();
      rate = this.settled ? 1.6 : this.lookRate;
    } else if (this.settled && m === 'stand') {
      // asleep, or nearly: its head goes down in front of it
      flat(this.stance + this.curl * k.nap, _a).setY(lerp(-0.45 * this.doze, -0.12, k.nap)).normalize();
      rate = 0.9;
    } else if (m === 'rise' && !this.settled) {
      // at you, by where you are from its chest: going up past you its head would look back over its shoulders for you, and turn right over
      _b.copy(s).sub(this.pos);
      const d = Math.hypot(_b.x, _b.z);
      flat(this.yaw.x + clamp(apart(bearing(_b), this.yaw.x), -1, 1) * smooth(8, 26, d), _a)
        .setY(clamp((s.y - this.mouth.y) / Math.max(18, d), -0.8, 2.5))
        .normalize();
      rate = this.lookRate;
    } else if (m === 'mired') {
      // it has leapt past you, so you are behind it, where no neck reaches: trying to anyway threw its head from side to side. It
      // hangs its head between pulls and throws it up and forward with each, a little to the side you are on
      flat(this.stance + this.over * lerp(0.5, 0.12, this.tug), _a).setY(lerp(-0.3, 0.6, this.tug)).normalize();
      rate = 2.4;
    } else if (this.phase === 'leaving' && !this.away) {
      // up goes its head as the collar bursts
      flat(this.yaw.x, _a).setY(0.75).normalize();
      rate = 2;
    } else if (this.helpT >= 0) {
      // the head comes round onto the Void Titan, wherever the body is going
      _a.copy(this.ally).sub(this.pos).normalize();
      rate = 2.6;
    } else if (m === 'roam') _a.copy(k.v).normalize();
    else if (m === 'land') flat(this.stance, _a).setY(-0.7).normalize();
    else if (m === 'climb') {
      _b.copy(k.v).normalize();
      _a.copy(s).sub(this.pos).normalize().multiplyScalar(0.45).add(_b).normalize();
      // its head goes over the edge first, and in across the top: straight on up is into the clouds
      const { top, side } = this.site as Extract<Site, { kind: 'wall' }>,
        over = smooth(2, 9, this.mouth.y - top.c.top);
      _a.lerp(_b.copy(side).multiplyScalar(-1).setY(lerp(0.1, -0.6, k.stoop)), over).normalize();
    } else {
      // it looks into its turns, and now and then across at you as it goes by
      this.course.way(this.course.s + 16 + this.speed * 0.5, _a);
      if (m === 'cross' && (this.active || pet)) {
        _b.copy(s).sub(this.mouth);
        const d = _b.length();
        _b.multiplyScalar(1 / d);
        if (d < 110 && this.course.left > 210 && _b.dot(_a) > -0.1) _a.lerp(_b, 0.6).normalize();
      }
      if (m === 'spring') _a.setY(_a.y - 0.1).normalize();
      rate = m === 'lunge' || m === 'leap' ? 6 : 2.6;
    }
    // under the clouds it keeps its head and the crystal out of them, or it would be fighting with its face hidden
    let stoop = 0;
    if (this.phase === 'fight' && m !== 'under' && m !== 'dive') {
      const peak = Math.max(this.mouth.y + 3, this.body.shackles.crown.y);
      stoop = clamp((peak - ROOF + 10) / 8, 0, 1);
    }
    k.stoop = damp(k.stoop, stoop, stoop > k.stoop ? 7 : 1.2, dt);
    if (k.stoop > 0.01 && m !== 'climb') _a.setY(lerp(_a.y, Math.min(_a.y, -0.1), k.stoop)).normalize();
    // its eyes are on you whenever they can be
    if (this.active || pet) k.eye.copy(s);
    else k.eye.copy(this.mouth).addScaledVector(_a, 60);
    if (m === 'stand' || m === 'slam' || (m === 'hold' && !this.settled)) this.neck(_a, this.settled && (here || this.waits) ? s : null);
    swing(this.gaze, _a, rate, this.glance, dt);
    k.look.copy(this.gaze);
    k.lookRate = 11;
  }
  /** Keeps where it looks to what its neck can do: round to one side as far as its shoulder. With you behind it, it stays on the side it was
      looking to until you have come well round on the other, and then its head goes across in front of it. `you` is where you are, if it
      watches you with nothing else on its mind. */
  private neck(to: THREE.Vector3, you: THREE.Vector3 | null) {
    const body = this.mode === 'stand' ? this.stance : this.yaw.x,
      wide = Math.hypot(to.x, to.z);
    let off = apart(bearing(to), body);
    if (you) {
      // its head is out to one side when it looks back, so what counts then is where you are from its shoulders
      const back = apart(Math.atan2(you.x - this.pos.x, you.z - this.pos.z), body);
      off += apart(back, off) * smooth(0.7, 1.4, Math.abs(back));
      off = apart(off, 0);
    }
    if (Math.abs(off) < BEHIND || !this.over) this.over = off < 0 ? -1 : 1;
    // right over it there is no telling which side you are on
    off = this.over * Math.min(NAPE, off * this.over < 0 ? NAPE : Math.abs(off)) * (you ? smooth(0.08, 0.5, wide) : 1);
    const was = apart(bearing(this.gaze), body),
      yaw = body + clamp(off, was - 1.4, was + 1.4);
    if (you && wide < 0.4) to.setY(0.92 * Math.sign(to.y));
    const w = Math.max(wide, you ? 0.4 : 0.05);
    to.set(Math.sin(yaw) * w, to.y, Math.cos(yaw) * w).normalize();
  }
  private pose(dt: number) {
    const k = this.k,
      w = this.want,
      free = this.phase === 'free' || this.phase === 'leaving',
      aid = this.helpT < 0 ? 0 : smooth(0, 1.2, this.helpT);
    this.heart.hit = damp(this.heart.hit, 0, 9, dt);
    k.gape = Math.max(aid, w.gape);
    k.heat = this.heat = damp(this.heat, Math.max(aid, w.heat), 7, dt);
    k.pull = w.pull;
    // winding up shows in all of it, from the brow to the claws, and so does letting go
    k.tense = damp(k.tense, this.move && this.k.snap < 0.3 ? Math.max(w.gape * 0.6, w.heat, w.pull) : 0, 8, dt);
    k.snap = this.jet.live ? 1 : damp(k.snap, 0, 2.6, dt);
    k.hurt = this.heart.hit;
    k.free = free;
    this.body.update(dt, k);
    const f = this.heat,
      t = this.throat;
    t.visible = f > 0.04;
    t.position.copy(this.mouth).addScaledVector(this.face, -4.5);
    t.quaternion.copy(this.body.skullTurn);
    t.scale.set(1.5 * Math.min(1, f * 2), 0.8 * Math.min(1.4, f * 1.5), 3.4);
    if (free) t.tint.setRGB(0.6 * f, 2.6 * f, 2.7 * f);
    else t.tint.setRGB(3.6 * f, 1.5 * f, 0.4 * f);
    if (this.move !== 'lob' && this.move !== 'storm') this.coal.visible = false;
    const up = this.phase === 'fight' && this.mode !== 'under';
    this.plates.forEach((c, i) => {
      c.hit = damp(c.hit, 0, 9, dt);
      this.body.frame(HELD[i], c.pos, _q);
      c.alive = up && c.hp > 0 && c.pos.y > CFG.lavaY + 1;
    });
    this.heart.pos.copy(this.body.shackles.nape);
    this.heart.alive = up && this.heart.hp > 0 && this.heart.pos.y > CFG.lavaY + 1;
  }
  /** Free, and on your side: during the last stand it circles far outside the fight, and every so often it turns its head,
      draws a breath and sends a long stream of sky light across into the Void Titan's core. */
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
        this.audio.croon(1, 0, true);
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
