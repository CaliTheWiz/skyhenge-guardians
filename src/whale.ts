/* SKYHENGE GUARDIANS / whale.ts
   What the Void Whale does. Its head goes where it likes, and the rest of it follows through the same places, so it bends the way anything that long has to.
   What it looks like is in leviathan.ts. */
import * as THREE from 'three';
import { clamp, damp } from './config';
import type { Rail } from './swim';
import { BIG, BONES, CHIN, Leviathan, S, TAIL, finned, reach } from './leviathan';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** How far apart the places are that it remembers having been at, and how many of them it needs. */
const STRIDE = 24,
  KEPT = Math.ceil((CHIN - TAIL) / STRIDE) + 6;
/** The middle of its throat: how far behind its chin, and how far under its spine. */
const THROAT = { back: 25 * S, low: 4 * S } as const;

export class Whale {
  readonly root = new THREE.Group();
  readonly body: Leviathan;
  /** Out in open space: where its head is, which way it goes, which way its back is turned, how fast it is, and where it is going. */
  readonly at = V();
  readonly way = V(1, 0, 0);
  readonly up = V(0, 1, 0);
  speed = 90;
  readonly to = V();
  /** And which way its back should come to be turned, and how fast it should come to be. */
  readonly back = V(0, 1, 0);
  pace = 90;
  /** How fast it may turn, in radians a second. */
  nimble = 0.16;
  /** How fast it rolls, to turn its back where it is wanted. */
  wring = 0.35;
  /** How fast its jaw goes. */
  jaw = 1.8;
  /** How far open its mouth should be, and where its fins should be. */
  readonly wants = { gape: 0.05, flap: 0.1, back: 0.25 };
  /** How loud it sings, and how wide it opens its mouth for whoever comes, 0 to 1. */
  song = 0;
  welcome = 0;
  /** How hard it breathes out, and for how many seconds more before that dies down. */
  private puff = { hard: 0, left: 0 };
  /** Where in a stroke of its tail it is. */
  private beat = 0;
  /** Where its head has been, the newest first, and which way its back was turned there. */
  private readonly been = Array.from({ length: KEPT }, () => ({ p: V(), up: V(0, 1, 0) }));
  private gone = 0;
  /** A way it is on, which it keeps to exactly. Without one it swims for `to`. */
  rail: Rail | null = null;
  /** How far it still has to go on that. */
  get left() {
    return this.rail ? (this.rail.p.length - 1) * this.rail.step - this.rail.s : 0;
  }
  /** The moment it makes up its mind. */
  onCall: (p: THREE.Vector3) => void = () => {};

