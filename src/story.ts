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

interface Shot {
  text: string;
  sec: number;
  /** Puts everything in its place, once, as the shot begins. */
  set: (g: GameManager) => void;
  /** Where the lens is and what it looks at, `k` going from 0 to 1 through the shot. */
  lens: (g: GameManager, k: number, eye: THREE.Vector3, at: THREE.Vector3) => void;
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
const SHOTS: readonly Shot[] = [
  {
    // the Guardian as it was: no shackles, and the sky open. Nothing to read yet
    text: '',
    sec: 2.2,
    set: g => {
      g.keeper.glide();
      const p = g.keeper.pos;
      park(g, p.x, p.y - 30, p.z + 40);
    },
    lens: (g, k, eye, at) => {
      const p = g.keeper.pos;
      // from ahead of it and to one side, far enough off for the whole of it, wing to tail
      eye.set(p.x - lerp(64, 52, k), p.y + lerp(4, 9, k), p.z + 74);
      at.set(p.x - 5, p.y - 1, p.z);
    },
    fov: 48,
    wide: 54,
  },
  {
    // the Titan climbs into place as the sky goes dark. Its arrival takes 3.3 seconds, and the fight would begin after that
    text: `The ${BOSS.warden} imprisoned the ${BOSS.keeper}.`,
    sec: 2.7,
    set: g => {
      g.keeper.reset();
      park(g, 0, 30, 60);
      g.warden.summon();
      g.warden.t = 0.5;
      g.eclipseTo = 1;
      g.audio.dread = true;
    },
    lens: (g, k, eye, at) => {
      const h = g.warden.home;
      eye.set(h.x + lerp(-34, -20, k), h.y - 34, h.z + lerp(112, 98, k));
      at.set(h.x, h.y - 12, h.z);
    },
    fov: 52,
    wide: 40,
  },
  {
    // the same line stays up over what it means
    text: `The ${BOSS.warden} imprisoned the ${BOSS.keeper}.`,
    sec: 2.6,
    set: g => {
      g.warden.reset();
      g.eclipse = g.eclipseTo = 0;
      g.world.setEclipse(0);
      g.world.seal(true, true);
      park(g, 26, CFG.lavaY + 22, 14);
      g.keeper.parade(g.skiff);
    },
    lens: (g, k, eye, at) => {
      const h = g.keeper.pos;
      eye.set(lerp(50, 44, k), CFG.lavaY + 20, lerp(32, 26, k));
      at.set(h.x, Math.max(h.y, CFG.lavaY + 10) + 7, h.z);
    },
    fov: 50,
    wide: 40,
  },
  {
    text: 'Break the crystals to set it free.',
    sec: 1.7,
    set: g => {
      g.keeper.reset();
      g.audio.dread = false;
      g.crystals.reset();
      g.crystals.wake(1);
      const c = g.crystals.list[0].pos;
      park(g, c.x, c.y + 6, c.z + 40);
    },
    lens: (g, k, eye, at) => {
      const c = g.crystals.list[0].pos,
        a = lerp(0.5, 0.95, k);
      eye.set(c.x + Math.sin(a) * 15, c.y - 1.5, c.z + Math.cos(a) * 15);
      at.copy(c).y -= 1.2;
    },
    fov: 46,
    wide: 34,
  },
  {
    // ends in the pose the launch swoops out of, so the run begins without a cut
    text: 'Break the crystals to set it free.',
    sec: 2,
    set: g => {
      g.skiff.reset(riverA(START_Z), START_Z, 0, -50);
      g.skiff.pos.y = g.skiff.mark.y = CFG.lavaY + 17;
      g.audio.whoosh(0.4);
    },
    lens: (g, k, eye, at) => {
      const p = g.skiff.view,
        a = (g.rig.titleAng = lerp(0.85, 0.6, k));
      eye.set(p.x + Math.sin(a) * 12.5, p.y + 2.1, p.z + Math.cos(a) * 12.5);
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
    // out of black, which also hides the scene being changed
    this.el.cut.getAnimations().forEach(a => a.cancel());
    this.el.cut.animate([{ opacity: 1 }, { opacity: 0 }], { duration: i ? 320 : 600, easing: 'ease-out' });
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
    e.getAnimations().forEach(a => a.cancel());
    e.animate([{ opacity: 0, translate: CALM ? '0' : '0 8px' }, { opacity: 1, translate: '0' }], { duration: 450, easing: 'ease-out' });
  }
  /** Once a frame while it is told. */
  step(dt: number) {
    if (this.game.phase !== STATE.STORY) return;
    this.t += dt;
    this.age += dt;
    if (this.t < SHOTS[this.shot].sec) return;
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
    const s = SHOTS[this.shot];
    s.lens(this.game, smooth(0, 1, this.t / s.sec) * 0.4 + (this.t / s.sec) * 0.6, eye, at);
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
    if (on) this.say(`The sky has its ${NICK.keeper} back.`);
  }
}
