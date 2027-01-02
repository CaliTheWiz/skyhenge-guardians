/* SKYHENGE GUARDIANS / octofight.ts
   The octopus of Icehenge, from when it has broken out to when it is free, in the order that it goes:
     fight  the octopus itself, over the ice, under it, and over it again (beast.ts). Each arm that is freed lets the sun in over one patch of the sea, which is a way down and up (sunpools.ts)
     thaw   its last crystal is gone: it gets its colours back, the sky comes open, the ice goes under, and the wave that froze over the way in lets go
     ride   the wave takes the ship out to the reef (breaker.ts)
     free   the reef as it was (lagoon.ts), with the octopus living in it
   What each of them does is in those files. Here is what comes after what, and what is seen, heard and won. */
import * as THREE from 'three';
import { HOLE } from './breakout';
import { BEAST, Beast } from './beast';
import { Breaker, RIDE, bend } from './breaker';
import { BOSS, CFG, TAU, clamp, damp, lerp, rand, smooth, wrapAngle } from './config';
import { Crowned } from './crowned';
import { IceSpikes } from './icespikes';
import { IceRings, rim } from './icerings';
import { Inkwork } from './inkwork';
import { START, along } from './icefield';
import { SEA, aired } from './icelook';
import { BULK } from './kraken';
import { LAGOON, Lagoon, ROUND, reefy, sand } from './lagoon';
import { turnBy } from './loop';
import { Splashes } from './splash';
import { SunPools } from './sunpools';
import { gemMaterial } from './titan';
import { PAY } from './upgrades';
import type { Blow, Part } from './beast';
import type { Breakout } from './breakout';
import type { Exit } from './homeward';
import type { Icefield } from './icefield';
import type { IceReef } from './icereef';
import type { IceWave } from './icewave';
import type { Block } from './icework';
import type { Kraken } from './kraken';
import type { Land } from './lands';
import type { GameManager } from './main';
import type { Making } from './making';
import type { Shatter } from './shatter';
import type { Tentacles } from './tentacles';
import type { Charge, SandMark } from './types';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export type Stage = 'none' | 'fight' | 'thaw' | 'ride' | 'free';
/** Seconds after its last crystal: the sky comes open, the ice goes under, it gathers itself and leaps, and once it has dived and its arms have gone in after it, the wave lets go. */
const THAW = { sky: [1, 7.5], ice: [2.4, 9.5], gather: 4.7, leap: 5.8, loose: 10.4 } as const;
/** When it comes up into the water of the wave, and how far one can turn the view in there. */
const RIDE_UP = [1.5, 2.5] as const,
  LOOKS = { side: 0.85, up: 0.6 } as const,
  /** Its leaps out of the water: how high and how fast, how soon it falls, and how far before whoever comes out of the wave. */
  LEAP = { high: 100, pace: 52, fall: 82, ahead: 160 } as const;
/** What helps whoever fights it: rings that mend and speed up, and bombs. How far out each stands, how far round, and how high over the ice or how far under it. They are where its body hardly comes. */
const RINGS: readonly (readonly [r: number, round: number, y: number])[] = [
    ...[36, 62, 32, 70, 42].map((y, i) => [208, 0.42 + (i * TAU) / 5, y] as const),
    ...[1.62, 3.75, 5.75].map(a => [172, a, -36] as const),
  ],
  BOMBS: readonly (readonly [r: number, round: number, y: number])[] = [...[1.05, 3.56, 5.45].map((a, i) => [196, a, [24, 40, 28][i]] as const), ...[0.75, 4.7].map(a => [196, a, -34] as const)];
/** What the rest of Icehenge lends to it. */
export interface Lent {
  readonly field: Icefield;
  readonly kraken: Kraken;
  readonly limbs: Tentacles;
  readonly rubble: Shatter;
  readonly reef: IceReef;
  readonly wave: IceWave;
  readonly finale: Breakout;
  /** Where the rings home stand once it is over. */
  readonly ways: readonly Exit[];
  hit(way: THREE.Vector3, much: number, push: number): void;
  spray(p: THREE.Vector3, n: number, wide: number, up: number): void;
  /** What only the frozen sea has, seen or not. */
  frozen(on: boolean): void;
}

export class OctoFight {
  readonly pools: SunPools;
  readonly beast: Beast;
  readonly spikes: IceSpikes;
  readonly ink: Inkwork;
  readonly breaker: Breaker;
  readonly lagoon: Lagoon;
  readonly rings: IceRings;
  readonly splashes: Splashes;
  /** Its bombs, where each belongs, and how far something has pushed it from there. */
  private bombs: { c: Charge; at: THREE.Vector3; off: THREE.Vector3; v: THREE.Vector3 }[] = [];
  private crowned!: Crowned;
  stage: Stage = 'none';
  /** Seconds in this part. */
  at = 0;
  /** What was left of each crystal when the hull went: nobody has to do the same twice. */
  private kept: number[] | null = null;
  /** How often the hull has gone in this fight. Each time it strikes a little less often and less hard, up to a point. */
  private lost = 0;
  get mercy() {
    return Math.max(0.5, 1 - 0.12 * this.lost);
  }
  private won = false;
  /** How dark it is, and how free, each of 1. */
  dark = 0;
  free = 0;
  /** Blocks that come up in the wave's way. */
  private readonly drift: { block: Block; home: [THREE.Vector3, number] }[] = [];
  private nextDrift = 0;

  constructor(
    private readonly game: GameManager,
    private readonly to: Lent,
  ) {
    const { field, kraken } = to;
    this.pools = new SunPools(field);
    this.spikes = new IceSpikes(field.air);
    this.ink = new Inkwork(field.air);
    this.beast = new Beast(field, kraken, to.finale, this.spikes, this.ink);
    this.breaker = new Breaker(field.air);
    this.lagoon = new Lagoon(field, to.reef);
    this.rings = new IceRings(field.air, RINGS.length);
    this.splashes = new Splashes(field.air);
    // what leaps out of the free sea: drops, and only a little mist
    this.lagoon.fishes.onSplash = ({ x, z }, k) => {
      const { fx } = this.game;
      for (let i = 0; i < 4 + 22 * k; i++) {
        const a = rand(TAU),
          r = rand(0.5, 1) * (0.6 + 1.6 * k);
        fx.spark(x + Math.cos(a) * r, SEA + 0.4, z + Math.sin(a) * r, Math.cos(a) * r * 3, rand(4, 7 + 9 * k), Math.sin(a) * r * 3, rand(0.5, 1.1), rand(0.06, 0.15), 1.1, 1.6, 1.7, 34, 0.5);
      }
      for (let i = 0; i < 3 * k; i++) fx.puff(x, SEA + 0.6, z, rand(-2, 2), rand(1, 4), rand(-2, 2), rand(0.4, 0.8), rand(0.8, 1.7), 0.5, 0.62, 0.66);
    };
    this.wire();
  }
  *raise(): Making<void> {
    const { field } = this.to;
    yield* this.lagoon.raise(this.to.ways);
    this.rings.raise(field.root);
    yield;
    this.crowned = new Crowned(field.root, 10, 3, aired(field.air), '-iced', gemMaterial());
    field.root.add(this.spikes.mesh, this.ink.root, this.ink.glass, this.pools.root, this.breaker.root, this.splashes.root, this.lagoon.root);
    yield;
  }
  get marks(): readonly SandMark[] {
    return this.beast.marks;
  }
  get bar(): Land['bar'] {
    const { beast: b } = this;
    if (this.stage !== 'fight') return [0, 0, false];
    const [from, much] = b.part === 'ice' ? [0.64, 0.36] : b.part === 'deep' ? [0.42, 0.22] : [0, 0.42];
    return [from + much * b.health(), b.left(), b.open > 0 || b.stuck >= 0, b.part === 'ice' ? 4 : 3];
  }
  get tune(): Land['tune'] | null {
    return this.stage === 'free' || (this.stage === 'ride' && this.at > 999) ? ['reef'] : null;
  }
  /** How loud the great wave is. */
  get roar() {
    const { breaker: b, stage } = this;
    return !b.on || this.to.field.below ? 0 : stage === 'free' ? b.tall : stage === 'ride' ? 0.75 + 0.25 * smooth(150, 30, b.gap) : 0.15 + 0.75 * smooth(1700, 200, b.gap);
  }
  /** No way leads out of it until it is over. */
  get shut() {
    return this.stage !== 'none' && this.stage !== 'free';
  }

