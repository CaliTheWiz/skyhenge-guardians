/* SKYHENGE GUARDIANS / leaves.ts
   Trees, bushes and the grass that hangs over the islands' edges. Each is a dark core with cards set all over it, and a card shows a
   spray of leaves cut out of one small picture painted while the game loads. The light treats the whole as one round thing: every card
   faces the way that part of the tree does, whichever way it is turned. */
import * as THREE from 'three';
import { TAU, clamp, lerp, seeded, smooth } from './config';
import type { Random } from './types';

const W = 512,
  H = 256,
  CELL = 128,
  SOLID = 24; // rows at the foot of the picture that have no holes, for cores, and for grass to stand on
/** What each card shows: a cypress's upright sprays, a bush's round leaves, grass standing, and grass hanging down. */
export const SPRAY = { cypress: 0, bush: 1, grass: 2, fringe: 3 } as const;
type Spray = keyof typeof SPRAY;

const sheets: (THREE.DataTexture | undefined)[] = [];
/** `red`: the one for the fox's wood, where what is a bush's leaves here are a maple's. */
export function leafSheet(red = false): THREE.DataTexture {
  const kept = sheets[+red];
  if (kept) return kept;
  const tone = new Float32Array(W * H).fill(0.55),
    cover = new Float32Array(W * H),
    q = seeded(811);
  /** One leaf from a point, `turn` from straight up, bending by `bow` on the way. */
  const leaf = (cell: number, x: number, y: number, turn: number, long: number, wide: number, bow: number, light: number) => {
    const n = Math.ceil(long),
      lo = cell * CELL + 1,
      hi = lo + CELL - 3;
    let a = turn,
      px = lo + x,
      py = y;
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        w = wide * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)) ** 0.7,
        dx = Math.sin(a),
        dy = Math.cos(a);
      for (let k = -w; k <= w; k += 0.5) {
        const u = Math.round(px + dy * k),
          v = Math.round(py - dx * k);
        if (u < lo || u > hi || v < 0 || v > H - 3) continue;
        const o = v * W + u,
          s = Math.abs(k) / Math.max(w, 0.5);
        cover[o] = 1;
        tone[o] = light * (0.72 + 0.42 * t) * (s < 0.22 && wide > 2 ? 0.8 : 1.06 - 0.28 * smooth(0.5, 1, s) * (k < 0 ? 1 : 0.3));
      }
      px += dx;
      py += dy;
      a += bow / n;
    }
  };
  const foot = SOLID + 6,
    top = H - 6;
  // back to front, the ones behind darker
  for (let i = 0; i < 150; i++) {
    const t = i / 150,
      y = lerp(foot, top - 46, q() ** 0.9),
      wide = Math.sin(Math.PI * clamp((y - foot) / (top - foot) + 0.16, 0, 1)) ** 0.7,
      x = CELL / 2 + (q() - 0.5) * CELL * 0.72 * wide;
    leaf(0, x, y, ((x - CELL / 2) / CELL) * 1.5 + (q() - 0.5) * 0.5, 26 + q() * 24, 2.6 + q() * 1.6, (q() - 0.5) * 0.7, lerp(0.42, 0.95, t));
  }
  for (let i = 0; red && i < 62; i++) {
    const a = q() * TAU,
      r = q() ** 0.6,
      turn = Math.atan2(Math.cos(a), Math.sin(a) * 1.4) + (q() - 0.5) * 1.4,
      size = 17 + q() * 8,
      light = lerp(0.42, 1, i / 62);
    // five points from one spot, the middle one longest
    for (const k of [-2, 2, -1, 1, 0]) leaf(1, CELL / 2 + Math.cos(a) * r * 42, (foot + top) / 2 + Math.sin(a) * r * 84, turn + k * 0.82, size * [1, 0.86, 0.6][Math.abs(k)], size * 0.2, k * 0.12, light);
  }
  for (let i = 0; !red && i < 190; i++) {
    const t = i / 190,
      a = q() * TAU,
      r = q() ** 0.6;
    leaf(1, CELL / 2 + Math.cos(a) * r * 44, (foot + top) / 2 + Math.sin(a) * r * 82, Math.atan2(Math.cos(a), Math.sin(a) * 1.4) + (q() - 0.5) * 1.6, 17 + q() * 12, 4.5 + q() * 2.6, (q() - 0.5) * 0.9, lerp(0.4, 0.98, t));
  }
  for (let i = 0; i < 46; i++) {
    const t = i / 46,
      x = 8 + q() * (CELL - 16);
    leaf(2, x, SOLID - 4, (q() - 0.5) * 0.5, (top - SOLID) * (0.42 + 0.56 * q()), 2.6 + q() * 2, (q() - 0.5) * 1.3, lerp(0.5, 1, t));
  }
  // the same, but thicker at the root and thinning out, since it is hung by that end
  for (let i = 0; i < 64; i++) {
    const t = i / 64,
      x = 6 + q() * (CELL - 12);
    leaf(3, x, SOLID - 4, (q() - 0.5) * 0.7, (top - SOLID) * (0.2 + 0.75 * q() ** 1.7), 3 + q() * 2.4, (q() - 0.5) * 0.8, lerp(0.5, 1, t));
  }
  const data = new Uint8Array(W * H * 4);
  for (let o = 0; o < W * H; o++) {
    const solid = o < W * SOLID,
      v = clamp(solid ? 0.62 : tone[o], 0, 1) * 255;
    data[o * 4] = data[o * 4 + 1] = data[o * 4 + 2] = v;
    data[o * 4 + 3] = solid || cover[o] ? 255 : 0;
  }
  const sheet = (sheets[+red] = new THREE.DataTexture(data, W, H, THREE.RGBAFormat));
  sheet.magFilter = THREE.LinearFilter;
  sheet.minFilter = THREE.LinearMipmapLinearFilter;
  sheet.generateMipmaps = true;
  sheet.anisotropy = 2;
  sheet.needsUpdate = true;
  return sheet;
}
/** Where in the picture a card's corner is: `u` across it and `v` up it, both 0 to 1. */
export const sprayAt = (kind: Spray, u: number, v: number): [number, number] => [(SPRAY[kind] * CELL + 2 + u * (CELL - 4)) / W, lerp(SOLID - 5, H - 3, v) / H];

