/* SKYHENGE GUARDIANS / octofight.ts
   The octopus of Icehenge, from when it has broken out to when it is free, in the order that it goes:
     arms   four of its arms, one at a time (fourarms.ts). Each that is freed lets the sun in over one patch of the sea (sunpools.ts)
     duel   the octopus itself, which the sun burns the ink off (duel.ts)
     thaw   its last crystal is gone: it gets its colours back, the sky comes open, the ice goes under, and the wave that froze over the way in lets go
     ride   the wave takes the ship out to the reef (breaker.ts)
     free   the reef as it was (lagoon.ts), with the octopus living in it
   What each of them does is in those files. Here is what comes after what, and what is seen, heard and won. */
import * as THREE from 'three';
import { HOLE } from './breakout';
import { Breaker, RIDE } from './breaker';
import { BOSS, CFG, TAU, clamp, damp, lerp, rand, smooth } from './config';
import { Crowned } from './crowned';
import { DUEL, Duel } from './duel';
import { ARM, FourArms } from './fourarms';
import { START, along } from './icefield';
import { SEA, aired } from './icelook';
import { LAGOON, Lagoon, ROUND, sand } from './lagoon';
import { turnBy } from './loop';
import { SunPools } from './sunpools';
import { gemMaterial } from './titan';
import { PAY } from './upgrades';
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
import type { SandMark } from './types';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export type Stage = 'none' | 'arms' | 'duel' | 'thaw' | 'ride' | 'free';
/** Seconds after its last crystal: the sky comes open, the ice goes under, it goes under itself and swims, the wave lets go, and the view comes round from that to where it goes. */
const THAW = { sky: [1, 7.5], ice: [2.4, 9.5], dive: 6, swim: 7.8, loose: 6.8 } as const;
/** What the rest of Icehenge lends to it. */
export interface Lent {
  readonly field: Icefield;
  readonly kraken: Kraken;
  readonly limbs: Tentacles;
  readonly rubble: Shatter;
  readonly reef: IceReef;
  readonly wave: IceWave;
  hit(way: THREE.Vector3, much: number, push: number): void;
  spray(p: THREE.Vector3, n: number, wide: number, up: number): void;
  /** What only the frozen sea has, seen or not. */
  frozen(on: boolean): void;
}

export class OctoFight {
  readonly pools: SunPools;
  readonly arms: FourArms;
  readonly duel: Duel;
  readonly breaker: Breaker;
  readonly lagoon: Lagoon;
  private crowned!: Crowned;
  stage: Stage = 'none';
  /** Seconds in this part. */
  at = 0;
  /** Which arms have been freed, and how many of the crystals on its head are gone. */
  private readonly kept: number[] = [];
  private broke = 0;
  /** What was left of each crystal when the hull went: nobody has to do the same twice. */
  private worn: number[] = [];
  /** How often the hull has gone in this fight. Each time it strikes a little less often and less hard, up to a point. */
  private lost = 0;
  get mercy() {
    return Math.max(0.55, 1 - 0.12 * this.lost);
  }
  private won = false;
  /** How dark it is, and how free, each of 1. */
  dark = 0;
  free = 0;
  private boil = 0;
  private gone = 0;
  /** Blocks that come up in the wave's way. */
  private readonly drift: { block: Block; home: [THREE.Vector3, number] }[] = [];
  private nextDrift = 0;

