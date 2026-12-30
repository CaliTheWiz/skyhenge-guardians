/* SKYHENGE GUARDIANS / quills.ts
   The Arrow's gun as it is upgraded: two ways to go, each with three levels, and every level flies and looks unlike the one before.
     plume  1  bolts swing out wide and come in from the side, past any plate
            2  they are bent blades, and one that has nothing to hit turns round and comes back once
            3  they are feathers that gather in a ring round the target while FIRE is held, and strike together when it is let go
     claw   1  the faster the ship, the harder and longer the bolts
            2  at the pace of a boost they go through an enemy and on to the next, and punch rings out of the air
            3  a boosting ship rakes the air in front of it with three talons instead of shooting
   The bolts are the pool's own (BoltPool in world.ts), and what they meet is worked out where every bolt's is (stepBolts in main.ts).
   How they get there, and what they look like, is here. */
import * as THREE from 'three';
import { CFG, TAU, clamp, lerp, rand, smooth } from './config';
import { FUME, FUMES } from './fumes';
import { GeoBatch } from './world';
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
type Shape = 'bolt' | 'blade' | 'quill' | 'spear' | 'claw';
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
}
interface Hoop {
  readonly p: THREE.Vector3;
  readonly d: THREE.Vector3;
  /** Half the ship's own pace, so that it is not flown through at once. */
  readonly v: THREE.Vector3;
  age: number;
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
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null;
}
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
  _ink = new THREE.Color(),
  Z = new THREE.Vector3(0, 0, 1);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const RED: RGB = [2.9, 0.42, 0.26],
  GOLD: RGB = [2.9, 1.75, 0.42],
  PALE: RGB = [2.9, 2.5, 1.7],
  WHITE: RGB = [1, 1, 1];
const IVORY = 0xf6e9cf,
  CORAL = 0xe0452c,
  DARK = 0x7a1a14,
  TIP = 0xffc65a;

