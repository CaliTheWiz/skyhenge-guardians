/* SKYHENGE GUARDIANS / passage.ts
   The way between two worlds: what you fly through from one side of a portal to the other.
     Passage   a tunnel of the light of the world ahead, great rings of carved stone going by, and that world at the far end
   It is there to be looked at, and it is also what the next world is built behind: it goes on for as long as that takes (see
   docs/worlds.md). The view in the portal fills the picture as you touch it, is flung away down the tunnel, and at the end comes
   back and takes you in. So nothing is ever cut to, whatever is going on behind it.
   It is drawn by itself: what belongs to it is on a layer of its own (`LAYER`), and the lens looks at nothing else. */
import * as THREE from 'three';
import { carveGeometry } from './bake';
import { TAU, clamp, damp, lerp, seeded, smooth } from './config';
import { CARVED, patinaMaterial } from './patina';
import { LOOKS } from './portals';
import { GL_NOISE, TIME } from './textures';
import { GL_UNPACK, VISTAS } from './vistas';
import { carved } from './runes';
import { PASSAGE } from './carvings';
import { GeoBatch, M, box } from './world';
import type { Vista } from './vistas';

const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches,
  LAYER = 1,
  /** How far the light is from the middle, how big the rings are, how far apart, and how many there are at a time. */
  WIDE = 21,
  RING = 16,
  GAP = 62,
  MANY = 8,
  /** Metres a second. */
  PACE = CALM ? 24 : 150,
  /** Seconds: for the view to be flung away, the least the way through takes, and for the far side to come up. */
  IN = 0.7,
  LEAST = 1.9,
  /** The same when there is nothing to wait for. */
  BRISK = 1.3,
  OUT = 0.62,
  /** How far ahead of the lens the ship flies, and how far below the middle of the picture. */
  ARM = 10.4,
  LOW = 3.4;

/** How the tunnel winds: where its middle is, `z` metres in. It sets out straight. The shader has the same. */
const wind = (z: number, out: THREE.Vector2) => {
  const k = smooth(30, 330, z);
  return out.set(k * 15 * Math.sin(z * 0.0071), k * 9 * Math.sin(z * 0.0052 + 0.7));
};
const GL_WIND = /* glsl */ `vec2 wind(float z){ return smoothstep(30., 330., z) * vec2(15. * sin(z * .0071), 9. * sin(z * .0052 + .7)); }`;

