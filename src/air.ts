/* SKYHENGE GUARDIANS / air.ts
   The air of a world, which is one thing from open space down to the ground: nothing in it has an edge. Every line of sight is walked through
   it in small steps, and each step gathers a little more haze and a little more cloud, both of them thicker the lower it is. High up only
   the tallest heaps of cloud are left, further down they join, and at the bottom there is nothing else. That is too much for a phone to do at
   full size, so it is drawn small, before the picture, and laid into the picture softly. What stands in the air fades by the same
   reckoning (GL_AIR). */
import * as THREE from 'three';
import { clamp, damp, smooth } from './config';
import { folds } from './stream';
import { SUN, TIME } from './textures';
import { TOUCH_DEVICE } from './touch';
import type { Orb } from './orbit';
import type { V3 } from './orbs';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export interface Weather {
  readonly orb: Orb;
  /** How high its air reaches. */
  readonly top: number;
  /** How far down the ground is, under the height ships fly at. */
  readonly sunk: number;
  /** Cloud with the sun on it, cloud without, and by night. */
  readonly lit: V3;
  readonly shade: V3;
  readonly night: V3;
  /** Light from far below, on the undersides of everything. */
  readonly under?: V3;
  /** Its air by day and where the sun is low. */
  readonly air: V3;
  readonly dusk: V3;
}
/** What every shader that has to do with air shares. There is only ever one world near enough to have any. */
export const AIR = {
  uSun: { value: SUN },
  /** The middle of the world, and the height ships fly at. */
  uAt: { value: new THREE.Vector4(0, 0, 0, 1) },
  /** How much of its air there is, from 0 far off to 1. */
  uThick: { value: 0 },
  uLit: { value: V() },
  uShade: { value: V() },
  uNight: { value: V() },
  uAir: { value: V() },
  uDusk: { value: V() },
  uUnder: { value: V() },
};
export const GL_AIR = /* glsl */ `
  uniform vec3 uSun, uLit, uShade, uNight, uAir, uDusk, uUnder; uniform vec4 uAt; uniform float uThick;
  // haze, by the metre, at a height
  float haze(float h){ return .00085 * exp(-max(h, -100.) / 56.); }
  // its colour where the sun stands s high, seen in a direction that lies \`to\` along the way to the sun
  vec3 hazy(float s, float to, float h){
    float day = smoothstep(-.3, .25, s);
    vec3 c = mix(uDusk * .62, uAir * .62, smoothstep(-.02, .42, s)) * day + uAir * .11 * (1. - day);
    return c * mix(.42, 1., smoothstep(-190., 30., h)) + uDusk * .28 * day * pow(max(to, 0.), 6.) + uUnder * smoothstep(120., -110., h);
  }
  // cloud, l of it lit
  vec3 cloud(float l, float s){
    float day = smoothstep(-.28, .22, s), low = smoothstep(.45, .0, abs(s - .02));
    return mix(uShade, mix(uLit, uDusk * 1.15, low * .75), l) * day + uNight * (.35 + .9 * l) * (1. - day);
  }
  // something at p, as it looks through the air
  vec3 misty(vec3 c, vec3 p){
    vec3 a = cameraPosition - uAt.xyz, b = p - uAt.xyz; float ha = length(a) - uAt.w, hb = length(b) - uAt.w, hm = length(a + b) * .5 - uAt.w, far = length(b - a);
    // haze and, on the average, cloud
    float k = haze(ha) + 4. * haze(hm) + haze(hb), m = .012 * (smoothstep(-25., -120., ha) + 4. * smoothstep(-25., -120., hm) + smoothstep(-25., -120., hb));
    vec3 mid = a * 1.6 + b * .4; float s = dot(mid, uSun) / length(mid); vec3 in1 = (hazy(s, dot(b - a, uSun) / far, mix(hm, hb, .5)) * k + (cloud(.4, s) * .5 + uUnder * .6) * m) / (k + m);
    return mix(c, in1, 1. - exp(-(k + m) * far * uThick / 6.));
  }
`;

