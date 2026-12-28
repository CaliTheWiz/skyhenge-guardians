/* SKYHENGE GUARDIANS / ninetail.ts
   The fight in the broken wood. The fox fights with what the Shard does: it throws pieces of itself, bursts into a storm, and
   comes apart into three. It is quick and hard to hurt while it has its feet under it, and every way of catching it off them is
   something you do by flying: let its leap go by close enough to feel, send its pieces back, outlast the storm, or find the one
   of the three that is real. Its nine tails are its strength, and go out three at a time. */
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, rand, smooth, wrapAngle } from './config';
import { FOX_GROUND, fox, foxAct, foxMats } from './fox';
import { Foxfire, brush } from './foxfire';
import { WOOD } from './layout';
import { SPLIT } from './salvo';
import { TIME } from './textures';
import type { AudioEngine } from './audio';
import type { PlayerSkiff, SentinelSquad } from './entities';
import type { Fox, FoxAct } from './fox';
import type { Ribbons } from './salvo';
import type { FoxMark } from './types';
import type { Wood } from './wood';
import type { VFXPool } from './world';

const SIZE = 3.7,
  /** The middle of it over its own feet. */
  TALL = -FOX_GROUND * SIZE,
  FULL = 1000,
  ACTS = 3,
  /** What gets through while it is on its guard, and the rest of the time. */
  GUARD = 0.18,
  /** Hurt this much in one fall, it has its wits about it again, and the rest of the time it has is worth less. */
  ENOUGH = 85,
  LEAP = 122, // metres a second in a pounce
  CLOSE = 18, // how near its leap has to pass to throw it off its feet
  HIT = 7.2,
  STORM = 19,
  WAIT = 16, // seconds it sits there before it comes to you
  _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _c = new THREE.Vector3();

export type FoxMove = 'sit' | 'bow' | 'roam' | 'crouch' | 'pounce' | 'land' | 'open' | 'fan' | 'storm' | 'three' | 'howl' | 'lap' | 'yield';
type Attack = 'pounce' | 'fan' | 'storm' | 'three';
/** What it does in each act, over and over. */
const PLAN: readonly (readonly Attack[])[] = [
  ['pounce', 'fan', 'pounce', 'storm'],
  ['three', 'pounce', 'fan', 'storm', 'pounce'],
  ['fan', 'pounce', 'three', 'fan', 'storm', 'pounce'],
];
/** By act: seconds of warning before a leap, how well it judges where you will be, how much a leap that lands hurts, pieces in a fan, and seconds between one attack and the next. */
const PACE = [
  { warn: 0.85, lead: 0.45, bite: 9, fan: 4, rest: 2 },
  { warn: 0.72, lead: 0.6, bite: 11, fan: 5, rest: 1.5 },
  { warn: 0.62, lead: 0.75, bite: 13, fan: 7, rest: 1.1 },
] as const;

/** One fox: the real one or an echo of it. */
class Body {
  readonly root = new THREE.Group();
  readonly fox: Fox;
  readonly act: FoxAct = foxAct();
  readonly pos: THREE.Vector3;
  readonly vel = new THREE.Vector3();
  readonly from = new THREE.Vector3();
  readonly to = new THREE.Vector3();
  yaw = 0;
  /** In a leap of its own out of the ring of three: seconds into it, or below 0 for none. */
  dash = -1;
  struck = false;
  /** It has closed its jaws in this leap already. */
  bit = false;
  readonly rim: { value: THREE.Color };
  constructor(scene: THREE.Scene, readonly mark: FoxMark) {
    const mats = foxMats();
    if (!mark.real) (mats.glow as THREE.MeshBasicMaterial).color.setRGB(0.5, 0.36, 0.8);
    this.rim = mats.rim;
    this.pos = mark.pos as THREE.Vector3;
    this.fox = fox(mats);
    this.fox.hull.dress();
    this.fox.hull.group.visible = true;
    this.root.add(this.fox.hull.group);
    this.root.scale.setScalar(SIZE);
    this.root.visible = false;
    scene.add(this.root);
  }
}

