/* SKYHENGE GUARDIANS / icedeep.ts
   The water under the frozen sea. In some places along the way the ice is cracked through already, and a few shots open it: then one can go down. It is nearly black there and
   full of the octopus's ink, and there is only the ship's own lamp, and daylight under the holes. The reef stands in it, white with frost, and ice hangs from above.
   Two of the crystals that hold the gates shut are down there, and gold that lay on the reef. Nobody can stay: `cold` rises, frost creeps in from the edges of the picture,
   and once that is full the hull goes, a little at a time. Back up in the air it is gone in a few seconds. */
import * as THREE from 'three';
import { TAU, damp, rand, seeded } from './config';
import { GATES, spot } from './icefield';
import { GL_AIRY, SEA } from './icelook';
import { inscribe } from './runes';
import { GeoBatch } from './world';
import type { AudioEngine } from './audio';
import type { PlayerSkiff } from './entities';
import type { Icefield } from './icefield';
import type { IceReef } from './icereef';
import type { Block } from './icework';
import type { Making } from './making';
import type { SandMark } from './types';
import type { VFXPool } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Cracks: how far along, how far to the right, and whether a crystal lies under them. Each dive has two, so that one can come up further on. */
const CRACKS: readonly (readonly [s: number, a: number, lure: 0 | 1])[] = [
  [1082, -4, 0],
  [1188, 16, 0],
  [2612, 4, 1],
  [2802, -6, 1],
  [3952, -4, 1],
  [4142, 4, 1],
  [4640, -8, 0],
  [4792, 6, 0],
];
/** The stretches of the way that are seen from below. */
export const DIVES = [0, 2, 4, 6].map(i => [CRACKS[i][0] - 70, CRACKS[i + 1][0] + 90] as const);
/** The crystals down there: which gate each holds, where, and how deep. */
export const SUNK: readonly { readonly gate: number; readonly s: number; readonly a: number; readonly y: number }[] = [
  { gate: 1, s: 2716, a: -34, y: -42 },
  { gate: 2, s: 4052, a: 32, y: -44 },
];
/** And the gold: the way each row of it goes, from one place to another. */
const ROWS: readonly (readonly [from: readonly [number, number, number], to: readonly [number, number, number]])[] = [
  [[1104, -14, -22], [1168, 12, -24]],
  [[2634, -2, -22], [2690, -26, -36]],
  [[3974, 0, -22], [4030, 24, -36]],
  [[4662, -16, -24], [4772, 14, -24]],
];
const EACH = 5,
  WORDS = ['HOME', 'TIDE', 'HOPE', 'SALT', 'SUN'];
export const DEEP = {
  /** How wide a hole is, and how many shots open it. */
  hole: 19,
  hp: 7,
  /** Seconds until one is frozen through, and until that has gone again. */
  freeze: 30,
  thaw: 3.6,
  /** What it takes of the hull each second after that. */
  bite: 11,
  /** How far to the side one may go down there. */
  side: 150,
  pay: 12,
} as const;
interface Crack {
  readonly s: number;
  readonly at: THREE.Vector3;
  readonly lure: number;
  readonly mark: SandMark;
  /** 0 while it is shut, then how far it has opened, 1 being all the way. */
  open: number;
}
interface Gold {
  readonly at: THREE.Vector3;
  readonly root: THREE.Group;
  got: boolean;
}

