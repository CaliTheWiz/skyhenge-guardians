/* SKYHENGE GUARDIANS / breaker.ts
   The great wave, let go. It was breaking when the sea froze (icewave.ts), and when the ice goes it breaks: a pipe of water as high as the stones of the ring comes up behind the
   ship, closes over it, and runs on ahead, falling in on itself from behind. Whoever is in it flies for two kilometres out to the reef, with the roof coming down after them.
   One sum gives all of it, for each place along the way and each angle about the middle of the hollow: the shader has the same one (`GL_CROSS`). Everything is told from `front`,
   which is how far along it has fallen in. */
import * as THREE from 'three';
import { clamp, damp, smooth } from './config';
import { START } from './icefield';
import { GL_AIRY, SEA } from './icelook';
import type { Air } from './icelook';
import type { PlayerSkiff } from './entities';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const D = Math.PI / 180,
  MID = 55,
  ROUND = 58,
  WIDE = 1.3,
  FOOT = -72 * D,
  /** How far ahead of where it has fallen in there is anything of it, how far behind, and how many rings of corners that takes. */
  AHEAD = 760,
  BEHIND = 130,
  ROWS = 110,
  IN = 40,
  OUT = 18;
export const RIDE = {
  /** Where it runs out, along the way. */
  end: 8150,
  /** How fast it runs, and takes along whoever is in it. */
  carry: 148,
  /** What the roof costs whoever it comes down on. */
  crash: 9,
} as const;
/** How far to the side the middle of it goes, past the stones of the ring. */
export const bend = (s: number) => smooth(5850, 6250, s) * smooth(8100, 7700, s) * 92 * Math.sin((s - 5850) / 265);
const GL_CROSS = /* glsl */ `
  uniform float uFront, uSide, uTime, uTall;
  float bend(float s){ return smoothstep(5850., 6250., s) * (1. - smoothstep(7700., 8100., s)) * 92. * sin((s - 5850.) / 265.); }
  // x is the size of it, y and z the middle of the hollow, w how far round its lip has come
  vec4 crossed(float s){
    float u = s - uFront, k = smoothstep(640., 240., u) * (1. - smoothstep(${(RIDE.end - 420).toFixed(1)}, ${RIDE.end.toFixed(1)}, s)) * uTall, fall = smoothstep(20., -110., u); k = .03 + .97 * k; k *= 1. - .72 * fall;
    float lip = mix(38., 196., smoothstep(.25, .95, k)) + (11. * sin(s * .021 + uTime * .9) + 6. * sin(s * .067 - uTime * 1.7)) * k + 46. * fall; return vec4(k, 150. * pow(1. - min(k, 1.), 1.3), ${MID.toFixed(1)} * k, lip * ${D.toFixed(7)});
  }
  float inner(vec4 c, float s, float a){ return c.x * (${ROUND.toFixed(1)} + 1.5 * sin(a * 7. + s * .05 - uTime * 2.2) + 2.2 * sin(a * 3. - s * .031 + uTime * 1.4)); }
  float outer(vec4 c, float s, float a){ float over = clamp((c.w - a) / max(c.w - 1.361, .2), 0., 1.), down = clamp((1.361 - a) / 1.361, 0., 2.2), t = (2. + 34. * pow(over, 1.35) + 80. * pow(down, 1.25)) * c.x; if (a < 0.) t = min(t, (c.z + 9.) / max(-sin(a), .02) - c.x * ${ROUND.toFixed(1)}); return c.x * ${ROUND.toFixed(1)} + max(t, 1.2) + 2.5 * c.x * sin(s * .09 + a * 4. + uTime * 3.); }
  vec3 skin3(float s, float j, float side){ vec4 c = crossed(s); float a = side > .5 ? mix(${FOOT.toFixed(4)}, c.w, j) : mix(c.w, ${FOOT.toFixed(4)}, j), r = side > .5 ? inner(c, s, a) : max(outer(c, s, a), inner(c, s, a) + 1.); return vec3(uSide + bend(s) + c.y + cos(a) * r * ${WIDE.toFixed(2)}, ${SEA.toFixed(1)} + c.z + sin(a) * r, ${START.toFixed(1)} - s); }
`;

