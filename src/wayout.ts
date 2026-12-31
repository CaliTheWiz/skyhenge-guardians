/* SKYHENGE GUARDIANS / wayout.ts
   How one leaves the scorpion's den once it is free. The roof breaks open round the middle and the sun comes in, the stones lying there rise and close to
   a ring in the light, and in the ring stands a mirage of the oasis. It turns to face whoever is there, so it can be flown through from anywhere, and
   nothing hurries anybody to do it. A second ring stands to one side (`aside`), by the way in that the storm has shut. That one is there for good, whenever
   somebody comes back down into the den. sand.ts takes the picture for the mirage and says what is on the other side. */
import * as THREE from 'three';
import { carveGeometry } from './bake';
import { TAU, clamp, rand, seeded, smooth, wrapAngle } from './config';
import { LOOKS } from './portals';
import { GL_NOISE, TIME } from './textures';
import { carving } from './titan';
import { M, box } from './world';
import type { AudioEngine } from './audio';
import type { Den } from './gorge';
import type { PlayerSkiff } from './entities';
import type { VFXPool } from './world';

/** The opening: how wide, and how high its middle is over the floor. */
const R = 17,
  UP = 35,
  MANY = 18;
/** Where the roof breaks: which way from the middle, how far out, how wide, and when. The light falls the same way through all of them. */
const HOLES: readonly (readonly [angle: number, far: number, wide: number, at: number])[] = [
  [0.5, 47, 9, 0.15],
  [2.7, 54, 11, 0.7],
  [4.1, 45, 8, 1.15],
  [1.5, 66, 7.5, 1.5],
  [5.4, 60, 12, 1.75],
  [3.4, 74, 7, 2.1],
  [0, 0, 19, 1.3], // the hole that has always been there, with the storm gone from over it
];
/** How far to the side the light has gone by the time it is down. */
const SLANT = [16, 11] as const;
/** When the stones begin to rise, how long each takes, and when the mirage opens in them. */
const RISE = 1.9,
  FLY = 1.15,
  OPEN = 3.9;
/** How near a ship has to be, in metres, for the one at the side to be drawn. */
const SEEN = 500;

