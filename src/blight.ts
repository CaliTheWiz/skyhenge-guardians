/* SKYHENGE GUARDIANS / blight.ts
   What the void has left in the awake world: six of its crystals, four out on the ground and two down inside, each in a ring of black thorns. Round each of them nothing grows. When
   one breaks, what lives there comes back from that place outward, in a wave of light. Broken ones stay broken in the save. */
import * as THREE from 'three';
import { TAU, clamp, seeded, smooth } from './config';
import { Crowned } from './crowned';
import { GLOBE } from './globe';
import { GL_LIGHT } from './soil';
import type { Globe } from './globe';
import type { Making } from './making';
import type { SandMark } from './types';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const BLIGHTS = 6;
const OUTSIDE = 4,
  /** How far round a crystal everything is dead, out on the ground and inside, how hard a crystal is, how high over the ground it hangs, and how long it takes to heal. */
  WIDE = [175, 105],
  HARD = 20,
  HIGH = 25,
  HEALS = 4.5,
  THORNS = 13;
/** `blighted`: how dead it is somewhere, how much of the wave that heals it is just going over, and how far off the crystal is. */
export const GL_BLIGHT = /* glsl */ `
  uniform vec4 uBlight[${BLIGHTS}]; uniform float uHeal[${BLIGHTS}];
  vec3 blighted(vec3 p){
    vec3 o = vec3(0., 0., 999.); float w = 11. * sin(p.x * .061 + p.y * .043) + 9. * sin(p.y * .083 - p.z * .057 + 2.) + 6. * sin(p.z * .17 + p.x * .13);
    for (int i = 0; i < ${BLIGHTS}; i++) { vec4 b = uBlight[i]; if (b.w < 1.) continue; float d = length(p - b.xyz), h = uHeal[i];
      o = vec3(max(o.x, smoothstep(18., -30., d + w - b.w) * (h > 0. ? smoothstep(-22., 6., d + w * .6 - h) : 1.)), max(o.y, h > 0. ? smoothstep(26., 0., abs(d + w * .6 - h)) * smoothstep(b.w + 40., b.w - 30., h) : 0.), min(o.z, d)); }
    return o; }
  // the same for what is known to lie in one of them and in no other
  vec3 blightedBy(int i, vec3 p){
    vec4 b = uBlight[i]; if (b.w < 1.) return vec3(0., 0., 999.);
    float w = 11. * sin(p.x * .061 + p.y * .043) + 9. * sin(p.y * .083 - p.z * .057 + 2.) + 6. * sin(p.z * .17 + p.x * .13), d = length(p - b.xyz), h = uHeal[i];
    return vec3(smoothstep(18., -30., d + w - b.w) * (h > 0. ? smoothstep(-22., 6., d + w * .6 - h) : 1.), h > 0. ? smoothstep(26., 0., abs(d + w * .6 - h)) * smoothstep(b.w + 40., b.w - 30., h) : 0., d); }`;
/** The same for whatever lies dead or not before anybody comes. */
export const blightLight = () => ({ uBlight: { value: Array.from({ length: BLIGHTS }, () => new THREE.Vector4()) }, uHeal: { value: new Array<number>(BLIGHTS).fill(0) }, uJoy: { value: new THREE.Vector4(0, 0, 0, -1) } });

export interface Sore {
  /** Where its crystal is and which way is up there, both the world's own. */
  readonly at: THREE.Vector3;
  readonly up: THREE.Vector3;
  readonly inside: boolean;
  /** Seconds since its crystal broke, or less than nothing. */
  t: number;
}

