/* SKYHENGE GUARDIANS / sand.ts
   Sandhenge: so far only the way in, a race through a ruined canyon against three raiders, with swarms coming down out of the storm.
   It stands far to the south of everything else, like the lava tunnel, and `has` hands every question about solid ground over to it
   while you are there. The canyon itself is in gorge.ts, and what flies in it with you is in raiders.ts. */
import * as THREE from 'three';
import { TAU, clamp, fmtTime, rand, smooth } from './config';
import { AGAIN, DARTS, GATE, Gorge, START } from './gorge';
import { Raiders, fill } from './raiders';
import { M, PropBatch, box, weld } from './world';
import type { AudioEngine } from './audio';
import type { GameManager } from './main';
import type { PlayerSkiff } from './entities';
import type { Prop, VFXPool, WorldBuilder } from './world';
import type { SandMark } from './types';

const SOUTH = 2000, // everything past this belongs to it
  COUNT = 3.2, // seconds before the start: a lamp a second
  REACH = 7.2; // how near an arrow you have to pass
const ORDER = ['1st', '2nd', '3rd', '4th'] as const;

export class Sandhenge {
  on = false;
  readonly gorge = new Gorge();
  readonly raiders: Raiders;
  /** Counting down, racing, or through the gate. */
  state: 'grid' | 'race' | 'done' = 'grid';
  /** Seconds since the start, or to it while that is below 0. */
  t = 0;
  place = 1;
  /** How many arrows in a row have been caught. */
  chain = 0;
  /** The canyon's own top is what stops a ship here. */
  readonly lid = 1e4;
  private readonly darts: { o: Prop; s: number; a: number; b: number; been: boolean }[];
  private readonly lamps: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[];
  private away: THREE.Object3D[] = [];
  private hitT = 0;
  private towT = 0;
  private seen = 1;
  private dustT = 0;

  constructor(
    private readonly world: WorldBuilder,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
  ) {
    const g = this.gorge;
    g.root.visible = false;
    world.scene.add(g.root);
    this.raiders = new Raiders(g, world.scene, fx, audio);
    // an arrow: three chevrons, one behind the other
    const bar = (k: 1 | -1, z: number) => [box(4.6, 0.75, 0.9), M(k * 1.55, 0, z + 0.95, 0, k * -0.72)] as const,
      arrows = new PropBatch(world.scene, weld([-3.4, 0, 3.4].flatMap(z => [bar(1, z), bar(-1, z)])), new THREE.MeshBasicMaterial(), DARTS.length, { tint: true });
    this.darts = DARTS.map(([s, a, b]) => {
      const o = arrows.add();
      g.place(s, a, b, o.position);
      o.rotation.set(Math.atan(g.at(s).slope) + 0.85, g.at(s).yaw, 0, 'YXZ');
      o.visible = false;
      return { o, s, a, b, been: false };
    });
    this.lamps = [-1, 0, 1].map(k => {
      const o = new THREE.Mesh(new THREE.OctahedronGeometry(2.1, 0), new THREE.MeshBasicMaterial());
      g.place(START + 44, k * 7.5, 15, o.position);
      g.root.add(o);
      return o;
    });
    g.onFall = (p, down) => {
      if (!down) return this.audio.crumble();
      this.audio.slam(p.x, p.z);
      for (let i = 0; i < 26; i++) fx.puff(p.x + rand(-7, 7), p.y + rand(-6, 6), p.z + rand(-7, 7), rand(-10, 10), rand(-4, 10), rand(-10, 10), rand(0.5, 1.1), rand(1, 2.6), 0.86, 0.58, 0.32);
      for (let i = 0; i < 12; i++) fx.shard(p.x, p.y, p.z, rand(-18, 18), rand(0, 18), rand(-18, 18), rand(0.8, 1.6), rand(0.5, 1.4), 0.7, 0.5, 0.32);
    };
  }
  get marks() {
    return this.raiders.marks;
  }

