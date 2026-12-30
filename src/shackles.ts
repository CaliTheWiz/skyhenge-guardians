/* SKYHENGE GUARDIANS / shackles.ts
   What holds the Sky Dragon, and all of it is the Void Titan's work: four spiked collars bolted round its body, a tight one round
   its neck with a great crystal standing up behind its head, and long chains from each to the next. It goes where the dragon's body
   goes (dragon.ts). Each collar that breaks bursts in half, and its chains let go at both ends and fall. */
import * as THREE from 'three';
import { CFG, TAU, damp, lerp, rand, seeded } from './config';
import { GL_NOISE, SURFACE, TIME } from './textures';
import { carveGeometry } from './bake';
import { REGAL, patinaMaterial } from './patina';
import { GL_VOID, gemMaterial } from './titan';
import { build } from './dragonskin';
import { GeoBatch, M, PropBatch, box } from './world';
import { BOW } from './smooth';
import type { Prop, VFXPool } from './world';

/** Where along the dragon each collar sits, measured on its rest pose, front to back; and the one at its neck. */
export const HELD = [9.5, -14.6, -29.5, -46] as const,
  NAPE = 25.9;
const GOLD = 0xffffff, // the patina shader paints gold itself: these parts only carry the mark
  gilt = { jitter: 0.1, gold: 1 },
  sides = [-1, 1] as const;
const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  _x = new THREE.Vector3(),
  _y = new THREE.Vector3(),
  _z = new THREE.Vector3(),
  _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion();
type P3 = readonly [number, number, number];
/** A round, tapering limb through a line of points: horns, brows, beards and wing bones. */
export const limb = (pts: readonly P3[], radii: readonly number[], n = 6) => {
  const V = pts.map(p => new THREE.Vector3(...p)),
    out: number[] = [],
    rings: THREE.Vector3[][] = [],
    up = new THREE.Vector3(0, 0, 1);
  V.forEach((v, i) => {
    const t = new THREE.Vector3().subVectors(V[Math.min(i + 1, V.length - 1)], V[Math.max(i - 1, 0)]).normalize(),
      s = new THREE.Vector3().crossVectors(t, up);
    if (s.lengthSq() < 1e-3) s.set(1, 0, 0);
    s.normalize();
    const u = new THREE.Vector3().crossVectors(s, t);
    rings.push(
      Array.from({ length: n }, (_, j) => {
        const a = (j / n) * TAU;
        return new THREE.Vector3().copy(v).addScaledVector(s, Math.cos(a) * radii[i]).addScaledVector(u, Math.sin(a) * radii[i]);
      }),
    );
  });
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => out.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      tri(rings[i][j], rings[i + 1][k], rings[i][k]);
      tri(rings[i][j], rings[i + 1][j], rings[i + 1][k]);
    }
  for (let j = 0; j < n; j++) {
    const k = (j + 1) % n,
      z = rings.length - 1;
    tri(V[0], rings[0][j], rings[0][k]);
    tri(V[z], rings[z][k], rings[z][j]);
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
};
/** On the skin of a body that runs along z: at an angle round it (0 is the right side, a quarter turn is the back), `r` out,
    with whatever lies there tipped up at its far end. */
const round = (a: number, r: number, z: number, tilt = 0) =>
  new THREE.Matrix4()
    .makeRotationZ(a - Math.PI / 2)
    .multiply(new THREE.Matrix4().makeTranslation(0, r, z))
    .multiply(new THREE.Matrix4().makeRotationX(tilt));
export const PLATE = 0x4a3a72;
const VIOLET = 0x2c2148,
  hard = { rough: 0.06, jitter: 0.2 };
/** Part of a heavy band round z, from one angle to another, with a raised gold lip along each side. `at` says how far out the
    band's inner face is at an angle; the profile is measured from there. */
