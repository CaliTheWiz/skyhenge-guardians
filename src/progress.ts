/* SKYHENGE GUARDIANS / progress.ts
   What a save has won: the levels beaten in it, the ships and the home that come with them, and what else has been found. */
import { CHASSIS_IDS } from './config';
import { SLOTS, canSave, keepName, keepPlace, keepRun, keepShip, keepStory, keepTunnel, keyOf, load, save, saveSlot, savedRun, savedShip, useSlot } from './saves';
import type { ChassisId, FindId, LevelId, PieceId, SaveSlot } from './types';

/** The ship every new save starts in. The others are won, and swapped at home. */
export const FIRST: ChassisId = 'interceptor';
/** The levels in the order they open. Beating one wins its ship, but for the first, which wins the home. A level goes in here once it
    can be played. One marked `aside` is off the way through the worlds: it wins its ship like any other, but opens no portal and has none. */
export const LEVELS: readonly { id: LevelId; wins: ChassisId | null; aside?: true }[] = [
  { id: 'skyhenge', wins: null },
  { id: 'sandhenge', wins: 'dragonfly' },
  { id: 'starhenge', wins: 'phantom' },
  { id: 'icehenge', wins: 'vanguard' },
  { id: 'foxwood', wins: 'shard', aside: true },
];
/** The worlds, each of which opens the portal to the next. */
export const WAY = LEVELS.filter(l => !l.aside);
/** What wins a ship's skin: beating any level in the ship, or picking it up where it is held in some world. Every ship not named here goes by the first.
    No menu or sign says which. */
export type SkinFrom = 'level' | 'found';
const FROM: Partial<Record<ChassisId, SkinFrom>> = { interceptor: 'found', dragonfly: 'found', phantom: 'found' };
export const skinFrom = (k: ChassisId): SkinFrom => FROM[k] ?? 'level';
/** The ships won off the way. No save has one until it has won it, not even a save from before ships had to be won. */
export const aside = (k: ChassisId) => LEVELS.some(l => l.aside && l.wins === k);

/** The broken mirror lies in pieces, one in each of these worlds from when that is free (mirror.ts). The air over the fox's island breaks once they are found (`fox`). */
export const PIECES: readonly PieceId[] = ['sandhenge', 'starhenge', 'icehenge', 'wildhenge', 'stormhenge'];
/** Those that are in the game by now, which are all it takes. A world goes in here with its own piece, and never before that hangs somewhere, or nobody new
    could get to the fox. */
export const HUNG: readonly PieceId[] = ['sandhenge', 'starhenge'];

/** Left by the intro there used to be. */
const STORY = 'skyhenge-story',
  /** Where Save 1's best run was kept before saves had one each. */
  OLD_BEST = 'skyhenge-ghost-4',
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
      list = d?.earned;
    return Array.isArray(list) ? CHASSIS_IDS.filter(k => list.includes(k)) : [];
  },
  isTime = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0,
  /** Whether Skyhenge was finished while there was still a best time for it. */
  oldClear = (n: SaveSlot) => has(keyOf('best', n)) || (n === 1 && has(OLD_BEST));
/** Whether a save has been played. One from before ships had to be won keeps every ship and skin it had. Save 1 also counts as one if this device has
    seen the intro, which is all that a player who never changed ship or broke a crystal leaves behind. */
export const inUse = (n: SaveSlot) => savedShip(n) !== null || savedRun(n) !== null || oldClear(n) || earned(n).length > 0 || (n === 1 && has(STORY));

