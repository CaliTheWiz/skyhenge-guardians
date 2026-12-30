/* SKYHENGE GUARDIANS / fittings.ts
   What a ship wears for the choices made at the forge (upgrades.ts), so that the way it fights can be seen on it. Each is built the
   first time it is worn, out of the same materials as the hull, and sits where the camera behind the ship can see it.
     gun    skip    a gold tuning fork on each wing, with a gem between its prongs
            race    a long barrel on each wing, with rings that widen toward the back
     bomb   wing    three small darts racked on each wing
            great   a fan of long gold feathers either side of the stern
     move   through carved plates down the front of the wings, and a beak
            shave   a tall thin fin at each wingtip
     power  fire    a dragon's horn with an ember at its root over each vent, on any ship */
import * as THREE from 'three';
import { TAU, clamp } from './config';
import { M, box, cyl } from './world';
import { Yard, blade, sides } from './yard';
import type { PowerId, WayId } from './upgrades';
import type { Hull, HullMaterials } from './types';

const WHITE = 0xffffff,
  IVORY = 0xf4e6cb,
  DARK = 0x3a2a24;
type Batches = Parameters<Parameters<Yard['piece']>[1]>[0];

/** What goes on one wing, `k` being the side, as seen from its hinge. */
const WING: Partial<Record<WayId, (b: Batches, k: number) => void>> = {
  skip(b, k) {
    const x = k * 1.2;
    b.gold.add(box(0.3, 0.26, 1), M(x, 0.27, 0.35), WHITE);
    b.gold.add(cyl(0.21, 0.21, 0.34, 8), M(x, 0.27, 0.95, Math.PI / 2), WHITE);
    b.glow.add(cyl(0.13, 0.13, 0.06, 8), M(x, 0.27, 1.15, Math.PI / 2), WHITE);
    for (const s of sides) {
      b.gold.add(box(0.1, 0.15, 2.3), M(x + s * 0.24, 0.27, -1.1), WHITE);
      b.gold.add(box(0.16, 0.14, 0.4), M(x + s * 0.17, 0.27, -0.1, 0, s * 0.5), WHITE);
    }
    b.gem.add(new THREE.OctahedronGeometry(0.17), M(x, 0.27, -1.2, 0, 0, 0, 1, 1, 1.7), WHITE);
  },
  race(b, k) {
    const x = k * 1.2;
    b.gold.add(cyl(0.09, 0.14, 4.4, 8), M(x, 0.3, -0.7, Math.PI / 2), WHITE);
    for (let i = 0; i < 5; i++) b.gold.add(new THREE.TorusGeometry(0.19 + i * 0.035, 0.05, 6, 12), M(x, 0.3, -1.6 + i * 0.62), WHITE);
    b.gold.add(cyl(0.18, 0.32, 0.5, 8), M(x, 0.3, 1.55, Math.PI / 2), WHITE);
    b.glow.add(new THREE.TorusGeometry(0.24, 0.05, 6, 14), M(x, 0.3, 1.82), WHITE);
  },
  wing(b, k) {
    for (let i = 0; i < 3; i++) {
      const x = k * (1.85 + i * 0.5),
        z = 0.55 + i * 0.42,
        y = 0.3 + i * 0.03;
      b.gold.add(box(0.07, 0.16, 0.5), M(x, y - 0.1, z), WHITE);
      blade(b.paint, 1.15, 0.24, 0.12, IVORY, M(x, y, z - 0.6), 0, 0.7);
      for (let f = 0; f < 3; f++) blade(b.gold, 0.5, 0.4, 0.03, WHITE, M(x, y + 0.02, z + 0.25, 0, 0, (f * TAU) / 3), 0, 0.8);
      b.glow.add(box(0.09, 0.09, 0.12), M(x, y + 0.03, z + 0.58), WHITE);
    }
  },
  through(b, k) {
    // three carved plates, each lapping over the next, that follow the wing's front edge and stand proud of it
    const at = [
      [0.1, -1.05, 0.02],
      [1.3, -0.62, 0.06],
      [2.6, 0.5, 0.13],
      [3.95, 2.35, 0.24],
    ];
    for (let i = 0; i < 3; i++) {
      const [x0, z0, y0] = at[i],
        [x1, z1, y1] = at[i + 1],
        long = Math.hypot(x1 - x0, z1 - z0) + 0.16,
        turn = Math.atan2(-(z1 - z0), k * (x1 - x0));
      b.paint.add(box(long, 0.34 - i * 0.05, 0.3), M((k * (x0 + x1)) / 2, (y0 + y1) / 2 + 0.03, (z0 + z1) / 2, 0.35, turn), IVORY);
      b.gold.add(box(long, 0.07, 0.36), M((k * (x0 + x1)) / 2, (y0 + y1) / 2 + 0.2 - i * 0.02, (z0 + z1) / 2, 0.35, turn), WHITE);
      b.glow.add(box(long * 0.5, 0.05, 0.08), M((k * (x0 + x1)) / 2, (y0 + y1) / 2 + 0.25 - i * 0.02, (z0 + z1) / 2 + 0.05, 0, turn), WHITE);
    }
  },
  shave(b, k) {
    const x = k * 3.5;
    blade(b.film, 1.9, 1, 0.04, WHITE, M(x, 0.25, 1.35, -0.75, k * 0.1, Math.PI / 2), 0, 0.5);
    blade(b.gold, 2.2, 0.16, 0.1, WHITE, M(x, 0.2, 1.2, -0.95, k * 0.1), 0, 0.2);
    b.glow.add(box(0.05, 0.05, 1.3), M(x, 1.05, 2.15, -0.75, k * 0.1), WHITE);
    b.gold.add(box(0.12, 0.2, 0.8), M(x, 0.2, 1.7), WHITE);
  },
};
/** What goes on the body itself. */
const BODY: Partial<Record<WayId, (b: Batches) => void>> = {
  great(b) {
    // a fan of long feathers either side of the stern, like the end of an arrow, each with a line of light down its quill
    for (const k of sides)
      for (let i = 0; i < 3; i++) {
        const at = M(k * 0.24, 0.34 + i * 0.05, 1.5 + i * 0.16, -0.62 + i * 0.17, k * (0.24 + i * 0.2), k * -0.6),
          long = 2.9 - i * 0.35;
        blade(b.gold, long, 0.34, 0.07, WHITE, at, 0.16, 0.7);
        b.glow.add(box(0.045, 0.05, long * 0.6), at.clone().multiply(M(0, 0.07, long * 0.42)), WHITE);
      }
    b.gold.add(cyl(0.13, 0.17, 1.3, 8), M(0, 0.42, 1.8, Math.PI / 2), WHITE);
  },
  through(b) {
    for (const k of sides) blade(b.gold, 2.1, 0.5, 0.2, WHITE, M(k * 0.05, 0.08, -5.4, 0, k * 0.12, k * 0.7), 0, 0.8);
  },
};
/** One for each side, from the vent there: every ship has two, and they are the one part of any hull the camera always sees. */
const POWER: Record<PowerId, (b: Batches, k: number) => void> = {
  fire(b, k) {
    // a horn in four pieces, out and up from the vent and curling in at the tip
    const p = new THREE.Vector3(k * 0.5, 0.42, -0.75),
      d = new THREE.Vector3(),
      up = new THREE.Vector3(0, 1, 0);
    b.gold.add(new THREE.TorusGeometry(0.25, 0.07, 6, 12), M(p.x, p.y, p.z, Math.PI / 2 - 0.3, k * 0.7), WHITE);
    for (let i = 0; i < 4; i++) {
      const long = 0.52 - i * 0.03,
        r = 0.21 - i * 0.05;
      d.set(k * (0.62 - i * 0.4), 0.75, 0.28 + i * 0.22).normalize();
      const at = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d));
      b.paint.add(cyl(i === 3 ? 0.01 : r - 0.05, r, long + 0.06, 7), at.setPosition(p.x + (d.x * long) / 2, p.y + (d.y * long) / 2, p.z + (d.z * long) / 2), i > 1 ? IVORY : DARK);
      p.addScaledVector(d, long);
    }
  },
};
/** Hulls whose vents are no place for a horn, being out at a wingtip or down under the body: where it stands on those instead, for the
    right side, by ship and skin. */