  constructor(skin: THREE.BufferGeometry) {
    this.body = new Leviathan(skin);
    this.root.add(this.body.root);
  }
  get head() {
    return this.body.bones[BONES - 1];
  }
  /** Where the middle of its throat is. */
  throat(to: THREE.Vector3, q?: THREE.Quaternion) {
    return this.body.place(CHIN - THROAT.back, 0, -THROAT.low, to, q);
  }
  /** Puts it out in space, headed that way, as if it had come from there. */
  float(at: THREE.Vector3, way: THREE.Vector3, back: THREE.Vector3) {
    this.rail = null;
    this.at.copy(at);
    this.way.copy(way).normalize();
    this.back.copy(back).addScaledVector(this.way, -back.dot(this.way)).normalize();
    this.up.copy(this.back);
    this.gone = 0;
    this.been.forEach((b, i) => {
      b.p.copy(at).addScaledVector(this.way, -i * STRIDE);
      b.up.copy(this.up);
    });
    this.pose();
  }
  /** Lays it along a way it has come: where that was, and which way its back was turned, so many metres ago. */
  trace(at: (back: number) => THREE.Vector3, up: (back: number) => THREE.Vector3) {
    const { been } = this;
    been.forEach((b, i) => {
      const k = i * STRIDE;
      b.p.copy(at(k));
      b.up.copy(up(k));
    });
    // the places are further apart than its strides
    for (let n = 0; n < 6; n++) for (let i = 1; i < KEPT - 1; i++) been[i].p.multiplyScalar(2).add(been[i - 1].p).add(been[i + 1].p).multiplyScalar(0.25);
    this.pose();
  }
  /** Its hide as something to fly round, wherever on it the ship is. */
  readonly hull = { at: V(), R: 1, reach: 430, soft: true };
  private readonly was = { z: 0, x: 0, y: 0, p: V(), on: false };
  /** How far its hide has gone, where a ship is nearest to it, since the last time anybody asked. (Not the ship's own place: far out, that swings a long way with every bend of its body.) */
  carry(n: Near, to: THREE.Vector3) {
    const { was, body, hull } = this;
    if (was.on) body.place(was.z, was.x, was.y, to).sub(was.p);
    else to.set(0, 0, 0);
    const far = Math.hypot(n.x, n.y) || 1,
      k = Math.min(1, Math.max(0.1, (far + n.deep + 60) / far));
    Object.assign(was, { z: n.z, x: n.x * k, y: n.y * k, on: true });
    body.place(was.z, was.x, was.y, was.p);
    body.place(n.z, 0, 0, hull.at);
    return to;
  }
  /** Swims for `to`, bending no faster than it can, with its back coming round to where it should be. */
  private roam(dt: number) {
    const { way, up, at, rail } = this;
    this.speed = damp(this.speed, this.pace, 0.9, dt);
    const step = this.speed * dt;
    _a.subVectors(this.to, at).normalize();
    if (rail) {
      const n = rail.p.length - 1,
        on = (s: number, to: THREE.Vector3) => {
          const u = Math.min(n - 1e-3, s / rail.step),
            i = Math.floor(u);
          return to.lerpVectors(rail.p[i], rail.p[i + 1], u - i);
        };
      rail.s += step;
      // it looks where it will be in a moment, and not from one place on it to the next, or it would jerk
      _a.subVectors(on(rail.s + 60, _a), on(Math.max(0, rail.s - 60), _b));
      if (_a.lengthSq() > 1) {
        _a.normalize().lerp(way, Math.exp(-12 * dt)).normalize();
        _q.setFromUnitVectors(way, _a);
        way.copy(_a);
        up.applyQuaternion(_q);
      }
      on(rail.s, at);
      if (rail.s >= (n - 1) * rail.step) this.rail = null;
    } else {
      const off = way.angleTo(_a);
      if (off > 1e-3) {
        _b.crossVectors(way, _a).normalize();
        _q.setFromAxisAngle(_b, Math.min(off * 0.8, this.nimble) * dt);
        way.applyQuaternion(_q).normalize();
        up.applyQuaternion(_q);
      }
      at.addScaledVector(way, step);
    }
    _b.copy(this.back).addScaledVector(way, -this.back.dot(way));
    if (_b.lengthSq() > 0.02) up.lerp(_b.normalize(), 1 - Math.exp(-this.wring * dt));
    up.addScaledVector(way, -up.dot(way)).normalize();
    this.gone += step;
    while (this.gone > STRIDE) {
      this.gone -= STRIDE;
      const b = this.been.pop()!;
      b.p.copy(at).addScaledVector(way, -this.gone);
      b.up.copy(up);
      this.been.unshift(b);
    }
  }
  update(dt: number) {
    if (!this.root.visible || dt <= 0) return;
    this.body.song = this.song;
    this.beat += dt * (0.7 + this.speed / 190);
    this.roam(dt);
    this.limber(dt, this.wants);
  }
  /** It breathes out through the top of its head, so hard and for so long. */
  exhale(hard: number, secs: number) {
    this.puff = { hard, left: secs };
    this.body.breath = Math.max(this.body.breath, hard);
  }
  /** Its mouth and its fins, and all of it laid out. */
  private limber(dt: number, { gape, flap, back }: Whale['wants']) {
    const { body } = this,
      { fins } = body;
    this.puff.left -= dt;
    if (this.puff.left < 0) body.breath = damp(body.breath, 0, 0.45, dt);
    body.gape = damp(body.gape, gape, this.jaw, dt);
    flap += body.gape * 0.6; // clear of its throat, which swells to where they hang
    fins.x = damp(fins.x, flap, 1.6, dt);
    fins.y = damp(fins.y, back, 1.6, dt);
    fins.z = damp(fins.z, flap, 1.4, dt);
    fins.w = damp(fins.w, back, 1.4, dt);
    this.pose();
  }
  /** Lays its spine through where its head has been. */
  private pose() {
    const { body, been } = this,
      { bones, ways } = body;
    bones.forEach((b, i) => {
      const k = i / (BONES - 1),
        d = (1 - k) * (CHIN - TAIL),
        x = Math.max(0, d - this.gone) / STRIDE,
        j = Math.min(KEPT - 2, Math.floor(x));
      if (d < this.gone) b.copy(this.at).lerp(been[0].p, d / Math.max(1e-3, this.gone));
      else b.lerpVectors(been[j].p, been[j + 1].p, Math.min(1, x - j));
      // it swims from the middle back, with all of its tail
      // (which way its back is turned goes from one place to the next as well, or all of it jerks each time it gets to one)
      b.addScaledVector(_ups[i].copy(d < this.gone ? this.up : been[j].up).lerp(d < this.gone ? been[0].up : been[j + 1].up, d < this.gone ? d / Math.max(1e-3, this.gone) : Math.min(1, x - j)), BIG * 0.4 * (5 + 72 * (1 - k) ** 2) * Math.sin(this.beat - (1 - k) * 4.4));
    });
    // nothing this large bends in one place
    for (let n = 0; n < 10; n++) {
      _b.copy(bones[0]);
      for (let i = 1; i < BONES - 1; i++) {
        _c.copy(bones[i]);
        bones[i].multiplyScalar(2).add(_b).add(bones[i + 1]).multiplyScalar(0.25);
        _b.copy(_c);
      }
    }
    bones.forEach((b, i) => {
      _z.subVectors(bones[Math.min(BONES - 1, i + 1)], bones[Math.max(0, i - 1)]).normalize();
      _x.crossVectors(_ups[i], _z).normalize();
      ways[i].setFromRotationMatrix(_m.makeBasis(_x, _y.crossVectors(_z, _x), _z));
    });
    body.lay();
  }
  /** The nearest place in its body to a point: how far along it that is, how far off to the side and over, and how deep in its skin (less than nothing outside). */
  near(p: THREE.Vector3, to: Near) {
    const { bones } = this.body;
    let best = Infinity,
      z = 0,
      way = 0;
    for (let i = 0; i < BONES - 1; i++) {
      _a.subVectors(bones[i + 1], bones[i]);
      _b.subVectors(p, bones[i]);
      const f = clamp(_b.dot(_a) / _a.lengthSq(), 0, 1),
        d = _b.addScaledVector(_a, -f).lengthSq();
      if (d < best) [best, z, way] = [d, TAIL + ((i + f) / (BONES - 1)) * (CHIN - TAIL), Math.round(i + f)];
    }
    // straight out from its spine there, which bends between one place and the next
    for (let i = 0; i < 4; i++) {
      this.body.place(z, 0, 0, _c, _q);
      _b.subVectors(p, _c).applyQuaternion(_r.copy(_q).invert());
      const on = clamp(z + _b.z * 0.8, TAIL, CHIN);
      if (i === 3 || Math.abs(on - z) < 0.5) break;
      z = on;
    }
    const { gape } = this.body,
      { x, y } = _b,
      far = Math.hypot(x, y) || 1e-3,
      r = reach(z, x, y, gape),
      over = z >= CHIN ? Math.max(0, _b.z) : z <= TAIL ? Math.min(0, _b.z) : 0;
    to.z = z;
    to.x = x;
    to.y = y;
    // which way its skin faces, by how that falls away along it and round it
    const e = 24,
      a = Math.min(CHIN, z + e),
      c = Math.max(TAIL, z - e),
      along = (reach(a, x, y, gape) - reach(c, x, y, gape)) / (a - c),
      w = 0.05,
      round = (reach(z, x + y * w, y - x * w, gape) - reach(z, x - y * w, y + x * w, gape)) / (2 * w * Math.max(far, r * 0.5));
    // (`round` is toward its belly down its right side: that way is (y, -x))
    if (over) {
      // past its chin or its tail there is only the way back to the end of it
      const out = Math.max(0, far - r);
      to.off.set((x / far) * out, (y / far) * out, over).normalize();
      to.deep = -Math.hypot(out, over);
    } else {
      const lean = Math.hypot(1, along, round);
      to.off.set((x - y * round) / far, (y + x * round) / far, -along).divideScalar(lean);
      to.deep = (r - far) / lean;
    }
    to.off.applyQuaternion(_q);
    // the fin on its back has sides of its own
    const fin = finned(z, x, y);
    if (fin > -12 && fin > to.deep) {
      to.deep = fin;
      to.off.set(Math.sign(x) || 1, 0, 0).applyQuaternion(_q);
    }
    to.bone = way;
    return to;
  }
}
export interface Near {
  z: number;
  x: number;
  y: number;
  deep: number;
  bone: number;
  /** Straight off its skin there. */
  readonly off: THREE.Vector3;
}
const _ups = Array.from({ length: BONES }, () => V()),
  _a = V(),
  _b = V(),
  _c = V(),
  _x = V(),
  _y = V(),
  _z = V(),
  _q = new THREE.Quaternion(),
  _r = new THREE.Quaternion(),
  _m = new THREE.Matrix4();
