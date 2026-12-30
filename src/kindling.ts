/* SKYHENGE GUARDIANS / kindling.ts
   The fire and the bits that the Arrow's upgraded gun (quills.ts), bomb (swoop.ts) and boost (stoop.ts) share, in one set of draws between
   them: tongues of flame, sparks, splinters, small feathers knocked loose, what opens round a point, and everything cast in featherwork.ts.
   None of it is made until a ship has one of the three. */
import * as THREE from 'three';
import { rand, smooth } from './config';
import { Blaze } from './dragonfire';
import { Bells, PETALS, SHAPES, Scythes, Streams, forged } from './featherwork';
import type { Shape } from './featherwork';
import type { GameManager } from './main';
import type { RGB } from './types';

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
export type Line = { start(cap?: number): void; to(x: number, y: number, z: number, wide: number, r: number, g: number, b: number, hot: number, solid: number): void; end(): void };
export const GOLD: RGB = [2.9, 1.75, 0.42],
  PALE: RGB = [2.9, 2.5, 1.7],
  EMBER: RGB = [3.4, 1.1, 0.28];
const DOWNS = 48,
  /** The most of one shape there can be at once. */
  MANY = 120,
  Z = new THREE.Vector3(0, 0, 1),
  _a = new THREE.Vector3(),
  _s = new THREE.Vector3(),
  _w = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  _m = new THREE.Matrix4();
const V = () => new THREE.Vector3();
/** A direction picked evenly from all of them. */
export const ball = (out: THREE.Vector3) => out.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize();
/** How a hawk holds itself: its arms up or down, its hands too, how far it is folded, and how far its feet are out. */
export type Pose = readonly [number, number, number, number];

export class Kindling {
  blaze!: Blaze;
  streams!: Streams;
  bells!: Bells;
  private lit = false;
  private scythes: Scythes | null = null;
  private readonly ms = new Map<Shape, THREE.InstancedMesh>();
  private readonly n = new Map<Shape, number>();
  private skin: THREE.ShaderMaterial | null = null;
  private readonly bursts: Burst[] = [];
  private readonly downs: Down[] = [];

