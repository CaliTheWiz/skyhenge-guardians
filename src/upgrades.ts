/* SKYHENGE GUARDIANS / upgrades.ts
   Runes, and what they pay for: three upgrades to each ship, all of them to what only that ship has.
   The Arrow's are choices (`CHOICES`): opening one gives two ways for that part of the ship to work, to be swapped freely. What
   each way does is in ways.ts. The other ships still have the older kind (`UPGRADES`), whose numbers are here; what each one
   does with its number is in GameManager, beside the thing it changes.
   Bosses that were freed lend a power (`POWERS`) that any ship can carry in place of its bomb, one at a time. */
import { CFG, CHASSIS_IDS } from './config';
import { keyOf, load, save } from './saves';
import type { ChassisId, RankMedal, SaveSlot, Target } from './types';

/** An upgrade's name, one line on what it does, its number plain and after each step, and how that number is said. */
interface Upgrade {
  readonly name: string;
  readonly line: string;
  readonly at: Steps;
  readonly says: readonly [plain: string, one: string, two: string, three: string];
}
type Steps = readonly [plain: number, one: number, two: number, three: number];
const counted = (at: Steps, say: (n: number) => string): Pick<Upgrade, 'at' | 'says'> => ({ at, says: [say(at[0]), say(at[1]), say(at[2]), say(at[3])] });

export const UPGRADES = {
  vanguard: {
    pellets: { name: 'Packed shells', line: 'The scatter cannon throws more pellets', ...counted([7, 8, 9, 10], n => `${n} pellets`) },
    shock: { name: 'Aftershock', line: 'The Siege bomb goes off a second time', at: [0, 0.5, 0.65, 0.8], says: ['One blast', 'Half the size', 'Two thirds the size', 'Nearly the same size'] },
    ram: { name: 'Bigger Ram', line: 'A wider plate hits more and guards your sides', at: [1, 1.3, 1.6, 2], says: ['Plain plate', '30% wider', '60% wider', 'Twice as wide'] },
  },
  phantom: {
    quick: { name: 'Quick Lance', line: 'The Lance charges faster', ...counted([CFG.lance, 0.64, 0.57, 0.5], n => `${n} seconds`) },
    pull: { name: 'Deep Vortex', line: 'The Vortex drags enemies in from further away', ...counted([34, 41, 48, 56], n => `${n} meters`) },
    decoy: { name: 'Bursting decoy', line: 'The decoy a Blink leaves blows up when it fades', at: [0, 12, 15, 19], says: ['No burst', 'Small burst', 'Wide burst', 'Huge burst'] },
  },
  orrery: {
    fork: { name: 'Leaping Sunbeam', line: 'A hot Sunbeam leaps on to enemies nearby', at: [0, 1, 2, 3], says: ['No leap', '1 more enemy', '2 more enemies', '3 more enemies'] },
    burn: { name: 'Lasting sun', line: 'The Little sun burns for longer', ...counted([CFG.sunTime, 5.1, 5.7, 6.4], n => `${n} seconds`) },
    slow: { name: 'Slower time', line: 'Enemies crawl even more while time is slowed', ...counted([CFG.slow, 0.36, 0.3, 0.24], n => `${Math.round(n * 100)}% speed`) },
  },
  dragonfly: {
    burst: { name: 'Wider Sting', line: 'Stingers burst harder and reach further', ...counted([8, 10, 12, 14], n => `${n} meters`) },
    leaps: { name: 'Longer Storm', line: 'The Storm leaps to more enemies', ...counted([7, 9, 11, 13], n => `${n} leaps`) },
    trail: { name: 'Lasting wake', line: 'The Live wake crackles for longer', ...counted([2.6, 3.3, 4, 4.8], n => `${n} seconds`) },
  },
  needle: {
    run: { name: 'Longer runs', line: 'More needles in every run', ...counted([CFG.stitchRun, 6, 7, 8], n => `${n} needles`) },
    seam: { name: 'Longer Seam', line: 'The Seam bomb lays more stitches', ...counted([CFG.seamMost, 12, 14, 16], n => `${n} stitches`) },
    line: { name: 'Long lines', line: 'The Sling catches shots further out', ...counted([CFG.slingLine, 7.8, 9.2, 10.8], n => `${n} meters`) },
  },
  shard: {
    cuts: { name: 'Wider cuts', line: 'Each shot also cuts what stands close to its target', ...counted([CFG.cutWide, 7, 9, 12], n => `within ${n} meters`) },
    gap: { name: 'Taller split', line: 'The Split bomb reaches further above and below its line', ...counted([CFG.splitTall, 12, 15, 19], n => `${n} meters`) },
    slam: { name: 'Harder snap', line: 'Snapping shut hits enemies further away', at: [1, 1.2, 1.4, 1.7], says: ['Plain snap', '20% further', '40% further', '70% further'] },
  },
} as const satisfies Partial<Record<ChassisId, Record<string, Upgrade>>>;
export type UpgradeId = { [K in keyof typeof UPGRADES]: keyof (typeof UPGRADES)[K] & string }[keyof typeof UPGRADES];
const OLD: Partial<Record<ChassisId, Record<string, Upgrade>>> = UPGRADES;
/** A ship's three, or none if its upgrades are choices. */
export const upgradesOf = (k: ChassisId) => Object.entries(OLD[k] ?? {}) as [UpgradeId, Upgrade][];
/** Every upgrade by name, whichever ship it belongs to. */
const ALL = new Map<UpgradeId, Upgrade>(CHASSIS_IDS.flatMap(k => upgradesOf(k)));
/** An upgrade's number before any step, and after all of them. */
export const plain = (id: UpgradeId) => ALL.get(id)!.at[0];
export const most = (id: UpgradeId) => ALL.get(id)!.at[3];

