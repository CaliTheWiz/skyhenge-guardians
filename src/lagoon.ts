/* SKYHENGE GUARDIANS / lagoon.ts
   What Icehenge was before, and is again once its octopus is free: a barrier reef. This is its floor, from the ring out to the open sea. A wall of reef winds along one side, comes up through the
   surface in a line of foam, and drops off behind that into the blue. On the near side of it there are flat reefs as large as fields, cut up by narrow channels, with sand, sea grass and lone
   pillars between them, a round hole that goes down far deeper than anything else, and low green islands. One wide channel is left for the great wave (breaker.ts), one for the octopus.
   All of it is one table of heights, which is worked out once: `sand` reads it, the picture is made from it, and so is the chart that the water takes its colours from (icelook.ts).
   What grows on it is in corals.ts, and what swims over it in fishes.ts. */
import * as THREE from 'three';
import { clamp, lerp, smooth } from './config';
import { RING, START } from './icefield';
import { GL_SHORE, SEA } from './icelook';
import { bend } from './breaker';
import { noise } from './icework';
import { Caverns } from './caverns';
import { Cays } from './cays';
import { Corals } from './corals';
import { Fishes } from './fishes';
import type { Icefield } from './icefield';
import type { IceReef } from './icereef';
import type { PlayerSkiff } from './entities';
import type { Making } from './making';

/** From where to where along the way it goes, and how far to each side one may fly. */
export const LAGOON = { from: RING.s - 330, to: 9500, wide: 800, mid: 8750 } as const;
/** The islands: how far to the side and along, how wide, and how high. */
export const CAYS: readonly (readonly [x: number, s: number, r: number, high: number])[] = [
  [-210, 8500, 92, 9],
  [265, 8690, 120, 12],
  [-330, 8930, 110, 11],
  [60, 9170, 105, 10],
  [470, 9120, 80, 7],
  [-90, 9420, 120, 9],
  [560, 8280, 90, 8],
  [-300, 7300, 80, 7],
  [560, 6900, 80, 6],
];
/** The octopus goes round one of them, in water that is deep enough for it: where that is, and how far round. */
export const ROUND = { x: 265, s: 8690, r: 228 } as const;
/** The round hole, which goes straight down through a flat reef. */
export const HOLE = { x: 410, s: 7560, r: 92, deep: 168 } as const;
/** An older ring of stones, which the sea has taken: where its middle is, how wide, and how many gates it had. */
export const DROWNED = { x: -250, s: 7960, r: 66, of: 8 } as const;
const channel = (x: number, s: number) => smooth(100, 42, Math.abs(Math.hypot(x - ROUND.x, s - ROUND.s) - ROUND.r)),
  wig = (x: number, s: number, f: number, k: number) => noise(x * f + k * 7.3, k * 1.7, s * f) - 0.5;
/** Where the outer wall stands, for a place along the way: everything to the left of that is the open sea. */
export const brow = (s: number) => -520 + 62 * Math.sin(s / 300) + 34 * Math.sin(s / 113 + 1);

