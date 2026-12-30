/* SKYHENGE GUARDIANS / ripple.ts
   Broken air: a ball of it that has come apart into pieces. It has no surface of its own, and all that shows is what each piece does to the
   view behind it, so it looks the same thing from every side. The rift the fox is caught in is one (rift.ts), and so is the
   portal it leaves behind (crack.ts). They differ in what is to be seen inside, which each says in a bit of shader of its own. */
import * as THREE from 'three';
import { seeded } from './config';
import { TIME } from './textures';

const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Seconds until the last of one that broke is gone. */
export const FALL = 2.4;
/** Seconds from one wave to the next. */
const BEAT = 3.6;
/** One ball of pieces: how far out, how finely it is cut, how many are gone, and how rough it is. */
export type Shell = readonly [r: number, cut: number, gone: number, rough: number];

/** The pieces: balls of them, one in the other, broken all over, with holes where some are gone. */
const pieces = (R: number, shells: readonly Shell[]) => {
  const q = seeded(41),
    at: number[] = [],
    mid: number[] = [],
    flat: number[] = [],
    seed: number[] = [],
    edge: number[] = [],
    piece = (pts: THREE.Vector3[], loose: number) => {
      const c = pts.reduce((a, p) => a.addScaledVector(p, 1 / pts.length), new THREE.Vector3()),
        n = new THREE.Vector3().crossVectors(pts[1].clone().sub(pts[0]), pts[2].clone().sub(pts[0])).normalize(),
        s = [q(), q(), q(), loose],
        // how far the middle is from the nearest side, which is where the cut edge is measured from
        deep = Math.min(...pts.map((p, i) => {
          const e = pts[(i + 1) % pts.length].clone().sub(p);
          return c.clone().sub(p).cross(e).length() / Math.max(0.01, e.length());
        })), // prettier-ignore
        put = (p: THREE.Vector3, k: number) => {
          at.push(p.x, p.y, p.z);
          mid.push(c.x, c.y, c.z);
          flat.push(n.x, n.y, n.z);
          seed.push(...s);
          edge.push(k);
        };
      pts.forEach((p, i) => (put(c, deep), put(p, 0), put(pts[(i + 1) % pts.length], 0)));
    };
  for (const [r, cut, gone, rough] of shells) {
    const ball = new THREE.IcosahedronGeometry(1, cut).getAttribute('position'),
      moved = new Map<string, THREE.Vector3>(),
      // corners that were one stay one, wherever they are pushed to
      corner = (i: number) => {
        const p = new THREE.Vector3().fromBufferAttribute(ball, i),
          k = p.toArray().map(v => v.toFixed(3)).join(); // prettier-ignore
        let m = moved.get(k);
        if (!m) {
          m = p.add(new THREE.Vector3(q() - 0.5, q() - 0.5, q() - 0.5).multiplyScalar(rough * 1.6)).multiplyScalar(R * r * (1 + rough * (q() - 0.5)));
          moved.set(k, m);
        }
        return m.clone();
      };
    for (let i = 0; i < ball.count; i += 3) {
      const pts = [corner(i), corner(i + 1), corner(i + 2)];
      if (q() < gone) continue;
      piece(pts, q() < 0.25 ? 0.3 + 0.5 * q() : 0.15 * q());
    }
  }
  // splinters that have come away
  for (let i = 0; i < 22; i++) {
    const c = new THREE.Vector3(q() - 0.5, q() - 0.5, q() - 0.5).normalize().multiplyScalar(R * (1.12 + 0.4 * q())),
      s = R * (0.04 + 0.09 * q()),
      spike = () => new THREE.Vector3(q() - 0.5, q() - 0.5, q() - 0.5).multiplyScalar(s * 2).add(c);
    piece([spike(), spike(), spike()], 0.6 + 0.4 * q());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('aMid', new THREE.Float32BufferAttribute(mid, 3));
  g.setAttribute('aFlat', new THREE.Float32BufferAttribute(flat, 3));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 4));
  g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), R * 5);
  return g;
};

