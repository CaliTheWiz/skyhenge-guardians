/* SKYHENGE GUARDIANS / mirror.ts
   The broken mirror over the furthest island at home, with a fox in it that is nowhere else. Every piece of glass hangs a little
   askew, so each shows its own bit of the sky and its own bit of the fox. Fly through and it goes to pieces, and the fox is out. */
import * as THREE from 'three';
import { TAU, clamp, seeded, smooth } from './config';
import { ECL, GL_NOISE, GL_SKY, TIME } from './textures';

/** What only the mirror sees is on this layer. */
const INSIDE = 5,
  /** How much of what is in there it shows, in metres from the middle to the edge of the picture. */
  VIEW = 8,
  /** Seconds until the last of the glass is gone. */
  FALL = 2.8;

/** The glass, broken from one point out: long splinters and short ones, some with a corner gone and some that have come away. */
const pieces = (R: number) => {
  const q = seeded(77),
    at: number[] = [],
    mid: number[] = [],
    seed: number[] = [],
    edge: number[] = [],
    n = 13,
    hit = new THREE.Vector2(0.36 * R, 0.4 * R),
    spokes = Array.from({ length: n }, (_, i) => ((i + 0.85 * (q() - 0.5)) / n) * TAU),
    rim = spokes.map((_, i) => R * (0.82 + 0.2 * q() + (i % 5 === 2 ? 0.16 : 0))),
    rings = [0, 0.13, 0.5, 1],
    dots = rings.map((k, j) =>
      spokes.map((a, i) => {
        const far = k * rim[i] * (j && j < 3 ? 0.6 + 0.85 * q() : 1);
        // each splinter runs a little off the straight
        const b = a + (j === 2 ? 0.2 * (q() - 0.5) : 0);
        return new THREE.Vector2(Math.cos(b) * far, Math.sin(b) * far).addScaledVector(hit, 1 - k);
      }),
    ),
    piece = (pts: THREE.Vector2[], loose: number) => {
      const c = pts.reduce((a, p) => a.addScaledVector(p, 1 / pts.length), new THREE.Vector2()),
        s = [q(), q(), q(), loose],
        // how far the middle is from the nearest side, which is where the bevel is measured from
        deep = Math.min(...pts.map((p, i) => {
          const e = pts[(i + 1) % pts.length];
          return Math.abs((e.x - p.x) * (c.y - p.y) - (e.y - p.y) * (c.x - p.x)) / Math.max(0.01, p.distanceTo(e));
        })), // prettier-ignore
        slim = clamp(1 - 0.035 / Math.max(deep, 0.1), 0.6, 0.99), // a gap to its neighbours
        out = pts.map(p => p.clone().sub(c).multiplyScalar(slim).add(c)),
        put = (p: THREE.Vector2, z: number, k: number) => {
          at.push(p.x, p.y, z);
          mid.push(c.x, c.y);
          seed.push(...s);
          edge.push(k);
        };
      out.forEach((p, i) => {
        const e = out[(i + 1) % out.length],
          h = 0.07;
        for (const z of [h, -h]) (put(c, z, deep), put(z > 0 ? p : e, z, 0), put(z > 0 ? e : p, z, 0));
        for (const [v, z] of [[p, -h], [e, -h], [e, h], [p, -h], [e, h], [p, h]] as const) put(v, z, -1); // prettier-ignore
      });
    };
  for (let j = 1; j < rings.length; j++)
    for (let i = 0; i < n; i++) {
      const k = (i + 1) % n,
        last = j === rings.length - 1,
        quad = j === 1 ? [dots[0][0], dots[1][i], dots[1][k]] : [dots[j - 1][i], dots[j][i], dots[j][k], dots[j - 1][k]];
      if (last && (i % 7 === 3 || i % 11 === 6)) continue; // gone
      const loose = last ? (q() < 0.4 ? 0.5 + 0.5 * q() : 0.12 * q()) : 0.06 * q();
      if (quad.length === 4 && q() < 0.55) {
        const [a, b, c, d] = quad;
        for (const t of q() < 0.5 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]) piece(t, last ? loose * q() : loose); // prettier-ignore
      } else piece(quad, loose);
    }
  // slivers that hang round it
  for (let i = 0; i < 16; i++) {
    const a = q() * TAU,
      r = R * (1.1 + 0.32 * q()),
      s = R * (0.03 + 0.06 * q()),
      c = new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
    piece([0, 2.2, 3.9].map(b => new THREE.Vector2(Math.cos(a + b), Math.sin(a + b)).multiplyScalar(s * (b ? 0.7 : 1.7)).add(c)), 0.7 + 0.3 * q());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('aMid', new THREE.Float32BufferAttribute(mid, 2));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 4));
  g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), R * 5);
  return g;
};

