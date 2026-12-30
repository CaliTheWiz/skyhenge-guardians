/* SKYHENGE GUARDIANS / heart.ts
   The room with the heart of the Void Whale: wide enough to fly round it far off, with nothing pulling a ship to it. Vessels run from the heart to the walls to weave through, and
   pieces of the world the whale ate drift about it. Nine crystals hold the void's crust on it, all the way round, and can be shot from across the room.
   It fights back in two ways. Close by, thorns shoot out of the crust. Farther off, the heart swells and beats, and a ring of light runs out from it to the walls in the plane the ship
   flies in: whoever leaves that plane has it pass over or under them. */
import * as THREE from 'three';
import { TAU, lerp, rand, seeded, smooth } from './config';
import { Crowned } from './crowned';
import { GL_CLENCH, GL_LIGHT, Gut, HEART, ROOM, Skin, UP, flesh, wall } from './gut';
import { raise, stand } from './henges';
import type { AudioEngine } from './audio';
import type { PlayerSkiff } from './entities';
import type { Flows, Spot } from './gut';
import type { Making } from './making';
import type { SandMark } from './types';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Round the heart, all of them, and none where the way out is. */
const CRYSTALS = [V(0.1, 0.45, 0.9), V(0.95, 0.3, 0.2), V(-0.9, 0.35, 0.35), V(0.6, -0.5, 0.65), V(-0.5, -0.4, 0.75), V(0.75, -0.2, -0.65), V(-0.8, -0.25, -0.55), V(0.15, 0.35, -0.95), V(-0.05, -0.75, -0.5)].map(v => v.normalize());
export const BEATS = CRYSTALS.length;
const HP = 22,
  HURTS = { thorn: 14, ring: 16 } as const,
  THORN = { warn: 0.85, out: 0.14, stays: 0.9, long: 105, wide: 5, near: 125 } as const,
  /** How long the heart swells before a ring, how fast that runs, and how far above and below its plane it reaches. */
  RING = { warn: 1.05, pace: 118, tall: 9, thick: 9 } as const;
/** Two chambers above and a point below: how far out the heart goes that way, 1 for its size. */
const LOBES: readonly (readonly [way: THREE.Vector3, tight: number, much: number])[] = [
  [V(0.62, 0.66, 0.22).normalize(), 5, 0.3],
  [V(-0.6, 0.7, -0.1).normalize(), 5, 0.27],
  [V(-0.16, -1, 0.12).normalize(), 6, 0.42],
];
const shape = (n: THREE.Vector3) => LOBES.reduce((r, [w, k, m]) => r + m * Math.exp(-k * (1 - n.dot(w))), 0.77);
/** The vessels: out of the heart that way, into the wall that way, and how wide. */
const VESSELS: readonly (readonly [from: THREE.Vector3, to: THREE.Vector3, wide: number])[] = [
  [V(0.25, 1, 0.3), V(0.8, 0.62, 0.35), 17],
  [V(-0.35, 1, 0.1), V(-0.85, 0.55, 0.1), 15],
  [V(1, 0.05, -0.25), V(0.95, -0.15, -0.45), 11],
  [V(-1, -0.05, 0.1), V(-0.9, -0.4, 0.3), 12],
  [V(0.25, -0.6, 0.6), V(0.5, -0.8, 0.5), 10],
  [V(-0.4, 0.1, -0.9), V(-0.5, 0, -0.9), 13],
  [V(0.2, -0.9, -0.3), V(0.25, -0.9, -0.5), 10],
];
/** What is left of the world it ate: round the heart that far on, how high over the middle, how far off, and how large. */
const ISLES = [
  { kind: 'temples', a: 0.75, y: -70, r: 285, size: 1.25, lean: 0.2 },
  { kind: 'obelisks', a: 2.5, y: 95, r: 270, size: 1.15, lean: -0.3 },
  { kind: 'temples', a: 4.1, y: -20, r: 300, size: 1.05, lean: -0.15 },
  { kind: 'crags', a: 1.6, y: -170, r: 235, size: 0.8, lean: 0.6 },
  { kind: 'crags', a: 3.3, y: -120, r: 255, size: 0.7, lean: -0.5 },
  { kind: 'crags', a: 5.3, y: 60, r: 285, size: 0.75, lean: 0.9 },
  { kind: 'crags', a: 0.1, y: 170, r: 230, size: 0.6, lean: 0.4 },
] as const;

