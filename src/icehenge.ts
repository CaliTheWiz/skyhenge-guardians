/* SKYHENGE GUARDIANS / icehenge.ts
   Icehenge, from end to end: the way over the frozen sea, through three gates that the void's crystals hold shut, to the ring of stones where the octopus breaks out, and from
   there on the fight for it and the reef that the ice was hiding (octofight.ts).
   It hunts from the first ice on, and is hardly ever seen (stalker.ts). Two of the crystals are under the ice, in the dark, where nobody can stay for long (icedeep.ts). */
import * as THREE from 'three';
import { Breakout, HOLE, WHEN } from './breakout';
import { Entrance } from './entrance';
import { CFG, TAU, clamp, rand, smooth } from './config';
import { Crowned } from './crowned';
import { Furrows } from './furrows';
import { GATES, Icefield, RING, START, along, spot } from './icefield';
import { Icefall } from './icefall';
import { IceCoral } from './icecoral';
import { DEEP, DIVES, IceDeep, SUNK } from './icedeep';
import { IceReef } from './icereef';
import { IceWave } from './icewave';
import { IceStones } from './icestones';
import { SEA, aired } from './icelook';
import { HOLLOW } from './icework';
import { Kraken } from './kraken';
import { LAGOON, sand } from './lagoon';
import { NAUTILUS, Nautili } from './nautili';
import { OctoFight } from './octofight';
import { Stalker } from './stalker';
import { Shatter } from './shatter';
import { Tentacles } from './tentacles';
import type { Tentacle } from './tentacles';
import { FOOT } from './altar';
import { gemMaterial } from './titan';
import { PAY } from './upgrades';
import type { Block } from './icework';
import type { Exit } from './homeward';
import type { Account, Blow, Entry, Land } from './lands';
import type { GameManager } from './main';
import type { Making } from './making';
import type { SandMark, Target } from './types';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const HP = 12,
  SIZE = 3,
  /** How many keep each crystal. */
  KEEP = [[2], [2, 2], [1, 1, 2]],
  /** Bombs along the way. */
  CHARGES = [[1365, 12, 30], [2560, -34, 32], [4095, 10, 30]] as const,
  /** Where whoever loses the hull goes on from: the last of these that was passed. Just past each gate, and about halfway between. */
  STOPS = [0, 710, 1604, 2150, 2924, 3520, 4249, 4760] as const,
  /** Where one comes in once it is free. */
  HOME = LAGOON.mid - 560,
  BED = { soil: 0xdfe8f2, ground: () => SEA };
/** One of the crystals that hold the gates: in a pane, or, with no place in one, down under the ice. */
interface Gem {
  readonly gate: number;
  readonly nth: number | null;
  readonly mark: SandMark;
}

export class Icehenge implements Land {
  readonly id = 'icehenge';
  readonly far = true;
  readonly clock = null;
  readonly field = new Icefield();
  kraken!: Kraken;
  finale!: Breakout;
  entrance!: Entrance;
  nautili!: Nautili;
  stalker!: Stalker;
  limbs!: Tentacles;
  rubble!: Shatter;
  reef!: IceReef;
  loose!: Icefall;
  coral!: IceCoral;
  wave!: IceWave;
  deep!: IceDeep;
  octo!: OctoFight;
  private readonly stones = new IceStones();
  /** What a low ship does to the snow, to the water, and to what glows in the sea under the ice. */
  private readonly furrows = new Furrows(['.40, .48, .62', '.86, .93, 1.02']);
  readonly gems: Gem[] = [];
  private crowned!: Crowned;
  private shut: { near: number; far: number } | null = null;
  private away: THREE.Object3D[] = [];
  private kept: Pick<GameManager['world'], 'colliders' | 'trees' | 'rings' | 'hoops'> | null = null;
  /** Seconds since the hull went, or below 0. */
  private outT = -1;
  /** Seconds since the octopus came out. */
  private outside = 0;
  /** How much gold has been found in a row. */
  private gold = 0;
  /** For how long ice has been throwing the ship about. */
  private thrown = 0;
  private stuck = 0;
  /** The furthest it has been. */
  private most = 0;
  /** What is not seen before the end of the way, and then all at once. The graphics chip gets it far from there, one piece in each picture, or the game would stop for a moment just then. */
  private unseen: THREE.Object3D[] = [];
  private tried: [THREE.Object3D, boolean, boolean][] = [];
  private readonly first: Exit;
  private readonly ways: readonly Exit[];

