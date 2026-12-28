/* SKYHENGE GUARDIANS / scorpion.ts
   The Void Scorpion. It swims under dry sand with only its tail showing, and nothing you shoot gets through its shell. It can't
   cross water. Shut it in with a ring of river and the sand it is in turns to mud: it is stuck in the open, and so is the crystal
   on its back. Three crystals' worth and it is beaten. From the second on it cuts the river you are leading. */
import * as THREE from 'three';
import { carveGeometry } from './bake';
import { TAU, clamp, damp, lerp, rand, seeded, smooth, wrapAngle } from './config';
import { REGAL, patinaMaterial } from './patina';
import { DESERT } from './sand';
import { REGALIA, carving, crown, gaze, gem, gemMaterial, lump, mask, plate, smoothed, voidMaterial } from './titan';
import { GeoBatch, M } from './world';
import type { AudioEngine } from './audio';
import type { GameManager } from './main';
import type { Sandhenge } from './sand';
import type { SandMark } from './types';
import type { VFXPool } from './world';

type V3 = readonly [number, number, number];
const SIZE = 1.45,
  DOWN = -17, // how deep it swims, for the middle of it
  LINKS = 15;
/** One row for each crystal it has to lose: how fast it swims and dashes, seconds between dashes and between cuts, what the crystal takes. */
const ROUNDS = [
  { swim: 5.5, dash: 30, rest: 9, cut: 0, hp: 30 },
  { swim: 7, dash: 34, rest: 8, cut: 8, hp: 36 },
  { swim: 8.5, dash: 38, rest: 7, cut: 5.5, hp: 42 },
] as const;
const WARN = 1, // seconds from the sand splitting to the claws
  GRAB = 13, // how near you must be to be caught
  STUCK = 10; // seconds it stays stuck
export type ScorpionState = 'asleep' | 'swim' | 'dash' | 'warn' | 'out' | 'stuck' | 'loose' | 'dying' | 'gone';

const vec = (p: V3) => new THREE.Vector3(...p);
const curve = (pts: V3[], n: number): V3[] => new THREE.CatmullRomCurve3(pts.map(vec)).getPoints(n).map(p => [p.x, p.y, p.z] as const);
const taper = (n: number, a: number, b: number) => Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n));
/** A tapering tube through points. */
function sweep(b: GeoBatch, pts: V3[], r: number[], n: number, colour: number, gold = 0) {
  const P = pts.map(vec),
    c = new THREE.Color(colour),
    rings = P.map((p, i) => {
      const t = P[Math.min(i + 1, P.length - 1)].clone().sub(P[Math.max(i - 1, 0)]).normalize(),
        x = new THREE.Vector3().crossVectors(Math.abs(t.y) > 0.95 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0), t).normalize(),
        y = new THREE.Vector3().crossVectors(t, x);
      return Array.from({ length: n }, (_, j) => p.clone().addScaledVector(x, Math.cos((j / n) * TAU) * r[i]).addScaledVector(y, Math.sin((j / n) * TAU) * r[i]));
    });
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      b.tri(rings[i][j], rings[i][k], rings[i + 1][j], c, gold);
      b.tri(rings[i][k], rings[i + 1][k], rings[i + 1][j], c, gold);
    }
}
const WHITE = 0xffffff;
const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler(),
  _p = new THREE.Vector3(),
  _s = new THREE.Vector3(),
  _t = new THREE.Vector3(),
  _up = new THREE.Vector3(0, 0, 1);

export class Scorpion {
  state: ScorpionState = 'asleep';
  /** On the ground, over the middle of it. */
  readonly pos = new THREE.Vector3();
  /** How many crystals are gone. */
  round = 0;
  readonly mark: SandMark;
  /** For the ground: x and z from the middle of the desert, how high the sand stands over it, how hard it glows. */
  readonly hump = new THREE.Vector4();
  churn = 0;
  private readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly claws: THREE.Group[] = [];
  private readonly legs: THREE.InstancedMesh;
  private readonly tail: THREE.InstancedMesh;
  private readonly sting: THREE.Mesh;
  private readonly heart: THREE.Mesh;
  private readonly clod: THREE.Mesh;
  private readonly flesh: THREE.ShaderMaterial;
  private readonly glow: THREE.ShaderMaterial;
  private readonly bend = new THREE.CubicBezierCurve3(new THREE.Vector3(0, 3.8, -4.4), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3());
  private yaw = 0;
  private depth = DOWN;
  private pace = 0;
  private t = 0;
  private restT = 0;
  private cutT = 0;
  private stride = 0;
  private open = 0;
  private lash = 0;
  private dustT = 0;
  private flyT = -1;
  private wander = 0;
  private pingT = 0;
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();

