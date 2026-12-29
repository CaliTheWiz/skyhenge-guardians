/* SKYHENGE GUARDIANS / exodus.ts
   The end of the Void Titan: it shatters where it stands, and all that it was flees into the sealed rings, back to the places it had taken.
     Den      a sealed ring: where it is, the way it faces, and what happens to it as something goes in
     Exodus   the broken armour, the head and the hands, and between them the void that was inside, torn out in long streams
   Nothing falls. Everything bursts outward, hangs for a breath, and is then drawn off faster and faster, a ring at a time and the head last of all.
   It is worked out from the time since the blow and nothing else, so it always takes as long. */
import * as THREE from 'three';
import { GATE, TAU, clamp, rand, seeded, smooth } from './config';
import { GL_NOISE, TIME } from './textures';
import { GL_VOID } from './titan';
import { spinQuat } from './world';
import type { AudioEngine } from './audio';
import type { VFXPool } from './world';

export interface Den {
  readonly at: THREE.Vector3;
  /** The way it faces, which everything comes in from. */
  readonly out: THREE.Vector3;
  readonly size: number;
  /** Something has gone in at `p`. `hard`: 0 to 1, how big it was. */
  take(p: THREE.Vector3, hard: number): void;
}
/** Splinters between the plates of its armour, and streams of the void to each ring. */
const SPLINTERS = 84,
  STRANDS = 3,
  /** How many rings the shader has room for. */
  DENS = 6,
  /** Seconds a stream takes to get there, how long it is, and how long after one ring the next is made for. */
  RUN = 1.25,
  TAIL = 1.05,
  TURN = 0.19,
  /** What slows the burst: it has gone as far as it will in about a second. */
  DRAG = 3.1;

interface Piece {
  /** The head or a hand, or null for one of the many. */
  readonly whole: THREE.Object3D | null;
  readonly from: THREE.Vector3;
  readonly q: THREE.Quaternion;
  /** How fast it is thrown, how it spins, and its size. */
  readonly v: THREE.Vector3;
  readonly w: THREE.Vector3;
  readonly size: THREE.Vector3;
  readonly to: THREE.Vector3;
  den: Den | null;
  leave: number;
  take: number;
  on: boolean;
}
const _p = new THREE.Vector3(),
  _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _c = new THREE.Vector3(),
  _s = new THREE.Vector3(),
  _m = new THREE.Matrix4();
const piece = (whole: THREE.Object3D | null): Piece => ({ whole, from: new THREE.Vector3(), q: new THREE.Quaternion(), v: new THREE.Vector3(), w: new THREE.Vector3(), size: new THREE.Vector3(1, 1, 1), to: new THREE.Vector3(), den: null, leave: 0, take: 1, on: false });
/** A way in: `a` where it starts, `b` where it was heading, `c` in front of the ring, `d` in the ring. */
const curve = (out: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, s: number) => {
  const r = 1 - s;
  return out.set(0, 0, 0).addScaledVector(a, r * r * r).addScaledVector(b, 3 * r * r * s).addScaledVector(c, 3 * r * s * s).addScaledVector(d, s * s * s);
};

