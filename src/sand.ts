/* SKYHENGE GUARDIANS / sand.ts
   Sandhenge, from end to end: a race over open desert against three raiders, on ground that the scorpion is moving under; the void's
   crystals past the gate; and then the scorpion, which you chase down into its den and fight there.
   It stands far to the south of everything else, like the lava tunnel, and `has` hands every question about solid ground over to it
   while you are there. The course is in gorge.ts, what it is made of in strata.ts, what stands in it in wastes.ts, the scorpion in
   sting.ts as far as the gate and in scorpion.ts after that, and what flies there with you in raiders.ts. */
import * as THREE from 'three';
import { CFG, LOOK, TAU, clamp, damp, fmtTime, rand, smooth, wrapAngle } from './config';
import { DROP, FALL, GATE, Gorge, IN, LAKE, MOUTH, ROOF, SEAM, SKYLIGHT, START } from './gorge';
import { Captive, HELD } from './captive';
import { Furrows } from './furrows';
import { Gale } from './gale';
import { Gust } from './gust';
import { Squall } from './squall';
import { Keepers } from './keepers';
import { Hold } from './hold';
import { Hoops, REACH } from './hoops';
import { Oasis } from './oasis';
import { lay, level, shore } from './pools';
import { Raiders, fill } from './raiders';
import { Remnants } from './remnants';
import { Scorpion } from './scorpion';
import { Secrets } from './secrets';
import { savedPlace } from './saves';
import { lookFrom } from './sight';
import { STATE } from './state';
import { Sting } from './sting';
import { Strata } from './strata';
import { GUST } from './textures';
import { PAY } from './upgrades';
import { WHIRL, Wastes } from './wastes';
import { WayOut } from './wayout';
import { Fragment } from './mirror';
import { caustics } from './robbed';
import { Wells } from './wells';
import type { AudioEngine } from './audio';
import type { Exit } from './homeward';
import type { Account, Blow, Entry, Land } from './lands';
import type { GameManager } from './main';
import type { PlayerSkiff } from './entities';
import type { Dart, Drop } from './gorge';
import type { Hoop } from './hoops';
import type { Making } from './making';
import type { Raider } from './raiders';
import type { VFXPool, WorldBuilder } from './world';
import type { LandSave, LandStage, SandMark, Target } from './types';

const SOUTH = 900, // everything past this belongs to it, and the far end of the open ground behind the gate comes to within 500 m of it
  COUNT = 3.2, // seconds before the start: a lamp a second
  LINE_UP = 1.6, // and before those, to come to rest and for the raiders to come down beside you
  BERTH = 12.5, // how near the middle of its own place on the line a ship has to come to take it
  SKIM = 5.6; // this low over the sand, the boost comes back
/** A ring is worth so many times the push that anything else out here gives, because there are only half as many as there could be. */
const CARRY = 2.6;
/** What every sun ring mends, and what is given back for a crystal of the void, as a share of the hull. */
const PATCH = 3,
  SPARED = 0.25;
/** Only first place goes on from here. Somebody else is through the gate: this many seconds later the race is over. */
const WAIT = 2.5;
/** How far to the right of the course the wall is that the others hit, seen from the gate. */
const WALL = 0.68;
/** The rings that mend the hull in the den, and the bomb across from the low one: how far to the side of its middle, how high, how far
    in, and how long until a ring is back. The high one hangs over the reach of the claws, between the scorpion and the roof. */
const SPRING = { at: [[-112, 32, 0], [0, 84, 62]], bomb: [112, 32, 0], back: 12, hull: 0.3 } as const;
/** Seconds from coming out over the oasis until the sun breaks through. */
const BREAK = 0.9;
const LATE = 9330, // where you are put for the scorpion alone
  PAST = GATE + 30; // and for the crystals
/** Where the ring that leads home stands: ahead of where one comes in and to the side, so that it is seen at once and in nobody's way; past the gate, for
    whoever has had enough before the scorpion. How far along, how far to the side, and how far the middle is over the sand. The den has none: from there
    one goes to the oasis, and there it hangs over the near shore, in the picture both for whoever comes in from home and for whoever comes out of the den
    (`lookout`), and clear of the flat rock. */
const LEAVE = { roam: [IN + 200, -86, 25], oasis: [LAKE.s - 108, -53, 48], gate: [GATE + 175, -84, 24] } as const;
/** The ring in the den that is there for good: how far to the right of the way in, which the storm has shut, how high and how far in. */
const NOOK = [66, 27, -92] as const;
/** What the pause screen says of each place that is kept. */
const BACK: Readonly<Partial<Record<LandStage, string>>> = {
  crystals: 'to the void crystals',
  chase: 'to the start of the chase',
  den: 'to the Void Scorpion',
};
const ORDER = ['1st', '2nd', '3rd', '4th', '5th'] as const;

