/* SKYHENGE GUARDIANS / afar.ts
   Each of the two planets as it hangs in the other one's sky, and the sun that both of them have.
     GL_SUN      the sun's face, for both skies
     Beyond      paints the planet that home stands on as it is from space: the ground of planet.ts, laid round a ball, under weather of its own
     GL_BEYOND   and this hangs it in the night over Starhenge (orbs.ts)
     Afar        paints the world of Starhenge once, in its storm and without it, with its ring. That picture hangs in the sky of Skyhenge
     GL_AFAR     and this hangs it there (textures.ts)
   Both are painted once and not worked out again for every picture, so that they cost a phone one look each where they stand.
   The two lie straight across from one another: what is that way from here is the other way from there. */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { clamp, seeded, smooth } from './config';
import { AFAR, LAND } from './layout';
import { GL_LAND, PLANET } from './planet';
import { TOUCH_DEVICE } from './touch';
import type { LevelId } from './types';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  gl = (v: THREE.Vector3) => `vec3(${v.toArray().map(c => c.toFixed(5)).join(', ')})`,
  f = (v: number) => v.toFixed(5);

/** Which way Starhenge's world lies from home. */
const THERE = V(...AFAR.way).normalize();

/** The numbers behind every lump of that world (globe.ts), so that what is painted here has the same lands and seas. */
export const PERM = (() => {
  const r = seeded(4127),
    p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = (r() * (i + 1)) | 0;
    [p[i], p[j]] = [p[j], p[i]];
  }
  return Uint8Array.from([...p, ...p]);
})();

/** `q` is a spot on it, 1 at its edge, with up where up is. Needs `fbm`. */
export const GL_SUN = /* glsl */ `
  vec3 sunFace(vec2 q, float t){
    vec3 body = mix(vec3(1.7,.44,.18), vec3(2.7,1.62,.62), smoothstep(-.9, .8, q.y)) * (.60 + .46*sqrt(max(1. - dot(q, q), 0.)));
    return body * (.88 + .24*fbm(q*3.2 + vec2(t*.05, -t*.03)));
  }
  /** The glow that stands round it. \`sr\` is how far out, \`sa\` the way round. */
  vec3 sunGlow(float sr, float sa, float t){
    float rays = .55 + .45*vn(vec2(sa*5. + t*.07, 3.)) * vn(vec2(sa*11. - t*.05, 9.));
    return vec3(.80,.36,.12) * exp(-max(sr-1., 0.)*1.9) * rays * .62 + vec3(1.2,.62,.22) * exp(-abs(sr-1.)*22.) * .5;
  }
`;

/* ---------- the planet of home, from space ---------- */
/** Half of how wide it stands in the sky, in radians. */
const WIDE = 0.4,
  /** How much larger its lands are than they look from home, or they would all be one dot. */
  LARGE = 7,
  /** How far the mountain that home is on lies from the middle of what is seen, toward where up is. */
  LEAN = 0.34;
const HERE = THERE.clone().negate(),
  side = V(0, 1, 0).addScaledVector(HERE, -HERE.y).normalize(),
  TOP = HERE.clone().negate().multiplyScalar(Math.cos(LEAN)).addScaledVector(side, Math.sin(LEAN)).normalize(),
  EX = V(1, 0, 0).addScaledVector(TOP, -TOP.x).normalize(),
  EZ = V().crossVectors(EX, TOP);
/** Which way is right and which is up on the picture of it. */
const HX = V().crossVectors(V(0, 1, 0), THERE).normalize(),
  HY = V().crossVectors(THERE, HX),
  GLOBE: { value: THREE.Texture | null } = { value: null };
