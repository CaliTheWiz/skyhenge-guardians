/* SKYHENGE GUARDIANS / sting.ts
   The Void Scorpion, under the race. All you ever see of it here is what comes up: a wave of sand that runs ahead of you with its
   back plates standing out of it, which you can ride; its tail, which comes over and stabs at where you are; and its claws, which
   come out of the ground on both sides and shut. It is fair to the raiders: it takes them as well. */
import * as THREE from 'three';
import { carveGeometry } from './bake';
import { TAU, clamp, damp, lerp, rand, seeded, smooth } from './config';
import { broad } from './hulls';
import { REGAL, patinaMaterial } from './patina';
import { REGALIA, carving, lump, plate, smoothed, voidMaterial } from './titan';
import { GeoBatch, M } from './world';
import type { AudioEngine } from './audio';
import type { Gorge } from './gorge';
import type { GameManager } from './main';
import type { Raiders } from './raiders';
import type { VFXPool } from './world';

type V3 = readonly [number, number, number];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Where it strikes, and how: the tail with the side it comes out on, or both claws. */
const STRIKES: readonly (readonly [s: number, kind: 'tail' | 'claws', side: 1 | -1])[] = [
  [3600, 'tail', -1],
  [4880, 'tail', 1],
  [7690, 'claws', 1],
  [8330, 'tail', -1],
  [8560, 'claws', 1],
];
/** Stretches where it swims just under the sand, ahead of you. */
const SWIMS: readonly (readonly [from: number, to: number])[] = [
  [3010, 3470],
  [7860, 8230],
];
const BIG = 1.9, // how much larger it looks when it goes by before the race
  LINKS = 23,
  EARLY = 1.75, // seconds before you get there that it comes up
  TAIL = { lock: 0.7, up: 0.95, hit: 1.2, stay: 2.1, end: 3.1 },
  CLAWS = { up: 1.05, shut: 1.3, stay: 2.1, end: 2.9 };

/** A tapering tube through points. One that stays in a plane does not twist if it is told what stands square to that: `across`. */
export function sweep(b: GeoBatch, pts: V3[], r: number[], n: number, colour: number, gold = 0, across: THREE.Vector3 | null = null) {
  const P = new THREE.CatmullRomCurve3(pts.map(p => V(...p))).getPoints(pts.length * 4),
    c = new THREE.Color(colour),
    rings = P.map((p, i) => {
      const t = P[Math.min(i + 1, P.length - 1)].clone().sub(P[Math.max(i - 1, 0)]).normalize(),
        x = across ?? V().crossVectors(Math.abs(t.y) > 0.95 ? V(0, 0, 1) : V(0, 1, 0), t).normalize(),
        y = V().crossVectors(t, x),
        f = (i / (P.length - 1)) * (r.length - 1),
        k = Math.min(f | 0, r.length - 2),
        q = lerp(r[k], r[k + 1], f - k);
      return Array.from({ length: n }, (_, j) => p.clone().addScaledVector(x, Math.cos((j / n) * TAU) * q).addScaledVector(y, Math.sin((j / n) * TAU) * q));
    });
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      b.tri(rings[i][j], rings[i][k], rings[i + 1][j], c, gold);
      b.tri(rings[i][k], rings[i + 1][k], rings[i + 1][j], c, gold);
    }
}

export class Sting {
  private readonly tail: THREE.InstancedMesh;
  private readonly barb: THREE.Group;
  private readonly claws: THREE.Group[];
  /** The plates of its back, front first. */
  private readonly fins: THREE.Object3D[] = [];
  private readonly curve = new THREE.CubicBezierCurve3(V(), V(), V(), V());
  private next = 0;
  private now: { s: number; kind: 'tail' | 'claws'; side: number; t: number; a: number; hit: boolean; took: Set<number> } | null = null;
  /** The wave: which stretch it is in, where it is, and how far out of the sand. */
  private swim = 0;
  private w = { s: 0, a: 0, up: 0, t: 0, rode: 0 };
  private purr = 0;
  /** Going by under the sand before the race: seconds since it came up, where from, and whether it has. */
  private pass = { t: -1, s: 0, a: 0, been: false };
  /** Its tail, near the void crystals: seconds into a strike or -1, how long until the next, where it comes out and where it lands. */
  private jab = { t: -1, wait: 4, hit: false, lost: false, foot: V(), at: V() };
  /** How much the ground shakes with it at the line, 0 to 1. */
  rumble = 0;