export class WayOut {
  /** Seconds since it began, or below 0. */
  private t = -1;
  /** Somebody was well away from it since it opened. It does not take a ship that only happened to be there. */
  private clear = false;
  private readonly root = new THREE.Group();
  /** The ring with all that is in it. */
  private readonly ring = new THREE.Group();
  private readonly stones: { readonly o: THREE.Mesh; readonly a: number; readonly wait: number; readonly from: THREE.Vector3; readonly spin: THREE.Vector3 }[] = [];
  private readonly uOpen = { value: 0 };
  private readonly uView = { value: null as THREE.Texture | null };
  private readonly glint = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false });
  /** How bright each of the shafts is. */
  private readonly uSun = { value: HOLES.map(() => 0) };

  constructor(
    private readonly den: Den,
    parent: THREE.Object3D,
    stone: THREE.Material,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
    /** Where the middle of the ring is, if it isn't the one in the middle of the den. That has nothing to do with the roof, and makes no sound of its own. */
    private readonly aside: THREE.Vector3 | null = null,
  ) {
    this.root.visible = false;
    parent.add(this.root);
    if (!aside) this.day();
    this.arch(stone);
  }
  /** What the mirage is a picture of. */
  set view(t: THREE.Texture) {
    this.uView.value = t;
  }
  /** How far the light has got, 0 to 1. */
  get light() {
    return smooth(0, 4, this.t);
  }
  /** The middle of the ring. */
  get at() {
    return this.ring.position;
  }
  get open() {
    return this.t > OPEN + 0.5;
  }
  reset() {
    this.t = -1;
    this.clear = false;
    this.root.visible = false;
    this.uOpen.value = 0;
    this.uSun.value.fill(0);
  }
  begin(ship: THREE.Vector3) {
    this.t = 0;
    this.root.visible = true;
    this.ring.rotation.y = this.toward(ship);
    this.place();
    if (!this.aside) this.audio.crumble();
  }
  /** Whole and open, as if it had always been there. */
  stand() {
    this.reset();
    this.t = OPEN + 9;
    this.ring.rotation.y = this.toward(_v.set(this.den.x, 0, this.den.z));
    this.place();
  }
  private toward(p: THREE.Vector3) {
    return Math.atan2(p.x - this.at.x, p.z - this.at.z);
  }

  /* ---------- what it is made of ---------- */
  /** The breaks in the roof, the light that comes in and where it lies on the sand. All three are light only. */
  private day() {
    const d = this.den,
      rng = seeded(311),
      sky: number[] = [],
      sides: number[] = [],
      floor: number[] = [],
      put = (to: number[], x: number, y: number, z: number, u: number, v: number, i: number, nx = 0, nz = 0) => to.push(x, y, z, u, v, i, nx, nz);
    HOLES.forEach(([a, far, wide], i) => {
      const x = d.x + Math.cos(a) * far,
        z = d.z + Math.sin(a) * far,
        n = 28,
        seed = rng() * 9,
        top = (u: number, r: number) => {
          const X = x + Math.cos(u) * r,
            Z = z + Math.sin(u) * r;
          return [X, (far ? d.top(X, Z) : d.y + d.h + 4) - 0.8, Z] as const;
        },
        down = (u: number, r: number) => {
          const X = x + SLANT[0] + Math.cos(u) * r * 1.5,
            Z = z + SLANT[1] + Math.sin(u) * r * 1.5;
          return [X, d.floor(X, Z) + 0.5, Z] as const;
        };
      for (let j = 0; j < n; j++) {
        const u0 = (j / n) * TAU,
          u1 = ((j + 1) / n) * TAU;
        for (let q = 0; q < 5; q++) {
          const r0 = q / 5,
            r1 = (q + 1) / 5;
          for (const [u, r] of [[u0, r0], [u0, r1], [u1, r1], [u0, r0], [u1, r1], [u1, r0]]) {
            if (far) put(sky, ...top(u, r * wide * 1.35), Math.cos(u) * r * 1.35 + seed, Math.sin(u) * r * 1.35, i, r * 1.35);
            put(floor, ...down(u, r * wide * 1.5), Math.cos(u) * r * 1.5 + seed, Math.sin(u) * r * 1.5, i, r * 1.5);
          }
        }
        for (const [u, v] of [[u0, 0], [u1, 0], [u1, 1], [u0, 0], [u1, 1], [u0, 1]]) put(sides, ...(v ? top(u, wide) : down(u, wide)), u / TAU + seed, v, i, Math.cos(u), Math.sin(u));
      }
    });
    const make = (from: number[], blending: THREE.Blending, fragment: string) => {
      const g = new THREE.BufferGeometry(),
        b = new THREE.InterleavedBuffer(new Float32Array(from), 8);
      g.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0));
      g.setAttribute('aAt', new THREE.InterleavedBufferAttribute(b, 3, 3));
      g.setAttribute('aOut', new THREE.InterleavedBufferAttribute(b, 2, 6));
      const m = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending,
          uniforms: { uTime: TIME, uSun: this.uSun },
          vertexShader: `attribute vec3 aAt; attribute vec2 aOut; uniform float uSun[${HOLES.length}]; varying vec2 vU, vO; varying float vK, vR, vD, vI;
            void main(){ vI = aAt.z; vU = aAt.xy; vO = aOut; vK = uSun[int(aAt.z + .5)]; vec4 p = modelViewMatrix * vec4(position, 1.); vD = length(p.xyz);
              vR = dot(normalize((viewMatrix * vec4(aOut.x, 0., aOut.y, 0.)).xyz), normalize(-p.xyz)); gl_Position = projectionMatrix * p; }`,
          fragmentShader: `varying vec2 vU, vO; varying float vK, vR, vD, vI; uniform float uTime; ${GL_NOISE} void main(){ ${fragment} }`,
        }),
      );
      m.frustumCulled = false;
      this.root.add(m);
      return m;
    };
    make(sky, THREE.NormalBlending, `float r = vO.x * (1. + .45 * (vn(vU * 3.) - .5) + .3 * (vn(vU * 9.) - .5)), e = vK * 1.02; if (r > e) discard;
      vec3 c = mix(vec3(2.6, 2.2, 1.6), vec3(1.5, 1.75, 2.1), smoothstep(.2, .9, vn(vU * 1.3 + 4.))); gl_FragColor = vec4(c * smoothstep(e, e - .1, r) + vec3(.9, .5, .2) * smoothstep(e - .16, e, r), 1.);`).renderOrder = -1;
    make(sides, THREE.AdditiveBlending, `float n = vn(vec2(vU.x * 17., vU.y * 1.6 + uTime * .12)), s = vn(vec2(vU.x * 41., 3. + uTime * .05));
      // the one in the middle ends over the ring, or the mirage would be seen through it
      gl_FragColor = vec4(vec3(1.5, 1.08, .6) * vK * pow(abs(vR), 2.) * (vI > ${HOLES.length - 1.5} ? .4 * smoothstep(.42, 1., vU.y) : .10 + .26 * vU.y) * (.35 + .9 * n * s + .4 * n) * smoothstep(5., 46., vD), 1.);`);
    make(floor, THREE.AdditiveBlending, `float r = vO.x * (1. + .3 * (vn(vU * 2.6) - .5)); gl_FragColor = vec4(vec3(1.25, .86, .46) * vK * smoothstep(1.25, .55, r) * (.42 + .3 * vn(vU * 5. + uTime * .05)), 1.);`);
  }
  /** The ring, block by block, and what stands in it. */
  private arch(stone: THREE.Material) {
    const { ring, den: d } = this,
      rng = seeded(312),
      kinds = [0, 1].map(k => {
        const b = carving(313 + k, 0.4);
        b.round = 0;
        const w = ((TAU * (R + 2)) / MANY) * 0.97,
          deep = k ? 5.4 : 4.2;
        b.add(box(k ? 4.8 : 3.6, w, deep), M(k ? 0.6 : 0), k ? 0xf0dcb0 : 0xdcbc8a, { rough: 0.22, jitter: 0.12 });
        b.add(box(0.7, w * 0.99, deep + 0.3), M(-1.6), 0xffffff, { gold: 1 });
        b.add(box(0.5, w * 0.99, deep + 0.3), M(k ? 2.4 : 1.4), 0xffffff, { gold: 1 });
        if (k) for (const z of [-1, 1]) b.add(box(1.5, 1.5, 0.5), M(0.5, 0, z * 2.8, 0, 0, Math.PI / 4), 0x35c9bd, { rough: 0 });
        const g = b.build(),
          p = g.attributes.position;
        for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * (1 + p.getX(i) / (R + 2))); // cut to the ring, so that they meet
        return carveGeometry(g, 0.3);
      }),
      // a sign cut in the face of each, which the light has got into
      sign = new THREE.BufferGeometry(),
      cut: number[] = [];
    for (const z of [-1, 1])
      for (const [x0, y0, x1, y1] of [[-0.75, -1.5, -0.5, 1.5], [-0.5, -0.12, 0.9, 0.12], [0.35, -0.8, 0.6, 0.8]]) {
        const Z = z * 2.16;
        cut.push(x0, y0, Z, x1, y0, Z, x1, y1, Z, x0, y0, Z, x1, y1, Z, x0, y1, Z);
      }
    sign.setAttribute('position', new THREE.Float32BufferAttribute(cut, 3));
    this.aside ? ring.position.copy(this.aside) : ring.position.set(d.x, d.floor(d.x, d.z) + UP, d.z);
    for (let i = 0; i < MANY; i++) {
      const o = new THREE.Mesh(kinds[i % 3 === 0 ? 1 : 0], stone),
        q = rng() * TAU,
        far = 20 + rng() * 34;
      o.castShadow = true;
      if (i % 3) o.add(new THREE.Mesh(sign, this.glint));
      this.stones.push({ o, a: (i / MANY) * TAU, wait: RISE + rng() * 0.75, from: new THREE.Vector3(Math.cos(q) * far, -UP - 5, Math.sin(q) * far), spin: new THREE.Vector3(rng() * 5 - 2.5, rng() * 5 - 2.5, rng() * 3) });
      ring.add(o);
    }
    const [er, eg, eb] = LOOKS.sand.edge,
      EDGE = `vec3(${er.toFixed(2)}, ${eg.toFixed(2)}, ${eb.toFixed(2)})`,
      uniforms = { uTime: TIME, uOpen: this.uOpen, uView: this.uView },
      sheet = new THREE.Mesh(
        new THREE.CircleGeometry(R + 0.3, 56),
        new THREE.ShaderMaterial({
          side: THREE.DoubleSide,
          uniforms,
          vertexShader: `varying vec2 vP; varying vec3 vL; void main(){ vP = position.xy / ${R.toFixed(1)}; vL = position - (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
          fragmentShader: `varying vec2 vP; varying vec3 vL; uniform float uTime, uOpen; uniform sampler2D uView; ${GL_NOISE}
            vec3 far(vec2 uv, float soft){ return min(textureLod(uView, uv, soft).rgb, vec3(4.)); }
            void main(){
              float r = length(vP), t = uTime, wob = r * (1. + .05 * sin(vP.x * 5. + t * .7) * cos(vP.y * 4. - t * .6)), at = uOpen * 1.15;
              if (wob > at) discard;
              vec2 dir = vP / max(r, 1e-3);
              // seen through it as through a window, whatever the angle: the picture lies as far off as the place does
              vec2 look = vL.xy / max(abs(vL.z), .12 * length(vL)); look.x *= sign(-vL.z); look /= 1. + .3 * length(look);
              vec2 uv = .5 + .5 * look;
              // hot air: it runs upward and never stands still, and rings go out through it from the middle
              float hot = vn(vec2(vP.x * 5., vP.y * 9. - t * 2.2)) - .5, hot2 = vn(vec2(vP.x * 12. + 3., vP.y * 21. - t * 4.)) - .5, high = 0.;
              vec2 slope = vec2(hot * .016 + hot2 * .006, hot2 * .007);
              for (int i = 0; i < 2; i++) { float p = fract(t * .2 + float(i) * .5), q = (wob - p * 1.15) * 13., w = exp(-q * q) * smoothstep(0., .15, p) * (1. - .5 * p); high += w; slope += dir * q * w * .009; }
              uv += slope * (.6 + r);
              float soft = .2 + 1.8 * r * r;
              vec2 split = dir * .003 * (.3 + r);
              vec3 c = vec3(far(uv + split, soft).r, far(uv, soft).g, far(uv - split, soft).b);
              // as with the portals at home: the game's own glow lifts everything after this, so it goes in deeper than it should come out
              float lum = dot(c, vec3(.3, .55, .15));
              c = max(mix(vec3(lum), c, 1.25), 0.) * (.95 * lum / (lum + .12)) / (1. + .8 * max(lum - .35, 0.));
              c = c * vec3(1.06, 1., .92) + vec3(.02, .012, .004) + ${EDGE} * (.04 * high + .07 * smoothstep(.62, .9, vn(vec2(vP.x * 3. + t * .2, vP.y * 5. - t * .8))));
              float ang = atan(vP.y, vP.x), arm = vn(vec2(sin(ang * 3. + r * 6. - t * 1.3) * 1.7 + 4., r * 5. - t * .8));
              c += ${EDGE} * (smoothstep(.5, .95, arm) * smoothstep(.5, 1., r) * .16 + pow(smoothstep(.72, 1., r), 3.) * .9);
              c += ${EDGE} * exp(-pow((wob - at + .05) * 11., 2.)) * step(uOpen, .999) * 1.6;
              gl_FragColor = vec4(min(c, vec3(6.)), 1.);
            }`,
        }),
      ),
      glow = new THREE.Mesh(
        new THREE.RingGeometry(R - 1, R * 3.1, 56, 1),
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms,
          vertexShader: `varying vec2 vP; void main(){ vP = position.xy / ${R.toFixed(1)}; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
          fragmentShader: `varying vec2 vP; uniform float uTime, uOpen; ${GL_NOISE} void main(){ float r = length(vP), a = atan(vP.y, vP.x), ray = vn(vec2(sin(a * 4. + uTime * .13) * 3. + 5., cos(a * 3. - uTime * .1) * 3.));
            gl_FragColor = vec4(${EDGE} * uOpen * (.22 * exp(-(r - 1.) * 2.6) + .16 * ray * ray * smoothstep(3.05, 1., r)) , 1.); }`,
        }),
      );
    sheet.frustumCulled = glow.frustumCulled = false;
    ring.add(glow, sheet);
    this.root.add(ring);
  }

  /* ---------- every frame ---------- */
  /** True on the frame the ship goes through. */
  update(dt: number, k: PlayerSkiff) {
    if (this.t < 0) return false;
    const was = this.t,
      { ring, at, fx, audio, den: d } = this,
      now = (s: number) => was < s && this.t >= s;
    this.t += dt;
    const gap = k.pos.distanceTo(at),
      seen = gap < SEEN;
    this.root.visible = !this.aside || seen;
    if (!this.aside) HOLES.forEach(([a, far, wide, on], i) => {
      this.uSun.value[i] = smooth(on, on + 0.5, this.t) * (1 + 0.25 * smooth(on + 0.5, on + 0.1, this.t));
      if (!now(on)) return;
      const x = d.x + Math.cos(a) * far,
        z = d.z + Math.sin(a) * far,
        y = d.top(x, z) - 2;
      if (far) audio.slam(x, z);
      for (let n = far ? 26 : 8; n > 0; n--) {
        const u = rand(TAU),
          r = Math.sqrt(Math.random()) * wide;
        fx.shard(x + Math.cos(u) * r, y - rand(0, 5), z + Math.sin(u) * r, rand(-5, 5), rand(-14, 2), rand(-5, 5), rand(1.6, 2.6), rand(0.5, 2.2), 0.6, 0.46, 0.34);
        fx.puff(x + Math.cos(u) * r, y - rand(0, 8), z + Math.sin(u) * r, rand(-7, 7), rand(-26, -5), rand(-7, 7), rand(1, 2.2), rand(2, 5), 0.95, 0.72, 0.44);
      }
    });
    if (now(RISE) && !this.aside) audio.burrow(d.x, d.z, 1);
    if (now(OPEN)) {
      if (!this.aside) {
        audio.surge(7);
        audio.gong(d.x, d.z, 0.7, 1);
      }
      fx.flash(at.x, at.y, at.z, 46, 0.5, 3, 2, 0.8);
      fx.shock(at.x, at.y, at.z, 120, 1.3, 2.4, 1.5, 0.6);
    }
    this.uOpen.value = smooth(OPEN, OPEN + 0.7, this.t);
    const lit = smooth(OPEN - 0.7, OPEN + 0.3, this.t) * (0.92 + 0.08 * Math.sin(this.t * 2.1));
    this.glint.color.setRGB(0.1 + 2.3 * lit, 0.07 + 1.45 * lit, 0.04 + 0.55 * lit);
    // it goes on turning until it looks at you, but not so fast that it is ever seen to follow
    ring.rotation.y += clamp(wrapAngle(this.toward(k.pos) - ring.rotation.y), -1, 1) * (1 - Math.exp(-1.6 * dt));
    this.place();
    // gold dust in the light, drawn to the ring
    if (this.t > OPEN && seen && Math.random() < dt * 34) {
      const a = rand(TAU),
        r = rand(1.3, 2.4) * R,
        c = Math.cos(ring.rotation.y),
        s = Math.sin(ring.rotation.y),
        u = Math.cos(a) * r,
        v = Math.sin(a) * r;
      fx.spark(at.x + u * c + rand(-5, 5), at.y + v, at.z - u * s + rand(-5, 5), -u * c * 0.5, -v * 0.5, u * s * 0.5, rand(1, 1.8), rand(0.1, 0.22), 2.6, 1.7, 0.7, 0, 0.4);
    }
    if (!this.open || k.dead) return false;
    if (gap > R + 14) this.clear = true;
    return this.clear && gap < R * 0.8;
  }
  /** Every stone, on its way up or in its place in the ring. */
  private place() {
    const { t } = this,
      turn = 0.35 * smooth(RISE, OPEN, t) + t * 0.05;
    for (const q of this.stones) {
      const k = clamp((t - q.wait) / FLY, 0, 1),
        e = 1 - (1 - k) ** 3 * Math.cos(k * 5),
        a = q.a + turn,
        r = R + 2 + 26 * (1 - k) ** 2;
      q.o.visible = k > 0;
      q.o.position.set(Math.cos(a) * r, Math.sin(a) * r, 0).lerp(_v.copy(q.from), 1 - e);
      q.o.rotation.set(q.spin.x * (1 - e), q.spin.y * (1 - e), a + q.spin.z * (1 - e));
    }
  }
}
const _v = new THREE.Vector3();