interface Thorn {
  readonly way: THREE.Vector3;
  t: number;
}
interface Ring {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** Across the plane it runs in. */
  readonly n: THREE.Vector3;
  /** Seconds, with the swell before it, or -1. */
  t: number;
  met: boolean;
}

export class Chamber {
  readonly root = new THREE.Group();
  readonly marks: SandMark[];
  left = BEATS;
  /** Seconds since the heart came free, below 0 until then. */
  free = -1;
  private readonly gone: { value: number[] };
  private readonly swell = { value: 0 };
  private readonly gems: Crowned;
  private readonly vessels: { readonly gut: Gut; readonly wide: number }[];
  private readonly isles = new THREE.Group();
  private lumps: readonly { readonly at: THREE.Vector3; readonly r: number }[] = [];
  private readonly thorns: Thorn[] = Array.from({ length: 16 }, () => ({ way: V(0, 1, 0), t: -1 }));
  private readonly spikes: THREE.InstancedMesh;
  private readonly thornT = new THREE.InstancedBufferAttribute(new Float32Array(16), 1);
  private readonly rings: Ring[];
  private nextThorn = 3;
  private nextRing = 4;
  private spin = 0;
  onHurt: (way: THREE.Vector3, much: number) => void = () => {};
  onBreak: (at: THREE.Vector3, left: number) => void = () => {};
  /** It swells, and then it beats. */
  onBeat: (out: boolean) => void = () => {};

  /** `door` is where the hall comes in, as it is seen from the heart. */
  constructor(
    private readonly own: Flows,
    private readonly audio: AudioEngine,
    private readonly door: THREE.Vector3,
  ) {
    this.gone = { value: CRYSTALS.map(() => 0) };
    const room = new THREE.Mesh(
      this.room(),
      flesh(
        own,
        `${GL_CLENCH} vec3 press(out float k){ k = uClench * -.6; return clench(position, uTime); }`,
        `o *= vec3(.62, .5, .7); // the far walls are half a sky
        vec2 q = vec2(vO.y * 22., vO.x * .16), id = floor(q); float r = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5); vec2 e = fract(q) - .5 - (vec2(fract(r * 7.), fract(r * 13.)) - .5) * .7; o += mix(vec3(.9, 1.1, 2.4), vec3(2.6, 1.8, .8), fract(r * 5.)) * smoothstep(.09, .0, length(e)) * step(.7, r) * (1. + vK * 1.6) * (.6 + .4 * sin(uTime * 2. + r * 40.));`,
      ),
    );
    room.frustumCulled = false;
    this.vessels = VESSELS.map(([a, b, wide], i) => {
      const from = a.clone().normalize(),
        to = b.clone().normalize(),
        bow = V().crossVectors(from, to).normalize().multiplyScalar(i % 2 ? 46 : -46),
        at = (f: number, k: number, r: number) => from.clone().lerp(to, f).normalize().multiplyScalar(r).addScaledVector(bow, k).add(HEART.at),
        start = shape(from) * HEART.R;
      return { gut: new Gut([at(0, 0, start * 0.72), at(0.02, 0, start + 26), at(0.4, 1, lerp(start, ROOM, 0.45)), at(0.8, -0.5, lerp(start, ROOM, 0.76)), at(1, 0, ROOM + 14)], 34, () => wide), wide };
    });
    const tubes = new Skin();
    for (const { gut, wide } of this.vessels) gut.skin(14, (s, a) => wide * (1 + 0.9 * smooth(46, 0, s) + 1.6 * smooth(gut.long - 60, gut.long, s) + 0.06 * Math.sin(a * 3 + s * 0.05)), tubes);
    const vein = new THREE.Mesh(
      tubes.build(),
      flesh(
        own,
        `${GL_CLENCH} uniform float uPulse; vec3 press(out float k){ k = exp(-pow((fract(aOwn.x / 210. - uPulse) - .5) * 9., 2.)); return clench(position + normal * k * 2.6, uTime); }`,
        'o = o * vec3(.62, .4, .42) + mix(vec3(1.5, .3, .45), vec3(3., 1.6, .5), uFree) * vK * (.3 + .9 * smoothstep(.5, .75, h));',
      ),
    );
    vein.frustumCulled = false;
    this.root.add(room, vein, this.heart(), this.isles);
    this.isles.position.copy(HEART.at);
    this.gems = new Crowned(this.root, BEATS);
    this.marks = CRYSTALS.map(c => ({ kind: 'sand', role: 'boss', pos: this.seat(c, 0, V()), vel: V(), r2: 20 * 20, alive: false, sh: 0, hp: 0, hit: 0 }));
    const spike = new THREE.ConeGeometry(1, 1, 7, 6).translate(0, 0.5, 0);
    spike.setAttribute('aT', this.thornT);
    this.spikes = new THREE.InstancedMesh(spike, this.spike(), this.thorns.length);
    this.spikes.frustumCulled = false;
    this.root.add(this.spikes);
    const band = ringShape(),
      rings = 3;
    this.rings = Array.from({ length: rings }, () => {
      const mesh = new THREE.Mesh(band, ringMaterial(own));
      mesh.frustumCulled = mesh.visible = false;
      mesh.renderOrder = 4;
      mesh.position.copy(HEART.at);
      this.root.add(mesh);
      return { mesh, n: V(0, 1, 0), t: -1, met: false };
    });
  }
  /** What takes a while to build. */
  *raise(): Making<void> {
    const sites: Record<string, [THREE.Matrix4, number][]> = {};
    for (const { kind, a, y, r, size, lean } of ISLES) {
      const at = V(Math.cos(a) * r, y, Math.sin(a) * r);
      (sites[kind] ??= []).push([stand(at, V(Math.sin(lean) * 0.8, 1, Math.sin(lean * 3) * 0.3).normalize(), V(-at.z, 0, at.x)), size]);
    }
    this.lumps = raise(this.isles, sites);
    yield;
  }

