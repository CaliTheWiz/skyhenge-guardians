/* SKYHENGE GUARDIANS / sight.ts
   What the lens can see this frame, so that nothing else is sent to the graphics chip. The world is big and most of it is always
   behind you or on the far side of the clouds, but every corner of it used to be worked out sixty times a second.
     sees     inside the picture, and not shut off by the clouds
     shades   inside the patch of ground round the ship that has shadows
   Both only ever err toward "yes": a wrong "no" would be a hole in the world. */
import * as THREE from 'three';
import { CFG, clamp } from './config';

const DECK = 14, // how far from the cloud layer's own height counts as being in it, and how ragged its openings are
  SWELL = 8, // how high its waves run
  _s = new THREE.Sphere(),
  _m = new THREE.Matrix4(),
  view = new THREE.Frustum(),
  cast = new THREE.Frustum(),
  lens = new THREE.Vector3();
let wells: readonly THREE.Vector3[] = [];
/** Turned on by the tests to draw everything, which has to give the same picture. */
export const SIGHT = { all: false };

/** Takes the lens, the sun and the openings in the clouds as they are now. Called once before each picture. */
export function lookFrom(camera: THREE.PerspectiveCamera, sun: THREE.DirectionalLight, openings: readonly THREE.Vector3[]) {
  view.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  lens.setFromMatrixPosition(camera.matrixWorld);
  sun.updateMatrixWorld();
  sun.target.updateMatrixWorld();
  sun.shadow.updateMatrices(sun);
  cast.copy(sun.shadow.getFrustum());
  wells = openings;
}
/** Whether the clouds leave a way to see something that reaches from `lo` to `hi`, no wider than `r` round a point. */
export function clear(x: number, z: number, r: number, lo: number, hi: number) {
  if (SIGHT.all) return true;
  const up = lens.y - CFG.seaY,
    over = up > 0;
  if (Math.abs(up) < DECK || (over ? hi > CFG.seaY - DECK : lo < CFG.seaY + DECK)) return true;
  // it is wholly on the other side. Every line to it crosses the layer somewhere along this stretch, within this far of it
  const near = over ? hi : lo,
    deep = over ? lo : hi,
    s = over ? SWELL : -SWELL,
    t0 = (up - s) / (lens.y - deep),
    t1 = Math.min(1, (up + s) / (lens.y - near)),
    dx = x - lens.x,
    dz = z - lens.z,
    long = dx * dx + dz * dz || 1;
  return wells.some(w => {
    if (w.z <= 0) return false; // shut
    const t = clamp(((w.x - lens.x) * dx + (w.y - lens.z) * dz) / long, t0, t1);
    return Math.hypot(lens.x + dx * t - w.x, lens.z + dz * t - w.y) < w.z + DECK + r * t1;
  });
}
export function sees(p: THREE.Vector3, r: number) {
  _s.center.copy(p);
  _s.radius = r;
  return SIGHT.all || (view.intersectsSphere(_s) && clear(p.x, p.z, r, p.y - r, p.y + r));
}
export function shades(p: THREE.Vector3, r: number) {
  _s.center.copy(p);
  _s.radius = r;
  return SIGHT.all || cast.intersectsSphere(_s);
}

/** Cuts a mesh made of many copies of one shape into patches, each skipped when it is out of the picture. `patch` names the
    patch a copy belongs to. The copies keep their order within a patch, and `margin` is how far the shader may move them. */
export function patches(whole: THREE.InstancedMesh, patch: (x: number, y: number, z: number) => number, margin: number) {
  const groups = new Map<number, number[]>(),
    from = whole.instanceMatrix.array,
    tint = whole.instanceColor?.array;
  for (let i = 0; i < whole.count; i++) {
    const k = patch(from[i * 16 + 12], from[i * 16 + 13], from[i * 16 + 14]),
      g = groups.get(k);
    if (g) g.push(i);
    else groups.set(k, [i]);
  }
  return [...groups.values()].map(list => {
    const m = new THREE.InstancedMesh(whole.geometry, whole.material, list.length);
    if (tint) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3);
    list.forEach((i, n) => {
      (m.instanceMatrix.array as Float32Array).set(from.subarray(i * 16, i * 16 + 16), n * 16);
      if (tint) (m.instanceColor!.array as Float32Array).set(tint.subarray(i * 3, i * 3 + 3), n * 3);
    });
    m.receiveShadow = whole.receiveShadow;
    m.renderOrder = whole.renderOrder;
    m.computeBoundingSphere();
    m.boundingSphere!.radius += margin;
    return m;
  });
}
/** Cuts a flat grid into tiles that share its corners, each skipped when it is out of the picture. */
export function tiles(g: THREE.BufferGeometry, across: number, half: number, margin: number) {
  const index = g.index!,
    p = g.attributes.position,
    lists: number[][] = Array.from({ length: across * across }, () => []),
    cell = (v: number) => clamp(Math.floor(((v + half) / (half * 2)) * across), 0, across - 1);
  for (let i = 0; i < index.count; i += 3) {
    const t = [index.getX(i), index.getX(i + 1), index.getX(i + 2)],
      x = (p.getX(t[0]) + p.getX(t[1]) + p.getX(t[2])) / 3,
      z = (p.getZ(t[0]) + p.getZ(t[1]) + p.getZ(t[2])) / 3;
    lists[cell(x) + across * cell(z)].push(...t);
  }
  return lists
    .filter(l => l.length)
    .map(l => {
      const tile = new THREE.BufferGeometry(),
        ball = new THREE.Box3(),
        v = new THREE.Vector3();
      for (const k in g.attributes) tile.setAttribute(k, g.attributes[k]);
      tile.setIndex(l);
      for (const i of l) ball.expandByPoint(v.fromBufferAttribute(p, i));
      tile.boundingSphere = ball.getBoundingSphere(new THREE.Sphere());
      tile.boundingSphere.radius += margin;
      return tile;
    });
}
