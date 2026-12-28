/* SKYHENGE GUARDIANS / progress.ts
   What a save has won: the levels beaten in it and how fast, and the ships and the home that come with them. */
import { CHASSIS_IDS } from './config';
import { SLOTS, keepRun, keepShip, keepTunnel, keyOf, load, save, savedRun, savedShip, useSlot } from './saves';
import type { ChassisId, LevelId, SaveSlot } from './types';

/** The ship a new save starts with, unless another may be chosen (see `starters`). */
export const FIRST: ChassisId = 'interceptor';
/** The levels in the order they open. Beating one wins its ship. A level goes in here once it can be played. */
export const LEVELS: readonly { id: LevelId; wins: ChassisId }[] = [{ id: 'skyhenge', wins: 'phantom' }];

const has = (key: string) => {
    try {
      return localStorage.getItem(key) !== null;
    } catch {
      return false;
    }
  },
  /** The ships whose skins were really earned in a save. */
  earned = (n: SaveSlot): readonly ChassisId[] => {
    const d = load(keyOf('skins', n), null) as { earned?: unknown } | null,
      list = d?.earned;
    return CHASSIS_IDS.filter(k => Array.isArray(list) && list.includes(k));
  },
  isTime = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0,
  /** Skyhenge's best time from before each level had one of its own. */
  oldTime = (n: SaveSlot): Times => {
    const t = (load(keyOf('best', n), null) as { time?: unknown } | null)?.time;
    return isTime(t) ? { skyhenge: t } : {};
  };
/** A save from before ships had to be won keeps every ship and skin it had. Save 1 also counts as one if this device has
    seen the intro, which is all that a player who never changed ship or broke a crystal leaves behind. */
const older = (n: SaveSlot) => savedShip(n) !== null || savedRun(n) !== null || has(keyOf('best', n)) || earned(n).length > 0 || (n === 1 && has('skyhenge-story'));

type Times = Partial<Record<LevelId, number>>;
/** What is kept under `levels`. */
export interface Won {
  /** Every ship and every skin is open, as they were when this save was begun. */
  readonly all: boolean;
  /** The ship it was begun with. */
  readonly first: ChassisId;
  readonly beaten: readonly LevelId[];
  /** The fastest full clear of each level, in seconds. A run that was continued has none. */
  readonly times: Times;
}
const read = (n: SaveSlot): Won | null => {
  const d = load(keyOf('levels', n), null) as { all?: unknown; first?: unknown; beaten?: unknown; times?: unknown } | null;
  if (typeof d !== 'object' || d === null) return null;
  const { beaten } = d,
    t = (typeof d.times === 'object' && d.times !== null ? d.times : {}) as Record<string, unknown>,
    times: Times = {};
  for (const { id } of LEVELS) {
    const v = t[id];
    if (isTime(v)) times[id] = v;
  }
  return { all: d.all === true, first: CHASSIS_IDS.find(k => k === d.first) ?? FIRST, beaten: LEVELS.map(l => l.id).filter(id => Array.isArray(beaten) && beaten.includes(id)), times };
};
/** What a save has won, whether or not it has been opened since levels were first counted. */
export const wonIn = (n: SaveSlot): Won => read(n) ?? { all: older(n), first: FIRST, beaten: has(keyOf('best', n)) || earned(n).length ? ['skyhenge'] : [], times: oldTime(n) };
/** Whether a save with this in it can fly a ship. A ship is only held back while there is a level to win it in: until the
    others are built, theirs come along with the first. */
const opens = (w: Won, k: ChassisId) => w.all || k === w.first || w.beaten.includes(LEVELS.find(l => l.wins === k)?.id ?? 'skyhenge');
/** Every ship and every skin has been won in it. */
const complete = (n: SaveSlot) => {
  const w = wonIn(n);
  return w.all || (CHASSIS_IDS.every(k => opens(w, k)) && earned(n).length === CHASSIS_IDS.length);
};
/** The ships a new save may start with: the Arrow, or any of them once one save on this device has everything. */
export const starters = (): readonly ChassisId[] => (SLOTS.some(complete) ? CHASSIS_IDS : [FIRST]);
/** Begins a save again from nothing, with one ship and no skins, and makes it the save in use. What was in it is gone. */
export const beginSave = (n: SaveSlot, ship: ChassisId = FIRST) => {
  const first = starters().includes(ship) ? ship : FIRST;
  useSlot(n);
  keepRun(null);
  keepTunnel(false, n); // its first run flies the tunnel
  for (const k of ['skins', 'best', 'runes'] as const)
    try {
      localStorage.removeItem(keyOf(k, n));
    } catch {
      /* storage blocked: there is nothing to remove */
    }
  save(keyOf('levels', n), { all: false, first, beaten: [], times: {} } satisfies Won);
  keepShip(first);
};

export class Progress {
  private won: Won;
  private readonly key: string;

  constructor(slot: SaveSlot) {
    this.key = keyOf('levels', slot);
    this.won = wonIn(slot);
    if (!read(slot)) this.keep();
  }
  /** Every ship and every skin is open, as they were when this save was begun. */
  get all() {
    return this.won.all;
  }
  /** Skyhenge is home once the Void Titan has been driven out of it. */
  get home() {
    return this.done('skyhenge');
  }
  done(id: LevelId) {
    return this.won.beaten.includes(id);
  }
  /** The fastest full clear of a level, in seconds, or null. */
  time(id: LevelId) {
    return this.won.times[id] ?? null;
  }
  /** Whether this ship can be flown. */
  has(k: ChassisId) {
    return opens(this.won, k);
  }
  /** Records a level as beaten, with its time unless the run was continued. Returns true the first time. */
  beat(id: LevelId, time: number | null = null) {
    const { won } = this,
      first = !this.done(id),
      was = this.time(id),
      best = time !== null && (was === null || time < was) ? { [id]: +time.toFixed(2) } : {};
    this.won = { ...won, beaten: first ? [...won.beaten, id] : won.beaten, times: { ...won.times, ...best } };
    this.keep();
    return first;
  }
  private keep() {
    save(this.key, this.won);
  }
}