export const BEYOND = { uGlobe: GLOBE };
/** The light in its air: the sun's own colour where it comes up, and blue over the day. `s` is how high the sun stands there. */
const GL_AIR = /* glsl */ `vec3 airOf(float s){ return mix(vec3(1.25,.50,.34), vec3(.36,.48,1.05), smoothstep(-.02, .42, s)) * smoothstep(-.26, .18, s) + vec3(.035,.045,.13); }`;
/** `beyond` lays it over the night `c` in the direction `d`. `lit` is how far the stars are out, 0 to 1. */
export const GL_BEYOND = /* glsl */ `
  uniform sampler2D uGlobe;
  ${GL_AIR}
  vec3 beyond(vec3 d, vec3 c, vec3 sun, float lit){
    const vec3 HERE = ${gl(HERE)};
    float along = dot(d, HERE);
    if (along < ${f(Math.cos(WIDE * 1.45))}) return c;
    vec2 q = vec2(dot(d, ${gl(HX)}), dot(d, ${gl(HY)})) * ${f(1 / Math.sin(WIDE))};
    float low = length(q), s = dot(normalize(${gl(HX)} * q.x + ${gl(HY)} * q.y - HERE * .35), sun);
    vec3 o = c + airOf(s) * exp(-max(low - 1., 0.) * 30.) * .55;
    vec4 a = texture2D(uGlobe, clamp(q, -1., 1.) * .5 + .5);
    o = mix(o, a.rgb * a.rgb * 2., a.a * smoothstep(1., .994, low));
    // while the stars are gone little more of it shows than its edge
    return mix(c, o, mix(.16 + .30 * smoothstep(.75, 1., low), 1., lit));
  }
`;
const globeMaterial = (noise: string, sun: THREE.Vector3) =>
  new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { uTime: { value: 40 }, ...PLANET, uStain: { value: new THREE.Vector4() } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv * 2. - 1.; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform float uTime;
      ${noise}
      ${GL_LAND}
      ${GL_AIR}
      float vn3(vec3 p){ float i = floor(p.z), k = p.z - i; k = k*k*(3.-2.*k); return mix(vn(p.xy + i * 37.17), vn(p.xy + (i + 1.) * 37.17), k); }
      /** Clouds over a spot on the ball: fronts that are drawn out and curl up, and small ones between them. */
      float weather(vec3 p){
        vec3 w = p * 2.2 + 3.;
        w += (vec3(vn3(w), vn3(w + 11.), vn3(w + 23.)) - .5) * 1.7;
        w += (vec3(vn3(w * 2.3), vn3(w * 2.3 + 7.), vn3(w * 2.3 + 19.)) - .5) * .75;
        float s = 0., k = .46, m = 1.5;
        for (int i = 0; i < 6; i++) { s += vn3(w * m + float(i) * 5.) * k; k *= .56; m *= 2.13; }
        return s * mix(.84, 1.14, vn3(p * 3.1 + 40.));
      }
      void main(){
        const mat3 FRAME = mat3(${gl(EX)}, ${gl(TOP)}, ${gl(EZ)});
        const vec3 SUN = ${gl(sun)};
        float low = length(vUv);
        // past its edge the edge goes on, so that nothing of what is there gets into it
        vec2 p = vUv * min(1., .999 / max(low, 1e-4));
        vec3 d = ${gl(HERE)}, n = normalize(${gl(HX)} * p.x + ${gl(HY)} * p.y - d * sqrt(max(1. - dot(p, p), 0.))), l = n * FRAME;
        float s = dot(n, SUN), day = smoothstep(-.16, .34, s), face = max(dot(n, -d), 0.);
        // the lands lie round the mountain as they do round home. Far round the back it is all sea and plains, the same ones turned inside out
        float r2 = (1. - l.y) / max(1. + l.y, 1e-3) * 4., far = ${f((0.185 * LARGE) ** 2)}, foot = ${f(2 / 1100 / LARGE)} / max(face, .25);
        vec2 g = normalize(l.xz + 1e-6) * sqrt(r2) * (r2 > far ? far / r2 : 1.) / ${f(LARGE)}, gx = vec2(foot, 0.), gy = vec2(0., foot);
        vec3 col = land(g, gx, gy, foot, d * FRAME, l, SUN * FRAME, .5, 0.);
        // from so far off colours are deep, and the sea is the deepest of them
        float wet = textureGrad(uField, ringed(g), stride(g, gx), stride(g, gy)).g;
        col = mix(col, vec3(.035,.115,.30) * (1. + dot(col, vec3(.6))), wet * .8);
        col *= mix(.62, 1.12, smoothstep(.1, .8, dot(col, vec3(.4))));
        // the clouds round home, with what stands in them, and elsewhere its weather, which throws a shadow
        float r = length(g), wreath = (1. - smoothstep(.0052, .0088, r + (vn(g * 900.) - .5) * .004)) * smoothstep(.0008, .0026, r + (vn(g * 1500. + 5.) - .5) * .001), clear = smoothstep(.012, .03, r);
        // less of it over the lands that one flies to, or nobody could tell which is which
        for (int i = 0; i < 4; i++) clear *= mix(.45, 1., smoothstep(.5, 1.3, length(g - LAND[i]) / WIDE[i]));
        float thick = smoothstep(.535, .70, weather(l)) * clear, thrown = smoothstep(.535, .70, weather(normalize(l + SUN * FRAME * .02))) * clear;
        col *= 1. - .55 * thrown;
        col = mix(col, vec3(1.05,1.02,1.05) * (.80 + .25 * thick), max(wreath, thick) * .93);
        col *= mix(vec3(1.35,.60,.34), vec3(1.20,1.06,.92), smoothstep(.0, .45, s)) * day * (.16 + 1.05 * max(s, 0.)) + vec3(.014,.020,.055);
        float rim = 1. - face;
        col = mix(col, airOf(s), clamp(.05 + rim * rim * rim * .80, 0., 1.));
        gl_FragColor = vec4(sqrt(clamp(col / 2., 0., 1.)), 1.);
      }
    `,
  });
/** Paints home's planet for the sky over Starhenge. It is painted again when another of its lands has been let go of. */
export class Beyond {
  private readonly to: THREE.WebGLRenderTarget;
  private readonly page: FullScreenQuad;
  private readonly mat: THREE.ShaderMaterial;
  private was = '';

  constructor(
    private readonly r: THREE.WebGLRenderer,
    noise: string,
    sun: THREE.Vector3,
    wide = TOUCH_DEVICE ? 1024 : 1536,
  ) {
    this.to = new THREE.WebGLRenderTarget(wide, wide, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.page = new FullScreenQuad((this.mat = globeMaterial(noise, sun)));
  }
  /** Has its shader built ahead, and says whether that is done. */
  *ready(): Generator<'wait', void, void> {
    const { r, to, mat } = this,
      at = r.getRenderTarget(),
      until = performance.now() + 3000;
    r.setRenderTarget(to);
    r.compile(new THREE.Mesh(new THREE.PlaneGeometry(), mat), new THREE.Camera());
    r.setRenderTarget(at);
    do yield 'wait';
    while (performance.now() < until && !(r.info.programs as unknown as { isReady?: () => boolean }[]).every(p => p.isReady?.() ?? true));
  }
  /** `freed` says which worlds the void has let go of. */
  paint(freed: (id: LevelId) => boolean) {
    const { r, to, page, mat } = this,
      held = LAND.map(l => +!freed(l.id as LevelId)),
      now = held.join();
    if (now === this.was) return;
    this.was = now;
    mat.uniforms.uStain.value.fromArray(held);
    const at = r.getRenderTarget();
    r.setRenderTarget(to);
    page.render(r);
    r.setRenderTarget(at);
    r.getContext().flush();
    GLOBE.value = to.texture;
  }
}

/* ---------- Starhenge's world, from home ---------- */
/** The ring's outer edge is 1 here, and these are against that (BAND in icering.ts, and how large the world is with its storm and without). */
const STORMY = 820 / 1640,
  AWAKE = 635 / 1640,
  /** Closer in than it is, and tipped so that it is seen from above and nearly edge on. As it is there, it would lie open all round the ball from here
      without ever crossing it, and then nothing says which is in front. */
  RING = 0.55,
  TIP = 0.3,
  /** Which way it leans, as it does there. */
  LEAN_RING = V(0.3, 0.92, -0.2),
  X = V().crossVectors(THERE, LEAN_RING).normalize(),
  Y = V().crossVectors(X, THERE).normalize(),
  AXIS = Y.clone().multiplyScalar(Math.sqrt(1 - TIP * TIP)).addScaledVector(THERE, -TIP),
  TALL = 0.66;
/** How far it can be seen, 0 to 1, how much of its storm is left, and how dark the sky is that it stands in. */
const LOOK = { value: new THREE.Vector2(0, 1) },
  PAGE: { value: THREE.Texture | null } = { value: null };
export const SKYWARD = { uAfar: LOOK, uAfarPage: PAGE };
export const GL_AFAR = /* glsl */ `
  uniform vec2 uAfar;
  uniform sampler2D uAfarPage;
  /** \`e\` is how far the eclipse has got. */
  vec3 afar(vec3 d, vec3 c, float e){
    if (uAfar.x <= 0. || dot(d, ${gl(THERE)}) < ${f(Math.cos(AFAR.wide * 1.02))}) return c;
    vec2 q = vec2(dot(d, ${gl(X)}), dot(d, ${gl(Y)})) / ${f(Math.sin(AFAR.wide))}, at = vec2(q.x * .5 + .5, clamp(q.y / ${f(TALL)}, -.995, .995) * .25 + .25);
    if (abs(q.y) > ${f(TALL)}) return c;
    vec4 a = texture2D(uAfarPage, at + vec2(0., .5));
    if (uAfar.y > 0.) {
      // the storm goes in rags, as it did there
      vec4 b = texture2D(uAfarPage, at);
      float n = vn(q * vec2(7., 15.) + 3.) * .6 + vn(q * 31.) * .4, k = smoothstep(.0, .12, uAfar.y * 1.12 - n);
      a = mix(a, b, k);
    }
    vec3 o = a.rgb * a.rgb * 2.;
    // by day the air before it is as bright as the sky beside it, and its dark side is no darker than that
    vec3 by = c * (1. - a.a * .88) + o;
    vec3 night = c * (1. - a.a * .55) + o * vec3(.30,.16,.46);
    return mix(c, mix(by, night, e), uAfar.x);
  }
`;

const light = (sun: THREE.Vector3) => sun.clone().addScaledVector(THERE, -1.08).normalize(),
  cast = (sun: THREE.Vector3) => {
    const l = light(sun);
    return l.addScaledVector(AXIS, -l.dot(AXIS) + 0.42 * Math.sign(l.dot(AXIS) || 1)).normalize();
  };
const paintMaterial = (noise: string, sun: THREE.Vector3) => {
  const perm = new THREE.DataTexture(PERM.slice(0, 256), 256, 1, THREE.RedFormat);
  perm.needsUpdate = true;
  return new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { uPerm: { value: perm }, uStormy: { value: 0 }, uFour: { value: 4 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv * 2. - 1.; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform sampler2D uPerm; uniform float uStormy; uniform int uFour;
      ${noise}
      const vec3 X = ${gl(X)}, Y = ${gl(Y)}, AWAY = ${gl(THERE)}, AXIS = ${gl(AXIS)};
      // the sun stands behind it, seen from home, and would leave it the thinnest of sickles. It is brought round to the front, from the same side
      const vec3 LIGHT = ${gl(light(sun))};
      const vec3 CAST = ${gl(cast(sun))};
      int perm(int i){ return int(texelFetch(uPerm, ivec2(i & 255, 0), 0).r * 255. + .5); }
      float slope(int h, vec3 p){ h &= 15; float u = h < 8 ? p.x : p.y, v = h < 4 ? p.y : h == 12 || h == 14 ? p.x : p.z; return ((h & 1) == 1 ? -u : u) + ((h & 2) == 2 ? -v : v); }
      // as in globe.ts
      float lumps(vec3 q){
        ivec3 i = ivec3(floor(q)); vec3 a = q - floor(q), u = a * a * a * (a * (a * 6. - 15.) + 10.);
        int A = perm(i.x) + i.y, B = perm(i.x + 1) + i.y, aa = perm(A) + i.z, ab = perm(A + 1) + i.z, ba = perm(B) + i.z, bb = perm(B + 1) + i.z;
        return mix(mix(mix(slope(perm(aa), a), slope(perm(ba), a - vec3(1,0,0)), u.x), mix(slope(perm(ab), a - vec3(0,1,0)), slope(perm(bb), a - vec3(1,1,0)), u.x), u.y),
          mix(mix(slope(perm(aa + 1), a - vec3(0,0,1)), slope(perm(ba + 1), a - vec3(1,0,1)), u.x), mix(slope(perm(ab + 1), a - vec3(0,1,1)), slope(perm(bb + 1), a - vec3(1,1,1)), u.x), u.y), u.z);
      }
      // Four at a time, in a loop whose length the compiler can't know. Written out one by one they get copied into the shader some fifty times, and
      // that took nearly as long to build as all the rest of the game.
      vec4 four(vec3 a, vec3 b, vec3 c, vec3 d){
        vec3 q[4] = vec3[4](a, b, c, d); vec4 o = vec4(0.);
        for (int i = 0; i < uFour; i++) o[i] = lumps(q[i]);
        return o;
      }
      const vec4 SOFT = vec4(.50, .27, .15, .08);
      vec3 stormy(float lat, float turn, float curl){
        float k = (.5 + .5 * sin(lat * 9.5 + turn * 3.)) * .55 + curl * .55 - .05;
        vec3 c = mix(vec3(.05,.035,.13), vec3(.06,.17,.27), smoothstep(.16, .42, k));
        c = mix(c, vec3(.42,.30,.30), smoothstep(.40, .62, k));
        return mix(c, vec3(1.,.66,.34), smoothstep(.58, .86, k)) * (.6 + .9 * smoothstep(.15, .7, k));
      }
      // its ground, and by how much that is higher a step nearer to the sun
      vec3 awake(vec3 n, vec3 near, out float climb, out float sea){
        float h = 0., last = 0.; vec4 more;
        for (int i = 0; i < uFour / 2; i++) {
          vec3 p = i == 0 ? near : n; last = h;
          // as rise() in globe.ts, number for number
          vec4 a = four(p * 2.3 + vec3(9,0,0), p * 2.3 + vec3(0,17,0), p * 2.3 + vec3(0,0,31), p * 13.);
          vec3 w = p + .22 * a.xyz;
          vec4 b = four(w * 1.9 + vec3(3,0,0), w * 4.1 + vec3(0,5,0), w * 2.6 + vec3(20,0,0), w * 6. + vec3(4,0,0));
          more = four(w * 1.45 + vec3(60,0,0), p * 7., p * 14.7 + 7., p * 30.1 + 3.);
          float ground = b.x + .45 * b.y;
          h = -3. + 41. * ground + 104. * pow(1. - abs(b.z), 4.) * smoothstep(.02, .4, ground) * (.75 + .5 * b.w) + 5. * a.w;
          h = min(mix(h, -24., smoothstep(.075, .03, abs(more.x))), 104.);
        }
        climb = max(last, -10.) - max(h, -10.);
        sea = smoothstep(.6, -2., h + 10.);
        vec3 g = n * 2.6 + 4.;
        vec4 wide = four(g, g * 2.1 + 7., g * 4.3 + 3., n * 60.9);
        float mid = dot(vec4(more.yzw, wide.w), SOFT) + .5, high = h + 10.;
        vec3 low = mix(vec3(.030,.190,.125), vec3(.085,.300,.115), mid), heath = mix(vec3(.120,.080,.240), vec3(.270,.125,.280), mid), dry = mix(vec3(.340,.200,.080), vec3(.420,.280,.140), mid);
        vec3 c = mix(mix(low, heath, smoothstep(.34, .60, dot(wide.xyz, SOFT.xyz) * 2.6 + high * .011 - .1)), dry, smoothstep(46., 66., high) * .9);
        c = mix(vec3(.50,.38,.28), c, smoothstep(.5, 3.5, high));
        c = mix(c, vec3(.85,.90,1.06), smoothstep(82., 96., high + (mid - .5) * 30.));
        return mix(mix(vec3(.012,.170,.210), vec3(.010,.060,.190), smoothstep(-2., -14., high)), c, smoothstep(-.6, .6, high));
      }
      // the ring, \`k\` of the way out. Bands within bands, gold inside and blue outside as they are there, with a wide gap and a thin one. \`fine\` is how much
      // of the smallest the picture has room for
      vec4 bands(float k, float fine){
        float b1 = vn(vec2(k * 13., 2.)), b2 = (vn(vec2(k * 47., 7.)) - .5) * fine, b3 = (vn(vec2(k * 110., 5.)) - .5) * fine;
        float a = mix(.30, 1., smoothstep(.10, .20, k)) * (.70 + .46 * b1 + .5 * b2 + .3 * b3);
        a *= mix(1., .74, smoothstep(.62, .66, k)) * (1. - .97 * smoothstep(.042, .024, abs(k - .61))) * (1. - .8 * smoothstep(.016, .006, abs(k - .86)) * fine);
        a = clamp(a, 0., .97) * smoothstep(0., .03, k) * smoothstep(1., .975, k);
        vec3 c = mix(mix(vec3(.62,.34,.20), vec3(1.15,.84,.48), smoothstep(.05, .38, k)), vec3(.42,.40,.88), smoothstep(.50, .92, k));
        return vec4(c * (.38 + .95 * b1 + .9 * b2 + .5 * b3), 1.) * a;
      }
      void main(){
        vec2 p = vUv * vec2(1., ${f(TALL)});
        float R = mix(${f(AWAKE)}, ${f(STORMY)}, uStormy), r = length(p), px = 1.5 / 900.;
        vec4 o = vec4(0.);
        // the ring, where this line of sight goes through its plane
        float back = -dot(Y, AXIS) * p.y / dot(AWAY, AXIS);
        vec3 at = X * p.x + Y * p.y + AWAY * back;
        float far = length(at), k = (far - ${f(RING)}) / ${f(1 - RING)};
        float dk = fwidth(k); vec4 icy = vec4(0.);
        for (int i = 0; i < uFour; i++) icy += bands(k + (float(i) - 1.5) * .3 * dk, clamp(1.5 - dk * 30., 0., 1.)) * .25;
        float much = icy.a; vec3 ice = icy.rgb / max(much, 1e-3);
        // the world's own shadow lies over the far side of it
        float t = -dot(at, LIGHT), shade = t < 0. ? 1. : smoothstep(R * .95, R * 1.03, length(at + LIGHT * t));
        float front = clamp(.5 - back / 1.9, 0., 1.);
        ice = ice * mix(vec3(.07,.06,.15), vec3(1.10,1.02,.94) * (.72 + .55 * front), shade);
        // and its day side lights the inner bands
        ice += vec3(.20,.16,.12) * max(dot(at, LIGHT), 0.) * (1. - clamp(k, 0., 1.)) * (1. - front * .5);
        vec4 ring = vec4(max(ice, 0.), 1.) * much;
        if (r < R + .09) {
          float z = sqrt(max(1. - r * r / (R * R), 0.));
          vec3 n = normalize(X * p.x / R + Y * p.y / R - AWAY * z), col;
          float s = dot(n, LIGHT), on = smoothstep(R + px, R - px, r), day = smoothstep(-.10, .30, s);
          // what blows over it: all of the storm, or the clouds. The storm's belts lie along the ring
          bool storm = uStormy > .5;
          vec3 m = storm ? vec3(dot(n, X), dot(n, AXIS), dot(n, cross(X, AXIS))) : n;
          float f1 = storm ? 4. : 3.;
          vec3 w = four(m * f1, m * f1 + 9., m * f1 + (storm ? 21. : 17.), m).xyz;
          float lat = m.y + .10 * w.y, sea = 0.;
          vec3 g = storm ? (m + .10 * w) * vec3(3., 9., 3.) + 2. : n * vec3(4.2, 7.5, 4.2) + 1.2 * w + 11.;
          vec4 air = four(g, g * 2.1 + 7., g * 4.3 + 3., storm ? vec3(2., lat * 7., 5.) : g * 8.7);
          if (storm) col = stormy(lat, air.w, dot(air.xyz, SOFT.xyz) + .5);
          else {
            float climb;
            col = awake(n, normalize(n + normalize(LIGHT - n * s) * .012), climb, sea);
            col *= 1.15 * clamp(1. - climb * .07, .22, 1.8);
            float cloud = smoothstep(.58, .78, dot(air, SOFT) + .5);
            col = mix(col, vec3(1.0,.93,.95), cloud * .75);
            sea *= 1. - cloud;
          }
          // the ring's shadow lies across it. The sun is nearly level with the ring, which would leave a mere line, so for this it stands further off that
          float d1 = -dot(n * R, AXIS) / dot(CAST, AXIS), q = (length(n * R + CAST * d1) - ${f(RING)}) / ${f(1 - RING)};
          col *= 1. - .64 * step(0., d1) * smoothstep(0., .12, q) * smoothstep(1., .96, q) * (1. - .8 * smoothstep(.07, .03, abs(q - .61)));
          // light that runs out toward the night side, red where it ends
          col *= mix(vec3(1.9,.60,.30), vec3(1.30,1.16,1.0), smoothstep(0., .38, s)) * day * (.13 + .90 * pow(max(s, 0.), .85));
          // and the sun in its seas
          col += vec3(1.5,1.15,.75) * pow(max(dot(reflect(-LIGHT, n), -AWAY), 0.), 26.) * sea * .9;
          // thicker air toward the edge, most of it where the sun comes in
          float rim = 1. - z;
          col *= 1. - .35 * rim;
          col += mix(vec3(1.5,.50,.30), vec3(.36,.56,1.30), smoothstep(-.05, .35, s)) * smoothstep(-.25, .35, s) * (pow(rim, 3.) * .95 + .03);
          col += vec3(.012,.018,.050);
          o = vec4(col, 1.) * on;
          // its air
          o.rgb += (1. - on) * mix(vec3(1.1,.45,.28), vec3(.40,.44,.95), smoothstep(0., .4, s)) * smoothstep(-.3, .2, s) * (exp(-(r - R) * 60.) * .55 + exp(-(r - R) * 20.) * .12) * smoothstep(.09, .05, r - R);
        }
        bool before = back < 0. || r > R;
        if (before) o = o * (1. - ring.a) + ring;
        else o += ring * (1. - o.a);
        gl_FragColor = vec4(sqrt(clamp(o.rgb / 2., 0., 1.)), o.a);
      }
    `,
  });
};