  /* ---------- what is heard and seen of it ---------- */
  private wire() {
    const { game, to, beast: b, ink, breaker: w } = this,
      { kraken, finale } = to,
      { fx, audio, rig } = game,
      near = (p: THREE.Vector3, r: number) => smooth(r, r * 0.25, p.distanceTo(game.skiff.pos)),
      tells: Record<Blow, (p: THREE.Vector3, secs: number) => void> = {
        slam: (p, s) => audio.armWind(p.x, p.z, s),
        sweep: (p, s) => audio.armBack(p.x, p.z, s),
        stab: (p, s) => audio.armCoil(p.x, p.z, s),
        clap: (p, s) => audio.armsWide(p.x, p.z, s),
        ring: (p, s) => audio.armsUp(p.x, p.z, s),
        rift: (p, s) => audio.armWind(p.x, p.z, s * 0.8),
        throw: p => {
          audio.blockUp(p.x, p.z);
          to.spray(p, 26, 13, 42);
        },
        volley: (p, s) => audio.inkSwell(p.x, p.z, s),
        jet: (p, s) => audio.inkDraw(p.x, p.z, s),
        whirl: (p, s) => audio.armsUp(p.x, p.z, s),
        leap: (p, s) => audio.crouch(p.x, p.z, s),
        burst: (p, s) => audio.iceSplit(p.x, p.z, s),
        grab: p => audio.coilTight(p.x, p.z, 0.9),
        lunge: (p, s) => audio.lungeCall(p.x, p.z, s),
        night: (p, s) => audio.inkDraw(p.x, p.z, s * 0.6),
        rush: (p, s) => audio.crouch(p.x, p.z, s),
      };
    b.onTell = (blow, p, secs) => tells[blow](p, secs);
    b.onStrike = (blow, p) => {
      const { x, z } = kraken.at;
      if (blow === 'slam' || blow === 'ring' || blow === 'rift') audio.armCrack(x, z);
      else if (blow === 'sweep' || blow === 'clap') audio.armSwing(x, z);
      else if (blow === 'stab') audio.armStab(x, z);
      else if (blow === 'throw') audio.blockOff(x, z);
      else if (blow === 'volley') audio.inkOut(x, z);
      else if (blow === 'jet') audio.inkStream(x, z, 2.5);
      else if (blow === 'whirl') audio.whirl(x, z, 3.4);
      else if (blow === 'leap') {
        audio.armSwing(x, z);
        to.spray(kraken.at, 36, 60, 46);
      } else if (blow === 'lunge') audio.lunge(p.x, p.z);
    };
    b.onLand = (blow, p, from) => {
      if (blow === 'clap') {
        audio.coilShut(p.x, p.z);
        fx.shock(p.x, p.y, p.z, 46, 0.4, 1.4, 1.9, 2.2, false);
        for (let i = 0; i < 22; i++) fx.puff(p.x, p.y, p.z, rand(-40, 40), rand(-30, 40), rand(-40, 40), rand(0.4, 0.9), rand(2, 6), 0.72, 0.82, 0.92);
        return rig.shake(0.35 * near(p, 150));
      }
      const big = blow === 'leap' ? 1.5 : blow === 'ring' ? 1.25 : blow === 'stab' ? 0.5 : blow === 'rift' ? 0.7 : 1;
      audio.iceBlow(p.x, p.z, 0.8 + 0.4 * big);
      if (big > 1) audio.quake(0.35 * big);
      const n = blow === 'slam' ? 6 : 1;
      for (let i = 0; i < n; i++) to.spray(_a.lerpVectors(from, p, n > 1 ? (i + 0.5) / n : 1), blow === 'leap' ? 60 : 14, blow === 'leap' ? 64 : 11, 40 + 22 * big);
      game.wave(p, 0.7 * big);
      rig.shake(0.45 * big * near(p, 240));
    };
    b.onHit = (way, much, push) => to.hit(way, much * this.mercy, push);
    b.onDodged = () => {
      audio.slipBy();
      game.addFlow(0.6);
    };
    b.onParry = p => {
      game.parried({ p });
      audio.armSwing(p.x, p.z);
    };
    this.rings.onPass = (p, q) => {
      const s = game.skiff;
      audio.mended();
      audio.chime(2);
      game.addFlow(1.2);
      game.wave(p, 0.5);
      for (let i = 0; i < 40; i++) {
        rim(p, q, (i / 40) * TAU, _a, _b);
        fx.spark(_a.x, _a.y, _a.z, _b.x + s.vel.x * 0.6, _b.y + s.vel.y * 0.6, _b.z + s.vel.z * 0.6, rand(0.35, 0.8), 0.15, 0.9, 2.8, 2.1, 0, 1.4);
      }
    };
    this.rings.onRise = p => {
      if (p.y < SEA) return;
      audio.iceBlow(p.x, p.z, 0.45);
      to.spray(p, 9, 15, 30);
    };
    this.rings.onPart = p => audio.iceBlow(p.x, p.z, 0.3);
    b.onDive = p => {
      audio.icePlunge(true);
      to.spray(p, 70, 52, 70);
      rig.shake(0.35 * near(p, 260));
    };
    b.onUp = p => {
      const { x, z } = p;
      audio.burstOut();
      audio.iceGate();
      game.wave(p, 1.4);
      rig.shake(0.35 + 0.4 * near(p, 300));
      fx.flash(x, SEA + 14, z, 120, 0.4, 1.2, 1.9, 2.2);
      fx.shock(x, SEA + 3, z, 240, 1.2, 0.9, 1.7, 2);
      to.spray(p, 80, 50, 110);
      for (let i = 0; i < 50; i++) {
        const a = rand(TAU),
          r = Math.sqrt(Math.random()) * 60;
        fx.puff(x + Math.cos(a) * r, SEA + rand(0, 20), z + Math.sin(a) * r, Math.cos(a) * 20, rand(30, 120), Math.sin(a) * 20, rand(1.1, 2.4), rand(7, 16), 0.62, 0.78, 0.88);
      }
    };
    b.onBare = () => {
      const p = kraken.at;
      audio.inkTorn(p.x, p.z);
      audio.chime(2);
      this.steam(40, 1.2);
    };
    b.onPant = () => audio.pant(kraken.at.x, kraken.at.z);
    b.onInk = dark => {
      const p = kraken.at;
      audio.inkBloom(p.x, p.z);
      if (dark) audio.blackout();
      for (let i = 0; i < (dark ? 90 : 36); i++) {
        const t = rand(TAU),
          v = rand(20, dark ? 120 : 60);
        fx.puff(p.x + Math.cos(t) * 30, SEA + rand(40, 130), p.z + Math.sin(t) * 30, Math.cos(t) * v, rand(-8, 46), Math.sin(t) * v, rand(1.4, 3.4), rand(9, 26), 0.03, 0.016, 0.05);
      }
    };
    b.onDawn = () => {
      audio.chime(3);
      this.steam(50, 1.8);
    };
    b.onFlare = n => audio.ringFlare(kraken.at.x, kraken.at.z, n);
    b.onTrail = (p, v) => {
      if (p.y < SEA + 14) {
        fx.puff(p.x, SEA + 2, p.z, v.x * 0.4 + rand(-6, 6), rand(8, 26), v.z * 0.4 + rand(-6, 6), rand(0.6, 1.2), rand(3, 7), 0.72, 0.82, 0.92);
        fx.spark(p.x, SEA + 2, p.z, v.x + rand(-9, 9), rand(12, 40), v.z + rand(-9, 9), rand(0.5, 1), rand(0.16, 0.34), 0.9, 1.7, 2, 42, 0.3);
      } else fx.puff(p.x, p.y, p.z, v.x * 0.3, rand(-4, 6), v.z * 0.3, rand(0.3, 0.6), rand(2, 4), 0.72, 0.8, 0.9);
    };
    let ran = 0;
    b.onRun = p => {
      if (++ran % 3 === 0) audio.spikeUp(p.x, p.z);
      if (ran % 2) fx.puff(p.x, SEA + 3, p.z, rand(-6, 6), rand(10, 24), rand(-6, 6), rand(0.5, 0.9), rand(3, 5), 0.7, 0.82, 0.92);
    };
    b.onRock = (r, p, v) => {
      to.rubble.break(r, p, v, 16);
      audio.iceBlow(p.x, p.z, 0.8);
    };
    b.onRoar = k => {
      audio.krakenRoar(k);
      rig.shake(0.3 * k);
    };
    b.onGrab = down => {
      audio.suckers();
      if (down) audio.krakenRoar(0.9);
      rig.shake(0.5);
    };
    b.onSqueeze = n => {
      const s = game.skiff;
      s.safe = s.hurt = 0;
      s.damage(n, 0, 1);
      audio.coilTight(s.pos.x, s.pos.z, 0.3);
    };
    b.onLet = rolled => {
      const s = game.skiff,
        out = _a.subVectors(s.pos, kraken.at).setY(0).normalize();
      audio.slipOut();
      rig.shake(0.4);
      s.safe = Math.max(s.safe, rolled ? 1.1 : 0.1);
      s.vel.copy(out).multiplyScalar(rolled ? 62 : 90).setY(rolled ? 14 : 26);
      if (to.field.below) s.vel.setY(-4);
      else if (rolled) game.addFlow(1);
      else s.damage(BEAST.fling * this.mercy, -out.x, -out.z);
    };
    b.onBreak = (part, i, p, left) => this.broken(part, i, p, left);
    kraken.onStep = (p, pace) => {
      if (this.stage !== 'fight') return;
      audio.armStep(p.x, p.z, 0.5 + pace * 0.008);
      for (let i = 0; i < 4; i++) fx.puff(p.x + rand(-5, 5), SEA + 2, p.z + rand(-5, 5), rand(-9, 9), rand(4, 13), rand(-9, 9), rand(0.5, 1), rand(2.5, 5), 0.72, 0.82, 0.92);
    };
    finale.onTell = p => to.spray(p, 10, 30, 20);
    ink.onHurt = (way, much) => {
      const s = game.skiff;
      if (s.safe > 0 || s.phased || s.dead) return;
      ink.blot(3);
      to.hit(way, much * this.mercy, 16);
      audio.inkGlass();
    };
    ink.onBurst = p => {
      audio.inkBloom(p.x, p.z);
      for (let i = 0; i < 10; i++) fx.puff(p.x, p.y, p.z, rand(-30, 30), rand(-8, 30), rand(-30, 30), rand(0.5, 1.2), rand(3, 7), 0.04, 0.02, 0.07);
    };
    ink.onTorn = p => {
      audio.inkTorn(p.x, p.z);
      game.addFlow(0.4);
    };
    ink.onBack = p => {
      fx.flash(p.x, p.y, p.z, 40, 0.3, 2.4, 0.5, 1.8);
      audio.inkTorn(p.x, p.z);
      game.addFlow(1);
      const m = b.marks.filter(k => k.alive).sort((x, y) => x.pos.distanceToSquared(p) - y.pos.distanceToSquared(p))[0];
      if (m) b.hurt(m, 14);
    };
    w.onSkim = (p, n) => {
      for (let i = 0; i < 3; i++) fx.spark(p.x, p.y, p.z + rand(-3, 3), n.x * rand(6, 20), n.y * rand(6, 20) + rand(0, 6), rand(-40, -10), rand(0.4, 0.9), rand(0.12, 0.3), 1.2, 1.9, 2.1, 30, 0.3);
      fx.puff(p.x, p.y, p.z, n.x * 8, n.y * 8, -30, rand(0.5, 0.9), rand(2, 4), 0.72, 0.86, 0.9);
    };
    w.onSurge = () => {
      audio.waveRush();
      rig.shake(0.25);
    };
    w.onCrash = () => {
      const s = game.skiff;
      audio.waveFall();
      game.dazzle(0.78, 0.9, 0.92);
      rig.shake(0.7);
      rig.punch(6);
      if (s.hull > s.st.hull * 0.3) s.damage(RIDE.crash, 0, 1);
    };
    w.onOut = () => this.land();
  }
  private mend(k: number) {
    const s = this.game.skiff;
    if (!s.dead) s.hull = Math.min(s.st.hull, s.hull + s.st.hull * k);
  }
  /** A crystal of the void goes. */
  private burst({ x, y, z }: THREE.Vector3) {
    const { game } = this,
      { fx, audio } = game;
    fx.flash(x, y, z, 46, 0.45, 2.6, 0.9, 2.4);
    fx.shock(x, y, z, 62, 0.7, 2.2, 0.7, 2.4, false);
    for (let i = 0; i < 80; i++) {
      const a = rand(TAU),
        e = rand(-1, 1),
        r = Math.sqrt(1 - e * e) * rand(20, 85),
        gold = i % 3 === 0;
      fx.spark(x, y, z, Math.cos(a) * r, e * 66, Math.sin(a) * r, rand(0.5, 1.3), rand(0.14, 0.36), 2.6, gold ? 1.7 : 0.8, gold ? 0.6 : 2);
    }
    audio.splinter(x, z);
    game.wave(_b.set(x, y, z), 0.9);
    game.hitstop = CFG.hitstop;
    game.addFlow(1);
    game.earn(800);
    game.fuel();
    game.pay(PAY.crystal, _b);
  }
  /** What the sun does to ink: it goes up in steam. */
  private steam(n: number, k: number) {
    const { fx } = this.game,
      { root } = this.to.kraken;
    for (let i = 0; i < n; i++) {
      _a.set(rand(-46, 46), rand(20, 170), rand(-70, 46)).applyMatrix4(root.matrixWorld);
      fx.puff(_a.x, _a.y, _a.z, rand(-10, 10), rand(14, 40) * k, rand(-10, 10), rand(0.9, 2.2), rand(5, 13), i % 3 ? 0.05 : 0.62, i % 3 ? 0.03 : 0.56, i % 3 ? 0.08 : 0.5);
    }
  }
  /** One of its crystals is gone, `left` more of that part being whole. */
  private broken(part: Part, i: number, p: THREE.Vector3, left: number) {
    const { game } = this;
    this.burst(p);
    this.mend(part === 'deep' ? 0.2 : 0.35);
    game.rig.shake(0.5);
    game.audio.chime(part === 'ice' ? 4 - left : 3 - left);
    if (part === 'ice') this.sun(i);
    else if (part === 'deep') game.audio.krakenRoar(0.6);
    else if (!left) this.go('thaw');
  }
  /** Where the sun gets in for each of its arms. */
  private spot(i: number, to: THREE.Vector3) {
    const a = 1.25 + (i * TAU) / 4,
      { ring } = this.to.field;
    return to.set(ring.x + Math.sin(a) * 172, SEA, ring.z + Math.cos(a) * 172);
  }
  /** The sun gets in there, and what it falls on is water. */
  private sun(i: number) {
    const { game, to } = this,
      at = this.spot(i, _c);
    this.pools.open(i, at);
    game.audio.icePlunge(false);
    game.audio.icicles(at.x, at.z, 9);
    to.spray(at, 40, 26, 46);
    game.wave(at, 0.8);
  }

