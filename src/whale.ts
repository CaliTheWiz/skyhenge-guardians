/* SKYHENGE GUARDIANS / whale.ts
   What the Void Whale does. Its head goes where it likes, over a world or under that world's clouds, and the rest of it follows through the
   same places, so it bends the way anything that long has to. Under the clouds it is a shadow; where it comes out it takes the clouds with it.
   What it looks like is in leviathan.ts. */
import * as THREE from 'three';
import { AIR, GL_AIR } from './air';
import { clamp, damp, lerp, rand, smooth } from './config';
import { BIG, BONES, CHIN, Leviathan, S, TAIL, girth } from './leviathan';
import { folds } from './stream';
import { TIME } from './textures';
import type { Airs } from './air';
import type { Orb } from './orbit';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** How far apart the places are that it remembers having been at, and how many of them it needs. */
const STRIDE = 24,
  KEPT = Math.ceil((CHIN - TAIL) / STRIDE) + 6;
/** The leap: how fast, how steep, how high over the height ships fly at, and how wide it turns up into it. Then how long that takes, how far ahead of a ship and
    how far off to the side it comes out, and how much it turns across the ship's way. */
const LEAP = { speed: 290, steep: 0.98, high: 820, bend: 500, wait: 2.3, gap: 980, aside: 260, turn: 0.5 } as const;
/** How deep under the height ships fly at it swims. */
const DEEP = 208,
  /** And how deep with its back out. */
  AFLOAT = -86;
/** `gulp` is at a ship with its mouth open, and `beside` along with one. */
type Doing = 'roam' | 'swim' | 'rise' | 'leap' | 'gulp' | 'beside';
/** The middle of its throat: how far behind its chin, and how far under its spine. */
const THROAT = { back: 25 * S, low: 4 * S } as const;

export class Whale {
  readonly root = new THREE.Group();
  readonly body = new Leviathan();
  /** Its head: straight up from the middle of the world, the way it goes along the ground, how high it is, and how steeply that rises. */
  readonly up = V(0, 1, 0);
  readonly way = V(1, 0, 0);
  high = -DEEP;
  steep = 0;
  speed = 90;
  /** Turned about its own length, and which way it spins when it leaps. */
  roll = 0;
  private spin = 1;
  /** How hard it is drawn down again, so that it always comes to the same height. */
  private fall = 20;
  doing: Doing = 'swim';
  /** The way it swims with its back out of the clouds: round a pole, which way about, and how far to the side of the plane that stands on, in radians. Without
      one it stays under them. */
  course: { pole: THREE.Vector3; sense: number; off: number } | null = null;
  pace = 90;
  /** How high its tail is held, in metres, how far it has turned over, in radians, and how loud it sings, 0 to 1. */
  lift = 0;
  turn = 0;
  song = 0;
  /** Opens its mouth for whoever comes, 0 to 1. */
  welcome = 0;
  /** How much of the way its back is out for good, 0 to 1. */
  private riding = 0;
  /** Seconds it has been at it. */
  t = 0;
  /** How hard it swims, and where in a stroke it is. */
  private beat = 0;
  private stroke = 1;
  /** Where its head has been, the newest first, and how it was rolled there. */
  private readonly been = Array.from({ length: KEPT }, () => ({ p: V(), up: V(0, 1, 0), roll: 0 }));
  private gone = 0;
  readonly plume: Plume;
  /** How far out of the clouds each of its bones is, against the last time anyone looked. */
  private readonly out: number[] = Array.from({ length: BONES }, () => -99);
  private owed = 0;
  /** It comes through the top of the clouds: where, how hard, and whether on its way up. */
  onBurst: (p: THREE.Vector3, hard: number, rising: boolean) => void = () => {};
  /** The moment it makes up its mind to leap. */
  onCall: (p: THREE.Vector3) => void = () => {};

