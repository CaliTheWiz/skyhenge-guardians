/* SKYHENGE GUARDIANS / turntable.ts
   Turns the ship round on the start menu, by finger, mouse or keyboard, so it can be seen from every side before a run. */
import { Quaternion, Vector3 } from 'three';
import { clamp, damp, len } from './config';
import { STATE } from './state';
import type { GameManager } from './main';

const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const SEEN = 'skyhenge-spun';
const SPIN = {
  /** A drag this long, in pixels, is a half turn: a share of the window's short side, within limits. */
  half: [0.55, 190, 380],
  /** How far it tips, in radians: its belly toward you, and its back. */
  tip: [-0.75, 1.05],
  /** How quickly a spin dies out after the finger lifts, and the fastest it may be let go at, in radians a second. */
  fade: 2.2,
  fling: 9,
  /** Radians a second while a key is held. */
  keys: 2.4,
  /** Moving further than this, in pixels, or holding longer than this, in ms, is looking at the ship and never a click. */
  slop: 6,
  hold: 350,
  /** How far a hull may reach, in units, before the lens stands back from it even when it is untouched. */
  reach: 7,
  /** Turned this far, in radians, the player has the idea and the hint goes for good. */
  learnt: 0.8,
};
const _axis = new Vector3(),
  _tilt = new Quaternion();

export class Turntable {
  /** How far the ship is turned from its place on the menu: round, and tipped toward the player. */
  yaw = 0;
  tip = 0;
  private spin = 0;
  /** 0 until it is first turned, then 1: the lens stands back far enough for any side of it. */
  private wide = 0;
  private far = 0;
  private back = 0;
  private finger: number | null = null;
  private x = 0;
  private y = 0;
  /** Travel since the last frame, for the speed it leaves the hand with. */
  private slid = 0;
  private dt = 0;
  /** Where and when the last press on the menu began, and whether it went on to be more than a click. */
  private readonly press = { x: 0, y: 0, at: 0, moved: false };
  private turned = 0;
  private learnt = false;

  /** The ship is up on the menu to be looked at. */
  get shown() {
    return this.game.state === STATE.TITLE;
  }

  constructor(
    private readonly game: GameManager,
    private readonly el: HTMLElement,
    private readonly hint: HTMLElement,
  ) {
    try {
      this.learnt = localStorage.getItem(SEEN) === '1';
    } catch {
      /* storage blocked: the hint comes back next time */
    }
    hint.classList.toggle('off', this.learnt);
    game.listenTo(el, 'pointerdown', e => {
      if (this.finger !== null) return;
      const p = this.press;
      p.x = this.x = e.clientX;
      p.y = this.y = e.clientY;
      p.at = e.timeStamp;
      p.moved = false;
      if (e.button || (e.target instanceof Element && e.target.closest('button, input, .pane, .card'))) return;
      this.finger = e.pointerId;
      this.spin = this.slid = 0; // a touch stops it, as a hand would
      el.setPointerCapture(e.pointerId);
      el.classList.add('held');
    });
    game.listenTo(el, 'pointermove', e => {
      const p = this.press;
      if (len(e.clientX - p.x, e.clientY - p.y) > SPIN.slop) p.moved = true;
      if (e.pointerId !== this.finger) return;
      if (p.moved) {
        const [share, least, most] = SPIN.half,
          k = Math.PI / clamp(Math.min(game.W, game.H) * share, least, most),
          dx = (e.clientX - this.x) * k;
        this.slid += dx;
        this.turn(dx, (e.clientY - this.y) * k * 0.7);
      }
      this.x = e.clientX;
      this.y = e.clientY;
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      game.listenTo(el, type, e => {
        if (e.pointerId === this.finger) this.drop();
      });
  }
  /** True if the press that just ended was a drag or a long hold, so the click that follows it must not launch. */
  wasDrag(e: MouseEvent) {
    return this.press.moved || e.timeStamp - this.press.at > SPIN.hold;
  }
  private drop() {
    this.finger = null;
    this.el.classList.remove('held');
  }
  private turn(yaw: number, tip: number) {
    this.yaw = (this.yaw + yaw) % (Math.PI * 2);
    this.tip = clamp(this.tip + tip, SPIN.tip[0], SPIN.tip[1]);
    if (this.learnt || (this.turned += Math.abs(yaw)) < SPIN.learnt) return;
    this.learnt = true;
    this.hint.classList.add('off');
    try {
      localStorage.setItem(SEEN, '1');
    } catch {
      /* storage blocked */
    }
  }
  /** Back to how the menu first shows it. A run always starts with the ship straight. */
  reset() {
    this.yaw = this.tip = this.spin = this.slid = this.wide = this.far = 0;
    this.drop();
  }
  /** Once a frame while the menu is up. */
  step(dt: number) {
    if (this.game.state !== STATE.TITLE || dt <= 0) return;
    this.dt = dt;
    if (this.yaw || this.tip) this.wide = damp(this.wide, 1, 4, dt);
    const k = this.game.keys,
      pad = this.game.pad.spin,
      way = (k.has('KeyE') ? 1 : 0) - (k.has('KeyQ') ? 1 : 0) || pad.x;
    if (pad.y) this.turn(0, pad.y * SPIN.keys * 0.6 * dt);
    if (this.finger !== null) {
      // the speed of the last few frames, so holding still before letting go leaves it still
      this.spin = damp(this.spin, clamp(this.slid / dt, -SPIN.fling, SPIN.fling), 20, dt);
      this.slid = 0;
    } else if (way) {
      this.spin = damp(this.spin, way * SPIN.keys, 12, dt);
      this.turn(this.spin * dt, 0);
    } else if (this.spin) {
      this.spin = CALM || Math.abs(this.spin) < 0.02 ? 0 : damp(this.spin, 0, SPIN.fade, dt);
      this.turn(this.spin * dt, 0);
    }
  }
  /** How far off the lens has to stand. An untouched ship may run a little past the edge of an upright phone; one that is
      being looked at has to fit whichever way it is turned. */
  room(stage: { R: number; w: number; h: number }, H: number) {
    const r = this.game.skiff.span(),
      grown = Math.max(1, r / SPIN.reach), // an upgraded ship can be longer than any that is not
      px = H / 0.849, // pixels per unit at a distance of one, at the title's 46 degree view
      fit = Math.max(len(1, px / (stage.w - 6)) * r, len(1, px / stage.h) * r * Math.abs(Math.sin(this.tip)), stage.R * grown);
    this.back = this.back ? damp(this.back, stage.R * grown, 6, this.dt) : stage.R * grown;
    if (!this.wide) return this.back;
    this.far = this.far ? damp(this.far, fit, 6, this.dt) : fit; // the next ship may be bigger
    return this.back + (this.far - this.back) * this.wide;
  }
  /** Tips a hull that is already turned, about the line across the player's view, so dragging down always shows its back. */
  lean(q: Quaternion) {
    if (!this.tip) return;
    const a = this.game.rig.titleAng;
    q.premultiply(_tilt.setFromAxisAngle(_axis.set(Math.cos(a), 0, -Math.sin(a)), this.tip));
  }
}
