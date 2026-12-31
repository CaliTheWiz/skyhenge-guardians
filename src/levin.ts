/* SKYHENGE GUARDIANS / levin.ts
   The lightning that the Spark's upgrades are made of: strokes with a white heart in a green sheath, that are laid afresh many times a
   second and throw off forks, and the little dragonfly that the last level of a path can turn into, which is drawn out of the same lines.
   All of it goes into the ribbons that salvo.ts draws in one go, so it costs no draws of its own. Who strikes what is in volts.ts. */
import * as THREE from 'three';
import { TAU, clamp, rand } from './config';
import type { Line } from './kindling';
import type { GameManager } from './main';
import type { Target } from './types';

export interface Stroke {
  /** Both ends. They may belong to something that moves: the stroke goes with them. */
  readonly from: THREE.Vector3;
  readonly to: THREE.Vector3;
  wide?: number;
  life?: number;
  /** How far it strays, as a share of its length. */
  stray?: number;
  forks?: number;
  /** Seconds it takes to get there. */
  run?: number;
  /** How much of a glow it has round it, 0 to 1. Many together, or one seen from its end, need less. */
  glow?: number;
  /** It ends in the air, in a point. */
  point?: boolean;
  /** One with the same name that is still lit is lit again, not laid over it: a gun that keeps hitting holds one stroke, not a bundle. */
  name?: string;
}
interface Lit extends Required<Stroke> {
  t: number;
  next: number;
  /** Offsets from the straight line at each point, as shares of the length, along two sides of it. */
  readonly off: Float32Array;
  readonly tips: { seat: number; x: number; y: number; z: number }[];
}
/** The little dragonfly: where it is, which way it looks, how big and how solid. */
export interface Flier {
  readonly p: THREE.Vector3;
  readonly d: THREE.Vector3;
  size: number;
  lit: number;
  /** Only its four wings, which lie in the plane of `d` and this: for a ship to wear. */
  side?: THREE.Vector3;
}
export type Wings = Flier & { side: THREE.Vector3 };
export const wings = (): Wings => ({ p: new THREE.Vector3(), d: new THREE.Vector3(), side: new THREE.Vector3(), size: 0, lit: 0 });
const N = 16,
  MOST = 48,
  /** Seconds until a stroke is laid afresh. */
  FLICK = 0.045,
  /** Half of a wing's outline, out along its front edge and home along its back one, then its two veins. */
  WING: readonly (readonly [number, number])[] = new THREE.CatmullRomCurve3([[0, 0], [0.2, 0.06], [0.5, 0.12], [0.8, 0.15], [1, 0.06], [0.88, -0.09], [0.55, -0.12], [0.22, -0.06], [0, 0]].map(([x, y]) => new THREE.Vector3(x, y)))
    .getPoints(24)
    .map(p => [p.x, p.y] as const),
  VEIN: readonly (readonly [number, number])[] = [[0, 0], [0.3, 0.03], [0.58, 0.05], [0.9, 0.02]],
  _a = new THREE.Vector3(),
  _t = new THREE.Quaternion(),
  _d = new THREE.Vector3(),
  _u = new THREE.Vector3(),
  _w = new THREE.Vector3(),
  _p = new THREE.Vector3(),
  _q = new THREE.Vector3(),
  _s = new THREE.Vector3();

/** The big ones, which stand through any of this and feel less of it. */
export const big = (c: Target) => c.kind === 'core' || c.kind === 'node' || c.kind === 'crystal' || c.kind === 'fox' || (c.kind === 'sand' && c.role === 'boss');

export class Levin {
  private readonly all: Lit[] = [];
  /** Put here anew for every picture by whoever has one in the air. */
  readonly fliers: Flier[] = [];
  private t = 0;

