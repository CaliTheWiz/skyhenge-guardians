/* SKYHENGE GUARDIANS / hunt.ts
   The first part of the fight with the Void Whale, which is a chase: it swims round the great world with its back out of the clouds, and a ship has to catch up
   with it, fly along it and break the nine crystals that hold the void's crust on. It never minds a ship on its back: what it does, it does with
   all of itself. It sings, and a wall of sound runs down its body with one way through. It lifts its tail out of the sky and brings it down, and a wave goes out
   over the clouds. It turns right over, with a fin on either side of it as long as a bridge. Whoever falls behind sees it leap again, ahead of
   them, so nobody has to go and look for it. */
import * as THREE from 'three';
import { AIR, GL_AIR } from './air';
import { TAU, clamp, damp, rand, smooth, wrapAngle } from './config';
import { BIG, BURNT, CHIN, HOLDS, TAIL, on } from './leviathan';
import { folds } from './stream';
import { TIME } from './textures';
import { gem, gemMaterial } from './titan';
import { PropBatch } from './world';
import type { AudioEngine } from './audio';
import type { PlayerSkiff } from './entities';
import type { Orb } from './orbit';
import type { SandMark } from './types';
import type { Near, Whale } from './whale';
import type { Prop } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const HP = 24,
  /** How far behind a crystal a ship is meant to come up. */
  BACK = 86,
  /** How hard each of the things it does hits. */
  HURTS = { song: 15, wave: 18, fin: 14 } as const,
  /** Sound: how far out from its spine a wall of it begins and ends, how fast it runs down the body, and how wide the way through is, in radians to either side. */
  SONG = { from: 70, to: 420, pace: 330, gap: 0.42, warn: 1.7, apart: 1.3 } as const,
  /** The tail: how high it goes, how long it hangs there, how fast the wave goes out, how far and how high. */
  SLAM = { high: 480, warn: 2.6, pace: 270, far: 1250, tall: 86 } as const,
  ROLL = 7,
  /** What it does with a ship on its back in each third of the hunt, over and over. Whoever comes up from behind meets its tail instead. */
  PLAN = [['song', 'roll'], ['roll', 'song', 'song'], ['song', 'roll', 'song', 'leap']] as const;
type Move = (typeof PLAN)[number][number] | 'slam';
interface Wall {
  readonly mesh: THREE.Mesh<THREE.RingGeometry, THREE.ShaderMaterial>;
  /** Where along the body it is, and where in it the way through. */
  z: number;
  gap: number;
  turn: number;
  /** Which side of it the ship is on, 0 before anybody has looked. */
  past: number;
  on: boolean;
}

export class Hunt {
  readonly root = new THREE.Group();
  readonly marks: SandMark[];
  /** It has been seen, and has not lost its last crystal yet. */
  begun = false;
  left = HOLDS.length;
  /** It has been freed: it only swims, and minds nobody. */
  free = false;
  /** Seconds to the next time it leaps only because it can. */
  private joy = 9;
  private readonly gems: Prop[];
  private readonly walls: Wall[];
  private readonly wave: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>;
  private readonly hit = { at: V(), t: -1, struck: false };
  /** Seconds to the next thing it does, which one that is, and how long it has been at the one before. */
  private rest = 6;
  private next = 0;
  private move: Move | null = null;
  private t = 0;
  private sung = 0;
  /** Seconds the ship has been too far behind to see it. */
  private lost = 0;
  /** Where along the body the ship was, and how fast it comes along it. */
  private wasZ = 0;
  private gains = 0;
  /** Which side it leapt from last. */
  private side = 1;
  /** Which way it turned over last, and seconds until a fin can touch the ship again. */
  private over = 1;
  private finT = 0;
  onStart: () => void = () => {};
  /** A crystal has broken: where, and how many are left. */
  onBreak: (at: THREE.Vector3, left: number) => void = () => {};
  /** The tail comes down. */
  onSlam: (at: THREE.Vector3) => void = () => {};
  /** Something of it hits the ship: which way, and how hard. True if it did. */
  onHurt: (way: THREE.Vector3, much: number) => void = () => {};

