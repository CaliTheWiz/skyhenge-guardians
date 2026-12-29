/* SKYHENGE GUARDIANS / overgrowth.ts
   What stands on the ground that a world has come through onto (seep.ts): its plants, what blows over it, and while its ring is sealed the void's
   crystals. All of it goes by the seal: when that bursts the void burns off outward from the ring, and what the edge of that passes comes
   to life. */
import * as THREE from 'three';
import { TAU, clamp, rand, seeded, smooth } from './config';
import { PALM, datePalm, palmMaterials } from './flora';
import { SEEPED, SEEPS, WHOLE, seepAt, seepSpot, taken } from './seep';
import { TIME } from './textures';
import { gem, gemMaterial } from './titan';
import { GeoBatch, PropBatch } from './world';
import type { Out, Seep } from './seep';
import type { Seal, Seals } from './seals';
import type { Prop, VFXPool, WorldBuilder } from './world';

/** Seconds it takes to burn off. */
const LONG = 2.8;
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
/** The palms: where, how tall beside a full-grown one, and how each is turned. */
const PALMS: readonly (readonly [door: number, out: number, side: number, size: number, turn: number])[] = [
  [1, 9.2, 18.4, 0.86, 0.4],
  [1, 18.6, 17.6, 0.74, 2.6],
  [1, 14.2, 20.4, 0.58, 4.4],
  [1, -12.6, 16.8, 0.7, 1.4],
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
/** A palm that hangs dead while `aLife` is 0. */
const living = (m: THREE.Material, crown: boolean) => {
  m.onBeforeCompile = s => {
    s.uniforms.uTime = TIME;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aLife; uniform float uTime; varying float vLife;')
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = position; vLife = aLife;
        ${
          crown
            ? `if (position.y > 4.6) {
          vec3 top = vec3(${PALM.toArray().map(v => v.toFixed(2)).join(', ')}), r = position - top;
          float far = length(r.xz), t = uTime + instanceMatrix[3].x;
          r.y += far * (.05 * sin(t * 1.4 + r.x * .5) + .03 * sin(t * 3.1 + r.z)) * aLife;
          r.xz += far * .035 * sin(t * 1.1) * aLife;
          transformed = top + mix(vec3(r.x * .4, r.y * .3 - far * .9, r.z * .4), r, aLife);
        } else transformed.y *= .45 + .55 * aLife;`
            : ''
        }`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLife;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(vec3(.62, .52, .74) * (.05 + dot(diffuseColor.rgb, vec3(.4, .45, .15))), diffuseColor.rgb, vLife);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vLife;');
  };
  m.customProgramCacheKey = () => `living${+crown}`;
  return m;
};

interface Thing {
  /** How far out it stands, as `seepAt` counts. */
  readonly q: number;
  readonly size: number;
  readonly parts: readonly Prop[];
}
interface Patch {
  readonly seep: Seep;
  readonly seal: Seal;
  readonly crystals: Thing[];
  readonly plants: Thing[];
  readonly at: THREE.Vector3;
  /** Where the edge of what is alive is: SEEPED's own number. */
  edge: number;
}

export class Overgrowth {
  private readonly list: Patch[];
  constructor(
    scene: THREE.Scene,
    root: THREE.Object3D,
    private readonly world: WorldBuilder,
    private readonly fx: VFXPool,
    private readonly seals: Seals,
    of: (door: number) => Seal,
  ) {
    const [wood, leaf] = datePalm(seeded(77)),
      [bark, frond] = palmMaterials(),
      crystals = new PropBatch(scene, cluster(), gemMaterial(), SEEPS.length * CLUSTERS.length, { tint: true, still: true }),
      woods = new PropBatch(scene, wood, living(bark, false), PALMS.length, { shadow: true, data: { aLife: 1 }, still: true }),
      leaves = new PropBatch(scene, leaf, living(frond, true), PALMS.length, { shadow: true, data: { aLife: 1 }, still: true });
    this.list = SEEPS.map(seep => {
      const stand = (batches: readonly PropBatch[], where: Out, size: number, turn: number): Thing => {
        const [x, z] = seepSpot(seep, where),
          y = world.ground(x, z, world.islands[0].base + 400);
        return {
          q: seepAt(seep, x, z),
          size,
          parts: batches.map(b => {
            const p = b.add(root);
            p.position.set(x, this.top(seep, x, z) ?? y, z);
            p.rotation.y = turn;
            p.scale.setScalar(size);
            return p;
          }),
        };
      };
      const [X, Z] = seepSpot(seep, [0, 0]);
      return {
        seep,
        seal: of(seep.door),
        at: new THREE.Vector3(X, this.top(seep, X, Z), Z),
        crystals: CLUSTERS.map(([o, c, size], i) => stand([crystals], [o * seep.reach[0], c * seep.reach[1]], size, i * 2.4)),
        plants: PALMS.filter(p => p[0] === seep.door).map(([, o, c, size, turn]) => stand([woods, leaves], [o, c], size, turn)),
        edge: -1,
      };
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
      for (const { q, size, parts } of p.plants) {
        const k = clamp((edge - q) / 0.5, 0, 1),
          up = k < 1 ? 1 - (1 - k) ** 3 * Math.cos(k * 7) : 1, // a little too far, and back
          life = Math.max(up, 1 - clamp((void_.z - q) / 0.5, 0, 1));
        for (const o of parts) {
          o.data.aLife[0] = life;
          o.scale.setScalar(size);
        }
      }
      // sand that blows out over it, low, both ways out of the ring
      if (edge < 1 || near > 170) continue;
      for (let n = dt * 34 * smooth(170, 60, near); n > Math.random(); n--) {
        const side = rand(-13, 13),
          way = Math.random() < 0.7 ? 1 : -1,
          out = way * rand(1, 17),
          [px, pz] = seepSpot(p.seep, [out, side]),
          [qx, qz] = seepSpot(p.seep, [out + way, side]),
          v = rand(7, 15);
        fx.spark(px, (this.top(p.seep, px, pz) ?? y) + rand(0.15, 1.3), pz, (qx - px) * v, rand(-0.2, 1.1), (qz - pz) * v, rand(0.7, 1.5), rand(0.07, 0.17), 1.5, 1, 0.5, 0.8, 0.5);
      }
    }
  }
}
