/* SKYHENGE GUARDIANS / touch.ts
   Thumb controls for phones and tablets. The left stick moves the ship. The right
   thumb aims with a second stick, which starts wherever it lands: on FIRE, BOOST, BOMB or a boss's power, or in the space around them.
   While no thumb is down, both sticks wait where a thumb would find them.
   Fingers are read from touch events, because each one lists every finger that is on the glass at that moment. A lift the
   browser never reported shows up as a finger missing from the next list, so nothing can stay held down by mistake. */
import { Vector2, Vector3 } from 'three';
import { INPUT_BUFFER, PLANE, TOUCH, clamp, damp, len, lerp, smooth } from './config';
import { turnBy } from './loop';
import { VIEW } from './state';
import type { FlightInput, TouchElements, TouchInputState } from './types';
import type { GameManager } from './main';

/** True on phones and tablets. Laptops that merely have a touchscreen keep desktop quality and controls. */
export const TOUCH_DEVICE = 'ontouchstart' in window && matchMedia('(pointer: coarse)').matches;

/** Whether this browser sends touch events. Where it does, pointer events are left to the mouse and the pen. */
const LISTS_FINGERS = 'ontouchstart' in window;
/** How tall the lever's handle is, in px: see #lever in style.css. */
const LEVER_KNOB = 30;
/** One finger on the controls, or a held mouse button. */
interface Finger {
  id: string;
  x: number;
  y: number;
}
interface Held {
  /** The button or empty half it came down on, which it belongs to until it lifts. */
  on: HTMLElement;
  /** When it came down, in milliseconds. */
  began: number;
  /** Where it came down, and the furthest it has been from there. */
  at: Vector2;
  far: number;
  /** Plane controls: still open whether it is a swipe or a slow look round, or it was a swipe and is spent. */
  as?: 'open' | 'swipe';
}
/** How a finger went: the browser said it lifted, it was simply missing from the next list, or the phone took it away. */
type Leave = 'lifted' | 'missed' | 'taken';
const MODE = 'skyhenge-touch';
const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage blocked: the choice lasts for this visit */
  }
};
/** Stick travel to answer: nothing in the dead middle, then a curve that keeps small movements gentle. The stick is taken as a whole and not
    one axis at a time, which would bend every slanted push toward the nearest of up, down, left and right. */
const shape = (out: Vector2, stick: Vector2, dead: number, curve = TOUCH.curve) => {
  const far = stick.length();
  return out.copy(stick).multiplyScalar(far <= dead ? 0 : clamp((far - dead) / (1 - dead), 0, 1) ** curve / far);
};
const _fly = new Vector2(),
  _aim = new Vector2();
/** Turning softens with something in your sights, for lining up a shot, but not for a thumb that pushes all the way: that means to turn. */
export const softened = (share: number, push: number) => lerp(share, 1, smooth(0.5, 0.9, push));
/** The left stick turns the ship in the Plane controls, so it is as gentle in the middle as the one that aims. */
const PLANE_CURVE = 1.5;
/** Two sticks, under thumbs on glass or on a controller. Right and down are positive. */
export interface Hands {
  /** The left one moves, the right one aims. */
  fly: Vector2;
  aim: Vector2;
  /** The aiming stick after a little smoothing, so the view swings rather than snaps. */
  swing: Vector2;
  fire: boolean;
  /** Share of the travel that still has to be ignored. */
  dead: number;
}
/** Folds two sticks into this frame's input and swings the view. The keyboard still works and wins where both are used. */
export const drive = (g: GameManager, inp: FlightInput, { fly, aim, swing: w, fire, dead }: Hands, dt: number) => {
  const { helm } = g;
  if (helm.plane) {
    shape(_fly, fly, dead, PLANE_CURVE);
    if (!helm.stick.x) helm.stick.x = _fly.x;
    if (!helm.stick.y) helm.stick.y = -_fly.y;
  } else {
    shape(_fly, fly, dead);
    if (!inp.steer) {
      inp.steer = -_fly.x;
      inp.analog = true;
    }
    if (!inp.throttle) inp.throttle = -_fly.y;
  }
  shape(_aim, aim, dead, TOUCH.aimCurve);
  w.set(damp(w.x, _aim.x, 18, dt), damp(w.y, _aim.y, 18, dt));
  const push = w.length(),
    k = g.lookSpeed * (g.lock ? softened(TOUCH.hold, push) : 1) * dt,
    pull = _pull.set(0, 0);
  g.rig.gaze(w.x * TOUCH.turn * k, -w.y * TOUCH.rise * k);
  if (g.lock && fire) track(g.rig, g.lock.pos, TOUCH.assist * Math.max(0, 1 - 1.4 * push) * dt, 1 - Math.exp(-8 * dt), pull);
  if (helm.plane) helm.took(-w.x * TOUCH.turn * k - pull.x, -w.y * TOUCH.rise * k + pull.y);
};
const _pull = new Vector2(),
  _to = new Vector3();
