/* SKYHENGE GUARDIANS / pad.ts
   Game controllers, laid out for an Xbox one. In flight the sticks do what the two thumbs do on a phone: the left one moves,
   the right one aims. In menus it moves between whatever buttons are on the screen, wherever they happen to be, so a new menu
   needs nothing from this file as long as it is made of real buttons and inputs. */
import { Vector2 } from 'three';
import { INPUT_BUFFER, PAD, clamp, len } from './config';
import { STATE } from './state';
import { drive } from './touch';
import type { FlightInput, GameState } from './types';
import type { GameManager } from './main';

/** Button numbers in the browser's standard layout. */
const B = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, view: 8, menu: 9, rs: 11, up: 12, down: 13, left: 14, right: 15 } as const;
type Way = readonly [x: number, y: number];
type Choice = HTMLButtonElement | HTMLInputElement;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const NONE: Way = [0, 0];

/** Where a button is for someone looking at the screen. One scrolled out of its panel counts as being at that panel's edge,
    where going on in that direction leads, not wherever it would be if the panel had no end. */
const spot = (e: Element) => {
  const b = e.getBoundingClientRect();
  for (let n = e.parentElement; n; n = n.parentElement) {
    if (n.scrollHeight <= n.clientHeight + 2 || !/auto|scroll/.test(getComputedStyle(n).overflowY)) continue;
    const box = n.getBoundingClientRect(),
      top = Math.min(Math.max(b.top, box.top), box.bottom - 1),
      bottom = Math.max(Math.min(b.bottom, box.bottom), top + 1);
    return new DOMRect(b.x, top, b.width, bottom - top);
  }
  return b;
};

export class PadController {
  /** The controller is what the player is using right now. A key, a mouse or a finger takes over again at once. */
  on = false;
  /** Turning the ship on the start menu. */
  readonly spin = new Vector2();
  /** Sticks, -1 to 1 each way, right and down positive, with the slack in the middle taken out. */
  readonly fly = new Vector2();
  readonly aim = new Vector2();
  private readonly swing = new Vector2();
  private index: number | null = null;
  /** Buttons that are down, that went down since the last look, and that a menu has already used up. */
  private down = new Set<number>();
  private hit = new Set<number>();
  /** Buttons that were let go since the last look. */
  private gone = new Set<number>();
  private readonly spent = new Set<number>();
  /** The player has gone to another window, so nothing pressed is meant for the game. */
  private away = false;
  private state: GameState = STATE.TITLE;
  /** Seconds until a menu listens, and until a direction held down moves on again. */
  private wait = 0;
  private again = 0;
  private way = NONE;
  private chosen: Choice | null = null;
  /** Browsers don't take a controller's button as permission to make sound, so a run can start silent: the game says what to
      do about it for a few seconds. */
  silent = false;
  private quiet = 0;
  /** The letter being changed while a name is typed, or -1. */
  private caret = -1;

