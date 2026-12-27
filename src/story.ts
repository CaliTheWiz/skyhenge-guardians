/* SKYHENGE WARRIORS / story.ts
   Why you are here, told before the first run in five shots of the real world: the Guardian flying free, the Titan,
   the Guardian in chains, a crystal, your ship. One tap, click or key ends it. Also the words over the last shot of a won run. */
import * as THREE from 'three';
import { BOSS, CFG, NICK, lerp, smooth } from './config';
import { START_Z, riverA } from './layout';
import { STATE } from './state';
import type { GameManager } from './main';

const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const SEEN = 'skyhenge-story';
/** Presses this soon after it starts, in seconds, are the tail of the one that launched it. */
const DEAF = 0.4;

/** Each shot comes up out of black and goes back into it, and a new line waits until you have seen what it is about. In seconds. */
const UP = 0.7,
  DOWN = 0.4,
  WAIT = 0.6;

interface Shot {
  text: string;
  sec: number;
  /** Puts everything in its place, once, as the shot begins. */
  set: (g: GameManager) => void;
  /** Where the lens is and what it looks at, `k` going from 0 to 1 through the shot. `tall` is 0 on a wide screen and 1 on a phone
      held upright. */
  lens: (g: GameManager, k: number, eye: THREE.Vector3, at: THREE.Vector3, tall: number) => void;
  /** Height of the view in degrees on a wide screen, and the least width of it on a narrow one. */
  fov: number;
  wide: number;
}

/** The ship waits out of sight: shadows and the light on things follow it. */
const park = (g: GameManager, x: number, y: number, z: number) => {
  g.skiff.reset(x, z, 0, y);
  g.skiff.pos.y = g.skiff.mark.y = y;
  g.skiff.reveal(false);
};
/** Puts the lens `far` from a point, `a` radians round it and `up` over it. */
const orbit = (eye: THREE.Vector3, p: THREE.Vector3, a: number, far: number, up: number) => eye.set(p.x + Math.sin(a) * far, p.y + up, p.z + Math.cos(a) * far);

/** The roost the Guardian is held on, and the way it faces there. */
const HELD_ON = 6,
  FACING = 0.35;
const SHOTS: readonly Shot[] = [
  {
    // the Guardian as it was: no shackles, and the sky open. It comes toward you and goes by. Nothing to read yet
    text: '',
    sec: 4.8,
    set: g => {
      g.keeper.glide();
      const p = g.keeper.pos;
      park(g, p.x, p.y - 30, p.z + 40);
    },
    lens: (g, k, eye, at, tall) => {
      const p = g.keeper.pos;
      orbit(eye, p, lerp(-1.15, -0.25, k), lerp(62, 92, k) + 14 * tall, lerp(-6, 16, k));
      at.set(p.x - lerp(12, 0, k), p.y + lerp(3, -1, k) - 6 * tall, p.z);
    },
    fov: 48,
    wide: 50,
  },
  {
    // the Titan climbs into place as the sky goes dark, and roars once it is there
    text: `The ${BOSS.warden} imprisoned the ${BOSS.keeper}.`,
    sec: 5.6,
    set: g => {
      g.keeper.reset();
      park(g, 0, 30, 60);
      g.warden.parade();
      g.warden.t = 0.3;
      g.eclipseTo = 1;
      g.audio.dread = true;
    },
    lens: (g, k, eye, at, tall) => {
      const h = g.warden.home;
      eye.set(h.x + lerp(-46, -8, k), h.y + lerp(-34, -14, k), h.z + lerp(116, 76, k));
      at.set(h.x, h.y + lerp(-12, 5 - 7 * tall, smooth(0, 0.7, k)), h.z);
    },
    fov: 52,
    wide: 40,
  },
  {
    // the same line stays up over what it means: the crystal and the chains first, then all of it, held
    text: `The ${BOSS.warden} imprisoned the ${BOSS.keeper}.`,
    sec: 5.4,
    set: g => {
      g.warden.reset();
      g.eclipse = g.eclipseTo = 0;
      g.world.setEclipse(0);
      g.world.seal(true, true);
      g.keeper.parade(HELD_ON, FACING, 2.4);
      const p = g.keeper.pos;
      park(g, p.x + Math.sin(FACING) * 60, p.y + 4, p.z + Math.cos(FACING) * 60);
    },
    lens: (g, k, eye, at, tall) => {
      const p = g.keeper.pos,
        q = smooth(0.15, 0.75, k),
        ahead = lerp(17 + 4 * tall, 7, q); // its head is well in front of its chest
      at.set(p.x + Math.sin(FACING) * ahead, p.y + lerp(12 + 3 * tall, 6 - 3 * tall, q), p.z + Math.cos(FACING) * ahead);
      orbit(eye, p, FACING + lerp(0.8, 0.42, k), lerp(50, 76 + 8 * tall, q), lerp(12, 1, q));
    },
    fov: 46,
    wide: 48,
  },
  {
    text: 'Break the crystals to set it free.',
    sec: 3.6,
    set: g => {
      g.keeper.reset();
      g.audio.dread = false;
      g.crystals.reset();
      g.crystals.wake(1);
      const c = g.crystals.list[0].pos;
      park(g, c.x, c.y + 6, c.z + 40);
    },
    lens: (g, k, eye, at) => {
      const c = g.crystals.list[0].pos;
      orbit(eye, c, lerp(0.2, 1, k), lerp(21, 13.5, k), lerp(4, -1.5, k));
      at.copy(c).y -= 1.2;
    },
    fov: 46,
    wide: 34,
  },
  {
    // round your ship from its nose to its tail. It ends in the pose the launch swoops out of, so the run begins without a cut
    text: 'Break the crystals to set it free.',
    sec: 4,
    set: g => {
      g.skiff.reset(riverA(START_Z), START_Z, 0, -50);
      g.skiff.pos.y = g.skiff.mark.y = CFG.lavaY + 17;
      g.audio.whoosh(0.4);
    },
    lens: (g, k, eye, at, tall) => {
      const p = g.skiff.view,
        a = (g.rig.titleAng = lerp(2.75, 0.6, k)),
        far = (g.rig.titleR = 12.5 + 7 * tall);
      orbit(eye, p, a, far, lerp(5, 2.1, k));
      at.set(p.x, p.y + 1.6, p.z);
    },
    fov: 46,
    wide: 0,
  },
];

