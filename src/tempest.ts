/* SKYHENGE GUARDIANS / tempest.ts
   The Halo's bomb as it is upgraded in the forge. Two paths, one in use at a time, each level with all of the one before:
     rocks  1  rocks go round in the whirlwind, and fly at whoever is near as it ends
            2  it throws them at enemies all the while
            3  a boulder as big as a house hangs in its mouth, and comes down on what the ship aims at
     twins  1  two whirlwinds that go round one another
            2  they go after whatever the ship aims at, and fast
            3  then they run together into one giant
   How a whirlwind turns is in winds.ts, which asks this at the places where it matters. ways.ts owns one of these and tells it which level is in use. */
import * as THREE from 'three';
import { TAU, clamp, harder, lerp, rand, smooth, wider } from './config';
import { boss } from './gloom';
import { FUME, FUMES, brew } from './fumes';
import { boulder } from './stones';
import { girth, STORM, TALL } from './vapour';
import type { GameManager } from './main';
import type { Level } from './upgrades';
import type { Bomb, Target } from './types';

export const TEMPEST = {
  // rocks
  most: [9, 14, 19], // going round in one whirlwind, by level
  pace: 125,
  far: 95, // metres from its middle that it throws them
  hit: 5,
  bossHit: 2.2,
  every: 0.34, // seconds from one throw to the next
  // the boulder
  size: 7.5,
  fall: 0.75, // seconds it takes to get there
  reach: 105,
  blast: 19,
  blow: 26,
  blowBoss: 15,
  // twins
  apart: 15, // metres from the middle between them
  waltz: 1.5, // radians a second
  small: 0.82,
  chase: 44, // metres a second
  meet: 1.25, // seconds until they run together
  giant: 1.65,
  longer: 1.3, // seconds more that the giant has
  share: 0.62, // of the last blast, for each of two
} as const;

/** Which path is in use, and how far. */
export interface Blown {
  readonly way: 'rocks' | 'twins';
  readonly level: Level;
}
/** What one whirlwind has to it. */
interface Storm {
  readonly b: Bomb;
  readonly way: Blown['way'];
  readonly level: Level;
  /** How big it is to a plain one. */
  k: number;
  age: number;
  /** The other of two, and the middle between them, which is what walks. */
  mate: Storm | null;
  turn: number;
  readonly mid: THREE.Vector3;
  throwT: number;
}
interface Rock {
  /** The whirlwind it goes round in, or null once it flies. */
  s: Storm | null;
  a: number;
  h: number;
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  readonly q: THREE.Quaternion;
  readonly w: THREE.Vector3;
  size: number;
  big: number;
  life: number;
  t: Target | null;
}
const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _c = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  _m = new THREE.Matrix4(),
  _s = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  ROCKS = 40,
  EARTH = [
    [1, 1, 1],
    [1, 0.86, 0.7],
    [0.88, 0.66, 0.48],
    [0.66, 0.44, 0.31],
  ] as const;

/** Rock as the wind tore it out of the ground: cut flat where it broke, pale on those faces, with the storm's light in its cracks. */
function hide() {
  brew();
  const m = new THREE.MeshStandardMaterial({ color: 0x8d7f78, roughness: 0.9, flatShading: true });
  m.onBeforeCompile = s => {
    s.uniforms.uFume = FUME;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt=position*1.4+float(gl_InstanceID)*1.7;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vAt;\n${FUMES}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat worn=fume(vAt.xy)*.5+fume(vAt.zy*2.3+3.)*.3+fume(vAt.xz*5.)*.2, crack=thread(vAt.xy*.6+worn*.2)*thread(vAt.zy*.5+2.);\ndiffuseColor.rgb*=.45+worn*1.1;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(.5,1.9,1.2)*smoothstep(.12,.5,crack)*1.3;');
  };
  return m;
}

export class Tempest {
  private arm: Blown | null = null;
  private readonly storms = new Map<Bomb, Storm>();
  private readonly rocks: Rock[] = [];
  private readonly mesh: THREE.InstancedMesh;
  private readonly great: { s: Storm | null; readonly p: THREE.Vector3; readonly from: THREE.Vector3; readonly to: THREE.Vector3; t: Target | null; k: number; fly: number; n: number; readonly m: THREE.Mesh };
  private clock = 0;