/** Runes for each step of an upgrade. A clear pays about 200, so a ship takes three or so to finish. */
export const PRICE = [25, 60, 110] as const;

/** One way for a part of a ship to work, and one line on what it does. */
interface Way {
  readonly name: string;
  readonly line: string;
  /** What the bomb button says while it is in use. */
  readonly tap?: string;
}
export type Part = 'gun' | 'bomb' | 'move';
export const PARTS: readonly Part[] = ['gun', 'bomb', 'move'];
/** Two ways for each of a ship's three parts. No way may only raise a number: each has to be flown or aimed differently. */
export const CHOICES = {
  interceptor: {
    gun: {
      skip: { name: 'Skipping bolts', line: 'Bolts bounce on to the next enemy' },
      race: { name: 'Racing bolts', line: 'The faster you fly, the harder they hit' },
    },
    bomb: {
      wing: { name: 'Wingmen', line: 'Darts fly with you, stop shots and strike', tap: 'Wings' },
      great: { name: 'Great arrow', line: 'One big dart that turns and comes back', tap: 'Arrow' },
    },
    move: {
      through: { name: 'Break through', line: 'Dive through enemies to refill your boost' },
      shave: { name: 'Close shave', line: 'Time slows when a shot just misses' },
    },
  },
} as const satisfies Partial<Record<ChassisId, Record<Part, Record<string, Way>>>>;
type Chosen = (typeof CHOICES)['interceptor'];
export type WayId = { [P in Part]: keyof Chosen[P] & string }[Part];
const NEW: Partial<Record<ChassisId, Record<Part, Record<string, Way>>>> = CHOICES;
/** The two ways of one part of a ship, or null for a ship that still has the older upgrades. */
export const waysOf = (k: ChassisId, p: Part) => (NEW[k] ? (Object.entries(NEW[k][p]) as [WayId, Way][]) : null);
/** Runes for the first part opened on a ship, the second and the third, whichever they are. Together about what the older three cost. */
export const OPENS = [100, 185, 300] as const;

/** What a freed boss lends. */
export const POWERS = {
  fire: { name: "Dragon's fire", line: 'Hold the bomb button to breathe fire', tap: 'Flame' },
} as const satisfies Record<string, Way & { tap: string }>;
export type PowerId = keyof typeof POWERS;
export const POWER_IDS = Object.keys(POWERS) as PowerId[];
/** Upgrades there used to be. What a save spent on them comes back as runes. */
const GONE = ['twin', 'flock', 'boom'];
/** What beating things pays. */
export const PAY = {
  drone: 2,
  flanker: 2,
  turret: 3,
  brute: 6,
  crystal: 4,
  node: 5,
  part: 4, // one of the Dragon's shackles
  freed: 20,
  titan: 40,
  scorpion: 40,
  rose: 4, // a crystal in the desert
  shard: 2, // and one on the scorpion
  well: 10, // an old well in the free desert
  wells: 40, // and the last of them
  race: 20, // first through the gate
} as const satisfies Partial<Record<Target['kind'] | 'freed' | 'titan' | 'scorpion' | 'rose' | 'shard' | 'well' | 'wells' | 'race', number>>;
export const MEDAL_PAY: Readonly<Record<RankMedal, number>> = { BRONZE: 10, SILVER: 15, GOLD: 25, S_RANK: 40 };

/** What a save has in runes, and what it has spent them on. */
export class Workshop {
  runes = 0;
  private readonly steps = new Map<UpgradeId, number>();
  /** The way in use for each part that has been opened, by ship. */
  private readonly ways = new Map<ChassisId, Partial<Record<Part, WayId>>>();
  private readonly had = new Set<PowerId>();
  /** The power carried in place of the bomb, whatever the ship. */
  power: PowerId | null = null;
  private readonly key: string;

