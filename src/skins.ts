/* SKYHENGE GUARDIANS / skins.ts
   Which skins have been earned and which are worn, kept in the save in use. Every ship starts with its own craft; its relic
   comes with beating a level in it, or with picking it up out in a world (`skinFrom` in progress.ts). */
import { CHASSIS_IDS } from './config';
import { skinFrom } from './progress';
import { keyOf, load } from './saves';
import type { SkinFrom } from './progress';
import type { ChassisId, Skin } from './types';

const names = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/** The ships that finished a run while the game still kept a leaderboard. It is left where it was, and nothing else is read from it. */
export const oldWinners = (): readonly ChassisId[] => {
  const rows = load('skyhenge-board', []);
  return CHASSIS_IDS.filter(k => Array.isArray(rows) && rows.some(r => r?.chassis === k && r.time_seconds > 0));
};

export class SkinLocker {
  private readonly earned = new Set<string>();
  private readonly worn = new Set<string>();

  private readonly key = keyOf('skins');

  /** `open` is set for a save begun while every skin could be worn by everyone: there they all stay open, and what has really
      been earned is still recorded. `cleared` lists ships that won before skins had to be won (`oldWinners`). `blank`
      is the locker of a save that hasn't begun: empty, and nothing done to it is kept. */
  constructor(
    private readonly open: boolean,
    cleared: readonly ChassisId[] = [],
    private readonly blank = false,
  ) {
    if (blank) return;
    try {
      const d: unknown = JSON.parse(localStorage.getItem(this.key) ?? 'null');
      if (typeof d === 'object' && d !== null) {
        if ('earned' in d) for (const k of names(d.earned)) this.earned.add(k);
        if ('worn' in d) for (const k of names(d.worn)) this.worn.add(k);
      }
    } catch {
      /* storage blocked or damaged: start with none */
    }
    for (const k of cleared) this.earned.add(k);
    if (cleared.length) this.save(); // the list is shared by every save, so it is only asked once
  }
  /** Whether this ship's skin may be worn. */
  has(k: ChassisId) {
    return this.open || this.earned.has(k);
  }
  /** Whether it was really won in this save, open or not. */
  won(k: ChassisId) {
    return this.earned.has(k);
  }
  of(k: ChassisId): Skin {
    return this.worn.has(k) && this.has(k) ? 'relic' : 'craft';
  }
  /** Records a skin as really earned, whether or not they are all open, if this is what wins it. Returns true the first time. */
  earn(k: ChassisId, by: SkinFrom = 'level') {
    if (skinFrom(k) !== by || this.earned.has(k)) return false;
    this.earned.add(k);
    this.save();
    return true;
  }
  wear(k: ChassisId, skin: Skin) {
    if (skin === 'relic') this.worn.add(k);
    else this.worn.delete(k);
    this.save();
  }
  private save() {
    if (this.blank) return;
    try {
      localStorage.setItem(this.key, JSON.stringify({ earned: [...this.earned], worn: [...this.worn] }));
    } catch {
      /* storage blocked: lasts for this session */
    }
  }
}