/** Frost on a window, one edge of it: how bright, and when each part of it grows, 0 to 1. It goes round along x. */
function ferns() {
  const [W, H] = [1024, 512],
    e = Object.assign(document.createElement('canvas'), { width: W, height: H }),
    g = e.getContext('2d')!,
    q = seeded(404);
  g.fillStyle = '#0f0'; // nothing, which never comes
  g.fillRect(0, 0, W, H);
  g.lineCap = 'round';
  // from a place, in a direction (0 is straight in), a limb with others along it
  const grow = (x: number, y: number, a: number, long: number, wide: number, from: number, deep: number) => {
    const n = Math.max(3, Math.round(long / (deep > 1 ? 9 : 6))),
      bend = (q() - 0.5) * 0.9;
    for (let i = 0; i < n; i++) {
      const k = i / n,
        dx = (Math.sin(a + bend * k) * long) / n,
        dy = (Math.cos(a + bend * k) * long) / n,
        when = from + (y / H) * 0.15 + (k * long) / H;
      g.strokeStyle = `rgb(${Math.round(255 * (deep > 1 ? 1 : deep ? 0.86 : 0.62) * (1 - 0.35 * k))},${Math.round(255 * Math.min(1, when))},0)`;
      g.lineWidth = wide * (1 - 0.75 * k);
      for (const o of [-W, 0, W]) {
        g.beginPath();
        g.moveTo(x + o, y);
        g.lineTo(x + dx + o, y + dy);
        g.stroke();
      }
      x += dx;
      y += dy;
      if (deep && i && y > 0) for (const s of [-1, 1]) grow(x, y, a + bend * k + s * (0.8 + q() * 0.4), long * (deep > 1 ? 0.34 : 0.3) * (1 - k * 0.85) * (0.7 + q() * 0.5), wide * 0.55, when + 0.02, deep - 1);
    }
  };
  for (let i = 0; i < 40; i++) grow(((i + q() * 0.9) / 40) * W, -3, (q() - 0.5) * 1.9, 34 + 290 * q() ** 3.2, 2.4 + 2 * q(), q() * 0.3, 2);
  const t = new THREE.CanvasTexture(e);
  t.wrapS = THREE.RepeatWrapping;
  t.flipY = false;
  t.anisotropy = 2;
  return t;
}

export class IceDeep {
  readonly root = new THREE.Group();
  readonly cracks: Crack[] = [];
  readonly gold: Gold[] = [];
  /** How cold the ship is, 0 to 1. */
  cold = 0;
  readonly side = DEEP.side;
  /** What hangs there and what the gates stand on, which is only there while somebody is down. */
  private readonly hung: Block[] = [];
  private readonly frost: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private lid!: THREE.Mesh;
  private ticked = 0;
  private bubble = 0;
  private lamp = V(0, 0, -1);
  /** It has been broken, or only hit; something gold was found. */
  onOpen: (c: THREE.Vector3) => void = () => {};
  onHit: (c: THREE.Vector3, k: number) => void = () => {};
  onGold: (at: THREE.Vector3) => void = () => {};
  /** Somebody is down there now, or not any more: what is over the ice needn't be drawn. */
  onDark: (on: boolean) => void = () => {};

