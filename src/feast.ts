/* SKYHENGE GUARDIANS / feast.ts
   How the Void Whale is first seen. It comes up out of the dark under a whole world with its mouth open, and closes it round that world. Everything that hung in the
   air there is drawn in too, a stone at a time. Then the rest of it goes by, which takes a while. */
import * as THREE from 'three';
import { clamp, damp, lerp, rand, smooth } from './config';
import { CHIN, S } from './leviathan';
import { TIME } from './textures';
import type { Orb } from './orbit';
import { Sunder } from './sunder';
import type { Whale } from './whale';
import type { world as look } from './orbs';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** How far under a world it is when anybody first sees it, how fast it comes, and where along its body the world is when it begins to shut its mouth, when that takes hold of
    the world, and where that ends up; and how far under its spine that is. */
const FROM = 4300,
  TEAR = 1500,
  PACE = 520,
  SHUT = 28 * S,
  GRIP = 19 * S,
  DOWN = -6 * S,
  LOW = 7 * S;
interface Bit {
  readonly im: THREE.InstancedMesh;
  readonly i: number;
  readonly m: THREE.Matrix4;
  /** The lump it is part of: what stands together goes together, a stone with the letters on it. */
  readonly lump: Lump;
}
interface Lump {
  readonly at: THREE.Vector3;
  readonly to: THREE.Matrix4;
  readonly spin: THREE.Vector3;
  /** Seconds from the first pull to when it lets go, and how long it takes to get there. */
  readonly wait: number;
  readonly takes: number;
  /** Where it drifts off to, if it isn't swallowed. */
  readonly off: THREE.Vector3 | null;
}

export class Feast {
  /** Seconds since it set out, below 0 when there is none, and whether the world is gone. */
  t = -1;
  eaten = false;
  private held = -1;
  private readonly bits: Bit[] = [];
  private readonly lumps: Lump[] = [];
  private readonly touched = new Set<THREE.InstancedMesh>();
  private readonly rise = V();
  private readonly toShip = V();
  /** The world in pieces. */
  readonly sunder: Sunder;
  private readonly dust: THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** It calls, and it shuts its mouth. */
  onCall: () => void = () => {};
  onCrack: (at: THREE.Vector3) => void = () => {};
  onBite: (at: THREE.Vector3) => void = () => {};

