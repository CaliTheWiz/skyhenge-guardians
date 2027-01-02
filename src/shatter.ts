/* SKYHENGE GUARDIANS / shatter.ts
   Ice that something has gone through. What is slender goes altogether (`FRAIL`): for an instant its pieces stand where it stood, packed as it was, and then they come down, those nearest to the
   blow first and hardest. What is as big as a house only loses a few where it is hit (`bite`).
   The pieces are cut from the same ice as the rest. They lie for a while, sink in, and do no harm; a ship that flies into them knocks them aside. */
import * as THREE from 'three';
import { TAU, clamp, rand, smooth } from './config';
import { SEA, iceMaterial } from './icelook';
import { Mould, crystal } from './icework';
import { PropBatch } from './world';
import type { Icefield } from './icefield';
import type { Block } from './icework';
import type { Making } from './making';
import type { Prop } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** What breaks when it is hit, and into how many pieces. */
const FRAIL: Readonly<Record<string, number>> = { spire: 26, stack: 30, pillar: 30, blades: 20, slab: 14, rubble: 9, fang: 7 };
export const frail = (b: Block) => b.mould.id in FRAIL;
const KINDS = 3,
  EACH = 34,
  /** Half the width of a piece at size 1, in metres. */
  UNIT = 8,
  PULL = 52,
  /** Seconds it lies there before it sinks, and until it is gone. */
  LIES = 7,
  GONE = 11;
interface Piece {
  readonly prop: Prop;
  readonly at: THREE.Vector3;
  readonly v: THREE.Vector3;
  readonly q: THREE.Quaternion;
  readonly w: THREE.Vector3;
  r: number;
  /** Seconds since it broke off, below 0 while it still hangs there. */
  t: number;
  landed: boolean;
  /** Under the water, where it comes down slowly and lies on the reef. */
  wet: boolean;
}

