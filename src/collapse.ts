/* SKYHENGE GUARDIANS / collapse.ts
   The void that has come off the whale falls in on itself, and what is left of it is a hole that everything goes into. It is flown like a world, low
   round it with its edge underneath: but this one grows, and it pulls harder all the time. The whale goes round it too, and the stars that
   it has let go lie in a line that winds outward. Each of them makes a ship faster, and only a fast one gets away. */
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, rand, seeded, smooth, wrapAngle } from './config';
import { folds } from './stream';
import { TIME } from './textures';
import type { PlayerSkiff } from './entities';
import type { Orb } from './orbit';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** How large it is to begin with, how fast it grows, how hard it pulls at the start and how much harder every second, in metres and seconds. */
const GROW = { from: 215, rate: 7.5, pull: 14, more: 1.75 } as const,
  /** How far off it a ship has to be to have got away, and how near its edge it is hurt. */
  OUT = 700,
  EDGE = 13,
  /** Stars: how far apart round it, in radians, how near a ship has to come, and how much faster each makes it. */
  STAR = { apart: 0.15, near: 22, gives: 0.26 } as const,
  /** How fast a ship may go as a multiple of its own speed, and between which of those it is held less and less: slower than that, no climbing gets it out. */
  PACE = { least: 2.1, most: 4.4, fade: 0.09, held: 2.6, loose: 3.9 } as const;
interface Rock {
  readonly at: THREE.Vector3;
  a: number;
  r: number;
  up: number;
  readonly big: number;
  readonly spin: THREE.Vector3;
  gone: number;
}
/** Which plane the way round it lies in: x is where a ship comes in, y the way it goes. */
const X = V(0.25, 0.9, 0.35).normalize(),
  Y = V(-0.75, 0.05, 0.6).addScaledVector(X, 0).normalize();
Y.addScaledVector(X, -Y.dot(X)).normalize();
const Z = V().crossVectors(X, Y);

export class Collapse {
  readonly root = new THREE.Group();
  readonly orb: { at: THREE.Vector3; R: number; reach: number };
  /** For the ship's flying: nothing else pulls here, and how fast it may go. */
  readonly shut: { readonly orbs: readonly Orb[]; pace: number };
  /** Seconds since it fell in, below 0 while there is none, and since a ship got away from it. */
  t = -1;
  away = -1;
  private thrown = 0;
  /** Seconds it has been growing for. It hardly does until somebody thrown over it has come down to it, or it would be past getting away from by then. */
  private grown = 0;
  private waits = false;
  private hurtT = 0;
  /** How far along the line of stars it has come: only the next few can be seen. */
  private next = 0;
  /** How far round the line has been moved to be before the ship again, seconds since then, and seconds the ship has been off it. */
  private shift = 0;
  private laid = 9;
  private off = 0;
  /** It is well to the side of the line, or far over it and slow. */
  private wide = false;
  /** The ship has been down near it. */
  private deep = false;
  private readonly own = { uTime: TIME, uAt: { value: V() }, uR: { value: 1 }, uK: { value: 0 }, uFolds: { value: folds() } };
  private readonly edge: THREE.Mesh;
  private readonly disc: THREE.Mesh;
  private readonly glow: THREE.Mesh;
  private readonly rocks: Rock[] = [];
  private readonly stones: THREE.InstancedMesh;
  /** Each at its place round it, and so far over its edge, wherever that is by now. */
  private readonly stars: { readonly at: THREE.Vector3; readonly a: number; readonly high: number; readonly side: number; out: number }[] = [];
  private readonly starAt: THREE.InstancedBufferAttribute;
  onHurt: (way: THREE.Vector3, much: number) => void = () => {};
  onStar: (at: THREE.Vector3) => void = () => {};
  onAway: () => void = () => {};

