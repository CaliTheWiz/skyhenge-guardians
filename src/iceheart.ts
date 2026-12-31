/* SKYHENGE GUARDIANS / iceheart.ts
   The head of a comet, close to: a ball of carved stone with runes and gold cut into it, shut in seven slabs of old ice, with the haze that boils off all of it. The slabs come off one
   by one, and in the end the stone opens along its seams. And the lumps of ice that it sheds, and the lights that drift out of it. */
import * as THREE from 'three';
import { STARS } from './carvings';
import { TAU, seeded, smooth } from './config';
import { ROW, glRunes, runePage } from './runes';
import { folds } from './stream';
import { SUN, TIME } from './textures';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** How many slabs of ice there are and how many pieces of stone, and how far out each comes. */
export const SLABS = 7,
  SEAMS = 8,
  ICE = 31,
  STONE = 20;
/** At the most: lumps of ice and lights at once. */
export const LUMPS = 30,
  LIGHTS = 24;

/** Evenly spread over a ball, but not too evenly. */
const spread = (n: number, loose: number, seed: number) => {
  const r = seeded(seed);
  return Array.from({ length: n }, (_, i) => {
    const y = 1 - ((i + 0.5) / n) * 2,
      k = Math.sqrt(1 - y * y),
      a = i * 2.39996;
    return V(Math.cos(a) * k + (r() - 0.5) * loose, y + (r() - 0.5) * loose, Math.sin(a) * k + (r() - 0.5) * loose).normalize();
  });
};
/** Cuts a thick shell into one piece for each of `seeds`: whatever lies nearest to it. They fit together with a hair between them, and each is closed all round. `out` is how far out the shell
    goes in a direction. `aOwn` is which piece it is and how near to a seam, `aOut` the middle of the piece. */