export class Shatter {
  private readonly pieces: Piece[] = [];
  private readonly broken: Block[] = [];
  private next = 0;
  /** One has gone, from a blow at `p`; and a large piece has come down. */
  onBreak: (b: Block, p: THREE.Vector3) => void = () => {};
  onLand: (p: THREE.Vector3, r: number) => void = () => {};
  constructor(private readonly field: Icefield) {}
  *raise(): Making<void> {
    const mat = iceMaterial(this.field.air),
      shapes: PropBatch[] = [];
    for (let i = 0; i < KINDS; i++) {
      const f = crystal(301 + i, [0, 0, 0], [[8, 6, 7], [5, 9, 5], [9, 4, 7]][i], 10 + i),
        m = yield* Mould.cast({ lo: [-11, -11, -11], hi: [11, 11, 11], cell: 1.75, f }, [1]);
      shapes.push(new PropBatch(this.field.root, m.shapes[0], mat, EACH, { data: { aHow: 4 }, still: true, own: true }));
    }
    for (let i = 0; i < KINDS * EACH; i++) {
      const prop = shapes[i % KINDS].add();
      prop.visible = false;
      this.pieces.push({ prop, at: V(), v: V(), q: new THREE.Quaternion(), w: V(), r: 1, t: 0, landed: false, wet: false });
    }
  }
  /** Everything stands again. */
  reset() {
    for (const b of this.broken) b.broken = false;
    this.broken.length = 0;
    for (const p of this.pieces) p.prop.visible = false;
  }
  private piece(at: THREE.Vector3, r: number, clear: number) {
    const p = this.pieces[(this.next = (this.next + 1) % this.pieces.length)];
    p.at.copy(at);
    p.r = r;
    p.t = 0;
    p.landed = false;
    p.wet = this.field.below;
    p.v.set(0, 0, 0);
    p.q.setFromEuler(_e.set(rand(TAU), rand(TAU), rand(TAU)));
    p.w.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(5 / Math.max(1, r * 0.35));
    const h = p.prop.data.aHow;
    h[0] = clear;
    h[1] = 0.25;
    h[2] = Math.random();
    h[3] = r / UNIT;
    return p;
  }
  /** Goes altogether, from a blow at `p` by something that moves like `v`. */
  break(b: Block, p: THREE.Vector3, v: THREE.Vector3, into = FRAIL[b.mould.id]) {
    if (b.broken || !into) return;
    const n = into,
      wet = this.field.below;
    this.onBreak(b, p);
    let put = 0;
    for (let i = 0; i < 700 && put < n; i++) {
      _a.copy(b.mid).add(_b.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(b.reach));
      // on the side of the ice where somebody sees it
      if (wet ? _a.y > SEA - 9 : _a.y < SEA) continue;
      const deep = -b.far(_a);
      // the large ones first, out of the middle, and then whatever is left at the edges
      if (deep < (i < 250 ? 2.5 : 0.6) * b.size) continue;
      put++;
      const d = _a.distanceTo(p),
        q = this.piece(_a, clamp(deep * 1.25, 1.6, 9) * rand(0.75, 1.1), b.clear),
        k = Math.exp(-d / 34);
      q.t = -d / 190 - rand(0, 0.06);
      q.v.copy(v).multiplyScalar(0.55 * k).addScaledVector(_b.subVectors(_a, p).normalize(), 10 + 26 * k);
      q.v.x += rand(-7, 7);
      q.v.y = Math.max(q.v.y, -6) + rand(0, 16) * (0.3 + k);
      q.v.z += rand(-7, 7);
    }
    b.broken = true;
    this.broken.push(b);
  }
  /** A few small ones fly off, `n` being the way out of the ice. */
  bite(p: THREE.Vector3, n: THREE.Vector3, v: THREE.Vector3) {
    for (let i = 0; i < 4; i++) {
      const q = this.piece(_a.copy(p).addScaledVector(_b.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)), 3), rand(0.7, 2.3), 0.5);
      q.v.copy(v).multiplyScalar(0.25).addScaledVector(n, rand(8, 26)).add(_b.multiplyScalar(12));
    }
  }
  update(dt: number, ship: THREE.Vector3) {
    const wet = this.field.below;
    for (const p of this.pieces) {
      if (!p.prop.visible && p.t >= GONE) continue;
      p.t += dt;
      const { at, v, r } = p,
        floor = (p.wet ? this.field.floor(at.x, at.z) : SEA) + r * 0.42;
      if (p.t >= GONE) {
        p.prop.visible = false;
        continue;
      }
      if (p.t > 0 && !p.landed) {
        v.y -= (p.wet ? PULL * 0.3 : PULL) * dt;
        if (p.wet) v.multiplyScalar(Math.exp(-1.5 * dt));
        // nobody is stopped by one that is still in the air
        _b.subVectors(at, ship);
        const near = _b.length() - r - 3.5;
        if (near < 0) v.addScaledVector(_b.normalize(), 30), at.addScaledVector(_b, -near);
        at.addScaledVector(v, dt);
        const spin = p.w.length();
        if (spin > 0.01) p.q.premultiply(_q.setFromAxisAngle(_b.copy(p.w).divideScalar(spin), spin * dt));
        if (at.y < floor) {
          at.y = floor;
          if (v.y < -18 && r > 2.6) this.onLand(at, r);
          v.y = v.y < -14 ? v.y * -0.26 : 0;
          v.x *= 0.62;
          v.z *= 0.62;
          p.w.multiplyScalar(0.5);
          if (!v.y && v.lengthSq() < 30) p.landed = true;
        }
      }
      p.prop.visible = wet === p.wet;
      p.prop.position.copy(at);
      p.prop.position.y -= smooth(LIES, GONE, p.t) * r * 2.4;
      p.prop.quaternion.copy(p.q);
      p.prop.scale.setScalar(r / UNIT);
      p.prop.data.aHow[1] = 0.25 * Math.exp(-Math.max(0, p.t) * 2);
    }
  }
}
const _a = V(),
  _b = V(),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler();
