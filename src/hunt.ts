/* SKYHENGE GUARDIANS / hunt.ts
   The first part of the fight with the Void Whale. It swims round both worlds, over the one and under the other, too large to be hurt: what holds the void's crust on
   it are nine crystals. Six of them hang about the worlds, some in plain sight beside the rivers and some where a ship has to look for them, and the last three are in its
   back, so somebody has to leave the way round, fly up to it and ride it. It does what it does with all of itself: it sings, and a wall of sound runs down its body with
   one way through, or it shudders, and a wave of the void's fire runs along its hide that has to be jumped. */
import * as THREE from 'three';
import { AIR, GL_AIR } from './air';
import { clamp, damp, rand, smooth, wrapAngle } from './config';
import { Crowned } from './crowned';
import { BURNT, CHIN, HOLDS, S as SCALE, TAIL, girth, on } from './leviathan';
import { Mends } from './mends';
import type { Post } from './guards';
import { folds } from './stream';
import { TIME } from './textures';
import { gemMaterial } from './titan';
import type { AudioEngine } from './audio';
import type { PlayerSkiff } from './entities';
import { HIGH } from './deep';
import type { Lair } from './deep';
import type { SandMark } from './types';
import type { Near, Whale } from './whale';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const HP = 14,
  /** Those in its back can be shot at from far off for longer, so they take more. */
  TOUGH = 24,
  /** Which of the nine are in its back. */
  BACK = [0, 3, 6],
  whole = (i: number) => (BACK.includes(i) ? TOUGH : HP),
  ALL = HOLDS.reduce((n, _, i) => n + whole(i), 0),
  SPACE = HOLDS.map((_, i) => i).filter(i => !BACK.includes(i)),
  /** From how far off a crystal can be aimed at. They are seen from much further, and at the pace a ship has here whoever has to wait for one to come near has flown past it. */
  FAR = 720,
  /** How hard each of the things it does hits, how far over its hide each reaches, and how fast it runs along it. */
  HURTS = { song: 15, wave: 12 } as const,
  TALL = { song: 460, wave: 44 } as const,
  PACE = { song: 290, wave: 340 } as const,
  /** How wide the way through its song is, in radians to either side. */
  GAP = 0.3,
  /** What it does with whoever rides it, in each third of the hunt, over and over. */
  PLAN = [['wave', 'song'], ['song', 'wave', 'wave'], ['song', 'song', 'wave']] as const,
  /** Seconds without a crystal broken after which the ones that are left begin to flare, and how long it takes them. */
  LOST = [50, 40] as const;
/** Where over its body the rings hang that mend a ship, told as its crystals are, and how far off its skin at rest: between those, down its back and along both sides. */
const RINGS = [[12, 0.5, 63], [6, 0.2, 75], [6, 0.8, 75], [-3, 0.5, 64], [-14, 0.24, 82], [-14, 0.76, 82], [-26, 0.31, 78], [-26, 0.69, 78]].map(([z, a, off]) => on(z * SCALE, a * Math.PI, off));
type Kind = 'song' | 'wave';
interface Wall {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  kind: Kind;
  /** Where along the body it is, which way it runs, and where in it the way through. */
  z: number;
  dir: number;
  gap: number;
  /** Which side of it the ship is on, 0 before anybody has looked. */
  past: number;
  on: boolean;
}

export class Hunt {
  readonly root = new THREE.Group();
  readonly marks: SandMark[];
  /** It has been met, and has not lost its last crystal yet. */
  begun = false;
  left = HOLDS.length;
  /** It has been freed: it only swims, and minds nobody. */
  free = false;
  /** How the ship is taken along by its body, in metres a second. To a ship that goes with it, a crystal on its back stands still. */
  readonly tow = V();
  /** What is left of what it does with whoever rides it: that goes with the last crystal. */
  private rage = 1;
  /** Whether a ship is on its back, and for how long. */
  ridden = 0;
  readonly mends: Mends;
  /** Which way each crystal stands. */
  private readonly ups = HOLDS.map(() => V(0, 1, 0));
  private readonly gems: Crowned;
  private readonly stars: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[];
  private readonly walls: Wall[];
  /** Seconds to the next thing it does, and which one that is. */
  private rest = 3;
  private next = 0;
  /** Seconds since the last crystal broke, and to its next call. */
  private idle = 0;
  private callT = 6;
  private flown = 0;
  /** The way it swims: places as far apart as one another, and how far along it its head is. */
  private step: number;
  private s = 0;
  onStart: () => void = () => {};
  /** A crystal has broken: where, and how many are left. */
  onBreak: (at: THREE.Vector3, left: number) => void = () => {};
  /** Something of it hits the ship: which way, and how hard. */
  onHurt: (way: THREE.Vector3, much: number) => void = () => {};