export class Breaker {
  readonly root = new THREE.Group();
  /** How far along it has fallen in. */
  front = 0;
  /** How high it stands, of 1. */
  tall = 0;
  on = false;
  /** The ship is in it. */
  riding = false;
  t = 0;
  /** How far the ship is from where it has fallen in. */
  gap = 200;
  private spent = false;
  private side = 0;
  private wet = 0;
  private readonly u: Record<'uFront' | 'uSide' | 'uTall', { value: number }> = { uFront: { value: 0 }, uSide: { value: 0 }, uTall: { value: 0 } };
  /** Whoever swims in the water of it: where, and how much of that one sees through the wall. */
  readonly within = new THREE.Vector4();
  /** The ship touches its wall; the roof has come down on it; and it runs out. */
  onSkim: (at: THREE.Vector3, n: THREE.Vector3) => void = () => {};
  onCrash: () => void = () => {};
  onSurge: () => void = () => {};
  onOut: () => void = () => {};
  private surged = 0;
  /** How fast it runs. Nothing that a ship does in it changes that. */
  speed = 0;

  constructor(private readonly air: Air) {
    const pos: number[] = [],
      idx: number[] = [],
      n = IN + OUT + 2;
    for (let i = 0; i <= ROWS; i++)
      for (let j = 0; j < n; j++) {
        const inside = j <= IN;
        // (closer together where one is)
        pos.push(-BEHIND + (AHEAD + BEHIND) * (i / ROWS) ** 1.25, inside ? j / IN : ((j - IN - 1) / OUT) ** 1.15, inside ? 1 : 0);
      }
    for (let i = 0; i < ROWS; i++)
      for (let j = 0; j < n - 1; j++) {
        const a = i * n + j,
          b = a + n;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    // (from in there its outer side is drawn first, as that is what is seen through the inner one)
    const far = idx.filter((_, k) => idx[k - (k % 6)] % n > IN);
    const near = idx.filter((_, k) => idx[k - (k % 6)] % n <= IN);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex([...far, ...near]);
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        transparent: true,
        uniforms: { ...this.air.u, ...this.u, uIn: { value: this.within } },
        vertexShader: /* glsl */ `
          ${GL_CROSS} varying vec3 vO, vN; varying vec4 vW;
          void main(){
            float s = uFront + position.x, j = position.y, i = position.z; vec3 p = skin3(s, j, i), a = skin3(s + 2., j, i) - p, b = skin3(s, min(j + .01, 1.), i) - skin3(s, max(j - .01, 0.), i); vN = normalize(cross(a, b)) * (i > .5 ? 1. : -1.); vO = p; vec4 c = crossed(s); vW = vec4(s, j, i, c.x);
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vO, vN; varying vec4 vW; ${GL_AIRY} uniform sampler2D uPage, uTilt; uniform float uTime, uFront; uniform vec4 uIn;
          // how near to what swims in the wall one looks past it: its body, and its arms behind that
          float past(vec3 d){ float m = 0.; for (int i = 0; i < 4; i++) { vec3 o = uIn.xyz + vec3(0., 0., -18. + 38. * float(i)) - cameraPosition; float along = dot(o, d); m = max(m, smoothstep(50. - 5. * float(i), 20., length(o - d * along)) * smoothstep(0., 30., along)); } return m; }
          void main(){
            vec3 N = normalize(vN), V = normalize(cameraPosition - vO); if (dot(N, V) < 0.) N = -N; float j = vW.y, in1 = vW.z, s = vW.x, u = s - uFront;
            // water that is drawn up the wall, in streaks, and runs back along it
            vec2 q = vec2(s * .010, j * 1.5 - uTime * .42); float st = texture2D(uPage, vec2(q.x * 1.6, q.y * .55)).r, fine = texture2D(uPage, vec2(q.x * 7., q.y * 1.3 - uTime * .12)).r, web = texture2D(uPage, vec2(s * .021, j * 2.6 - uTime * .9)).g;
            vec2 t = texture2D(uTilt, vec2(q.x * 3.1, q.y * .9)).xy - .5; N = normalize(N + (normalize(cross(N, vec3(0., 0., 1.)) + 1e-4) * t.y + vec3(0., 0., 1.) * t.x) * .55);
            float F = .03 + .97 * pow(1. - clamp(dot(N, V), 0., 1.), 5.), thin = smoothstep(.10, .95, j) * in1 + (1. - in1) * smoothstep(.9, .1, j), sunlit = pow(max(dot(-V, TOSUN), 0.), 3.);
            // the day comes through it, green below and gold where it is thin
            vec3 c = mix(vec3(.010, .17, .24), vec3(.06, .56, .56), thin * (.55 + .6 * st)) + vec3(.80, .66, .34) * sunlit * thin * (.35 + .75 * st) + vec3(.10, .30, .28) * smoothstep(.55, .8, fine) * (.4 + thin);
            vec3 R = reflect(-V, N); R.y = abs(R.y); c = mix(c, skyAt(R, 1.5), F * .7); c += vec3(1.5, 1.2, .8) * pow(max(dot(R, TOSUN), 0.), 60.) * .5;
            // foam: along the lip, in threads on the wall, at its foot, and all of it where it falls in
            float fall = smoothstep(46., -30., u + (st - .5) * 60.), lip = smoothstep(.90, 1., in1 > .5 ? j : 1. - j) , foot = smoothstep(.12, .0, in1 > .5 ? j : 1. - j); float foam = clamp(max(max(smoothstep(.30, .9, lip + (fine - .5) * 1.1) , fall * (.55 + .9 * fine)), max(web * smoothstep(.45, .65, st) * .22, smoothstep(.35, .8, foot + (fine - .5)))), 0., 1.);
            c = mix(c, vec3(.80, .92, .95) * (.62 + .5 * fine) + vec3(.35, .22, .08) * sunlit, foam); float a = mix(mix(.98, .86, thin * in1), 1., max(foam, F)); a *= smoothstep(.0, .06, vW.w);
            // it is seen through the water it swims in, a shade bluer, with threads of foam going by over it
            if (uIn.w > 0. && in1 > .5) { float m = past(-V) * uIn.w * (1. - fall); c = mix(c, mix(c * .8, vec3(.03, .30, .36), .4) + vec3(.5, .62, .6) * smoothstep(.62, .78, fine) * .5, m); a = mix(a, .30 + .5 * smoothstep(.62, .80, fine) + .5 * lip, m); }
            gl_FragColor = vec4(hazed(c, vO), a);
          }`,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = 3;
    this.root.add(m);
    this.root.visible = false;
  }
  /** It lets go, somewhere behind whoever it is after. */
  begin(front: number, side: number) {
    this.on = this.root.visible = true;
    this.riding = this.spent = false;
    this.front = front;
    this.side = side;
    this.t = this.surged = 0;
    this.tall = 1.74;
    this.gap = 9999;
  }
  reset() {
    this.on = this.root.visible = this.riding = this.spent = false;
  }
  /** The middle of the hollow at some place along the way, how large it is there, and how far round the lip has come. The same as `crossed`. */
  private cross(s: number) {
    const u = s - this.front,
      fall = smooth(20, -110, u);
    let k = smooth(640, 240, u) * (1 - smooth(RIDE.end - 420, RIDE.end, s)) * this.tall;
    k = (0.03 + 0.97 * k) * (1 - 0.72 * fall);
    _c.k = k;
    _c.x = this.side + bend(s) + 150 * (1 - Math.min(k, 1)) ** 1.3;
    _c.y = SEA + MID * k;
    _c.r = ROUND * k;
    _c.lip = (38 + 158 * smooth(0.25, 0.95, k) + 46 * fall) * D;
    return _c;
  }
  /** Where the middle of it is, `ahead` of the ship. */
  middle(s: number, to: THREE.Vector3) {
    const c = this.cross(s);
    return to.set(c.x, c.y, START - s);
  }
  /** Somewhere in the water of its wall, on the side where that is thick: `a` is how far round and `deep` how far in. */
  wall(s: number, a: number, deep: number, to: THREE.Vector3) {
    const c = this.cross(s);
    return to.set(c.x + Math.cos(a) * (c.r + deep * c.k) * WIDE, c.y + Math.sin(a) * (c.r + deep * c.k), START - s);
  }
  /** `going` is whether the ship is there to be carried. */
  update(dt: number, ship: PlayerSkiff, going: boolean) {
    if (!this.on) return;
    this.t += dt;
    const p = ship.pos,
      s = START - p.z;
    this.gap = s - this.front;
    if (this.spent) {
      // it runs out on the sand
      this.front += 60 * dt;
      this.tall = Math.max(0, this.tall - dt * 0.3);
      if (!this.tall) return this.reset();
    } else if (!this.riding) {
      // it comes up from behind, and round the ship
      this.side = damp(this.side, p.x, 2.2, dt);
      // (and faster than any ship, however that runs from it)
      this.front += Math.max(70, -ship.vel.z + 90, Math.min(420, (this.gap - 130) * 0.6)) * dt;
      // it comes from far off, and is higher out there than it is once it is over one
      this.tall = 0.94 + 0.8 * smooth(260, 1100, this.gap);
      if (this.gap < 190) {
        this.riding = true;
        this.speed = Math.max(60, -ship.vel.z);
      }
    } else {
      this.side = damp(this.side, 0, 0.35, dt);
      // it is never far behind, and now and then it makes a rush
      const rush = smooth(0, 0.6, this.surged) * 20;
      this.surged = Math.max(0, this.surged - dt);
      if (this.t > 8 && !this.surged && Math.sin(this.t * 0.62) > 0.97) {
        this.surged = 3.2;
        this.onSurge();
      }
      this.speed = damp(this.speed, RIDE.carry + rush, 1.5, dt);
      this.front += this.speed * dt;
      if (going) this.carry(dt, ship, s);
      if (s > RIDE.end - 130 || this.front > RIDE.end) {
        this.riding = false;
        this.spent = true;
        this.onOut();
      }
    }
    this.u.uFront.value = this.front;
    this.u.uSide.value = this.side;
    this.u.uTall.value = this.tall;
  }
  private carry(dt: number, ship: PlayerSkiff, s: number) {
    const p = ship.pos,
      v = ship.vel,
      // along with it, whichever way one flies: that only makes out where in the hollow one is, and at both ends of it there is water that says no
      own = clamp(-v.z, -40, 130),
      go = this.speed + 0.45 * (own - 62) + 1.3 * Math.max(0, 85 - this.gap) - 0.8 * Math.max(0, this.gap - 215);
    p.z -= (go + v.z) * dt;
    p.x += (bend(s + go * dt) - bend(s)) * 0.85;
    const c = this.cross(s);
    if (this.gap < 12) {
      this.front = s - 130;
      v.z = Math.min(v.z, -46);
      this.onCrash();
      return;
    }
    if (c.k < 0.3) return;
    // its walls are water: they turn a ship, and wet it, and do no more than that
    const x = (p.x - c.x) / WIDE,
      y = p.y - c.y,
      r = Math.hypot(x, y) || 1e-3;
    let a = Math.atan2(y, x);
    if (a < -Math.PI / 2) a += Math.PI * 2;
    const over = r - (c.r - 9);
    this.wet -= dt;
    // the lip reaches down on the far side, and where it is open there is spray, and a wind that holds one in
    if (over <= 0) return;
    const hard = a < c.lip ? 1 : 0.55;
    _n.set((-x / r) * 1, -y / r, 0);
    const way = v.x * _n.x + v.y * _n.y;
    if (way < 0) {
      v.x -= _n.x * way * Math.min(1, 9 * hard * dt);
      v.y -= _n.y * way * Math.min(1, 9 * hard * dt);
    }
    v.x += _n.x * over * 9 * hard * dt;
    v.y += _n.y * over * 9 * hard * dt;
    if (r > c.r - 2.5) {
      const in1 = (r - (c.r - 2.5)) * hard * Math.min(1, 14 * dt);
      p.x += _n.x * in1 * WIDE;
      p.y = Math.max(SEA + 1.5, p.y + _n.y * in1);
    }
    if (over > 4 && this.wet < 0) {
      this.wet = 0.05;
      this.onSkim(_p.set(c.x + (x / r) * c.r * WIDE, Math.max(SEA + 1, c.y + (y / r) * c.r), p.z), _n);
    }
  }
}
const _c = { k: 0, x: 0, y: 0, r: 0, lip: 0 },
  _n = V(),
  _p = V();