export class Story {
  /** The shot on screen, or -1. */
  shot = -1;
  /** Seconds into the shot, and into the whole story. */
  private t = 0;
  private age = 0;
  /** When it began, by the real clock, in ms. */
  private began = 0;
  private known = false;
  /** Asked for from the menu, so it ends there instead of starting a run. */
  private again = false;
  /** The player has gone to another window: it waits for them. */
  away = false;
  /** It played to the end, so the run follows on from the last shot. */
  through = false;

  constructor(
    private readonly game: GameManager,
    private readonly el: { screen: HTMLElement; text: HTMLElement; cut: HTMLElement },
  ) {
    try {
      this.known = localStorage.getItem(SEEN) === '1';
    } catch {
      /* storage blocked: it is told once a visit */
    }
    game.listenTo(window, 'click', () => {
      if (this.game.phase === STATE.STORY) this.skip();
    });
    game.listenTo(window, 'blur', () => (this.away = true));
    game.listenTo(window, 'focus', () => (this.away = false));
  }
  /** It has still to be told before this player's first run. */
  get due() {
    return !this.known;
  }
  begin(again: boolean) {
    this.again = again;
    this.age = 0;
    this.began = performance.now();
    this.away = this.through = false;
    this.cut(0);
  }
  private cut(i: number) {
    const g = this.game,
      s = SHOTS[i];
    this.shot = i;
    this.t = 0;
    g.fx.clear();
    s.set(g);
    if (SHOTS[i - 1]?.text !== s.text) this.say(s.text);
    this.fade();
  }
  /** Black at both ends of a shot, which also hides the scene being changed. A line that stays up for the next one doesn't fade. */
  private fade() {
    const s = SHOTS[this.shot],
      last = this.shot + 1 === SHOTS.length,
      left = s.sec - this.t;
    this.el.cut.style.opacity = String(Math.max(1 - smooth(0, UP, this.t), last ? 0 : 1 - smooth(0, DOWN, left)));
    const comes = SHOTS[this.shot - 1]?.text === s.text ? 1 : smooth(WAIT, WAIT + 0.6, this.t),
      goes = last || SHOTS[this.shot + 1].text === s.text ? 1 : smooth(0, DOWN, left);
    this.el.text.style.opacity = String(Math.min(comes, goes));
  }
  private say(text: string) {
    const e = this.el.text;
    // a line breaks between sentences first
    e.replaceChildren(
      ...(text.match(/[^.]+\.?/g) ?? []).flatMap(part => {
        const s = document.createElement('span');
        s.textContent = part.trim();
        return [s, ' '];
      }),
    );
  }
  /** Once a frame while it is told. */
  step(dt: number) {
    if (this.game.phase !== STATE.STORY) return;
    this.t += dt;
    this.age += dt;
    if (this.t < SHOTS[this.shot].sec) return this.fade();
    if (this.shot + 1 < SHOTS.length) this.cut(this.shot + 1);
    else {
      this.through = true;
      this.end();
    }
  }
  skip() {
    // by the real clock too: a slow device's frames count for less than they take
    if (this.age > DEAF || performance.now() - this.began > DEAF * 1000) this.end();
  }
  private end() {
    this.shot = -1;
    this.known = true;
    try {
      localStorage.setItem(SEEN, '1');
    } catch {
      /* storage blocked */
    }
    if (this.again) this.game.toTitle();
    else this.game.start();
  }
  /** Points the lens for the shot on screen. */
  frame(eye: THREE.Vector3, at: THREE.Vector3) {
    const s = SHOTS[this.shot],
      { W, H } = this.game,
      t = Math.min(1, this.t / s.sec),
      k = smooth(0, 1, t) * 0.6 + t * 0.4;
    s.lens(this.game, CALM ? 0.75 + k * 0.25 : k, eye, at, smooth(1.3, 0.6, W / H));
  }
  /** The view angle: a screen held upright needs a taller one to keep the subject's sides in the picture. */
  fov(aspect: number) {
    const s = SHOTS[this.shot],
      tall = (Math.atan(Math.tan((s.wide * Math.PI) / 360) / aspect) * 360) / Math.PI;
    return Math.min(94, Math.max(s.fov, tall));
  }
  /** The last words, over the last shot of a won run. */
  coda(on: boolean) {
    const c = this.el.screen.classList;
    if (c.contains('coda') === on) return;
    c.toggle('coda', on);
    if (!on) return;
    this.el.cut.style.opacity = '0';
    this.el.text.style.opacity = '1'; // it comes up with the screen it is on
    this.say(`The sky has its ${NICK.keeper} back.`);
  }
}
