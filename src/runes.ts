/* SKYHENGE GUARDIANS / runes.ts
   The runes that fly out of what you beat: small carved tablets that tumble, hang for a beat and then come to the ship.
   They are already counted when they leave, so none can be lost. */
import * as THREE from 'three';
import { TAU, clamp, rand, seeded, smooth } from './config';
import { GeoBatch, M, ObjectPool, PropBatch, box } from './world';
import type { PlayerSkiff } from './entities';
import type { Prop, VFXPool } from './world';

/** Tablets in the air at once. A boss sheds many. */
const MOST = 40;
/** The runes, each by its letter, cut in a box 2 wide and 3 high about its middle: a stroke from one point to another, or a dot. They keep apart when they
    are small, and none is another one turned round or seen from behind. */
type Stroke = readonly [x0: number, y0: number, x1: number, y1: number] | readonly [x: number, y: number];
const RUNES: Readonly<Record<string, readonly Stroke[]>> = {
  A: [[0, -1.2, 0, 0], [0, 0, -0.65, 1.2], [0, 0, 0.65, 1.2]],
  B: [[-0.6, -1.2, -0.6, 1.2], [0.6, -1.2, 0.6, 1.2], [-0.6, 1.2, 0, 0.1], [0.6, 1.2, 0, 0.1]],
  C: [[-0.6, -1.2, -0.6, 1.2], [-0.6, -1.2, 0.6, -1.2], [0.3, 0.35]],
  D: [[-0.6, -1.2, 0, -0.1], [0.6, -1.2, 0, -0.1], [-0.6, 0.1, 0, 1.2], [0.6, 0.1, 0, 1.2]],
  E: [[-0.5, -1.2, -0.5, 1.2], [-0.5, 0.75, 0.6, 0], [-0.5, -0.75, 0.6, 0]],
  F: [[-0.6, -1.2, -0.6, 1.2], [0.6, -1.2, 0.6, 1.2], [-0.6, -0.45, 0.6, 0.45]],
  G: [[0, 1.2, 0.7, 0], [0.7, 0, 0, -1.2], [0, -1.2, -0.7, 0], [-0.7, 0, 0, 1.2]],
  H: [[-0.6, -1.2, -0.6, 1.2], [0.6, -1.2, 0.6, 1.2], [-0.8, 1.2, 0.8, 1.2]],
  I: [[0, -1.2, 0, 1.2], [0, 0.55, 0.5, 0], [0.5, 0, 0, -0.55], [0, -0.55, -0.5, 0], [-0.5, 0, 0, 0.55]],
  J: [[-0.6, -1.2, -0.6, 1.2], [-0.6, 1.2, 0.6, 1.2], [-0.6, -1.2, 0.6, -1.2]],
  K: [[0, -1.2, 0, 1.2], [-0.6, 1.2, 0.6, 1.2], [-0.6, -1.2, 0.6, -1.2]],
  L: [[0, -1.2, 0, 1.2], [-0.55, -0.4, 0.55, 0.4]],
  M: [[-0.6, -1.2, -0.6, 1.2], [0.6, -1.2, 0.6, 1.2], [-0.6, 0.45, 0.6, 0.45], [-0.6, -0.45, 0.6, -0.45]],
  N: [[-0.6, -1.2, 0, 1.2], [0.6, -1.2, 0, 1.2], [0, -0.88]],
  O: [[0.5, 1.2, -0.6, 0], [-0.6, 0, 0.5, -1.2], [0.45, 0]],
  P: [[-0.6, -1.2, -0.6, 1.2], [-0.6, 1.2, 0.6, 0.45], [0.3, -0.6]],
  Q: [[0, 1.2, 0.7, 0], [0.7, 0, 0, -1.2], [0, -1.2, -0.7, 0], [-0.7, 0, 0, 1.2], [0, 0]],
  R: [[-0.45, -1.2, -0.45, 1.2], [-0.45, 0.25, 0.65, 0.98], [-0.45, -0.65, 0.65, 0.08]],
  S: [[0, 0.95], [0, 0], [0, -0.95]],
  T: [[-0.6, -1.2, 0.6, 1.2], [-0.6, 1.2, 0.6, -1.2]],
  U: [[-0.6, -1.2, 0, 1.2], [0.6, -1.2, 0, 1.2], [-0.6, -1.2, 0.6, -1.2]],
  V: [[0, -1.2, 0, 1.2], [0, -1.2, -0.65, -0.35], [0, -1.2, 0.65, -0.35]],
  W: [[-0.6, -1.2, -0.6, 1.2], [0.6, -1.2, 0.6, 1.2], [0, 0]],
  X: [[-0.6, 1.2, 0.6, 1.2], [-0.6, -1.2, 0.6, -1.2], [-0.6, 1.2, 0.6, -1.2], [0.6, 1.2, -0.6, -1.2]],
  Y: [[-0.45, -1.2, -0.45, 1.2], [0.4, 0.6], [0.4, -0.6]],
  Z: [[0, -1.2, 0, 1.2], [-0.55, 0.25, 0.55, 0.75], [-0.55, -0.75, 0.55, -0.25]],
};
/** Every rune, in order. */
export const ROW = Object.keys(RUNES).join('');
/** How wide a stroke is, and how far from the middle of one rune to that of the next, side by side and one under another. */
const WIDE = 0.26,
  BESIDE = 1.95,
  UNDER = 3.05;