  private constructor(private readonly game: GameManager) {
    game.world.scene.add(this.field.root);
    const a = spot(120, -92, FOOT);
    this.first = { x: a.x, y: a.y, z: a.z, yaw: -0.5, bed: BED };
    // on the sand of two islands, one of them ahead of where the wave lets go
    const dry = { soil: 0xf0dfae, ground: sand };
    this.ways = [[-210, 8500, 0.1], [60, 9170, 0]].map(([x, along, yaw]) => ({ x, y: sand(x, START - along) + FOOT, z: START - along, yaw, bed: dry, hid: () => this.field.below && Math.hypot(game.skiff.pos.x - x, game.skiff.pos.z - START + along) > 240 }));
  }
  static *make(game: GameManager): Making<Icehenge> {
    const land = new Icehenge(game);
    yield* land.raise();
    return land;
  }
  private *raise(): Making<void> {
    const { game, field } = this,
      { fx, audio } = game;
    yield* field.raise(game.renderer);
    const { air } = field;
    this.reef = new IceReef(air);
    yield* this.reef.raise();
    field.root.add(this.reef.root, this.furrows.wave);
    yield* this.stones.raise(field);
    this.wave = new IceWave(air);
    yield* this.wave.raise();
    field.root.add(this.wave.root);
    field.ice.more.push(this.wave);
    this.loose = new Icefall(field, fx, audio, this.wave);
    yield* this.loose.raise();
    this.coral = new IceCoral(field, fx, audio, (x, z) => this.reef.ground(x, z), DIVES);
    yield* this.coral.raise();
    field.root.add(this.coral.root);
    field.brittle = this.coral;
    this.deep = new IceDeep(field, this.reef, fx, audio);
    yield* this.deep.raise();
    field.root.add(this.deep.root);
    field.water = this.deep;
    field.onChip = (x, y, z) => this.octo.chip(x, y, z) || this.limbs.chip(x, y, z) || this.deep.chip(x, y, z) || this.coral.chip(x, y, z) || this.loose.chip(x, y, z);
    const known = field.root.children.length;
    this.kraken = new Kraken(air);
    yield* this.kraken.raise();
    field.root.add(this.kraken.root);
    field.ice.more.push(this.kraken);
    this.limbs = new Tentacles(field, this.kraken);
    field.ice.more.push(this.limbs);
    this.rubble = new Shatter(field);
    yield* this.rubble.raise();
    this.finale = new Breakout(field, this.kraken);
    yield* this.finale.raise();
    this.entrance = new Entrance(field, this.kraken, this.limbs, this.finale);
    // the crystals, each in its place in a pane
    field.gates.forEach((g, gate) =>
      GATES[gate].holds.forEach(([x, y], nth) => {
        const pos = V(g.at.x + x, g.at.y + y, g.at.z + 9);
        this.gems.push({ gate, nth, mark: { kind: 'sand', role: 'boss', pos, vel: V(), r2: 13 ** 2, alive: false, sh: 0, hp: 0, hit: 0, far: 420 } });
      }),
    );
    for (const g of SUNK) this.gems.push({ gate: g.gate, nth: null, mark: { kind: 'sand', role: 'boss', pos: spot(g.s, g.a, g.y), vel: V(), r2: 10 ** 2, alive: false, sh: 0, hp: 0, hit: 0, far: 130 } });
    this.deep.found = c => !this.gems.some(g => g.nth === null && g.mark.hp > 0 && Math.abs(along(g.mark.pos.z) - c.s) < 200);
    this.octo = new OctoFight(game, {
      field,
      kraken: this.kraken,
      limbs: this.limbs,
      rubble: this.rubble,
      reef: this.reef,
      wave: this.wave,
      finale: this.finale,
      ways: this.ways,
      hit: (way, much, push) => this.hit(way, much, push),
      spray: (p, n, wide, up) => this.spray(p, n, wide, up),
      frozen: on => {
        for (const o of [this.loose.mesh, this.coral.root, this.nautili.root]) o.visible = on;
      },
    });
    yield* this.octo.raise();
    this.unseen = field.root.children.slice(known).filter(o => o !== this.octo.lagoon.root && !o.visible).flatMap(o => (o === this.kraken.root ? o.children : o));
    this.crowned = new Crowned(field.root, this.gems.length, 3, aired(air), '-iced', gemMaterial());
    yield;
    this.nautili = new Nautili(
      air,
      this.gems.filter(g => g.nth !== null).map(({ gate, nth, mark }) => ({ at: mark.pos, n: KEEP[gate][nth!], whole: () => mark.hp > 0 })),
      {
        spot,
        along,
        until: s => field.gates.find(g => g.broke < 0 && g.s > s)?.s ?? RING.s - 420,
        clear: (p, r) => {
          p.y = Math.max(p.y, SEA + r);
          field.ice.about(p, r, b => {
            const d = b.far(p);
            if (d < r) p.addScaledVector(b.out(p, _n), r - d);
          });
        },
      },
    );
    field.root.add(this.nautili.root);
    yield;
    air.reflect(game.renderer, true);
    /* ---- what is heard and seen of all that ---- */
    this.stalker = new Stalker(field, this.limbs, audio);
    const l = this.limbs;
    l.onThrough = t => this.pierced(t);
    l.onSlam = (p, n) => {
      if (n % 2 === 0) audio.iceBlow(p.x, p.z, 0.9);
      this.spray(p, 12, 13, 34);
      game.rig.shake(0.3 * smooth(160, 40, p.distanceTo(game.skiff.pos)));
      if (n === 1) game.wave(p, 0.8);
    };
    l.onBack = t => {
      if (!field.below) audio.iceCreak(t.at.x, t.at.z, 0.8);
    };
    l.onSwept = (p, r, v) => this.coral.swept(p, r, v);
    l.onBreak = (b, p, v) => this.rubble.break(b, p, v);
    l.onBite = (p, n, v) => {
      this.rubble.bite(p, n, v);
      audio.iceBlow(p.x, p.z, 0.45);
      for (let i = 0; i < 6; i++) fx.puff(p.x, p.y, p.z, n.x * 9 + rand(-7, 7), n.y * 9 + rand(-4, 8), n.z * 9 + rand(-7, 7), rand(0.6, 1.2), rand(2, 4.5), 0.72, 0.82, 0.92);
    };
    this.rubble.onBreak = (b, p) => this.smashed(b, p);
    this.rubble.onLand = (p, r) => {
      if (Math.random() < 0.3) audio.iceBlow(p.x, p.z, 0.25 + r * 0.04);
      if (!field.below) this.spray(p, 4, r * 1.2, 16);
    };
    l.onHurt = p => {
      audio.inkTorn(p.x, p.z);
      for (let i = 0; i < 5; i++) fx.puff(p.x, p.y, p.z, rand(-12, 12), rand(-6, 12), rand(-12, 12), rand(0.5, 0.9), rand(1, 2.2), 0.07, 0.03, 0.12);
      for (let i = 0; i < 4; i++) fx.spark(p.x, p.y, p.z, rand(-22, 22), rand(-12, 24), rand(-22, 22), rand(0.3, 0.6), rand(0.1, 0.2), 2.4, 0.4, 1.5);
    };
    field.onTell = (p, secs) => audio.iceSplit(p.x, p.z, secs);
    field.onBlow = (p, size) => {
      audio.iceBlow(p.x, p.z, 0.7 + size * 0.3);
      this.spray(p, 22, 16 * size, 62);
      game.wave(p, 0.5);
      const d = p.distanceTo(game.skiff.pos);
      if (d < 130) game.rig.shake(0.35 * (1 - d / 130));
    };
    field.onLoose = p => audio.iceCreak(p.x, p.z, 0.55);
    field.onGroan = p => audio.iceCreak(p.x, p.z, 1.3);
    field.onLand = (p, size) => {
      audio.iceBlow(p.x, p.z, 0.6 * size);
      this.spray(p, 18, 9 * size, 34);
    };
    field.onCrash = (p, size) => {
      audio.iceBlow(p.x, p.z, 1);
      for (let i = -2; i <= 2; i++) this.spray(_a.copy(p).add(_b.set(i * 20 * size, 0, 0)), 9, 9, 30);
      game.rig.shake(0.35 * smooth(220, 60, p.distanceTo(game.skiff.pos)));
    };
    field.onClap = p => {
      if (p.distanceTo(game.skiff.pos) > 420) return;
      audio.iceBlow(p.x, p.z, 0.5);
      this.spray(p, 10, 7, 24);
    };
    field.onStruck = n => this.hit(n, 11 * this.octo.mercy, 0);
    field.onThrough = down => this.through(down);
    const u = this.deep;
    u.onDark = on => {
      if (!field.thawed) for (const o of [this.wave.root, this.loose.mesh]) o.visible = !on;
    };
    u.onHit = (p, k) => {
      audio.iceWeb(p.x, p.z, k);
      this.spray(p, 4, 9, 14);
    };
    u.onOpen = p => {
      audio.iceBlow(p.x, p.z, 1.1);
      audio.geyser(0.9);
      this.spray(p, 30, DEEP.hole - 2, 52);
      game.wave(p, 0.6);
      game.rig.shake(0.25 * smooth(200, 40, p.distanceTo(game.skiff.pos)));
      game.addFlow(0.5);
    };
    u.onGold = p => {
      audio.goldFound(this.gold++);
      fx.flash(p.x, p.y, p.z, 9, 0.25, 2.6, 1.7, 0.6);
      for (let i = 0; i < 16; i++) fx.spark(p.x, p.y, p.z, rand(-16, 16), rand(-12, 18), rand(-16, 16), rand(0.4, 0.9), rand(0.1, 0.2), 2.6, 1.7, 0.6);
      game.pay(DEEP.pay, p);
      game.earn(150);
    };
    const n = this.nautili;
    n.onSwell = p => audio.inkSwell(p.x, p.z, NAUTILUS.swell);
    n.onThrow = p => audio.inkOut(p.x, p.z);
    n.onBurst = p => {
      audio.inkBloom(p.x, p.z);
      for (let i = 0; i < 14; i++) fx.spark(p.x, p.y, p.z, rand(-30, 30), rand(-20, 30), rand(-30, 30), rand(0.3, 0.7), rand(0.1, 0.2), 2.2, 0.3, 1.3);
    };
    n.onTorn = p => {
      audio.inkTorn(p.x, p.z);
      game.addFlow(0.4);
    };
    n.onHurt = (way, much) => this.hit(way, much, 24);
    n.onFelled = m => this.felled(m);
    n.onGone = m => this.scatter(m.pos);
    const e = this.finale;
    e.onKnock = n => {
      const { x, z } = field.ring;
      audio.iceKnock(x, z, 1 + 0.5 * n);
      audio.iceBlow(x, z, 0.7 + 0.3 * n);
      audio.quake(0.22 + 0.16 * n);
      game.rig.shake(0.16 + 0.14 * n);
      // powder jumps off the ice all over it, and out of the cracks it goes up like steam
      for (let i = 0; i < 44 + 18 * n; i++) {
        const a = rand(TAU),
          jet = i % 3 === 0,
          r = Math.sqrt(Math.random()) * HOLE * (jet ? 0.5 + 0.2 * n : 1),
          up = jet ? rand(50, 84 + 26 * n) : rand(12, 34);
        fx.puff(x + Math.cos(a) * r, SEA + 2, z + Math.sin(a) * r, Math.cos(a) * 11, up, Math.sin(a) * 11, rand(1, 2), jet ? rand(10, 20) : rand(8, 15), 0.66, 0.79, 0.9);
        if (jet) fx.spark(x + Math.cos(a) * r, SEA + 2, z + Math.sin(a) * r, Math.cos(a) * 20, up * 1.1, Math.sin(a) * 20, rand(1, 2), rand(0.3, 0.7), 1, 1.8, 2.2, 46, 0.3);
      }
    };
    e.onCrack = () => {
      audio.iceSplit(field.ring.x, field.ring.z, 1.3);
      audio.quake(0.6);
      audio.geyser(1.5);
    };
    const c = this.entrance;
    c.onOpen = () => {
      const { at, high } = this.kraken;
      audio.armsWide(at.x, at.z, 0.5);
      audio.armsUp(at.x, at.z, 0.6);
      // the sea that came up with it goes on, outward
      for (let i = 0; i < 90; i++) {
        const a = rand(TAU),
          r = rand(20, 90),
          y = SEA + high + rand(-20, 70);
        fx.spark(at.x + Math.cos(a) * r, y, at.z + Math.sin(a) * r, Math.cos(a) * rand(20, 70), rand(-6, 34), Math.sin(a) * rand(20, 70), rand(1, 2), rand(0.25, 0.6), 0.9, 1.7, 2, 44, 0.3);
        if (i % 3 === 0) fx.puff(at.x + Math.cos(a) * r, y, at.z + Math.sin(a) * r, Math.cos(a) * 30, rand(-6, 14), Math.sin(a) * 30, rand(0.8, 1.6), rand(5, 11), 0.66, 0.8, 0.9);
      }
    };
    c.onLand = p => {
      audio.iceBlow(p.x, p.z, 1.4);
      audio.quake(0.8);
      game.wave(p, 1.5);
      game.rig.shake(0.35 + 0.5 * smooth(420, 120, p.distanceTo(game.skiff.pos)));
      fx.shock(p.x, SEA + 3, p.z, 260, 1.1, 0.9, 1.7, 2);
      this.spray(p, 60, 70, 74);
      this.trample(p, 74);
    };
    c.onSlam = (p, n) => {
      audio.iceBlow(p.x, p.z, 0.75 + 0.06 * n);
      audio.armCrack(p.x, p.z);
      this.spray(p, 12, 13, 46);
      this.trample(p, 20);
      game.rig.shake(0.16 + 0.2 * smooth(260, 60, p.distanceTo(game.skiff.pos)));
      if (n === 7) game.wave(p, 0.9);
    };
    c.onShake = k => {
      const { root } = this.kraken;
      for (let i = 0; i < 5; i++) {
        _a.set(rand(-60, 60), rand(40, 180), rand(-60, 60)).applyMatrix4(root.matrixWorld);
        _b.subVectors(_a, root.position).setY(0).normalize().multiplyScalar(rand(30, 80) * k);
        fx.spark(_a.x, _a.y, _a.z, _b.x, rand(4, 30), _b.z, rand(0.7, 1.4), rand(0.2, 0.45), 0.9, 1.7, 2, 46, 0.3);
      }
      if (Math.random() < 0.25) audio.suckers();
    };
    e.onBurst = () => this.burst();
    e.onRoar = () => {
      const { at, high } = this.kraken;
      audio.krakenRoar();
      audio.leviathan(0.8, 0);
      game.wave(at, 1.4);
      fx.shock(at.x, SEA + high + 62, at.z, 340, 1.5, 2.2, 0.4, 1.6, false);
      game.rig.shake(0.45);
    };
  }

