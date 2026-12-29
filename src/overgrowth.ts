/* SKYHENGE GUARDIANS / overgrowth.ts
   What stands on the ground that a world has come through onto (seep.ts): its own things (tokens.ts), its weather, and while its ring is sealed the void's
   crystals. All of it goes by the seal: when that bursts the void burns off outward from the ring, and what the edge of that passes comes
   to life. */
import * as THREE from 'three';
import { TAU, clamp, rand, seeded, smooth } from './config';
import { BARE, FLASH, FROST, MOSS, SAND, SEEPED, SEEPS, STARS, STORM, WHOLE, seepAt, seepSpot, taken } from './seep';
import { TIME } from './textures';
import { gem, gemMaterial } from './titan';
import { ROD, bolt, tokens } from './tokens';
import { GeoBatch, PropBatch } from './world';
import type { Out, Seep } from './seep';
import type { Seal, Seals } from './seals';
import type { Prop, VFXPool, WorldBuilder } from './world';

/** Seconds it takes to burn off. */
const LONG = 2.8,
  /** How far past a thing the fire is once that has come to life. */
  WAKE = 0.5,
  /** How far off the small things there can still be made out, and its weather. */
  FAR = 260,
  NEAR = 170;
/** What the air over each is full of: how many a second, from where to where it starts (out, side, up), and what it does from there. `k` is 1 or -1, out of the front or
    the back. */
const WEATHER: Record<number, { many: number; from: () => [out: number, side: number, up: number]; blow: (fx: VFXPool, x: number, y: number, z: number, nx: number, nz: number) => void }> = {
  // sand, low, both ways out of the ring
  [SAND]: {
    many: 34,
    from: () => [(Math.random() < 0.7 ? 1 : -1) * rand(1, 17), rand(-13, 13), rand(0.15, 1.3)],
    blow: (fx, x, y, z, nx, nz) => {
      const v = rand(7, 15);
      fx.spark(x, y, z, nx * v, rand(-0.2, 1.1), nz * v, rand(0.7, 1.5), rand(0.07, 0.17), 1.5, 1, 0.5, 0.8, 0.5);
    },
  },
  // sparks of starlight that climb
  [STARS]: {
    many: 11,
    from: () => [rand(-24, 24), rand(-18, 18), rand(0.2, 1.5)],
    blow: (fx, x, y, z) => {
      const gold = Math.random() < 0.3;
      fx.spark(x, y, z, rand(-0.5, 0.5), rand(0.8, 2.4), rand(-0.5, 0.5), rand(2, 3.6), rand(0.07, 0.16), gold ? 2.2 : 1.2, 1.5, gold ? 0.7 : 2.8, -0.1, 0.1);
    },
  },
  [FROST]: {
    many: 46,
    from: () => [rand(-13, 13), rand(-12, 12), rand(9, 21)],
    blow: (fx, x, y, z) => fx.spark(x, y, z, rand(-1.6, 0.6), rand(-3.6, -2.2), rand(-1, 1), rand(3, 4.4), rand(0.07, 0.15), 1.5, 1.7, 2, 0, 0),
  },
  // pollen
  [MOSS]: {
    many: 9,
    from: () => [rand(-14, 14), rand(-12, 12), rand(0.5, 6)],
    blow: (fx, x, y, z) => fx.spark(x, y, z, rand(-0.9, 0.9), rand(-0.1, 0.7), rand(-0.9, 0.9), rand(2, 3.8), rand(0.06, 0.13), 1.5, 1.7, 0.45, 0, 0.1),
  },
  // rain, out of the cloud and nowhere else
  [STORM]: {
    many: 90,
    from: () => [rand(-14, 9), rand(-11, 11), rand(23, 27)],
    blow: (fx, x, y, z) => fx.spark(x, y, z, 2, rand(-42, -34), 1, rand(0.62, 0.72), rand(0.045, 0.07), 0.55, 0.75, 1.1, 0, 0),
  },
  // dust that is drawn in
  [BARE]: {
    many: 20,
    from: () => [(Math.random() < 0.6 ? 1 : -1) * rand(13, 21), rand(-11, 11), rand(0.3, 1.4)],
    blow: (fx, x, y, z, nx, nz) => {
      const v = -rand(5, 9);
      fx.spark(x, y, z, nx * v, rand(1, 2.6), nz * v, rand(1.6, 2.4), rand(0.06, 0.13), 1.7, 1.2, 1.35, -0.6, -0.3);
    },
  },
};
/** Where the void's crystals have come up, as parts of the way out to the front and to the side, and how big. The big ones are at the feet of the ring
    and off to the side, and what stands in front of it is low. */