const STANDS: Readonly<Record<string, readonly [number, number, number]>> = {
  'vanguard-craft': [1.7, 0.55, -0.15],
  'dragonfly-craft': [-0.08, 0.13, 1.15],
  'needle-relic': [-0.1, 0.03, 1.35],
};
/** The ember is a flame colour whatever the ship's own is. */
const EMBER = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.75, 0.12), fog: false });

export class Fittings {
  /** Everything made so far, by hull and by what it is. */
  private readonly made = new WeakMap<Hull, Map<string, THREE.Object3D[]>>();
  constructor(private readonly mats: HullMaterials) {}
  private make(parent: THREE.Object3D, fill: (b: Batches) => void) {
    const y = new Yard(this.mats, 'swift');
    y.piece(y.group, fill, ['paint', 'gold']);
    y.done([0, 0, 0], () => {}).dress();
    parent.add(y.group);
    return y.group;
  }
  /** How much further up than a vent a horn has to start, to stand on the hull there and not inside it. */
  private above(h: Hull, vent: THREE.Object3D) {
    h.group.updateWorldMatrix(true, true);
    const at = h.group.worldToLocal(vent.getWorldPosition(new THREE.Vector3())),
      p = new THREE.Vector3();
    let top = -Infinity;
    for (const [geo, m] of h.holo) {
      const { position } = geo.attributes;
      for (let i = 0; m && i < position.count; i++) {
        p.fromBufferAttribute(position, i).applyMatrix4(m);
        if (Math.abs(p.x - at.x - Math.sign(at.x) * 0.4) < 0.45 && Math.abs(p.z - at.z + 0.75) < 0.6) top = Math.max(top, p.y);
      }
    }
    return clamp(top - at.y - 0.55, 0, 1.8);
  }
  /** Shows these on a hull, and nothing else. */
  wear(h: Hull, look: string, ways: readonly WayId[], power: PowerId | null) {
    let all = this.made.get(h);
    if (!all) this.made.set(h, (all = new Map()));
    const on = new Set<string>(ways);
    if (power) on.add(power);
    for (const id of ways) {
      if (all.has(id)) continue;
      const { [id]: wing } = WING,
        { [id]: body } = BODY,
        parts: THREE.Object3D[] = [];
      if (wing && h.wings) h.wings.forEach((w, i) => parts.push(this.make(w, b => wing(b, sides[i]))));
      if (body && h.wings) parts.push(this.make(h.group, body));
      all.set(id, parts);
    }
    if (power && !all.has(power)) {
      all.set(
        power,
        h.pods.map(({ grp, s: k }) => {
          const { [look]: stand } = STANDS,
            horn = this.make((!stand && grp.parent) || h.group, b => POWER[power](b, k)),
            ember = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 1), EMBER);
          if (stand) horn.position.set(k * stand[0], stand[1], stand[2]);
          else {
            horn.position.copy(grp.position);
            horn.position.y += this.above(h, grp);
          }
          ember.position.set(k * 0.5, 0.42, -0.62);
          horn.add(ember);
          return horn;
        }),
      );
    }
    for (const [id, parts] of all) for (const p of parts) p.visible = on.has(id);
  }
}
