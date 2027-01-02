/* SKYHENGE GUARDIANS / inkwork.ts
   The ink of the octopus of Icehenge, which it fights with. It lobs it in balls that burst into clouds, and the clouds hang there, blows it in a stream that bends after a ship, or sends a fountain of
   it up into the sky. A roll goes through all of it, and throws a ball back. Whoever it does get has it on the glass: blots that run down and thin out again within a few seconds. */
import * as THREE from 'three';
import { TAU, clamp, rand, smooth } from './config';
import { SEA } from './icelook';
import { inkMaterial } from './nautili';
import { PropBatch } from './world';
import type { Air } from './icelook';
import type { PlayerSkiff } from './entities';
import type { Prop } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const INK = { ball: 11, jet: 5, cloud: 6, fall: 46, lasts: 5.5, wide: 15 } as const;
const BALLS = 10,
  BEADS = 190,
  CLOUDS = 9,
  LOBES = 5,
  BLOTS = 6;
interface Ball {
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  readonly body: Prop;
  t: number;
  back: boolean;
}
interface Bead {
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  readonly body: Prop;
  t: number;
  size: number;
  /** Ink that only goes up, and does nobody any harm. */
  idle: boolean;
}
interface Cloud {
  readonly p: THREE.Vector3;
  readonly lobes: { body: Prop; off: THREE.Vector3; r: number }[];
  t: number;
  torn: boolean;
  size: number;
}

export class Inkwork {
  readonly root = new THREE.Group();
  /** What is on the glass. */
  readonly glass: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly balls: Ball[] = [];
  private readonly beads: Bead[] = [];
  private readonly clouds: Cloud[] = [];
  private readonly blots = Array.from({ length: BLOTS }, () => new THREE.Vector4(0, 0, 0, 9));
  private nextBead = 0;
  private nextBlot = 0;
  onBurst: (at: THREE.Vector3, size: number) => void = () => {};
  onTorn: (at: THREE.Vector3) => void = () => {};
  onHurt: (way: THREE.Vector3, much: number) => void = () => {};
  /** A ball that was thrown back has got to it. */
  onBack: (at: THREE.Vector3) => void = () => {};

