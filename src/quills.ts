/* SKYHENGE GUARDIANS / quills.ts
   The Arrow's gun as it is upgraded: two ways to go, each with three levels, and every level flies and looks unlike the one before.
     plume  1  bolts swing out wide and come in from the side, past any plate
            2  they are bent blades, and one that has nothing to hit turns round and comes back once
            3  they are feathers that gather in a ring round the target while FIRE is held, and strike together when it is let go
     claw   1  the faster the ship, the harder and longer the bolts
            2  at the pace of a boost they go through an enemy and on to the next, and punch rings out of the air
            3  a boosting ship rakes the air in front of it with three talons instead of shooting
   The bolts are the pool's own (BoltPool in world.ts), and what they meet is worked out where every bolt's is (stepBolts in main.ts).
   How they get there and what follows them is here. What they are made of is featherwork.ts. */
import * as THREE from 'three';
import { CFG, TAU, clamp, lerp, rand, smooth } from './config';
import { Blaze } from './dragonfire';
import { Bells, CONE, HOOP, PETALS, PLUME, PUNCH, SHAPES, SLASH, STROKES, Streams, WAKE, WIND, forged, gashMaterial, gashes, stroke } from './featherwork';
import type { Shape } from './featherwork';
import type { GameManager } from './main';
import type { Bolt, RGB, Target } from './types';

export interface Arm {
  readonly way: 'plume' | 'claw';
  readonly level: 1 | 2 | 3;
}

export const QUILL = {
  swing: [3, 13], // metres a bolt swings out to the side, close by and far off
  slow: 1.16, // the longer way round takes this much longer
  back: 75, // how far off it still finds something to come back for
  ring: 12, // feathers round one enemy...
  most: 24, // ...and round all of them
  gap: 2.4, // metres from what they surround
  draw: 0.12, // seconds they draw back before they strike
  volley: 1.5, // how much harder they hit together than one by one
  far: 150, // a ring further off than this lets go by itself
  // the claw
  apart: 3.2, // metres out along the wing that they start
  calm: 34, // metres a second at which a bolt is a plain one...
  full: 86, // ...and at which it is as hard as it gets
  hard: 0.7, // how much harder that is
  brisk: 70, // from here on it goes through
  through: 3, // enemies it goes through
  every: 38, // metres between two rings
  rakeGap: 0.4, // seconds from one rake to the next
  rakeHit: 6,
  rakeFar: 54,
  rakeWide: [7, 0.3], // metres to either side, and how much more for each metre further off
  rakeTall: [5, 0.16],
  rakeFor: 0.46, // seconds it is seen
  sweep: 0.13, // of which this long to cross from side to side
} as const;

type Mode = 'plain' | 'arc' | 'hang' | 'strike';
const PATH = 14;
/** What a bolt of these carries besides what every bolt has. */
export interface Quill {
  shape: Shape;
  mode: Mode;
  /** Seconds along the way it is on, and how many that takes. */
  t: number;
  T: number;
  /** Where that starts, which way it leaves, which side it comes in from, and where it ends if that is not an enemy. */
  readonly from: THREE.Vector3;
  readonly out: THREE.Vector3;
  readonly side: THREE.Vector3;
  readonly to: THREE.Vector3;
  swing: number;
  /** Whom it is meant for, and its place in the ring. */
  t0: Target | null;
  slot: number;
  /** It has turned round once already, or is only on its way home. */
  turned: boolean;
  home: boolean;
  /** Enemies it may still go through, and the one it went through last. */
  left: number;
  last: Target | null;
  spin: number;
  /** How fast the ship was, 0 to 1, and metres since the last ring. */
  k: number;
  gone: number;
  readonly trail: Float32Array;
  n: number;
  /** What is left of its trail once it is gone, 1 to 0. */
  fade: number;
  live: boolean;
  /** Where it was last drawn, and a number of its own from 0 to 1. */
  readonly head: THREE.Vector3;
  own: number;
}
/** Something that opens round a point, once. */
interface Burst {
  of: number;
  readonly p: THREE.Vector3;
  /** The way it faces. */
  readonly d: THREE.Vector3;
  readonly v: THREE.Vector3;
  /** How wide it gets, and how deep for its width. */
  size: number;
  deep: number;
  age: number;
  life: number;
  own: number;
}
/** A small feather knocked loose, that burns away as it comes down. */
interface Down {
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  readonly turn: THREE.Quaternion;
  readonly axis: THREE.Vector3;
  size: number;
  age: number;
  life: number;
  own: number;
}
interface Rake {
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  readonly d: THREE.Vector3;
  readonly u: THREE.Vector3;
  readonly w: THREE.Vector3;
  /** Which way it goes across, and how far the strokes lean. */
  way: number;
  lean: number;
  age: number;
  readonly done: Set<Target>;
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** From the strokes' own measure into the world. */
  readonly at: THREE.Matrix4;
}
/** The light at the muzzle. */
export const FLARE: RGB = [3.2, 1, 0.3];
export type Line = { start(cap?: number): void; to(x: number, y: number, z: number, wide: number, r: number, g: number, b: number, hot: number, solid: number): void; end(): void };

const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _c = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  _u = new THREE.Vector3(),
  _w = new THREE.Vector3(),
  _s = new THREE.Vector3(),
  _p = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  _turn = new THREE.Quaternion(),
  _m = new THREE.Matrix4(),
  Z = new THREE.Vector3(0, 0, 1);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const GOLD: RGB = [2.9, 1.75, 0.42],
  PALE: RGB = [2.9, 2.5, 1.7],
  EMBER: RGB = [3.4, 1.1, 0.28];
const DOWNS = 48;
/** A direction picked evenly from all of them. */
const ball = (out: THREE.Vector3) => out.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize();

