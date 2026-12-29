/* SKYHENGE GUARDIANS / prelude.ts
   The story up to the moment the ship is woken, told once, before the first run of a new game, and all of it in pictures: no word and no sign.
   It plays inside the game, in the places where the game is played, and ends in the vault (vault.ts) with nothing to load in between. Each
   act is a class with a clock of its own that starts at 0: what is where follows from that clock alone, so that it can be skipped or
   filmed from any moment. This is a file of its own, which is fetched while the menu is up, and only when it is going to be needed. */
import * as THREE from 'three';
import { Bound } from './bound';
import { Fall } from './fall';
import { Shore } from './shore';
import { keepStory } from './saves';
import type { GameManager } from './main';
import type { Making } from './making';

export interface Act {
  /** Seconds that it takes. */
  readonly long: number;
  show(on: boolean): void;
  run(t: number, dt: number, game: GameManager): void;
  /** Where the lens is and what it looks at, for a picture so many times as wide as it is high. */
  lens(t: number, eye: THREE.Vector3, look: THREE.Vector3, wide: number): { left: number; fov: number };
}

/** Seconds that something has to be held to leave it. */
const HOLD = 0.8;

export class Prelude {
  /** Seconds since it began, or -1. */
  t = -1;
  private readonly acts: readonly (readonly [from: number, act: Act])[];
  private at = -1;
  /** How far a hold has got, 0 to 1, and whether whatever began the run has been let go of since. */
  private left = 0;
  private free = false;
  private readonly sign = document.getElementById('leave')!;
  readonly long: number;
  /** Builds all of it, with places to stop on the way. */
  static *make(game: GameManager): Making<Prelude> {
    const shore = new Shore(game.world);
    yield;
    const fall = new Fall(game);
    yield;
    const bound = new Bound(game);
    yield;
    return new Prelude(game, [shore, fall, bound]);
  }
  private constructor(
    private readonly game: GameManager,
    acts: readonly Act[],
  ) {
    let from = 0;
    this.acts = acts.map(act => [(from += act.long) - act.long, act]);
    this.long = from;
  }
  get on() {
    return this.t >= 0;
  }
  begin() {
    this.t = this.left = 0;
    this.free = false;
    this.game.tunnel.veil(true);
    this.turn(0);
    this.update(0);
  }
  /** On to an act, or -1 for none. */
  private turn(i: number) {
    if (i === this.at) return;
    this.acts[this.at]?.[1].show(false);
    this.at = i;
    this.acts[i]?.[1].show(true);
  }
  update(dt: number) {
    if (!this.on) return;
    this.t += dt;
    if (this.t >= this.long || this.leaving(dt)) {
      keepStory();
      if (this.t < this.long) {
        // it is dark for a moment, and quiet, before the vault
        this.game.audio.hush();
        document.getElementById('dark')!.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 900, easing: 'ease-out' });
      }
      return this.end();
    }
    let i = this.acts.length - 1;
    while (this.t < this.acts[i][0]) i--;
    this.turn(i);
    this.acts[i][1].run(this.t - this.acts[i][0], dt, this.game);
  }
  /** Anything held, on whatever is in your hands, leaves it. A sign in the corner fills up meanwhile, and there is none until then. */
  private leaving(dt: number) {
    const { held } = this.game;
    this.free ||= !held;
    this.left = held && this.free ? this.left + dt / HOLD : Math.max(0, this.left - dt * 3);
    this.sign.style.setProperty('--k', String(Math.min(1, this.left)));
    this.sign.classList.toggle('on', this.left > 0.02);
    return this.left >= 1;
  }
  end() {
    if (!this.on) return;
    this.t = -1;
    this.sign.classList.remove('on');
    this.turn(-1);
    this.game.world.setEclipse((this.game.eclipse = this.game.eclipseTo = 1)); // the Titan keeps the sun
    this.game.tunnel.veil(false);
  }
  lens(eye: THREE.Vector3, look: THREE.Vector3, wide: number) {
    const [from, act] = this.acts[this.at];
    return act.lens(this.t - from, eye, look, wide);
  }
}