  constructor(
    private readonly whale: Whale,
    /** Round both worlds and back to where it began. */
    private belt: readonly THREE.Vector3[],
    /** Which way its back is turned at each of those. */
    private inward: readonly THREE.Vector3[],
    /** Where the crystals hang that are not in its back. */
    private readonly lairs: readonly Lair[],
    private readonly audio: AudioEngine,
    /** Where it swims once it is free, and which way its back is turned there. */
    private readonly play: { readonly way: readonly THREE.Vector3[]; readonly back: readonly THREE.Vector3[] },
  ) {
    this.step = belt[0].distanceTo(belt[1]);
    this.hunted = { way: belt, back: inward };
    const mat = gemMaterial();
    Object.assign(mat.uniforms, AIR);
    mat.fragmentShader = `${GL_AIR}\n${mat.fragmentShader.replace('gl_FragColor = vec4(c, 1.);', 'gl_FragColor = vec4(misty(c, vW), 1.);')}`;
    // far off they take on the colour of the air, stone and crown alike
    this.gems = new Crowned(this.root, HOLDS.length, 3, sh => {
      Object.assign(sh.uniforms, AIR);
      sh.fragmentShader = `${GL_AIR}\n${sh.fragmentShader.replace('#include <fog_fragment>', '#include <fog_fragment>\n gl_FragColor.rgb = misty(gl_FragColor.rgb, vPatW);')}`;
    }, '-aloft', mat);
    this.marks = HOLDS.map((_, i) => ({ kind: 'sand', role: 'boss', pos: V(), vel: V(), r2: (BACK.includes(i) ? 40 : 26) ** 2, alive: false, sh: 0, hp: 0, hit: 0, far: FAR }));
    this.mends = new Mends(this.root, RINGS.length);
    const flat = new THREE.PlaneGeometry(2, 2);
    this.stars = HOLDS.map(() => {
      const m = new THREE.Mesh(flat, starMaterial());
      m.frustumCulled = false;
      m.renderOrder = 6;
      this.root.add(m);
      return m;
    });
    const sheet = new THREE.PlaneGeometry(2400, 2400);
    this.walls = Array.from({ length: 5 }, () => {
      const mesh = new THREE.Mesh(sheet, wallMaterial());
      mesh.visible = false;
      mesh.renderOrder = 5;
      mesh.frustumCulled = false;
      this.root.add(mesh);
      return { mesh, kind: 'song' as Kind, z: 0, dir: 1, gap: 0, past: 0, on: false };
    });
  }
  /** Everything back to how it was before anybody came. */
  begin(from = 0.55) {
    const { whale } = this;
    this.begun = this.free = false;
    this.round(this.hunted.way, this.hunted.back);
    whale.body.waking = 0;
    this.left = HOLDS.length;
    this.rest = 3;
    this.next = this.idle = this.ridden = this.flown = 0;
    this.callT = 5;
    whale.body.bare.fill(0);
    whale.song = 0;
    this.rage = 1;
    this.mends.begin();
    this.marks.forEach((m, i) => Object.assign(m, { hp: whole(i), hit: 0, alive: false }));
    for (const w of this.walls) w.on = w.mesh.visible = false;
    this.float(from);
  }
  private readonly hunted: { readonly way: readonly THREE.Vector3[]; readonly back: readonly THREE.Vector3[] };
  private round(way: readonly THREE.Vector3[], back: readonly THREE.Vector3[]) {
    this.belt = way;
    this.inward = back;
    this.step = way[0].distanceTo(way[1]);
  }
  /** Puts it on its way round, so far along. */
  float(u: number) {
    const { whale, belt } = this,
      n = belt.length,
      i = Math.floor(u * n) % n;
    this.s = i * this.step;
    whale.speed = whale.pace = 190;
    // it lies along the way it has come
    whale.float(belt[i], V().subVectors(belt[(i + 1) % n], belt[(i + n - 1) % n]), this.inward[i]);
    whale.trace(k => belt[(((i - Math.round(k / this.step)) % n) + n) % n], k => this.inward[(((i - Math.round(k / this.step)) % n) + n) % n]);
  }
  /** Nothing of the void is left on it. */
  release() {
    const { whale } = this;
    this.begin();
    this.free = true;
    this.round(this.play.way, this.play.back);
    this.left = 0;
    for (const m of this.marks) m.hp = 0;
    whale.body.bare.fill(3200);
    whale.body.waking = 1;
  }
  get health() {
    return this.marks.reduce((a, m) => a + Math.max(0, m.hp), 0) / ALL;
  }
  /** Which third of it this is. */
  get act() {
    return Math.min(2, Math.floor((HOLDS.length - this.left) / 3));
  }
  hurt(c: SandMark, dmg: number) {
    if (!c.alive || !this.marks.includes(c)) return false;
    c.hp -= dmg;
    c.hit = 1;
    this.idle = 0;
    if (c.hp > 0) return false;
    c.alive = false;
    this.left--;
    this.rest = Math.max(this.rest, 2);
    this.onBreak(c.pos, this.left);
    return true;
  }
  /** What a ship that is headed for the whale is headed for: the place on it that is most nearly straight ahead. */
  ahead(p: THREE.Vector3, v: THREE.Vector3) {
    let best = 0.93,
      to: THREE.Vector3 | null = null;
    const look = (q: THREE.Vector3) => {
      const d = _a.subVectors(q, p).length();
      if (d > 3400 || d < 200) return;
      const k = _a.dot(v) / (d * (v.length() || 1));
      if (k > best) [best, to] = [k, q];
    };
    for (const i of BACK) if (this.marks[i].hp > 0) look(this.marks[i].pos);
    this.whale.body.bones.forEach((b, i) => i > 3 && look(b));
    return to as THREE.Vector3 | null;
  }

