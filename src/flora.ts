/* SKYHENGE GUARDIANS / flora.ts
   What grows in the desert: tall cactus with arms, and in clumps on the ground barrels, prickly pears, agaves and brush. Each is one
   shape that wastes.ts sets down many times. Nothing here flowers pink, which only ever means that a thing can be shot. */
import * as THREE from 'three';
import { TAU, lerp, seeded } from './config';
import { GUST, TIME } from './textures';
import { GeoBatch, M } from './world';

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
/** What it is all drawn with. `give` is how far the wind bends it. */
export function leafMaterial(give: number) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85, envMapIntensity: 0.6 });
  m.onBeforeCompile = s => {
    s.uniforms.uTime = TIME;
    s.uniforms.uGust = GUST;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uGust;').replace(
      '#include <begin_vertex>',
      `vec3 transformed = position;
      #ifdef USE_INSTANCING
        float ph = instanceMatrix[3].x * .3 + instanceMatrix[3].z * .23, bend = max(0., position.y) * ${give.toFixed(3)} * (.5 + uGust + .35 * sin(uTime * 7. + ph + position.y) + .25 * sin(uTime * 17. + ph * 3.));
        transformed += (vec3(.75, -.18, .66) * mat3(instanceMatrix)) * bend;
      #endif`,
    );
  };
  return m;
}
