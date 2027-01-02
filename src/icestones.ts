/* SKYHENGE GUARDIANS / icestones.ts
   What people left on the sea before it froze: great stone turtles that lie in the ice up to their shells, and the marker stones of an old road from the first ice to the
   ring. Each marker carries a line of runes, which wakes as a ship comes near and goes dull again behind it. The ice has pushed all of it about, and some of it under. */
import * as THREE from 'three';
import { carveGeometry } from './bake';
import { dressed, Slab } from './breakout';
import { ICE_ROAD } from './carvings';
import { TAU, lerp, seeded, smooth } from './config';
import { middle, spot } from './icefield';
import { GL_AIRY, aired } from './icelook';
import { REGAL, patinaMaterial } from './patina';
import { limb } from './ruins';
import { inscribe } from './runes';
import { GeoBatch, M } from './world';
import type { Icefield } from './icefield';
import type { Hard } from './icework';
import type { Making } from './making';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const STONE = [0xc4ab84, 0xb89d78, 0xcfb892, 0xa98f6e]; // warm, as nothing else here is
/** Where the turtles lie: along, to the right, which way they look (0 is on along the way, and positive to the left), how large, how deep in the ice and how far over. */
const TURTLES: readonly (readonly [s: number, a: number, yaw: number, size: number, deep: number, roll: number])[] = [
  [215, 86, 0.9, 1.15, 2.4, 0.1],
  [1690, -92, -0.7, 1, 3.4, -0.2],
  [2660, 96, 2.2, 1.1, 2, 0.16],
  [4345, -84, -0.5, 1.35, 3, 0.12],
  [5010, -92, -0.6, 1.2, 1.5, -0.1],
];
/** And the markers: along, to the right, how tall, and how far it leans, along and across. */
const ROAD: readonly (readonly [s: number, a: number, tall: number, x: number, z: number])[] = [
  [140, -38, 30, 0.05, 0.1],
  [520, -34, 34, -0.12, 0.16],
  [690, 64, 30, 0.2, -0.1],
  [1300, 40, 36, 0.04, 0.24],
  [1480, -46, 32, -0.1, -0.08],
  [1960, 46, 36, 0.16, 0.12],
  [2290, -66, 30, -0.06, 0.3],
  [2820, 50, 34, 0.08, -0.14],
  [4270, 44, 36, -0.14, 0.1],
  [4590, 26, 30, 0.1, -0.26],
  [4900, -74, 38, 0.05, 0.1],
  [5150, -42, 38, -0.05, -0.1],
];
/** Something round: near enough to it that one can brush past. */
class Egg implements Hard {
  readonly on = true;
  readonly vel = V();
  readonly reach: number;
  private readonly back: THREE.Quaternion;
  constructor(
    readonly mid: THREE.Vector3,
    private readonly turn: THREE.Quaternion,
    private readonly half: THREE.Vector3,
  ) {
    this.back = turn.clone().invert();
    this.reach = Math.max(half.x, half.y, half.z);
  }
  private local(p: THREE.Vector3) {
    return _a.copy(p).sub(this.mid).applyQuaternion(this.back).divide(this.half);
  }
  far(p: THREE.Vector3) {
    const q = this.local(p),
      k = q.length(),
      g = _b.copy(q).divide(this.half).length();
    return g > 1e-6 ? (k * (k - 1)) / g : -Math.min(this.half.x, this.half.y, this.half.z);
  }
  out(p: THREE.Vector3, to: THREE.Vector3) {
    to.copy(this.local(p)).divide(this.half);
    return to.lengthSq() > 1e-9 ? to.normalize().applyQuaternion(this.turn) : to.set(0, 1, 0);
  }
}
/** One turtle that looks along -z, its shell 34 long, the underside of it at y = 0. */
function turtle(b: GeoBatch, gold: GeoBatch, at: THREE.Matrix4, tone: number) {
  const R = V(14, 9.5, 17.5);
  // the plates of its back: five down the middle, four to each side
  const plates: [number, number][] = [];
  for (let i = 0; i < 5; i++) plates.push([0, lerp(-0.72, 0.72, i / 4)]);
  for (let i = 0; i < 4; i++) for (const k of [-1, 1]) plates.push([k * 0.56, lerp(-0.56, 0.56, i / 3)]);
  const g = new THREE.SphereGeometry(1, 112, 52, 0, TAU, 0, Math.PI * 0.56),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      near = plates.map(([a, c]) => Math.hypot(x - a, (z - c) * 1.15)).sort((m, n) => m - n),
      gap = near[1] - near[0],
      rim = smooth(0.3, 0.16, y),
      side = Math.abs(Math.sin(Math.atan2(z, x) * 11)),
      groove = (1 - smooth(0, 0.07, gap)) * (1 - rim) + rim * (1 - smooth(0, 0.3, side)) * 0.7,
      rings = Math.sin(near[0] * 46) * 0.012 * smooth(0.04, 0.16, gap) * (1 - rim),
      bump = 0.045 * smooth(0.32, 0, near[0]) * (1 - rim) - groove * 0.045 + rings,
      flare = 1 + 0.1 * smooth(0.34, 0.05, y);
    p.setXYZ(i, x * (R.x * flare + bump * 12), y * R.y + bump * R.y * 1.6, z * (R.z * flare + bump * 12));
  }
  const was = b.crisp;
  b.crisp = 72;
  b.add(g, at, tone, { jitter: 0 });
  b.crisp = was;
  // gold let into the middle plates
  for (let i = 0; i < 5; i++) {
    const z = lerp(-0.72, 0.72, i / 4),
      y = Math.sqrt(1 - z * z);
    gold.add(new THREE.TorusGeometry(1.5 - Math.abs(i - 2) * 0.2, 0.2, 6, 6), at.clone().multiply(M(0, y * R.y + 0.55, z * R.z * 1.02, Math.PI / 2 + Math.asin(z) * 0.62)), 0xffffff, { gold: 1 });
  }
  const put = (pts: THREE.Vector3[], size: (t: number) => readonly [number, number], n: number, rows: number) => limb(b, pts, size, n, tone, { at, rows, crisp: 62 });
  // neck and head, held up
  put([V(0, 3.4, -14), V(0, 4.6, -18.5), V(0, 7.4, -21.5)], t => [3.6 - 0.9 * t, 3.3 - 0.8 * t], 14, 9);
  put([V(0, 6.6, -19.6), V(0, 8.9, -22.2), V(0, 9.2, -25.4), V(0, 8.1, -28.4)], t => [3.7 * Math.sin(0.55 + t * 2.1) ** 0.8, 3.3 * Math.sin(0.6 + t * 1.95) ** 0.8], 22, 16);
  put([V(0, 8.3, -26.2), V(0, 7.9, -28.6), V(0, 6.5, -30)], t => [2.3 * (1 - t) ** 0.7 + 0.1, 2 * (1 - t) ** 0.7 + 0.1], 10, 7);
  for (const k of [-1, 1]) {
    b.add(new THREE.SphereGeometry(0.95, 14, 10), at.clone().multiply(M(k * 2.95, 9.4, -25.2)), 0x1c2a30, { jitter: 0 });
    gold.add(new THREE.TorusGeometry(1.12, 0.22, 7, 20), at.clone().multiply(M(k * 3.1, 9.4, -25.25, 0, k * 1.3)), 0xffffff, { gold: 1 });
    put([V(k * 1.6, 11.5, -24.9), V(k * 3, 10.9, -24.4), V(k * 3.5, 9.9, -22.6)], t => [0.5, 0.7 * Math.sin(0.4 + t * 2.4)], 7, 6);
    // the great flippers before, and short ones behind
    put([V(k * 10, 2.2, -9.5), V(k * 18, 3, -13.5), V(k * 25.5, 2.2, -11.5), V(k * 31, 0.4, -5)], t => [5.2 * Math.sin(0.62 + t * 2.3) ** 0.75, 1.5 * (1 - 0.66 * t)], 14, 16);
    for (const [o, w] of [[0.9, 0.5], [-1.5, 0.42]]) put([V(k * 12, 3, -11 - o), V(k * 18.5, 3.7, -15 - o * 0.9), V(k * 25.5, 2.4, -12.4 - o * 0.9), V(k * 30.4, 0.1, -5 - o * 0.4)], t => [w * (1 - 0.6 * t), w], 6, 14);
    // scales cut into them, the largest along the front edge
    const arm = new THREE.CatmullRomCurve3([V(k * 10, 2.2, -9.5), V(k * 18, 3, -13.5), V(k * 25.5, 2.2, -11.5), V(k * 31, 0.4, -5)], false, 'centripetal');
    for (let i = 0; i < 9; i++)
      for (let j = 0; j < 3; j++) {
        const t = 0.27 + (i + (j % 2) * 0.5) * 0.073,
          c = arm.getPoint(t),
          d = arm.getTangent(t),
          w = 5.2 * Math.sin(0.62 + t * 2.3) ** 0.75,
          u = lerp(0.56, -0.5, j / 2),
          r = (1.75 - j * 0.3) * (1.12 - t * 0.45),
          lift = 1.5 * (1 - 0.66 * t) * Math.sqrt(1 - u * u);
        b.add(new THREE.CylinderGeometry(r * 0.66, r, 0.3, 6), at.clone().multiply(M(c.x + d.z * k * w * u, c.y + lift - 0.02, c.z - d.x * k * w * u, 0, Math.atan2(d.x, d.z), -k * Math.asin(u) * 0.28)), tone, { jitter: 0.16 });
      }
    // and on the cheeks and the brow
    for (const [x, y, z, r] of [[2.55, 7.9, -23.6, 0.75], [2.75, 9.3, -23, 0.7], [1.9, 11.2, -22.9, 0.75], [0.85, 12, -24.1, 0.72], [1.05, 11.7, -25.9, 0.66], [2.5, 7.5, -25.4, 0.6]])
      b.add(new THREE.SphereGeometry(r, 8, 6).scale(1, 0.7, 1), at.clone().multiply(M(k * x, y, z)), tone, { jitter: 0.16 });
    limb(gold, [V(k * 13.6, 0.4, -16.4), V(k * 14.6, 3.5, -12.8), V(k * 14.4, 1.2, -8.4)], () => [0.75, 0.3], 7, 0xffffff, { at, rows: 10, code: 1, up: V(k, 0, 0) });
    put([V(k * 8, 1.2, 14), V(k * 13, 1.1, 18.5), V(k * 15.5, 0.2, 23.5)], t => [3.1 * Math.sin(0.5 + t * 2.4) ** 0.7, 1 * (1 - 0.5 * t)], 12, 8);
  }
  put([V(0, 1.4, 17), V(0, 0.9, 20.5), V(0, 0.2, 23)], t => [1.5 * (1 - t) + 0.1, 1 * (1 - t) + 0.1], 8, 5);
}