/** How high the floor is over (or under) the sea, and how much of it is reef and not sand, from 0 to 1. */
const made = { y: 0, reef: 0 };
function raise(x: number, s: number) {
  const wx = x + 90 * wig(x, s, 0.0055, 1),
    ws = s + 90 * wig(x, s, 0.0055, 8),
    west = brow(s) + 46 * wig(x, s, 0.012, 3) - x,
    ring = Math.hypot(x, s - RING.s) + 60 * wig(x, s, 0.018, 2),
    d = Math.abs(x - bend(s)),
    way = smooth(200, 118, d) * smooth(5700, 5850, s) * smooth(8420, 8250, s),
    round = channel(x, s);
  let n = 0.5 + 1.24 * wig(wx, ws, 0.0041, 4) + 0.76 * wig(wx, ws, 0.0092, 5);
  // the barrier, with a pass through it here and there
  n += 0.42 * Math.exp(-(((west + 42) / 62) ** 2)) * smooth(0.64, 0.56, noise(s * 0.0052 + 2, 31, 0)) - 0.9 * smooth(-14, 26, west);
  n -= 0.6 * way + 0.5 * smooth(780, 980, x) + 0.5 * smooth(9480, 9700, s);
  let reef = smooth(0.49, 0.575, n),
    y = -28 + 34 * wig(x, s, 0.0062, 6) + 5 * wig(x, s, 0.031, 9) - 12 * way - 26 * smooth(780, 980, x);
  // out past the wall it goes down in steps
  if (west > 0) {
    const t = clamp(west / 170, 0, 1.3);
    y -= 142 * clamp(t + 0.075 * Math.sin(t * 15), 0, 1) + 14 * wig(x, s, 0.02, 12) * smooth(0, 0.3, t);
    reef = Math.max(reef, smooth(0, 30, west) * smooth(210, 110, west));
  }
  // needles of rock out there, which come up out of the dark
  if (west > 60) {
    const a = Math.floor(x / 150),
      b = Math.floor(s / 150);
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const px = (a + i + 0.25 + 0.5 * noise(a + i, 71, b + j)) * 150,
          ps = (b + j + 0.25 + 0.5 * noise(a + i, 72, b + j)) * 150;
        if (px > brow(ps) - 105 || noise(a + i, 73, b + j) < 0.42) continue;
        const r = 15 + 16 * noise(a + i, 74, b + j),
          q = Math.hypot(x - px, s - ps) / r + wig(x, s, 0.045, 23) * 0.8;
        if (q > 2.4) continue;
        const k = 0.62 * smooth(1.15, 0.6, q) + 0.38 * smooth(2.4, 0.9, q);
        y = lerp(y, Math.max(y, -14 - 42 * noise(a + i, 75, b + j)), k);
        reef = Math.max(reef, smooth(0.05, 0.3, k));
      }
  }
  // a flat top, higher along its edge, where it breaks through the water, and with pools in the middle
  const flat = smooth(0.49, 0.575, n),
    edge = smooth(0.545, 0.6, n) * smooth(0.74, 0.64, n),
    top = -11.5 + 8 * wig(x, s, 0.021, 7) + edge * (8.5 + 19 * wig(x, s, 0.0125, 10)) - 8 * smooth(0.7, 0.86, n),
    cut = smooth(0.052, 0.018, Math.abs(wig(wx, ws, 0.0135, 11))) * flat;
  y = lerp(y, Math.min(top, 3), flat) - 24 * cut;
  // pillars that stand by themselves on the sand
  const cx = Math.floor(x / 88),
    cs = Math.floor(s / 88);
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      const a = noise(cx + i, 41, cs + j);
      if (a < 0.5) continue;
      const r = 11 + 17 * noise(cx + i, 42, cs + j),
        px = (cx + i + 0.2 + 0.6 * noise(cx + i, 43, cs + j)) * 88,
        ps = (cs + j + 0.2 + 0.6 * noise(cx + i, 44, cs + j)) * 88,
        q = Math.hypot(x - px, s - ps) / r + wig(x, s, 0.06, 13) * 0.7;
      // (low ones in the way of the wave, which goes over them)
      const low = Math.abs(px - bend(ps)) < 150 + r && ps < 8350 ? 17 : 0;
      if (q > 1.25 || ring < 430 || channel(px, ps) > 0 || brow(ps) > px) continue;
      const k = smooth(1.2, 0.7, q);
      y = Math.max(y, lerp(y, -3 - low - 15 * noise(cx + i, 45, cs + j) ** 2 + 5 * wig(x, s, 0.07, 14), k));
      reef = Math.max(reef, k);
    }
  const hole = Math.hypot(x - HOLE.x, s - HOLE.s) / HOLE.r + 0.16 * wig(x, s, 0.016, 15);
  if (hole < 2) {
    const k = smooth(1.95, 1.5, hole);
    y = lerp(y, -4.5 + 3 * wig(x, s, 0.03, 16) + 5.2 * smooth(1.28, 1.14, hole), k);
    reef = Math.max(reef, k);
    y -= (HOLE.deep - 30) * smooth(1.03, 0.8, hole) + 30 * smooth(0.72, 0.1, hole) - 9 * smooth(0.97, 0.9, hole) * smooth(0.8, 0.86, hole);
  }
  for (const [ax, as, r, high] of CAYS) {
    const k = Math.hypot(x - ax, (s - as) * 1.15) / r + 0.5 * wig(x, s, 0.02, 17);
    if (k > 2.1) continue;
    const up = high * (1 - 1.05 * k * k) - 3.5 * smooth(0.7, 2, k) * k;
    reef *= smooth(0.95, 1.45, k);
    y = k < 1.2 ? up : Math.max(y, lerp(up, y, smooth(1.2, 1.5, k)));
  }
  // a hollow of sand among the reefs, with the older ring in it
  const old = smooth(1.75, 1.3, Math.hypot(x - DROWNED.x, s - DROWNED.s) / DROWNED.r + 0.3 * wig(x, s, 0.025, 24));
  if (old) {
    y = lerp(y, -50 + 5 * wig(x, s, 0.03, 25), old);
    reef = lerp(reef, 0.1, old);
  }
  // the ring of stones stands on a flat of its own, with the hole in the middle that the octopus came out of
  const on = smooth(420, 325, ring) * smooth(150, 190, ring),
    near = smooth(470, 360, ring);
  y = lerp(y, -74 + 8 * wig(x, s, 0.02, 18), near * smooth(190, 150, ring));
  y = lerp(y, -9 + 5 * wig(x, s, 0.04, 19), on);
  reef = lerp(reef, 0.75 * smooth(0.02, 0.16, wig(x, s, 0.024, 20)), near);
  if (round) y = Math.min(y, lerp(y, -57 + 8 * wig(x, s, 0.03, 21), round));
  made.y = y;
  made.reef = reef;
  return made;
}

