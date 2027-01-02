/* SKYHENGE GUARDIANS / joining.ts
   How a skin is won: it is out there, flying about, and whoever comes close enough has it. From wherever it is it shoots round in front of
   the ship and winds about it, wings beating, tighter and faster, with light drawn out behind it. Then it folds up and dives in, and the
   ship takes the blow, and is that creature from then on: the ship the skin belongs to is flown from there, with the skin on. What held a skin before, and where it flies once it is
   free, is up to each world, and how it moves on the way in is up to each creature: see `Manner`.

   It is all laid out as the player sees it, before the lens and not round the hull: half of a ring round the hull is under the ship and
   behind the thumbs. */
import * as THREE from 'three';
import { CFG, TAU, clamp, lerp, rand, smooth } from './config';
import { Ribbon } from './world';
import type { GameManager } from './main';
import type { ChassisId, Hull, HullMotion } from './types';

/** Metres between the two at which it comes. */
export const REACH = 32;
/** How a creature goes about it. Everything has a value for a big soft-winged one. */
export interface Manner {
  /** Seconds until it is inside, and times it goes round before that. */
  time: number;
  turns: number;
  /** Metres from the middle on the first round. The last is less than half of it. */
  wide: number;
  /** Half its width on the way round, in metres, whatever size it was built in. */
  span: number;
  /** How fast its wings go, as a multiple of what they do in flight, how far it curls into the turn, and how far it folds up for the dive. */
  beat: number;
  curl: number;
  fold: number;
  /** The colour of its light, about 1 at the most, and of what it trails: the middle and the edge. */
  hue: readonly [number, number, number];
  trail: readonly [number, number];
  /** How far along the way round it is at `k`, both from 0 to 1, for one that doesn't sweep round evenly. Never backward. */
  gait?: (k: number) => number;
  /** Its trails start from where its corners are when it holds still, for wings too quick to draw a line with. */
  still?: boolean;
  /** Anything of its own on top: `k` runs from 0 to 1 on the way round, `dive` from 0 to 1 after that. Changes what its hull is told. */
  pose?: (m: HullMotion, k: number, dive: number) => void;
}
const USUAL: Manner = { time: 4.6, turns: 3, wide: 7.6, span: 5.4, beat: 1.5, curl: 1.6, fold: 6, hue: [0.62, 0.4, 1], trail: [0xcdb4ff, 0x5a35d8] };
/** The share of the time after which it dives, and how far over the ship the middle of the way round is, and
    where on it it leaves for the dive. */
const DIVE = 0.78,
  MID = 1.9,
  END = -0.35;
/** A corner of a hull that a trail starts from: the tip of each wing, and the end of the tail. */
type Tip = { mesh: THREE.Mesh; i: number; rest: THREE.Vector3 };

export class Joining {
  on = false;
  private hull: Hull | null = null;
  private ship: ChassisId = 'interceptor';
  private how = USUAL;
  private t = 0;
  private size = 1;
  private slim = 1;
  private a = 0;
  /** How far round it goes, in radians. */
  private way = 0;
  /** From where it would be at the start of the way round to where it really was, as the player sees it. */
  private readonly from = new THREE.Vector3();
  private readonly at = new THREE.Vector3();
  private readonly seen = new THREE.Quaternion();
  private readonly tips: Tip[] = [];
  private readonly ribbons: Ribbon[];
  private readonly hues = [new THREE.Color(), new THREE.Color()] as const;
  /** How much of the way ahead of the ship is open, 1 if all it needs is: beside a wall it keeps nearer, and out of the rock. */
  private room = 1;
  /** How much light the trails still have. */
  private lit = 0;
  private readonly motion: HullMotion = { t: 0, dt: 0, pace: 1, boost: 0, steer: 0, drift: 0, turn: 0, rise: 0, side: 0, push: 0, apart: 0, swirl: 0, flung: 0, sail: 1, tack: 0, brink: 0, shown: true };