  constructor(
    root: THREE.Object3D,
    private readonly whale: Whale,
    private readonly world: ReturnType<typeof look>,
    glow: THREE.Vector3,
    air: THREE.Vector3,
    private readonly orb: Orb,
  ) {
    this.home = orb.at.clone();
    const m = new THREE.Matrix4();
    root.traverse(o => {
      const im = o as THREE.InstancedMesh;
      if (!im.isInstancedMesh) return;
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, m);
        const at = V(),
          q = new THREE.Quaternion(),
          size = V();
        m.decompose(at, q, size);
        const d = at.distanceTo(this.home);
        if (d > orb.R + 520 || size.x < 0.01) continue;
        let lump = this.lumps.find(l => l.at.distanceToSquared(at) < 48 * 48);
        if (!lump)
          this.lumps.push(
            (lump = { at, to: new THREE.Matrix4(), spin: V(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(), wait: rand(0, 1.6), takes: rand(1.7, 2.9), off: this.lumps.length % 5 < 2 ? V().subVectors(at, this.home).setLength(orb.R * rand(1.6, 3.4)).add(V(rand(-90, 90), rand(-160, 160), rand(-90, 90))) : null }),
          );
        this.bits.push({ im, i, m: m.clone(), lump });
        this.touched.add(im);
      }
    });
    for (const im of this.touched) im.frustumCulled = false;
    this.dust = this.streaks();
    this.sunder = new Sunder(this.home, orb.R, world.skin, glow, air);
    root.add(this.dust, this.sunder.root);
  }
  /** Air and dust, drawn into its mouth from all round. */
  private streaks() {
    const n = 700,
      own = new Float32Array(n * 2 * 4);
    for (let i = 0; i < n; i++) {
      const v = V(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(),
        k = Math.random();
      own.set([v.x, v.y, v.z, k, v.x, v.y, v.z, k + 2], i * 8);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    g.setAttribute('own', new THREE.BufferAttribute(own, 4));
    const l = new THREE.LineSegments(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: TIME, uTo: { value: V() }, uK: { value: 0 } },
        vertexShader: 'attribute vec4 own; uniform float uTime, uK; uniform vec3 uTo; varying vec3 vC; void main(){ float tail = step(1.5, own.w), k = fract(own.w + uTime * .42), r = 1650. * pow(1. - k, 1.7) + tail * 90. * (.3 + k); float a = 2.4 * k; vec3 d = own.xyz; d.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * d.xz; vC = mix(vec3(.5, .35, 1.7), vec3(2.8, 1.7, .7), k) * smoothstep(0., .3, k) * smoothstep(1., .85, k) * (1. - tail) * uK; gl_Position = projectionMatrix * viewMatrix * vec4(uTo + d * r, 1.); }',
        fragmentShader: 'varying vec3 vC; void main(){ gl_FragColor = vec4(vC, 1.); }',
      }),
    );
    l.frustumCulled = l.visible = false;
    l.renderOrder = 5;
    return l;
  }
  /** The world has gone for good, and only what was left of it is there. */
  gone = false;
  /** Everything back where it was, or, with `gone`, as it is once the world has been eaten. */
  clear(gone = false) {
    this.gone = gone;
    this.lining = -1;
    this.turned = false;
    this.t = this.held = -1;
    this.pulled = 0;
    this.near = 1e9;
    this.coming = false;
    this.eaten = false;
    this.dust.visible = false;
    this.whale.body.meal.y = 0;
    (this.orb.at as THREE.Vector3).copy(this.home);
    this.torn = -1;
    if (gone) {
      this.leave();
      return;
    }
    this.sunder.root.visible = false;
    this.world.root.visible = this.world.ball.visible = true;
    this.world.thin(1);
    for (const b of this.bits) b.im.setMatrixAt(b.i, b.m);
    for (const im of this.touched) im.instanceMatrix.needsUpdate = true;
  }
  /** Nothing is there to be pulled by any more, only a field of broken ground. */
  private leave() {
    this.gone = true;
    this.world.root.visible = false;
    if (this.orb.at.distanceTo(this.home) < 1) (this.orb.at as THREE.Vector3).y -= 1e6;
    this.sunder.show(600, this.home, _a.set(0, 1, 0), 1);
    this.scatter(14, this.home);
  }
  /** How long the world has been coming apart, or -1. */
  torn = -1;
  readonly home: THREE.Vector3;
  /** It has been told to come, and swims off into the dark to do so: seconds since then, or -1. */
  private lining = -1;
  private readonly lean = V();
  get on() {
    return this.lining >= 0 || this.t >= 0;
  }
  /** It leaves off what it was at. There is a world to eat, or, once that has gone, only whoever is at `p`. */
  call(p: THREE.Vector3) {
    const { whale } = this;
    this.clear(this.gone);
    if (this.gone) {
      this.t = 0;
      this.eaten = true;
      this.pulled = 14;
      this.held = 9;
      this.loop = [];
      this.rise.copy(whale.up);
      this.onCall();
      return;
    }
    this.lining = 0;
    // it comes from the side it is on, straight across the ship's view
    const v = this.toShip.subVectors(p, this.home).normalize(),
      a = this.rise.subVectors(this.home, whale.at);
    a.addScaledVector(v, -a.dot(v));
    if (a.length() < 400) a.crossVectors(v, whale.way);
    a.normalize();
    this.lean.crossVectors(a, v).multiplyScalar(0.94 * this.side).addScaledVector(v, -0.34).normalize();
    this.onCall();
  }
  /** Out, round, and in under the world with its mouth still shut. */
  private line(dt: number, p: THREE.Vector3) {
    const { whale, rise, home, lean } = this;
    this.lining += dt;
    const far = _a.subVectors(home, whale.at).dot(rise), // how far under it is
      off = _b.subVectors(whale.at, home).addScaledVector(rise, far).addScaledVector(lean, -LOW).length(),
      out = this.lining < 24 && !this.turned;
    whale.jaw = 1.2;
    whale.wants.gape = 0.05;
    whale.wants.flap = 0.25 * Math.sin(this.lining * 0.8);
    whale.wants.back = 0.4;
    whale.wring = 0.6;
    if (out) {
      whale.pace = far > 5200 ? 500 : 1250;
      whale.nimble = damp(whale.nimble, 0.75, 1.5, dt);
      whale.to.copy(home).addScaledVector(rise, -9000).addScaledVector(lean, 2200);
      whale.back.copy(whale.up);
      if (far > 5200 && (this.watched || this.lining > 22)) this.turned = true;
      return;
    }
    whale.nimble = damp(whale.nimble, 0.95, 1, dt);
    whale.pace = whale.way.dot(rise) < 0.6 ? 1050 : far > 5200 ? 1250 : 900;
    whale.to.copy(home).addScaledVector(lean, LOW).addScaledVector(rise, -Math.max(0, far * 0.62 - 400));
    whale.back.copy(lean);
    if (far < 4300 && far > 2600 && off < 420 && whale.way.dot(rise) > 0.985) this.begin(p, null);
    // it has missed, and nobody saw: far away it is put right
    else if ((far < 2600 && whale.way.dot(rise) > 0) || this.lining > 40) this.begin(p, rise);
  }
  private turned = false;
  /** Whether anybody can see that world from where they are. It waits a while for that. */
  watched = false;
  /** It sets out, so as to be seen from the side by a ship at `p`: from where it is, or put there if it is given which way is up for it. */
  begin(p: THREE.Vector3, up: THREE.Vector3 | null) {
    if (up) this.clear();
    this.lining = -1;
    this.t = 0;
    const { whale } = this,
      v = this.toShip.subVectors(p, this.home).normalize(),
      a = this.rise;
    if (up) a.copy(up);
    a.addScaledVector(v, -a.dot(v)).normalize();
    const back = V().crossVectors(a, v).multiplyScalar(0.94 * this.side).addScaledVector(v, -0.34).normalize();
    if (up) {
      a.addScaledVector(v, -0.06).normalize();
      back.addScaledVector(a, -back.dot(a)).normalize();
      whale.speed = PACE;
      whale.float(V().copy(this.home).addScaledVector(back, LOW).addScaledVector(a, -FROM), a, back);
    } else {
      a.copy(whale.way);
      back.copy(this.lean).addScaledVector(a, -this.lean.dot(a)).normalize();
    }
    whale.pace = PACE;
    whale.nimble = 0.05;
    whale.wring = 0.35;
    whale.to.copy(this.home).addScaledVector(back, LOW).addScaledVector(a, 30000);
    whale.back.copy(back);
    // over backwards and round in front of its own tail
    const way = (s: number, r: number, t: number) => V().copy(this.home).addScaledVector(back, s).addScaledVector(a, r).addScaledVector(v, t);
    this.loop = [way(1500, 3300, 100), way(2700, 2100, 500), way(2100, 700, 1100)];
    whale.wants.gape = 0.05;
    whale.wants.flap = -0.25;
    whale.wants.back = 0.7;
    if (up) this.onCall();
  }
  update(dt: number, ship: THREE.Vector3) {
    if (this.lining >= 0) this.line(dt, ship);
    if (this.t < 0) return;
    this.t += dt;
    const { whale, orb, world } = this,
      { body, wants } = whale,
      at = this.home,
      z = CHIN + _a.subVectors(at, whale.at).dot(whale.way);
    if (this.held < 0) {
      wants.gape = z > CHIN + 2300 ? 0.05 : z > SHUT ? 1 : 0;
      whale.jaw = z > SHUT ? 1.5 : 1.9;
      wants.flap = z > CHIN + 900 ? -0.25 : 0.55;
      if (z < SHUT) {
        // its throat gives before its mouth is shut, and what is in it is squeezed
        const k = smooth(0.95, 0.35, body.gape);
        body.meal.set(z, 0.75 * k, 11 * S);
      }
      if (z < GRIP) {
        this.held = 0;
        this.onBite(at);
      }
    } else {
      // it goes down with the world in its throat
      this.held += dt;
      const k = smooth(0, 4.6, this.held);
      wants.gape = 0.12 * smooth(6, 2, this.held);
      body.meal.set(lerp(GRIP, DOWN, k), lerp(0.75, 0.55, k) * smooth(6, 3, this.held), 11 * S);
      if (!this.eaten) {
        if (this.held > 1.8) {
          this.eaten = this.gone = true;
          world.root.visible = false;
        }
      }
      if (this.held > 1.2) this.turn(dt, ship);
    }
    // the world comes apart before the mouth is even round it, from below up, and goes down in pieces
    whale.body.place(13 * S, 0, -5 * S, _c);
    if (this.torn < 0 && z < CHIN + TEAR) {
      this.torn = 0;
      this.big = world.ball.scale.x;
      (orb.at as THREE.Vector3).y -= 1e6; // nothing is there to be pulled by any more
      this.onCrack(at);
    }
    if (this.torn >= 0) {
      this.torn += dt;
      world.ball.visible = false;
      world.thin(smooth(2.5, 0, this.torn));
      this.sunder.show(this.torn, _c, this.rise, this.big);
    }
    // what hung about it goes in as well
    const pull = smooth(CHIN + 1500, CHIN + 100, z) * (this.held < 0 ? 1 : smooth(4.5, 2.5, this.held));
    this.dust.visible = pull > 0.01;
    this.dust.material.uniforms.uK.value = pull;
    this.dust.material.uniforms.uTo.value.copy(_c);
    if (z > CHIN + 1500 && this.held < 0) return;
    this.pulled += dt;
    if (this.pulled < 14) this.scatter(this.pulled, _c);
  }
  /** What hung about the world, so many seconds after the pull began, with what is not left there going to `to`. */
  private scatter(t: number, to: THREE.Vector3) {
    for (const l of this.lumps) {
      const k = clamp((t - l.wait) / l.takes, 0, 1),
        e = k * k * (0.35 + 0.65 * k),
        // knocked aside and left to turn there, or gone
        o = 1 - Math.exp(-Math.max(0, t - l.wait) * 0.42) * (1 - smooth(10, 14, t));
      if (l.off) _b.copy(l.at).lerp(_a.addVectors(this.home, l.off), o);
      else _b.lerpVectors(l.at, to, e);
      _q.setFromAxisAngle(l.spin, l.off ? 1.6 * o : 5 * k * k);
      l.to.compose(_b, _q, _d.setScalar(l.off ? 1 : k < 1 ? 1 - 0.5 * e : 1e-3)).multiply(_m.makeTranslation(-l.at.x, -l.at.y, -l.at.z));
    }
    for (const b of this.bits) b.im.setMatrixAt(b.i, _m.multiplyMatrices(b.lump.to, b.m));
    for (const im of this.touched) im.instanceMatrix.needsUpdate = true;
  }
  private big = 1;
  private pulled = 0;
  /** Then it comes round for whoever was watching. `near` is how far along it they are by then: under 30 of its measures they are in its mouth. */
  near = 1e9;
  coming = false;
  private loop: THREE.Vector3[] = [];
  /** To which side of whoever watches its back is. */
  side = 1;
  private turn(dt: number, ship: THREE.Vector3) {
    const { whale } = this,
      { wants } = whale;
    _d.subVectors(ship, whale.at);
    this.near = CHIN + _d.dot(whale.way);
    const round = this.loop[0];
    if (round) {
      whale.to.copy(round);
      whale.back.copy(whale.up);
      whale.pace = 950;
      whale.nimble = damp(whale.nimble, 0.95, 1.2, dt);
      wants.flap = 0.3 * Math.sin(this.held * 0.8);
      wants.back = 0.3;
      if (_a.subVectors(round, whale.at).dot(whale.way) < 350) this.loop.shift();
      return;
    }
    const off = whale.way.angleTo(_d);
    whale.nimble = damp(whale.nimble, off > 0.5 ? 0.6 : 0.95, 0.9, dt);
    whale.wring = 1.1;
    whale.pace = this.near < CHIN + 1500 && off < 0.6 ? 460 : 1000;
    whale.to.copy(ship).addScaledVector(whale.up, LOW);
    whale.back.copy(this.rise);
    wants.flap = off > 0.5 ? 0.3 * Math.sin(this.held * 0.8) : -0.2;
    wants.back = off > 0.5 ? 0.3 : 0.7;
    // its breath draws in whoever is before it
    if (this.near < CHIN + 1100 && this.near > 24 * S && off < 1) {
      _a.copy(whale.at).addScaledVector(whale.way, this.near - CHIN).addScaledVector(whale.up, -LOW).sub(ship);
      ship.addScaledVector(_a, Math.min(1.2, 25 / Math.max(1, _a.length())) * dt);
    }
    if (off < 0.7 && this.near < CHIN + 1900) this.coming = true;
    if (this.coming) {
      whale.jaw = 1.6;
      wants.gape = this.near < 24 * S ? 0 : 1;
      wants.flap = -0.2;
      whale.pace = 420;
      if (this.near < CHIN + 100) whale.to.copy(whale.at).addScaledVector(whale.way, 1000);
    }
  }
}
const _a = V(),
  _b = V(),
  _c = V(),
  _d = V(),
  _q = new THREE.Quaternion(),
  _m = new THREE.Matrix4();
