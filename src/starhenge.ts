/* SKYHENGE GUARDIANS / starhenge.ts
   Starhenge, as a world: so far, two worlds to swing round, the rivers between them, and the pikes that hunt there. The place itself is in
   deep.ts, how a ship flies round something in orbit.ts, and the pikes in pikes.ts. */
import * as THREE from 'three';
import { CFG, LOOK, TAU, clamp, damp, rand, smooth } from './config';
import { Deep, GIANT, MOON, ORBS } from './deep';
import { ORBIT } from './orbit';
import { Pikes } from './pikes';
import { PAY } from './upgrades';
import type { Account, Entry, Land } from './lands';
import type { GameManager } from './main';
import type { Ribbons } from './salvo';
import type { Target } from './types';

const V = () => new THREE.Vector3(),
  _a = V(),
  _b = V();

export class Starhenge implements Land {
  readonly id = 'starhenge';
  readonly timed = false;
  readonly far = true;
  readonly deep: Deep;
  readonly pikes: Pikes;
  /** Lights flown through one after another, and seconds left to reach the next. */
  private chain = 0;
  private chainT = 0;
  /** What the player has done so far, which is what the line at the top goes by. */
  private swung = false;
  private flung = false;
  private rode = 0;
  private shut = { near: 0.3, far: 1800 };

  constructor(private readonly game: GameManager) {
    const { world, scene, renderer } = game;
    this.deep = world.deep = new Deep(world, renderer);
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
  }
  get marks() {
    return this.pikes.marks;
  }
  get clock() {
    return this.game.elapsed;
  }
  get fallen() {
    return GIANT.at;
  }
  readonly bar = [0, 0, false] as const;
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
    this.chain = this.chainT = this.rode = 0;
    this.swung = this.flung = false;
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
    const { camera } = this.game;
    this.deep.end();
    this.pikes.begin();
    Object.assign(camera, this.shut);
    camera.updateProjectionMatrix();
  }
  update(dt: number, them: number, playing: boolean) {
    const { game, deep } = this,
      { orbit, current } = deep,
      { rig, inp, skiff: s } = game;
    deep.feel(s.pos);
    deep.update(dt, game.camera.position, s.vel);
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
      const rock = s.dead || s.phased ? undefined : deep.rock(s.pos);
      if (rock) {
        _a.subVectors(s.pos, rock.at);
        const d = _a.length() || 1;
        _a.divideScalar(d);
        game.shove(_a.x, _a.y, _a.z, rock.r + 1.6 - d, 0.2);
      }
      if (orbit.swung > 1.6) this.swung = true;
      if (current.deep > 0.5) {
        this.rode += dt;
        s.boost = Math.min(s.st.cell, s.boost + dt * 0.35);
      }
    }
    this.pikes.update(them, s, playing);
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
    this.flung = true;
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
  struck(c: Target, dmg: number, by: 'shot' | 'bomb' | 'return') {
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
  sign() {
    const { orbit, at, current, streams } = this.deep,
      { near } = orbit;
    if (near && near !== MOON) {
      // the river that leads off this world, once its mouth is close ahead
      const s = streams[near === GIANT ? 0 : 1],
        mouth = s.at[0].distanceTo(this.game.skiff.pos) < 420 || (at.stream === (near === GIANT ? 0 : 1) && at.u < 0.3 && current.deep > 0.2);
      if (mouth) return this.flung ? '' : 'Point along the river, away from the planet, to be thrown out';
      if (!this.swung) return 'Fly through the lights, low round the planet, to speed up';
    }
    if (this.pikes.left) return 'Shoot the pikes';
    return near || current.deep > 0.2 || this.swung ? '' : 'Follow the river of stars';
  }
  warning() {
    return '';
  }
  account(_won: boolean): Account {
    return { head: 'Skiff lost', say: 'Roll when a pike darts, and it breaks its teeth on you.', rows: [['Pikes shot', this.pikes.beaten]], legs: {} };
  }
  lens(at: THREE.Vector3) {
    for (const o of ORBS) {
      const d = at.distanceTo(o.at);
      if (d < o.R + 2) at.sub(o.at).setLength(o.R + 2).add(o.at);
    }
  }
}
