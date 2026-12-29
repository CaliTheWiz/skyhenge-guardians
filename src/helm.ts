/* SKYHENGE GUARDIANS / helm.ts
   The second set of controls, called Plane. The left stick does all the flying: sideways banks the ship round, up and down pitch
   its nose. Speed is set with a lever that stays where it is put, all the way down being a hover. That leaves the right
   thumb free to fight: it shoots, slides to aim, swipes to dodge, and holds a bomb to lock on.
   The other set, Classic, is the one the game has always had, and nothing here runs while it is on. */
import { Vector2 } from 'three';
import { PLANE, damp, len, wrapAngle } from './config';
import { turnBy } from './loop';
import { softened } from './touch';
import type { FlightInput } from './types';
import type { GameManager } from './main';

export const HELMS = ['classic', 'plane'] as const;
export type HelmKind = (typeof HELMS)[number];
const KEPT = 'skyhenge-controls';

export class Helm {
  plane = false;
  /** The speed lever: 0 hovers, 1 is the ship's cruising speed. */
  lever = 0;
  /** The left stick this frame, right and up positive. */
  readonly stick = new Vector2();
  /** How far the view is turned away from the way the ship is flying, in radians: left and up positive, as in the rig. */
  readonly glance = new Vector2();
  /** A dodge that was asked for, right and up positive, and the seconds left in which it still counts. */
  readonly flick = { x: 0, y: 0, t: 0 };
  /** Radians a second it is turning by, right and up. */
  private readonly rate = new Vector2();
  /** Seconds since the right hand last aimed, and since the left one last flew. */
  private rest = 0;
  private calm = 0;
  /** Where the ship is pointed: the view without the glance. */
  private readonly nose = { yaw: 0, pitch: 0, over: 0, slip: 0 };
  private slid = 0;

  constructor(private readonly game: GameManager) {
    try {
      this.plane = localStorage.getItem(KEPT) === 'plane';
    } catch {
      /* storage blocked */
    }
  }
  get kind(): HelmKind {
    return this.plane ? 'plane' : 'classic';
  }
  /** Changes over, in the middle of a flight if need be: the lever starts at the speed the ship has. */
  set(kind: HelmKind) {
    const was = this.plane,
      s = this.game.skiff;
    this.plane = kind === 'plane';
    try {
      localStorage.setItem(KEPT, kind);
    } catch {
      /* storage blocked: the choice lasts for this visit */
    }
    if (was === this.plane) return;
    this.reset();
    this.throttle(Math.max(0, s.fwd) / s.st.cruise);
  }
  reset() {
    this.lever = this.rest = this.calm = this.slid = this.flick.t = 0;
    this.stick.set(0, 0);
    this.rate.set(0, 0);
    this.glance.set(0, 0);
  }
  /** Sets the lever. Both ends catch it, so neither has to be hit exactly. */
  throttle(v: number) {
    this.lever = v < PLANE.catch ? 0 : v > 1 - PLANE.catch ? 1 : v;
  }
  /** Moves the lever for as long as a key or a button is held. It leaves an end that it is caught in. */
  nudge(way: number, dt: number) {
    if (way) this.throttle(this.lever + way * Math.max(PLANE.lever * dt, (way > 0 ? this.lever === 0 : this.lever === 1) ? PLANE.catch + 0.001 : 0));
  }
  /** Asks for a dodge that way. */
  dodge(x: number, y: number) {
    const L = len(x, y) || 1,
      f = this.flick;
    f.x = x / L;
    f.y = y / L;
    f.t = PLANE.flick;
  }
  /** The right hand turned the view by this much. While the ship is moving that is a glance: the view leans off the way it is
      flying, only so far, and pushing on from there takes the ship round too. */
  took(yaw: number, pitch: number) {
    const g = this.glance;
    g.x += yaw;
    g.y += pitch;
    const far = len(g.x, g.y);
    if (far > PLANE.glance) g.multiplyScalar(PLANE.glance / far);
  }
  /** Once a frame, after everything that can turn the view or push a stick. */
  fly(inp: FlightInput, dt: number) {
    const { rig, skiff: s, touch, pad } = this.game,
      { x, y } = this.stick,
      P = PLANE.ships[s.kind],
      G = this.glance,
      k = this.game.lookSpeed * (s.boosting ? PLANE.boosting : 1) * (this.game.lock ? softened(PLANE.hold, len(x, y)) : 1),
      aiming = inp.fire || this.game.bombHeld || (touch.on && touch.aim.finger !== null) || (pad.on && pad.aim.length() > 0.1);
    this.rate.set(damp(this.rate.x, x * P.turn * k, P.quick, dt), damp(this.rate.y, y * P.rise * k, P.quick, dt));
    if (!x && Math.abs(this.rate.x) < 0.004) this.rate.x = 0;
    if (!y && Math.abs(this.rate.y) < 0.004) this.rate.y = 0;
    if (this.rate.x || this.rate.y) rig.gaze(this.rate.x * dt, this.rate.y * dt);
    this.rest = aiming ? 0 : this.rest + dt;
    this.calm = aiming || x || y || this.game.lock ? 0 : this.calm + dt;
    if (!this.lever && s.speed < PLANE.still) G.multiplyScalar(Math.exp(-9 * dt)); // hovering, the ship simply faces what you look at
    else if (this.rest > PLANE.rest) {
      const back = 1 - Math.exp(-PLANE.back * dt);
      turnBy(rig, G.x * back, -G.y * back);
      G.multiplyScalar(1 - back);
    }
    // a nose left a hair off level sinks into the lava a minute later. A climb or a dive that was meant is left alone
    const nose = rig.pitch - G.y;
    if (Math.abs(rig.over) < 0.05 && this.lever && this.calm > PLANE.calm && Math.abs(nose) < PLANE.level) rig.pitch -= nose * (1 - Math.exp(-1.6 * dt));
    const to = this.nose,
      slid = this.slid;
    to.yaw = rig.yaw;
    to.pitch = rig.pitch;
    to.over = rig.over;
    to.slip = 0;
    turnBy(to, G.x, -G.y);
    this.slid = to.slip;
    inp.yaw = to.yaw;
    inp.pitch = to.pitch;
    inp.over = to.over;
    inp.slip = wrapAngle(rig.slip + to.slip - slid); // the ship goes over the top a little before the view does, or after it
    inp.throttle = this.lever;
    inp.steer = -x;
    inp.analog = true;
    inp.plane = true;
  }
}