/** A flat piece with a ridge down it, from rows of [x of the middle, y, z, half its width], dark on one side of the ridge so it reads. */
function bladed(b: GeoBatch, rows: readonly (readonly [number, number, number, number])[], inks: readonly number[], thick: number) {
  const at = rows.map(([x, y, z, w], i) => {
    const [px, , pz] = rows[Math.max(0, i - 1)],
      [qx, , qz] = rows[Math.min(rows.length - 1, i + 1)],
      L = Math.hypot(qx - px, qz - pz) || 1,
      nx = (qz - pz) / L,
      nz = -(qx - px) / L;
    return [V(x + nx * w, y, z + nz * w), V(x, y + thick * Math.min(1, w * 3), z), V(x - nx * w, y, z - nz * w), V(x, y - thick * Math.min(1, w * 3), z)];
  });
  for (let i = 0; i < at.length - 1; i++)
    for (let k = 0; k < 4; k++) {
      const n = (k + 1) % 4;
      _ink.setHex(inks[Math.min(i, inks.length - 1)]).multiplyScalar(k === 0 || k === 3 ? 1 : 0.62);
      b.tri(at[i][k], at[i + 1][k], at[i][n], _ink);
      b.tri(at[i][n], at[i + 1][k], at[i + 1][n], _ink);
    }
}
const done = (b: GeoBatch) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
  return g;
};
/** All of them fly along +z, and are measured from the point. */
const SHAPES: Readonly<Record<Shape, () => THREE.BufferGeometry>> = {
  // a long bolt with a bright head
  bolt: () => {
    const b = new GeoBatch(null);
    bladed(b, [[0, 0, 1.7, 0.02], [0, 0, 0.9, 0.24], [0, 0, -0.4, 0.17], [0, 0, -2.6, 0.02]], [IVORY, IVORY, CORAL], 0.16);
    return done(b);
  },
  // a bent blade, thick at the elbow and drawn out to two points
  blade: () => {
    const b = new GeoBatch(null),
      rows = Array.from({ length: 13 }, (_, i): readonly [number, number, number, number] => {
        const a = (i / 12 - 0.5) * 2.5,
          s = Math.sin((i / 12) * Math.PI);
        return [Math.sin(a) * 1.5, 0, Math.cos(a) * 1.5 - 0.9, 0.02 + 0.36 * s ** 0.8];
      });
    bladed(b, rows, [CORAL, CORAL, TIP, TIP, IVORY, IVORY, IVORY, IVORY, TIP, TIP, CORAL, CORAL], 0.12);
    return done(b);
  },
  // the same feather the hawk is made of, point first, with a barred vane
  quill: () => {
    const b = new GeoBatch(null),
      len = 4.6,
      N = 22;
    // the vane: barbs that lie back from the shaft, each its own, with gaps torn between some of them, and dark bars across
    for (const k of [-1, 1])
      for (let i = 0; i < N; i++) {
        const s0 = i / N,
          s1 = (i + 1) / N,
          wide = (q: number) => 0.62 * Math.min(1, 0.35 + q * 3.2) * (q > 0.72 ? Math.sqrt(Math.max(0, 1 - ((q - 0.72) / 0.3) ** 2)) : 1) * (k > 0 ? 1 : 0.8),
          z = (q: number) => -1.15 - q * (len - 1.2),
          torn = (i + (k > 0 ? 0 : 4)) % 9 === 6,
          back = 0.62,
          bar = s1 > 0.9 ? IVORY : s1 > 0.76 ? DARK : i % 5 === 3 ? DARK : CORAL;
        _ink.setHex(bar).multiplyScalar(i % 2 ? 1 : 0.82);
        const a = V(0, 0.05, z(s0)),
          c = V(0, 0.05, z(s1)),
          d = V(k * wide(s0) * (torn ? 0.55 : 1), 0, z(s0) - back * wide(s0)),
          e = V(k * wide(s1) * (torn ? 0.55 : 1), 0, z(s1) - back * wide(s1) + (torn ? 0.12 : 0));
        b.tri(a, d, c, _ink);
        b.tri(c, d, e, _ink);
      }
    bladed(b, [[0, 0.06, 0.3, 0.01], [0, 0.06, -0.5, 0.09], [0, 0.06, -1.3, 0.075], [0, 0.06, -5, 0.02]], [TIP, IVORY, IVORY], 0.07);
    return done(b);
  },
  // a long point with four fins swept back from it
  spear: () => {
    const b = new GeoBatch(null);
    bladed(b, [[0, 0, 3.1, 0.01], [0, 0, 1.7, 0.27], [0, 0, 0.7, 0.13], [0, 0, -3.4, 0.02]], [IVORY, IVORY, TIP], 0.22);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI / 4,
        c = Math.cos(a),
        s = Math.sin(a),
        at = (r: number, z: number) => V(c * r, s * r, z);
      _ink.setHex(i % 2 ? TIP : 0xffa030);
      b.tri(at(0.05, 1.5), at(1.0, -1.3), at(0.05, 0.1), _ink);
      b.tri(at(0.05, 0.1), at(1.0, -1.3), at(0.42, -0.65), _ink.multiplyScalar(0.7));
    }
    return done(b);
  },
  // a hooked talon, horn out of a gold sheath
  claw: () => {
    const b = new GeoBatch(null),
      rows = Array.from({ length: 9 }, (_, i): readonly [number, number, number, number] => {
        const s = i / 8,
          a = s * 1.5;
        return [Math.sin(a) * 1.5 - 0.7, 0, Math.cos(a) * -2.2 + 1.4 + s * 0.2, 0.03 + 0.42 * (1 - s) ** 0.75 * Math.min(1, 0.55 + s * 3)];
      });
    bladed(b, rows, [TIP, TIP, 0xffa030, IVORY, IVORY, IVORY, IVORY, 0xffffff], 0.26);
    return done(b);
  },
};

/** Three strokes torn across the air, each bowed and drawn to a point at both ends. x and y run from -1 to 1. */
const STROKES = [-1, 0, 1] as const,
  ACROSS = 34;