/** The strokes of a rune, for hulls whose skin is curved and has to be cut a stroke at a time. A dot comes as a very short one. */
export const strokes = (rune: string) => RUNES[rune].map(([x0, y0, x1, y1]) => (x1 === undefined || y1 === undefined ? ([x0, y0 - 0.12, x0, y0 + 0.12] as const) : ([x0, y0, x1, y1] as const)));
/** One rune cut as thin bars standing on the plane z = 0, about 3 high. A space cuts nothing. */
export const carved = (b: GeoBatch, rune: string, at: THREE.Matrix4, colour: THREE.ColorRepresentation, deep = 0.12, extra = {}) => {
  const all = RUNES[rune] ?? [];
  if (!all.length && rune !== ' ') throw new Error(`No rune for "${rune}"`);
  for (const [x0, y0, x1, y1] of all)
    if (x1 === undefined || y1 === undefined) b.add(box(0.36, 0.36, deep), at.clone().multiply(M(x0, y0, 0, 0, 0, Math.PI / 4)), colour, extra);
    else b.add(box(WIDE, Math.hypot(x1 - x0, y1 - y0) + WIDE * 0.6, deep), at.clone().multiply(M((x0 + x1) / 2, (y0 + y1) / 2, 0, 0, 0, Math.atan2(x0 - x1, y1 - y0))), colour, extra);
  return b;
};
interface Cut {
  /** How big: 1 is a rune 3 high. */
  size?: number;
  /** The most room there is along the line. A line too long for it is cut smaller. */
  room?: number;
  /** One rune under another, from the top down, instead of side by side. */
  down?: boolean;
  deep?: number;
  colour?: THREE.ColorRepresentation;
  extra?: object;
}
/** A line of runes about the middle of `at`, on the plane z = 0 and read from in front of it (+z). Everything cut anywhere goes through here or `carved`, and
    what it says is in carvings.ts. */
export const inscribe = (b: GeoBatch, line: string, at: THREE.Matrix4, { size = 1, room = Infinity, down = false, deep = 0.12, colour = 0xffffff, extra = {} }: Cut = {}) => {
  const step = down ? UNDER : BESIDE,
    k = Math.min(size, room / (line.length * step));
  [...line].forEach((c, i) => {
    const off = (i - (line.length - 1) / 2) * step * k;
    if (c !== ' ') carved(b, c, at.clone().multiply(M(down ? 0 : off, down ? -off : 0, 0, 0, 0, 0, k, k, 1)), colour, deep, extra);
  });
  return b;
};
/** A line laid over `n` places, one rune to each, in the middle of them. */
export const over = (line: string, n: number) => {
  if (line.length > n) throw new Error(`"${line}" is longer than ${n}`);
  return ' '.repeat((n - line.length) >> 1).concat(line).padEnd(n);
};

