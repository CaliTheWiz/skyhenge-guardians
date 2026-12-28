/* SKYHENGE GUARDIANS / runes.ts
   The runes that fly out of what you beat: small carved tablets that tumble, hang for a beat and then come to the ship.
   They are already counted when they leave, so none can be lost. */
import * as THREE from 'three';
import { TAU, clamp, rand, seeded, smooth } from './config';
import { GeoBatch, M, ObjectPool, PropBatch, box } from './world';
import type { PlayerSkiff } from './entities';
import type { Prop, VFXPool } from './world';

/** Tablets in the air at once. A boss sheds many. */
const MOST = 40;
/** Runes are cut with these strokes, in a box 2 wide and 3 high: x, y, length, turn. */
const MARKS: readonly (readonly (readonly [x: number, y: number, long: number, turn: number])[])[] = [
  [
    [-0.45, 0, 2.4, 0],
    [0.12, 0.62, 1.35, -1],
    [0.12, -0.28, 1.35, -1],
  ],
  [
    [0, 0, 2.4, 0],
    [-0.42, 0.72, 1.05, -0.9],
    [0.42, 0.72, 1.05, 0.9],
  ],
  [
    [-0.42, 0, 2.4, 0],
    [0.42, 0, 2.4, 0],
    [0, 0, 1.3, 1],
  ],
];
/** One carved rune as thin bars standing on the plane z = 0, about 3 high. */
export const carved = (b: GeoBatch, n: number, at: THREE.Matrix4, colour: number, deep = 0.12, extra = {}) => {
  for (const [x, y, long, turn] of MARKS[n % MARKS.length]) b.add(box(0.26, long, deep), at.clone().multiply(M(x, y, 0, 0, 0, turn)), colour, extra);
  return b;
};

interface Tablet {
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  readonly prop: Prop;
  life: number;
  t: number;
  worth: number;
  swirl: number;
}
const _to = new THREE.Vector3(),
  _side = new THREE.Vector3();

export class Runes {
  private readonly pool: ObjectPool<Tablet>;
  /** Runes still in the air. */
  flying = 0;

  constructor(
    scene: THREE.Scene,
    private readonly fx: VFXPool,
  ) {
    const stone = new GeoBatch(seeded(71)),
      lit = new GeoBatch(seeded(72));
    stone.add(box(1.15, 1.75, 0.34), null, 0x5b4c66, { rough: 0.08 }).add(box(0.9, 2, 0.28), null, 0x6d5c74, { rough: 0.06 });
    for (const k of [-1, 1]) carved(lit, 0, M(0, 0, k * 0.19, 0, k < 0 ? Math.PI : 0, 0, 0.46, 0.5, 0.6), 0xffffff);
    const slabs = new PropBatch(scene, stone.build(), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x3a2f4a }), MOST),
      marks = new PropBatch(scene, lit.build(), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 3.2, 2.8), fog: false }), MOST);
    this.pool = new ObjectPool<Tablet>(MOST, () => {
      const prop = slabs.add();
      marks.add(prop);
      prop.visible = false;
      return { p: new THREE.Vector3(), v: new THREE.Vector3(), prop, life: 0, t: 0, worth: 0, swirl: 1 };
    });
  }
  clear() {
    for (const q of this.pool.items) {
      q.life = 0;
      q.prop.visible = false;
    }
    this.flying = 0;
  }
  /** `n` runes' worth of tablets thrown out of something at `p`: one for every two, and never more than ten. */
  spawn(p: THREE.Vector3, n: number) {
    const all = Math.min(10, Math.ceil(n / 2));
    for (let i = 0; i < all; i++) {
      const q = this.pool.claim(),
        a = (i / all) * TAU + rand(0.6),
        out = rand(9, 17);
      if (q.life > 0) this.flying -= q.worth;
      q.p.copy(p);
      q.v.set(Math.cos(a) * out, rand(9, 20), Math.sin(a) * out);
      q.life = 1;
      q.t = -rand(0.18);
      q.worth = Math.floor(((i + 1) * n) / all) - Math.floor((i * n) / all);
      q.swirl = i % 2 ? 1 : -1;
      this.flying += q.worth;
    }
  }
  update(dt: number, skiff: PlayerSkiff, onTake: (p: THREE.Vector3) => void) {
    for (const q of this.pool.items) {
      if (q.life <= 0) continue;
      q.t += dt;
      const D = _to.copy(skiff.pos).sub(q.p).length() || 1,
        pull = smooth(0.45, 1.4, q.t);
      if ((D < 3.4 && q.t > 0.3) || q.t > 6) {
        q.life = 0;
        q.prop.visible = false;
        this.flying -= q.worth;
        if (!skiff.dead) onTake(q.p);
        continue;
      }
      // the sideways push bends its path into an arc, so a handful of them braid on the way in
      _to.multiplyScalar(1 / D);
      _side.set(-_to.z, 0.3, _to.x).multiplyScalar(q.swirl * clamp(D / 40, 0, 1) * 0.7);
      _to.add(_side).normalize().multiplyScalar(20 + 160 * pull * pull + q.t * 24);
      q.v.lerp(_to, 1 - Math.exp(-(0.3 + pull * 9) * dt));
      q.p.addScaledVector(q.v, dt);
      const o = q.prop;
      o.visible = true;
      o.position.copy(q.p);
      o.rotation.set(q.t * 3.1 * q.swirl, q.t * 4.3, q.t * 1.7);
      o.scale.setScalar(smooth(-0.2, 0.15, q.t) * clamp(q.p.distanceTo(this.fx.eye) / 16, 0.25, 1));
      if (Math.random() < dt * 22) this.fx.spark(q.p.x, q.p.y, q.p.z, 0, 0, 0, rand(0.2, 0.4), 0.12, 0.8, 2.8, 2.5, 0, 0);
    }
  }
}
