/* SKYHENGE GUARDIANS / hunt.ts
   The first part of the fight with the Void Whale. It swims round both worlds, over the one and under the other, too large to be hurt: what holds the void's crust on
   it are nine crystals. Six of them hang about the worlds, some in plain sight beside the rivers and some where a ship has to look for them, and the last three are in its
   back, so somebody has to leave the way round, fly up to it and ride it. It does what it does with all of itself: it sings, and a wall of sound runs down its body with
   one way through, or it shudders, and a wave of the void's fire runs along its hide that has to be jumped. */
import * as THREE from 'three';
import { AIR, GL_AIR } from './air';
import { TAU, clamp, damp, rand, seeded, smooth, wrapAngle } from './config';
import { BIG, BURNT, CHIN, HOLDS, TAIL, girth, on } from './leviathan';
import { folds } from './stream';
import { TIME } from './textures';
import { gem, gemMaterial } from './titan';
import { PropBatch } from './world';
import type { AudioEngine } from './audio';
import type { PlayerSkiff } from './entities';
import type { Lair } from './deep';
import type { SandMark } from './types';
import type { Near, Whale } from './whale';
import type { Prop } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const HP = 18,
  /** Which of the nine are in its back. */
  BACK = [0, 3, 6],
  SPACE = HOLDS.map((_, i) => i).filter(i => !BACK.includes(i)),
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
  /** Whether a ship is on its back, and for how long. */
  ridden = 0;
  private readonly gems: Prop[];
  private readonly burrs: THREE.Mesh[];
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
  private readonly step: number;
  private s = 0;
  onStart: () => void = () => {};
  /** A crystal has broken: where, and how many are left. */
  onBreak: (at: THREE.Vector3, left: number) => void = () => {};
  /** Something of it hits the ship: which way, and how hard. */
  onHurt: (way: THREE.Vector3, much: number) => void = () => {};

  constructor(
    private readonly whale: Whale,
    /** Round both worlds and back to where it began. */
    private readonly belt: readonly THREE.Vector3[],
    /** Which way its back is turned at each of those. */
    private readonly inward: readonly THREE.Vector3[],
    /** Where the crystals hang that are not in its back. */
    private readonly lairs: readonly Lair[],
    private readonly audio: AudioEngine,
  ) {
    this.step = belt[0].distanceTo(belt[1]);
    const mat = gemMaterial();
    Object.assign(mat.uniforms, AIR);
    mat.fragmentShader = `${GL_AIR}\n${mat.fragmentShader.replace('gl_FragColor = vec4(c, 1.);', 'gl_FragColor = vec4(misty(c, vW), 1.);')}`;
    const gems = new PropBatch(this.root, gem(2.3, 6, 9, 5), mat, HOLDS.length, { tint: true, still: false });
    this.gems = HOLDS.map(() => gems.add());
    this.marks = HOLDS.map((_, i) => ({ kind: 'sand', role: 'boss', pos: V(), vel: V(), r2: (BACK.includes(i) ? 40 : 26) ** 2, alive: false, sh: 0, hp: 0, hit: 0 }));
    const thorns = burr(),
      black = burrMaterial();
    this.burrs = lairs.map(l => {
      const m = new THREE.Mesh(thorns, black);
      m.position.copy(l.at);
      m.quaternion.setFromUnitVectors(V(0, 1, 0), l.up);
      this.root.add(m);
      return m;
    });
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
    whale.body.waking = 0;
    this.left = HOLDS.length;
    this.rest = 3;
    this.next = this.idle = this.ridden = this.flown = 0;
    this.callT = 5;
    whale.body.bare.fill(0);
    whale.song = 0;
    this.marks.forEach(m => Object.assign(m, { hp: HP, hit: 0, alive: false }));
    for (const w of this.walls) w.on = w.mesh.visible = false;
    this.float(from);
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
    this.left = 0;
    for (const m of this.marks) m.hp = 0;
    whale.body.bare.fill(560 * BIG);
    whale.body.waking = 1;
  }
  get health() {
    return this.marks.reduce((a, m) => a + Math.max(0, m.hp), 0) / (HP * HOLDS.length);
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
    const { whale, marks, gems, burrs, stars } = this,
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
    whale.song = damp(whale.song, this.walls.some(w => w.on && w.kind === 'song') ? 1 : 0, 2.4, dt);
    this.run(dt, s, high);
    // the crystals, where the body has them, or where they hang
    const flare = smooth(LOST[0], LOST[0] + LOST[1], this.idle);
    marks.forEach((m, i) => {
      const g = gems[i],
        star = stars[i],
        back = BACK.includes(i),
        lair = this.lairs[SPACE.indexOf(i)],
        live = m.hp > 0 && !this.free;
      m.hit = Math.max(0, m.hit - dt * 5);
      if (back) {
        const { p, n: way } = _on[i];
        _b.copy(m.pos);
        body.place(p.z, p.x, p.y, m.pos, _q);
        if (dt > 0) m.vel.subVectors(m.pos, _b).divideScalar(dt);
        if (m.vel.lengthSq() > 900 ** 2) m.vel.set(0, 0, 0);
        g.quaternion.setFromUnitVectors(_a.set(0, 1, 0), way).premultiply(_q);
      } else {
        m.pos.copy(lair.at);
        g.quaternion.setFromUnitVectors(_a.set(0, 1, 0), lair.up);
        burrs[SPACE.indexOf(i)].visible = live;
      }
      m.alive = live;
      g.visible = star.visible = live;
      if (live) {
        g.position.copy(m.pos);
        g.scale.setScalar((back ? 24 : 12) * (1 + 0.04 * Math.sin(TIME.value * 2.6 + i) + 0.14 * m.hit));
        const k = (0.75 + 0.25 * Math.sin(TIME.value * 3 + i * 2)) * (1 + 1.6 * m.hit);
        g.tint.setRGB(3 * k, 0.55 * k, 1.9 * k);
        star.position.copy(m.pos);
        const u = star.material.uniforms;
        u.uBig.value = back ? 95 : 46;
        // one that hides is only seen from near by, until somebody has looked for long enough
        u.uFar.value = back ? 2600 : lair.hidden ? 420 : 2600;
        u.uFlare.value = flare;
      } else if (!m.hp || m.hp < 0) body.bare[i] = Math.min(BURNT, body.bare[i] + dt * 260);
    });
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
    this.s = i0 * step;
    let near = Infinity,
      j0 = 0;
    belt.forEach((q, j) => {
      const d = q.distanceToSquared(s.pos);
      if (d < near) [near, j0] = [d, j];
    });
    let err = j0 * step + 2900 - this.s;
    err -= Math.round(err / L) * L;
    whale.pace = damp(whale.pace, high < 420 ? 165 : clamp(200 + err * 0.09, 120, 420), 0.8, dt);
    whale.nimble = 0.24;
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
      const k = smooth(CHIN + 40, CHIN - 260, w.z) * smooth(TAIL - 40, TAIL + 260, w.z);
      mesh.visible = k > 0.01;
      u.uK.value = k;
      u.uGap.value = w.gap;
      u.uWave.value = w.kind === 'wave' ? 1 : 0;
      u.uGirth.value.set(g.side, g.over, g.under);
      if (w.z < TAIL - 60 || w.z > CHIN + 60) w.on = mesh.visible = false;
      _b.subVectors(s.pos, mesh.position).applyQuaternion(_r.copy(mesh.quaternion).invert());
      const past = Math.sign(_b.z) || 1,
        over = w.past && w.past !== past;
      w.past = past;
      if (!over || Math.abs(_b.z) > 90 || high > TALL[w.kind] || k < 0.4) continue;
      if (w.kind === 'song' && Math.abs(wrapAngle(Math.atan2(_b.y, _b.x) - w.gap)) < GAP + 0.05) this.audio.pierce();
      else this.onHurt(_a.set(0, 0, w.dir).applyQuaternion(mesh.quaternion), HURTS[w.kind]);
    }
  }
}
const _a = V(),
  _b = V(),
  _q = new THREE.Quaternion(),
  _r = new THREE.Quaternion(),
  _on = HOLDS.map(([z, a]) => on(z, a, 10));

