/* SKYHENGE GUARDIANS / saves.ts
   Three saves, kept in this device's own storage. Each has its own run in progress, ship, skins and best time. The
   leaderboard and the settings belong to the device and are shared by all three. */
import { CHASSIS_CONFIGS } from './config';
import { CANYON, CRYSTALS } from './layout';
import type { ChassisId, RunSave, RunStage, SaveCard, SaveSlot } from './types';

/* ---------- storage that never throws (private windows can block it) ---------- */
export const load = (key: string, fallback: unknown): unknown => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback;
  } catch {
    return fallback;
  }
};
export const save = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false; // storage blocked or full: what it holds lasts until the page closes
  }
};

const SLOT = 'skyhenge-slot',
  /** Raise this when crystals are added, removed or moved, so that a run saved on the old map is dropped, not misread. */
  MAP = 2;
export const SLOTS: readonly SaveSlot[] = [1, 2, 3];
const isSlot = (v: unknown): v is SaveSlot => SLOTS.some(n => n === v),
  isChassis = (k: unknown): k is ChassisId => typeof k === 'string' && Object.hasOwn(CHASSIS_CONFIGS, k);

const found = load(SLOT, null);
let slot: SaveSlot = isSlot(found) ? found : 1;
/** This device has never had more than one save: anything already on it belongs to Save 1. */
export const wasOne = !isSlot(found);
const PROBE = 'skyhenge-probe';
/** Whether this browser lets the game keep anything. */
export const canSave = save(PROBE, 1);
if (canSave) localStorage.removeItem(PROBE);

/** The save in use. */
export const saveSlot = () => slot;
export const useSlot = (n: SaveSlot) => {
  slot = n;
  save(SLOT, n);
};
/** Where a save keeps something. Save 1 uses the names from before there were three, so what was there is simply in it. */
export const keyOf = (name: 'run' | 'ship' | 'skins' | 'best' | 'levels' | 'tunnel' | 'film' | 'runes' | 'name', n = slot) => (n === 1 ? `skyhenge-${name}` : `skyhenge-${n}-${name}`);

/** The ship last picked in a save. It is stored as a bare word. */
export const savedShip = (n = slot): ChassisId | null => {
  try {
    const k = localStorage.getItem(keyOf('ship', n));
    return isChassis(k) ? k : null;
  } catch {
    return null;
  }
};
export const keepShip = (k: ChassisId) => {
  try {
    localStorage.setItem(keyOf('ship'), k);
  } catch {
    /* storage blocked */
  }
};

/* ---------- names ---------- */
/** The longest name a save can have. */
const LABEL = 12;
/** What a player typed, made into something the game's own lettering can write. An accent goes, its letter stays. */
export const cleanLabel = (text: unknown) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/[^A-Za-z0-9 '-]/g, '')
    .replace(/\s+/g, ' ')
    .slice(0, LABEL);
const named = new Map<SaveSlot, string>(); // for a browser that blocks storage
/** What a save is called: the name it was given, or else its number. */
export const nameOf = (n: SaveSlot) => cleanLabel(canSave ? load(keyOf('name', n), '') : named.get(n)).trim() || `Save ${n}`;
/** Names a save. With nothing in it, the save goes by its number again. */
export const keepName = (text: string, n = slot) => {
  const name = cleanLabel(text).trim();
  named.set(n, name);
  try {
    if (name) save(keyOf('name', n), name);
    else localStorage.removeItem(keyOf('name', n));
  } catch {
    /* storage blocked */
  }
};

/* ---------- the tutorial ---------- */
const flown = new Set<SaveSlot>(); // for a browser that blocks storage
/** Whether the save has been through the lava tunnel, and so starts where it comes out. */
export const knowsTunnel = () => (canSave ? load(keyOf('tunnel'), 0) === 1 : flown.has(slot));
/** Remembers that, or with false forgets it, for a save that begins again. */
export const keepTunnel = (been = true, n = slot) => {
  if (been) flown.add(n);
  else flown.delete(n);
  save(keyOf('tunnel', n), been ? 1 : 0);
};

/* ---------- the story before it ---------- */
const told = new Set<SaveSlot>();
/** Whether the save has seen how it all began, or left it. */
export const knowsStory = () => (canSave ? load(keyOf('film'), 0) === 1 : told.has(slot));
export const keepStory = (been = true, n = slot) => {
  if (been) told.add(n);
  else told.delete(n);
  save(keyOf('film', n), been ? 1 : 0);
};

/* ---------- the run in progress ---------- */
const STAGES: readonly RunStage[] = ['canyon', 'keeper', 'islands', 'warden'],
  positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
/** Storage can hold anything, so look before trusting it. */
const isRun = (d: unknown): d is RunSave & { map: number } => {
  const r = d as (Partial<RunSave> & { map?: number }) | null;
  if (typeof r !== 'object' || r === null || r.map !== MAP) return false;
  if (!STAGES.some(s => s === r.at) || !isChassis(r.ship) || ![r.score, r.left, r.spent, r.flow].every(positive)) return false;
  const [from, to] = r.at === 'canyon' ? [0, CANYON] : [CANYON, CRYSTALS.length];
  // at least one crystal of that half has to be standing, or there would be nothing left to do there
  return (
    Array.isArray(r.broken) &&
    r.broken.every(i => Number.isInteger(i) && i >= from && i < to) &&
    new Set(r.broken).size === r.broken.length &&
    r.broken.length < to - from
  );
};
// a browser that blocks storage still gets saves that last until the page closes
const held = new Map<SaveSlot, RunSave | null>();
export const savedRun = (n = slot): RunSave | null => {
  if (!canSave) return held.get(n) ?? null;
  const d = load(keyOf('run', n), null);
  if (!isRun(d)) return null;
  const { ship, at, broken, score, left, spent, flow, canyon } = d;
  return { ship, at, broken, score, left, spent, flow, canyon: positive(canyon) && canyon > 0 ? canyon : null };
};
/** Keeps a run, or with null forgets the one there is. */
export const keepRun = (run: RunSave | null, n = slot) => {
  held.set(n, run && { ...run });
  try {
    if (run) localStorage.setItem(keyOf('run', n), JSON.stringify({ map: MAP, ...run }));
    else localStorage.removeItem(keyOf('run', n));
  } catch {
    /* storage blocked or full */
  }
};

/** What the Load game screen says about one. */
export const saveCard = (n: SaveSlot): SaveCard => {
  const run = savedRun(n),
    best = (load(keyOf('best', n), null) as { time?: unknown } | null)?.time;
  return { run, ship: run?.ship ?? savedShip(n), best: positive(best) && best > 0 ? best : null };
};