const BAND: readonly (readonly [out: number, z: number])[] = [
  [0, -1.9],
  [1.2, -2.1],
  [1.55, -1.65],
  [0.85, -1.2],
  [1.05, 0],
  [0.85, 1.2],
  [1.55, 1.65],
  [1.2, 2.1],
  [0, 1.9],
];
export function band(b: GeoBatch, a0: number, a1: number, n: number, at: (a: number) => THREE.Vector2, size: number, mat: THREE.Matrix4 | null = null) {
  const ring = (a: number) => {
      const o = at(a),
        L = o.length();
      return BAND.map(([r, z]) => {
        const k = (L + r * size) / L,
          v = new THREE.Vector3(o.x * k, o.y * k, z * size);
        return mat ? v.applyMatrix4(mat) : v;
      });
    },
    c = new THREE.Color();
  let p = ring(a0);
  const close = (q: THREE.Vector3[], flip: boolean) => {
    for (let k = 1; k < q.length - 1; k++) b.tri(q[0], flip ? q[k + 1] : q[k], flip ? q[k] : q[k + 1], c.set(PLATE));
  };
  close(p, true);
  for (let i = 1; i <= n; i++) {
    const q = ring(lerp(a0, a1, i / n));
    for (let k = 0; k < BAND.length; k++) {
      const j = (k + 1) % BAND.length,
        gold = k === 1 || k === 2 || k === 5 || k === 6 ? 1 : 0;
      c.set(k === 3 || k === 4 ? PLATE : VIOLET).multiplyScalar(0.88 + b.rng() * 0.24);
      b.tri(p[k], q[j], p[j], c, gold);
      b.tri(p[k], q[k], q[j], c, gold);
    }
    p = q;
  }
  close(p, false);
}
/** Half of a collar, from one bolted joint round to the other: thick band, spikes raked back, sockets for the crystals. The
    other half is the same thing turned round. */
const SOCKETS = [0.62, 1.57, 2.52];
function collar(rng: () => number) {
  const b = new GeoBatch(rng, SURFACE.obsidian.scale);
  b.patina = true;
  b.round = BOW;
  band(b, 0.07, Math.PI - 0.07, 9, a => new THREE.Vector2(Math.cos(a) * 3.55, Math.sin(a) * 3.55), 1);
  for (const a of [0.15, 1.1, 2.04, 2.99]) {
    const at = round(a, 4.3, 0);
    b.add(limb([[0, 0, 0.2], [0, 1.7, -0.5], [0, 3.2, -2], [0, 4.1, -3.9]], [0.95, 0.72, 0.4, 0.03], 5), at, PLATE, hard);
    b.add(limb([[0, 0.95, -0.12], [0, 1.45, -0.36]], [0.98, 0.9], 5), at, GOLD, gilt);
    b.add(limb([[0, 2.9, -1.7], [0, 4.15, -3.95]], [0.56, 0.03], 5), at, GOLD, gilt);
  }
  for (const a of SOCKETS) {
    b.add(new THREE.CylinderGeometry(1.25, 1.5, 0.7, 6), round(a, 4.85, 0), GOLD, gilt);
    for (let k = 0; k < 3; k++) b.add(new THREE.ConeGeometry(0.34, 1.7, 4), round(a, 5.5, 0).multiply(M(Math.cos(k * 2.09) * 1.12, 0, Math.sin(k * 2.09) * 1.12, Math.sin(k * 2.09) * -0.25, 0, Math.cos(k * 2.09) * 0.25)), GOLD, gilt);
  }
  // the joints: a lug at each end with a bolt through it, and an eye for the chain at one
  for (const e of [0, Math.PI]) {
    const s = e ? -1 : 1;
    b.add(box(1.9, 0.9, 3.4), M(s * 5, 0.52, 0), VIOLET, hard);
    for (const z of [-1, 1]) b.add(new THREE.CylinderGeometry(0.42, 0.42, 1.5, 6), M(s * 5.2, 0.75, z), GOLD, gilt);
  }
  b.add(new THREE.TorusGeometry(0.95, 0.32, 5, 9), M(6.7, 0, 0, 0, 0, 0), GOLD, gilt);
  return b;
}
/** Half of the neck collar, clamped tight behind the jaw: a broad band with a stud at the throat, a side eye for its
    chain, and half of the claw that holds the great crystal at the nape. `s` is the side. */