  constructor(at: THREE.Vector3) {
    this.orb = { at, R: GROW.from, reach: 2100 };
    this.shut = { orbs: [this.orb], pace: PACE.least };
    this.own.uAt.value = at;
    this.root.visible = false;
    const ball = new THREE.SphereGeometry(1, 96, 64),
      vertex = 'varying vec3 vW, vP; void main(){ vP = position; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      head = 'varying vec3 vW, vP; uniform vec3 uAt; uniform float uR, uTime, uK; uniform sampler2D uFolds;';
    // nothing at all, but for what is just going over the edge: seen straight on there is none of it, and toward the rim it is drawn out in lines
    this.edge = new THREE.Mesh(
      ball,
      new THREE.ShaderMaterial({
        uniforms: this.own,
        vertexShader: vertex,
        fragmentShader: `${head} void main(){ vec3 n = normalize(vP), V = normalize(cameraPosition - vW); float f = 1. - max(dot(n, V), 0.), a = atan(dot(n, vec3(${Z.toArray().map(q => q.toFixed(4)).join(',')})), length(cross(n, vec3(${Z.toArray().map(q => q.toFixed(4)).join(',')})))), b = atan(dot(n, vec3(${Y.toArray().map(q => q.toFixed(4)).join(',')})), dot(n, vec3(${X.toArray().map(q => q.toFixed(4)).join(',')}))) / ${TAU.toFixed(5)};
          float s = texture2D(uFolds, vec2(b * 3. - uTime * .16, a * 6.)).a * .6 + texture2D(uFolds, vec2(b * 7. - uTime * .3, a * 13.)).a * .4, t = pow(f, 5.);
          gl_FragColor = vec4(mix(vec3(.9, .2, 1.6), vec3(3., 1.5, .5), t) * smoothstep(.5, .75, s) * t * 1.6 + vec3(3.2, 1.9, .9) * smoothstep(.94, 1., f) * .8, 1.); }`,
      }),
    );
    // what is on its way in, spread out flat and going round faster the nearer it is
    this.disc = new THREE.Mesh(
      new THREE.RingGeometry(1.32, 4.2, 128, 12),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: this.own,
        vertexShader: 'varying vec3 vW, vP, vQ; void main(){ vP = position; vQ = mat3(modelMatrix) * vec3(-position.y, position.x, 0.); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `${head} varying vec3 vQ; void main(){ float r = length(vP.xy), a = atan(vP.y, vP.x) / ${TAU.toFixed(5)}, go = uTime * .22 / pow(r, 1.5);
          // two sheets of it, each wound on by what is left of a turn, so that it never winds up into nothing
          float w = r * .35, s = texture2D(uFolds, vec2(a * 2. - go + w, r * .9)).g * .5 + texture2D(uFolds, vec2(a * 4. - go * 2. + w * 2., r * 2.3)).b * .3 + texture2D(uFolds, vec2(a * 9. - go * 3., r * 7.)).a * .2;
          vec3 V = normalize(vW - cameraPosition), q = normalize(vQ); float comes = 1. - .75 * dot(q, V);
          float k = smoothstep(1.32, 1.5, r) * pow(smoothstep(4.2, 1.6, r), 1.6) * smoothstep(.22, .72, s) * smoothstep(25., 160., distance(cameraPosition, vW));
          gl_FragColor = vec4(mix(vec3(.55, .16, 1.5), mix(vec3(2.6, .8, .5), vec3(4.2, 2.8, 1.5), smoothstep(1.9, 1.35, r)), smoothstep(3.4, 1.7, r)) * k * comes * uK * .6, 1.); }`,
      }),
    );
    this.disc.quaternion.setFromUnitVectors(V(0, 0, 1), V().addScaledVector(Z, 0.75).addScaledVector(Y, 0.55).addScaledVector(X, 0.36).normalize());
    this.disc.renderOrder = 4;
    // light that has gone round it, by how near each line of sight goes to it: a thin bright ring right against the black, and the far side of the disc bent up over the top
    this.glow = new THREE.Mesh(
      ball,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        uniforms: this.own,
        vertexShader: vertex,
        fragmentShader: `${head} void main(){ vec3 d = normalize(vW - cameraPosition), c = uAt - cameraPosition; float l = dot(c, d); vec3 o = c - d * max(l, 0.); float b = length(o) / uR; if (b < 1.) discard;
          float e = b - 1., s = texture2D(uFolds, vec2(e * 1.1, uTime * .05) + o.xz / uR * .23).g; vec3 k = vec3(4., 2.6, 1.3) * exp(-e * e * 9000.) * 1.4 + mix(vec3(2.6, 1.2, .5), vec3(.8, .25, 1.6), smoothstep(.05, .5, e)) * (exp(-e * 7.) * (.25 + .9 * s) + exp(-pow((e - .24) * 13., 2.)) * .55 * smoothstep(.2, .7, s));
          gl_FragColor = vec4(k * smoothstep(-.4 * uR, .3 * uR, l) * mix(.22, 1., smoothstep(1.05, 2., length(c) / uR)) * .75 * uK, 1.); }`,
      }),
    );
    this.glow.renderOrder = 3;
    this.root.add(this.edge, this.disc, this.glow, this.dust());
    // crust of the whale, torn off and on its way down
    const r = seeded(23),
      g = new THREE.IcosahedronGeometry(1, 1),
      p = g.attributes.position as THREE.BufferAttribute,
      v = V();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      v.multiplyScalar(1 + 0.3 * Math.sin(v.x * 5 + 1) * Math.sin(v.y * 4));
      p.setXYZ(i, v.x, v.y * 0.42, v.z * 0.8);
    }
    this.stones = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.own,
        vertexShader: 'varying vec3 vW, vP; void main(){ vP = position; vec4 w = instanceMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `${head} void main(){ vec3 n = normalize(cross(dFdx(vW), dFdy(vW))), V = normalize(cameraPosition - vW), L = normalize(uAt - vW); float f = pow(1. - max(dot(n, V), 0.), 3.), s = texture2D(uFolds, vP.xz * .3 + vP.y).a;
          gl_FragColor = vec4(vec3(.07, .05, .12) * (vec3(5., 2.8, 1.6) * max(dot(n, L), 0.) + vec3(.6, .45, 1.3)) + vec3(.7, .3, 1.7) * f + vec3(2.4, .4, 1.6) * smoothstep(.035, .0, abs(s - .5)) * .9, 1.); }`,
      }),
      44,
    );
    this.stones.frustumCulled = false;
    for (let i = 0; i < 44; i++) this.rocks.push({ at: V(), a: r() * TAU, r: 0, up: 0, big: 7 + 17 * r() ** 2.2, spin: V(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), gone: 0 });
    this.root.add(this.stones);
    // the line of stars: where a ship would be that takes them all
    let t = 2,
      a = 0.85;
    while (t < 41) {
      const high = 62 + 26 * Math.sin(t * 0.7) + 860 * smooth(20, 41, t) ** 1.4,
        R = GROW.from + GROW.rate * t + high;
      this.stars.push({ at: V(), a, high, side: 40 * Math.sin(t * 0.45), out: 0 });
      a += (STAR.apart * 380) / R;
      t += (STAR.apart * 380) / (150 + 1.9 * t);
    }
    const quad = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2, 2) as unknown as THREE.InstancedBufferGeometry);
    this.starAt = new THREE.InstancedBufferAttribute(new Float32Array(this.stars.length * 4), 4);
    quad.setAttribute('aAt', this.starAt);
    quad.instanceCount = this.stars.length;
    const lights = new THREE.Mesh(
      quad,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: this.own,
        vertexShader: 'attribute vec4 aAt; varying vec2 v; void main(){ v = position.xy; vec4 m = viewMatrix * vec4(aAt.xyz, 1.); m.xy += position.xy * aAt.w * clamp(-m.z / 260., 1., 3.); gl_Position = projectionMatrix * m; }',
        fragmentShader: 'varying vec2 v; uniform float uTime; void main(){ float r = length(v); if (r > 1.) discard; float a = abs(v.x) + abs(v.y); gl_FragColor = vec4(vec3(1.7, 1.05, .38) * (exp(-a * a * 26.) * 3.5 + smoothstep(.05, .0, abs(r - .62 - .05 * sin(uTime * 4.))) * .9 + exp(-r * 5.) * .35 * (1. - r)), 1.); }',
      }),
    );
    lights.frustumCulled = false;
    lights.renderOrder = 5;
    this.root.add(lights);
  }
  /** A place round it: how far round, how far from its middle, and how far off to the side of the way. */
  private spot(a: number, r: number, side: number, to: THREE.Vector3) {
    return to.copy(X).multiplyScalar(Math.cos(a)).addScaledVector(Y, Math.sin(a)).multiplyScalar(r).addScaledVector(Z, side).add(this.orb.at);
  }
  /** Light falling in, in lines that wind down to it. */
  private dust() {
    const n = 900,
      r = seeded(8),
      own = new Float32Array(n * 2 * 4);
    for (let i = 0; i < n; i++) {
      const s = [r() * TAU, r(), (r() - 0.5) * (r() < 0.5 ? 0.3 : 2)];
      own.set([...s, 0, ...s, 1], i * 8);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    g.setAttribute('own', new THREE.BufferAttribute(own, 4));
    const v3 = (v: THREE.Vector3) => `vec3(${v.toArray().map(q => q.toFixed(4)).join(',')})`,
      m = new THREE.LineSegments(
        g,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: this.own,
          vertexShader: `attribute vec4 own; varying vec3 vC; uniform vec3 uAt; uniform float uR, uTime, uK;
            void main(){ float k = fract(own.y + uTime * .11) + own.w * .012, r = mix(5.5, 1., pow(k, .7)), a = own.x + 5. / pow(r, .8) * 2.2, u = own.z * r * .5; vec3 p = normalize(${v3(X)} * cos(a) + ${v3(Y)} * sin(a) + ${v3(Z)} * u / r) * r * uR + uAt;
              vC = mix(vec3(.5, .3, 1.6), vec3(2.4, 1.4, .6), smoothstep(3., 1.2, r)) * smoothstep(0., .15, k) * smoothstep(1.02, .9, k) * uK * (1. - own.w * .8); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
          fragmentShader: 'varying vec3 vC; void main(){ gl_FragColor = vec4(vC, 1.); }',
        }),
      );
    m.frustumCulled = false;
    m.renderOrder = 5;
    return m;
  }

  /** Where the whale is when all of this comes off it: high over what is about to be there, lying along the way round. */
  over() {
    const a = -1.15,
      at = this.spot(a, GROW.from + 1000, 40, V());
    return { at, way: V().copy(X).multiplyScalar(-Math.sin(a)).addScaledVector(Y, Math.cos(a)), up: V().copy(X).multiplyScalar(Math.cos(a)).addScaledVector(Y, Math.sin(a)) };
  }
  /** Where a ship comes in that has another go, and which way it goes from there. */
  enter() {
    const at = this.spot(0, GROW.from + 600, 40, V());
    return { at, way: this.spot(0.8, GROW.from + 125, 0, V()).sub(at).normalize() };
  }
  /** For a ship that is `thrown` over it, it only takes hold after a while. */
  begin(thrown = 0) {
    this.t = 0;
    this.thrown = thrown;
    this.waits = thrown > 0;
    this.grown = 0;
    this.away = -1;
    this.hurtT = 0;
    this.next = this.shift = this.off = 0;
    this.laid = 9;
    this.deep = false;
    this.root.visible = true;
    this.orb.R = GROW.from;
    this.shut.pace = thrown ? PACE.most : PACE.least + 0.5;
    for (const s of this.stars) s.out = 0;
    for (const [i, q] of this.rocks.entries()) this.throwIn(q, 0.3 + (i / this.rocks.length) * 2.6, i / this.rocks.length);
    this.lay();
  }
  end() {
    this.t = this.away = -1;
    this.root.visible = false;
  }
  private throwIn(q: Rock, a: number, k: number) {
    q.a = a;
    q.r = this.orb.R + 60 + 330 * k * Math.random() + 60 * Math.random();
    q.up = rand(-95, 95);
    q.gone = 0;
  }
  private lay() {
    const { edge, disc, glow, orb, own } = this,
      gone = this.away < 0 ? 1 : smooth(0.7, 0, this.away);
    for (const m of [edge, disc]) {
      m.position.copy(orb.at);
      m.scale.setScalar(Math.max(0.01, orb.R * gone));
    }
    glow.position.copy(orb.at);
    glow.scale.setScalar(orb.R * 14);
    own.uR.value = Math.max(0.01, orb.R * gone);
    own.uK.value = smooth(0, 1.2, this.t) * gone;
  }
  /** How hard it pulls, from 0 to 1 for the ear and the eye. */
  near(p: THREE.Vector3) {
    return this.t < 0 || this.away >= 0 ? 0 : smooth(420, 20, p.distanceTo(this.orb.at) - this.orb.R);
  }
  /** The star that is next, for whoever has lost the line. */
  get guide() {
    return (this.off > 0.4 || this.laid < 3 || this.wide) && this.thrown <= 0 && this.away < 0 ? this.stars[this.next + 2]?.at : undefined;
  }
  /** A ship that has missed the line, or gone past it, is not left without one: what remains of it is laid out before the ship again. */
  private along(a: number, dt: number) {
    const { stars } = this;
    while (stars[this.next + 1]?.out) this.next++;
    if (this.next > stars.length - 4) {
      // all of it is used up: the last of it, which leads outward, once more
      this.next = Math.max(0, stars.length - 24);
      for (let i = this.next; i < stars.length; i++) stars[i].out = 0;
      this.off = 9;
    }
    const to = wrapAngle(stars[this.next + 1].a + this.shift - a);
    if (this.thrown > 0 || (to > -0.3 && to < 1.3)) return void (this.off = 0);
    if ((this.off += dt) < 1.4) return;
    this.shift += 0.55 - to;
    this.off = this.laid = 0;
  }
  update(dt: number, s: PlayerSkiff, playing: boolean) {
    if (this.t < 0) return;
    this.t += dt;
    const { orb, t } = this;
    if (this.away >= 0) this.away += dt;
    else {
      this.waits &&= !this.deep;
      this.grown += dt * (this.waits ? 0.2 : 1);
      orb.R = GROW.from + GROW.rate * this.grown;
    }
    this.lay();
    for (const q of this.stars) this.spot(q.a + this.shift, orb.R + q.high, q.side, q.at);
    this.stars.forEach((q, i) => this.starAt.setXYZW(i, q.at.x, q.at.y, q.at.z, 8 * (q.out || this.away >= 0 ? 0 : smooth(0, 0.6, this.laid) * smooth(this.next + 14, this.next + 11, i))));
    this.starAt.needsUpdate = true;
    _u.subVectors(s.pos, orb.at);
    const d = _u.length(),
      high = d - orb.R,
      a0 = Math.atan2(_u.dot(Y), _u.dot(X));
    _u.divideScalar(d);
    const live = playing && !s.dead && this.away < 0;
    this.rocks.forEach((q, i) => {
      // everything goes the same way round, and slower than a ship
      q.a += ((62 + 9000 / q.r) / q.r) * dt;
      q.r -= (5 + 1500 / Math.max(40, q.r - orb.R + 40)) * dt;
      if (q.gone > 0) q.gone += dt;
      let off = (q.a - a0) % TAU;
      if (off > Math.PI) off -= TAU;
      if (off < -Math.PI) off += TAU;
      if (q.r < orb.R - 5 || q.gone > 0.4 || off < -0.5) this.throwIn(q, a0 + rand(1.6, 2.9), Math.min(1, high / 330 + 0.3));
      this.spot(q.a, q.r, q.up, q.at);
      const near = clamp((q.r - orb.R) / 120, 0, 1),
        size = q.gone > 0 || this.away >= 0 ? 0.001 : q.big;
      // and is drawn out long before it goes over the edge
      _m.makeRotationAxis(q.spin, t * (0.5 + 7 / q.big)).scale(_v.setScalar(size));
      _x.subVectors(q.at, orb.at).normalize();
      _q.setFromUnitVectors(_y.set(0, 1, 0), _x);
      _n.makeRotationFromQuaternion(_q).scale(_v.set(lerp(0.6, 1, near), lerp(2.2, 1, near), lerp(0.6, 1, near)));
      this.stones.setMatrixAt(i, _n.multiply(_m).setPosition(q.at));
      if (!live || s.phased || q.gone || q.at.distanceToSquared(s.pos) > (q.big * 0.8 + 3) ** 2) return;
      q.gone = 1e-3;
      this.onHurt(_x.subVectors(s.pos, q.at).normalize(), 9);
    });
    this.stones.instanceMatrix.needsUpdate = true;
    if (this.thrown <= 0) this.shut.pace = damp(this.shut.pace, PACE.least, PACE.fade, dt);
    else if ((this.thrown -= dt) < 1.6) this.shut.pace = damp(this.shut.pace, PACE.least + 0.5, 1.6, dt);
    this.laid += dt;
    if (!live) return;
    this.along(a0, dt);
    this.wide = Math.abs(_u.dot(Z)) * d > 240 || (high > 420 && this.shut.pace < 3);
    const star = this.stars.find((q, i) => !q.out && i < this.next + 13 && q.at.distanceToSquared(s.pos) < STAR.near ** 2);
    if (star) {
      this.next = this.stars.indexOf(star);
      for (let i = 0; i <= this.next; i++) this.stars[i].out = 1; // the ones behind come round again, but they lead nowhere
      this.shut.pace = Math.min(PACE.most, this.shut.pace + STAR.gives);
      this.onStar(star.at);
    }
    // it pulls, and harder the nearer
    const hold = smooth(1.6, 0, this.thrown),
      climb = Math.max(0, s.vel.dot(_u)) * smooth(PACE.loose, PACE.held, this.shut.pace) * smooth(60, 260, high);
    s.pos.addScaledVector(_u, -(climb + (GROW.pull + GROW.more * this.grown) / (1 + Math.max(0, high) / 330)) * hold * dt);
    this.hurtT -= dt;
    if (high < EDGE && this.hurtT < 0) {
      this.hurtT = 0.7;
      s.pos.addScaledVector(_u, EDGE - high);
      s.vel.addScaledVector(_u, 70 - Math.min(0, s.vel.dot(_u)));
      this.onHurt(_u, 14);
    }
    if (high < OUT * 0.5) this.deep = true;
    if (this.deep && high > OUT) {
      this.away = 0;
      this.onAway();
    }
  }
}
const _u = V(),
  _v = V(),
  _x = V(),
  _y = V(),
  _q = new THREE.Quaternion(),
  _m = new THREE.Matrix4(),
  _n = new THREE.Matrix4();
