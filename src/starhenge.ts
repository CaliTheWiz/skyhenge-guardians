/* SKYHENGE GUARDIANS / starhenge.ts
   Starhenge, as a world: so far, two worlds to swing round, the rivers between them, and the pikes that hunt there. The place itself is in
   deep.ts, how a ship flies round something in orbit.ts, and the pikes in pikes.ts. */
import * as THREE from 'three';
import { CFG, LOOK, TAU, clamp, damp, rand, smooth } from './config';
import { Deep, GIANT, ORBS, POLE } from './deep';
import { Hunt } from './hunt';
import { Joining } from './joining';
import { ORBIT } from './orbit';
import { Pikes } from './pikes';
import { PAY } from './upgrades';
import type { Account, Entry, Land } from './lands';
import type { GameManager } from './main';
import type { Making } from './making';
import type { Ribbons } from './salvo';
import type { Target } from './types';

/** Whose creature is on the rock in the sun. */
const WINS = 'phantom';
const V = () => new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  _a = V(),
  _b = V(),
  _near = { z: 0, x: 0, y: 0, deep: 0, bone: 0, off: V() };

export class Starhenge implements Land {
  readonly id = 'starhenge';
  readonly timed = false;
  readonly far = true;
  readonly deep: Deep;
  readonly pikes: Pikes;
  readonly hunt: Hunt;
  /** Lights flown through one after another, and seconds left to reach the next. */
  private chain = 0;
  private chainT = 0;
  /** Seconds far from the river and from every world. */
  private adrift = 0;
  private shut = { near: 0.3, far: 1800 };
  /** Seconds to the next knock of ice, and to the next breath of the sun. */
  private iceT = 0;
  private songT = 0;
  readonly marks: readonly Target[];

