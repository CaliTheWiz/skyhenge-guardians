/* SKYHENGE GUARDIANS / leaderboard.ts
   The fastest pilots, kept in this device's own storage. Nothing is sent anywhere.
   LeaderboardService holds the times. BoardPanel draws them. BestRun holds a save's fastest full clear. */
import { BOARD, CHASSIS_CONFIGS, LEGS, TARGETS, fmtTime } from './config';
import { keyOf, load, save, saveSlot } from './saves';
import type { BestTimes, StoredRun, LeaderboardEntry, LegId, LegTimes, RunResult, SubmitResult } from './types';

const STORE = 'skyhenge-board',
  CALLSIGN = 'skyhenge-callsign';

/** Shown whenever a callsign doesn't fit. */
const CALLSIGN_RULE = 'Use 3 to 12 letters or numbers.';
const ARCADE = ['PILOT', 'DRIFTER', 'SKIFF', 'COMET', 'RAVEN', 'ZEPHYR', 'NOVA', 'EMBER'];
/** Callsigns are 3 to 12 characters, A-Z and 0-9 only. */
export const isCallsign = (text: string) => /^[A-Z0-9]{3,12}$/.test(text);
export const cleanName = (text: unknown) =>
  String(text ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, BOARD.nameMax);
/** A made-up arcade tag, so nobody feels asked for a real name. */
const arcadeTag = () => ARCADE[Math.floor(Math.random() * ARCADE.length)] + String(Math.floor(Math.random() * 900) + 100);
/** The callsign used last time, or a fresh arcade tag. */
export const suggestCallsign = () => {
  const last = cleanName(load(CALLSIGN, ''));
  return isCallsign(last) ? last : arcadeTag();
};

/** One id per run, so the same run can never be saved twice. */
export const runId = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);

const seconds = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
/** Turns a stored row into a safe one: saved data can be old, edited or damaged. */
const tidy = (row: Partial<StoredRun>): LeaderboardEntry => {
  const legs: LegTimes = {};
  for (const { id } of LEGS) {
    const t = seconds(row.legs?.[id]);
    if (t !== null) legs[id] = t;
  }
  return {
    id: String(row.id),
    name: cleanName(row.name) || 'PILOT',
    score: Math.max(0, Math.round(Number(row.score) || 0)),
    time: seconds(row.time_seconds),
    ship: row.chassis && Object.hasOwn(CHASSIS_CONFIGS, row.chassis) ? row.chassis : 'interceptor',
    at: Date.parse(row.created_at ?? '') || 0,
    legs,
  };
};

/** The parts of the leaderboard. */
export type BoardId = 'game' | LegId;
const PARTS: readonly { readonly id: BoardId; readonly name: string; readonly tab?: string }[] = [{ id: 'game', name: 'Skyhenge' }, ...LEGS];
export interface Ranked {
  readonly run: LeaderboardEntry;
  readonly time: number;
}

export class LeaderboardService {
  saved: StoredRun[];
  all!: LeaderboardEntry[];
  /** The run saved last, to show it among the others, and the part of the board it was for. */
  mine: string | null = null;
  part: BoardId = 'game';
  private readonly listeners: (() => void)[] = [];

  constructor() {
    const stored = load(STORE, []);
    this.saved = Array.isArray(stored) ? stored.filter((r): r is StoredRun => typeof r === 'object' && r !== null) : [];
    this.gather();
  }
  onChange(fn: () => void) {
    this.listeners.push(fn);
  }
  private gather() {
    this.all = this.saved.map(tidy);
  }
  /** One part of the board, fastest first, with only the best time of each pilot in each ship. */
  ranking(part: BoardId): Ranked[] {
    const seen = new Set<string>();
    return this.all
      .flatMap(run => {
        const time = part === 'game' ? run.time : run.legs[part];
        return time ? [{ run, time }] : [];
      })
      .sort((a, b) => a.time - b.time || a.run.at - b.run.at)
      .filter(({ run }) => {
        const who = `${run.name} ${run.ship}`;
        return !seen.has(who) && seen.add(who);
      });
  }
  /** The part of the board a run counts for first: all of Skyhenge if it was finished, or else the leg it got through. */
  partOf(run: RunResult): BoardId | null {
    return run.time !== null ? 'game' : (LEGS.find(l => run.legs[l.id])?.id ?? null);
  }
  /** Saves a run once. */
  submit(run: RunResult, name: string): SubmitResult {
    const callsign = cleanName(name),
      part = this.partOf(run);
    if (!isCallsign(callsign)) return { ok: false, message: CALLSIGN_RULE };
    if (!part) return { ok: false, message: 'Finish a level to set a time.' };
    if (this.saved.some(r => r.id === run.id)) return { ok: false, message: 'This run is already on the board.' };
    const row: StoredRun = {
      id: run.id,
      name: callsign,
      score: Math.round(run.score),
      time_seconds: run.time === null ? null : +run.time.toFixed(2),
      chassis: run.chassis,
      created_at: new Date().toISOString(),
      legs: Object.fromEntries(Object.entries(run.legs).map(([k, t]) => [k, +t.toFixed(2)])),
    };
    // when there are too many to keep, unfinished runs go first, then the slowest
    this.saved = [...this.saved, row].sort((a, b) => (a.time_seconds ?? 1e9) - (b.time_seconds ?? 1e9) || b.score - a.score);
    this.gather();
    const rank = this.ranking(part).findIndex(r => r.run.id === row.id) + 1 || null;
    this.saved = this.saved.slice(0, BOARD.keep);
    const kept = save(STORE, this.saved);
    save(CALLSIGN, callsign);
    this.mine = row.id;
    this.part = part;
    for (const fn of this.listeners) fn();
    return { ok: true, rank, board: PARTS.find(p => p.id === part)!.name, kept };
  }
}