export class Ninetail {
  on = false;
  mode: FoxMove = 'sit';
  hp = FULL;
  act = 0;
  /** What can be shot, the real one first. */
  readonly targets: readonly FoxMark[];
  private readonly all: readonly Body[];
  private readonly me: Body;
  private t = 0;
  private step = 0;
  /** How long it has been open, and for how long it will be. */
  private wide = 0;
  /** What it has lost since it last fell. */
  private took = 0;
  private near = 999;
  private thrown = 0;
  private storm = 0;
  private toll = 0;
  private spin = 0;
  private lapS = 0;
  private lapHurt = 0;
  private pace = 0;
  private trailN = 0;
  private readonly goal = new THREE.Vector3();
  private readonly lap: THREE.CatmullRomCurve3;
  /** Told as things happen: what the game says and does about them is its own business. */
  onMove: (m: FoxMove, first: boolean) => void = () => {};
  onOpen: (why: 'leap' | 'storm' | 'back' | 'found' | 'lap') => void = () => {};
  onTouch: (dmg: number, nx: number, ny: number, nz: number) => boolean = () => false;
  private readonly seen = new Set<FoxMove>();
  /** Its jaws and tails of light, which are bigger than it is. */
  readonly fire: Foxfire;

  constructor(
    scene: THREE.Scene,
    private readonly wood: Wood,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
    private readonly drones: SentinelSquad,
  ) {
    this.targets = [true, false, false].map((real): FoxMark => ({ kind: 'fox', real, pos: new THREE.Vector3(), vel: new THREE.Vector3(), r2: 64, alive: false, sh: 0, hp: 1, hit: 0 }));
    this.all = this.targets.map(m => new Body(scene, m));
    this.me = this.all[0];
    this.fire = new Foxfire(scene);
    this.me.fox.leap.onStep = push => {
      this.me.fox.print(push ? 1.6 : 1.1);
      if (push) this.audio.paw(this.me.pos.x, this.me.pos.z);
    };
    // round the wood from piece to piece, over some and under others
    const at = (i: number, up = 0, out = 1) => {
      const p = wood.pieces[i];
      return new THREE.Vector3(WOOD.x + (p.x - WOOD.x) * out, p.y + TALL + up, WOOD.z + (p.z - WOOD.z) * out);
    };
    this.lap = new THREE.CatmullRomCurve3([at(1), at(7, 2, 0.9), at(2, 26, 0.9), at(3), at(4, 24), at(4, 6, 1.1), at(5), at(6, 30), at(6, 0), new THREE.Vector3(WOOD.x + 30, WOOD.y - 6, WOOD.z + 96), new THREE.Vector3(WOOD.x + 84, WOOD.y + 10, WOOD.z + 66)], true, 'centripetal');
  }

  /** What is left of it, 0 to 1. */
  get health() {
    return clamp(this.hp / FULL, 0, 1);
  }
  get left() {
    return ACTS - this.act;
  }
  /** Off its feet: everything gets through. */
  get open() {
    return this.wide > 0;
  }
  get pos() {
    return this.me.pos;
  }
  /** The line at the top of the screen. */
  get line() {
    if (this.open) return 'It is down. Hit it now';
    const lines: Partial<Record<FoxMove, string>> = {
      sit: 'Fly to the fox in the clearing',
      bow: 'It wants to play',
      three: 'Find the real one',
      storm: 'Stay clear of the storm',
      howl: '',
      lap: 'After it',
      yield: '',
    };
    return lines[this.mode] ?? 'Dodge its leap up close';
  }

  /** From the start, or from an act it was brought to before. */
  begin(act = 0) {
    const p = this.wood.pieces[0],
      b = this.me;
    this.on = true;
    this.hp = (FULL * (ACTS - act)) / ACTS;
    this.act = act;
    this.step = this.wide = this.storm = this.toll = this.thrown = 0;
    this.seen.clear();
    b.pos.set(p.x, this.wood.ground(p.x, p.z, p.y + 9) + TALL, p.z);
    b.vel.set(0, 0, 0);
    b.yaw = Math.PI + 0.55;
    Object.assign(b.act, foxAct());
    this.go(act ? 'bow' : 'sit');
    this.hide();
    b.root.visible = b.mark.alive = true;
  }
  end() {
    this.on = false;
    this.fire.clear();
    this.fire.update(0);
    for (const b of this.all) b.root.visible = b.mark.alive = false;
  }
  private hide() {
    for (const b of this.all.slice(1)) b.root.visible = b.mark.alive = false;
  }
  private go(m: FoxMove) {
    this.mode = m;
    this.t = 0;
    const first = !this.seen.has(m);
    this.seen.add(m);
    if (this.on) this.onMove(m, first);
    if (m === 'pounce') this.me.bit = false;
    if (m === 'storm') this.fire.bud(this.me.pos, 17, 0.62, 0.2); // its tails close over it, and then burst
  }
  private next() {
    this.wide = 0;
    const p = PLAN[this.act];
    this.go('roam');
    this.step = (this.step + 1) % p.length;
  }
  private get plan(): Attack {
    const p = PLAN[this.act];
    return p[(this.step + p.length - 1) % p.length];
  }