export class Mirror {
  readonly group = new THREE.Group();
  /** How far under the middle of it what stands in there has its feet. */
  static readonly floor = -5.6;
  private readonly glass: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly page = new THREE.WebGLRenderTarget(768, 768, { type: THREE.HalfFloatType, samples: 4 });
  private readonly lens = new THREE.OrthographicCamera(-VIEW, VIEW, VIEW, -VIEW, 1, 60);
  /** Seconds since it was broken, or below 0 while it is whole. */
  private gone = -1;
  private mending = false;
  private side = 0;
  private turn = 0;
  private lit = false;

  constructor(readonly R: number) {
    this.lens.layers.set(INSIDE);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: TIME, uEcl: ECL, uGone: { value: -1 }, uWay: { value: new THREE.Vector3(0, 0, -1) }, uPage: { value: this.page.texture }, uNear: { value: 0 }, uHaze: { value: 0.002 } },
      vertexShader: /* glsl */ `
        attribute vec2 aMid;
        attribute vec4 aSeed; // three of chance, and how loose it hangs
        attribute float aEdge;
        uniform float uTime, uGone;
        uniform vec3 uWay;
        varying vec3 vW;
        varying vec2 vP;
        varying float vE;
        flat varying vec3 vN;
        flat varying vec4 vS;
        vec3 turned(vec3 v, vec3 k, float a){ float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1. - c); }
        void main(){
          vec3 mid = vec3(aMid, 0.), axis = normalize(aSeed.xyz - .5 + 1e-3);
          float t = max(uGone, 0.), loose = aSeed.w;
          float a = (.035 + .5 * loose) * sin(uTime * (.5 + .5 * aSeed.y) + aSeed.x * 40.) + t * (3. + 9. * aSeed.y);
          vec3 p = turned(position - mid, axis, a);
          p *= 1. - smoothstep(${(FALL * 0.45).toFixed(2)}, ${FALL.toFixed(2)}, t);
          vec2 out_ = aMid / max(length(aMid), .5);
          p += mid + vec3(out_ * loose * 1.5, (aSeed.z - .5) * (.12 + 3. * loose));
          p.xy += .25 * loose * vec2(sin(uTime * .7 + aSeed.y * 30.), cos(uTime * .6 + aSeed.z * 30.));
          // broken: thrown out from the middle and on the way you were going, slowing, and falling
          vec3 v = vec3(out_ * (5. + 15. * aSeed.x), 0.) + uWay * (6. + 30. * aSeed.y) + (aSeed.xyz - .5) * 8.;
          p += v * (1. - exp(-1.6 * t)) / 1.6;
          p.y -= 5. * t * t;
          vec4 w = modelMatrix * vec4(p, 1.);
          vW = w.xyz;
          vP = position.xy;
          vE = aEdge;
          vS = aSeed;
          // and none lies quite flat with the next, which is what breaks up the picture
          vN = mat3(modelMatrix) * turned(normalize(vec3((aSeed.xy - .5) * (.3 + loose), 1.)), axis, a);
          gl_Position = projectionMatrix * viewMatrix * w;
        }
      `,
      fragmentShader: /* glsl */ `
        ${GL_SKY}
        ${GL_NOISE}
        uniform float uTime, uEcl, uGone, uNear, uHaze;
        uniform sampler2D uPage;
        uniform mat4 modelMatrix;
        varying vec3 vW;
        varying vec2 vP;
        varying float vE;
        flat varying vec3 vN;
        flat varying vec4 vS;
        void main(){
          vec3 ray = vW - cameraPosition;
          float far = length(ray);
          vec3 V = ray / far, N = normalize(vN);
          float back = dot(N, V) > 0. ? -1. : 1.;
          N *= back;
          vec3 R = reflect(V, N);
          // the sky behind you, with its clouds, and the sea of them below
          vec3 up = normalize(vec3(R.x, abs(R.y) + .02, R.z));
          float w = fbm(up.xz / (up.y + .2) * vec2(1.3, 2.4) + uTime * .01);
          vec3 c = skyBase(up, uEcl) * (.42 + .75 * smoothstep(.35, .75, w)) * (.75 + .5 * vS.y);
          if (R.y < 0.) c = mix(c, vec3(.52, .40, .60) * (.7 + .5 * w), smoothstep(0., .2, -R.y));
          c += vec3(1.5, 1.1, .8) * pow(max(dot(R, SUN_DIR), 0.), 90.);
          // the room behind the glass: the same way on, bent by how askew the piece hangs
          vec3 v = V * mat3(modelMatrix), lean = N * mat3(modelMatrix);
          vec2 look = v.xy / max(abs(v.z), .5) * 3., askew = (lean.xy / max(abs(lean.z), .3)) * 2.4;
          vec2 q = (vP + look + askew) * .72;
          q.x *= back;
          vec2 uv = q / ${(VIEW * 2).toFixed(1)} + .5;
          float in_ = uNear * (1. - smoothstep(.0, .5, uGone));
          c = mix(c, mix(vec3(.30, .20, .42), vec3(.86, .50, .46), smoothstep(-9., 8., q.y)) * (.75 + .4 * w), in_ * .62);
          vec2 split = vec2(.0025 + .012 * smoothstep(.5, 0., vE), 0.);
          vec4 a = texture2D(uPage, uv), r = texture2D(uPage, uv + split), b = texture2D(uPage, uv - split);
          vec3 it = vec3(r.r, a.g, b.b), hole = vec3(r.a, a.a, b.a);
          c = mix(c, c * (1. - hole) + it, in_);
          // cut edges: light comes apart in them
          float t = uTime * .5 + vS.x * 6.28 + dot(vP, vec2(.35, .22));
          vec3 hue = .5 + .5 * cos(t + vec3(0., 2.1, 4.2));
          // the cut face leans over, so it has another part of the sky in it; and here and there it takes the light
          float bevel = smoothstep(.20, .12, vE), spark_ = pow(vn(vP * 1.1 + vec2(uTime * .25, vS.x * 9.)), 3.);
          vec3 cut = skyBase(normalize(vec3(-R.x, abs(R.y) + .4, -R.z)), uEcl);
          c = mix(c, cut * (.55 + .5 * vS.z) + hue * hue * .16, bevel * .75) + hue * spark_ * bevel;
          if (vE < -.5) c = cut * .3 + hue * spark_ * 1.2;
          // hairlines, where a piece is on its way to being two
          float hair = abs(vn(vP * .55 + vS.xy * 30.) - .5);
          c *= 1. - .35 * smoothstep(.012, .0, hair) * step(.45, vS.z);
          // a gleam that runs over it now and then
          float gleam = dot(vP, vec2(.75, .66)) + vS.y * 2.5 - (fract(uTime * .13) * 90. - 30.);
          c += vec3(1., .93, 1.05) * .8 * exp(-gleam * gleam * .45);
          c += vec3(.5, .42, .62) * exp(-max(uGone, 0.) * 9.) * step(0., uGone);
          float haze = 1. - exp(-uHaze * uHaze * far * far);
          gl_FragColor = vec4(mix(clamp(c, 0., 5.), skyBase(V, uEcl), haze), 1.);
        }
      `,
    });
    this.glass = new THREE.Mesh(pieces(R), mat);
    this.glass.onBeforeRender = (r, scene, camera) => this.paint(r, scene, camera);
    this.group.add(this.glass);
    this.group.visible = false;
  }
  place(x: number, y: number, z: number, yaw: number) {
    this.group.position.set(x, y, z);
    this.group.rotation.y = yaw;
    this.group.updateMatrixWorld(true);
    this.lens.position.set(0, 0, 30).applyMatrix4(this.group.matrixWorld);
    this.lens.rotation.y = yaw;
    this.lens.updateMatrixWorld(true);
  }
  /** Takes something in, or lets it out: out, it is seen like anything else. */
  hold(o: THREE.Object3D, in_: boolean) {
    o.traverse(m => m.layers.set(in_ ? INSIDE : 0));
  }
  /** Paints what is in it, just before it is drawn itself. That happens only when it is in the picture, and near enough to make anything out. */
  private paint(r: THREE.WebGLRenderer, world: THREE.Scene, camera: THREE.Camera) {
    if (world.fog instanceof THREE.FogExp2) this.glass.material.uniforms.uHaze.value = world.fog.density;
    if (camera === this.lens || this.glass.material.uniforms.uNear.value <= 0 || this.gone > 0.5) return;
    if (this.turn++ % 2 && this.lit) return;
    // the same lamps as outside, or everything in there would be built a second time for others
    if (!this.lit) world.traverse(o => o instanceof THREE.Light && o.layers.enable(INSIDE));
    this.lit = true;
    const was = r.getRenderTarget(),
      { background: sky, matrixWorldAutoUpdate: own } = world,
      shade = r.shadowMap.autoUpdate,
      clear = r.getClearColor(_c).clone(),
      alpha = r.getClearAlpha();
    world.background = null;
    world.matrixWorldAutoUpdate = r.shadowMap.autoUpdate = false;
    r.setRenderTarget(this.page);
    r.setClearColor(0, 0);
    r.clear();
    r.render(world, this.lens);
    r.setRenderTarget(was);
    r.setClearColor(clear, alpha);
    r.shadowMap.autoUpdate = shade;
    world.matrixWorldAutoUpdate = own;
    world.background = sky;
  }
  get whole() {
    return this.gone < 0;
  }
  /** Goes to pieces, on the way `v` was going. */
  smash(v: THREE.Vector3) {
    this.gone = 0;
    this.mending = false;
    (this.glass.material.uniforms.uWay.value as THREE.Vector3).copy(v).normalize().transformDirection(_m.copy(this.group.matrixWorld).invert());
  }
  /** Whole again, or as it was before: the glass comes back the way it went. */
  mend(at_once: boolean) {
    this.mending = true;
    if (at_once) this.gone = -1;
    else if (this.gone > FALL) this.gone = FALL;
  }
  /** `there`: it is up there at all. */
  update(dt: number, ship: THREE.Vector3, there: boolean) {
    if (this.gone >= 0) {
      this.gone += this.mending ? -dt * 1.6 : dt;
      if (this.mending && this.gone < 0) this.gone = -1;
    }
    const u = this.glass.material.uniforms;
    this.group.visible = there && this.gone < FALL;
    u.uGone.value = this.gone;
    u.uNear.value = smooth(260, 130, this.group.position.distanceTo(ship));
  }
  /** True as something at `p` goes through it, from either side. */
  through(p: THREE.Vector3) {
    const { x, y, z } = this.group.position,
      a = this.group.rotation.y,
      dx = p.x - x,
      dz = p.z - z,
      side = dx * Math.sin(a) + dz * Math.cos(a),
      off = Math.hypot(dx * Math.cos(a) - dz * Math.sin(a), p.y - y),
      near = Math.abs(side) < 9 && off < this.R * 1.1,
      was = this.side;
    this.side = near ? side || 0.01 : 0;
    // anyone who comes along the glass and not at it has touched it all the same
    return near && ((!!was && Math.sign(was) !== Math.sign(side)) || (Math.abs(side) < 2 && off < this.R * 0.8));
  }
}
const _c = new THREE.Color(),
  _m = new THREE.Matrix4();
