/* SKYHENGE GUARDIANS / remnants.ts
   What the storm has left of the course once the desert is free: here and there something people built still stands out of the sand, as deep in
   it as the course now lies, and leaning. It stands where it stood in the race, so whoever has flown that finds the way to the den by it. */
import * as THREE from 'three';
import { TAU, fbm, seeded, smooth } from './config';
import { BEAM, GATE, SKYLIGHT, UNDER } from './gorge';
import { arch, column, drum, gateway, obelisk, stand } from './masonry';
import { STONES, heap, hewn } from './ruins';
import { hawk, titled } from './statues';
import { boulder } from './stones';
import { GL_NOISE, TIME } from './textures';
import { POSTS, THRONES } from './carvings';
import { GeoBatch, M } from './world';
import type { Gorge } from './gorge';
import type { Making } from './making';
import type { Strata } from './strata';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const worn = { jitter: 0.05 };
/** Where an arch of the course still shows: half as wide as its way through, how deep it has sunk, how it leans, and the end its beam has slid off. */
const ARCHES: readonly (readonly [s: number, half: number, sunk: number, lean: number, down: 1 | -1 | 0])[] = [
  [860, 26, 9, 0.05, 0],
  [2960, 30, 14, -0.08, 1],
  [7700, 30, 11, 0.07, -1],
  [8380, 28, 7, -0.04, 0],
];
/** Halls that had columns. */
const HALLS: readonly (readonly [s: number, a: number])[] = [
  [1840, -30],
  [4420, 44],
  [7660, -96],
];
const WALLS: readonly (readonly [s: number, a: number, wide: number])[] = [
  [2140, 18, 58],
  [5080, -40, 40],
  [7140, -14, 64],
];
const GIANTS: readonly (readonly [s: number, a: number, size: number, sunk: number, broken: boolean])[] = [
  [1720, 74, 1.5, 9, false],
  [3010, 88, 1.2, 14, true],
  [4760, -86, 1.4, 6, false],
  [GATE - 20, 78, 1.4, 10, false],
];

/** What of the course is left, for whoever strews the sand round it: where along it, how far to the right, and how wide. */
export const LEFT: readonly (readonly [s: number, a: number, r: number])[] = [
  ...ARCHES.flatMap(([s, half]) => [-1, 1].map(k => [s, k * (half + 3), 11] as const)),
  ...HALLS.flatMap(([s, a]) => [0, 34].flatMap(d => [-15, 15].map(x => [s + d, a + x, 17] as const))),
  ...WALLS.flatMap(([s, a, wide]) => Array.from({ length: Math.ceil(wide / 9) * 2 }, (_, i) => [s, a - wide + 4 + i * 9, 12] as const)),
  ...GIANTS.map(([s, a, size]) => [s, a, 18 * size] as const),
  ...[-52, -34, -12, 12, 34, 52].map(a => [GATE, a, 17] as const),
  [GATE + 60, -78, 28],
];