  constructor(private readonly game: GameManager) {}
  clear() {
    this.all.length = this.fliers.length = 0;
  }
  strike({ from, to, wide = 0.5, life = 0.24, stray = 0.1, forks = 2, run = 0, glow = 1, point = false, name = '' }: Stroke) {
    const old = name ? this.all.find(o => o.name === name) : undefined;
    if (old && old.t < old.life) {
      old.t = Math.min(old.t, old.run);
      return;
    }
    if (this.all.length >= MOST) this.all.shift();
    this.all.push({ from, to, wide, life: this.game.bay.salvo.calm ? life * 1.4 : life, stray, forks, run, glow, point, name, t: 0, next: 0, off: new Float32Array((N + 1) * 2), tips: [] });
  }
  /** Sparks that drip from where it lands. */
  shower(p: THREE.Vector3, n: number, pace: number) {
    for (let i = 0; i < n; i++) this.game.fx.spark(p.x + rand(-1, 1), p.y + rand(-1, 1), p.z + rand(-1, 1), rand(-pace, pace), rand(-pace * 0.3, pace), rand(-pace, pace), rand(0.25, 0.6), rand(0.07, 0.15), 1, 3.3, 0.7, 26, 0.8);
  }
  /** Thick strokes out of a point on every side, but for upward, where the crosshair is. */
  burst(p: THREE.Vector3, n: number, far: number, wide = 0.4, glow = 1) {
    const turn = rand(TAU);
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * TAU,
        R = far * rand(0.7, 1.1);
      this.strike({ from: p, to: p.clone().add(_a.set(Math.cos(a) * R, rand(-0.5, 0.1) * far, Math.sin(a) * R)), wide, glow, life: 0.26, stray: 0.13, forks: 2, run: 0.04, point: true });
    }
  }
  /** Whether it may find its way there by itself. Shackles are broken by whoever aims at them. */
  open(c: Target) {
    return c.alive && c.kind !== 'gong' && c.kind !== 'seal' && c.kind !== 'part' && !('turned' in c && c.turned > 0);
  }
  /** How far out a target can be hit. */
  reach(c: Target) {
    return Math.sqrt(this.game.reachOf(c));
  }
  /** Puts wings on the ship, this bright. */
  wear(w: Wings, lit: number) {
    const s = this.game.skiff;
    s.root.getWorldQuaternion(_t);
    w.p.copy(s.pos);
    w.d.set(0, 1, 0).applyQuaternion(_t);
    w.side.set(1, 0, 0).applyQuaternion(_t);
    w.lit = lit;
    w.size = 4.6 * (0.6 + 0.4 * lit);
    this.fliers.push(w);
  }
  private lay(o: Lit) {
    // the middle is thrown aside, then the middle of each half by less, and so on down
    for (const side of [0, 1])
      for (let gap = N, sway = o.stray; gap > 1; gap /= 2, sway *= 0.56)
        for (let i = gap / 2; i < N; i += gap) o.off[i * 2 + side] = (o.off[(i - gap / 2) * 2 + side] + o.off[(i + gap / 2) * 2 + side]) / 2 + rand(-sway, sway);
    o.tips.length = 0;
    for (let i = 0; i < o.forks; i++) o.tips.push({ seat: 3 + Math.floor(rand(N - 5)), x: rand(0.1, 0.24), y: rand(-0.17, 0.17), z: rand(-0.17, 0.17) });
  }
  update(dt: number) {
    this.t += dt;
    for (let i = this.all.length - 1; i >= 0; i--) if ((this.all[i].t += dt) >= this.all[i].life) this.all.splice(i, 1);
  }
  /** Two directions square to `d`, left in `_u` and `_w`. */
  private square(d: THREE.Vector3) {
    _u.set(d.z, 0, -d.x);
    if (_u.lengthSq() < 1e-4) _u.set(1, 0, 0);
    _w.crossVectors(d, _u.normalize());
  }
  trails(r: Line) {
    const { calm } = this.game.bay.salvo,
      { eye } = this.game.rig;
    for (const o of this.all) {
      if (o.t >= o.next || (calm && !o.next)) {
        this.lay(o);
        o.next = calm ? 99 : o.t + FLICK;
      } else if (o.next > o.t + FLICK && !calm) o.next = o.t; // it was lit again
      _d.copy(o.to).sub(o.from);
      const L = _d.length();
      if (L < 0.5) continue;
      this.square(_d.divideScalar(L));
      const far = o.run > 0 ? clamp(o.t / o.run, 0.05, 1) : 1,
        lit = clamp((1 - Math.max(0, o.t - o.run) / (o.life - o.run)) * 1.25, 0, 1) ** 0.8,
        n = Math.max(2, Math.round(N * far)),
        at = (i: number) => {
          const k = (i / n) * far,
            j = Math.round(k * N) * 2;
          return _p.copy(o.from).addScaledVector(_d, k * L).addScaledVector(_u, o.off[j] * L).addScaledVector(_w, o.off[j + 1] * L);
        };
      // the sheath, then the heart of it
      for (const [wide, hot, solid, cap] of [[2.7, 0, 0.5, 3.2], [1, 1, 1, 2]] as const) {
        r.start(cap);
        for (let i = 0; i <= n; i++) {
          const p = at(i);
          // thinner close to the lens, where one stroke would fill half the picture, and with less of a glow. It leaves the ship thin too
          const near = Math.min(1, p.distanceTo(eye) / 30),
            dim = 0.3 + 0.7 * near;
          r.to(p.x, p.y, p.z, near * (o.run ? Math.min(1, 0.35 + (i / n) * 3) : 1) * o.wide * wide * (0.5 + 0.5 * lit) * (o.point ? Math.min(1, 0.15 + (1 - i / n) * 3) : 1), (hot ? 0.8 : 0.16) * dim, (hot ? 2.9 : 1.75) * dim, (hot ? 0.62 : 0.3) * dim, hot, lit * solid * (hot ? 1 : near * near * o.glow));
        }
        r.end();
      }
      for (const f of o.tips) {
        if (f.seat > far * N) continue;
        _q.copy(at(Math.min(n, Math.round((f.seat / N / far) * n))));
        _s.copy(_d).multiplyScalar(f.x * L).addScaledVector(_u, f.y * L).addScaledVector(_w, f.z * L);
        const by = 0.3 + 0.7 * Math.min(1, _q.distanceTo(eye) / 30);
        r.start(1.6);
        for (let i = 0; i <= 5; i++) {
          const k = i / 5,
            kink = (i % 2 ? 0.05 : -0.05) * L * k * (1 - k) * 2;
          r.to(_q.x + _s.x * k + _u.x * kink, _q.y + _s.y * k + _u.y * kink + _w.y * kink, _q.z + _s.z * k + _u.z * kink, o.wide * 0.6 * (1 - k * 0.7) * by, 0.6 * by, 2.5 * by, 0.5 * by, 1, lit * 0.85);
        }
        r.end();
      }
    }
    for (const f of this.fliers) this.insect(r, f);
  }
  /** Its wings turned to the lens, or from behind it would be a line. */
  private face(f: Flier) {
    _s.copy(this.game.rig.eye).sub(f.p).normalize();
    if (Math.abs(_s.dot(_d)) > 0.8) _d.addScaledVector(_q.set(0, 1, 0), 0.9).normalize(); // seen from straight behind it rears up
    _u.crossVectors(_d, _s).normalize();
  }
  /** Four wings that beat faster than the eye, and a long body that whips after the head. */
  private insect(r: Line, f: Flier) {
    if (f.lit <= 0) return;
    _d.copy(f.d).normalize();
    if (f.side) _u.copy(f.side);
    else this.face(f);
    const S = f.side ? f.size : Math.min(f.size, f.p.distanceTo(this.game.rig.eye) * 0.075), // near the lens it would be all there is to see
      calm = this.game.bay.salvo.calm,
      beat = calm ? 0 : Math.sin(this.t * 95) * 0.2,
      jit = calm ? 0 : 0.022,
      put = (along: number, out: number, wide: number, hot: number, lit: number) => {
        _p.copy(f.p).addScaledVector(_d, along * S).addScaledVector(_u, out * S);
        r.to(_p.x, _p.y, _p.z, wide * S, hot ? 0.8 : 0.16, hot ? 2.9 : 1.8, hot ? 0.62 : 0.32, hot, lit * f.lit);
      };
    for (const side of [-1, 1])
      for (const [root, lean, L] of [[0.12, 0.34 + beat, 1], [-0.06, -0.3 - beat, 0.88]] as const) {
        const c = Math.cos(lean) * L,
          s = Math.sin(lean) * L,
          line = (pts: typeof WING, wide: number, hot: number, lit: number, cap: number) => {
            r.start(cap);
            for (const [x, y] of pts) {
              const a = x + rand(-jit, jit) * x,
                b = y + rand(-jit, jit) * x;
              put(root + a * s + b * c, side * (a * c - b * s), wide, hot, lit);
            }
            r.end();
          };
        // the ship's own are close to the lens: thin and faint, or their glow would hide all that is ahead
        line(WING, f.side ? 0.03 : 0.09, 0, f.side ? 0.1 : 0.32, 2.4);
        line(WING, f.side ? 0.017 : 0.042, 1, f.side ? 0.7 : 1, 1.8);
        line(VEIN, f.side ? 0.011 : 0.03, 1, f.side ? 0.3 : 0.9, 1.3);
      }
    if (f.side) return;
    for (const [wide, hot, lit] of [[0.17, 0, 0.45], [0.075, 1, 1]] as const) {
      r.start(3);
      for (let i = 0; i <= 8; i++) {
        const k = i / 8;
        put(0.36 - k * 1.55, Math.sin(this.t * 30 - k * 5) * 0.1 * k * k, wide * (i < 2 ? 1.5 : 1.15 - k * 0.75), hot, lit);
      }
      r.end();
    }
  }
}
