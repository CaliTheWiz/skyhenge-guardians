/* SKYHENGE GUARDIANS / breakout.ts
   Where the course over the frozen sea ends: a ring of stones, and the octopus that comes up through the ice in the middle of it. It lies in wait there as a shadow with its arms
   spread, the sea cracks from side to side and swells, and then it is out, with the ice of a whole sea flying off it. `begin` starts that, and the rest runs by itself. */
import * as THREE from 'three';
import { carveGeometry } from './bake';
import { ICE_RING } from './carvings';
import { TAU, lerp, seeded, smooth } from './config';
import { TEETH } from './icefield';
import { GL_AIRY, SEA, aired } from './icelook';
import { noise } from './icework';
import { REGAL, patinaMaterial } from './patina';
import { GL_TURN, plates } from './icebreak';
import { inscribe } from './runes';
import { GeoBatch, M } from './world';
import type { Icefield } from './icefield';
import type { Block, Hard } from './icework';
import type { Kraken } from './kraken';
import type { Making } from './making';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** How wide the hole is, and when what happens, in seconds. */
export const HOLE = 112,
  WHEN = { crack: 0.5, burst: 5.6, roar: 9, over: 10.7 } as const;
/** When it knocks at the ice from below, and how far that cracks each time. */
const KNOCKS = [[0.5, 0.3], [1.25, 0.5], [1.95, 0.72]] as const;
const STONE = [0xd6dbe6, 0xcbd1df, 0xe0e3ea, 0xbfc7d8],
  ROUND = 252, // how far from the middle the stones stand
  GATES = 9,
  HIGH = 82;

/** One stone: it cannot be flown through. */
export class Slab implements Hard {
  readonly on = true;
  readonly vel = V();
  readonly mid = V();
  readonly reach: number;
  private readonly back: THREE.Matrix4;
  private readonly turn: THREE.Quaternion;
  constructor(
    at: THREE.Matrix4,
    private readonly half: THREE.Vector3,
  ) {
    this.turn = new THREE.Quaternion();
    at.decompose(this.mid, this.turn, _a);
    this.back = at.clone().invert();
    this.reach = half.length();
  }
  far(p: THREE.Vector3) {
    const q = _a.copy(p).applyMatrix4(this.back),
      { half: h } = this,
      x = Math.abs(q.x) - h.x,
      y = Math.abs(q.y) - h.y,
      z = Math.abs(q.z) - h.z;
    return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(0, Math.max(x, y, z));
  }
  out(p: THREE.Vector3, to: THREE.Vector3) {
    const q = to.copy(p).applyMatrix4(this.back),
      { half: h } = this,
      x = Math.abs(q.x) - h.x,
      y = Math.abs(q.y) - h.y,
      z = Math.abs(q.z) - h.z,
      m = Math.max(x, y, z);
    if (m > 0) q.set(Math.max(x, 0) * Math.sign(q.x), Math.max(y, 0) * Math.sign(q.y), Math.max(z, 0) * Math.sign(q.z));
    else q.set(x === m ? Math.sign(q.x) : 0, y === m ? Math.sign(q.y) : 0, z === m ? Math.sign(q.z) : 0);
    return q.normalize().applyQuaternion(this.turn);
  }
}
/** A dressed stone that has stood in the wind for a long time. */
export function dressed(w: number, h: number, d: number, seed: number, taper = 0.14) {
  const g = new THREE.BoxGeometry(w, h, d, Math.max(2, Math.round(w / 4)), Math.max(2, Math.round(h / 5)), Math.max(2, Math.round(d / 4))),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      e = (Math.abs(x) / (w / 2)) * (Math.abs(z) / (d / 2)),
      k = (1 - taper * (y / h + 0.5)) * (1 - 0.08 * e ** 6),
      a = (noise(x * 0.09 + seed, y * 0.06, z * 0.09) - 0.5) * 3.4,
      b = (noise(x * 0.1, seed, z * 0.1 + y * 0.04) - 0.5) * 3;
    p.setXYZ(i, x * k + a * Math.sign(x) * 0.7, y + (Math.abs(y) > h * 0.49 ? b : 0), z * k + a * Math.sign(z) * 0.5);
  }
  return g;
}

