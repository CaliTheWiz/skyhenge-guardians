/* SKYHENGE GUARDIANS / shaft.ts
   The way out of the Void Whale: a valve in the roof of the room with the heart, and over it the shaft up to the blowhole. Once the heart is free the room shuts, beat by beat, and
   everything in it is driven round the heart, through the valve and up, with the flesh closing behind it and the stars it had eaten streaming past. */
import * as THREE from 'three';
import { TAU, clamp, lerp, seeded, smooth } from './config';
import { GL_CLENCH, Gut, HEART, ROOM, UP, flesh, wall } from './gut';
import type { PlayerSkiff } from './entities';
import type { Flows, In } from './gut';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Seconds after the heart came free: when the room begins to shut, how many beats that takes and how long each is, when the valve opens, and when the ship is taken along. */
export const OUT = { shut: 1.5, beats: 6, beat: 0.68, valve: 2.3, takes: 2.7 } as const;
/** How far the room has shut by then: a stroke with every beat, and a little back between them. */
export const shutting = (free: number) => {
  const k = (free - OUT.shut) / OUT.beat;
  if (k <= 0) return 0;
  const f = k % 1;
  return clamp((Math.floor(k) + smooth(0, 0.45, f) * 1.12 - 0.12 * smooth(0.45, 1, f)) / OUT.beats, 0, 1);
};
const side = V().crossVectors(UP, V(1, 0, 0)).normalize(),
  foot = V().copy(HEART.at).addScaledVector(UP, ROOM - 34),
  line = [[0, 0, 0], [180, 0, 0], [400, 34, 26], [620, -20, 34], [860, 0, 0]].map(([up, x, y]) => V(x, 0, 0).add(foot).addScaledVector(UP, up).addScaledVector(side, y));

/** Stars that stream past, each drawn out along the way it goes. */
export class Jet {
  readonly mesh: THREE.Mesh;
  private readonly on = { value: 0 };
  private readonly stars: { a: number; r: number; s: number; v: number }[];
  private readonly at: THREE.InstancedBufferAttribute;
  private readonly way: THREE.InstancedBufferAttribute;
  constructor(
    n: number,
    /** Metres a second, and how large and how long they are drawn. */
    private readonly pace: number,
    private readonly size = 1,
  ) {
    const r = seeded(23),
      g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2, 2) as unknown as THREE.InstancedBufferGeometry);
    this.stars = Array.from({ length: n }, () => ({ a: r() * TAU, r: 0.2 + 0.72 * Math.sqrt(r()), s: r(), v: 0.7 + 0.8 * r() }));
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.way = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aAt', this.at);
    g.setAttribute('aWay', this.way);
    g.instanceCount = n;
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uOn: this.on },
        vertexShader: 'attribute vec4 aAt; attribute vec3 aWay; varying vec2 v; varying float vN; void main(){ v = position.xy; vec4 m = viewMatrix * vec4(aAt.xyz + aWay * position.y, 1.); vec3 d = mat3(viewMatrix) * normalize(aWay), s = cross(d, normalize(m.xyz)); float end = length(s); s /= max(end, 1e-4); m.xyz += s * position.x * aAt.w * clamp(-m.z / 240., 1., 2.5); vN = smoothstep(4., 40., -m.z) * smoothstep(.0, .3, end);  gl_Position = projectionMatrix * m; }',
        fragmentShader: 'varying vec2 v; varying float vN; uniform float uOn; void main(){ float k = exp(-v.x * v.x * 9.) * (1. - v.y * v.y) * smoothstep(-1., .7, v.y); gl_FragColor = vec4(mix(vec3(2.6, 1.3, .5), vec3(3.4, 2.9, 2.2), k) * k * vN * uOn, 1.); }',
      }),
    );
    this.mesh.renderOrder = 5;
    this.mesh.frustumCulled = this.mesh.visible = false;
  }
  /** As bright as `on`, over so many metres. `place` says where one is that has come so far, that way round and that far off the middle, and which way that goes. */
  rush(dt: number, on: number, long: number, place: (s: number, a: number, r: number, at: THREE.Vector3, way: THREE.Vector3) => void) {
    this.on.value = on;
    this.mesh.visible = on > 0;
    if (!on) return;
    this.stars.forEach((q, i) => {
      q.s += (dt * q.v * this.pace) / long;
      if (q.s > 1) q.s -= 1.14;
      place(q.s * long, q.a, q.r, _a, _b);
      this.at.setXYZW(i, _a.x, _a.y, _a.z, (0.5 + 0.8 * (q.v - 0.7)) * this.size);
      _b.multiplyScalar((16 + 22 * q.v) * this.size);
      this.way.setXYZ(i, _b.x, _b.y, _b.z);
    });
    this.at.needsUpdate = this.way.needsUpdate = true;
  }
}