  /* ---------- what it is to the game ---------- */
  get marks(): readonly Target[] {
    return [...this.gems.map(g => g.mark), ...this.deep.cracks.map(c => c.mark), ...this.nautili.marks, ...this.octo.marks];
  }
  get cold() {
    return this.deep.cold;
  }
  get fallen() {
    return this.field.ring;
  }
  get bar() {
    return this.octo.bar;
  }
  get left() {
    return this.gems.filter(g => g.mark.hp > 0).length;
  }
  get shards(): readonly [number, number] | undefined {
    return this.left && !this.finale.out && !this.field.thawed ? [this.left, this.gems.length] : undefined;
  }
  /** It never lets go of anybody, and presses harder while the octopus is near. From when that is out another tune has it, and the longer the fight the more of that plays. */
  get tune(): Land['tune'] {
    return this.octo.tune ?? (this.finale.out ? ['kraken', 0.74 + 0.26 * smooth(0, 70, this.outside)] : ['icehenge', Math.max(0.52 + 0.4 * this.stalker.dread, 0.9 * this.deep.cold)]);
  }
  enter(how: Entry) {
    const { game, field } = this,
      { camera, world: w } = game;
    game.bay.pickups.clear(() => true);
    game.eclipse = game.eclipseTo = 0;
    game.boss(null);
    this.shut = { near: camera.near, far: camera.far };
    camera.far = 5000;
    camera.updateProjectionMatrix();
    this.away = w.outside.filter(o => o.visible);
    for (const o of this.away) o.visible = false;
    this.kept = { colliders: w.colliders, trees: w.trees, rings: w.rings, hoops: w.hoops };
    w.colliders = [];
    w.trees = [];
    w.rings = [];
    w.hoops = [];
    w.realm = field;
    field.on = field.root.visible = true;
    for (const g of this.gems) Object.assign(g.mark, { hp: HP, hit: 0, alive: g.nth !== null });
    this.deep.whole();
    this.finale.reset();
    this.octo.reset();
    this.kraken.up = 0;
    const free = !how.again && !how.late && (!!how.free || game.progress.done(this.id));
    this.most = how.late ? RING.s : 0;
    if (how.late) this.finale.skip();
    this.set(free ? HOME : how.late ? RING.s - 420 : 0);
    if (how.late) this.entrance.skip();
    if (free) {
      this.octo.home();
      this.light();
      game.haze = 1;
      return -0.06;
    }
    game.bay.pickups.strew(CHARGES.map(([s, a, y]) => spot(s, a, y)));
    game.haze = 1;
    return -0.06;
  }
  /** Everything as it is for somebody who sets out from `s`. */
  private set(s: number) {
    this.hush();
    const { game, field, kraken } = this,
      { skiff } = game,
      p = spot(s, 0, 30);
    this.rubble.reset();
    field.reset(s);
    for (const g of this.gems) if (g.mark.hp <= 0 && g.nth !== null) field.gates[g.gate].holds[g.nth].z = 0;
    this.deep.surface();
    game.audio.under(false);
    this.light();
    this.nautili.begin(s);
    this.reef.reset();
    this.loose.reset();
    this.coral.reset();
    this.furrows.clear();
    skiff.reset(p.x, p.z, 0);
    skiff.pos.y = skiff.mark.y = p.y;
    if (!this.finale.out) {
      this.finale.reset();
      kraken.float(spot(s - 400, -60, 0), 0);
      this.stalker.reset(s);
    }
    if (this.octo.stage === 'free') skiff.pos.y = skiff.mark.y = Math.max(p.y, sand(p.x, p.z) + 20);
    this.octo.again();
    this.outT = -1;
  }
  /** White from everywhere in the blizzard, and next to none under the ice. Once the sun is out there is that, and while the octopus has put it all out there is nothing. */
  private light() {
    const w = this.game.world,
      wet = this.field.below,
      { free, dark } = this.octo;
    if (free || dark) {
      const out = 1 - dark * (1 - free),
        mix = (a: number, b: number) => (a + (b - a) * free) * (0.05 + 0.95 * out);
      w.sun.color.set(0xf4f1ea).lerp(_sun, free);
      w.sun.intensity = mix(wet ? 0.12 : 0.9, wet ? 1.5 : 3.4);
      w.hemi.color.set(wet ? 0x8fc4cc : 0xd6dee6).lerp(_sky, free);
      w.hemi.groundColor.set(wet ? 0x173038 : 0x6f8288).lerp(_sea, free);
      w.hemi.intensity = mix(wet ? 0.75 : 2, 1.5);
      w.rim.intensity = mix(wet ? 0.5 : 1.2, 0.9) + 0.35 * dark;
      w.scene.environment = this.field.air.reflect(this.game.renderer, free > 0.5);
      w.scene.environmentIntensity = mix(wet ? 0.22 : 1.1, wet ? 0.7 : 1);
      return;
    }
    w.setEclipse(0);
    w.sun.color.set(0xf4f1ea);
    w.sun.intensity = wet ? 0.12 : 0.9;
    w.hemi.color.set(wet ? 0x8fc4cc : 0xd6dee6);
    w.hemi.groundColor.set(wet ? 0x173038 : 0x6f8288);
    w.hemi.intensity = wet ? 0.75 : 2;
    w.rim.color.set(0xdcecf6);
    w.rim.intensity = wet ? 0.5 : 1.2;
    // whatever there is from home, the altar first, goes into the same white (see fog_fragment in textures.ts)
    w.haze = 0.0036;
    w.chill = -2;
    w.scene.environment = this.field.air.reflect(this.game.renderer);
    w.scene.environmentIntensity = wet ? 0.22 : 1.1;
  }
  end() {
    const { game, field } = this,
      { camera, world: w } = game;
    field.on = field.root.visible = false;
    this.deep.surface();
    game.audio.under(false);
    this.furrows.clear();
    this.octo.reset();
    w.realm = null;
    if (this.kept) Object.assign(w, this.kept);
    this.kept = null;
    for (const o of this.away) o.visible = true;
    this.away = [];
    Object.assign(camera, this.shut);
    camera.updateProjectionMatrix();
    w.chill = 0;
    w.setEclipse(0);
  }
  update(dt: number, them: number, playing: boolean) {
    this.hush();
    const { game, field, kraken, finale, octo } = this,
      { skiff: s } = game,
      going = playing && !s.dead,
      { below } = field,
      over = going && !below;
    field.update(dt, s, game.camera.position, over);
    this.deep.aspect(game.camera.aspect);
    this.deep.update(dt, s, game.camera.position, going);
    if (this.outT >= 0 && (this.outT += dt) > 1.5) this.back();
    this.gems.forEach((g, i) => {
      const m = g.mark;
      m.hit = Math.max(0, m.hit - dt * 5);
      // (one that is under the ice is aimed at there only, and is seen there only)
      if (g.nth === null) m.alive = m.hp > 0 && below;
      if (m.hp > 0 && !field.thawed && (g.nth !== null) !== below) this.crowned.show(i, dt, m.pos, LEAN, SIZE, m.hp / HP, m.hit);
      else this.crowned.hide(i);
    });
    if (!field.thawed) {
      this.nautili.update(them, s, over);
      this.nautili.root.visible = !below;
      this.stones.update(s.pos.z, below);
      this.stalk(dt, going);
    } else this.stones.update(s.pos.z, false, below ? 620 : 1400); // (in the clear they are seen from either side)
    this.rubble.update(dt, s.pos);
    finale.update(dt);
    this.entrance.update(dt, s);
    if (this.entrance.on && going) octo.watch(dt, this.entrance.look(_a), 1);
    if (finale.over) octo.begin();
    this.outside = finale.out ? this.outside + dt : 0;
    // and its ink goes up over the white sky
    field.air.u.uWind.value.w = smooth(0.4, 9, this.outside);
    octo.update(dt, going);
    if (octo.free || octo.dark) this.light();
    this.wake(dt, s);
    kraken.update(dt, s.pos);
    this.thrown = Math.max(0, this.thrown - dt);
    if (going) {
      this.ride(dt);
      this.most = Math.max(this.most, field.s);
    }
    // whoever has hung about before a gate is told what it takes
    const shut = field.gates.find(g => g.broke < 0);
    this.stuck = going && shut && field.s > shut.s - 130 ? this.stuck + dt : 0;
    this.rehearse();
  }
  private hush() {
    for (const [o, seen, culled] of this.tried) Object.assign(o, { visible: seen, frustumCulled: culled });
    this.tried.length = 0;
  }
  private rehearse() {
    if (!this.unseen.length || this.field.s > RING.s - 600 || this.kraken.up > 0 || this.limbs.busy) return;
    const try1 = (o: THREE.Object3D) => {
      this.tried.push([o, o.visible, o.frustumCulled]);
      Object.assign(o, { visible: true, frustumCulled: false });
    };
    try1(this.field.root);
    try1(this.kraken.root);
    this.unseen.pop()!.traverse(try1);
  }
  /** What the ship does to whatever it goes over. */
  private wake(dt: number, s: GameManager['skiff']) {
    const { furrows } = this;
    furrows.update(dt, s, SEA, false);
    this.coral.update(dt, s);
    if (this.field.below) return void this.reef.update(dt, s.pos, 0, this.kraken.at);
    // both: a furrow where there is snow on it, and cracks where there is none
    const low = s.dead ? 0 : smooth(30, 4, s.pos.y - SEA) * smooth(16, 50, s.speed);
    furrows.plough('light', s.pos, low, 3.4 + 3 * low, true);
    this.reef.update(dt, s.pos, low, this.kraken.at);
    this.loose.update(dt, s);
    // water and snow run off an arm that has just come up
    const { fx } = this.game;
    for (const p of this.limbs.wetBits()) {
      fx.spark(p.x, p.y, p.z, rand(-6, 6), rand(-4, 8), rand(-6, 6), rand(0.7, 1.4), rand(0.14, 0.3), 0.9, 1.6, 1.9, 42, 0.3);
      if (Math.random() < 0.3) fx.puff(p.x, p.y, p.z, rand(-4, 4), rand(-10, 2), rand(-4, 4), rand(0.6, 1.1), rand(1.6, 3.4), 0.72, 0.82, 0.92);
    }
  }
  /** It hunts, until the ring. There it is quiet, and then it is under one. */
  private stalk(dt: number, going: boolean) {
    const { game, field, kraken, finale, stalker } = this,
      { skiff: s } = game;
    if (this.octo.stage !== 'none') return;
    if (finale.t >= 0) {
      // (from here on it is entrance.ts that says what it does)
      return;
    }
    if (field.below) return stalker.below(dt, s, going);
    if (field.s > RING.s - 520) {
      const gone = field.ring.distanceTo(s.pos);
      if (going && (gone < 320 || (gone - 150) / Math.max(s.vel.length(), 30) < WHEN.burst)) {
        kraken.float(field.ring, 0);
        kraken.shown = 0;
        this.limbs.clear();
        finale.begin();
      }
    }
    stalker.update(dt, s, going && field.s < RING.s - 520);
  }
  /** Down through the ice, or up out of it. */
  private through(down: boolean) {
    const { game } = this,
      { skiff: s, audio, fx } = game,
      p = s.pos;
    audio.icePlunge(down);
    audio.under(down);
    this.light();
    this.gold = 0;
    this.spray(_a.copy(p), down ? 18 : 24, 8, down ? 26 : 46);
    if (down) for (let i = 0; i < 46; i++) fx.spark(p.x + rand(-5, 5), SEA - rand(2, 9), p.z + rand(-5, 5), rand(-9, 9), rand(-16, 6), rand(-9, 9) + s.vel.z * 0.4, rand(0.6, 1.6), rand(0.1, 0.34), 0.5, 0.85, 0.95);
    else this.furrows.clear();
    // it is another place from one picture to the next, and the lens comes along at once
    game.rig.snap = true;
    game.dazzle(down ? 0.16 : 0.75, down ? 0.3 : 0.85, down ? 0.34 : 0.9);
  }
  /** The hollow of a frozen wave is a pipe of wind: it fills up what boosting takes. */
  private ride(dt: number) {
    const { game, field } = this,
      { skiff: s, fx } = game;
    for (const b of field.ice.waves) {
      if (b.mid.distanceToSquared(s.pos) > (b.reach + 10) ** 2) continue;
      b.inside(s.pos, _a);
      const d = Math.hypot(_a.x - HOLLOW.x, _a.y - HOLLOW.y);
      if (d > HOLLOW.r || Math.abs(_a.z) > 62) continue;
      s.boost = Math.min(s.st.cell, s.boost + s.st.cell * 0.55 * dt);
      for (let i = 0; i < 2; i++) {
        const a = rand(TAU);
        _b.set(HOLLOW.x + Math.cos(a) * HOLLOW.r * 0.8, HOLLOW.y + Math.sin(a) * HOLLOW.r * 0.8, _a.z + rand(-30, 30));
        b.world(_b);
        fx.spark(_b.x, _b.y, _b.z, s.vel.x * 0.4, s.vel.y * 0.4, s.vel.z * 1.5, rand(0.25, 0.5), rand(0.08, 0.16), 0.7, 1.9, 2.3, 0, 0.2);
      }
      return;
    }
  }

