/* SKYHENGE GUARDIANS / moth.ts
   Leafwing, the Halo's relic skin: a moth built like a flying machine, as old as the islands. Only a skin: nothing here changes how the
   ship flies, shoots or gets hit.
   Its wings are beaten leaf on fans of dark ribs (leafwork.ts), set in gold collars at the shoulder, worn full of holes, with embers still
   alight in them. It beats slowly and heavily and then sails, and a boost folds the fans back rib over rib. The body is bark and bronze in
   jointed rings with light between them, and two tails stream behind it that end in sickles of the same leaf. */
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, seeded, smooth } from './config';
import { bend, frame, leaf, onRib, spar, spot, swayOf } from './leafwork';
import { GeoBatch, M } from './world';
import { Yard, along, blade, rod, sides } from './yard';
import type { Plan, Sway } from './leafwork';
import type { Hull, HullMaterials } from './types';

const WORN = 0.8,
  WHITE = 0xffffff,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const IRON = 0x3a2a1a,
  GILT = 0xd9a441,
  BARK = [0xa85c24, 0xc47a2c, 0x6b3a18, 0xd99a3e, 0x8a9638];

export const FORE: Plan = {
  ribs: [
    [[2.0, -2.5], [6.7, -2.6], [7.2, 2.7]],
    [[2.2, -1.85], [5.5, -1.5], [6.1, 2.4]],
    [[2.1, -1.3], [4.6, -0.8], [5.3, 1.4]],
    [[1.8, -0.7], [3.8, 0.0], [4.5, 1.9]],
    [[1.5, -0.2], [3.0, 0.7], [3.7, 2.1]],
    [[1.1, 0.2], [2.3, 1.2], [2.8, 2.5]],
    [[0.7, 0.5], [1.5, 1.4], [1.8, 2.4]],
  ], // prettier-ignore
  worn: true,
  embers: [[0.1, 0.56, 1.5, 0.52, -0.05], [0.06, 0.93, 0.5, 0.3, 1.3]], // prettier-ignore
  seed: 11,
  torn: 0.1,
};
export const HIND: Plan = {
  ribs: [
    [[1.6, 0.2], [3.6, 0.9], [4.1, 2.8]],
    [[1.3, 0.6], [2.7, 1.7], [3.3, 3.4]],
    [[0.9, 0.9], [1.9, 2.2], [2.3, 3.9]],
    [[0.5, 1.0], [1.1, 2.4], [1.4, 4.2]],
    [[0.2, 0.9], [0.4, 2.0], [0.5, 3.3]],
  ], // prettier-ignore
  worn: true,
  embers: [[0.9, 0.7, 1.0, 0.36, 1.4]], // prettier-ignore
  seed: 23,
  torn: 0.1,
};
export const TAIL: Plan = {
  ribs: [
    [[-1.0, 2.0], [4.4, 2.4], [0.5, 5.6]],
    [[-1.0, 1.95], [3.3, 2.4], [1.2, 4.6]],
    [[-1.0, 1.9], [2.2, 2.3], [0.9, 3.5]],
  ], // prettier-ignore
  worn: true,
  embers: [[0.06, 0.72, 0.8, 0.24, 1.25]], // prettier-ignore
  seed: 31,
  torn: 0.06,
};
/** Which rib of the hind wing its tail hangs on, and how far out. */
const ROOT = [0.94, 0.9] as const;

/** What moves a moth, for the wings it grows later (mothcourt.ts). */
export interface Limbs {
  readonly fore: Sway;
  readonly hind: Sway;
  readonly tails: readonly Sway[];
  lit: number;
  /** The plan the tails hang on. */
  hung: Plan;
}
const LIMBS = new WeakMap<THREE.Object3D, Limbs>();
export const limbsOf = (h: Hull) => LIMBS.get(h.group);

