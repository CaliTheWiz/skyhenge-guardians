/* SKYHENGE GUARDIANS / caverns.ts
   Rock of the free reef that one can fly through: arches, pillars that are eaten away below and wide above, long heads with a tunnel in them that has windows to the sky, and the gates of an older
   ring of stones that the sea has taken. A table of heights (lagoon.ts) has no room for any of that, so these are cut like the ice was (icework.ts) and set down on the floor, where it is deep enough and
   out of the way of the great wave. Corals are planted all over them, hanging from the roofs too. */
import * as THREE from 'three';
import { TAU, clamp, lerp, seeded } from './config';
import { RING, START } from './icefield';
import { SEA } from './icelook';
import { Block, Mould, noise } from './icework';
import { bend } from './breaker';
import { CAYS, DROWNED, HOLE, ROUND, brow, sand } from './lagoon';
import type { Corals, Plant } from './corals';
import type { Icefield } from './icefield';
import type { Cut, Fn } from './icework';
import type { Making } from './making';

const wear = (x: number, y: number, z: number, k: number) => k * (noise(x * 0.11 + k, y * 0.11, z * 0.11) - 0.5) * 2 + k * 0.45 * (noise(x * 0.33, y * 0.33 + k, z * 0.33) - 0.5) * 2;
/** Joins two things without a crease. */
const melt = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const box = (x: number, y: number, z: number, w: number, h: number, d: number) => {
  const a = Math.abs(x) - w,
    b = Math.abs(y) - h,
    c = Math.abs(z) - d;
  return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0);
};
const arch: Fn = (x, y, z) => {
  const r = Math.hypot(x / 1.3, y) - 25,
    th = 7.5 + 2.5 * Math.sin(Math.atan2(y, x) * 3 + 1) + (y < 4 ? (4 - y) * 0.5 : 0);
  return (Math.hypot(r, z * 0.85) - th + wear(x, y, z, 3)) * 0.75;
};
/** Wide above, where the sun is, and eaten away below, with a window through its head. */
const stool: Fn = (x, y, z) => {
  const t = clamp(y / 36, -0.2, 1),
    R = 8.5 + 17 * clamp((t - 0.34) / 0.45, 0, 1) ** 1.5 + 9 * clamp(0.16 - t, 0, 0.4),
    d = Math.max((Math.hypot(x, z) - R) * 0.72, y - 35);
  return Math.max(d, 6.5 - Math.hypot(x * 0.8 - 3, y - 20 - x * 0.1)) + wear(x, y, z, 2.6);
};
const tunnel: Fn = (x, y, z) => {
  const k = clamp(1 - (x / 58) ** 2, 0, 1) ** 0.4,
    hill = Math.hypot(Math.max(Math.abs(x) - 30, 0) * 0.8, (y + 2) * 0.85, z) - 30 * lerp(0.5, 1, k),
    mid = 9 * Math.sin(x * 0.062),
    way = Math.hypot(y - 11.5 - 2 * Math.sin(x * 0.07), (z - mid) * 0.82) - 9.5;
  let gone = -way;
  for (const [a, r] of [[-20, 7], [12, 8.5]]) gone = Math.max(gone, y > 8 ? r - Math.hypot(x - a, z - mid) : -1e3);
  return (Math.max(hill, gone) + wear(x, y, z, 2)) * 0.8;
};
/** Two stones and one across. */
const gate: Fn = (x, y, z) => Math.min(melt(box(Math.abs(x) - 11.5, y - 12, z, 3.6, 17, 3.4) - 0.8, 1e3, 1), box(x, y - 31.5, z, 17.5, 2.9, 4) - 0.8) + wear(x, y, z, 0.9);
/** What there is: how high each is as it was cut, and how far it may stick out of the sea. */
const CUTS: Record<'arch' | 'stool' | 'tunnel' | 'gate', { readonly cut: Cut; readonly high: number; readonly out: number }> = {
  arch: { cut: { lo: [-46, -7, -15], hi: [46, 39, 15], cell: 2.3, f: arch }, high: 35, out: -4 },
  stool: { cut: { lo: [-31, -7, -31], hi: [31, 41, 31], cell: 2.5, f: stool }, high: 36, out: 2.5 },
  tunnel: { cut: { lo: [-68, -7, -34], hi: [68, 39, 34], cell: 2.8, f: tunnel }, high: 33, out: -4 },
  gate: { cut: { lo: [-22, -7, -8], hi: [22, 38, 8], cell: 1.7, f: gate }, high: 35, out: -6 },
};
type Shape = keyof typeof CUTS;