  /* ---------- hits, both ways ---------- */
  /** Something that moves has met the ship. */
  private hit(way: THREE.Vector3, much: number, push: number) {
    const { game } = this,
      s = game.skiff;
    if (s.phased || s.safe > 0 || this.thrown > 0 || game.plated(way) || !s.damage(much, way.x, way.z)) return;
    this.thrown = this.octo.shut ? 0.9 : 0.4;
    s.vel.addScaledVector(way, push);
    game.audio.thud(0.8);
    game.rig.shake(0.4);
  }
  struck(c: Target, dmg: number, by: Blow) {
    if (c.kind !== 'sand') return false;
    const n = by === 'bomb' ? dmg * 14 : dmg;
    if (this.nautili.marks.includes(c)) {
      if (!this.nautili.hurt(c, n)) return false;
      this.felled(c);
      return true;
    }
    const k = this.deep.cracks.find(q => q.mark === c);
    if (k) return this.deep.hurt(k, n);
    if (this.octo.owns(c)) return this.octo.struck(c, n);
    const g = this.gems.find(q => q.mark === c);
    if (!g || g.mark.hp <= 0) return false;
    g.mark.hp -= n;
    g.mark.hit = 1;
    if (g.mark.hp > 0) return false;
    this.shatter(g);
    return true;
  }
  blown(at: THREE.Vector3, R: number) {
    this.octo.blown(at, R);
    this.nautili.blown(at, R);
    this.deep.blown(at, R);
    this.loose.blown(at, R);
    this.limbs.blown(at, R);
    this.coral.blown(at, R);
  }
  /** One of the crystals goes, and with the last of a gate the gate. */
  private shatter(g: Gem) {
    const { game, field } = this,
      { fx, audio } = game,
      { x, y, z } = g.mark.pos,
      gate = field.gates[g.gate];
    g.mark.hp = 0;
    g.mark.alive = false;
    if (g.nth !== null) {
      gate.holds[g.nth].z = 0;
      gate.pane.material.uniforms.uHit.value.set(...GATES[g.gate].holds[g.nth], 0, 1);
    }
    fx.flash(x, y, z, 34, 0.4, 2.6, 0.9, 2.4);
    fx.shock(x, y, z, 42, 0.6, 2.2, 0.7, 2.4, false);
    for (let i = 0; i < 70; i++) {
      const a = rand(TAU),
        e = rand(-1, 1),
        r = Math.sqrt(1 - e * e) * rand(20, 75);
      const gold = i % 3 === 0;
      fx.spark(x, y, z, Math.cos(a) * r, e * 60, Math.sin(a) * r + 14, rand(0.5, 1.2), rand(0.14, 0.34), 2.6, gold ? 1.7 : 0.8, gold ? 0.6 : 2);
    }
    audio.splinter(x, z);
    game.wave(g.mark.pos, 0.8);
    game.hitstop = CFG.hitstop;
    game.addFlow(1);
    game.earn(500);
    game.fuel();
    game.pay(PAY.crystal, g.mark.pos);
    const s = game.skiff;
    if (!s.dead) s.hull = Math.min(s.st.hull, s.hull + s.st.hull * 0.25);
    if (this.gems.some(k => k.gate === g.gate && k.mark.hp > 0)) return;
    field.open(g.gate);
    this.most = Math.max(this.most, gate.s + 34);
    audio.iceGate();
    audio.underIce(1, 0);
    game.rig.shake(0.4);
    for (let i = 0; i < 40; i++) fx.puff(gate.at.x + rand(-34, 34), gate.at.y + rand(12, 70), gate.at.z, rand(-10, 10), rand(-6, 12), rand(-26, 20), rand(1, 2.2), rand(4, 9), 0.62, 0.78, 0.88);
  }
  private felled(c: SandMark) {
    const { game } = this,
      { x, y, z } = c.pos;
    game.fx.blast(x, y, z, c.vel.x * 0.3, c.vel.z * 0.3);
    game.fx.shock(x, y, z, 16, 0.45, 2.6, 0.6, 1.5, false);
    this.scatter(c.pos);
    game.wave(c.pos, 0.5);
    game.hitstop = CFG.hitstop;
    game.addFlow(1);
    game.earn(200);
    game.fuel();
    game.pay(PAY.flanker, c.pos);
  }
  /** What one of them leaves: gold, and ink that runs out of the air. */
  private scatter({ x, y, z }: THREE.Vector3) {
    const { fx, audio } = this.game;
    fx.flash(x, y, z, 13, 0.2, 2.6, 0.9, 1.8);
    for (let i = 0; i < 22; i++) fx.spark(x, y, z, rand(-32, 32), rand(-24, 34), rand(-32, 32), rand(0.4, 0.9), rand(0.1, 0.22), 2.6, i % 2 ? 1.7 : 0.5, i % 2 ? 0.6 : 1.6);
    for (let i = 0; i < 9; i++) fx.puff(x, y, z, rand(-14, 14), rand(-14, 8), rand(-14, 14), rand(0.7, 1.3), rand(2.5, 4.5), 0.07, 0.03, 0.12);
    audio.boom(x, z);
  }
  /** One of its arms comes through the ice: what is not thrown up in pieces goes up as powder and water, out along the way it comes. */
  private pierced({ act, at, n }: Tentacle) {
    const { game } = this,
      { fx, audio, skiff: s } = game,
      d = at.distanceTo(s.pos);
    if (act === 'grope') {
      for (let i = 0; i < 7; i++) fx.puff(at.x + rand(-8, 8), at.y + rand(0, 6), at.z + rand(-8, 8), n.x * 14 + rand(-4, 4), n.y * 9 + rand(-2, 4), rand(-4, 4), rand(1.4, 2.6), rand(4, 8), 0.04, 0.08, 0.1);
      return;
    }
    audio.iceBlow(at.x, at.z, act === 'spike' ? 0.9 : 1.25);
    audio.armSwing(at.x, at.z);
    _c.set(n.y, n.z, n.x).cross(n).normalize();
    _d.crossVectors(n, _c);
    for (let i = 0; i < 42; i++) {
      const a = rand(TAU),
        r = rand(3, 17),
        e = rand(0.25, 1),
        x = Math.cos(a),
        y = Math.sin(a);
      _a.copy(at).addScaledVector(_c, x * r).addScaledVector(_d, y * r).addScaledVector(n, 1);
      _b.copy(n).multiplyScalar(e * 46).addScaledVector(_c, x * rand(8, 26)).addScaledVector(_d, y * rand(8, 26));
      if (i % 2) fx.puff(_a.x, _a.y, _a.z, _b.x, _b.y, _b.z, rand(0.8, 2), rand(4, 11), 0.66, 0.78, 0.88);
      fx.spark(_a.x, _a.y, _a.z, _b.x * 1.5, _b.y * 1.6, _b.z * 1.5, rand(0.9, 1.9), rand(0.16, 0.42), 0.9, 1.7, 2, 44, 0.35);
    }
    game.wave(at, 0.7);
    game.rig.shake(0.4 * smooth(200, 40, d));
  }
  /** One of them goes through a whole rock: that turns to powder and pieces from where it was hit, and whatever stood on it goes too. */
  private smashed(b: Block, p: THREE.Vector3) {
    const { game } = this,
      { fx, audio, skiff: s } = game,
      big = Math.min(1, b.reach / 60);
    this.coral.felled(b, p);
    this.loose.blown(p, b.reach * 0.4);
    audio.iceBlow(p.x, p.z, 0.7 + 0.6 * big);
    audio.icicles(p.x, p.z, 9);
    for (let i = 0; i < 260 && i * 0.2 < 40 * big && !this.field.below; i++) {
      _a.copy(b.mid).add(_b.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(b.reach));
      if (_a.y < SEA || b.far(_a) > 1) continue;
      const k = Math.exp(-_a.distanceTo(p) / 40);
      _b.subVectors(_a, p).normalize().multiplyScalar(6 + 20 * k);
      fx.puff(_a.x, _a.y, _a.z, _b.x + rand(-4, 4), _b.y + rand(-5, 7), _b.z + rand(-4, 4), rand(0.9, 2.1), rand(4, 9), 0.72, 0.82, 0.92);
      fx.spark(_a.x, _a.y, _a.z, _b.x * 2 + rand(-9, 9), _b.y * 2 + rand(-4, 16), _b.z * 2 + rand(-9, 9), rand(0.8, 1.6), rand(0.16, 0.4), 0.9, 1.7, 2, 44, 0.35);
    }
    game.wave(p, 0.6);
    game.rig.shake(0.3 * big * smooth(190, 40, p.distanceTo(s.pos)));
  }
  /** Ice, snow and water thrown up out of the sea. */
  private spray(p: THREE.Vector3, n: number, wide: number, up: number) {
    const { fx } = this.game;
    for (let i = 0; i < n; i++) {
      const a = rand(TAU),
        r = rand(0.2, 1) * wide;
      fx.puff(p.x + Math.cos(a) * r, SEA + 1, p.z + Math.sin(a) * r, Math.cos(a) * r * 1.1, rand(0.25, 1) * up * 0.6, Math.sin(a) * r * 1.1, rand(0.8, 1.7), rand(2.5, 6), 0.66, 0.8, 0.9);
      fx.spark(p.x + Math.cos(a) * r, SEA + 1, p.z + Math.sin(a) * r, Math.cos(a) * r * 1.6, rand(0.4, 1.1) * up, Math.sin(a) * r * 1.6, rand(0.8, 1.6), rand(0.14, 0.32), 0.9, 1.7, 2, 42, 0.4);
    }
  }
  /** What stood in the way of something that heavy. */
  private trample(p: THREE.Vector3, r: number) {
    for (const b of this.field.ice.blocks)
      if (b.on && !b.broken && Math.hypot(b.mid.x - p.x, b.mid.z - p.z) < r + b.reach * 0.5 && b.mid.y - b.reach < SEA + 40) this.rubble.break(b, _c.copy(b.mid), _d.subVectors(b.mid, p).setY(0).normalize().multiplyScalar(40));
  }
  /** It comes up. */
  private burst() {
    const { game, field } = this,
      { fx, audio, skiff: s } = game,
      { x, z } = field.ring;
    audio.burstOut();
    audio.breach(1, audio.panOf(x, z));
    audio.iceGate();
    game.wave(field.ring, 2);
    game.rig.shake(0.9);
    fx.flash(x, SEA + 20, z, 190, 0.5, 1.2, 1.9, 2.2);
    fx.shock(x, SEA + 3, z, 420, 1.7, 0.9, 1.7, 2);
    for (let i = 0; i < 130; i++) {
      const a = rand(TAU),
        r = Math.sqrt(Math.random()) * HOLE,
        up = rand(40, 150) * (1.15 - r / HOLE);
      fx.puff(x + Math.cos(a) * r, SEA + rand(0, 20), z + Math.sin(a) * r, Math.cos(a) * 26, up, Math.sin(a) * 26, rand(1.4, 3.2), rand(9, 22), 0.62, 0.78, 0.88);
      fx.spark(x + Math.cos(a) * r, SEA + 4, z + Math.sin(a) * r, Math.cos(a) * 50, up * 1.3, Math.sin(a) * 50, rand(1.4, 2.8), rand(0.3, 0.8), 1, 1.8, 2.2, 46, 0.3);
    }
    // and whoever is right over it goes with it
    _a.subVectors(s.pos, field.ring);
    const d = Math.hypot(_a.x, _a.z),
      k = smooth(HOLE + 130, HOLE * 0.5, d);
    if (k > 0 && !s.dead) s.vel.addScaledVector(_a.setY(0).normalize(), 90 * k).add(_b.set(0, 30 * k, 0));
  }