export class Exodus {
  private readonly wreck: THREE.InstancedMesh;
  private readonly streams: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly list: Piece[];
  private readonly heart = new THREE.Vector3();
  private dens: readonly Den[] = [];
  private t = 0;
  /** When the last of it gets there. */
  private last = 0;
  /** How many streams have got there. */
  private came = 0;
  /** `head` first, then the hands. */
  constructor(
    scene: THREE.Scene,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
    plate: THREE.BufferGeometry,
    glass: THREE.Material,
    plates: number,
    whole: readonly THREE.Object3D[],
  ) {
    const many = plates + SPLINTERS,
      dark = new THREE.Color();
    this.wreck = new THREE.InstancedMesh(plate, glass, many);
    this.wreck.frustumCulled = false;
    this.wreck.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < many; i++) this.wreck.setColorAt(i, dark.setHex(i % 3 ? 0x2c2148 : 0x4a3a72));
    this.list = [...Array.from({ length: many }, () => piece(null)), ...whole.map(piece)];
    this.streams = streams();
    scene.add(this.wreck, this.streams);
    this.end();
  }
  /** Some of it can still be seen. */
  get on() {
    return this.t >= 0;
  }
  /** Something has still to get there. */
  get busy() {
    return this.on && this.t < this.last;
  }
  /** Puts all of it away. */
  end() {
    this.t = -1;
    this.last = 0;
    for (const q of this.list) q.on = false;
    this.wreck.visible = this.streams.visible = false;
  }
  /** It breaks. `plates`: where each piece of its armour is. */
  begin(heart: THREE.Vector3, plates: readonly THREE.Matrix4[], dens: readonly Den[]) {
    this.t = this.came = 0;
    this.heart.copy(heart);
    this.dens = dens;
    this.wreck.visible = this.streams.visible = true;
    this.last = (dens.length - 1) * TURN + (STRANDS - 1) * 0.16 + 0.08 + RUN;
    const big = this.list.length - 3;
    this.list.forEach((q, i) => {
      const n = i - big; // 0 the head, 1 and 2 the hands
      if (q.whole) {
        q.from.copy(q.whole.position);
        q.q.copy(q.whole.quaternion);
        q.size.copy(q.whole.scale);
      } else if (i < plates.length) plates[i].decompose(q.from, q.q, q.size);
      else {
        // splinters, out of all of it
        q.from.copy(heart).add(_a.set(rand(-7, 7), rand(-13, 13), rand(-5, 5)));
        q.q.set(rand(-1, 1), rand(-1, 1), rand(-1, 1), 0.3).normalize();
        q.size.set(rand(0.5, 1.7), rand(0.8, 3.4), rand(0.3, 0.8));
      }
      q.v.copy(q.from).sub(heart).normalize().multiplyScalar(q.whole ? 34 : rand(32, 118));
      q.v.y += rand(2, 14);
      const spin = q.whole ? 1.1 : 5;
      q.w.set(rand(-spin, spin), rand(-spin, spin), rand(-spin, spin));
      // the head goes to the highest ring, a hand to either side, and the rest to all of them alike
      const k = n === 0 ? dens.length - 1 : n > 0 ? (q.from.x > heart.x ? 0 : 1) : i % dens.length,
        den = (q.den = dens[k]),
        a = rand(TAU),
        r = q.whole ? 0 : Math.sqrt(rand(1)) * GATE.R * 0.62 * den.size;
      q.to.set(Math.cos(a) * r * den.out.z, Math.sin(a) * r, -Math.cos(a) * r * den.out.x).add(den.at).addScaledVector(den.out, -3);
      q.leave = n === 0 ? 2.15 : 0.6 + k * TURN + (q.whole ? 0.4 : rand(1.15));
      q.take = q.whole ? 1.6 : rand(1.05, 1.5);
      q.on = true;
      this.last = Math.max(this.last, q.leave + q.take);
    });
    const u = this.streams.material.uniforms;
    u.uFrom.value.copy(heart);
    dens.forEach((d, i) => {
      (u.uTo.value as THREE.Vector3[])[i].copy(d.at);
      (u.uOut.value as THREE.Vector3[])[i].copy(d.out);
    });
    this.streams.geometry.instanceCount = dens.length * STRANDS;
    this.update(0);
  }
  update(dt: number) {
    if (this.t < 0) return;
    const { fx } = this,
      t = (this.t += dt),
      a = this.wreck.instanceMatrix.array;
    this.streams.material.uniforms.uT.value = t;
    // each stream as its front gets there
    const due = this.dens.length * STRANDS;
    while (this.came < due && t > starts(Math.floor(this.came / STRANDS), this.came % STRANDS) + RUN) {
      const den = this.dens[Math.floor(this.came++ / STRANDS)];
      den.take(_p.copy(den.at), 0.5);
    }
    this.list.forEach((q, i) => {
      if (!q.on || !q.den) return void (q.whole || a.fill(0, i * 16, i * 16 + 16));
      const u = clamp((t - q.leave) / q.take, 0, 1),
        s = u ** 2.1,
        gone = (1 - Math.exp(-DRAG * Math.min(t, q.leave))) / DRAG;
      _a.copy(q.from).addScaledVector(q.v, gone);
      if (u > 0) {
        _b.copy(_a).addScaledVector(q.v, 0.28);
        _c.copy(q.den.at).addScaledVector(q.den.out, 52 * q.den.size);
        curve(_p, _a, _b, _c, q.to, s);
      } else _p.copy(_a);
      spinQuat(q.q, q.w.x, q.w.y, q.w.z, dt * (1 + s * 2));
      if (dt && u > 0 && Math.random() < dt * (q.whole ? 90 : 15)) {
        const wide = q.whole ? 4 : 0.8;
        fx.spark(_p.x + rand(-wide, wide), _p.y + rand(-wide, wide), _p.z + rand(-wide, wide), rand(-3, 3), rand(-3, 3), rand(-3, 3), rand(0.4, 0.9), rand(0.16, 0.42), 1.1, 0.55, 3.1, 0, 1);
      }
      if (u === 1) {
        q.on = false;
        q.den.take(q.to, q.whole ? 1 : 0.12);
      }
      const k = q.on ? 1 - 0.6 * smooth(0.55, 1, s) : 0.01;
      _s.copy(q.size).multiplyScalar(k);
      if (q.whole) {
        q.whole.position.copy(_p);
        q.whole.quaternion.copy(q.q);
        q.whole.scale.copy(_s);
        q.whole.visible = q.on;
      } else _m.compose(_p, q.q, _s).toArray(a, i * 16);
    });
    this.wreck.instanceMatrix.needsUpdate = true;
    if (t > Math.max(this.last, starts(this.dens.length - 1, STRANDS - 1) + RUN + TAIL)) this.end();
  }
  /** The blow itself. */
  flare() {
    const { x, y, z } = this.heart,
      { fx } = this;
    for (let i = 0; i < 240; i++) {
      const a = rand(TAU),
        u = rand(-1, 1),
        q = Math.sqrt(1 - u * u),
        v = rand(26, 120),
        w = Math.random() < 0.35;
      fx.spark(x, y, z, Math.cos(a) * q * v, u * v, Math.sin(a) * q * v, rand(0.5, 1.5), rand(0.14, 0.4), w ? 2.2 : 0.9, w ? 1.9 : 0.4, 3.2, 0, 2.4);
    }
    fx.shock(x, y, z, 62, 0.7, 1.5, 1.2, 2.6, false);
    fx.shock(x, y, z, 95, 1.6, 0.7, 0.35, 1.9);
    fx.flash(x, y, z, 34, 0.14, 1.5, 1.2, 2.4);
    fx.light(x, y, z, 0xa88cff, 900, 0.6);
    this.audio.shatter();
  }
}
/** When a stream sets off: all of them to one ring close together, and then the next. */
const starts = (den: number, strand: number) => 0.08 + den * TURN + strand * 0.16;