  /* ---- what it is made of ---- */
  private room() {
    const g = new THREE.SphereGeometry(ROOM, 104, 68),
      p = g.attributes.position as THREE.BufferAttribute,
      uv = g.attributes.uv,
      n = p.count,
      mid = new Float32Array(n * 3),
      own = new Float32Array(n * 2),
      v = V();
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(p, i).normalize();
      const a = uv.getX(i) * TAU,
        k = ROOM * (1 + 0.035 * Math.abs(Math.sin(a * 13)) + 0.018 * Math.sin(v.y * 19) + 0.012 * Math.sin(a * 7 + v.y * 9));
      own.set([2000 + v.y * 230, a * 5], i * 2);
      p.setXYZ(i, v.x * k + HEART.at.x, v.y * k + HEART.at.y, v.z * k + HEART.at.z);
      mid.set([HEART.at.x, HEART.at.y, HEART.at.z], i * 3);
    }
    g.setAttribute('aMid', new THREE.BufferAttribute(mid, 3));
    g.setAttribute('aOwn', new THREE.BufferAttribute(own, 2));
    // the way in, and the way out
    const idx: number[] = [],
      old = g.index!;
    for (let i = 0; i < old.count; i += 3) {
      const t = [0, 1, 2].map(k => old.getX(i + k));
      if (t.some(k => v.fromBufferAttribute(p, k).sub(HEART.at).normalize().dot(this.door) > 0.98 || v.dot(UP) > 0.974)) continue;
      idx.push(...t);
    }
    g.setIndex(idx);
    return g;
  }
  private spike() {
    return new THREE.ShaderMaterial({
      uniforms: this.own,
      vertexShader: 'attribute float aT; varying float vT, vY; varying vec3 vW, vN; void main(){ vec4 w = instanceMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(instanceMatrix) * normal); vT = aT; vY = position.y; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying float vT, vY; varying vec3 vW, vN; ${GL_LIGHT} void main(){ vec3 V = normalize(cameraPosition - vW), n = normalize(vN); float warn = smoothstep(0., ${THORN.warn.toFixed(2)}, vT) * step(vT, ${THORN.warn.toFixed(2)}); vec3 o = lit(vW, n, V, vec3(.05, .03, .08), 1.6) + vec3(1.1, .3, 1.8) * pow(1. - abs(dot(n, V)), 3.) * .8 + vec3(3.4, .5, 1.7) * (warn * (.5 + .5 * sin(vT * 40.)) + .5 * exp(-vY * 9.)); gl_FragColor = vec4(deep(o, vW), 1.); }`,
    });
  }
  /** The heart, and the crust round it in thick plates with its light between them, each held by the crystal nearest to it. */
  private heart() {
    const uniforms = { ...this.own, uGone: this.gone, uSwell: this.swell },
      g = new THREE.Group(),
      a = V(),
      meat = new THREE.IcosahedronGeometry(1, 28),
      q = meat.attributes.position;
    for (let i = 0; i < q.count; i++) {
      a.fromBufferAttribute(q, i).normalize();
      const k = shape(a) * (HEART.R - 9);
      q.setXYZ(i, a.x * k, a.y * k, a.z * k);
    }
    const core = new THREE.Mesh(
      meat,
      new THREE.ShaderMaterial({
        uniforms,
        // the two halves of it do not beat quite together, and cords of muscle run round it down to the point
        vertexShader: 'uniform float uBeat, uTime, uSwell; varying vec3 vW, vN, vP; void main(){ vec3 n = normalize(position); vP = n; vN = normalize(n + n * vec3(.5, .1, .5)); vec3 p = position * (1. + uBeat * .06 * (1. + .5 * sin(n.y * 5. + uTime * 3.)) + uSwell * .075 + .018 * sin(atan(n.z, n.x) * 9. + n.y * 7.)); vec4 w = modelMatrix * vec4(p, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: /* glsl */ `varying vec3 vW, vN, vP; uniform float uBeat, uTime, uFree, uSwell; uniform sampler2D uFolds;
          void main(){
            vec3 V = normalize(cameraPosition - vW), n = normalize(cross(dFdx(vW), dFdy(vW))); n = normalize(mix(vN, n, .5));
            float turn = atan(vP.z, vP.x); vec2 u = vec2(turn * .5 + vP.y * .35, vP.y * .9);
            vec4 a = texture2D(uFolds, u * .6 + vec2(0., uTime * .02)), b = texture2D(uFolds, u * vec2(3.4, 1.4) - vec2(uTime * .04, 0.));
            float h = a.g * .55 + b.b * .45, f = max(dot(n, V), 0.), vein = abs(a.b + b.a * .3 - .62);
            vec3 c = mix(vec3(.62, .07, .05), vec3(2.6, 1.1, .3), smoothstep(.3, .66, h)); c = mix(c, vec3(4.2, 3.2, 1.9), smoothstep(.6, .8, h + uBeat * .14 + uSwell * .16));
            c *= .26 + .4 * f + uBeat * .45 + uFree * .55 + uSwell * .6; c += vec3(3.4, 2.3, 1.) * smoothstep(.045, .0, vein) * (.35 + uBeat) + vec3(2.2, .9, .3) * pow(1. - f, 2.) * .7;
            gl_FragColor = vec4(c, 1.);
          }`,
      }),
    );
    g.add(core, new THREE.Mesh(this.plates(), crustMaterial(uniforms)));
    for (const o of g.children) o.frustumCulled = false;
    g.position.copy(HEART.at);
    return g;
  }
  private plates() {
    const ball = new THREE.IcosahedronGeometry(1, 11).toNonIndexed(),
      p = ball.attributes.position,
      r = seeded(3),
      cells = Array.from({ length: 74 }, () => V(r() - 0.5, r() - 0.5, r() - 0.5).normalize()),
      lift = cells.map(() => 1.02 + r() * 0.09),
      holder = cells.map(c => CRYSTALS.reduce((q, k, i) => (k.dot(c) > CRYSTALS[q].dot(c) ? i : q), 0)),
      pos: number[] = [],
      mid: number[] = [],
      own: number[] = [],
      a = V(),
      c3 = [V(), V(), V()],
      nearest = (v: THREE.Vector3) => cells.reduce((q, k, j) => (k.dot(v) > cells[q].dot(v) ? j : q), 0),
      name = (v: THREE.Vector3) => `${Math.round(v.x * 4000)},${Math.round(v.y * 4000)},${Math.round(v.z * 4000)}`,
      // a point on a plate or `under` it: a little nearer to its middle than it was, so that there is a gap all round
      put = (v: THREE.Vector3, c: number, under: number) => {
        a.copy(v).lerp(cells[c], 0.075).normalize();
        a.multiplyScalar(shape(a) * HEART.R * lift[c] * (1 - under) - 3);
        pos.push(a.x, a.y, a.z);
        a.copy(cells[c]).multiplyScalar(shape(cells[c]) * HEART.R * lift[c] - 3);
        mid.push(a.x, a.y, a.z);
        own.push(holder[c], (c * 0.618) % 1);
      },
      // the same corner of two faces is the very same place, or light would shine through between them
      corner = (v: THREE.Vector3, i: number) => v.fromBufferAttribute(p, i).normalize().multiplyScalar(4096).round().divideScalar(4096),
      whose: number[] = [],
      edges = new Map<string, number[]>();
    for (let i = 0; i < p.count; i += 3) {
      c3.forEach((v, k) => corner(v, i + k));
      const c = nearest(a.copy(c3[0]).add(c3[1]).add(c3[2]).normalize());
      whose.push(c);
      for (let k = 0; k < 3; k++) {
        const key = [name(c3[k]), name(c3[(k + 1) % 3])].sort().join('/');
        edges.set(key, [...(edges.get(key) ?? []), c]);
      }
    }
    for (let i = 0; i < p.count; i += 3) {
      c3.forEach((v, k) => corner(v, i + k));
      const c = whose[i / 3];
      for (const v of c3) put(v, c, 0);
      for (let k = 0; k < 3; k++) {
        const [u, v] = [c3[k], c3[(k + 1) % 3]];
        if (new Set(edges.get([name(u), name(v)].sort().join('/'))).size < 2) continue;
        // the side of a plate, down to the heart
        put(u, c, 0);
        put(u, c, 0.1);
        put(v, c, 0);
        put(v, c, 0);
        put(u, c, 0.1);
        put(v, c, 0.1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aMid', new THREE.Float32BufferAttribute(mid, 3));
    g.setAttribute('aOwn', new THREE.Float32BufferAttribute(own, 2));
    g.computeVertexNormals();
    return g;
  }
  /** Where a crystal sits: on the crust, `off` metres out of it. */
  private seat(c: THREE.Vector3, off: number, to: THREE.Vector3) {
    return to.copy(c).multiplyScalar(shape(c) * HEART.R * (1 + this.own.uBeat.value * 0.03) + 7 + off).add(HEART.at);
  }

  /* ---- what goes on in there ---- */
  begin(broken = 0) {
    this.left = BEATS - broken;
    this.free = -1;
    this.nextThorn = 2;
    this.nextRing = 4.5;
    this.gone.value.fill(0);
    this.swell.value = 0;
    for (const h of this.thorns) h.t = -1;
    for (const r of this.rings) r.t = -1;
    this.marks.forEach((m, i) => Object.assign(m, { hp: i < broken ? 0 : HP, hit: 0, alive: false }));
    this.update(0, null, 0);
  }
  leave() {
    for (const m of this.marks) m.alive = false;
  }
  get health() {
    return this.marks.reduce((a, m) => a + Math.max(0, m.hp), 0) / (HP * BEATS);
  }
  hurt(c: SandMark, dmg: number) {
    const i = this.marks.indexOf(c);
    if (i < 0 || c.hp <= 0) return false;
    c.hp -= dmg;
    c.hit = 1;
    if (c.hp > 0) return false;
    c.alive = false;
    this.left--;
    this.gone.value[i] = 1e-3;
    if (!this.left) this.free = 0;
    // it flinches: what it was about to do is lost
    this.nextThorn = Math.max(this.nextThorn, 1.6);
    this.nextRing = Math.max(this.nextRing, 2.4);
    this.onBreak(c.pos, this.left);
    return true;
  }
  /** How far the ship is from the heart itself, at that place. */
  over(p: THREE.Vector3) {
    const d = _x.subVectors(p, HEART.at).length();
    return d - shape(_x.divideScalar(d || 1)) * HEART.R * (1 + this.swell.value * 0.07);
  }
  /** Nothing goes through the heart, its vessels, the walls or what drifts there. True if something was met: the way off it is in `off`, and how far in `by`. */
  touch(p: THREE.Vector3, room: number, off: THREE.Vector3): number {
    const deep = room + 4 - this.over(p);
    if (deep > 0) {
      off.subVectors(p, HEART.at).normalize();
      return deep;
    }
    const shut = this.own.uClench.value,
      d = off.subVectors(p, HEART.at).length();
    off.divideScalar(d || 1);
    const out = d - (wall(off, shut) - 9 - room);
    if (out > 0 && off.dot(this.door) < 0.975 && off.dot(UP) < 0.99) {
      off.negate();
      return out;
    }
    if (shut > 0.05) return 0;
    for (const { gut, wide } of this.vessels) {
      let best: Spot = gut.spots[0],
        near = Infinity;
      for (const q of gut.spots) {
        const e = q.p.distanceToSquared(p);
        if (e < near) [near, best] = [e, q];
      }
      _x.subVectors(p, best.p);
      _x.addScaledVector(best.t, -_x.dot(best.t));
      const e = _x.length();
      if (near < (wide + room + 14) ** 2 && e < wide + room) {
        off.copy(_x).divideScalar(e || 1);
        return wide + room - e;
      }
    }
    _y.copy(p).sub(this.isles.position).applyQuaternion(_q.copy(this.isles.quaternion).invert());
    for (const l of this.lumps) {
      const e = l.at.distanceTo(_y);
      if (e < l.r + room) {
        off.subVectors(_y, l.at).divideScalar(e || 1).applyQuaternion(this.isles.quaternion);
        return l.r + room - e;
      }
    }
    return 0;
  }
  /** `ship` is whoever is in the room and flying, or null. */
  update(dt: number, ship: PlayerSkiff | null, t: number) {
    const { gone, isles } = this;
    if (this.free >= 0) this.free += dt;
    gone.value.forEach((g, i) => g > 0 && (gone.value[i] = g + dt));
    this.marks.forEach((c, i) => {
      c.hit = Math.max(0, c.hit - dt * 5);
      this.seat(CRYSTALS[i], 0, c.pos);
      if (c.hp > 0) this.gems.show(i, dt, c.pos, _q.setFromUnitVectors(_y.set(0, 1, 0), CRYSTALS[i]), 5.6, c.hp / HP, c.hit);
      else this.gems.hide(i);
      // whoever has the heart before it can't hit it
      c.alive = c.hp > 0 && !!ship && _x.subVectors(ship.pos, c.pos).normalize().dot(CRYSTALS[i]) > -0.06;
    });
    this.spin += dt * 0.022;
    isles.rotation.set(0.05 * Math.sin(t * 0.13), this.spin, 0.05 * Math.cos(t * 0.11));
    // they go up with everything else once the room shuts
    const up = smooth(1.6, 5, this.free);
    isles.position.copy(HEART.at).addScaledVector(UP, up * up * ROOM * 1.5);
    isles.scale.setScalar(1 - 0.85 * up);
    isles.visible = up < 1;
    this.prick(dt, ship);
    this.pound(dt, ship);
  }
  /** The heart beats a ring of light out to the walls, in the plane the ship is flying in. Once six crystals are gone there are two, across each other. */
  private pound(dt: number, ship: PlayerSkiff | null) {
    const hard = BEATS - this.left;
    if (ship && this.free < 0 && (this.nextRing -= dt) < 0) {
      this.nextRing = rand(5.2, 6.4) - hard * 0.2;
      const across = (n: THREE.Vector3) => {
        const r = this.rings.find(q => q.t < 0);
        if (r) Object.assign(r, { t: 0, met: false }).n.copy(n);
      };
      // where the ship will be when it gets there
      const far = _d.subVectors(ship.pos, HEART.at).length();
      _d.addScaledVector(ship.vel, RING.warn + Math.max(0, far - HEART.R) / RING.pace).normalize();
      _y.crossVectors(_d, _x.copy(ship.vel).normalize());
      if (_y.lengthSq() < 0.02) _y.crossVectors(_d, _x.set(0.3, 1, 0.2));
      across(_y.normalize());
      if (hard >= 6) across(_z.copy(_y).applyAxisAngle(_d, Math.PI * 0.42));
      this.onBeat(false);
    }
    let swell = 0;
    for (const r of this.rings) {
      const u = r.mesh.material.uniforms,
        was = r.t;
      if (r.t >= 0) r.t += dt;
      const go = r.t - RING.warn,
        far = HEART.R * 0.8 + Math.max(0, go) * RING.pace;
      if (far > ROOM + 30 || this.free >= 0) r.t = -1;
      r.mesh.visible = r.t >= 0;
      if (r.t < 0) continue;
      swell = Math.max(swell, go < 0 ? smooth(0, RING.warn, r.t) : smooth(0.22, 0, go));
      if (go >= 0 && was < RING.warn) this.onBeat(true);
      r.mesh.quaternion.setFromUnitVectors(_y.set(0, 1, 0), r.n);
      u.uFar.value = go < 0 ? HEART.R * lerp(1.45, 1.2, smooth(0, RING.warn, r.t)) : far;
      u.uT.value = go;
      if (!ship || go < 0 || r.met) continue;
      _d.subVectors(ship.pos, HEART.at);
      const high = _d.dot(r.n),
        flat = _d.addScaledVector(r.n, -high).length();
      if (Math.abs(high) > RING.tall + 2.5 || Math.abs(flat - far) > RING.thick) continue;
      r.met = true;
      if (!ship.phased) this.onHurt(_d.divideScalar(flat || 1).addScaledVector(r.n, high < 0 ? -0.5 : 0.5).normalize(), HURTS.ring);
    }
    this.swell.value = swell;
  }
  /** Thorns out of the crust, where the ship is about to be, for whoever comes close. */
  private prick(dt: number, ship: PlayerSkiff | null) {
    const near = ship && this.over(ship.pos) < THORN.near;
    if (ship && near && this.free < 0 && (this.nextThorn -= dt) < 0) {
      const hard = BEATS - this.left;
      this.nextThorn = rand(1.7, 2.3) - hard * 0.09;
      _d.copy(ship.pos).addScaledVector(ship.vel, THORN.warn + 0.25).sub(HEART.at).normalize();
      _x.crossVectors(_d, ship.vel).normalize();
      const many = 2 + (hard >> 1);
      for (let i = 0; i < many; i++) {
        const h = this.thorns.find(q => q.t < 0);
        if (!h) break;
        h.way.copy(_d).applyAxisAngle(_z.copy(ship.vel).normalize(), (i - (many - 1) / 2) * 0.3).applyAxisAngle(_x, rand(-0.1, 0.12) + (i % 2) * 0.16);
        h.t = 0;
      }
      this.audio.spitThorn(0);
    }
    this.thorns.forEach((h, i) => {
      const end = THORN.warn + THORN.stays + 0.35;
      if (h.t >= 0 && (h.t += dt) > end) h.t = -1;
      const u = h.t - THORN.warn,
        long = h.t < 0 ? 0 : u < 0 ? 9 * smooth(0, 0.3, h.t) : lerp(9, THORN.long, smooth(0, THORN.out, u)) * smooth(THORN.stays + 0.35, THORN.stays, u);
      if (h.t >= 0 && u >= 0 && u - dt < 0) this.audio.spitThorn(1);
      const wide = THORN.wide * (long > 0 ? 1 : 0),
        foot = shape(h.way) * HEART.R - 6;
      _q.setFromUnitVectors(_y.set(0, 1, 0), h.way);
      this.spikes.setMatrixAt(i, _m.compose(_x.copy(h.way).multiplyScalar(foot).add(HEART.at), _q, _z.set(wide || 1e-3, long || 1e-3, wide || 1e-3)));
      this.thornT.setX(i, Math.max(0, h.t));
      if (!ship || long < 20) return;
      _d.subVectors(ship.pos, HEART.at);
      const along = _d.dot(h.way) - foot;
      if (along < 0 || along > long || ship.phased) return;
      const off = _d.addScaledVector(h.way, -_d.dot(h.way)),
        d = off.length();
      if (d < wide * (1 - along / long) + 3.2) this.onHurt(off.divideScalar(d || 1), HURTS.thorn);
    });
    this.spikes.instanceMatrix.needsUpdate = true;
    this.thornT.needsUpdate = true;
  }
}
const _x = V(),
  _y = V(),
  _z = V(),
  _d = V(),
  _q = new THREE.Quaternion(),
  _m = new THREE.Matrix4();

const crustMaterial = (uniforms: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `attribute vec3 aMid; attribute vec2 aOwn; uniform float uGone[${BEATS}]; uniform float uBeat, uSwell; varying vec3 vW, vN, vP; varying float vR, vG;
      void main(){ float g = max(0., uGone[int(aOwn.x + .5)] - aOwn.y * .35), k = exp(-g * .9); vec3 way = normalize(aMid), p = aMid + (position - aMid) * smoothstep(2.4, .5, g); float a = g * (2. + aOwn.y * 5.), s = sin(a), d = cos(a); vec3 x = normalize(cross(way, vec3(.3, 1., .2))), q = p - aMid;
        q = q * d + cross(x, q) * s + x * dot(x, q) * (1. - d); p = aMid + q + way * (uBeat * 2.5 + uSwell * (7. + 6. * aOwn.y) + (90. + 190. * aOwn.y) * (1. - k)); vP = position; vR = aOwn.y; vG = g; vN = normal * d + cross(x, normal) * s; vec4 w = modelMatrix * vec4(p, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vW, vN, vP; varying float vR, vG; uniform float uSwell; ${GL_LIGHT} void main(){ vec3 V = normalize(cameraPosition - vW), n = normalize(vN); n *= sign(dot(n, V) + 1e-4); vec4 a = textureLod(uFolds, vP.xy * .012 + vP.z * .009, 2.), b = texture2D(uFolds, vP.yz * .05); vec3 m = normalize(n + (vec3(a.g, b.b, a.a) - .5) * .6);
      vec3 o = lit(vW, m, V, mix(vec3(.055, .032, .1), vec3(.15, .09, .22), vR * .6 + b.g * .4), 1.8) * .7 + mix(vec3(.4, .2, 1.1), vec3(2.6, .7, .8), uSwell) * pow(1. - max(dot(n, V), 0.), 4.) * .7;
      // its sides are lit by what is under them
      float side = 1. - smoothstep(.2, .6, abs(dot(n, normalize(vP)))), cr = abs(a.b - .5); o += vec3(2.6, .8, .3) * side * (.25 + .7 * uBeat + uSwell) + mix(vec3(1.4, .22, 1.3), vec3(3., 1.5, .5), uBeat) * smoothstep(.02, .004, cr) * (.35 + 1.2 * uBeat) + vec3(3., 1.5, .6) * smoothstep(0., .1, vG) * exp(-vG * 6.);
      gl_FragColor = vec4(deep(o, vW), 1.); }`,
  });

/** The ring that a beat sends out: a wall of light all the way round, and a wake of it on the inside. In its corners: which way, how high (-1 to 1), and how far behind the front. */
const ringShape = () => {
  const pos: number[] = [],
    idx: number[] = [],
    n = 160,
    rows = [[-1, 0], [0, 0], [1, 0], [0, 0], [0, 1]];
  for (let i = 0; i <= n; i++) for (const [h, back] of rows) pos.push((i / n) * TAU, h, back);
  for (let i = 0; i < n; i++)
    for (const r of [0, 1, 3]) {
      const a = i * rows.length + r,
        b = a + rows.length;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
};
const ringMaterial = (own: Flows) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: own.uTime, uFolds: own.uFolds, uFar: { value: 0 }, uT: { value: 0 } },
    vertexShader: `uniform float uFar, uT; varying vec3 v; varying float vD; void main(){ v = position; float out1 = step(0., uT), r = uFar - position.z * mix(6., min(70., uFar * .3), out1); vec3 p = vec3(cos(position.x) * r, position.y * mix(1.5, ${RING.tall.toFixed(1)}, out1), sin(position.x) * r); vec4 m = viewMatrix * modelMatrix * vec4(p, 1.); vD = -m.z; gl_Position = projectionMatrix * m; }`,
    fragmentShader: /* glsl */ `
      varying vec3 v; varying float vD; uniform float uTime, uFar, uT; uniform sampler2D uFolds;
      void main(){
        float R = uFar * .05, a = v.x / 6.28318; vec4 q = texture2D(uFolds, vec2(a * floor(R * .5 + 3.), v.y * .22 + uTime * .7)), w = texture2D(uFolds, vec2(a * floor(R + 6.), v.z * .5 - uTime * .4));
        float edge = exp(-pow((abs(v.y) - .9) * 9., 2.)), line = smoothstep(.09, .0, abs(q.g - .5 + v.y * .06)), wake = v.z > 0. ? pow(1. - v.z, 2.) * (.12 + .5 * smoothstep(.45, .75, w.b)) : 1.;
        float on = uT < 0. ? .25 + .75 * smoothstep(-1.05, 0., uT) * (.6 + .4 * sin(uTime * 34.)) : smoothstep(480., 380., uFar);
        vec3 c = v.z > 0. ? vec3(1.1, .17, .34) * wake : vec3(3.2, .7, .5) * (edge * .8 + line * .9 + .07) + vec3(2., 1.4, .8) * line * edge;
        gl_FragColor = vec4(c * on * smoothstep(3., 26., vD), 1.);
      }`,
  });