  /* ---------- the hull goes ---------- */
  down() {
    if (this.outT >= 0) return;
    if (this.octo.stage === 'thaw' || this.octo.stage === 'ride') return void (this.game.skiff.hull = Math.max(this.game.skiff.hull, this.game.skiff.st.hull * 0.3));
    const { game } = this,
      { skiff: s } = game,
      p = s.pos;
    this.outT = 0;
    s.dead = true;
    s.reveal(false);
    game.fx.shatter(p.x, p.y, p.z, s.vel.x, s.vel.z);
    game.audio.boom();
    game.rig.shake(0.8);
  }
  /** On from the last stop, with what is broken still broken. */
  private back() {
    const { rig, inp, skiff: s } = this.game,
      { game } = this;
    this.set(this.octo.stage === 'free' ? HOME : this.finale.out ? RING.s - 420 : [...STOPS].reverse().find(k => k <= this.most)!);
    s.vel.set(0, 0, -45);
    s.safe = 2.5;
    rig.yaw = inp.yaw = 0;
    rig.pitch = inp.pitch = -0.06;
    rig.snap = true;
    game.dazzle(0.8, 0.9, 1);
    game.audio.whoosh(0.8);
  }

  /** A roll gets the ship out of its grip. */
  roll() {
    return this.octo.roll();
  }
  held() {
    return this.octo.beast.held > 0;
  }
  threat() {
    return this.octo.stage === 'fight' ? this.octo.beast.threat : null;
  }
  /** The whole way again. By key, whoever had got to the octopus goes straight back to that. */
  restart(byKey = false): Entry {
    return byKey && this.finale.out && this.octo.stage !== 'free' ? { late: true } : { again: true };
  }
  sign() {
    if (this.octo.hint) return this.octo.hint;
    if (this.stuck < 9) return '';
    const shut = this.field.gates.findIndex(g => g.broke < 0),
      left = this.gems.filter(g => g.gate === shut && g.mark.hp > 0);
    return left.length && left.every(g => g.nth === null) ? 'Its last crystal is under the ice' : 'Break the crystals in the gate';
  }
  warning() {
    if (this.octo.stage === 'free') return 'Restart takes you back to the ice, before the octopus was free.';
    return 'If you leave, you start over next time.';
  }
  account(): Account {
    return { head: 'Skiff lost', say: '', rows: [] };
  }
  exits(): readonly Exit[] | null {
    return this.octo.stage === 'free' ? this.ways : this.finale.t >= 0 ? null : [this.first];
  }
  lens(at: THREE.Vector3) {
    this.field.lens(at, this.game.skiff.view);
  }
  draw(gl: THREE.WebGLRenderer) {
    this.furrows.paint(gl, this.game.skiff.pos);
    this.kraken.draw(gl);
  }
  storm() {
    return this.octo.roar;
  }
  wind() {
    if (this.field.below) return 0;
    if (this.octo.free) return 0.14;
    return clamp(0.42 + 0.2 * this.field.gust + 0.4 * smooth(14, 2, this.field.near) + 0.25 * this.stalker.dread, 0, 1);
  }
}
const _sun = new THREE.Color(0xffe2b8),
  _sky = new THREE.Color(0xa8d8f0),
  _sea = new THREE.Color(0x3f8f8c),
  _a = V(),
  _b = V(),
  _c = V(),
  _d = V(),
  _n = V(),
  /** They lean out of the pane, toward whoever comes. */
  LEAN = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(0, 0.5, 1).normalize());
