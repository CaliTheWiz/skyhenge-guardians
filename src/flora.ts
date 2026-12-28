/* SKYHENGE GUARDIANS / flora.ts
   What grows in the desert: tall cactus with arms, and in clumps on the ground barrels, prickly pears, agaves and brush. Each is one
   shape that wastes.ts sets down many times. Nothing here flowers pink, which only ever means that a thing can be shot. */
import * as THREE from 'three';
import { TAU, lerp, seeded } from './config';
import { GUST, TIME } from './textures';
import { GeoBatch, M } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const GREEN = [0x4f7038, 0x5c7d40, 0x43622f, 0x6b8a4c].map(c => new THREE.Color(c));

/** A ribbed stem through points, round at the top. */
function stem(b: GeoBatch, pts: THREE.Vector3[], r: number, rows: number, dark: THREE.Color, light: THREE.Color, n = 12) {
  const curve = new THREE.CatmullRomCurve3(pts),
    ring = (i: number) => {
      const t = i / rows,
        cap = Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.86) / 0.14) ** 2)),
        p = curve.getPoint(t),
        d = curve.getTangent(t),
        x = V().crossVectors(Math.abs(d.y) > 0.9 ? V(0, 0, 1) : V(0, 1, 0), d).normalize(),
        y = V().crossVectors(d, x);
      return Array.from({ length: n }, (_, j) => {
        const q = Math.max(0.01, r * (0.82 + 0.18 * Math.min(1, t * 6)) * cap) * (j % 2 ? 0.78 : 1);
        return p.clone().addScaledVector(x, Math.cos((j / n) * TAU) * q).addScaledVector(y, Math.sin((j / n) * TAU) * q);
      });
    };
  let a = ring(0);
  for (let i = 1; i <= rows; i++) {
    const c = ring(i);
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n,
        hue = j % 2 ? dark : light;
      b.tri(a[j], a[k], c[j], hue);
      b.tri(a[k], c[k], c[j], hue);
    }
    a = c;
  }
}
/** The tall one, `arms` of them. */
export function saguaro(seed: number, arms: number) {
  const b = new GeoBatch(seeded(seed), 0),
    q = seeded(seed + 1),
    [dark, light] = [new THREE.Color(0x35532c), new THREE.Color(0x7c9a55)],
    tall = 8.6 + q() * 2;
  b.crisp = 80;
  stem(b, [V(0, -0.6, 0), V(0.05, tall * 0.5, 0), V(0.15, tall, 0.1)], 0.72, 6, dark, light);
  for (let i = 0; i < arms; i++) {
    const a = i * 2.4 + q() * 0.7,
      y = tall * (0.34 + q() * 0.22),
      out = 1.7 + q() * 0.6,
      up = 2.2 + q() * 2.4,
      at = (d: number, h: number) => V(Math.cos(a) * d, y + h, Math.sin(a) * d);
    stem(b, [at(0.3, 0), at(out * 0.75, 0.1), at(out, 0.8), at(out * 1.03, up)], 0.46, 6, dark, light, 8);
  }
  return b.build();
}
/** Barrels, a prickly pear and an agave, close together among small stones. */
export function clump(seed: number) {
  const b = new GeoBatch(seeded(seed), 0),
    q = seeded(seed + 1),
    [dark, light] = [new THREE.Color(0x3b5a30), new THREE.Color(0x92a55c)];
  b.crisp = 80;
  for (let i = 0; i < 3; i++) {
    const a = q() * TAU,
      d = 0.4 + i * 0.75,
      r = 0.55 + q() * 0.35,
      p = V(Math.cos(a) * d, -0.2, Math.sin(a) * d);
    stem(b, [p, p.clone().add(V(0, r * 1.1, 0)), p.clone().add(V(0, r * 2.3, 0))], r, 4, dark, light, 10);
  }
  // pads, one growing out of another
  const pad = (at: THREE.Vector3, turn: number, tilt: number, r: number, left: number) => {
    const m = M(at.x, at.y, at.z, 0, turn, tilt),
      hue = GREEN[(q() * 4) | 0];
    b.add(new THREE.SphereGeometry(1, 6, 3), m.clone().multiply(M(0, r * 0.95, 0, 0, 0, 0, r * 0.72, r, r * 0.17)), hue, { jitter: 0.1 });
    if (!left) return;
    for (const k of [-1, 1]) if (q() < 0.85) pad(V(k * r * 0.42, r * 1.62, 0).applyMatrix4(m), turn + (q() - 0.5) * 1.5, tilt + k * (0.3 + q() * 0.45), r * 0.78, left - 1);
  };
  pad(V(-1.9, -0.2, 0.9), 0.4, 0.1, 0.95, 2);
  pad(V(-2.3, -0.2, 0.2), 1.7, -0.25, 0.8, 1);
  // a star of stiff leaves
  const mid = V(1.6, 0, -1.5),
    blue = new THREE.Color();
  for (let i = 0; i < 19; i++) {
    const a = i * 2.4,
      lift = 0.35 + (i / 19) * 1,
      long = 2.1 - (i / 19) * 0.5,
      dir = V(Math.cos(a) * Math.cos(lift), Math.sin(lift), Math.sin(a) * Math.cos(lift)),
      wide = V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.19),
      tip = mid.clone().addScaledVector(dir, long),
      belly = mid.clone().addScaledVector(dir, long * 0.45).add(V(0, -0.1, 0));
    blue.setHSL(0.3 + q() * 0.07, 0.22, 0.34 + q() * 0.14);
    b.tri(mid, belly.clone().add(wide), belly, blue);
    b.tri(mid, belly, belly.clone().sub(wide), blue);
    b.tri(belly.clone().add(wide), tip, belly, blue);
    b.tri(belly, tip, belly.clone().sub(wide), blue);
  }
  return b.build();
}
/** Brush: thin stalks with small leaves on them, which the wind lays over. */
export function brush(seed: number) {
  const b = new GeoBatch(null, 0),
    q = seeded(seed),
    c = new THREE.Color();
  for (let i = 0; i < 15; i++) {
    const a = q() * TAU,
      out = 0.5 + q() * 1.1,
      up = 1 + q() * 1.5,
      at = (t: number) => V(Math.cos(a) * out * t, -0.2 + up * t ** 0.8, Math.sin(a) * out * t),
      side = V(-Math.sin(a), 0, Math.cos(a)),
      tip = at(1);
    c.setHSL(0.1, 0.35, 0.26);
    b.tri(at(0).addScaledVector(side, 0.05), at(0).addScaledVector(side, -0.05), tip, c);
    for (let j = 0; j < 3; j++) {
      const p = at(0.45 + j * 0.24),
        k = j % 2 ? 1 : -1,
        l = lerp(0.62, 0.36, j / 4);
      c.setHSL(0.2 + q() * 0.09, 0.38, 0.27 + q() * 0.17);
      b.tri(p, p.clone().addScaledVector(side, k * l).add(V(0, l * 0.65, 0)), p.clone().add(V(Math.cos(a) * l * 0.4, l * 0.7, Math.sin(a) * l * 0.4)), c);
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