  /** `n` is where the ship is against its body, and `here` whether it is its own master: not on its way to eat a world. */
  update(dt: number, s: PlayerSkiff, n: Near, here: boolean) {
    const { whale, marks, gems, stars } = this,
      { body } = whale,
      high = -n.deep;
    if (here) this.swim(dt, s, high);
    this.ridden = here && high < 330 ? this.ridden + dt : 0;
    if (here && !this.begun && !this.free && s.vel.length() > 50 && (this.flown += dt) > 5) {
      this.begun = true;
      this.onStart();
    }
    if (this.begun) this.idle += dt;
    if (this.left && this.begun && this.ridden > 1.5 && (this.rest -= dt) < 0) this.start(s, n);
    if (!this.free) whale.song = damp(whale.song, this.walls.some(w => w.on && w.kind === 'song') ? 1 : 0, 2.4, dt);
    this.rage = this.left ? 1 : Math.max(0, this.rage - dt * 1.8);
    this.run(dt, s, high);
    RINGS.forEach(({ p, n: way }, i) => {
      body.place(p.z, p.x, p.y, _a, _q);
      this.mends.put(i, _a, _q.multiply(_up.setFromUnitVectors(_b.set(0, 1, 0), _c.copy(way).setZ(0).normalize())));
    });
    this.mends.update(dt, here && this.left > 0, here && !s.dead ? s : null);
    // the crystals, where the body has them, or where they hang
    if (this.left && !this.free) this.look(s.pos);
    const flare = smooth(LOST[0], LOST[0] + LOST[1], this.idle);
    marks.forEach((m, i) => {
      const star = stars[i],
        back = BACK.includes(i),
        lair = this.lairs[SPACE.indexOf(i)],
        live = m.hp > 0 && !this.free;
      m.hit = Math.max(0, m.hit - dt * 5);
      if (back) {
        const { p, n: way } = _on[i];
        _b.copy(m.pos);
        body.place(p.z, p.x, p.y, m.pos, _q);
        // how it goes as the ship sees it, which is what a shot has to allow for
        if (dt > 0) _b.subVectors(m.pos, _b).divideScalar(dt).sub(this.tow);
        if (_b.lengthSq() > 900 ** 2) m.vel.set(0, 0, 0);
        else if (dt > 0) m.vel.lerp(_b, 1 - Math.exp(-10 * dt));
        _up.setFromUnitVectors(_a.set(0, 1, 0), way).premultiply(_q);
      } else {
        m.pos.copy(lair.at);
        m.vel.copy(this.tow).negate();
        _up.setFromUnitVectors(_a.set(0, 1, 0), lair.up);
      }
      this.ups[i].set(0, 1, 0).applyQuaternion(_up);
      m.alive = live && (!back || !this.behind[i]);
      star.visible = live;
      if (live) {
        gems.show(i, dt, m.pos, _up, back ? 15 : 7.5, m.hp / whole(i), m.hit);
        star.position.copy(m.pos);
        const u = star.material.uniforms;
        u.uBig.value = back ? 95 : 46;
        // one that hides is only seen from near by, until somebody has looked for long enough
        u.uFar.value = back ? 2600 : lair.hidden ? 420 : 2600;
        u.uFlare.value = flare;
      } else {
        gems.hide(i);
        if (m.hp <= 0 && body.bare[i] < BURNT) body.bare[i] = Math.min(BURNT, body.bare[i] + dt * 260); // (once it is free there is more gone than that)
      }
    });
  }
  /** Which of those on its back have its own body between them and the ship: those are nothing to aim at. One is looked at each time, or it would cost too much. */
  private readonly behind = HOLDS.map(() => false);
  private looks = 0;
  private look(p: THREE.Vector3) {
    const i = BACK[this.looks++ % BACK.length],
      m = this.marks[i];
    if (m.hp <= 0 || m.pos.distanceTo(p) > FAR * 1.3) return;
    // to the tips of its crown, from close by as well
    const top = _a.copy(m.pos).addScaledVector(this.ups[i], 45);
    this.behind[i] = [0.12, 0.25, 0.38, 0.51, 0.64, 0.77, 0.9].some(k => this.whale.near(_d.lerpVectors(top, p, k), _look).deep > 3);
  }
  /** The crystals as places to keep: all of those about the worlds, and one of those on its back. */
  posts(): Post[] {
    return [...SPACE.map((i, k) => ({ i, n: k % 2 ? 2 : 3, over: 28, wide: 76 })), { i: BACK[1], n: 3, over: 92, wide: 92 }].map(({ i, ...post }) => ({
      ...post,
      at: this.marks[i].pos,
      up: this.ups[i],
      whole: () => this.marks[i].hp > 0,
    }));
  }
  /** Whether a ship has to do with one of the crystals that hang about the worlds, and not with the whale going by. */
  elsewhere(p: THREE.Vector3, aimed: unknown) {
    return SPACE.some(i => this.marks[i].hp > 0 && (this.marks[i] === aimed || this.marks[i].pos.distanceTo(p) < 420));
  }
  /** Round and round, alongside whoever is down there, and steady once somebody is on its back. */
  private swim(dt: number, s: PlayerSkiff, high: number) {
    const { whale, belt, step } = this,
      n = belt.length,
      L = n * step,
      at = (m: number) => ((Math.round(m / step) % n) + n) % n;
    // its own place on the way, from where it was
    let best = Infinity,
      i0 = at(this.s);
    for (let k = -3; k < 9; k++) {
      const j = (((at(this.s) + k) % n) + n) % n,
        d = belt[j].distanceToSquared(whale.at);
      if (d < best) [best, i0] = [d, j];
    }
    if (best > 1500 ** 2)
      belt.forEach((q, j) => {
        // it has been put somewhere else: on from the nearest place there is that lies ahead of it
        const d = _a.subVectors(q, whale.at).lengthSq() * (_a.dot(whale.way) > 0 ? 1 : 4);
        if (d < best) [best, i0] = [d, j];
      });
    this.s = i0 * step;
    let near = Infinity,
      j0 = 0;
    belt.forEach((q, j) => {
      const d = q.distanceToSquared(s.pos);
      if (d < near) [near, j0] = [d, j];
    });
    let err = j0 * step + 2900 - this.s;
    err -= Math.round(err / L) * L;
    // free, it goes as it likes, slowest at the top of a leap
    whale.pace = this.free ? 250 - 70 * smooth(0, 700, whale.at.y - HIGH) : damp(whale.pace, high < 1100 ? 165 : clamp(200 + err * 0.09, 120, 420), 0.8, dt);
    whale.nimble = this.free ? 0.4 : 0.24;
    whale.wring = 0.5;
    whale.jaw = 1.1;
    const to = at(this.s + 750);
    whale.to.copy(belt[to]);
    whale.back.copy(this.inward[at(this.s + 200)]);
    const { wants } = whale;
    wants.flap = 0.2 * Math.sin(TIME.value * 0.37);
    wants.back = 0.25;
    wants.gape = Math.max(whale.song * 0.14, whale.welcome, 0.05);
    if ((this.callT -= dt) < 0) {
      this.callT = rand(22, 34);
      whale.onCall(whale.head);
    }
  }
  private start(s: PlayerSkiff, n: Near) {
    const plan = PLAN[this.act],
      kind = plan[this.next++ % plan.length],
      w = this.walls.find(q => !q.on);
    this.rest = (kind === 'song' ? 5.2 : 4) - this.act * 0.6;
    if (!w) return;
    // it comes from ahead, whichever way along it the ship is going
    this.whale.body.place(n.z, 0, 0, _a, _q);
    const go = _b.set(0, 0, 1).applyQuaternion(_q).dot(s.vel) >= 0 ? 1 : -1;
    w.kind = kind;
    w.on = true;
    w.dir = -go;
    w.z = clamp(n.z + go * 1500, TAIL - 60, CHIN + 60);
    w.past = 0;
    // the way through is somewhere a ship can get to from where it is
    w.gap = Math.atan2(n.y, n.x) + (Math.random() < 0.5 ? -1 : 1) * rand(0.35, 0.75);
    if (Math.abs(w.z - n.z) < 700) return void (w.on = false); // it is as good as off it already
    if (kind === 'song') this.audio.leviathan(1, 0);
    else this.audio.heave(s.pos.x, s.pos.z);
  }
  /** What runs along it, from one end to the other. */
  private run(dt: number, s: PlayerSkiff, high: number) {
    for (const w of this.walls) {
      if (!w.on) continue;
      w.z += w.dir * PACE[w.kind] * dt;
      const { mesh } = w,
        z = clamp(w.z, TAIL, CHIN),
        u = mesh.material.uniforms,
        g = girth(z);
      this.whale.body.place(z, 0, 0, mesh.position, mesh.quaternion);
      const k = this.rage * smooth(CHIN + 40, CHIN - 260, w.z) * smooth(TAIL - 40, TAIL + 260, w.z);
      mesh.visible = k > 0.01;
      u.uK.value = k;
      u.uGap.value = w.gap;
      u.uWave.value = w.kind === 'wave' ? 1 : 0;
      u.uGirth.value.set(g.side, g.over, g.under);
      if (w.z < TAIL - 60 || w.z > CHIN + 60 || !this.rage) w.on = mesh.visible = false;
      _b.subVectors(s.pos, mesh.position).applyQuaternion(_r.copy(mesh.quaternion).invert());
      const past = Math.sign(_b.z) || 1,
        over = w.past && w.past !== past;
      w.past = past;
      if (!over || Math.abs(_b.z) > 90 || high > TALL[w.kind] || k < 0.4 || !this.left) continue;
      if (w.kind === 'song' && Math.abs(wrapAngle(Math.atan2(_b.y, _b.x) - w.gap)) < GAP + 0.05) this.audio.pierce();
      else this.onHurt(_a.set(0, 0, w.dir).applyQuaternion(mesh.quaternion), HURTS[w.kind]);
    }
  }
}
const _a = V(),
  _b = V(),
  _c = V(),
  _d = V(),
  _look: Near = { z: 0, x: 0, y: 0, deep: 0, bone: 0, off: V() },
  _q = new THREE.Quaternion(),
  _r = new THREE.Quaternion(),
  _up = new THREE.Quaternion(),
  _on = HOLDS.map(([z, a]) => on(z, a, 10));