/** Where the best time was kept while its flight was recorded with it, and the switch that went with that. */
export const OLD_BEST = 'skyhenge-ghost-4';
const OLD_SWITCH = 'skyhenge-ghost-on';
/** Storage can hold anything, so look before trusting it. */
const isBest = (d: unknown): d is BestTimes => {
  const b = d as Partial<BestTimes> | null;
  return (
    typeof b === 'object' &&
    b !== null &&
    Number.isFinite(b.time) &&
    b.time! > 0 &&
    Array.isArray(b.splits) &&
    b.splits.every(Number.isFinite)
  );
};
/** A save's fastest full clear, and how the run underway compares with it at each crystal. */
export class BestRun {
  private best: BestTimes | null = null;
  private splits: number[] = [];
  private readonly key = keyOf('best');

  constructor() {
    const [b] = [load(this.key, null), saveSlot() === 1 ? load(OLD_BEST, null) : null].filter(isBest).sort((x, y) => x.time - y.time);
    if (b) this.best = { time: b.time, splits: b.splits };
    if (saveSlot() !== 1) return; // an old record belongs to Save 1
    try {
      // the old record goes only once its time is safe in the new place
      if (localStorage.getItem(OLD_BEST) !== null && (!this.best || save(this.key, this.best))) localStorage.removeItem(OLD_BEST);
      localStorage.removeItem(OLD_SWITCH);
    } catch {
      /* storage blocked: there is nothing to move */
    }
  }
  /** Its time in seconds, or null before the first full clear. */
  get time() {
    return this.best?.time ?? null;
  }
  begin() {
    this.splits = [];
  }
  /** Notes the clock at a crystal. Returns how far behind the best run that is, or null with nothing to compare. */
  split(t: number) {
    this.splits.push(+t.toFixed(2));
    const was = this.best?.splits[this.splits.length - 1];
    return was === undefined ? null : t - was;
  }
  /** Keeps the run if it is the fastest. Returns the best time before it, or null. */
  finish(time: number) {
    const old = this.time;
    if (old !== null && time >= old) return old;
    this.best = { time: +time.toFixed(2), splits: this.splits };
    save(this.key, this.best);
    return old;
  }
}

const make = (tag: string, text = '', cls = '') => {
  const e = document.createElement(tag);
  e.textContent = text;
  e.className = cls;
  return e;
};
/** Draws the leaderboard into `box`: a list for all of Skyhenge, one for each half of it and one for every other world. Where there is room they stand one above
    the other; where there isn't, a row of tabs shows one at a time. style.css decides which. */
export class BoardPanel {
  private readonly tabs: readonly HTMLElement[];
  private readonly lists: readonly HTMLElement[];

  constructor(
    private readonly board: LeaderboardService,
    private readonly box: HTMLElement,
  ) {
    const row = make('div', '', 'tabs');
    row.setAttribute('role', 'tablist');
    row.setAttribute('aria-label', 'Leaderboard');
    this.tabs = PARTS.map(({ id, name, tab }) => {
      const t = make('button', tab ?? name);
      t.dataset.k = id;
      t.setAttribute('role', 'tab');
      t.onclick = () => this.show(id);
      return t;
    });
    row.append(...this.tabs);
    this.lists = PARTS.map(({ id, name }) => {
      const part = make('section'),
        list = make('ol');
      part.dataset.k = id;
      part.append(make('h3', name), list);
      return part;
    });
    box.append(make('h2', 'Leaderboard'), row, ...this.lists, make('p', 'Best times on this device, and the times to beat.', 'note'));
    board.onChange(() => {
      this.draw();
      this.show(board.part);
    });
    this.draw();
    this.show('game');
  }
  show(id: BoardId) {
    for (const t of this.tabs) t.setAttribute('aria-selected', String(t.dataset.k === id));
    for (const l of this.lists) l.classList.toggle('on', l.dataset.k === id);
    this.box.scrollTop = 0;
  }
  private draw() {
    PARTS.forEach(({ id }, i) => {
      const runs = this.board.ranking(id).slice(0, BOARD.size),
        rows = runs.map((r, n) => ({ time: r.time, li: this.row(r, n) })),
        // the main menu shows only the fastest of them, and the one just set
        mine = runs.findIndex(r => r.run.id === this.board.mine);
      rows.forEach(({ li }, n) => {
        if (n === 0) li.classList.add('best');
        if (n < 3) li.classList.add('top');
        if (n === mine) li.classList.add('mine');
      });
      for (const t of TARGETS) rows.push({ time: id === 'game' ? t.time : t.legs[id], li: this.target(t, id, runs[0]?.time) });
      // a run as fast as a target has beaten it, so it goes above: the sort leaves equal times in this order
      this.lists[i].querySelector('ol')!.replaceChildren(...rows.sort((a, b) => a.time - b.time).map(r => r.li));
    });
  }
  private row({ run, time }: Ranked, i: number) {
    const li = make('li');
    li.append(
      make('span', String(i + 1), 'rank'),
      make('span', run.name, 'name'),
      make('span', CHASSIS_CONFIGS[run.ship].name, 'badge'),
      make('b', fmtTime(time), 'time'),
    );
    return li;
  }
  /** A time to beat. It has a coin in place of a rank, because it is nobody's run. */
  private target(t: (typeof TARGETS)[number], id: BoardId, best = Infinity) {
    const li = make('li', '', `target ${t.id}`),
      time = id === 'game' ? t.time : t.legs[id],
      won = best <= time;
    li.append(make('i', '', 'coin'), make('span', t.name, 'name'), make('span', won ? 'Beaten' : 'Target', 'badge'), make('b', fmtTime(time), 'time'));
    return li;
  }
}