  constructor(
    /** The world it goes round. */
    public orb: Orb,
    private readonly airs: Airs,
  ) {
    this.plume = new Plume(orb.at, orb.R);
    this.root.add(this.body.root, this.plume.mesh);
  }
  get head() {
    return this.body.bones[BONES - 1];
  }
  /** Puts it down somewhere, swimming, as if it had been on its way there all the while. */
  put(up: THREE.Vector3, way: THREE.Vector3, high = -DEEP) {
    this.up.copy(up).normalize();
    this.way.copy(way).addScaledVector(this.up, -way.dot(this.up)).normalize();
    this.high = high;
    this.steep = this.roll = this.riding = 0;
    this.speed = 90;
    this.go('swim');
    const { been, orb } = this;
    been.forEach((b, i) => {
      const a = -((i * STRIDE) / (orb.R + high));
      b.p.copy(this.up).multiplyScalar(Math.cos(a)).addScaledVector(this.way, Math.sin(a)).multiplyScalar(orb.R + high).add(orb.at);
      b.roll = 0;
    });
    this.gone = 0;
    this.out.fill(-99);
    this.pose();
  }
  private go(doing: Doing) {
    this.doing = doing;
    this.t = 0;
  }
  /** Up out of the clouds from wherever it is, over a ship's head, and down into them again. */
  leap() {
    if (this.doing !== 'swim') return;
    this.go('rise');
    this.onCall(this.head);
  }
  /** Puts it where a leap that begins now comes up ahead of a ship, off to one `side`, and goes over the ship's way. */
  ahead(p: THREE.Vector3, v: THREE.Vector3, side: number) {
    this.spin = side;
    const { orb } = this,
      up = p.clone().sub(orb.at).normalize(),
      go = v.clone().addScaledVector(up, -v.dot(up)),
      // where it comes out of the clouds
      far = (go.length() * LEAP.wait + LEAP.gap) / orb.R,
      off = go.normalize().clone().cross(up).multiplyScalar(side),
      out = up.clone().multiplyScalar(Math.cos(far)).addScaledVector(go, Math.sin(far)).addScaledVector(off, LEAP.aside / orb.R).normalize(),
      way = go.multiplyScalar(Math.cos(far)).addScaledVector(up, -Math.sin(far)).applyAxisAngle(out, LEAP.turn * side),
      back = (-LEAP.bend * Math.sin(LEAP.steep)) / orb.R;
    way.addScaledVector(out, -way.dot(out)).normalize();
    this.put(out.clone().multiplyScalar(Math.cos(back)).addScaledVector(way, Math.sin(back)), way.multiplyScalar(Math.cos(back)).addScaledVector(out, -Math.sin(back)));
  }