/** The volume itself: painted small, then hung round the world for the picture to be laid through. */
class Volume {
  readonly root = new THREE.Group();
  /** This picture and the last one. Steps that fall a little differently each time, mixed with what was there before, come out as many more steps. */
  private pages = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }));
  private readonly from = V();
  private turns = 0;
  private readonly own = { ...AIR, uHeaps: { value: null as THREE.Texture | null }, uFolds: { value: null as THREE.Texture | null }, uTime: TIME, uTop: { value: 0 }, uFloor: { value: 0 }, uTurn: { value: 0 }, /** From space cloud lies flat on a world, and stands up as you come in. */ uRise: { value: 0 }, uWas: { value: null as THREE.Texture | null }, uThen: { value: new THREE.Matrix4() }, uKeep: { value: 0 }, uDice: { value: 0 }, uFar: { value: new THREE.Matrix4() }, uWay: { value: new THREE.Matrix4() } };
  private readonly show = { uPage: { value: this.pages[0].texture }, uSize: { value: new THREE.Vector2(1, 1) } };
  private readonly flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly sheet: THREE.Mesh;
  /** Where the sight ends: inside, a little above the ground, and outside, where the air gives out. The first also hides what is behind the world. */
  private readonly inner: THREE.Mesh;
  private readonly outer: THREE.Mesh;

  constructor(heaps: THREE.Texture, cloth: THREE.Texture) {
    this.own.uHeaps.value = heaps;
    this.own.uFolds.value = cloth;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.sheet = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.own,
        depthTest: false,
        depthWrite: false,
        vertexShader: 'varying vec3 vD; uniform mat4 uFar, uWay; void main(){ vec4 p = uFar * vec4(position.xy, 1., 1.); vD = mat3(uWay) * (p.xyz / p.w); gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader: /* glsl */ `
          varying vec3 vD; uniform samplerCube uHeaps; uniform sampler2D uFolds; uniform float uTime, uTop, uFloor, uTurn, uRise, uKeep, uDice; uniform sampler2D uWas; uniform mat4 uThen; ${GL_AIR}
          vec2 ball(vec3 o, vec3 d, float r){ float b = dot(o, d), h = b * b - dot(o, o) + r * r; return h < 0. ? vec2(1e9, -1e9) : vec2(-b - sqrt(h), -b + sqrt(h)); }
          void main(){
            vec3 d = normalize(vD), o = cameraPosition - uAt.xyz; vec2 in2 = ball(o, d, uAt.w + uTop), end = ball(o, d, uFloor);
            float t0 = max(in2.x, 0.), t1 = end.x > 0. && end.x < 1e8 ? end.x : in2.y, to = dot(d, uSun);
            gl_FragColor = vec4(0.);
            if (t1 <= t0) return;
            float j = uKeep > 0. ? fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + uDice) : .5, seen = 0., much = 1e-4;
            float T = 1., t = t0 + j * 6., turned = uTurn + uTime * .0011, tc = cos(turned), ts = sin(turned); vec3 sum = vec3(0.);
            for (int i = 0; i < STEPS; i++) {
              vec3 p = o + d * t; float r = length(p), h = r - uAt.w, s = dot(p, uSun) / r;
              // how high the cloud stands under this point
              vec3 q = p; q.xz = mat2(tc, ts, -ts, tc) * q.xz;
              vec4 heap = textureLod(uHeaps, q, log2(max((4. + t * .012) * float(textureSize(uHeaps, 0).x) / (uAt.w * 1.6), 1.))); // how fine, told outright: left to itself it is judged by the point next door, which is on another step
              float f = clamp((heap.r * .74 + heap.b * .40 - .07 - .27) / .52, 0., 1.2), near = smoothstep(900., 200., t), grain = .5, blur = log2((9. + t * .03) * .0042 * float(textureSize(uFolds, 0).x) * .2), high = -132. + 105. * f + 80. * smoothstep(.66, 1.2, f); // detail no finer than a step can catch
   vec2 u = vec2(0.), us = u;
              if (near > 0. && h < high + 60.) {
                vec3 e = abs(p); bool y = e.y > max(e.x, e.z), x = e.x > e.z;
                u = (y ? p.xz : x ? p.yz : p.xy) * .0042 + h * vec2(.0052, .0031) + uTime * .002; us = (y ? uSun.xz : x ? uSun.yz : uSun.xy) * .0042 + s * vec2(.0052, .0031);
                grain = dot(textureLod(uFolds, u, blur).gba, vec3(.35, .4, .25));
              }
              float top = high + (grain - .5) * 105. * near * (.35 + .5 * f); top = mix(-34. + (f - .5) * 16., top, uRise) - 260. * smoothstep(.27, .1, f + (grain - .5) * .3 * near); /* and here and there it is open right down */ float soft = 10. + t * .022, in1 = top - h;
              // far from it the steps are long, in it they are short
              float dt = in1 < -soft ? max(min((-in1 - soft * .6) * .42, 22. + t * .07 + max(h - 105., 0.)), 5. + t * .012) : 8. + t * .024;
              dt = min(dt * (.72 + .56 * j), max(t1 - t, .1));
              float m = smoothstep(-soft, soft, in1) * .075 * uThick, thin = haze(h + dot(d, p) / r * dt * .5) * uThick;
              vec3 light = hazy(s, to, h) * thin;
              if (m > 0.) {
                float sunward = near > 0. ? dot(textureLod(uFolds, u + us * 15., blur).gba, vec3(.35, .4, .25)) : grain; // is there more cloud toward the sun?
                float l = clamp(.5 + (heap.r - heap.g) * 8. + ((grain - sunward) * 3. + (grain - .5) * .5) * near, 0., 1.) * mix(.3, 1., smoothstep(-125., 25., h)) * mix(1., .55, smoothstep(0., 45., in1));
                light += (cloud(l, s) + uUnder * .7 * smoothstep(40., -120., h)) * m; thin += m;
              }
              float keep = exp(-thin * dt);
              sum += T * light * (1. - keep) / max(thin, 1e-7); float mine = T * (1. - exp(-m * dt)); seen += t * mine; much += mine; T *= keep; t += dt;
              if (T < .02) { T = 0.; break; }
              if (t >= t1 - .1) break;
            }
            gl_FragColor = vec4(sum, 1. - T);
            if (uKeep > 0.) {
              // the same place, where it was in the last picture
              vec4 q = uThen * vec4(cameraPosition + d * (much > .02 ? seen / much : 900.), 1.); vec2 u = q.xy / q.w * .5 + .5;
              if (q.w > 0. && min(u.x, u.y) > 0. && max(u.x, u.y) < 1.) { vec4 then = texture2D(uWas, u); gl_FragColor = mix(gl_FragColor, then, uKeep * smoothstep(.6, .15, abs(then.a - gl_FragColor.a))); }
            }
          }`,
        defines: { STEPS: TOUCH_DEVICE ? 28 : 40 },
      }),
    );
    this.sheet.frustumCulled = false;
    const side = (side: THREE.Side, order: number) => {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(1, 72, 48),
        new THREE.ShaderMaterial({
          side,
          transparent: true,
          blending: THREE.CustomBlending,
          blendSrc: THREE.OneFactor,
          blendDst: THREE.OneMinusSrcAlphaFactor,
          uniforms: this.show,
          vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
          fragmentShader: `uniform sampler2D uPage; uniform vec2 uSize;
            void main(){ vec2 u = gl_FragCoord.xy / uSize, p = .5 / vec2(textureSize(uPage, 0)); gl_FragColor = .25 * (texture2D(uPage, u + p * vec2(-1., -.4)) + texture2D(uPage, u + p * vec2(1., .4)) + texture2D(uPage, u + p * vec2(-.4, 1.)) + texture2D(uPage, u + p * vec2(.4, -1.))); }`,
        }),
      );
      m.renderOrder = order;
      this.root.add(m);
      return m;
    };
    this.inner = side(THREE.FrontSide, 1.5);
    this.outer = side(THREE.BackSide, 1.6);
  }
  update(w: Weather, near: number, high: number, turn: number) {
    this.root.visible = near > 0.001;
    if (!this.root.visible) return;
    const { orb } = w,
      ground = orb.R - w.sunk * near;
    this.own.uTop.value = w.top * 1.25;
    this.own.uFloor.value = ground;
    this.own.uTurn.value = turn;
    this.own.uRise.value = smooth(w.top * 3.2, w.top * 1.1, high);
    this.root.position.copy(orb.at);
    this.inner.scale.setScalar(Math.max(orb.R - 92, ground + 2));
    this.outer.scale.setScalar(orb.R + w.top * 1.25);
  }
  /** Before the picture: the same view, small. */
  paint(gl: THREE.WebGLRenderer, camera: THREE.Camera, size: THREE.Vector2) {
    if (!this.root.visible) return;
    this.show.uSize.value.copy(size);
    const k = TOUCH_DEVICE ? 0.28 : 0.42,
      w = Math.max(4, Math.round(size.x * k)),
      h = Math.max(4, Math.round(size.y * k)),
      { own, from } = this,
      [last, next] = this.pages,
      same = last.width === w && last.height === h && from.distanceTo(camera.position) < 40;
    next.setSize(w, h);
    own.uWas.value = last.texture;
    own.uKeep.value = same ? 0.82 : 0;
    own.uDice.value = (this.turns++ * 0.618034) % 1;
    own.uFar.value.copy(camera.projectionMatrixInverse);
    own.uWay.value.copy(camera.matrixWorld);
    this.flat.position.copy(from.copy(camera.position)); // only for what the shaders are told of the lens
    this.flat.updateMatrixWorld();
    const was = gl.getRenderTarget();
    gl.setRenderTarget(next);
    gl.render(this.sheet, this.flat);
    gl.setRenderTarget(was);
    own.uThen.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.show.uPage.value = next.texture;
    this.pages = [next, last];
  }
}

export class Airs {
  readonly root = new THREE.Group();
  /** How deep in a world's air the lens is, 0 to 1, and how hot the ship is from coming in fast. */
  deep = 0;
  heat = 0;
  /** What the sky behind everything takes from that: its colour here, and how much of it. */
  readonly veil = { value: new THREE.Vector4() };
  /** How near the lens is to each world, from 0 to 1: what makes its ground sink and its clouds show. */
  readonly near: number[];
  readonly volume: Volume;
  private readonly glow = { uHeat: { value: 0 }, uTime: TIME, uFolds: { value: null as THREE.Texture | null } };
  private readonly shell: THREE.Mesh;
  private was = Infinity;
  private at: Weather;

  constructor(
    readonly weathers: readonly Weather[],
    heaps: THREE.Texture,
  ) {
    this.at = weathers[0];
    this.near = weathers.map(() => 0);
    const cloth = (this.glow.uFolds.value = folds());
    this.volume = new Volume(heaps, cloth);
    this.root.add(this.volume.root);
    this.shell = this.bow();
    this.root.add(this.shell);
  }
  /** Air that glows where the ship pushes into it. */
  private bow() {
    const line = Array.from({ length: 15 }, (_, i) => new THREE.Vector2(Math.sqrt(i / 14), 6 - 13 * (i / 14) ** 1.3)),
      m = new THREE.Mesh(
        new THREE.LatheGeometry(line, 36).rotateX(Math.PI / 2).scale(7.4, 2.7, 1),
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: this.glow,
          vertexShader: 'varying vec2 vU; varying float vF; void main(){ vU = uv; vec4 m = modelViewMatrix * vec4(position, 1.); vF = abs(dot(normalize(normalMatrix * normal), normalize(m.xyz))); gl_Position = projectionMatrix * m; }',
          fragmentShader: /* glsl */ `
            varying vec2 vU; varying float vF; uniform float uHeat, uTime; uniform sampler2D uFolds;
            void main(){
              float u = vU.x, y = vU.y, n = texture2D(uFolds, vec2(u * 2., y * .5 - uTime * 1.9)).g * .6 + texture2D(uFolds, vec2(u * 3., y * .8 - uTime * 3.1)).b * .4;
              float k = pow(1. - vF, 1.6) * smoothstep(1., .3, y) * smoothstep(.0, .1, y) * .5 * smoothstep(.25, .75, n + .35 * uHeat);
              gl_FragColor = vec4(mix(vec3(2.4, .5, .12), vec3(3., 1.7, .7), n * smoothstep(.6, .1, y)) * k * uHeat, 1.);
            }`,
        }),
      );
    m.frustumCulled = false;
    m.renderOrder = 4;
    return m;
  }
  /** True for the moment the ship meets a world's air at speed. */
  update(dt: number, lens: THREE.Vector3, ship: THREE.Vector3, vel: THREE.Vector3, up: THREE.Vector3) {
    let best = Infinity;
    this.weathers.forEach((w, i) => {
      const high = lens.distanceTo(w.orb.at) - w.orb.R;
      this.near[i] = smooth(900, 330, high);
      if (high / w.top < best) {
        best = high / w.top;
        this.at = w;
      }
    });
    const w = this.at,
      s = _a.subVectors(lens, w.orb.at).normalize().dot(SUN),
      day = smooth(-0.25, 0.25, s);
    this.deep = smooth(1, 0.12, best);
    const i = this.weathers.indexOf(w);
    AIR.uAt.value.set(w.orb.at.x, w.orb.at.y, w.orb.at.z, w.orb.R);
    AIR.uThick.value = this.near[i];
    this.volume.update(w, this.near[i], best * w.top, i * 2);
    for (const [k, v] of [['uLit', w.lit], ['uShade', w.shade], ['uNight', w.night], ['uAir', w.air], ['uDusk', w.dusk], ['uUnder', w.under ?? [0, 0, 0]]] as const) AIR[k].value.set(...v);
    const low = smooth(0.4, 0, Math.abs(s)) * 0.7;
    this.veil.value.set(0, 0, 0, this.deep * (0.38 + 0.32 * day));
    [w.air, w.dusk].forEach((c, i) => {
      const k = (i ? low : 1 - low) * day * 0.1 * this.deep;
      this.veil.value.x += c[0] * k;
      this.veil.value.y += c[1] * k;
      this.veil.value.z += c[2] * k;
    });
    for (const [j, k] of (['x', 'y', 'z'] as const).entries()) this.veil.value[k] += (w.under?.[j] ?? 0) * 0.4 * this.deep;
    // hot where the air begins, and only at speed; it cools a little after
    const high = ship.distanceTo(w.orb.at) - w.orb.R,
      speed = vel.length(),
      to = smooth(w.top * 1.25, w.top * 0.8, high) * smooth(w.top * 0.3, w.top * 0.62, high) * smooth(60, 130, speed),
      met = this.was >= w.top && high < w.top && speed > 60;
    this.was = high;
    this.heat = damp(this.heat, to, to > this.heat ? 6 : 2.2, dt);
    this.glow.uHeat.value = clamp(this.heat * 1.1, 0, 1);
    this.shell.visible = this.heat > 0.02;
    if (this.shell.visible) {
      this.shell.position.copy(ship);
      _a.copy(vel).normalize();
      _x.crossVectors(up, _a).normalize();
      this.shell.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y.crossVectors(_a, _x), _a));
    }
    return met;
  }
  begin() {
    this.was = 0;
    this.heat = this.deep = 0;
  }
}
const _a = V(),
  _x = V(),
  _y = V(),
  _m = new THREE.Matrix4();
