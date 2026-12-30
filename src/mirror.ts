/* SKYHENGE GUARDIANS / mirror.ts
   The broken mirror. It lies in five pieces, one in each of the worlds once that is free, and in the glass is the fox's wood: one
   view of it, of which each piece has its part. Only when they have been found is the air over the fox's island broken (stray.ts). The five are cut out of one
   round, so that they fit.
   Which worlds they are and which a save has is in progress.ts. */
import * as THREE from 'three';
import { TAU, clamp, lerp, rand, seeded, smooth, wrapAngle } from './config';
import { Ripple } from './ripple';
import { TIME } from './textures';
import { GL_UNPACK, VISTAS } from './vistas';
import type { GameManager } from './main';
import type { PieceId } from './types';

type P = readonly [x: number, y: number];
/** Where the mirror was struck, in a round of 1. */
const STRUCK: P = [0.1, -0.06];
/** The five cracks from there to the rim: which way each ends up, and how far it strays to the side on its way there. */
const CRACKS: readonly (readonly [end: number, a: number, b: number])[] = [
  [0.3, 0.1, -0.05],
  [1.42, -0.09, 0.07],
  [2.62, 0.08, 0.1],
  [3.95, -0.07, 0.06],
  [5.22, 0.09, -0.08],
];
/** Which piece is whose, from the first crack on. */
const ORDER: readonly PieceId[] = ['starhenge', 'icehenge', 'wildhenge', 'stormhenge', 'sandhenge'];
/** One crack, from the middle to the rim. Two neighbours share it, which is what makes them fit. */
const crack = (i: number): P[] => {
  const [end, a, b] = CRACKS[i % 5],
    [x, y] = [Math.cos(end), Math.sin(end)],
    at = (k: number, off: number): P => [lerp(STRUCK[0], x, k) - y * off, lerp(STRUCK[1], y, k) + x * off];
  return [at(0.3, a), at(0.62, b), at(1, 0)];
};
/** The outline of a piece in the mirror, counter-clockwise. */
export const outline = (id: PieceId): P[] => {
  const i = ORDER.indexOf(id),
    from = CRACKS[i][0],
    to = CRACKS[(i + 1) % 5][0] + (i === 4 ? TAU : 0),
    n = Math.max(3, Math.round((to - from) / 0.16)),
    rim = Array.from({ length: n - 1 }, (_, k): P => {
      const a = lerp(from, to, (k + 1) / n);
      return [Math.cos(a), Math.sin(a)];
    });
  return [STRUCK, ...crack(i), ...rim, ...crack(i + 1).reverse()];
};
/** The middle of what an outline goes round. */
const middle = (o: readonly P[]): P => {
  let [x, y, area] = [0, 0, 0];
  o.forEach(([ax, ay], i) => {
    const [bx, by] = o[(i + 1) % o.length],
      k = ax * by - bx * ay;
    area += k;
    x += (ax + bx) * k;
    y += (ay + by) * k;
  });
  return [x / area / 3, y / area / 3];
};

/** The glass itself: thick, cut slantwise all round, and cracked again within, so that each part of it shows the world a little aside. In metres, `R` for the
    whole mirror, with its middle at 0. */
