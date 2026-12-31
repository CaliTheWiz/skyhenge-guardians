/* SKYHENGE GUARDIANS / frolic.ts
   What the whale does once it is free: it swims wide round everything there is, leaps out of pools of stars that hang in the dark and dives into the next, and sings.
   Its song can be seen, a wall of light that goes out from it all the way round, and whoever flies along with it is carried. */
import * as THREE from 'three';
import { TAU, clamp, damp, smooth } from './config';
import { TAIL, CHIN } from './leviathan';
import { Spout } from './spout';
import { folds } from './stream';
import { TIME } from './textures';
import type { AudioEngine } from './audio';
import type { PlayerSkiff } from './entities';
import type { Whale } from './whale';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** How high it leaps over the pools, how wide those are, and how it goes round: so far along the line of the two worlds, and so far to the side. */
const LEAP = 900,
  POOL = 900,
  WIDE = { along: 3650, across: 2050 } as const;
/** A song: how fast it goes, for how many seconds, and how many walls of it there are, so many seconds apart. */
const SONG = { pace: 300, lasts: 11, walls: 3, apart: 0.9, every: 13 } as const;

/** Its way: once round, with two leaps in it. `mid` is between the two worlds, `to` points from one to the other. */
export function playground(mid: THREE.Vector3, to: THREE.Vector3) {
  const x = V(to.x, 0, to.z).normalize(),
    z = V().crossVectors(x, V(0, 1, 0)),
    at = (a: number) => V().copy(mid).addScaledVector(x, Math.cos(a) * WIDE.along).addScaledVector(z, Math.sin(a) * WIDE.across).setY(mid.y - Math.cos(2 * a) * LEAP),
    way = new THREE.CatmullRomCurve3(Array.from({ length: 32 }, (_, i) => at((i / 32) * TAU)), true, 'centripetal').getSpacedPoints(240).slice(0, 240),
    // its back is up, and it rolls over onto its side as it comes down
    back = way.map((p, i) => {
      const go = V().subVectors(way[(i + 1) % 240], way[(i + 239) % 240]).normalize(),
        down = smooth(0.1, 0.5, -go.y) * smooth(-LEAP * 0.4, LEAP * 0.3, p.y - mid.y);
      return V(0, 1, 0).applyAxisAngle(go, down * 1.5);
    });
  // they lean toward the middle of it all, or nobody there would see more of them than an edge
  return { way, back, pools: [1, 3, 5, 7].map(i => at((i * TAU) / 8)).map(p => new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, V().subVectors(mid, p).setLength(1.1).add(UP).normalize())).setPosition(p)) };
}

interface Wall {
  readonly mesh: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  /** Seconds since it was sung, less than nothing before that, or past its end. */
  t: number;
  n: number;
}
export class Frolic {
  readonly root = new THREE.Group();
  on = false;
  /** Where the last song came from, and how far it has come: what hears it answers. */
  readonly heard = { value: new THREE.Vector4(0, 0, 0, -1) };
  /** The wall that carries the ship, and for how long it has. */
  private wall: Wall | null = null;
  rode = 0;
  /** Seconds until another may take it. */
  private tired = 0;
  private readonly walls: Wall[];
  private readonly pools: THREE.InstancedMesh<THREE.CircleGeometry, THREE.ShaderMaterial>;
  private readonly splash = new Spout();
  private rest = 6;
  /** Whether its head was over the pools, and its tail. */
  private over = [false, false];
  private readonly u = { uTime: TIME, uFolds: { value: folds() }, uShip: { value: V() }, /** Where it last went through one, and when. */ uHit: { value: [new THREE.Vector4(0, 0, 0, -99), new THREE.Vector4(0, 0, 0, -99)] } };
  /** It comes out of a pool or goes into one: where, how fast it goes up, and whether that is its head. */
  onSplash: (at: THREE.Vector3, up: number, head: boolean) => void = () => {};
  onCatch: () => void = () => {};
  /** The song lets go of the ship. */
  onLeave: () => void = () => {};