export class Caverns {
  readonly root = new THREE.Group();
  readonly blocks: Block[] = [];
  constructor(
    private readonly field: Icefield,
    private readonly corals: Corals,
  ) {}
  *raise(mat: THREE.Material): Making<void> {
    const moulds = {} as Record<Shape, Mould>;
    for (const k of Object.keys(CUTS) as Shape[]) moulds[k] = yield* Mould.cast(CUTS[k].cut, [1, 2]);
    const q = seeded(8086),
      spots: { shape: Shape; x: number; s: number; yaw: number; size: number }[] = [];
    for (let i = 0; i < DROWNED.of; i++) {
      if (i === 2 || i === 5) continue; // these have fallen
      const a = (i / DROWNED.of) * TAU;
      spots.push({ shape: 'gate', x: DROWNED.x + Math.sin(a) * DROWNED.r, s: DROWNED.s + Math.cos(a) * DROWNED.r, yaw: -a, size: 1.15 });
    }
    const free = (x: number, s: number, more: number) =>
      Math.abs(x - bend(s)) > (s < 8350 ? 190 : 0) &&
      Math.hypot(x, s - RING.s) > 470 &&
      Math.hypot(x - HOLE.x, s - HOLE.s) > 200 &&
      Math.hypot(x - DROWNED.x, s - DROWNED.s) > 130 &&
      Math.abs(Math.hypot(x - ROUND.x, s - ROUND.s) - ROUND.r) > 105 &&
      CAYS.every(([a, b, r]) => Math.hypot(x - a, s - b) > r * 1.7 + 30) &&
      spots.every(o => Math.hypot(o.x - x, o.s - s) > more);
    for (let i = 0, n = 0; i < 9000 && n < 22; i++) {
      const s = 5900 + q() * 3500,
        wall = n % 4 === 3, // every fourth stands out from the outer wall, on one of its steps
        x = wall ? brow(s) - 20 - q() * 50 : (q() * 2 - 1) * 720,
        deep = SEA - sand(x, START - s),
        shape = (wall ? ['arch', 'tunnel'] : ['stool', 'arch', 'tunnel', 'stool'])[n % (wall ? 2 : 4)] as Shape;
      if (x < brow(s) - 90 || deep < (wall ? 44 : 23) || deep > (wall ? 90 : 46) || !free(x, s, 150) || uneven(x, START - s) > (wall ? 26 : 17)) continue;
      const { high, out } = CUTS[shape];
      spots.push({ shape, x, s, yaw: wall ? Math.PI / 2 + (q() - 0.5) : q() * TAU, size: wall ? 1.25 : clamp((deep + out + (shape === 'stool' ? q() * 3 - 3 : -q() * 8)) / high, 0.62, 1.35) });
      n++;
    }
    yield;
    // the old ring has a garden of giant clams in the middle
    for (let i = 0; i < 15; i++) {
      const a = i * 2.4,
        x = DROWNED.x + Math.sin(a) * 6.5 * Math.sqrt(i),
        z = START - DROWNED.s + Math.cos(a) * 6.5 * Math.sqrt(i);
      this.corals.plant({ kind: i % 5 === 4 ? 'anemone' : 'clam', at: new THREE.Vector3(x, sand(x, z) - 0.2, z), out: UP, size: 2.6 - i * 0.07 });
    }
    for (const { shape, x, s, yaw, size } of spots) {
      const z = START - s,
        m = moulds[shape],
        b = new Block(m, [], size);
      // as deep as the lowest place under it
      let y = sand(x, z);
      for (let k = 0; k < 8; k++) y = Math.min(y, sand(x + Math.sin((k / 8) * TAU) * 22 * size, z + Math.cos((k / 8) * TAU) * 22 * size) + 5);
      b.at.set(x, y - 1, z);
      b.q.setFromAxisAngle(UP, yaw);
      b.on = false;
      b.set();
      this.blocks.push(b);
      this.field.ice.more.push(b);
      const lod = new THREE.LOD();
      m.shapes.forEach((g, i) => lod.addLevel(new THREE.Mesh(g, mat), i * 150));
      lod.addLevel(new THREE.Object3D(), 620);
      lod.position.copy(b.at);
      lod.quaternion.copy(b.q);
      lod.scale.setScalar(size);
      this.root.add(lod);
      this.dress(b, shape, q);
      yield;
    }
  }
  /** Corals on all sides of one. */
  private dress(b: Block, shape: Shape, q: () => number) {
    const g = b.mould.shapes[0],
      p = g.attributes.position,
      n = g.attributes.normal,
      many = { arch: 90, stool: 110, tunnel: 190, gate: 22 }[shape];
    const top = ['antlers', 'table', 'knobs', 'brain', 'cabbage', 'anemone', 'antlers', 'toadstool'] as const,
      side = ['fan', 'tree', 'fan', 'pipes', 'cabbage', 'whips', 'tree'] as const,
      under = ['tree', 'tree', 'fan', 'whips'] as const;
    for (let i = 0; i < many; i++) {
      const j = (q() * p.count) | 0;
      _n.fromBufferAttribute(n, j).applyQuaternion(b.q);
      b.world(_p.fromBufferAttribute(p, j));
      if (_p.y > SEA - 1.5 || _p.y < sand(_p.x, _p.z) + 1) continue;
      const from: readonly Plant['kind'][] = _n.y > 0.55 ? top : _n.y > -0.35 ? side : under,
        kind = from[(q() * from.length) | 0];
      this.corals.plant({ kind, at: _p.clone().addScaledVector(_n, -0.3), out: _n.clone().addScaledVector(UP, _n.y > -0.35 ? 0.35 : 0).normalize(), size: (_n.y > -0.35 ? 0.8 : 0.6) + q() * q() * (shape === 'gate' ? 0.8 : 1.3) });
    }
  }
  show(on: boolean) {
    for (const b of this.blocks) b.on = on;
  }
}
/** How much higher the floor is on one side of a place than on the other: what stands on a slope is buried in it. */
const uneven = (x: number, z: number) => {
  let lo = Infinity,
    hi = -Infinity;
  for (let k = 0; k < 12; k++) {
    const r = k % 2 ? 26 : 13,
      y = sand(x + Math.sin((k / 12) * TAU) * r, z + Math.cos((k / 12) * TAU) * r);
    lo = Math.min(lo, y);
    hi = Math.max(hi, y);
  }
  return hi - lo;
};
const UP = new THREE.Vector3(0, 1, 0),
  _n = new THREE.Vector3(),
  _p = new THREE.Vector3();
