/* SKYHENGE GUARDIANS / joining.ts
   How a skin is won: it is out there, flying about, and whoever comes close enough has it. From wherever it is then it shrinks, winds round
   the ship and goes inside. The ship itself stays as it is: the skin is put on at home. What held a skin before, and where it flies
   once it is free, is up to each world. */
import * as THREE from 'three';
import { TAU, clamp, rand, smooth } from './config';
import type { VFXPool } from './world';

export const JOIN = {
  reach: 32, // metres between the two at which it comes
  time: 2.8, // seconds until it is inside
  turns: 2.5, // times it goes round the ship
  wide: 7.5, // metres from the ship on the way round
} as const;

export class Joining {
  on = false;
  private body: THREE.Object3D | null = null;
  private t = 0;
  private size = 1;
  /** Where it was when it began, as the ship sees it: how far round, how far off, and how far ahead. */
  private a = 0;
  private r = 0;
  private z = 0;
  /** To the side of the way the ship goes. Carried along from frame to frame, so that no dive or loop turns it over. */
  private readonly side = new THREE.Vector3(1, 0, 0);
  private readonly way = new THREE.Vector3(0, 0, -1);

  constructor(private readonly fx: VFXPool) {}
  near(body: THREE.Object3D, ship: THREE.Vector3) {
    return body.position.distanceToSquared(ship) < JOIN.reach ** 2;
  }
  /** `body` has to stand in the scene itself, not in something that moves or turns, and can't be the hull the ship is wearing: for a ship that
      wears this very skin, lend a copy. */
  begin(body: THREE.Object3D, ship: THREE.Vector3, vel: THREE.Vector3) {
    this.body = body;
    this.on = true;
    this.t = 0;
    this.size = body.scale.x;
    this.side.crossVectors(_a.copy(vel).normalize(), _up.set(0, 1, 0));
    if (this.side.lengthSq() < 0.01) this.side.set(1, 0, 0);
    this.frame(vel);
    const off = _a.subVectors(body.position, ship),
      x = off.dot(this.side),
      y = off.dot(_up);
    this.a = Math.atan2(y, x);
    this.r = Math.hypot(x, y);
    this.z = off.dot(this.way);
  }
  stop() {
    this.on = false;
    this.body = null;
  }
  private frame(vel: THREE.Vector3) {
    if (vel.lengthSq() > 9) this.way.copy(vel).normalize();
    this.side.addScaledVector(this.way, -this.side.dot(this.way)).normalize();
    _up.crossVectors(this.way, this.side).negate();
  }
  /** True for the moment it is inside. From then on, and after `stop`, the body is the caller's again, as small as it was left. */
  update(dt: number, ship: THREE.Vector3, vel: THREE.Vector3) {
    const { body } = this;
    if (!this.on || !body) return false;
    this.t += dt;
    this.frame(vel);
    const k = clamp(this.t / JOIN.time, 0, 1),
      a = this.a + TAU * JOIN.turns * k * k * (1.6 - 0.6 * k),
      r = (this.r + (JOIN.wide - this.r) * smooth(0, 0.4, k)) * (1 - smooth(0.5, 1, k)),
      z = this.z * (1 - smooth(0, 0.6, k)) + 7 * smooth(0.1, 0.5, k) * (1 - smooth(0.55, 0.95, k)),
      was = _b.copy(body.position);
    body.position.copy(ship).addScaledVector(this.side, Math.cos(a) * r).addScaledVector(_up, Math.sin(a) * r).addScaledVector(this.way, z);
    // it looks where it goes, as seen from the ship
    const go = _c.subVectors(body.position, was).addScaledVector(vel, -0.55 * dt);
    if (go.lengthSq() > 1e-5) body.quaternion.slerp(_q.setFromRotationMatrix(_m.lookAt(_o, go, _up)), 1 - Math.exp(-9 * dt));
    body.scale.setScalar(this.size * (1 - 0.84 * smooth(0, 0.42, k)) * (1 - 0.94 * smooth(0.6, 1, k)));
    const p = body.position,
      s = this.size * (1 - k);
    for (let i = 0; i < 2; i++) this.fx.spark(p.x + rand(-s, s), p.y + rand(-s, s) * 0.5, p.z + rand(-s, s), vel.x * 0.85 + rand(-3, 3), vel.y * 0.85 + rand(-3, 3), vel.z * 0.85 + rand(-3, 3), rand(0.3, 0.8), rand(0.07, 0.17), 1.3, 0.8, 2.6, 0, 1);
    if (k < 1) return false;
    this.stop();
    return true;
  }
}
const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _c = new THREE.Vector3(),
  _o = new THREE.Vector3(),
  _up = new THREE.Vector3(0, 1, 0),
  _q = new THREE.Quaternion(),
  _m = new THREE.Matrix4();