  constructor(slot: SaveSlot) {
    this.key = keyOf('runes', slot);
    const d = load(this.key, null) as { runes?: unknown; steps?: unknown; ways?: unknown; powers?: unknown; power?: unknown } | null;
    if (typeof d !== 'object' || d === null) return;
    if (typeof d.runes === 'number' && d.runes > 0 && Number.isFinite(d.runes)) this.runes = Math.floor(d.runes);
    const s = (typeof d.steps === 'object' && d.steps !== null ? d.steps : {}) as Record<string, unknown>;
    for (const id of ALL.keys()) {
      const n = s[id];
      if (n === 1 || n === 2 || n === 3) this.steps.set(id, n);
    }
    let back = 0;
    for (const id of GONE) {
      const n = s[id];
      if (n === 1 || n === 2 || n === 3) for (let i = 0; i < n; i++) back += PRICE[i];
    }
    const w = (typeof d.ways === 'object' && d.ways !== null ? d.ways : {}) as Record<string, unknown>;
    for (const k of CHASSIS_IDS) {
      const kept = w[k] as Record<string, unknown> | null | undefined;
      if (typeof kept !== 'object' || kept === null) continue;
      const mine: Partial<Record<Part, WayId>> = {};
      for (const p of PARTS) {
        const way = waysOf(k, p)?.find(([id]) => id === kept[p]);
        if (way) mine[p] = way[0];
      }
      this.ways.set(k, mine);
    }
    if (Array.isArray(d.powers)) for (const id of POWER_IDS) if (d.powers.includes(id)) this.had.add(id);
    this.power = POWER_IDS.find(id => id === d.power && this.had.has(id)) ?? null;
    if (back) this.gain(back); // and they are gone from what is kept, so it comes back once
  }
  /** How many steps of an upgrade are done, 0 to 3. */
  step(id: UpgradeId) {
    return this.steps.get(id) ?? 0;
  }
  /** An upgrade's number as it stands. */
  of(id: UpgradeId) {
    return ALL.get(id)!.at[this.step(id)];
  }
  /** What the next step costs, or null when there is none. */
  price(id: UpgradeId): number | null {
    return PRICE[this.step(id)] ?? null;
  }
  /** The way a part of a ship works, or null while it has not been opened. */
  way(k: ChassisId, p: Part): WayId | null {
    return this.ways.get(k)?.[p] ?? null;
  }
  /** What opening one more part of a ship costs, or null when all three are open. */
  opens(k: ChassisId): number | null {
    return OPENS[PARTS.filter(p => this.way(k, p)).length] ?? null;
  }
  /** Changes a part over to one of its ways. The first time it has to be paid for, and after that it is free. */
  choose(k: ChassisId, p: Part, id: WayId) {
    if (!waysOf(k, p)?.some(([w]) => w === id)) return false;
    if (!this.way(k, p)) {
      const cost = this.opens(k);
      if (cost === null || cost > this.runes) return false;
      this.runes -= cost;
    }
    this.ways.set(k, { ...this.ways.get(k), [p]: id });
    if (p === 'bomb') this.power = null; // the bomb is what a power stands in for
    this.keep();
    return true;
  }
  /** What the bomb button throws, where it is not the ship's own bomb. */
  tap(k: ChassisId): string | null {
    if (this.power) return POWERS[this.power].tap;
    const way = this.way(k, 'bomb');
    return waysOf(k, 'bomb')?.find(([id]) => id === way)?.[1].tap ?? null;
  }
  /** The powers this save has been lent. */
  get powers(): readonly PowerId[] {
    return POWER_IDS.filter(id => this.had.has(id));
  }
  lend(id: PowerId) {
    if (this.had.has(id)) return;
    this.had.add(id);
    this.keep();
  }
  /** Carries a power, or with null the ship's own bomb again. */
  carry(id: PowerId | null) {
    this.power = id && this.had.has(id) ? id : null;
    this.keep();
  }
  /** Something for this ship can be paid for now. */
  can(k: ChassisId) {
    if (waysOf(k, 'gun')) return (this.opens(k) ?? Infinity) <= this.runes;
    return upgradesOf(k).some(([id]) => (this.price(id) ?? Infinity) <= this.runes);
  }
  buy(id: UpgradeId) {
    const cost = this.price(id);
    if (cost === null || cost > this.runes) return false;
    this.runes -= cost;
    this.steps.set(id, this.step(id) + 1);
    this.keep();
    return true;
  }
  gain(n: number) {
    this.runes += n;
    this.keep();
  }
  private keep() {
    save(this.key, { runes: this.runes, steps: Object.fromEntries(this.steps), ways: Object.fromEntries(this.ways), powers: [...this.had], power: this.power });
  }
}