export class IceStones {
  private readonly sets: THREE.Mesh[] = [];
  /** Only what is near enough to be seen through the snow is drawn, and nothing from under the ice. */
  update(z: number, below: boolean, far = 620) {
    for (const m of this.sets) {
      const b = m.geometry.boundingSphere!,
        off = z - b.center.z;
      m.visible = !below && off > -b.radius - Math.max(60, far - 620) && off < b.radius + far;
    }
  }
  *raise(field: Icefield): Making<void> {
    const { root, air, ice } = field,
      q = seeded(24),
      stone = patinaMaterial('stone', { envMapIntensity: 1.3 }, { wear: 0.9, dirt: 0.3 }, aired(air, 0.28), 'iced-stone-thin'),
      metal = patinaMaterial('obsidian', { metalness: 0.3, envMapIntensity: 1.6 }, REGAL, aired(air), 'prop-iced'),
      light = runes(field);
    // a turtle and the markers nearest to it go together, so that what is out of sight is not drawn
    for (const [n, [s, a, yaw, size, deep, roll]] of TURTLES.entries()) {
      const b = new GeoBatch(seeded(21 + n), 0.3),
        gold = new GeoBatch(seeded(31 + n)),
        cut = new GeoBatch(seeded(41 + n));
      b.patina = gold.patina = true;
      cut.lit = false;
      const p = spot(s, a, -deep * size),
        m = M(p.x, p.y, p.z, (q() - 0.5) * 0.14, yaw, roll).scale(V(size, size, size));
      turtle(b, gold, m, STONE[(q() * 4) | 0]);
      const t = new THREE.Quaternion().setFromRotationMatrix(M(0, 0, 0, 0, yaw, roll));
      ice.more.push(new Egg(p, t, V(15, 10, 18.5).multiplyScalar(size)), new Egg(V(0, 7.6, -24).applyMatrix4(m), t, V(4, 5, 7).multiplyScalar(size)));
      yield;
      ROAD.forEach(([s, a, tall, lx, lz], i) => {
        if (TURTLES.some(([o], k) => k !== n && Math.abs(o - s) < Math.abs(TURTLES[n][0] - s))) return;
        const p = spot(s, a, tall * 0.5 - 7),
          m = M(p.x, p.y, p.z, lx, (q() - 0.5) * 0.5, lz);
        b.add(dressed(9.5, tall + 8, 7, 80 + i * 2.7, 0.3), m, STONE[i % 4], { jitter: 0.05 });
        ice.more.push(new Slab(m, V(4.3, tall / 2 + 3, 3.1)));
        for (const y of [tall * 0.36, -tall * 0.3]) gold.add(new THREE.BoxGeometry(9.6 - (y / tall) * 2.6, 0.9, 7.1 - (y / tall) * 2), m.clone().multiply(M(0, y, 0)), 0xffffff, { gold: 1, rough: 0.2 });
        // it says something to both sides, as one comes and as one goes
        for (const f of [0, Math.PI]) inscribe(cut, ICE_ROAD[(i * 2 + +(f > 0)) % ICE_ROAD.length], m.clone().multiply(M(0, 0, 0, 0, f)).multiply(M(0, tall * 0.03, 3.62, -0.03)), { size: 1.5, room: tall * 0.6, down: true, deep: 0.7 });
      });
      root.add(new THREE.Mesh(carveGeometry(b.build(), 0.3, 24), stone));
      yield;
      root.add(new THREE.Mesh(carveGeometry(gold.build(), 0.1), metal));
      root.add(new THREE.Mesh(cut.build(), light));
      for (const m of root.children.slice(-3) as THREE.Mesh[]) {
        m.geometry.computeBoundingSphere();
        this.sets.push(m);
      }
      yield;
    }
  }
}
/** Runes that wake as a ship comes near. */
const runes = ({ air }: Icefield) =>
  new THREE.ShaderMaterial({
    uniforms: air.u,
    vertexShader: 'varying vec3 vO; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vO = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      varying vec3 vO; ${GL_AIRY} uniform float uTime; uniform vec4 uShip;
      void main(){ float d = length(vO - uShip.xyz), near = smoothstep(120., 30., d) * uShip.w, run = .75 + .25 * sin(uTime * 2.4 - vO.y * .35); gl_FragColor = vec4(hazed(mix(vec3(.10, .26, .34), vec3(1.9, 1.25, .48) * run, near), vO), 1.); }`,
  });
/** Whether a place is clear of the stones, for whoever wants to live there. */
export const clearOfStones = (p: THREE.Vector3, r: number) =>
  TURTLES.every(([s, a, , size]) => Math.hypot(p.x - middle(s) - a, p.z - spot(s, a, 0, _a).z) > 26 * size + r) && ROAD.every(([s, a]) => Math.hypot(p.x - middle(s) - a, p.z - spot(s, a, 0, _a).z) > 7 + r);
const _a = V(),
  _b = V();