  /* ---------- what helps ---------- */
  /** They come up, one after another, when the fight begins. */
  private supply() {
    const { ring } = this.to.field,
      spot = ([r, a, y]: readonly [number, number, number]) => {
        // under the ice where the reef leaves room for it, as near to that as can be
        let best = a,
          least = 1e9;
        for (let i = 0; y < 0 && i < 9; i++) {
          const b = a + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.1;
          let top = -1e9;
          for (let k = 0; k < 9; k++) top = Math.max(top, this.to.reef.ground(ring.x + Math.sin(b) * r + Math.sin(k * 0.8) * (k ? 20 : 0), ring.z + Math.cos(b) * r + Math.cos(k * 0.8) * (k ? 20 : 0)));
          if (top < least - 2) [best, least] = [b, top];
        }
        return [V(ring.x + Math.sin(best) * r, SEA + y, ring.z + Math.cos(best) * r), best + Math.PI / 2] as const;
      };
    this.rings.set(RINGS.map(spot), -0.4);
    const at = BOMBS.map(b => spot(b)[0]),
      { pickups } = this.game.bay;
    pickups.clear(() => true);
    this.bombs = pickups.strew(at, 3).map((c, i) => ({ c, at: at[i], off: V(), v: V() }));
  }
  private clear() {
    this.rings.hide();
    if (this.bombs.length) this.game.bay.pickups.clear(() => true);
    this.bombs.length = 0;
  }
  private help(dt: number, going: boolean) {
    const { kraken, field } = this.to,
      { below } = field,
      up = kraken.up > 0,
      push = (p: THREE.Vector3, far: number, to: THREE.Vector3) => {
        const d = kraken.far(p);
        if (d < far) kraken.out(p, to);
        return d;
      },
      // whether any of it is anywhere near
      near = (p: THREE.Vector3) => {
        if (!up || Math.hypot(p.x - kraken.at.x, p.z - kraken.at.z) > 240) return false;
        if (p.distanceTo(kraken.at) < 130) return true;
        for (let a = 0; a < 8; a++) for (let i = 4; i < 20; i += 3) if (kraken.bone(a, i, _q3).distanceToSquared(p) < 60 ** 2) return true;
        return false;
      };
    this.rings.update(dt, this.game.skiff, going, p => p.y < SEA === below, push, near);
    for (const [i, b] of this.bombs.entries()) {
      b.v.addScaledVector(b.off, -22 * dt).multiplyScalar(Math.exp(-3.4 * dt));
      if (near(b.at)) {
        const d = push(_a.copy(b.at).add(b.off), 12, _b);
        if (d < 12) b.v.addScaledVector(_b, (12 - d) * 40 * dt);
      }
      b.off.addScaledVector(b.v.clampLength(0, 130), dt).clampLength(0, 50);
      b.c.p.copy(b.at).add(b.off);
      b.c.p.y -= 60 * (1 - smooth(0.3 + i * 0.25, 1.7 + i * 0.25, this.at));
    }
  }