  /* ---------- the questions the world hands over ---------- */
  has(z: number) {
    return this.on && z > SOUTH;
  }
  height(x: number, z: number) {
    return this.gorge.height(x, z);
  }

  /* ---------- coming and going ---------- */
  begin(k: PlayerSkiff) {
    const g = this.gorge;
    this.on = g.root.visible = true;
    this.state = 'grid';
    this.t = -COUNT;
    this.place = this.seen = 1;
    this.chain = this.hitT = this.towT = 0;
    g.reset();
    g.again.visible = false;
    this.raiders.reset(START);
    for (const d of this.darts) {
      d.o.visible = true;
      d.been = false;
    }
    for (const l of this.lamps) l.visible = true;
    const p = g.place(START, 0, 9, new THREE.Vector3());
    k.reset(p.x, p.z, g.at(START).yaw);
    k.pos.y = k.mark.y = p.y;
    // nothing of the rest of the world can be seen from here
    if (!this.away.length) this.away = this.world.outside.filter(o => o.visible && o !== this.world.dome);
    for (const o of this.away) o.visible = false;
    this.world.desert(true);
  }
  end() {
    if (!this.on) return;
    this.on = this.gorge.root.visible = false;
    this.raiders.end();
    for (const d of this.darts) d.o.visible = false;
    for (const o of this.away) o.visible = true;
    this.away.length = 0;
    this.world.desert(false);
  }
  /** The line at the top of the screen. */
  sign() {
    if (this.state === 'grid') return 'Race the raiders to the gate';
    if (this.state === 'race') return `${ORDER[this.place - 1]} of 4`;
    return `${ORDER[this.place - 1]} in ${fmtTime(this.t)}. Fly through the ring to race again`;
  }
  strike(c: SandMark, dmg: number, game: GameManager) {
    return this.raiders.strike(c, dmg, game);
  }