/** One wing: its leaf, its ribs with a knuckle on each, and a stud where each meets the hem. */
export function wing(p: Plan, u: Sway, side: number, gold = false, heavy = 1) {
  const g = new THREE.Group(),
    b = new GeoBatch(seeded(p.seed)),
    n = p.ribs.length - 1;
  g.add(leaf(p, u, side));
  for (let i = 0; i <= n; i++) {
    const f = i / n,
      lead = i === 0;
    spar(b, p, f, (lead ? 0.125 : 0.075) * heavy, lead ? 0.05 : 0.024, gold ? 0x8a5d22 : IRON, gold ? 0xffd677 : lead ? 0xc08a3a : 0x86632f);
    for (const s of lead ? [0.2, 0.42, 0.64, 0.84] : [0.34, 0.66]) {
      const r = (lead ? 0.17 : 0.105) * heavy * (1.12 - s * 0.45);
      b.add(new THREE.CylinderGeometry(r, r, r * 1.5, 7).rotateX(Math.PI / 2), onRib(p, s, f), GILT, { jitter: 0.12 });
      b.add(new THREE.CylinderGeometry(r * 1.22, r * 1.22, r * 0.4, 7).rotateX(Math.PI / 2), onRib(p, s, f), IRON);
    }
    if (!lead) blade(b, 0.26 * heavy, 0.12, 0.05, GILT, onRib(p, 0.97, f), 0.02, 0.3);
  }
  g.add(frame(b, u, side));
  return g;
}

