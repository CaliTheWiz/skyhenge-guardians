/* SKYHENGE GUARDIANS / progress.ts
   What a save has won: the levels beaten in it and how fast, and the ships and the home that come with them. */
import { BOSS, CHASSIS_CONFIGS, CHASSIS_IDS } from './config';
import { OLD_BEST } from './leaderboard';
import { SLOTS, canSave, keepName, keepPlace, keepRun, keepShip, keepStory, keepTunnel, keyOf, load, save, saveSlot, savedRun, savedShip, useSlot } from './saves';
import type { ChassisId, LevelId, SaveSlot } from './types';

/** The ship a new save starts with, unless another may be chosen (see `starters`). */
export const FIRST: ChassisId = 'interceptor';
/** The levels in the order they open. Beating one wins its ship, but for the first, which wins the home. A level goes in here once it
    can be played. One marked `aside` is off the way through the worlds: it wins its ship like any other, but opens no portal and has none. */
export const LEVELS: readonly { id: LevelId; wins: ChassisId | null; aside?: true }[] = [
  { id: 'skyhenge', wins: null },
  { id: 'sandhenge', wins: 'dragonfly' },
  { id: 'foxwood', wins: 'shard', aside: true },
];
/** The worlds, each of which opens the portal to the next. */
export const WAY = LEVELS.filter(l => !l.aside);
/** The level to beat for a ship, or null while its world is still to be built. */
export const levelOf = (k: ChassisId): LevelId | null => LEVELS.find(l => l.wins === k)?.id ?? null;
/** How many old wells there are in the free desert (wells.ts, which only loads with its world). */
export const WELLS = 5;
/** What wins a ship's skin: beating any level in the ship, or something to find out in a world. Every ship not named here goes by the first. */
export type SkinFrom = 'level' | 'wells';
const FROM: Partial<Record<ChassisId, SkinFrom>> = { dragonfly: 'wells' };
export const skinFrom = (k: ChassisId): SkinFrom => FROM[k] ?? 'level';
/** The same in words, for whoever has the ship and not yet its skin. Nothing for what is there to be found out: no menu or sign may hint at that. */
export const skinTask = (k: ChassisId) => (skinFrom(k) === 'level' ? `Beat the ${BOSS.warden} in the ${CHASSIS_CONFIGS[k].name}` : '');
/** The ships won off the way. No save has one until it has won it, not even a save from before ships had to be won. */
export const aside = (k: ChassisId) => LEVELS.some(l => l.aside && l.wins === k);

/** Left by the intro there used to be. */
const STORY = 'skyhenge-story',
  has = (key: string) => {
    try {
      return localStorage.getItem(key) !== null;
    } catch {
      return false;
    }
  },
  /** The ships whose skins were really earned in a save. */
  earned = (n: SaveSlot): readonly ChassisId[] => {
    const d = load(keyOf('skins', n), null) as { earned?: unknown } | null,
      list = d?.earned,
      found = foundIn(n);
    return CHASSIS_IDS.filter(k => found.includes(k) || (Array.isArray(list) && list.includes(k)));
  },
  isTime = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0,
  /** Skyhenge's best time from before each level had one of its own. */
  oldTime = (n: SaveSlot): Times => {
    const t = (load(keyOf('best', n), null) as { time?: unknown } | null)?.time;
    return isTime(t) ? { skyhenge: t } : {};
  };
/** Whether a save has been played. One from before ships had to be won keeps every ship and skin it had. Save 1 also counts as one if this device has
    seen the intro, which is all that a player who never changed ship or broke a crystal leaves behind. */
export const inUse = (n: SaveSlot) => savedShip(n) !== null || savedRun(n) !== null || has(keyOf('best', n)) || earned(n).length > 0 || (n === 1 && has(STORY));

