/* SKYHENGE GUARDIANS / state.ts
   The one place that knows what the game is doing. A run moves through phases; PAUSED sits on top
   of whichever phase is underway and hands back to it when it closes. */
import type { GameState, RunPhase, StateView } from './types';
export const STATE = {
  TITLE: 'TITLE',
  STORY: 'STORY', // the short intro before a first run
  PLAYING: 'PLAYING',
  BOSS_INTRO: 'BOSS_INTRO', // the Warden is arriving; you keep flying
  FINALE: 'FINALE', // slow-motion victory shot before the results
  SUMMARY: 'SUMMARY',
  PAUSED: 'PAUSED',
} as const satisfies Record<GameState, GameState>;
const { TITLE, STORY, PLAYING, BOSS_INTRO, FINALE, SUMMARY, PAUSED } = STATE;

/** Which phase may follow which. Anything else is a bug and is refused. */
const NEXT: Record<RunPhase, readonly RunPhase[]> = {
  TITLE: [STORY, PLAYING],
  STORY: [PLAYING, TITLE],
  PLAYING: [BOSS_INTRO, FINALE, SUMMARY, PLAYING, TITLE],
  BOSS_INTRO: [PLAYING, SUMMARY, TITLE],
  FINALE: [SUMMARY, PLAYING, TITLE],
  SUMMARY: [PLAYING, TITLE],
};
/** What each state shows. Overlays, HUD and thumb controls read only this table, so they can't disagree. */
export const VIEW: Record<GameState, StateView> = {
  TITLE: { screen: 'title', hud: false, controls: false },
  STORY: { screen: 'story', hud: false, controls: false },
  PLAYING: { screen: null, hud: true, controls: true },
  BOSS_INTRO: { screen: null, hud: true, controls: true },
  FINALE: { screen: null, hud: false, controls: false },
  SUMMARY: { screen: 'summary', hud: false, controls: false },
  PAUSED: { screen: 'pause', hud: true, controls: false },
};

export class StateMachine {
  private readonly onChange: (now: GameState) => void;
  phase: RunPhase;
  private paused = false;

  constructor(onChange: (now: GameState) => void) {
    this.onChange = onChange;
    this.phase = TITLE;
  }
  /** What the player sees right now. */
  get now(): GameState {
    return this.paused ? PAUSED : this.phase;
  }
  /** A run is underway, paused or not. */
  get flying() {
    return this.phase === PLAYING || this.phase === BOSS_INTRO;
  }
  /** The player has the controls. */
  get inControl() {
    return this.flying && !this.paused;
  }
  is(state: GameState) {
    return this.now === state;
  }
  /** Moves the run on. */
  to(phase: RunPhase) {
    if (!NEXT[this.phase].includes(phase)) return false;
    this.phase = phase;
    this.onChange(this.now);
    return true;
  }
  /** Ends a pause and moves on: restart and back to title. */
  leave(phase: RunPhase) {
    this.paused = false;
    return this.to(phase);
  }
  pause() {
    if (!this.inControl) return false;
    this.paused = true;
    this.onChange(this.now);
    return true;
  }
  resume() {
    if (!this.paused) return false;
    this.paused = false;
    this.onChange(this.now);
    return true;
  }
}