function choker(rng: () => number, s: number) {
  const b = new GeoBatch(rng, SURFACE.obsidian.scale * 1.4),
    q = Math.PI / 2,
    at = (a: number) => new THREE.Vector2(Math.cos(a) * 3.3, Math.sin(a) * 3.3);
  b.patina = true;
  b.round = BOW;
  band(b, s > 0 ? -q + 0.02 : q + 0.02, s > 0 ? q - 0.02 : 3 * q - 0.02, 11, at, 1.12);
  // short studs all round, so that it can't be mistaken for an ornament
  for (const k of [0.55, 1.05, 1.98, 2.5, 2.98]) {
    const a = q - s * k;
    b.add(new THREE.CylinderGeometry(0.62, 0.78, 0.4, 6), round(a, 4.42, 0), GOLD, gilt);
    b.add(new THREE.ConeGeometry(0.56, 2.1, 5), round(a, 5.55, 0), PLATE, hard);
  }
  // the bolted joint down the throat
  b.add(box(0.95, 1.5, 3.9), round(-q + s * 0.13, 4.5, 0), VIOLET, hard);
  for (const z of [-1.1, 1.1]) b.add(new THREE.CylinderGeometry(0.4, 0.4, 0.7, 6), round(-q + s * 0.13, 5.4, z), GOLD, gilt);
  // the eye its chain hangs from
  b.add(new THREE.CylinderGeometry(0.95, 1.1, 0.8, 7), round(s > 0 ? 0 : Math.PI, 4.5, 0), GOLD, gilt);
  b.add(new THREE.TorusGeometry(0.85, 0.28, 5, 9), M(s * 5.6, 0, 0), GOLD, gilt);
  // the claw at the nape: a heavy block, and prongs that close round the foot of the crystal
  b.add(box(2.6, 1.5, 4.6), M(s * 1.32, 4.2, 0), VIOLET, hard);
  b.add(box(2.7, 0.4, 4.9), M(s * 1.37, 4.95, 0), GOLD, gilt);
  for (const [x, z, t] of [
    [2.5, 1.7, 3.4],
    [2.7, -1.6, 4.2],
    [0.8, -2.4, 5.2],
  ])
    b.add(limb([[s * x, 4.6, z], [s * x * 1.18, 4.6 + t * 0.55, z * 1.2], [s * x * 0.8, 4.6 + t, z * 0.8]], [0.6, 0.45, 0.03], 5), null, GOLD, gilt);
  return b;
}
/** The crystal that stands up behind its head: where each shard leans from the claw, and its width and height. */
const SPIRE: readonly (readonly [x: number, lean: number, wide: number, tall: number])[] = [
  [0, 0, 2.7, 5.9],
  [1.5, -0.3, 1.9, 4],
  [-1.5, 0.3, 1.9, 4],
  [2.3, -0.68, 1.4, 2.6],
  [-2.3, 0.68, 1.4, 2.6],
];
/** A six-sided crystal with splinters at its foot, standing on y. */
function crystal(rng: () => number) {
  const b = new GeoBatch(rng),
    shaft = (m: THREE.Matrix4, w: number, h: number) => {
      const c = new THREE.Color(0xffffff),
        at = (i: number, r: number, y: number) => new THREE.Vector3(Math.cos((i / 6) * TAU) * r, y, Math.sin((i / 6) * TAU) * r).applyMatrix4(m),
        top = at(0, w * 0.15, h);
      for (let i = 0; i < 6; i++) {
        const y0 = h * (0.56 + ((i * 5) % 6) * 0.03),
          y1 = h * (0.56 + (((i + 1) * 5) % 6) * 0.03);
        b.tri(at(i, w * 0.8, -0.2), at(i, w, y0), at(i + 1, w, y1), c);
        b.tri(at(i, w * 0.8, -0.2), at(i + 1, w, y1), at(i + 1, w * 0.8, -0.2), c);
        b.tri(at(i, w, y0), top, at(i + 1, w, y1), c);
      }
    };
  shaft(M(), 0.62, 2.1);
  for (let k = 0; k < 3; k++) shaft(M(Math.cos(k * 2.1 + 0.4) * 0.42, 0, Math.sin(k * 2.1 + 0.4) * 0.42, Math.sin(k * 2.1 + 0.4) * 0.5, 0, Math.cos(k * 2.1 + 0.4) * -0.5), 0.3, 1.25);
  return b;
}

