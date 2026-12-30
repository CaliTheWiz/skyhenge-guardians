/* SKYHENGE GUARDIANS / remnants.ts
   What the storm has left of the course once the desert is free: here and there something people built still stands out of the sand, as deep in
   it as the course now lies, and leaning. It stands where it stood in the race, so whoever has flown that finds the way to the den by it. */
import * as THREE from 'three';
import { TAU, fbm, seeded, smooth } from './config';
import { BEAM, GATE, SKYLIGHT, UNDER } from './gorge';
import { boulder } from './stones';
import { GL_NOISE, TIME } from './textures';
import { GeoBatch, M, box, cyl } from './world';
import type { Gorge } from './gorge';
import type { Making } from './making';
import type { Strata } from './strata';
import type { Wastes } from './wastes';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TONES = [0xcfae7c, 0xc49d6c, 0xd9bd8e, 0xb98f60];
const gold = { gold: 1, jitter: 0.1 },
  worn = { rough: 0.45, jitter: 0.14 };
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

export class Remnants {
  private readonly rng = seeded(4141);
  constructor(
    private readonly g: Gorge,
    private readonly st: Strata,
    private readonly wastes: Wastes,
  ) {}
  private tone() {
    return TONES[(this.rng() * 4) | 0];
  }
  /** Builds something at a spot of the course, on the free sand: `at` stands on that, facing along the way. */
  private build(s: number, a: number, make: (b: GeoBatch, at: THREE.Matrix4) => void, reach = 1100) {
    const { g } = this;
    this.st.own(
      g.main,
      s,
      b => {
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
    const p = V(x, y, z).applyMatrix4(at);
    this.g.rock({ x: p.x, z: p.z, r, top: p.y, foot: foot === undefined ? undefined : p.y - foot }, 'free');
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
    for (const [s, a, size, sunk, broken] of GIANTS) {
      this.build(s, a, (b, at) => {
        this.hard(at, 0, 30 * size - sunk, 0, 11 * size);
        this.wastes.giant(b, at.clone().multiply(M(0, -sunk, 0, 0.05, (a > 0 ? -1 : 1) * 0.45, a > 0 ? 0.09 : -0.07, size)), broken);
      });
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
        put = (g: THREE.BufferGeometry, m: THREE.Matrix4, o: object, colour = this.tone()) => b.add(g, at.clone().multiply(m), colour, o),
        x = half + 3;
      for (const k of [-1, 1]) {
        const gone = k === down ? 1 : 0; // the top block of that leg went with the beam
        for (let i = 0; i < 4 - gone; i++) put(box(6.4 - i * 0.35, UNDER / 4 + 0.1, 5.4 - i * 0.2), M(k * x + (rng() - 0.5) * 0.4, (UNDER * (i + 0.5)) / 4 - 0.5, 0, 0, rng() * 0.16 - 0.08), worn);
        if (!gone) put(box(6.6, 0.9, 5.8), M(k * x, UNDER - 1.1, 0), gold, 0xffffff);
        this.hard(at, k * x, UNDER - gone * 6.7, 0, 4.4);
      }
      const n = Math.max(3, Math.round(half / 6)),
        w = (x * 2 + 8) / n;
      for (let i = 0; i < n; i++) {
        const u = -x - 4 + w * (i + 0.5);
        if (down && u * down > x * 0.12) continue;
        put(box(w - 0.12, BEAM + rng() * 0.8, 5.2), M(u, UNDER + BEAM / 2, 0, 0, rng() * 0.04, rng() * 0.03 - 0.015), worn);
        this.hard(at, u, UNDER + BEAM, 0, w / 2, BEAM);
      }
      if (!down) return put(box(5, 5, 6), M(0, UNDER + BEAM / 2, 0, 0, 0, Math.PI / 4), gold, 0xffffff);
      // what fell of it lies in the sand under the gap
      for (let i = 0; i < 3; i++) {
        const u = down * (x * 0.35 + i * 9);
        b.add(box(w - 0.4, BEAM, 5), flat.clone().multiply(M(u, 0.4 + i * 0.5, 6 + rng() * 9, 0.3 * rng(), rng() * 2, 0.2 + 0.3 * rng())), this.tone(), worn);
      }
    });
  }
  /** A row of columns, of which most are broken off, and one lies there in pieces. */
  private hall(s: number, a: number) {
    for (const k of [0, 1])
      this.build(s + k * 34, a, (b, at) => {
        const { rng } = this;
        for (const x of [-17, 0, 17]) {
          const tall = 6 + 26 * rng() ** 1.4,
            r = 2.3,
            stand = at.clone().multiply(M(x, -4, 0, (rng() - 0.5) * 0.14, 0, (rng() - 0.5) * 0.16)),
            n = Math.ceil(tall / 6);
          for (let j = 0; j < n; j++) b.add(cyl(r * 0.96, r, tall / n, 10), stand.clone().multiply(M(0, (tall * (j + 0.5)) / n + 2, 0, 0, rng() * 6)), this.tone(), { rough: 0.2, jitter: 0.12 });
          if (tall > 20) b.add(cyl(r * 1.4, r * 1.05, 1.6, 10), stand.clone().multiply(M(0, tall + 2.4, 0)), 0xffffff, gold);
          this.hard(at, x, tall - 2, 0, 3);
        }
        const turn = rng() * TAU;
        for (let j = 0; j < 4; j++) b.add(cyl(2.2, 2.3, 5.4, 10), at.clone().multiply(M(8 + Math.cos(turn) * j * 6.2, 0.7 - j * 0.25, 16 + Math.sin(turn) * j * 6.2, Math.PI / 2, Math.PI / 2 - turn + rng() * 0.2, 0)), this.tone(), { rough: 0.2, jitter: 0.12 });
      }, 900);
  }
  /** The stump of a wall right across the way. */
  private wall(s: number, a: number, wide: number) {
    this.build(s, a, (b, at) => {
      const { rng } = this;
      for (let j = 0; j < 5; j++)
        for (let x = -wide - (j % 2) * 4; x < wide; ) {
          const long = 7.4 + rng() * 2.8,
            mid = x + long / 2,
            high = 23 * smooth(0.28, 0.6, fbm(mid * 0.05 + s, 4)) * smooth(1, 0.7, Math.abs(mid) / wide) - 2;
          x += long;
          if (j * 4.6 - 3 > high) continue;
          b.add(box(long - 0.12, 4.5, 5.4 + rng() * 0.5), at.clone().multiply(M(mid, j * 4.6 - 1.6, 0, 0, (rng() - 0.5) * 0.05, (rng() - 0.5) * 0.03)), this.tone(), worn);
          if ((j + 1) * 4.6 - 3 > high) this.hard(at, mid, j * 4.6 + 0.6, 0, long / 2);
        }
      for (let i = 0; i < 9; i++) b.add(box(4 + rng() * 4, 3.4, 4.6), at.clone().multiply(M((rng() - 0.5) * wide * 2.2, 0.3, 7 + rng() * 14, rng(), rng() * 3, rng())), this.tone(), worn);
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
          stand = at.clone().multiply(M(0, -5 - this.rng() * 5, 0, lean * 0.6, 0.8, lean));
        b.add(cyl(1.5, 2.7, 21, 4), stand.clone().multiply(M(0, 10, 0)), this.tone(), { rough: 0.25, jitter: 0.1 });
        b.add(cyl(0.05, 2.2, 3.6, 4), stand.clone().multiply(M(0, 22.2, 0)), 0xffffff, gold);
        const top = V(0, 22, 0).applyMatrix4(stand);
        this.g.rock({ x: (top.x + p.x) / 2, z: (top.z + p.z) / 2, r: 3.4, top: top.y - 2 }, 'free');
      }, 800);
    }
  }
  /** The ring of the finish, let down into the sand on one side, with some of its blocks gone and no light in it. */
  private gate() {
    this.build(GATE, 0, (b, flat) => {
      const at = flat.clone().multiply(M(4, -15, 0, -0.09, 0.1, -0.17)),
        R = 25,
        up = 23,
        n = 22;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU,
          big = i % 2 ? 1 : 1.18;
        if (i === 3 || i === 4 || i === 5) continue;
        b.add(box(6.6 * big, (TAU * R) / n - 0.25, 7 * big), at.clone().multiply(M(Math.cos(a) * R, up + Math.sin(a) * R, 0, 0, 0, a)), i % 2 ? 0xcfae7c : 0xdcc294, worn);
        const p = V(Math.cos(a) * R, up + Math.sin(a) * R, 0).applyMatrix4(at);
        this.g.rock({ x: p.x, z: p.z, r: 4.4, top: p.y + 4, foot: p.y - 4 }, 'free');
      }
      for (const z of [-3.9, 3.9]) b.add(new THREE.TorusGeometry(R - 3, 0.7, 6, 40, TAU * 0.74).rotateZ(TAU * 0.27), at.clone().multiply(M(0, up, z)), 0xffffff, gold);
      for (const k of [-1, 1])
        for (let i = 0; i < 3; i++) {
          const tall = 56 - i * 13 - (k > 0 && !i ? 17 : 0);
          b.add(box(9, tall, 9), at.clone().multiply(M(k * (33 + i * 9.4), tall / 2 - 2, i * -2, 0, 0, k * 0.02 * i)), 0xc49d6c, worn);
          this.hard(at, k * (33 + i * 9.4), tall - 2, i * -2, 6);
        }
      for (const [x, z, r] of [
        [14, 15, 0.4],
        [23, 21, 1.1],
        [31, 12, 0.2],
      ])
        b.add(box(6.6, 7, 7), flat.clone().multiply(M(x, 0.6, z, 0.3, r, 0.5)), 0xdcc294, worn);
      // one block of the steps the crowd sat on
      for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) b.add(box(6.4, 3.4 + i * 3.1, 10.4), flat.clone().multiply(M(-(62 + i * 6), (3.4 + i * 3.1) / 2 - 7, 60 + (j - 1) * 10.6, 0.04, 0, 0.05)), this.tone(), worn);
      for (let j = -1; j < 2; j++) this.hard(flat, -84, 9, 60 + j * 11, 11);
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