  constructor(
    private readonly whale: Whale,
    private readonly orb: Orb,
    /** The line it swims beside: what stands straight up from the plane of the way round. */
    private readonly pole: THREE.Vector3,
    private readonly audio: AudioEngine,
  ) {
    const mat = gemMaterial();
    Object.assign(mat.uniforms, AIR);
    mat.fragmentShader = `${GL_AIR}\n${mat.fragmentShader.replace('gl_FragColor = vec4(c, 1.);', 'gl_FragColor = vec4(misty(c, vW), 1.);')}`;
    const gems = new PropBatch(this.root, gem(2.3, 6, 9, 5), mat, HOLDS.length, { tint: true, still: false });
    this.gems = HOLDS.map(() => gems.add());
    this.marks = HOLDS.map(() => ({ kind: 'sand', role: 'boss', pos: V(), vel: V(), r2: 25 * 25, alive: false, sh: 0, hp: 0, hit: 0 }));
    const g = new THREE.RingGeometry(SONG.from, SONG.to, 96, 3);
    this.walls = Array.from({ length: 5 }, () => {
      const mesh = new THREE.Mesh(g, songMaterial());
      mesh.visible = false;
      mesh.renderOrder = 5;
      mesh.frustumCulled = false;
      this.root.add(mesh);
      return { mesh, z: 0, gap: 0, turn: 0, past: 0, on: false };
    });
    this.wave = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 128, 6, true), waveMaterial());
    this.wave.visible = false;
    this.wave.renderOrder = 4;
    this.wave.frustumCulled = false;
    this.root.add(this.wave);
  }
  /** Everything back to how it was before anybody came. */
  begin() {
    const { whale } = this;
    this.begun = this.free = false;
    whale.body.waking = 0;
    this.left = HOLDS.length;
    this.rest = 6;
    this.next = this.lost = this.sung = 0;
    this.move = null;
    this.hit.t = -1;
    whale.body.bare.fill(0);
    whale.lift = whale.turn = whale.song = 0;
    whale.course = null;
    this.marks.forEach(m => Object.assign(m, { hp: HP, hit: 0, alive: false }));
    for (const w of this.walls) w.on = w.mesh.visible = false;
    this.wave.visible = false;
  }
  /** Nothing of the void is left on it. */
  release() {
    const { whale } = this;
    this.begin();
    this.free = true;
    this.left = 0;
    this.joy = 0;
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
    if (c.hp > 0) return false;
    c.alive = false;
    this.left--;
    this.onBreak(c.pos, this.left);
    // it feels that one, and leaps where a third of them have gone
    if (this.move !== 'slam') this.end(this.left % 3 ? Math.max(2.5, this.rest) : 0.8);
    if (this.left && !(this.left % 3)) this.next = -1;
    return true;
  }
  private end(rest: number) {
    this.move = null;
    this.rest = rest;
    this.t = 0;
    this.whale.lift = 0;
    this.whale.song = 0;
  }

  /** `n` is where the ship is against its body, and `here` whether it is anywhere near this world. */
  update(dt: number, s: PlayerSkiff, n: Near, here: boolean) {
    const { whale, orb, marks, gems } = this,
      { body } = whale,
      far = -n.deep;
    this.t += dt;
    if (this.free) {
      for (const g of gems) g.visible = false;
      if (here) this.play(dt, s, n);
      return;
    }
    if (here && !this.begun && s.vel.length() > 50) {
      this.begun = true;
      this.leap(s);
      this.onStart();
    }
    if (this.begun) {
      // it goes round the way the ship does, beside the way round, not on it
      _u.subVectors(s.pos, orb.at).normalize();
      const sense = Math.sign(_a.crossVectors(_u, s.vel).dot(this.pole)) || 1;
      whale.course ??= { pole: this.pole, sense, off: 0.72 };
      if (far > 570) whale.course.sense = sense;
      // as fast as whoever flies beside it, and a little more or less, so that they come up behind the next crystal; and it waits for whoever is behind
      const rate = dt > 0 ? clamp((n.z - this.wasZ) / dt, -200, 200) : 0;
      this.wasZ = n.z;
      this.gains = damp(this.gains, rate, 5, dt);
      let next = 0,
        best = Infinity;
      marks.forEach((m, i) => {
        const d = Math.abs(_on[i].p.z - BACK - n.z);
        if (m.hp > 0 && d < best) [best, next] = [d, _on[i].p.z - BACK];
      });
      if (n.deep > -190) whale.pace = clamp(whale.pace + (this.gains - clamp((next - n.z) * 0.6, -80, 80)) * 1.6 * dt, 62, 320);
      else whale.pace = damp(whale.pace, far > 380 ? 74 : 92, 2, dt);
      this.lost = here && far > 830 && whale.doing === 'swim' ? this.lost + dt : 0;
      if (this.lost > 5 && !this.move) this.leap(s);
      if (this.left && here && whale.doing === 'swim' && whale.high > -130 && !this.move && far < 460 && (this.rest -= dt) < 0) this.start(n.z < TAIL + 110 * BIG);
      if (this.move) this.go(dt);
    }
    this.sing(dt, s);
    this.roll(dt, s);
    this.surge(dt, s);
    // the crystals, where the body has them
    marks.forEach((m, i) => {
      const [z, a] = HOLDS[i],
        { p, n: way } = _on[i],
        g = gems[i];
      m.hit = Math.max(0, m.hit - dt * 5);
      _b.copy(m.pos);
      body.place(p.z, p.x, p.y, m.pos, _q);
      if (dt > 0) m.vel.subVectors(m.pos, _b).divideScalar(dt);
      if (m.vel.lengthSq() > 400 ** 2) m.vel.set(0, 0, 0);
      const high = m.pos.distanceTo(orb.at) - orb.R;
      m.alive = m.hp > 0 && this.begun && high > -10;
      g.visible = m.hp > 0;
      if (m.hp > 0) {
        g.position.copy(m.pos);
        g.quaternion.setFromUnitVectors(_a.set(0, 1, 0), way).premultiply(_q);
        g.scale.setScalar(14 * (1 + 0.04 * Math.sin(TIME.value * 2.6 + z) + 0.14 * m.hit));
        const k = (0.75 + 0.25 * Math.sin(TIME.value * 3 + a * 3)) * (1 + 1.6 * m.hit);
        g.tint.setRGB(3 * k, 0.55 * k, 1.9 * k);
      } else body.bare[i] = Math.min(BURNT, body.bare[i] + dt * 90);
    });
  }
  /** Free: round the world with whoever comes, and out of the clouds now and then. */
  private play(dt: number, s: PlayerSkiff, n: Near) {
    const { whale, orb } = this;
    if (whale.doing !== 'swim') return;
    _u.subVectors(s.pos, orb.at).normalize();
    const sense = Math.sign(_a.crossVectors(_u, s.vel).dot(this.pole)) || 1;
    whale.course ??= { pole: this.pole, sense, off: 0.72 };
    whale.pace = damp(whale.pace, -n.deep < 190 ? clamp(s.vel.length() * 0.8, 62, 200) : 84, 1, dt);
    if ((this.joy -= dt) > 0) return;
    // not from under a ship that is on its back
    if (n.deep > -150) return void (this.joy = 6);
    this.joy = rand(26, 40);
    if (-n.deep > 700 && s.vel.length() > 50) {
      whale.course.sense = sense;
      whale.ahead(s.pos, s.vel, (this.side *= -1));
    }
    whale.leap();
  }
  private leap(s: PlayerSkiff) {
    this.end(rand(5, 6.5));
    this.lost = 0;
    this.whale.ahead(s.pos, s.vel, (this.side *= -1));
    this.whale.leap();
  }
  private start(behind: boolean) {
    const plan = PLAN[this.act],
      move: Move = this.next < 0 ? 'leap' : behind ? 'slam' : plan[this.next % plan.length];
    if (move !== 'slam') this.next = this.next < 0 ? 0 : this.next + 1;
    if (move === 'leap') return this.dive();
    this.move = move;
    this.t = this.sung = 0;
    const p = this.whale.head;
    if (move === 'song') this.audio.leviathan(1, 0);
    else if (move === 'slam') this.audio.heave(p.x, p.z);
    else {
      this.audio.gust();
      this.over *= -1;
    }
  }
  /** Under, and up again ahead: from where it is, so that nobody sees it go anywhere else. */
  private dive() {
    this.end(7);
    this.whale.leap();
  }
  /** What it is at, from its beginning to its end. */
  private go(dt: number) {
    const { whale, act, t } = this;
    if (this.move === 'song') {
      const many = 2 + act;
      whale.song = damp(whale.song, t < SONG.warn + (many - 1) * SONG.apart + 0.3 ? 1 : 0, 3.2, dt);
      if (t > SONG.warn + this.sung * SONG.apart && this.sung < many) {
        const w = this.walls.find(q => !q.on);
        if (w) {
          w.on = true;
          w.z = CHIN - 10;
          w.past = 0;
          // the way through is somewhere a ship can get to: never under it, and not where the last one was
          const last = this.walls.filter(q => q.on && q !== w).at(-1)?.gap ?? Math.PI / 2;
          w.gap = clamp(last + (Math.random() < 0.5 ? -1 : 1) * rand(0.7, 1.25), -0.05, Math.PI + 0.05);
          if (Math.abs(w.gap - last) < 0.45) w.gap = Math.PI - w.gap;
          w.turn = act > 1 ? rand(-0.3, 0.3) : 0;
        }
        this.audio.ringOut(this.sung, whale.head.x, whale.head.z);
        this.sung++;
      }
      if (t > SONG.warn + many * SONG.apart + 1.2) this.end(rand(3.4, 4.6) - act * 0.7);
    } else if (this.move === 'slam') {
      whale.lift = t < SLAM.warn ? SLAM.high * smooth(0, SLAM.warn * 0.8, t) : SLAM.high * (1 - Math.min(1, (t - SLAM.warn) / 0.34) ** 2);
      if (t > SLAM.warn + 0.34) {
        const p = whale.body.bones[1];
        this.hit.at.subVectors(p, this.orb.at).normalize();
        this.hit.t = 0;
        this.hit.struck = false;
        this.onSlam(p);
        this.end(rand(3.6, 5) - act * 0.7);
      }
    } else if (this.move === 'roll') {
      whale.turn = this.over * TAU * smooth(0, ROLL, t);
      if (t > ROLL) {
        whale.turn = 0;
        this.end(rand(3, 4) - act * 0.5);
      }
    }
  }
  /** Walls of sound, each running down the body from the chin to the tail. */
  private sing(dt: number, s: PlayerSkiff) {
    for (const w of this.walls) {
      if (!w.on) continue;
      w.z -= SONG.pace * dt;
      w.gap += w.turn * dt;
      const { mesh } = w,
        z = clamp(w.z, TAIL, CHIN);
      this.whale.body.place(z, 0, 0, mesh.position, mesh.quaternion);
      if (w.z !== z) mesh.position.addScaledVector(_a.set(0, 0, 1).applyQuaternion(mesh.quaternion), w.z - z);
      const k = smooth(CHIN, CHIN - 90, w.z) * smooth(TAIL - 170, TAIL - 20, w.z);
      mesh.visible = k > 0.01;
      mesh.material.uniforms.uK.value = k;
      mesh.material.uniforms.uGap.value = w.gap;
      if (w.z < TAIL - 170) w.on = mesh.visible = false;
      // does it go over the ship? What counts is where the ship is against the body, off its ends too
      _b.subVectors(s.pos, mesh.position).applyQuaternion(_r.copy(mesh.quaternion).invert());
      const r = Math.hypot(_b.x, _b.y),
        past = Math.sign(_b.z) || 1,
        over = w.past && w.past !== past;
      w.past = past;
      if (!over || r > SONG.to || k < 0.4) continue;
      if (Math.abs(wrapAngle(Math.atan2(_b.y, _b.x) - w.gap)) < SONG.gap + 0.06) this.audio.pierce();
      else this.onHurt(_a.set(0, 0, -1).applyQuaternion(mesh.quaternion), HURTS.song);
    }
  }
  /** Its fins, which are in the way at any time, and hit while it turns over. */
  private roll(dt: number, s: PlayerSkiff) {
    this.finT -= dt;
    if (s.phased) return;
    const { body } = this.whale;
    for (const side of [-1, 1]) {
      body.tip(side, 0.05, _a);
      body.tip(side, 0.5, _b);
      body.tip(side, 0.97, _c);
      for (const [p, q, wide] of [[_a, _b, 25 * BIG], [_b, _c, 18 * BIG]] as const) {
        const go = _d.subVectors(q, p),
          f = clamp(_e.subVectors(s.pos, p).dot(go) / go.lengthSq(), 0, 1),
          off = _e.addScaledVector(go, -f),
          d = off.length();
        if (d > wide || this.finT > 0) continue;
        this.finT = 0.8;
        off.divideScalar(d || 1);
        this.onHurt(off, this.whale.turn ? HURTS.fin : 0);
      }
    }
  }
  /** The wave its tail sends out over the clouds. */
  private surge(dt: number, s: PlayerSkiff) {
    const { hit, wave, orb } = this;
    if (hit.t < 0) return;
    hit.t += dt;
    const R = 20 + hit.t * SLAM.pace,
      a = R / orb.R,
      k = smooth(SLAM.far, SLAM.far * 0.55, R) * smooth(0, 0.25, hit.t),
      u = wave.material.uniforms;
    wave.visible = k > 0.01;
    if (!wave.visible) return void (hit.t = -1);
    // a hoop lying on the world, larger and lower down its side the further it gets
    wave.position.copy(orb.at);
    wave.quaternion.setFromUnitVectors(_a.set(0, 1, 0), hit.at);
    u.uAngle.value = a;
    u.uK.value = k;
    u.uR.value = orb.R;
    _u.subVectors(s.pos, orb.at);
    const high = _u.length() - orb.R,
      off = Math.acos(clamp(_u.normalize().dot(hit.at), -1, 1)) * orb.R;
    if (hit.struck || Math.abs(off - R) > SLAM.pace * dt + 14) return;
    hit.struck = true;
    if (high < SLAM.tall * k) this.onHurt(_u, HURTS.wave);
  }
}
const _a = V(),
  _b = V(),
  _c = V(),
  _d = V(),
  _e = V(),
  _u = V(),
  _q = new THREE.Quaternion(),
  _r = new THREE.Quaternion(),
  _on = HOLDS.map(([z, a]) => on(z, a, 6));

