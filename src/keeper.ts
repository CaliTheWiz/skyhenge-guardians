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
  _q = new THREE.Quaternion(),
  UP = new THREE.Vector3(0, 1, 0);
const STEP = 1.5,
  TRAIL = Math.ceil((SEGS * GAP + 14) / STEP) + 3;
/** A tongue of fire: blunt where it flies toward (+y), with a tail that curls. */
const lick = () => {
  const g = new THREE.LatheGeometry([[0, 1], [0.6, 0.7], [0.78, 0.15], [0.42, -0.65], [0, -1.8]].map(([x, y]) => new THREE.Vector2(x, y)), 6).toNonIndexed(),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setX(i, p.getX(i) + p.getY(i) ** 2 * 0.28);
  g.computeVertexNormals();
  return g;
};
/** Its way out: along the canyon to a shaft in the clouds, and straight up. */
const AWAKE = 1.7; // how long it takes to shake the last collar off before it goes
const EXIT: readonly (readonly [number, number, number])[] = [
  [92, -82, -100],
  [92, -20, -100],
  [92, 150, -100],
];

type Mode = 'under' | 'rise' | 'rear' | 'lunge' | 'cross' | 'dive' | 'exit' | 'roam';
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
/** Turns one unit vector toward another by no more than `max` radians. */
const turnTo = (v: THREE.Vector3, want: THREE.Vector3, max: number) => {
  const ang = v.angleTo(want);
  if (ang < 1e-3) return;
  _b.crossVectors(v, want);
  if (_b.lengthSq() < 1e-6) _b.set(1, 0, 0).cross(v); // dead astern: any way round will do
  if (_b.lengthSq() < 1e-6) _b.copy(UP);
  v.applyAxisAngle(_b.normalize(), Math.min(ang, max)).normalize();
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
  private readonly bearing: Bearing = { mode: 'under', gape: 0, heat: 0, pull: 0, storm: false, stunned: false, winded: false, free: false, rage: 0, hurt: 0 };
  /** Lava deep and open enough to come up through, and the lake each stretch belongs to. */
  private readonly pools: { p: THREE.Vector3; lake: number }[] = [];
  /** Pillars and rock stacks under the clouds, to fly round. */
  private readonly rocks: Collider[];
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
    for (let i = 0; i < TRAIL; i++)
      _a.copy(this.pos)
        .addScaledVector(this.dir, -i * STEP)
        .toArray(this.trail, i * 3);
  }
  private to(mode: Mode) {
    this.mode = mode;
    this.modeT = 0;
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
    this.stood = this.mode === 'rear';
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
        r = (i < 0 ? 5.6 : 3 * girth(i)) + 1.6;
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
    this.pose(dt);
    this.jet.update(dt, this.mouth, this.face);
    this.drops.update(dt);
    this.burn(dt, game.rig.eye);
    this.rain(dt, skiff, game, live);
    if (this.phase === 'free') this.help(dt, game, live);
  }

  /** True if the head can pass `far` metres along a heading without meeting rock, a pillar, the clouds or the lava. */
  private clear(d: THREE.Vector3, far: number) {
    const p = this.pos,
      w = this.world;
    for (let s = 9; s <= far; s += 9) {
      const x = p.x + d.x * s,
        y = p.y + d.y * s,
        z = p.z + d.z * s;
      if (y > w.lid - 4 || y < CFG.lavaY + 5 || w.solid(x, y - 4.5, z) || w.solid(x, y + 4.5, z)) return false;
      for (const c of this.rocks) if (y < c.top + 5 && y > c.low - 5 && (x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + 6.5) ** 2) return false;
    }
    return true;
  }
  /** Bends a heading round whatever is in the way. */
  private dodge(want: THREE.Vector3, far: number) {
    if (this.clear(want, far)) return;
    for (const [yaw, up] of DODGE) {
      _c.copy(want).applyAxisAngle(UP, yaw);
      _c.y += up;
      if (this.clear(_c.normalize(), far)) {
        want.copy(_c);
        return;
      }
    }
    want.set(want.x * 0.3, 1, want.z * 0.3).normalize();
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
      if ((this.stop >= this.tourN && end < 44) || this.modeT > 24) this.to('dive');
      else if (this.phase === 'fight' && live && this.stun <= 0 && rage > 1) this.strafe(dt, skiff);
    } else if (this.mode === 'dive') {
      const d = Math.hypot(this.spot.x - p.x, this.spot.z - p.z);
      // nose over early enough to go in steeply, and tighter the closer it is, so it never circles the place
      const over = d < 26 + Math.max(0, p.y - CFG.lavaY) * 0.45;
      if (over) g.copy(this.spot).setY(CFG.lavaY - 30);
      else g.copy(this.spot).setY(Math.max(CFG.lavaY + 26, Math.min(p.y, CFG.lavaY + 40)));
      pace = 42;
      turn = over ? 4.5 : 2.6;
      weave = !over;
      if (p.y < CFG.lavaY - 14 || this.modeT > 7) {
        this.surface(skiff);
        this.to('under');
        if (live) game.warnLeap();
      }
    } else if (this.mode === 'exit') {
      // first it draws itself up and opens out where it is; then it climbs away, gathering speed, in one long curve. The
      // body follows the head's exact path, so any quick turn at low speed would fold it
      const go = this.t - AWAKE,
        [x, y, z] = EXIT[this.leg];
      g.set(x, y, z);
      pace = lerp(24, 74, smooth(0, 2, go));
      turn = lerp(0.9, 3.4, smooth(0.2, 2.2, go));
      weave = go > 0 && this.leg === 0 && this.t < 7 + AWAKE && p.distanceTo(g) > 40;
      if (go < 0) {
        if (this.stood) {
          settle = true;
          g.copy(this.perch);
          g.y += 8 * smooth(0, AWAKE, this.t);
        } else {
          pace = 15;
          turn = 0.9;
          g.copy(p).addScaledVector(this.dir, 20);
          g.y += 10;
        }
      }
      if (go > 0 && p.distanceTo(g) < 24 && ++this.leg >= EXIT.length) {
        this.phase = 'free';
        this.strikeT = 2.85;
        this.to('roam');
      }
      if (this.phase === 'leaving' && this.t > 9 + AWAKE) this.leg = Math.max(this.leg, 2); // never leave the player waiting below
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
      // freed, it gets ready to go straight on up, the way its neck already points
      if (this.mode === 'exit') turnTo(this.dir, UP, 2 * dt);
      else turnTo(this.dir, _a.copy(this.face).setY(this.face.y * 0.4).normalize(), 2 * dt);
    } else {
      _a.copy(g).sub(p).normalize();
      if (weave) this.dodge(_a, this.mode === 'exit' ? 48 : 30);
      turnTo(this.dir, _a, turn * dt);
      p.addScaledVector(this.dir, this.speed * dt);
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
    turnTo(this.face, _a, rate * dt);
    this.reared = damp(this.reared, rear ? 1 : 0, 2.5, dt);
    const w = this.want,
      off = !rear && this.mode !== 'cross' && this.mode !== 'lunge';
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
    sway(0, this.head.position.copy(this.pos));
    this.head.position.y += quake;
    // it leans into a turn, the more the harder it turns
    this.bank = damp(this.bank, this.mode === 'rear' ? 0 : clamp(_a.crossVectors(this.wasDir, this.dir).y / Math.max(dt, 1e-3), -1, 1) * -0.7, 2.5, dt);
    this.wasDir.copy(this.dir);
    this.body.face(F, this.bank, dt);
    this.head.scale.setScalar(HEAD);
    this.mouth.set(0, -1.1, 8.6).multiplyScalar(HEAD).applyQuaternion(this.head.quaternion).add(this.head.position);
    const fire = this.heat;
    this.throat.visible = fire > 0.04;
    this.throat.scale.set(1.5 * Math.min(1, fire * 2), 0.85 * Math.min(1.4, fire * 1.5), 3);
    if (free) this.throat.tint.setRGB(0.6 * fire, 2.6 * fire, 2.7 * fire);
    else this.throat.tint.setRGB(3.6 * fire, 1.5 * fire, 0.4 * fire);
    this.heart.hit = damp(this.heart.hit, 0, 9, dt);
    _up.copy(this.body.crown);
    for (let i = 0; i < SEGS; i++) {
      const s = this.segs[i],
        d = 7.6 + i * GAP;
      sway(i + 1, this.along(d, s.position));
      sway(i + 0.55, this.along(d - 2, _b));
      // a slow ripple runs down it, so it swims rather than slides
      const w = Math.sin(T * 2.6 - i * 0.42) * 0.55 * smooth(0, 6, i);
      s.position.y += w;
      _b.y += Math.sin(T * 2.6 - (i - 0.5) * 0.42) * 0.55 * smooth(0, 6, i);
      this.body.frame(i, _b, _up);
    }
    for (let i = 0; i < 4; i++) {
      const c = this.plates[i];
      c.hit = damp(c.hit, 0, 9, dt);
      c.pos.copy(this.segs[HELD[i]].position);
      c.alive = this.phase === 'fight' && c.hp > 0 && c.pos.y > CFG.lavaY + 1;
    }
    const k = this.bearing;
    k.mode = this.mode;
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
