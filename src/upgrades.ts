/* SKYHENGE GUARDIANS / upgrades.ts
   Runes, and what they pay for: three upgrades to each ship, all of them to what only that ship has. The numbers are here;
   what each one does with its number is in GameManager, beside the thing it changes. */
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
  interceptor: {
    twin: { name: 'Twin bolts', line: 'The pulse cannon fires a second bolt every few shots', at: [0, 6, 4, 3], says: ['No second bolt', 'Every 6th shot', 'Every 4th shot', 'Every 3rd shot'] },
    flock: { name: 'Bigger Swarm', line: 'The Swarm bomb opens into more missiles', ...counted([CFG.missiles, 10, 12, 14], n => `${n} missiles`) },
    boom: { name: 'Sonic boom', line: 'Starting a Dive bursts the shots around you', at: [0, 13, 17, 22], says: ['No boom', 'Small boom', 'Wide boom', 'Huge boom'] },
  },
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
} as const satisfies Record<ChassisId, Record<string, Upgrade>>;
export type UpgradeId = { [K in ChassisId]: keyof (typeof UPGRADES)[K] & string }[ChassisId];
/** Every upgrade by name, whichever ship it belongs to. */
const ALL = new Map<UpgradeId, Upgrade>(CHASSIS_IDS.flatMap(k => Object.entries(UPGRADES[k]) as [UpgradeId, Upgrade][]));
/** A ship's three. */
export const upgradesOf = (k: ChassisId) => Object.entries(UPGRADES[k]) as [UpgradeId, Upgrade][];
/** An upgrade's number before any step, and after all of them. */
export const plain = (id: UpgradeId) => ALL.get(id)!.at[0];
export const most = (id: UpgradeId) => ALL.get(id)!.at[3];

/** Runes for each step of an upgrade. A clear pays about 200, so a ship takes three or so to finish. */
export const PRICE = [25, 60, 110] as const;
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
} as const satisfies Partial<Record<Target['kind'] | 'freed' | 'titan' | 'scorpion' | 'rose' | 'shard' | 'well' | 'wells', number>>;
/** For coming in first, second or third in the desert race. */
export const RACE_PAY = [20, 12, 6] as const;
export const MEDAL_PAY: Readonly<Record<RankMedal, number>> = { BRONZE: 10, SILVER: 15, GOLD: 25, S_RANK: 40 };

/** What a save has in runes, and what it has spent them on. */
export class Workshop {
  runes = 0;
  private readonly steps = new Map<UpgradeId, number>();
  private readonly key: string;

  constructor(slot: SaveSlot) {
    this.key = keyOf('runes', slot);
    const d = load(this.key, null) as { runes?: unknown; steps?: unknown } | null;
    if (typeof d !== 'object' || d === null) return;
    if (typeof d.runes === 'number' && d.runes > 0 && Number.isFinite(d.runes)) this.runes = Math.floor(d.runes);
    const s = (typeof d.steps === 'object' && d.steps !== null ? d.steps : {}) as Record<string, unknown>;
    for (const id of ALL.keys()) {
      const n = s[id];
      if (n === 1 || n === 2 || n === 3) this.steps.set(id, n);
    }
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
  /** Something for this ship can be paid for now. */
  can(k: ChassisId) {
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
    save(this.key, { runes: this.runes, steps: Object.fromEntries(this.steps) });
  }
}
