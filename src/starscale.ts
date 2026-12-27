/* SKYHENGE WARRIORS / starscale.ts
   Starscale, the Halo's relic skin: a dragon of the night sky. Only a skin: nothing here changes how the ship flies.

   It is built to flow, so nothing on it is a hinge you can see. The whole animal is one skin over a chain of bones, and four
   things move that chain, each on top of the last:
     lead    the head turns first, toward where you steer, and the chest comes round after it to face the way it is really going
     follow  every bone down the body chases the one before on a spring, so a turn, a bank or a roll runs out to the tail and
             swings a little past before it settles. The bones remember which way they pointed in the world, not on the ship
     swim    a wave that grows toward the tail, half sideways and half up and down, so the body coils and never just wags
     rest    hanging still, it rears a little and lets its body sink and curl up at the end
   Ribbons, whiskers, mane and legs are short chains of the same kind, hung on the body. */
import * as THREE from 'three';
import { TAU, clamp, damp, hash2, lerp, smooth } from './config';
import { M, box, loft } from './world';
import type { GeoBatch } from './world';
import { Yard, blade, sides, toward } from './yard';
import type { Hull, HullMaterials, HullMotion } from './types';
import type { Hold } from './yard';

const Z = new THREE.Vector3(0, 0, 1),
  // the bones of the neck in front of the chest and of the body behind it, and how far apart they are
  NECK = 6,
  NECK_GAP = 0.36,
  BODY = 22,
  BODY_GAP = 0.33,
  LONG = BODY * BODY_GAP,
  CHEST = -1.7, // where the chest is in the rest pose, along z
  HEIGHT = 0.1,
  PIVOT = 1.1, // it swings round a point this far behind its chest, so the middle of the animal stays on the ship
  KNOTS = 11, // springs down the body: one for every two bones
  SWIM = {
    waves: 1.2, // how many bends the body holds at once
    rate: [1.5, 2.6, 3.6], // beats: hanging still, more at full speed, more in a boost, in radians a second
    wide: [0.52, 0.9, 0.34], // how far it bends, in radians: hanging still, at full speed, in a boost
    tall: 0.5, // the up and down half of it
  },
  FOLLOW = { k: 24, ease: 0.6, most: 0.5 }; // how quickly each spring answers, how little it overshoots, and the sharpest bend

const NIGHT = new THREE.Color(0x151a4a),
  INDIGO = new THREE.Color(0x31308a),
  VIOLET = new THREE.Color(0x5a3596),
  DEEP = new THREE.Color(0x1f5c96),
  MARBLE = 0xefe6da,
  BONE = 0xd6c8c8,
  DUSK = 0x3a4680,
  EMBER = 0xe0835a,
  PALE = 0xd8e4ff,
  LILAC = 0xcbb4ff;

/** A direction on a spring. */
interface Swing {
  q: THREE.Quaternion;
  w: THREE.Vector3;
}
const swing = (): Swing => ({ q: new THREE.Quaternion(), w: new THREE.Vector3() });
const _e = new THREE.Quaternion(),
  _d = new THREE.Quaternion(),
  _root = new THREE.Quaternion(),
  _back = new THREE.Quaternion(),
  _want = new THREE.Quaternion(),
  _eu = new THREE.Euler(0, 0, 0, 'YXZ'),
  _r = new THREE.Vector3(),
  _p = new THREE.Vector3();
/** Pulls a direction toward another for one short step. `most` is the furthest it may ever be left behind. */
const pull = (s: Swing, to: THREE.Quaternion, k: number, ease: number, h: number, most = 9) => {
  _e.copy(s.q).invert().premultiply(to);
  if (_e.w < 0) _e.set(-_e.x, -_e.y, -_e.z, -_e.w);
  const half = Math.acos(Math.min(1, _e.w)),
    sin = Math.sin(half);
  _r.set(_e.x, _e.y, _e.z).multiplyScalar(sin > 1e-5 ? (2 * half) / sin : 2);
  s.w.addScaledVector(_r, k * k * h).multiplyScalar(1 / (1 + 2 * ease * k * h));
  const turn = s.w.length() * h;
  if (turn > 1e-7) s.q.premultiply(_d.setFromAxisAngle(_r.copy(s.w).normalize(), turn)).normalize();
  const gap = s.q.angleTo(to);
  if (gap > most) s.q.slerp(to, 1 - most / gap);
};
const turned = (x: number, y: number, z: number) => _want.setFromEuler(_eu.set(x, y, z, 'YXZ'));