  /* ---------- what comes after what ---------- */
  /** Nothing of it has happened yet. */
  reset() {
    const { to } = this;
    this.stage = 'none';
    this.at = this.dark = this.free = 0;
    this.kept = null;
    this.won = false;
    this.lost = 0;
    this.beast.calm = 1;
    this.beast.took = false;
    this.pools.reset();
    this.clear();
    this.beast.reset();
    this.breaker.reset();
    this.calm();
    to.field.freeze();
    to.field.thawed = null;
    to.field.riding = false;
    to.field.air.u.uFree.value.set(0, 0, 0, 0);
    to.kraken.whole();
    to.kraken.low = 0;
    this.splashes.clear();
    this.flying = this.leaves = false;
    this.breaker.within.w = 0;
    this.lagoon.show(false);
    to.wave.root.visible = to.wave.on = true;
    to.frozen(true);
    for (let i = 0; i < 10; i++) this.crowned.hide(i);
  }
  private go(stage: Stage) {
    const { game, to } = this,
      { kraken } = to;
    this.stage = stage;
    this.at = 0;
    if (stage === 'fight') {
      game.boss(`The ${BOSS.kraken}`);
      to.limbs.clear();
      if (!this.kept) to.finale.settle();
      this.beast.begin(this.kept);
      this.supply();
    } else if (stage === 'thaw') {
      game.boss(null);
      this.clear();
      game.audio.krakenFree();
      this.beast.reset();
      to.finale.still();
      kraken.up = 1;
      kraken.loose = false;
      if (kraken.pose !== 'haul') kraken.rise('haul', 0);
      this.mend(1);
      to.field.thawed = LAGOON;
      for (const r of to.field.rises) {
        r.t = -1;
        r.star.mesh.visible = false;
      }
    } else if (stage === 'free') {
      this.at = 0;
    }
  }
  /** On to where only the last of its crystals are left, `n` of them being gone: for whoever wants to see one part of it. */
  skip(n: number) {
    this.kept = this.beast.marks.map((m, i) => (i < n ? 0 : m.hp));
    for (let i = 0; i < Math.min(n, 4); i++) this.sun(i);
    this.beast.took = n > 4;
    this.beast.reset();
    this.go('fight');
  }
  /** From when it has broken out. Whoever lost the hull on the way goes on where they were. */
  begin() {
    if (this.stage === 'none') this.go('fight');
  }
  /** The hull went, and the ship comes back from outside the ring. */
  again() {
    const { stage, to } = this;
    if (stage !== 'fight') return;
    this.lost++;
    this.beast.calm = 1 / this.mercy;
    this.kept = this.beast.marks.map(m => m.hp);
    this.beast.reset();
    to.finale.still();
    to.limbs.clear();
    to.kraken.whole();
    to.kraken.at.copy(to.field.ring);
    to.kraken.rise('haul', 20);
    this.dark = 0;
    this.pools.all.forEach((p, i) => p.open && this.pools.open(i, this.spot(i, _c), true));
    this.stage = 'none';
    this.begin();
  }
  /** The reef, free, for whoever comes to look round it. */
  home() {
    const { to } = this,
      { field, kraken } = to;
    this.stage = 'free';
    this.at = 99;
    this.won = true;
    this.free = 1;
    field.thawed = LAGOON;
    this.pools.all.forEach((p, i) => {
      this.pools.open(i, this.spot(i, _c), true);
      p.r = p.to = FLOOD;
    });
    field.sink(9);
    to.wave.root.visible = to.wave.on = false;
    to.frozen(false);
    this.lagoon.show(true);
    kraken.whole();
    kraken.freed = 260;
    kraken.mine.fill(1);
    kraken.up = 1;
    kraken.low = 0;
    kraken.bulk = FREE;
    kraken.loose = true;
    kraken.at.set(ROUND.x - ROUND.r, SEA - 30, START - ROUND.s);
  }
  /** Out of the wave, over the reef. */
  private land() {
    const { game, to } = this;
    if (this.stage !== 'ride') return;
    to.field.riding = false;
    this.calm();
    this.go('free');
    const { kraken } = to;
    this.breaker.within.w = 0;
    kraken.borne(_a.set(game.skiff.pos.x + 24, SEA - 62, game.skiff.pos.z - LEAP.ahead).sub(kraken.at));
    this.leap(_a.set(-0.15, 0, -1), LEAP.high, LEAP.pace + 14);
    game.audio.chime(7);
    game.rig.punch(10);
    game.earn(3000);
    game.pay(PAY.kraken, _a.copy(game.skiff.vel).setLength(40).add(game.skiff.pos));
  }

