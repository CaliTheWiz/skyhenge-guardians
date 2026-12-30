/* SKYHENGE GUARDIANS / wreck.ts
   Islands among what is left of the world the whale ate, torn off it with what stood on them. The hole that ran down everything else gives them back as it
   goes out: they come out of the middle of it and stay. One of them is hollow, and open only from below. */
import * as THREE from 'three';
import { clamp, smooth } from './config';
import { raise, stand } from './henges';
import type { Making } from './making';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Where each comes to rest, from the middle of the world there was: along the way round it, across that, and up. Then its size, and how it leans. */
const ISLES = [
  { kind: 'hollows', at: [70, -60, -230], size: 1.7, turn: 2.2, lean: 0.06 },
  { kind: 'temples', at: [-230, 130, 60], size: 2.6, turn: 0.6, lean: -0.22 },
  { kind: 'obelisks', at: [210, 190, 150], size: 2.3, turn: 4, lean: 0.3 },
  { kind: 'temples', at: [130, -270, 210], size: 1.9, turn: 5.1, lean: 0.35 },
  { kind: 'obelisks', at: [-190, -230, -90], size: 1.6, turn: 1.3, lean: -0.4 },
  { kind: 'crags', at: [-40, 40, -60], size: 1.9, turn: 0.4, lean: 0.5 },
  { kind: 'crags', at: [280, -60, 20], size: 1.3, turn: 2.6, lean: -0.7 },
  { kind: 'crags', at: [-60, 300, -170], size: 1.5, turn: 3.7, lean: 1.1 },
  { kind: 'crags', at: [-300, -60, 230], size: 1.1, turn: 5.5, lean: 0.8 },
] as const;
/** Where the middle of the room in the hollow one is, in its own measure. */
const ROOM = V(0, -30, 0);

interface Isle {
  readonly group: THREE.Group;
  readonly to: THREE.Vector3;
  readonly lean: THREE.Quaternion;
  readonly spin: THREE.Vector3;
  readonly solid: readonly { readonly at: THREE.Vector3; readonly r: number }[];
}

export class Wreck {
  readonly root = new THREE.Group();
  /** The middle of the room under the hollow one, and which way is out of it at the side. */
  readonly room = V();
  readonly out: number = ISLES[0].turn;
  /** Seconds since the hole gave them back; below 0 they are not there. */
  t = -1;
  private readonly isles: Isle[] = [];

  constructor(
    private readonly home: THREE.Vector3,
    private readonly e1: THREE.Vector3,
    private readonly e2: THREE.Vector3,
    private readonly e3: THREE.Vector3,
  ) {}
  /** Builds them, one at a time. */
  *raise(): Making<void> {
    const { e1, e2, e3 } = this;
    for (const { kind, at: [x, y, z], size, turn, lean } of ISLES) {
      const group = new THREE.Group(),
        solid = raise(group, { [kind]: [[stand(V(), V(0, 1, 0), V(0, 0, 1)), size]] });
      this.root.add(group);
      this.isles.push({
        group,
        solid,
        to: V().addScaledVector(e1, x).addScaledVector(e2, y).addScaledVector(e3, z),
        lean: new THREE.Quaternion().setFromEuler(new THREE.Euler(lean, turn, lean * 0.6, 'YXZ')),
        spin: V(Math.sin(turn * 7), Math.cos(turn * 5), Math.sin(turn * 3)).normalize(),
      });
      yield;
    }
    const { group, to, lean } = this.isles[0];
    group.position.copy(this.home).add(to);
    this.room.copy(ROOM).multiplyScalar(ISLES[0].size).applyQuaternion(lean).add(group.position);
    this.clear();
  }
  clear() {
    this.t = -1;
    this.root.visible = false;
  }
  /** They come out of the middle, or, with `long`, they have been there since long ago. */
  begin(long = false) {
    this.t = long ? 60 : 0;
    this.lay();
  }
  /** Whether they are where they belong. */
  get still() {
    return this.t > 14;
  }
  update(dt: number) {
    if (this.t < 0) return;
    const was = this.still;
    this.t += dt;
    if (!was) this.lay();
  }
  /** How far on its way something is, from 0 to 1, that sets out so many seconds after they do. */
  spread(late: number) {
    const t = Math.max(0, this.t - late);
    return this.still ? 1 : 1 - Math.exp(-t * 0.55) * smooth(14, 9, t);
  }
  private lay() {
    this.root.visible = true;
    this.isles.forEach((q, i) => {
      const t = Math.max(0, this.t - 0.25 - i * 0.12),
        k = this.spread(0.25 + i * 0.12);
      q.group.position.copy(this.home).addScaledVector(q.to, k);
      q.group.scale.setScalar(clamp(smooth(0, 3.5, t), 0.001, 1));
      q.group.quaternion.setFromAxisAngle(q.spin, 5 * (1 - k)).multiply(q.lean);
    });
  }
  /** Whether a ship at that point is in one of them, and where the lump is that it touches. */
  solid(p: THREE.Vector3) {
    if (this.t < 3 || p.distanceToSquared(this.home) > 700 ** 2) return undefined;
    for (const { group, solid } of this.isles) {
      if (group.position.distanceToSquared(p) > 220 ** 2) continue;
      _a.copy(p).sub(group.position).applyQuaternion(_q.copy(group.quaternion).invert());
      const hit = solid.find(l => l.at.distanceToSquared(_a) < (l.r + 1.6) ** 2);
      if (hit) return { at: _hit.copy(hit.at).applyQuaternion(group.quaternion).add(group.position), r: hit.r };
    }
    return undefined;
  }
}
const _a = V(),
  _hit = V(),
  _q = new THREE.Quaternion();