/** Drifts the crosshair a `share` of the way to a point, by at most `most` radians. `out` is how far that was, right and up in the picture. */
const track = (rig: GameManager['rig'], at: Vector3, most: number, share: number, out: Vector2) => {
  if (!most) return;
  const S = Math.sin(rig.yaw),
    C = Math.cos(rig.yaw),
    sp = Math.sin(rig.pitch),
    cp = Math.cos(rig.pitch),
    co = Math.cos(rig.over),
    so = Math.sin(rig.over),
    { x, y, z } = rig.flat(_to.copy(at).sub(rig.eye)),
    across = x * C - z * S,
    rise = x * S * sp + y * cp + z * C * sp;
  out.set(across * co + rise * so, rise * co - across * so);
  out.setLength(Math.min(Math.atan2(out.length(), -x * S * cp + y * sp - z * C * cp) * share, most));
  turnBy(rig, out.x, out.y);
};

/** A floating stick: it appears under the thumb, and its ring trails a thumb that slides too far, so reversing always
    answers at once. */
export class ThumbStick {
  /** Finger that owns the stick, or null while no thumb is down. */
  finger: string | null = null;
  /** Deflection, -1 to 1 on both axes. */
  readonly tilt = new Vector2();
  private readonly origin = new Vector2();
  private readonly nub: HTMLElement | null;
  constructor(private readonly el: HTMLElement) {
    this.nub = el.querySelector('i');
  }
  down(f: Finger) {
    if (this.finger !== null) return;
    this.finger = f.id;
    this.origin.set(f.x, f.y);
    this.tilt.set(0, 0);
    this.el.classList.add('on', 'used');
    this.place();
  }
  move(f: Finger) {
    if (f.id !== this.finger) return;
    const o = this.origin,
      over = len(f.x - o.x, f.y - o.y) - TOUCH.radius;
    if (over > 0) {
      const k = over / (over + TOUCH.radius);
      o.x += (f.x - o.x) * k;
      o.y += (f.y - o.y) * k;
    }
    this.tilt.set(clamp((f.x - o.x) / TOUCH.radius, -1, 1), clamp((f.y - o.y) / TOUCH.radius, -1, 1));
    this.place();
  }
  up(id: string) {
    if (id === this.finger) this.release();
  }
  release() {
    this.finger = null;
    this.tilt.set(0, 0);
    this.el.classList.remove('on');
    this.place(); // the stick stays in sight while it waits, so its middle has to go back to the centre too
  }
  private place() {
    this.el.style.transform = `translate(${this.origin.x}px,${this.origin.y}px)`;
    if (this.nub) this.nub.style.transform = `translate(${this.tilt.x * TOUCH.radius}px,${this.tilt.y * TOUCH.radius}px)`;
  }
}

export class TouchController {
  game: GameManager;
  el: TouchElements;
  on: boolean;
  readonly state: TouchInputState = { boost: false, fire: false };
  /** Left thumb: movement. */
  readonly fly: ThumbStick;
  /** Right thumb: aim. Starts on FIRE, BOOST or BOMB, or in the space around them. */
  readonly aim: ThumbStick;
  private readonly swing = new Vector2();
  /** Every finger the controls are answering, by its id. */
  private readonly held = new Map<string, Held>();
  /** The first tap of a possible pair: when it lifted and where it was. */
  private readonly pat = { t: -Infinity, at: new Vector2() };
  shown: boolean | null;
  now = false;

  constructor(game: GameManager, el: TouchElements) {
    this.game = game;
    this.el = el;
    this.fly = new ThumbStick(el.stick);
    this.aim = new ThumbStick(el.aim);
    this.on = false;
    this.shown = null;
    this.bindFingers();
    this.bindPointers();
    this.bindRest();
    this.restore();
    // a finger on the glass turns the controls on for hybrid laptops, unless they were switched off by hand
    this.game.listenTo(window, 'pointerdown', e => {
      if (e.pointerType === 'touch' && !this.on && read(MODE) !== '0') this.setMode(true, false);
    });
    for (const type of ['gesturestart', 'gesturechange'])
      this.game.listenTo(document, type, e => e.preventDefault(), { passive: false }); // iOS pinch-zoom
  }