export class Blight {
  readonly root = new THREE.Group();
  readonly sores: Sore[] = [];
  /** The crystals, for whatever shoots at them. They are there before they have a place. */
  readonly marks: SandMark[] = Array.from({ length: BLIGHTS }, () => ({ kind: 'sand', role: 'boss', pos: V(), vel: V(), r2: 25 ** 2, alive: false, sh: 0, hp: 0, hit: 0 }));
  /** What keeps each of them (guards.ts): two inside, where there is less room, and three out on the ground. The places are filled in later. */
  readonly posts = this.marks.map((m, i) => ({
    at: m.pos,
    up: V(0, 1, 0),
    n: i < OUTSIDE ? 3 : 2,
    over: i === OUTSIDE ? 10 : 30,
    wide: i < OUTSIDE ? 64 : i === OUTSIDE ? 40 : 54,
    whole: () => this.on && !!this.sores[i] && this.sores[i].t < 0,
    // nothing goes for a ship through the ground
    sees: (p: THREE.Vector3) => this.globe.within(_p.subVectors(p, this.light.uHome.value as THREE.Vector3)) > 0.6 === i >= OUTSIDE,
  }));
  /** One has broken: which, and where. */
  onBreak: (i: number, at: THREE.Vector3) => void = () => {};
  private readonly gems = new Crowned(this.root, BLIGHTS, 3);
  /** The thorns, as places that stop a ship. */
  private readonly thorns: { readonly at: THREE.Vector3; readonly r: number; readonly i: number }[] = [];
  private on = false;