/** The ice over it, in pieces from the first. `uLift` swells it, `uT` is how long ago it broke. */
const plateMaterial = (u: object) =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...u, uT: { value: 0 }, uLift: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec3 aMid; attribute float aBy; uniform float uT, uLift; varying vec3 vP, vO, vN;
      ${GL_TURN}
      void main(){
        vec3 p = position - aMid, n = normal; float r = length(aMid.xz) / ${HOLE.toFixed(1)}, t = max(uT - r * .22, 0.), h = fract(aBy * 7.31), l = uLift * (1. - r * r); vec2 o = normalize(aMid.xz + 1e-3);
        mat3 m = turn(normalize(vec3(o.y, 0., -o.x) + (vec3(h, fract(aBy * 3.7), fract(aBy * 11.3)) - .5) * .9), -l * (.10 + .22 * r) - t * (1.1 + 3.4 * fract(aBy * 5.9))); p = m * p; n = m * n;
        vec3 v = vec3(o.x, 0., o.y) * (16. + 40. * fract(aBy * 2.3) + 24. * r); v.y = 128. * (1.15 - r * .75) * (.6 + .6 * h);
        vec3 at = aMid + vec3(0., l * 13. * (.8 + .4 * h), 0.) + v * t; p = p * smoothstep(24., 120., distance((modelMatrix * vec4(at, 1.)).xyz, cameraPosition) + 120. * step(t, 0.)) + at; p.y -= 34. * t * t; if (t > 0. && p.y < -14.) p = vec3(0., -60., 0.);
        vec4 w = modelMatrix * vec4(p, 1.); vP = position; vO = w.xyz; vN = mat3(modelMatrix) * n; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vP, vO, vN; ${GL_AIRY} uniform sampler2D uPage; uniform float uT, uLift;
      void main(){ vec3 N = normalize(vN), V = normalize(cameraPosition - vO); if (dot(N, V) < 0.) N = -N; vec4 a = texture2D(uPage, vP.xz * .019), b = texture2D(uPage, vP.xz * .0071 + .3); float F = pow(1. - clamp(dot(N, V), 0., 1.), 4.), up = smoothstep(.5, .9, abs(N.y));
        vec3 c = mix(vec3(.03, .17, .22), vec3(.10, .40, .47), a.r) + vec3(.34, .60, .66) * a.g * .5; c = mix(c, vec3(.52, .60, .72), smoothstep(.50, .62, b.r) * up); c = mix(vec3(.20, .58, .66) + vec3(.3, .5, .5) * a.g, c, up); c = c * (.55 + .6 * max(N.y, 0.)) + vec3(.5, .24, .12) * max(dot(N, vec3(-.52, .27, -.81)), 0.); vec3 R = reflect(-V, N); R.y = abs(R.y); c = mix(c, skyAt(R, 2.), .08 + .6 * F);
        gl_FragColor = vec4(hazed(c, vO), 1.); }`,
  });
export class Breakout {
  /** Seconds since it began, or below 0. */
  t = -1;
  private readonly teeth: { b: Block; a: number; r: number; lag: number }[] = [];
  private star!: ReturnType<Icefield['star']>;
  ice!: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** It knocks, for the first, second or third time, and then the ice begins to go. */
  onKnock: (n: number) => void = () => {};
  onCrack: () => void = () => {};
  onBurst: () => void = () => {};
  onRoar: () => void = () => {};

  constructor(
    private readonly field: Icefield,
    private readonly kraken: Kraken,
  ) {}
  get out() {
    return this.t >= WHEN.burst;
  }
  /** It is out, and there is nothing more to come. */
  get over() {
    return this.t >= WHEN.over;
  }
  *raise(): Making<void> {
    const { field } = this,
      { ring, root, air } = field,
      b = new GeoBatch(seeded(5), 0.3),
      gold = new GeoBatch(seeded(6)),
      cut = new GeoBatch(seeded(7)),
      q = seeded(12);
    b.patina = gold.patina = true;
    cut.lit = false;
    const band = (w: number, h: number, d: number, at: THREE.Matrix4) => gold.add(new THREE.BoxGeometry(w, h, d, 6, 1, 2), at, 0xffffff, { gold: 1, rough: 0.35 }),
      legs = ICE_RING.legs.flatMap(l => l.split(' '));
    let said = 0;
    for (let i = 0; i < GATES; i++) {
      const a = (i / GATES) * TAU, // the first is the way in
        at = M(ring.x + Math.sin(a) * ROUND, SEA, ring.z + Math.cos(a) * ROUND, 0, a),
        lone = i === 4,
        open = i === 3 || lone; // what lay across this one has come down
      for (const k of lone ? [-1] : [-1, 1]) {
        const m = at.clone().multiply(M(k * 29, HIGH / 2 - 7, 0, (q() - 0.5) * 0.03, (q() - 0.5) * 0.08, (q() - 0.5) * 0.03 - (i === 3 && k > 0 ? 0.13 : 0)));
        b.add(dressed(23, HIGH + 8, 15, i * 3.7 + k), m, STONE[(q() * 4) | 0], { jitter: 0.05 });
        field.ice.more.push(new Slab(m, V(11.2, HIGH / 2 + 4, 7.3)));
        for (const f of [0, Math.PI]) {
          const s = m.clone().multiply(M(0, 0, 0, 0, f)).multiply(M(0, 0, 7.5));
          band(23, 2.6, 1.6, s.clone().multiply(M(0, HIGH / 2 - 5, -0.9)));
          band(24.5, 2, 1.8, s.clone().multiply(M(0, -6, 0.1)));
          inscribe(cut, legs[said++ % legs.length], s.clone().multiply(M(0, 15, 0.05)), { size: 2.4, room: 31, down: true, deep: 0.9 });
        }
      }
      if (open) {
        if (!lone) {
          const m = at.clone().multiply(M(3, 7, 34, 0.1, 0.5, 0.06));
          b.add(dressed(80, 15, 18, 60 + i, 0), m, STONE[1], { jitter: 0.05 });
          field.ice.more.push(new Slab(m, V(40, 7.5, 9)));
        }
        continue;
      }
      const m = at.clone().multiply(M(0, HIGH + 4, 0, 0, 0, (q() - 0.5) * 0.02));
      b.add(dressed(86, 16, 19, 50 + i * 2.3, 0), m, STONE[(q() * 4) | 0], { jitter: 0.05 });
      field.ice.more.push(new Slab(m, V(43, 8, 9.5)));
      for (const f of [0, Math.PI]) {
        const s = m.clone().multiply(M(0, 0, 0, 0, f)).multiply(M(0, 0, 10));
        band(84, 1.5, 1.4, s.clone().multiply(M(0, 5.7, -0.2)));
        band(84, 1.5, 1.4, s.clone().multiply(M(0, -5.7, -0.2)));
        inscribe(cut, ICE_RING.tops[(i * 2 + (f ? 1 : 0)) % ICE_RING.tops.length], s.clone().multiply(M(0, 0, 0.1)), { size: 2.1, room: 72, deep: 0.9 });
      }
    }
    yield;
    const stone = patinaMaterial('stone', { envMapIntensity: 1.3 }, { wear: 0.9, dirt: 0.35 }, aired(air, 1), 'iced-stone');
    root.add(new THREE.Mesh(carveGeometry(b.build(), 0.6, 40), stone));
    yield;
    root.add(new THREE.Mesh(carveGeometry(gold.build(), 0.2), patinaMaterial('obsidian', { metalness: 0.3, envMapIntensity: 1.6 }, REGAL, aired(air), 'prop-iced')));
    root.add(new THREE.Mesh(cut.build(), new THREE.ShaderMaterial({ uniforms: air.u, vertexShader: 'varying vec3 vO; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vO = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: `varying vec3 vO; ${GL_AIRY} uniform float uTime; void main(){ gl_FragColor = vec4(hazed(vec3(.45, 1.35, 1.75) * (.8 + .2 * sin(uTime * 1.3 + vO.x * .05 + vO.z * .03)), vO), 1.); }` })));
    yield;
    this.star = field.star(99);
    this.ice = new THREE.Mesh(plates(91, HOLE, [0, 0.14, 0.27, 0.42, 0.58, 0.77, 1.04], 17, [3, 4]), plateMaterial(air.u));
    this.ice.position.copy(ring);
    this.ice.frustumCulled = false;
    root.add(this.ice);
    for (let i = 0; i < TEETH; i++) {
      const a = ((i + 0.5 + (q() - 0.5) * 0.5) / TEETH) * TAU;
      this.teeth.push({ b: field.ice.put('blades', 0, 0, 0, { size: 0.55 + q() * 0.5, clear: 0.95, loose: true }), a, r: HOLE + 12 + q() * 26, lag: q() * 0.25 });
    }
  }
  /** Another one, somewhere else, after the first is over: `tell` is called while the ice swells there, with how far that is, from 0 to 1, and `blow` when it gives. */
  tell(at: THREE.Vector3, size: number, k: number) {
    const { star, ice, more } = this;
    if (more.step !== 'tell') {
      more.step = 'tell';
      star.at(at.x, at.z, HOLE * 1.5 * size);
      this.onTell(at);
    }
    more.size = size;
    more.at.copy(at).setY(SEA);
    star.mesh.position.set(at.x, SEA + 0.12, at.z);
    star.set(smooth(0, 0.8, k), k ** 2);
    ice.position.copy(more.at);
    ice.scale.setScalar(size);
    ice.visible = k > 0.5;
    ice.material.uniforms.uT.value = 0;
    ice.material.uniforms.uLift.value = smooth(0.5, 1, k) * (1 + 0.1 * Math.sin(k * 90));
  }
  /** The one it came out of at first is such a hole too, from then on. */
  settle() {
    Object.assign(this.more, { step: 'gone', t: 9, size: 1, wide: 1, hold: 1e9 });
    this.more.at.copy(this.field.ring);
    this.field.arena.copy(this.field.ring);
    this.field.gap.copy(this.field.ring);
  }
  /** `wide` is how much of a hole is left, as a share of what has flown off. */
  blow(wide = 0.9) {
    const { more, field } = this;
    more.step = 'gone';
    more.t = 0;
    more.wide = wide;
    more.hold = 1e9;
    field.arena.copy(more.at);
    field.gap.copy(more.at);
  }
  /** It freezes over, so many seconds from now. */
  shut(secs = 0) {
    this.more.hold = Math.min(this.more.hold, this.more.t + secs);
  }
  /** What was about to come up does not. */
  hush() {
    if (this.more.step === 'tell') this.still();
  }
  /** Nothing more is going on, and the ice is whole. */
  still() {
    const { more, star, ice } = this;
    more.step = 'none';
    star.mesh.visible = ice.visible = false;
    this.wide(0);
  }
  private wide(r: number) {
    this.field.sea.material.uniforms.uGone.value = r;
    this.field.gapWide = this.more.step === 'gone' ? r : 0;
    this.field.air.u.uGap.value.set(this.field.arena.x, this.field.arena.z, this.field.gapWide, 1);
  }
  private readonly more = { step: 'none' as 'none' | 'tell' | 'gone', at: V(), size: 1, t: 0, wide: 1, hold: 1e9 };
  private after(dt: number) {
    const { more, star, ice } = this;
    if (more.step !== 'gone') return;
    const s = (more.t += dt);
    ice.visible = s < 6;
    ice.material.uniforms.uT.value = s;
    ice.material.uniforms.uLift.value = 1;
    star.set(1, Math.exp(-s * 3), smooth(3.5, 1, s));
    star.mesh.visible = s < 3.5;
    const k = smooth(more.hold, more.hold + 2.4, s);
    this.wide(HOLE * more.size * more.wide * (0.35 + 0.65 * smooth(0, 0.35, s)) * (1 - k));
    if (k >= 1 && s > 6) this.still();
  }
  onTell: (at: THREE.Vector3) => void = () => {};
  reset() {
    this.more.step = 'none';
    this.field.gapWide = 0;
    this.field.air.u.uGap.value.set(0, 0, 0, 0);
    this.ice.scale.setScalar(1);
    this.ice.position.copy(this.field.ring);
    this.t = -1;
    this.star.mesh.visible = this.ice.visible = false;
    for (const t of this.teeth) t.b.on = false;
    this.field.sea.material.uniforms.uGone.value = 0;
  }
  begin() {
    if (this.t < 0) this.t = 0;
  }
  /** It has been out for a while, for whoever comes straight to it. */
  skip() {
    this.t = 0;
    for (let i = 0; i < 200; i++) this.update(0.0401, true);
  }
  update(dt: number, still = false) {
    if (this.t < 0) return;
    if (this.over) return this.after(dt);
    const was = this.t,
      t = (this.t += dt),
      passed = (w: number) => was < w && t >= w,
      { kraken, star, ice, field } = this,
      { ring } = field;
    if (t < WHEN.burst) {
      kraken.spread = smooth(0, 1.3, t);
      kraken.fury = smooth(1, WHEN.burst, t);
      if (passed(WHEN.crack)) star.at(ring.x, ring.z, HOLE * 1.5);
      // a blow from below, and it is a little further open, and jumps
      let open = 0,
        jump = 0;
      KNOCKS.forEach(([at, far], n) => {
        if (passed(at) && !still) this.onKnock(n);
        open = lerp(open, far, smooth(0, 0.16, t - at));
        if (t > at) jump = Math.max(jump, (0.1 + 0.07 * n) * Math.sin(Math.min((t - at) * 11, Math.PI)));
      });
      const last = WHEN.burst - 1.3,
        k = smooth(last, WHEN.burst, t);
      if (passed(last) && !still) this.onCrack();
      if (t > WHEN.crack) star.set(lerp(open, 1, k), 0.15 * open + 0.85 * k ** 2 + jump);
      const u = ice.material.uniforms;
      ice.visible = jump > 0 || k > 0;
      u.uLift.value = Math.max(jump, k ** 1.6 * (1 + 0.1 * Math.sin(t * 40)));
      u.uT.value = 0;
      return;
    }
    const s = t - WHEN.burst;
    if (passed(WHEN.burst) && !still) this.onBurst();
    if (passed(WHEN.roar) && !still) this.onRoar();
    ice.visible = s < 6;
    ice.material.uniforms.uT.value = s;
    field.sea.material.uniforms.uGone.value = HOLE * (0.35 + 0.65 * smooth(0, 0.5, s));
    star.set(1, Math.exp(-s * 3), smooth(3.5, 1, s));
    star.mesh.visible = s < 3.5;
    for (const { b, a, r, lag } of this.teeth) {
      const u = s - 0.12 - lag;
      if (u < 0) continue;
      const up = smooth(-0.25, 0.25, u) * 2 - 1;
      b.on = true;
      b.at.set(ring.x + Math.sin(a) * r, SEA - (1 - up) * 50 * b.size - 10 * b.size + 9 * Math.sin(Math.min(u * 8, Math.PI)), ring.z + Math.cos(a) * r);
      // leaning out, as it was pushed
      b.q.setFromEuler(_e.set(0.5, a, 0, 'YXZ'));
      b.vel.set(0, u < 0.25 ? 60 : 0, 0);
      b.glow = Math.exp(-u * 1.1);
      b.set();
    }
  }
}
const _a = V(),
  _e = new THREE.Euler();