const CLUSTERS: readonly (readonly [out: number, side: number, size: number])[] = [
  [0.2, 0.6, 1.25],
  [-0.2, -0.62, 1.35],
  [0.24, -0.64, 1.1],
  [-0.22, 0.58, 0.95],
  [0.44, -0.44, 0.8],
  [0.36, 0.14, 0.42],
  [0.6, -0.12, 0.6],
  [0.72, 0.3, 0.75],
  [0.5, 0.56, 1.1],
  [0.84, -0.22, 0.5],
  [-0.42, 0.2, 0.55],
  [-0.62, -0.28, 0.8],
  [-0.5, 0.5, 0.9],
  [-0.8, 0.12, 0.5],
];
/** Crystals out of one spot, each leaning its own way. */
const cluster = () => {
  const q = seeded(431),
    b = new GeoBatch(seeded(432)),
    kinds = [gem(2.6, 6, 41, 0), gem(3.1, 5, 42, 0)],
    up = new THREE.Vector3(0, 1, 0),
    d = new THREE.Vector3();
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4 + q(),
      lean = i ? 0.35 + q() * 0.6 : 0.12,
      size = i ? 0.34 + q() * 0.34 : 0.82;
    d.set(Math.cos(a) * lean, 1, Math.sin(a) * lean).normalize();
    b.add(kinds[i % 2], new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * lean * 0.9, 0.5 * size, Math.sin(a) * lean * 0.9).addScaledVector(d, size * 1.1), new THREE.Quaternion().setFromUnitVectors(up, d), new THREE.Vector3(size, size * 1.1, size)), 0xffffff, { jitter: 0 });
  }
  return b.build();
};
interface Thing {
  /** How far out it stands, as `seepAt` counts. */
  readonly q: number;
  readonly size: number;
  readonly parts: readonly Prop[];
  readonly small?: boolean;
}
interface Patch {
  readonly seep: Seep;
  readonly seal: Seal;
  readonly crystals: Thing[];
  /** Its world's own things. */
  readonly own: Thing[];
  readonly at: THREE.Vector3;
  /** Where the edge of what is alive is: SEEPED's own number. */
  edge: number;
}