  /* ---------- every moment ---------- */
  update(dt: number, going: boolean) {
    const { game, to, beast, pools } = this,
      { skiff: s } = game,
      { field, kraken } = to;
    if (this.stage === 'none') return;
    this.at += dt;
    switch (this.stage) {
      case 'fight':
        this.ink.aspect(game.camera.aspect);
        beast.update(dt, s, going);
        this.help(dt, going);
        // it has a good look at whoever it has got, and is looked at
        if (beast.held) this.watch(dt, beast.dragged ? _a.copy(kraken.at).setY(SEA + kraken.high + 40) : _a.set(0, 62, 60).applyMatrix4(kraken.root.matrixWorld), 2.2);
        if (kraken.up && !kraken.loose) this.shove();
        break;
      case 'thaw':
        this.thaw(dt, s);
        break;
      case 'ride':
        this.ride(dt, going);
        break;
      default:
        this.roam(dt);
    }
    if (this.stage !== 'fight' && this.stage !== 'ride') this.wet(dt);
    if (this.stage === 'thaw' || this.stage === 'ride' || this.breaker.on) this.breaker.update(dt, s, going);
    pools.update(dt);
    if (this.lagoon.root.visible) this.lagoon.update(dt, this.game.camera, s, to.field.below, 0.7 + 0.3 * Math.min(1, this.game.look.grass));
    this.spikes.update(dt);
    this.splashes.update(dt);
    this.dark = damp(this.dark, this.stage === 'fight' && beast.night ? 1 : 0, beast.night ? 2.6 : 1.6, dt);
    const u = field.air.u;
    u.uFree.value.set(this.free, this.dark * (1 - this.free), 0, 0);
    u.uWind.value.w *= 1 - this.free;
    this.show(dt);
  }
  private show(dt: number) {
    const { crowned, beast: b } = this,
      to = (p: THREE.Vector3) => _q.setFromUnitVectors(UP, _a.subVectors(this.game.camera.position, p).normalize());
    b.marks.forEach((m, i) => {
      const of = i < 4 ? BEAST.arm : i < 7 ? BEAST.sunk : BEAST.head;
      if (!m.alive) return crowned.hide(i);
      crowned.show(i, dt, m.pos, i < 7 ? to(m.pos) : b.ways[i - 7], i < 7 ? of.size : of.size * smooth(0, 0.3, BEAST.bare - b.open + 0.1), m.hp / of.hp, m.hit);
    });
  }
  /** The ice gives way to it wherever it goes. */
  private shove() {
    const { field, kraken, rubble } = this.to;
    for (const b of field.ice.blocks) {
      if (!b.on || b.broken || Math.hypot(b.mid.x - kraken.at.x, b.mid.z - kraken.at.z) > HOLE * 0.5 || b.mid.y - b.reach > SEA + kraken.high + 120) continue;
      rubble.break(b, _a.copy(b.mid), _b.subVectors(b.mid, kraken.at).setY(0).normalize().multiplyScalar(30));
      this.to.spray(_a, 12, 14, 30);
    }
  }
  private thaw(dt: number, s: GameManager['skiff']) {
    const { game, to, at } = this,
      { field, kraken, limbs } = to,
      was = at - dt,
      passed = (t: number) => was < t && at >= t;
    s.safe = Math.max(s.safe, 0.2);
    for (const r of kraken.reaches) r.k = Math.max(0, r.k - dt * 2);
    if (limbs.busy) limbs.clear();
    // from between its eyes outward, and then down each arm
    kraken.freed = -20 + 290 * smooth(0.3, 4.2, at);
    kraken.mine.forEach((m, i) => (kraken.mine[i] = Math.max(m, smooth(1.6 + i * 0.22, 3.6 + i * 0.22, at))));
    kraken.skin.set(damp(kraken.skin.x, 0, 3, dt), damp(kraken.skin.y, 0, 4, dt), damp(kraken.skin.z, 0.5 + 0.5 * Math.sin(at * 5) * smooth(6, 2, at), 4, dt), damp(kraken.skin.w, 0, 2, dt));
    kraken.fury = damp(kraken.fury, 0, 1, dt);
    kraken.lids = damp(kraken.lids, at < 2 ? 0.15 : 1, 2.4, dt);
    kraken.bulk = lerp(BULK, FREE, smooth(2.5, THAW.leap, at));
    this.free = smooth(THAW.sky[0], THAW.sky[1], at);
    field.sink(smooth(THAW.ice[0], THAW.ice[1], at) * 1.3);
    if (passed(0.9)) this.game.audio.quake(0.7);
    if (passed(THAW.ice[0])) {
      this.pools.flood(FLOOD);
      game.audio.iceSplit(field.ring.x, field.ring.z, 3);
      game.audio.geyser(4);
      this.lagoon.show(true);
    }
    if (at > THAW.ice[0] && at < THAW.ice[1] && Math.random() < dt * 16) {
      const a = rand(TAU),
        r = rand(60, 380);
      to.spray(_a.set(field.ring.x + Math.cos(a) * r, SEA, field.ring.z + Math.sin(a) * r), 10, 14, 44);
      if (Math.random() < 0.35) game.audio.iceBlow(_a.x, _a.z, 0.7);
    }
    if (at > 1) game.rig.hold(Math.max(0.16 * smooth(1, 4, at) * smooth(9, 7, at), 0.3 * smooth(1500, 300, this.breaker.gap)));
    // there is less and less for it to stand on: it floats, with its arms hanging down in the water, draws itself together, and leaps
    const draws = smooth(THAW.gather, THAW.leap - 0.12, at);
    if (!kraken.loose) {
      kraken.sunk = 46 * smooth(THAW.ice[0], THAW.gather, at);
      kraken.perk.fill(0);
      kraken.swell = 0.3 * draws;
      kraken.high = damp(kraken.high, lerp(34, 15, smooth(THAW.ice[0], THAW.gather, at)) + 4 * Math.sin(at * 2) - 30 * draws, 4, dt);
      kraken.go.multiplyScalar(Math.exp(-3 * dt));
      kraken.lean.set(0.1 * Math.sin(at * 1.7), 1, 0.1 * Math.cos(at * 1.3)).addScaledVector(this.heads, 0.22 * draws);
    }
    if (passed(THAW.gather)) {
      this.heads.copy(this.open());
      game.audio.crouch(kraken.at.x, kraken.at.z, THAW.leap - THAW.gather);
    }
    if (passed(THAW.leap)) {
      kraken.swell = 0;
      kraken.at.y = SEA + kraken.high;
      kraken.way.copy(kraken.tilt);
      kraken.face.set(Math.sin(kraken.yaw), 0, Math.cos(kraken.yaw));
      kraken.loose = true;
      kraken.pose = 'trail';
      game.audio.krakenFree();
      this.leap(this.heads, LEAP.high + 8);
    }
    // (where the ring was the bed is deep, and nowhere else near there)
    if (kraken.loose) this.swim(dt, this.deep(_c.subVectors(field.ring, kraken.at).setY(0).normalize(), -50), 34);
    if (passed(THAW.loose)) {
      // it stands where it always stood, and is water now
      to.wave.root.visible = to.wave.on = false;
      to.frozen(false);
      this.breaker.begin(along(s.pos.z) - 1900, 0);
      game.audio.waveLoose();
      game.rig.shake(0.5);
      for (let k = 4500; k < 5100; k += 40) to.spray(_a.set(rand(-40, 150), SEA, START - k), 8, 20, 90);
    }
    // nobody is left under water when it comes
    if (at > THAW.loose) {
      field.riding = true;
      if (field.below) s.vel.y = Math.max(s.vel.y, 46);
    }
    this.watch(dt, at < THAW.loose + 0.5 ? _a.copy(kraken.at).setY(kraken.loose ? Math.max(SEA, kraken.at.y) : SEA + 60) : this.breaker.gap > 470 ? _a.set(60, SEA + 75, s.pos.z + 700) : _a.set(s.pos.x * 0.5, SEA + 45, s.pos.z - 200), at < THAW.loose ? 1.8 : this.breaker.gap > 470 ? 1.3 : 2.4);
    if (this.breaker.riding) this.go('ride');
  }
  private ride(dt: number, going: boolean) {
    const { game, to, breaker } = this,
      { skiff: s } = game,
      { field, kraken } = to,
      here = along(s.pos.z);
    // it is in there too, ahead, in the water of the wall where that is thickest: it comes up in it from below, weaves up and down in it, and goes down through the foot of it where the hollow closes,
    // to be there when whoever follows comes out. The wave has all of it, its arms as well as its body, so they move on together
    const t = this.at,
      on = here + 205 + 24 * Math.sin(t * 0.5) + 0.25 * clamp(-s.vel.z, 0, 130),
      deep = Math.max(smooth(RIDE_UP[1], RIDE_UP[0], t), smooth(RIDE.end - 620, RIDE.end - 500, on)),
      goal = breaker.wall(on, 0.14 + 0.34 * Math.sin(t * 0.83), 36 + 4 * Math.sin(t * 1.3), _b),
      was = _q3.copy(kraken.at);
    goal.y = lerp(goal.y, SEA - 64, deep);
    if (t <= dt) kraken.borne(_c.subVectors(goal, kraken.at));
    else {
      kraken.borne(_c.set(bend(along(kraken.at.z) + breaker.speed * dt) - bend(along(kraken.at.z)), 0, -breaker.speed * dt));
      was.copy(kraken.at);
      kraken.at.lerp(goal, 1 - Math.exp(-2.6 * dt));
    }
    if (t - dt < RIDE_UP[0] + 0.25 && t >= RIDE_UP[0] + 0.25) {
      game.audio.icePlunge(false);
      game.audio.krakenFree();
    }
    breaker.within.set(kraken.at.x, kraken.at.y, kraken.at.z, 1 - deep);
    this.eye(dt, 1.3);
    // (its own way through the water, which is not as fast as the wave)
    kraken.way.lerp(_c.subVectors(kraken.at, was).multiplyScalar(dt > 0 ? 1 / dt : 0).clampLength(0, 40).add(_d.set(0, 0, -62)).normalize(), 1 - Math.exp(-4 * dt)).normalize();
    // nobody looks back in there: the roof comes down right behind, and there is nothing to see of that but white
    const far = lerp(Math.PI, LOOKS.side, smooth(0, 1.5, t)),
      { rig } = game;
    if (t - dt <= 0) rig.upright();
    rig.yaw = clamp(wrapAngle(rig.yaw), -far, far);
    rig.pitch = clamp(rig.pitch, -lerp(1.5, LOOKS.up, smooth(0, 1.5, t)), lerp(1.5, LOOKS.up, smooth(0, 1.5, t)));
    kraken.skin.z = damp(kraken.skin.z, 0.7, 1, dt);
    this.free = 1;
    field.sink(9);
    game.rig.hold(0.05 + 0.10 * smooth(90, 20, breaker.gap));
    if (going) {
      this.floes(here);
      this.watch(dt, breaker.middle(here + 150, _a).lerp(kraken.at, lerp(0.62, 0.34, smooth(0.6, 1.5, game.camera.aspect)) * (1 - deep)), 1.6);
      if (s.hull < s.st.hull * 0.25) s.hull = s.st.hull * 0.25;
    }
  }
  /** Ice that the wave has picked up. Each piece stays where it is and the ship goes past it. */
  private floes(here: number) {
    const { field, rubble } = this.to,
      { skiff: s } = this.game;
    if (!this.drift.length) for (const r of field.rises) this.drift.push({ block: r.block, home: [r.block.at.clone(), r.block.size] });
    if (this.at > 3 && here + 420 > this.nextDrift && here + 420 < RIDE.end - 500) {
      const at = Math.max(this.nextDrift, here + 300),
        d = this.drift.find(k => !k.block.on || along(k.block.at.z) < here - 40);
      this.nextDrift = at + rand(70, 120);
      if (d) {
        const c = this.breaker.middle(at, _a),
          a = rand(TAU),
          r = rand(8, 44);
        d.block.broken = false;
        d.block.on = true;
        d.block.size = rand(0.28, 0.5);
        d.block.vel.set(0, 0, 0);
        d.block.at.set(c.x + Math.cos(a) * r * 1.25, Math.max(SEA + 8, c.y + Math.sin(a) * r), c.z);
        d.block.glow = 0.3;
      }
    }
    this.drift.forEach(({ block: b }, i) => {
      if (!b.on) return;
      b.q.setFromEuler(_e.set(this.at * (0.5 + (i % 3) * 0.3), this.at * 0.4 + i, 0));
      b.set();
      if (b.far(s.pos) > 4.5 || s.dead) return;
      rubble.break(b, _a.copy(s.pos), _b.copy(s.vel).setZ(-90), 14);
      b.on = false;
      this.to.hit(_b.set(0, 0, 1), 8, 10);
      this.game.audio.iceBlow(s.pos.x, s.pos.z, 0.8);
    });
  }
  /** Back where they belong. */
  private calm() {
    for (const { block, home } of this.drift) {
      block.on = block.broken = false;
      block.at.copy(home[0]);
      block.size = home[1];
    }
    this.drift.length = 0;
    this.nextDrift = 0;
  }
  /* ---------- through the water and the air ---------- */
  private flying = false;
  private readonly speed = V();
  /** Where its leap goes, and how deep it is there. */
  private readonly heads = V();
  private room = 0;
  private reach = 120;
  private nextLeap = 24;
  private turns = 0;
  /** A side it can leap to: across the view of the ship, over the deepest water, and clear of the stones. */
  private open() {
    const { kraken, field } = this.to,
      p = this.game.skiff.pos,
      see = Math.atan2(kraken.at.x - p.x, kraken.at.z - p.z);
    let best = -1e9;
    for (const off of [1.35, -1.35, 0.9, -0.9, 1.8, -1.8, 2.4, -2.4])
      for (const far of [140, 105, 75]) {
        _d.set(Math.sin(see + off), 0, Math.cos(see + off));
        let least = 1e9;
        for (const k of [-22, 0, 30]) least = Math.min(least, SEA - sand(kraken.at.x + _d.x * (far + k), kraken.at.z + _d.z * (far + k)));
        const x = kraken.at.x + _d.x * far,
          z = kraken.at.z + _d.z * far,
          r = Math.hypot(x - field.ring.x, z - field.ring.z),
          n = Math.min(least, 72) - (r > 195 && r < 300 ? 60 : 0) - (Math.hypot(x - p.x, z - p.z) < 90 ? 40 : 0) - 12 * Math.abs(Math.abs(off) - 1.35) + far * 0.07;
        if (n > best) {
          best = n;
          this.room = least;
          this.reach = far;
          this.heads.copy(_d);
        }
      }
    return this.heads;
  }
  /** Out of the water, so high over it, and along `way`. It turns about itself once on the way. */
  private leap(way: THREE.Vector3, high: number, pace = this.reach / Math.sqrt((8 * high) / LEAP.fall)) {
    const { kraken } = this.to;
    this.flying = true;
    this.turns = Math.random() < 0.5 ? -1 : 1;
    this.speed.copy(way).setY(0).setLength(pace).setY(Math.sqrt(2 * LEAP.fall * (SEA + high - kraken.at.y)));
  }
  /** As far down as `y` under the sea, if the bed leaves room for it. */
  private deep(way: THREE.Vector3, y: number) {
    const { at } = this.to.kraken,
      bed = Math.max(sand(at.x + way.x * 40, at.z + way.z * 40), sand(at.x, at.z));
    return way.setY(clamp((Math.max(bed + 24, SEA + y) - at.y) * 0.03, -0.9, 0.6)).normalize();
  }
  /** Along `want`, or wherever its leap takes it. What it comes down with carries it on, down and away, with all of its arms after it. */
  private swim(dt: number, want: THREE.Vector3, pace: number) {
    const { kraken } = this.to,
      v = this.speed;
    if (this.flying) {
      v.y -= LEAP.fall * dt;
      kraken.at.addScaledVector(v, dt);
      kraken.way.lerp(_d.copy(v).normalize(), 1 - Math.exp(-6 * dt)).normalize();
      kraken.face.applyAxisAngle(kraken.way, this.turns * 1.7 * dt);
      kraken.skin.z = damp(kraken.skin.z, 0.8, 4, dt);
      if (v.y < 0 && kraken.at.y < SEA) this.flying = false;
      return;
    }
    const fast = pace + Math.max(0, v.length() - pace) * Math.exp(-0.85 * dt);
    kraken.way.lerp(want, 1 - Math.exp(-(0.9 + 0.024 * Math.max(0, fast - 30)) * dt)).normalize();
    v.copy(kraken.way).multiplyScalar(fast);
    kraken.at.addScaledVector(v, dt);
  }
  /** Whether its body was over the water, and each of its bones, and how soon an arm may make another splash. */
  private leaves = false;
  private readonly over = new Uint8Array(8 * 20);
  private readonly still = new Float32Array(8);
  /** The sea gives way to whatever of it goes in or comes out. */
  private wet(dt: number) {
    const { kraken } = this.to,
      { game } = this,
      { at } = kraken,
      v = this.speed;
    const out = kraken.loose ? at.y > SEA : this.leaves,
      seen = !kraken.away && at.distanceTo(game.camera.position) < 900;
    if (out !== this.leaves) {
      this.leaves = out;
      if (kraken.loose && seen && v.length() > 45) {
        _a.copy(at).setY(SEA);
        const near = smooth(420, 80, _a.distanceTo(game.skiff.pos));
        this.splashes.at(_a, out ? 30 : 38, v, out);
        game.audio.icePlunge(!out);
        if (!out) game.audio.quake(0.5 * near);
        game.rig.shake((out ? 0.25 : 0.55) * near);
        game.wave(_a, 1);
        for (let i = 0; i < 26; i++) {
          const a = rand(TAU),
            r = rand(14, 30);
          game.fx.puff(at.x + Math.cos(a) * r, SEA + rand(2, 10), at.z + Math.sin(a) * r, Math.cos(a) * rand(6, 24) + v.x * 0.2, rand(8, 34), Math.sin(a) * rand(6, 24) + v.z * 0.2, rand(0.8, 1.7), rand(4, 9), 0.8, 0.92, 0.95);
        }
      }
    }
    for (let a = 0; a < 8; a++) {
      this.still[a] -= dt;
      for (let i = 4; i < 20; i += 3) {
        const o = a * 20 + i,
          up = kraken.bone(a, i, _a).y > SEA ? 1 : 0;
        if (up === this.over[o]) continue;
        this.over[o] = up;
        if (this.still[a] > 0 || !seen || !kraken.loose || v.length() < 45) continue;
        this.still[a] = rand(0.16, 0.34);
        this.splashes.at(_a, rand(6, 11), v, !!up);
      }
    }
  }
  /** It swims with its eyes up, and as far as `k` says turned to the ship. */
  private eye(dt: number, k: number) {
    const { kraken } = this.to;
    _d.subVectors(this.game.skiff.pos, kraken.at).normalize().multiplyScalar(k).add(UP);
    kraken.face.lerp(_d.normalize(), 1 - Math.exp(-1.8 * dt)).normalize();
  }
  /** Somebody is close to it, and how much of a start that has just given it. */
  private shy = false;
  private flare = 0;
  /** It lives here: round and round the reef, up to have a look at the ship, and down again. */
  private roam(dt: number) {
    const { kraken } = this.to,
      t = this.at;
    if (this.stage === 'free' && !this.won && t > 2.2) {
      this.won = true;
      this.game.cleared('icehenge');
    }
    this.free = 1;
    this.eye(dt, 1.1);
    // (its leap out of the wave is for whoever comes out behind it)
    if (this.stage === 'free' && t < 4.6) this.watch(dt, _a.copy(kraken.at).setY(Math.max(kraken.at.y, SEA + 10)), 1.5);
    const a = Math.atan2(kraken.at.x - ROUND.x, START - ROUND.s - kraken.at.z) + 0.26,
      // now and then it comes up, and has a look round
      up = smooth(0.35, 0.95, Math.sin(t * 0.17 + 1));
    _b.set(ROUND.x + Math.sin(a) * ROUND.r, 0, START - ROUND.s - Math.cos(a) * ROUND.r);
    _c.subVectors(_b, kraken.at).setY(0);
    const d = _c.length();
    _c.normalize();
    this.swim(dt, this.deep(_c, -42 + 34 * up), Math.min(30, 13 + Math.max(0, d - 70) * 0.14));
    // and now and then, with somebody there to see it, it leaps
    if (this.won && t > this.nextLeap) {
      this.nextLeap = t + 4;
      const { pos } = this.game.skiff,
        far = kraken.at.distanceTo(pos);
      if (far > 110 && far < 380 && pos.y > SEA) {
        this.nextLeap = t + rand(28, 50);
        const way = this.open();
        if (this.room > 62) this.leap(way, LEAP.high * 0.8);
      }
    }
    // most of the time it has its own colours. Now and then it takes on those of whatever it swims over, for a while, and whoever comes close startles it out of them
    const near = this.game.skiff.pos.distanceTo(kraken.at) < 70,
      hides = t % 34 > 17;
    if (near && !this.shy) this.flare = 1;
    this.shy = near;
    this.flare = Math.max(0, this.flare - dt * 0.55);
    if (!hides || this.flare > 0.4) kraken.blush('own');
    else if (kraken.at.y > SEA - 200) {
      const { x, z } = kraken.at;
      kraken.blush(reefy(x, z) > 0.35 ? 'coral' : sand(x, z) > SEA - 75 ? 'sand' : 'blue');
    }
    kraken.skin.z = 0.25 + 0.2 * Math.sin(t * 0.6) + 2.2 * this.flare * (0.5 + 0.5 * Math.sin(t * 19));
    kraken.lids = 0.7 + 0.3 * this.flare;
    // (it is a great deal to draw, and nobody sees as far as this through water)
    kraken.away = kraken.at.distanceToSquared(this.game.camera.position) > 520 ** 2;
  }
  /** Brings the view round to something, for whoever isn't turning it themselves. */
  watch(dt: number, p: THREE.Vector3, rate: number) {
    const { rig, camera, helm } = this.game,
      k = smooth(0.35, 1.2, (rig.still += dt));
    if (!k || (helm.plane && helm.lever)) return;
    const l = _d.subVectors(p, camera.position).normalize().applyQuaternion(_q.copy(camera.quaternion).invert()),
      right = Math.atan2(l.x, -l.z),
      up = Math.atan2(l.y, Math.hypot(l.x, l.z)) - 0.06,
      most = rate * k * dt;
    turnBy(rig, clamp(right * 1.7 * dt * k * Math.max(1, rate), -most, most), Math.abs(right) < 2 ? clamp(up * 1.5 * dt * k, -most, most) : 0);
  }