export class Quills {
  /** What the gun is. Null is the plain one. */
  arm: Arm | null = null;
  private readonly all: Quill[] = [];
  private at = 0;
  private readonly ms = new Map<Shape, THREE.InstancedMesh>();
  private readonly bursts: Burst[] = [];
  private readonly downs: Down[] = [];
  /** Its fire, the bands behind it and what opens round a point. None of it is made until a ship has the gun. */
  private blaze: Blaze | null = null;
  private streams!: Streams;
  private bells!: Bells;
  private readonly rakes: Rake[] = [];
  private raked = 0;
  /** What has to break in two goes gets the other half of a volley a moment later. */
  private readonly after: { c: Target; hit: number; wait: number }[] = [];
  private flip = 1;
  private turnT = 0;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly game: GameManager,
  ) {}
  /** Makes what a gun of this kind is drawn with, the first time a ship has it. */
  fit(arm: Arm | null) {
    this.arm = arm;
    if (!arm) return;
    if (!this.blaze) {
      for (let i = 0; i < 110; i++)
        this.all.push({ shape: 'bolt', mode: 'plain', t: 0, T: 1, from: V(0, 0, 0), out: V(0, 0, 0), side: V(0, 0, 0), to: V(0, 0, 0), swing: 0, t0: null, slot: -1, turned: false, home: false, left: 0, last: null, spin: 0, k: 0, gone: 0, trail: new Float32Array(PATH * 3), n: 0, fade: 0, live: false, head: V(0, 0, 0), own: (i * 0.618) % 1 });
      this.blaze = new Blaze(this.scene, 120, [7, 22]);
      this.streams = new Streams();
      this.bells = new Bells();
      for (const { mesh } of [this.streams, this.bells]) {
        this.scene.add(mesh);
        this.game.ahead(mesh);
      }
    }
    this.mesh(this.shape(arm));
    this.mesh(arm.way === 'plume' ? 'quill' : 'bolt');
    if (arm.way === 'claw' && arm.level === 3 && !this.rakes.length) {
      const g = gashes();
      for (let i = 0; i < 2; i++) {
        const mesh = new THREE.Mesh(g, gashMaterial());
        mesh.frustumCulled = false;
        mesh.renderOrder = 5;
        mesh.visible = mesh.matrixAutoUpdate = false;
        this.scene.add(mesh);
        this.game.ahead(mesh);
        this.rakes.push({ p: V(0, 0, 0), v: V(0, 0, 0), d: V(0, 0, 0), u: V(0, 0, 0), w: V(0, 0, 0), way: 1, lean: 0, age: 9, done: new Set(), mesh, at: new THREE.Matrix4() });
      }
    }
  }
  private shape({ way, level }: Arm): Shape {
    return way === 'plume' ? (['bolt', 'blade', 'quill'] as const)[level - 1] : (['bolt', 'spear', 'claw'] as const)[level - 1];
  }
  private skin: THREE.ShaderMaterial | null = null;
  private mesh(s: Shape) {
    let m = this.ms.get(s);
    if (m) return m;
    m = new THREE.InstancedMesh(SHAPES[s](), (this.skin ??= forged()), 120);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(360).fill(1), 3);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.instanceMatrix.array.fill(0);
    m.frustumCulled = false;
    m.count = 0;
    m.visible = false;
    this.scene.add(m);
    this.game.ahead(m);
    this.ms.set(s, m);
    return m;
  }
  /** The gun this ship fires now, or null for the plain one. The tutorial is flown plain. */
  get on(): Arm | null {
    const g = this.game;
    return this.arm && !g.below && g.skiff.st.gun === 'pulse' ? this.arm : null;
  }
  clear() {
    for (const q of this.all) {
      q.live = false;
      q.n = q.fade = 0;
      q.mode = 'plain';
    }
    this.bursts.length = this.downs.length = this.after.length = 0;
    this.blaze?.clear();
    for (const r of this.rakes) {
      r.age = 9;
      r.mesh.visible = false;
    }
  }

  /* ---------- leaving the gun ---------- */
  /** A bolt as it leaves the gun. */
  loose(b: Bolt, k: number) {
    const arm = this.on,
      g = this.game,
      s = g.skiff;
    if (!arm) return;
    const q = this.all[this.at++ % this.all.length];
    b.quill = q;
    Object.assign(q, { shape: this.shape(arm), mode: 'plain', t: 0, slot: -1, turned: arm.level < 2 || arm.way === 'claw', home: false, left: 0, last: null, spin: rand(TAU), k: 0, gone: 0, n: 0, fade: 1, live: true, t0: b.t });
    if (arm.way === 'claw') {
      q.k = Math.max(k, clamp((s.speed - QUILL.calm) / (QUILL.full - QUILL.calm), 0, 1));
      b.dmg *= 1 + QUILL.hard * q.k;
      if (q.k < 0.35) q.shape = 'bolt'; // seen from straight behind, a slow spear or talon is only a gold flower
      // from out under the wings, so that they close in from both sides and are not all one line in front of the hull
      this.flip = -this.flip;
      _d.copy(b.v).normalize();
      b.p.addScaledVector(_u.set(-_d.z, 0, _d.x).normalize(), this.flip * QUILL.apart);
      const pace = b.v.length();
      b.v.copy(g.aimFrom(b.p, _d)).multiplyScalar(pace);
      if (arm.level > 1 && s.speed > QUILL.brisk) q.left = QUILL.through;
      this.burn(b.p, _d, 2, 14 + 20 * q.k, 0.5, 0.18, s.vel);
      g.audio.spear(q.k, arm.level);
      return;
    }
    const d = _a.copy(b.v).normalize(),
      D = b.t ? b.t.pos.distanceTo(b.p) : 95;
    this.flip = -this.flip;
    if (!b.t) q.to.copy(b.p).addScaledVector(d, D);
    this.send(b, q, d, D, this.flip, b.t ? 1 : 0.5);
    if (arm.level === 3 && b.t) this.place(q, b.t);
    this.burn(b.p, d, 2, 16, 0.45, 0.2, s.vel);
    g.audio.quill(arm.level, this.flip);
  }
  /** Sets it off along a bow: out to one side, and in again from there. */
  private send(b: Bolt, q: Quill, d: THREE.Vector3, D: number, flip: number, much: number) {
    const w = this.game.world;
    q.mode = 'arc';
    q.t = 0;
    q.from.copy(b.p);
    q.out.copy(d);
    _u.set(d.z, 0, -d.x);
    if (_u.lengthSq() < 1e-4) _u.set(1, 0, 0);
    _u.normalize();
    _w.crossVectors(d, _u);
    const swing = clamp(D * 0.24, QUILL.swing[0], QUILL.swing[1]) * much,
      up = rand(-0.5, 0.75);
    q.swing = 0;
    // out to the side it would take, unless there is rock there; then the other, and then hardly at all
    for (const k of [flip, -flip, 0]) {
      q.side.copy(_u).multiplyScalar(k * Math.cos(up)).addScaledVector(_w, k ? Math.abs(Math.sin(up)) * Math.sign(up) : 1);
      q.swing = k ? swing : 1.2;
      if (!k) break;
      const far = _c.copy(d).multiplyScalar(D * 0.5).addScaledVector(q.side, swing).length();
      if (w.span(b.p, _c.divideScalar(far), far) >= far) break;
    }
    q.T = Math.max(0.09, (D / b.v.length()) * QUILL.slow);
    b.life = q.T + 0.05;
  }
  /** A place in the ring round this one. Every other feather goes across from the last, so that it fills evenly. */
  private place(q: Quill, c: Target) {
    const has = this.round(c).filter(o => o !== q),
      taken = new Set(has.map(o => o.slot));
    if (has.length >= QUILL.ring) {
      // it is full: the first that came goes in and leaves its place
      const old = has.reduce((a, o) => (o.mode === 'hang' && (a.mode !== 'hang' || o.t > a.t) ? o : a));
      this.go(old);
      q.slot = old.slot;
      return;
    }
    q.slot = [0, 6, 3, 9, 1, 7, 4, 10, 2, 8, 5, 11].find(i => !taken.has(i)) ?? 0;
    const up = this.all.filter(o => o.live && o.mode === 'hang');
    if (up.length >= QUILL.most) this.go(up.reduce((a, o) => (o.t > a.t ? o : a)));
  }
  /** All that are round this one or on their way there. */
  private round(c: Target) {
    return this.all.filter(o => o.live && o.slot >= 0 && o.t0 === c && o.mode !== 'strike');
  }
  private go(q: Quill) {
    if (q.mode === 'hang') {
      q.mode = 'strike';
      q.t = 0;
    } else q.slot = -1;
  }
  /** A place on the ring round `c`, `slot` feathers round it and `out` further off than it stands. Which way is out is left in `_s`. */
  private rim(c: Target, slot: number, out: number, to: THREE.Vector3) {
    const d = _d.copy(c.pos).sub(this.game.skiff.pos).normalize(),
      a = (slot / QUILL.ring) * TAU + this.turnT * 0.5,
      R = Math.sqrt(this.game.reachOf(c)) + QUILL.gap + out;
    _u.set(d.z, 0, -d.x);
    if (_u.lengthSq() < 1e-4) _u.set(1, 0, 0);
    _w.crossVectors(d, _u.normalize());
    _s.copy(_u).multiplyScalar(Math.cos(a)).addScaledVector(_w, Math.sin(a));
    return to.copy(c.pos).addScaledVector(_s, R);
  }
  private seat(q: Quill, out: number, to: THREE.Vector3) {
    return this.rim(q.t0!, q.slot, out, to);
  }

  /* ---------- in the air ---------- */
  /** Moves one along its own way. False while there is nothing for it to run into. */
  fly(b: Bolt, q: Quill, dt: number): boolean {
    const g = this.game;
    q.t += dt;
    if (q.mode === 'hang' || q.mode === 'strike') {
      b.life = 1;
      const c = q.t0;
      if (!c?.alive) {
        // what it stood round is gone: on to the next
        q.slot = -1;
        b.v.copy(_s.copy(_b.copy(b.p).sub(c ? c.pos : g.skiff.pos)).normalize()).multiplyScalar(CFG.boltSpeed);
        if (!this.seek(b, q)) this.lost(b, q);
        return false;
      }
      const k = q.t / QUILL.draw;
      _p.copy(b.p);
      if (q.mode === 'hang') this.seat(q, Math.sin(q.t * 5 + q.slot) * 0.16, b.p);
      else this.seat(q, k < 1 ? 2.6 * k * (2 - k) : lerp(2.6, -QUILL.gap - 1, (k - 1) / 0.45), b.p);
      b.v.copy(_s).multiplyScalar(-1);
      if (q.mode === 'strike' && k >= 1.45) this.volley(c);
      return false;
    }
    if (q.mode === 'plain') {
      if (b.t?.alive) {
        const sp = b.v.length();
        _a.copy(b.t.pos);
        if (b.t.kind !== 'drone' && 'vel' in b.t) _a.addScaledVector(b.t.vel as THREE.Vector3, b.p.distanceTo(b.t.pos) / sp);
        _a.sub(b.p).normalize().multiplyScalar(sp);
        b.v.lerp(_a, 1 - Math.exp(-13 * dt)).setLength(sp);
      }
      if (q.left > 0) {
        q.gone += b.v.length() * dt;
        if (q.gone > QUILL.every) {
          q.gone -= QUILL.every;
          this.open(PUNCH, b.p, b.v, 2.4, 0.4, 0.12, g.skiff.vel);
        }
      }
      return true;
    }
    // along the bow. The far end of it goes where the enemy goes
    const c = q.t0;
    if (c && !c.alive) {
      if (q.turned || !this.seek(b, q)) {
        q.mode = 'plain';
        b.t = null;
        b.life = Math.min(b.life, 0.12);
      }
      return true;
    }
    const seated = !!c && q.slot >= 0,
      end = q.home ? _p.copy(g.skiff.pos).addScaledVector(g.rig.sight(), 13).setY(_p.y - 2.5) : c ? (seated ? this.seat(q, 0, _p) : _p.copy(c.pos)) : _p.copy(q.to),
      u = Math.min(1, q.t / q.T),
      D = end.distanceTo(q.from),
      i = 1 - u;
    _a.copy(q.from).addScaledVector(q.out, D * 0.32).addScaledVector(q.side, q.swing);
    if (seated) _b.copy(end).addScaledVector(_s, 7);
    else _b.copy(end).addScaledVector(q.side, c ? q.swing : q.swing * 0.6).addScaledVector(q.out, c ? Math.max(5, q.swing * 1.5) : -D * 0.2); // past it, and in from behind, or it would still be going forward when it met a plate
    _c.copy(q.from).multiplyScalar(i * i * i).addScaledVector(_a, 3 * i * i * u).addScaledVector(_b, 3 * i * u * u).addScaledVector(end, u * u * u);
    b.v.copy(_c).sub(b.p).divideScalar(dt);
    if (u < 1) return !seated;
    if (seated) {
      b.p.copy(end);
      b.life = 1;
      q.mode = 'hang';
      q.t = 0;
      this.burn(b.p, _s, 1, 4, 1.1, 0.3);
      g.audio.perched(this.round(c).filter(o => o.mode === 'hang').length);
      return false;
    }
    if (q.home || (!c && (q.turned || !this.seek(b, q)))) this.lost(b, q);
    return true;
  }
  /** Turns round for whatever is nearest, or for home if nothing is. Each does it once. */
  private seek(b: Bolt, q: Quill): boolean {
    const g = this.game,
      gone = q.t0,
      c = g.nextPrey(b.p, gone);
    if (q.turned && !gone) return false;
    const near = c && c.pos.distanceTo(b.p) < QUILL.back ? c : null;
    q.turned = true;
    q.t0 = b.t = near;
    q.home = !near;
    const d = _d.copy(b.v).normalize(),
      sp = CFG.boltSpeed,
      D = (near ? near.pos : g.skiff.pos).distanceTo(b.p);
    b.v.copy(d).multiplyScalar(sp);
    this.send(b, q, d.clone(), D, this.flip, 1.1);
    q.swing = Math.max(q.swing, 6);
    q.T += 0.14; // it has to come round first
    b.life = q.T + 0.1;
    if (near && this.arm?.way === 'plume' && this.arm.level === 3 && g.inp.fire) this.place(q, near);
    this.open(PUNCH, b.p, d, 1.7, 0.26, 0.2);
    this.grit(b.p, d, 9, 26, 0.7);
    g.audio.veered(b.p.x, b.p.z);
    return true;
  }
  private lost(b: Bolt, q: Quill) {
    b.life = 0;
    q.live = false;
  }
  /** It has run out of time in the air. */
  spent(q: Quill) {
    q.live = false;
  }
  /** It met something. The enemy has been struck already; this is what becomes of the bolt. */
  met(b: Bolt, q: Quill, c: Target, x: number, y: number, z: number) {
    const g = this.game;
    if (q.left > 0) {
      q.left--;
      q.last = c;
      const next = g.nextPrey(c.pos, c),
        d = _d.copy(b.v).normalize();
      // on to the next that lies ahead of it, or straight on
      b.t = next && _a.copy(next.pos).sub(b.p).normalize().dot(d) > 0.35 ? next : null;
      b.life = 0.34;
      // out on the far side of it: the ring it punches, a tongue of fire through the hole, and splinters of the hull
      _p.set(x, y, z);
      this.open(PUNCH, _p, d, 3.7, 0.34, 0.3, _c.copy(g.skiff.vel).multiplyScalar(0.5));
      this.burn(_p, d, 5, 46, 1.5, 0.42);
      this.grit(_p, d, 12, 60, 0.35);
      this.chips(_p, d, 5, 30);
      g.bay.salvo.split(_p, d, 9, 0.24, 5);
      g.audio.pierced(x, z, 3 + q.left);
      return;
    }
    q.live = false;
    const d = _d.copy(b.v).normalize();
    _p.set(x, y, z);
    if (q.shape === 'blade') {
      // it bites: a gold ring at the slant it came in, and filings thrown off along the cut
      this.open(PUNCH, _p, _c.crossVectors(d, q.side).addScaledVector(d, 0.8), 3.2, 0.3, 0.1);
      this.grit(_p, d, 14, 46, 0.35);
      this.chips(_p, d, 4, 24);
      this.burn(_p, d, 2, 14, 1.1, 0.3);
      this.shed(_p, 1);
    } else if (this.arm?.way === 'claw') {
      this.open(q.k > 0.4 ? PUNCH : PETALS, _p, d, 2.4 + q.k * 1.6, 0.28, 0.3);
      this.burn(_p, _c.copy(d).multiplyScalar(-1), 1 + Math.round(q.k), 12 + 14 * q.k, 0.9, 0.28);
      this.grit(_p, d, 8, 50, 0.5);
      if (q.shape !== 'bolt') this.chips(_p, d, 4, 24);
    } else {
      this.open(PETALS, _p, null, 3.4, 0.36, 0);
      this.burn(_p, d, 2, 10, 1.1, 0.34);
      this.grit(_p, d, 7, 30, 0.9);
      this.shed(_p, 2);
    }
  }

  /* ---------- fire and bits ---------- */
  /** Something that opens at `p`, facing along `d`, or the lens if that is null. `deep` is how far it is drawn back for its width. */
  private open(of: number, p: THREE.Vector3, d: THREE.Vector3 | null, size: number, life: number, deep: number, v?: THREE.Vector3) {
    if (this.bursts.length > 40) this.bursts.shift();
    this.bursts.push({ of, p: p.clone(), d: (d ? d.clone() : this.game.rig.eye.clone().sub(p)).normalize(), v: v?.clone() ?? V(0, 0, 0), size, deep, age: 0, life, own: rand() });
  }
  /** `n` tongues of fire out of `p`, along `d`. */
  private burn(p: THREE.Vector3, d: THREE.Vector3, n: number, pace: number, big: number, life: number, v?: THREE.Vector3) {
    for (let i = 0; i < n; i++) {
      ball(_a).multiplyScalar(0.34).add(d).multiplyScalar(pace * rand(0.35, 1));
      if (v) _a.add(v);
      this.blaze!.add(p.x, p.y, p.z, _a.x, _a.y, _a.z, life * rand(0.75, 1.25), big * 0.3, big * rand(0.75, 1.2), rand(0.95, 1.2));
    }
  }
  /** Sparks thrown along `d`, further to the side the more `wild` they are. */
  private grit(p: THREE.Vector3, d: THREE.Vector3, n: number, pace: number, wild: number) {
    for (let i = 0; i < n; i++) {
      ball(_a).multiplyScalar(wild).add(d).multiplyScalar(pace * rand(0.3, 1));
      const c = i % 3 ? EMBER : GOLD;
      this.game.fx.spark(p.x, p.y, p.z, _a.x, _a.y, _a.z, rand(0.18, 0.5), rand(0.07, 0.17), c[0], c[1], c[2], 16, 2.2);
    }
  }
  private chips(p: THREE.Vector3, d: THREE.Vector3, n: number, pace: number) {
    for (let i = 0; i < n; i++) {
      ball(_a).multiplyScalar(0.7).add(d).multiplyScalar(pace * rand(0.3, 1));
      this.game.fx.shard(p.x, p.y, p.z, _a.x, _a.y + 4, _a.z, rand(0.4, 0.8), rand(0.18, 0.42), 0.85, 0.42, 0.12);
    }
  }
  /** Knocks loose `n` small feathers. */
  private shed(p: THREE.Vector3, n: number, pace = 12) {
    for (let i = 0; i < n; i++) {
      if (this.downs.length >= DOWNS) this.downs.shift();
      ball(_a);
      this.downs.push({ p: p.clone(), v: _a.clone().multiplyScalar(pace * rand(0.5, 1)), turn: new THREE.Quaternion().setFromUnitVectors(Z, _a), axis: ball(V(0, 0, 0)), size: rand(0.26, 0.44), age: 0, life: rand(0.6, 1.1), own: rand() });
    }
  }

  /* ---------- the ring strikes ---------- */
  private volley(c: Target) {
    const g = this.game,
      all = this.all.filter(o => o.live && o.t0 === c && o.mode === 'strike' && o.t >= QUILL.draw * 1.3),
      n = all.length;
    if (!n) return;
    for (const q of all) {
      q.live = false;
      q.mode = 'plain';
      const b = g.bolts.pool.items.find(o => o.quill === q);
      if (b) b.life = 0;
    }
    const { x, y, z } = c.pos,
      dmg = n * g.skiff.st.dmg * (n > 1 ? QUILL.volley : 1);
    this.sting(c, dmg);
    g.hits += n;
    if (c.alive && (c.kind === 'crystal' || c.kind === 'node') && n > 3) this.after.push({ c, hit: dmg * 0.5, wait: CFG.crackHold + 0.03 });
    g.audio.volley(x, z, n);
    if (n < 3) return;
    g.rig.shake(0.05 + n * 0.014);
    g.fx.flash(x, y, z, 1.6 + n * 0.22, 0.1, 2.4, 1.3, 0.5);
    this.open(PUNCH, c.pos, null, 4 + n * 0.45, 0.46, 0.06);
    this.open(PETALS, c.pos, null, 3.4 + n * 0.42, 0.5, 0);
    for (const q of all) {
      this.seat(q, 0, _p).sub(c.pos).normalize();
      this.burn(c.pos, _p, 1, 34, 1.8, 0.45);
    }
    this.shed(c.pos, Math.min(12, n), 20);
    for (const q of all) g.bay.salvo.split(c.pos, this.seat(q, 0, _p).sub(c.pos), 7, 0.22, 2); // out again on the far side of where each went in
  }
  /** From every side at once, so there is no plate in the way. */
  private sting(c: Target, dmg: number) {
    const g = this.game;
    if ('face' in c) g.shotDir.copy(c.face as THREE.Vector3);
    else g.shotDir.copy(c.pos).sub(g.skiff.pos).normalize();
    g.smite(c, c.pos.x, c.pos.y, c.pos.z, -g.shotDir.x, -g.shotDir.z, dmg);
  }

  /* ---------- the rake ---------- */
  /** Shoots by raking the air, if this is the moment for it. */
  rake(): boolean {
    const g = this.game,
      s = g.skiff,
      arm = this.on;
    if (!arm || arm.way !== 'claw' || arm.level < 3 || !s.boosting || s.speed < QUILL.brisk) return false;
    s.fireT = QUILL.rakeGap;
    const r = this.rakes[this.raked++ % this.rakes.length];
    r.d.copy(g.aimFrom(s.pos, _a));
    r.u.set(-r.d.z, 0, r.d.x).normalize();
    r.w.crossVectors(r.u, r.d);
    r.p.copy(s.pos).addScaledVector(r.d, 25);
    r.v.copy(s.vel).addScaledVector(r.d, 34);
    r.way = this.raked % 2 ? 1 : -1;
    r.lean = rand(0.24, 0.42) * r.way;
    r.age = 0;
    r.done.clear();
    r.mesh.material.uniforms.uSeed.value = rand(16);
    g.shots++;
    g.rig.shake(0.12);
    g.audio.talons(r.way);
    return true;
  }
  private rip(r: Rake, dt: number) {
    const g = this.game,
      was = r.age;
    r.age += dt;
    r.p.addScaledVector(r.v, dt);
    _u.copy(r.u).multiplyScalar(r.way * Math.cos(r.lean)).addScaledVector(r.w, Math.sin(r.lean) * r.way);
    _w.crossVectors(r.d, _u).multiplyScalar(-r.way);
    r.at.makeBasis(_a.copy(_u).multiplyScalar(11), _b.copy(_w).multiplyScalar(11), _c.copy(r.d).multiplyScalar(11)).setPosition(r.p);
    this.smoulder(r);
    if (was > QUILL.sweep) return;
    // whatever the talons have reached by now
    const { pos } = g.skiff,
      go = ((Math.min(1, r.age / QUILL.sweep) * 2 - 1) * 1.1 + 0.06) as number;
    let part: Target | null = null;
    for (const c of g.targets) if (c.alive && c.kind === 'part' && (!part || c.pos.distanceToSquared(pos) < part.pos.distanceToSquared(pos))) part = c;
    const cut = (p: THREE.Vector3, more: number) => {
      _a.copy(p).sub(pos);
      const far = _a.dot(r.d),
        x = _a.dot(r.u) * r.way,
        wide = QUILL.rakeWide[0] + far * QUILL.rakeWide[1];
      return far > 1 && far < QUILL.rakeFar + more && Math.abs(x) < wide + more && Math.abs(_a.dot(r.w)) < QUILL.rakeTall[0] + far * QUILL.rakeTall[1] + more && x / wide < go;
    };
    for (const c of [...g.targets]) {
      if (!c.alive || r.done.has(c) || (c.kind === 'part' && c !== part) || !cut(c.pos, Math.sqrt(g.reachOf(c)))) continue;
      const L = _b.copy(c.pos).sub(pos).length();
      if (g.world.span(pos, _b.divideScalar(L), L) < L - Math.sqrt(g.reachOf(c)) - 3) continue; // behind rock
      r.done.add(c);
      g.hits++;
      g.shotDir.copy(r.d);
      const { x, y, z } = c.pos;
      g.smite(c, x, y, z, -r.d.x, -r.d.z, QUILL.rakeHit * g.skiff.st.dmg);
      _c.set(x, y, z);
      _b.copy(r.u).multiplyScalar(r.way);
      g.bay.salvo.split(_c, _b, 8, 0.25, 6);
      this.burn(_c, _b, 4, 34, 1.7, 0.42);
      this.grit(_c, _b, 12, 55, 0.4);
      this.chips(_c, _b, 6, 34);
      g.audio.pierced(x, z, 5);
      g.hitstop = Math.max(g.hitstop, CFG.hitstop * 0.5);
    }
    for (const h of g.bay.shells) if (h.hp > 0 && cut(h.p, 1.5)) g.chip(h, QUILL.rakeHit);
    for (const q of g.bay.barrels) if (q.alive && cut(q.p, 1.5)) g.bay.light(q, 0.05);
  }

  /** Fire dragged behind each talon while it cuts, and then what drips out of the cuts. */
  private smoulder(r: Rake) {
    const cutting = r.age < QUILL.sweep * 1.1,
      { fx } = this.game;
    for (const i of STROKES) {
      const u = cutting ? (r.age / QUILL.sweep) * 1.12 - (i + 1) * 0.05 - rand(0.14) : rand(0.2, 0.95);
      if (u < 0 || u > 1 || r.age > 0.34) continue;
      stroke(i, u, _p).applyMatrix4(r.at);
      if (cutting) {
        ball(_b).multiplyScalar(5).addScaledVector(_u, -16).add(r.v);
        this.blaze!.add(_p.x, _p.y, _p.z, _b.x, _b.y, _b.z, rand(0.22, 0.4), 0.5, rand(1.1, 1.9), rand(0.9, 1.1));
      }
      for (let k = 0; k < (cutting ? 3 : 1); k++) {
        ball(_b).multiplyScalar(cutting ? 15 : 5).add(r.v);
        fx.spark(_p.x, _p.y, _p.z, _b.x, _b.y - 3, _b.z, rand(0.25, 0.6), rand(0.07, 0.16), EMBER[0], EMBER[1], EMBER[2], 22, 1);
      }
    }
  }

  /* ---------- every frame ---------- */
  update(dt: number, playing: boolean) {
    const g = this.game;
    this.turnT += dt;
    if (!this.blaze) return;
    for (let i = this.after.length - 1; i >= 0; i--) {
      const o = this.after[i];
      if ((o.wait -= dt) > 0) continue;
      this.after.splice(i, 1);
      if (o.c.alive) this.sting(o.c, o.hit);
    }
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const o = this.bursts[i];
      o.p.addScaledVector(o.v, dt);
      if ((o.age += dt) > o.life) this.bursts.splice(i, 1);
    }
    const slow = Math.exp(-3.4 * dt);
    for (let i = this.downs.length - 1; i >= 0; i--) {
      const o = this.downs[i];
      o.v.multiplyScalar(slow);
      o.v.y -= 9 * dt;
      o.p.addScaledVector(o.v, dt);
      o.p.x += Math.sin(o.age * 9 + o.own * 20) * 1.6 * dt;
      o.turn.premultiply(_q.setFromAxisAngle(o.axis, dt * (3 + 5 * o.own)));
      if ((o.age += dt) > o.life) this.downs.splice(i, 1);
    }
    for (const b of g.bolts.pool.items) if (b.life > 0 && b.quill?.live) this.trickle(b, b.quill, dt);
    this.blaze.share = g.fx.density;
    this.blaze.update(dt);
    // FIRE is let go, or a ring is left behind: in they go
    const held = playing && g.inp.fire && !g.skiff.dead;
    for (const q of this.all) {
      if (!q.live) q.fade = Math.max(0, q.fade - dt * 7);
      else if (q.slot >= 0 && q.mode !== 'strike' && (!held || (q.t0 && q.t0.pos.distanceTo(g.skiff.pos) > QUILL.far))) this.go(q);
    }
    for (const r of this.rakes) if (r.age < QUILL.rakeFor) this.rip(r, dt);
  }
  /** What comes off one as it flies. */
  private trickle(b: Bolt, q: Quill, dt: number) {
    const g = this.game,
      { x, y, z } = b.p,
      often = (n: number) => Math.random() < n * dt;
    if (b.p.distanceToSquared(g.rig.eye) < 200) return;
    if (q.mode === 'hang') {
      // it smoulders where it stands, and now and then a barb comes off
      if (often(5)) this.blaze!.add(x + rand(-0.8, 0.8), y + rand(-0.8, 0.8), z, rand(-1, 1), rand(1, 4), rand(-1, 1), rand(0.35, 0.6), 0.3, rand(0.6, 0.95), 1);
      if (often(7)) g.fx.spark(x, y, z, rand(-3, 3), rand(-1, 4), rand(-3, 3), rand(0.4, 0.8), rand(0.07, 0.13), EMBER[0], EMBER[1], EMBER[2], 5, 1.4);
      return;
    }
    if (q.shape === 'blade') {
      // filings off both of its points as it wheels
      if (!often(75)) return;
      const a = q.spin + (Math.random() < 0.5 ? 1.3 : -1.3);
      _a.copy(b.v).normalize().multiplyScalar(Math.cos(a)).addScaledVector(q.side, Math.sin(a));
      g.fx.spark(x + _a.x * 1.6, y + _a.y * 1.6, z + _a.z * 1.6, _a.x * 20 + b.v.x * 0.2, _a.y * 20 + b.v.y * 0.2, _a.z * 20 + b.v.z * 0.2, rand(0.2, 0.45), rand(0.08, 0.15), GOLD[0], GOLD[1], GOLD[2], 9, 2);
      return;
    }
    if (often(46)) g.fx.spark(x + rand(-0.4, 0.4), y + rand(-0.4, 0.4), z + rand(-0.4, 0.4), b.v.x * 0.16 + rand(-5, 5), b.v.y * 0.16 + rand(-3, 5), b.v.z * 0.16 + rand(-5, 5), rand(0.25, 0.6), rand(0.07, 0.15), EMBER[0], EMBER[1], EMBER[2], 9, 1.6);
    if (this.arm?.way === 'plume' ? often(13) : often(22 * q.k)) this.blaze!.add(x, y, z, b.v.x * 0.12 + rand(-3, 3), b.v.y * 0.12 + rand(0, 3), b.v.z * 0.12 + rand(-3, 3), rand(0.25, 0.45), 0.35, rand(0.7, 1.15), rand(0.9, 1.1));
  }
  /** Lays out everything for the picture. `ahead` is the unspent part of a step. */
  draw(ahead: number) {
    if (!this.blaze) return;
    const g = this.game,
      { eye } = g.rig,
      n = new Map<Shape, number>(),
      put = (s: Shape, size: number, hot: number, burnt: number, own: number, long = 1) => {
        const m = this.mesh(s),
          i = n.get(s) ?? 0;
        if (i >= 120) return;
        n.set(s, i + 1);
        _m.compose(_p, _q, _s.set(size, size, size * long)).toArray(m.instanceMatrix.array, i * 16);
        m.instanceColor!.setXYZ(i, hot, burnt, own);
      };
    this.bells.begin();
    for (const b of g.bolts.pool.items) {
      const q = b.quill;
      if (!q || b.life <= 0 || !q.live) continue;
      const set = q.mode === 'hang' || q.mode === 'strike';
      _p.copy(b.p);
      if (!set) _p.addScaledVector(b.v, ahead);
      if (!set || q.mode === 'strike') this.mark(q, _p);
      else if (q.n) q.n--;
      q.head.copy(_p);
      _a.copy(b.v).normalize();
      const off = _p.distanceTo(eye),
        near = 0.45 + 0.55 * smooth(9, 32, off); // one that has only just left would fill the view
      if (set) {
        // it lies flat against the view, point inward, tipped a little one way and the other so that the light runs over it
        _b.copy(eye).sub(_p).normalize();
        _c.crossVectors(_b, _a).normalize();
        _b.crossVectors(_a, _c);
        _q.setFromRotationMatrix(_m.makeBasis(_c, _b, _a)).multiply(_turn.setFromAxisAngle(Z, 0.4 * Math.sin(this.turnT * 2.6 + q.slot * 1.9)));
        const strike = q.mode === 'strike',
          pop = 1 + 0.5 * Math.exp(-q.t * 12);
        put('quill', clamp(off / 46, 0.8, 1.7) * pop, strike ? 1 : 0.25 + 0.75 * Math.exp(-q.t * 7), 0, q.own, strike ? 1.25 : 1);
        continue;
      }
      _q.setFromUnitVectors(Z, _a);
      if (q.shape === 'blade') {
        // flat on to the way it bends, spinning about its middle
        q.spin += 0.55;
        _b.crossVectors(_a, q.side).normalize();
        if (_b.lengthSq() < 0.5) _b.set(0, 1, 0);
        // tipped half toward the eye, or it would be seen edge on
        _b.lerp(_c.copy(eye).sub(_p).normalize(), 0.55).normalize();
        _q.setFromUnitVectors(_c.set(0, 1, 0), _b).multiply(_turn.setFromAxisAngle(_c, q.spin));
        put('blade', 1.3 * near, q.turned ? 1 : 0.45, 0, q.own);
        continue;
      }
      q.spin += q.shape === 'quill' ? 0.16 : 0.2;
      _q.multiply(_turn.setFromAxisAngle(Z, q.spin));
      const k = q.k,
        size = (q.shape === 'quill' ? 1.05 : q.shape === 'bolt' ? 1.05 + k * 0.7 : 1 + k * 0.6) * near;
      put(q.shape, size, q.shape === 'quill' ? 0.7 : 0.4 + k * 0.6, 0, q.own, 1 + k * 0.7);
      if (k > 0.25) {
        // the air it pushes aside, from just ahead of its point
        const wide = (0.45 + 1.1 * k) * near;
        _q.setFromUnitVectors(Z, _a);
        _m.compose(_c.copy(_p).addScaledVector(_a, 3.4 * size * (1 + k * 0.7)), _q, _s.set(wide, wide, wide * (2.4 + 2.6 * k)));
        this.bells.add(_m, CONE, 0, q.own, smooth(0.25, 0.6, k) * 0.9);
      }
    }
    // what the talons tear, and the talons at the head of each stroke
    for (const r of this.rakes) {
      const m = r.mesh,
        go = (r.age / QUILL.sweep) * 1.12;
      m.visible = r.age < QUILL.rakeFor;
      if (!m.visible) continue;
      m.matrix.copy(r.at);
      m.matrixWorldNeedsUpdate = true;
      m.material.uniforms.uGo.value = go;
      m.material.uniforms.uOut.value = smooth(QUILL.sweep * 0.7, QUILL.rakeFor, r.age);
      if (go < 1.2)
        for (const i of STROKES) {
          const u = go - (i + 1) * 0.05;
          if (u < 0 || u > 1) continue;
          stroke(i, u, _p).applyMatrix4(r.at);
          stroke(i, Math.min(1, u + 0.03), _a).applyMatrix4(r.at).sub(_p).normalize();
          _b.copy(r.d);
          _c.crossVectors(_b, _a).normalize();
          _q.setFromRotationMatrix(_m.makeBasis(_c, _b, _a));
          put('claw', 1.9, 0.8, 0, (i + 1) * 0.31);
        }
    }
    for (const o of this.downs) {
      _p.copy(o.p);
      _q.copy(o.turn);
      put('quill', o.size, 0.8, Math.max(0.01, o.age / o.life), o.own);
    }
    for (const o of this.bursts) {
      const k = o.age / o.life,
        R = o.size * (o.of === PETALS ? 1 : 0.3 + 0.7 * (1 - (1 - k) ** 2.4)) * (0.5 + 0.5 * smooth(8, 26, o.p.distanceTo(eye)));
      this.bells.add(_m.compose(o.p, _q.setFromUnitVectors(Z, o.d), _s.set(R, R, Math.max(0.01, R * o.deep))), o.of, k, o.own);
    }
    this.bells.finish();
    this.bands();
    for (const [s, m] of this.ms) {
      m.count = n.get(s) ?? 0;
      m.visible = m.count > 0;
      if (m.visible) m.instanceMatrix.needsUpdate = m.instanceColor!.needsUpdate = true;
    }
  }
  /** Which edge of a band that starts at `p` and leaves it along `d` is turned toward `out`: 1 or -1. */
  private edge(p: THREE.Vector3, d: THREE.Vector3, out: THREE.Vector3) {
    return _w.copy(p).sub(this.game.rig.eye).cross(d).dot(out) > 0 ? -1 : 1;
  }
  private bands() {
    const S = this.streams,
      rings = new Map<Target, Set<number>>();
    S.begin();
    for (const q of this.all) {
      if (q.live && q.mode === 'hang' && q.t0) rings.set(q.t0, (rings.get(q.t0) ?? new Set<number>()).add(q.slot));
      if (q.n < 2 || (!q.live && q.fade <= 0)) continue;
      const l = q.trail,
        plume = this.arm?.way !== 'claw' && q.shape !== 'spear' && q.shape !== 'claw',
        k = q.k;
      // from the bolt itself back over the places it has been, and halfway between them on a curve
      const N = q.n * 2,
        at = (n: number, x: 0 | 1 | 2) => (n < 0 ? q.head.getComponent(x) : l[Math.min(n, q.n - 1) * 3 + x]),
        spot = (i: number, x: 0 | 1 | 2) => {
          const m = (i >> 1) - 1;
          return i % 2 ? (at(m, x) + at(m + 1, x)) * 0.5625 - (at(m - 1, x) + at(m + 2, x)) * 0.0625 : at(m, x);
        };
      const [of, wide] = q.shape === 'blade' ? [SLASH, 1.35] : plume ? [PLUME, q.shape === 'quill' ? 1.05 : 1.45] : q.shape === 'bolt' ? [WIND, 0.55 + k * 1.35] : [WAKE, 0.7 + k * 0.75];
      _d.set(l[0] - q.head.x, l[1] - q.head.y, l[2] - q.head.z);
      if (_d.lengthSq() < 0.01) _d.set(l[3] - l[0], l[4] - l[1], l[5] - l[2]);
      S.start(of, of === SLASH ? this.edge(q.head, _d, q.side) : q.own * 16);
      for (let i = 0; i < N; i++) {
        const s = 1 - i / N;
        S.to(spot(i, 0), spot(i, 1), spot(i, 2), wide * Math.min(1, 0.3 + i * 0.22) * (0.35 + 0.65 * s), s * s, s ** 0.8 * q.fade);
      }
      S.end();
    }
    // the feathers of a ring are joined by fire, and once it is full the hoop is whole
    for (const [c, has] of rings) {
      const full = has.size / QUILL.ring;
      for (let slot = 0; slot < QUILL.ring; slot++) {
        if (!has.has(slot) || !has.has((slot + 1) % QUILL.ring) || (has.has((slot + QUILL.ring - 1) % QUILL.ring) && !(slot === 0 && full === 1))) continue;
        let to = slot + 1;
        while (to - slot < QUILL.ring && has.has((to + 1) % QUILL.ring)) to++;
        if (to - slot < 3) continue; // a short piece is only a squiggle between two shafts
        const N = (to - slot) * 4;
        this.rim(c, slot, 1.5, _p);
        _c.copy(_s);
        this.rim(c, slot + 0.2, 1.5, _a).sub(_p);
        S.start(HOOP, this.edge(_p, _a, _c));
        for (let i = 0; i <= N; i++) {
          this.rim(c, lerp(slot, to, i / N), 1.5, _p);
          const tip = full < 1 ? smooth(0, 3, Math.min(i, N - i)) : 1;
          S.to(_p.x, _p.y, _p.z, (0.7 + 0.6 * full) * tip, full * 0.8, tip);
        }
        S.end();
      }
    }
    S.finish();
  }
  /** The air it parts: lines laid back from the point, further open the faster it was shot. From behind they are what shows of it. */
  private vee(r: Line, q: Quill, many: number, open: number, wide: number, ink: RGB) {
    const l = q.trail,
      n = Math.min(q.n, 5);
    _d.set(l[0] - l[(n - 1) * 3], l[1] - l[(n - 1) * 3 + 1], l[2] - l[(n - 1) * 3 + 2]).normalize();
    _u.set(_d.z, 0, -_d.x);
    if (_u.lengthSq() < 1e-4) _u.set(1, 0, 0);
    _w.crossVectors(_d, _u.normalize());
    for (let j = 0; j < many; j++) {
      const a = (j / many) * TAU + (many === 2 ? 0 : q.spin * 0.35);
      _s.copy(_u).multiplyScalar(Math.cos(a)).addScaledVector(_w, Math.sin(a));
      r.start(2);
      for (let i = 0; i < 6; i++) {
        const at = i / 5,
          w = open * at ** 1.35;
        r.to(l[0] - _d.x * at * 7 + _s.x * w, l[1] - _d.y * at * 7 + _s.y * w, l[2] - _d.z * at * 7 + _s.z * w, wide * (1 - at * 0.6), ink[0], ink[1], ink[2], 0.7 * (1 - at), (1 - at * 0.8) * q.fade);
      }
      r.end();
    }
  }
  private mark(q: Quill, p: THREE.Vector3) {
    const l = q.trail;
    if (q.n && (p.x - l[0]) ** 2 + (p.y - l[1]) ** 2 + (p.z - l[2]) ** 2 < 5) return;
    l.copyWithin(3, 0, (PATH - 1) * 3);
    p.toArray(l, 0);
    q.n = Math.min(q.n + 1, PATH);
  }
  /** The thin bright lines among it, which go with everybody's. */
  trails(r: Line) {
    for (const q of this.all) {
      if (q.n < 3 || (!q.live && q.fade <= 0) || q.shape === 'blade' || q.shape === 'quill' || q.swing > 0 || q.k <= 0.25) continue;
      this.vee(r, q, q.shape === 'bolt' ? 2 : q.shape === 'claw' ? 3 : 4, 2 * q.k, 0.2, q.shape === 'claw' ? PALE : GOLD);
    }
  }
}