/** Sound that can be seen: rings within rings that shiver as they go, violet, with the way through dark and a gold edge to either side of it. */
const songMaterial = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: TIME, uK: { value: 0 }, uGap: { value: 0 } },
    vertexShader: 'varying vec2 v; void main(){ v = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `
      varying vec2 v; uniform float uTime, uK, uGap;
      void main(){
        float r = length(v), a = atan(v.y, v.x) - uGap; a = abs(atan(sin(a), cos(a)));
        float gap = smoothstep(${SONG.gap.toFixed(2)}, ${(SONG.gap + 0.03).toFixed(2)}, a), u = (r - ${SONG.from.toFixed(1)}) / ${(SONG.to - SONG.from).toFixed(1)};
        float shake = sin(a * 38. + uTime * 23.) * 1.7 * smoothstep(0., .3, a - ${SONG.gap.toFixed(2)}), line = abs(fract((r + shake * 2.) / 29. - uTime * 1.4) - .5) * 2.;
        float w = fwidth(r) / 29. * 2., k = smoothstep(.72 - w, .95, line), rim = smoothstep(9., 0., abs(r - ${(SONG.to - 9).toFixed(1)}));
        float edge = smoothstep(7. + w * 14., 0., abs(a - ${SONG.gap.toFixed(2)}) * r) * smoothstep(.0, .1, u);
        vec3 c = mix(vec3(1.9, .35, 1.5), vec3(.7, .3, 2.4), u) * (k * .85 + .1 + rim * 1.5) * gap * mix(1., .55, u) + vec3(3.2, 1.9, .6) * edge;
        gl_FragColor = vec4(c * uK, 1.);
      }`,
  });
/** The wave: cloud standing up in a wall that leans the way it goes, with the void alight along its crest. */
const waveMaterial = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { ...AIR, uTime: TIME, uFolds: { value: folds() }, uAngle: { value: 0 }, uK: { value: 0 }, uR: { value: 0 } },
    vertexShader: /* glsl */ `
      uniform float uAngle, uK, uR; varying vec2 vU, vP, vD; varying vec3 vW;
      void main(){
        vU = uv; float y = uv.y, a = uAngle + (y * y * 26. - 10.) / uR, h = uR - 46. + y * (46. + ${SLAM.tall.toFixed(1)}) * uK; vec2 d = normalize(position.xz); vD = d; vP = d * sin(a) * uR;
        vec4 w = modelMatrix * vec4(d.x * sin(a) * h, cos(a) * h, d.y * sin(a) * h, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uAngle, uK, uTime; uniform sampler2D uFolds; varying vec2 vU, vP, vD; varying vec3 vW; ${GL_AIR}
      // it is cut out of folds that stay where they are while it passes, from two sides that run into one another
      float heap(float x){ return texture2D(uFolds, vec2(x * .0042, vU.y * .3 - uTime * .16)).g * .45 + texture2D(uFolds, vec2(x * .0131, vU.y * .8 - uTime * .3)).g * .33 + texture2D(uFolds, vec2(x * .037, vU.y * 2.3 - uTime * .5)).g * .22; }
      void main(){
        float n = mix(heap(vP.x), heap(vP.y + 71.), smoothstep(.35, .65, vD.x * vD.x));
        float top = vU.y + (n - .5) * .5, a = smoothstep(.98, .7, top) * smoothstep(.0, .3, vU.y) * uK, crest = smoothstep(.62, .86, top) * smoothstep(.98, .86, top);
        float s = dot(normalize(vW - uAt.xyz), uSun);
        vec3 c = cloud(clamp(n * 1.5 - .2 + vU.y * .3, 0., 1.), s) + vec3(1.5, .3, 1.3) * crest;
        gl_FragColor = vec4(misty(c, vW), clamp(a * .9 + crest * uK * .4, 0., 1.)); if (gl_FragColor.a < .01) discard;
      }`,
  });