  constructor(
    private readonly sand: Sandhenge,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
  ) {
    const stone = patinaMaterial('obsidian', { metalness: 0.5, envMapIntensity: 1.5, side: THREE.DoubleSide }, REGAL, null, 'mesh');
    this.flesh = voidMaterial();
    this.glow = gemMaterial();
    (this.glow.uniforms.uTint.value as THREE.Color).setRGB(...REGALIA.pink);
    const eyes = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.2, 3.4), side: THREE.DoubleSide }),
      b = carving(23),
      f = new GeoBatch(seeded(4)),
      e = new GeoBatch(seeded(5));
    e.lit = false;
    // the back: two rows of plates over the void, open down the middle where the crystal sits
    f.add(lump(3, 1.7, 4.2, 3), M(0, 3.2), WHITE);
    for (let i = 0; i < 6; i++) {
      const z = 3.2 - i * 1.5,
        s = 1.15 - Math.abs(i - 1.5) * 0.09;
      for (const k of [-1, 1])
        plate(b, [[-1.3 * s, -0.9], [1.3 * s, -0.9], [1.5 * s, 0.5], [0, 1.1], [-1.5 * s, 0.5]], M(k * 1.75, 4.6 - Math.abs(i - 1) * 0.12, z, -Math.PI / 2 + 0.1, k * 0.55, 0), { deep: 0.4, rim: 0.2, colour: i % 2 ? REGALIA.plate : REGALIA.lit });
    }
    const face = M(0, 3.7, 4.3, 0.1, 0, 0, 1.5);
    mask(b, face);
    gaze(e, face);
    crown(b, face, 7, 1.9, 1.15);
    this.body.add(new THREE.Mesh(carveGeometry(b.build(), 0.2), stone), new THREE.Mesh(smoothed(f), this.flesh), new THREE.Mesh(e.build(), eyes));
    for (const k of [-1, 1]) {
      const g = new THREE.Group(),
        c = carving(24),
        arm = curve([[0, 0, 0], [k * 3.4, 0.6, 2.2], [k * 4.6, 2, 5.6]], 10);
      sweep(c, arm, taper(10, 0.7, 0.95), 8, REGALIA.stone);
      c.add(new THREE.IcosahedronGeometry(1.25, 0), M(...arm[5]), WHITE, { gold: 1 });
      sweep(c, curve([[k * 5.8, 2.2, 6.2], [k * 7.4, 2.8, 9], [k * 6.2, 3.2, 12.2], [k * 4, 3.2, 13.6]], 10), taper(10, 1.35, 0.04), 7, REGALIA.lit);
      sweep(c, curve([[k * 3.6, 2, 6.8], [k * 2, 2.2, 9], [k * 2.4, 2.6, 11.6], [k * 3.6, 2.8, 12.8]], 10), taper(10, 0.95, 0.04), 7, WHITE, 1);
      f.add(lump(1.7, 1.3, 2.3, 2), M(k * 4.6, 2.2, 6.8), WHITE);
      g.add(new THREE.Mesh(carveGeometry(c.build(), 0.2), stone), new THREE.Mesh(smoothed(f), this.flesh));
      g.position.set(k * 2, 3, 3.4);
      this.claws.push(g);
      this.body.add(g);
    }
    const l = carving(25);
    sweep(l, [[0, 0, 0], [3, 2.8, 0]], [0.55, 0.45], 7, REGALIA.plate);
    sweep(l, [[3, 2.8, 0], [6, -0.2, 0]], [0.46, 0.34], 7, REGALIA.stone);
    sweep(l, [[6, -0.2, 0], [7.4, -4.6, 0]], [0.36, 0.03], 6, WHITE, 1);
    l.add(new THREE.IcosahedronGeometry(0.66, 0), M(3, 2.8), WHITE, { gold: 1 });
    this.legs = new THREE.InstancedMesh(carveGeometry(l.build(), 0.2), stone, 8);
    const q = carving(26);
    sweep(q, [[0, 0, -0.75], [0, 0, 0.75]], [1, 0.8], 9, REGALIA.plate);
    sweep(q, [[0, 0, -0.8], [0, 0, -0.35]], [1.16, 1.02], 9, WHITE, 1);
    this.tail = new THREE.InstancedMesh(carveGeometry(q.build(), 0.2), stone, LINKS);
    const st = carving(27);
    sweep(st, curve([[0, 0, -0.6], [0, 0, 1.4], [0, -1.4, 3.6], [0, -4.4, 4]], 9), taper(9, 1.45, 0.03), 8, WHITE, 1);
    this.sting = new THREE.Mesh(carveGeometry(st.build(), 0.2), stone);
    this.sting.add(new THREE.Mesh(smoothed(f.add(lump(1.5, 1.3, 1.7, 2), M(0, 0.9, 0.2), WHITE)), this.flesh)); // only its heart is pink: pink means shoot here
    this.heart = new THREE.Mesh(gem(1.9, 6, 5, 3), this.glow);
    for (const m of [this.legs, this.tail]) m.frustumCulled = false;
    this.body.add(this.legs, this.tail, this.sting, this.heart);
    this.body.scale.setScalar(SIZE);
    this.body.traverse(o => (o.castShadow = o instanceof THREE.Mesh && (o as THREE.Mesh).material === stone));
    this.root.add(this.body);
    this.root.visible = false;
    this.clod = new THREE.Mesh(new THREE.IcosahedronGeometry(3, 1), new THREE.MeshStandardMaterial({ color: 0xc98f52, roughness: 1, flatShading: true }));
    this.clod.visible = false;
    sand.root.add(this.root, this.clod);
    this.mark = { kind: 'sand', role: 'scorpion', pos: new THREE.Vector3(), r2: 72, alive: false, sh: 0, hp: 1, hit: 0 };
  }
  /** Whether a ring round it would hold it now. */
  get catchable() {
    return this.state === 'swim' || this.state === 'dash' || this.state === 'warn' || this.state === 'out';
  }
  private get rule() {
    return ROUNDS[Math.min(this.round, 2)];
  }
  private turnTo(s: ScorpionState) {
    this.state = s;
    this.t = 0;
  }
  reset() {
    this.turnTo('asleep');
    this.round = this.churn = this.pace = this.open = this.lash = 0;
    this.depth = DOWN;
    this.flyT = -1;
    this.root.visible = this.clod.visible = this.mark.alive = false;
    this.body.rotation.set(0, 0, 0);
    this.hump.set(0, 0, 0, 0);
  }
  end() {
    this.reset();
  }
  /** Comes up out of nowhere, some way off and in front of the ship if there is room there. */
  wake(p: THREE.Vector3, yaw: number) {
    this.surface(p, 70, yaw);
    this.root.visible = this.mark.alive = true;
    this.restT = 7;
    this.cutT = 5;
    this.audio.strain();
    this.audio.roar();
  }
  /** Shows itself somewhere dry about this far from the ship: in front of it, unless that is water or the edge. */
  private surface(p: THREE.Vector3, far: number, yaw: number) {
    const base = yaw + Math.PI;
    let best = -1e9;
    for (let i = 0; i < 24; i++) {
      const a = base + ((i % 2 ? 1 : -1) * i * TAU) / 48;
      _p.set(p.x + Math.sin(a) * far, 0, p.z + Math.cos(a) * far);
      const out = Math.hypot(_p.x, _p.z - DESERT.z);
      let wet = 0;
      for (let k = 0; k < 8; k++) wet = Math.max(wet, this.sand.near(_p.x + Math.cos((k / 8) * TAU) * 14, _p.z + Math.sin((k / 8) * TAU) * 14));
      const q = -i * 0.05 - wet * 3 - Math.max(0, out - 135) * 0.2;
      if (q > best) ((best = q), this.pos.copy(_p));
    }
    this.yaw = Math.atan2(p.x - this.pos.x, p.z - this.pos.z) + 1.4;
    this.wander = rand(TAU);
    this.turnTo('swim');
  }
  /** The ring has closed on it. The mud drags it toward the middle, at `x` and `z`. */
  stick(x: number, z: number) {
    this.to.set(x, 0, z);
    const d = Math.hypot(x - this.pos.x, z - this.pos.z);
    if (d > 14) this.to.lerp(this.pos, 1 - 14 / d); // but not all the way across a wide one
    this.flyT = -1;
    this.clod.visible = false;
    this.turnTo('stuck');
    this.mark.hp = this.rule.hp;
    this.audio.stagger();
    this.audio.splash();
    this.fx.shock(this.pos.x, this.pos.y + 1, this.pos.z, 30, 0.8, 0.5, 1.7, 1.9);
    this.burst(40, 20);
  }
  /** Sand (or mud, once it is wet) thrown up all round it. */
  private burst(n: number, up: number) {
    const { x, y, z } = this.pos,
      wet = this.state === 'stuck',
      [r, g, b] = wet ? [0.26, 0.15, 0.08] : [0.86, 0.58, 0.32];
    for (let i = 0; i < n; i++) {
      const a = rand(TAU),
        d = rand(2, 11);
      this.fx.puff(x + Math.cos(a) * d, y + rand(0, 3), z + Math.sin(a) * d, Math.cos(a) * rand(4, 16), rand(up * 0.2, up), Math.sin(a) * rand(4, 16), rand(0.5, 1.2), rand(1, 2.6), r, g, b);
      if (i % 2) this.fx.shard(x + Math.cos(a) * d, y + 1, z + Math.sin(a) * d, Math.cos(a) * rand(4, 20), rand(up * 0.4, up * 1.4), Math.sin(a) * rand(4, 20), rand(0.8, 1.6), rand(0.2, 0.7), r, g, b);
    }
  }
  /** A shot lands on it. True if that broke a crystal. */
  strike(dmg: number) {
    if (this.state !== 'stuck') {
      // its shell turns everything away, and says so
      if (this.pingT <= 0) {
        this.pingT = 0.09;
        this.audio.shield(0.2);
      }
      return false;
    }
    this.mark.hp -= dmg;
    this.mark.hit = 1;
    this.audio.tick();
    if (this.mark.hp > 0) return false;
    const c = this.mark.pos;
    this.round++;
    this.audio.stagger();
    this.fx.flash(c.x, c.y, c.z, 12, 0.35, 3, 0.8, 1.8);
    this.fx.shock(c.x, c.y, c.z, 36, 0.7, 2.4, 0.5, 1.2);
    for (let i = 0; i < 40; i++) {
      const a = rand(TAU);
      this.fx.shard(c.x, c.y, c.z, Math.cos(a) * rand(6, 30), rand(6, 30), Math.sin(a) * rand(6, 30), rand(0.8, 1.8), rand(0.3, 0.9), 2.6, 0.5, 1.3);
    }
    if (this.round >= ROUNDS.length) {
      this.mark.alive = false;
      this.turnTo('dying');
      this.audio.roar();
    } else this.breakOut();
    return true;
  }
  /** Tears itself loose, and takes the ring with it. */
  private breakOut() {
    this.turnTo('loose');
    this.burst(50, 26);
    this.audio.roar();
    this.sand.drain(this.pos.x, this.pos.z);
  }

  update(dt: number, game: GameManager) {
    this.pingT -= dt;
    this.mark.hit = damp(this.mark.hit, 0, 8, dt);
    if (this.flyT >= 0) this.throwing(dt);
    if (this.state === 'asleep' || this.state === 'gone') return;
    this.t += dt;
    const s = game.skiff,
      R = this.rule,
      p = this.pos,
      far = Math.hypot(s.pos.x - p.x, s.pos.z - p.z),
      at = Math.atan2(s.pos.x - p.x, s.pos.z - p.z);
    let deep: number = DOWN,
      go = 0,
      turn = 0,
      open = 0.2,
      lash = 0,
      hump = 1.4,
      crack = 0;
    switch (this.state) {
      case 'swim': {
        this.restT -= dt;
        this.cutT -= dt;
        this.wander += dt * 0.35;
        go = R.swim;
        // idles about, keeping some way from the edge, and drifts after a ship that is far off
        const out = Math.hypot(p.x, p.z - DESERT.z),
          way = out > 140 ? Math.atan2(-p.x, DESERT.z - p.z) : far > 95 ? at : this.yaw + Math.sin(this.wander * 2.1) * 0.8;
        turn = wrapAngle(way - this.yaw) * 1.4;
        if (this.restT <= 0 && !s.dead && far < 150) {
          this.turnTo('dash');
          this.audio.strain();
        } else if (R.cut && this.cutT <= 0 && this.flyT < 0 && this.sand.leading) this.cut();
        break;
      }
      case 'dash':
        go = R.dash;
        hump = 3.4;
        lash = 0.35;
        turn = clamp(wrapAngle(at - this.yaw) * 5, -2.6, 2.6);
        // under you, stopped by water, or out of breath
        if (far < 9 || this.t > 4.5 || (this.t > 0.4 && this.pace < 4)) {
          if (far < 34) {
            this.turnTo('warn');
            this.audio.lockOn(p.x, p.z);
          } else this.calm();
        }
        break;
      case 'warn':
        hump = 3.4 + this.t * 2.6;
        crack = this.t / WARN;
        lash = 0.5;
        game.rig.shake(0.02);
        if (this.t > WARN) {
          this.turnTo('out');
          this.burst(56, 30);
          this.audio.crumble();
          this.fx.shock(p.x, p.y + 1, p.z, 24, 0.45, 1.6, 0.6, 1.9);
          this.grab(game, far);
        }
        break;
      case 'out':
        deep = 0.5;
        open = this.t < 0.18 ? 1 : 0.05;
        lash = 1;
        hump = 1;
        if (this.t > 1.7) this.calm();
        break;
      case 'stuck': {
        deep = -1.8 + Math.sin(this.t * 7) * 0.4;
        open = 0.5 + 0.5 * Math.sin(this.t * 9);
        lash = -1;
        hump = 0;
        turn = Math.sin(this.t * 5) * 0.5;
        p.x = damp(p.x, this.to.x, 2.2, dt);
        p.z = damp(p.z, this.to.z, 2.2, dt);
        if (Math.random() < dt * 14) {
          const a = rand(TAU);
          this.fx.puff(p.x + Math.cos(a) * 9, p.y + 0.6, p.z + Math.sin(a) * 9, Math.cos(a) * 4, rand(4, 11), Math.sin(a) * 4, rand(0.4, 0.8), rand(0.7, 1.6), 0.26, 0.15, 0.08);
        }
        // the last seconds show: it hauls itself up
        if (this.t > STUCK - 1.5) deep += 2;
        if (this.t > STUCK) this.breakOut();
        break;
      }
      case 'loose':
        deep = this.t < 0.5 ? 4 : DOWN;
        lash = 0.4;
        open = 1;
        if (this.t > 1.8) {
          this.surface(s.pos, 64, s.yaw);
          this.depth = DOWN;
          this.restT = this.rule.rest * 0.8;
          this.cutT = this.rule.cut * 0.25;
        }
        break;
      case 'dying':
        deep = 0.5 - smooth(0.6, 3, this.t) * 20;
        lash = -1;
        open = 1;
        hump = 0;
        this.body.rotation.z = smooth(0, 2.4, this.t) * 0.7;
        if (Math.random() < dt * 20) this.fx.spark(p.x + rand(-6, 6), p.y + rand(1, 8), p.z + rand(-6, 6), rand(-4, 4), rand(6, 18), rand(-4, 4), rand(0.6, 1.4), rand(0.1, 0.22), 2.6, 0.6, 1.5, -2, 0.8);
        if (this.t > 0.7 && this.t - dt <= 0.7) this.sand.flood();
        if (this.t > 3.4) {
          this.turnTo('gone');
          this.root.visible = false;
          this.audio.fanfare();
        }
    }
    this.move(dt, go, turn);
    this.depth = damp(this.depth, deep, this.state === 'out' ? 16 : this.state === 'dying' ? 3 : 5, dt);
    this.open = damp(this.open, open, 12, dt);
    this.lash = damp(this.lash, lash, 7, dt);
    this.churn = damp(this.churn, this.state === 'stuck' ? 1 : 0, 3, dt);
    this.hump.set(p.x, p.z - DESERT.z, damp(this.hump.z, hump, 5, dt), damp(this.hump.w, crack, 9, dt));
    this.pose();
    // sand thrown aside as it goes
    this.dustT += dt * (this.pace > 14 ? 60 : this.pace > 1 ? 14 : 0);
    while (this.dustT > 1) {
      this.dustT--;
      const k = Math.random() < 0.5 ? -1 : 1,
        S = Math.sin(this.yaw),
        C = Math.cos(this.yaw);
      this.fx.puff(p.x + C * k * 3 + S * 3, p.y + hump * 0.7, p.z - S * k * 3 + C * 3, C * k * rand(2, 8), rand(2, 5 + this.pace * 0.25), -S * k * rand(2, 8), rand(0.4, 0.9), rand(0.8, 1.9), 0.88, 0.6, 0.34);
    }
  }
  private calm() {
    this.turnTo('swim');
    this.restT = this.rule.rest;
  }
  /** Comes up with its claws shut on whatever is over it. What it costs is the river: you lose hold of it. */
  private grab(game: GameManager, far: number) {
    const s = game.skiff,
      up = s.pos.y - this.pos.y;
    if (s.dead || far > GRAB || up > 17) return;
    const d = far || 1,
      nx = (s.pos.x - this.pos.x) / d,
      nz = (s.pos.z - this.pos.z) / d;
    if (!s.damage(14, nx, nz)) return;
    this.sand.drop();
    s.vel.set(nx * 34, 26, nz * 34);
    game.rig.shake(0.7);
  }
  private move(dt: number, go: number, turn: number) {
    this.yaw += turn * dt;
    this.pace = damp(this.pace, go, go > this.pace ? 2.4 : 6, dt);
    const p = this.pos,
      step = this.pace * dt;
    if (step > 1e-4) {
      // water is a wall: try the way it is going, then more and more to either side
      for (const a of [0, 0.5, -0.5, 1, -1, 1.7, -1.7, 2.6, -2.6]) {
        const S = Math.sin(this.yaw + a),
          C = Math.cos(this.yaw + a),
          ahead = this.sand.near(p.x + S * 9, p.z + C * 9);
        if (ahead > 0.66 && ahead >= this.sand.near(p.x, p.z)) continue;
        if (a) this.yaw += a * Math.min(1, dt * (this.state === 'dash' ? 1.5 : 5));
        p.x += S * step;
        p.z += C * step;
        break;
      }
      const from = Math.hypot(p.x, p.z - DESERT.z);
      if (from > 190) this.sand.inside(p, DESERT.R - 190);
    }
    this.stride += step * 0.5 + dt * 2;
    p.y = this.sand.height(p.x, p.z);
  }
  /** Its tail whips a clod of sand at the river behind you. */
  private cut() {
    const w = this.sand.lately(this.pos.x, this.pos.z, 170);
    this.cutT = this.rule.cut;
    if (!w || Math.hypot(w.x - this.pos.x, w.z + DESERT.z - this.pos.z) > 95) return;
    this.from.set(this.pos.x, this.pos.y + 16, this.pos.z);
    this.to.set(w.x, this.sand.height(w.x, w.z + DESERT.z), w.z + DESERT.z);
    this.flyT = 0;
    this.lash = 1.6;
    this.audio.hurl();
  }
  private throwing(dt: number) {
    this.flyT += dt / 1.3;
    const k = Math.min(1, this.flyT);
    _p.lerpVectors(this.from, this.to, k).y += Math.sin(k * Math.PI) * 26;
    this.clod.visible = k < 1;
    this.clod.position.set(_p.x, _p.y, _p.z - DESERT.z);
    this.clod.rotation.set(k * 7, k * 5, 0);
    for (let i = 0; i < 2; i++) this.fx.puff(_p.x + rand(-2, 2), _p.y + rand(-2, 2), _p.z + rand(-2, 2), 0, -2, 0, rand(0.4, 0.8), rand(0.8, 1.7), 0.86, 0.58, 0.32);
    if (k < 1) return;
    this.flyT = -1;
    this.sand.dry(_p.x, _p.z, 10);
    this.audio.slam(_p.x, _p.z);
    for (let i = 0; i < 26; i++) {
      const a = rand(TAU);
      this.fx.puff(_p.x, _p.y + 1, _p.z, Math.cos(a) * rand(4, 18), rand(3, 14), Math.sin(a) * rand(4, 18), rand(0.5, 1), rand(1, 2.4), 0.86, 0.58, 0.32);
    }
  }
  /** Puts every joint where the moment has it. */
  private pose() {
    const T = this.t,
      b = this.body,
      up = smooth(DOWN, 0, this.depth); // 0 swimming, 1 out in the open
    this.root.position.set(this.pos.x, this.pos.y, this.pos.z - DESERT.z);
    b.position.y = this.depth;
    b.rotation.y = this.yaw;
    b.rotation.x = this.state === 'stuck' ? Math.sin(T * 6) * 0.07 : 0;
    this.claws[0].rotation.set(-0.3 * this.open, -0.55 * this.open + 0.15, 0);
    this.claws[1].rotation.set(-0.3 * this.open, 0.55 * this.open - 0.15, 0);
    for (let i = 0; i < 8; i++) {
      const k = i < 4 ? 1 : -1,
        j = i % 4,
        w = this.stride * (this.state === 'stuck' ? 5 : 1.6) + j * 1.7 + (k > 0 ? 0 : Math.PI),
        out = (j - 1.5) * 0.34 + Math.sin(w) * 0.16;
      _e.set(0, k > 0 ? out : Math.PI - out, Math.max(0, Math.cos(w)) * 0.22);
      _m.compose(_p.set(k * 2.3, 3.2, 2.2 - j * 1.7), _q.setFromEuler(_e), _s.setScalar(1 - j * 0.03));
      this.legs.setMatrixAt(i, _m);
    }
    this.legs.instanceMatrix.needsUpdate = true;
    // the tail: straight up like a fin while it swims, over its head to strike, and lashing when it is stuck
    const c = this.bend,
      sway = Math.sin(T * (this.state === 'stuck' ? 6.5 : 2.2)) * lerp(1.6, 7, Math.max(0, -this.lash)),
      f = clamp(this.lash, 0, 1.6);
    c.v1.set(sway * 0.3, lerp(8, 9, up), lerp(-6, -12, up));
    c.v2.set(sway * 0.8, lerp(17, 19, up), lerp(-9, -9, up) + f * 5);
    c.v3.set(sway, lerp(23, 16.5, up) - f * 2, lerp(-4, -1, up) + f * 7);
    c.updateArcLengths(); // it keeps the last length it worked out
    const long = c.getLength() / LINKS / 1.3;
    for (let i = 0; i < LINKS; i++) {
      const u = (i + 0.5) / LINKS;
      c.getPoint(u, _p);
      c.getTangent(u, _t);
      _q.setFromUnitVectors(_up, _t.normalize());
      const r = lerp(1.55, 0.8, u);
      _m.compose(_p, _q, _s.set(r, r, long));
      this.tail.setMatrixAt(i, _m);
    }
    this.tail.instanceMatrix.needsUpdate = true;
    this.sting.position.copy(c.v3);
    c.getTangent(1, _t);
    this.sting.quaternion.setFromUnitVectors(_up, _t.normalize());
    // the crystal stands up out of its back only while it is stuck
    const bare = this.state === 'stuck' ? 1 : 0,
      h = this.heart;
    h.visible = this.state !== 'dying';
    h.position.set(0, 4.2 + bare * 2.4, -0.6);
    h.scale.setScalar(0.75 + bare * (0.95 + 0.12 * Math.sin(T * 9)) + this.mark.hit * 0.25);
    this.flesh.uniforms.uFlare.value = this.mark.hit + (this.state === 'warn' ? 1 : 0);
    (this.glow.uniforms.uTint.value as THREE.Color).setRGB(...REGALIA.pink).multiplyScalar(1 + this.mark.hit * 1.4 + bare * 0.5);
    if (this.state === 'stuck') {
      this.mark.pos.set(0, h.position.y * SIZE + this.depth, 0).add(this.pos);
      this.mark.r2 = 60;
    } else {
      // only its tail is there to shoot at while it swims
      this.mark.pos.set(0, this.depth < -8 ? 8 : 7, 0).add(this.pos);
      this.mark.r2 = 50;
    }
  }
}