/** Two words over `n` places round a ring whose foot is in the ground: one of them at each end, in the middle of the `side` places that are seen there. */
export const sides = ([one, two]: readonly [string, string], n: number, side: number) => over(one, side) + ' '.repeat(n - side * 2) + over(two, side);

/** The runes as a picture for shaders: a blank and then the row, side by side, light where they are cut. */
let page: THREE.DataTexture | null = null;
const CELL = { w: 48, h: 64 };
export const runePage = () => {
  if (page) return page;
  const N = ROW.length + 1,
    { w, h } = CELL,
    px = new Uint8Array(N * w * h);
  [...ROW].forEach((c, n) => {
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const x = ((i + 0.5) / w) * 2 - 1,
          y = ((j + 0.5) / h) * 3 - 1.5;
        let d = 9;
        for (const [x0, y0, x1, y1] of RUNES[c])
          if (x1 === undefined || y1 === undefined) d = Math.min(d, (Math.abs(x - x0) + Math.abs(y - y0) - 0.26) * Math.SQRT1_2);
          else {
            const ax = x1 - x0,
              ay = y1 - y0,
              t = clamp(((x - x0) * ax + (y - y0) * ay) / (ax * ax + ay * ay), 0, 1);
            d = Math.min(d, Math.hypot(x - x0 - t * ax, y - y0 - t * ay) - WIDE / 2);
          }
        px[(j * N + n + 1) * w + i] = 255 * smooth(0.035, -0.035, d);
      }
  });
  page = new THREE.DataTexture(px, N * w, h, THREE.RedFormat);
  page.minFilter = THREE.LinearMipmapLinearFilter;
  page.magFilter = THREE.LinearFilter;
  page.generateMipmaps = true;
  page.anisotropy = 4;
  page.needsUpdate = true;
  return page;
};
/** For a shader that has `runePage` as `uRunes`: `rune(which, at, across, up)` is how lit the rune is at a point of its box, which is 2 wide and 3 high about its
    middle; the last two are how much of the box the pixel beside and the one below are away. `lines` become functions that say which rune is the nth of a line. */
export const glRunes = (lines: Readonly<Record<string, string>>) => /* glsl */ `
  uniform sampler2D uRunes;
  float rune(int c, vec2 q, vec2 dx, vec2 dy){
    vec2 u = vec2(q.x * .5 + .5, q.y / 3. + .5), k = vec2(${(0.5 / (ROW.length + 1)).toFixed(6)}, .3333);
    if (c == 0 || u.x < .02 || u.x > .98 || u.y < .01 || u.y > .99) return 0.;
    return textureGrad(uRunes, vec2((float(c) + u.x) / ${ROW.length + 1}., u.y), dx * k, dy * k).r;
  }
  ${Object.entries(lines)
    .map(([name, line]) => `int ${name}(int i){ const int all[${line.length}] = int[${line.length}](${[...line].map(c => ROW.indexOf(c) + 1).join(',')}); return i < 0 || i >= ${line.length} ? 0 : all[i]; }`)
    .join('\n  ')}
`;

interface Tablet {
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  readonly prop: Prop;
  life: number;
  t: number;
  worth: number;
  swirl: number;
}
const _to = new THREE.Vector3(),
  _side = new THREE.Vector3();

export class Runes {
  private readonly pool: ObjectPool<Tablet>;
  /** Runes still in the air. */
  flying = 0;