  /* ---------- the race ---------- */
  update(dt: number, game: GameManager) {
    if (!this.on) return;
    const g = this.gorge,
      s = game.skiff,
      was = this.t;
    if (this.state !== 'done') this.t += dt;
    if (this.state === 'grid') {
      for (const i of [0, 1, 2]) if (was < i - 3 && this.t >= i - 3) this.audio.gong(s.pos.x, s.pos.z, 1.1, 1);
      if (this.t >= 0) {
        this.state = 'race';
        for (const r of this.raiders.list) r.mark.alive = true;
        g.held = false;
        this.audio.gong(s.pos.x, s.pos.z, 0.45, 1);
        this.audio.surge(4);
        s.kick(0.8);
        game.rig.punch(7);
        game.rig.shake(0.35);
      }
    }
    this.lamps.forEach((l, i) => {
      const on = this.t >= i - 3;
      l.material.color.setRGB(...((this.t >= 0 ? [0.7, 3.2, 1.2] : on ? [3.4, 1.5, 0.3] : [0.16, 0.1, 0.08]) as [number, number, number]));
      l.rotation.y += dt * 2;
      l.visible = this.t < 2.4;
    });
    g.update(dt, s.pos);
    this.raiders.update(dt, game, this.state !== 'grid', this.state === 'done');
    this.answer(dt, game);
    this.arrows(game);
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
    for (const r of this.raiders.list) if (this.state !== 'grid' && !r.done && !r.wrecked && r.s >= GATE) r.done = Math.max(0.1, this.t);
    if (this.state === 'race') {
      this.place = 1 + this.raiders.list.filter(r => !r.wrecked && r.s > g.s).length;
      if (this.place < this.seen && this.t > 3) this.audio.overtake();
      this.seen = this.place;
      if (g.s >= GATE) this.arrive(game);
    } else if (this.state === 'done' && Math.abs(g.s - AGAIN) < 5 && Math.hypot(g.a, g.b - 17) < 13) return game.goSand();
    // sand blowing off the walls and along the floor
    this.dustT += dt * 26;
    while (this.dustT > 1) {
      this.dustT--;
      const at = g.s + rand(20, 130),
        c = g.at(at),
        low = Math.random() < 0.6,
        p = g.place(at, rand(-0.9, 0.9) * c.w, low ? 0.6 : c.h - rand(2, 12), _p);
      this.fx.puff(p.x, p.y, p.z, rand(6, 16), rand(0, 2), rand(4, 12), rand(0.6, 1.3), rand(0.6, 1.5), 0.9, 0.64, 0.38);
    }
  }
  /** What the canyon says the ship has run into, or found a way through. */
  private answer(dt: number, game: GameManager) {
    const g = this.gorge,
      s = game.skiff,
      { bump, through } = g;
    g.bump = g.through = null;
    this.hitT -= dt;
    if (bump && this.hitT < 0 && this.state === 'race') {
      this.hitT = 0.5;
      const p = s.pos;
      this.chain = 0;
      this.audio.thud(bump === 'stone' ? 0.9 : 0.5);
      game.rig.shake(bump === 'stone' ? 0.5 : 0.25);
      for (let i = 0; i < (bump === 'stone' ? 22 : 9); i++) this.fx.spark(p.x, p.y, p.z, s.vel.x * 0.6 + rand(-14, 14), rand(-4, 16), s.vel.z * 0.6 + rand(-14, 14), rand(0.25, 0.6), rand(0.06, 0.15), 3.6, 2, 0.7, 14, 1);
      if (bump === 'stone') s.damage(6, 0, 0);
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
  private arrows(game: GameManager) {
    const g = this.gorge,
      s = game.skiff,
      now = this.t;
    this.darts.forEach((d, i) => {
      if (d.been || d.s - g.s > 420) {
        d.o.visible = false;
        return;
      }
      d.o.visible = true;
      const k = 0.75 + 0.35 * Math.sin(now * 7 - i);
      d.o.tint.setRGB(3.1 * k, 1.75 * k, 0.32 * k);
      if (g.s < d.s - 3) return;
      d.been = true;
      if (this.state !== 'race' || g.s > d.s + 14) return;
      if (Math.hypot(d.a - g.a, d.b - g.b) > REACH) {
        this.chain = 0;
        return;
      }
      this.chain++;
      fill(s, 0.16);
      s.kick(clamp(0.45 + this.chain * 0.05, 0, 0.9));
      this.audio.surge(this.chain);
      game.rig.punch(4);
      const p = d.o.position;
      for (let j = 0; j < 20; j++) {
        const a = (j / 20) * TAU;
        this.fx.spark(p.x, p.y, p.z, s.vel.x * 0.8 + Math.cos(a) * 16, s.vel.y * 0.8 + Math.sin(a) * 16, s.vel.z * 0.8, rand(0.25, 0.5), 0.13, 3.2, 1.9, 0.4, 0, 1);
      }
    });
  }
  private arrive(game: GameManager) {
    const s = game.skiff;
    this.state = 'done';
    this.place = 1 + this.raiders.list.filter(r => r.done && !r.wrecked).length;
    this.gorge.again.visible = true;
    this.raiders.calm();
    game.hud.call(`${ORDER[this.place - 1].toUpperCase()} PLACE`, this.place === 1 ? 'hot' : 'flow');
    if (this.place === 1) this.audio.fanfare();
    else this.audio.gong(s.pos.x, s.pos.z, 1.4, 0);
    game.rig.shake(0.4);
    const p = this.gorge.place(GATE, 0, 23, _p);
    for (let i = 0; i < 90; i++) {
      const a = rand(TAU),
        r = rand(4, 22),
        c = Math.cos(a) * r;
      this.fx.spark(p.x + c, p.y + Math.sin(a) * r, p.z, s.vel.x * 0.7 + rand(-14, 14), rand(-6, 20), s.vel.z * 0.7 + rand(-14, 14), rand(0.8, 1.8), rand(0.12, 0.3), 3.4, 2.1, 0.6, 5, 0.6);
    }
  }
  /** How loud the wind is where the ship is, 0 to 1. */
  loud(s: PlayerSkiff) {
    return smooth(20, 95, s.speed);
  }
}
const _p = new THREE.Vector3();