  constructor(private readonly game: GameManager) {
    game.listenTo(window, 'blur', () => (this.away = true));
    game.listenTo(window, 'focus', () => (this.away = false));
    game.listenTo(window, 'pointerdown', () => this.leave(), { capture: true });
    game.listenTo(window, 'keydown', () => this.leave(), { capture: true });
    game.listenTo(window, 'mousemove', e => {
      // a bumped table is not a hand on the mouse
      if (len(e.movementX, e.movementY) > (game.fsm.inControl ? PAD.nudge : 2)) this.leave();
    });
  }
  /** How many buttons are down. */
  get pressed() {
    return this.down.size;
  }
  /** Reads the controller. Once a frame, paused or not. */
  poll(dt: number) {
    const p = this.find();
    if (!p) return this.lost();
    const down = new Set<number>();
    p.buttons.forEach((b, i) => {
      if (i === B.lt || i === B.rt ? b.value > PAD.trigger : b.pressed) down.add(i);
    });
    this.hit = new Set([...down].filter(i => !this.down.has(i)));
    this.gone = new Set([...this.down].filter(i => !down.has(i) && !this.spent.has(i)));
    this.down = down;
    for (const i of this.spent) if (!down.has(i)) this.spent.delete(i);
    this.stick(this.fly, p.axes[0], p.axes[1]);
    this.stick(this.aim, p.axes[2], p.axes[3]);
    this.spin.set(0, 0);
    const g = this.game;
    if (g.state !== this.state) {
      this.state = g.state;
      this.chosen = null;
      this.caret = -1;
      this.way = NONE;
      // a run can end in the middle of a button press, which must not press something on the end screen
      this.wait = g.state === STATE.SUMMARY ? PAD.settle : 0;
      this.again = 0;
    }
    if (this.away) return this.use();
    if (this.gone.has(B.rb)) g.letBombGo(); // even if a nudged mouse has just taken over
    const flying = g.fsm.inControl,
      stirred = this.hit.size > 0 || this.held(B.rt) || this.held(B.lt) || Math.max(this.fly.length(), this.aim.length()) > PAD.wake;
    if (stirred && !this.on) {
      this.take();
      // on a menu the first press only shows what is selected, but where any button starts the game it does that
      if (!flying && !(g.state === STATE.TITLE && g.menu.page === 'tap')) {
        this.use();
        this.way = this.pointed();
        this.again = PAD.repeat[0];
        this.select(this.current());
        return;
      }
    }
    if (!this.on) return;
    if (this.hit.size && !g.fsm.is(STATE.PAUSED)) g.audio.unlock();
    this.hush(flying ? dt : 0);
    if (flying) this.flight();
    else if (g.state !== STATE.FINALE) this.menu(dt);
  }
  private hush(dt: number) {
    const a = this.game.audio,
      was = this.silent;
    if (dt) this.quiet += dt;
    this.silent = dt > 0 && !a.muted && a.ctx?.state !== 'running' && this.quiet > 1 && this.quiet < PAD.hush;
    if (was !== this.silent) this.game.lockHint();
  }
  /** Folds the sticks and triggers into this frame's input and swings the view. */
  merge(inp: FlightInput, dt: number) {
    if (!this.on) return;
    const up = (this.held(B.a) ? 1 : 0) - (this.held(B.b) ? 1 : 0);
    if (this.game.helm.plane) this.game.helm.nudge(up, dt);
    else inp.lift ||= up;
    inp.boost ||= this.held(B.lt);
    inp.fire ||= this.held(B.rt);
    drive(this.game, inp, { fly: this.fly, aim: this.aim, swing: this.swing, fire: this.held(B.rt), dead: 0 }, dt);
  }

  /* ---------- the controller itself ---------- */
  private find() {
    let pads: (Gamepad | null)[] = [];
    try {
      pads = navigator.getGamepads?.() ?? [];
    } catch {
      /* a page that holds the game in a frame can forbid it */
    }
    const usable = pads.filter((p): p is Gamepad => !!p && p.connected && p.mapping === 'standard'),
      busy = (p?: Gamepad) => !!p && p.buttons.some(b => b.pressed),
      mine = usable.find(p => p.index === this.index),
      p = (busy(mine) ? mine : usable.find(busy)) ?? mine ?? usable[0];
    if (p) this.index = p.index;
    return p;
  }
  private stick(out: Vector2, x = 0, y = 0) {
    const d = len(x, y);
    out.set(x, y).multiplyScalar(d < PAD.dead ? 0 : clamp((d - PAD.dead) / (PAD.full - PAD.dead), 0, 1) / d);
  }
  private held(i: number) {
    return this.down.has(i) && !this.spent.has(i);
  }
  /** Marks everything that is down as used: it does nothing more until it is let go and pressed again. */
  private use() {
    for (const i of this.down) this.spent.add(i);
    this.hit.clear();
  }
  private take() {
    this.on = true;
    document.body.classList.add('pad');
    this.game.touch.setMode(false, false);
    this.game.lockHint();
  }
  private leave() {
    if (!this.on) return;
    this.on = false;
    this.caret = -1;
    this.spin.set(0, 0);
    this.swing.set(0, 0);
    document.body.classList.remove('pad');
    this.game.touch.restore();
    this.game.lockHint();
  }
  /** It ran out of battery or was unplugged: the run waits. */
  private lost() {
    if (this.index === null) return;
    this.index = null;
    this.down.clear();
    this.hit.clear();
    this.spent.clear();
    for (const s of [this.fly, this.aim, this.spin]) s.set(0, 0);
    if (!this.on) return;
    this.leave();
    this.game.pause('The controller disconnected.');
  }

  /* ---------- flying ---------- */
  private flight() {
    const g = this.game,
      hit = (i: number) => this.hit.has(i);
    if (this.hit.size && !hit(B.menu) && g.stir()) return;
    if (hit(B.lb)) g.rollBuffer = INPUT_BUFFER.roll;
    if (hit(B.rb)) g.holdBomb();
    if (hit(B.y) && g.ways.lent) g.usePower();
    else if (hit(B.y) || hit(B.rs)) g.faceNext();
    if (hit(B.view)) g.skipTunnel();
    if (hit(B.menu)) {
      this.use();
      g.pause();
    }
  }