  constructor(private readonly game: GameManager) {
    this.ribbons = [0.62, 0.62, 0.24].map(w => new Ribbon(game.scene, 46, w, ...this.hues));
    for (const r of this.ribbons) r.mesh.visible = false;
  }
  near(at: THREE.Vector3) {
    return at.distanceToSquared(this.game.skiff.pos) < REACH ** 2;
  }
  /** The hull has to stand in the scene itself, not in something that moves or turns, and can't be one a ship is wearing: `twin` in entities.ts
      makes another. */
  begin(hull: Hull, ship: ChassisId, manner: Partial<Manner> = {}) {
    const { game } = this,
      g = hull.group;
    this.how = { ...USUAL, ...manner };
    this.hull = hull;
    this.ship = ship;
    this.on = true;
    if (game.skiff.build(ship, 'relic')) game.ahead(game.skiff.hullOf(ship, 'relic').group); // the one that will be flown, ready by then
    this.t = 0;
    this.size = g.scale.x;
    this.seen.copy(game.camera.quaternion);
    this.at.subVectors(g.position, game.skiff.view).applyQuaternion(_q.copy(this.seen).invert());
    this.a = Math.atan2(this.at.y, this.at.x);
    // wherever it comes from, it ends on the right and on its way up, which leads over the top and down into the ship without leaving the picture
    this.way = TAU * Math.round(this.how.turns + (this.a - END) / TAU) + END - this.a;
    this.from.subVectors(this.at, this.round(0, _a));
    this.hues.forEach((c, i) => c.setHex(this.how.trail[i]));
    this.room = 1;
    this.find();
    this.lit = 0;
    game.audio.spiral(this.how.time * DIVE, this.how.turns);
  }
  /** Ends it early. The hull is the caller's again, whatever size it was left at. */
  stop() {
    this.on = false;
    this.hull = null;
    this.lit = 0;
    for (const r of this.ribbons) r.mesh.visible = false;
  }
  /** The corners of it that reach furthest to either side and to the back. */
  private find() {
    const g = this.hull!.group,
      best = [0, 0, 0];
    this.tips.length = 0;
    g.updateMatrixWorld(true);
    _m.copy(g.matrixWorld).invert();
    g.traverse(o => {
      if (!(o instanceof THREE.Mesh) || o.material instanceof THREE.ShaderMaterial) return;
      const n = (o.geometry as THREE.BufferGeometry).attributes.position.count;
      for (let i = 0; i < n; i++) {
        o.getVertexPosition(i, _a).applyMatrix4(o.matrixWorld).applyMatrix4(_m);
        [-_a.x, _a.x, _a.z].forEach((far, j) => {
          if (far <= best[j]) return;
          best[j] = far;
          this.tips[j] = { mesh: o, i, rest: _a.clone() };
        });
      }
    });
    this.slim = this.how.span / Math.max(best[0], best[1], 0.5);
    const { view } = this.game.skiff;
    this.ribbons.forEach((r, j) => {
      r.mesh.visible = !!this.tips[j];
      r.reset(this.tips[j] ? this.tip(j, _a) : view);
    });
  }
  private tip(j: number, to: THREE.Vector3) {
    const { mesh, i, rest } = this.tips[j];
    if (this.how.still && this.hull) return to.copy(rest).applyMatrix4(this.hull.group.matrixWorld);
    return mesh.getVertexPosition(i, to).applyMatrix4(mesh.matrixWorld);
  }
  /** Its place on the way round, `k` from 0 to 1, as the player sees it: to the right, up, and toward them. */
  private round(at: number, to: THREE.Vector3) {
    const { wide, gait } = this.how,
      k = gait ? clamp(gait(at), 0, 1) : at,
      a = this.a + this.way * (0.45 * k + 0.55 * k ** 2.2),
      r = wide * (1 - 0.42 * smooth(0.2, 1, k));
    return to.set(Math.cos(a) * r, MID + Math.sin(a) * r * 0.74, -lerp(13, 1.5, smooth(0.15, 0.9, k)) - 3.4 * Math.sin(a + 0.8));
  }
  /** Call it every frame, also when nothing is on: trails take a moment to go out. True for the one frame in which it is inside. */
  update(dt: number) {
    if (!dt) return false;
    const { game, how, hull } = this,
      { skiff } = game;
    let done = false;
    if (this.on && hull) {
      this.t += dt;
      const k = clamp(this.t / (how.time * DIVE), 0, 1),
        dive = clamp((this.t / how.time - DIVE) / (1 - DIVE), 0, 1),
        g = hull.group,
        was = _b.copy(this.at),
        m = this.motion;
      this.seen.slerp(game.camera.quaternion, 1 - Math.exp(-7 * dt));
      if (!dive) this.round(k, this.at).addScaledVector(this.from, 1 - smooth(0, 0.3, k));
      else {
        // on from where it was and the way it was going, a little slower, up before the ship, and down into it
        const h = 1e-3,
          a = this.round(1, _a),
          v = _c
            .copy(a)
            .sub(this.round(1 - h, _d))
            .multiplyScalar((0.7 * (1 - DIVE)) / DIVE / h / 3)
            .add(a),
          u = 1 - dive;
        this.at
          .copy(a)
          .multiplyScalar(u * u * u)
          .addScaledVector(v, 3 * u * u * dive)
          .addScaledVector(_d.set(-3, 13, -15), 3 * u * dive * dive)
          .addScaledVector(_d.set(0, 0.3, 0.4), dive ** 3);
      }
      // nose first along its way, on ahead of the ship all the while, with its back to the middle like anything that banks hard
      const go = _c.subVectors(this.at, was).divideScalar(dt);
      go.z -= 11 * (1 - dive);
      _u.set(-this.at.x, MID - this.at.y, 0)
        .normalize()
        .multiplyScalar(smooth(0.02, 0.2, k) * (1 - dive));
      _u.y += 0.5 + dive;
      if (go.lengthSq() > 1) _r.setFromRotationMatrix(_m.lookAt(_o, go, _u)).premultiply(this.seen);
      g.quaternion.slerp(_r, 1 - Math.exp(-lerp(5, 13, smooth(0, 0.2, k)) * dt));
      let open = 1;
      for (let i = 1; i < 6 && open === 1; i++) {
        _d.set(0, MID, -4 * i).applyQuaternion(this.seen).add(skiff.view);
        if (game.world.solid(_d.x, _d.y, _d.z)) open = (i - 1) / 5;
      }
      this.room += (open - this.room) * (1 - Math.exp(-(open < this.room ? 14 : 3) * dt));
      g.position.copy(this.at);
      if (g.position.z < 0) g.position.z *= lerp(this.room, 1, 1 - smooth(0, 0.3, k));
      g.position.applyQuaternion(this.seen).add(skiff.view);
      g.scale.setScalar(lerp(this.size, this.slim * (1 - 0.5 * k), smooth(0, 0.34, k)) * (1 + 0.8 * smooth(0, 0.4, dive)) * (1 - 0.88 * smooth(0.55, 1, dive)));
      m.t += dt;
      m.dt = dt * how.beat * (1 + 0.5 * k);
      m.boost = 1 + 0.8 * k;
      m.steer = -how.curl * smooth(0.05, 0.3, k) * (1 - dive);
      m.rise = -how.fold * smooth(0.45, 0.85, dive);
      how.pose?.(m, k, dive);
      hull.flex(m);
      g.updateMatrixWorld(true);
      // its light goes thin as it turns to dive, so that it is the creature that is seen coming and not a knot of its own trails
      this.lit = smooth(0, 0.12, k) * (1 - 0.72 * smooth(0, 0.3, dive));
      // the ship feels it coming
      skiff.soak(how.hue, 0.22 * k * k * (1 + 0.5 * Math.sin(this.t * 24)));
      const [r, y, b] = how.hue,
        p = g.position;
      if (Math.random() < dt * 90) game.fx.spark(p.x + rand(-1, 1), p.y + rand(-1, 1), p.z + rand(-1, 1), skiff.vel.x * 0.94 + rand(-3, 3), skiff.vel.y * 0.94 + rand(-3, 3), skiff.vel.z * 0.94 + rand(-3, 3), rand(0.4, 0.9), rand(0.05, 0.12), r * 2.6, y * 2.6, b * 2.6, 0, 1);
      done = dive >= 1;
    } else this.lit = Math.max(0, this.lit - dt * 1.5);
    this.draw(dt);
    if (!done) return false;
    this.on = false;
    this.hull = null;
    this.hit();
    return true;
  }
  private draw(dt: number) {
    const { skiff, camera } = this.game;
    this.ribbons.forEach((r, j) => {
      if (!r.mesh.visible) return;
      // carried along with the ship, or it would all be left far behind and never show as a spiral
      for (let i = 0; i < r.n * 3; i += 3) {
        r.p[i] += skiff.vel.x * 0.93 * dt;
        r.p[i + 1] += skiff.vel.y * 0.93 * dt;
        r.p[i + 2] += skiff.vel.z * 0.93 * dt;
      }
      r.update(dt, this.on ? this.tip(j, _a) : _a.copy(skiff.view), this.on ? 0.9 * this.lit : 0, 1.7, 1, camera.position);
      if (!this.lit) r.mesh.visible = false;
    });
  }
  /** It is in: the ship turns into it, rocks, and shines with it for a moment. */
  private hit() {
    this.game.become(this.ship, 'relic');
    const { fx, skiff, rig } = this.game,
      { x, y, z } = skiff.view,
      [r, g, b] = this.how.hue,
      v = skiff.vel;
    skiff.soak(this.how.hue, 1);
    skiff.jolt(1);
    rig.punch(11);
    rig.shake(0.34);
    this.game.hitstop = CFG.hitstop;
    fx.flash(x, y, z, 6, 0.28, r * 1.6, g * 1.6, b * 1.6);
    fx.shock(x, y, z, 17, 0.55, r * 1.2, g * 1.2, b * 1.2, false);
    for (let i = 0; i < 70; i++) {
      const a = (i / 70) * TAU,
        w = _a.set(Math.cos(a), Math.sin(a), rand(-0.25, 0.25)).applyQuaternion(this.seen).multiplyScalar(rand(14, 30)),
        q = i % 3 ? 2.6 : 3.6;
      fx.spark(x, y, z, v.x + w.x, v.y + w.y, v.z + w.z, rand(0.4, 1), rand(0.07, 0.2), r * q, g * q, b * q, 0, 2.2);
    }
  }
}
const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _c = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  _o = new THREE.Vector3(),
  _u = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  _r = new THREE.Quaternion(),
  _m = new THREE.Matrix4();