  /** Something got to it. Says what came of it. */
  hurt(m: FoxMark, dmg: number, blast = false): 'echo' | 'glance' | 'hit' | 'found' | 'act' | 'dead' {
    const b = this.all.find(q => q.mark === m)!;
    m.hit = 1;
    if (!m.real) {
      m.hp -= dmg;
      if (m.hp <= 0) this.pop(b);
      // with both echoes gone there is nothing left to hide behind
      if (this.mode === 'three' && !this.all.slice(1).some(q => q.mark.alive)) {
        this.trip('found', 4);
        return 'found';
      }
      return 'echo';
    }
    if (this.mode === 'howl' || this.mode === 'yield') return 'glance';
    if (this.mode === 'sit' || this.mode === 'bow') {
      if (this.mode === 'sit') this.go('bow');
      return 'glance';
    }
    const k = this.open ? (this.took > ENOUGH ? 0.4 : 1) : this.mode === 'storm' ? 0.08 : this.mode === 'lap' ? 0.6 : this.mode === 'three' ? 0.6 : blast ? GUARD * 1.6 : GUARD;
    const floor = (FULL * (ACTS - 1 - this.act)) / ACTS;
    this.hp = Math.max(floor, this.hp - dmg * k);
    this.took += dmg * k;
    if (this.hp <= floor) {
      if (this.act === ACTS - 1) {
        this.hide();
        this.go('yield');
        return 'dead';
      }
      this.turn();
      return 'act';
    }
    if (this.mode === 'three' && (this.lapHurt += dmg) > 9) {
      this.trip('found', 5);
      return 'found';
    }
    if (this.mode === 'lap' && (this.lapHurt += dmg * k) > 24) {
      this.trip('lap', 5);
      return 'found';
    }
    return k > 0.5 ? 'hit' : 'glance';
  }
  /** One of its own pieces came back. */
  returned() {
    if (this.mode !== 'howl' && this.mode !== 'yield' && this.mode !== 'storm' && !this.open) this.trip('back', 4.2);
  }
  /** It loses its footing, for some seconds. */
  private trip(why: Parameters<Ninetail['onOpen']>[0], secs: number) {
    const b = this.me;
    for (const e of this.all.slice(1)) if (e.mark.alive) this.pop(e);
    this.wide = secs;
    this.took = 0;
    b.dash = -1;
    b.vel.multiplyScalar(0.55);
    this.go('open');
    this.fx.shock(b.pos.x, b.pos.y, b.pos.z, 26, 0.5, 2, 1.7, 2.4, false);
    this.onOpen(why);
  }
  private pop(b: Body) {
    const { x, y, z } = b.pos;
    b.mark.alive = b.root.visible = false;
    b.dash = -1;
    this.audio.cut(x, z);
    this.fx.flash(x, y, z, 14, 0.2, 1, 0.8, 2);
    for (let i = 0; i < 26; i++) this.fx.spark(x + rand(-4, 4), y + rand(-3, 3), z + rand(-6, 6), rand(-16, 16), rand(-8, 16), rand(-16, 16), rand(0.4, 0.9), rand(0.15, 0.36), 1, 0.7, 2.2, 4, 1.5);
  }
  /** The end of an act: three tails go out, and it runs for it. */
  private turn() {
    this.act++;
    this.step = 0;
    this.wide = 0;
    for (const e of this.all.slice(1)) if (e.mark.alive) this.pop(e);
    for (let k = 0; k < 9; k++) {
      this.me.fox.tip(k, _a);
      this.fx.flash(_a.x, _a.y, _a.z, 6, 0.4, 1.4, 1, 2.4);
      for (let i = 0; i < 8; i++) this.fx.spark(_a.x, _a.y, _a.z, rand(-9, 9), rand(-2, 14), rand(-9, 9), rand(0.8, 1.8), rand(0.16, 0.34), 1.2, 0.9, 2.6, 3, 1);
    }
    this.go('howl');
  }