export class Remnants {
  private rng = seeded(4141);
  /** Whether it is the shape for far off that is being made, which has nothing to say about where one can fly. */
  private far = false;
  constructor(
    private readonly g: Gorge,
    private readonly st: Strata,
  ) {}
  private tone() {
    return STONES[(this.rng() * 4) | 0];
  }
  /** Builds something at a spot of the course, on the free sand: `at` stands on that, facing along the way. */
  private build(s: number, a: number, make: (b: GeoBatch, at: THREE.Matrix4) => void, reach = 1100) {
    const { g } = this;
    this.st.own(
      g.main,
      s,
      (b, _, far) => {
        this.far = far;
        this.rng = seeded(s + Math.round(a));
        const p = g.place(s, a, 0, V());
        make(b, M(p.x, g.wild(p.x, p.z), p.z, 0, g.at(s).yaw));
      },
      0.45,
      0,
      'free',
      reach,
    );
  }
  /** Nobody flies through that: round, `r` wide, up to `top` and, if it hangs, down to `foot`. */
  private hard(at: THREE.Matrix4, x: number, y: number, z: number, r: number, foot?: number) {
    if (this.far) return;
    const p = V(x, y, z).applyMatrix4(at);
    this.g.rock({ x: p.x, z: p.z, r, top: p.y, foot: foot === undefined ? undefined : p.y - foot }, 'free');
  }
  /** Sand that lies against what stands there, on the side away from the wind most of all. */
  private bank(at: THREE.Matrix4, x: number, z: number, wide: number, long: number, tall: number, s: number) {
    if (this.far) return;
    const p = V(x, 0, z).applyMatrix4(at);
    this.st.sand(heap(M(p.x, 0, p.z, 0, this.g.at(s).yaw), wide, long, tall, (x, z) => this.g.wild(x, z), 20), s, s, 'free');
  }
  *raise(): Making<void> {
    for (const q of ARCHES) {
      this.arch(...q);
      yield;
    }
    for (const q of HALLS) {
      this.hall(...q);
      yield;
    }
    for (const q of WALLS) {
      this.wall(...q);
      yield;
    }
    for (const [i, [s, a, size, sunk, broken]] of GIANTS.entries()) {
      const { g } = this,
        p = g.place(s, a, 0, V()),
        yaw = g.at(s).yaw,
        k = a > 0 ? -1 : 1,
        at = M(p.x, g.wild(p.x, p.z), p.z, 0, yaw);
      this.far = false;
      this.rng = seeded(s + Math.round(a));
      const seat = at.clone().multiply(M(0, -sunk, 0, 0.05, k * 0.45, a > 0 ? 0.09 : -0.07, size));
      this.st.guardian(broken ? 'broken' : 'whole', seat, s, false, 'free', 1100);
      this.st.own(g.main, s + 0.3, b => titled(b, seat, THRONES.backs[i]), 0.45, 0, 'free', 1100);
      this.hard(at, 0, 30 * size - sunk, 0, 11 * size);
      this.bank(at, 0, 4, 24 * size, 28 * size, 3.5, s);
      if (broken) {
        // what it looked with lies before it, up to the cheek
        p.set(k * 20, 0, 26).applyMatrix4(at);
        this.st.guardian('head', M(p.x, g.wild(p.x, p.z) + 2.4, p.z, -0.3, yaw + k * 0.7, k * 0.9, size), s, false, 'free', 1100);
        this.bank(at, k * 20, 26, 10, 11, 1.4, s);
      }
      yield;
    }
    this.stones();
    yield;
    this.gate();
    yield;
    this.crown();
  }
  private arch(s: number, half: number, sunk: number, lean: number, down: number) {
    this.build(s, 0, (b, flat) => {
      const { rng } = this,
        at = flat.clone().multiply(M(0, -sunk, 0, lean * 0.6, 0.12 * (rng() - 0.5), lean)),
        x = half + 3,
        n = Math.max(3, Math.round(half / 6)),
        w = (x * 2 + 8) / n;
      arch(b, at, half, 4, UNDER, BEAM, rng, down, sunk < 10 ? POSTS.sunk : []);
      for (const k of [-1, 1]) {
        this.hard(at, k * x, UNDER - (k === down ? 6.7 : 0), 0, 4.4);
        this.bank(flat, k * x, 0, 11, 13, 2.6, s);
      }
      for (let i = 0; i < n; i++) {
        const u = -x - 4 + w * (i + 0.5);
        if (!down || u * down <= x * 0.12) this.hard(at, u, UNDER + BEAM, 0, w / 2, BEAM);
      }
      if (!down) return;
      // what fell of it lies in the sand under the gap
      for (let i = 0; i < 3; i++) {
        const u = down * (x * 0.35 + i * 9),
          p = V(u, 0, 6 + rng() * 9).applyMatrix4(flat);
        b.add(hewn(w - 0.4, BEAM, 5, 0.4, i, 0.6), M(p.x, this.g.wild(p.x, p.z) + 0.3 + i * 0.4, p.z, 0.3 * rng(), rng() * 2, 0.2 + 0.3 * rng()), this.tone(), worn);
      }
      this.bank(flat, down * (x * 0.35 + 9), 11, 16, 9, 1.5, s);
    });
  }
  /** A row of columns, of which most are broken off, and one lies there in pieces. */
  private hall(s: number, a: number) {
    for (const k of [0, 1])
      this.build(s + k * 34, a, (b, at) => {
        const { rng } = this,
          low = (x: number, z: number) => {
            const p = V(x, 0, z).applyMatrix4(at);
            return this.g.wild(p.x, p.z) - at.elements[13];
          };
        for (const x of [-17, 0, 17]) {
          const tall = 6 + 26 * rng() ** 1.4,
            whole = tall > 20;
          column(b, at.clone().multiply(M(x, low(x, 0) - 4, 0, (rng() - 0.5) * 0.14, 0, (rng() - 0.5) * 0.16)), 2.4, whole ? tall + 5 : 32, rng, whole ? undefined : tall + 3);
          this.hard(at, x, low(x, 0) + tall - 2, 0, 3);
          this.bank(at, x, 0, 7, 8, 1.6, s + k * 34);
        }
        const turn = rng() * TAU;
        for (let j = 0; j < 4; j++) {
          const [x, z] = [8 + Math.cos(turn) * j * 6.2, 16 + Math.sin(turn) * j * 6.2];
          drum(b, at.clone().multiply(M(x, low(x, z) + 0.9 - j * 0.35, z, 0, Math.PI / 2 - turn + rng() * 0.3, rng() * 6)), 2.3, 5, rng);
        }
      }, 900);
  }
  /** The stump of a wall right across the way. */
  private wall(s: number, a: number, wide: number) {
    this.build(s, a, (b, at) => {
      const { rng } = this,
        low = (x: number, z: number) => {
          const p = V(x, 0, z).applyMatrix4(at);
          return this.g.wild(p.x, p.z) - at.elements[13];
        };
      for (let j = -1; j < 5; j++)
        for (let x = -wide - (Math.abs(j) % 2) * 4; x < wide; ) {
          const long = 7.4 + rng() * 2.8,
            mid = x + long / 2,
            high = 23 * smooth(0.28, 0.6, fbm(mid * 0.05 + s, 4)) * smooth(1, 0.7, Math.abs(mid) / wide) - 2;
          x += long;
          if (j * 4.6 - 3 > high) continue;
          b.add(hewn(long - 0.09, 4.52, 5.4 + rng() * 0.5, 0.22, j * 9 + mid, 0.55), at.clone().multiply(M(mid, j * 4.6 - 1.6, 0, 0, (rng() - 0.5) * 0.04, (rng() - 0.5) * 0.02)), this.tone(), worn);
          if ((j + 1) * 4.6 - 3 > high) this.hard(at, mid, j * 4.6 + 0.6, 0, long / 2);
        }
      for (let i = 0; i < 9; i++) {
        const [x, z] = [(rng() - 0.5) * wide * 2.2, 7 + rng() * 14];
        b.add(hewn(4 + rng() * 4, 3.4, 4.6, 0.3, i, 0.7), at.clone().multiply(M(x, low(x, z) + 0.3, z, rng(), rng() * 3, rng())), this.tone(), worn);
      }
      for (let x = -wide + 8; x < wide; x += 19) this.bank(at, x, 1, 14, 11, 1.4 + 2 * rng(), s);
    });
  }
  /** The tall stones that showed the way still do, those that stand. */
  private stones() {
    for (let s = 680, k = 1; s < GATE - 240; s += 260, k = -k) {
      const c = { ...this.g.at(s) },
        a = k * Math.min(c.w + 9, 46),
        p = this.g.place(s, a, 0, V());
      if (this.g.littered(p.x, p.z, 6)) continue;
      this.build(s, a, (b, at) => {
        const lean = (this.rng() - 0.5) * 0.5,
          stand = at.clone().multiply(M(0, -5 - this.rng() * 5, 0, lean * 0.6, 0.8, lean)),
          top = V(0, 22, 0).applyMatrix4(stand);
        obelisk(b, stand, 24, this.rng, 0.52);
        this.bank(at, 0, 0, 7, 8, 1.7, s);
        if (!this.far) this.g.rock({ x: (top.x + p.x) / 2, z: (top.z + p.z) / 2, r: 3.4, top: top.y - 2 }, 'free');
      }, 800);
    }
  }
  /** The ring of the finish, let down into the sand on one side, with some of its blocks gone and no light in it. */
  private gate() {
    this.build(GATE, 0, (b, flat) => {
      const at = flat.clone().multiply(M(4, -15, 0, -0.09, 0.1, -0.17)),
        { rng } = this,
        R = 25,
        up = 23,
        n = 22,
        low = (x: number, z: number) => {
          const p = V(x, 0, z).applyMatrix4(flat);
          return this.g.wild(p.x, p.z) - flat.elements[13];
        };
      gateway(b, at, R, up, -3, rng, true);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU,
          p = V(Math.cos(a) * R, up + Math.sin(a) * R, 0).applyMatrix4(at);
        if (i > 2 && i < 6) continue;
        if (!this.far) this.g.rock({ x: p.x, z: p.z, r: 4.4, top: p.y + 4, foot: p.y - 4 }, 'free');
      }
      for (const k of [-1, 1])
        for (let i = 0; i < 3; i++) {
          this.hard(at, k * (33 + i * 9.6), 56 - i * 13 - (k > 0 && !i ? 17 : 0) - 2, i * -2, 6);
          this.bank(flat, k * (33 + i * 9.6) + 4, 2, 12, 13, 2.4, GATE);
        }
      this.bank(flat, 4, 0, 24, 13, 3, GATE);
      for (const [x, z, r] of [
        [14, 15, 0.4],
        [23, 21, 1.1],
        [31, 12, 0.2],
      ])
        b.add(hewn(6.6, 7, 7, 0.4, x, 0.6), flat.clone().multiply(M(x, low(x, z) + 0.6, z, 0.3, r, 0.5)), STONES[2], worn);
      // the hawk that looked out from the tower on that side
      hawk(b, flat.clone().multiply(M(48, low(48, 24) + 2.6, 24, -0.25, 0.5, 0.8, 1.25)), STONES[2]);
      this.bank(flat, 48, 24, 8, 9, 1.2, GATE);
      // one block of the steps the crowd sat on
      stand(b, flat.clone().multiply(M(0, low(-80, 60) - 7, 60, 0.04, 0, 0.05)), -1, 62, 31, -6.2, rng);
      for (let j = -1; j < 2; j++) this.hard(flat, -84, low(-80, 60) + 9, 60 + j * 11, 11);
      this.bank(flat, -78, 60, 30, 24, 3, GATE);
    }, 1500);
  }
  /** Fangs of rock round the hole in the den's roof, and the light of what grows down there standing in the air over it. */
  private crown() {
    const { g, rng } = this,
      d = g.den,
      b = new GeoBatch(seeded(12)),
      n = 9;
    for (let i = 0; i < n; i++) {
      const a = ((i + (rng() - 0.5) * 0.5) / n) * TAU,
        out = SKYLIGHT.r + 17 + rng() * 9,
        tall = i % 3 ? 15 + rng() * 9 : 32 + rng() * 14,
        r = 4.6 + tall * 0.13,
        x = d.x + Math.cos(a) * out,
        z = d.z + Math.sin(a) * out,
        y = g.wild(x, z);
      // each leans in over the hole a little, like teeth round a mouth
      b.add(boulder(60 + i, 9, 2), M(x, y + tall * 0.34, z, 0, -a, 0.24, r, tall * 0.72, r * 0.86), 0xffffff, { jitter: 0.08, sharp: 32 });
      for (const k of [-1, 1]) b.add(boulder(80 + i * 2 + k, 9, 1), M(x + Math.cos(a + k) * r * 1.3, y + 1, z + Math.sin(a + k) * r * 1.3, 0.2, a, 0.2 * k, r * 0.7, 3.4, r * 0.6), 0xffffff, { jitter: 0.08, sharp: 32 });
      g.rock({ x, z, r: r * 1.05, top: y + tall * 0.9 }, 'free');
    }
    const m = new THREE.Mesh(this.st.plain(b.build()), this.st.rock);
    m.castShadow = m.receiveShadow = true;
    this.st.add(m, g.long - 700, g.long, undefined, 'free');
    const glow = new THREE.Mesh(
      new THREE.CylinderGeometry(SKYLIGHT.r + 16, SKYLIGHT.r - 6, 230, 40, 1, true),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: { uTime: TIME },
        vertexShader: 'varying vec2 vU; varying float vR; varying float vD; void main(){ vU = uv; vec4 p = modelViewMatrix * vec4(position, 1.); vD = exp(-length(p.xyz) / 1100.); vR = abs(dot(normalize(normalMatrix * normal), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }',
        fragmentShader: `varying vec2 vU; varying float vR; varying float vD; uniform float uTime; ${GL_NOISE} void main(){ float n = vn(vec2(vU.x * 26., vU.y * 2. - uTime * .12)), up = 1. - vU.y; gl_FragColor = vec4(mix(vec3(.2, .62, .74), vec3(.42, .3, .86), vn(vec2(vU.x * 9. + 3., uTime * .1))) * vR * vR * up * up * (.35 + .8 * n) * .62 * vD, 1.); }`,
      }),
    );
    glow.position.set(d.x, d.y + d.dome(SKYLIGHT.r) + SKYLIGHT.lip + 108, d.z);
    this.st.add(glow, g.long - 2600, g.long, undefined, 'free');
  }
}