  /* ---------- mode ---------- */
  setMode(on: boolean, remember = true) {
    this.on = on;
    document.body.classList.toggle('touch', on);
    this.el.toggle.setAttribute('aria-pressed', String(on));
    if (remember) write(MODE, on ? '1' : '0');
    if (!on) this.release();
    this.sync();
    this.game.touchModeChanged();
  }
  /** Back to what this device normally uses, or to what was chosen by hand. */
  restore() {
    const saved = read(MODE);
    this.setMode(saved === null ? TOUCH_DEVICE : saved === '1', false);
  }
  /** Shows the controls only while you are flying. Called every frame; does nothing unless something changed. */
  sync() {
    const g = this.game,
      show = this.on && VIEW[g.state].controls;
    if (show !== this.shown) {
      this.shown = show;
      this.el.layer.classList.toggle('on', show);
      if (!show) this.release();
    }
    if (!show) return;
    const o = g.drones.threat,
      now = !!o && o.life > 0 && !o.back && o.tti < g.skiff.st.rollWindow;
    if (now !== this.now) {
      this.now = now;
      this.el.boost.classList.toggle('now', now); // the button lights up while a roll would parry
    }
  }
  release() {
    for (const h of this.held.values()) if (h.on === this.el.bomb) this.game.bombHeld = false;
    this.held.clear();
    this.fly.release();
    this.aim.release();
    this.swing.set(0, 0);
    this.press();
  }

  /** Folds the thumbs into this frame's input and swings the view. */
  merge(inp: FlightInput, dt: number) {
    if (!this.on) return;
    inp.boost ||= this.state.boost;
    inp.fire ||= this.state.fire;
    drive(this.game, inp, { fly: this.fly.tilt, aim: this.aim.tilt, swing: this.swing, fire: this.state.fire, dead: TOUCH.dead }, dt);
  }