  constructor(
    private readonly globe: Globe,
    private readonly light: ReturnType<typeof blightLight> & Record<string, THREE.IUniform>,
  ) {}
  /** Which of the places outside a spot of the ground lies in, or -1. */
  at(n: THREE.Vector3) {
    return this.sores.findIndex(s => !s.inside && s.up.angleTo(n) * GLOBE.R < WIDE[0] + 45);
  }
  get left() {
    return this.sores.filter(s => s.t < 0).length;
  }
  /** Finds the places, once the ground is there. */
  *raise(): Making<void> {
    const { globe } = this,
      r = seeded(6121),
      p = V(),
      q = V(),
      put = (at: THREE.Vector3, up: THREE.Vector3, inside: boolean) => this.sores.push({ at, up, inside, t: -1 });
    for (let tries = 0; tries < 20000 && this.sores.length < OUTSIDE; tries++) {
      if (tries % 400 === 399) yield;
      const z = r() * 2 - 1,
        a = r() * TAU,
        k = Math.sqrt(1 - z * z);
      p.set(Math.cos(a) * k, Math.sin(a) * k, z);
      const h = globe.height(p);
      if (h < 12 || h > 48 || this.sores.some(s => s.up.angleTo(p) < 1.25) || globe.mouths.some(m => m.n.angleTo(p) * GLOBE.R < m.r + 90) || globe.glade.n.angleTo(p) * GLOBE.R < 170) continue;
      // level enough, and mostly dry
      const x = q.set(-p.y, p.x, 0).normalize().clone(),
        y = V().crossVectors(p, x);
      let worst = 0,
        wet = 0;
      for (let i = 0; i < 12; i++) {
        const b = (i / 12) * TAU,
          far = i % 2 ? 0.055 : 0.16,
          e = globe.height(q.copy(p).addScaledVector(x, Math.cos(b) * far).addScaledVector(y, Math.sin(b) * far).normalize());
        if (i % 2) worst = Math.max(worst, Math.abs(e - h));
        wet += +(e < GLOBE.sea);
      }
      if (worst > 14 || wet > 2) continue;
      put(p.clone().multiplyScalar(GLOBE.R + h + HIGH), p.clone(), false);
    }
    // in the wide place under the hills, over its floor
    const mid = globe.ways[5].at[13],
      up = mid.clone().normalize();
    put(this.floor(mid, up), up, true);
    // and in the hollow, on the wall that is farthest from every way in
    let far = 0;
    for (let i = 0; i < 300; i++) {
      const y = 1 - ((i + 0.5) / 300) * 2;
      q.set(Math.cos(i * 2.39996) * Math.sqrt(1 - y * y), y, Math.sin(i * 2.39996) * Math.sqrt(1 - y * y));
      const d = Math.min(...globe.ways.filter(w => w.deep).map(w => w.at[w.at.length - 1].angleTo(q)));
      if (d > far) [far] = [d, p.copy(q)];
    }
    const away = p.clone().negate();
    put(this.floor(p.clone().multiplyScalar(150), away), away, true);
    this.sores.forEach((s, i) => {
      this.marks[i].pos.copy(s.at).add(this.light.uHome.value as THREE.Vector3);
      this.posts[i].up.copy(s.up);
    });
    yield;
    this.grow();
  }
  /** From a point in the open down to where the crystal hangs over the ground there. */
  private floor(from: THREE.Vector3, up: THREE.Vector3) {
    const p = from.clone();
    for (let i = 0; i < 80 && this.globe.depth(p) > HIGH - 1; i++) p.addScaledVector(up, -2);
    return p;
  }
  /** Thorns in a ring, bent in over the crystal. */
  private grow() {
    const { globe, sores } = this,
      r = seeded(808),
      g = thorn(),
      im = new THREE.InstancedMesh(
        g,
        new THREE.ShaderMaterial({
          uniforms: this.light,
          vertexShader: /* glsl */ `attribute vec2 own; varying vec3 vP, vN, vW; varying float vH; uniform float uTime; ${GL_BLIGHT}
            void main(){ float h = uHeal[int(own.x + .5)], gone = smoothstep(4., 70., h - own.y * 18.); vH = position.y; vec3 p = position; p.xz *= 1. - gone; p.y = p.y * (1. - gone * .55) - gone * .2; p.xz += sin(uTime * .7 + own.y * 40.) * .012 * p.y * p.y;
              vec4 q = instanceMatrix * vec4(p, 1.); vP = q.xyz; vN = mat3(instanceMatrix) * normal; vec4 w = modelMatrix * q; vW = w.xyz; gl_Position = gone < 1. && uBlight[int(own.x + .5)].w > 1. ? projectionMatrix * viewMatrix * w : vec4(2., 2., 2., 1.); }`,
          fragmentShader: /* glsl */ `varying vec3 vP, vN, vW; varying float vH; ${GL_LIGHT} ${GL_BLIGHT}
            void main(){ vec3 n = normalize(vN), d = normalize(vW - cameraPosition); float in1 = smoothstep(75., 12., blighted(vP).z), rim = pow(1. - abs(dot(n, d)), 3.), rib = abs(fract(vH * 13. + .15 * sin(vH * 40.)) - .5);
              vec3 c = mix(vec3(.030, .020, .045), vec3(.085, .06, .12), smoothstep(.1, .4, rib)) * lamp(vP, n, 0.) * 1.1 + vec3(.55, .42, 1.1) * rim * .55 + vec3(2.3, .28, .95) * (in1 * rim * .5 + smoothstep(.06, .0, rib) * .45 * (1. - vH) * (.5 + .5 * sin(uTime * 2.2 - vH * 9.)));
              gl_FragColor = vec4(aired(c, vW, 0.), 1.); }`,
        }),
        sores.length * THORNS,
      ),
      own = new Float32Array(sores.length * THORNS * 2),
      p = V(),
      x = V(),
      y = V(),
      z = V(),
      m = new THREE.Matrix4();
    sores.forEach((s, i) => {
      x.crossVectors(s.up, Math.abs(s.up.y) < 0.8 ? V(0, 1, 0) : V(1, 0, 0)).normalize();
      z.crossVectors(x, s.up);
      const X = x.clone(),
        Z = z.clone();
      for (let j = 0; j < THORNS; j++) {
        const a = ((j + (r() - 0.5) * 0.7) / THORNS) * TAU,
          out = 21 + 15 * r(),
          tall = (s.inside ? 19 : 25) + 17 * r(),
          to = V().addScaledVector(X, Math.cos(a)).addScaledVector(Z, Math.sin(a));
        p.copy(s.at).addScaledVector(to, out);
        for (let k = 0; k < 50 && globe.depth(p) > -3; k++) p.addScaledVector(s.up, -1.5);
        // out from the crystal at the foot and back over it at the tip
        y.copy(s.up).addScaledVector(to, 0.22).normalize();
        x.copy(to).addScaledVector(y, -to.dot(y)).normalize();
        z.crossVectors(x, y);
        m.makeBasis(x, y, z).scale(p.clone().set(tall, tall, tall)).setPosition(p);
        im.setMatrixAt(i * THORNS + j, m);
        own.set([i, r()], (i * THORNS + j) * 2);
        for (const h of [0.2, 0.45, 0.68]) this.thorns.push({ at: V(bend(h), h, 0).applyMatrix4(m).add(this.light.uHome.value as THREE.Vector3), r: tall * 0.1 * (1 - h), i });
      }
    });
    g.setAttribute('own', new THREE.InstancedBufferAttribute(own, 2));
    im.frustumCulled = false;
    this.root.add(im);
  }
  /** `broken` is which of them this save has broken already. */
  begin(on: boolean, broken: readonly number[]) {
    this.on = on;
    this.sores.forEach((s, i) => {
      s.t = broken.includes(i) ? 99 : -1;
      Object.assign(this.marks[i], { hp: HARD, hit: 0, alive: false });
    });
    this.light.uJoy.value.w = -1;
  }
  /** `here` is whether anybody can shoot at them. */
  update(dt: number, here: boolean) {
    const { uBlight, uHeal, uJoy } = this.light;
    this.sores.forEach((s, i) => {
      const m = this.marks[i],
        wide = WIDE[+s.inside];
      if (s.t >= 0) s.t += dt;
      m.hit = Math.max(0, m.hit - dt * 5);
      m.alive = this.on && here && s.t < 0;
      if (s.t < 0) this.gems.show(i, dt, s.at, _q.setFromUnitVectors(UP, s.up), 7.5, m.hp / HARD, m.hit);
      else this.gems.hide(i);
      const k = s.t / HEALS;
      uBlight.value[i].set(s.at.x, s.at.y, s.at.z, k < 1 ? wide : 0);
      uHeal.value[i] = s.t < 0 ? 0 : 1 + (wide + 45) * (1 - (1 - clamp(k, 0, 1)) ** 1.8);
    });
    // and a wave of light goes on over the land from there
    if (uJoy.value.w >= 0 && (uJoy.value.w += dt * 210) > (this.left ? 750 : 1900)) uJoy.value.w = -1;
  }
  hurt(c: SandMark, dmg: number) {
    const i = this.marks.indexOf(c),
      s = this.sores[i];
    if (!s || !c.alive) return false;
    c.hp -= dmg;
    c.hit = 1;
    if (c.hp > 0) return false;
    c.alive = false;
    s.t = 0;
    this.light.uJoy.value.set(c.pos.x, c.pos.y, c.pos.z, 0);
    this.onBreak(i, c.pos);
    return true;
  }
  /** The thorn that a ship at this point is touching. */
  solid(p: THREE.Vector3) {
    if (!this.on) return undefined;
    return this.thorns.find(q => this.sores[q.i].t < 0 && q.at.distanceToSquared(p) < (q.r + 1.6) ** 2);
  }
}
const UP = V(0, 1, 0),
  _p = V(),
  _q = new THREE.Quaternion();
/** How far a thorn has bent at that height. */
const bend = (h: number) => 0.26 * h - 0.62 * h * h * h;
/** One thorn, 1 high, that leans out along x and hooks back. */
function thorn() {
  const g = new THREE.CylinderGeometry(0.004, 0.085, 1, 6, 9).translate(0, 0.5, 0),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const h = p.getY(i),
      fat = 1 + 0.5 * smooth(0.25, 0, h);
    p.setXYZ(i, p.getX(i) * fat + bend(h), h, p.getZ(i) * fat);
  }
  g.computeVertexNormals();
  return g;
}