/** What both the air round it and the pieces do to the view: how far it is pushed aside, in metres across and up, at the middle's distance. */
const BEND = /* glsl */ `
  uniform sampler2D uBack;
  uniform vec3 uMid, uAcross, uUp;
  uniform vec4 uScreen; // one over its size, then how much of its width and height a metre is
  uniform float uTime, uGone, uWhole, uNear, uR, uCalm;
  varying vec3 vW;
  // where the line of sight passes the middle
  vec2 past(){
    vec3 d = vW - cameraPosition, v = normalize(d), p = cameraPosition + v * dot(uMid - cameraPosition, v) - uMid;
    return vec2(dot(p, uAcross), dot(p, uUp));
  }
  // the wave going out: x is how strong it is here, y its slope
  vec2 wave(float r){
    float t = fract(uTime / ${BEAT.toFixed(1)}), w = (r - t * uR * 2.) / (uR * .16), g = exp(-w * w) * (1. - t) * smoothstep(0., .08, t);
    if (uGone >= 0.) { // and the one it goes out with
      w = (r - uGone * uR * 4.5) / (uR * .3);
      g = g * exp(-uGone * 6.) + 3.5 * exp(-w * w) * exp(-uGone * 2.6);
    }
    return vec2(g, g * w);
  }
  vec2 bend(vec2 b){
    float r = max(length(b), .01), in_ = smoothstep(1.5 * uR, .25 * uR, r);
    vec2 d = b / r;
    float rings = sin(r * 1.5 - uTime * 2.6 + 1.2 * sin(atan(b.y, b.x) * 3. + uTime * .4)) * in_ * .42;
    return (d * (rings * uCalm - .16 * r * in_) * uWhole + d * wave(r).y * 2.2 * uCalm) * uNear;
  }
  vec3 back(vec2 uv){ return min(texture2D(uBack, clamp(uv, uScreen.xy, 1. - uScreen.xy)).rgb, 40.); }
  // the view that much aside, with its light split by a part of it
  vec3 behind(vec2 off, float split){
    vec2 uv = gl_FragCoord.xy * uScreen.xy, o = off * uScreen.zw;
    if (split <= 0.) return back(uv + o);
    return vec3(back(uv + o * (1. - split)).r, back(uv + o).g, back(uv + o * (1. + split)).b);
  }
`;

export class Ripple {
  readonly group = new THREE.Group();
  protected readonly uniforms;
  private readonly air: THREE.Mesh;
  private readonly bits: THREE.Mesh;

