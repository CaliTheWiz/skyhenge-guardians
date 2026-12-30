/* SKYHENGE GUARDIANS / wreck.ts
   Islands among what is left of the world the whale ate, torn off it with what stood on them. One of them is hollow, and open only from below. */
import * as THREE from 'three';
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
  readonly solid: readonly { readonly at: THREE.Vector3; readonly r: number }[];
}

export class Wreck {
  readonly root = new THREE.Group();
  /** The middle of the room under the hollow one, and which way is out of it at the side. */
  readonly room = V();
  readonly out: number = ISLES[0].turn;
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
      group.position.copy(this.home).addScaledVector(e1, x).addScaledVector(e2, y).addScaledVector(e3, z);
      group.quaternion.setFromEuler(new THREE.Euler(lean, turn, lean * 0.6, 'YXZ'));
      this.root.add(group);
      this.isles.push({ group, solid });
      yield;
    }
    const { position, quaternion } = this.isles[0].group;
    this.room.copy(ROOM).multiplyScalar(ISLES[0].size).applyQuaternion(quaternion).add(position);
    this.show(false);
  }
  /** They are there once the world is gone. */
  show(on: boolean) {
    this.root.visible = on;
  }
  /** Whether a ship at that point is in one of them, and where the lump is that it touches. */
  solid(p: THREE.Vector3) {
    if (!this.root.visible || p.distanceToSquared(this.home) > 700 ** 2) return undefined;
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
