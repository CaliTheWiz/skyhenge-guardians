/* SKYHENGE GUARDIANS / feast.ts
   How the Void Whale eats. It swims round and under a whole world, comes up with its mouth open, and closes it round that world. Everything that hung in the air there is
   drawn in too, a stone at a time. Then the rest of it goes by, which takes a while, and it swims round to whoever was watching. It is never put anywhere, and nobody is
   pulled by anything they can't see: what draws a ship in draws stones and dust in with it. */
import * as THREE from 'three';
import { clamp, lerp, rand, smooth } from './config';
import { CHIN, S } from './leviathan';
import type { Orb } from './orbit';
import { LIT, Sunder } from './sunder';
import { SUN, TIME } from './textures';
import { swim } from './swim';
import type { End } from './swim';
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
  LOW = 7 * S,
  OPENS = 2300, // how far off whoever it comes for it opens its mouth
  IN = 23 * S; // and how far along it they are gone: a little before its throat, which is as far as it draws anything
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
  /** The world in pieces. */
  readonly sunder: Sunder;
  private readonly dust: THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly stones: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** It calls, and it shuts its mouth. */
  onCall: () => void = () => {};
  onCrack: (at: THREE.Vector3) => void = () => {};
  onBite: (at: THREE.Vector3) => void = () => {};
  /** It has found whoever it was looking for, and opens its mouth. */
  onFind: () => void = () => {};

  constructor(
    root: THREE.Object3D,
    private readonly whale: Whale,
    private readonly world: ReturnType<typeof look>,
    glow: THREE.Vector3,
    air: THREE.Vector3,
    private readonly orb: Orb,
    /** The other world, which it has to go round. */
    private readonly wall: Orb,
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
    this.stones = this.torrent(glow);
    root.add(this.dust, this.stones, this.sunder.root);
  }
  /** Air and dust, drawn into its mouth from all round. */
  private streaks() {
    const n = 1100,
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
        uniforms: { uTime: TIME, uTo: { value: V() }, uWay: { value: V() }, uK: { value: 0 }, uFar: { value: 1650 } },
        vertexShader: 'attribute vec4 own; uniform float uTime, uK, uFar; uniform vec3 uTo, uWay; varying vec3 vC; void main(){ float tail = step(1.5, own.w), k = fract(own.w + uTime * .42), r = uFar * (pow(1. - k, 1.7) + tail * (.055 + length(uWay) * .04) * (.3 + k)); float a = 2.4 * k; vec3 d = own.xyz; d.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * d.xz; d = normalize(d + uWay * (1.15 + step(.35, fract(own.w * 37.)) * 5. + max(0., -dot(d, uWay)) * 2.)); /* a mouth draws from before it, and not through its own head */ vC = mix(vec3(.8, .6, 2.2), vec3(2.8, 1.7, .7), k) * smoothstep(0., .2, k) * smoothstep(1., .85, k) * (1. - tail) * uK * (1. - .75 * length(uWay) * smoothstep(.45, .8, k)); gl_Position = projectionMatrix * viewMatrix * vec4(uTo + d * r, 1.); }',
        fragmentShader: 'varying vec3 vC; void main(){ gl_FragColor = vec4(vC, 1.); }',
      }),
    );
    l.frustumCulled = l.visible = false;
    l.renderOrder = 5;
    return l;
  }
  /** Broken ground that a mouth draws in from before it, for as long as it draws. */
  private torrent(glow: THREE.Vector3) {
    const n = 260,
      g = new THREE.IcosahedronGeometry(1, 1),
      p = g.getAttribute('position'),
      own = new Float32Array(n * 4),
      how = new Float32Array(n * 4);
    for (let i = 0; i < p.count; i++) {
      const v = V().fromBufferAttribute(p, i),
        k = 0.72 + 0.28 * Math.sin(v.x * 7 + v.y * 5) * Math.cos(v.z * 6 - v.y * 3);
      p.setXYZ(i, v.x * k, v.y * k * 0.72, v.z * k);
    }
    for (let i = 0; i < n; i++) {
      own.set([...V(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().toArray(), Math.random()], i * 4);
      how.set([7 + 40 * Math.random() ** 2.6, Math.random(), Math.random(), rand(0.16, 0.3)], i * 4);
    }
    g.setAttribute('own', new THREE.InstancedBufferAttribute(own, 4));
    g.setAttribute('how', new THREE.InstancedBufferAttribute(how, 4));
    const m = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { ...this.dust.material.uniforms, uSun: { value: SUN }, uGlow: { value: glow }, uR: { value: this.orb.R } },
        vertexShader: /* glsl */ `
          attribute vec4 own, how; uniform float uTime, uK; uniform vec3 uTo, uWay; varying vec3 vW, vO; varying float vE;
          vec3 turnOn(vec3 v, vec3 k, float a){ float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1. - c); }
          void main(){
            float k = fract(own.w + uTime * how.w); vec3 d = normalize(own.xyz + uWay * (1.1 + step(.4, how.y) * 4. + max(0., -dot(own.xyz, uWay)) * 2.));
            // slow to let go, and faster and faster after that, winding round the way in
            d = turnOn(d, uWay, 1.6 * k * k); float r = 3000. * (1. - k * k * (.35 + .65 * k));
            float size = how.x * smoothstep(0., .1, k) * smoothstep(1., .93, k) * smoothstep(how.y * .6, how.y * .6 + .3, uK);
            vO = position * 60. + own.xyz * 700.; vE = how.z; vW = uTo + d * r + turnOn(position * size, normalize(own.yzx + .2), uTime * (.5 + 2. * how.z) + 6. * k);
            gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
          }`,
        fragmentShader: `varying vec3 vO; varying float vE; ${LIT} void main(){ vec3 V = cameraPosition - vW, n = normalize(cross(dFdx(vW), dFdy(vW))); n *= sign(dot(n, V)); gl_FragColor = vec4(broken(vO, n, .3 + .5 * vE, .7) * 1.6 + uGlow * .05, 1.); }`,
      }),
      n,
    );
    m.frustumCulled = m.visible = false;
    return m;
  }
  /** The world has gone for good, and only what was left of it is there. */
  gone = false;
  /** Everything back where it was, or, with `gone`, as it is once the world has been eaten. */
  clear(gone = false) {
    this.gone = gone;
    this.lining = -1;
    this.whale.rail = null;
    this.t = this.held = -1;
    this.pulled = this.pull = this.wait = this.seen = 0;
    this.near = 1e9;
    this.coming = this.taken = this.found = false;
    this.eaten = false;
    this.dust.visible = this.stones.visible = false;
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
  /** It has been told to come, and is on its way round and under that world: seconds since then, or -1. */
  private lining = -1;
  get on() {
    return this.lining >= 0 || this.t >= 0;
  }
  /** On its way there, with that world still whole. */
  get comes() {
    return this.lining >= 0;
  }
  /** How near it is from under that world, while the ground still holds: 0 to 1. */
  get quake() {
    return this.t < 0 || this.torn >= 0 || this.eaten ? 0 : smooth(0.2, 4.4, this.t);
  }
  /** It leaves off what it was at. There is a world to eat, or, once that has gone, only whoever is at `p`. */
  call(p: THREE.Vector3) {
    const { whale, home, wall } = this;
    this.clear(this.gone);
    if (this.gone) {
      this.t = 0;
      this.eaten = true;
      this.pulled = 14;
      this.held = 9;
      this.onCall();
      return;
    }
    this.lining = 0;
    // it goes up through that world straight across the view of whoever is there, whichever way across is the nearest for it
    const v = V().subVectors(p, home).normalize(),
      x = V().crossVectors(v, Math.abs(v.y) < 0.9 ? V(0, 1, 0) : V(1, 0, 0)).normalize(),
      y = V().crossVectors(x, v),
      backs: THREE.Vector3[] = [],
      far = wall.at.clone().sub(home),
      ends: End[] = Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2,
          way = V().addScaledVector(x, Math.cos(a)).addScaledVector(y, Math.sin(a)),
          back = V().crossVectors(way, v).multiplyScalar(0.94).addScaledVector(v, -0.34).normalize(),
          at = V().copy(home).addScaledVector(back, LOW).addScaledVector(way, -FROM),
          // nor may the other world be in its way, before or after
          on = clamp(far.dot(way), -FROM, 3500);
        backs.push(back);
        return { at, way, cost: 25 * Math.max(0, wall.R + 900 - far.distanceTo(_a.copy(way).multiplyScalar(on))) };
      }),
      { rail, end } = swim(whale.at, whale.way, ends, [
        { at: wall.at, r: wall.R + 900 },
        { at: home, r: this.orb.R + 1100 },
        { at: p, r: 1300 },
      ]);
    whale.rail = rail;
    this.rise.copy(end.way);
    whale.back.copy(backs[ends.indexOf(end)]);
    this.onCall();
  }
  /** Round and in under the world, with its mouth still shut. */
  private line(dt: number) {
    const { whale, rise, home } = this;
    this.lining += dt;
    whale.jaw = 1.2;
    whale.wants.gape = 0.05;
    whale.wants.flap = 0.25 * Math.sin(this.lining * 0.8);
    whale.wants.back = 0.4;
    whale.wring = 0.6;
    whale.pace = whale.left < 900 ? 700 : 1150;
    if (whale.rail) return;
    this.lining = -1;
    this.t = 0;
    whale.pace = PACE;
    whale.nimble = 0.3;
    whale.wring = 0.35;
    whale.to.copy(home).addScaledVector(whale.back, LOW).addScaledVector(rise, 9000);
    whale.wants.flap = -0.25;
    whale.wants.back = 0.7;
  }
  update(dt: number, ship: THREE.Vector3) {
    if (this.lining >= 0) this.line(dt);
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
      if (this.held > 1.2 && !this.taken) this.turn(dt, ship);
    }
    // the world comes apart before the mouth is even round it, from below up, and goes down in pieces
    whale.body.place(13 * S, 0, -5 * S, _c);
    if (this.torn < 0 && z < CHIN + TEAR) {
      this.torn = 0;
      this.big = world.ball.scale.x;
      (orb.at as THREE.Vector3).y -= 1e6; // nothing is there to be pulled by any more
      this.onCrack(at);
      // whoever is still down there goes the way of all the rest of it
      if (ship.distanceTo(at) < orb.R + 480) this.taken = true;
    }
    if (this.held < 1.2 || this.taken) {
      _d.subVectors(ship, whale.at);
      this.near = CHIN + _d.dot(whale.way);
      if (this.near < CHIN + 700 && this.near > IN && body.gape > 0.3 && _d.addScaledVector(whale.way, -_d.dot(whale.way)).addScaledVector(whale.up, LOW).length() < 560) this.taken = true;
    }
    if (this.taken) this.draw(dt, ship, _c);
    if (this.torn >= 0) {
      this.torn += dt;
      world.ball.visible = false;
      world.thin(smooth(2.5, 0, this.torn));
      this.sunder.show(this.torn, _c, this.rise, this.big);
    }
    // what hung about it goes in as well
    const pull = smooth(CHIN + 1500, CHIN + 100, z) * (this.held < 0 ? 1 : smooth(4.5, 2.5, this.held));
    this.stream(pull, _c, false);
    if (this.coming) this.stream(smooth(0.3, 0.8, body.gape) * (this.near < IN ? 0 : 1), whale.throat(_c), true);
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
  /** Dust drawn to a place from all round, or, out of open space into a `mouth`, from before that, and broken ground with it. */
  private stream(k: number, to: THREE.Vector3, mouth: boolean) {
    const { dust, stones, whale } = this,
      { uK, uTo, uWay, uFar } = dust.material.uniforms;
    dust.visible = k > 0.01;
    stones.visible = mouth && dust.visible;
    uK.value = k;
    uFar.value = mouth ? 3300 : 1650;
    uTo.value.copy(to);
    if (mouth) uWay.value.copy(whale.way);
    else uWay.value.set(0, 0, 0);
  }
  /** Then it comes round for whoever was watching. `near` is how far along it they are by then: under `IN` they are in its throat. */
  near = 1e9;
  /** It is before them with its mouth open, and they can see that (told by whoever has the lens). */
  coming = false;
  found = false;
  /** They go down with that world, and are not looked for after that. */
  taken = false;
  /** Seconds that it has been drawing them in. */
  pull = 0;
  /** Which way they look, and which way is up for them. */
  readonly look = V(0, 0, -1);
  readonly crown = V(0, 1, 0);
  private wait = 0;
  private since = 0;
  /** Seconds that its open mouth has been in sight, and drawing in whatever is lighter than a ship. */
  private seen = 0;
  private readonly from = V();
  /** They are gone. */
  get done() {
    return (this.coming || this.taken) && this.near < IN;
  }
  /** The other world is between it and them. */
  private hidden(ship: THREE.Vector3) {
    const { wall, whale } = this;
    _a.subVectors(whale.at, ship);
    const k = clamp(_b.subVectors(wall.at, ship).dot(_a) / _a.lengthSq(), 0, 1);
    return _b.addScaledVector(_a, -k).length() < wall.R - 40;
  }
  private turn(dt: number, ship: THREE.Vector3) {
    const { whale, wall } = this,
      { wants } = whale;
    _d.subVectors(ship, whale.at);
    this.near = CHIN + _d.dot(whale.way);
    this.wait -= dt;
    if (!this.coming) {
      whale.wring = 0.8;
      whale.pace = whale.left && whale.left < 1000 ? 520 : 1100;
      wants.flap = 0.3 * Math.sin(this.held * 0.8);
      wants.back = 0.3;
      if (whale.rail && (whale.left < 1100 || this.wait > 0)) return;
      if (!whale.rail && this.since) {
        // it is there
        this.coming = !this.hidden(ship) && _d.length() < OPENS + 900 && whale.way.angleTo(_d) < 0.6;
        if (this.coming) {
          this.since = 0;
          this.onFind();
          return;
        }
      }
      // round to where it has them before it, and nothing between: best of all where they are looking
      this.wait = 1.1;
      // and well up over the edge of the great world, out of its air
      const up = V().subVectors(ship, wall.at),
        low = smooth(2600, 700, up.length() - wall.R),
        air = (d: THREE.Vector3) => 7000 * low * Math.max(0, 0.62 - d.dot(up));
      up.normalize();
      const ends: End[] = Array.from({ length: 32 }, (_, i) => {
        const y = 1 - (2 * i + 1) / 32,
          a = i * 2.39996,
          c = Math.sqrt(1 - y * y),
          d = V(c * Math.cos(a), y, c * Math.sin(a)),
          at = V().copy(ship).addScaledVector(d, OPENS),
          k = clamp(_b.subVectors(wall.at, ship).dot(d), 0, OPENS),
          off = _b.addScaledVector(d, -k).length();
        return { at, way: d.clone().negate(), cost: 2600 * (1 - d.dot(this.look)) + (this.since ? 3000 * (1 - d.dot(this.from)) : 0) + 60 * Math.max(0, wall.R + 20 - off) + air(d) };
      });
      const { rail, end } = swim(whale.at, whale.way, ends, [
        { at: wall.at, r: wall.R + 750 },
        { at: ship, r: 1200 },
      ]);
      whale.rail = rail;
      this.from.copy(end.way).negate();
      this.since = 1;
      whale.back.copy(this.crown);
      return;
    }
    this.since += dt;
    const off = whale.way.angleTo(_d);
    // they got away behind something before it had hold of them
    if (!this.pull && (off > 1.2 || this.hidden(ship) || _d.length() > OPENS + 1800)) {
      this.coming = this.found = false;
      this.wait = this.since = this.seen = 0;
      wants.gape = 0.05;
      return;
    }
    whale.jaw = 1.3;
    whale.nimble = 0.95;
    whale.wring = 0.6;
    wants.gape = this.near < 27 * S ? 0 : 1;
    wants.flap = -0.2;
    wants.back = 0.6;
    whale.pace = this.pull ? 330 : _d.length() > OPENS - 300 ? 420 : 120;
    whale.back.copy(whale.up);
    whale.to.copy(ship).addScaledVector(whale.up, LOW);
    if (this.near < CHIN + 100) whale.to.copy(whale.at).addScaledVector(whale.way, 1000);
    // not before its mouth is open and they have seen it. Somebody who will not look is drawn in all the same, after a while
    if (whale.body.gape > 0.5 && (this.found || this.since > 7)) this.seen += dt;
    if (this.seen > 1) this.draw(dt, ship, whale.throat(_c));
  }
  /** Draws them down to `to`, harder and harder. */
  private draw(dt: number, ship: THREE.Vector3, to: THREE.Vector3) {
    this.pull += dt;
    _a.subVectors(to, ship);
    ship.addScaledVector(_a, Math.min(1, ((60 + 760 * smooth(0, 4, this.pull)) * dt) / Math.max(1, _a.length())));
  }
}
const _a = V(),
  _b = V(),
  _c = V(),
  _d = V(),
  _q = new THREE.Quaternion(),
  _m = new THREE.Matrix4();