/** Seconds its storm takes to go, and how long after you are home it begins. */
const CLEARS = 6,
  WAIT = 2.6;
export class Afar {
  private readonly to: THREE.WebGLRenderTarget;
  private readonly mat: THREE.ShaderMaterial;
  private readonly page: FullScreenQuad;
  private done = 0;
  private clearing = 0;

  /** `wide` is how many dots across its picture is. */
  constructor(noise: string, sun: THREE.Vector3, wide: number) {
    this.mat = paintMaterial(noise, sun);
    this.page = new FullScreenQuad(this.mat);
    const tall = Math.round((wide * TALL) / 4) * 4;
    this.to = new THREE.WebGLRenderTarget(wide, tall * 2, { depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter });
  }
  /** Has the shader built, side by side with the others. */
  compile(r: THREE.WebGLRenderer) {
    const at = r.getRenderTarget();
    r.setRenderTarget(this.to);
    r.compile(new THREE.Mesh(new THREE.PlaneGeometry(), this.mat), new THREE.Camera());
    r.setRenderTarget(at);
  }
  /** Paints one of its two pictures. False once both are there. */
  paint(r: THREE.WebGLRenderer) {
    if (this.done > 1) return false;
    const { to, mat, page } = this,
      was = r.getRenderTarget(),
      tall = to.height / 2;
    to.viewport.set(0, this.done * tall, to.width, tall);
    to.scissor.copy(to.viewport);
    to.scissorTest = true;
    to.texture.generateMipmaps = this.done === 1;
    mat.uniforms.uStormy.value = 1 - this.done;
    r.setRenderTarget(to);
    page.render(r);
    r.setRenderTarget(was);
    r.getContext().flush();
    if (++this.done > 1) {
      PAGE.value = to.texture;
      LOOK.value.x = 1;
      (mat.uniforms.uPerm.value as THREE.Texture).dispose();
      mat.dispose();
      page.dispose();
    }
    return true;
  }
  /** Whether that world still has its storm. With `seen` it is only just over, and is watched going. */
  hold(freed: boolean, seen = false) {
    this.clearing = freed && seen ? WAIT + CLEARS : 0;
    LOOK.value.y = freed && !seen ? 0 : 1;
  }
  update(dt: number) {
    if (!this.clearing) return;
    this.clearing = Math.max(0, this.clearing - dt);
    LOOK.value.y = smooth(0, 1, clamp(this.clearing / CLEARS, 0, 1));
  }
}
