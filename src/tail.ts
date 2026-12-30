/* SKYHENGE GUARDIANS / tail.ts
   The Scorpion's tail, lent to whoever set it free. For one great blow it is the ship's own: it unrolls out of the stern, arches over
   the hull, stabs far ahead, pumps its venom in and draws back until nothing is left of it. ways.ts says when, where to and what it does.
   The scorpion's own body is in scorpion.ts, which only loads with the desert, so this one is built here, in the colours it has once it is free. */
import * as THREE from 'three';
import { carveGeometry } from './bake';
import { TAU, clamp, lerp, seeded, smooth } from './config';
import { broad } from './hulls';
import { REGAL, patinaMaterial } from './patina';
import { TIME } from './textures';
import { carving, lump, plate, smoothed, sweep } from './titan';
import { GeoBatch, M } from './world';

const LINKS = 26,
  HONEY = 0xb9783a,
  PALE = 0xe0b06a,
  FLESH = 0x57260e;
/** Seconds into the blow: it is up and drawn back, it strikes, it lets go, and it is gone. */
export const BLOW = { up: 0.5, hit: 0.62, stay: 1.02, end: 1.5 } as const;
/** The light of its venom. */
export const VENOM = [0.75, 2.5, 0.2] as const;

const V = () => new THREE.Vector3(),
  _a = V(),
  _b = V(),
  _s = V(),
  _x = V(),
  _y = V(),
  _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion();
/** Turned to look along `d`, with its back to `up`. */
const along = (d: THREE.Vector3, up: THREE.Vector3) => {
  _x.crossVectors(up, d);
  if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0);
  _x.normalize();
  _y.crossVectors(d, _x);
  return _q.setFromRotationMatrix(_m.makeBasis(_x, _y, d));
};

export class Tail {
  private readonly links: THREE.InstancedMesh;
  private readonly barb = new THREE.Group();
  private readonly sac: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly curve = new THREE.CubicBezierCurve3(V(), V(), V(), V());
  private readonly glow: THREE.Color;
  private readonly side = V();
  /** Where its point is, in the world. */
  readonly tip = V();