  constructor(
    scene: THREE.Scene,
    private readonly game: GameManager,
  ) {
    const stuff = hide();
    this.mesh = new THREE.InstancedMesh(boulder(41, 9, 2), stuff, ROCKS);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceMatrix.array.fill(0);
    this.mesh.frustumCulled = false;
    const m = new THREE.InstancedMesh(boulder(57, 15, 4), stuff, 1);
    m.setMatrixAt(0, _m.identity());
    m.frustumCulled = false;
    this.mesh.visible = m.visible = false;
    scene.add(this.mesh, m);
    this.great = { s: null, p: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), t: null, k: 0, fly: -1, n: 0, m };
    for (let i = 0; i < ROCKS; i++) this.rocks.push({ s: null, a: 0, h: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion().random(), w: new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(), size: 1, big: 0, life: 0, t: null });
  }
  fit(arm: Blown | null) {
    if (arm?.way !== this.arm?.way || arm?.level !== this.arm?.level) this.clear();
    this.arm = arm;
  }
  get on() {
    const g = this.game;
    return g.below || g.skiff.st.bomb !== 'whirl' ? null : this.arm;
  }
  clear() {
    this.storms.clear();
    for (const r of this.rocks) ((r.life = 0), (r.s = null));
    const g = this.great;
    g.s = null;
    g.fly = -1;
    g.k = 0;
    this.mesh.visible = g.m.visible = false;
  }
  /** How big a whirlwind is to a plain one of its size, how much of the last blast is its own, and how much of it shows its power. */
  size(b: Bomb) {
    return this.storms.get(b)?.k ?? 1;
  }
  share(b: Bomb) {
    return this.storms.get(b)?.mate ? TEMPEST.share : 1;
  }
  might(b: Bomb) {
    return this.storms.get(b)?.level ?? (b.well <= 0 && b.life > 0 ? (this.on?.level ?? 0) : 0);
  }
  /** What the air in it is dyed: brown with the ground it tore up, or a storm's green. */
  tint(b: Bomb) {
    const s = this.storms.get(b),
      way = s?.way ?? this.on?.way;
    return way === 'rocks' ? EARTH[this.might(b)] : STORM[way ? (s?.mate || s?.k !== TEMPEST.giant ? Math.min(2, this.might(b)) : 3) : 0];
  }
  /** How far from where it lands it reaches whoever is there as it opens. */
  wide(n: number) {
    return this.on?.way === 'twins' ? wider(n) * TEMPEST.small + TEMPEST.apart / 22 : wider(n);
  }

  /* ---------- it has landed ---------- */
  landed(b: Bomb, up: THREE.Vector3) {
    const on = this.on,
      g = this.game;
    if (!on) return;
    const s: Storm = { b, way: on.way, level: on.level, k: 1, age: 0, mate: null, turn: rand(TAU), mid: b.p.clone(), throwT: 0.25 };
    this.storms.set(b, s);
    if (on.way === 'rocks') {
      const n = TEMPEST.most[on.level - 1];
      for (let i = 0; i < n; i++) this.pick(s, 0.05 + (i / n) * 0.55);
      if (on.level > 2) {
        const G = this.great;
        G.s = s;
        G.k = 0;
        G.fly = -1;
        G.n = b.n;
      }
      g.audio.rocksUp(b.p.x, b.p.z);
      return;
    }
    s.k = TEMPEST.small;
    const o = g.bay.launch(b.p, up, 0, null, 'whirl', b.n);
    o.well = b.well;
    o.life = 9;
    o.v.set(0, 0, 0);
    o.along.set(0, 0, 0);
    o.p.copy(b.p);
    const t: Storm = { b: o, way: 'twins', level: on.level, k: TEMPEST.small, age: 0, mate: s, turn: s.turn + Math.PI, mid: s.mid, throwT: 0 };
    s.mate = t;
    this.storms.set(o, t);
    g.audio.twins(b.p.x, b.p.z);
  }
  /** Where it is to walk, in `o`, in metres a second. True if this is not left to winds.ts. */
  walk(b: Bomb, near: Target | null, up: THREE.Vector3, o: THREE.Vector3, dt: number) {
    const s = this.storms.get(b);
    if (!s || s.way !== 'twins') return false;
    s.age += dt;
    // both follow the same middle, and only one of them moves it
    const first = !s.mate || s.turn < s.mate.turn,
      { mid } = s;
    if (first) {
      const aimed = s.level > 1 ? this.aimed(b.p, up) : null,
        to = aimed ?? near?.pos ?? null;
      if (to) {
        _a.subVectors(to, mid);
        _a.addScaledVector(up, -_a.dot(up));
        const d = _a.length();
        if (d > 1) mid.addScaledVector(_a.divideScalar(d), Math.min(d, (aimed ? TEMPEST.chase : 15) * dt));
      }
    }
    if (s.mate && s.level > 2 && s.age > TEMPEST.meet) {
      if (!first) return this.join(s);
    }
    // nearer and nearer before they meet
    const R = !s.mate ? 0 : TEMPEST.apart * wider(b.n) * smooth(0, 0.5, s.age) * (s.level > 2 ? smooth(TEMPEST.meet, TEMPEST.meet - 0.5, s.age) : 1);
    s.turn += TEMPEST.waltz * (s.level > 2 ? 1 + 2.5 * smooth(0.5, TEMPEST.meet, s.age) : 1) * dt;
    _b.crossVectors(up, Math.abs(up.x) < 0.9 ? _c.set(1, 0, 0) : _c.set(0, 0, 1)).normalize();
    _c.crossVectors(up, _b);
    o.copy(mid).addScaledVector(_b, Math.cos(s.turn) * R).addScaledVector(_c, Math.sin(s.turn) * R).sub(b.p);
    o.addScaledVector(up, -o.dot(up)).multiplyScalar(Math.min(6, 1 / dt)).clampLength(0, 90);
    return true;
  }
  /** What the ship aims at, as far as a whirlwind standing at `p` can go there. */
  private aimed(p: THREE.Vector3, up: THREE.Vector3) {
    const g = this.game,
      s = g.skiff;
    if (g.lock?.alive) return g.lock.pos;
    const d = g.rig.aim,
      far = clamp(p.distanceTo(s.pos), 30, 140),
      h = _a.subVectors(p, s.pos).dot(up);
    return _d.copy(s.pos).addScaledVector(d, far).addScaledVector(up, h);
  }
  /** Two become one: `s` goes out in the other. */
  private join(s: Storm) {
    const g = this.game,
      o = s.mate!,
      { b } = o;
    o.mate = s.mate = null;
    o.k = TEMPEST.giant;
    b.p.copy(o.mid);
    b.well += TEMPEST.longer;
    this.storms.delete(s.b);
    s.b.well = 0;
    g.bay.douse(s.b, true);
    g.audio.whirlsMeet(b.p.x, b.p.z, b.well);
    g.rig.shake(0.35);
    g.rig.punch(6);
    _a.set(0, 1, 0);
    g.winds.burst(_b.copy(b.p).addScaledVector(_a, 9), _a, 26 * wider(b.n), 0.7);
    return true;
  }

  /* ---------- rocks ---------- */
  private pick(s: Storm, h: number) {
    const r = this.rocks.find(o => o.life <= 0);
    if (!r) return;
    r.s = s;
    r.a = rand(TAU);
    r.h = h;
    r.size = rand(0.7, 1.75) * (1 + 0.1 * s.b.n);
    r.big = 0;
    r.life = 99;
    r.t = null;
    this.place(r);
  }
  private up(o: THREE.Vector3) {
    const { deep } = this.game.world;
    return deep?.on ? o.set(0, 1, 0).applyQuaternion(deep.orbit.tilt) : o.set(0, 1, 0);
  }
  private place(r: Rock) {
    const s = r.s!,
      big = wider(s.b.n) * s.k,
      R = girth(r.h) * big * 0.95 + 1.5,
      { deep } = this.game.world;
    _a.set(Math.cos(r.a) * R, r.h * TALL * big, Math.sin(r.a) * R);
    if (deep?.on) _a.applyQuaternion(deep.orbit.tilt);
    r.p.copy(s.b.p).add(_a);
  }
  /** One of them leaves for somebody, or for nowhere. */
  private fling(r: Rock, t: Target | null, mid: THREE.Vector3) {
    r.s = null;
    r.t = t;
    r.life = 1.5;
    if (t) r.v.subVectors(t.pos, r.p).setLength(TEMPEST.pace);
    else r.v.subVectors(r.p, mid).setLength(TEMPEST.pace * 0.55).y += 14;
  }
  private foes(at: THREE.Vector3) {
    const g = this.game;
    return g.targets.filter(c => c.alive && c.kind !== 'gong' && !(c.kind === 'seal' && !g.tunnel.fair(c)) && c.pos.distanceTo(at) - (c.kind === 'core' ? c.rad : 0) < TEMPEST.far && g.world.sight(at, c.pos)).sort((a, b) => a.pos.distanceToSquared(at) - b.pos.distanceToSquared(at));
  }
  /** One slice of a whirlwind that stands. */
  turn(b: Bomb, dt: number) {
    const s = this.storms.get(b);
    if (!s || s.way !== 'rocks') return;
    s.age += dt;
    if (s.level < 2 || (s.throwT -= dt) > 0) return;
    s.throwT = TEMPEST.every;
    const mid = this.up(_d).multiplyScalar(14 * wider(b.n)).add(b.p).clone(),
      all = this.foes(mid);
    if (!all.length) return;
    // whoever it can't carry first
    const t = all.find(c => c.pos.distanceTo(b.p) > 24) ?? all[0],
      r = this.rocks.filter(o => o.s === s && o.life > 0).sort((p, q) => p.p.distanceToSquared(t.pos) - q.p.distanceToSquared(t.pos))[0];
    if (!r) return;
    this.fling(r, t, mid);
    this.game.audio.hurls(r.p.x, r.p.z);
    this.pick(s, 0.03);
  }
  /** It goes: everything in it is thrown. `p` is its foot. */
  hurled(b: Bomb) {
    const s = this.storms.get(b);
    if (!s) return;
    this.storms.delete(b);
    if (s.mate) s.mate.mate = null;
    if (s.way !== 'rocks') return;
    const mid = this.up(_d).multiplyScalar(14 * wider(b.n)).add(b.p).clone(),
      all = this.foes(mid);
    this.rocks.filter(o => o.s === s && o.life > 0).forEach((r, i) => this.fling(r, all.length && i < all.length * 3 ? all[i % all.length] : null, mid));
    const G = this.great,
      g = this.game;
    if (G.s !== s) return;
    G.s = null;
    G.fly = 0;
    G.k = 1;
    G.from.copy(G.p);
    G.t = g.lock?.alive && g.lock.pos.distanceTo(G.p) < TEMPEST.reach * 1.6 ? g.lock : (all.find(boss) ?? all[0] ?? null);
    if (G.t) G.to.copy(G.t.pos);
    else {
      G.to.copy(g.rig.aim).multiplyScalar(40).add(G.p);
      G.to.y = Math.max(G.to.y - 30, g.world.ground(G.to.x, G.to.z, G.to.y));
    }
    g.audio.heaves(G.p.x, G.p.z);
  }
  private shatter(p: THREE.Vector3, v: THREE.Vector3, k: number) {
    const { fx } = this.game;
    for (let i = 0; i < 5 * k; i++) fx.shard(p.x, p.y, p.z, -v.x * 0.2 + rand(-18, 18), -v.y * 0.2 + rand(-8, 20), -v.z * 0.2 + rand(-18, 18), rand(0.5, 1.1), rand(0.3, 0.8) * Math.sqrt(k), 0.34, 0.32, 0.34);
    for (let i = 0; i < 3 * k; i++) fx.puff(p.x, p.y, p.z, rand(-9, 9) * k, rand(-4, 9), rand(-9, 9) * k, rand(0.4, 0.8), rand(0.9, 1.8) * Math.sqrt(k), 0.66, 0.62, 0.58);
  }
  /** The boulder comes down. */
  private impact() {
    const g = this.game,
      G = this.great,
      p = G.p.clone(),
      R = TEMPEST.blast * wider(G.n),
      hard = harder(G.n);
    G.fly = -1;
    G.k = 0;
    _b.subVectors(G.to, G.from).normalize();
    for (const c of [...g.targets]) {
      if (!c.alive || (c.kind === 'seal' && !g.tunnel.fair(c)) || _a.subVectors(c.pos, p).length() - (c.kind === 'core' ? c.rad : Math.sqrt(g.reachOf(c))) > R) continue;
      _a.normalize();
      const way = _a.clone();
      g.winds.knock(c, way, 60);
      g.asBomb(() => g.winds.hurt(c, way, (boss(c) ? TEMPEST.blowBoss : TEMPEST.blow) * hard * g.might('bomb', c)));
    }
    for (const o of g.drones.orbs.items) if (o.life > 0 && !o.back && o.held === null && o.p.distanceTo(p) < R) g.drones.fizz(o);
    for (const q of g.bay.barrels) if (q.alive && q.p.distanceTo(p) < R) g.bay.light(q, 0.06);
    for (const h of g.bay.shells) if (h.hp > 0 && h.p.distanceTo(p) < R) g.chip(h, 99);
    this.shatter(p, _b.multiplyScalar(60), 7);
    g.winds.burst(p, _c.set(0, 1, 0), R * 0.95, 0.8);
    g.fx.flash(p.x, p.y, p.z, 9, 0.16, 1.6, 2.2, 1.7);
    g.fx.shock(p.x, p.y, p.z, R * 1.2, 0.5, 1.1, 1.5, 1.2, true);
    g.audio.boulder(p.x, p.z);
    g.land?.blown?.(p, R);
    g.wave(p, 1.2);
    g.rig.shake(clamp(0.9 - p.distanceTo(g.skiff.pos) / 140, 0.2, 0.7));
    g.hitstop = 0.05;
  }
  step(dt: number) {
    const g = this.game,
      w = g.world,
      G = this.great;
    for (const [b, s] of this.storms) if (b.life <= 0 && b.well <= 0) this.lose(b, s);
    for (const r of this.rocks) {
      if (r.life <= 0) continue;
      r.big = Math.min(1, r.big + dt * 4);
      if (r.s) {
        if (!this.storms.has(r.s.b)) {
          r.life = 0;
          r.s = null;
          continue;
        }
        r.a += dt * (6.4 - 4 * r.h);
        r.h += (0.62 - r.h) * dt * 0.35;
        this.place(r);
        continue;
      }
      r.life -= dt;
      if (r.t?.alive) {
        _a.subVectors(r.t.pos, r.p);
        const d = _a.length(),
          near = Math.sqrt(g.reachOf(r.t)) + (r.t.kind === 'core' ? r.t.rad * 0.7 : 0) + 1.5;
        r.v.lerp(_a.setLength(TEMPEST.pace), 1 - Math.exp(-10 * dt));
        if (d < near + TEMPEST.pace * dt) {
          _b.copy(r.v).normalize();
          g.winds.knock(r.t, _b, 26);
          const c = r.t;
          g.asBomb(() => g.winds.hurt(c, _b.clone(), (boss(c) ? TEMPEST.bossHit : TEMPEST.hit) * g.might('bomb', c)));
          g.audio.smash(r.p.x, r.p.z);
          this.shatter(r.p, r.v, 1);
          r.life = 0;
          continue;
        }
      } else r.v.y -= 30 * dt;
      r.p.addScaledVector(r.v, dt);
      if (w.solid(r.p.x, r.p.y, r.p.z)) {
        this.shatter(r.p, r.v, 0.8);
        r.life = 0;
      }
    }
    if (G.s) {
      G.k = Math.min(1, G.k + dt / 1.6);
      const big = wider(G.n);
      this.up(_a);
      G.p.copy(G.s.b.p).addScaledVector(_a, lerp(0.35, 0.92, smooth(0, 1, G.k)) * TALL * big);
      G.p.x += Math.sin(this.clock * 2.1) * 1.4;
      G.p.z += Math.cos(this.clock * 1.7) * 1.4;
    } else if (G.fly >= 0) {
      if (G.t?.alive) G.to.copy(G.t.pos);
      const k = (G.fly = Math.min(1, G.fly + dt / TEMPEST.fall)),
        e = k * k;
      this.up(_a);
      G.p.lerpVectors(G.from, G.to, e).addScaledVector(_a, Math.sin(Math.PI * Math.sqrt(k)) * 13 * (1 - k));
      if (k >= 1 || (k > 0.3 && w.solid(G.p.x, G.p.y, G.p.z))) this.impact();
    }
  }
  private lose(b: Bomb, s: Storm) {
    this.storms.delete(b);
    if (s.mate) s.mate.mate = null;
    if (this.great.s === s) this.great.s = null;
  }
  update(dt: number) {
    this.clock += dt;
  }
  paint(dt: number) {
    const G = this.great,
      { fx } = this.game;
    let n = 0;
    for (const r of this.rocks) {
      if (r.life <= 0) continue;
      r.q.premultiply(_q.setFromAxisAngle(r.w, dt * (r.s ? 3 : 9)));
      this.mesh.setMatrixAt(n++, _m.compose(r.p, r.q, _s.setScalar(r.size * r.big)));
      if (!r.s && dt && Math.random() < 0.6) fx.puff(r.p.x, r.p.y, r.p.z, r.v.x * 0.15, r.v.y * 0.15, r.v.z * 0.15, rand(0.25, 0.45), rand(0.6, 1.1), 0.74, 0.7, 0.66);
    }
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    G.m.visible = !!G.s || G.fly >= 0;
    if (!G.m.visible) return;
    G.m.position.copy(G.p);
    G.m.rotation.set(this.clock * (G.fly >= 0 ? 4 : 0.9), this.clock * 1.3, 0);
    G.m.scale.setScalar(TEMPEST.size * wider(G.n) * lerp(0.15, 1, smooth(0, 1, G.k)) * (G.fly >= 0 ? 1 : 0.94 + 0.06 * Math.sin(this.clock * 9)));
    if (G.fly >= 0 && dt) for (let i = 0; i < 2; i++) fx.puff(G.p.x + rand(-4, 4), G.p.y + rand(-4, 4), G.p.z + rand(-4, 4), 0, 0, 0, rand(0.4, 0.7), rand(2, 3.6), 0.78, 0.76, 0.7);
  }
}