  /** Up out of the clouds in front of a ship, facing it, with its mouth open. There is no way round it. */
  gulp(p: THREE.Vector3, v: THREE.Vector3) {
    const { orb } = this,
      up = p.clone().sub(orb.at).normalize(),
      go = v.clone().addScaledVector(up, -v.dot(up)).normalize(),
      far = 1150 / orb.R;
    this.put(up.clone().multiplyScalar(Math.cos(far)).addScaledVector(go, Math.sin(far)), up.multiplyScalar(Math.sin(far)).addScaledVector(go, -Math.cos(far)));
    this.prey.copy(p);
    this.go('gulp');
    this.onCall(this.head);
  }
  /** Where the ship is that it is after, or with. */
  readonly prey = V();
  /** Where the middle of its throat is. */
  throat(to: THREE.Vector3, q?: THREE.Quaternion) {
    return this.body.place(CHIN - THROAT.back, 0, -THROAT.low, to, q);
  }
  /** Out in open space: where its head is, where it is going, and which way its back is turned to. */
  readonly at = V();
  readonly to = V();
  readonly back = V(0, 1, 0);
  /** How fast it may turn, in radians a second. */
  nimble = 0.16;
  /** How fast it rolls, to turn its back where it is wanted. */
  wring = 0.35;
  /** How fast its jaw goes. */
  jaw = 1.8;
  /** Puts it out in space, headed that way, as if it had come from there. */
  float(at: THREE.Vector3, way: THREE.Vector3, back: THREE.Vector3) {
    this.at.copy(at);
    this.way.copy(way).normalize();
    this.back.copy(back).addScaledVector(this.way, -back.dot(this.way)).normalize();
    this.up.copy(this.back);
    this.roll = this.riding = this.gone = 0;
    this.go('roam');
    this.been.forEach((b, i) => {
      b.p.copy(at).addScaledVector(this.way, -i * STRIDE);
      b.up.copy(this.up);
      b.roll = 0;
    });
    this.pose();
  }
  /** Swims for `to`, bending no faster than it can, with its back coming round to where it should be. */
  private roam(dt: number) {
    const { way, up, at } = this;
    _a.subVectors(this.to, at).normalize();
    const off = way.angleTo(_a);
    if (off > 1e-3) {
      _b.crossVectors(way, _a).normalize();
      _q.setFromAxisAngle(_b, Math.min(off * 0.8, this.nimble) * dt);
      way.applyQuaternion(_q).normalize();
      up.applyQuaternion(_q);
    }
    _b.copy(this.back).addScaledVector(way, -this.back.dot(way));
    if (_b.lengthSq() > 0.02) up.lerp(_b.normalize(), 1 - Math.exp(-this.wring * dt));
    up.addScaledVector(way, -up.dot(way)).normalize();
    this.speed = damp(this.speed, this.pace, 0.9, dt);
    const step = this.speed * dt;
    at.addScaledVector(way, step);
    this.gone += step;
    while (this.gone > STRIDE) {
      this.gone -= STRIDE;
      const b = this.been.pop()!;
      b.p.copy(at).addScaledVector(way, -this.gone);
      b.up.copy(up);
      b.roll = this.roll;
      this.been.unshift(b);
    }
  }
  /** How far open its mouth should be out there, and where its fins should be. */
  readonly wants = { gape: 0.05, flap: 0.1, back: 0.25 };
  update(dt: number) {
    if (!this.root.visible || dt <= 0) return;
    this.t += dt;
    const { body } = this;
    let gape = 0.04 + 0.05 * Math.sin(this.beat * 0.4),
      flap = 0.16 * Math.sin(this.beat * 0.5),
      back = 0.25,
      stroke = 1;
    if (this.doing === 'roam') ({ gape, flap, back } = this.wants);
    else if (this.doing === 'swim') {
      this.speed = damp(this.speed, this.pace, 1.4, dt);
      this.steep = damp(this.steep, clamp(((this.course ? AFLOAT : -DEEP) - this.high) / 260, -0.5, 0.42), 1.5, dt);
      if (this.course) this.steer(this.course, dt);
      this.roll = damp(this.roll, 0, 0.9, dt);
      if (this.turn) flap = 0.1;
    } else if (this.doing === 'gulp') {
      // at it, wherever it goes, and slower the nearer it is
      _a.subVectors(this.prey, this.orb.at);
      const high = _a.length() - this.orb.R + THROAT.low;
      _a.addScaledVector(this.up, -_a.dot(this.up));
      const far = _a.length();
      this.bear(_a.normalize(), 0.55, dt);
      this.speed = damp(this.speed, 150 + 90 * smooth(3, 9, this.t), 1.4, dt);
      this.steep = damp(this.steep, clamp((high - this.high) / Math.max(160, far * 0.55), -0.6, 0.75), 2.2, dt);
      this.roll = damp(this.roll, 0, 0.9, dt);
      gape = smooth(0.2, 2.6, this.t);
      flap = 0.35;
      back = 0.1;
      stroke = 0.7;
    } else if (this.doing === 'beside') {
      // over and a little ahead of a ship that goes round the same thing, so that all of it can be seen from there
      _a.subVectors(this.prey, this.orb.at);
      const high = _a.length() - this.orb.R;
      this.speed = damp(this.speed, this.pace, 1.6, dt);
      this.steep = damp(this.steep, clamp((high + 210 - this.high) / 300, -0.5, 0.7), 1.2, dt);
      this.roll = damp(this.roll, 0.35 * Math.sin(this.t * 0.4), 0.9, dt);
      flap = 0.3 * Math.sin(this.t * 0.9);
      back = 0.3;
      stroke = 1.3;
    } else if (this.doing === 'rise') {
      // down a little, and then up with all it has
      this.speed = damp(this.speed, LEAP.speed, 1.6, dt);
      this.steep = Math.min(LEAP.steep, this.steep + (this.speed / LEAP.bend) * dt);
      stroke = 1.7;
      // on its back by the time it is out, and right round before it is under again
      this.roll = this.spin * 2.5 * smooth(0.1, LEAP.wait + 0.6, this.t);
      back = 0.9;
      if (this.steep >= LEAP.steep && this.high > -10) {
        this.go('leap');
        this.fall = (this.speed * Math.sin(this.steep)) ** 2 / 2 / LEAP.high;
      }
    } else {
      const along = Math.cos(this.steep) * this.speed,
        climb = Math.sin(this.steep) * this.speed - this.fall * dt;
      this.steep = Math.max(-0.95, Math.atan2(climb, along));
      this.speed = Math.hypot(along, climb);
      this.roll = damp(this.roll, this.spin * (2.5 + (Math.PI * 2 - 2.5) * smooth(1.5, 9.5, this.t)), 1.6, dt);
      stroke = 0.35;
      gape = 0.05 + 0.4 * smooth(0.3, 2, this.t) * smooth(7, 4, this.t);
      flap = 0.75 * smooth(0.4, 3, this.t) - 0.5 * smooth(4.5, 8, this.t);
      back = -0.15;
      if (this.high < -DEEP * 0.75) {
        this.go('swim');
        this.roll -= this.spin * Math.PI * 2;
        for (const b of this.been) b.roll -= this.spin * Math.PI * 2;
      }
    }
    gape = Math.max(gape, this.song * 0.62, this.doing === 'swim' ? this.welcome : 0);
    body.song = this.song;
    this.riding = damp(this.riding, this.course && this.doing === 'swim' && this.high > -140 ? 1 : 0, 0.9, dt);
    this.stroke = damp(this.stroke, stroke, 1.4, dt);
    this.beat += dt * (0.7 + this.speed / 190);
    if (this.doing === 'roam') {
      this.roam(dt);
      this.limber(dt, gape, flap, back);
      return;
    }
    // on along the world
    const step = this.speed * dt,
      a = (Math.cos(this.steep) * step) / (this.orb.R + this.high),
      c = Math.cos(a),
      s = Math.sin(a);
    this.high += Math.sin(this.steep) * step;
    _a.copy(this.up);
    this.up.multiplyScalar(c).addScaledVector(this.way, s).normalize();
    this.way.multiplyScalar(c).addScaledVector(_a, -s).normalize();
    this.gone += step;
    while (this.gone > STRIDE) {
      this.gone -= STRIDE;
      const b = this.been.pop()!;
      b.p.copy(this.up).multiplyScalar(this.orb.R + this.high).add(this.orb.at);
      b.roll = this.roll;
      this.been.unshift(b);
    }
    this.limber(dt, gape, flap, back);
    this.tear(dt);
  }
  /** Its mouth and its fins, and all of it laid out. */
  private limber(dt: number, gape: number, flap: number, back: number) {
    const { body } = this,
      { fins } = body;
    body.gape = damp(body.gape, gape, this.jaw, dt);
    flap += body.gape * 0.6; // clear of its throat, which swells to where they hang
    fins.x = damp(fins.x, flap, 1.6, dt);
    fins.y = damp(fins.y, back, 1.6, dt);
    fins.z = damp(fins.z, flap, 1.4, dt);
    fins.w = damp(fins.w, back, 1.4, dt);
    this.pose();
  }
  /** Turns to go `to`, which lies along the ground, no faster than `most` radians a second. */
  bear(to: THREE.Vector3, most: number, dt: number) {
    const { up, way } = this,
      a = Math.atan2(_c.crossVectors(way, to).dot(up), way.dot(to));
    way.applyAxisAngle(up, clamp(a * 1.6, -most, most) * dt);
  }
  /** Goes along with a ship. */
  beside() {
    this.course = null;
    this.go('beside');
  }
  /** Bends the way it goes toward the way round. */
  private steer({ pole, sense, off }: NonNullable<Whale['course']>, dt: number) {
    const { up, way } = this;
    _a.crossVectors(pole, up).multiplyScalar(sense).normalize(); // along
    _b.copy(pole).addScaledVector(up, -pole.dot(up)).normalize(); // and across
    _a.addScaledVector(_b, clamp((off - Math.asin(clamp(up.dot(pole), -1, 1))) * 3, -1.2, 1.2)).normalize();
    const a = Math.atan2(_c.crossVectors(way, _a).dot(up), way.dot(_a));
    way.applyAxisAngle(up, clamp(a * 0.6, -0.17, 0.17) * dt);
  }
  /** Lays its spine through where its head has been. */
  private pose() {
    const { body, been, orb } = this,
      { bones, ways } = body,
      rolls = _rolls;
    bones.forEach((b, i) => {
      const k = i / (BONES - 1),
        d = (1 - k) * (CHIN - TAIL),
        x = Math.max(0, d - this.gone) / STRIDE,
        j = Math.min(KEPT - 2, Math.floor(x));
      const free = this.doing === 'roam';
      if (d < this.gone) (free ? b.copy(this.at) : b.copy(this.up).multiplyScalar(orb.R + this.high).add(orb.at)).lerp(been[0].p, d / Math.max(1e-3, this.gone));
      else b.lerpVectors(been[j].p, been[j + 1].p, Math.min(1, x - j));
      rolls[i] = lerp(d < this.gone ? this.roll : been[j].roll, this.roll, 0.45);
      // it swims from the middle back, with all of its tail; and with its back out it carries its head high, so that there is a whale ahead of whoever flies along it
      const swing = this.stroke * (5 + 72 * (1 - k) ** 2) * Math.sin(this.beat - (1 - k) * 4.4) + this.riding * (42 * Math.sin(this.beat * 0.8 - (1 - k) * 6.6) + 135 * smooth(0.55, 1, k));
      const over = _ups[i];
      if (free) over.copy(been[j].up);
      else over.subVectors(b, orb.at).normalize();
      b.addScaledVector(over, (free ? BIG * 0.4 : 1) * swing + this.lift * Math.max(0, 1 - i / 8) ** 1.3 * 1.25);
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
      _a.copy(_ups[i]).applyAxisAngle(_z, rolls[i] + this.turn);
      _x.crossVectors(_a, _z).normalize();
      ways[i].setFromRotationMatrix(_m.makeBasis(_x, _y.crossVectors(_z, _x), _z));
    });
    body.lay();
  }
  /** What it does to the clouds where it goes through the top of them. */
  private tear(dt: number) {
    const { body, airs, plume, orb } = this;
    let most = 0;
    plume.settle();
    body.bones.forEach((b, i) => {
      const up = _a.subVectors(b, orb.at),
        high = up.length() - orb.R,
        was = this.out[i],
        now = high + 30;
      up.normalize();
      this.out[i] = now;
      if (was === -99) return;
      const g = girth(TAIL + (i / (BONES - 1)) * (CHIN - TAIL)),
        big = Math.max(g.side, g.over),
        rate = (now - was) / dt;
      if (i === BONES - 1 && was < 0 !== now < 0) {
        this.onBurst(b, 1, now > 0);
        airs.volume.wakes.hole(b, 130, 300);
        for (let n = 0; n < 20; n++) plume.puff(b, up, this.way, 74 * BIG, now > 0 ? 1 : 0.6);
      } else if (i && Math.abs(now) < big * 0.9 && Math.abs(rate) > 12) {
        // it streams off its sides all the while it goes through
        this.owed += dt * 6 * (big / 60 / BIG);
        for (; this.owed > 1; this.owed--) plume.puff(b, up, this.way, big * 1.05, clamp(Math.abs(rate) / 90, 0.25, 0.8));
        if (big > most) {
          most = big;
          airs.volume.wakes.plough('whale', b, 90, big * 1.3);
        }
      }
    });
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
    this.body.place(z, 0, 0, _c, _q);
    _b.subVectors(p, _c).applyQuaternion(_r.copy(_q).invert());
    const g = girth(z),
      h = _b.y > 0 ? g.over : g.under,
      k = Math.hypot(_b.x / g.side, _b.y / h);
    to.z = z;
    to.x = _b.x;
    to.y = _b.y;
    to.off.set(_b.x / g.side ** 2, _b.y / h ** 2, 0).normalize().applyQuaternion(_q);
    to.deep = (1 - k) * lerp(g.side, h, Math.abs(_b.y) / (Math.hypot(_b.x, _b.y) || 1)) - Math.abs(_b.z);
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
const _rolls: number[] = [],
  _ups = Array.from({ length: BONES }, () => V()),
  _a = V(),
  _b = V(),
  _c = V(),
  _x = V(),
  _y = V(),
  _z = V(),
  _q = new THREE.Quaternion(),
  _r = new THREE.Quaternion(),
  _m = new THREE.Matrix4();

/** Cloud in lumps as big as houses, thrown up by something larger, that hangs and sinks back. */
const LUMPS = 130;
class Plume {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly from = new THREE.InstancedBufferAttribute(new Float32Array(LUMPS * 4).fill(-99), 4);
  private readonly go = new THREE.InstancedBufferAttribute(new Float32Array(LUMPS * 4), 4);
  private readonly look = new THREE.InstancedBufferAttribute(new Float32Array(LUMPS * 2), 2);
  private next = 0;
  private until = 0;
  constructor(
    private readonly world: THREE.Vector3,
    /** How far from its middle ships fly. */
    private readonly at: number,
  ) {
    const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2, 2) as unknown as THREE.InstancedBufferGeometry);
    g.setAttribute('aFrom', this.from);
    g.setAttribute('aGo', this.go);
    g.setAttribute('aLook', this.look);
    g.instanceCount = LUMPS;
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { ...AIR, uTime: TIME, uFolds: { value: folds() }, uWorld: { value: world } },
        vertexShader: /* glsl */ `
          attribute vec4 aFrom, aGo; attribute vec2 aLook; uniform float uTime; uniform vec3 uWorld; varying vec2 vP; varying vec4 vHow; varying vec3 vW, vMid;
          void main(){
            float t = uTime - aFrom.w, k = t / aGo.w; vP = position.xy; vHow = vec4(k, aLook.y, 0., 0.);
            if (k < 0. || k > 1.) { gl_Position = vec4(0., 0., 2., 1.); return; }
            // thrown, held up by the air and drawn down again
            vec3 up = normalize(aFrom.xyz - uWorld), c = aFrom.xyz + aGo.xyz * (1. - exp(-t * .55)) / .55 - up * 4.5 * t * t; float s = aLook.x * (.45 + 1.15 * sqrt(k));
            vec4 m = viewMatrix * vec4(c, 1.); m.xy += position.xy * s; vMid = c; vW = (inverse(viewMatrix) * m).xyz;
            vHow.z = smoothstep(s * .3, s * 1.6, -m.z); vHow.w = s; gl_Position = projectionMatrix * m;
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP; varying vec4 vHow; varying vec3 vW, vMid; uniform float uTime; uniform sampler2D uFolds; ${GL_AIR}
          void main(){
            float r = length(vP); if (r > 1.) discard;
            vec2 q = vP * .24 + vHow.y * 7.; float n = texture2D(uFolds, q + uTime * .004).g * .42 + texture2D(uFolds, q * 1.7 - uTime * .006).b * .3 + texture2D(uFolds, q * 2.9).a * .18 + texture2D(uFolds, q * 6.7).a * .1;
            float a = smoothstep(.16, .5, (1. - r * r) * .72 + (n - .5) * 1.15 - .3 * vHow.x) * smoothstep(0., .05, vHow.x) * smoothstep(1., .55, vHow.x) * vHow.z; if (a < .01) discard;
            // round enough for the sun to have a side of it
            vec3 V = normalize(cameraPosition - vMid), y = normalize(vW - vMid + 1e-4), N = normalize(y * r * 1.1 + V * sqrt(max(0., 1. - r * r)) + (n - .5) * .8); vec3 up = normalize(vMid - uAt.xyz);
            float s = dot(up, uSun), l = clamp(.5 + .55 * dot(N, uSun) + (n - .5) * .7, 0., 1.);
            gl_FragColor = vec4(misty(cloud(l * l, s) * 1.02, vMid), a * .8);
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }
  /** One lump off the top of the clouds round something `wide` to either side at `p`, thrown up and out and a little on. */
  puff(p: THREE.Vector3, up: THREE.Vector3, on: THREE.Vector3, wide: number, hard: number) {
    const a = rand(Math.PI * 2);
    _x.crossVectors(up, on).normalize();
    _y.copy(_x).multiplyScalar(Math.cos(a)).addScaledVector(on, Math.sin(a));
    const low = _z.subVectors(p, this.world).length() - this.at + 30,
      from = _z.copy(p).addScaledVector(_y, wide).addScaledVector(up, -low);
    this.set(from, _y.multiplyScalar(rand(30, 90) * hard).addScaledVector(up, rand(6, 46) * hard).addScaledVector(on, 14), rand(2.6, 5), wide * rand(0.16, 0.36));
  }
  private set(p: THREE.Vector3, v: THREE.Vector3, life: number, size: number) {
    const i = this.next++ % LUMPS;
    this.from.setXYZW(i, p.x, p.y, p.z, TIME.value);
    this.go.setXYZW(i, v.x, v.y, v.z, life);
    this.look.setXY(i, size, Math.random());
    this.from.needsUpdate = this.go.needsUpdate = this.look.needsUpdate = true;
    this.until = Math.max(this.until, TIME.value + life);
    this.mesh.visible = true;
  }
  /** Nothing is drawn once the last of it is gone. */
  settle() {
    this.mesh.visible = TIME.value < this.until;
  }
}