  constructor(scene: THREE.Scene) {
    const shell = patinaMaterial('obsidian', { metalness: 0.32, roughness: 0.6, envMapIntensity: 1.5, side: THREE.DoubleSide }, REGAL);
    this.glow = (shell.userData.patina as { uHideGlow: { value: THREE.Color } }).uHideGlow.value;
    // one link: a waisted barrel, a gold collar in front of it, a pale crest on its back and flesh in the joint
    const l = carving(311);
    sweep(l, [[0, 0, -0.8], [0, 0.04, 0], [0, 0, 0.8]], [0.84, 1.06, 0.7], 11, HONEY);
    sweep(l, [[0, 0, -0.9], [0, 0, -0.46]], [1.15, 1.02], 11, 0xffffff, 1);
    sweep(l, [[0, 0, 0.6], [0, 0, 1.05]], [0.7, 0.62], 9, FLESH);
    plate(l, [[-0.4, 0], [0.4, 0], [0, 1.15]], M(0, 0.86, 0, -0.5), { deep: 0.3, rim: 0.1, colour: PALE });
    for (const k of [-1, 1]) plate(l, [[-0.32, 0], [0.32, 0], [0, 0.7]], M(k * 0.86, 0.1, 0, -0.6, 0, k * -1.35), { deep: 0.2, rim: 0.08, colour: PALE });
    this.links = new THREE.InstancedMesh(broad(carveGeometry(l.build(), 0.12)), shell, LINKS);
    this.links.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.links.frustumCulled = false;
    // the sting: a gold barb out of a cage of plates, round a sac that glows with what is in it
    const st = carving(312),
      f = new GeoBatch(seeded(7));
    sweep(st, [[0, 0.4, 3.4], [0, 0.2, 8], [0, -0.7, 13], [0, -2.6, 18.5]], [3.1, 2.7, 1.3, 0.05], 12, 0xffffff, 1);
    sweep(st, [[0, 0, -3], [0, 0, -1.2]], [3.2, 4.4], 12, HONEY);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.26;
      plate(st, [[-1.15, 0], [1.15, 0], [0.75, 4.6], [0, 7.4], [-0.75, 4.6]], M(0, 0, 0, 0, 0, a).multiply(M(0, 4.5, -1.6, 1.32)), { deep: 0.6, rim: 0.3, colour: i % 2 ? HONEY : PALE });
    }
    for (const k of [-1, 1]) sweep(st, [[k * 3.4, 0.6, 2], [k * 5.6, 0.8, 6], [k * 4.6, 0.2, 11]], [1, 0.8, 0.05], 8, 0xffffff, 1);
    f.add(lump(4, 3.9, 4.8, 3), M(0, 0, 2), 0xffffff);
    this.sac = new THREE.Mesh(smoothed(f), new THREE.MeshBasicMaterial({ fog: false }));
    this.barb.add(new THREE.Mesh(broad(carveGeometry(st.build(), 0.2)), shell), this.sac);
    this.barb.traverse(o => (o.frustumCulled = false));
    this.links.visible = this.barb.visible = false;
    scene.add(this.links, this.barb);
  }
  hide() {
    this.links.visible = this.barb.visible = false;
  }
  /** Poses it `t` seconds into the blow. It grows out of `at`, the ship looks along `d` with `up` over it, and the sting goes to `to`. It
      arches over one shoulder and never straight over the ship, where it would stand between the lens and what it strikes. `room` is how
      far out to that side there is a picture to see it in. */
  pose(t: number, at: THREE.Vector3, d: THREE.Vector3, up: THREE.Vector3, to: THREE.Vector3, room: number) {
    const { links, barb, curve: c } = this;
    links.visible = barb.visible = t < BLOW.end;
    if (!links.visible) return;
    const out = smooth(0, BLOW.up * 0.8, t) * (1 - smooth(BLOW.stay + 0.16, BLOW.end, t)),
      // drawn back a little further just before it goes, and then all at once
      back = smooth(BLOW.up * 0.5, BLOW.up, t) * (t < BLOW.up ? 1 : 0),
      k = t < BLOW.up ? 0 : t < BLOW.hit ? clamp((t - BLOW.up) / (BLOW.hit - BLOW.up), 0, 1) ** 1.6 : 1 - smooth(BLOW.stay, BLOW.stay + 0.3, t),
      far = to.distanceTo(at),
      put = (p: THREE.Vector3, a: readonly [number, number, number], b: readonly [number, number, number]) =>
        p
          .copy(at)
          .addScaledVector(d, lerp(a[0], b[0], k) * out)
          .addScaledVector(up, lerp(a[1], b[1], k) * out)
          .addScaledVector(this.side, lerp(a[2], b[2], k) * out * room);
    this.side.crossVectors(d, up).normalize();
    c.v0.copy(at);
    // how far ahead, how high and how far out, poised and in the thrust
    put(c.v1, [-0.5 - back, 1, 6.5], [0.5, 0.5, 6.5]);
    put(c.v2, [-1 - back * 3, 10.5 + back * 1.5, 11], [far * 0.3, 7, 8]);
    put(c.v3, [10 - back * 6, 7.6 + back * 1.6, 5.4], [far, 0, 0]);
    if (k > 0) c.v3.lerp(_a.copy(at).lerp(to, out), k ** 0.5);
    // while it pumps, it shakes
    if (t > BLOW.hit && t < BLOW.stay) c.v2.addScaledVector(up, Math.sin(t * 70) * 0.5);
    c.updateArcLengths();
    // stretched out, most of its links are near the ship, where they are seen from close by
    const near = lerp(1, 1.6, k),
      thick = lerp(1, 1.45, k) * Math.min(1, out * 1.4 + 0.05);
    for (let i = 0; i < LINKS; i++) {
      const w = (i + 0.4) / LINKS,
        u = w ** near,
        long = ((c.getLength() / LINKS) * near * w ** (near - 1)) / 1.45,
        // a bulge of venom runs out along it, again and again, while it is in
        gulp = t > BLOW.hit && t < BLOW.stay + 0.1 ? Math.max(0, 1 - Math.abs(((t - BLOW.hit) * 5) % 1 - u) * 7) : 0,
        r = lerp(0.5, 0.72, smooth(0, 0.25, u)) * lerp(1, 0.72, u) * thick * (1 + gulp * 0.5);
      c.getPointAt(u, _a);
      c.getTangentAt(u, _b).normalize();
      along(_b, up);
      links.setMatrixAt(i, _m.compose(_a, _q, _s.set(r, r, Math.max(long, 0.02))));
    }
    links.instanceMatrix.needsUpdate = true;
    c.getTangentAt(1, _b).normalize();
    // poised, the sting hangs forward over the nose. In the thrust it follows the tail
    _b.lerp(_a.copy(to).sub(c.v3).normalize(), (1 - k) * 0.85).normalize();
    barb.quaternion.copy(along(_b, up));
    const size = 0.2 * lerp(1, 2.7, k) * Math.min(1, out * 1.3 + 0.02);
    barb.scale.setScalar(size);
    barb.position.copy(c.v3).addScaledVector(_b, k * -17 * size); // its point is what gets there, not its root
    this.tip.set(0, -2.6, 18.5).applyQuaternion(barb.quaternion).multiplyScalar(size).add(barb.position);
    const hot = (0.65 + 0.35 * Math.sin(TIME.value * 26)) * (1 + (t > BLOW.hit && t < BLOW.stay ? 0.7 : 0));
    this.sac.material.color.setRGB(VENOM[0] * hot, VENOM[1] * hot, VENOM[2] * hot);
    this.glow.setRGB(0.15 + 0.3 * k, 1.0 + k, 0.3);
  }
}