/** The secrets of the worlds. A save keeps which it has found, so that each pays once, and no screen shows it. */
const FINDS: readonly FindId[] = ['crater', 'climb', 'sleeper', 'racer', 'hawk', 'vein0', 'vein1', 'vein2', 'vein3', 'vein4', 'vein5'];
/** What is kept under `levels`. */
export interface Won {
  /** Every ship on the way and every skin is open, as they were when this save was begun. */
  readonly all: boolean;
  /** The ship it was begun with. The Arrow, but in saves from when there was a choice. */
  readonly first: ChassisId;
  /** The ships won so far. They stay won when a world is built later that wins them from then on. */
  readonly had: readonly ChassisId[];
  readonly beaten: readonly LevelId[];
  readonly found: readonly FindId[];
  /** The fastest race won in the desert, in seconds. */
  readonly race?: number;
  /** The fox at home has been followed to the end, and the sky is broken where it went. */
  readonly crack?: boolean;
  /** Which of the wells on the way to the scorpion's den are open. `wells` was another five, long ago, and counts for nothing. */
  readonly springs?: readonly number[];
  /** Which of the void's crystals in Starhenge's awake world are broken. */
  readonly healed?: readonly number[];
  /** Whether the racer who overslept is up. He is from when he is first woken, and if he still slept when the desert came free he is gone. Saves that freed it before
      that was counted have him. */
  readonly racer?: boolean;
  /** The pieces of the broken mirror it has. */
  readonly pieces?: readonly PieceId[];
}
// a browser that blocks storage still counts what is won until the page closes
const held = new Map<SaveSlot, Won>();
const keep = (n: SaveSlot, won: Won) => {
  held.set(n, won);
  save(keyOf('levels', n), won);
};
/** When Skyhenge was the only world, beating it won every ship on the way. */
const early = (beaten: readonly LevelId[]) => (beaten.includes('skyhenge') ? CHASSIS_IDS.filter(k => !aside(k)) : []);
const whole = (v: unknown) => (Array.isArray(v) ? v.filter((i): i is number => Number.isInteger(i)) : []);
const read = (n: SaveSlot): Won | null => {
  if (!canSave) return held.get(n) ?? null;
  const d = load(keyOf('levels', n), null) as { all?: unknown; crack?: unknown; first?: unknown; had?: unknown; beaten?: unknown; found?: unknown; race?: unknown } | null;
  if (typeof d !== 'object' || d === null) return null;
  const beaten = LEVELS.map(l => l.id).filter(id => Array.isArray(d.beaten) && d.beaten.includes(id)),
    { had, found, race } = d;
  return {
    all: d.all === true,
    crack: d.crack === true,
    springs: whole((d as { springs?: unknown }).springs),
    healed: whole((d as { healed?: unknown }).healed),
    racer: ((v: unknown) => (typeof v === 'boolean' ? v : undefined))((d as { racer?: unknown }).racer),
    pieces: ((v: unknown) => PIECES.filter(id => Array.isArray(v) && v.includes(id)))((d as { pieces?: unknown }).pieces),
    first: CHASSIS_IDS.find(k => k === d.first) ?? FIRST,
    had: Array.isArray(had) ? CHASSIS_IDS.filter(k => had.includes(k)) : early(beaten), // without a list it was last kept by a game with one world
    beaten,
    found: FINDS.filter(id => Array.isArray(found) && found.includes(id)),
    race: isTime(race) ? race : undefined,
  };
};
/** What a save has won, whether or not it has been opened since levels were first counted. */
export const wonIn = (n: SaveSlot): Won => read(n) ?? { all: inUse(n), first: FIRST, had: [], beaten: oldClear(n) || earned(n).length ? ['skyhenge'] : [], found: [] };
/** Whether a save with this in it can fly a ship. */
const opens = (w: Won, k: ChassisId) => (w.all && !aside(k)) || k === w.first || w.had.includes(k) || LEVELS.some(l => l.wins === k && w.beaten.includes(l.id));
/** The ships a save can fly. */
export const shipsIn = (n: SaveSlot): readonly ChassisId[] => {
  const w = wonIn(n);
  return CHASSIS_IDS.filter(k => opens(w, k));
};
/** The save that has come furthest: the most worlds won, then the most of everything. The one in use, unless another is ahead of it. */
export const furthest = (): SaveSlot => {
  const far = (n: SaveSlot) => {
    const { beaten } = wonIn(n);
    return beaten.filter(id => WAY.some(l => l.id === id)).length * 10 + beaten.length;
  };
  return SLOTS.reduce((a, n) => (far(n) > far(a) ? n : a), saveSlot());
};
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
export const beginSave = (n: SaveSlot) => {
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
  keep(n, { all: false, first: FIRST, had: [], beaten: [], found: [] });
  keepShip(FIRST);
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
  /** The pieces of the broken mirror that were found. */
  get pieces(): readonly PieceId[] {
    return this.won.pieces ?? [];
  }
  takePiece(id: PieceId) {
    if (this.pieces.includes(id)) return;
    this.won = { ...this.won, pieces: [...this.pieces, id] };
    keep(this.slot, this.won);
  }
  /** Whether the fox is to be found at home. Whoever had followed it before the mirror was in pieces keeps what they won. */
  get fox() {
    return this.crack || this.done('foxwood') || HUNG.every(id => this.pieces.includes(id));
  }
  /** The wells that are open, by where they come in HOLLOWS (hollows.ts). */
  get springs() {
    return this.won.springs ?? [];
  }
  openWell(i: number) {
    if (this.springs.includes(i)) return;
    this.won = { ...this.won, springs: [...this.springs, i] };
    keep(this.slot, this.won);
  }
  /** The void's crystals in Starhenge's awake world that are broken (blight.ts). */
  get healed() {
    return this.won.healed ?? [];
  }
  heal(i: number) {
    if (this.healed.includes(i)) return;
    this.won = { ...this.won, healed: [...this.healed, i] };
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
  /** Whether something was found before. */
  knows(id: FindId) {
    return this.won.found.includes(id);
  }
  /** Notes something found. Returns true the first time. */
  find(id: FindId) {
    if (this.won.found.includes(id)) return false;
    this.won = { ...this.won, found: [...this.won.found, id] };
    keep(this.slot, this.won);
    return true;
  }
  /** Notes the time of a race won, in seconds. Returns true if it beats an earlier one. */
  raced(t: number) {
    const was = this.won.race;
    if (was !== undefined && t >= was) return false;
    this.won = { ...this.won, race: +t.toFixed(2) };
    keep(this.slot, this.won);
    return was !== undefined;
  }
  /** Every ship that can be flown. */
  get ships(): readonly ChassisId[] {
    return CHASSIS_IDS.filter(k => this.has(k));
  }
  /** Whether this ship can be flown. */
  has(k: ChassisId) {
    return opens(this.won, k);
  }
  /** Records a level as beaten. Returns true the first time. */
  beat(id: LevelId) {
    const { won } = this,
      first = !this.done(id);
    if (first) this.won = { ...won, beaten: [...won.beaten, id] };
    this.won = { ...this.won, had: this.ships };
    keep(this.slot, this.won);
    return first;
  }
}