/** The table: how far apart its places are, how many, and where the first one is. */
const CELL = 7,
  SIDE = 24, // places along a piece of it
  WIDE = 12,
  LONG = 29,
  NX = WIDE * SIDE,
  NS = LONG * SIDE,
  X0 = (-NX * CELL) / 2,
  S0 = 4990,
  W = NX + 1;
const high = new Float32Array(W * (NS + 1)),
  lush = new Uint8Array(W * (NS + 1));
let ready = false;
const at = (i: number, j: number) => high[clamp(j, 0, NS) * W + clamp(i, 0, NX)];
/** How high the floor is. */
export const sand = (x: number, z: number) => {
  const s = START - z;
  if (!ready) return SEA + raise(x, s).y;
  const u = clamp((x - X0) / CELL, 0, NX - 0.001),
    v = clamp((s - S0) / CELL, 0, NS - 0.001),
    i = u | 0,
    j = v | 0,
    o = j * W + i;
  return SEA + lerp(lerp(high[o], high[o + 1], u - i), lerp(high[o + W], high[o + W + 1], u - i), v - j);
};
/** How much reef there is at a place, whether there is any floor, and which way that faces. */
export const reefy = (x: number, z: number) => lush[clamp(Math.round((START - z - S0) / CELL), 0, NS) * W + clamp(Math.round((x - X0) / CELL), 0, NX)] / 255;
export const inside = (x: number, z: number) => Math.abs(x) < -X0 - 4 && START - z > S0 + 4 && START - z < S0 + NS * CELL - 4;
export const lean = (x: number, z: number, to: THREE.Vector3, e = 5) => to.set(sand(x - e, z) - sand(x + e, z), 2 * e, sand(x, z - e) - sand(x, z + e)).normalize();

/** Living rock: crusts of many colours that grow into one another, each with an edge of its own, and pits between them. `q` is where on it, in metres, and `f` the finest grain there. */
const GL_ROCK = /* glsl */ `
  vec3 living(vec2 q, vec3 N, float f){
    vec4 p = texture2D(uPage, q * .0231), r = texture2D(uPage, q * .061 + .31), s = texture2D(uPage, q * .103 + .7);
    vec3 k = mix(vec3(.30, .24, .13), vec3(.46, .36, .22), r.r); float x = p.r + (r.r - .5) * .55, y = texture2D(uPage, q * .0293 + .53).r + (s.r - .5) * .5;
    k = mix(k, vec3(.66, .30, .40), smoothstep(.53, .57, x)); k = mix(k, vec3(.34, .22, .50), smoothstep(.62, .66, x)); k = mix(k, vec3(.72, .55, .16), smoothstep(.46, .42, x)); k = mix(k, vec3(.18, .46, .36), smoothstep(.38, .34, x)); k = mix(k, vec3(.82, .42, .18), smoothstep(.60, .64, y)); k = mix(k, vec3(.60, .66, .30), smoothstep(.36, .32, y));
    k = mix(k, vec3(.42, .36, .27), .30); k *= (.45 + .9 * s.r) * (.72 + .5 * f) * (1. - .45 * r.g) * (1. + .5 * smoothstep(.52, .62, r.b)); k = mix(k, k * vec3(.8, .78, .86), smoothstep(.9, .4, N.y));
    return k;
  }
  vec3 dried(vec3 k, float h, float f){ return mix(k, vec3(.42, .36, .28) * (.5 + .7 * f), smoothstep(.4, 2., h) * .75); }
  vec2 across(vec3 o, vec3 N){ vec3 A = abs(N); return A.y > .64 ? o.xz : A.x > A.z ? o.zy + 37. : o.xy + 91.; }
`;