  constructor(
    private readonly whale: Whale,
    pools: readonly THREE.Matrix4[],
    private readonly level: number,
    private readonly audio: AudioEngine,
  ) {
    this.pools = this.stars(pools);
    this.root.add(this.pools, this.splash.mesh);
    const ball = new THREE.SphereGeometry(1, 64, 32);
    this.walls = Array.from({ length: SONG.walls }, (_, n) => {
      const mesh = new THREE.Mesh(ball, wallMaterial());
      mesh.visible = mesh.frustumCulled = false;
      mesh.renderOrder = 5;
      this.root.add(mesh);
      return { mesh, t: 99, n };
    });
    this.rings = this.about();
    this.root.add(this.rings);
    this.root.visible = false;
  }
  /** What whoever rides it is in the middle of: the sound itself, ring after ring, that comes up from behind and runs on ahead. */
  private about() {
    const im = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: TIME, uK: { value: 0 } },
        vertexShader: 'varying vec2 v; varying float vZ, vI, vD; uniform float uTime; void main(){ vI = float(gl_InstanceID); float z = fract(vI / 5. + uTime * .42); vZ = z; v = position.xy; vec3 p = vec3(position.xy * (42. + 100. * z), 20. + 330. * z * z); vec4 m = modelViewMatrix * vec4(p, 1.); vD = -m.z; gl_Position = projectionMatrix * m; }',
        fragmentShader: `varying vec2 v; varying float vZ, vI, vD; uniform float uTime, uK; void main(){ float r = length(v), a = atan(v.y, v.x), w = r - .86 - .035 * sin(a * 6. + vI * 2. + uTime * 5.) - .015 * sin(a * 17. - uTime * 9.), px = fwidth(r) * 1.2;
          float line = smoothstep(.006 + px, .0, abs(w)) + .07 * smoothstep(.10, .0, abs(w)) * step(w, 0.) + .30 * smoothstep(.004 + px, .0, abs(w + .07));
          gl_FragColor = vec4(mix(vec3(2.6, 1.6, .6), vec3(.4, 1.5, 2.4), smoothstep(.0, .7, vZ + .2 * sin(a * 2.))) * line * uK * .6 * smoothstep(0., .12, vZ) * smoothstep(1., .45, vZ) * smoothstep(4., 30., vD), 1.); }`,
      }),
      5,
    );
    for (let i = 0; i < 5; i++) im.setMatrixAt(i, new THREE.Matrix4());
    im.frustumCulled = im.visible = false;
    im.renderOrder = 6;
    return im;
  }
  private readonly rings: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  /** Pools of stars, level, with a skin that rings when something goes through it. */
  private stars(at: readonly THREE.Matrix4[]) {
    const im = new THREE.InstancedMesh(
      new THREE.CircleGeometry(POOL, 72).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: this.u,
        vertexShader: 'varying vec3 vP, vW; void main(){ vP = position; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: /* glsl */ `
          varying vec3 vP, vW; uniform float uTime; uniform sampler2D uFolds; uniform vec3 uShip; uniform vec4 uHit[2];
          void main(){
            float r = length(vP.xz) / ${POOL.toFixed(1)}, far = length(vW - cameraPosition), ring = 0.;
            for (int i = 0; i < 2; i++) { float t = uTime - uHit[i].w, d = length(vW - uHit[i].xyz); if (t < 14.) ring += sin(d * .045 - t * 9.) * smoothstep(t * 200. + 40., t * 200. - 60., d) * exp(-t * .28 - d * .0012) * step(d, 2000.); }
            float s = length(vW - uShip); ring += sin(s * .25 - uTime * 9.) * exp(-s * .02) * smoothstep(140., 60., s) * .7;
            vec2 q = vP.xz * .00055 + ring * .004; vec4 a = texture2D(uFolds, q + uTime * .004), b = texture2D(uFolds, q * 3.1 - uTime * .007 + a.xy * .12);
            // it lies still but for slow rings that run out over it, and has a bright shore
            float w1 = r + (a.g - .5) * .10, edge = smoothstep(1., .93, w1), band = smoothstep(.35, .8, a.b * .5 + b.g * .35 + b.a * .15), run = pow(.5 + .5 * sin(w1 * 44. - uTime * 1.1), 10.) * (.35 + .65 * band);
            vec3 c = mix(vec3(.05, .10, .40), vec3(.16, .32, .80), band) * (.30 + .22 * band) * mix(.7, 1.25, r) + vec3(.35, .75, 1.7) * (run * .22 + smoothstep(.055, .0, abs(w1 - .93)) * .38) + vec3(.7, .35, .9) * smoothstep(.62, .85, a.a * .5 + b.b * .5) * .22;
            // the stars in it, never smaller than they can be seen
            for (int i = 0; i < 2; i++) { float n = i == 0 ? .022 : .055; vec2 u = vP.xz * n + ring * .1, g = floor(u); vec2 h = fract(sin(vec2(dot(g, vec2(127.1, 311.7)), dot(g, vec2(269.5, 183.3)))) * 43758.5453); float d = length(fract(u) - .5 - (h - .5) * .7), w = max(.07, far * n * .0016);
              c += mix(vec3(1.1, 1.7, 3.), vec3(3., 2., .9), step(.55, h.x)) * step(.55, h.y) * smoothstep(w, w * .2, d) * (.6 + .4 * sin(uTime * 3. + h.x * 60.)) * smoothstep(9000., 2500., far) * min(1., .07 / w) * smoothstep(.34, .16, w); }
            c += vec3(1.1, 1.3, 2.2) * max(ring, 0.) * .8;
            gl_FragColor = vec4(c * edge * smoothstep(8., 90., far) * .58, 1.);
          }`,
      }),
      at.length,
    );
    at.forEach((m, i) => im.setMatrixAt(i, m));
    im.frustumCulled = false;
    im.renderOrder = 4;
    return im;
  }
  begin(on: boolean) {
    this.on = this.root.visible = on;
    this.rest = 7;
    this.wall = null;
    this.rode = 0;
    this.heard.value.w = -1;
    for (const w of this.walls) {
      w.t = 99;
      w.mesh.visible = false;
    }
    this.over = [CHIN, TAIL].map(z => this.whale.body.place(z, 0, 0, _a).y > this.level);
  }
  /** `free` is whether the ship is out in the open, with nothing else that has a hold on it. While it is carried it only has to be there. */
  update(dt: number, s: PlayerSkiff, free: boolean) {
    if (!this.on) return;
    const { whale, walls, u } = this;
    u.uShip.value.copy(s.pos);
    this.splash.update();
    [CHIN, TAIL].forEach((z, i) => {
      const p = whale.body.place(z, 0, 0, _a),
        over = p.y > this.level;
      if (over === this.over[i] || Math.abs(p.y - this.level) < 60) return; // (its tail beats)
      this.over[i] = over;
      p.y = this.level;
      u.uHit.value[i].set(p.x, p.y, p.z, TIME.value);
      if (!i) this.splash.blow(p, _b.copy(whale.way).multiplyScalar(over ? 0.7 : -0.25).add(UP), _c.set(0, 0, 0), 0.75);
      this.onSplash(p, whale.way.y, !i);
    });
    // it sings
    if ((this.rest -= dt) < 0) {
      this.rest = SONG.every;
      walls.forEach((w, i) => (w.t = -i * SONG.apart));
    }
    whale.song = damp(whale.song, walls.some(w => w.t < 0.8) ? 1 : 0, 2.4, dt);
    for (const w of walls) {
      const was = w.t;
      if (w.t > SONG.lasts) {
        w.mesh.visible = false;
        continue;
      }
      w.t += dt;
      if (was <= 0 && w.t > 0) {
        w.mesh.position.copy(whale.head);
        this.audio.ringOut(w.n, whale.head.x, whale.head.z);
      }
      w.mesh.visible = w.t > 0;
      const r = Math.max(1, w.t * SONG.pace);
      w.mesh.scale.setScalar(r);
      const m = w.mesh.material.uniforms;
      m.uK.value = smooth(0, 0.6, w.t) * smooth(SONG.lasts, SONG.lasts * 0.55, w.t);
      m.uShip.value.copy(s.pos);
      m.uRide.value = w === this.wall ? smooth(0, 0.5, this.rode) : 0;
      if (w.n === 0) this.heard.value.set(w.mesh.position.x, w.mesh.position.y, w.mesh.position.z, w.t > 0 ? r : -1);
    }
    this.carry(dt, s, free);
  }
  private carry(dt: number, s: PlayerSkiff, free: boolean) {
    const speed = s.vel.length() || 1,
      { rings } = this,
      k = rings.material.uniforms.uK;
    k.value = damp(k.value, +!!this.wall, 5, dt);
    rings.visible = k.value > 0.02;
    rings.position.copy(s.pos);
    this.tired -= dt;
    if (!this.wall && free && this.tired < 0 && speed > 25)
      for (const w of this.walls) {
        if (w.t < 0.5 || w.t > SONG.lasts * 0.7) continue;
        const d = _a.subVectors(s.pos, w.mesh.position).length() - w.t * SONG.pace;
        // whoever flies the way it goes is taken along as it comes by
        if (d > 25 || d < -45 || _a.normalize().dot(s.vel) < speed * 0.45) continue;
        this.wall = w;
        this.rode = 0;
        this.onCatch();
        break;
      }
    const { wall } = this;
    if (!wall) return;
    this.rode += dt;
    const out = _a.subVectors(s.pos, wall.mesh.position),
      d = out.length();
    out.divideScalar(d || 1);
    if (s.dead || wall.t > SONG.lasts * 0.93 || s.vel.dot(out) < speed * 0.1) {
      this.wall = null;
      this.tired = 4;
      this.onLeave();
      return;
    }
    rings.quaternion.setFromUnitVectors(_c.set(0, 0, 1), out);
    // it goes on at the pace of the song, a little ahead of the wall, and wherever it likes along that
    const own = s.vel.dot(out),
      behind = wall.t * SONG.pace + 14 - d;
    _b.copy(out).multiplyScalar(((SONG.pace - own) * smooth(0, 0.5, this.rode) + clamp(behind * 1.6, -160, 160)) * dt);
    s.pos.add(_b);
    for (const t of s.trails) t.carry(_b);
    s.boost = Math.min(s.st.cell, s.boost + dt * 0.5);
  }
  get riding() {
    return !!this.wall;
  }
}
/** A wall of the song: next to nothing seen straight on, a bright edge where it is seen along, and round whoever rides it the lines of the sound close by. */
const wallMaterial = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: TIME, uK: { value: 0 }, uShip: { value: V() }, uRide: { value: 0 } },
    vertexShader: 'varying vec3 vN, vW; void main(){ vN = position; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      varying vec3 vN, vW; uniform float uTime, uK, uRide; uniform vec3 uShip;
      void main(){
        vec3 n = normalize(vN), d = vW - cameraPosition; float far = length(d), f = 1. - abs(dot(n, d / far)), by = length(vW - uShip);
        float line = .5 + .5 * sin(n.y * 84. + sin(atan(n.z, n.x) * 9. + uTime * 2.) * 1.6 - uTime * 6.), rim = pow(f, 7.);
        vec3 c = mix(vec3(.25, .85, 1.5), vec3(1.7, 1., .45), .5 + .5 * sin(n.y * 5. + uTime)) * (rim * (.7 + .9 * line) + pow(f, 3.) * line * .05) * smoothstep(40., 700., far);
        float r = sin(by * .16 - uTime * 14.); c += vec3(1.5, 1.1, .6) * smoothstep(.55, 1., r) * exp(-by * .011) * (.10 + .5 * uRide) * smoothstep(230., 90., by);
        gl_FragColor = vec4(c * uK * smoothstep(3., 40., far), 1.);
      }`,
  });
const UP = V(0, 1, 0),
  _a = V(),
  _b = V(),
  _c = V();