  constructor(
    readonly R: number,
    shells: readonly Shell[],
    /** What is to be seen inside, in shader. `b` is where that is, in metres from the middle.
          vec2 aside(b)            how much further the view behind it is pushed there
          float leans(b)           how much of a view of its own a piece has there
          vec4 inside(o, b, seed)  what is in there, `o` aside, and how much it hides of what is behind it. `seed` is a piece's own four numbers, or all below 0 for the air
        What it needs beyond that goes into `uniforms`. */
    within: string,
  ) {
    const uniforms = (this.uniforms = {
        uTime: TIME,
        // seconds since it broke, or below 0
        uGone: { value: -1 },
        // how far its pieces are on their way out, in seconds
        uAway: { value: 0 },
        uWhole: { value: 1 },
        // how much of it there is to be seen from where you are
        uNear: { value: 0 },
        uR: { value: R },
        uCalm: { value: CALM ? 0.35 : 1 },
        uWay: { value: new THREE.Vector3() },
        uMid: { value: this.group.position },
        uAcross: { value: new THREE.Vector3(1, 0, 0) },
        uUp: { value: new THREE.Vector3(0, 1, 0) },
        uScreen: { value: new THREE.Vector4(1, 1, 0, 0) },
        uBack: { value: null as THREE.Texture | null },
      }),
      // seen through, so that it is drawn when all that is behind it has been
      airy = { uniforms, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide } as const,
      sheet = new THREE.PlaneGeometry(2, 2);
    sheet.boundingSphere = new THREE.Sphere(new THREE.Vector3(), R * 5);
    // the air round it: a sheet that always faces you, and only bends what is behind
    this.air = new THREE.Mesh(sheet, new THREE.ShaderMaterial({
      ...airy,
      depthWrite: false,
      vertexShader: /* glsl */ `
        uniform vec3 uMid, uAcross, uUp;
        uniform float uR, uGone;
        varying vec3 vW;
        varying vec2 vQ;
        void main(){
          vQ = position.xy;
          // held out on the near side, where the ground it is sunk in doesn't cut across it, and that much smaller
          vec3 to = cameraPosition - uMid;
          float d = length(to), near = min(uR * .9, d * .6);
          vW = uMid + to / d * near + (uAcross * position.x + uUp * position.y) * uR * (uGone < 0. ? 1.9 : 4.5) * (1. - near / d);
          gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
        }
      `,
      fragmentShader: /* glsl */ `
        ${BEND}
        ${within}
        varying vec2 vQ;
        void main(){
          // nothing is bent any more where the sheet ends, or close by you would see its corners
          float ebb = smoothstep(1., .72, length(vQ));
          vec2 b = past(), o = bend(b) * ebb, far = aside(b) * ebb; // pushed far aside, light is split by less of it, or whatever flies in front smears into rainbows
          vec4 f = inside(o, b, vec4(-1.)) * ebb;
          gl_FragColor = uNear > 0. ? vec4(behind(o + far, .22 / (1. + .5 * length(far))) * (1. - f.a) + f.rgb, 1.) : f;
        }
      `,
    })); // prettier-ignore
    this.bits = new THREE.Mesh(pieces(R, shells), new THREE.ShaderMaterial({
      ...airy,
      vertexShader: /* glsl */ `
        attribute vec3 aMid, aFlat;
        attribute vec4 aSeed; // three of chance, and how loose it hangs
        attribute float aEdge;
        uniform float uTime, uAway, uR;
        uniform vec3 uWay;
        varying vec3 vW;
        varying float vE;
        flat varying vec3 vN, vC;
        flat varying vec4 vS;
        vec3 turned(vec3 v, vec3 k, float a){ float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1. - c); }
        void main(){
          vec3 axis = normalize(aSeed.xyz - .5 + 1e-3), out_ = normalize(aMid);
          float t = uAway, loose = aSeed.w;
          float a = (.05 + .5 * loose) * sin(uTime * (.4 + .4 * aSeed.y) + aSeed.x * 40.) + t * (3. + 8. * aSeed.y);
          vec3 p = turned(position - aMid, axis, a) * (1. - smoothstep(${(FALL * 0.35).toFixed(2)}, ${FALL.toFixed(2)}, t));
          vec3 m = aMid + out_ * loose * (1. + .6 * sin(uTime * .6 + aSeed.y * 30.));
          // broken: thrown out from the middle and on the way you were going, slowing
          vec3 v = out_ * (6. + 16. * aSeed.x) + uWay * (6. + 30. * aSeed.y) + (aSeed.xyz - .5) * 8.;
          m += v * (1. - exp(-1.6 * t)) / 1.6;
          m.y -= 3. * t * t;
          vec4 w = modelMatrix * vec4(m + p, 1.);
          vW = w.xyz;
          vC = (modelMatrix * vec4(m, 1.)).xyz;
          vE = aEdge;
          vS = aSeed;
          vN = turned(aFlat, axis, a);
          gl_Position = projectionMatrix * viewMatrix * w;
        }
      `,
      fragmentShader: /* glsl */ `
        ${BEND}
        ${within}
        varying float vE;
        flat varying vec3 vN, vC;
        flat varying vec4 vS;
        void main(){
          vec2 b = past(), n = vec2(dot(vN, uAcross), dot(vN, uUp)), o = bend(b);
          float r = length(b), hit = min(wave(r).x, 1.1), rim = smoothstep(.16, .05, vE), show = uNear * (1. - smoothstep(1., ${FALL.toFixed(1)}, uGone));
          // each piece has its own bit of the view, as far aside as it leans; and some have it the other way round
          vec2 lean = n * (vS.x < .5 ? -1. : 1.) * (.9 + 1.6 * vS.y);
          if (vS.z > .72) {
            vec3 c = vW - vC;
            vec2 d = vec2(dot(c, uAcross), dot(c, uUp)), k = normalize(n + 1e-3);
            lean -= 2. * dot(d, k) * k;
          }
          vec2 far = aside(b);
          lean *= leans(b);
          o += (lean + n * rim * .9) * show;
          vec3 c = behind(o + far, (.06 + .16 * rim) / (1. + .5 * length(far)));
          vec4 f = inside(o, b, vS);
          c = c * (1. - f.a) + f.rgb;
          c *= 1. + (vS.x - .5) * .14 * show;
          // light comes apart along the cuts: a trace of it always, and more where a piece stands edge on or the wave is just going by
          float skew = clamp(1. - abs(dot(vN, normalize(vW - cameraPosition))), 0., 1.), turn = vS.x * 6.28 + dot(vW, vec3(.3, .25, .3)) + uTime * .3;
          vec3 hue = .5 + .5 * cos(turn + vec3(0., 2.1, 4.2));
          // no cut is bright all the way along, and none brighter than the air it is in, or they would look drawn on
          float some = smoothstep(-.2, .9, sin(dot(vW - vC, vec3(1.3, .9, 1.1)) + vS.y * 20. + uTime * .5));
          c += hue * hue * show * (.25 + dot(c, vec3(.3, .5, .2))) * (rim * some * (.05 + .24 * pow(skew, 3.) + 1.1 * hit) + .08 * hit);
          gl_FragColor = vec4(c, 1.);
        }
      `,
    })); // prettier-ignore
    this.air.renderOrder = 7;
    this.bits.renderOrder = 8;
    this.air.onBeforeRender = (r, scene, camera) => this.look(r, scene, camera as THREE.PerspectiveCamera);
    this.group.add(this.air, this.bits);
    this.group.visible = false;
  }
  place(x: number, y: number, z: number) {
    this.group.position.set(x, y, z);
    this.group.updateMatrixWorld(true);
  }
  /** Whatever has to be done just before it is drawn, from where you are. */
  protected before(_r: THREE.WebGLRenderer, _world: THREE.Scene, _eye: THREE.Vector3, _far: number) {}
  /** Just before it is drawn: takes the picture as it is so far, which is all that is behind it. */
  private look(r: THREE.WebGLRenderer, world: THREE.Scene, camera: THREE.PerspectiveCamera) {
    const u = this.uniforms,
      target = r.getRenderTarget(),
      e = camera.matrixWorld.elements,
      far = _a.setFromMatrixPosition(camera.matrixWorld).distanceTo(this.group.position);
    if (!target) return;
    u.uAcross.value.set(e[0], e[1], e[2]).normalize();
    u.uUp.value.set(e[4], e[5], e[6]).normalize();
    const p = camera.projectionMatrix.elements,
      d = Math.max(far, 4);
    u.uScreen.value.set(1 / target.width, 1 / target.height, p[0] / d / 2, p[5] / d / 2);
    this.before(r, world, _a, far);
    if (!u.uNear.value) return; // too far off for the view behind it to be bent
    // The picture has several samples a point and can't be read while it is being drawn, so what there is of it is settled into its
    // plain copy, which is only wanted once the whole of it is done.
    const gl = r.getContext() as WebGL2RenderingContext,
      own = r.properties.get(target) as { __webglFramebuffer: WebGLFramebuffer; __webglMultisampledFramebuffer?: WebGLFramebuffer };
    if (own.__webglMultisampledFramebuffer) {
      r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, own.__webglMultisampledFramebuffer);
      r.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, own.__webglFramebuffer);
      gl.blitFramebuffer(0, 0, target.width, target.height, 0, 0, target.width, target.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      r.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, own.__webglMultisampledFramebuffer);
    }
    u.uBack.value = target.texture;
  }
  /** How much of it there is to be seen, 0 to 1. The pieces go with the bending; what is inside may show without. */
  protected set near(k: number) {
    this.uniforms.uNear.value = k;
    this.bits.visible = k > 0;
  }
}
const _a = new THREE.Vector3();
