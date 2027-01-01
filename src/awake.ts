/* SKYHENGE GUARDIANS / awake.ts
   The great world once its storm has gone: a small round land with a gold light inside it, that shows through every hole in the ground. It is a night garden: what
   grows there is stone and glass, shut until somebody comes by, and lights up as they pass. Its shape is in globe.ts; this is what lies over that, and what
   stands on it. */
import * as THREE from 'three';
import { AIR } from './air';
import { TAU, clamp, seeded, smooth } from './config';
import { Garden } from './garden';
import { Blight, blightLight } from './blight';
import { EDDIES, Eddies } from './eddies';
import { GLOBE, Globe } from './globe';
import { WAKER, raise, stand } from './henges';
import { lodes } from './lodes';
import { footing } from './scatter';
import { Chart, GL_LIGHT, GRAINS, soil } from './soil';
import { folds } from './stream';
import { STARS } from './carvings';
import { carved } from './runes';
import { TIME } from './textures';
import { GeoBatch } from './world';
import type { Lump } from './deep';
import type { Place } from './henges';
import type { Making } from './making';
import type { Orb } from './orbit';
import type { Scatter } from './scatter';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export class Awake {
  readonly root = new THREE.Group();
  /** What is in its caves and in the hollow. */
  private readonly inner = new THREE.Group();
  /** What it is to a ship that flies by. */
  readonly orb: Orb;
  /** What stands on it that a ship could run into, once it is built. */
  readonly lumps: Lump[] = [];
  /** Where lights hang that lead down into it. */
  readonly leads: THREE.Vector3[] = [];
  readonly globe: Globe;
  readonly garden: Garden;
  /** What is left of the void there. */
  readonly blight: Blight;
  private chart!: Chart;
  private lodes: readonly Scatter[] = [];
  private readonly light = { uSun: AIR.uSun, uWaker: WAKER.uWaker, uHome: { value: V() }, uTime: TIME, uWake: { value: 1 }, uSong: { value: new THREE.Vector4(0, 0, 0, -1) }, uFolds: { value: folds() }, uHeaps: { value: null as THREE.Texture | null }, uChart: { value: null as THREE.Texture | null }, uRockG: { value: null as THREE.Texture | null }, uTurfG: { value: null as THREE.Texture | null }, uSandG: { value: null as THREE.Texture | null }, uSwash: { value: null as THREE.Texture | null }, uNightS: { value: null as THREE.Texture | null }, ...EDDIES, ...blightLight() };
  /** What a ship does to its water and to what grows there. */
  readonly eddies = new Eddies();

  constructor(
    at: THREE.Vector3,
    e1: THREE.Vector3,
    e2: THREE.Vector3,
    pole: THREE.Vector3,
    heaps: THREE.Texture,
  ) {
    this.globe = new Globe(e1, e2, pole, AIR.uSun.value);
    this.garden = new Garden(this.globe, this.light);
    this.blight = new Blight(this.globe, this.light);
    this.root.add(this.garden.root, this.blight.root, this.eddies.bow.mesh);
    this.root.position.copy(at);
    this.light.uHome.value.copy(at);
    this.light.uHeaps.value = heaps;
    const { globe } = this,
      own = (p: { readonly x: number; readonly y: number; readonly z: number }) => _o.set(p.x - at.x, p.y - at.y, p.z - at.z);
    this.orb = { at, R: GLOBE.R + 30, reach: 720, ground: { hold: p => 1 - globe.within(own(p)), clear: p => globe.depth(own(p)), off: (p, to) => globe.out(own(p), to) } };
    // down each of the holes, about the middle, and through under the hills
    for (const w of globe.ways) for (let i = w.deep ? 2 : 3; i < w.at.length - (w.deep ? 2 : 3); i += w.deep ? 4 : 5) this.leads.push(w.at[i].clone().add(at));
  }
  /** The pictures its ground is made of, for whichever of them no other place has asked for yet. A tenth of a second each, so this is for while the game loads. */
  *paint(): Making<void> {
    for (const k of ['uRockG', 'uTurfG', 'uSandG', 'uSwash'] as const) {
      this.light[k].value = GRAINS[k]();
      yield;
    }
  }
  /** Builds it all, with places to stop on the way. (Works only knows that something is done by what it comes to.) */
  *raise(): Making<this> {
    this.root.add(this.inner);
    const skin = yield* this.globe.raise();
    this.chart = new Chart(this.globe);
    this.light.uChart.value = this.chart.texture;
    this.land(skin);
    yield;
    yield* this.blight.raise();
    yield;
    // the water first, then what was built, and what grows and lies about wherever there is room left
    yield* this.garden.springs(this.chart);
    yield* this.built();
    yield;
    yield* this.garden.raise(this.blight, this.chart, this.lumps);
    yield;
    this.lodes = yield* lodes(this.inner, this.globe, skin, this.light);
    yield;
    this.heart();
    yield;
    this.sky();
    yield;
    // a ship asks in the sky's measure, not the world's own
    for (const l of this.lumps) l.at.add(this.root.position);
    yield* this.chart.done();
    return this;
  }
  private land(g: THREE.BufferGeometry) {
    const m = new THREE.Mesh(g, soil(this.light));
    m.frustumCulled = false;
    this.root.add(m);
  }
  private heart() {
    const star = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: this.light,
        vertexShader: 'varying vec2 v; void main(){ v = position.xy; vec4 m = modelViewMatrix * vec4(0., 0., 0., 1.); m.xy += position.xy * 150.; gl_Position = projectionMatrix * m; }',
        fragmentShader: `varying vec2 v; uniform float uTime, uWake; void main(){ float r = length(v); if (r > 1.) discard; float a = atan(v.y, v.x), ray = .5 + .5 * sin(a * 9. + uTime * .3) * sin(a * 5. - uTime * .21);
          gl_FragColor = vec4((vec3(3.4, 2.5, 1.4) * smoothstep(.17, .14, r) + vec3(2.2, 1.1, .32) * (exp(-r * 7.) * 1.1 + .25 * ray * exp(-r * 3.5))) * smoothstep(1., .6, r) * uWake, 1.); }`,
      }),
    );
    star.renderOrder = 3;
    this.inner.add(star);
    // rings of gold turn about it, each with a line cut in it
    const gold = new THREE.ShaderMaterial({
      uniforms: this.light,
      vertexShader: 'varying vec3 vP, vN, vW; uniform vec3 uHome; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vP = vW - uHome; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec3 vP, vN, vW; uniform vec3 uWaker; uniform float uWake; void main(){ vec3 n = normalize(vN), d = normalize(vW - cameraPosition), to = normalize(-vP); float l = max(dot(n, to), 0.), sh = pow(max(dot(reflect(d, n), to), 0.), 12.), rim = pow(1. - abs(dot(n, d)), 3.);
        gl_FragColor = vec4(vec3(.80, .50, .20) * (.16 + 1.7 * l * uWake) + vec3(2.6, 1.6, .7) * sh * uWake + vec3(.30, .28, .70) * rim, 1.); }`,
    });
    const rune = new THREE.ShaderMaterial({ uniforms: this.light, vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: 'varying vec3 vW; uniform vec3 uWaker; void main(){ gl_FragColor = vec4(mix(vec3(.5, 1.5, 1.7), vec3(3., 1.8, .6), smoothstep(150., 50., length(vW - uWaker))), 1.); }' });
    STARS.heart.forEach((line, i) => {
      const R = 74 + 36 * i,
        w = 5 + i,
        group = new THREE.Group(),
        cut = new GeoBatch(seeded(880 + i)),
        section = [[-w, -1.6], [w, -1.6], [w + 1.2, 0], [w, 1.6], [-w, 1.6], [-w - 1.2, 0], [-w, -1.6]].map(([y, x]) => new THREE.Vector2(R + x, y));
      cut.lit = false;
      // read from the middle and from outside, all the way round
      const step = TAU / (line.length + 1);
      for (const back of [false, true])
        [...`${line} `].forEach((c, k) => {
          if (c === ' ') return;
          const a = (back ? 1 : -1) * k * step;
          carved(cut, c, new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeTranslation(0, 0, (back ? 1 : -1) * (R + (back ? 1.7 : -1.7)))).multiply(new THREE.Matrix4().makeScale(w * 0.42, w * 0.42, 1)), 0xffffff, 0.5);
        });
      const band = new THREE.LatheGeometry(section.reverse(), 96).toNonIndexed();
      band.computeVertexNormals();
      group.add(new THREE.Mesh(band, gold), new THREE.Mesh(cut.build(), rune));
      this.inner.add(group);
      this.rings.push({ group, R, axis: V(i - 1, 0.4, 0.7 - i * 0.5).normalize(), rate: [0.16, -0.11, 0.07][i] });
    });
  }
  /** Thin air at its edge, and a few banks of cloud. */
  private sky() {
    const u = this.light,
      air = new THREE.Mesh(
        new THREE.SphereGeometry(GLOBE.R * 1.32, 64, 40),
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: u,
          vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
          fragmentShader: /* glsl */ `varying vec3 vW; ${GL_LIGHT}
            void main(){ vec3 ro = cameraPosition - uHome, d = normalize(vW - cameraPosition); float b = max(-dot(ro, d), 0.); vec3 p = ro + d * b; float r = length(p), s = dot(p / r, uSun), in1 = smoothstep(${(GLOBE.R + 260).toFixed(1)}, ${GLOBE.R.toFixed(1)}, length(ro));
              float k = exp(-max(r - ${GLOBE.R.toFixed(1)}, 0.) / 42.) * smoothstep(${(GLOBE.R * 1.3).toFixed(1)}, ${(GLOBE.R * 1.12).toFixed(1)}, r) * mix(1., .55 * exp(-max(dot(d, normalize(ro)), 0.) * 3.5), in1) * smoothstep(${(GLOBE.R - 60).toFixed(1)}, ${GLOBE.R.toFixed(1)}, length(ro));
              float day = smoothstep(-.3, .25, s); vec3 c = mix(vec3(.05, .16, .34), mix(vec3(1.5, .6, .4), vec3(.34, .52, 1.25), smoothstep(-.05, .45, s)), day) + vec3(1.2, .6, .25) * pow(max(dot(d, uSun), 0.), 8.) * day;
              gl_FragColor = vec4(c * k * .85, 1.); }`,
        }),
      ),
      cloud = new THREE.Mesh(
        new THREE.SphereGeometry(GLOBE.R + 150, 96, 64),
        new THREE.ShaderMaterial({
          side: THREE.DoubleSide,
          transparent: true,
          depthWrite: false,
          uniforms: u,
          vertexShader: 'varying vec3 vP, vW; void main(){ vP = position; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
          fragmentShader: /* glsl */ `varying vec3 vP, vW; uniform samplerCube uHeaps; ${GL_LIGHT}
            void main(){ vec3 up = normalize(vP), q = up; float a = uTime * .004, c1 = cos(a), s1 = sin(a); q.xz = mat2(c1, s1, -s1, c1) * q.xz; vec4 h = textureCube(uHeaps, q);
              float s = dot(up, uSun), far = length(vW - cameraPosition), k = smoothstep(.64, .92, h.r * .62 + h.b * .55) * smoothstep(40., 220., far) * .85, day = smoothstep(-.25, .2, s), l = clamp(.55 + (h.r - h.g) * 9., 0., 1.);
              k *= smoothstep(.0, .25, abs(dot(normalize(vW - cameraPosition), up)));
              vec3 c = mix(vec3(.08, .10, .26), mix(mix(vec3(.45, .34, .62), vec3(.55, .55, .95), smoothstep(0., .5, s)), mix(vec3(1.7, .75, .45), vec3(1.25, 1.05, 1.), smoothstep(0., .4, s)), l), day);
              gl_FragColor = vec4(c, k); }`,
        }),
      );
    air.renderOrder = -1;
    cloud.renderOrder = 1.4;
    this.root.add(air, cloud);
  }
  /** What was built there, before the storm. */
  private *built(): Making<void> {
    const { globe } = this,
      { sores } = this.blight,
      doors: Place[] = [],
      needles: Place[] = [],
      shrines: Place[] = [],
      n = V(),
      p = V();
    /** A frame that stands straight up at a spot, with its floor as high as the ground gets anywhere under it. `wide`: how far to its sides and back that is. Nothing, if the ground is more uneven than its footings are deep. */
    const level = (up: THREE.Vector3, ahead: THREE.Vector3, wide: readonly [number, number], most: number) => {
      const z = ahead.clone().addScaledVector(up, -ahead.dot(up)).normalize(),
        x = V().crossVectors(up, z);
      let hi = -1e9,
        lo = 1e9;
      for (const i of [-1, 0, 1])
        for (const j of [-1, 0, 1]) {
          const h = footing(globe, n.copy(up).addScaledVector(x, (i * wide[0]) / GLOBE.R).addScaledVector(z, (j * wide[1]) / GLOBE.R).normalize(), p).dot(up);
          hi = Math.max(hi, h);
          lo = Math.min(lo, h);
        }
      return hi - lo > most ? null : stand(up.clone().multiplyScalar(hi), up, z);
    };
    // a circle round each of the ways down
    for (const m of globe.mouths) {
      const x = V().crossVectors(m.n, Math.abs(m.n.y) < 0.8 ? UP : V(1, 0, 0)).normalize(),
        y = V().crossVectors(m.n, x),
        many = m.r > 60 ? 7 : 3;
      for (let i = 0; i < many; i++) {
        const size = 0.62,
          a = (i / many) * TAU + 0.3,
          d = V().addScaledVector(x, Math.cos(a)).addScaledVector(y, Math.sin(a));
        // a little further out, or round to one side, where the ground is too steep for it
        for (const [far, turn] of [[1.75, 0], [1.95, 0], [1.75, 0.2], [1.75, -0.2], [2.2, 0], [1.95, 0.3], [1.95, -0.3]] as const) {
          const way = d.clone().applyAxisAngle(m.n, turn),
            at = m.n.clone().addScaledVector(way, (m.r * far) / GLOBE.R).normalize(),
            on = level(at, way, [30 * size, 7 * size], 13 * size);
          if (!on || globe.height(at) < GLOBE.sea + 2 || this.garden.cascades.at(at, 24)) continue;
          doors.push([on, size]);
          this.keep(at, 34 * size);
          break;
        }
      }
      yield;
    }
    const r = seeded(977),
      taken = [...globe.mouths.map(m => m.n), ...sores.filter(s => !s.inside).map(s => s.up), globe.glade.n];
    for (let tries = 0, i = 0; tries < 9000 && i < 22; tries++) {
      if (tries % 250 === 249) yield;
      const z = r() * 2 - 1,
        a = r() * TAU,
        k = Math.sqrt(1 - z * z),
        at = V(Math.cos(a) * k, Math.sin(a) * k, z),
        b = r() * TAU,
        size = 0.85 + 0.55 * r(),
        h = globe.height(at);
      if (h < 6 || h > 88 || taken.some(t => t.distanceTo(at) < 0.33) || this.garden.cascades.at(at, 30)) continue;
      const on = level(at, V(Math.cos(b), Math.sin(b), 0.4), i % 3 ? [21 * size, 14 * size] : [18 * size, 18 * size], 12 * size);
      if (!on) continue;
      taken.push(at);
      (i % 3 ? shrines : needles).push([on, size]);
      this.keep(at, 27 * size);
      i++;
    }
    for (const sites of [{ doors }, { shrines }, { needles }]) {
      this.lumps.push(...raise(this.root, sites));
      yield;
    }
  }
  /** Nothing else is to stand here, and the ground is worn. */
  private keep(n: THREE.Vector3, r: number) {
    this.garden.taken.push({ n, r });
    this.chart.mark(1, n, r * 1.5, 1);
    this.chart.mark(2, n, r, 0.4);
  }
  /** The rings about the light in its middle. */
  readonly rings: { readonly group: THREE.Group; readonly R: number; readonly axis: THREE.Vector3; readonly rate: number }[] = [];
  update() {
    // what is down inside isn't drawn until somebody is near enough to look in
    this.inner.visible = this.light.uWaker.value.distanceToSquared(this.root.position) < (GLOBE.R + 450) ** 2;
    for (const { group, axis, rate } of this.rings) group.quaternion.setFromAxisAngle(axis, 1 + TIME.value * rate);
  }
  /** What a ship at `p` going at `vel` does there in this moment: says how deep it is in the leaves of a tree, 0 to 1. */
  feel(dt: number, p: THREE.Vector3, vel: THREE.Vector3, gone: boolean) {
    const at = _s.subVectors(p, this.root.position);
    this.eddies.feel(dt, at, vel, this.globe.height(at) < GLOBE.sea, gone);
    this.eddies.bow.lit.value = 0.25 + 0.75 * smooth(-0.2, 0.25, at.normalize().dot(AIR.uSun.value));
    return gone ? 0 : this.garden.brush(dt, at.subVectors(p, this.root.position), vel);
  }
  /** Something goes off there, and is felt `r` metres round. */
  burst(p: THREE.Vector3, r: number) {
    if (this.root.visible && this.chart) this.eddies.burst(_s.subVectors(p, this.root.position), r);
  }
  /** Just before it is drawn, by whatever lens: works out what of all that stands there can be seen, and where the water and the leaves have got to. */
  look(lens: THREE.Camera, gl: THREE.WebGLRenderer) {
    if (!this.root.visible) return;
    if (this.light.uChart.value) this.eddies.paint(gl, _o.subVectors(this.light.uWaker.value, this.root.position), this.light.uChart.value);
    const e = lens.projectionMatrix.elements,
      eye = _o.setFromMatrixPosition(lens.matrixWorld).sub(this.root.position);
    if (eye.length() > GLOBE.R * 4.2) return;
    const way = _s.set(0, 0, -1).transformDirection(lens.matrixWorld),
      wide = Math.cos(Math.atan(Math.hypot(1 / e[0], 1 / e[5])));
    this.garden.look(eye, way, wide);
    if (this.inner.visible) for (const l of this.lodes) l.update(eye, way, wide);
  }
  /** Whether a ship at a point meets one of the rings: `off` is then the way it has to go, and how far. */
  ring(p: THREE.Vector3, off: THREE.Vector3) {
    if (p.distanceToSquared(this.root.position) > 190 ** 2) return false;
    for (const [i, { group, R }] of this.rings.entries()) {
      _s.subVectors(p, this.root.position).applyQuaternion(_q.copy(group.quaternion).invert());
      const w = 5 + i,
        k = R / (Math.hypot(_s.x, _s.z) || 1);
      off.set(_s.x * (1 - k), _s.y - clamp(_s.y, -w, w), _s.z * (1 - k));
      const d = off.length();
      if (d > 5 || !d) continue;
      off.multiplyScalar((5 - d) / d).applyQuaternion(group.quaternion);
      return true;
    }
    return false;
  }
  /** How high open water is under a point, or how far over it is, if there is any there. */
  wet(p: THREE.Vector3) {
    return this.globe.height(_o.subVectors(p, this.root.position)) < GLOBE.sea;
  }
  /** The sky that lies in its water. */
  under(night: THREE.Texture) {
    this.light.uNightS.value = night;
  }
  /** Listens to that song. */
  hear(song: { value: THREE.Vector4 }) {
    this.light.uSong.value = song.value;
  }
  /** Seen or not, and how far it has come awake, 0 to 1. */
  show(k: number) {
    if (this.root.visible && k <= 0) this.eddies.clear();
    this.root.visible = k > 0;
    this.light.uWake.value = clamp(k, 0, 1);
  }
}
const UP = V(0, 1, 0),
  _o = V(),
  _s = V(),
  _q = new THREE.Quaternion();