  /* ---------- hits ---------- */
  struck(m: SandMark, n: number) {
    return this.beast.hurt(m, n);
  }
  owns(m: SandMark) {
    return this.marks.includes(m);
  }
  blown(at: THREE.Vector3, R: number) {
    if (this.stage === 'fight') this.beast.blown(at, R);
  }
  /** A shot has ended on something solid: in the wave that may be ice. */
  chip(x: number, y: number, z: number) {
    if (this.stage === 'fight') return this.beast.chip(x, y, z);
    if (this.stage !== 'ride') return false;
    _a.set(x, y, z);
    const d = this.drift.find(k => k.block.on && k.block.far(_a) < 3);
    if (!d) return false;
    this.to.rubble.break(d.block, _a, _b.set(0, 0, -60), 12);
    d.block.on = false;
    this.game.audio.iceBlow(x, z, 0.7);
    return true;
  }
  roll() {
    return this.stage === 'fight' && this.beast.let(true);
  }
  /** What tells somebody who is stuck what to do. */
  get hint() {
    if (this.beast.held > 1.2 && !this.beast.dragged) return `${this.game.skiff.st.trickName} to break free`;
    return '';
  }
}
/** How large the octopus is without the void, to what it was with it. */
const FREE = 0.44;
/** As wide as the sea. */
const FLOOD = 9000;
const UP = V(0, 1, 0),
  _a = V(),
  _q3 = V(),
  _b = V(),
  _c = V(),
  _d = V(),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler();