  /* ---------- sticks and buttons ---------- */
  /** Follows the list of fingers that comes with every touch event. The window hears the ones that miss the controls too, so
      a tap anywhere puts right whatever was missed. */
  private bindFingers() {
    if (!LISTS_FINGERS) return;
    const { layer } = this.el,
      read = (e: TouchEvent) => {
        const now = new Set<string>();
        for (const t of e.touches) now.add(`t${t.identifier}`);
        const lifted = new Set<string>();
        if (e.type !== 'touchstart') for (const t of e.changedTouches) lifted.add(`t${t.identifier}`);
        for (const id of [...this.held.keys()]) if (id[0] === 't' && !now.has(id)) this.lift(id, e.timeStamp, !lifted.has(id) ? 'missed' : e.type === 'touchend' ? 'lifted' : 'taken');
        if (!this.shown) return;
        for (const t of e.touches) {
          const f = { id: `t${t.identifier}`, x: t.clientX, y: t.clientY };
          if (this.held.has(f.id)) this.slide(f, e.timeStamp);
          else {
            const on = this.under(t.target);
            if (on) this.land(f, on, e.timeStamp, e.type === 'touchstart' && [...e.changedTouches].some(c => c.identifier === t.identifier));
          }
        }
      };
    for (const type of ['touchstart', 'touchend', 'touchcancel'] as const)
      this.game.listenTo(window, type, read, { capture: true, passive: true });
    this.game.listenTo(layer, 'touchmove', read, { passive: true });
    // keeps the phone from taking a finger away for a gesture of its own, and stops the mouse click a tap also sends
    for (const type of ['touchstart', 'touchmove'] as const)
      this.game.listenTo(layer, type, e => e.cancelable && e.preventDefault(), { passive: false });
  }
  /** A mouse or a pen on the same controls, and fingers in a browser without touch events. */
  private bindPointers() {
    const { layer } = this.el,
      mine = (e: PointerEvent) => !LISTS_FINGERS || e.pointerType !== 'touch',
      finger = (e: PointerEvent) => ({ id: `p${e.pointerId}`, x: e.clientX, y: e.clientY });
    this.game.listenTo(layer, 'pointerdown', e => {
      e.preventDefault(); // stops the mouse click a tap also sends from firing the cannon
      const on = mine(e) && this.under(e.target);
      if (!on) return;
      on.setPointerCapture(e.pointerId);
      this.land(finger(e), on, e.timeStamp, true);
    });
    this.game.listenTo(layer, 'pointermove', e => this.slide(finger(e), e.timeStamp));
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      this.game.listenTo(layer, type, e => this.lift(`p${e.pointerId}`, e.timeStamp, type === 'pointerup' ? 'lifted' : 'taken'));
  }
  private bindRest() {
    const { toggle, layer } = this.el;
    this.game.listenTo(toggle, 'click', () => {
      this.setMode(!this.on);
      toggle.blur();
    });
    this.game.listenTo(layer, 'contextmenu', e => e.preventDefault()); // long-press menu
  }
  /** The control a touch began on. */
  private under(at: EventTarget | null) {
    const { fire, boost, bomb, power, lever, zone, aimZone } = this.el;
    return [fire, boost, bomb, power, lever, zone, aimZone].find(on => on.contains(at as Node | null)) ?? null;
  }
  /** The stick a finger there drives, if any. */
  private stickOf({ on, as }: Held) {
    return on === this.el.lever || as ? null : on === this.el.zone ? this.fly : this.aim;
  }
  /** The lever goes where the finger is. */
  private haul(f: Finger) {
    const r = this.el.lever.getBoundingClientRect(),
      half = LEVER_KNOB / 2;
    this.game.helm.throttle(clamp((r.bottom - half - f.y) / (r.height - LEVER_KNOB), 0, 1));
  }
  /** A finger came down. `fresh` is false for one that was already down when the controls first heard of it, such as a thumb
      held through a pause: it steers and shoots, but it is not a new tap. */
  private land(f: Finger, on: HTMLElement, t: number, fresh: boolean) {
    const { plane } = this.game.helm;
    // the ship is in the middle of the screen, so a swipe that begins on it can come down on the left half: with one thumb
    // flying already, any other finger there is the right hand's
    if (plane && on === this.el.zone && this.fly.finger !== null) on = this.el.aimZone;
    const h: Held = { on, began: fresh ? t : -Infinity, at: new Vector2(f.x, f.y), far: 0 };
    if (plane && fresh && on === this.el.aimZone) h.as = 'open';
    this.held.set(f.id, h);
    this.stickOf(h)?.down(f);
    if (on === this.el.lever) this.haul(f);
    this.press();
    if (!fresh) return;
    if (on === this.el.boost) this.game.rollBuffer = INPUT_BUFFER.roll; // same buffered parry as the Space key
    if (on === this.el.bomb) this.game.holdBomb();
    if (on === this.el.power) this.game.usePower();
  }
  private slide(f: Finger, t: number) {
    const h = this.held.get(f.id);
    if (!h) return;
    h.far = Math.max(h.far, len(f.x - h.at.x, f.y - h.at.y));
    if (h.on === this.el.lever) return this.haul(f);
    if (h.as === 'open') {
      // quick is a dodge, and goes at once, without waiting for the finger to lift. Slow is looking round, from where it is now
      if (t - h.began > PLANE.swift * 1000) h.as = undefined;
      else if (h.far > PLANE.swipe) {
        h.as = 'swipe';
        this.game.helm.dodge(f.x - h.at.x, h.at.y - f.y);
      }
    }
    const stick = this.stickOf(h);
    stick?.down(f); // takes the stick over if the finger that had it has gone
    stick?.move(f);
  }
  /** A finger went. Only a lift the browser reported can be a tap. A bomb goes on a missed lift too, or it would never go on a
      phone that misses them, but not when the phone took the finger away for something of its own. */
  private lift(id: string, t: number, how: Leave) {
    const h = this.held.get(id),
      clean = how === 'lifted';
    if (!h) return;
    this.held.delete(id);
    (h.on === this.el.zone ? this.fly : this.aim).up(id);
    this.press();
    if (h.on === this.el.bomb) how === 'taken' ? (this.game.bombHeld = false) : this.game.letBombGo();
    if (h.on === this.el.boost && clean && t - h.began < TOUCH.tap * 1000) this.game.freeRoll();
    if (h.on === this.el.aimZone) this.tapped(h, t, clean);
  }
  /** Two quick taps on the empty space to the right turn the view to the next target. Only touches that begin on that empty
      space count, so the buttons keep their own taps, and a touch that slides or lingers is aiming, not tapping. */
  private tapped(h: Held, t: number, clean: boolean) {
    const p = this.pat;
    if (!clean || t - h.began > TOUCH.pat * 1000 || h.far > TOUCH.patMove) p.t = -Infinity;
    else if (h.began - p.t < TOUCH.patGap * 1000 && h.at.distanceTo(p.at) < TOUCH.patNear) {
      p.t = -Infinity;
      this.game.faceNext();
    } else {
      p.t = t;
      p.at.copy(h.at);
    }
  }
  /** FIRE and BOOST do their job for exactly as long as a finger is on them. BOMB waits for the finger to lift, and a boss's power goes
      at the touch. Sliding the same finger aims, on all of them. */
  private press() {
    const { fire, boost, bomb, power } = this.el,
      on = new Set<HTMLElement>();
    for (const h of this.held.values()) on.add(h.on);
    this.state.fire = on.has(fire);
    this.state.boost = on.has(boost);
    for (const b of [fire, boost, bomb, power]) b.classList.toggle('down', on.has(b));
  }
}