const wallMaterial = (page: THREE.Texture) =>
  new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uTime: TIME,
      uPage: { value: page },
      uAt: { value: new THREE.Vector3() }, // the lens: across, up, and how far in
      uMouth: { value: 1 }, // how big the far end looks
      uKind: { value: 0 }, // what flies in the light: `grain` in LOOKS
      uLeaf: { value: 0 }, // where the view is on the page
      uShown: { value: 1 }, // whether the view of the world ahead has been painted
      uRim: { value: new THREE.Vector3() },
      uEdge: { value: new THREE.Vector3() },
      uPale: { value: new THREE.Vector3() },
      uWhite: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vRay; // the way each point of the picture looks, in the tunnel's own axes
      void main(){
        vec3 v = vec3((position.x + projectionMatrix[2][0]) / projectionMatrix[0][0], (position.y + projectionMatrix[2][1]) / projectionMatrix[1][1], -1.);
        vRay = (v * mat3(viewMatrix)) * mat3(modelMatrix);
        gl_Position = vec4(position.xy, 1., 1.);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp sampler2DArray;
      ${GL_NOISE}
      ${GL_UNPACK}
      ${GL_WIND}
      uniform float uTime, uMouth, uShown, uWhite;
      uniform int uKind, uLeaf;
      uniform vec3 uAt, uRim, uEdge, uPale;
      uniform sampler2DArray uPage;
      varying vec3 vRay;
      const float FAR = 900.;
      void main(){
        vec3 d = normalize(vRay);
        float go = max(-d.z, .02);
        // where this line of sight meets the light, found by trying again from where the last try came out
        float s = ${WIDE.toFixed(1)} / max(length(d.xy), .02);
        vec2 off = vec2(0.);
        for (int i = 0; i < 4; i++) {
          s = min(s, FAR / go);
          off = uAt.xy - wind(uAt.z + go * s);
          float a = max(dot(d.xy, d.xy), 1e-5), b = dot(off, d.xy), c = dot(off, off) - ${(WIDE * WIDE).toFixed(1)};
          s = mix(s, (-b + sqrt(max(b * b - a * c, 0.))) / a, i == 0 ? 1. : .7);
        }
        s = min(s, FAR / go);
        float z = uAt.z + go * s, deep = go * s;
        vec2 q = off + d.xy * s;
        q /= max(length(q), 1e-3);
        float turn = z * .0045 + uTime * .12, cs = cos(turn), sn = sin(turn);
        q = mat2(cs, -sn, sn, cs) * q; // the whole of it winds slowly round

        // the light: long tongues of it that run with you, finer ones over them, and threads that shoot past
        float slow = vn(q * 2.3 + vec2(z * .013, z * -.009)), fine = vn(q * 7. + vec2(z * .031, 9. - z * .024));
        float body = smoothstep(.34, .86, slow * .68 + fine * .42);
        float ang = atan(q.y, q.x) * 9.5493 + 30., cell = floor(ang), h = h21(vec2(cell, 3.)), run = fract(z * (.0035 + .003 * h) + h * 7. + uTime * (.12 + .3 * h));
        float thread = smoothstep(.5, .06, abs(fract(ang) - .5)) * smoothstep(0., .3, run) * smoothstep(1., .55, run) * step(.42, h);
        if (uKind == 1) body = body * .75 + .5 * smoothstep(.55, .9, vn(vec2(ang * 1.4, z * .05)));                                    // sand, blown along it in streaks
        if (uKind == 2) { vec2 g = abs(fract(vec2(ang * .5, z * .045) + .4 * slow) - .5); body = body * .55 + smoothstep(.12, .0, min(g.x, abs(g.x - g.y))) * .7; } // cracks in ice
        if (uKind == 3) thread += .02 / (abs(vn(vec2(z * .03, uTime * 3.) + q * 3.) - .5) + .02) * .7;                                  // lightning
        if (uKind == 4) body = body * .6 + smoothstep(.14, .0, abs(vn(q * 3. + vec2(z * .03, 2.)) - .5)) * .8;                          // tendrils
        if (uKind == 5) body = body * .7 + 2.2 * smoothstep(.86, .99, vn(vec2(ang * 2.6, z * .22)));                                    // stars
        if (uKind == 7) { vec2 g = vec2(ang * .27, z * .021), i = floor(g); float e = h21(i); body = body * .5 + e * .55; thread += step(.86, max(fract(g.x), fract(g.y))) * .35; } // panes of broken sky

        float near = smoothstep(10., 90., deep), haze = 1. - exp(-deep * .0042);
        vec3 c = uRim * (.10 + 1.15 * body) + uEdge * (body * body * .34 + thread * .55);
        c *= .30 + .70 * near;                      // dark close by, so that the ship stands out
        c = mix(c, uRim * .55 + uEdge * .30, haze); // and all light further in

        // the far end, and the world that lies there
        vec2 to = (wind(uAt.z + FAR) - uAt.xy) / FAR, p = d.xy / go - to;
        float r = length(p) / uMouth;
        c += uEdge * (.55 * exp(-max(r - 1., 0.) * 2.6) + .10 / (.25 + max(r - 1., 0.))) * smoothstep(1.4, .5, uMouth);
        if (r < 1.06) {
          vec2 w = p / max(length(p), 1e-4), uv = p / uMouth;
          float ripple = sin(r * 17. - uTime * 6.) * exp(-r * 1.6);
          uv = uv * (.62 + .30 * pow(min(r, 1.), 8.)) + w * ripple * .012;
          vec3 v = lit(textureLod(uPage, vec3(uv * .5 + .5, float(uLeaf)), 1.2 * r * r).rgb);
          float lum = dot(v, vec3(.3, .55, .15));
          v = max(mix(vec3(lum), v, 1.22), 0.) * (.92 * lum / (lum + .10)) / (1. + .42 * max(lum - .55, 0.));
          v = mix(uEdge * .4 + uRim * .5, v, uShown);
          v += uEdge * (max(ripple, 0.) * .06 + pow(smoothstep(.62, 1., r), 3.) * .9);
          c = mix(c, v, smoothstep(1.06, .97, r));
        }
        c = mix(c, uPale, uWhite);
        gl_FragColor = vec4(min(c, vec3(4.)), 1.);
      }
    `,
  });

const _w = new THREE.Vector2(),
  _p = new THREE.Vector3(),
  _q = new THREE.Vector3(),
  _m = new THREE.Matrix4(),
  _e = new THREE.Euler(),
  _r = new THREE.Quaternion(),
  UP = new THREE.Vector3(0, 1, 0);

export class Passage {
  on = false;
  /** Told by the game: the world ahead can be flown into. */
  ready = false;
  /** Everything is white and has been drawn so, and it is time to be somewhere else. */
  over = false;
  /** How white the whole picture is, ship and all. */
  blank = 0;
  /** Where the ship is, in the world, and how fast it goes from side to side. */
  readonly ship = new THREE.Vector3();
  readonly slide = new THREE.Vector2();
  /** Which way the tunnel sets out, as the ship's own angle. */
  yaw = 0;
  /** What everything turns to at the end, and the way out of that. */
  readonly pale = new THREE.Vector3();
  private readonly root = new THREE.Group();
  private readonly wall: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly stones: THREE.InstancedMesh;
  private readonly runes: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private t = 0;
  private least = LEAST;
  /** Seconds since the far end began to come up, or below 0. */
  private end = -1;
  /** How far in the lens is, and where it and the ship were as they came in, in the tunnel's own axes. */
  private z = 0;
  private readonly from = new THREE.Vector3();
  private readonly look = new THREE.Quaternion();
  private readonly sway = new THREE.Vector2();
  private readonly lens = new THREE.Vector3();

  constructor(
    private readonly scene: THREE.Scene,
    page: THREE.Texture,
  ) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.wall = new THREE.Mesh(g, wallMaterial(page));
    this.wall.renderOrder = -100;
    // the rings are cut like the ones the portals hang in, but whole
    const b = new GeoBatch(seeded(71)),
      l = new GeoBatch(seeded(72)),
      n = 20;
    b.patina = true;
    l.lit = false;
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * TAU,
        big = i % 5 === 0,
        w = ((TAU * RING) / n) * 0.93,
        tall = big ? 3.5 : 2.7,
        at = M(Math.cos(a) * RING, Math.sin(a) * RING, 0, 0, 0, a - Math.PI / 2);
      b.add(box(w, tall, big ? 4.6 : 3.6), at, CARVED.stone[i % CARVED.stone.length], { rough: 0.2 });
      if (big) for (const k of [-1, 1]) b.add(box(0.42, tall + 0.3, 4.9), at.clone().multiply(M(k * w * 0.36)), 0xf2c069, { gold: 1 });
      l.add(box(w * 0.6, 0.12, 0.34), at.clone().multiply(M(0, -tall / 2 - 0.02)), 0xffffff); // a stroke along the inside of each stone
      for (const s of [0, 1]) carved(l, PASSAGE[s ? i : n - 1 - i], at.clone().multiply(M(0, 0, 0, 0, s * Math.PI)).multiply(M(0, 0, big ? 2.33 : 1.83, 0, 0, 0, 0.72, 0.72, 1)), 0xffffff, 0.1);
    }
    this.stones = new THREE.InstancedMesh(carveGeometry(b.build(), 0.3, 26), patinaMaterial('stone', { fog: false }, { wear: 1, dirt: 0.6 }), MANY);
    this.runes = new THREE.InstancedMesh(l.build(), new THREE.MeshBasicMaterial({ fog: false }), MANY);
    for (const m of [this.wall, this.stones, this.runes]) {
      m.frustumCulled = false;
      m.layers.enable(LAYER);
      this.root.add(m);
    }
    this.root.visible = false;
    scene.add(this.root);
  }

  /** Sets out from where the lens is, the way it looks. `ship` is everything that belongs to the ship. `shown`: the view of the world ahead is there to be seen. */
  begin(lens: THREE.PerspectiveCamera, ship: readonly THREE.Object3D[], to: Vista, shown: boolean, pale: readonly [number, number, number]) {
    const { root } = this,
      u = this.wall.material.uniforms,
      { rim, edge, grain } = LOOKS[to];
    this.on = root.visible = true;
    this.ready = this.over = false;
    this.blank = 0;
    this.least = LEAST;
    this.t = this.z = 0;
    this.end = -1;
    this.sway.set(0, 0);
    this.slide.set(0, 0);
    lens.getWorldDirection(_p);
    this.yaw = Math.atan2(-_p.x, -_p.z);
    root.position.copy(lens.position);
    root.rotation.y = this.yaw;
    root.updateMatrixWorld(true);
    this.look.copy(lens.quaternion).premultiply(_r.copy(root.quaternion).invert());
    root.worldToLocal(this.from.copy(this.ship));
    this.pale.set(...pale);
    u.uKind.value = grain;
    u.uLeaf.value = VISTAS.indexOf(to);
    u.uShown.value = +shown;
    u.uRim.value.set(...rim);
    u.uEdge.value.set(...edge);
    u.uPale.value.copy(this.pale);
    this.runes.material.color.setRGB(...edge).multiplyScalar(0.8);
    // the lens looks only at what is on this layer: the tunnel, the ship and the light on it
    for (const o of ship) o.traverse(q => q.layers.enable(LAYER));
    this.scene.traverse(q => q instanceof THREE.Light && q.layers.enable(LAYER));
    lens.layers.set(LAYER);
    this.place();
  }
  finish(lens: THREE.PerspectiveCamera) {
    this.on = this.root.visible = false;
    lens.layers.set(0);
  }
  /** One picture further in. `x` and `y` are the stick, -1 to 1: the ship goes where it is pushed, as far as there is room. */
  update(dt: number, x: number, y: number) {
    if (this.ready && this.t < 0.1) this.least = BRISK;
    this.t += dt;
    if (this.end < 0 && this.ready && this.t > this.least) this.end = 0;
    else if (this.end >= 0) this.end += dt;
    this.z += dt * PACE * lerp(0.45, 1, smooth(0, IN * 1.4, this.t)) * (1 + (CALM ? 0 : 0.7 * smooth(0, OUT, this.end)));
    const sx = damp(this.sway.x, x * 6.2, 3.4, dt),
      sy = damp(this.sway.y, y * 4.2, 3.4, dt);
    this.slide.set((sx - this.sway.x) / Math.max(dt, 1e-3), (sy - this.sway.y) / Math.max(dt, 1e-3));
    this.sway.set(sx, sy);
    this.over = this.blank === 1;
    this.blank = smooth(OUT * 0.72, OUT, this.end);
    this.place();
  }
  private place() {
    const { wall, stones, runes, t, z } = this,
      u = wall.material.uniforms,
      settle = smooth(0, 0.9, t),
      out = clamp(this.end / OUT, 0, 1);
    // the lens in the middle of the tunnel, and the ship a little way ahead of it
    wind(z, _w);
    this.lens.set(_w.x + this.sway.x * 0.35, _w.y + this.sway.y * 0.35, -z);
    wind(z + ARM, _w);
    _p.set(_w.x + this.sway.x, _w.y + this.sway.y - LOW, -z - ARM);
    _q.set(this.from.x, this.from.y, this.from.z - z);
    this.root.localToWorld(this.ship.lerpVectors(_q, _p, settle));
    u.uAt.value.set(this.lens.x, this.lens.y, z);
    // the view it came in by fills the picture, and is flung away down the tunnel; at the end it comes back
    const far = lerp(0.1, 0.15, smooth(IN, LEAST + 2, t));
    u.uMouth.value = far + 3.2 * (1 - smooth(0, IN, t)) ** 3 + 3.6 * out ** 3.2;
    u.uWhite.value = smooth(0.55, 1, out);
    const first = Math.floor(z / GAP);
    for (let i = 0; i < MANY; i++) {
      const k = first + i,
        at = (k + 1.6) * GAP, // none is there to meet you as you come in
        up = smooth(GAP * MANY, GAP * (MANY - 2.5), at - z); // far off they come out of the light
      wind(at, _w);
      _m.makeRotationFromEuler(_e.set(0, 0, k * 0.7 + (k % 2 ? -1 : 1) * TIME.value * 0.16)).scale(_q.setScalar(up || 1e-4));
      _m.setPosition(_w.x, _w.y, -at);
      stones.setMatrixAt(i, _m);
      runes.setMatrixAt(i, _m);
    }
    stones.instanceMatrix.needsUpdate = runes.instanceMatrix.needsUpdate = true;
  }
  /** Puts the lens in its place. */
  aim(lens: THREE.PerspectiveCamera) {
    const { root } = this;
    wind(this.z + 75, _w);
    _p.set(_w.x + this.sway.x * 0.3, _w.y + this.sway.y * 0.3 - 1.2, -this.z - 75);
    _r.setFromRotationMatrix(_m.lookAt(this.lens, _p, UP));
    lens.position.copy(root.localToWorld(_q.copy(this.lens)));
    lens.quaternion.copy(root.quaternion).multiply(this.look.clone().slerp(_r, smooth(0, 0.9, this.t)));
    lens.rotateZ(-this.sway.x * 0.012);
  }
  /** How far along it is, for the sound and the lens: 0 as it begins and ends, 1 in full flight. */
  get rush() {
    return smooth(0, 0.8, this.t) * (1 - 0.3 * smooth(0, OUT, this.end));
  }
}