type Times = Partial<Record<LevelId, number>>;
/** What is kept under `levels`. */
export interface Won {
  /** Every ship on the way and every skin is open, as they were when this save was begun. */
  readonly all: boolean;
  /** The ship it was begun with. */
  readonly first: ChassisId;
  /** The ships won so far. They stay won when a world is built later that wins them from then on. */
  readonly had: readonly ChassisId[];
  readonly beaten: readonly LevelId[];
  /** The fastest full clear of each level, in seconds. A run that was continued has none. */
  readonly times: Times;
  /** The fox at home has been followed to the end, and the sky is broken where it went. */
  readonly crack?: boolean;
  /** Which of the wells in the free desert have been opened. */
  readonly wells?: readonly number[];
  /** Whether the racer who overslept is up. He is from when he is first woken, and if he still slept when the desert came free he is gone. Saves that freed it before
      that was counted have him. */
  readonly racer?: boolean;
}
// a browser that blocks storage still counts what is won until the page closes
const held = new Map<SaveSlot, Won>();
const keep = (n: SaveSlot, won: Won) => {
  held.set(n, won);
  save(keyOf('levels', n), won);
};
/** When Skyhenge was the only world, beating it won every ship on the way. */
const early = (beaten: readonly LevelId[]) => (beaten.includes('skyhenge') ? CHASSIS_IDS.filter(k => !aside(k)) : []);
const read = (n: SaveSlot): Won | null => {
  if (!canSave) return held.get(n) ?? null;
  const d = load(keyOf('levels', n), null) as { all?: unknown; crack?: unknown; wells?: unknown; first?: unknown; had?: unknown; beaten?: unknown; times?: unknown } | null;
  if (typeof d !== 'object' || d === null) return null;
  const beaten = LEVELS.map(l => l.id).filter(id => Array.isArray(d.beaten) && d.beaten.includes(id)),
    { had } = d,
    t = (typeof d.times === 'object' && d.times !== null ? d.times : {}) as Record<string, unknown>,
    times: Times = {};
  for (const { id } of LEVELS) {
    const v = t[id];
    if (isTime(v)) times[id] = v;
  }
  return {
    all: d.all === true,
    crack: d.crack === true,
    wells: Array.isArray(d.wells) ? d.wells.filter((i): i is number => Number.isInteger(i)) : [],
    racer: ((v: unknown) => (typeof v === 'boolean' ? v : undefined))((d as { racer?: unknown }).racer),
    first: CHASSIS_IDS.find(k => k === d.first) ?? FIRST,
    had: Array.isArray(had) ? CHASSIS_IDS.filter(k => had.includes(k)) : early(beaten), // without a list it was last kept by a game with one world
    beaten,
    times,
  };
};
/** The ships whose skins a save has by what is open in it. That counts for wells opened before they won anything, too. */
export const foundIn = (n: SaveSlot): readonly ChassisId[] => {
  const open = new Set(read(n)?.wells?.filter(i => i >= 0 && i < WELLS));
  return CHASSIS_IDS.filter(k => skinFrom(k) === 'wells' && open.size === WELLS);
};
/** What a save has won, whether or not it has been opened since levels were first counted. */
export const wonIn = (n: SaveSlot): Won => read(n) ?? { all: inUse(n), first: FIRST, had: [], beaten: has(keyOf('best', n)) || earned(n).length ? ['skyhenge'] : [], times: oldTime(n) };
/** Whether a save with this in it can fly a ship. */
const opens = (w: Won, k: ChassisId) => (w.all && !aside(k)) || k === w.first || w.had.includes(k) || LEVELS.some(l => l.wins === k && w.beaten.includes(l.id));
/** The ships a save can fly. */
export const shipsIn = (n: SaveSlot): readonly ChassisId[] => {
  const w = wonIn(n);
  return CHASSIS_IDS.filter(k => opens(w, k));
};
/** Every ship on the way has been won in it, and its skin. */
const complete = (n: SaveSlot) => {
  const w = wonIn(n);
  return w.all || CHASSIS_IDS.every(k => aside(k) || (opens(w, k) && earned(n).includes(k)));
};
/** The ships a new save may start with: the Arrow, or once one save on this device has everything, any that such a save can fly. */
export const starters = (): readonly ChassisId[] => {
  const full = SLOTS.filter(complete);
  return CHASSIS_IDS.filter(k => k === FIRST || full.some(n => opens(wonIn(n), k)));
};
/** The save that has come furthest: the most worlds won, then the most of everything. The one in use, unless another is ahead of it. */
export const furthest = (): SaveSlot => {
  const far = (n: SaveSlot) => {
    const { beaten } = wonIn(n);
    return beaten.filter(id => WAY.some(l => l.id === id)).length * 10 + beaten.length;
  };
  return SLOTS.reduce((a, n) => (far(n) > far(a) ? n : a), saveSlot());
};
/** Whether new games would be back to one ship without this save. */
export const opensAll = (n: SaveSlot) => complete(n) && !SLOTS.some(m => m !== n && complete(m));
/** Empties a save. If it was the one in use, another that has been played takes its place. */
export const dropSave = (n: SaveSlot) => {
  keepRun(null, n);
  keepPlace(null, n);
  keepTunnel(false, n);
  keepStory(false, n);
  keepName('', n);
  held.delete(n);
  for (const key of [...(['ship', 'skins', 'best', 'levels', 'tunnel', 'film', 'runes'] as const).map(name => keyOf(name, n)), ...(n === 1 ? [STORY, OLD_BEST] : [])])
    try {
      localStorage.removeItem(key);
    } catch {
      /* storage blocked: there is nothing to remove */
    }
  if (n === saveSlot()) useSlot(SLOTS.find(inUse) ?? 1);
};
/** Begins a save again from nothing, with one ship and no skins, and makes it the save in use. What was in it is gone. */
export const beginSave = (n: SaveSlot, ship: ChassisId = FIRST) => {
  const first = starters().includes(ship) ? ship : FIRST;
  useSlot(n);
  keepRun(null);
  keepPlace(null);
  keepTunnel(false, n); // its first run flies the tunnel
  keepStory(false, n); // after the story of how it came to that
  keepName('', n);
  for (const k of ['skins', 'best', 'runes'] as const)
    try {
      localStorage.removeItem(keyOf(k, n));
    } catch {
      /* storage blocked: there is nothing to remove */
    }
  keep(n, { all: false, first, had: [], beaten: [], times: {} });
  keepShip(first);
};