export class Overgrowth {
  private readonly list: Patch[];
  /** The lightning: which rod it comes down on, and how long until it strikes again. Just struck it is less than 0. */
  private readonly bolts: Prop[];
  private next = 2;
  private rod = 0;
  constructor(
    scene: THREE.Scene,
    root: THREE.Object3D,
    private readonly world: WorldBuilder,
    private readonly fx: VFXPool,
    private readonly seals: Seals,
    of: (door: number) => Seal,
  ) {
    const crystals = new PropBatch(scene, cluster(), gemMaterial(), SEEPS.length * CLUSTERS.length, { tint: true, still: true }),
      stand = (seep: Seep, batches: readonly PropBatch[], where: Out, size: number, turn: number, up = 0): Thing => {
        const [x, z] = seepSpot(seep, where),
          y = this.top(seep, x, z) + up;
        return {
          q: Math.min(WHOLE - WAKE, seepAt(seep, x, z)), // past that it would never be done coming to life
          size,
          parts: batches.map(b => {
            const p = b.add(root);
            p.position.set(x, y, z);
            p.rotation.y = turn;
            p.scale.setScalar(size);
            return p;
          }),
        };
      };
    this.list = SEEPS.map(seep => {
      const [X, Z] = seepSpot(seep, [0, 0]),
        [long, wide] = seep.reach;
      return {
        seep,
        seal: of(seep.door),
        at: new THREE.Vector3(X, this.top(seep, X, Z), Z),
        crystals: CLUSTERS.map(([o, c, size], i) => stand(seep, [crystals], [o * long, c * wide], size * Math.min(1, (0.35 + wide / 34)), i * 2.4)),
        own: [],
        edge: -1,
      };
    });
    for (const { parts, places, worn, small, shadow, faces } of tokens()) {
      // what sways or hangs does so within a few metres of where it is, which its reach has to allow for
      const batches = parts.map(([geo, mat]) => new PropBatch(scene, geo, mat, places.length, { shadow, data: { aLife: 1 }, still: worn }));
      for (const [door, out, side, size, turn, up] of places) {
        const patch = this.list.find(p => p.seep.door === door)!;
        if (worn) patch.own.push({ q: 0.35, size, parts: batches.map(b => b.add(patch.seal.spot)) });
        else patch.own.push({ ...stand(patch.seep, batches, [out, side], size, turn, up), small });
        if (faces) for (const p of patch.own.at(-1)!.parts) p.rotation.y = Math.atan2(patch.at.x - p.position.x, patch.at.z - p.position.z);
      }
    }
    const light = new PropBatch(scene, bolt(), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), ROD.length, { tint: true });
    this.bolts = ROD.map(([door, out, side, size, turn]) => {
      const [p] = stand(SEEPS.find(s => s.door === door)!, [light], [out, side], 1, turn, 6.3 * size).parts;
      p.scale.set(20, 30 - 6.3 * size, 20);
      p.visible = false;
      return p;
    });
  }
  /** The ground of a ring's own island, whatever else is over it. */
  private top({ door }: Seep, x: number, z: number) {
    return this.world.ringGround(door, x, z);
  }
  update(dt: number, ship: THREE.Vector3 | null = null) {
    const { fx } = this;
    for (const p of this.list) {
      const { seal, edge: was, at } = p,
        [x, y, z] = at.toArray(),
        near = ship ? Math.hypot(ship.x - x, ship.y - y, ship.z - z) : Infinity;
      // it bursts, and burns off from there; or it is open or sealed at once, as the seal itself is
      if (!seal.open) p.edge = -1;
      else if (this.seals.bursting(seal) && was < 0) p.edge = 0;
      else if (was >= 0) p.edge = Math.min(WHOLE, was + (dt / LONG) * WHOLE);
      else p.edge = WHOLE;
      const { edge } = p,
        // a ring that is only now being sealed has the void soak in from there
        void_ = SEEPED.value[p.seep.door].set(edge, Math.min(1, seal.fed + this.seals.strain(seal)), taken(seal.open ? 1 : ((seal as { soak?: number }).soak ?? 1)));
      const beat = 0.8 + 0.2 * Math.sin(TIME.value * 1.7 + x) + void_.y * 1.8;
      for (const { q, size, parts } of p.crystals) {
        const left = (1 - smooth(0, 0.12, edge - q)) * smooth(0, 0.3, void_.z - q);
        for (const o of parts) {
          o.visible = left > 0;
          o.scale.setScalar(size * Math.max(left, 0.01));
          o.tint.setRGB(0.42 * beat, 0.24 * beat, 1.35 * beat);
          if (was < q && edge >= q && edge < WHOLE)
            for (let i = 0; i < 12; i++) {
              const a = rand(TAU);
              fx.shard(o.position.x, o.position.y + rand(3) * size, o.position.z, Math.cos(a) * rand(3, 13), rand(5, 17), Math.sin(a) * rand(3, 13), rand(0.8, 1.6), rand(0.3, 0.8) * size, 0.32, 0.18, 1);
            }
        }
      }
      for (const { q, size, parts, small } of p.own) {
        const k = clamp((edge - q) / WAKE, 0, 1),
          up = k < 1 ? 1 - (1 - k) ** 3 * Math.cos(k * 7) : 1, // a little too far, and back
          life = Math.max(up, 1 - clamp((void_.z - q) / WAKE, 0, 1));
        for (const o of parts) {
          o.data.aLife[0] = life;
          o.scale.setScalar(size);
          if (small) o.visible = near < FAR;
        }
      }
      if (p.seep.kind === STORM) this.strike(dt, edge >= 1 && near < FAR * 1.6);
      if (edge < 1 || near > NEAR) continue;
      const { many, from, blow } = WEATHER[p.seep.kind];
      for (let n = dt * many * smooth(NEAR, 60, near); n > Math.random(); n--) {
        const [out, side, up] = from(),
          [px, pz] = seepSpot(p.seep, [out, side]),
          [qx, qz] = seepSpot(p.seep, [out + Math.sign(out), side]);
        blow(fx, px, this.top(p.seep, px, pz) + up, pz, qx - px, qz - pz);
      }
    }
  }
  /** Lightning, every few seconds: it comes twice, close together, and then the cloud goes on flickering for a moment. */
  private strike(dt: number, on: boolean) {
    this.next -= dt;
    if (this.next < -0.7) {
      this.next = rand(2.2, 6.5);
      this.rod = (Math.random() * ROD.length) | 0;
    }
    const t = on && this.next < 0 ? -this.next : -1,
      light = t < 0 ? 0 : Math.max(Math.exp(-t * 14), t > 0.13 ? 0.8 * Math.exp((0.13 - t) * 7) : 0);
    FLASH.value = light;
    this.bolts.forEach((b, i) => {
      b.visible = i === this.rod && light > 0.22;
      b.tint.setRGB(2.2 * light, 3.6 * light, 6 * light);
    });
  }
}