function cut(seeds: readonly THREE.Vector3[], inner: number, out: (n: THREE.Vector3) => number, turn: number, rows: number, spikes = 0) {
  const pos: number[] = [],
    own: number[] = [],
    way: number[] = [],
    idx: number[] = [],
    r = seeded(97),
    e = V(),
    f = V(),
    d = V(),
    p = V();
  seeds.forEach((s, id) => {
    e.crossVectors(s, Math.abs(s.y) < 0.8 ? V(0, 1, 0) : V(1, 0, 0)).normalize();
    f.crossVectors(s, e);
    const from = pos.length / 3,
      put = (seam: number) => {
        pos.push(p.x, p.y, p.z);
        own.push(id, seam);
        way.push(s.x, s.y, s.z);
      },
      lines = rows + 3;
    for (let j = 0; j <= turn; j++) {
      const a = (j / turn) * TAU,
        go = e.clone().multiplyScalar(Math.cos(a)).addScaledVector(f, Math.sin(a));
      // as far that way as it is still nearer to this one than to any other
      let far = 1.4;
      for (const q of seeds) {
        const k = go.dot(q);
        if (q !== s && k > 1e-4) far = Math.min(far, Math.atan((1 - s.dot(q)) / k));
      }
      far -= 0.018;
      for (let i = 0; i < lines; i++) {
        // over its face, round the edge, and back under it
        const k = Math.min(1, i / rows),
          low = i > rows,
          b = far * (i === rows + 2 ? 0 : k) * (i === rows ? 1 : i > rows ? 1 : 0.985);
        d.copy(s).multiplyScalar(Math.cos(b)).addScaledVector(go, Math.sin(b));
        const R = out(d);
        p.copy(d).multiplyScalar(low ? inner : i === rows ? R - (R - inner) * 0.12 : R);
        put(low ? 1 : k);
        const o = from + j * lines + i;
        if (j < turn && i < lines - 1) idx.push(o, o + 1, o + lines, o + 1, o + lines + 1, o + lines);
      }
    }
    // crystals that have grown out of it
    for (let n = 0; n < spikes; n++) {
      const a = r() * TAU,
        b = 0.12 + 0.3 * r(),
        lean = V(r() - 0.5, r() - 0.5, r() - 0.5),
        up = s.clone().multiplyScalar(Math.cos(b)).addScaledVector(e, Math.sin(b) * Math.cos(a)).addScaledVector(f, Math.sin(b) * Math.sin(a)),
        foot = up.clone().multiplyScalar(out(up) - 4),
        axis = up.clone().addScaledVector(lean, 0.9).normalize(),
        x = V().crossVectors(axis, Math.abs(axis.y) < 0.8 ? V(0, 1, 0) : V(1, 0, 0)).normalize(),
        y = V().crossVectors(axis, x),
        long = 8 + 13 * r() ** 1.6,
        w = 1.6 + 2.2 * r(),
        base = pos.length / 3;
      for (const [h, k] of [[0, 1], [0.7, 0.86], [1, 0]] as const)
        for (let j = 0; j <= 6; j++) {
          p.copy(foot).addScaledVector(axis, h * long).addScaledVector(x, Math.cos((j / 6) * TAU) * w * k).addScaledVector(y, Math.sin((j / 6) * TAU) * w * k);
          put(0.3);
        }
      for (let i = 0; i < 2; i++) for (let j = 0; j < 6; j++) idx.push(base + i * 7 + j, base + i * 7 + j + 1, base + (i + 1) * 7 + j, base + (i + 1) * 7 + j, base + i * 7 + j + 1, base + (i + 1) * 7 + j + 1);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aOwn', new THREE.Float32BufferAttribute(own, 2));
  g.setAttribute('aOut', new THREE.Float32BufferAttribute(way, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** Flat breaks here and there, as ice and flint have them. */
const chipped = (n: number, low: number, seed: number, more = 0.12) => {
  const r = seeded(seed),
    bites = Array.from({ length: n }, () => ({ n: V(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), h: low + r() * more }));
  return (d: THREE.Vector3) => {
    let R = 1 + 0.05 * Math.sin(d.x * 5 + 1) * Math.sin(d.y * 6) + 0.03 * Math.sin(d.z * 13 + d.x * 9);
    for (const b of bites) {
      const k = d.dot(b.n);
      if (k * R > b.h) R = b.h / k + (R - b.h / k) * 0.14;
    }
    return R;
  };
};
/** What ice looks like here: dark and clear where it is deep, pale at its edges and along old breaks, and lit by the sun and by whatever is behind it. `p` is in its own measure, `v` the way the eye looks. */
const GL_ICE = /* glsl */ `
  uniform sampler2D uFolds; uniform vec3 uSun; uniform float uTime;
  vec4 tri(vec3 p, vec3 n){ vec3 w = pow(abs(n), vec3(4.)); w /= w.x + w.y + w.z; return texture2D(uFolds, p.yz) * w.x + texture2D(uFolds, p.zx) * w.y + texture2D(uFolds, p.xy) * w.z; }
  // light that has got into it, and lies on old breaks at two depths
  float breaks(vec3 p, vec3 n){ vec4 a = tri(p, n), b = tri(p * 2.3 + .37, n); return smoothstep(.035, .0, abs(a.g - .5)) * .8 + smoothstep(.03, .0, abs(b.b - .52)) * .5; }
  vec3 frozen(vec3 p, vec3 n, vec3 v, vec3 sunIn, float size, vec3 inner){
    float face = abs(dot(n, v)), rim = pow(1. - face, 2.6), L = max(dot(n, sunIn), 0.), back = pow(max(dot(v, sunIn), 0.), 3.); vec3 q = p / size, r = refract(v, n, .76);
    float near1 = breaks(q * .33 + r * .05, n), deep1 = breaks(q * .41 + r * .16 + .2, n); vec4 t = tri(q * .9, n);
    vec3 c = mix(vec3(.004, .026, .070), vec3(.035, .17, .30), smoothstep(.35, .75, t.g * .6 + t.b * .4)) * (.5 + 2.1 * L);
    c += vec3(.34, .72, .95) * rim * (.55 + .9 * L) + vec3(.55, .85, 1.) * (near1 * .32 + deep1 * .16) * (.35 + L) + vec3(.45, .75, .95) * back * (.06 + .5 * rim);
    c += inner; c += vec3(2.6, 2.3, 1.9) * pow(max(dot(reflect(v, n), sunIn), 0.), 70.) + vec3(1.2, 1.7, 2.1) * step(.93, tri(q * 3.7, n).a) * pow(max(dot(reflect(v, n), sunIn), 0.), 9.) * .8;
    return c; }`;

/** The three rows of runes round the stone, by how far round it and how far up a point is, both in radians. `soft` is how much they are blurred. */
const GL_ROWS = /* glsl */ `
  ${glRunes({ upper: STARS.comet[0], middle: STARS.comet[1], lower: STARS.comet[2] })}
  float row(float lon, float h, float at, float n, int which, float px){
    float u = lon / 6.28318 * n, i = floor(u), tall = .30; vec2 q = vec2((fract(u) - .5) * 2. * 1.12, (h - at) / tall * 1.7), dx = vec2(px * 1.6, 0.), dy = vec2(0., px / tall * 1.7);
    int c = int(mod(i, n)); return rune(which == 0 ? upper(c) : which == 1 ? middle(c) : lower(c), q, dx, dy); }
  float rows(float lon, float h, float soft){ float px = min(fwidth(h), .05) * soft; return row(lon, h, .52, ${STARS.comet[0].length}., 0, px) + row(lon, h, 0., ${STARS.comet[1].length}., 1, px) + row(lon, h, -.52, ${STARS.comet[2].length}., 2, px); }`;

export class IceHeart {
  readonly root = new THREE.Group();
  /** Which way each slab and each piece of stone lies from the middle, while nothing is turned. */
  readonly slabs = spread(SLABS, 0.34, 12);
  private readonly parts = spread(SEAMS, 0.2, 5);
  /** For each slab: 0 while it is there and 1 once it is gone, how far it is broken, and how hard it was hit just now. */
  readonly state = this.slabs.map(() => V());
  readonly u = {
    uTime: TIME,
    uSun: { value: SUN },
    /** The sun, as the head sees it, which turns. */
    uSunIn: { value: V() },
    uFolds: { value: folds() },
    uRunes: { value: runePage() },
    uS: { value: this.state },
    /** How far the stone burns, how far it has come open, and how hard it was hit just now. */
    uBare: { value: 0 },
    uOpen: { value: 0 },
    uHit: { value: 0 },
    /** How bright the haze is, and how much of it is before the eye: less for whoever is close by. */
    uOn: { value: 1 },
    uNear: { value: 0 },
    uGold: { value: 0 },
  };
  private readonly ice: THREE.Mesh;
  private readonly stone: THREE.Mesh;
  private readonly body = new THREE.Group();

  constructor() {
    const rough = chipped(46, 0.84, 31, 0.1),
      dent = chipped(9, 0.965, 7);
    this.ice = new THREE.Mesh(cut(this.slabs, STONE + 1.4, n => rough(n) * ICE, 72, 14, 6), this.iceMaterial());
    this.stone = new THREE.Mesh(cut(this.parts, 0.6, n => dent(n) * STONE, 60, 14), this.stoneMaterial());
    this.body.add(this.ice, this.stone);
    this.root.add(this.body, this.glare(), this.haze());
    this.root.traverse(o => (o.frustumCulled = false));
  }
  private iceMaterial() {
    return new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: /* glsl */ `
        attribute vec2 aOwn; attribute vec3 aOut; varying vec3 vP, vL; varying vec3 vS; varying float vSeam; uniform vec3 uS[${SLABS}]; uniform float uTime;
        void main(){ vec3 s = uS[int(aOwn.x + .5)]; vS = s; vSeam = aOwn.y;
          // hurt, it stands off the stone and shivers
          vec3 p = position + aOut * (s.y * 2.6 + s.z * .9) + sin(uTime * vec3(61., 53., 71.)) * s.z * .35; p *= step(s.x, .5); vP = p; vL = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
      fragmentShader: /* glsl */ `
        varying vec3 vP, vL, vS; varying float vSeam; uniform vec3 uSunIn; uniform float uBare; ${GL_ICE} ${GL_ROWS}
        void main(){
          vec3 n = normalize(cross(dFdx(vP), dFdy(vP))), v = normalize(vP - vL); if (dot(n, v) > 0.) n = -n;
          // how close to the middle the eye's way goes: there the stone shines through
          float b = length(cross(vP, v)), into = smoothstep(${(STONE + 7).toFixed(1)}, 7., b) * step(dot(vP, v), 0.), beat = .75 + .25 * sin(uTime * 2.3); vec4 t = tri(vP * .024, n), h = tri(vP * .061 + .3, n); vec3 r = refract(v, n, .80); n = normalize(n + (h.rgb - .5) * .7 + (t.gbr - .5) * .5);
          // the runes of the stone under it, bent and dimmed by all that ice
          float q = dot(vP, r), hit = q * q - dot(vP, vP) + ${(STONE * STONE).toFixed(1)}; vec3 on = vP + r * (-q - sqrt(max(hit, 0.))); float lat = asin(clamp(on.y / ${STONE.toFixed(1)}, -1., 1.)), lon = atan(on.x, on.z) + 3.14159, deep = length(on - vP), under = 0.;
          if (hit > 0. && q < 0.) under = rows(lon, lat, 2.2) * exp(-max(deep - 7., 0.) * .055) * smoothstep(0., 90., hit);
          float line = min(abs(t.g - .5), abs(h.b - .5) * .8), crack = smoothstep(0.010 + .034 * vS.y, .0, line) * smoothstep(.02, .25, vS.y);
          vec3 gold = vec3(2.5, 1.35, .42), inner = gold * (under * (.62 + .5 * vS.y) * beat + into * into * (.03 + .10 * vS.y) * beat * smoothstep(.35, .8, t.b) + crack * (.45 + .55 * vS.y) + smoothstep(.93, 1., vSeam) * (.08 + .22 * vS.y)) + vec3(.35, .75, 1.1) * vS.z * (.05 + .45 * smoothstep(.4, .8, t.b)) + vec3(.8, 1.3, 1.6) * vS.z * crack * .5;
          gl_FragColor = vec4(frozen(vP, n, v, uSunIn, 26., inner), 1.); }`,
    });
  }
  private stoneMaterial() {
    return new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: /* glsl */ `
        attribute vec2 aOwn; attribute vec3 aOut; varying vec3 vP, vL, vN, vAt; varying float vSeam; uniform float uOpen, uHit, uTime;
        vec3 spin(vec3 p, vec3 k, float a){ float c = cos(a), s = sin(a); return p * c + cross(k, p) * s + k * dot(k, p) * (1. - c); }
        void main(){ vP = position; vN = normal; vSeam = aOwn.y; float o = uOpen, late = fract(aOwn.x * .618), k = max(o - .12 * late, 0.);
          // open, its pieces go off slowly and never stop turning
          vec3 p = position + aOut * (uHit * .5 + 6. * smoothstep(0., .25, o)); p = spin(p - aOut * 11., normalize(aOut.yzx + vec3(.2)), k * (.5 + late) * .9) + aOut * (11. + k * k * (16. + 13. * late)); p *= smoothstep(7., 4.5, o);
          vAt = p; vL = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
      fragmentShader: /* glsl */ `
        varying vec3 vP, vL, vN, vAt; varying float vSeam; uniform vec3 uSunIn; uniform float uBare, uOpen, uHit; ${GL_ICE}
        ${GL_ROWS}
        void main(){
          float r = length(vP), h = asin(clamp(vP.y / max(r, .01), -1., 1.)), lon = atan(vP.x, vP.z) + 3.14159, skin = smoothstep(${(STONE * 0.86).toFixed(1)}, ${(STONE * 0.93).toFixed(1)}, r);
          vec3 n = normalize(mix(normalize(vN), normalize(vP), .25)), v = normalize(vAt - vL); vec4 t = tri(vP * .05, n), g = tri(vP * .19 + .2, n); n = normalize(n + (vec3(g.r, g.g, g.b) - .5) * .5);
          float L = max(dot(n, uSunIn), 0.), rim = pow(1. - max(dot(n, -v), 0.), 3.);
          // three rows of runes between raised bands of gold, and rays over both ends
          float up = rows(lon, h, 1.);
          float band = 0.; for (int i = 0; i < 4; i++) { float at = i == 0 ? .26 : i == 1 ? -.26 : i == 2 ? .80 : -.80; band = max(band, smoothstep(.034, .022, abs(h - at))); }
          float ray = smoothstep(.10, .05, abs(fract(lon / 6.28318 * 16.) - .5)) * smoothstep(.86, .90, abs(h)) * smoothstep(1.42, 1.38, abs(h)); band = max(band, ray);
          vec3 rock = mix(vec3(.020, .018, .034), vec3(.105, .088, .115), smoothstep(.25, .8, t.g * .5 + g.b * .5)) * (.6 + .8 * g.a), lit = vec3(3.6, 2.6, 1.7) * L + vec3(.22, .24, .52);
          vec3 c = rock * lit + vec3(.25, .4, .8) * rim * .35;
          c = mix(c, vec3(.78, .47, .15) * (lit * .75 + .10) + vec3(2.2, 1.6, .8) * pow(max(dot(reflect(v, n), uSunIn), 0.), 24.), band * skin * (.75 + .25 * g.g));
          float burn = .30 + 1.5 * uBare * (.8 + .2 * sin(uTime * 5. + lon * 2.)) + 2. * uHit, seam = smoothstep(.955, .995, vSeam) * skin;
          c += vec3(2.6, 1.5, .46) * (up * skin * burn + seam * (uBare * 1.1 + uHit) + band * skin * uBare * .12);
          // and what it is full of
          c = mix(c, vec3(3.2, 1.9, .7) * (.35 + .9 * smoothstep(.3, .8, g.g * .6 + t.b * .4)) * smoothstep(${STONE.toFixed(1)}, 3., r) * smoothstep(6., 1., uOpen) + rock * lit, 1. - skin);
          gl_FragColor = vec4(c, 1.); }`,
    });
  }
  /** What is seen of it from far away: a star with long rays, never smaller than a few points of the picture. */
  private glare() {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: this.u,
        vertexShader: 'varying vec2 v; varying float vK; uniform float uOn, uNear; void main(){ v = position.xy; vec4 m = modelViewMatrix * vec4(0., 0., 0., 1.); float d = -m.z; vK = uOn * mix(.05, 1., smoothstep(220., 1700., d)) * (1. - .5 * uNear); m.xy += position.xy * max(210., d * .15); m.z += min(60., d * .3); gl_Position = projectionMatrix * m; }',
        fragmentShader: /* glsl */ `
          varying vec2 v; varying float vK; uniform float uTime, uGold;
          void main(){ float r = length(v); if (r > 1.) discard; float a = atan(v.y, v.x), ray = pow(.5 + .5 * sin(a * 5. + uTime * .21), 14.) + .7 * pow(.5 + .5 * sin(a * 7. - uTime * .13 + 2.), 22.), out1 = (1. - r) * (1. - r);
            vec3 c = mix(vec3(.35, .8, 1.35), vec3(1.7, 1.1, .5), max(uGold, smoothstep(.35, .0, r) * .8)); gl_FragColor = vec4((c * (exp(-r * 7.) * 1.1 + ray * out1 * .16) + vec3(2.6, 2.3, 1.9) * exp(-r * 26.) * 1.3) * vK * out1 * (.93 + .07 * sin(uTime * 7.)), 1.); }`,
      }),
    );
    m.renderOrder = 6;
    return m;
  }
  /** The haze about it: thickest round its edge, so that the head itself stays clear to see, and torn into jets. */
  private haze() {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: this.u,
        vertexShader: 'varying vec2 v; void main(){ v = position.xy; vec4 m = modelViewMatrix * vec4(0., 0., 0., 1.); m.xy += position.xy * 92.; gl_Position = projectionMatrix * m; }',
        fragmentShader: /* glsl */ `
          varying vec2 v; uniform float uTime, uOn, uNear, uGold; uniform sampler2D uFolds;
          void main(){ float r = length(v); if (r > 1.) discard; float a = atan(v.y, v.x) / 6.28318; vec4 t = texture2D(uFolds, vec2(a * 3., r * .5 - uTime * .16)), q = texture2D(uFolds, vec2(a * 7. + t.r * .1, r * .9 - uTime * .33));
            float jet = smoothstep(.38, .8, t.g * .55 + q.b * .45), k = smoothstep(.26, .46, r) * pow(1. - r, 1.8); vec3 c = mix(vec3(.28, .75, 1.2), vec3(1.7, 1., .4), max(uGold, .35 * jet));
            gl_FragColor = vec4(c * k * (.25 + 1.5 * jet) * uOn * (.8 - .3 * uNear), 1.); }`,
      }),
    );
    m.renderOrder = 5;
    return m;
  }
  /** Where it is and how it is turned. */
  put(at: THREE.Vector3, turned: THREE.Quaternion) {
    this.root.position.copy(at);
    this.body.quaternion.copy(turned);
    this.u.uSunIn.value.copy(SUN).applyQuaternion(_q.copy(turned).invert());
    this.stone.visible = this.u.uOpen.value < 7;
    this.ice.visible = this.state.some(s => s.x < 0.5);
  }
}