/** Something that hangs on the body and trails: a ribbon, a whisker, a lock of mane or a leg. */
interface Chain {
  on: number; // the bone it hangs on
  at: THREE.Vector3; // where, measured from that bone at rest
  way: THREE.Quaternion; // which way it points there
  gaps: number[];
  bones: number[];
  links: Swing[];
  k: number;
  ease: number;
  wave: number;
  beat: number;
  seed: number;
  place: THREE.Matrix4; // the whole of its rest pose
}

export function starscale(mats: HullMaterials): Hull {
  const y = new Yard(mats),
    bones: THREE.Bone[] = [],
    chains: Chain[] = [];
  const bone = (at: THREE.Vector3, q?: THREE.Quaternion) => {
    const b = new THREE.Bone();
    b.position.copy(at);
    if (q) b.quaternion.copy(q);
    y.group.add(b);
    bones.push(b);
    return bones.length - 1;
  };
  /* ---- the bones, in their rest pose: one straight line, from the head back ---- */
  const HEAD = 0,
    BREAST = NECK,
    spineZ: number[] = [];
  for (let i = NECK; i > 0; i--) spineZ.push(CHEST - i * NECK_GAP);
  for (let i = 0; i <= BODY; i++) spineZ.push(CHEST + i * BODY_GAP);
  for (const z of spineZ) bone(new THREE.Vector3(0, HEIGHT, z));
  const TAIL = spineZ.length - 1,
    /** The bone in front of a place along the body, and how far it is to the next. */
    along = (z: number): [number, number, number] => {
      const i = z < CHEST ? Math.max(0, Math.floor((z - spineZ[0]) / NECK_GAP)) : Math.min(TAIL - 1, NECK + Math.floor((z - CHEST) / BODY_GAP));
      return [i, i + 1, clamp((z - spineZ[i]) / (spineZ[i + 1] - spineZ[i]), 0, 1)];
    },
    spine: Hold = p => along(p.z),
    stuck =
      (n: number): Hold =>
      () => [n, n, 0];
  const jaw = bone(new THREE.Vector3(0, HEIGHT - 0.12, spineZ[HEAD] - 0.3)),
    pearl = bone(new THREE.Vector3(0, HEIGHT, CHEST)),
    moon = bone(new THREE.Vector3(0, HEIGHT, CHEST));

  const hang = (on: number, x: number, h: number, z: number, dx: number, dy: number, dz: number, gaps: number[], c: Pick<Chain, 'k' | 'ease' | 'wave' | 'beat'>) => {
    const from = bones[on].position,
      place = toward(from.x + x, from.y + h, from.z + z, dx, dy, dz),
      way = new THREE.Quaternion().setFromRotationMatrix(place),
      p = new THREE.Vector3().setFromMatrixPosition(place),
      dir = new THREE.Vector3(0, 0, 1).applyQuaternion(way),
      own: number[] = [];
    for (const g of [...gaps, 0]) {
      own.push(bone(p, way));
      p.addScaledVector(dir, g);
    }
    const chain: Chain = { ...c, on, at: new THREE.Vector3(x, h, z), way, gaps, bones: own, links: gaps.map(swing), seed: chains.length * 1.7, place };
    chains.push(chain);
    return chain;
  };
  /** Holds a corner to its chain by how far along it is. */
  const trailing = (c: Chain): Hold => {
    const back = c.place.clone().invert(),
      q = new THREE.Vector3();
    return p => {
      let z = q.copy(p).applyMatrix4(back).z,
        i = 0;
      while (i < c.gaps.length - 1 && z > c.gaps[i]) z -= c.gaps[i++];
      return [c.bones[i], c.bones[i + 1], clamp(z / c.gaps[i], 0, 1)];
    };
  };
  const even = (n: number, long: number) => Array.from({ length: n }, () => long / n);
  /** A ribbon: thin, a little folded along the middle, `wide` metres across at each share of its length. */
  const ribbon = (b: GeoBatch, c: Chain, wide: (f: number) => number, colours: readonly number[], rows = c.gaps.length * 3) => {
    const long = c.gaps.reduce((a, g) => a + g, 0),
      col = new THREE.Color(),
      row = (i: number) => {
        const f = i / rows,
          w = wide(f) / 2;
        return [-1, 0, 1].map(k => new THREE.Vector3(k * w, k ? 0 : w * 0.22, f * long).applyMatrix4(c.place));
      };
    for (let i = 0; i < rows; i++) {
      const p = row(i),
        q = row(i + 1);
      for (let k = 0; k < 2; k++) {
        col.setHex(colours[(i + k) % colours.length]);
        b.tri(p[k], q[k], p[k + 1], col);
        b.tri(p[k + 1], q[k], q[k + 1], col);
      }
    }
  };

  /* ---- what hangs on it ---- */
  const head = bones[HEAD].position,
    HIP = NECK + 9,
    whiskers = sides.map(k => hang(HEAD, k * 0.22, -0.02, -1.3, k * 0.62, -0.06, 0.8, even(6, 2.5), { k: 11, ease: 0.55, wave: 0.2, beat: 1.25 })),
    mane = [-1, -0.55, 0, 0.55, 1].map(a =>
      hang(HEAD, Math.sin(a * 1.5) * 0.3, 0.1 + Math.cos(a * 1.5) * 0.26, 0.02, Math.sin(a * 1.5) * 0.5, Math.cos(a * 1.5) * 0.5 + 0.1, 1, even(5, a ? 1.9 : 2.3), { k: 13, ease: 0.55, wave: 0.17, beat: 1.1 }),
    ),
    fins = sides.map(k => hang(BREAST, k * 0.4, 0.14, -0.05, k * 0.86, 0.16, 0.5, even(6, 2.9), { k: 10, ease: 0.5, wave: 0.19, beat: 0.9 })),
    hips = sides.map(k => hang(HIP, k * 0.3, 0.06, 0.1, k * 0.75, 0.1, 0.65, even(4, 1.6), { k: 11, ease: 0.5, wave: 0.19, beat: 1 })),
    comet = [-2, -1, 0, 1, 2].map(a =>
      hang(TAIL, a * 0.02, 0, -0.08, a * 0.24, a % 2 ? 0.14 : -0.06, 1, even(5, 2.3 - Math.abs(a) * 0.35), { k: 12, ease: 0.5, wave: 0.2, beat: 1.15 }),
    ),
    legs = [
      ...sides.map(k => hang(BREAST, k * 0.36, -0.2, 0.02, k * 0.5, -0.62, 0.6, [0.6, 0.55], { k: 13, ease: 0.6, wave: 0.08, beat: 0.8 })),
      ...sides.map(k => hang(HIP, k * 0.26, -0.15, 0.05, k * 0.5, -0.55, 0.7, [0.5, 0.46], { k: 13, ease: 0.6, wave: 0.1, beat: 0.8 })),
    ];

  /** How thick it is along its length: a slim neck, a deep chest, a waist, haunches, and a long fine tail. */
  const girth = (z: number) => {
    if (z < CHEST) return lerp(0.5, 0.3, smooth(CHEST, spineZ[0], z));
    const f = (z - CHEST) / LONG;
    return 0.5 * (1 - smooth(0, 0.28, f) * 0.2) * (1 + 0.14 * Math.exp(-(((f - 0.4) / 0.09) ** 2))) * (1 - f) ** 0.62 + 0.035;
  };
  y.pelt(bones, (b, bind) => {
    /* ---- one skin from the back of the head to the tip of the tail, ringed like scales ---- */
    bind(spine);
    const rings: number[] = [];
    for (let z = spineZ[0] - 0.1; z < spineZ[TAIL]; z += lerp(0.13, 0.19, smooth(CHEST, CHEST + LONG, z))) rings.push(z);
    rings.push(spineZ[TAIL] + 0.02);
    const N = 14;
    loft(
      b.paint,
      rings.map((z, i) => {
        const r = girth(z) * (i % 2 ? 1.035 : 0.985);
        return { z, w: r, h: r * 0.98, y: HEIGHT };
      }),
      N,
      (c, i, j) => {
        const z = rings[i],
          f = clamp((z - CHEST) / LONG, 0, 1),
          mottle = hash2(i * 1.3, j * 2.7);
        if (j > 7 && j < 13) c.setHex(i % 4 < 2 ? MARBLE : BONE).lerp(DEEP, f * f * 0.85);
        else {
          // drifts of colour in the dark, like the thick of the Milky Way
          const drift = 0.5 + 0.5 * Math.sin(z * 1.9 + j * 0.8) * Math.cos(z * 0.8 - j * 0.5);
          c.copy(NIGHT).lerp(INDIGO, 0.25 + 0.5 * drift);
          if (drift > 0.6) c.lerp(VIOLET, (drift - 0.6) * 1.7);
          c.lerp(DEEP, smooth(0.45, 1, f) * 0.7);
          if (j === 0 || j === 6 || j === 7 || j === 13) c.lerp(DEEP, 0.4);
        }
        c.multiplyScalar(0.92 + mottle * 0.16);
      },
    );
    // stars set into its flanks, no two alike, and a thin line from each to the next
    for (const k of sides) {
      let last: THREE.Vector3 | null = null;
      for (let i = 0; i < 46; i++) {
        const f = i / 46,
          z = lerp(spineZ[0] + 0.3, spineZ[TAIL] - 0.3, f),
          h = hash2(i * 3.1, k * 5 + 9),
          a = 0.12 + hash2(i * 2.3, k + 4) * 1.05,
          r = girth(z) * 1.03,
          at = new THREE.Vector3(k * Math.cos(a) * r, HEIGHT + Math.sin(a) * r, z);
        b.glow.add(new THREE.OctahedronGeometry(0.018 + h * h * 0.05, 0), M(at.x, at.y, at.z, 0, 0, k * (a - Math.PI / 2), 1, 0.5, 1.4), 0xffffff);
        if (i % 3 === 0) {
          if (last && i % 4) {
            const d = at.clone().sub(last),
              mid = last.clone().add(at).multiplyScalar(0.5);
            mid.x *= 1.02;
            b.glow.add(box(0.012, 0.012, d.length()), toward(mid.x, mid.y, mid.z, d.x, d.y, d.z), 0xffffff);
          }
          last = at;
        }
      }
    }
    // the crest: low gold spines, close enough together to read as one line that bends, with a sail of film between them
    let from: [number, number] | null = null;
    const col = new THREE.Color();
    for (let z = spineZ[0] + 0.5; z < spineZ[TAIL] - 0.25; z += 0.24) {
      const f = (z - spineZ[0]) / (spineZ[TAIL] - spineZ[0]),
        r = girth(z),
        tall = (0.24 + 0.34 * Math.sin(Math.PI * Math.min(1, f * 1.25 + 0.1))) * (1 - f * 0.35);
      blade(b.gold, tall * 1.55, 0.09 + r * 0.12, 0.04, 0xffffff, toward(0, HEIGHT + r * 0.86, z, 0, 0.62, 1), 0.08);
      const now: [number, number] = [z, HEIGHT + r * 0.9];
      if (from) {
        const p = new THREE.Vector3(0, from[1], from[0]),
          q = new THREE.Vector3(0, now[1], now[0]),
          s = new THREE.Vector3(0, from[1] + tall * 0.85, from[0] + tall * 0.8),
          t = new THREE.Vector3(0, now[1] + tall * 0.85, now[0] + tall * 0.8);
        col.setHex(f > 0.5 ? PALE : LILAC);
        b.film.tri(p, q, s, col);
        b.film.tri(q, t, s, col);
      }
      from = now;
    }

    /* ---- chest ---- */
    bind(stuck(BREAST));
    b.gold.add(new THREE.TorusGeometry(0.505, 0.045, 5, 18), M(0, HEIGHT, CHEST - 0.12), 0xffffff);

    /* ---- head ---- */
    bind(stuck(HEAD));
    const on = (m: THREE.Matrix4) => m.premultiply(new THREE.Matrix4().makeTranslation(head.x, head.y, head.z)),
      to = (...a: Parameters<typeof toward>) => on(toward(...a));
    loft(
      b.paint,
      [
        { z: -1.52, w: 0.07, h: 0.06, y: -0.02 },
        { z: -1.38, w: 0.25, h: 0.2, y: 0, p: 2.3, drop: 0.4 },
        { z: -1.02, w: 0.22, h: 0.19, y: -0.03, p: 2.3, drop: 0.4 },
        { z: -0.62, w: 0.33, h: 0.28, y: 0.01, p: 2.2, drop: 0.5 },
        { z: -0.28, w: 0.45, h: 0.39, y: 0.06, p: 2.2, drop: 0.7 },
        { z: 0.02, w: 0.37, h: 0.34, y: 0.02 },
        { z: 0.24, w: 0.24, h: 0.24 },
      ],
      12,
      (c, i, j) => {
        if (j > 6 && j < 11) c.setHex(MARBLE);
        else c.copy(j > 0 && j < 5 ? NIGHT : INDIGO).lerp(VIOLET, hash2(i, j) * 0.35);
        c.multiplyScalar(0.94 + hash2(i, j + 40) * 0.12);
      },
      on(new THREE.Matrix4()),
    );
    b.glow.add(new THREE.OctahedronGeometry(0.1, 0), on(M(0, 0.44, -0.45, 0, 0, 0, 0.9, 0.45, 1.9)), 0xffffff); // a star on its brow
    // the ruff: short gold blades where the mane springs from
    for (let i = 0; i < 7; i++) {
      const a = (-0.2 + (i / 6) * 1.4) * Math.PI;
      blade(b.gold, i % 2 ? 0.75 : 1.05, 0.22, 0.07, 0xffffff, to(Math.cos(a) * 0.28, 0.04 + Math.sin(a) * 0.26, -0.02, Math.cos(a) * 0.62, Math.sin(a) * 0.62 + 0.12, 1), 0.14);
    }
    for (const k of sides) {
      // eyes under heavy gold brows
      b.gem.add(new THREE.IcosahedronGeometry(0.13, 1), on(M(k * 0.37, 0.22, -0.48, 0, 0, 0, 0.6, 1, 1.4)), 0xffffff);
      b.glow.add(new THREE.OctahedronGeometry(0.06, 0), on(M(k * 0.44, 0.22, -0.5, 0, 0, 0, 0.6, 1, 1.5)), 0xffffff);
      blade(b.gold, 0.95, 0.2, 0.1, 0xffffff, to(k * 0.3, 0.38, -0.8, k * 0.28, 0.2, 1), 0.08);
      b.glow.add(new THREE.OctahedronGeometry(0.035, 0), on(M(k * 0.13, 0.16, -1.4)), 0xffffff);
      // antlers: a long beam with two tines
      const root = new THREE.Vector3(k * 0.2, 0.36, -0.12),
        beam = new THREE.Vector3(k * 0.36, 0.72, 0.6).normalize(),
        at = (f: number) => root.clone().addScaledVector(beam, 1.65 * f),
        t1 = at(0.36),
        t2 = at(0.66);
      blade(b.gold, 1.65, 0.15, 0.1, 0xffffff, to(root.x, root.y, root.z, beam.x, beam.y, beam.z), 0.1, 0.25);
      blade(b.gold, 0.6, 0.1, 0.07, 0xffffff, to(t1.x, t1.y, t1.z, k * 0.7, 0.7, -0.15), 0.06, 0.25);
      blade(b.gold, 0.5, 0.09, 0.06, 0xffffff, to(t2.x, t2.y, t2.z, k * -0.2, 1, 0.2), 0.05, 0.25);
      // cheek frills you can see the sky through
      for (let i = 0; i < 3; i++)
        blade(b.film, 1.05 - i * 0.2, 0.42, 0.02, 0xffffff, to(k * 0.36, -0.06 + i * 0.1, -0.2, k * (0.95 - i * 0.2), -0.35 + i * 0.4, 0.8), 0.1, 0.5);
      // teeth
      b.paint.add(new THREE.ConeGeometry(0.045, 0.24, 4), on(M(k * 0.17, -0.17, -1.26, Math.PI)), MARBLE);
      for (let i = 0; i < 3; i++) b.paint.add(new THREE.ConeGeometry(0.03, 0.12, 4), on(M(k * (0.19 + i * 0.03), -0.15, -1.05 + i * 0.18, Math.PI)), MARBLE);
    }

    /* ---- jaw ---- */
    bind(stuck(jaw));
    const under = (m: THREE.Matrix4) => m.premultiply(new THREE.Matrix4().makeTranslation(...bones[jaw].position.toArray()));
    loft(
      b.paint,
      [
        { z: -1.14, w: 0.05, h: 0.04, y: -0.04 },
        { z: -1.02, w: 0.19, h: 0.07, y: -0.04, p: 2.4 },
        { z: -0.56, w: 0.25, h: 0.09, y: -0.05, p: 2.4 },
        { z: -0.1, w: 0.31, h: 0.13, y: -0.05 },
        { z: 0.12, w: 0.15, h: 0.08, y: -0.03 },
      ],
      8,
      (c, i, j) => c.setHex(j > 3 ? MARBLE : DUSK).multiplyScalar(0.94 + hash2(i + 9, j) * 0.12),
      under(new THREE.Matrix4()),
    );
    b.glow.add(box(0.16, 0.03, 0.75), under(M(0, 0.05, -0.56)), 0xffffff); // the light it breathes sits on its tongue
    for (const k of sides) b.paint.add(new THREE.ConeGeometry(0.035, 0.18, 4), under(M(k * 0.15, 0.1, -0.94)), MARBLE);
    for (let i = -1; i <= 1; i++)
      blade(b.gold, 0.75 - Math.abs(i) * 0.2, 0.12, 0.06, 0xffffff, under(toward(i * 0.1, -0.13, -0.66, i * 0.3, -0.75, 0.7)), -0.12); // beard

    /* ---- the pearl and the moon, each on a path marked out in stars ---- */
    const path = (n: number, R: number, beads: number) => {
      bind(stuck(n));
      for (let i = 0; i < beads; i++) {
        const a = (i / beads) * TAU;
        if (a > 0.3 && a < TAU - 0.12) b.glow.add(new THREE.OctahedronGeometry(i % 4 ? 0.022 : 0.04, 0), M(Math.cos(a) * R, HEIGHT + Math.sin(a) * R, CHEST), 0xffffff);
      }
    };
    path(pearl, 2.05, 40);
    b.gem.add(new THREE.IcosahedronGeometry(0.3, 1), M(2.05, HEIGHT, CHEST), 0xffffff);
    b.gold.add(new THREE.TorusGeometry(0.4, 0.028, 4, 20), M(2.05, HEIGHT, CHEST, 1.2, 0.3, 0), 0xffffff);
    for (let i = 0; i < 3; i++)
      blade(b.film, 1.1 - i * 0.22, 0.34, 0.03, 0xffffff, toward(2.05, HEIGHT - 0.1, CHEST, (i - 1) * 0.3, -1, (i - 1) * 0.2), 0.12, 0.4);
    path(moon, 1.42, 28);
    b.paint.add(new THREE.IcosahedronGeometry(0.17, 1), M(1.42, HEIGHT, CHEST), MARBLE);
    b.paint.add(new THREE.IcosahedronGeometry(0.11, 1), M(-1.42 * Math.cos(0.9), HEIGHT + 1.42 * Math.sin(0.9), CHEST), EMBER);

    /* ---- everything that trails ---- */
    for (const c of whiskers) {
      bind(trailing(c));
      b.glow.add(new THREE.CylinderGeometry(0.008, 0.045, 2.5, 5, 12).rotateX(Math.PI / 2), c.place.clone().multiply(M(0, 0, 1.25)), 0xffffff);
    }
    mane.forEach((c, i) => {
      bind(trailing(c));
      ribbon(b.film, c, f => 0.5 * Math.sin(Math.PI * Math.min(1, 0.22 + f * 0.8)) ** 0.8 * (1 - f * 0.3), i % 2 ? [0xffffff, PALE] : [LILAC, PALE]);
      blade(b.gold, 0.95, 0.1, 0.05, 0xffffff, c.place.clone(), 0.02, 0.3);
    });
    for (const c of fins) {
      bind(trailing(c));
      ribbon(b.film, c, f => 0.95 * Math.sin(Math.PI * Math.min(1, 0.12 + f * 0.86)) ** 0.75, [0xffffff, PALE, LILAC, PALE]);
      blade(b.gold, 1.5, 0.1, 0.06, 0xffffff, c.place.clone(), 0.03, 0.25);
    }
    for (const c of hips) {
      bind(trailing(c));
      ribbon(b.film, c, f => 0.55 * Math.sin(Math.PI * Math.min(1, 0.15 + f * 0.83)) ** 0.75, [0xffffff, LILAC]);
    }
    comet.forEach((c, i) => {
      bind(trailing(c));
      ribbon(b.film, c, f => 0.46 * Math.sin(Math.PI * Math.min(1, 0.14 + f * 0.84)) ** 0.7, i % 2 ? [PALE, LILAC] : [0xffffff, PALE]);
      if (i === 1 || i === 3) blade(b.gold, 0.9, 0.12, 0.05, 0xffffff, c.place.clone(), 0.04);
    });
    bind(stuck(TAIL));
    b.glow.add(new THREE.OctahedronGeometry(0.11, 0), M(0, HEIGHT, spineZ[TAIL] + 0.06, 0, 0, 0, 1, 1, 2.2), 0xffffff);
    legs.forEach((c, i) => {
      const s = i < 2 ? 1 : 0.8,
        [upper, lower] = c.gaps,
        foot = c.place.clone().multiply(M(0, 0, upper));
      bind(stuck(c.bones[0]));
      blade(b.paint, upper * 1.25, 0.34 * s, 0.18 * s, DUSK, c.place.clone(), 0, 0.5);
      bind(stuck(c.bones[1]));
      blade(b.paint, lower * 1.15, 0.2 * s, 0.11 * s, 0x20265c, foot.clone(), 0, 0.4);
      for (let q = -1; q <= 1; q++)
        blade(b.gold, 0.32 * s, 0.07 * s, 0.05 * s, 0xffffff, foot.clone().multiply(toward(0, 0, lower * 0.94, q * 0.5, -0.3, 1)), -0.1 * s);
    });
  });
  const mouth = y.hinge(0, -0.08, -1.45, bones[HEAD]);
  for (const k of sides) y.vent(k, 0.08, 0, 0.12, 0.55, bones[TAIL]);

  /* ---- motion ---- */
  const chest = swing(),
    skull = swing(),
    knots = Array.from({ length: KNOTS }, swing),
    was = new THREE.Quaternion(),
    now = Array.from({ length: BODY + 1 }, () => new THREE.Quaternion()),
    chestQ = new THREE.Quaternion(),
    headQ = new THREE.Quaternion(),
    a = new THREE.Vector3(),
    c = new THREE.Vector3();
  let swim = 0,
    wound = 0,
    wide = SWIM.wide[0],
    still = 1,
    fresh = true;
  const flex = (m: HullMotion) => {
    const t = m.t,
      dt = Math.min(m.dt, 0.05),
      hull = y.group.parent;
    if (hull) _root.copy(hull.quaternion);
    else _root.identity();
    _back.copy(_root).invert();
    // it beats faster with speed, and never quite evenly: it bears down on a stroke and then lets it run
    swim += dt * (SWIM.rate[0] + m.pace * SWIM.rate[1] + m.boost * SWIM.rate[2]) * (1 + 0.22 * Math.sin(swim) + 0.14 * Math.sin(t * 0.63));
    wound += dt * (0.5 + m.pace * 2.2 + m.boost * 5);
    still = damp(still, 1 - smooth(0.05, 0.6, m.pace), 2.4, dt);
    // it gathers itself up when it brakes and draws out long when it surges
    wide = damp(
      wide,
      lerp(lerp(SWIM.wide[0], SWIM.wide[1], m.pace), SWIM.wide[2], m.boost) * (1 - clamp(m.push, -0.6, 0.45)) * (0.9 + 0.12 * Math.sin(t * 0.47 + 1)),
      3,
      dt,
    );

    /* lead: the head goes where you steer, and the chest where the ship is really going */
    chestQ.copy(_root).multiply(turned(m.rise * 0.3 + still * 0.26 + Math.sin(swim * 0.5) * 0.035, -m.side * 0.6 + m.turn * 0.1 + Math.sin(swim + 0.7) * 0.07, m.turn * 0.12 - m.side * 0.18));
    headQ.copy(_root).multiply(turned(m.rise * 0.2 + Math.sin(t * 0.7) * 0.03, m.steer * 0.34 - m.side * 0.12 + m.turn * 0.12 + Math.sin(t * 0.43) * 0.05 * still, m.steer * 0.16 + m.turn * 0.06));
    // a new run or a ship picked from the menu is a cut, not a turn
    const cut = fresh || was.angleTo(_root) > 1.2;
    fresh = false;
    if (cut) {
      for (const s of [chest, ...knots]) (s.q.copy(chestQ), s.w.set(0, 0, 0));
      skull.q.copy(headQ);
      skull.w.set(0, 0, 0);
    }
    was.copy(_root);
    /* follow: each spring down the body chases the one before */
    const n = Math.ceil(dt * 120 - 0.01),
      h = dt / (n || 1);
    for (let i = 0; i < n; i++) {
      pull(chest, chestQ, 13, 0.8, h);
      pull(skull, headQ, 12, 0.75, h);
      knots.forEach((s, j) => pull(s, j ? knots[j - 1].q : chest.q, FOLLOW.k, FOLLOW.ease, h, FOLLOW.most));
    }

    /* the body, bone by bone, back from the chest: where the springs have it, plus the wave, plus how it hangs at rest */
    const trunk = bones[BREAST].quaternion.copy(_back).multiply(chest.q);
    bones[BREAST].position
      .set(Math.sin(swim + 1.2) * 0.12, HEIGHT + Math.cos(swim * 0.5) * 0.1, CHEST + PIVOT)
      .add(a.set(0, 0, -PIVOT).applyQuaternion(trunk));
    now[0].copy(trunk);
    for (let i = 1; i <= BODY; i++) {
      const f = i / BODY,
        s = f * KNOTS - 1,
        j = Math.floor(s),
        env = wide * (smooth(0, 0.3, f) * 0.62 + f * 0.5),
        at = swim - f * SWIM.waves * TAU,
        q = now[i].copy(j < 0 ? chest.q : knots[j].q);
      if (j + 1 < KNOTS) q.slerp(knots[j + 1].q, s - j);
      q.premultiply(_back).multiply(
        turned(
          Math.cos(at - 0.5) * env * SWIM.tall + Math.sin(at * 0.53 + 2) * env * 0.22 + still * (0.62 * Math.sin(Math.PI * clamp(f * 1.7, 0, 1)) - 1.15 * smooth(0.5, 1, f)),
          Math.sin(at) * env + Math.sin(at * 0.47 + t * 0.2) * env * 0.3,
          Math.cos(at) * env * 0.45,
        ),
      );
      bones[NECK + i].quaternion.copy(q);
      a.copy(Z).applyQuaternion(now[i - 1]);
      c.copy(Z).applyQuaternion(q).add(a);
      bones[NECK + i].position.copy(bones[NECK + i - 1].position).addScaledVector(c, BODY_GAP / 2);
    }
    /* the neck: a curve from the chest up and over to wherever the head is turned */
    const arch = (0.62 + still * 0.12) * (1 - m.boost * 0.6);
    headQ.copy(_back).multiply(skull.q);
    c.copy(Z).applyQuaternion(trunk);
    for (let i = 1; i <= NECK; i++) {
      const f = i / NECK,
        q = bones[NECK - i].quaternion.copy(bones[BREAST].quaternion).slerp(headQ, smooth(0, 1, f));
      q.multiply(turned(Math.sin(Math.PI * f) * arch, Math.sin(swim + 1.4 + f * 2) * 0.07 * Math.sin(Math.PI * f), 0));
      a.copy(Z).applyQuaternion(q);
      bones[NECK - i].position.copy(bones[NECK - i + 1].position).addScaledVector(c.add(a), -NECK_GAP / 2);
      c.copy(a);
    }
    const crown = bones[HEAD];
    bones[jaw].quaternion.copy(crown.quaternion).multiply(turned(-0.1 - Math.max(0, Math.sin(t * 0.9)) * 0.06 - m.boost * 0.42, 0, 0));
    bones[jaw].position.copy(a.set(0, -0.12, -0.3).applyQuaternion(crown.quaternion)).add(crown.position);

    /* everything that trails: the same springs, hung on the bones */
    const stream = 0.04 + m.pace * 0.14 + m.boost * 0.1;
    for (const g of chains) {
      const on = bones[g.on];
      _p.copy(g.at).applyQuaternion(on.quaternion).add(on.position);
      g.links.forEach((s, j) => {
        const beat = swim * g.beat - j * 0.85 + g.seed,
          sway = g.wave * (0.5 + j * 0.28);
        _want.copy(j ? g.links[j - 1].q : on.quaternion);
        if (!j) _want.premultiply(_root).multiply(g.way);
        else _want.slerp(chest.q, stream); // the faster it flies, the straighter they stream out behind
        _want.multiply(_e.setFromEuler(_eu.set(Math.sin(beat) * sway, Math.cos(beat * 0.83 + 1) * sway, 0, 'YXZ')));
        headQ.copy(_want);
        if (cut) {
          s.q.copy(headQ);
          s.w.set(0, 0, 0);
        }
        for (let i = 0; i < n; i++) pull(s, headQ, g.k, g.ease, h, 1.1);
        const b = bones[g.bones[j]];
        b.position.copy(_p);
        b.quaternion.copy(_back).multiply(s.q);
        _p.addScaledVector(a.copy(Z).applyQuaternion(b.quaternion), g.gaps[j]);
      });
      const end = bones[g.bones[g.links.length]];
      end.position.copy(_p);
      end.quaternion.copy(bones[g.bones[g.links.length - 1]].quaternion);
    }

    /* the pearl and the moon keep their own slow tilt, whatever the chest does */
    for (const [n, tx, ty, spin] of [
      [pearl, 0.28 + Math.sin(t * 0.6) * 0.06 + m.rise * 0.2, 0.3 - m.side * 0.35, wound * 0.6],
      [moon, -0.42 + Math.sin(t * 0.5) * 0.08, -0.32 - m.side * 0.25, -wound * 1.15],
    ] as const) {
      bones[n].position.copy(bones[BREAST].position);
      bones[n].quaternion.copy(turned(tx, ty, 0)).multiply(_e.setFromAxisAngle(Z, spin));
    }
  };
  y.group.scale.setScalar(0.88); // on a phone held upright, a longer one reaches both edges when it swings across
  return y.done([0.05, 0.3, -4.4], flex, mouth);
}
