/* SKYHENGE GUARDIANS / crack.ts
   The hole the fox breaks in the sky at home. What you see through it is a portal's sheet with a ragged edge (portals.ts), and
   round it hangs the stone it was broken out of: dark rock, the same as the sky spires', lit down the side that faces the hole. */
import * as THREE from 'three';
import { Voxels, dressGeometry } from './bake';
import { TAU, clamp, seeded, smooth } from './config';
import { CARVED, patinaGlow, patinaMaterial } from './patina';
import { PANE, RAGGED } from './portals';
import { wrap } from './shard';
import { TIME, lensFade } from './textures';
import { GeoBatch, PropBatch } from './world';
import type { Portals, Sheet } from './portals';
import type { Prop } from './world';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z),
  Z = V(0, 0, 1),
  HUES = [new THREE.Color(0.8, 0.62, 1.15), new THREE.Color(0.06, 0.7, 1.1), new THREE.Color(1.1, 0.12, 0.6)],
  _q = new THREE.Quaternion(),
  _a = V(0, 0, 0),
  _b = V(0, 0, 0);
/** One lump of broken rock, about one across, one deep the way +y goes, and with its broken face at y = 0. */
const rock = (seed: number, long: number, thick: number) => {
  const q = seeded(seed),
    b = new GeoBatch(q),
    col = new THREE.Color();
  b.patina = true;
  b.crisp = 24;
  for (let k = 0; k < 3; k++) {
    // three solids run into each other, so that it is no plain wedge
    const w = k ? 0.3 + 0.2 * q() : 0.56,
      at = k ? V((k === 1 ? -1 : 1) * (0.2 + 0.12 * q()), 0, (q() - 0.5) * 0.2 * thick) : V(0, 0, 0),
      deep = long * (k ? 0.5 + 0.25 * q() : 1),
      pts: THREE.Vector3[] = [];
    for (let i = 0; i < 19; i++) {
      const y = i < 7 ? 0.05 * q() : (0.12 + 0.88 * q()) * deep,
        in_ = 1 - 0.6 * (y / deep) ** 1.5,
        a = q() * TAU;
      pts.push(V(Math.cos(a) * w * in_, y, Math.sin(a) * thick * in_ * (0.75 + 0.25 * q())).add(at));
    }
    const mid = pts.reduce((a, p) => a.addScaledVector(p, 1 / pts.length), V(0, 0, 0));
    for (const { pts: f } of wrap(pts)) {
      // facing out, which `wrap` does not promise
      if (_a.subVectors(f[1], f[0]).cross(_b.subVectors(f[2], f[0])).dot(_b.subVectors(f[0], mid)) < 0) f.reverse();
      col.setHex(CARVED.dark).lerp(new THREE.Color(0xa08cb0), 0.3 + 0.55 * q()).multiplyScalar(0.85 + 0.3 * q());
      b.tri(f[0], f[1], f[2], col, q() < 0.07 ? 1 : 0); // with gold in it, here and there
    }
  }
  const g = b.build(),
    pos = g.attributes.position.array,
    v = Voxels.around(pos, 1 / 30);
  v.addTriangles(pos);
  dressGeometry(g, { edge: 0.05, shade: v.shadeMesh(pos), gold: g.userData.gold as ArrayLike<number> | undefined, glow: Array.from({ length: pos.length / 3 }, (_, i) => smooth(0.3, 0, pos[i * 3 + 1])) });
  return g;
};
interface Piece {
  readonly prop: Prop;
  /** Where it hangs, which way is out from the hole there, how it is turned, and what it turns about. */
  readonly at: THREE.Vector3;
  readonly out: THREE.Vector3;
  readonly turn: THREE.Quaternion;
  readonly axis: THREE.Vector3;
  readonly size: THREE.Vector3;
  /** How loose it is, and its place in time. */
  readonly far: number;
  readonly w: number;
}