export interface Lump {
  readonly at: THREE.Vector3;
  readonly q: THREE.Quaternion;
  /** Which way it goes, for the streak behind it. */
  readonly way: THREE.Vector3;
  r: number;
}
/** Lumps of ice on their way back through the tail, each with a streak of frost before it that shows where it came from. */
export class Lumps {
  readonly root = new THREE.Group();
  private readonly im: THREE.InstancedMesh;
  private readonly streaks: THREE.InstancedMesh;
  constructor(u: IceHeart['u']) {
    const rough = chipped(13, 0.72, 77),
      g = new THREE.IcosahedronGeometry(1, 3),
      p = g.attributes.position,
      d = V();
    for (let i = 0; i < p.count; i++) {
      d.fromBufferAttribute(p, i).normalize();
      d.multiplyScalar(rough(d)).multiply(_a.set(1.12, 0.86, 0.98));
      p.setXYZ(i, d.x, d.y, d.z);
    }
    this.im = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: u,
        vertexShader: 'varying vec3 vP, vW; varying float vR; varying mat3 vB; void main(){ vP = position; mat3 m = mat3(instanceMatrix); vR = length(m[0]); vB = m / max(vR, 1e-4); vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `varying vec3 vP, vW; varying float vR; varying mat3 vB; ${GL_ICE}
          void main(){ vec3 n = normalize(cross(dFdx(vW), dFdy(vW))), v = normalize(vW - cameraPosition); if (dot(n, v) > 0.) n = -n; vec3 c = frozen(vP * vR, n * vB, v * vB, uSun * vB, 9., vec3(.0, .012, .03)); float g = tri(vP * .31, n * vB).g * .6 + tri(vP * 1.3, n * vB).b * .4; gl_FragColor = vec4(c * .8 + vec3(.42, .60, .72) * smoothstep(.40, .82, g) * (.22 + .5 * max(dot(n, uSun), 0.)) + vec3(.22, .5, .75) * pow(1. - abs(dot(n, v)), 2.5), 1.); }`,
      }),
      LUMPS,
    );
    const quad = new THREE.PlaneGeometry(2, 1).translate(0, 0.5, 0);
    this.streaks = new THREE.InstancedMesh(
      quad,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: u,
        // the matrix holds where it begins, the way it goes and how wide it is
        vertexShader: 'varying vec2 v; varying float vD; void main(){ v = position.xy; vec3 at = instanceMatrix[3].xyz, w = instanceMatrix[1].xyz; float R = length(instanceMatrix[0].xyz); vec3 p = at + w * position.y, s = normalize(cross(w, p - cameraPosition) + 1e-5); vec4 m = viewMatrix * vec4(p + s * position.x * R * (1. - .55 * position.y), 1.); vD = -m.z; gl_Position = projectionMatrix * m; }',
        fragmentShader: 'varying vec2 v; varying float vD; uniform sampler2D uFolds; uniform float uTime; void main(){ float e = 1. - v.x * v.x, t = texture2D(uFolds, vec2(v.x * .3, v.y * .7 + uTime * .9)).g; gl_FragColor = vec4(vec3(.42, .85, 1.25) * e * e * pow(1. - v.y, 1.5) * (.25 + 1.1 * smoothstep(.3, .75, t)) * smoothstep(6., 40., vD) * .6, 1.); }',
      }),
      LUMPS,
    );
    this.streaks.renderOrder = 4;
    this.root.add(this.im, this.streaks);
    for (const o of [this.im, this.streaks]) {
      o.frustumCulled = false;
      o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      o.count = 0;
    }
  }
  show(list: readonly Lump[]) {
    const { im, streaks } = this;
    im.count = streaks.count = list.length;
    list.forEach((l, i) => {
      im.setMatrixAt(i, _m.compose(l.at, l.q, _a.setScalar(l.r)));
      const w = _b.copy(l.way).multiplyScalar(-(16 + l.r * 6));
      _m.set(l.r * 0.8, w.x, 0, l.at.x, 0, w.y, 0, l.at.y, 0, w.z, 0, l.at.z, 0, 0, 0, 1);
      streaks.setMatrixAt(i, _m);
    });
    im.instanceMatrix.needsUpdate = streaks.instanceMatrix.needsUpdate = true;
  }
}

/** The lights that drift out of it: a rune in gold with a ring about it, which always faces the eye. */
export class Glyphs {
  readonly mesh: THREE.InstancedMesh;
  private readonly look: THREE.InstancedBufferAttribute;
  constructor() {
    const g = new THREE.PlaneGeometry(2, 2);
    g.setAttribute('aLook', (this.look = new THREE.InstancedBufferAttribute(new Float32Array(LIGHTS * 2), 2).setUsage(THREE.DynamicDrawUsage)));
    this.mesh = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: TIME, uRunes: { value: runePage() } },
        vertexShader: 'attribute vec2 aLook; varying vec2 v; varying vec2 vL; void main(){ v = position.xy; vL = aLook; vec4 m = viewMatrix * vec4(instanceMatrix[3].xyz, 1.); m.xy += position.xy * length(instanceMatrix[0].xyz) * clamp(-m.z / 330., 1., 2.2); gl_Position = projectionMatrix * m; }',
        fragmentShader: /* glsl */ `
          varying vec2 v; varying vec2 vL; uniform float uTime; ${glRunes({})}
          void main(){ float r = length(v); if (r > 1.) discard; vec2 q = v * 3.1; float k = rune(int(vL.x + .5), q, dFdx(q), dFdy(q)), a = atan(v.y, v.x), ring = smoothstep(.045, .012, abs(r - .74)) * (.55 + .45 * step(.0, sin(a * 8. + uTime * 1.6))), beat = .85 + .15 * sin(uTime * 4. + vL.x);
            gl_FragColor = vec4((vec3(3.4, 2.2, .8) * k * 1.25 + vec3(2., 1.15, .36) * ring * .8 + vec3(1.5, .85, .28) * exp(-r * 3.6) * (1. - r) * .55) * vL.y * beat, 1.); }`,
      }),
      LIGHTS,
    );
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.renderOrder = 6;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  show(list: readonly { readonly at: THREE.Vector3; readonly rune: string; readonly size: number; readonly k: number }[]) {
    this.mesh.count = list.length;
    list.forEach((l, i) => {
      this.mesh.setMatrixAt(i, _m.makeScale(l.size, l.size, l.size).setPosition(l.at));
      this.look.setXY(i, ROW.indexOf(l.rune) + 1, l.k);
    });
    this.mesh.instanceMatrix.needsUpdate = this.look.needsUpdate = true;
  }
}
/** How bright the head is so far away, for whoever wants to dim with it. */
export const faint = (far: number) => smooth(14000, 6000, far);
const _a = V(),
  _b = V(),
  _q = new THREE.Quaternion(),
  _m = new THREE.Matrix4();