export function leafwing(mats: HullMaterials): Hull {
  const y = new Yard(mats, 'worn'),
    // the wings are drawn larger than they are worn, and the whole fan of them is scaled to the hull
    fan = y.hinge(),
    fore = swayOf(V(0.5, 0.42, -0.95).divideScalar(WORN), 0.46, 0.06),
    hind = swayOf(V(0.42, 0.22, 0.2).divideScalar(WORN), 0.42, 0.05),
    tails = sides.map(() => swayOf(V(), 0.3, 0)),
    limbs: Limbs = { fore, hind, tails, lit: 0, hung: HIND };
  for (const t of tails) t.uFlow.value.set(1, 0, 0);

  /* ---- the body: a sheaf of bark, ring by ring ---- */
  const RINGS = [[-1.25, 0.56, 1.2], [-0.25, 0.6, 1.0], [0.6, 0.47, 0.72], [1.2, 0.38, 0.64], [1.74, 0.29, 0.58], [2.22, 0.2, 0.6]] as const, // prettier-ignore
    body = RINGS.map(([z, R, long], i) => {
      const g = y.hinge(0, 0, z);
      y.piece(g, b => {
        // each ring is a bell that the next one goes into, with a line of light in the joint
        b.glow.add(new THREE.TorusGeometry(R * 0.8, 0.035, 5, 22), M(0, 0, long * 0.57), WHITE);
        b.paint.add(new THREE.SphereGeometry(R * 0.8, 16, 8), M(0, 0, long * 0.34), BARK[2]);
        b.paint.add(new THREE.CylinderGeometry(R * 0.98, R * 0.74, long * 1.12, 20, 3, true).rotateX(Math.PI / 2), M(0, 0, -long * 0.06), BARK[2]);
        // and long slats of bark laid along it side by side, the one down its back the longest
        for (let j = 0, many = 14 - i; j < many; j++) {
          const a = (j / many) * TAU + Math.PI / 2,
            d = V(Math.cos(a), Math.sin(a), 0);
          blade(b.paint, long * (j ? 1.16 + 0.1 * (j % 2) : 1.5), ((TAU * R) / many) * (j ? 1.05 : 1.5), 0.075, j ? BARK[j % 2] : BARK[4], along(d.clone().multiplyScalar(R * 0.73).setZ(-long * 0.56), V(d.x * R * 0.3, d.y * R * 0.3, long)).multiply(new THREE.Matrix4().makeRotationZ(a - Math.PI / 2)), 0, 0.55); // prettier-ignore
        }
        b.gold.add(new THREE.TorusGeometry(R * 0.97, 0.055, 6, 22), M(0, 0, long * 0.48), WHITE);
      }, i < 3 ? ['paint'] : []);
      return g;
    });
  for (const k of sides) {
    // the shoulders: a toothed collar that every rib of a fan comes out of, and the pin it turns on
    y.piece(y.group, b => {
      for (const [u, R] of [[fore, 0.36], [hind, 0.27]] as const) { // prettier-ignore
        const { x, y: up, z } = u.uHub.value.clone().multiplyScalar(WORN);
        b.gold.add(new THREE.TorusGeometry(R, 0.085, 7, 22).rotateX(Math.PI / 2), M(k * x, up, z, 0.25, 0, k * 0.3), WHITE);
        b.paint.add(new THREE.CylinderGeometry(R * 0.86, R * 0.95, 0.2, 14), M(k * x, up - 0.02, z, 0.25, 0, k * 0.3), 0x3a2a1a);
        for (let j = 0; j < 12; j++) {
          const a = (j / 12) * TAU;
          b.gold.add(new THREE.BoxGeometry(0.1, 0.13, 0.1), M(k * x, up, z, 0.25, 0, k * 0.3).multiply(M(Math.cos(a) * R * 1.22, 0, Math.sin(a) * R * 1.22, 0, -a)), WHITE);
        }
        b.gem.add(new THREE.IcosahedronGeometry(R * 0.46, 1), M(k * x, up + 0.1, z, 0.25, 0, k * 0.3, 1, 0.6, 1), WHITE);
      }
    }, []);
    y.vent(k, 0.09, 0, 2.45, 0.42);
  }
  const head = y.hinge(0, 0.1, -2.0);
  y.piece(head, b => {
    b.paint.add(new THREE.IcosahedronGeometry(0.36, 1), M(0, 0, -0.1, 0, 0, 0, 1, 0.9, 1.1), 0x4a3524);
    for (let j = 0; j < 9; j++) {
      const a = ((j - 4) / 9) * 2.6 + Math.PI / 2;
      blade(b.paint, 0.85, 0.2, 0.07, BARK[j % 5], along(V(Math.cos(a) * 0.26, Math.sin(a) * 0.24, -0.3), V(Math.cos(a) * 0.3, Math.sin(a) * 0.3, 1)).multiply(new THREE.Matrix4().makeRotationZ(a - Math.PI / 2)), 0.05);
    }
    for (const k of sides) {
      b.gem.add(new THREE.IcosahedronGeometry(0.19, 2), M(k * 0.27, 0.03, -0.28), WHITE);
      b.gold.add(new THREE.TorusGeometry(0.19, 0.04, 6, 18), M(k * 0.25, 0.03, -0.22, 0, k * 0.9), WHITE);
      blade(b.gold, 0.4, 0.12, 0.07, WHITE, along(V(k * 0.1, -0.14, -0.4), V(k * -0.1, -0.4, -1)), 0);
    }
  }, ['paint']);
  const horns = sides.map(k => {
    const g = y.hinge(k * 0.15, 0.24, -0.3, head);
    y.piece(g, b => {
      let p = V();
      for (let i = 1; i <= 5; i++) {
        const t = i / 5,
          c = V(k * (0.62 * t + 0.14 * t * t), 0.5 * t - 0.12 * t * t, -0.95 * t + 0.35 * t * t);
        rod(b.gold, p, c, 0.055 - t * 0.02, 0.05 - t * 0.02, 6);
        b.gold.add(new THREE.IcosahedronGeometry(0.06, 0), M(c.x, c.y, c.z), WHITE);
        p = c;
      }
      b.gem.add(new THREE.OctahedronGeometry(0.11, 0), M(p.x, p.y, p.z, 0, 0, 0, 1, 1, 1.5), WHITE);
    }, []);
    return g;
  });

  const put = (p: Plan, us: readonly Sway[], gold = false, heavy = 1) => sides.map((k, i) => fan.add(wing(p, us[i], k, gold, heavy)).children.at(-1)!),
    fores = put(FORE, [fore, fore]),
    hinds = put(HIND, [hind, hind]),
    ends = put(TAIL, tails, false, 0.7),
    at = V();
  fan.scale.setScalar(WORN);
  let glide = 0,
    lean = 0,
    fold = 0,
    trail = 0,
    cup = 0;
  const hull = y.done([0, 0.1, -2.9], m => {
    const { dt } = m,
      heave = clamp(1 - m.sail, 0, 1), // a tack is one hard stroke, and so is catching shots
      row = Math.max(heave, smooth(-0.25, 0.45, Math.sin(m.t * 0.62) + 0.4 * Math.sin(m.t * 1.37 + 1)) * (1 - m.boost));
    glide = damp(glide, row, heave ? 8 : 2.2, dt);
    cup = damp(cup, clamp(-m.sail, 0, 1), 10, dt);
    lean = damp(lean, m.turn * 0.4 - m.side * 0.8, 5, dt);
    trail = damp(trail, lean, 2.2, dt);
    fold = damp(fold, m.boost, 5, dt);
    // `uBeat` counts the stroke up, so that a change of pace never throws the wings to another place in it
    fore.uBeat.value += dt * lerp(1.5, 4.6, glide);
    hind.uBeat.value = fore.uBeat.value - 0.55;
    for (const u of [fore, hind]) {
      u.uAmp.value = lerp(0.16, 0.92, glide) * (1 - fold * 0.7);
      u.uFold.value = fold * 0.78 - cup * 0.25;
      u.uLean.value = lean;
      u.uLit.value = limbs.lit;
    }
    fore.uRest.value = 0.5 - fold * 0.22 + cup * 0.3;
    hind.uRest.value = 0.3 - fold * 0.12 + cup * 0.2;
    tails.forEach((u, i) => {
      const [x, z] = spot(limbs.hung, ROOT[0], ROOT[1]);
      bend(hind, 1, x, 0, z, at);
      // what leans one wing down lifts the other, so each side has its own
      bend(hind, sides[i], x, 0, z, u.uHub.value);
      u.uHub.value.x = Math.abs(u.uHub.value.x);
      u.uBeat.value = hind.uBeat.value - 1.1;
      u.uTilt.value = lerp(0.34, 0.12, fold) + m.rise * 0.05;
      u.uFlow.value.set(1, lerp(0.05, 0.1, glide) * (1 - fold * 0.4), trail * 0.035);
      u.uLit.value = limbs.lit;
    });
    // whatever it wears says so again in every picture (mothcourt.ts)
    limbs.lit = 0;
    limbs.hung = HIND;
    const w = fore.uBeat.value - 0.4,
      amp = fore.uAmp.value;
    body.forEach((g, i) => {
      g.position.y = -0.11 * Math.sin(w) * amp * (1 - i * 0.28) - Math.max(0, i - 1) ** 1.5 * 0.05;
      g.position.x = lean * 0.09 * Math.max(0, i - 1);
      g.rotation.set(0.05 * Math.max(0, i - 1) + 0.03 * Math.sin(w - i * 0.5) * amp, lean * -0.07 * i, 0);
    });
    head.rotation.set(m.rise * 0.3, lean * 0.3, 0);
    head.position.y = 0.1 - 0.09 * Math.sin(w) * amp;
    horns.forEach((g, i) => g.rotation.set(0.07 * Math.sin(m.t * 1.7 + i) + fold * 0.6 + m.pace * 0.1, 0, 0.05 * Math.sin(m.t * 1.3 + i * 2)));
  });
  LIMBS.set(y.group, limbs);
  const all = [...fores, ...hinds, ...ends].flatMap(g => g.children as THREE.Mesh[]);
  return { ...hull, holo: [...hull.holo, ...all.map(o => [o.geometry, o.matrixWorld.clone()] as const)], joints: { tail: y.group, core: body[0], head, wings: fores, fores: hinds, arms: ends, hands: [body[1]] } };
}