  constructor(
    private readonly game: GameManager,
    private readonly to: Lent,
  ) {
    const { field, limbs, kraken } = to;
    this.pools = new SunPools(field);
    this.arms = new FourArms(field, limbs);
    this.duel = new Duel(field, kraken, this.pools);
    this.breaker = new Breaker(field.air);
    this.lagoon = new Lagoon(field.air, to.reef);
    this.wire();
  }
  *raise(): Making<void> {
    const { field } = this.to;
    yield* this.lagoon.raise();
    this.crowned = new Crowned(field.root, 7, 3, aired(field.air), '-iced', gemMaterial());
    field.root.add(this.pools.root, this.breaker.root, this.lagoon.root);
    yield;
  }
  get marks(): readonly SandMark[] {
    return [...this.arms.marks, ...this.duel.marks];
  }
  get bar(): Land['bar'] {
    const { arms, duel } = this;
    return this.stage === 'duel' ? [0.55 * duel.health, duel.left, duel.open > 0, 3] : this.stage === 'arms' ? [0.55 + 0.45 * arms.health, arms.left, false, 4] : [0, 0, false];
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
    const { game, to, arms: a, duel: d, breaker: w } = this,
      { kraken } = to,
      { fx, audio, rig } = game,
      near = (p: THREE.Vector3, r: number) => smooth(r, r * 0.25, p.distanceTo(game.skiff.pos));
    a.onWind = l => audio.armWind(l.at.x, l.at.z, 0.9);
    a.onFall = l => audio.armCrack(l.at.x, l.at.z);
    a.onGrab = p => {
      audio.blockUp(p.x, p.z);
      to.spray(p, 26, 15, 46);
    };
    a.onFling = p => audio.blockOff(p.x, p.z);
    a.onLand = p => {
      audio.iceBlow(p.x, p.z, 1.1);
      to.spray(p, 26, 14, 52);
      game.wave(p, 0.6);
      rig.shake(0.35 * near(p, 190));
    };
    a.onRock = (b, p, v) => {
      to.rubble.break(b, p, v, 16);
      audio.iceBlow(p.x, p.z, 0.8);
    };
    a.onGrip = (p, shut) => {
      if (!shut) return audio.coilTight(p.x, p.z, 0.9);
      audio.coilShut(p.x, p.z);
      rig.shake(0.3 * near(p, 90));
    };
    a.onUnder = (p, k) => {
      audio.iceBulge(p.x, p.z, k);
      to.spray(p, 3 + Math.round(3 * k), 8, 14 + 12 * k);
      fx.shock(p.x, SEA + 1.5, p.z, 24, 0.7, 0.5, 1.1, 1.4, true);
    };
    a.onHit = (way, much, push) => to.hit(way, much * this.mercy, push);
    a.onRam = l => {
      const { x, y, z } = l.mark.pos,
        s = game.skiff;
      fx.flash(x, y, z, 30, 0.3, 2.6, 0.9, 2.2);
      fx.shock(x, y, z, 40, 0.5, 2.3, 0.7, 2.2, false);
      audio.inkTorn(x, z);
      rig.shake(0.35);
      game.addFlow(1);
      s.safe = Math.max(s.safe, 0.7);
      if (this.arms.hurt(l.mark, ARM.hp * ARM.ram)) return;
      game.hitstop = CFG.hitstop * 0.6;
    };
    a.onFreed = l => {
      this.burst(l.mark.pos);
      audio.krakenRoar(0.7);
      audio.chime(4 - this.arms.left);
      this.mend(0.3);
    };
    a.onGone = l => {
      this.kept.push(l.slot);
      this.sun(l.slot, l.way === 'hunt' ? l.at : l.home);
    };
    d.onBurn = (p, k) => {
      if ((this.boil -= 1 / 60) > 0) return;
      this.boil = 0.09;
      audio.inkBoil(p.x, p.z, k);
      this.steam(5, 1);
    };
    d.onBare = () => {
      const p = kraken.at;
      audio.krakenRoar(0.9);
      audio.inkTorn(p.x, p.z);
      this.steam(60, 2.2);
      fx.flash(p.x, SEA + 90, p.z, 120, 0.5, 2.4, 1.6, 0.8);
      rig.shake(0.5);
    };
    d.onInk = dark => {
      const p = kraken.at;
      audio.inkBloom(p.x, p.z);
      if (dark) audio.blackout();
      for (let i = 0; i < (dark ? 90 : 40); i++) {
        const t = rand(TAU),
          v = rand(20, dark ? 120 : 60);
        fx.puff(p.x + Math.cos(t) * 30, SEA + rand(40, 130), p.z + Math.sin(t) * 30, Math.cos(t) * v, rand(-8, 46), Math.sin(t) * v, rand(1.4, 3.4), rand(9, 26), 0.03, 0.016, 0.05);
      }
    };
    d.onHide = () => audio.hideAway(audio.panOf(kraken.at.x, kraken.at.z));
    d.onWind = (p, blow) => audio.armWind(kraken.at.x, kraken.at.z, blow === 'slam' ? 0.85 : 0.7);
    d.onBlow = (p, blow) => {
      if (blow === 'sweep') return audio.armSwing(p.x, p.z);
      audio.iceBlow(p.x, p.z, 1.2);
      to.spray(p, 34, 16, 60);
      game.wave(p, 0.9);
      rig.shake(0.5 * near(p, 200));
    };
    d.onGrab = () => {
      audio.suckers();
      rig.shake(0.5);
    };
    d.onSqueeze = n => {
      const s = game.skiff;
      s.safe = s.hurt = 0;
      s.damage(n, 0, 1);
      audio.coilTight(s.pos.x, s.pos.z, 0.3);
    };
    d.onLet = rolled => {
      const s = game.skiff,
        out = _a.subVectors(s.pos, kraken.at).setY(0).normalize();
      audio.slipOut();
      rig.shake(0.4);
      s.safe = Math.max(s.safe, rolled ? 1.1 : 0.1);
      s.vel.copy(out).multiplyScalar(rolled ? 62 : 90).setY(rolled ? 14 : 26);
      if (rolled) game.addFlow(1);
      else s.damage(DUEL.throw, -out.x, -out.z);
    };
    d.onBreak = (p, left) => {
      this.burst(p);
      this.broke = 3 - left;
      audio.krakenRoar(1);
      this.mend(0.35);
      rig.shake(0.6);
      if (!left) this.go('thaw');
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
  /** The sun gets in over where an arm was, and what it falls on is water. */
  private sun(slot: number, at: THREE.Vector3) {
    const { game, to } = this;
    this.pools.open(slot, at);
    game.audio.icePlunge(false);
    game.audio.icicles(at.x, at.z, 9);
    to.spray(at, 40, 26, 46);
    game.wave(at, 0.8);
  }

  /* ---------- what comes after what ---------- */
  /** Nothing of it has happened yet. */
  reset() {
    const { to } = this;
    this.stage = 'none';
    this.at = this.dark = this.free = this.broke = this.gone = 0;
    this.kept.length = 0;
    this.won = false;
    this.lost = 0;
    this.worn = [];
    this.arms.calm = this.duel.calm = 1;
    this.pools.reset();
    this.arms.reset();
    this.duel.reset();
    this.breaker.reset();
    this.calm();
    to.field.freeze();
    to.field.thawed = null;
    to.field.riding = false;
    to.field.air.u.uFree.value.set(0, 0, 0, 0);
    to.kraken.whole();
    to.kraken.low = 0;
    this.lagoon.show(false);
    to.wave.root.visible = to.wave.on = true;
    to.frozen(true);
    for (let i = 0; i < 7; i++) this.crowned.hide(i);
  }
  private go(stage: Stage) {
    const { game, to } = this,
      { kraken } = to;
    this.stage = stage;
    this.at = 0;
    if (stage === 'arms') {
      game.boss(`The ${BOSS.kraken}`);
      this.arms.begin(this.kept, this.worn);
      this.worn = [];
    } else if (stage === 'duel') {
      game.boss(`The ${BOSS.kraken}`);
      to.limbs.clear();
      this.arms.reset();
      kraken.mine.forEach((_, i) => (kraken.mine[i] = i % 2 ? 0 : 1));
      this.duel.begin(this.broke);
      game.audio.krakenRoar();
      game.audio.leviathan(0.8, 0);
      game.rig.shake(0.6);
    } else if (stage === 'thaw') {
      game.boss(null);
      game.audio.krakenFree();
      this.duel.on = false;
      for (const m of this.duel.marks) m.alive = false;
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
  /** From when it has broken out. Whoever lost the hull on the way goes on where they were. */
  begin() {
    if (this.stage === 'none') this.go(this.kept.length < 4 ? 'arms' : 'duel');
  }
  /** The hull went, and the ship comes back from outside the ring. */
  again() {
    const { stage, to } = this;
    if (stage !== 'arms' && stage !== 'duel') return;
    // one that had just been freed stays so
    for (const l of this.arms.limbs) if (this.arms.on && l.free >= 0 && !this.kept.includes(l.slot)) this.kept.push(l.slot);
    this.lost++;
    this.arms.calm = this.duel.calm = 1 / this.mercy;
    this.worn = stage === 'arms' ? this.arms.limbs.map(l => Math.max(1, l.mark.hp)) : [];
    this.arms.reset();
    this.duel.reset();
    to.limbs.clear();
    to.kraken.at.copy(to.field.ring).setY(to.kraken.at.y);
    to.kraken.low = stage === 'arms' ? 1 : 0;
    this.dark = 0;
    for (const l of this.arms.limbs) if (this.kept.includes(l.slot)) this.pools.open(l.slot, this.pools.all[l.slot].open ? this.pools.all[l.slot].at : l.home, true);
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
      this.pools.open(i, this.arms.limbs[i].home, true);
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
    game.audio.chime(7);
    game.audio.icePlunge(false);
    game.rig.punch(10);
    game.earn(3000);
    game.pay(PAY.kraken, _a.copy(game.skiff.vel).setLength(40).add(game.skiff.pos));
  }

  /* ---------- every moment ---------- */
  update(dt: number, going: boolean) {
    const { game, to, arms, duel, pools } = this,
      { skiff: s } = game,
      { field, kraken, limbs } = to,
      over = going && !field.below;
    if (this.stage === 'none') return;
    this.at += dt;
    arms.show = !field.below;
    switch (this.stage) {
      case 'arms':
        // it goes down to its eyes, and there it stays and looks on
        kraken.low = damp(kraken.low, 1, 1.7, dt);
        if (kraken.low > 0.985) kraken.low = 1;
        kraken.fury = damp(kraken.fury, 0.25, 1, dt);
        kraken.lids = 0.72 + 0.28 * smooth(-0.96, -0.9, Math.sin(this.at * 0.7));
        if (this.at > 1.2) arms.update(dt, s, over);
        limbs.update(dt, s.pos);
        if (arms.over) {
          if ((this.gone += dt) > 1.6) this.go('duel');
        } else this.gone = 0;
        break;
      case 'duel':
        kraken.lids = damp(kraken.lids, duel.open > 0 ? 0.45 : 1, 4, dt);
        duel.update(dt, s, over);
        // it has a good look at whoever it has got, and is looked at
        if (duel.held) this.watch(dt, _a.set(0, 62, 60).applyMatrix4(kraken.root.matrixWorld), 2.2);
        this.shove();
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
    if (this.stage === 'thaw' || this.stage === 'ride' || this.breaker.on) this.breaker.update(dt, s, going);
    pools.update(dt);
    this.dark = damp(this.dark, this.stage === 'duel' && duel.night > 0 ? 1 : 0, duel.night > 0 ? 2.6 : 1.3, dt);
    const u = field.air.u;
    u.uFree.value.set(this.free, this.dark * (1 - this.free), 0, 0);
    u.uWind.value.w *= 1 - this.free;
    this.show(dt);
  }
  private show(dt: number) {
    const { crowned, arms, duel } = this;
    arms.limbs.forEach((l, i) => {
      if (l.mark.alive) crowned.show(i, dt, l.mark.pos, _q.setFromUnitVectors(UP, _a.subVectors(this.game.camera.position, l.mark.pos).normalize()), ARM.size, l.mark.hp / ARM.hp, l.mark.hit);
      else crowned.hide(i);
    });
    duel.marks.forEach((m, i) => {
      if (m.alive) crowned.show(4 + i, dt, m.pos, duel.ways[i], DUEL.size * smooth(0, 0.3, DUEL.open - duel.open + 0.1), m.hp / DUEL.hp, m.hit);
      else crowned.hide(4 + i);
    });
  }
  /** The ice gives way to it wherever it goes. */
  private shove() {
    const { field, kraken, rubble } = this.to;
    field.arena.set(kraken.at.x, SEA, kraken.at.z);
    for (const b of field.ice.blocks) {
      if (!b.on || b.broken || Math.hypot(b.mid.x - kraken.at.x, b.mid.z - kraken.at.z) > HOLE * 0.72) continue;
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
    kraken.bulk = lerp(1, FREE, smooth(2.5, THAW.swim, at));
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
    // it goes down, and comes along
    if (at > THAW.dive - 1.6) kraken.low = damp(kraken.low, 1.8, 1.6, dt);
    if (passed(THAW.swim)) {
      kraken.loose = true;
      kraken.low = 0;
      kraken.at.y = SEA - 60;
      kraken.way.set(0, 0, -1);
    }
    if (kraken.loose) kraken.at.z -= 60 * dt;
    if (passed(THAW.swim - 0.7)) {
      to.spray(kraken.at, 60, 60, 60);
      game.audio.icePlunge(true);
    }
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
    this.watch(dt, at < THAW.loose - 1.2 ? _a.copy(kraken.at).setY(SEA + 60) : this.breaker.gap > 470 ? _a.set(60, SEA + 75, s.pos.z + 700) : _a.set(s.pos.x * 0.5, SEA + 45, s.pos.z - 200), this.breaker.gap > 470 ? 1.3 : 2.4);
    if (this.breaker.riding) this.go('ride');
  }
  private ride(dt: number, going: boolean) {
    const { game, to, breaker } = this,
      { skiff: s } = game,
      { field, kraken } = to,
      here = along(s.pos.z);
    // it swims along, in the wall of it, and looks in
    const last = smooth(RIDE.end - 900, RIDE.end - 350, here), // in the end it goes ahead, low, and leaps where whoever follows can see it
      on = here + lerp(88 + 34 * Math.sin(this.at * 0.5), 74, last) + 0.6 * clamp(-s.vel.z, 0, 130),
      c = breaker.middle(on, _a),
      up = lerp(0.3 + 0.32 * Math.sin(this.at * 0.43), -0.1, last);
    _b.set(c.x + Math.cos(up) * lerp(86, 52, last), Math.max(SEA - 30, c.y + Math.sin(up) * 66), c.z);
    this.eye(dt, 1.3);
    kraken.way.lerp(_c.subVectors(_b, kraken.at).normalize().add(_d.set(0, 0, -1.2)).normalize(), 1 - Math.exp(-2 * dt));
    kraken.at.lerp(_b, 1 - Math.exp(-1.6 * dt));
    kraken.skin.z = damp(kraken.skin.z, 0.7, 1, dt);
    this.free = 1;
    field.sink(9);
    game.rig.hold(0.05 + 0.10 * smooth(90, 20, breaker.gap));
    if (going) {
      this.floes(here);
      this.watch(dt, breaker.middle(here + 150, _a), 1.6);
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
  /** It swims with its eyes up, and as far as `k` says turned to the ship. */
  private eye(dt: number, k: number) {
    const { kraken } = this.to;
    _d.subVectors(this.game.skiff.pos, kraken.at).normalize().multiplyScalar(k).add(UP);
    kraken.face.lerp(_d.normalize(), 1 - Math.exp(-1.8 * dt)).normalize();
  }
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
    const a = Math.atan2(kraken.at.x - ROUND.x, START - ROUND.s - kraken.at.z) + 0.26,
      // now and then it comes up, and has a look round
      up = smooth(0.35, 0.95, Math.sin(t * 0.17 + 1)),
      was = kraken.at.y;
    _b.set(ROUND.x + Math.sin(a) * ROUND.r, 0, START - ROUND.s - Math.cos(a) * ROUND.r);
    _c.subVectors(_b, kraken.at).setY(0);
    const d = _c.length();
    _c.normalize();
    const bed = Math.max(sand(kraken.at.x + _c.x * 40, kraken.at.z + _c.z * 40), sand(kraken.at.x, kraken.at.z)),
      deep = Math.max(bed + 24, SEA - 42 + 34 * up);
    _c.y = clamp((deep - kraken.at.y) * 0.03, was > SEA + 20 ? -1.6 : -0.5, 0.5);
    kraken.way.lerp(_c, 1 - Math.exp(-(was > SEA + 20 ? 1.9 : 0.9) * dt)).normalize();
    kraken.at.addScaledVector(kraken.way, (was > SEA + 20 ? 52 : Math.min(30, 13 + Math.max(0, d - 70) * 0.14)) * dt);
    if (was > SEA && kraken.at.y <= SEA && t < 30) {
      this.to.spray(kraken.at, 70, 46, 60);
      this.game.audio.icePlunge(true);
    }
    kraken.skin.z = 0.25 + 0.2 * Math.sin(t * 0.6);
    kraken.lids = 0.7;
  }
  /** Brings the view round to something, for whoever isn't turning it themselves. */
  private watch(dt: number, p: THREE.Vector3, rate: number) {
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
    return this.arms.marks.includes(m) ? this.arms.hurt(m, n) : this.duel.hurt(m, n);
  }
  owns(m: SandMark) {
    return this.marks.includes(m);
  }
  blown(at: THREE.Vector3, R: number) {
    if (this.stage === 'arms') this.arms.blown(at, R);
  }
  /** A shot has ended on something solid: in the wave that may be ice. */
  chip(x: number, y: number, z: number) {
    if (this.stage === 'duel') this.duel.chip();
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
    return this.stage === 'duel' && this.duel.let(true);
  }
  /** What tells somebody who is stuck what to do. */
  get hint() {
    if (this.duel.held > 1.2) return `${this.game.skiff.st.trickName} to break free`;
    return '';
  }
}
/** How large the octopus is without the void, to what it was with it. */
const FREE = 0.44;
/** As wide as the sea. */
const FLOOD = 9000;
const UP = V(0, 1, 0),
  _a = V(),
  _b = V(),
  _c = V(),
  _d = V(),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler();
