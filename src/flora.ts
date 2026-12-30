/* SKYHENGE GUARDIANS / flora.ts
   What grows in the desert: tall cactus with arms, and in clumps on the ground barrels, prickly pears, agaves and brush. Each is one
   shape that wastes.ts sets down many times. Nothing here flowers pink, which only ever means that a thing can be shot. */
import * as THREE from 'three';
import { TAU, lerp, seeded } from './config';
import { GL_WASH, WASH } from './furrows';
import { GUST, TIME } from './textures';
import { GeoBatch, M } from './world';
import type { Random } from './types';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const GREEN = [0x4f7038, 0x5c7d40, 0x43622f, 0x6b8a4c].map(c => new THREE.Color(c));

/** A ribbed stem through points, round at the top. `n` corners round it, two to a rib. */
function stem(b: GeoBatch, pts: THREE.Vector3[], r: number, rows: number, dark: THREE.Color, light: THREE.Color, n = 12) {
  const curve = new THREE.CatmullRomCurve3(pts),
    long = curve.getLength(),
    dome = Math.min(0.4, (r * 1.15) / long), // how much of it is the round end
    caps = rows > 4 ? 3 : 2,
    at = [...Array.from({ length: rows + 1 }, (_, i) => (i / rows) * (1 - dome)), ...Array.from({ length: caps }, (_, i) => 1 - dome * (1 - Math.sin(((i + 1) / caps) * (Math.PI / 2))))],
    c = new THREE.Color(),
    ring = (t: number) => {
      const cap = Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 1 + dome) / dome) ** 2)),
        p = curve.getPoint(t),
        d = curve.getTangent(t),
        x = V().crossVectors(Math.abs(d.y) > 0.9 ? V(0, 0, 1) : V(0, 1, 0), d).normalize(),
        y = V().crossVectors(d, x);
      return Array.from({ length: n }, (_, j) => {
        const q = Math.max(0.01, r * (0.8 + 0.2 * Math.min(1, t * 5)) * cap) * (j % 2 ? 0.76 : 1);
        return p.clone().addScaledVector(x, Math.cos((j / n) * TAU) * q).addScaledVector(y, Math.sin((j / n) * TAU) * q);
      });
    };
  let a = ring(at[0]);
  for (let i = 1; i < at.length; i++) {
    const q = ring(at[i]);
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      // pale along the ribs where the spines are, and dark down in the folds
      for (const [x, y, z, u, v, w] of [
        [a[j], a[k], q[j], j, k, j],
        [a[k], q[k], q[j], k, k, j],
      ] as const) {
        b.tri(x, y, z, light);
        [u, v, w].forEach((m, o) => (m % 2 ? c.copy(dark) : c.copy(light)).toArray(b.col, b.col.length - 9 + o * 3));
      }
    }
    a = q;
  }
}
/** The tall one, `arms` of them. */
export function saguaro(seed: number, arms: number, fine = true) {
  const b = new GeoBatch(seeded(seed), 0),
    q = seeded(seed + 1),
    [dark, light] = [new THREE.Color(0x24401f), new THREE.Color(0x8aa35f)],
    tall = 8.6 + q() * 2;
  b.crisp = 180;
  stem(b, [V(0, -0.6, 0), V(0.05, tall * 0.5, 0), V(0.15, tall, 0.1)], 0.76, fine ? 5 : 3, dark, light, fine ? 18 : 10);
  for (let i = 0; i < arms; i++) {
    const a = i * 2.4 + q() * 0.7,
      y = tall * (0.34 + q() * 0.22),
      out = 1.7 + q() * 0.6,
      up = 2.2 + q() * 2.4,
      at = (d: number, h: number) => V(Math.cos(a) * d, y + h, Math.sin(a) * d);
    stem(b, [at(0.3, 0), at(out * 0.75, 0.1), at(out, 0.8), at(out * 1.03, up)], 0.5, fine ? 6 : 4, dark, light, fine ? 12 : 6);
  }
  return b.build();
}
/** Barrels, a prickly pear and an agave, close together among small stones. */
export function clump(seed: number, fine = true) {
  const b = new GeoBatch(seeded(seed), 0),
    q = seeded(seed + 1),
    [dark, light] = [new THREE.Color(0x2c4a26), new THREE.Color(0xa0b069)];
  b.crisp = 180;
  for (let i = 0; i < 3; i++) {
    const a = q() * TAU,
      d = 0.4 + i * 0.75,
      r = 0.55 + q() * 0.35,
      p = V(Math.cos(a) * d, -0.2, Math.sin(a) * d);
    stem(b, [p, p.clone().add(V(0, r * 1.1, 0)), p.clone().add(V(0, r * 2.3, 0))], r, fine ? 2 : 1, dark, light, fine ? 16 : 8);
  }
  // pads, one growing out of another
  const pad = (at: THREE.Vector3, turn: number, tilt: number, r: number, left: number) => {
    const m = M(at.x, at.y, at.z, 0, turn, tilt),
      hue = GREEN[(q() * 4) | 0];
    b.add(new THREE.SphereGeometry(1, fine ? 9 : 6, fine ? 5 : 3), m.clone().multiply(M(0, r * 0.95, 0, 0, 0, 0, r * 0.72, r, r * 0.17)), hue, { jitter: 0.1 });
    if (!left) return;
    for (const k of [-1, 1]) if (q() < 0.85) pad(V(k * r * 0.42, r * 1.62, 0).applyMatrix4(m), turn + (q() - 0.5) * 1.5, tilt + k * (0.3 + q() * 0.45), r * 0.78, left - 1);
  };
  pad(V(-1.9, -0.2, 0.9), 0.4, 0.1, 0.95, 2);
  pad(V(-2.3, -0.2, 0.2), 1.7, -0.25, 0.8, 1);
  // a star of stiff leaves, each folded along its middle and curling up at the end
  const mid = V(1.6, 0, -1.5),
    blue = new THREE.Color(),
    many = fine ? 26 : 13;
  b.crisp = 20;
  for (let i = 0; i < many; i++) {
    const a = i * 2.4,
      lift = 0.3 + (i / many) * 1.05,
      long = 2.2 - (i / many) * 0.6,
      dir = V(Math.cos(a) * Math.cos(lift), Math.sin(lift), Math.sin(a) * Math.cos(lift)),
      wide = V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.2),
      tip = mid.clone().addScaledVector(dir, long).add(V(0, 0.12, 0)),
      belly = mid.clone().addScaledVector(dir, long * 0.42).add(V(0, -0.12, 0));
    blue.setHSL(0.31 + q() * 0.07, 0.24, 0.3 + q() * 0.16);
    b.tri(mid, belly.clone().add(wide), belly, blue);
    b.tri(mid, belly, belly.clone().sub(wide), blue);
    b.tri(belly.clone().add(wide), tip, belly, blue);
    b.tri(belly, tip, belly.clone().sub(wide), blue);
  }
  return b.build();
}
/** Brush: thin stalks with small leaves on them, which the wind lays over. */
export function brush(seed: number, fine = true) {
  const b = new GeoBatch(null, 0),
    q = seeded(seed),
    c = new THREE.Color(),
    stalks = fine ? 24 : 12,
    leaves = fine ? 5 : 3,
    fat = fine ? 0.72 : 1.25; // fewer of them have to fill the same bush
  for (let i = 0; i < stalks; i++) {
    const a = i * 2.4 + q(),
      out = 0.35 + q() * 1.25,
      up = (1.9 - out * 0.7) * (0.75 + q() * 0.6),
      bow = 0.25 + q() * 0.3,
      at = (t: number) => V(Math.cos(a) * out * t ** 1.3, -0.2 + up * (t - bow * t ** 3 * out), Math.sin(a) * out * t ** 1.3),
      side = V(-Math.sin(a), 0, Math.cos(a)),
      tip = at(1);
    c.setHSL(0.09, 0.3, 0.3);
    b.tri(at(0).addScaledVector(side, 0.04), at(0).addScaledVector(side, -0.04), tip, c);
    for (let j = 0; j < leaves; j++) {
      const t = 0.4 + (j / leaves) * 0.6,
        p = at(t),
        k = j % 2 ? 1 : -1,
        l = lerp(0.6, 0.34, j / leaves) * fat;
      // grey-green, dark inside and pale where the sun gets at it
      c.setHSL(0.17 + q() * 0.08, 0.26 + q() * 0.12, 0.2 + t * 0.17 + q() * 0.1);
      b.tri(p, p.clone().addScaledVector(side, k * l).add(V(0, l * 0.6, 0)), p.clone().add(V(Math.cos(a) * l * 0.5, l * 0.8, Math.sin(a) * l * 0.5)), c);
    }
  }
  return b.build();
}
/** A date palm: its trunk, and its fronds with the grass round its foot, drawn with chance `q`. The fronds grow from `PALM`. */
export const PALM = V(1.9, 12, 0.4);
export function datePalm(q: Random, fine = false): [wood: THREE.BufferGeometry, leaf: THREE.BufferGeometry] {
  const wood = new GeoBatch(seeded(3)),
    leaf = new GeoBatch(seeded(4)),
    c = new THREE.Color(),
    top = PALM,
    bark = [new THREE.Color(0x8a6340), new THREE.Color(0x5b3d24)],
    n = 6,
    rows = 10,
    step = 13 / rows,
    ring = (y: number, wide: number) => Array.from({ length: n }, (_, j) => V(top.x * (y / 12) ** 2 + Math.cos((j / n) * TAU) * wide, y, top.z * (y / 12) ** 2 + Math.sin((j / n) * TAU) * wide));
  wood.crisp = 40;
  // a trunk of cut leaf bases, each ring flaring out over the one below it
  for (let i = 0; i < rows; i++) {
    const y = -0.6 + i * step,
      wide = 0.62 - i * step * 0.022 + (i ? 0 : 0.2),
      [a, b] = [ring(y, wide * 0.8), ring(y + step * 1.04, wide * 1.12)];
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      wood.tri(a[j], b[j], a[k], bark[(i + j) % 2]);
      wood.tri(a[k], b[j], b[k], bark[(i + j) % 2]);
      if (j > 1) wood.tri(b[j], b[j - 1], b[0], bark[1]);
    }
  }
  for (let i = 0; i < 9; i++) wood.add(new THREE.OctahedronGeometry(0.34, 0), M(top.x + Math.cos(i * 2.4) * 0.85, top.y - 0.9 - (i % 3) * 0.4, top.z + Math.sin(i * 2.4) * 0.85), 0xa8641e, { jitter: 0.2 });
  /** A frond: a rib that arches over, with narrow leaflets down both sides of it that hang as it droops. */
  const frond = (a: number, long: number, up: number, drop: number, dry: boolean) => {
    const dir = V(Math.cos(a), 0, Math.sin(a)),
      side = V(-Math.sin(a), 0, Math.cos(a)),
      at = (u: number) => top.clone().addScaledVector(dir, long * (u - 0.14 * drop * u ** 3)).add(V(0, up * Math.sin(u * 2.1) - drop * 3.9 * u ** 2.6, 0)),
      many = (dry ? 5 : 11) + (fine ? 7 : 0),
      hue = dry ? 0.1 : 0.23 + q() * 0.06;
    for (let j = 0; j < many; j++) {
      const u = 0.12 + (j / many) * 0.86,
        p = at(u),
        to = at(Math.min(1, u + 0.075)),
        out = long * 0.36 * Math.sin(Math.PI * Math.min(1, 0.16 + u * 0.8)) ** 0.8;
      c.setHSL(0.09, 0.45, 0.24);
      leaf.tri(at(j ? 0.12 + ((j - 1) / many) * 0.86 : 0), p, p.clone().addScaledVector(side, 0.1), c);
      for (const k of [-1, 1]) {
        const tip = p
          .clone()
          .addScaledVector(side, k * out)
          .addScaledVector(dir, out * 0.62)
          .add(V(0, -out * (0.3 + 0.35 * u + q() * 0.16), 0));
        c.setHSL(hue + q() * 0.03, dry ? 0.4 : 0.56, (dry ? 0.3 : 0.2) + q() * 0.12 + u * 0.05);
        if (!fine) {
          leaf.tri(p, to, tip, c);
          continue;
        }
        // for looking at from beside it: a narrow blade that bends over half way, darker where it starts
        const wide = at(Math.min(1, u + 0.03)),
          bow = V(0, out * 0.13, 0),
          half = p.clone().lerp(tip, 0.5).add(bow),
          on = half.clone().add(wide).sub(p);
        leaf.tri(p, wide, half, c.multiplyScalar(0.8));
        leaf.tri(wide, on, half, c);
        leaf.tri(half, on, tip, c.multiplyScalar(1.35));
      }
    }
  };
  for (let i = 0; i < 14; i++) frond(i * 2.4 + q() * 0.3, 5.6 + q() * 1.7, 3.3 - i * 0.16 + q() * 0.5, 0.45 + i * 0.05, false);
  for (let i = 0; i < 6; i++) frond(i * 1.05 + q() * 0.5, 3.3 + q(), -0.6, 1.1, true);
  // grass, each blade bowed over at the top
  for (let j = 0; j < 44; j++) {
    const a = q() * TAU,
      d = 0.8 + q() ** 0.7 * 4.6,
      h = 0.8 + q() * 1.7,
      lean = V(q() - 0.5, 0, q() - 0.5).multiplyScalar(1.5),
      foot = V(Math.cos(a) * d, -0.3, Math.sin(a) * d),
      wide = V(Math.cos(a * 7), 0, Math.sin(a * 7)).multiplyScalar(0.11),
      mid = foot.clone().addScaledVector(lean, 0.35).add(V(0, h * 0.62, 0)),
      end = foot.clone().add(lean).add(V(0, h, 0));
    c.setHSL(0.19 + q() * 0.09, 0.5, 0.2 + q() * 0.16);
    leaf.tri(foot.clone().sub(wide), foot.clone().add(wide), mid.clone().add(wide), c);
    leaf.tri(foot.clone().sub(wide), mid.clone().add(wide), mid.clone().sub(wide), c);
    leaf.tri(mid.clone().sub(wide), mid.clone().add(wide), end, c);
  }
  return [wood.build(), leaf.build()];
}
/** The materials for the two. */
export const palmMaterials = () => [
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
  new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8, emissive: 0x18300a, emissiveIntensity: 0.6 }),
];
/** What it is all drawn with. `give` is how far the wind bends it. */
export function leafMaterial(give: number) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85, envMapIntensity: 0.6 });
  m.onBeforeCompile = s => {
    s.uniforms.uTime = TIME;
    Object.assign(s.uniforms, WASH);
    s.uniforms.uGust = GUST;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime, uGust; ${GL_WASH}`).replace(
      '#include <begin_vertex>',
      `vec3 transformed = position;
      #ifdef USE_INSTANCING
        float ph = instanceMatrix[3].x * .3 + instanceMatrix[3].z * .23, bend = max(0., position.y) * ${give.toFixed(3)} * (.5 + uGust + .35 * sin(uTime * 7. + ph + position.y) + .25 * sin(uTime * 17. + ph * 3.));
        transformed += (vec3(.75, -.18, .66) * mat3(instanceMatrix)) * bend + washed(instanceMatrix, max(0., position.y) * ${(give * 2.2).toFixed(3)}, uTime);
      #endif`,
    );
  };
  return m;
}