/** The light of a crystal, seen from far off: a violet star, never smaller than a few points of the picture. */
const starMaterial = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: TIME, uBig: { value: 40 }, uFar: { value: 2000 }, uFlare: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 v; varying float vK; uniform float uTime, uBig, uFar, uFlare;
      void main(){
        v = position.xy; vec4 m = viewMatrix * modelMatrix * vec4(0., 0., 0., 1.); float d = -m.z, far = mix(uFar, 6000., uFlare), beat = pow(.5 + .5 * sin(uTime * 2.1), 6.);
        vK = smoothstep(far, far * .6, d) * mix(.12, 1., smoothstep(60., 420., d)) * (.75 + .25 * sin(uTime * 3.)) * (1. + uFlare * beat * 1.6);
        m.xy += position.xy * max(uBig * (1. + uFlare * (1. + 2.2 * beat)), d * .02 * (1. + uFlare)); m.z += min(30., d * .5); gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: 'varying vec2 v; varying float vK; void main(){ float r = length(v); if (r > 1. || vK < .01) discard; vec2 q = abs(v); float ray = max(0., 1. - r) * .035 / (min(q.x, q.y) + .03); gl_FragColor = vec4((vec3(1.7, .3, 1.3) * (exp(-r * 5.) - .0067) * .8 + vec3(1.6, .6, 1.7) * ray * .7 + vec3(3., 2., 2.8) * smoothstep(.11, .03, r) * .5) * vK, 1.); }',
  });