  constructor(
    scene: THREE.Scene,
    private readonly fx: VFXPool,
  ) {
    const stone = new GeoBatch(seeded(71)),
      lit = new GeoBatch(seeded(72));
    stone.add(box(1.15, 1.75, 0.34), null, 0x5b4c66, { rough: 0.08 }).add(box(0.9, 2, 0.28), null, 0x6d5c74, { rough: 0.06 });
    for (const k of [-1, 1]) carved(lit, 'R', M(0, 0, k * 0.19, 0, k < 0 ? Math.PI : 0, 0, 0.46, 0.5, 0.6), 0xffffff);
    const slabs = new PropBatch(scene, stone.build(), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x3a2f4a }), MOST),
      marks = new PropBatch(scene, lit.build(), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 3.2, 2.8), fog: false }), MOST);
    this.pool = new ObjectPool<Tablet>(MOST, () => {
      const prop = slabs.add();
      marks.add(prop);
      prop.visible = false;
      return { p: new THREE.Vector3(), v: new THREE.Vector3(), prop, life: 0, t: 0, worth: 0, swirl: 1 };
    });
  }
  clear() {
    for (const q of this.pool.items) {
      q.life = 0;
      q.prop.visible = false;
    }
    this.flying = 0;
  }
  /** `n` runes' worth of tablets thrown out of something at `p`: one for every two, and never more than ten. */
  spawn(p: THREE.Vector3, n: number) {
    const all = Math.min(10, Math.ceil(n / 2));
    for (let i = 0; i < all; i++) {
      const q = this.pool.claim(),
        a = (i / all) * TAU + rand(0.6),
        out = rand(9, 17);
      if (q.life > 0) this.flying -= q.worth;
      q.p.copy(p);
      q.v.set(Math.cos(a) * out, rand(9, 20), Math.sin(a) * out);
      q.life = 1;
      q.t = -rand(0.18);
      q.worth = Math.floor(((i + 1) * n) / all) - Math.floor((i * n) / all);
      q.swirl = i % 2 ? 1 : -1;
      this.flying += q.worth;
    }
  }
  /** Something takes the ship along, so far, and what is on its way to it too. */
  tow(by: THREE.Vector3) {
    for (const q of this.pool.items) if (q.life > 0) q.p.add(by);
  }
  update(dt: number, skiff: PlayerSkiff, onTake: (p: THREE.Vector3) => void) {
    for (const q of this.pool.items) {
      if (q.life <= 0) continue;
      q.t += dt;
      const D = _to.copy(skiff.pos).sub(q.p).length() || 1,
        pull = smooth(0.45, 1.4, q.t);
      if ((D < 3.4 && q.t > 0.3) || q.t > 6) {
        q.life = 0;
        q.prop.visible = false;
        this.flying -= q.worth;
        if (!skiff.dead) onTake(q.p);
        continue;
      }
      // the sideways push bends its path into an arc, so a handful of them braid on the way in
      _to.multiplyScalar(1 / D);
      _side.set(-_to.z, 0.3, _to.x).multiplyScalar(q.swirl * clamp(D / 40, 0, 1) * 0.7);
      _to.add(_side).normalize().multiplyScalar(20 + 160 * pull * pull + q.t * 24);
      q.v.lerp(_to, 1 - Math.exp(-(0.3 + pull * 9) * dt));
      q.p.addScaledVector(q.v, dt);
      const o = q.prop;
      o.visible = true;
      o.position.copy(q.p);
      o.rotation.set(q.t * 3.1 * q.swirl, q.t * 4.3, q.t * 1.7);
      o.scale.setScalar(smooth(-0.2, 0.15, q.t) * clamp(q.p.distanceTo(this.fx.eye) / 16, 0.25, 1));
      if (Math.random() < dt * 22) this.fx.spark(q.p.x, q.p.y, q.p.z, 0, 0, 0, rand(0.2, 0.4), 0.12, 0.8, 2.8, 2.5, 0, 0);
    }
  }
}