/** The shackles are cut out of the Void Titan's void: looking at one is looking through it at a dark sky. The stars are placed by the
    direction you look in, not on the surface, so they stay put while the metal swings across them. The violet at the
    edges keeps a chain readable against dark rock. */
export const hollow = (sh: THREE.WebGLProgramParametersWithUniforms) => {
  sh.uniforms.uVoidTime = TIME;
  sh.fragmentShader = sh.fragmentShader
    .replace('void main() {', `uniform float uVoidTime;\n${GL_NOISE}\n${GL_VOID}\nvoid main() {`)
    .replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      {
        vec3 vo = normalize(vViewPosition);
        float dark = 1. - patGold, rim = pow(1. - abs(dot(vo, normal)), 2.6);
        diffuseColor.rgb *= mix(1., .22, dark);
        totalEmissiveRadiance += dark * (voidSky(inverseTransformDirection(-vo, viewMatrix), vec2(0.), uVoidTime) + vec3(.36, .22, 1.25) * rim * .8);
      }`,
    );
};

/** Loose stone: half a collar. */
interface Bit {
  p: Prop;
  v: THREE.Vector3;
  axis: THREE.Vector3;
  spin: number;
  t: number;
}
interface Collar {
  /** Carries it on its vertebra. */
  hub: THREE.Object3D;
  halves: { p: Prop; at: THREE.Matrix4 }[];
  gems: { p: Prop; at: THREE.Matrix4; size: number }[];
  held: boolean;
  hit: number;
}
/** What the end of a chain is fixed to: one of the collars, or the one at its neck (4), at a point of its own. */
interface Hook {
  on: number;
  at: THREE.Vector3;
}
/** A hanging chain: a row of points kept a link apart, falling, dragging and swinging on their own. */
interface Rope {
  a: Hook;
  b: Hook;
  /** Where along the body it hangs, so it only has to keep off the vertebrae near it. */
  lo: number;
  hi: number;
  pts: THREE.Vector3[];
  was: THREE.Vector3[];
  links: Prop[];
  /** Seconds since one of its holds broke, or below zero while it has both. */
  gone: number;
}
/** From one link to the next, and how big a link is drawn. */
const LINK = 2.45,
  LINK_SIZE = 1.38;
/** The body the shackles are on: where a place along its rest pose is now and how it is turned there. */
export interface Wearer {
  frame(z: number, at: THREE.Vector3, turn: THREE.Quaternion): void;
}
/** How the two halves of each collar are turned round the body. */
const TURNS = [0, 0.5, -0.4, 0.3];

export class Shackles {
  /** The middle of the crystal behind its head: what to shoot at the end. */
  readonly nape = new THREE.Vector3();
  /** The tip of it, the highest point of the whole Dragon. */
  readonly crown = new THREE.Vector3();
  private readonly collars: Collar[];
  private readonly choker: { hub: THREE.Object3D; spire: THREE.Object3D; halves: Prop[]; gems: Prop[]; held: boolean };
  private readonly ropes: Rope[] = [];
  private bits: Bit[] = [];
  private laid = false;
  /** Points down the middle of the body, and how thick it is there, for the chains to lie on. */
  private readonly flesh: { z: number; r: number; p: THREE.Vector3 }[] = [];

  constructor(
    scene: THREE.Scene,
    private readonly fx: VFXPool,
    private readonly wearer: Wearer,
  ) {
    const rng = seeded(4141),
      iron = patinaMaterial('obsidian', { metalness: 0.5, envMapIntensity: 1.7 }, REGAL, hollow, 'void'),
      lit = { shadow: true, data: { aRune: 3 }, still: true },
      link = new GeoBatch(rng, SURFACE.obsidian.scale);
    link.patina = true;
    link.add(new THREE.TorusGeometry(1, 0.32, 5, 9).scale(0.74, 1.2, 1).rotateX(Math.PI / 2), null, PLATE, hard);
    const cuffs = new PropBatch(scene, carveGeometry(collar(rng).build(), 0.24), iron, 8, lit),
      chokers = sides.map(s => new PropBatch(scene, carveGeometry(choker(rng, s).build(), 0.16), iron, 1, lit)),
      chain = new PropBatch(scene, carveGeometry(link.build(), 0.14), iron, 110, lit),
      gems = new PropBatch(scene, crystal(rng).build(), gemMaterial(), 32, { tint: true });
    this.collars = HELD.map((_, h) => {
      const hub = new THREE.Object3D(),
        c: Collar = { hub, halves: [], gems: [], held: true, hit: 0 };
      for (const e of [0, Math.PI]) {
        c.halves.push({ p: cuffs.add(hub), at: new THREE.Matrix4().makeRotationZ(TURNS[h] + e) });
        // six crystals round it, so one always faces you: a great one in the middle of each half
        for (const a of SOCKETS) c.gems.push({ p: gems.add(hub), at: round(a + TURNS[h] + e, 5.1, 0), size: a === SOCKETS[1] ? 1.75 : 1.25 });
      }
      return c;
    });
    // the collar round its neck, with the crystal standing up out of it behind the head
    const hub = new THREE.Object3D(),
      spire = new THREE.Object3D();
    this.choker = {
      hub,
      spire,
      halves: chokers.map(c => c.add(hub)),
      gems: SPIRE.map(([x, lean, wide, tall]) => {
        const p = gems.add(spire);
        M(x, 0, 0, 0, 0, lean, wide, tall, wide).decompose(p.position, p.quaternion, p.scale);
        return p;
      }),
      held: true,
    };
    for (let z = NAPE; z > HELD[3] - 3; z -= 2.6) {
      const [w, h] = build(z);
      this.flesh.push({ z, r: (w + h) / 2 + 0.9, p: new THREE.Vector3() });
    }
    // chains hang from the neck to each collar in turn, both sides, with slack in them
    const rope = (a: Hook, b: Hook, z0: number, z1: number) => {
        const n = Math.round(((z0 - z1) * 1.42) / LINK),
          v = () => Array.from({ length: n + 1 }, () => new THREE.Vector3()),
          near = (z: number) => Math.round((NAPE - z) / 2.6);
        this.ropes.push({ a, b, lo: near(z0), hi: near(z1), pts: v(), was: v(), links: Array.from({ length: n }, () => chain.add()), gone: -1 });
      },
      eyelet = (h: number, s: number): Hook => ({
        on: h,
        at: h > 3 ? new THREE.Vector3(s * 6.4, 0, 0) : new THREE.Vector3(Math.cos(TURNS[h]) * 7.4 * s, Math.sin(TURNS[h]) * 7.4 * s, 0),
      });
    for (const s of sides) {
      rope(eyelet(4, s), eyelet(0, s), NAPE, HELD[0]);
      for (let h = 0; h < 3; h++) rope(eyelet(h, s), eyelet(h + 1, s), HELD[h], HELD[h + 1]);
    }
    this.bind(false);
  }
  /** Puts every collar and chain back, or takes them all away without a trace. */
  bind(on: boolean) {
    for (const b of this.bits) b.p.visible = false;
    this.bits = [];
    this.collars.forEach(c => {
      c.held = c.hub.visible = on;
      c.hit = 0;
      for (const b of c.halves) {
        c.hub.add(b.p);
        b.at.decompose(b.p.position, b.p.quaternion, b.p.scale);
        b.p.visible = on;
      }
      for (const g of c.gems) g.at.decompose(g.p.position, g.p.quaternion, g.p.scale);
    });
    const n = this.choker;
    n.held = n.hub.visible = n.spire.visible = on;
    for (const p of n.halves) {
      n.hub.add(p);
      p.position.set(0, 0, 0);
      p.quaternion.identity();
      p.scale.setScalar(1);
      p.visible = true;
    }
    for (const r of this.ropes) {
      r.gone = on ? -1 : 99;
      for (const p of r.links) p.visible = on;
    }
    this.laid = false;
  }
  held(i: number) {
    return this.collars[i].held;
  }
  /** Whether the collar at its neck is still on. */
  get collared() {
    return this.choker.held;
  }
  hit(i: number) {
    this.collars[i].hit = 1;
  }
  /** Where a collar is. */
  at(i: number) {
    return this.collars[i].hub.position;
  }
  /** The chains are about to be somewhere else altogether, so they hang afresh. */
  jump() {
    this.laid = false;
  }
  private loose(p: Prop, from: THREE.Vector3, force: number) {
    if (!p.visible) return;
    p.updateWorldMatrix(true, false);
    p.matrixWorld.decompose(p.position, p.quaternion, p.scale);
    p.removeFromParent();
    this.bits.push({
      p,
      v: new THREE.Vector3().copy(p.position).sub(from).setLength(force * rand(0.6, 1.3)).add(_a.set(rand(-4, 4), rand(4, 14), rand(-4, 4))),
      axis: new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(),
      spin: rand(3, 9),
      t: 0,
    });
  }
  /** A collar is broken: its halves burst apart, and its chains let go at both ends and fall. False if it already was. */
  snap(i: number) {
    const c = this.collars[i];
    if (!c.held) return false;
    c.held = false;
    const at = c.hub.position;
    for (const b of c.halves) {
      // away from each other, not from the middle they share
      _d.set(0, -6, 0).applyMatrix4(b.at).applyQuaternion(c.hub.quaternion).add(at);
      this.loose(b.p, _d, 17);
    }
    c.hub.visible = false;
    this.blaze(at, 60, 26);
    return true;
  }
  /** The collar bursts off its neck, and it is free. */
  release() {
    const n = this.choker,
      at = n.hub.position;
    n.halves.forEach((p, i) => {
      _d.set(sides[i] * -5, -3, 2).applyQuaternion(n.hub.quaternion).add(at);
      this.loose(p, _d, 24);
    });
    n.held = n.hub.visible = n.spire.visible = false;
    this.blaze(this.nape, 90, 40);
  }
  /** Motes of its own light, thrown off all round. */
  private blaze(at: THREE.Vector3, n: number, force: number) {
    for (let k = 0; k < n; k++) {
      _a.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).setLength(force * rand(0.3, 1));
      const gold = k % 3 === 0;
      this.fx.spark(at.x, at.y, at.z, _a.x, _a.y, _a.z, rand(0.6, 1.4), rand(0.14, 0.34), gold ? 3 : 0.6, gold ? 2.1 : 2.9, gold ? 0.7 : 2.6, -2, 2.2);
    }
  }

  /** Carries it all along with the body. `hurt`, `heat` and `pull` light the crystal behind the head. */
  update(dt: number, k: { hurt: number; heat: number; pull: number }) {
    const pulse = 0.78 + 0.22 * Math.sin(TIME.value * 5),
      w = this.wearer;
    for (const f of this.flesh) w.frame(f.z, f.p, _q);
    this.collars.forEach((c, i) => {
      if (!c.held) return;
      const [wide, deep, up] = build(HELD[i]);
      c.hit = damp(c.hit, 0, 9, dt);
      w.frame(HELD[i], c.hub.position, c.hub.quaternion);
      c.hub.position.addScaledVector(_a.set(0, 1, 0).applyQuaternion(c.hub.quaternion), up);
      const e = 1 + c.hit * 0.05;
      c.hub.scale.set(((wide + 0.28) / 3.55) * e, ((deep + 0.28) / 3.55) * e, lerp(1, 0.8, i / 3) * e);
      const P = pulse + c.hit * 1.8,
        even = Math.cbrt(c.hub.scale.x * c.hub.scale.y * c.hub.scale.z);
      for (const g of c.gems) {
        g.p.tint.setRGB(2.3 * P, 0.28 * P, 0.95 * P);
        // a thinner collar still carries crystals big enough to see and hit
        g.p.scale.setScalar((g.size * (1 + c.hit * 0.15) * Math.max(even, 0.78)) / even);
      }
    });
    const n = this.choker;
    w.frame(NAPE, n.hub.position, n.hub.quaternion);
    n.hub.scale.setScalar(0.92);
    // its crystal stands up between the horns, so it shows over the brow from in front
    w.frame(29.1, _b, n.spire.quaternion);
    n.spire.position.set(0, 4.1, 0).applyQuaternion(n.hub.quaternion).add(n.hub.position);
    this.nape.set(0, 5.6, 0).applyQuaternion(n.spire.quaternion).add(n.spire.position);
    this.crown.set(0, n.held ? 12.4 : 0, 0).applyQuaternion(n.spire.quaternion).add(n.spire.position);
    if (n.held) {
      const P = pulse + k.hurt * 1.6 + k.heat * 0.6 + Math.max(0, k.pull);
      n.gems.forEach((g, i) => {
        g.tint.setRGB(2.3 * P, 0.28 * P, 0.95 * P);
        const [, , wide, tall] = SPIRE[i],
          e = 1 + k.hurt * 0.1;
        g.scale.set(wide * e, tall * e, wide * e);
      });
    }
    for (const r of this.ropes) this.swing(r, dt);
    this.laid = true;
    this.fall(dt);
  }
  /** Turns something to lie along a line, with one face up, and gives it its length and width. */
  private lay(p: Prop, at: THREE.Vector3, d: THREE.Vector3, up: THREE.Vector3, len: number, wide: number) {
    _z.copy(d).normalize();
    _x.crossVectors(up, _z).normalize();
    _y.crossVectors(_z, _x);
    p.position.copy(at);
    p.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
    p.scale.set(wide, wide, len / 10);
  }
  /** Where a hook is now, or null if what it was fixed to has gone. */
  private hook(h: Hook, out: THREE.Vector3) {
    const c = h.on > 3 ? this.choker : this.collars[h.on];
    return c.held ? out.copy(h.at).multiply(c.hub.scale).applyQuaternion(c.hub.quaternion).add(c.hub.position) : null;
  }
  /** One chain, for one frame. Its points fall and drift on their own; then each is pulled back to a link's length from the
      next, pushed out of the body, and the ends are put back on their hooks. All its swing and whip comes out of that. */
  private swing(r: Rope, dt: number) {
    if (r.gone > 4) return;
    const n = r.links.length,
      P = r.pts;
    let a = this.hook(r.a, V[0]),
      b = this.hook(r.b, V[1]);
    // a chain that has lost either end lets go of the other as well: none of them ever trails loose
    if (!a || !b || r.gone >= 0) {
      a = b = null;
      r.gone = Math.max(0, r.gone) + dt;
      if (r.gone > 4) {
        for (const p of r.links) p.visible = false;
        return;
      }
    }
    if (!this.laid || (a && P[0].distanceToSquared(a) > 1600)) {
      // starting out, or carried off somewhere in one go
      for (let i = 0; i <= n; i++) {
        P[i].copy(a ?? b ?? P[i]);
        if (a && b) P[i].lerp(b, i / n);
        P[i].y -= Math.sin((i / n) * Math.PI) * 6;
        r.was[i].copy(P[i]);
      }
    } else if (dt) {
      for (let i = 0; i <= n; i++) {
        _a.copy(P[i]).sub(r.was[i]).multiplyScalar(1 - 0.55 * dt).clampLength(0, 1.9);
        r.was[i].copy(P[i]);
        P[i].add(_a);
        P[i].y -= 34 * dt * dt;
      }
      for (let pass = 0; pass < 7; pass++) {
        if (a) P[0].copy(a);
        if (b) P[n].copy(b);
        for (let i = 0; i < n; i++) {
          _a.subVectors(P[i + 1], P[i]);
          const d = _a.length() || 1;
          if (d < LINK * 0.8 && pass < 6) continue; // slack folds up
          const e = (d - LINK) / d,
            w0 = i === 0 && a ? 0 : 1,
            w1 = i === n - 1 && b ? 0 : 1,
            w = w0 + w1 || 1;
          P[i].addScaledVector(_a, (e * w0) / w);
          P[i + 1].addScaledVector(_a, (-e * w1) / w);
        }
        if (pass % 3 !== 1 || r.gone >= 0) continue;
        for (let i = 1; i < n; i++) {
          // it lies on the body rather than passing through it
          const near = lerp(r.lo, r.hi, i / n);
          for (let j = Math.max(0, Math.floor(near) - 1); j <= Math.min(this.flesh.length - 1, Math.floor(near) + 2); j++) {
            const g = this.flesh[j].r;
            _a.subVectors(P[i], this.flesh[j].p);
            const d = _a.length();
            if (d < g && d > 0.01) P[i].addScaledVector(_a, (g - d) / d);
          }
        }
      }
    }
    if (a) P[0].copy(a);
    if (b) P[n].copy(b);
    for (let i = 0; i < n; i++) {
      V[2].addVectors(P[i], P[i + 1]).multiplyScalar(0.5);
      V[3].subVectors(P[i + 1], P[i]);
      this.turnLink(r.links[i], V[2], V[3], V[4].set(0.35, 0.15, 1), i % 2 === 1);
    }
  }
  private turnLink(p: Prop, at: THREE.Vector3, d: THREE.Vector3, up: THREE.Vector3, quarter: boolean) {
    this.lay(p, at, d, up, 10 * LINK_SIZE, LINK_SIZE);
    if (quarter) p.quaternion.multiply(_q.set(0, 0, Math.SQRT1_2, Math.SQRT1_2));
    p.data.aRune.fill(0);
  }
  /** Broken stone on its way down. */
  private fall(dt: number) {
    for (const b of this.bits) {
      b.t += dt;
      b.v.y -= 30 * dt;
      b.v.multiplyScalar(1 - 0.25 * dt);
      b.p.position.addScaledVector(b.v, dt);
      b.p.quaternion.premultiply(_q.setFromAxisAngle(b.axis, b.spin * dt));
      b.p.data.aRune?.fill(0);
      if (b.p.position.y < CFG.lavaY - 1 || b.t > 5) {
        if (b.t <= 5 && Math.random() < 0.5)
          for (let i = 0; i < 4; i++) this.fx.spark(b.p.position.x, CFG.lavaY + 1, b.p.position.z, rand(-6, 6), rand(8, 20), rand(-6, 6), rand(0.4, 0.8), rand(0.14, 0.3), 3.4, 1.3, 0.3, 26, 0.8);
        b.p.visible = false;
      }
    }
    if (this.bits.length) this.bits = this.bits.filter(b => b.p.visible);
  }
}
/** Scratch for the chains. */
const V = Array.from({ length: 5 }, () => new THREE.Vector3());