/** Where a stroke is, `u` running from 0 to 1 along it. */
const stroke = (i: number, u: number, out: THREE.Vector3) => {
  const x = u * 2 - 1;
  return out.set(x * (1 - Math.abs(i) * 0.07), i * 0.3 + 0.17 + (1 - x * x) * 0.24 - 0.1, (1 - x * x) * 0.2);
};
function torn() {
  const pos: number[] = [],
    at: number[] = [],
    idx: number[] = [];
  for (const i of STROKES)
    for (let j = 0; j <= ACROSS; j++) {
      const u = j / ACROSS,
        w = 0.13 * Math.sin(Math.PI * u ** 0.75) ** 0.8;
      stroke(i, u, _a);
      const n = pos.length / 3;
      pos.push(_a.x, _a.y - w, _a.z, _a.x, _a.y + w, _a.z);
      at.push(u, -1, i, u, 1, i);
      if (j < ACROSS) idx.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(idx);
  return g;
}
const TORN = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uFume: FUME, uGo: { value: 0 }, uOut: { value: 0 }, uSeed: { value: 0 } },
    vertexShader: `
      attribute vec3 aAt;
      varying vec3 vAt;
      void main(){ vAt=aAt; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    // uGo is how far across the talons are, and uOut how far it has closed behind them
    fragmentShader: `
      uniform float uGo,uOut,uSeed;
      varying vec3 vAt;
      ${FUMES}
      void main(){
        float u=vAt.x, v=abs(vAt.y), lag=(vAt.z+1.)*.05;
        float s=fume(vec2(u*9.+uSeed,vAt.y*.7+vAt.z*3.)), t=fume(vec2(u*26.-uSeed,vAt.y*1.6+vAt.z*5.));
        float here=smoothstep(uGo-lag,uGo-lag-.05,u);
        float shut=clamp(uOut*1.5-u*.45,0.,1.);              // it closes from where it began
        float w=(1.-shut*shut)*(.62+.5*s);                    // ragged along both lips
        float in_=smoothstep(w,w-.22,v)*here;
        if(in_<.01) discard;
        float deep=smoothstep(w*.52,w*.2,v);
        vec3 lip=mix(vec3(.62,.05,.03),vec3(1.5,.5,.08),smoothstep(w,w*.5,v+t*.12));
        vec3 c=mix(lip,vec3(1.55,1.25,.72),deep*(1.-uOut*.7));
        c=mix(c,vec3(.34,.03,.02),smoothstep(.45,1.,uOut)*(1.-deep*.4));
        float a=in_*(1.-smoothstep(.72,1.,uOut));
        gl_FragColor=vec4(c*a,a);
      }`,
  });

export class Quills {
  /** What the gun is. Null is the plain one. */
  arm: Arm | null = null;
  private readonly all: Quill[] = [];
  private at = 0;
  private readonly ms = new Map<Shape, THREE.InstancedMesh>();
  private readonly hoops: Hoop[] = [];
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
    if (!this.all.length)
      for (let i = 0; i < 110; i++)
        this.all.push({ shape: 'bolt', mode: 'plain', t: 0, T: 1, from: V(0, 0, 0), out: V(0, 0, 0), side: V(0, 0, 0), to: V(0, 0, 0), swing: 0, t0: null, slot: -1, turned: false, home: false, left: 0, last: null, spin: 0, k: 0, gone: 0, trail: new Float32Array(PATH * 3), n: 0, fade: 0, live: false });
    this.mesh(this.shape(arm));
    if (arm.way === 'claw' && arm.level === 3 && !this.rakes.length) {
      const g = torn();
      for (let i = 0; i < 2; i++) {
        const mesh = new THREE.Mesh(g, TORN());
        mesh.frustumCulled = false;
        mesh.renderOrder = 5;
        mesh.visible = false;
        this.scene.add(mesh);
        this.game.ahead(mesh);
        this.rakes.push({ p: V(0, 0, 0), v: V(0, 0, 0), d: V(0, 0, 0), u: V(0, 0, 0), w: V(0, 0, 0), way: 1, lean: 0, age: 9, done: new Set(), mesh });
      }
    }
  }
  private shape({ way, level }: Arm): Shape {
    return way === 'plume' ? (['bolt', 'blade', 'quill'] as const)[level - 1] : (['bolt', 'spear', 'claw'] as const)[level - 1];
  }
  private mesh(s: Shape) {
    let m = this.ms.get(s);
    if (m) return m;
    m = new THREE.InstancedMesh(SHAPES[s](), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }), 120);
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
  private get on(): Arm | null {
    const g = this.game;
    return this.arm && !g.below && g.skiff.st.gun === 'pulse' ? this.arm : null;
  }
  clear() {
    for (const q of this.all) {
      q.live = false;
      q.n = q.fade = 0;
      q.mode = 'plain';
    }
    this.hoops.length = this.after.length = 0;
    for (const r of this.rakes) {
      r.age = 9;
      r.mesh!.visible = false;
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
      // from out under the wings, so that they close in from both sides and are not all one line in front of the hull
      this.flip = -this.flip;
      _d.copy(b.v).normalize();
      b.p.addScaledVector(_u.set(-_d.z, 0, _d.x).normalize(), this.flip * QUILL.apart);
      const pace = b.v.length();
      b.v.copy(g.aimFrom(b.p, _d)).multiplyScalar(pace);
      if (arm.level > 1 && s.speed > QUILL.brisk) q.left = QUILL.through;
      g.audio.spear(q.k, arm.level);
      return;
    }
    const d = _a.copy(b.v).normalize(),
      D = b.t ? b.t.pos.distanceTo(b.p) : 95;
    this.flip = -this.flip;
    if (!b.t) q.to.copy(b.p).addScaledVector(d, D);
    this.send(b, q, d, D, this.flip, b.t ? 1 : 0.5);
    if (arm.level === 3 && b.t) this.place(q, b.t);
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
  /** Where a feather of the ring is, how far out, and which way is out. */
  private seat(q: Quill, out: number, to: THREE.Vector3) {
    const c = q.t0!,
      d = _d.copy(c.pos).sub(this.game.skiff.pos).normalize(),
      a = (q.slot / QUILL.ring) * TAU + this.turnT * 0.5,
      R = Math.sqrt(this.game.reachOf(c)) + QUILL.gap + out;
    _u.set(d.z, 0, -d.x);
    if (_u.lengthSq() < 1e-4) _u.set(1, 0, 0);
    _w.crossVectors(d, _u.normalize());
    _s.copy(_u).multiplyScalar(Math.cos(a)).addScaledVector(_w, Math.sin(a));
    return to.copy(c.pos).addScaledVector(_s, R);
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
          this.hoops.push({ p: b.p.clone(), d: b.v.clone().normalize(), v: g.skiff.vel.clone(), age: 0 });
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
      g.bay.salvo.split(_a.set(x, y, z), b.v, 8, 0.28, 6);
      this.hoops.push({ p: _a.set(x, y, z).clone(), d: d.clone(), v: g.skiff.vel.clone().multiplyScalar(0.5), age: -0.02 });
      g.audio.pierced(x, z, 3 + q.left);
      return;
    }
    q.live = false;
    if (q.shape !== 'bolt') g.bay.salvo.split(_a.set(x, y, z), b.v, 4.5, 0.8, 4);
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
    g.fx.flash(x, y, z, 2 + n * 0.3, 0.12, 2.6, 1.7, 0.7);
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
    r.mesh!.material.uniforms.uSeed.value = rand(16);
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
      g.bay.salvo.split(_c.set(x, y, z), _a.copy(r.u).multiplyScalar(r.way), 8, 0.25, 6);
      g.audio.pierced(x, z, 5);
      g.hitstop = Math.max(g.hitstop, CFG.hitstop * 0.5);
    }
    for (const h of g.bay.shells) if (h.hp > 0 && cut(h.p, 1.5)) g.chip(h, QUILL.rakeHit);
    for (const q of g.bay.barrels) if (q.alive && cut(q.p, 1.5)) g.bay.light(q, 0.05);
  }

  /* ---------- every frame ---------- */
  update(dt: number, playing: boolean) {
    const g = this.game;
    this.turnT += dt;
    if (!this.arm && !this.all.some(q => q.live)) return;
    for (let i = this.after.length - 1; i >= 0; i--) {
      const o = this.after[i];
      if ((o.wait -= dt) > 0) continue;
      this.after.splice(i, 1);
      if (o.c.alive) this.sting(o.c, o.hit);
    }
    for (let i = this.hoops.length - 1; i >= 0; i--) {
      const h = this.hoops[i];
      h.p.addScaledVector(h.v, dt);
      if ((h.age += dt) > 0.36) this.hoops.splice(i, 1);
    }
    // FIRE is let go, or a ring is left behind: in they go
    const held = playing && g.inp.fire && !g.skiff.dead;
    for (const q of this.all) {
      if (!q.live) q.fade = Math.max(0, q.fade - dt * 7);
      else if (q.slot >= 0 && q.mode !== 'strike' && (!held || (q.t0 && q.t0.pos.distanceTo(g.skiff.pos) > QUILL.far))) this.go(q);
    }
    for (const r of this.rakes) if (r.age < QUILL.rakeFor) this.rip(r, dt);
  }
  /** Lays out everything for the picture. `ahead` is the unspent part of a step. */
  draw(ahead: number) {
    if (!this.ms.size) return;
    const g = this.game,
      n = new Map<Shape, number>();
    const put = (s: Shape, size: number, ink: RGB, bright: number, long = 1) => {
      const m = this.mesh(s),
        i = n.get(s) ?? 0;
      if (i >= 120) return;
      n.set(s, i + 1);
      _m.compose(_p, _q, _s.set(size, size, size * long)).toArray(m.instanceMatrix.array, i * 16);
      m.instanceColor!.setXYZ(i, ink[0] * bright, ink[1] * bright, ink[2] * bright);
    };
    for (const b of g.bolts.pool.items) {
      const q = b.quill;
      if (!q || b.life <= 0 || !q.live) continue;
      const set = q.mode === 'hang' || q.mode === 'strike';
      _p.copy(b.p);
      if (!set) _p.addScaledVector(b.v, ahead);
      if (!set || q.mode === 'strike') this.mark(q, _p);
      else if (q.n) q.n--;
      _a.copy(b.v).normalize();
      const near = 0.45 + 0.55 * smooth(9, 32, _p.distanceTo(g.rig.eye)); // one that has only just left would fill the view
      if (set) {
        // it lies flat against the view, point inward
        _b.copy(g.rig.eye).sub(_p).normalize();
        _c.crossVectors(_b, _a).normalize();
        _b.crossVectors(_a, _c);
        _q.setFromRotationMatrix(_m.makeBasis(_c, _b, _a));
        const big = clamp(_p.distanceTo(g.rig.eye) / 46, 0.8, 1.7),
          pop = 1 + 0.5 * Math.exp(-q.t * 12);
        put('quill', big * pop, WHITE, 1.45 + (q.mode === 'strike' ? 1.4 : 0.8 * Math.exp(-q.t * 9)));
        continue;
      }
      _q.setFromUnitVectors(Z, _a);
      if (q.shape === 'blade') {
        // flat on to the way it bends, spinning about its middle
        q.spin += 0.55;
        _b.crossVectors(_a, q.side).normalize();
        if (_b.lengthSq() < 0.5) _b.set(0, 1, 0);
        // tipped half toward the eye, or it would be seen edge on
        _b.lerp(_c.copy(g.rig.eye).sub(_p).normalize(), 0.55).normalize();
        _q.setFromUnitVectors(_c.set(0, 1, 0), _b).multiply(_turn.setFromAxisAngle(_c, q.spin));
        put('blade', 1.25 * near, WHITE, 1.9);
      } else if (q.shape === 'quill') {
        q.spin += 0.16;
        put('quill', 1.05 * near, WHITE, 1.7);
      } else if (q.shape === 'claw') {
        _q.multiply(_turn.setFromAxisAngle(Z, q.spin));
        put('claw', (0.95 + q.k * 0.45) * near, WHITE, 1.9, 1 + q.k * 0.6);
      } else if (q.shape === 'spear') {
        q.spin += 0.2;
        _q.multiply(_turn.setFromAxisAngle(Z, q.spin));
        put('spear', (0.8 + q.k * 0.5) * near, WHITE, 1.6 + q.k * 0.5, 1 + q.k * 0.8);
      } else {
        _q.multiply(_turn.setFromAxisAngle(Z, q.spin));
        const k = q.k;
        put('bolt', (1 + k * 0.7) * near, [1.5 + k * 1.4, 1.3 + k * 1.4, 1.2 + k * 1.2], 1, 1 + k * 1.6);
      }
    }
    // the talons that tear the strokes, at the head of each
    for (const r of this.rakes) {
      const m = r.mesh!,
        go = (r.age / QUILL.sweep) * 1.12;
      m.visible = r.age < QUILL.rakeFor;
      if (!m.visible) continue;
      _u.copy(r.u).multiplyScalar(r.way * Math.cos(r.lean)).addScaledVector(r.w, Math.sin(r.lean) * r.way);
      _w.crossVectors(r.d, _u).multiplyScalar(-r.way);
      const R = 11;
      _m.makeBasis(_a.copy(_u).multiplyScalar(R), _b.copy(_w).multiplyScalar(R), _c.copy(r.d).multiplyScalar(R)).setPosition(r.p);
      m.matrixAutoUpdate = false;
      m.matrix.copy(_m);
      m.matrixWorldNeedsUpdate = true;
      m.material.uniforms.uGo.value = go;
      m.material.uniforms.uOut.value = smooth(QUILL.sweep * 0.7, QUILL.rakeFor, r.age);
      const at = _m.clone();
      if (go < 1.2)
        for (const i of STROKES) {
          const u = go - (i + 1) * 0.05;
          if (u < 0 || u > 1) continue;
          stroke(i, u, _p).applyMatrix4(at);
          stroke(i, Math.min(1, u + 0.03), _a).applyMatrix4(at).sub(_p).normalize();
          _b.copy(r.d);
          _c.crossVectors(_b, _a).normalize();
          _q.setFromRotationMatrix(_m.makeBasis(_c, _b, _a));
          put('claw', 1.9, WHITE, 1.15);
        }
    }
    for (const [s, m] of this.ms) {
      m.count = n.get(s) ?? 0;
      m.visible = m.count > 0;
      if (m.visible) m.instanceMatrix.needsUpdate = m.instanceColor!.needsUpdate = true;
    }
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
  /** What they leave in the air. */
  trails(r: Line) {
    for (const q of this.all) {
      if (q.n < 3 || (!q.live && q.fade <= 0)) continue;
      const plume = q.shape === 'blade' || q.shape === 'quill' || (q.shape === 'bolt' && q.mode !== 'plain') || q.swing > 0,
        k = q.k,
        l = q.trail,
        // halfway between two places on it as well, on a curve through both, or a tight bend shows its corners
        spot = (i: number, x: 0 | 1 | 2) => {
          const at = (n: number) => l[clamp(n, 0, q.n - 1) * 3 + x],
            n = i >> 1;
          return i % 2 ? (at(n) + at(n + 1)) * 0.5625 - (at(n - 1) + at(n + 2)) * 0.0625 : at(n);
        },
        line = (wide: number, ink: RGB, hot: number, solid: number, wind = 0, turn = 0, most = PATH) => {
          const N = Math.min(q.n, most) * 2 - 1;
          r.start(1.8);
          for (let i = 0; i < N; i++) {
            const s = 1 - i / N,
              a = turn + i * 0.4 + q.spin * 0.4,
              w = wind * Math.min(1, i * 0.2),
              dim = 0.35 + 0.65 * s;
            r.to(spot(i, 0) + Math.cos(a) * w, spot(i, 1) + Math.sin(a) * w, spot(i, 2), wide * (0.25 + 0.75 * s), ink[0] * dim, ink[1] * dim, ink[2] * dim, hot * s, solid * s * q.fade);
          }
          r.end();
        };
      if (q.shape === 'bolt' && plume) line(1.15, RED, 0.9, 1);
      else if (q.shape === 'blade') {
        line(0.75, GOLD, 0.7, 0.95);
        line(0.3, RED, 0.2, 0.8, 0.9);
      } else if (q.shape === 'quill') {
        line(0.5, PALE, 0.7, 0.85, 0.35, 0);
        line(0.5, RED, 0.3, 0.9, 0.35, Math.PI);
      } else if (q.shape === 'bolt') {
        line(0.5 + k * 0.3, [lerp(RED[0], 3, k), lerp(RED[1], 1.9, k), lerp(RED[2], 1.1, k)], 0.6 + k * 0.4, 0.9, 0, 0, 5);
        if (k > 0.25) this.vee(r, q, 2, 1.7 * k, 0.24, RED);
      } else {
        line(0.45 + k * 0.25, GOLD, 0.8, 0.8, 0, 0, 4);
        if (k > 0.25) this.vee(r, q, q.shape === 'claw' ? 3 : 4, 2.2 * k, 0.24, q.shape === 'claw' ? PALE : GOLD);
      }
    }
    for (const h of this.hoops) {
      if (h.age < 0) continue;
      const k = h.age / 0.36,
        R = 0.7 + 1.9 * (1 - (1 - k) ** 2.2),
        left = (1 - k) ** 1.2;
      _u.set(h.d.z, 0, -h.d.x);
      if (_u.lengthSq() < 1e-4) _u.set(1, 0, 0);
      _w.crossVectors(h.d, _u.normalize());
      r.start(3);
      for (let i = 0; i <= 18; i++) {
        const a = (i / 16) * TAU,
          c = Math.cos(a) * R,
          s = Math.sin(a) * R;
        r.to(h.p.x + _u.x * c + _w.x * s, h.p.y + _u.y * c + _w.y * s, h.p.z + _u.z * c + _w.z * s, 0.26, GOLD[0] * 0.8, GOLD[1] * 0.8, GOLD[2] * 0.8, 0.5, left * 0.85);
      }
      r.end();
    }
  }
}