  constructor(
    private readonly field: Icefield,
    private readonly reef: IceReef,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
  ) {
    for (const [s, a, lure] of CRACKS) {
      const at = spot(s, a, 0);
      this.cracks.push({ s, at, lure, open: 0, mark: { kind: 'sand', role: 'tooth', pos: at.clone().setY(SEA + 1), vel: V(), r2: 11 ** 2, alive: false, sh: 0, hp: DEEP.hp, hit: 0 } });
    }
    this.frost = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        uniforms: { ...field.air.u, uCold: { value: 0 }, uWide: { value: 1 }, uFern: { value: ferns() } },
        vertexShader: 'varying vec2 v; void main(){ v = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader: /* glsl */ `
          varying vec2 v; uniform sampler2D uPage, uFern; uniform float uCold, uWide;
          // one side of the picture: along it, and in from it. The ferns know when each part of them grows
          vec2 side(vec2 p){ vec4 f = texture2D(uFern, vec2(p.x * .5, p.y)); return vec2(f.r * smoothstep(f.g - .05, f.g + .02, uCold) * step(p.y, 1.), smoothstep(uCold * 1.1 * (texture2D(uPage, p * .33).r - .12), 0., p.y)); }
          void main(){
            vec2 w = vec2(max(uWide, 1.), max(1. / uWide, 1.)), q = v * w, e = w - abs(q); vec2 a = side(vec2(q.x + (q.y > 0. ? .7 : 0.), e.y)), b = side(vec2(q.y + (q.x > 0. ? 1.1 : .4), e.x));
            float f = max(a.x, b.x), mist = (1. - (1. - a.y) * (1. - b.y)) * (.55 + .6 * texture2D(uPage, q * .4).r) * smoothstep(0., .1, uCold); gl_FragColor = vec4(mix(vec3(.38, .56, .64), vec3(.90, .98, 1.), f), clamp(mist * .5 + f * .85, 0., .95)); }`,
      }),
    );
    this.frost.frustumCulled = false;
    this.frost.renderOrder = 90;
    this.frost.visible = false;
    this.root.add(this.frost);
  }
  *raise(): Making<void> {
    const { field } = this,
      { ice, air } = field,
      q = seeded(929);
    // ice that hangs down, thickest where one can be
    for (let i = 0; i < CRACKS.length; i += 2) {
      const from = CRACKS[i][0] - 50,
        to = CRACKS[i + 1][0] + 50;
      for (let s = from; s < to; s += 13 + q() * 8) {
        const a = (q() - 0.5) * 170,
          p = spot(s, a, 0);
        if (this.cracks.some(c => c.at.distanceTo(p) < DEEP.hole + 16) || SUNK.some(g => spot(g.s, g.a, 0, _p).distanceTo(p) < 24)) continue;
        // a great one now and then, and round it, or by themselves, icicles as long as masts
        const great = q() < 0.3;
        if (great) this.hang('spire', p.x, p.z, 0.36 + 0.3 * q(), q());
        for (let n = 3 + q() * 4, k = 0; k < n; k++) {
          const w = q() * TAU,
            far = (great ? 11 : 2) + q() * 9;
          this.hang('fang', p.x + Math.cos(w) * far, p.z + Math.sin(w) * far, 0.22 + 0.5 * q() * (k ? 0.7 : 1), q());
        }
      }
      yield;
    }
    // and round the ring, where there is a fight down here as well
    for (let i = 0; i < 15; i++) {
      const a = i * 2.4 + 0.5,
        r = 70 + Math.sqrt(i / 15) * 205,
        x = field.ring.x + Math.sin(a) * r,
        z = field.ring.z + Math.cos(a) * r,
        great = i % 3 === 0;
      if (great) this.hang('spire', x, z, 0.3 + 0.2 * q(), q());
      for (let k = 0; k < 3; k++) this.hang('fang', x + (q() - 0.5) * 34, z + (q() - 0.5) * 34, 0.2 + 0.34 * q(), q());
    }
    yield;
    // and under each gate the sea is shut
    for (const g of GATES)
      for (const n of [-1, 0, 1]) {
        const p = spot(g.s, n * 150, 0),
          b = ice.put('ridge', p.x, SEA - 96, p.z, { yaw: (q() - 0.5) * 0.2 + (n === 0 ? Math.PI : 0), size: 1.15, clear: 0.9, loose: true });
        b.on = false;
        this.hung.push(b);
      }
    yield;
    this.lid = new THREE.Mesh(
      new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: air.u,
        vertexShader: 'varying vec3 vO; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vO = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: /* glsl */ `
          varying vec3 vO; ${GL_AIRY} uniform sampler2D uPage, uTilt; uniform float uTime; uniform vec4 uGap;
          void main(){
            vec2 p = vO.xz; float l = length(vO - cameraPosition);
            if (uFree.x > .99) {
              // open water from underneath: the whole sky in one round window overhead, and past the edge of that the sea looks at itself
              vec3 v = (vO - cameraPosition) / l; float q = uTime * .03; vec2 n = (texture2D(uTilt, p * .0110 + vec2(q, q * .6)).xy - .5) * .9 + (texture2D(uTilt, p * .037 - vec2(q * 1.3, q * .7)).xy - .5) * .6; vec3 N = normalize(vec3(n.x, -1.9, n.y)); float s = length(cross(v, N)) * 1.33, w = texture2D(uPage, p * .027 + q).r - texture2D(uPage, p * .035 - q * .8).r, net = smoothstep(.13, .0, abs(w));
              vec3 r = refract(v, N, 1.33), up = dot(r, r) > .1 ? sunny(normalize(r)) + vec3(3.2, 2.5, 1.5) * pow(max(dot(normalize(r), TOSUN), 0.), 30.) : vec3(0.), own = mix(vec3(.05, .42, .50), vec3(.24, .74, .72), .5 + 1.4 * n.x) + vec3(.35, .42, .30) * net;
              gl_FragColor = vec4(clear(mix(up * vec3(.72, 1., 1.02) + vec3(.16) * net, own, smoothstep(.90, 1.02, s)), vO + vec3(0., 2., 0.)), 1.); return;
            }
            vec4 a = texture2D(uPage, p * .0071 + .3), b = texture2D(uPage, p * .031), f = texture2D(uPage, p * .11); vec2 t = (texture2D(uTilt, p * .019).xy + texture2D(uTilt, p * .047 + .3).xy * .6) - .8;
            vec3 N = normalize(vec3(t.x * 1.5, -1., t.y * 1.5)), L = normalize(uLampAt - vO); float s = .35 + 1.1 * max(dot(N, L), 0.);
            vec3 c = mix(vec3(.10, .24, .29), vec3(.50, .68, .74), a.r * .6 + b.r * .4) * s + vec3(.35, .5, .55) * (b.g * .5 + a.g) * .5 + vec3(.4, .5, .5) * f.b * .2;
            vec3 day = vec3(.020, .060, .070) * smoothstep(.60, .40, a.r) * (.5 + b.r) + vec3(.03, .09, .10) * a.g; c = hazed(c, vO) + day * exp(-l * .022);
            // daylight, where it is broken, and a web of it where it is about to
            for (int i = 0; i < 2; i++) { vec4 h = uHoles[i]; if (h.z <= 0.) continue; vec2 q = p - h.xy; float r = length(q), rag = (texture2D(uPage, p * .045).r - .5) * 7., in1 = smoothstep(h.z, h.z - 1.6, r + rag), web = crazed(q, h.z, uPage), on = smoothstep(.55, 1., h.w);
              float w = texture2D(uPage, p * .03 + uTime * .03).r; c = mix(c, (vec3(.52, .74, .80) + vec3(.5) * smoothstep(.45, .62, w)) * exp(-l * .0045), in1 * on); c += vec3(.30, .52, .56) * web * (.35 + .65 * h.w) * (1. - on) * exp(-l * .007) * 1.5 + vec3(.14, .24, .26) * smoothstep(h.z * 2.4, h.z, r) * (.25 + on) * exp(-l * .008); }
            for (int i = 0; i < 4; i++) { vec4 h = uPools[i]; if (h.z <= 0.) continue; float r = length(p - h.xy) + (texture2D(uPage, p * .045).r - .5) * 9., w = texture2D(uPage, p * .03 + uTime * .03).r, on = smoothstep(h.z, h.z - 2.5, r); c = mix(c, (vec3(.62, .80, .78) + vec3(.9, .8, .5) * smoothstep(.45, .62, w)) * (.35 + .65 * h.w) * exp(-l * .0045), on); c += vec3(.26, .28, .20) * smoothstep(h.z * 1.9, h.z, r) * h.w * (1. - on) * exp(-l * .008); }
            // where it has broken through, floes with the day between them
            if (uGap.z > 0.) { float r = length(p - uGap.xy) + (texture2D(uPage, p * .013).r - .5) * 30., on = smoothstep(uGap.z, uGap.z - 4., r), w = smoothstep(.40, .62, texture2D(uPage, p * .021 + uTime * .006).r + .3 * texture2D(uPage, p * .07).g); c = mix(c, mix(vec3(.05, .13, .16), vec3(.62, .84, .90) * 1.25, w) * exp(-l * .0042), on); c += vec3(.16, .26, .28) * smoothstep(uGap.z * 1.8, uGap.z, r) * (1. - on) * exp(-l * .008); }
            gl_FragColor = vec4(c, 1.); }`,
      }),
    );
    this.lid.position.y = SEA - 1.4;
    this.lid.frustumCulled = false;
    this.root.add(this.lid);
    yield;
    // gold, each piece with a word on it
    const slab = new THREE.BoxGeometry(2.7, 4, 0.55, 4, 6, 1),
      glow = (own: string) =>
        new THREE.ShaderMaterial({
          uniforms: air.u,
          vertexShader: 'varying vec3 vO, vN, vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vO = w.xyz; vP = position; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }',
          fragmentShader: `varying vec3 vO, vN, vP; ${GL_AIRY} uniform sampler2D uPage; uniform float uTime; void main(){ vec3 N = normalize(vN), V = normalize(cameraPosition - vO); float f = texture2D(uPage, vP.xy * .21).r; ${own} gl_FragColor = vec4(hazed(c, vO), 1.); }`,
        }),
      stone = glow('float rim = max(smoothstep(1.02, 1.12, abs(vP.x)), smoothstep(1.66, 1.76, abs(vP.y))); vec3 c = mix(vec3(.50, .44, .36) * (.5 + f), vec3(1.55, .80, .16) * (.55 + .45 * pow(max(dot(N, V), 0.), 3.)) + vec3(.35, .16, .02), rim) + vec3(.9, .6, .2) * pow(1. - max(dot(N, V), 0.), 3.) * .6;'),
      light = glow('vec3 c = vec3(2.3, 1.45, .5) * (.85 + .15 * sin(uTime * 2.6 + vO.x)) * (.9 + .2 * f);'),
      words = WORDS.map((w, i) => {
        const b = new GeoBatch(seeded(61 + i));
        b.lit = false;
        for (const f of [0, Math.PI]) inscribe(b, w, new THREE.Matrix4().makeRotationY(f).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.3)), { size: 0.72, room: 3, down: true });
        return b.build();
      });
    for (const [from, to] of ROWS)
      for (let i = 0; i < EACH; i++) {
        const k = i / (EACH - 1),
          at = spot(from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k, from[2] + (to[2] - from[2]) * k - 5 * Math.sin(k * Math.PI)),
          root = new THREE.Group();
        root.add(new THREE.Mesh(slab, stone), new THREE.Mesh(words[i], light));
        root.position.copy(at);
        root.visible = false;
        this.root.add(root);
        this.gold.push({ at, root, got: false });
      }
  }
  private hang(id: 'spire' | 'fang', x: number, z: number, size: number, turn: number) {
    if (this.cracks.some(c => Math.hypot(c.at.x - x, c.at.z - z) < DEEP.hole + 9)) return;
    const b = this.field.ice.put(id, x, SEA + 1, z, { roll: Math.PI, yaw: turn * TAU, size, clear: 1.2, loose: true });
    b.on = false;
    this.hung.push(b);
  }
  /** Everything shut and nothing found, for a new try at the whole course. */
  whole() {
    for (const c of this.cracks) {
      c.open = 0;
      c.mark.hp = DEEP.hp;
      c.mark.hit = 0;
    }
    for (const g of this.gold) g.got = false;
    this.surface();
  }
  /** Up in the air and warm. */
  surface() {
    this.cold = 0;
    this.field.below = false;
    this.show(false);
  }
  private show(on: boolean) {
    this.lid.visible = on;
    for (const b of this.hung) b.on = on;
    this.reef.hush(on);
    this.onDark(on);
  }

  /* ---------- through the ice ---------- */
  /** The crack that is over or under a place, if it is open: for the field, which otherwise keeps ships on their own side of the ice. */
  hole(x: number, z: number, more = 0) {
    return !!this.field.thawed || this.field.melted(x, z, more) || !!this.near(x, z, more);
  }
  near(x: number, z: number, more: number) {
    const c = this.cracks.find(c => c.open > 0.3 && Math.hypot(c.at.x - x, c.at.z - z) < DEEP.hole - 2.5 + more);
    if (c) return c.at;
    const { field: f } = this;
    if (f.gapWide > 16 && Math.hypot(f.gap.x - x, f.gap.z - z) < f.gapWide - 8 + more) return _p.copy(f.gap);
    const h = this.field.air.u.uPools.value.find(h => h.z > 0 && h.z < 60 && Math.hypot(h.x - x, h.y - z) < h.z - 4 + more);
    return h ? _p.set(h.x, SEA, h.y) : null;
  }
  /** How high the bed is. */
  bed(x: number, z: number) {
    return this.reef.ground(x, z);
  }
  /** A shot has met the ice. */
  chip(x: number, y: number, z: number) {
    if (Math.abs(y - SEA) > 9) return false;
    const c = this.cracks.find(k => !k.open && Math.hypot(k.at.x - x, k.at.z - z) < DEEP.hole + 2);
    if (c) this.hurt(c, 1);
    return !!c;
  }
  hurt(c: Crack, n: number) {
    if (c.open) return false;
    c.mark.hp -= n;
    c.mark.hit = 1;
    if (c.mark.hp > 0) {
      this.onHit(c.at, 1 - c.mark.hp / DEEP.hp);
      return false;
    }
    c.mark.alive = false;
    c.open = 0.01;
    this.onOpen(c.at);
    return true;
  }
  blown(p: THREE.Vector3, R: number) {
    for (const c of this.cracks) if (c.at.distanceTo(p) < R + DEEP.hole) this.hurt(c, 99);
  }

  /* ---------- every moment ---------- */
  update(dt: number, k: PlayerSkiff, eye: THREE.Vector3, going: boolean) {
    const { field, fx, audio } = this,
      { below } = field,
      u = field.air.u,
      p = k.pos;
    for (const c of this.cracks) {
      if (c.open) c.open = Math.min(1, c.open + dt * 3.2);
      c.mark.hit = Math.max(0, c.mark.hit - dt * 5);
      c.mark.alive = going && !field.thawed && !c.open && c.at.distanceToSquared(p) < 250 ** 2;
    }
    // the two that are nearest go to the shaders
    const near = [...this.cracks].sort((a, b) => a.at.distanceToSquared(eye) - b.at.distanceToSquared(eye));
    for (let i = 0; i < 2; i++) {
      const c = near[i];
      u.uHoles.value[i].set(c.at.x, c.at.z, DEEP.hole, c.open ? 0.55 + 0.45 * c.open : 0.5 * (1 - c.mark.hp / DEEP.hp));
      u.uLure.value.setComponent(i, c.lure && !this.found(c) ? 1 : 0);
    }
    // the lamp looks where the ship looks, a little late
    _d.set(-Math.sin(k.yaw) * Math.cos(k.nose), Math.sin(k.nose), -Math.cos(k.yaw) * Math.cos(k.nose));
    this.lamp.lerp(_d, 1 - Math.exp(-9 * dt)).normalize();
    u.uLamp.value.copy(this.lamp);
    u.uLampAt.value.copy(p);
    if (this.lid.visible !== below) this.show(below);
    this.lid.position.x = eye.x;
    this.lid.position.z = eye.z;
    for (const g of this.gold) {
      g.root.visible = !g.got && Math.abs(g.at.z - p.z) < 260;
      if (!g.root.visible) continue;
      const t = u.uTime.value + g.at.z;
      g.root.position.y = g.at.y + Math.sin(t * 0.9) * 0.7;
      g.root.rotation.set(0.1 * Math.sin(t * 0.7), t * 0.8, 0.12 * Math.sin(t * 0.53));
      if (below && going && g.at.distanceToSquared(p) < 8.5 ** 2) {
        g.got = true;
        this.onGold(g.at);
      }
    }
    // colder and colder
    if (below && going && field.air.u.uFree.value.x < 0.5) {
      this.cold = Math.min(1, this.cold + dt / DEEP.freeze);
      // it has its steps: one hears the hull draw together, more and more often
      if ((this.ticked -= dt) < 0) {
        this.ticked = this.cold < 0.35 ? 2.6 : 2.3 - 1.75 * this.cold;
        audio.frostTick(this.cold);
      }
      if (this.cold >= 1) {
        k.burn(DEEP.bite * dt);
        if (Math.random() < dt * 14) fx.spark(p.x + rand(-2, 2), p.y + rand(-1, 1), p.z + rand(-2, 2), rand(-5, 5), rand(-3, 5), rand(-5, 5), rand(0.4, 0.8), rand(0.08, 0.16), 0.9, 1.5, 1.8);
      }
    } else if (!below || field.thawed) {
      this.cold = Math.max(0, this.cold - dt / DEEP.thaw);
    }
    if (below && going) {
      // bubbles, from behind it
      this.bubble += dt * (8 + k.speed * 0.3);
      for (; this.bubble > 1; this.bubble--) fx.spark(p.x + rand(-1.4, 1.4) + _d.x * -3, p.y + rand(-0.7, 0.7), p.z + rand(-1.4, 1.4) + _d.z * -3, rand(-2, 2) - _d.x * 6, rand(3, 9), rand(-2, 2) - _d.z * 6, rand(0.7, 1.7), rand(0.07, 0.2), 0.3, 0.55, 0.62);
    }
    const f = this.frost.material.uniforms;
    f.uCold.value = damp(f.uCold.value, this.cold, 6, dt);
    this.frost.visible = f.uCold.value > 0.01;
  }
  /** How wide the picture is for its height. */
  aspect(k: number) {
    this.frost.material.uniforms.uWide.value = k;
  }
  /** Whether there is nothing left to go down for under a crack. icehenge.ts says so, which knows the crystals. */
  found: (c: { readonly s: number }) => boolean = () => false;
}
const _p = V(),
  _d = V();