/** Every stream there is, in one draw: ribbons that face you, along the same kind of way as the pieces go. */
const streams = () => {
  const strip = new THREE.PlaneGeometry(2, 1, 4, 72).translate(0, 0.5, 0),
    g = new THREE.InstancedBufferGeometry(),
    q = seeded(5150),
    lane: number[] = [],
    lean: number[] = [],
    vec = () => Array.from({ length: DENS }, () => new THREE.Vector3());
  g.index = strip.index;
  g.attributes.position = strip.attributes.position;
  for (let d = 0; d < DENS; d++)
    for (let k = 0; k < STRANDS; k++) {
      lane.push(d, starts(d, k), k ? 2.4 + q() * 1.6 : 6.4, q() * 40); // which ring, when, how wide, and a number of its own
      lean.push((q() - 0.5) * 90, 18 + q() * 34, (q() - 0.5) * 60); // the way it leaves by
    }
  g.setAttribute('aLane', new THREE.InstancedBufferAttribute(new Float32Array(lane), 4));
  g.setAttribute('aLean', new THREE.InstancedBufferAttribute(new Float32Array(lean), 3));
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uTime: TIME, uT: { value: 0 }, uFrom: { value: new THREE.Vector3() }, uTo: { value: vec() }, uOut: { value: vec() } },
      vertexShader: /* glsl */ `
        attribute vec4 aLane;
        attribute vec3 aLean;
        uniform float uTime, uT;
        uniform vec3 uFrom, uTo[${DENS}], uOut[${DENS}];
        varying vec3 vW;
        varying vec4 vS; // across, metres along, how far from either end, its own number
        vec3 way(float s, vec3 to, vec3 out_){
          float r = 1. - s;
          vec3 p = (uFrom + aLean * vec3(.12, .34, .12) - vec3(0., 9., 0.)) * r * r * r + (uFrom + aLean) * 3. * r * r * s + (to + out_ * 52.) * 3. * r * s * s + (to - out_ * 3.) * s * s * s;
          // it writhes, and is still at both ends
          float a = s * 17. - uTime * 5. + aLane.w;
          return p + vec3(sin(a), cos(a * .8), sin(a * 1.3 + 2.)) * 3.4 * sin(3.14159 * s);
        }
        void main(){
          int d = int(aLane.x + .5);
          float t = uT - aLane.y, head = clamp(t / ${RUN.toFixed(3)}, 0., 1.), tail = clamp((t - ${TAIL.toFixed(3)}) / ${RUN.toFixed(3)}, 0., 1.);
          head = head * head * (1.6 - .6 * head); // slow to leave, and fast into the ring
          tail = tail * tail * (1.6 - .6 * tail);
          float k = position.y, s = mix(tail, head, k);
          vec3 p = way(s, uTo[d], uOut[d]), along = way(min(s + .01, 1.), uTo[d], uOut[d]) - way(max(s - .01, 0.), uTo[d], uOut[d]);
          vec3 side = normalize(cross(along, p - cameraPosition) + 1e-5);
          float wide = aLane.z * (.35 + .65 * smoothstep(1., .3, s)) * smoothstep(0., .22, k) * smoothstep(1., .9, k) * step(1e-4, head - tail);
          p += side * position.x * wide;
          vW = p;
          vS = vec4(position.x, s * 210., min(k, 1. - k), aLane.w);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: /* glsl */ `
        ${GL_NOISE}
        ${GL_VOID}
        uniform float uTime;
        varying vec3 vW;
        varying vec4 vS;
        void main(){
          float x = abs(vS.x), z = vS.y * .11 - uTime * 3.2 + vS.w;
          float n = fbm(vec2(vS.x * 1.3 + vS.w, z)), torn = x + (n - .5) * 1.1;
          float a = 1. - smoothstep(.62, .82, torn);
          if (a < .02) discard;
          float burn = smoothstep(.46, .72, torn);
          vec3 c = voidSky(normalize(vW - cameraPosition), vec2(vS.w), uTime);
          c += mix(vec3(.34, .16, 1.35), vec3(1.1, .9, 2.3), smoothstep(.62, .78, torn)) * burn;
          // threads dragged along inside it
          c += vec3(.5, .34, 1.5) * smoothstep(.09, .0, abs(vn(vec2(vS.x * 3.4, z * .7)) - .5)) * .7;
          gl_FragColor = vec4(c, a);
        }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
};