const glass = (id: PieceId, R: number) => {
  const edge = outline(id),
    mid = middle(edge),
    q = seeded(5150 + ORDER.indexOf(id)),
    rim = edge.map(([x, y]) => new THREE.Vector2(x - mid[0], y - mid[1]).multiplyScalar(R)),
    deep = R * 0.1,
    pos: number[] = [],
    part: number[] = [],
    line: number[] = [],
    side: number[] = [],
    tri = (p: readonly THREE.Vector3[], s: readonly number[], far: readonly (readonly number[])[], cut: number) => p.forEach((v, i) => (pos.push(v.x, v.y, v.z), part.push(...s), line.push(...far[i]), side.push(cut))),
    n = rim.length,
    inner = rim.map(p => p.clone().multiplyScalar(0.9)),
    // it has cracked again, not far from where the mirror was struck: one large part is left, and two small ones by that corner
    hub = rim[0].clone().multiplyScalar(0.3).add(new THREE.Vector2((q() - 0.5) * R * 0.12, (q() - 0.5) * R * 0.12)),
    starts = [0, 2, n - 2];
  for (const face of [1, -1]) {
    let own: number[] = [];
    for (let i = 0; i < n; i++) {
      if (starts.includes(i) || !own.length) own = [q(), q(), q()];
      const [a, b] = [inner[i], inner[(i + 1) % n]],
        first = starts.includes(i),
        last = starts.includes((i + 1) % n),
        z = face * deep * 0.5,
        v = [new THREE.Vector3(hub.x, hub.y, z), new THREE.Vector3(a.x, a.y, z), new THREE.Vector3(b.x, b.y, z)],
        // how far a corner is from the crack on either side of it, if there is one
          far = [[+!first, +!last], [+!first, 1], [1, +!last]];
      tri(face > 0 ? v : [v[0], v[2], v[1]], own, face > 0 ? far : [far[0], far[2], far[1]], 0);
      // the slanted cut round it
      const [c, d] = [rim[i], rim[(i + 1) % n]],
        w = [new THREE.Vector3(a.x, a.y, z), new THREE.Vector3(c.x, c.y, 0), new THREE.Vector3(d.x, d.y, 0), new THREE.Vector3(b.x, b.y, z)],
        s = [q(), q(), i / n];
      for (const k of [[0, 1, 2], [0, 2, 3]]) {
        const t = k.map(j => w[j]),
          f = k.map(j => [j === 0 || j === 3 ? 0 : 1, 1]);
        if (face < 0) t.reverse(), f.reverse();
        tri(t, s, f, 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aSpot', new THREE.Float32BufferAttribute(Array.from({ length: pos.length / 3 }, (_, i) => [pos[i * 3] / R + mid[0], pos[i * 3 + 1] / R + mid[1]]).flat(), 2));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 3));
  g.setAttribute('aLine', new THREE.Float32BufferAttribute(line, 2));
  g.setAttribute('aCut', new THREE.Float32BufferAttribute(side, 1));
  g.computeVertexNormals();
  return g;
};
/** How much of the view of the wood the whole mirror takes in, across. */
const TAKES = 0.8;
/** The fox's wood is behind the glass, each piece with its own part of one view. It is cut out of that where the piece was cut out of the mirror, so together they show all
    of it. What is far off moves behind what is near as you go round it. */
const pane = (page: THREE.Texture, uLit: { value: number }, uShown: { value: number }) =>
  new THREE.ShaderMaterial({
    transparent: true, // only to be drawn after the broken air round it, which would smear it
    uniforms: { uTime: TIME, uPage: { value: page }, uLit, uShown },
    vertexShader: /* glsl */ `
      attribute vec3 aPart; attribute vec2 aLine, aSpot; attribute float aCut;
      varying vec3 vN, vV; varying vec2 vQ, vL; flat varying vec3 vS; flat varying float vC; varying vec2 vTurn;
      void main(){
        vec4 p = modelViewMatrix * vec4(position, 1.);
        // where whoever looks is, from the piece's own side
        vec3 at = normalize((inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - position);
        vTurn = at.xy / max(abs(at.z), .35);
        vQ = aSpot; vN = normalMatrix * normal; vV = p.xyz; vL = aLine; vS = aPart; vC = aCut;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */ `
      precision highp sampler2DArray;
      ${GL_UNPACK}
      uniform sampler2DArray uPage; uniform float uTime, uLit, uShown;
      varying vec3 vN, vV; varying vec2 vQ, vL, vTurn; flat varying vec3 vS; flat varying float vC;
      vec4 page(vec2 uv, float by){ return texture(uPage, vec3(uv, ${VISTAS.indexOf('wood')}.), by); }
      void main(){
        vec3 n = normalize(vN), v = normalize(vV);
        float skew = clamp(1. - abs(dot(n, v)), 0., 1.), t = uTime;
        // the parts it cracked into again each show it a very little aside
        vec2 look = .5 + vQ * ${(TAKES / 2).toFixed(3)} + (vS.xy - .5) * .02 * (1. - vC), far = -clamp(vTurn, -1.5, 1.5) * .05;
        look += far * (1. - page(look, 3.).a);
        vec3 hue = .5 + .5 * cos(vS.z * 6.28 + dot(vQ, vec2(5.1, 4.3)) + skew * 5. + t * .25 + vec3(0., 2.1, 4.2)), c;
        if (vC < .5) {
          vec2 split = vec2(.0012, .0006);
          c = vec3(lit(page(look + split, -.4).rgb).r, lit(page(look, -.4).rgb).g, lit(page(look - split, -.4).rgb).b);
        } else c = lit(page(look + n.xy * .06, 3.).rgb);
        // it is night over there: what is dark is lifted, or it would be a black hole
        float lum = dot(c, vec3(.3, .55, .15));
        c = max(mix(vec3(lum), c, 1.2), 0.) * (1.0 * pow(lum + .004, .92) / (lum + .05)) / (1. + .5 * max(lum - .5, 0.)) + vec3(.02, .008, .03);
        c = mix(vec3(.30, .13, .34), c, uShown);
        if (vC < .5) {
          vec2 w = fwidth(vL) + 1e-5, on = 1. - smoothstep(w * .5, w * 2., vL);
          float crack = max(on.x, on.y), by = exp(-min(vL.x, vL.y) * 14.);
          c *= 1. - .3 * by;
          c += hue * hue * (.8 * crack + .05 * by) + .3 * pow(skew, 5.) * hue;
          // a gleam goes over it now and then, as over any glass that turns
          float gleam = exp(-pow((dot(vQ, vec2(.8, .6)) + 2.6 - 5.2 * fract(t * .13)) * 7., 2.));
          c += vec3(.55, .6, .7) * gleam * .3;
        } else c = c * .5 + hue * hue * (.12 + .9 * pow(clamp(vL.x, 0., 1.), 5.) + .3 * pow(skew, 2.)); // light comes apart in the cut round it
        gl_FragColor = vec4(c * uLit, 1.);
      }`,
  });

/** The air round a piece is a little broken, as it is over the fox's island: rings in it, and splinters that show the view behind them aside. */
class Air extends Ripple {
  constructor(R: number) {
    super(R, [[0.98, 1, 0.74, 0.5]], 'vec2 aside(vec2 b){ return vec2(0.); } float leans(vec2 b){ return .7; } vec4 inside(vec2 o, vec2 b, vec4 seed){ return vec4(0.); }'); // prettier-ignore
    this.uniforms.uCalm.value *= 0.4;
    this.group.traverse(o => o instanceof THREE.Mesh && ((o.material as THREE.Material).depthWrite = false)); // the glass is drawn over it
  }
  /** Seconds since it broke, or below 0. */
  set gone(t: number) {
    this.uniforms.uGone.value = t;
    this.uniforms.uAway.value = Math.max(0, t);
    this.uniforms.uWhole.value = Math.exp(-5 * Math.max(0, t));
  }
  set way(v: THREE.Vector3) {
    this.uniforms.uWay.value.copy(v);
  }
  show(k: number) {
    this.near = k;
    this.group.visible = k > 0;
  }
}

/** The whole mirror would be this large, half across, in metres. */
export const MIRROR = 10;
const NEAR = 13, // metres at which a ship has it
  AIR = 6.4,
  /** In seconds: it comes to the ship, is there to be looked at, and goes in. */
  COME = 0.7,
  HOLD = 2.3,
  DONE = 2.9;

export class Fragment {
  readonly group = new THREE.Group();
  private readonly body: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly air = new Air(AIR);
  private readonly rays: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly uLit = { value: 1 };
  /** How much light it throws about it. That goes out when it is taken. */
  readonly uGlow = { value: 1 };
  /** Whether the view in it is painted yet, 0 to 1. */
  private readonly uShown = { value: 0 };
  private readonly home = new THREE.Vector3();
  private there = false;
  /** Seconds since a ship came to it, or below 0. */
  private t = -1;
  private clock = 0;
  private readonly from = new THREE.Vector3();
  private readonly spin = new THREE.Quaternion();
  /** A ship has it. Told at once, whatever becomes of the ship while it comes. */
  onTake: () => void = () => {};

  constructor(
    id: PieceId,
    private readonly game: GameManager,
  ) {
    this.body = new THREE.Mesh(glass(id, MIRROR), pane(game.home.portals.page, this.uLit, this.uShown));
    this.body.frustumCulled = false; // it goes with the ship
    this.body.renderOrder = 9;
    this.rays = new THREE.Mesh(shafts(), beams(this.uGlow));
    this.rays.frustumCulled = false;
    this.group.add(this.body, this.rays);
    this.group.visible = false;
    game.scene.add(this.group, this.air.group);
  }
  get taken() {
    return !this.there;
  }
  get at() {
    return this.home;
  }
  /** Hangs it up, facing `turn`, or not, if this save has it. */
  set(on: boolean, x: number, y: number, z: number, turn = 0) {
    this.there = on;
    this.t = -1;
    this.home.set(x, y, z);
    this.group.position.copy(this.home);
    this.group.scale.setScalar(1);
    this.group.rotation.set(0, turn, 0);
    this.body.quaternion.identity();
    this.air.place(x, y, z);
    this.air.gone = -1;
    this.air.show(0);
    this.uLit.value = this.uGlow.value = 1;
    this.body.material.depthTest = true;
    this.group.visible = false;
  }
  clear() {
    this.set(false, 0, -1e4, 0);
  }
  update(dt: number, playing: boolean) {
    if (!this.there) return;
    const { game, group: g, body, air, home } = this,
      k = game.skiff,
      far = home.distanceTo(k.pos);
    this.clock += dt;
    if (far < 700 && game.home.portals.bring('wood')) this.uShown.value = Math.min(1, this.uShown.value + dt);
    if (this.t < 0) {
      g.visible = far < 700;
      air.show(smooth(210, 90, far));
      // it turns after whoever is near, so that it is never seen edge on for long, and sways
      if (far < 220) g.rotation.y += wrapAngle(Math.atan2(k.pos.x - home.x, k.pos.z - home.z) - g.rotation.y) * (1 - Math.exp(-1.3 * dt));
      const c = this.clock;
      body.rotation.set(0.1 * Math.sin(c * 0.53), 0.5 * Math.sin(c * 0.37) + 0.2 * Math.sin(c * 0.91), 0.12 * Math.sin(c * 0.43 + 1), 'YXZ');
      g.position.copy(home).y += 0.7 * Math.sin(c * 0.8);
      this.rays.rotation.set(0, c * 0.07, 0.2 * Math.sin(c * 0.11));
      // leaves of that wood come out of it
      if (far < 240 && Math.random() < dt * 9) game.fx.spark(g.position.x + rand(-2.4, 2.4), g.position.y + rand(-3, 2), g.position.z + rand(-1, 1), rand(-2.5, 2.5), rand(-1.6, 0.4), rand(-2.5, 2.5), rand(1.6, 3), rand(0.1, 0.2), rand(1.5, 2.2), rand(0.25, 0.6), 0.1, 1.2, 0.7);
      if (!playing || k.dead || far > NEAR + 2) return;
      this.t = 0;
      air.way = _a.copy(k.vel).normalize();
      this.spin.copy(game.camera.quaternion);
      this.from.subVectors(g.position, k.view).applyQuaternion(_q.copy(this.spin).invert());
      this.turn.copy(body.quaternion).premultiply(g.quaternion);
      g.quaternion.identity();
      body.material.depthTest = false; // whoever flies on into a wall still gets to look at it
      this.onTake();
      game.audio.riftBreak(home.x, home.z);
      game.rig.punch(6);
      game.hitstop = 0.05;
      return;
    }
    const was = this.t,
      t = (this.t += dt);
    air.gone = t;
    air.show(t < 2.2 ? 1 : 0);
    this.spin.slerp(game.camera.quaternion, 1 - Math.exp(-9 * dt));
    // up before the ship, facing whoever flies it, and then down into it
    const come = smooth(0, COME, t),
      go = smooth(HOLD, DONE, t);
    _a.copy(this.from).lerp(_b.set(0, 5.4 + 0.2 * Math.sin(t * 3), -3), come * (2 - come));
    _a.lerp(_b.set(0, 0.2, 0.2), go * go);
    _a.y += 2.2 * Math.sin(Math.PI * go) * (1 - go);
    g.position.copy(_a).applyQuaternion(this.spin).add(k.view);
    g.scale.setScalar(lerp(1, 0.38, come) * (1 - 0.9 * go));
    body.quaternion.copy(this.turn).slerp(_q.copy(this.spin).multiply(_r.setFromEuler(_e.set(0.1 * Math.sin(t * 2), 0.32 * Math.sin(t * 1.9 - 0.6) + go * 5, 0.06))), come);
    this.uLit.value = 1 + 0.35 * Math.sin(Math.PI * clamp(t / COME, 0, 1)) + 1.2 * go;
    this.uGlow.value = smooth(1.6, 0.2, t);
    k.soak([0.75, 0.85, 1], 0.3 * go);
    if (Math.random() < dt * 50) {
      const a = rand(TAU),
        r = 2.4 * (1 - go);
      _a.set(Math.cos(a) * r, Math.sin(a) * r, 0).applyQuaternion(this.spin).add(g.position);
      const h = Math.random() * TAU;
      game.fx.spark(_a.x, _a.y, _a.z, k.vel.x * 0.96, k.vel.y * 0.96 - 1, k.vel.z * 0.96, rand(0.3, 0.7), rand(0.05, 0.12), 1.6 + Math.cos(h), 1.6 + Math.cos(h - 2.1), 1.8 + Math.cos(h - 4.2), 0, 0.4);
    }
    if (was < DONE && t >= DONE) {
      this.there = false;
      g.visible = false;
      air.show(0);
      const { x, y, z } = k.view;
      k.soak([0.8, 0.9, 1.1], 1);
      k.jolt(0.8);
      game.rig.punch(8);
      game.audio.wakeSkin(true);
      game.fx.flash(x, y, z, 5, 0.25, 1.3, 1.4, 1.8);
      for (let i = 0; i < 48; i++) {
        const h = (i / 48) * TAU,
          v = _a.set(Math.cos(h), Math.sin(h), rand(-0.3, 0.3)).applyQuaternion(this.spin).multiplyScalar(rand(12, 26));
        game.fx.spark(x, y, z, k.vel.x + v.x, k.vel.y + v.y, k.vel.z + v.z, rand(0.4, 0.9), rand(0.06, 0.17), 1.7 + 1.5 * Math.cos(h), 1.7 + 1.5 * Math.cos(h - 2.1), 1.8 + 1.5 * Math.cos(h - 4.2), 0, 2);
      }
    }
  }
  private readonly turn = new THREE.Quaternion();
}

/** Thin sheets of split light that stand out from it on all sides, as from cut glass in the sun. */
const shafts = () => {
  const q = seeded(77),
    pos: number[] = [],
    at: number[] = [];
  for (let i = 0; i < 9; i++) {
    const d = new THREE.Vector3(q() - 0.5, (q() - 0.45) * 0.7, q() - 0.5).normalize(),
      s = new THREE.Vector3(q() - 0.5, q() - 0.5, q() - 0.5).cross(d).normalize(),
      long = 16 + q() * 15,
      wide = 0.05 + q() * 0.07,
      own = q(),
      put = (u: number, v: number) => {
        const p = d.clone().multiplyScalar(2 + u * long).addScaledVector(s, v * (0.4 + u * long * wide));
        pos.push(p.x, p.y, p.z);
        at.push(u, v, own);
      };
    for (const [u, v] of [[0, -1], [1, -1], [1, 1], [0, -1], [1, 1], [0, 1]]) put(u, v);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 3));
  return g;
};
const beams = (uLit: { value: number }) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: TIME, uLit },
    vertexShader: 'attribute vec3 aAt; varying vec3 vA; varying float vD; void main(){ vA = aAt; vec4 p = modelViewMatrix * vec4(position, 1.); vD = -p.z; gl_Position = projectionMatrix * p; }',
    fragmentShader: /* glsl */ `
      varying vec3 vA; varying float vD; uniform float uTime, uLit;
      void main(){
        float far = clamp(vA.x, 0., 1.); // along the rim of a sheet seen edge on it can come in far outside
        float k = pow(1. - far, 1.7) * smoothstep(0., .05, far) * smoothstep(1., .5, abs(vA.y)) * (.5 + .5 * sin(uTime * .5 + vA.z * 40.)) * smoothstep(3., 14., vD);
        // it comes apart across its width
        vec3 c = .5 + .5 * cos(clamp(vA.y, -1., 1.) * 2.3 + vec3(-1.9, 0., 1.9));
        gl_FragColor = vec4(c * c * k * .34 * uLit, 1.);
      }`,
  });

const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _e = new THREE.Euler(),
  _q = new THREE.Quaternion(),
  _r = new THREE.Quaternion();