  update(dt: number, ship: PlayerSkiff, playing: boolean) {
    if (!this.on) return;
    const b = this.me,
      a = b.act,
      s = ship.pos,
      dead = !playing || ship.dead;
    if (dt > 0) {
      this.t += dt;
      this.fire.update(dt);
      this.wide = Math.max(0, this.wide - dt);
      this.toll = Math.max(0, this.toll - dt);
      for (const m of this.targets) m.hit = Math.max(0, m.hit - dt * 6);
      for (const q of this.all) this.rest(q.act);
      const gap = b.pos.distanceTo(s),
        eye = Math.atan2(-(s.x - b.pos.x), -(s.z - b.pos.z));
      a.lost = this.mode === 'yield' ? 0 : this.act * 3;
      if (this.mode !== 'storm') this.storm = Math.max(0, this.storm - dt * 1.3);
      let head = b.yaw,
        quick = 5;
      const watch = () => {
        a.lookX = clamp(wrapAngle(eye - b.yaw), -1.2, 1.2);
        a.lookY = clamp((s.y - b.pos.y) / Math.max(20, gap), -0.5, 0.6);
      };
      switch (this.mode) {
        case 'sit':
          a.sit = gap > 95 ? 1 : 0;
          a.tail = 'fan';
          head = eye;
          quick = 1.6;
          watch();
          if (!dead && (gap < 66 || this.t > WAIT)) this.go('bow');
          break;
        case 'bow':
          a.bow = this.t < 0.9 ? 1 : 0;
          a.crouch = this.t > 0.9 ? 1 : 0;
          a.tail = 'fan';
          head = eye;
          watch();
          if (this.t > 1.15) this.next();
          break;
        case 'roam':
          head = this.roam(dt, ship, dead);
          break;
        case 'crouch': {
          // it stops dead, goes down, and looks at you: then you have this long
          const T = PACE[this.act].warn;
          b.vel.multiplyScalar(Math.exp(-6 * dt));
          b.pos.addScaledVector(b.vel, dt);
          a.crouch = smooth(0, 0.2, this.t);
          a.ears = 1;
          a.loose = 0.5 * smooth(0, T, this.t);
          a.tail = 'strike';
          head = eye;
          quick = 14;
          watch();
          if (this.t > T) {
            const fly = Math.min(gap / LEAP, 0.75);
            b.to.copy(s).addScaledVector(ship.vel, fly * PACE[this.act].lead).sub(b.pos);
            b.vel.copy(b.to).setLength(LEAP);
            this.toll = 0;
            this.near = 999;
            this.lapHurt = clamp(b.to.length() / LEAP + 0.16, 0.3, 0.95); // how long this leap lasts
            this.go('pounce');
          }
          break;
        }
        case 'pounce': {
          b.pos.addScaledVector(b.vel, dt);
          a.air = a.long = a.ears = 1;
          a.climb = clamp((b.vel.y / LEAP) * 1.6, -1.1, 1.1);
          a.tail = 'brush';
          head = Math.atan2(-b.vel.x, -b.vel.z);
          quick = 30;
          this.near = Math.min(this.near, gap);
          this.snap(b, s);
          const hit = !dead && gap < HIT && this.touch(ship, PACE[this.act].bite);
          if (hit) this.go('land');
          else if (this.t > this.lapHurt) this.near < CLOSE && !dead ? this.trip('leap', 5.2) : this.go('land');
          break;
        }
        case 'land':
          b.vel.multiplyScalar(Math.exp(-4 * dt));
          b.pos.addScaledVector(b.vel, dt);
          a.crouch = 1 - smooth(0, 0.4, this.t);
          a.tail = 'flare';
          if (this.t > 0.55) this.next();
          break;
        case 'open':
          // it has lost its feet: it comes apart, shakes itself, and sits there
          b.vel.multiplyScalar(Math.exp(-3.4 * dt));
          b.pos.addScaledVector(b.vel, dt);
          a.loose = 1.5;
          a.over = TAU * (1 - smooth(0, 0.55, this.t)) * (this.t < 0.55 ? 1 : 0);
          a.sit = this.t > 0.6 ? 1 : 0;
          a.shake = this.t > 0.7 && this.t % 1.5 < 0.7 ? 1 : 0;
          a.ears = 1;
          a.tail = 'drift';
          head = eye;
          quick = 1;
          if (dt && Math.random() < dt * 30) this.fx.spark(b.pos.x + rand(-5, 5), b.pos.y + rand(-3, 5), b.pos.z + rand(-5, 5), rand(-3, 3), rand(2, 9), rand(-3, 3), rand(0.5, 1), rand(0.12, 0.26), 2.6, 1.9, 0.7, -2, 1);
          if (!this.wide) this.next();
          break;
        case 'fan':
          head = eye;
          quick = 12;
          this.fan(dt, ship, dead);
          watch();
          break;
        case 'storm': {
          // a storm of its own pieces that rolls after you, and is blind to how it will have to get up again
          const T = 4.4;
          this.storm = Math.min(1, this.storm + dt * 2.4);
          _a.copy(s).sub(b.pos).setLength(this.t < 0.6 || dead ? 0 : 35 + this.act * 4);
          b.vel.lerp(_a, 1 - Math.exp(-1.7 * dt));
          b.pos.addScaledVector(b.vel, dt);
          if (!dead && this.storm > 0.8 && gap < STORM && this.touch(ship, 7, 2.2)) b.vel.copy(s).sub(b.pos).setLength(-46); // it is thrown back, and has to come again
          if (dt) for (let n = 0; n < 3; n++) {
            const w = rand(TAU);
            this.fx.spark(b.pos.x + Math.cos(w) * STORM, b.pos.y + rand(-7, 7), b.pos.z + Math.sin(w) * STORM, -Math.sin(w) * 34, rand(-4, 4), Math.cos(w) * 34, 0.5, rand(0.14, 0.3), 1.1, 0.8, 2.6, 0, 0.5);
          }
          if (this.t > T) this.trip('storm', 4.2);
          break;
        }
        case 'three':
          this.three(dt, ship, dead);
          head = b.yaw;
          break;
        case 'howl':
          // up on its hind legs in the air with its nose to the moon
          b.vel.multiplyScalar(Math.exp(-4 * dt));
          b.pos.addScaledVector(b.vel, dt);
          a.sit = 1;
          a.lookY = 0.9;
          a.loose = 0.6;
          a.tail = 'flare';
          if (this.t > 1.5) {
            this.lapHurt = 0;
            this.pace = 40;
            this.lapS = this.closest();
            this.go('lap');
          }
          break;
        case 'lap':
          head = this.round(dt, gap, dead);
          break;
        case 'yield': {
          // it comes to you, sits, and bows
          _a.set(-Math.sin(ship.yaw), 0, -Math.cos(ship.yaw)).multiplyScalar(26).add(s);
          _a.y = s.y + 1;
          b.pos.lerp(_a, 1 - Math.exp(-1.8 * dt));
          a.sit = this.t < 2.6 ? 1 : 0;
          a.bow = this.t > 2.6 ? 1 : 0;
          a.tail = 'fan';
          head = eye;
          watch();
          break;
        }
      }
      a.storm = this.storm;
      b.yaw += clamp(wrapAngle(head - b.yaw), -quick * dt, quick * dt);
      this.keep(b);
      this.trail(dt);
      if (this.mode !== 'pounce' && this.mode !== 'storm' && !dead && gap < 6.4 && gap > 0.1) this.onTouch(0, (s.x - b.pos.x) / gap, (s.y - b.pos.y) / gap, (s.z - b.pos.z) / gap);
    }
    for (const q of this.all) {
      if (!q.root.visible) continue;
      q.mark.vel.copy(q.vel);
      q.root.position.copy(q.pos);
      q.root.rotation.y = q.yaw;
      q.root.scale.setScalar(SIZE * (1 + (q.mark.real ? this.storm * 0.55 : 0)));
      // white where it is hit, and gold for as long as it is down
      const gold = q.mark.real && this.open ? 0.75 + 0.25 * Math.sin(TIME.value * 9) : 0;
      q.rim.value.setRGB(lerp(0.5, 1.25, gold), lerp(0.34, 0.62, gold), lerp(0.95, 0.1, gold)).addScalar(q.mark.hit * (gold ? 0.22 : 0.2));
      q.fox.act(dt, TIME.value + (q.mark.real ? 0 : 3.7), q.act);
    }
  }
  private rest(a: FoxAct) {
    a.gait = a.rate = a.sit = a.bow = a.shake = a.crouch = a.air = a.climb = a.long = a.tuck = a.hop = a.flip = a.spin = a.over = 0;
    a.lookX = a.lookY = a.ears = a.flung = a.roll = a.yaw = 0;
    a.tail = 'rest';
    a.loose = 0.15;
  }
  /** Its feet stay out of the ground, and all of it inside the wood. */
  private keep(b: Body) {
    const { pos: p } = b,
      dx = p.x - WOOD.x,
      dz = p.z - WOOD.z,
      R = Math.hypot(dx, dz),
      most = WOOD.wall - 12;
    if (R > most) {
      p.x = WOOD.x + (dx / R) * most;
      p.z = WOOD.z + (dz / R) * most;
    }
    const g = this.wood.ground(p.x, p.z, p.y + 3) + TALL;
    if (p.y < g) p.y = Math.min(g, p.y + 1.4);
  }
  /** Jaws of light as long as you are, that shut as it gets to you, or on nothing if you were quick. */
  private snap(b: Body, s: THREE.Vector3) {
    if (b.bit || b.pos.distanceTo(s) > 25) return;
    b.bit = true;
    _c.copy(b.vel).multiplyScalar(0.13).add(b.pos);
    this.fire.snap(_c, Math.atan2(b.vel.x, b.vel.z), b.mark.real ? 9 : 6.5, SPLIT[b.mark.real ? 2 : 1], 0.15, 0.5, 0.25);
    this.audio.nip(_c.x, _c.z);
  }
  /** What it does in lines of light, drawn with everything else that is one. */
  trails(r: Ribbons) {
    if (!this.on) return;
    this.fire.trails(r);
    const t = TIME.value;
    if (this.storm > 0.02) this.fire.whirl(r, this.me.pos, STORM * (0.7 + 0.55 * this.storm), t, smooth(0, 0.6, this.storm), 9 - this.act);
    for (const b of this.all) {
      const go = b.mark.real && this.mode === 'pounce' ? this.t : b.dash >= 0.7 ? b.dash - 0.7 : -1;
      if (!b.mark.alive || go < 0) continue;
      // in a leap every tail it has left is a flame as long again as it is
      _c.copy(b.vel).normalize();
      const many = Math.max(3, 9 - b.act.lost),
        long = 30 * smooth(0, 0.16, go);
      for (let k = 0; k < many; k++) {
        const h = k / (many - 1);
        b.fox.tip([4, 3, 5, 2, 6, 1, 7, 0, 8][k], _a);
        brush(r, _a, _c, long * (0.75 + 0.25 * Math.sin(k * 2.3)), 1.5, (k / many) * TAU, t + k, [lerp(0.1, 1.7, h), lerp(0.75, 0.16, h), lerp(1.7, 0.95, h)], b.mark.real ? 0.85 : 0.5);
      }
    }
  }
  private touch(ship: PlayerSkiff, dmg: number, wait = 1) {
    if (this.toll > 0) return false;
    _c.copy(ship.pos).sub(this.me.pos).normalize();
    const hit = this.onTouch(dmg, _c.x, _c.y, _c.z);
    if (hit) this.toll = wait;
    return hit;
  }
  /** Leaps from place to place on the air until it is somewhere in front of you, and then does the next thing. */
  private roam(dt: number, ship: PlayerSkiff, dead: boolean) {
    const b = this.me,
      s = ship.pos,
      from = this.t - dt <= 0;
    if (from || (this.t > 1.2 && b.pos.distanceTo(this.goal) < 10)) this.pick(ship);
    _a.copy(this.goal).sub(b.pos);
    const far = _a.length(),
      gap = b.pos.distanceTo(s),
      v = clamp(far * 1.7, 16, 62 + this.act * 8 + Math.max(0, gap - 90) * 0.5);
    b.vel.lerp(_a.setLength(v), 1 - Math.exp(-3.4 * dt));
    b.pos.addScaledVector(b.vel, dt);
    this.stride(b, dt);
    if (this.t > PACE[this.act].rest && !dead && gap < 105 && (far < 22 || this.t > PACE[this.act].rest + 1.6)) {
      const m = this.plan;
      if (m === 'three') this.split(ship);
      else this.go(m === 'pounce' ? 'crouch' : m);
      this.thrown = 0;
    }
    return Math.atan2(-b.vel.x, -b.vel.z);
  }
  private stride(b: Body, dt: number) {
    b.fox.leap.run(dt, b.act, 1.45, 1.15);
    b.act.climb = clamp(b.act.climb + b.vel.y / 90, -1.3, 1.3);
    b.act.ears = 0.6;
    b.act.lost = b.mark.real ? this.act * 3 : 0;
  }
  /** Somewhere to be next: ahead of you, to one side or the other, and never all the same height. */
  private pick(ship: PlayerSkiff) {
    const { pos: s, yaw } = ship;
    let best = -1e9;
    for (let i = 0; i < 9; i++) {
      const w = yaw + rand(-0.85, 0.85),
        d = rand(46, 74);
      _b.set(s.x - Math.sin(w) * d, clamp(s.y + rand(-12, 14), WOOD.y - 12, WOOD.y + 78), s.z - Math.cos(w) * d);
      const out = Math.hypot(_b.x - WOOD.x, _b.z - WOOD.z),
        g = this.wood.ground(_b.x, _b.z, _b.y + 14) + TALL,
        firm = g > WOOD.low + 20 && Math.abs(g - _b.y) < 26;
      if (firm) _b.y = g; // on its feet, where there is somewhere to stand
      const good = (firm ? 8 : 0) - Math.max(0, out - 128) * 4 - _b.distanceTo(this.me.pos) * 0.12 + rand(0, 14);
      if (good > best) {
        best = good;
        this.goal.copy(_b);
      }
    }
  }
  /** Its tails go up, and pieces of them come at you one after another, spread across the way you are going. */
  private fan(dt: number, ship: PlayerSkiff, dead: boolean) {
    const b = this.me,
      n = PACE[this.act].fan,
      wind = 0.7;
    b.vel.multiplyScalar(Math.exp(-4 * dt));
    b.pos.addScaledVector(b.vel, dt);
    b.act.tail = this.t < wind ? 'flare' : 'strike';
    b.act.crouch = 0.5 * smooth(0, wind, this.t);
    b.act.loose = 0.5;
    b.act.flung = Math.min(9 - this.act * 3, this.thrown);
    if (!dead && this.thrown < n && this.t > wind + this.thrown * 0.12) {
      const k = this.thrown++,
        side = (k % 2 ? 1 : -1) * Math.ceil(k / 2);
      b.fox.tip([4, 3, 5, 4, 3, 5, 4][k % 7], _a);
      this.drones.intercept(_a, ship, 0, _b);
      _c.copy(_b).sub(_a).normalize();
      _b.x += -_c.z * side * 7.5;
      _b.z += _c.x * side * 7.5;
      _b.y += k % 3 === 2 ? 5 : 0;
      this.drones.launch(_a, _b, b.mark, 8, 'kit');
      this.audio.kits();
      this.fx.flash(_a.x, _a.y, _a.z, 6, 0.14, 1.4, 1, 2.6);
    }
    if (this.t > wind + n * 0.12 + 0.9) this.next();
  }
  /** Bursts, and there are three of it, all round you. */
  private split(ship: PlayerSkiff) {
    const { pos } = this.me;
    this.go('three');
    this.lapHurt = 0;
    this.spin = Math.atan2(pos.x - ship.pos.x, pos.z - ship.pos.z);
    this.fx.flash(pos.x, pos.y, pos.z, 26, 0.35, 1.6, 1.3, 2.4);
    for (const b of this.all) {
      b.dash = -1;
      if (b.mark.real) continue;
      b.pos.copy(pos);
      b.vel.copy(this.me.vel);
      b.yaw = this.me.yaw;
      b.mark.alive = b.root.visible = true;
      b.mark.hp = 9;
      b.fox.leap.t = -0.1;
    }
    // which of them goes where is a throw of the dice
    this.trailN = Math.floor(rand(0, 3));
  }
  private three(dt: number, ship: PlayerSkiff, dead: boolean) {
    const s = ship.pos,
      T = 11;
    this.spin += dt * 0.42;
    this.all.forEach((b, i) => {
      if (!b.mark.alive) return;
      const w = this.spin + ((i + this.trailN) / 3) * TAU,
        turn = 2.4 + ((i + this.trailN * 2) % 3) * 2.6; // each comes at you once, one after another
      if (b.dash < 0) {
        _a.set(s.x + Math.sin(w) * 48, clamp(s.y + Math.sin(this.t * 0.9 + i * 2) * 8, WOOD.low + 14, WOOD.lid - 8), s.z + Math.cos(w) * 48).sub(b.pos);
        b.vel.lerp(_a.multiplyScalar(2.6).clampLength(0, 96), 1 - Math.exp(-5 * dt));
        this.stride(b, dt);
        if (this.t < turn && this.t + dt >= turn && !dead) {
          b.dash = 0;
          this.audio.yip(b.pos.x, b.pos.z);
        }
      } else {
        const was = b.dash;
        b.dash += dt;
        if (b.dash < 0.7) {
          b.vel.multiplyScalar(Math.exp(-7 * dt));
          b.act.crouch = 1;
          b.act.tail = 'strike';
          b.act.loose = 0.6;
        } else {
          if (was < 0.7) {
            b.vel.copy(s).addScaledVector(ship.vel, 0.3).sub(b.pos).setLength(LEAP * 0.9);
            b.struck = b.bit = false;
            this.audio.leap(b.pos.x, b.pos.z);
          }
          b.act.air = b.act.long = b.act.ears = 1;
          b.act.tail = 'brush';
          this.snap(b, s);
          if (!b.struck && !dead && b.pos.distanceTo(s) < HIT) {
            _c.copy(s).sub(b.pos).normalize();
            b.struck = this.onTouch(b.mark.real ? 11 : 6, _c.x, _c.y, _c.z);
          }
          if (b.dash > 1.6) b.dash = -1;
        }
      }
      b.pos.addScaledVector(b.vel, dt);
      const head = b.dash >= 0 && b.dash < 0.7 ? Math.atan2(-(s.x - b.pos.x), -(s.z - b.pos.z)) : Math.atan2(-b.vel.x, -b.vel.z);
      b.yaw += clamp(wrapAngle(head - b.yaw), -9 * dt, 9 * dt);
      if (!b.mark.real) {
        b.act.lost = this.act * 3;
        this.keep(b);
      }
    });
    if (this.t > T) {
      for (const e of this.all.slice(1)) if (e.mark.alive) this.pop(e);
      this.next();
    }
  }
  private closest() {
    let best = 0,
      d = 1e9;
    for (let i = 0; i < 60; i++) {
      const q = this.lap.getPointAt(i / 60, _a).distanceToSquared(this.me.pos);
      if (q < d) {
        d = q;
        best = i / 60;
      }
    }
    return best;
  }
  /** Off round the wood, with you after it. It keeps just ahead, and drops a piece of itself in your way now and then. */
  private round(dt: number, gap: number, dead: boolean) {
    const b = this.me,
      long = this.lap.getLength(),
      want = gap < 42 ? lerp(92, 60, smooth(12, 42, gap)) : lerp(60, 26, smooth(42, 110, gap));
    this.pace = damp(this.pace, want, this.pace > want ? 1.6 : 4, dt);
    this.lapS = (this.lapS + (this.pace * dt) / long) % 1;
    this.lap.getPointAt(this.lapS, _a);
    // onto its line, and then along it
    _b.copy(_a).sub(b.pos);
    b.vel.lerp(_b.multiplyScalar(4).clampLength(0, 110), 1 - Math.exp(-6 * dt));
    b.pos.addScaledVector(b.vel, dt);
    this.stride(b, dt);
    b.act.ears = 1;
    if (this.t > 15 || (dead && this.t > 2)) gap < 70 && !dead ? this.trip('lap', 3.6) : this.next();
    return Math.atan2(-b.vel.x, -b.vel.z);
  }
  /** Light off the ends of its tails. Only the real one has it. */
  private trail(dt: number) {
    const lit = 9 - this.me.act.lost,
      quick = this.mode === 'pounce' || this.mode === 'lap' || this.mode === 'three' || this.mode === 'roam';
    if (this.storm > 0.3) return;
    this.me.root.updateMatrixWorld(true);
    for (let n = (quick ? 95 : 16) * dt + Math.random(); n >= 1; n--) {
      const k = [4, 3, 5, 2, 6, 1, 7, 0, 8][Math.floor(Math.random() * Math.max(3, lit))],
        h = k / 8;
      this.me.fox.tip(k, _a);
      this.fx.spark(_a.x, _a.y, _a.z, rand(-1.4, 1.4), rand(-0.6, 1.4), rand(-1.4, 1.4), quick ? rand(0.8, 1.7) : rand(0.5, 1), rand(0.2, 0.44), lerp(0.3, 2.6, h), lerp(1.9, 0.5, h), 2.4, 0, 1);
    }
  }
}
