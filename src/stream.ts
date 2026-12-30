/* SKYHENGE GUARDIANS / stream.ts
   A river of stars: sheets of light wound round one another along a curve, with the stars streaming between them. It carries a ship along,
   and from far off it is the line that shows where the next world is. */
import * as THREE from 'three';
import { TAU, clamp, seeded, smooth } from './config';
import { TIME } from './textures';

const N = 256; // places along it that are kept
/** A patch of folds that meets itself at every edge, for the sheets to draw from. */
let cloth: THREE.Texture | null = null;
export const folds = () => {
  if (cloth) return cloth;
  const S = 256,
    q = seeded(31),
    at = [4, 8, 16, 32].map(n => ({ n, v: Array.from({ length: n * n }, () => q()) })),
    out = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++)
      at.forEach(({ n, v }, k) => {
        const u = (x / S) * n,
          w = (y / S) * n,
          i = Math.floor(u),
          j = Math.floor(w),
          a = smooth(0, 1, u - i),
          b = smooth(0, 1, w - j),
          g = (p: number, r: number) => v[((r + n) % n) * n + ((p + n) % n)];
        out[(y * S + x) * 4 + k] = 255 * ((g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b);
      });
  const t = new THREE.DataTexture(out, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return (cloth = t);
};
const _a = new THREE.Vector3();

export class Stream {
  readonly root = new THREE.Group();
  /** Evenly spaced places along it, and which way it runs at each. */
  readonly at: THREE.Vector3[];
  readonly way: THREE.Vector3[];
  private readonly side: THREE.Vector3[];
  private readonly over: THREE.Vector3[];
  readonly long: number;
  constructor(
    pts: THREE.Vector3[],
    /** Half its width in metres. */
    readonly wide: number,
    stars: number,
    seed: number,
  ) {
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    curve.arcLengthDivisions = 600;
    this.at = curve.getSpacedPoints(N);
    this.long = curve.getLength();
    this.way = this.at.map((p, i) => this.at[Math.min(N, i + 1)].clone().sub(this.at[Math.max(0, i - 1)]).normalize());
    const f = curve.computeFrenetFrames(N, false);
    this.side = f.normals;
    this.over = f.binormals;
    this.sheets(seed);
    this.stars(stars, seed);
  }
  /** A place in it: how far along from 0 to 1, and how far off its middle. */
  spot(u: number, a: number, b: number, out: THREE.Vector3) {
    const f = clamp(u, 0, 0.9999) * N,
      i = Math.floor(f);
    return out
      .lerpVectors(this.at[i], this.at[i + 1], f - i)
      .addScaledVector(this.side[i], a)
      .addScaledVector(this.over[i], b);
  }
  /** The nearest place on it: how far along, and how far off. */
  find(p: THREE.Vector3) {
    let i = 0,
      best = Infinity;
    this.at.forEach((q, k) => {
      const d = q.distanceToSquared(p);
      if (d < best) {
        best = d;
        i = k;
      }
    });
    _a.subVectors(p, this.at[i]);
    const along = _a.dot(this.way[i]);
    return { i, u: clamp((i + (along / this.long) * N) / N, 0, 1), off: Math.sqrt(Math.max(0, best - along * along)) };
  }
  private sheets(seed: number) {
    const r = seeded(seed),
      W = this.wide,
      mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: TIME, uCloth: { value: folds() }, uLong: { value: this.long / W } },
        vertexShader: `attribute float seed; varying vec2 vU; varying float vS; varying vec3 vP, vN;
          void main(){ vU = uv; vS = seed; vN = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * p; }`,
        fragmentShader: /* glsl */ `
          varying vec2 vU; varying float vS; varying vec3 vP, vN; uniform sampler2D uCloth; uniform float uTime, uLong;
          void main(){
            float x = vU.y * 2. - 1., u = vU.x * uLong, e = 1. - x * x, t = mod(uTime, 400.);
            vec4 a = texture2D(uCloth, vec2(u * .035 - t * .04, x * .16 + vS)); float bend = (a.x - .5) * .5;
            vec4 b = texture2D(uCloth, vec2(u * .05 - t * .06, (x + bend) * .42 + vS * 2.)), c = texture2D(uCloth, vec2(u * .06 - t * .08, (x + bend) * 1.5 + b.y * .4 + vS * 3.));
            float s = pow(smoothstep(.32, .8, a.y * .5 + b.x * .3 + b.y * .2), 1.5), fine = pow(smoothstep(.45, .85, c.y * .5 + c.z * .3 + b.z * .2), 2.);
            float ends = smoothstep(0., .06, vU.x) * smoothstep(1., .94, vU.x), near = smoothstep(5., 45., length(vP));
            float edge = pow(abs(dot(normalize(vN), normalize(-vP))), 1.3); // a sheet seen along its edge is thin, not a hard line
            vec3 col = mix(vec3(.08, .30, .85), vec3(.32, .9, 1.3), smoothstep(.1, .8, s + e * .2)) * s * .55 + vec3(1.5, 1.1, .65) * fine * (.2 + .9 * s) * e;
            gl_FragColor = vec4(col * pow(e, 1.4) * ends * near * mix(.05, 1., edge) * .62, 1.);
          }`,
      }),
      p = new THREE.Vector3(),
      pos: number[] = [],
      uv: number[] = [],
      own: number[] = [],
      idx: number[] = [],
      M = 6;
    for (let k = 0; k < 5; k++) {
      const ph = r() * TAU,
        turn = (r() - 0.5) * 7,
        rad = W * (0.1 + 0.5 * r()),
        half = W * (0.5 + 0.6 * r()),
        from = pos.length / 3,
        s = r();
      for (let i = 0; i <= N; i++)
        for (let j = 0; j <= M; j++) {
          const u = i / N,
            a = ph + turn * u + Math.sin(u * 9 + k) * 0.6,
            x = (j / M) * 2 - 1,
            d = a + 1.2 + Math.sin(u * 6 + k * 2) * 0.9;
          this.spot(u, Math.cos(a) * rad + Math.cos(d) * x * half, (Math.sin(a) * rad + Math.sin(d) * x * half) * 0.5, p);
          pos.push(p.x, p.y, p.z);
          uv.push(u, j / M);
          own.push(s);
          const q = from + i * (M + 1) + j;
          if (i < N && j < M) idx.push(q, q + M + 1, q + 1, q + 1, q + M + 1, q + M + 2);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('seed', new THREE.Float32BufferAttribute(own, 1));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false;
    m.renderOrder = 2;
    this.root.add(m);
  }
  /** They are moved by the graphics chip, which reads the curve from a small picture of it. */
  private stars(n: number, seed: number) {
    const r = seeded(seed + 7),
      W = this.wide,
      bell = () => (r() + r() + r() + r() - 2) * W * 0.8,
      map = new Float32Array((N + 1) * 3 * 4);
    [this.at, this.side, this.over].forEach((row, k) => row.forEach((v, i) => v.toArray(map, (k * (N + 1) + i) * 4)));
    const path = new THREE.DataTexture(map, N + 1, 3, THREE.RGBAFormat, THREE.FloatType);
    path.needsUpdate = true;
    const own = new Float32Array(n * 4),
      look = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const a = bell(),
        b = bell() * 0.5,
        k = Math.min(1, Math.hypot(a, b * 2) / W),
        l = 0.3 + 2.6 * r() ** 7;
      own.set([r(), a, b, 0.6 + r() * 0.8], i * 4);
      const c = k < 0.5 ? [1.5 - k * 2, 1.15, 0.7 + k] : [0.5 - (k - 0.5) * 0.6, 1.05 - (k - 0.5) * 1.2, 1.25];
      look.set([c[0] * l, c[1] * l, c[2] * l, 0.35 * (0.4 + 2.2 * r() ** 6)], i * 4);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('own', new THREE.BufferAttribute(own, 4));
    g.setAttribute('look', new THREE.BufferAttribute(look, 4));
    const m = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: TIME, uPath: { value: path }, uPace: { value: 60 / this.long }, uHalf: { value: 400 } },
        vertexShader: /* glsl */ `
          attribute vec4 own, look; varying vec3 vC; uniform sampler2D uPath; uniform float uTime, uPace, uHalf;
          vec3 row(int k, int i, float f){ return mix(texelFetch(uPath, ivec2(i, k), 0).xyz, texelFetch(uPath, ivec2(i + 1, k), 0).xyz, f); }
          void main(){
            float u = fract(own.x + uTime * uPace * own.w), x = u * ${N}. - .001; int i = int(max(x, 0.)); float f = fract(max(x, 0.));
            vec4 p = viewMatrix * vec4(row(0, i, f) + row(1, i, f) * own.y + row(2, i, f) * own.z, 1.);
            float s = look.w * uHalf * projectionMatrix[1][1] / max(-p.z, .1), k = max(s, 1.3);
            vC = look.rgb * min(1., pow(s / k, 1.3) + .04) * smoothstep(1.5, 9., -p.z) * smoothstep(0., .03, u) * smoothstep(1., .97, u);
            gl_PointSize = min(k, 14.); gl_Position = projectionMatrix * p;
          }`,
        fragmentShader: 'varying vec3 vC; void main(){ vec2 q = gl_PointCoord * 2. - 1.; float r = dot(q, q); if (r > 1.) discard; gl_FragColor = vec4(vC * (exp(-r * 8.) * 1.6 + .1 * (1. - r)), 1.); }',
      }),
    );
    m.onBeforeRender = gl => {
      m.material.uniforms.uHalf.value = gl.domElement.height / 2;
    };
    m.frustumCulled = false;
    m.renderOrder = 3;
    this.root.add(m);
  }
}