/** What a crystal sits in where there is no whale to hold it: a fist of black glass, open on one side. */
function burr() {
  const r = seeded(31),
    pos: number[] = [];
  for (let i = 0; i < 22; i++) {
    const a = i * 2.4,
      low = i < 13,
      e = low ? -0.15 - 1.1 * r() : 0.15 + 0.3 * r(),
      d = V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)),
      x = V(-d.z, 0, d.x).normalize(),
      y = V().crossVectors(d, x),
      from = d.clone().multiplyScalar(low ? 3 : 11).add(V(0, -9, 0)),
      long = low ? 20 + 18 * r() : 14 + 10 * r(),
      wide = low ? 5 + 3 * r() : 3 + 1.5 * r(),
      // the upper ones close over it like claws
      tip = from.clone().addScaledVector(d, long).add(V(0, low ? 0 : 13, 0)),
      waist = from.clone().addScaledVector(d, long * 0.55),
      ring = (c: THREE.Vector3, w: number) => Array.from({ length: 5 }, (_, j) => c.clone().addScaledVector(x, Math.cos((j / 5) * TAU) * w).addScaledVector(y, Math.sin((j / 5) * TAU) * w)),
      lo = ring(from, wide),
      hi = ring(waist, wide * 0.62);
    for (let j = 0; j < 5; j++) {
      const k = (j + 1) % 5;
      for (const t of [lo[j], lo[k], hi[j], lo[k], hi[k], hi[j], hi[j], hi[k], tip]) pos.push(t.x, t.y, t.z);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}
const burrMaterial = () =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...AIR, uTime: TIME, uFolds: { value: folds() } },
    vertexShader: 'varying vec3 vW, vO; void main(){ vO = position; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      varying vec3 vW, vO; uniform float uTime; uniform sampler2D uFolds; ${GL_AIR}
      void main(){
        vec3 V = normalize(cameraPosition - vW), n = normalize(cross(dFdx(vW), dFdy(vW))); n *= sign(dot(n, V)); float f = texture2D(uFolds, vO.xy * .023 + vO.z * .03).g, r = pow(1. - max(dot(n, V), 0.), 3.), d = length(vO);
        vec3 o = vec3(.03, .022, .055) * (vec3(4., 2.6, 1.5) * max(dot(n, uSun), 0.) + vec3(.4, .3, .8)) + vec3(3., 2., 1.2) * pow(max(dot(reflect(-V, n), uSun), 0.), 30.) * .5 + vec3(.4, .22, 1.) * r * .6;
        // it is lit from within by what it holds
        o += vec3(2.4, .35, 1.6) * (smoothstep(24., 5., d) * .35 + smoothstep(.035, .0, abs(f - .5)) * smoothstep(42., 12., d) * (.6 + .3 * sin(uTime * 2.2 - d * .2)));
        gl_FragColor = vec4(misty(o, vW), 1.);
      }`,
  });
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