export class Lagoon {
  readonly root = new THREE.Group();
  private readonly corals: Corals;
  readonly fishes: Fishes;
  private readonly rays: THREE.Mesh;
  private readonly caverns: Caverns;
  private readonly cays: Cays;
  private fresh = true;

  constructor(
    private readonly field: Icefield,
    private readonly reef: IceReef,
  ) {
    this.root.visible = false;
    this.corals = new Corals(field.air);
    this.fishes = new Fishes(field.air);
    this.caverns = new Caverns(field, this.corals);
    this.cays = new Cays(field.air);
    this.rays = this.shafts();
  }
  *raise(keep: readonly { readonly x: number; readonly z: number }[]): Making<void> {
    if (!ready) {
      for (let j = 0; j <= NS; j++) {
        for (let i = 0; i <= NX; i++) {
          raise(X0 + i * CELL, S0 + j * CELL);
          high[j * W + i] = made.y;
          lush[j * W + i] = Math.round(clamp(made.reef, 0, 1) * 255);
        }
        if (j % 12 === 11) yield;
      }
      // no sand lies on anything steep
      for (let j = 1; j < NS; j++)
        for (let i = 1; i < NX; i++) {
          const o = j * W + i,
            fall = Math.hypot(high[o + 1] - high[o - 1], high[o + W] - high[o - W]) / (2 * CELL);
          if (high[o] < 1) lush[o] = Math.max(lush[o], 255 * smooth(0.5, 0.85, fall));
        }
      ready = true;
    }
    // the chart: how deep it is, and where the reef is, for the colours of the water over it
    const chart = new Uint8Array(W * (NS + 1) * 4);
    for (let i = 0; i < W * (NS + 1); i++) chart.set([Math.round(clamp((high[i] + 56) / 64, 0, 1) * 255), lush[i], 0, 255], i * 4);
    const t = new THREE.DataTexture(chart, W, NS + 1);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    this.field.air.u.uChart.value = t;
    this.field.air.u.uChartAt.value.set(X0 - CELL / 2, START - S0 + CELL / 2, 1 / (W * CELL), 1 / ((NS + 1) * CELL));
    yield;
    yield* this.floor();
    yield* this.caverns.raise(this.cut());
    yield* this.corals.raise();
    yield* this.fishes.raise(this.caverns.blocks);
    yield* this.cays.raise(keep);
    this.root.add(this.blue(), this.rays, this.corals.root, this.fishes.root, this.caverns.root, this.cays.root);
  }
  /** Every frame that it is there. */
  update(dt: number, lens: THREE.PerspectiveCamera, ship: PlayerSkiff, below: boolean, rich: number) {
    const up = Math.tan((lens.fov * Math.PI) / 360) / lens.zoom;
    lens.getWorldDirection(_w);
    this.corals.update(lens.position, _w, below, Math.atan(up * Math.hypot(1, lens.aspect)), rich, this.fresh ? 400 : 9);
    this.fishes.update(dt, lens, _w, ship.pos, ship.vel, this.corals.homes, this.fresh);
    this.cays.update(lens.position);
    this.rays.visible = below;
    this.fresh = false;
  }
  /** The floor in square pieces, each with all of its places for near by, and a few of them for further off. A skirt hangs from the edges, so that no gap shows between the two. */
  private *floor(): Making<void> {
    const mat = this.skin(),
      V = SIDE + 1,
      index = (step: number) => {
        const idx: number[] = [],
          rim: number[] = [];
        for (let j = 0; j < SIDE; j += step)
          for (let i = 0; i < SIDE; i += step) {
            const a = j * V + i,
              b = a + step * V;
            idx.push(a, a + step, b, a + step, b + step, b);
          }
        for (let i = 0; i < SIDE; i++) rim.push(i);
        for (let i = 0; i < SIDE; i++) rim.push(i * V + SIDE);
        for (let i = SIDE; i > 0; i--) rim.push(SIDE * V + i);
        for (let i = SIDE; i > 0; i--) rim.push(i * V);
        const n = rim.length;
        for (let i = 0; i < n; i += step) {
          const k = (i + step) % n;
          idx.push(rim[i], V * V + i, rim[k], rim[k], V * V + i, V * V + k);
        }
        return { idx: new THREE.BufferAttribute(new Uint16Array(idx), 1), rim };
      },
      fine = index(1),
      far = index(4),
      { rim } = fine;
    for (let c = 0; c < LONG; c++) {
      for (let b = 0; b < WIDE; b++) {
        const n = V * V + rim.length,
          pos = new Float32Array(n * 3),
          nor = new Int8Array(n * 4),
          look = new Uint8Array(n * 4);
        for (let k = 0; k < n; k++) {
          const o = k < V * V ? k : rim[k - V * V],
            i = b * SIDE + (o % V),
            j = c * SIDE + ((o / V) | 0),
            y = at(i, j);
          pos.set([X0 + i * CELL, SEA + y - (k < V * V ? 0 : 16), START - S0 - j * CELL], k * 3);
          _n.set(at(i - 1, j) - at(i + 1, j), 2 * CELL, at(i, j + 1) - at(i, j - 1)).normalize();
          nor.set([_n.x * 127, _n.y * 127, _n.z * 127, 0], k * 4);
          // what lies between higher ground is darker
          let round = 0;
          for (const [p, q] of AROUND) round += Math.max(at(i + p, j + q), y - 8);
          look.set([lush[clamp(j, 0, NS) * W + clamp(i, 0, NX)], clamp(0.95 + (y - round / AROUND.length) / 26, 0.3, 1) * 255, 0, 255], k * 4);
        }
        const g = new THREE.BufferGeometry(),
          low = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
        g.setAttribute('aLook', new THREE.BufferAttribute(look, 4, true));
        g.setIndex(fine.idx);
        g.computeBoundingSphere();
        for (const k of ['position', 'normal', 'aLook']) low.setAttribute(k, g.attributes[k]);
        low.setIndex(far.idx);
        low.boundingSphere = g.boundingSphere;
        const m = new THREE.LOD();
        m.addLevel(new THREE.Mesh(g, mat), 0);
        m.addLevel(new THREE.Mesh(low, mat), 300);
        m.addLevel(new THREE.Object3D(), 1250);
        // (how far off each is goes by where it stands)
        m.position.copy(g.boundingSphere!.center);
        for (const o of m.children) o.position.copy(m.position).negate();
        this.root.add(m);
      }
      yield;
    }
  }
  /** Under all of it, and as far as one can see, so that whoever looks out over the wall looks into the blue. */
  private blue() {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(14000, 14000).rotateX(-Math.PI / 2).translate(0, SEA - 230, START - LAGOON.mid),
      new THREE.ShaderMaterial({
        uniforms: this.field.air.u,
        vertexShader: 'varying vec3 vO; void main(){ vO = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
        fragmentShader: `varying vec3 vO; ${GL_SHORE} void main(){ gl_FragColor = vec4(sunk(vec3(.02, .05, .09), vO, vec3(0., 1., 0.), vec3(0.)), 1.); }`,
      }),
    );
    m.frustumCulled = false;
    return m;
  }
  /** The sun comes down through the waves in long shafts, which stand still while one goes by them. They are kept on a grid that goes along with the lens. */
  private shafts() {
    const N = 9,
      n = N * N,
      g = new THREE.InstancedBufferGeometry(),
      by = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) by.set([(i % N) - (N - 1) / 2, Math.floor(i / N) - (N - 1) / 2], i * 2);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3));
    g.setAttribute('aCell', new THREE.InstancedBufferAttribute(by, 2));
    g.setIndex([0, 1, 2, 2, 1, 3]);
    g.instanceCount = n;
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: this.field.air.u,
        vertexShader: /* glsl */ `
          attribute vec2 aCell; uniform float uTime; uniform vec4 uDeep; varying vec3 vP; varying float vA;
          void main(){
            const float CELL = 27.; vec2 c = floor(cameraPosition.xz / CELL + .5) + aCell; vec3 h = fract(sin(vec3(dot(c, vec2(12.9, 78.2)), dot(c, vec2(39.3, 11.1)), dot(c, vec2(73.1, 52.2)))) * 4375.5);
            vec3 up = normalize(vec3(-.19, 1., -.29)), top = vec3((c.x + h.x - .5) * CELL, ${(SEA - 1).toFixed(1)}, (c.y + h.y - .5) * CELL), to = top - cameraPosition; float long = 30. + 62. * h.z; vec3 side = normalize(cross(up, to + vec3(.01)));
            float wide = (1.2 + 5. * h.x * h.y) * (1. + .5 * position.y), l = length(to.xz); vec3 o = top - up * long * position.y + side * position.x * wide; o.xz += vec2(sin(uTime * .21 + h.x * 30.), cos(uTime * .17 + h.y * 30.)) * 2.5;
            vA = (.35 + .65 * h.z) * (.55 + .45 * sin(uTime * (.5 + h.x) + h.y * 40.)) * smoothstep(${(27 * 4).toFixed(1)}, 50., l) * smoothstep(5., 22., l) * step(.5, uDeep.x); vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(o, 1.);
          }`,
        fragmentShader: 'varying vec3 vP; varying float vA; void main(){ float e = 1. - vP.x * vP.x; gl_FragColor = vec4(vec3(.50, .78, .70) * vA * e * e * (1. - vP.y) * smoothstep(0., .06, vP.y) * .17, 1.); }',
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = 6;
    return m;
  }
  private skin() {
    return new THREE.ShaderMaterial({
      uniforms: this.field.air.u,
      vertexShader: 'attribute vec4 aLook; varying vec3 vO, vN; varying vec2 vL; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vO = w.xyz; vN = normal; vL = aLook.xy; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        varying vec3 vO, vN; varying vec2 vL; uniform sampler2D uTilt; ${GL_SHORE} ${GL_ROCK}
        void main(){
          vec3 N = normalize(vN); vec2 q = across(vO, N); float h = vO.y - ${SEA.toFixed(1)}, a = texture2D(uPage, vO.xz * .0043).r, b = texture2D(uPage, q * .031).r, rip = sin((vO.x + vO.z * .35 + (b - .5) * 46.) * .8) * .5 + .5; vec4 f = texture2D(uPage, q * .17);
          // sand, in ripples, with weed on it here and there
          vec3 c = mix(vec3(.74, .66, .48), vec3(1., .94, .78), smoothstep(.35, .65, a) * .6 + f.b * .4) * (.84 + .16 * rip); c = mix(c, vec3(.18, .30, .15), smoothstep(.52, .60, texture2D(uPage, vO.xz * .0071 + .4).r) * smoothstep(-8., -16., h) * .6);
          // grass where the sea does not get to
          c = mix(c, mix(vec3(.13, .30, .05), vec3(.36, .52, .13), b), smoothstep(3.6, 6.5, h + (b - .5) * 6.));
          float on = smoothstep(.34, .58, vL.x + (b - .5) * .7); vec3 k = living(q, N, f.r);
          k = dried(k, h, f.r); c = mix(c, k, on); vec2 t = texture2D(uTilt, q * .037).xy + texture2D(uTilt, q * .11).xy - 1.; N = normalize(N + vec3(t.x, 0., t.y) * (.35 + 1.1 * on));
          c *= mix(.42, 1., vL.y);
          gl_FragColor = vec4(shored(c, vO, N, vec3(0.)), 1.);
        }`,
    });
  }
  /** The same rock, for what is cut out of it and stands on the floor. */
  private cut() {
    return new THREE.ShaderMaterial({
      uniforms: this.field.air.u,
      vertexShader: 'attribute vec2 aIce; varying vec3 vO, vN; varying float vL; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vO = w.xyz; vN = mat3(modelMatrix) * normal; vL = aIce.x; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        varying vec3 vO, vN; varying float vL; uniform sampler2D uTilt; ${GL_SHORE} ${GL_ROCK}
        void main(){ vec3 N = normalize(vN); vec2 q = across(vO, N); float f = texture2D(uPage, q * .17).r; vec3 k = dried(living(q, N, f), vO.y - ${SEA.toFixed(1)}, f); vec2 t = texture2D(uTilt, q * .037).xy + texture2D(uTilt, q * .11).xy - 1.; N = normalize(N + vec3(t.x, t.y * .4, t.y) * 1.2); gl_FragColor = vec4(shored(k * mix(.30, 1., vL), vO, N, vec3(0.)), 1.); }`,
    });
  }
  show(on: boolean) {
    this.root.visible = on;
    this.reef.make(on ? sand : null);
    this.caverns.show(on);
    this.fresh = on;
    if (!on) this.fishes.reset();
  }
}
/** Where it looks for higher ground round a place. */
const AROUND = [[3, 0], [-3, 0], [0, 3], [0, -3], [2, 2], [-2, 2], [2, -2], [-2, -2], [7, 0], [-7, 0], [0, 7], [0, -7]] as const,
  _n = new THREE.Vector3(),
  _w = new THREE.Vector3();