export class Sandhenge implements Land {
  readonly id = 'sandhenge';
  readonly far = true;
  on = false;
  readonly gorge = new Gorge();
  readonly strata = new Strata(this.gorge);
  readonly wastes = new Wastes(this.gorge, this.strata);
  gale!: Gale;
  squall!: Squall;
  gust!: Gust;
  raiders!: Raiders;
  sting!: Sting;
  secrets!: Secrets;
  guards!: Keepers;
  hold!: Hold;
  boss!: Scorpion;
  oasis!: Oasis;
  wells!: Wells;
  captive!: Captive;
  /** What is hidden there of the broken mirror, and its light on the walls round it. */
  piece!: Fragment;
  private shine: THREE.Mesh | null = null;
  /** Out of the den, once there is nothing left to fight in it. */
  way!: WayOut;
  /** The other ring to the oasis, at the side of the den. */
  nook!: WayOut;
  readonly furrows = new Furrows();
  /** Whether sand came down on the ship just now. */
  private poured = false;
  /** Looking round before the race, counting down, racing, `lost` if that went wrong, through the gate, after the scorpion, fighting it, or all of it done, in the den with the scorpion free. And `free` is
      the desert that is left when it has been beaten: no storm, and nothing in it that means any harm. */
  state: 'roam' | 'grid' | 'race' | 'lost' | 'done' | 'chase' | 'fight' | 'won' | 'free' = 'grid';
  /** How far the storm has blown over, 0 to 1, and seconds since the ship came out over the dry hollow, or below 0 if it did not come that way. */
  private fair = 0;
  private dawn = -1;
  /** Seconds since the last crystal broke, and since the ship was knocked out. */
  private free = 0;
  private outT = -1;
  /** Seconds since the ship came in over the desert. */
  private since = 0;
  /** Seconds since the start, or to it while that is below 0. It stands still from the gate on. */
  t = 0;
  /** That race was the fastest this save has flown. */
  private record = false;
  place = 1;
  /** Seconds held at the gate while the others come in, or below 0. */
  private rest = -1;
  /** Seconds that the view still stays with the wall, and seconds since everybody is in. */
  private lookT = 0;
  private calmed = 0;
  /** Seconds since nothing was left to win. */
  private lateT = 0;
  /** How many rings in a row have been caught. */
  chain = 0;
  /** The course's own top is what stops a ship here. */
  readonly lid = 1e4;
  private hoops!: Hoops;
  private darts!: { o: Hoop; d: Dart; been: boolean }[];
  /** The ones in the den, which mend the hull and come back. */
  private springs: Hoop[] = [];
  /** The pink stones that are part of the place. */
  private stones!: SandMark[];
  /** Teeth that somebody shot down, who is owed for what they land on. */
  private readonly shot = new Set<Drop>();
  private lamps!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[];
  /** Where the bomb charges are. */
  loot: THREE.Vector3[] = [];
  private away: THREE.Object3D[] = [];
  private hitT = 0;
  private towT = 0;
  private seen = 1;
  private dustT = 0;
  /** Seconds until the course is there again for a race begun out of the free desert. */
  private veilT = 0;
  private lost: 'hull' | 'race' | 'storm' = 'race';
  private skimT = 0;
  /** How hard the ground is still shaking. */
  private quake = 0;
  private dark = 0;
  /** How far along the ship was a moment ago, before the race, and whether it has gone by outside the ring. */
  private was = IN;
  /** How far into the first shortcut the ship is, or 0. */
  private deep = 0;
  /** Four bars of light round the opening that a roll would go through now, and how bright they are. */
  private readonly frame = Array.from({ length: 4 }, () => new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })));
  private lit = 0;
  private sunlit = false;

  private readonly world: WorldBuilder;
  private readonly fx: VFXPool;
  private readonly audio: AudioEngine;

  constructor(private readonly game: GameManager) {
    const { world, fx, audio } = game,
      g = this.gorge;
    this.world = world;
    this.fx = fx;
    this.audio = audio;
    g.root.visible = false;
    world.scene.add(g.root);
    g.root.add(this.furrows.wave);
    for (const o of this.frame) {
      o.visible = false;
      g.root.add(o);
    }
  }
  /** Builds the whole of it, which takes a second or more, with places to stop on the way. */
  static *make(game: GameManager): Making<Sandhenge> {
    const land = new Sandhenge(game);
    yield;
    yield* land.raise();
    return land;
  }
  private *raise(): Making<void> {
    const { world, fx, audio, gorge: g } = this;
    yield* this.strata.raise();
    yield* new Remnants(g, this.strata).raise();
    yield* this.wastes.raise();
    this.gale = new Gale(g);
    yield;
    this.raiders = new Raiders(g, world.scene, fx, audio);
    yield;
    this.sting = new Sting(g, fx, audio);
    yield;
    this.secrets = new Secrets(g, this.strata, this.raiders, fx, audio);
    yield;
    this.guards = new Keepers(g, fx, audio);
    yield;
    this.hold = new Hold(g, (o, s0, s1) => this.strata.add(o, s0, s1), fx, audio, this.guards);
    yield;
    this.boss = new Scorpion(g, this.strata.rock, (q, cave) => this.strata.plain(q, cave), fx, audio);
    yield;
    this.way = new WayOut(g.den, g.root, this.strata.stone, fx, audio);
    this.nook = new WayOut(g.den, g.root, this.strata.stone, fx, audio, g.den.put(...NOOK, new THREE.Vector3()));
    yield;
    this.squall = new Squall(this.gorge, this.strata.rock, (q, cave) => this.strata.plain(q, cave), fx, audio);
    yield;
    this.gust = new Gust(this.gorge, fx, audio);
    yield;
    yield* lay(g.place(LAKE.s, 0, -0.08, new THREE.Vector3()));
    yield;
    this.oasis = new Oasis(g, this.strata, fx);
    yield;
    yield* this.strata.sands();
    yield;
    this.wells = new Wells(g, this.strata, fx, audio, this.guards);
    this.wells.onOpen = (i, at) => {
      this.game.progress.openWell(i);
      this.game.pay(PAY.well, at);
      this.captive.lit(this.game.progress.springs);
    };
    yield* this.wells.raise();
    this.captive = new Captive(g.den, g.root, fx, audio, this.game);
    g.pen = (x, y, z) => this.captive.solid(x, y, z);
    this.captive.onTake = () => this.game.found(HELD);
    yield;
    if (!this.game.locker.won(HELD)) this.captive.ready();
    this.piece = new Fragment('sandhenge', this.game);
    this.piece.onTake = () => this.game.progress.takePiece('sandhenge');
    if (g.robbed) g.root.add((this.shine = caustics(g.robbed.o, this.piece.uGlow)));
    yield;
    this.stones = this.strata.gems.map(q => ({ kind: 'sand', role: 'tooth', pos: new THREE.Vector3(), vel: new THREE.Vector3(), r2: 30, alive: false, sh: 0, hp: 1, hit: 0 }));
    yield;
    const wild: Dart[] = [];
    for (let s = SEAM + 230, k = 1; s < g.long - 340; s += 390, k = -k)
      // one here and there over the open sand, clear of what stands there
      for (let i = 0; i < 40; i++) {
        const [u, a] = [s + (i >> 1) * 9, k * (i % 2 ? -1 : 1) * (14 + ((i * 7) % 40))];
        g.place(u, a, 0, _p);
        if (g.littered(_p.x, _p.z, 18)) continue;
        wild.push({ lane: g.main, s: u, a, b: 13, free: true });
        break;
      }
    this.hoops = new Hoops(world.scene, fx, g.darts.length + wild.length + SPRING.at.length);
    this.springs = SPRING.at.map(([u, b, v]) => {
      const o = this.hoops.add();
      g.den.put(u, b, v, o.stone.position);
      o.stone.rotation.set(0, g.den.yaw, 0, 'YXZ');
      o.stone.visible = false;
      return o;
    });
    this.darts = [...g.darts, ...wild].map(d => {
      const o = this.hoops.add(),
        p = d.lane.place(d.s, d.a, d.b, o.stone.position);
      if (d.free) p.y = g.wild(p.x, p.z) + d.b;
      const c = d.lane.at(d.s);
      o.stone.rotation.set(d.free ? 0 : Math.atan(c.slope), c.yaw, 0, 'YXZ');
      o.stone.visible = false;
      return { o, d, been: false };
    });
    yield;
    this.strata.onPit = (x, y, z) => {
      this.audio.roar(true);
      this.audio.crumble();
      this.quake = 1;
      for (let i = 0; i < 80; i++) fx.puff(x + rand(-60, 60), y + rand(-2, 3), z + rand(-70, 70), rand(-6, 6), rand(6, 26), rand(-6, 6), rand(0.8, 2), rand(2, 5), 0.86, 0.6, 0.34);
    };
    this.lamps = [-1, 0, 1].map(k => {
      const o = new THREE.Mesh(new THREE.OctahedronGeometry(2.1, 0), new THREE.MeshBasicMaterial());
      g.place(START + 44, k * 7.5, 15, o.position);
      g.root.add(o);
      return o;
    });
    g.onFall = (p, what, drop) => {
      if (what === 'cracks') return this.audio.crumble();
      this.audio.slam(p.x, p.z);
      if (drop) this.fell.push(drop);
      for (let i = 0; i < 26; i++) fx.puff(p.x + rand(-7, 7), p.y + rand(-6, 6), p.z + rand(-7, 7), rand(-10, 10), rand(-4, 10), rand(-10, 10), rand(0.5, 1.1), rand(1, 2.6), 0.86, 0.58, 0.32);
      for (let i = 0; i < 12; i++) fx.shard(p.x, p.y, p.z, rand(-18, 18), rand(0, 18), rand(-18, 18), rand(0.8, 1.6), rand(0.5, 1.4), 0.7, 0.5, 0.32);
    };
    world.dunes = this;
  }
  private readonly fell: Drop[] = [];
  get marks() {
    return [...this.raiders.marks, ...this.stones, ...this.hold.marks, ...this.guards.marks, ...this.boss.marks, ...this.wells.marks];
  }
  /** The race is over, whatever has come after it. */
  get over() {
    return this.state === 'done' || this.late;
  }
  /** Only the race is against time. */
  get clock() {
    return this.state === 'grid' || this.state === 'race' || this.state === 'lost' ? this.t : null;
  }
  /** The hull counts, and there is a score. Once the scorpion is free there is only the place itself. */
  private get live() {
    return this.state !== 'free' && this.state !== 'won';
  }
  get late() {
    return this.hunting || this.state === 'won';
  }
  /** After the scorpion: Restart goes back only as far as the start of that. */
  get hunting() {
    return this.state === 'chase' || this.state === 'fight';
  }

  /* ---------- the questions the world hands over ---------- */
  has(z: number) {
    return this.on && z > SOUTH;
  }
  height(x: number, z: number) {
    return this.gorge.height(x, z);
  }

  /* ---------- what every world has to say for itself (lands.ts) ---------- */
  get fallen() {
    return this.state === 'free' ? this.oasis.mid : this.boss.pos;
  }
  get bar() {
    return [this.boss.health, this.boss.parts, this.boss.bare] as const;
  }
  get shards(): readonly [number, number] {
    const all = this.state === 'done' && this.live ? this.hold : this.state === 'chase' ? this.boss : null;
    return all?.left ? [all.left, all.many] : [0, 0];
  }
  get tune(): Land['tune'] {
    const s = this.state;
    return s === 'grid' || s === 'race' || s === 'lost' ? ['race', 0.5] : s === 'chase' || s === 'fight' ? ['scorpion', 0.74] : ['desert', s === 'done' ? 0.45 : 0];
  }
  /** Through the portal, once it is won, one comes into the free desert. */
  enter({ from, again = !!from, late = !!from, free = !again && !late && this.game.progress.done('sandhenge') }: Entry) {
    const { game } = this;
    if (!this.sunlit) this.world.desertLight(game.renderer); // all in one go, so it waits until nothing on the screen is moving
    this.sunlit = true;
    document.body.classList.toggle('home', free); // nothing to count there
    this.world.seal(false, true);
    if (!this.mirage) this.imagine();
    this.begin(game.skiff, again, late, free, from);
    game.bay.pickups.strew(this.loot);
    game.skiff.whole = free;
    return -0.02; // level, so that a thumb on the left stick alone stays off the sand
  }
  /** By key, whoever is still looking round starts looking round again. */
  restart(byKey: boolean): Entry {
    const ended = this.game.phase === STATE.SUMMARY;
    if (!this.live) return { free: true };
    return { again: !byKey || ended || this.state !== 'roam', late: this.hunting, free: false };
  }
  warning() {
    if (this.state === 'free') return 'Restart takes you back to where you came in.';
    if (this.state === 'won') return 'Restart takes you out into the desert.';
    const { place } = this.game;
    return `Restart starts the ${this.hunting ? 'chase' : 'race'} again. ${place ? `You will come back ${BACK[place.at]}.` : savedPlace() ? 'Your saved run is kept until you win this race.' : 'If you leave, you start over next time.'}`;
  }
  /** While looking round, at the crystals, and in the desert once it is free. Nobody leaves a race or a fight through it. */
  exits(): readonly Exit[] | null {
    const { state: s, gorge: g } = this;
    if (s === 'roam') return [(this.leave.roam ??= this.exit(LEAVE.roam))];
    if (s === 'done') return g.held ? null : [(this.leave.gate ??= this.exit(LEAVE.gate))];
    // not while the oasis comes back, which is what there is to look at then
    return s === 'free' && this.dawn < 0 ? [(this.leave.oasis ??= this.exit(LEAVE.oasis))] : null;
  }
  private readonly leave: { roam?: Exit; gate?: Exit; oasis?: Exit } = {};
  private exit([s, a, b]: readonly [number, number, number]): Exit {
    const g = this.gorge,
      { x, z } = g.place(s, a, 0, _p);
    return { x, y: g.height(x, z) + b, z, yaw: g.at(s).yaw + Math.sign(a) * 0.35 };
  }
  /** From the gate on there is a place to come back to: the crystals, then the chase, and then the den. */
  reached(): Pick<LandSave, 'at' | 'broken'> | null {
    const { state: s, boss, hold } = this;
    if (s === 'done' && hold.left) return { at: 'crystals', broken: hold.broken };
    if (s === 'done' || s === 'chase') return { at: 'chase', broken: [] };
    return s === 'fight' && boss.mode !== 'freeing' && boss.mode !== 'freed' ? { at: 'den', broken: boss.broken } : null;
  }
  /** Only of a race that was lost: a win has no summary. */
  account(): Account {
    return {
      head: this.game.skiff.dead ? 'Skiff lost' : 'Race lost',
      say: { hull: 'The hull gave out. Sun rings patch it up.', storm: 'The storm took it. Stay ahead of it.', race: 'Finish first to go on.' }[this.lost],
      rows: this.t > 0 ? [['Race', `${this.place} of ${this.raiders.many + 1}`]] : [],
    };
  }
  lens(at: THREE.Vector3) {
    this.gorge.lens(at);
  }
  hear(at: THREE.Vector3, far?: number) {
    this.secrets.hear(at, far);
  }
  struck(c: Target, dmg: number, by: Blow) {
    if (c.kind !== 'sand' || !this.strike(c, by === 'bomb' ? dmg * 14 : dmg, this.game, by === 'bomb' || by === 'blast')) return false;
    const [points, runes] = { rose: [500, PAY.rose], boss: this.state === 'chase' ? [200, PAY.shard] : [800, PAY.part], raider: [200, PAY.flanker], guard: [150, PAY.turret], mite: [50, 0], tooth: [100, 0], well: [0, 0] }[c.role];
    if (this.state !== 'free') this.game.earn(points);
    if (runes && this.state !== 'free') this.game.pay(runes, c.pos);
    if (c.role === 'rose') this.game.skiff.hull = Math.min(this.game.skiff.st.hull, this.game.skiff.hull + this.game.skiff.st.hull * SPARED);
    if (c.role === 'rose' || (c.role === 'boss' && this.state === 'fight')) this.game.mark();
    return true;
  }
  /** The void has lost the scorpion, and the desert with it. Nobody is taken anywhere: what was won is up for a few seconds, and the way on is in wayout.ts. */
  private freed() {
    const { game } = this;
    game.lock = null;
    game.progress.spare(this.raiders.woken);
    game.boss(null);
    document.body.classList.add('home'); // nothing is counted from here on
    this.audio.fanfare();
    game.wave(this.fallen, 1.4);
    game.earn(3000);
    game.pay(PAY.scorpion, this.fallen);
    game.score += Math.round(game.skiff.hull * 10);
    game.skiff.hull = game.skiff.st.hull;
    game.cleared('sandhenge');
  }

  /* ---------- coming and going ---------- */
  /** Out over the desert, on the way to the line, or on it when `again`. `late` is straight to the scorpion, and `free` is the desert after it. */
  begin(k: PlayerSkiff, again: boolean, late = false, free = false, from?: LandSave) {
    const g = this.gorge;
    this.on = g.root.visible = true;
    this.state = free ? 'free' : again ? 'grid' : 'roam';
    this.fair = +free;
    this.dawn = -1;
    this.t = -COUNT - (again ? 0 : LINE_UP);
    this.record = false;
    this.since = 0;
    this.was = IN;
    this.place = this.seen = 1;
    this.chain = this.lateT = this.hitT = this.towT = this.dark = this.lit = 0;
    this.fell.length = 0;
    this.shot.clear();
    g.reset();
    this.strata.bury(free);
    this.veilT = 0;
    if (!again) {
      g.jump(IN);
      g.held = false;
    }
    g.barred = !again && !free;
    g.calm = this.wastes.calm = free;
    this.oasis.set(free);
    this.wells.set(free, this.game.progress.springs);
    this.captive.set(free, this.game.progress.springs, this.game.locker.won(HELD));
    this.hang(free && !this.game.progress.pieces.includes('sandhenge'));
    this.furrows.clear();
    this.gale.reset(free);
    this.squall.reset();
    this.gust.reset();
    this.way.reset();
    free ? this.nook.stand() : this.nook.reset();
    this.strata.reset();
    this.wastes.reset();
    this.sting.reset();
    this.guards.dismiss();
    this.hold.reset();
    if (free) this.boss.settle();
    else this.boss.reset();
    this.free = 0;
    this.outT = this.rest = -1;
    this.stones.forEach(m => (m.hp = 1));
    for (const o of this.springs) o.t = -1;
    const { racer } = this.game.progress;
    this.secrets.reset(again, racer, free);
    this.raiders.reset(!again, this.game.touch.on);
    this.secrets.gilt ? k.gild() : k.gild(false);
    for (const d of this.darts) {
      d.o.stone.visible = !d.d.hunt && !d.d.free;
      d.been = false;
      d.o.t = -1;
    }
    for (const l of this.lamps) l.visible = true;
    const at = again ? START : IN,
      p = g.place(at, 0, again ? 9 : 13, new THREE.Vector3());
    k.reset(p.x, p.z, g.at(at).yaw);
    k.pos.y = k.mark.y = p.y;
    if (free) {
      this.hold.clear();
      this.raiders.reset(false);
      for (const r of this.raiders.list) this.wreck(r);
      if (racer) this.raiders.settle(false);
    }
    if (late) this.after(k, from);
    this.loot = free ? [] : [...g.bombs.map(q => q.lane.place(q.s, q.a, q.b, new THREE.Vector3())), g.den.put(...SPRING.bomb, new THREE.Vector3())];
    // nothing of the rest of the world can be seen from here
    if (!this.away.length) this.away = this.world.outside.filter(o => o.visible && o !== this.world.dome);
    for (const o of this.away) o.visible = false;
    this.world.desert(true);
  }
  /** Straight on to the scorpion, or to where the ship was `from`, with everything before it done. */
  private after(k: PlayerSkiff, from?: LandSave) {
    const g = this.gorge,
      den = from?.at === 'den',
      s = from?.at === 'crystals' ? PAST : LATE,
      p = den ? g.den.put(0, 24, 54 - g.den.r, _p) : g.place(s, 0, 16, _p);
    this.state = 'done';
    this.t = 0;
    g.held = false;
    g.jump(den ? g.long - 1 : s);
    this.hold.clear(from?.at === 'crystals' ? from.broken : undefined);
    this.raiders.reset(false);
    for (const r of this.raiders.list) if (r.i < 3 || !this.raiders.woken) this.wreck(r);
    if (this.raiders.woken) this.raiders.park();
    k.reset(p.x, p.z, den ? g.den.yaw : g.at(s).yaw);
    k.pos.y = k.mark.y = p.y;
    if (!den) return;
    // it is under the floor, and comes up by itself
    this.state = 'chase';
    g.last = 1e9;
    this.boss.corner(from.broken);
  }
  private wreck(r: Raider) {
    r.wrecked = true;
    r.root.visible = false;
  }
  /** Where one comes out of the den: high up in front of the hollow and to the left of it, so that all of the lake is seen from above, the falls from in front and the sun is
      not in the picture. The flat rock is a little to the left, clear of the ship and of the buttons, and whoever just flies on comes down over the water beside it. */
  private lookout(out: THREE.Vector3) {
    const at = LAKE.s - 245,
      m = this.oasis.mid;
    this.gorge.place(at, -72, 0, out).y = this.gorge.at(at).y + 84;
    return { at, yaw: Math.atan2(out.x - m.x, out.z - m.z) - 0.19, pitch: -0.28 };
  }
  /** What the mirage in the den shows: the oasis as it is when it is green, from further in than where one comes out. Taken once, on the way in, when
      nothing of the desert is on the screen yet. Everything there has been drawn once after that, so that coming out does not wait for it. */
  private mirage: THREE.WebGLRenderTarget | null = null;
  private imagine() {
    const { game, world, gorge: g } = this,
      gl = game.renderer,
      cam = new THREE.PerspectiveCamera(68, 1, 0.5, 6000),
      size = game.touch.on ? 384 : 512,
      rt = (this.mirage = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, samples: game.composer.renderTarget2.samples, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }));
    this.begin(game.skiff, false, false, true);
    const { at, yaw } = this.lookout(cam.position);
    cam.position.x -= Math.sin(yaw) * 130; // close enough for palms, falls and blue water to be told apart in a ring seen from across the den
    cam.position.y -= 62;
    cam.position.z -= Math.cos(yaw) * 130;
    cam.rotation.set(-0.08, yaw + 0.05, 0, 'YXZ');
    cam.updateMatrixWorld();
    g.jump(at);
    this.strata.update(0, cam.position);
    this.wastes.update(0, cam.position);
    this.gale.update(0, false, 0, at, 0, 1);
    world.cavern(0, 1);
    world.followSun(cam.position, -Math.sin(yaw), -Math.cos(yaw));
    lookFrom(cam, world.sun, world.wells);
    this.boss.root.visible = false; // it is still in the den with you
    // all but the desert and the sky is put away. Every lamp stays on, also the one the ship carries: lit by one lamp fewer,
    // every shader in the picture would be built again, all at once, and the game would stand still for seconds
    const keep: THREE.Object3D[] = [g.root, world.dome],
      off: THREE.Object3D[] = [],
      was = gl.getRenderTarget(),
      put = (o: THREE.Object3D) => {
        if (!o.visible || o instanceof THREE.Light) return;
        if (o.getObjectByProperty('isLight', true)) o.children.forEach(put);
        else off.push(o);
      };
    for (const o of world.scene.children) if (!keep.includes(o)) put(o);
    for (const o of off) o.visible = false;
    world.dome.position.copy(cam.position);
    gl.setRenderTarget(rt);
    gl.clear();
    gl.render(world.scene, cam);
    gl.setRenderTarget(was);
    for (const o of off) o.visible = true;
    this.way.view = this.nook.view = rt.texture;
  }
  /** Through the mirage for the first time. On the other side is the dry hollow, and there the storm lets go. */
  private through() {
    const { game } = this,
      { speed } = game.skiff;
    game.go(this.id, { free: true });
    this.oasis.set(false);
    this.boss.settle(true);
    if (game.progress.racer) this.raiders.settle(true);
    this.fair = 0;
    this.gale.reset(true);
    this.wastes.calm = false;
    this.dawn = 0;
    this.ashore(speed);
  }
  /** Out of the mirage and over the oasis. The ship flies on as fast as it was. */
  private ashore(speed: number) {
    const { game } = this,
      { skiff: k, rig, inp } = game,
      p = new THREE.Vector3(),
      { at, yaw, pitch } = this.lookout(p);
    this.gorge.jump(at);
    this.was = at;
    k.reset(p.x, p.z, yaw);
    k.pos.y = k.mark.y = p.y;
    k.vel.set(-Math.sin(yaw), 0, -Math.cos(yaw)).multiplyScalar(Math.max(speed, 45));
    rig.yaw = inp.yaw = yaw;
    rig.pitch = inp.pitch = pitch;
    rig.snap = true;
    game.dazzle(1, 0.86, 0.6);
    this.audio.whoosh(1);
    this.audio.surge(6);
  }
  /** The piece of the mirror, in the hollow pyramid, or not there. */
  private hang(on: boolean) {
    const at = this.gorge.robbed?.heart;
    if (at) this.piece.set(on, at.x, at.y, at.z, this.gorge.robbed!.o.turn + Math.PI);
  }
  end() {
    if (!this.on) return;
    this.oasis.set(false);
    this.wells.set(false, []);
    this.captive.set(false, [], true);
    this.hang(false);
    this.furrows.clear();
    this.boss.reset();
    this.on = this.gorge.root.visible = false;
    this.game.skiff.gild(false);
    this.raiders.end();
    this.hold.end();
    this.guards.dismiss();
    this.gust.reset();
    this.way.reset();
    this.nook.reset();
    for (const m of this.stones) m.alive = false;
    for (const d of this.darts) d.o.stone.visible = false;
    for (const o of this.springs) o.stone.visible = false;
    for (const o of this.away) o.visible = true;
    this.away.length = 0;
    this.world.desert(false);
  }
  /** The line at the top of the screen. */
  sign() {
    if (this.state === 'roam') return this.since > 9 ? 'Fly through the stone gate to start the race' : ''; // for whoever hasn't found it by then
    if (this.state === 'grid') return 'Be first to the finish';
    if (this.state === 'race') return `${ORDER[this.place - 1]} of ${this.raiders.many + 1}`;
    if (this.rest >= 0) return ''; // there is something to look at first
    const b = this.boss;
    if (!this.live || this.state === 'lost') return '';
    if (this.state === 'fight') return b.mode !== 'fight' ? '' : b.goal === 'heart' && b.bare ? 'Shoot its heart' : { claws: 'Break the crystals on its claws', sting: 'Break the crystal on its stinger', heart: 'Make it hit a wall, then break its heart' }[b.goal];
    if (this.state === 'chase') return b.left ? `${b.ripe ? 'Shoot the crystals on its back' : 'Keep up with the scorpion'}: ${b.left} left` : 'Follow the scorpion into its den';
    return `${this.t ? `${ORDER[this.place - 1]} in ${fmtTime(this.t)}${this.record ? ', your best' : ''}\n` : ''}${this.hold.left ? `Break the void crystals: ${this.hold.left} left` : ''}`;
  }
  strike(c: SandMark, dmg: number, game: GameManager, bomb = false) {
    const i = this.stones.indexOf(c),
      gem = this.strata.gems[i];
    if (c.role === 'rose' || c.role === 'guard') return this.hold.strike(c, dmg, game);
    if (c.role === 'boss') return this.boss.strike(c, dmg, game);
    if (c.role === 'well') return this.wells.strike(c, dmg, game);
    if (!gem) return this.raiders.strike(c, dmg, game);
    c.hit = gem.hit = 1;
    c.hp -= dmg;
    if (c.hp > 0) return false;
    c.alive = false;
    const p = c.pos,
      s = game.skiff;
    for (let k = 0; k < 26; k++) this.fx.spark(p.x, p.y, p.z, rand(-26, 26), rand(-20, 26), rand(-26, 26), rand(0.3, 0.8), rand(0.12, 0.3), 3.6, 0.7, 1.8, 8, 1);
    this.shot.add(gem.drop);
    this.gorge.drop(gem.drop);
    this.audio.splinter(p.x, p.z);
    fill(s, 0.4);
    return true;
  }
  /** The sand over the mouth of the first shortcut, and the door behind it, which opens for whoever comes through. */
  private mouth(game: GameManager) {
    const g = this.gorge,
      one = g.ways[0],
      was = this.deep;
    this.deep = g.lane === one ? g.along : 0;
    if (this.deep < FALL - 14) return;
    if (!g.door.holes.length) {
      const p = one.place(g.door.s - 4, 0, 1, _p);
      this.strata.open();
      this.audio.slam(p.x, p.z);
      this.audio.crumble();
      for (let k = 0; k < 40; k++) this.fx.puff(p.x + rand(-13, 13), p.y + rand(0, 20), p.z + rand(-3, 3), rand(-9, 9), rand(-6, 6), rand(-9, 9), rand(0.5, 1.1), rand(1.4, 3), 0.86, 0.62, 0.36);
    }
    if (was < FALL && this.deep >= FALL && was > 0) {
      const k = game.skiff;
      this.audio.whoosh(0.7);
      for (let i = 0; i < 34; i++) this.fx.puff(k.pos.x + rand(-6, 6), k.pos.y + rand(-2, 8), k.pos.z + rand(-6, 6), k.vel.x * 0.5 + rand(-12, 12), rand(-12, 4), k.vel.z * 0.5 + rand(-12, 12), rand(0.4, 0.8), rand(0.8, 1.8), 0.95, 0.7, 0.4);
    }
  }
  /** Which of the stones can be seen from here, and where they are. */
  private see() {
    const g = this.gorge;
    this.stones.forEach((m, i) => {
      const { o, drop } = this.strata.gems[i],
        near = !g.aside && g.s < drop.s && g.s > drop.s - 330;
      m.alive = this.state !== 'grid' && this.state !== 'roam' && this.state !== 'free' && this.state !== 'lost' && near && m.hp > 0 && drop.t < 0;
      if (m.alive) o.getWorldPosition(m.pos);
      m.hit = this.strata.gems[i].hit;
    });
  }

  /* ---------- the race ---------- */
  update(dt: number) {
    if (!this.on) return;
    const { game, gorge } = this;
    this.move(dt, game);
    if (!gorge.nod) return;
    game.rig.pitch = game.inp.pitch = clamp(game.rig.pitch + gorge.nod, LOOK.down, LOOK.up);
    gorge.nod = 0;
  }
  private move(dt: number, game: GameManager) {
    const g = this.gorge,
      s = game.skiff,
      was = this.t;
    const free = this.state === 'free';
    if (this.veilT > 0 && (this.veilT -= dt) <= 0) this.strata.bury(false);
    if (this.state === 'roam') this.roam(dt, game);
    else if (free) this.wander(dt, game);
    else if (!this.over) this.t += dt;
    if (this.state === 'grid') {
      if (this.t < -COUNT + 0.3) this.settle(dt, game);
      for (const i of [0, 1, 2]) if (was < i - 3 && this.t >= i - 3) this.audio.gong(s.pos.x, s.pos.z, 1.1, 1);
      if (this.t >= 0) {
        this.state = 'race';
        for (const r of this.raiders.list) r.mark.alive = r.i < this.raiders.many;
        g.held = g.barred = false;
        this.audio.gong(s.pos.x, s.pos.z, 0.45, 1);
        this.audio.surge(4);
        s.kick(0.8);
        game.rig.punch(7);
        game.rig.shake(0.35);
      }
    }
    if (this.rest >= 0) this.await(dt, game);
    this.lamps.forEach((l, i) => {
      const on = this.t >= i - 3;
      l.material.color.setRGB(...((this.t >= 0 ? [0.7, 3.2, 1.2] : on ? [3.4, 1.5, 0.3] : [0.16, 0.1, 0.08]) as [number, number, number]));
      l.rotation.y += dt * 2;
      l.visible = this.t < 2.4 && !free;
    });
    g.free = free || this.state === 'roam';
    this.strata.warm.visible = g.free;
    g.racing = this.state === 'race' || this.state === 'chase';
    g.update(dt);
    this.strata.update(dt, this.fx.eye);
    this.wastes.update(dt, this.fx.eye);
    if (this.state === 'won') this.squall.calm = Math.min(1, this.squall.calm + dt / 2.5);
    if (this.squall.update(dt, game, this.drive, g.den.shut)) this.engulf(game);
    this.gust.update(dt, game, this.state === 'race' || this.state === 'chase' ? 'course' : this.state === 'roam' ? 'idle' : null, this.raiders.list, this.squall.thick);
    this.gale.update(dt, this.state !== 'roam' && !free && this.t > -COUNT + 0.8, this.dark, g.s, Math.max(this.squall.near, this.gust.near), this.fair);
    this.oasis.update(dt, s, this.fx.eye, this.furrows, this.audio, this.boss.afoot ? this.boss.pos : null);
    this.wells.update(dt, game, this.fx.eye);
    if (free) this.captive.update(dt, game.phase === STATE.PLAYING && !s.dead, g.inside);
    if (free) this.piece.update(dt, game.phase === STATE.PLAYING);
    if (this.shine) this.shine.visible = !this.piece.taken && this.piece.at.distanceToSquared(this.fx.eye) < 260 * 260;
    this.see();
    this.hold.update(dt, game, this.over && this.rest < 0);
    this.guards.update(dt, game);
    if (free) this.beset(dt, game);
    this.hunt(dt, game);
    if (free) this.raiders.live(dt);
    else this.raiders.update(dt, game, this.state === 'race' || this.state === 'lost' || this.over, this.over);
    if (this.squall.front > START) this.swallow();
    this.secrets.update(dt, game, this.state === 'roam');
    if (this.state === 'roam') this.sting.roam(dt, game);
    else if (!free) {
      this.sting.update(dt, game, this.raiders, this.state === 'race');
      if (this.over) this.sting.defend(dt, game, this.state === 'done' && this.rest < 0 ? this.hold.roses : []);
    }
    this.shaken(dt);
    if (this.quake > 0) {
      this.quake -= dt * 0.6;
      game.rig.hold(0.6 * Math.max(0, this.quake));
    }
    this.land(game);
    this.whirl(dt, game);
    this.skim(dt, game);
    this.plough(dt, game);
    this.shade(dt);
    this.answer(dt, game);
    this.mouth(game);
    this.rings(dt, game);
    for (const o of this.springs) this.mend(o, dt, game);
    this.thread(dt, game);
    // the hollow of air behind a raider
    const tow = this.state === 'race' ? this.raiders.tow : 0;
    g.tow = tow;
    if (tow > 0.3) {
      fill(s, dt * 0.3 * tow);
      if ((this.towT -= dt) < 0) {
        this.towT = 0.55;
        this.audio.whoosh(0.05);
      }
      for (let i = 0; i < 2; i++) {
        const a = rand(TAU);
        this.fx.spark(s.pos.x + Math.cos(a) * 4 + s.vel.x * 0.3, s.pos.y + Math.sin(a) * 4 + s.vel.y * 0.3, s.pos.z + s.vel.z * 0.3, 0, 0, 0, 0.3, 0.09, 1.5, 1.7, 2, 0, 0);
      }
    }
    for (const r of this.raiders.list) if (this.state !== 'grid' && this.state !== 'roam' && !free && !r.done && !r.wrecked && r.s >= GATE) r.done = Math.max(0.1, this.t);
    if (this.state === 'race') {
      this.place = 1 + this.raiders.list.filter(r => !r.wrecked && r.s > g.s).length;
      if (this.place < this.seen && this.t > 3) this.audio.overtake();
      this.seen = this.place;
      if (g.s >= GATE) this.arrive(game);
      else if (this.raiders.list.some(r => r.done && !r.wrecked) && (this.lateT += dt) > WAIT) this.fail(game, 'race');
    }
    // sand blowing off the walls and along the floor
    this.dustT += dt * 26 * (1 - 0.85 * this.fair);
    while (this.dustT > 1) {
      this.dustT--;
      const at = g.along + rand(20, 130),
        c = g.lane.at(at),
        low = c.run > c.h || Math.random() < 0.6,
        p = g.lane.place(at, rand(-0.9, 0.9) * c.w, low ? 0.6 : c.h - rand(2, 12), _p);
      if (g.buried) p.y = this.height(p.x, p.z) + 0.6;
      this.fx.puff(p.x, p.y, p.z, rand(6, 16), rand(0, 2), rand(4, 12), rand(0.6, 1.3), rand(0.6, 1.5), 0.9, 0.64, 0.38);
    }
  }
  /** Free, nothing here can hurt the ship but what still keeps a crystal of the void, and only while that is awake. What it did mends by itself after. */
  private beset(dt: number, game: GameManager) {
    const s = game.skiff;
    if (this.outT >= 0) return this.revive(dt, game);
    s.whole = !this.wells.beset;
    if (s.whole) s.hull = Math.min(s.st.hull, s.hull + s.st.hull * 0.15 * dt);
  }
  /** What comes after the last of the crystals. */
  private hunt(dt: number, game: GameManager) {
    const b = this.boss;
    if (this.state === 'done') {
      this.revive(dt, game);
      if (this.hold.left) return;
      // long enough to see the crystal go
      if ((this.free += dt) < 1.7) return;
      this.state = 'chase';
      this.gorge.last = 1e9;
      b.wake(game);
      return;
    }
    if (this.state === 'free') {
      b.update(dt, game);
      if (this.nook.update(dt, game.skiff) && game.phase === STATE.PLAYING) this.ashore(game.skiff.speed);
    }
    if (!this.late) return;
    b.update(dt, game);
    if (this.state === 'won') {
      if (b.mode === 'freed' && !this.way.light) {
        this.way.begin(game.skiff.pos);
        this.nook.begin(game.skiff.pos);
      }
      const mid = this.way.update(dt, game.skiff);
      if ((this.nook.update(dt, game.skiff) || mid) && game.phase === STATE.PLAYING) this.through();
      return;
    }
    if (this.state === 'chase' && b.fighting) {
      this.state = 'fight';
      game.skiff.whole = false;
      game.mark();
    }
    if (this.state === 'fight' && (b.mode === 'freeing' || b.mode === 'freed')) {
      game.skiff.whole = true;
      if (b.mode === 'freeing' && b.t < 3) return;
      this.state = 'won';
      this.freed();
      return;
    }
    this.revive(dt, game);
  }
  /** Knocked out past the gate: dark for a moment, and then back with everything as it was. In the den that is at its side, and before it where the ship was.
      By a well in the free desert it is out of sight of what keeps it, on the side of the oasis. */
  private revive(dt: number, game: GameManager) {
    if (this.outT < 0 || (this.outT += dt) < 1.5) return;
    this.outT = -1;
    const k = game.skiff,
      { gorge: g } = this,
      den = this.state === 'fight',
      free = this.state === 'free',
      p = den ? g.den.put(0, 24, -g.den.r + 34, _p) : free ? g.place((g.s = this.wells.short(k.pos)), 0, 0, _p) : g.place(Math.max(g.s, GATE + 30), 0, 18, _p);
    k.reset(p.x, p.z, den ? g.den.yaw : g.at(g.s).yaw);
    if (free) {
      this.wells.rest();
      g.jump(g.s);
      p.y = g.height(p.x, p.z) + 18;
    }
    k.pos.y = k.mark.y = p.y;
    k.safe = 2.5;
    this.squall.spare(g.s);
    if (den) this.boss.spare();
    game.rig.yaw = game.inp.yaw = k.yaw;
    game.rig.pitch = game.inp.pitch = 0;
    game.rig.snap = true;
    if (den) game.hud.toast('Back in the fight. *What you broke stays broken*');
  }
  /** What the storm behind does. It rises while the lights count down, and waits behind the gate until there is nothing left to look at there. */
  private get drive() {
    const s = this.state;
    return s === 'grid' ? (this.t > 1 - COUNT ? 'rise' : null) : s === 'race' ? s : s === 'lost' ? 'wait' : s === 'chase' ? s : s === 'done' ? (this.rest >= 0 ? 'wait' : 'stand') : null;
  }
  /** A raider that drops back is lost to sight in it, and may come out of it again. */
  private swallow() {
    for (const r of this.raiders.list) {
      const deep = !r.wrecked && r.s < this.squall.front;
      if (deep !== !!this.sunk[r.i]) {
        this.sunk[r.i] = deep;
        const p = r.root.position;
        if (r.root.visible) for (let i = 0; i < 14; i++) this.fx.puff(p.x + rand(-6, 6), p.y + rand(-4, 5), p.z + rand(-6, 6), rand(-12, 12), rand(-4, 9), rand(-12, 12), rand(0.5, 1.1), rand(1.6, 3.6), 0.9, 0.64, 0.38);
      }
      if (deep) r.root.visible = false;
    }
  }
  private readonly sunk: boolean[] = [];
  /** Flown back into it. Nothing comes out of there again. */
  private engulf(game: GameManager) {
    const { pos: p, vel: v } = game.skiff;
    for (let i = 0; i < 60; i++) this.fx.puff(p.x + rand(-16, 16), p.y + rand(-9, 12), p.z + rand(-16, 16), v.x * 0.3 + rand(-14, 14), rand(-6, 12), v.z * 0.3 + rand(-14, 14), rand(0.6, 1.6), rand(2, 5), 0.86, 0.6, 0.34);
    this.audio.gust();
    if (this.state === 'race') return this.fail(game, 'storm');
    game.skiff.hull = 0;
    this.down();
  }
  /** The hull is gone. In the race that is the end of it. Past the gate nobody has to fly all of that again. */
  down() {
    const { game } = this;
    if (this.state === 'race') return this.fail(game, 'hull');
    if ((!this.over && this.state !== 'free') || this.state === 'won' || this.outT >= 0) return;
    this.outT = 0;
    const p = game.skiff.pos;
    game.skiff.dead = true;
    game.skiff.reveal(false);
    this.fx.shatter(p.x, p.y, p.z, game.skiff.vel.x, game.skiff.vel.z);
    this.audio.boom();
    game.rig.shake(0.8);
  }
  /** Before the race. Nothing here is out to get anybody, and nothing starts until somebody flies in through the gateway, or over the gate and then onto the
      place that is still free. The storm stands across the course behind them, so nobody goes by it unawares. */
  private roam(dt: number, game: GameManager) {
    const g = this.gorge;
    this.since += dt;
    const from = this.was;
    this.was = g.s;
    if (g.entered(from) || this.taken(from)) this.join(game);
  }
  /** Whether the ship has just come over its own place on the line. */
  private taken(from: number) {
    const g = this.gorge;
    return from <= START && g.s >= START && Math.hypot(g.a, g.b - 11) <= BERTH;
  }
  /** Into the free place among the others, and the lamps begin. */
  private join(game: GameManager) {
    const g = this.gorge;
    this.state = 'grid';
    g.held = true;
    g.grip = 0;
    this.raiders.loose = false;
    this.chain = 0;
    this.audio.surge(6);
    game.rig.punch(4);
    const p = g.place(START, 0, 1, _p);
    this.fx.shock(p.x, p.y, p.z, 30, 0.6, 2.4, 1.5, 0.5);
    for (let i = 0; i < 40; i++) {
      const a = rand(TAU);
      this.fx.puff(p.x + Math.cos(a) * 9, p.y, p.z + Math.sin(a) * 4, Math.cos(a) * 14, rand(3, 16), Math.sin(a) * 14, rand(0.6, 1.3), rand(1, 2.4), 0.86, 0.6, 0.34);
    }
  }
  /** The desert once it is free. There is nowhere to be and nothing to be afraid of. The race is still begun on the line, and the storm
      comes back up for that. Only the place in the middle of it counts then: whoever is just looking round may fly through the gateway. */
  private wander(dt: number, game: GameManager) {
    this.since += dt;
    if (this.dawn >= 0) this.daybreak(dt, game);
    else this.fair = Math.min(1, this.fair + dt / 3.4);
    const g = this.gorge,
      from = this.was;
    this.was = g.s;
    if (game.phase !== 'PLAYING') return;
    // the rings along the course are there again for the next time round
    for (const d of this.darts) if (d.been && d.d.lane === g.lane && Math.abs(d.d.s - g.along) > 60 && (d.o.t < 0 || d.o.t > 6)) {
      d.been = false;
      d.o.t = -1;
    }
    if (this.taken(from)) this.lineUp();
  }
  /** What there is to see from up there, one thing after another: the sun comes through over the flat rock, the water comes down and fills the lake, it goes green, and
      in the middle of that the scorpion digs itself out. That last waits a while for whoever is looking the other way. */
  private daybreak(dt: number, game: GameManager) {
    const was = this.dawn,
      t = (this.dawn += dt),
      { boss: b, oasis: o } = this;
    if (was < BREAK && t >= BREAK) {
      o.wake();
      this.wastes.calm = true;
      this.audio.vent(o.mid.x, o.mid.z);
      this.audio.daybreak();
      game.rig.shake(0.3);
    }
    this.fair = smooth(BREAK, BREAK + 5.2, t);
    this.gorge.glide = smooth(0, 0.3, t) * smooth(8.5, 6, t); // or whoever pushes ahead is past it before it has begun
    if (b.about) {
      if (t > 12) this.dawn = -1;
      return;
    }
    b.stir(smooth(BREAK, BREAK + 2, t), dt);
    const to = _p.copy(b.pos).sub(game.skiff.pos),
      far = to.length();
    if (t > 16 || (t > BREAK + 2.9 && far < 460 && to.dot(game.rig.sight()) > 0.88 * far)) b.up();
  }
  /** Out of the free desert into the race, from the free place on the line and without a break: a new run, with the ship and the view left as they are. */
  private lineUp() {
    const { game } = this,
      { skiff: k, rig, inp } = game,
      p = k.pos.clone(),
      v = k.vel.clone(),
      { yaw } = k,
      see = rig.yaw,
      tip = rig.pitch,
      { over } = rig;
    game.go(this.id, { free: false });
    k.reset(p.x, p.z, yaw);
    k.pos.y = k.mark.y = p.y;
    k.vel.copy(v);
    rig.yaw = inp.yaw = see;
    rig.pitch = inp.pitch = tip;
    rig.over = inp.over = over;
    rig.snap = false;
    this.line(game);
  }
  private line(game: GameManager) {
    this.state = 'roam';
    this.gorge.jump(START - 1);
    this.was = START - 1;
    this.since = 9;
    this.fair = 1;
    this.gale.gather();
    // the course is only laid bare once that stands in front of it
    this.strata.bury(true);
    this.veilT = 1.7;
    this.gorge.s = START;
    this.gorge.a = 0;
    this.gorge.b = 11;
    this.join(game);
  }
  /** The view comes round to look down the course. */
  private settle(dt: number, game: GameManager) {
    const c = this.gorge.at(START),
      rig = game.rig;
    rig.yaw = game.inp.yaw = rig.yaw + wrapAngle(c.yaw - rig.yaw) * (1 - Math.exp(-4 * dt));
    rig.pitch = game.inp.pitch = damp(rig.pitch, -0.02, 4, dt);
  }
  /** First through the gate. The ship stands in front of it while the others come in, and the view goes to the wall they are about to hit, and back. */
  private await(dt: number, game: GameManager) {
    const R = this.raiders,
      { rig } = game;
    this.rest += dt;
    // as long as it takes to see the last of them, and never for good
    if (R.settled && this.lookT <= 0) this.calmed += dt;
    if (this.calmed > 0.5 || this.rest > 12) {
      this.rest = -1;
      this.gorge.held = false;
      return;
    }
    if (R.rushing) this.lookT = 0.8; // and a moment to see it burn
    else this.lookT -= dt;
    const to = this.gorge.at(GATE).yaw - (this.lookT > 0 ? WALL : 0);
    rig.yaw = game.inp.yaw = rig.yaw + wrapAngle(to - rig.yaw) * (1 - Math.exp(-2.6 * dt));
    rig.pitch = game.inp.pitch = damp(rig.pitch, 0, 3, dt);
  }
  /** What goes by underneath shakes the banners, brings dust down off the stands and sends the raiders up. */
  private shaken(dt: number) {
    const k = this.sting.rumble,
      R = this.raiders;
    this.wastes.gale.value = damp(this.wastes.gale.value, k * 1.6, 5, dt);
    R.shy = damp(R.shy, k, k > R.shy ? 3 : 0.5, dt);
    if (Math.random() > k * dt * 60) return;
    const s = rand(10, 160),
      c = this.gorge.at(s),
      p = this.gorge.place(s, (Math.random() < 0.5 ? -1 : 1) * (c.w + rand(4, 42)), rand(8, 40), _p);
    this.fx.puff(p.x, p.y, p.z, rand(-3, 3), rand(-9, -3), rand(-3, 3), rand(0.9, 1.7), rand(1.4, 3), 0.88, 0.64, 0.4);
  }
  /** A roll. In front of an opening it goes through that, and says so by giving true. */
  roll() {
    const { game, gorge: g } = this,
      was = g.thread;
    if (!g.roll(game.lean)) return false;
    if (!was) {
      this.lit = 0.9;
      this.audio.whoosh(0.4);
      game.rig.punch(3);
    }
    return true;
  }
  /** Lights the opening that is lined up, and draws the wind off the wing tips on the way through it. */
  private thread(dt: number, game: GameManager) {
    const g = this.gorge,
      q = g.thread ?? g.aim(),
      k = game.skiff,
      near = q ? q.w.s - q.w.deep / 2 - g.along : 0;
    // it goes out as you get there: what there is to look at then is the ship
    this.lit = damp(this.lit, q ? (g.thread ? 0.55 : 0.32) * smooth(6, 26, near) : 0, near < 26 ? 14 : 9, dt);
    for (const o of this.frame) {
      o.visible = this.lit > 0.02;
      o.material.color.setRGB(2.4 * this.lit, 1.5 * this.lit, 0.45 * this.lit);
    }
    if (!q) return;
    const { h, w, lane } = q,
      lo = Math.max(h.b0, 0),
      s = w.s - w.deep / 2 - 1.1,
      yaw = lane.at(w.s).yaw,
      put = (i: number, a: number, b: number, x: number, y: number) => {
        const o = this.frame[i];
        lane.place(s, a, b, o.position);
        o.position.y += lane.at(w.s).y - lane.at(s).y; // the wall stands square, whatever the floor does
        o.rotation.y = yaw;
        o.scale.set(x, y, 0.3);
      };
    put(0, h.a0 - 0.35, (lo + h.b1) / 2, 0.45, h.b1 - lo + 1.1);
    put(1, h.a1 + 0.35, (lo + h.b1) / 2, 0.45, h.b1 - lo + 1.1);
    put(2, (h.a0 + h.a1) / 2, h.b1 + 0.35, h.a1 - h.a0, 0.45);
    put(3, (h.a0 + h.a1) / 2, lo - 0.35, h.a1 - h.a0, 0.45);
    if (!g.thread || !k.weave || k.weave.mix < 0.3) return;
    for (const m of k.vent) {
      _p.copy(m).sub(k.pos).multiplyScalar(1.5).add(k.pos);
      this.fx.spark(_p.x, _p.y, _p.z, k.vel.x * 0.35, k.vel.y * 0.35, k.vel.z * 0.35, 0.32, 0.13, 3, 2, 0.7, 0, 1);
    }
  }
  /** What the canyon says the ship has run into, or found a way through. */
  private answer(dt: number, game: GameManager) {
    const g = this.gorge,
      s = game.skiff,
      { bump, through } = g;
    g.bump = g.through = null;
    this.hitT -= dt;
    if (bump && this.hitT < 0 && (this.state === 'race' || this.state === 'chase' || this.state === 'free')) {
      this.hitT = 0.5;
      const p = s.pos;
      this.chain = 0;
      this.audio.thud(bump === 'stone' ? 0.9 : 0.5);
      game.rig.shake(bump === 'stone' ? 0.5 : 0.25);
      for (let i = 0; i < (bump === 'stone' ? 22 : 9); i++) this.fx.spark(p.x, p.y, p.z, s.vel.x * 0.6 + rand(-14, 14), rand(-4, 16), s.vel.z * 0.6 + rand(-14, 14), rand(0.25, 0.6), rand(0.06, 0.15), 3.6, 2, 0.7, 14, 1);
      if (bump === 'stone' && this.state !== 'free') s.damage(6, 0, 0);
    }
    if (through?.slit && this.state === 'race') {
      // rolling through a gap this tight is worth more than only fitting
      const rolled = s.safe > 0;
      game.hud.call(rolled ? 'ROLLED THROUGH' : 'THREADED', rolled ? 'hot' : 'flow');
      fill(s, rolled ? 0.6 : 0.3);
      s.kick(rolled ? 1 : 0.6);
      this.audio.whoosh(0.9);
      game.rig.shake(0.2);
    }
  }
  private rings(dt: number, game: GameManager) {
    const g = this.gorge,
      s = game.skiff;
    this.darts.forEach((d, i) => {
      const main = d.d.lane === g.main,
        mine = d.d.lane === g.lane,
        // a shortcut's rings can be seen from where it leaves
        gap = mine ? d.d.s - g.along : main ? 1e9 : g.aside ? 1e9 : d.d.lane.from + d.d.s - g.s;
      if (gap > 420 || gap < -20 || (!main && !mine && d.d.s > 110) || (d.d.hunt && !this.hunting) || !!d.d.free !== (g.buried && d.d.s >= SEAM)) {
        d.o.stone.visible = false;
        return;
      }
      d.o.stone.visible = !(g.thread && gap < 26); // nothing in front of the ship as it goes in
      this.hoops.update(d.o, dt, i * 0.9);
      if (d.been || !mine || gap > 3) return;
      d.been = true;
      if (this.state === 'grid' || (this.over && !d.d.hunt) || gap < -14) return;
      if (Math.hypot(d.d.a - g.a, d.d.b - g.b) > REACH) {
        this.chain = 0;
        return;
      }
      this.chain++;
      fill(s, 0.32);
      s.hull = Math.min(s.st.hull, s.hull + PATCH);
      this.audio.surge(this.chain);
      if (g.thread) return; // the way out of the opening gives the push
      s.kick(clamp(0.45 + this.chain * 0.1, 0, 0.9), CARRY);
      game.rig.punch(4);
      this.hoops.take(d.o, s.vel);
    });
  }
  /** A ring in the den. Nobody is on a line in there, so it is simply near enough or not. */
  private mend(o: Hoop, dt: number, game: GameManager) {
    const k = game.skiff,
      p = o.stone.position;
    o.stone.visible = this.hunting && k.pos.distanceToSquared(p) < 460 * 460;
    if (!o.stone.visible) return;
    if (o.t > SPRING.back) o.t = -1;
    this.hoops.update(o, dt, 0);
    if (o.t >= 0 || k.dead || k.pos.distanceToSquared(p) > (REACH + 1) ** 2) return;
    this.hoops.take(o, k.vel);
    const hurt = k.hull < k.st.hull;
    k.hull = Math.min(k.st.hull, k.hull + k.st.hull * SPRING.hull);
    fill(k, 0.6);
    k.kick(0.7);
    this.audio.surge(5);
    game.rig.punch(4);
    if (hurt) game.hud.call('HULL REPAIRED', 'flow');
  }
  /** What a tooth of the roof comes down on. */
  private land(game: GameManager) {
    for (const d of this.fell) {
      const mine = this.shot.has(d);
      for (const r of this.raiders.list) if (Math.abs(r.s - d.s) < (mine ? 24 : 8) && Math.abs(r.a - d.a) < DROP.r + (mine ? 13 : 3)) this.raiders.spin(r, game, !mine);
      const p = this.gorge.place(d.s, d.a, 1, _p);
      if (mine) this.fx.shock(p.x, p.y, p.z, 26, 0.5, 2.2, 1.3, 0.7);
      if (Math.abs(d.s - this.gorge.s) < 80) game.rig.shake(0.35);
    }
    this.fell.length = 0;
  }
  /** A dust devil spins a ship round, lifts it and throws it forward. The roll in it is as good as one of your own. */
  private whirl(dt: number, game: GameManager) {
    const g = this.gorge,
      k = game.skiff;
    for (const d of this.wastes.devils) {
      const ds = d.s - g.s;
      if (Math.abs(ds) < 170 && Math.random() < dt * 40) {
        const p = g.place(d.s, d.a, 1, _p).setY(g.sandAt(d.s, d.a) + 1),
          t = rand(TAU);
        this.fx.puff(p.x + Math.cos(t) * 14, p.y, p.z + Math.sin(t) * 14, -Math.sin(t) * 34, rand(6, 26), Math.cos(t) * 34, rand(0.6, 1.2), rand(2, 4.5), 0.92, 0.66, 0.36);
      }
      if (d.rest > 0 || g.aside || this.state === 'grid' || Math.abs(ds) > 9 || Math.abs(d.a - g.a) > WHIRL.r || g.b > WHIRL.tall) continue;
      d.rest = 3;
      const dir = Math.sign(g.a - d.a) || 1;
      k.rollT = CFG.rollTime;
      k.rollDir = dir;
      k.safe = Math.max(k.safe, 0.6);
      g.toss = 17;
      fill(k, 0.5);
      k.kick(1);
      this.audio.whoosh(0.9);
      this.audio.surge(5);
      game.rig.punch(6);
      game.hud.call('WHIRLED', 'flow');
      for (let i = 0; i < 30; i++) {
        const t = (i / 30) * TAU;
        this.fx.puff(k.pos.x + Math.cos(t) * 4, k.pos.y + Math.sin(t) * 4, k.pos.z, k.vel.x * 0.6 + Math.cos(t) * 20, Math.sin(t) * 20, k.vel.z * 0.6, rand(0.4, 0.8), rand(0.8, 1.6), 0.95, 0.7, 0.4);
      }
    }
  }
  /** Flying so low that the sand comes up behind the ship pays the boost back. */
  private skim(dt: number, game: GameManager) {
    const g = this.gorge,
      k = game.skiff,
      c = g.lane.at(g.along),
      wet = this.oasis.over(k.pos);
    if ((this.state !== 'race' && this.state !== 'roam' && this.state !== 'free') || g.b > SKIM || k.speed < 40 || g.inside || (!(g.buried && g.s >= SEAM) && (c.run <= c.h || Math.abs(g.a) > c.w))) {
      this.skimT = 0;
      return;
    }
    if (!this.skimT) this.audio.whoosh(0.25);
    this.skimT += dt;
    fill(k, dt * 0.3);
    for (const e of [-1, 1]) {
      const x = Math.cos(k.yaw) * e * 2.6,
        z = -Math.sin(k.yaw) * e * 2.6;
      if (wet) {
        // over the lake it is water: a sheet of it thrown up to each side
        for (let i = 0; i < 3; i++) this.fx.puff(k.pos.x + x * rand(0.6, 1.3), k.pos.y - g.b + 0.3, k.pos.z + z * rand(0.6, 1.3), x * rand(3, 8) + k.vel.x * 0.4, rand(7, 19), z * rand(3, 8) + k.vel.z * 0.4, rand(0.4, 0.8), rand(0.5, 1.2), 0.92, 0.97, 1);
        continue;
      }
      this.fx.puff(k.pos.x + x, k.pos.y - g.b + 0.6, k.pos.z + z, x * 4 + k.vel.x * 0.35, rand(5, 13), z * 4 + k.vel.z * 0.35, rand(0.35, 0.7), rand(0.6, 1.3), 0.95, 0.68, 0.38);
    }
  }
  /** What the ship does to the sand and the water by going low, and what falls on it when it goes through some. */
  private plough(dt: number, game: GameManager) {
    const k = game.skiff,
      wet = this.oasis.on && shore(k.pos.x, k.pos.z) < 0,
      ground = wet ? level(k.pos.x, k.pos.z) : this.height(k.pos.x, k.pos.z);
    this.furrows.update(dt, k, ground, wet);
    // under falling sand it drums on the hull and runs off it
    const under = !k.dead && this.strata.pours(k.pos, this.gorge.s);
    if (under) {
      if (!this.poured) this.audio.burrow(k.pos.x, k.pos.z, 1);
      const c = Math.cos(k.yaw),
        s = Math.sin(k.yaw);
      for (let i = this.poured ? 4 : 22; i > 0; i--) {
        const a = rand(-5, 5),
          b = rand(-3, 3);
        this.fx.puff(k.pos.x + c * a + s * b, k.pos.y + rand(0.6, 2.4), k.pos.z - s * a + c * b, k.vel.x * 0.7 + c * a * 3, rand(-3, 7), k.vel.z * 0.7 - s * a * 3, rand(0.3, 0.7), rand(0.4, 1.2), 0.98, 0.72, 0.4);
      }
    }
    this.poured = under;
    for (const r of this.raiders.list) if (r.root.visible) this.furrows.plough(`raider${r.i}`, r.root.position, 0.8 * smooth(14, 3, r.root.position.y - this.gorge.at(r.s).y), 2.4, false);
  }
  draw(gl: THREE.WebGLRenderer) {
    if (this.on) this.furrows.paint(gl, this.game.skiff.pos);
  }
  /** It gets dark under the desert. */
  private shade(dt: number) {
    const g = this.gorge,
      deep = g.buried ? (g.inside ? 0.8 * smooth(g.den.y + g.den.dome(SKYLIGHT.r), g.den.y + 45, this.fx.eye.y) : 0) : g.aside ? (g.lane === g.ways[1] ? 1 : 0.55 * smooth(100, 190, g.along) * smooth(g.lane.long - 90, g.lane.long - 170, g.along)) : g.s > MOUTH.s0 - 50 ? 0.92 * smooth(MOUTH.s0 - 20, MOUTH.s0 + 120, g.s) : smooth(ROOF.s0 - 40, ROOF.s0 + 90, g.s) * smooth(ROOF.s1 - 30, ROOF.s1 - 200, g.s);
    this.dark += clamp(deep * (1 - 0.42 * this.way.light) - this.dark, -1.1 * dt, 1.1 * dt);
    if (this.state !== 'free') this.fair = Math.max(0, this.fair - dt / 1.8); // it closes in again for the race
    this.world.cavern(this.dark < 0.002 ? 0 : this.dark, this.fair, Math.round(this.squall.shadow * 100) / 100);
  }
  private arrive(game: GameManager) {
    const s = game.skiff;
    this.place = 1 + this.raiders.list.filter(r => r.done && !r.wrecked).length;
    if (this.place > 1) return this.fail(game, 'race');
    this.state = 'done';
    this.raiders.learn(GATE, this.t);
    this.record = game.progress.raced(this.t);
    s.hull = s.st.hull;
    this.raiders.calm();
    game.hud.call('1ST PLACE', 'hot');
    game.earn(1000);
    game.pay(PAY.race, s.pos);
    this.audio.fanfare();
    game.rig.shake(0.4);
    game.mark();
    const p = this.gorge.place(GATE, 0, 23, _p);
    for (let i = 0; i < 90; i++) {
      const a = rand(TAU),
        r = rand(4, 22),
        c = Math.cos(a) * r;
      this.fx.spark(p.x + c, p.y + Math.sin(a) * r, p.z, s.vel.x * 0.7 + rand(-14, 14), rand(-6, 20), s.vel.z * 0.7 + rand(-14, 14), rand(0.8, 1.8), rand(0.12, 0.3), 3.4, 2.1, 0.6, 5, 0.6);
    }
    if (!this.raiders.finish()) return;
    this.rest = this.calmed = this.lookT = 0;
    this.gorge.halt();
  }
  /** Lost: the ship is gone, or somebody was at the gate before it. */
  private fail(game: GameManager, why: 'hull' | 'race' | 'storm') {
    this.state = 'lost';
    this.lost = why;
    this.raiders.learn(this.gorge.s, this.t, why !== 'race');
    this.raiders.calm();
    this.audio.gong(game.skiff.pos.x, game.skiff.pos.z, 0.6, 0);
    game.lose(why);
  }
  storm() {
    return this.squall.loud * (1 - 0.5 * this.dark);
  }
  /** How loud the wind is where the ship is, or the falls of the oasis, 0 to 1. */
  wind() {
    return Math.max(0.15 * Math.min(1, 0.7 * smooth(20, 95, this.game.skiff.speed) + 0.55 * GUST.value + 0.35 * this.squall.near + 0.5 * this.gust.near), 0.2 * this.oasis.roar(this.game.skiff.pos));
  }
}
const _p = new THREE.Vector3();