  /* ---------- menus ---------- */
  private menu(dt: number) {
    const g = this.game,
      title = g.state === STATE.TITLE,
      paused = g.state === STATE.PAUSED,
      m = g.menu,
      hit = (i: number) => this.hit.has(i);
    if ((this.wait -= dt) > 0) return this.use();
    if (title && m.page === 'tap') {
      if (!this.hit.size) return;
      this.use();
      return m.begin();
    }
    const cur = this.current();
    this.select(cur);
    if (this.caret >= 0 && cur instanceof HTMLInputElement) return this.type(cur, dt);
    if (hit(B.menu) && !g.forge.up && (paused || (title && (m.page === 'hangar' || m.page === 'main')))) {
      this.use();
      return title ? this.first()?.click() : g.resume();
    }
    if (g.forge.up && (hit(B.b) || hit(B.menu))) {
      this.use();
      g.closeForge();
      return this.select(this.current());
    }
    if (g.forge.up && (hit(B.lb) || hit(B.rb))) {
      const step = hit(B.rb) ? 1 : -1;
      this.use();
      return this.select((g.forge.beside(step) as Choice | null) ?? cur);
    }
    if (hit(B.b) && (paused || title)) {
      this.use();
      return title ? m.back() : g.resume();
    }
    if (title && (hit(B.lb) || hit(B.rb))) {
      const step = hit(B.rb) ? 1 : -1;
      if (m.page === 'hangar') {
        m.beside(step);
        if (cur?.closest('#ships')) this.select(ticked(cur));
      } else if (m.page === 'settings' || m.page === 'collection') this.select(m.turnBeside(step) as Choice);
      return;
    }
    if (hit(B.a) && cur) {
      this.use();
      return this.press(cur);
    }
    const was = this.way,
      step = this.step(dt);
    if (step !== NONE) this.go(cur, step, step[0] === was[0] && step[1] === was[1]);
    this.lean(cur, dt, title);
  }
  /** The right stick scrolls a page of text, if there is a long one up, or else turns the ship. */
  private lean(cur: Choice | null, dt: number, title: boolean) {
    const long = this.scroller(cur);
    if (long) long.scrollTop += this.aim.y * PAD.scroll * dt;
    else if (title) this.spin.copy(this.aim);
  }
  private scroller(cur: Choice | null) {
    const box = cur?.closest('.page, .card, .screen');
    return box && [box, ...box.querySelectorAll('*')].find(e => e.scrollHeight > e.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(e).overflowY));
  }
  /** One step in a direction, for the arrow keys. */
  steer(way: Way) {
    this.go(this.current(), way);
  }
  /** Everything that can be selected on the screen that is up. */
  private choices(): Choice[] {
    return [...document.querySelectorAll<Choice>('.screen.on :is(button, input)')].filter(e => {
      const r = e.getBoundingClientRect();
      return !e.disabled && r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== 'hidden';
    });
  }
  /** The button a menu opens on: the one that carries on. */
  private first() {
    const all = this.choices(),
      lead = this.game.forge.up ? all.find(e => e.matches('.able')) : this.game.state === STATE.TITLE ? this.game.menu.first() : null;
    return all.find(e => e === lead) ?? all.find(e => e.matches('.acts .main')) ?? all.find(e => e.matches('.acts button')) ?? all[0] ?? null;
  }
  private current() {
    const all = this.choices(),
      at = document.activeElement;
    return all.find(e => e === at) ?? all.find(e => e === this.chosen) ?? this.first();
  }
  private select(e: Choice | null) {
    this.chosen = e;
    if (!e || document.activeElement === e) return;
    e.focus({ preventScroll: true });
    e.scrollIntoView({ block: 'nearest' });
  }
  private press(e: Choice) {
    if (e instanceof HTMLInputElement && e.type === 'text') {
      this.caret = 0;
      this.game.note('Up and down change a letter. X removes it, A is done.');
      return e.setSelectionRange(0, 1);
    }
    // a ship or a skin that is on already: the next thing to do is go
    if (e.getAttribute('aria-checked') === 'true' && e.closest('#pHangar')) return this.select(this.first());
    if (!(e instanceof HTMLInputElement && e.type === 'range')) e.click();
  }
  /** The direction the pad or the left stick is held in, if any. */
  private pointed(): Way {
    const pad: Way = [+this.held(B.right) - +this.held(B.left), +this.held(B.down) - +this.held(B.up)],
      { x, y } = this.fly;
    if (pad[0]) return [pad[0], 0];
    if (pad[1]) return [0, pad[1]];
    if (Math.max(Math.abs(x), Math.abs(y)) < PAD.wake) return NONE;
    return Math.abs(x) > Math.abs(y) ? [Math.sign(x), 0] : [0, Math.sign(y)];
  }
  /** One step at a time: at once when a direction is first pushed, then again and again while it is held. */
  private step(dt: number): Way {
    const to = this.pointed(),
      same = to[0] === this.way[0] && to[1] === this.way[1];
    this.way = to;
    if (to === NONE) return NONE;
    this.again -= dt;
    if (same && this.again > 0) return NONE;
    this.again = PAD.repeat[same ? 1 : 0];
    return to;
  }
  private go(cur: Choice | null, [x, y]: Way, held = false) {
    if (!cur) return;
    if (x && cur instanceof HTMLInputElement && cur.type === 'range') {
      x > 0 ? cur.stepUp() : cur.stepDown();
      cur.dispatchEvent(new Event('input', { bubbles: true }));
      cur.dispatchEvent(new Event('change', { bubbles: true })); // saves it
      return this.select(cur);
    }
    const a = spot(cur),
      group = cur.closest('[role="radiogroup"]');
    let best: Choice | null = null,
      least = Infinity;
    for (const e of this.choices()) {
      const b = spot(e);
      // left and right move a slider, so the one beside it comes next on the way down, and before it on the way up
      if (y && slides(cur) && slides(e) && Math.abs(b.top - a.top) < 8 && (y > 0 ? b.left >= a.right : b.right <= a.left)) {
        best = e;
        break;
      }
      // how far past this one it begins, and how far off to the side it is
      const gap = x ? (x > 0 ? b.left - a.right : a.left - b.right) : y > 0 ? b.top - a.bottom : a.top - b.bottom,
        side = x ? Math.max(b.top - a.bottom, a.top - b.bottom, 0) : Math.max(b.left - a.right, a.left - b.right, 0),
        off = x ? Math.abs(b.top + b.height / 2 - a.top - a.height / 2) : Math.abs(b.left + b.width / 2 - a.left - a.width / 2),
        far = Math.max(gap, 0) + side * 3 + off * 0.15;
      if (e === cur || gap < -8 || far >= least) continue;
      best = e;
      least = far;
    }
    if (!best) {
      // nothing further that way, but there may be more to read
      const long = y && this.scroller(cur);
      if (long) long.scrollTop += y * 60;
      return;
    }
    const to = best.closest('[role="radiogroup"]');
    if (held && group && to !== group) return; // a held stick stops at the end of the row
    if (to && to === group) best.click(); // along a row of ships or skins, each one is put on as you come to it
    this.select(to && to !== group ? ticked(best) : best);
  }
  /** Spells a name the way arcade machines did. */
  private type(f: HTMLInputElement, dt: number) {
    const hit = (i: number) => this.hit.has(i),
      step = this.step(dt),
      last = f.value.length - 1;
    if (hit(B.a) || hit(B.b) || hit(B.menu)) {
      this.use();
      this.caret = -1;
      this.game.note('');
      return f.setSelectionRange(f.value.length, f.value.length);
    }
    let v = f.value,
      i = Math.min(this.caret, Math.max(0, last));
    if (hit(B.x) && v.length > 1) {
      v = v.slice(0, i) + v.slice(i + 1);
      i = Math.min(i, v.length - 1);
    } else if (step[0] > 0 && i >= last && v.length < f.maxLength) {
      v += 'A';
      i = v.length - 1;
    } else i = clamp(i + step[0], 0, Math.max(0, last));
    if (step[1]) {
      const n = LETTERS.length,
        to = (LETTERS.indexOf(v[i] ?? 'A') + step[1] + n) % n;
      v = v.slice(0, i) + LETTERS[to] + v.slice(i + 1);
    }
    if (v !== f.value) f.value = v;
    this.caret = i;
    f.setSelectionRange(i, i + 1);
  }
}
const slides = (e: Choice) => e instanceof HTMLInputElement && e.type === 'range';
/** The one that is on in the same row of choices. */
const ticked = (e: Choice) => e.closest('[role="radiogroup"]')?.querySelector<Choice>('[aria-checked="true"]') ?? e;