/** Sound that can be seen, in rings that shiver as they go, violet, with the way through dark and a gold edge to either side of it; or the void's fire, which runs
    low along the hide with gold at its tips. */
const wallMaterial = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: TIME, uK: { value: 0 }, uGap: { value: 0 }, uWave: { value: 0 }, uGirth: { value: V(1, 1, 1) }, uFolds: { value: folds() } },
    vertexShader: 'varying vec2 v; varying float vD; void main(){ v = position.xy; vec4 m = modelViewMatrix * vec4(position, 1.); vD = -m.z; gl_Position = projectionMatrix * m; }',
    fragmentShader: /* glsl */ `
      varying vec2 v; varying float vD; uniform float uTime, uK, uGap, uWave; uniform vec3 uGirth; uniform sampler2D uFolds;
      void main(){
        vec2 g = vec2(uGirth.x, v.y > 0. ? uGirth.y : uGirth.z); float r = length(v), k0 = length(v / g), h = r * (1. - 1. / max(k0, 1e-3)); if (h < -12.) discard; // how high over its hide
        float a0 = atan(v.y, v.x), a = a0 - uGap; a = abs(atan(sin(a), cos(a))); vec3 c;
        if (uWave > .5) {
          float n = texture2D(uFolds, vec2(a0 * 1.1, h * .006 - uTime * .55)).g * .6 + texture2D(uFolds, vec2(a0 * 3.7 + 3., h * .015 - uTime * .9)).b * .4, top = ${TALL.wave.toFixed(1)} * (.55 + .9 * n); if (h > top) discard;
          float q = max(h, 0.) / top; c = mix(vec3(2.6, .5, 1.9), vec3(3.4, 2., .7), smoothstep(.55, 1., q)) * (.35 + .9 * smoothstep(.35, .7, n)) * (1. - .35 * q) + vec3(3., 1.7, .6) * smoothstep(.86, 1., q);
        } else {
          if (h > ${TALL.song.toFixed(1)}) discard;
          float gap = smoothstep(${GAP.toFixed(2)}, ${(GAP + 0.02).toFixed(2)}, a), u = max(h, 0.) / ${TALL.song.toFixed(1)}, shake = sin(a * 46. + uTime * 23.) * 2.2 * smoothstep(0., .2, a - ${GAP.toFixed(2)}), line = abs(fract((h + shake * 2.) / 42. - uTime * 1.2) - .5) * 2.;
          float w = fwidth(h) / 42. * 2., k = smoothstep(.72 - w, .96, line), rim = smoothstep(12., 0., abs(h - ${(TALL.song - 12).toFixed(1)}));
          c = mix(vec3(1.9, .35, 1.5), vec3(.7, .3, 2.4), u) * (k * .8 + .1 + rim * 1.2) * gap * mix(1., .4, u) + vec3(3.2, 1.9, .6) * smoothstep(12. + w * 20., 0., abs(a - ${GAP.toFixed(2)}) * r) * (1. - .5 * u);
        }
        gl_FragColor = vec4(c * uK * mix(.25, 1., smoothstep(20., 260., vD)) * smoothstep(2., 20., vD), 1.);
      }`,
  });