export class Progress {
  private won: Won;

  constructor(private readonly slot: SaveSlot) {
    this.won = wonIn(slot);
    if (!read(slot)) keep(slot, this.won);
  }
  /** Every ship and every skin is open, as they were when this save was begun. */
  get all() {
    return this.won.all;
  }
  /** Skyhenge is home once the Void Titan has been driven out of it. */
  get home() {
    return this.done('skyhenge');
  }
  /** The sky at home is broken, and the way to the fox's wood is open. */
  get crack() {
    return this.won.crack === true;
  }
  breakSky() {
    this.won = { ...this.won, crack: true };
    keep(this.slot, this.won);
  }
  /** The wells that have been opened, by where they come in the list in wells.ts. */
  get wells() {
    return this.won.wells ?? [];
  }
  openWell(i: number) {
    if (this.wells.includes(i)) return;
    this.won = { ...this.won, wells: [...this.wells, i] };
    keep(this.slot, this.won);
  }
  /** Whether the racer who overslept is up: one more in the race, and out there in the free desert. */
  get racer() {
    return this.won.racer ?? this.done('sandhenge');
  }
  /** He has been woken, or the desert is about to be free, with him or without. */
  spare(racer: boolean) {
    this.won = { ...this.won, racer };
    keep(this.slot, this.won);
  }
  done(id: LevelId) {
    return this.won.beaten.includes(id);
  }
  /** The fastest full clear of a level, in seconds, or null. */
  time(id: LevelId) {
    return this.won.times[id] ?? null;
  }
  /** Every ship that can be flown. */
  get ships(): readonly ChassisId[] {
    return CHASSIS_IDS.filter(k => this.has(k));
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
    this.won = { ...this.won, had: this.ships };
    keep(this.slot, this.won);
    return first;
  }
}