  constructor(
    private readonly scene: THREE.Scene,
    private readonly game: GameManager,
  ) {}
  /** Makes it all, the first time a ship needs it. */
  light() {
    if (this.lit) return;
    this.lit = true;
    this.blaze = new Blaze(this.scene, 150, [7, 22]);
    this.streams = new Streams();
    this.bells = new Bells();
    for (const { mesh } of [this.streams, this.bells]) {
      this.scene.add(mesh);
      this.game.ahead(mesh);
    }
  }
  /** The two wings of a Dive, for whoever has them. */
  wings() {
    if (!this.scythes) {
      this.scythes = new Scythes();
      this.scene.add(this.scythes.mesh);
      this.game.ahead(this.scythes.mesh);
    }
    return this.scythes;
  }
  clear() {
    this.bursts.length = this.downs.length = 0;
    if (this.lit) this.blaze.clear();
  }
  mesh(s: Shape) {
    let m = this.ms.get(s);
    if (m) return m;
    const g = SHAPES[s](),
      hawk = s === 'hawk';
    if (hawk) g.setAttribute('aPose', new THREE.InstancedBufferAttribute(new Float32Array(MANY * 4), 4).setUsage(THREE.DynamicDrawUsage));
    m = new THREE.InstancedMesh(g, hawk ? forged(true) : (this.skin ??= forged()), MANY);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MANY * 3).fill(1), 3);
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

  /* ---------- fire and bits ---------- */
  /** Something that opens at `p`, facing along `d`, or the lens if that is null. `deep` is how far it is drawn back for its width. */
  open(of: number, p: THREE.Vector3, d: THREE.Vector3 | null, size: number, life: number, deep: number, v?: THREE.Vector3) {
    if (this.bursts.length > 40) this.bursts.shift();
    this.bursts.push({ of, p: p.clone(), d: (d ? d.clone() : this.game.rig.eye.clone().sub(p)).normalize(), v: v?.clone() ?? V(), size, deep, age: 0, life, own: rand() });
  }
  /** `n` tongues of fire out of `p`, along `d`. */
  burn(p: THREE.Vector3, d: THREE.Vector3, n: number, pace: number, big: number, life: number, v?: THREE.Vector3) {
    for (let i = 0; i < n; i++) {
      ball(_a).multiplyScalar(0.34).add(d).multiplyScalar(pace * rand(0.35, 1));
      if (v) _a.add(v);
      this.blaze.add(p.x, p.y, p.z, _a.x, _a.y, _a.z, life * rand(0.75, 1.25), big * 0.3, big * rand(0.75, 1.2), rand(0.95, 1.2));
    }
  }
  /** Sparks thrown along `d`, further to the side the more `wild` they are. */
  grit(p: THREE.Vector3, d: THREE.Vector3, n: number, pace: number, wild: number) {
    for (let i = 0; i < n; i++) {
      ball(_a).multiplyScalar(wild).add(d).multiplyScalar(pace * rand(0.3, 1));
      const c = i % 3 ? EMBER : GOLD;
      this.game.fx.spark(p.x, p.y, p.z, _a.x, _a.y, _a.z, rand(0.18, 0.5), rand(0.07, 0.17), c[0], c[1], c[2], 16, 2.2);
    }
  }
  chips(p: THREE.Vector3, d: THREE.Vector3, n: number, pace: number) {
    for (let i = 0; i < n; i++) {
      ball(_a).multiplyScalar(0.7).add(d).multiplyScalar(pace * rand(0.3, 1));
      this.game.fx.shard(p.x, p.y, p.z, _a.x, _a.y + 4, _a.z, rand(0.4, 0.8), rand(0.18, 0.42), 0.85, 0.42, 0.12);
    }
  }
  /** Knocks loose `n` small feathers. */
  shed(p: THREE.Vector3, n: number, pace = 12) {
    for (let i = 0; i < n; i++) {
      if (this.downs.length >= DOWNS) this.downs.shift();
      ball(_a);
      this.downs.push({ p: p.clone(), v: _a.clone().multiplyScalar(pace * rand(0.5, 1)), turn: new THREE.Quaternion().setFromUnitVectors(Z, _a), axis: ball(V()), size: rand(0.26, 0.44), age: 0, life: rand(0.6, 1.1), own: rand() });
    }
  }
  update(dt: number) {
    if (!this.lit) return;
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
    this.blaze.share = this.game.fx.density;
    this.blaze.update(dt);
  }

  /* ---------- one picture ---------- */
  /** Lays out everything: whatever `go` puts down, and what is flying loose. */
  draw(go: () => void) {
    if (!this.lit) return;
    const { bells, streams, n } = this,
      { eye } = this.game.rig;
    if (this.scythes) this.scythes.mesh.visible = false;
    n.clear();
    bells.begin();
    streams.begin();
    go();
    for (const o of this.downs) this.put('quill', o.p, o.turn, o.size, 0.8, Math.max(0.01, o.age / o.life), o.own);
    for (const o of this.bursts) {
      const k = o.age / o.life,
        R = o.size * (o.of === PETALS ? 1 : 0.3 + 0.7 * (1 - (1 - k) ** 2.4)) * (0.5 + 0.5 * smooth(8, 26, o.p.distanceTo(eye)));
      bells.add(_m.compose(o.p, _q.setFromUnitVectors(Z, o.d), _s.set(R, R, Math.max(0.01, R * o.deep))), o.of, k, o.own);
    }
    bells.finish();
    streams.finish();
    for (const [s, m] of this.ms) {
      m.count = n.get(s) ?? 0;
      m.visible = m.count > 0;
      if (!m.visible) continue;
      m.instanceMatrix.needsUpdate = m.instanceColor!.needsUpdate = true;
      if (s === 'hawk') m.geometry.attributes.aPose.needsUpdate = true;
    }
  }
  put(s: Shape, p: THREE.Vector3, q: THREE.Quaternion, size: number, hot: number, burnt: number, own: number, long = 1, pose?: Pose) {
    const m = this.mesh(s),
      i = this.n.get(s) ?? 0;
    if (i >= MANY) return;
    this.n.set(s, i + 1);
    _m.compose(p, q, _s.set(size, size, size * long)).toArray(m.instanceMatrix.array, i * 16);
    m.instanceColor!.setXYZ(i, hot, burnt, own);
    if (pose) (m.geometry.attributes.aPose as THREE.InstancedBufferAttribute).setXYZW(i, ...pose);
  }
  /** Which edge of a band that starts at `p` and leaves it along `d` is turned toward `out`: 1 or -1. */
  edge(p: THREE.Vector3, d: THREE.Vector3, out: THREE.Vector3) {
    return _w.copy(p).sub(this.game.rig.eye).cross(d).dot(out) > 0 ? -1 : 1;
  }
}