  constructor(air: Air) {
    const soft = inkMaterial(air),
      blobs = new PropBatch(this.root, new THREE.IcosahedronGeometry(1, 6), soft, BALLS + CLOUDS * LOBES, { data: { aInk: 3 }, still: false, own: true }),
      drops = new PropBatch(this.root, new THREE.IcosahedronGeometry(1, 2), soft, BEADS, { data: { aInk: 3 }, still: false, own: true });
    for (let i = 0; i < BALLS; i++) this.balls.push({ p: V(), v: V(), body: blobs.add(), t: -1, back: false });
    for (let i = 0; i < CLOUDS; i++) this.clouds.push({ p: V(), lobes: Array.from({ length: LOBES }, () => ({ body: blobs.add(), off: V(), r: 1 })), t: -1, torn: false, size: 1 });
    for (let i = 0; i < BEADS; i++) this.beads.push({ p: V(), v: V(), body: drops.add(), t: -1, size: 1, idle: false });
    this.glass = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        uniforms: { ...air.u, uBlots: { value: this.blots }, uWide: { value: 1 } },
        vertexShader: 'varying vec2 v; void main(){ v = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader: /* glsl */ `
          varying vec2 v; uniform sampler2D uPage; uniform vec4 uBlots[${BLOTS}]; uniform float uWide;
          void main(){
            vec2 p = v * vec2(uWide, 1.); float ink = 0., n = texture2D(uPage, p * .33).r, m = texture2D(uPage, p * vec2(1.3, .22) + .4).r;
            for (int i = 0; i < ${BLOTS}; i++) { vec4 b = uBlots[i]; if (b.w > 3.4) continue;
              // it hits flat, and then runs: long fingers of it down the glass, while what is left of it dries away from its edge
              float gone = smoothstep(1.1, 3.4, b.w), open = 1. - exp(-b.w * 22.), run = .55 * smoothstep(.15, 2.6, b.w); vec2 q = p - b.xy; float finger = smoothstep(.46, .66, m) * run; q.y += clamp(-q.y, 0., finger + run * .25) ;
              float r = length(q) / (b.z * open), e = 1. - r + (n - .5) * 1.1 - gone * 1.3; ink = max(ink, smoothstep(.0, .10, e)); }
            if (ink < .01) discard; gl_FragColor = vec4(mix(vec3(.10, .03, .18), vec3(.012, .006, .025), smoothstep(.1, .9, ink)), ink * .94); }`,
      }),
    );
    this.glass.frustumCulled = false;
    this.glass.renderOrder = 91;
    this.glass.visible = false;
  }
  aspect(k: number) {
    this.glass.material.uniforms.uWide.value = k;
  }
  clear() {
    for (const o of [...this.balls, ...this.beads]) {
      o.t = -1;
      o.body.visible = false;
    }
    for (const c of this.clouds) this.fade(c);
    for (const b of this.blots) b.w = 9;
    this.glass.visible = false;
  }
  private fade(c: Cloud) {
    c.t = -1;
    for (const l of c.lobes) l.body.visible = false;
  }
  /** One ball, so that it comes down somewhere in `secs`. */
  lob(from: THREE.Vector3, to: THREE.Vector3, secs: number) {
    const b = this.balls.find(k => k.t < 0);
    if (!b) return;
    b.p.copy(from);
    b.v.subVectors(to, from).divideScalar(secs);
    b.v.y += (INK.fall * secs) / 2;
    b.t = 0;
    b.back = false;
    b.body.visible = true;
  }
  /** One drop of a stream. */
  jet(from: THREE.Vector3, v: THREE.Vector3, size: number, idle = false) {
    const b = this.beads[this.nextBead++ % BEADS];
    b.p.copy(from);
    b.v.copy(v);
    b.t = 0;
    b.size = size;
    b.idle = idle;
    b.body.visible = true;
  }
  cloud(p: THREE.Vector3, size = 1) {
    const c = this.clouds.find(k => k.t < 0) ?? this.clouds.reduce((a, k) => (k.t > a.t ? k : a));
    c.t = 0;
    c.torn = false;
    c.size = size;
    c.p.copy(p);
    c.lobes.forEach((l, i) => {
      const a = (i / (LOBES - 1)) * TAU;
      if (i) l.off.set(Math.cos(a) * 9, rand(-5, 6), Math.sin(a) * 9);
      else l.off.set(0, 2, 0);
      l.r = i ? rand(6, 8.5) : 10;
      l.body.data.aInk[1] = Math.random();
      l.body.quaternion.setFromEuler(_e.set(rand(TAU), rand(TAU), 0));
      l.body.visible = true;
    });
    this.onBurst(p, size);
  }
  /** On the glass: one large one where it does not hide the ship, and some smaller. */
  blot(n: number) {
    const w = this.glass.material.uniforms.uWide.value as number;
    for (let i = 0; i < n; i++) {
      const a = rand(TAU);
      this.blots[this.nextBlot++ % BLOTS].set(Math.cos(a) * w * rand(0.45, 0.85), 0.15 + Math.sin(a) * rand(0.45, 0.75), rand(0.22, i ? 0.34 : 0.5), -i * 0.06);
    }
    this.glass.visible = true;
  }
  /** `home` is where a ball that was thrown back goes to. */
  update(dt: number, s: PlayerSkiff, home: THREE.Vector3) {
    for (const b of this.balls) if (b.t >= 0) this.fly(b, dt, s, home);
    for (const b of this.beads) if (b.t >= 0) this.run(b, dt, s);
    for (const c of this.clouds) if (c.t >= 0) this.hang(c, dt, s);
    if (!this.glass.visible) return;
    let on = false;
    for (const b of this.blots) {
      b.w += dt;
      if (b.w < 3.4) on = true;
    }
    this.glass.visible = on;
  }
  private missed(p: THREE.Vector3, was: THREE.Vector3, s: PlayerSkiff, dt: number) {
    _a.subVectors(p, was).addScaledVector(s.vel, -dt);
    _b.subVectors(s.pos, was).addScaledVector(s.vel, -dt);
    return _b.addScaledVector(_a, -clamp(_b.dot(_a) / (_a.lengthSq() || 1), 0, 1)).length();
  }
  private fly(b: Ball, dt: number, s: PlayerSkiff, home: THREE.Vector3) {
    b.t += dt;
    const was = _c.copy(b.p),
      end = () => {
        b.t = -1;
        b.body.visible = false;
      };
    if (b.back) {
      b.p.add(_a.subVectors(home, b.p).clampLength(0, 260 * dt));
      if (b.p.distanceTo(home) < 30) {
        this.onBack(b.p);
        return end();
      }
    } else {
      b.v.y -= INK.fall * dt;
      b.p.addScaledVector(b.v, dt);
    }
    const r = 5 * smooth(0, 0.14, b.t) * (1 + 0.12 * Math.sin(b.t * 15)),
      o = b.body;
    o.position.copy(b.p);
    o.quaternion.setFromEuler(_e.set(b.t * 2, b.t * 3, 0));
    o.scale.set(r, r * (1 + 0.18 * Math.sin(b.t * 12)), r);
    o.data.aInk[0] = 0;
    o.data.aInk[2] = 1;
    if (b.back) return;
    const d = this.missed(b.p, was, s, dt);
    if (d < 12 && s.parryT > 0) {
      b.back = true;
      b.t = 0;
      return this.onTorn(b.p);
    }
    if (d < 8 && !s.dead) {
      this.onHurt(_a.copy(b.v).normalize(), INK.ball);
      this.cloud(b.p, 0.7);
      return end();
    }
    if (b.p.y < SEA + 6) {
      this.cloud(b.p.setY(SEA + 9));
      end();
    }
  }
  private run(b: Bead, dt: number, s: PlayerSkiff) {
    b.t += dt;
    const was = _c.copy(b.p);
    b.v.y -= (b.idle ? 30 : 16) * dt;
    b.p.addScaledVector(b.v, dt);
    const o = b.body,
      l = b.v.length(),
      r = b.size * (0.5 + 0.9 * smooth(0, 0.6, b.t));
    o.position.copy(b.p);
    o.quaternion.setFromUnitVectors(UP, _d.copy(b.v).divideScalar(l));
    o.scale.set(r, r * (1 + l * 0.0045), r);
    o.data.aInk[0] = smooth(b.idle ? 1.6 : 1.1, b.idle ? 2.6 : 1.9, b.t) * 0.95;
    o.data.aInk[1] = (this.beads.indexOf(b) * 0.37) % 1;
    o.data.aInk[2] = 0.3;
    if (b.t > (b.idle ? 2.6 : 1.9) || (b.p.y < SEA - 1 && b.v.y < 0)) {
      b.t = -1;
      o.visible = false;
      return;
    }
    if (b.idle || s.dead || this.missed(b.p, was, s, dt) > 4 + r) return;
    if (s.parryT > 0 || s.safe > 0 || s.phased) return;
    this.onHurt(_a.copy(b.v).normalize(), INK.jet);
  }
  private hang(c: Cloud, dt: number, s: PlayerSkiff) {
    c.t += dt * (c.torn ? 5 : 1);
    const u = c.t / INK.lasts;
    if (u >= 1) return this.fade(c);
    const open = 1 - (1 - clamp(c.t / 0.5, 0, 1)) ** 3,
      wide = c.size * (c.torn ? 1 + u * 0.9 : 1) * (1 + u * 0.16);
    for (const l of c.lobes) {
      l.body.position.copy(c.p).addScaledVector(l.off, open * wide);
      l.body.scale.setScalar(l.r * c.size * (0.35 + 0.65 * open) * (1 + u * 0.1));
      l.body.data.aInk[0] = 0.0011 + smooth(0.45, 1, u) * 0.95;
      l.body.data.aInk[2] = Math.exp(-c.t * 5);
    }
    if (c.torn || u > 0.72 || s.dead || c.t < 0.25 || c.p.distanceTo(s.pos) > INK.wide * c.size) return;
    c.torn = true;
    c.t = Math.max(c.t, INK.lasts * 0.35);
    if (s.parryT > 0 || s.safe > 0) return this.onTorn(c.p);
    s.vel.multiplyScalar(0.75);
    this.onHurt(_a.subVectors(s.pos, c.p).normalize(), INK.cloud);
  }
  /** A bomb clears the air. */
  blown(at: THREE.Vector3, R: number) {
    for (const c of this.clouds) if (c.t >= 0 && c.p.distanceTo(at) < R + INK.wide) c.torn = true;
    for (const b of this.balls)
      if (b.t >= 0 && b.p.distanceTo(at) < R) {
        this.onTorn(b.p);
        b.t = -1;
        b.body.visible = false;
      }
  }
}
const _a = V(),
  _b = V(),
  _c = V(),
  _d = V(),
  UP = V(0, 1, 0),
  _e = new THREE.Euler();