  constructor(private readonly game: GameManager) {
    const { world, scene, renderer } = game;
    this.deep = world.deep = new Deep(world, renderer, game.fx, () => game.skiff.twin(WINS), new Joining(game));
    this.pikes = new Pikes(this.deep.root, this.deep.way(), this.deep.orbit);
    game.ahead(scene);
    const { orbit } = this.deep;
    orbit.onFling = k => this.thrown(k);
    orbit.onTouch = (n, hard) => {
      if (hard < 6) return;
      game.rig.shake(clamp(hard / 60, 0.1, 0.5));
      game.audio.thud(0.5);
      if (hard > 34) game.skiff.damage(8, n.x, n.z);
    };
    this.pikes.onAim = p => game.audio.lockOn(p.x, p.z);
    this.pikes.onDart = p => game.audio.dart(p.x, p.z);
    this.pikes.onBite = (_p, way) => this.bitten(way);
    const { sun, airs, whale } = this.deep,
      hunt = (this.hunt = new Hunt(whale, GIANT, POLE, game.audio));
    this.deep.root.add(hunt.root);
    this.marks = [...this.pikes.marks, ...sun.marks, ...hunt.marks];
    orbit.lure = sun.heart;
    /** How far off, and to which side. */
    const heard = (p: THREE.Vector3) => {
      const d = p.distanceTo(game.skiff.pos);
      return [d, clamp(_a.subVectors(p, game.camera.position).applyQuaternion(_q.copy(game.camera.quaternion).invert()).x / d, -0.8, 0.8)] as const;
    };
    airs.onBolt = p => {
      const [d, pan] = heard(p);
      game.audio.rumble(clamp(1.15 - d / 480, 0.15, 1), pan, d / 700);
    };
    whale.onCall = p => {
      const [d, pan] = heard(p);
      game.audio.leviathan(clamp(1.4 - d / 1400, 0.3, 1), pan);
    };
    whale.onBurst = (p, hard) => {
      const [d, pan] = heard(p),
        k = clamp(1.3 - d / 1300, 0, 1) * hard;
      game.audio.breach(k, pan);
      if (k > 0.1) game.rig.shake(0.15 + 0.7 * k);
    };
    hunt.onStart = () => game.boss('The Void Whale');
    hunt.onHurt = (way, much) => this.bashed(way, much);
    hunt.onSlam = p => {
      const [d, pan] = heard(p);
      game.audio.breach(clamp(1.4 - d / 1000, 0.2, 1), pan);
      game.rig.shake(clamp(1.1 - d / 900, 0.15, 0.9));
      airs.volume.wakes.hole(p, 95, 130);
    };
    hunt.onBreak = (p, left) => {
      game.fx.flash(p.x, p.y, p.z, 60, 0.45, 2.6, 0.9, 2.4);
      game.fx.shock(p.x, p.y, p.z, 60, 0.7, 2.2, 0.7, 2.4, false);
      this.burst(p, 80, 90, [2.6, 0.9, 2.2], 0.6, 2.4);
      this.burst(p, 50, 50, [2.6, 1.7, 0.7], 0.6, 2);
      game.audio.splinter(p.x, p.z);
      game.audio.leviathan(left ? 0.6 : 1, 0);
      game.wave(p, 1);
      game.rig.shake(0.5);
      game.hitstop = CFG.hitstop;
      game.addFlow(1);
      game.earn(500);
      game.fuel();
      if (!left) game.boss(null);
    };
    sun.onBreak = (p, left) => {
      game.fx.flash(p.x, p.y, p.z, 26, 0.35, 1.6, 0.9, 3);
      game.fx.shock(p.x, p.y, p.z, 24, 0.6, 1.4, 0.8, 2.8, false);
      this.burst(p, 40, 46, [1.5, 0.8, 2.9]);
      game.audio.splinter(p.x, p.z);
      game.wave(p, 0.8);
      game.rig.shake(left ? 0.3 : 0.6);
      game.hitstop = CFG.hitstop;
      if (left) return;
      const { x, y, z } = sun.heart;
      game.fx.flash(x, y, z, 48, 0.5, 2.4, 1.7, 3);
      game.fx.shock(x, y, z, 90, 1.1, 1.8, 1.1, 2.8, false);
      this.burst(sun.heart, 90, 80, [2.4, 1.6, 2.2]);
      game.audio.riven(x, z, 1.2);
      game.rig.punch(8);
    };
    sun.onTake = () => {
      // it is won at once, whatever becomes of the ship while it comes
      game.locker.earn(WINS);
    };
  }
  // In one piece so far: while there is no way in from home, nobody sees it wait
  static *make(game: GameManager): Making<Starhenge> {
    return new Starhenge(game);
  }
  get clock() {
    return this.game.elapsed;
  }
  get fallen() {
    return GIANT.at;
  }
  get bar(): Land['bar'] {
    return [this.hunt.health, 3 - this.hunt.act, false];
  }
  get tune(): Land['tune'] {
    return ['race', this.pikes.left ? 0.7 : 0.4];
  }
  /** Down the river toward the great world, with all of it ahead. */
  enter(_how: Entry) {
    const { game, deep } = this,
      { skiff, camera } = game,
      s = deep.streams[1],
      from = 0.7;
    game.bay.pickups.clear(() => true);
    game.eclipse = game.eclipseTo = 0;
    this.shut = { near: camera.near, far: camera.far };
    camera.far = 9000;
    camera.updateProjectionMatrix();
    deep.begin();
    this.pikes.begin();
    deep.sun.clear(!game.locker.has(WINS));
    this.iceT = this.songT = 0;
    this.hunt.begin();
    game.boss(null);
    game.mist.big = 2.3;
    game.mist.near = 0.22;
    this.chain = this.chainT = this.adrift = 0;
    s.spot(from, 0, 6, _a);
    s.spot(from + 0.1, 0, 0, _b).sub(_a).normalize();
    skiff.reset(_a.x, _a.z, Math.atan2(-_b.x, -_b.z));
    skiff.pos.copy(_a);
    skiff.mark.copy(_a);
    game.haze = 1;
    document.body.classList.add('home'); // no clock: the line at the top says what to do
    return Math.asin(clamp(_b.y, -1, 1));
  }
  end() {
    const { camera, mist } = this.game;
    mist.big = mist.near = 1;
    mist.tint.setRGB(1, 1, 1);
    this.deep.end();
    this.game.boss(null);
    this.pikes.begin();
    Object.assign(camera, this.shut);
    camera.updateProjectionMatrix();
  }
  update(dt: number, them: number, playing: boolean) {
    const { game, deep } = this,
      { orbit, current } = deep,
      { rig, inp, skiff: s } = game;
    deep.feel(s.pos);
    deep.sun.awake = playing && !s.dead;
    const now = deep.update(dt, game.camera.position, s.pos, s.vel);
    if (now.met && playing) {
      game.audio.whoosh(0.8);
      game.rig.punch(3);
    }
    if (playing && !s.dead) this.touches(dt, now.pierced);
    if (playing) rig.hold(deep.airs.heat * 0.3);
    if (playing) {
      const yaw = inp.yaw,
        d = rig.pitch - inp.pitch;
      let to = orbit.level(yaw, inp.pitch, dt);
      // falling at a world nose first, the nose comes up before the ground does
      if (orbit.near && s.fwd > 20) {
        const { R, reach } = orbit.near,
          low = -0.1 - 1.32 * smooth(reach * 0.05, reach * 0.7, orbit.high) * smooth(R * 3, 0, s.speed * 2);
        if (to < low) to = damp(to, low, 3.2 * orbit.held, dt);
      }
      inp.pitch = clamp(to, LOOK.down, LOOK.up);
      rig.pitch = clamp(to + d, LOOK.down, LOOK.up);
      const b = s.dead ? undefined : deep.take(s.pos);
      if (b) this.light(b.at);
      if ((this.chainT -= dt) <= 0) this.chain = 0;
      const rock = s.dead || s.phased ? undefined : (deep.rock(s.pos) ?? deep.sun.rock(s.pos));
      if (rock) {
        _a.subVectors(s.pos, rock.at);
        const d = _a.length() || 1;
        _a.divideScalar(d);
        if ('loose' in rock && rock.loose) {
          deep.knock(rock, s.vel, _a);
          this.burst(rock.at, 14, 22, [0.9, 0.65, 0.5]);
          game.audio.thud(0.25);
          game.rig.shake(0.16);
        } else game.shove(_a.x, _a.y, _a.z, rock.r + 1.6 - d, 0.2);
      }
      this.adrift = orbit.near || current.off < 300 || orbit.lured < Infinity || orbit.homing || deep.sun.off < 1600 ? 0 : this.adrift + dt;
      this.giant(dt);
      if (current.deep > 0.5) s.boost = Math.min(s.st.cell, s.boost + dt * 0.35);
    }
    this.pikes.update(them, s, playing && !this.hunt.begun);
  }
  /** The whale: nothing flies through it. */
  private giant(dt: number) {
    const { game, deep } = this,
      { skiff: s } = game,
      { whale, orbit } = deep;
    const n = whale.near(s.pos, _near);
    this.hunt.update(dt, s, n, orbit.near === GIANT);
    if (s.dead || s.phased) return;
    if (n.deep < -2.5) return;
    // along its skin a ship slides: none of its speed is lost, and nothing breaks
    const speed = s.vel.length(),
      into = -s.vel.dot(n.off);
    s.pos.addScaledVector(n.off, n.deep + 2.5);
    if (into <= 0) return;
    s.vel.addScaledVector(n.off, into + 0.9).setLength(speed * 0.995);
    if (into > 6) s.onScrape(n.off.x, n.off.z, clamp(speed / 160, 0.2, 0.8), clamp(into / 60, 0.1, 0.7));
  }
  /** What the ship does to the place as it goes through it: cloud, ice, and the sun it flies into. */
  private touches(dt: number, pierced: boolean) {
    const { game, deep } = this,
      { skiff: s, mist, audio, fx } = game,
      { airs, ice, sun, orbit } = deep,
      speed = s.vel.length(),
      under = airs.under(s.pos);
    airs.tint(mist.tint, s.pos);
    // over the tops of the clouds
    const skim = smooth(-19, -6, under) * smooth(24, 8, under) * smooth(35, 90, speed);
    if (skim > 0.05) mist.spray(dt, s.pos, s.vel, orbit.up, 44 * skim * fx.density);
    if (pierced) {
      audio.pierce();
      game.rig.punch(4);
      this.burst(s.pos, 40, 34, [1, 0.95, 1.2], 0.94, 0.5);
    }
    if (ice.deep > 0.05 && (this.iceT -= (dt * speed) / 60) < 0) {
      this.iceT = rand(0.05, 0.2) / ice.deep;
      audio.ice(ice.deep);
      const a = rand(TAU);
      for (let i = 0; i < 3; i++) fx.spark(s.pos.x + rand(-5, 5), s.pos.y + rand(-4, 4), s.pos.z + rand(-5, 5), s.vel.x * 0.9 + Math.cos(a) * 14, s.vel.y * 0.9 + rand(-9, 9), s.vel.z * 0.9 + Math.sin(a) * 14, rand(0.3, 0.8), rand(0.04, 0.09), 1, 0.95, 1.2, 0, 1);
    }
    s.boost = Math.min(s.st.cell, s.boost + dt * 0.3 * Math.max(skim, ice.deep));
    if (sun.near.value > 0.24 && (this.songT -= dt) < 0) {
      this.songT = 2.4;
      audio.sunSong((sun.near.value - 0.24) / 0.76);
    }
    // the pikes plough the clouds too
    this.pikes.marks.forEach((m, i) => {
      const u = m.alive ? airs.under(m.pos) : -999;
      airs.volume.wakes.plough(`pike${i}`, m.pos, u > -20 && u < 60 ? clamp(u + 30, 20, 70) : 0, 12);
    });
  }
  private burst(p: THREE.Vector3, n: number, v: number, [r, g, b]: readonly [number, number, number], on = 0, size = 1) {
    const { vel } = this.game.skiff;
    for (let i = 0; i < n; i++) {
      const a = rand(TAU),
        e = rand(-1, 1),
        k = Math.sqrt(1 - e * e) * rand(0.3, 1) * v;
      this.game.fx.spark(p.x, p.y, p.z, vel.x * on + Math.cos(a) * k, vel.y * on + e * v, vel.z * on + Math.sin(a) * k, rand(0.5, 1.2), rand(0.1, 0.28) * size, r, g, b, 0, 1.4);
    }
  }
  cloud(p: THREE.Vector3) {
    return this.deep.thick(p);
  }
  blown(p: THREE.Vector3, R: number) {
    const { airs } = this.deep,
      u = airs.under(p);
    if (u > -R && u < R * 2) airs.volume.wakes.hole(p, clamp(u + R * 1.4, 20, 95), R * 1.1);
  }
  /** Through one of the lights. */
  private light(at: THREE.Vector3) {
    const { game } = this,
      { skiff: s, fx } = game,
      { orbit } = this.deep;
    this.chain++;
    this.chainT = 3;
    orbit.swift = Math.min(ORBIT.most, orbit.swift + 0.05);
    s.boost = Math.min(s.st.cell, s.boost + 0.12);
    s.hull = Math.min(s.st.hull, s.hull + 2);
    game.audio.chime(Math.min(this.chain - 1, 7));
    game.earn(50);
    for (let i = 0; i < 16; i++) {
      const v = 0.75 + rand(0.3);
      fx.spark(at.x, at.y, at.z, s.vel.x * v + rand(-24, 24), s.vel.y * v + rand(-24, 24), s.vel.z * v + rand(-24, 24), rand(0.3, 0.6), 0.12, 3, 1.9, 0.6, 0, 1.4);
    }
  }
  /** Out of a swing, faster than it went in. */
  private thrown(k: number) {
    const { game } = this;
    if (k < 0.2) return;
    game.audio.whoosh(0.4 + 0.6 * k);
    game.rig.punch(4 + 8 * k);
    game.skiff.kick(k);
    game.wave(game.skiff.pos, 0.3 + 0.5 * k);
    game.addFlow(1);
  }
  private bitten(way: THREE.Vector3) {
    const { game } = this,
      s = game.skiff;
    if (s.phased || s.safe > 0 || game.plated(way) || !s.damage(12, way.x, way.z)) return true;
    s.vel.addScaledVector(way, 30);
    this.deep.orbit.swift = 1 + (this.deep.orbit.swift - 1) * 0.7;
    game.audio.zap();
    game.rig.shake(0.5);
    return true;
  }
  /** Something of the whale's meets the ship. With nothing behind it it only pushes. */
  private bashed(way: THREE.Vector3, much: number) {
    const { game } = this,
      s = game.skiff;
    if (s.phased || s.safe > 0 || (much && (game.plated(way) || !s.damage(much, way.x, way.z)))) return;
    s.vel.addScaledVector(way, much ? 45 : 25);
    if (!much) return;
    this.deep.orbit.swift = 1 + (this.deep.orbit.swift - 1) * 0.8;
    game.audio.thud(0.8);
    game.rig.shake(0.6);
  }
  struck(c: Target, dmg: number, by: 'shot' | 'bomb' | 'return') {
    if (c.kind === 'sand' && c.role === 'boss' && this.deep.sun.marks.includes(c)) return this.deep.sun.hurt(c, by === 'bomb' ? dmg * 14 : dmg) && c.hp <= 0;
    if (c.kind === 'sand' && this.hunt.marks.includes(c)) return this.hunt.hurt(c, by === 'bomb' ? dmg * 14 : dmg);
    if (c.kind !== 'sand' || !this.pikes.hurt(c, by === 'bomb' ? dmg * 14 : dmg)) return false;
    const { game } = this,
      { x, y, z } = c.pos;
    game.fx.blast(x, y, z, c.vel.x * 0.3, c.vel.z * 0.3);
    game.fx.flash(x, y, z, 15, 0.22, 3, 0.8, 1.8);
    game.fx.shock(x, y, z, 16, 0.45, 2.6, 0.6, 1.5, false);
    for (let i = 0; i < 24; i++) {
      const a = rand(TAU),
        e = rand(-1, 1),
        r = Math.sqrt(1 - e * e) * rand(10, 40);
      game.fx.spark(x, y, z, c.vel.x * 0.5 + Math.cos(a) * r, c.vel.y * 0.5 + e * 30, c.vel.z * 0.5 + Math.sin(a) * r, rand(0.4, 0.9), rand(0.1, 0.22), 2.6, 0.7, 1.7, 0, 1.6);
    }
    game.audio.boom(x, z);
    this.blown(c.pos, 30);
    game.wave(c.pos, 0.6);
    game.hitstop = CFG.hitstop;
    game.rig.shake(0.3);
    game.addFlow(1);
    game.earn(200);
    game.fuel();
    game.pay(PAY.flanker, c.pos);
    return true;
  }
  trails(r: Ribbons) {
    this.pikes.trails(r, this.game.skiff);
  }
  restart(): Entry {
    return {};
  }
  /** Only for whoever is truly lost: far from the river and from every world for a while. */
  sign() {
    return this.adrift > 8 ? 'Follow the river of stars' : '';
  }
  wind() {
    return this.deep.airs.deep * 0.09 + this.deep.airs.heat * 0.16;
  }
  warning() {
    return '';
  }
  account(_won: boolean): Account {
    return { head: 'Skiff lost', say: 'Roll as a pike darts at you to stun it.', rows: [['Pikes shot', this.pikes.beaten]] };
  }
  lens(at: THREE.Vector3) {
    for (const o of ORBS) {
      const d = at.distanceTo(o.at);
      const least = o.R - (o.give ?? 0) + 2;
      if (d < least) at.sub(o.at).setLength(least).add(o.at);
    }
  }
}