const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _n = new THREE.Vector3(),
  _c = new THREE.Color();
/** Gathers cards and cores into one shape. */
export class Leaves {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly col: number[] = [];
  private readonly uv: number[] = [];
  /** Where each card and each core starts, counted in corners. */
  readonly starts: number[] = [];

  get empty() {
    return !this.pos.length;
  }
  /** A card standing on `foot`, `up` and `side` being its height and half its width, lit as if it faced `n`. */
  card(kind: Spray, foot: THREE.Vector3, up: THREE.Vector3, side: THREE.Vector3, n: THREE.Vector3, c: THREE.Color, dark = 0.7) {
    this.starts.push(this.pos.length / 3);
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) {
      _a.copy(foot).addScaledVector(up, v).addScaledVector(side, u * 2 - 1);
      this.pos.push(_a.x, _a.y, _a.z);
      this.nor.push(n.x, n.y, n.z);
      const k = lerp(dark, 1.12, v);
      this.col.push(c.r * k, c.g * k, c.b * k);
      this.uv.push(...sprayAt(kind, u, v));
    }
  }
  /** A solid shape with no holes in it: a trunk, or the dark inside of a tree. */
  core(g: THREE.BufferGeometry, m: THREE.Matrix4, c: THREE.Color) {
    const q = (g.index ? g.toNonIndexed() : g).applyMatrix4(m),
      { position: p, normal: n } = q.attributes;
    this.starts.push(this.pos.length / 3);
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      this.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      this.col.push(c.r, c.g, c.b);
      this.uv.push(0.02 + 0.9 * ((i % 7) / 7), 0.03);
    }
  }
  /** A cypress `h` high: sprays laid up round a spindle, each tipped out a little at the top. */
  cypress(x: number, y: number, z: number, h: number, tint: number, q: Random) {
    const r = h * 0.13,
      shape = (t: number) => Math.sin(Math.PI * clamp(t, 0, 1) ** 0.72) ** 0.75;
    this.core(new THREE.CylinderGeometry(0.15, 0.27, h * 0.22, 5), new THREE.Matrix4().makeTranslation(x, y + h * 0.1, z), _c.setHex(0x5d4235));
    this.core(
      new THREE.LatheGeometry([0.02, 0.2, 0.45, 0.7, 0.92].map(t => new THREE.Vector2(r * 0.72 * shape(0.06 + t * 0.9), h * (0.1 + t * 0.84))), 6),
      new THREE.Matrix4().makeTranslation(x, y, z),
      _c.setHex(tint).multiplyScalar(0.42),
    );
    const n = 30;
    for (let i = 0; i < n; i++) {
      const t = i / n,
        a = i * 2.4 + q() * 0.5,
        wide = r * shape(0.1 + t * 0.86),
        ca = Math.cos(a),
        sa = Math.sin(a),
        tall = h * lerp(0.25, 0.2, t) * (0.85 + q() * 0.35);
      _n.set(ca, 0.18 + t * 0.4, sa).normalize();
      this.card(
        'cypress',
        _b.set(x + ca * wide * 0.72, y + h * (0.05 + t * 0.78), z + sa * wide * 0.72).clone(),
        new THREE.Vector3(ca * wide * (0.42 - t * 0.7), tall, sa * wide * (0.42 - t * 0.7)),
        new THREE.Vector3(-sa, (q() - 0.5) * 0.3, ca).multiplyScalar(Math.max(r * 0.42, wide * 0.62)),
        _n,
        _c.setHex(tint).multiplyScalar(0.85 + q() * 0.4),
        0.5,
      );
    }
  }
  /** A round bush `w` across from the middle out. */
  bush(x: number, y: number, z: number, w: number, tint: number, q: Random, n = 15) {
    this.core(new THREE.IcosahedronGeometry(w * 0.72, 0), new THREE.Matrix4().makeScale(1, 0.8, 1).setPosition(x, y + w * 0.3, z), _c.setHex(tint).multiplyScalar(0.4));
    for (let i = 0; i < n; i++) {
      const up = 1 - (i + 0.5) / n * 1.15,
        a = i * 2.4 + q() * 0.6,
        r = Math.sqrt(Math.max(0, 1 - up * up)),
        size = w * (0.62 + q() * 0.25),
        turn = q() * TAU;
      _n.set(Math.cos(a) * r, up, Math.sin(a) * r);
      // two ways to go along the bush's side at that point, turned any way round
      const s = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)),
        t = new THREE.Vector3().crossVectors(_n, s),
        long = s.clone().multiplyScalar(Math.cos(turn)).addScaledVector(t, Math.sin(turn)).multiplyScalar(size * 1.7).addScaledVector(_n, size * 0.45),
        over = s.multiplyScalar(-Math.sin(turn)).addScaledVector(t, Math.cos(turn)).multiplyScalar(size * 0.72);
      this.card('bush', new THREE.Vector3(x + _n.x * w * 0.74, y + w * 0.3 + _n.y * w * 0.62, z + _n.z * w * 0.74).addScaledVector(long, -0.5), long, over, _n.clone().setY(_n.y + 0.35).normalize(), _c.setHex(tint).multiplyScalar(lerp(0.62, 1.15, clamp(up * 0.5 + 0.5, 0, 1)) * (0.85 + q() * 0.3)), 0.85);
    }
  }
  build() {
    const g = new THREE.BufferGeometry();
    for (const [k, a, n] of [
      ['position', this.pos, 3],
      ['normal', this.nor, 3],
      ['color', this.col, 3],
      ['uv', this.uv, 2],
    ] as const)
      g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    g.computeBoundingSphere();
    this.pos.length = this.nor.length = this.col.length = this.uv.length = 0;
    return g;
  }
}
/** The change that lets a patina material draw leaves: holes come from the picture, both sides of a card are lit alike, the ones that
    crowd the lens dissolve, and light comes through. */
export const leafy = (sh: THREE.WebGLProgramParametersWithUniforms) => {
  sh.fragmentShader = sh.fragmentShader
    .replace(
      '#include <map_fragment>',
      `
        float lens = smoothstep(4.0, 9.0, length(vViewPosition));
        if (lens < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))) discard;
        vec4 leafAt = texture2D(map, vMapUv, -.6);
        diffuseColor.rgb *= leafAt.r * 1.5;
        diffuseColor.a = leafAt.a;
      `,
    )
    .replace('patN *= gl_FrontFacing ? 1. : -1.;', '')
    .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;');
};