export class Shaft {
  readonly root = new THREE.Group();
  readonly gut = new Gut(line, 90, s => 38 + 26 * smooth(700, 60, s));
  /** Where the ship is in it, once it is. */
  readonly at: In = { i: 0, s: 0, x: 0, y: 0, r: 0 };
  riding = false;
  /** Metres a second it is driven at. */
  pace = 0;
  private readonly more = { uOpen: { value: 0 }, uChase: { value: -999 }, uRush: { value: 0 } };
  private readonly jet = new Jet(260, 900);

  constructor(private readonly own: Flows) {
    const uniforms = { ...own, ...this.more },
      { gut } = this,
      tube = new THREE.Mesh(
        gut.skin(40, (s, a) => gut.wide(s) * (1 + 0.06 * Math.sin(a * 8 + s * 0.02)) + 5 * Math.abs(Math.sin(s * 0.052)) + 62 * smooth(44, 0, s)).build(),
        flesh(
          uniforms,
          // it shuts behind whoever is in it, and rings of it stand out as the next beat comes through
          'uniform float uChase, uRush; vec3 press(out float k){ float r = fract(aOwn.x / 215. - uTime * 2.1); k = max(.9 * smoothstep(uChase - 70., uChase - 190., aOwn.x) * smoothstep(0., 60., uChase), .2 * uRush * exp(-pow((r - .5) * 8., 2.))); return mix(position, aMid, k); }',
          'float r = fract(vO.x / 215. - uTime * 2.1), g = exp(-pow((r - .5) * 13., 2.)); o = o * .55 + vec3(1.7, .85, .3) * uRush * (g * (.3 + 1.1 * smoothstep(.35, .7, h)) + .2 * smoothstep(300., 860., vO.x) * h) + skin * uRush * vec3(.5, .22, .1);',
          'uniform float uRush;',
        ),
      ),
      valve = new THREE.Mesh(
        this.lips(),
        flesh(
          uniforms,
          // six folds that draw back from the middle
          `${GL_CLENCH} uniform float uOpen; vec3 press(out float k){ float r = aOwn.x / 100., open = uOpen * (.93 + .07 * sin(aOwn.y * 6.)); k = (1. - r) * .5; float q = mix(open * .64, 1., r); vec3 way = (position - aMid) / max(r, .001); return clench(aMid + way * q * step(.001, r) + ${`vec3(${UP.toArray().join(',')})`} * (1. - r) * (30. * uOpen - 16. + 7. * abs(sin(aOwn.y * 3.))), uTime); }`,
          'o += vec3(3., 1.7, .6) * uFree * exp(-vO.x * .09) * (1. + uBeat); o += skin * .6;',
        ),
      ),
      sky = new THREE.Mesh(
        new THREE.CircleGeometry(gut.wide(gut.long) * 1.5, 40),
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms,
          vertexShader: 'varying vec2 v; void main(){ v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
          fragmentShader: 'varying vec2 v; uniform float uRush, uTime; void main(){ float r = length(v), a = atan(v.y, v.x); gl_FragColor = vec4(vec3(3.2, 2.2, 1.1) * (exp(-r * r * 5.) + .25 * (1. - r) * (.5 + .5 * sin(a * 11. + uTime * 5.)) * (.5 + .5 * sin(a * 7. - uTime * 8.))) * uRush * smoothstep(1., .8, r), 1.); }',
        }),
      ),
      top = gut.spots[gut.n];
    sky.position.copy(top.p);
    sky.quaternion.setFromUnitVectors(V(0, 0, 1), top.t);
    sky.renderOrder = 4;
    this.root.add(tube, valve, sky, this.jet.mesh);
    for (const o of this.root.children) o.frustumCulled = false;
  }
  /** The valve: rings of it from its middle to the edge of the way out. */
  private lips() {
    const g = new THREE.BufferGeometry(),
      pos: number[] = [],
      mid: number[] = [],
      own: number[] = [],
      idx: number[] = [],
      rows = 12,
      n = 72,
      R = 142,
      at = V(),
      p = V();
    at.copy(HEART.at).addScaledVector(UP, Math.sqrt(ROOM ** 2 - R ** 2) + 3);
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j <= n; j++) {
        const a = (j / n) * TAU,
          k = i / rows;
        p.copy(at).addScaledVector(V(1, 0, 0), Math.cos(a) * k * R).addScaledVector(side, Math.sin(a) * k * R);
        pos.push(p.x, p.y, p.z);
        mid.push(at.x, at.y, at.z);
        own.push(k * 100, a);
        if (i === rows || j === n) continue;
        const o = i * (n + 1) + j;
        idx.push(o, o + n + 1, o + 1, o + 1, o + n + 1, o + n + 2);
      }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aMid', new THREE.Float32BufferAttribute(mid, 3));
    g.setAttribute('aOwn', new THREE.Float32BufferAttribute(own, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  begin() {
    this.riding = false;
    this.pace = 0;
    this.at.s = 0;
    this.more.uOpen.value = this.more.uRush.value = 0;
    this.more.uChase.value = -999;
    this.root.visible = true;
  }
  /** The ship has come out of the top. */
  get done() {
    return this.riding && this.at.s > this.gut.long - 40;
  }
  update(dt: number, free: number) {
    const { gut, more } = this;
    this.own.uClench.value = shutting(free);
    more.uOpen.value = smooth(OUT.valve, OUT.valve + 0.9, free);
    more.uRush.value = smooth(OUT.valve, OUT.valve + 1.4, free);
    this.jet.rush(dt, more.uRush.value, gut.long, (f, a, r, at, way) => {
      const s = Math.max(0, f),
        R = gut.wide(s) * r;
      gut.spot(s, Math.cos(a) * R, Math.sin(a) * R, at);
      way.copy(gut.at(s).t);
      if (f < 0) at.addScaledVector(way, f); // it comes out of the room below
    });
  }
  /** Where all of it is driven from where the ship is: how fast into `go`, and what lies ahead into `see`. */
  drive(dt: number, ship: PlayerSkiff, free: number, go: THREE.Vector3, see: THREE.Vector3) {
    const { gut, at } = this,
      p = ship.pos,
      off = _a.subVectors(p, HEART.at),
      d = off.length();
    if (!this.riding && d > ROOM - 60 && off.dot(UP) > d * 0.95) this.riding = true;
    if (this.riding) {
      gut.find(p, at.s, at);
      this.more.uChase.value = at.s;
      this.pace = Math.min(620, this.pace + dt * 240);
      const q = gut.at(at.s + 30);
      go.copy(q.t).multiplyScalar(this.pace).addScaledVector(gut.at(at.s).x, -at.x * 2.2).addScaledVector(gut.at(at.s).y, -at.y * 2.2);
      gut.spot(at.s + 190, 0, 0, see);
      if (at.s > gut.long - 190) see.copy(gut.spots[gut.n].p).addScaledVector(gut.spots[gut.n].t, 200);
      return;
    }
    this.pace = lerp(130, 340, smooth(OUT.takes, OUT.takes + 1.8, free));
    gut.spot(70, 0, 0, see);
    off.divideScalar(d || 1);
    const k = clamp(off.dot(UP), -1, 1);
    if (k > 0.93) go.subVectors(gut.spot(30, 0, 0, _b), p).setLength(this.pace);
    else {
      // round the heart, half way between that and what closes in on it
      const mid = lerp(HEART.R * 1.15, Math.min(300, wall(off, this.own.uClench.value) - 14), 0.55);
      go.copy(UP).addScaledVector(off, -k);
      if (go.lengthSq() < 1e-3) go.copy(side);
      go.setLength(this.pace).addScaledVector(off, clamp((mid - d) * 1.6, -160, 160));
    }
  }
}
const _a = V(),
  _b = V();