  constructor(
    private readonly g: Gorge,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
  ) {
    const shell = patinaMaterial('obsidian', { metalness: 0.5, envMapIntensity: 1.6, side: THREE.DoubleSide }, REGAL, null, 'mesh'),
      flesh = voidMaterial(),
      hard = (b: GeoBatch) => {
        const m = new THREE.Mesh(carveGeometry(broad(b.build()), 0.4), shell);
        m.castShadow = true;
        return m;
      };
    // a link of the tail: a ribbed drum with a gold collar and a spine on its back
    const l = carving(26);
    sweep(l, [[0, 0, -0.8], [0, 0, 0], [0, 0, 0.8]], [0.92, 1.06, 0.8], 10, REGALIA.plate);
    sweep(l, [[0, 0, -0.86], [0, 0, -0.42]], [1.16, 1.06], 10, 0xffffff, 1);
    plate(l, [[-0.42, 0], [0.42, 0], [0, 1.15]], M(0, 0.86, 0, -0.5), { deep: 0.3, rim: 0.1, colour: REGALIA.lit });
    this.tail = new THREE.InstancedMesh(carveGeometry(l.build(), 0.12), shell, LINKS);
    this.tail.frustumCulled = false;
    this.tail.castShadow = true;
    const st = carving(27),
      f = new GeoBatch(seeded(4));
    sweep(st, [[0, 0, -1], [0, 0.4, 2.6], [0, -1.4, 6], [0, -6.2, 7.4]], [2.6, 3.1, 2, 0.05], 10, 0xffffff, 1);
    f.add(lump(3.1, 2.8, 3.6, 2), M(0, 0.9, 1.2), 0xffffff);
    this.barb = new THREE.Group();
    this.barb.add(hard(st), new THREE.Mesh(smoothed(f), flesh));
    // a claw stands on its wrist and closes toward the middle, which is -x for the right one
    this.claws = [-1, 1].map(k => {
      const c = carving(24),
        q = new GeoBatch(seeded(5)),
        o = new THREE.Group();
      sweep(c, [[k * 3, -16, 0], [k * 4, -4, 0], [k * 1, 4, 0]], [2.6, 3, 3.6], 9, REGALIA.stone);
      sweep(c, [[k * 2, 4, 0], [k * 4.6, 13, 0], [k * -1, 20.6, 0], [k * -8.6, 21, 0]], [3.9, 4.2, 2.6, 0.08], 9, REGALIA.lit);
      sweep(c, [[k * -1.4, 4, 0], [k * -5.6, 7.6, 0], [k * -8.4, 12.6, 0], [k * -8, 16, 0]], [3, 2.5, 1.5, 0.06], 9, 0xffffff, 1);
      for (let i = 0; i < 4; i++) plate(c, [[-1.3, 0], [1.3, 0], [0, 3]], M(k * (6.6 - i * 0.5), 5 + i * 4, 0, 0, 0, k * (-1.2 + i * 0.3)), { deep: 0.6, rim: 0.3, colour: REGALIA.plate });
      q.add(lump(4.4, 4.2, 3.6, 2), M(0, 4.6, 0), 0xffffff);
      o.add(hard(c), new THREE.Mesh(smoothed(q), flesh));
      return o;
    });
    // the plates that stand out of the sand over its back
    for (let i = 0; i < 6; i++) {
      const b = carving(60 + i),
        k = 1 - Math.abs(i - 2.2) * 0.17;
      plate(b, [[-3.6 * k, 0], [3.6 * k, 0], [2.2 * k, 5 * k], [0, 8.4 * k], [-2.2 * k, 5 * k]], M(0, 0, 0, 0.5), { deep: 0.9, rim: 0.4, colour: i % 2 ? REGALIA.plate : REGALIA.lit });
      const m = hard(b);
      this.fins.push(m);
    }
    for (const o of [this.tail, this.barb, ...this.fins, ...this.claws]) {
      o.visible = false;
      g.root.add(o);
    }
  }
  reset() {
    this.next = this.swim = 0;
    this.now = null;
    this.w.up = this.w.t = 0;
    this.w.s = -1;
    this.g.surf = this.rumble = 0;
    this.pass.t = -1;
    this.pass.been = false;
    this.jab.t = -1;
    this.jab.wait = 4;
    for (const o of [this.tail, this.barb, ...this.fins, ...this.claws]) o.visible = false;
  }
  private dust(s: number, a: number, r: number, n: number, up: number) {
    const p = this.g.place(s, a, 0.5, _a);
    for (let i = 0; i < n; i++) {
      const q = rand(TAU),
        d = Math.sqrt(Math.random()) * r;
      this.fx.puff(p.x + Math.cos(q) * d, p.y + rand(0, 2), p.z + Math.sin(q) * d, Math.cos(q) * rand(3, 14), rand(up * 0.3, up), Math.sin(q) * rand(3, 14), rand(0.6, 1.3), rand(1.4, 3.2), 0.86, 0.58, 0.32);
      if (i % 3 === 0) this.fx.shard(p.x + Math.cos(q) * d, p.y + 1, p.z + Math.sin(q) * d, Math.cos(q) * rand(4, 18), rand(up * 0.5, up * 1.4), Math.sin(q) * rand(4, 18), rand(0.8, 1.6), rand(0.4, 1.2), 0.8, 0.52, 0.28);
    }
  }
  /** Before the race: it comes up ahead of whoever has just arrived, runs across to the line with its tail out, and goes under it. It waits
      until that part of the desert is on screen and near enough to make out, and stays away if it never is: a sound without a sight is only odd. */
  roam(dt: number, game: GameManager) {
    const g = this.g,
      p = this.pass;
    if (!p.been && g.s > -700 && g.s < -330) {
      const s = Math.max(g.s + 165, -185), // past the rock that stands on the way
        a = clamp(g.a + 42, -60, 80);
      g.place(s, a, 6, _a).project(game.rig.cam);
      if (_a.z < 1 && Math.abs(_a.x) < 0.75 && Math.abs(_a.y) < 0.8) {
        p.been = true;
        p.t = 0;
        p.s = s;
        p.a = a;
      }
    }
    this.going(dt, game);
  }
  private going(dt: number, game: GameManager) {
    const g = this.g,
      p = this.pass,
      long = 5.2;
    this.rumble = Math.max(0, this.rumble - dt * 0.4);
    if (p.t < 0) return;
    p.t += dt;
    const t = p.t,
      up = smooth(0, 1.1, t) * (1 - smooth(long - 0.9, long, t)),
      run = clamp((-10 - p.s) / Math.max(0.3, long - t + dt), 20, 150),
      side = (-6 - p.a) / Math.max(0.5, long - t);
    p.s += run * dt;
    p.a += side * dt;
    this.w.s = -1;
    this.back(p.s, p.a, side / run, up, BIG, t);
    for (let i = 0; i < 3; i++) this.dust(p.s + rand(-50, 8), p.a + rand(-22, 22), 5, 1, 22);
    // the tail comes up over its back, curled, and looks round
    const tip = smooth(1, 2.1, t) * (1 - smooth(long - 1.7, long - 0.7, t)),
      q = this.curve,
      sway = Math.sin(t * 2.2) * 12;
    g.place(p.s - 46, p.a - side * 0.4, -14, q.v0);
    g.place(p.s - 62, p.a + sway * 0.3, -14 + 78 * tip, q.v1);
    g.place(p.s - 22, p.a + sway, -14 + 92 * tip, q.v2);
    g.place(p.s + 2, p.a + sway, -14 + 50 * tip, q.v3);
    this.tail.visible = this.barb.visible = tip > 0.02;
    this.pose();
    g.place(p.s, p.a, 0, _a);
    this.slide(dt, up, 0.32);
    this.rumble = Math.max(this.rumble, smooth(-200, -40, p.s));
    const near = smooth(120, 30, _a.distanceTo(game.skiff.pos));
    game.rig.hold(0.3 * near * up);
    if (t < long) return;
    p.t = -1;
    this.under();
    this.rumble = 1;
    this.tail.visible = this.barb.visible = false;
    g.place(-10, 0, 0, _a);
    this.audio.burrow(_a.x, _a.z, 1.6);
    game.rig.hold(0.35 * near);
    this.dust(-10, 0, 40, 60, 30);
  }
  /** What it sounds like at `_a`: only as loud as the sand over it stands high. */
  private slide(dt: number, up: number, every: number) {
    if ((this.purr += dt) < every || up < 0.2) return;
    this.purr = 0;
    this.audio.burrow(_a.x, _a.z, up);
  }
  /** Pushes the sand up at a place on the course. */
  private heave(i: number, s: number, a: number, r: number, h: number) {
    this.g.place(s, a, 0, _s);
    this.g.mounds[i].set(_s.x, _s.z, r, h);
  }
  /** Its back, going by just under the sand: the sand stands up over it and closes behind it, and the plates cut through.
      `drift` is how far it goes sideways for each metre forward. */
  private back(s: number, a: number, drift: number, up: number, big: number, t: number) {
    const g = this.g;
    this.heave(0, s - 6 * big, a - drift * 6 * big, 25 * big, 6.8 * up * big ** 0.6);
    this.heave(1, s - 30 * big, a - drift * 30 * big, 24 * big, 4.4 * up * big ** 0.6);
    this.fins.forEach((f, i) => {
      const at = s + (3 - i * 5.6) * big,
        x = a - drift * (i * 5.6 - 3) * big + Math.sin(t * 3 - i * 0.7) * 1.6 * big,
        c = g.at(at),
        yaw = c.yaw + Math.atan(drift) * -1 + Math.cos(t * 3 - i * 0.7) * 0.16;
      g.place(at, x, g.main.bank(c, x), f.position);
      f.position.y += g.swell(f.position.x, f.position.z) - (2.6 + 9 * (1 - up)) * big;
      f.rotation.set(0, yaw, Math.sin(t * 5 - i * 0.8) * 0.14, 'YXZ');
      f.scale.setScalar(big);
      f.visible = up > 0.03;
    });
  }
  private under() {
    for (const f of this.fins) f.visible = false;
    this.g.mounds[0].w = this.g.mounds[1].w = 0;
  }
  /** Sets the links of the tail along its curve. `each` is told about every one. */
  private pose(each?: (at: THREE.Vector3, r: number) => void) {
    const q = this.curve;
    for (let i = 0; i < LINKS; i++) {
      const t = i / LINKS;
      q.getPoint(t, _a);
      q.getTangent(t, _b);
      _q.setFromUnitVectors(_z, _b.normalize());
      const s = lerp(4.6, 2.5, t);
      this.tail.setMatrixAt(i, _m.compose(_a, _q, _s.set(s, s, 2.6)));
      each?.(_a, s);
    }
    this.tail.instanceMatrix.needsUpdate = true;
    q.getPoint(1, _a);
    q.getTangent(1, _b).normalize();
    this.barb.position.copy(_a);
    this.barb.quaternion.setFromUnitVectors(_z, _b);
  }
  update(dt: number, game: GameManager, raiders: Raiders, racing: boolean) {
    const g = this.g;
    if (this.pass.t >= 0 || this.rumble > 0) {
      this.going(dt, game); // whoever lines up quickly still sees it out
      if (this.pass.t >= 0) return;
    }
    this.swimming(dt, game, racing);
    if (!this.now) {
      const q = STRIKES[this.next];
      if (!q || !racing) return;
      if (g.s > q[0] - 20 || g.aside) {
        if (g.s > q[0] - 20) this.next++;
        return;
      }
      const eta = (q[0] - g.s) / Math.max(45, game.skiff.speed);
      if (eta > EARLY) return;
      this.next++;
      this.now = { s: q[0], kind: q[1], side: q[2], t: 0, a: g.a, hit: false, took: new Set() };
      const p = g.place(q[0], 0, 0, _a);
      this.audio.lockOn(p.x, p.z);
      this.audio.crumble();
      game.rig.shake(0.35);
      return;
    }
    const n = this.now;
    n.t += dt;
    if (n.kind === 'tail') this.stab(n, dt, game, raiders);
    else this.snap(n, game, raiders);
  }
  /** Whatever is this near a point is hit, once. `x`, `y` and `z` are in the world. */
  private touch(p: THREE.Vector3, r: number, game: GameManager, raiders: Raiders) {
    const n = this.now!,
      k = game.skiff;
    if (!n.hit && !k.phased && p.distanceToSquared(k.pos) < (r + 1.6) ** 2) {
      n.hit = true;
      if (k.safe > 0 || k.plated) return;
      const c = this.g.at(n.s),
        d = Math.sign(this.g.a - n.a) || 1;
      k.vel.multiplyScalar(0.55);
      k.vel.x += Math.cos(c.yaw) * d * 26;
      k.vel.z -= Math.sin(c.yaw) * d * 26;
      k.damage(12, 0, 0);
      this.audio.slam(p.x, p.z);
      game.rig.shake(0.8);
    }
    for (const q of raiders.list) if (!q.wrecked && q.spinT < 0 && !n.took.has(q.i) && p.distanceToSquared(q.mark.pos) < (r + 3) ** 2) {
      n.took.add(q.i);
      raiders.spin(q, game, true);
    }
  }
  private stab(n: NonNullable<Sting['now']>, dt: number, game: GameManager, raiders: Raiders) {
    const g = this.g,
      c = { ...g.at(n.s) },
      foot = n.side * (c.w * 0.62 + 6),
      { up, hit, stay, end } = TAIL,
      rise = smooth(0, up, n.t) * (1 - smooth(stay, end, n.t)),
      down = smooth(up, hit, n.t) ** 2 * (1 - smooth(stay - 0.35, stay + 0.2, n.t));
    if (n.t < up) {
      // it picks the spot you are making for, and then it is too late to change it
      const k = game.skiff,
        side = k.vel.x * Math.cos(c.yaw) - k.vel.z * Math.sin(c.yaw);
      n.a = damp(n.a, clamp(g.a + side * 0.35, -c.w * 0.8, c.w * 0.8), 7, dt);
      if (Math.random() < dt * 40) this.dust(n.s, foot, 7, 2, 26);
      if (Math.random() < dt * 26) this.dust(n.s, n.a, 5, 1, 7);
    }
    if (n.t - dt < up * 0.35 && n.t >= up * 0.35) this.dust(n.s, foot, 9, 30, 38);
    // the sand stands up where it is coming, breaks open round the tail, and is beaten down where the sting lands
    const swelling = smooth(0, up * 0.35, n.t) * (1 - 0.55 * smooth(up * 0.35, up * 0.6, n.t)) * (1 - smooth(end - 0.7, end, n.t));
    this.heave(2, n.s, foot, 19, 8 * swelling);
    this.heave(3, n.s, n.a, 9, n.t < hit ? 1.6 * smooth(up * 0.4, up, n.t) : -2 * (1 - smooth(stay, end, n.t)));
    const q = this.curve;
    g.place(n.s, foot, -9, q.v0);
    g.place(n.s + 4, foot + n.side * 12 * rise, -9 + 58 * rise, q.v1);
    g.place(n.s, lerp(foot * 0.4, n.a, 0.55 + 0.45 * down), lerp(-14 + 66 * rise, 46, down), q.v2);
    g.place(n.s - 1, lerp(foot * 0.3 + n.a * 0.5, n.a, down), lerp(-16 + 50 * rise, 5.4, down) + (n.t < up ? 0 : 0), q.v3);
    this.tail.visible = this.barb.visible = true;
    this.pose((at, r) => {
      if (n.t > up * 0.8 && n.t < stay + 0.4) this.touch(at, r, game, raiders);
      // it comes up full of sand, which runs off it
      if (n.t < hit + 0.5 && Math.random() < dt * 7) this.fx.puff(at.x + rand(-r, r), at.y, at.z + rand(-r, r), rand(-2, 5), rand(-16, -5), rand(-2, 5), rand(0.7, 1.4), rand(1, 2.4), 0.86, 0.6, 0.34);
    });
    if (n.t > up && n.t < stay + 0.2) this.touch(_a, 4.6, game, raiders);
    if (n.t - dt < hit && n.t >= hit) {
      this.dust(n.s, n.a, 8, 40, 34);
      g.place(n.s, n.a, 1, _a);
      this.audio.slam(_a.x, _a.z);
      this.fx.shock(_a.x, _a.y, _a.z, 30, 0.5, 1.7, 1.1, 0.5);
      game.rig.shake(Math.abs(n.s - g.s) < 90 ? 0.6 : 0.3);
    }
    if (n.t > end) {
      this.now = null;
      g.mounds[2].w = g.mounds[3].w = 0;
      this.tail.visible = this.barb.visible = false;
    }
  }
  /** Now and then, near a void crystal that still stands, the tail comes up between it and you and strikes once where you are going to be.
      It takes its time over it: a turn is enough to be somewhere else. */
  defend(dt: number, game: GameManager, roses: readonly { at: THREE.Vector3; gone: number }[]) {
    const g = this.g,
      j = this.jab,
      k = game.skiff,
      { lock, up, hit, stay, end } = TAIL,
      foot = j.foot,
      at = j.at;
    if (j.t < 0) {
      let best: THREE.Vector3 | null = null,
        far = 125;
      if (this.now) return;
      for (const { at: p, gone } of roses) {
        if (gone >= 0) continue;
        const d = Math.hypot(p.x - k.pos.x, p.z - k.pos.z);
        if (d < far) [best, far] = [p, d];
      }
      if (!best || k.dead || k.pos.y - g.height(k.pos.x, k.pos.z) > 48) return;
      if ((j.wait -= dt) > 0) return;
      // on the crystal's side of where you will be
      at.copy(k.pos).addScaledVector(k.vel, 1.25);
      _b.subVectors(best, at).setY(0);
      const d = _b.length() || 1;
      foot.copy(at).addScaledVector(_b, Math.min(1, 30 / d));
      if (foot.distanceTo(best) < 16) foot.copy(best).addScaledVector(_b, -18 / d);
      foot.y = g.height(foot.x, foot.z);
      j.t = 0;
      j.hit = j.lost = false;
      this.audio.lockOn(foot.x, foot.z);
      this.audio.crumble();
    }
    j.t += dt;
    const t = j.t,
      puff = (p: THREE.Vector3, r: number, n: number, high: number) => {
        for (let i = 0; i < n; i++) {
          const q = rand(TAU),
            d = Math.sqrt(Math.random()) * r,
            c = Math.cos(q),
            s = Math.sin(q);
          this.fx.puff(p.x + c * d, p.y + rand(0, 2), p.z + s * d, c * rand(3, 14), rand(high * 0.3, high), s * rand(3, 14), rand(0.6, 1.3), rand(1.4, 3.2), 0.86, 0.58, 0.32);
        }
      };
    // once it stands, a boost or a Space move throws it off, and it comes down behind
    if (t > 0.35 && t < hit && k.dodgeT < t - 0.35) j.hit = j.lost = true;
    if (t < lock || (j.lost && t < hit)) {
      if (j.lost) k.astern(Math.max(0, hit - 0.05 - t), _b);
      else _b.copy(k.pos).addScaledVector(k.vel, hit - 0.05 - lock);
      _b.sub(foot).setY(0).clampLength(14, 46).add(foot);
      at.lerp(_b, 1 - Math.exp((j.lost ? -20 : -9) * dt));
      at.y = g.height(at.x, at.z);
    }
    if (t < up) {
      if (Math.random() < dt * 40) puff(foot, 7, 2, 26);
      if (Math.random() < dt * 26) puff(at, 5, 1, 7);
    }
    if (t - dt < up * 0.35 && t >= up * 0.35) puff(foot, 9, 30, 38);
    const rise = smooth(0, up, t) * (1 - smooth(stay, end, t)),
      down = smooth(up, hit, t) ** 2 * (1 - smooth(stay - 0.35, stay + 0.2, t)),
      swelling = smooth(0, up * 0.35, t) * (1 - 0.55 * smooth(up * 0.35, up * 0.6, t)) * (1 - smooth(end - 0.7, end, t)),
      q = this.curve,
      y = foot.y,
      out = _s.subVectors(foot, at).setY(0).normalize(),
      set = (v: THREE.Vector3, k: number, back: number, high: number) => v.lerpVectors(foot, at, k).addScaledVector(out, back).setY(high);
    g.mounds[2].set(foot.x, foot.z, 19, 8 * swelling);
    g.mounds[3].set(at.x, at.z, 9, t < hit ? 1.6 * smooth(up * 0.4, up, t) : -2 * (1 - smooth(stay, end, t)));
    set(q.v0, 0, 0, y - 9);
    set(q.v1, 0, 12 * rise, y - 9 + 58 * rise);
    set(q.v2, lerp(0.6, 1, down), 0, lerp(y - 14 + 66 * rise, at.y + 46, down));
    set(q.v3, lerp(0.5, 1, down), 0, lerp(y - 16 + 50 * rise, at.y + 5.4, down));
    this.tail.visible = this.barb.visible = true;
    const reach = (p: THREE.Vector3, r: number) => {
      if (j.hit || k.phased || k.dead || p.distanceToSquared(k.pos) > (r + 1.6) ** 2) return;
      j.hit = true;
      if (k.safe > 0 || k.plated) return;
      const d = _c.subVectors(k.pos, p).setY(0).normalize();
      k.vel.multiplyScalar(0.55).addScaledVector(d, 26);
      k.damage(8, d.x, d.z);
      this.audio.slam(p.x, p.z);
      game.rig.shake(0.5);
    };
    this.pose((p, r) => {
      if (t > up * 0.9 && t < stay) reach(p, r);
      if (t < hit + 0.5 && Math.random() < dt * 7) this.fx.puff(p.x + rand(-r, r), p.y, p.z + rand(-r, r), rand(-2, 5), rand(-16, -5), rand(-2, 5), rand(0.7, 1.4), rand(1, 2.4), 0.86, 0.6, 0.34);
    });
    if (t > up && t < stay) reach(_a, 4.6);
    if (t - dt < hit && t >= hit) {
      puff(at, 8, 40, 34);
      this.audio.slam(at.x, at.z);
      this.fx.shock(at.x, at.y + 1, at.z, 30, 0.5, 1.7, 1.1, 0.5);
      game.rig.shake(at.distanceTo(k.pos) < 80 ? 0.4 : 0.2);
    }
    if (t > end) {
      j.t = -1;
      j.wait = rand(5.5, 9);
      g.mounds[2].w = g.mounds[3].w = 0;
      this.tail.visible = this.barb.visible = false;
    }
  }
  private snap(n: NonNullable<Sting['now']>, game: GameManager, raiders: Raiders) {
    const g = this.g,
      c = { ...g.at(n.s) },
      { up, shut, stay, end } = CLAWS,
      rise = smooth(0, up * 0.7, n.t) * (1 - smooth(stay, end, n.t)),
      close = smooth(up, shut, n.t) ** 2 * (1 - smooth(stay - 0.4, stay + 0.1, n.t)),
      out = Math.min(34, c.w * 0.62);
    if (n.t < up && Math.random() < 0.5) this.dust(n.s, (Math.random() < 0.5 ? -1 : 1) * out, 8, 1, 24);
    this.claws.forEach((o, i) => {
      const k = i ? 1 : -1,
        a = k * lerp(out, 8.4, close);
      g.place(n.s, a, lerp(-26, 0, rise), o.position);
      _q.setFromEuler(_e.set(0, c.yaw, 0));
      o.quaternion.setFromEuler(_e.set(0, 0, k * lerp(-0.36, 0.1, close))).premultiply(_q);
      o.visible = true;
      this.heave(4 + i, n.s, a, 17, 6.4 * smooth(0, up * 0.3, n.t) * (1 - 0.5 * smooth(up * 0.3, up * 0.7, n.t)) * (1 - smooth(end - 0.5, end, n.t)));
      if (n.t > up * 0.5 && n.t < stay + 0.3)
        for (const [x, y] of [[2, 1], [2.6, 8], [0.5, 15], [-6, 20]]) {
          g.place(n.s, a + k * x, lerp(-26, 0, rise) + y, _a);
          this.touch(_a, 4, game, raiders);
        }
    });
    if (n.t - 1 / 120 < shut && n.t >= shut - 1 / 120 && close > 0.98 && !n.took.has(-1)) {
      n.took.add(-1);
      this.dust(n.s, 0, 10, 24, 24);
      g.place(n.s, 0, 12, _a);
      this.audio.slam(_a.x, _a.z);
      this.fx.flash(_a.x, _a.y, _a.z, 12, 0.2, 3, 1.6, 2.4);
      game.rig.shake(0.5);
    }
    if (n.t > end) {
      this.now = null;
      g.mounds[4].w = g.mounds[5].w = 0;
      for (const o of this.claws) o.visible = false;
    }
  }
  /** It runs ahead, slows until you are over it, and throws you when you have ridden it long enough. */
  private swimming(dt: number, game: GameManager, racing: boolean) {
    const g = this.g,
      w = this.w,
      k = game.skiff,
      q = SWIMS[this.swim],
      on = racing && !g.aside && q && g.s > q[0] && g.s < q[1];
    if (q && g.s > q[1]) this.swim++;
    if (on && w.s < 0) {
      w.s = g.s + 190;
      w.a = clamp(-g.a, -20, 20);
      w.t = w.rode = 0;
    }
    const gap = w.s - g.s,
      over = !on || w.s < 0 || w.s > (q?.[1] ?? 0) + 60 || gap < -34 || w.rode > 2.4;
    w.up = damp(w.up, w.s > 0 && !over ? 1 : 0, over ? 4 : 2, dt);
    g.surf = damp(g.surf, 0, 4, dt);
    if (w.s < 0) return;
    if (over && w.up < 0.03) {
      this.under();
      w.s = -1;
      if (on) this.swim++; // once in each stretch
      return;
    }
    w.t += dt;
    const c = { ...g.at(w.s) };
    w.s += (over ? 60 : Math.max(40, k.speed + clamp((w.t < 3.4 ? 46 : 0) - gap, -26, 30))) * dt;
    w.a = damp(w.a, lerp(Math.sin(w.t * 0.9) * c.w * 0.4, clamp(g.a, -c.w, c.w), 0.6), 1.6, dt); // it comes most of the way to you
    this.back(w.s, w.a, Math.cos(w.t * 0.9) * 0.22, w.up, 1, w.t);
    if (Math.random() < dt * 50) this.dust(w.s + rand(-26, 4), w.a + rand(-12, 12), 3, 1, 13);
    g.place(w.s, w.a, 0, _a);
    this.slide(dt, w.up, 0.32);
    // over its back: the sand it throws up carries you
    const near = !over && Math.abs(gap) < 30 && Math.abs(w.a - g.a) < 15 && g.b < 19;
    if (!near) return;
    if (!w.rode) this.audio.surge(5);
    w.rode += dt;
    g.surf = damp(g.surf, 1, 9, dt);
    k.boost = Math.min(k.st.cell, k.boost + dt * 0.55 * k.st.cell);
    game.rig.hold(0.24);
    for (let i = 0; i < 2; i++) this.fx.puff(k.pos.x + rand(-4, 4), k.pos.y - 3, k.pos.z + rand(-4, 4), k.vel.x * 0.7 + rand(-9, 9), rand(3, 12), k.vel.z * 0.7 + rand(-9, 9), rand(0.3, 0.7), rand(0.7, 1.6), 0.95, 0.68, 0.38);
    if (w.rode > 2.4) {
      g.toss = 30;
      k.kick(1);
      this.dust(w.s, w.a, 10, 40, 40);
      this.audio.surge(8);
      game.hud.call('RODE IT', 'hot');
    }
  }
}
const _a = V(),
  _b = V(),
  _c = V(),
  _s = V(),
  _z = V(0, 0, 1),
  _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler();