export class Crack {
  readonly group = new THREE.Group();
  /** 0 before the sky breaks, 1 once the hole is all there. */
  open = 0;
  private readonly spot = new THREE.Group();
  private readonly sheet: Sheet;
  private readonly pieces: Piece[] = [];
  private readonly lines: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly lamp: THREE.Color;
  private side = 0;

  constructor(
    scene: THREE.Object3D,
    /** How wide it is, about: you can fly through anywhere nearer the middle than this. */
    readonly R: number,
    private readonly portals: Portals,
  ) {
    const q = seeded(12),
      n = RAGGED.length,
      top = R * 1.4, // its furthest corner
      edge = RAGGED.map((k, i) => new THREE.Vector2(Math.cos((i / n) * TAU), Math.sin((i / n) * TAU)).multiplyScalar(k * top));
    this.spot.scale.setScalar(top / PANE);
    this.group.add(this.spot);
    this.sheet = portals.hang(this.spot, 'wood', true);

    const mat = patinaMaterial('stone', {}, { wear: 1, dirt: 1 }, lensFade, 'fade'),
      kinds = [rock(3, 0.8, 0.2), rock(8, 1.15, 0.24), rock(21, 0.9, 0.4)].map(g => new PropBatch(scene, g, mat, 40, { shadow: true, tint: true })),
      put = (kind: number, at: THREE.Vector3, out: THREE.Vector3, size: THREE.Vector3, far: number, tip: number) => {
        const prop = kinds[kind].add(this.group),
          turn = new THREE.Quaternion().setFromAxisAngle(Z, Math.atan2(-out.x, out.y));
        turn.multiply(_q.setFromEuler(new THREE.Euler((q() - 0.5) * tip, (q() < 0.5 ? 0 : Math.PI) + (q() - 0.5) * tip, (q() - 0.5) * tip * 0.6)));
        prop.tint.setScalar(0.8 + 0.4 * q());
        this.pieces.push({ prop, at, out, turn, axis: V(q() - 0.5, q() - 0.5, q() - 0.5).normalize(), size, far, w: q() * 60 });
      };
    this.lamp = patinaGlow(mat);
    edge.forEach((p, i) => {
      // two lumps along every side of the hole, over its edge, and others that have come away behind them
      const e = edge[(i + 1) % n],
        side = e.clone().sub(p),
        L = side.length(),
        out = V(side.y, -side.x, 0).normalize(),
        on = (f: number, d: number, z: number) => V(p.x + side.x * f + out.x * d, p.y + side.y * f + out.y * d, z * R);
      for (let k = 0; k < 2; k++) {
        const w = L * (0.62 + 0.2 * q()),
          deep = R * (0.3 + 0.3 * q());
        put(k ? (i % 2) : 2, on(0.22 + 0.56 * k, -0.03 * R, (k ? 1 : -1) * 0.03), out, V(w, deep, w * 0.9), 0.35 + 0.4 * q(), 0.35);
      }
      const b = R * (0.14 + 0.16 * q());
      put(i % 3, on(q(), R * (0.42 + 0.22 * q()), (q() - 0.5) * 0.3), out, V(b, b * 1.3, b), 1 + q(), 2);
    });
    for (let i = 0; i < 30; i++) {
      const a = q() * TAU,
        s = R * (0.03 + 0.09 * q() ** 2),
        out = V(Math.cos(a), Math.sin(a), 0);
      put(i % 3, out.clone().multiplyScalar(R * (1.35 + 0.85 * q())).setZ((q() - 0.4) * R * 0.8), out, V(s, s, s), 1.5 + q() * 2, 6);
    }

    // and cracks running on out into the sky, which fade as they go
    const at: number[] = [],
      tint: number[] = [];
    edge.forEach((p, i) => {
      if (i % 3 === 1) return;
      let a = Math.atan2(p.y, p.x);
      const from = p.clone().multiplyScalar(1.1),
        m = 5 + Math.floor(q() * 5),
        hue = HUES[i % 3];
      for (let k = 0; k < m; k++) {
        a += (q() - 0.5) * 0.95;
        const L = R * (0.1 + q() * 0.2),
          to = from.clone().add(new THREE.Vector2(Math.cos(a) * L, Math.sin(a) * L)),
          w0 = R * 0.007 * (1 - k / m),
          w1 = R * 0.007 * (1 - (k + 1) / m),
          sx = -Math.sin(a),
          sy = Math.cos(a),
          l0 = 1 - k / m,
          l1 = 1 - (k + 1) / m;
        for (const s of [-1, 1]) {
          // bright along the middle and nothing at its sides
          at.push(from.x, from.y, 0, to.x, to.y, 0, to.x + sx * w1 * 2.5 * s, to.y + sy * w1 * 2.5 * s, 0, from.x, from.y, 0, to.x + sx * w1 * 2.5 * s, to.y + sy * w1 * 2.5 * s, 0, from.x + sx * w0 * 2.5 * s, from.y + sy * w0 * 2.5 * s, 0);
          for (const l of [l0, l1, 0, l0, 0, 0]) tint.push(hue.r * l, hue.g * l, hue.b * l);
        }
        from.copy(to);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
    this.lines = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    this.lines.renderOrder = 3;
    this.group.add(this.lines);
    this.group.visible = false;
  }
  place(x: number, y: number, z: number, yaw: number) {
    this.group.position.set(x, y, z);
    this.group.rotation.y = yaw;
    this.group.updateMatrixWorld(true);
  }
  /** Has the view behind it painted, which takes a moment: called before anybody can see it. */
  ready() {
    this.portals.ask(this.sheet);
  }
  /** Steps it on. It breaks open in about a second, and then it is there for good. */
  update(dt: number, on: boolean) {
    this.group.visible = this.sheet.open = on;
    if (!on) return;
    this.open = Math.min(1, this.open + dt / 1.1);
    const t = TIME.value,
      k = smooth(0, 0.35, this.open),
      rest = (1 - this.open) ** 3; // the pieces are thrown, and drift back to where they come to rest
    this.spot.scale.setScalar(Math.max(0.001, (k * this.R * 1.4) / PANE));
    const flare = 1 + 0.15 * Math.sin(t * 2.3) + 3 * (1 - this.open);
    this.lamp.setRGB(0.62, 0.2, 0.75).multiplyScalar(flare);
    this.lines.material.color.setScalar(flare * (0.7 + 0.3 * Math.sin(t * 5.1) * Math.sin(t * 3.7)));
    this.lines.scale.setScalar(Math.max(0.001, k));
    for (const p of this.pieces) {
      const slow = t * (0.35 + 0.2 * Math.sin(p.w)) + p.w,
        loose = p.far > 1.5,
        away = this.R * (p.far * (0.02 + 0.02 * Math.sin(slow * 1.7)) + rest * (0.8 + p.far * 0.9) - (1 - k) * 0.5);
      p.prop.position.copy(p.at).addScaledVector(p.out, away);
      p.prop.position.z += this.R * p.far * 0.03 * Math.sin(slow) + rest * this.R * 0.9 * Math.sin(p.w * 3);
      p.prop.quaternion.setFromAxisAngle(p.axis, loose ? slow * 0.8 + rest * 9 : p.far * 0.08 * Math.sin(slow * 0.9) + rest * 5).multiply(p.turn);
      p.prop.scale.copy(p.size).multiplyScalar(Math.max(0.001, clamp(k * 1.4, 0, 1)));
    }
  }
  /** True as something at `p` goes through it, from either side. */
  through(p: THREE.Vector3) {
    if (this.open < 0.3 || !this.group.visible) return false;
    const { x, y, z } = this.group.position,
      a = this.group.rotation.y,
      dx = p.x - x,
      dz = p.z - z,
      side = dx * Math.sin(a) + dz * Math.cos(a),
      near = Math.abs(side) < 9 && Math.hypot(dx * Math.cos(a) - dz * Math.sin(a), p.y - y) < this.R,
      was = this.side;
    this.side = near ? side || 0.01 : 0;
    return near && !!was && Math.sign(was) !== Math.sign(side);
  }
}
