/* SKYHENGE GUARDIANS / upgrades.ts
   Runes, and what they pay for: upgrades to each ship, all of them to what only that ship has.
   The Arrow and the Spark have two paths for each of their gun, bomb and boost, with three levels on each (`PATHS`): quills.ts, swoop.ts and stoop.ts
   for the Arrow, volts.ts, dynamo.ts and tracer.ts for the Spark.
   The Shadow's grow out of one idea that only it has (`CHOICES`), its shades. There are three tiers, each with two ways to go: shades.ts.
   Whatever is owned is swapped freely.
   The other ships still have the oldest kind (`UPGRADES`), whose numbers are here; what each one does with its number is in GameManager, beside
   the thing it changes. Every ship is meant to get paths in the end.
   Bosses that were freed lend a power (`POWERS`) with a button of its own, for any ship, one at a time. It costs nothing, and its button
   is there once it has been put on at the forge. */
import { CFG, CHASSIS_IDS } from './config';
import { keyOf, load, save } from './saves';
import type { ChassisId, SaveSlot, Target } from './types';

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
  orrery: {
    fork: { name: 'Leaping Sunbeam', line: 'A hot Sunbeam leaps on to enemies nearby', at: [0, 1, 2, 3], says: ['No leap', '1 more enemy', '2 more enemies', '3 more enemies'] },
    burn: { name: 'Lasting sun', line: 'The Little sun burns for longer', ...counted([CFG.sunTime, 5.1, 5.7, 6.4], n => `${n} seconds`) },
    slow: { name: 'Slower time', line: 'Enemies crawl even more while time is slowed', ...counted([CFG.slow, 0.36, 0.3, 0.24], n => `${Math.round(n * 100)}% speed`) },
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

/** Runes for each step of an upgrade. One world pays about 200, which is meant to buy one or two of anything here. */
export const PRICE = [80, 110, 150] as const;
/** What each step cost while the upgrades in `GONE` were sold. */
const PAID = [25, 60, 110] as const;

/** What of a ship can be upgraded by paths. How many of them are says how the hull looks; the level says how the attack does. */
export const KINDS = { gun: 'Gun', bomb: 'Bomb', boost: 'Boost' } as const;
export type Kind = keyof typeof KINDS;
export const KIND_IDS = Object.keys(KINDS) as Kind[];
export type Level = 1 | 2 | 3;
/** Runes for each level of a path. One world pays for the first two of one path, or for one third. */
export const LEVELS = [90, 130, 200] as const;
interface Path {
  readonly name: string;
  readonly levels: readonly [Way, Way, Way];
}
/** By ship. The levels of a path are bought in order, and each does what the one before it does and more. One path is in use for each kind. */
export const PATHS = {
  interceptor: {
    gun: {
      plume: {
        name: 'Feathers',
        levels: [
          { name: 'Side shots', line: 'Bolts swing out wide and hit from the side' },
          { name: 'Second pass', line: 'A bolt that misses turns round and comes back' },
          { name: 'Ring of feathers', line: 'Hold fire to ring your target with feathers. Let go to strike' },
        ],
      },
      claw: {
        name: 'Talons',
        levels: [
          { name: 'Headwind', line: 'The faster you fly, the harder your bolts hit' },
          { name: 'Punch through', line: 'At boost speed, bolts go through to the next enemy' },
          { name: 'Rake', line: 'Fire while you boost to slash all in front of you' },
        ],
      },
    },
    bomb: {
      flock: {
        name: 'Flock',
        levels: [
          { name: 'Pick your own', line: 'Every missile takes a different enemy, then the next' },
          { name: 'Stay up', line: 'Spare missiles circle you and dive at what comes close' },
          { name: 'Hawks', line: 'They dive at whatever you shoot, three times each' },
        ],
      },
      strike: {
        name: 'Strike',
        levels: [
          { name: 'One spot', line: 'All hit the same place, each harder than the last' },
          { name: 'Tied down', line: 'Two ropes hold the target still and drag others in' },
          { name: 'Sunhawk', line: 'A hawk of fire lands on it and throws the rest back' },
        ],
      },
    },
    boost: {
      ram: {
        name: 'Attack',
        levels: [
          { name: 'Break through', line: 'Dive through enemies to hit them and refill your boost' },
          { name: 'Thunder ring', line: 'The boom goes off again and again, far wider' },
          { name: 'Wings of fire', line: 'After the boom, burning wings cut what you fly past' },
        ],
      },
      slip: {
        name: 'Speed',
        levels: [
          { name: 'Mach 1', line: 'The boom comes at once: shots break, enemies are thrown back' },
          { name: 'Mach 3', line: 'Hold on for a second, wider boom, and a third more speed' },
          { name: 'Mach 5', line: 'A third boom, faster still. Nothing can hit you while it lasts' },
        ],
      },
    },
  },
  dragonfly: {
    gun: {
      tree: {
        name: 'Fork',
        levels: [
          { name: 'Jump', line: 'Every hit jumps on to another enemy nearby' },
          { name: 'Fork', line: 'It jumps to two' },
          { name: 'Branches', line: 'And forks again from each, until everyone close is lit up' },
        ],
      },
      blitz: {
        name: 'Blitz',
        levels: [
          { name: 'Zap through', line: 'Every fifth hit sends a bolt through armor and shields' },
          { name: 'There and back', line: 'The bolt turns round and goes through again' },
          { name: 'Five times', line: 'A lightning dragonfly goes through five times' },
        ],
      },
    },
    bomb: {
      zip: {
        name: 'Zip',
        levels: [
          { name: 'Back again', line: 'The lightning runs back and hits everyone once more' },
          { name: 'Faster and faster', line: 'There and back again, quicker every time' },
          { name: 'Little dragonfly', line: 'Then a lightning dragonfly hunts whoever is left' },
        ],
      },
      charge: {
        name: 'Charged up',
        levels: [
          { name: 'Charged Dart', line: 'Your bomb charges you up, and your Darts hit harder' },
          { name: 'Lightning rod', line: 'Swallow shots that come close to charge up more' },
          { name: 'Buzzing wings', line: 'Four lightning wings zap whatever you fly past' },
        ],
      },
    },
    boost: {
      zigzag: {
        name: 'Zigzag',
        levels: [
          { name: 'Sharp corners', line: 'Sharp turns in a boost burst into lightning' },
          { name: 'Straight on', line: 'A bolt also shoots on the way you were going' },
          { name: 'Bolt turns', line: 'And you flash ahead as lightning, right through enemies' },
        ],
      },
      fuse: {
        name: 'Fuse',
        levels: [
          { name: 'Light the trail', line: 'Let go of boost and lightning races up your trail' },
          { name: 'Out the front', line: 'It shoots on out of your nose. A longer trail hits harder' },
          { name: 'Full blast', line: 'And forks into everyone ahead of you' },
        ],
      },
    },
  },
} as const satisfies Partial<Record<ChassisId, Record<Kind, Record<string, Path>>>>;
/** The ships that have paths. */
export type Laid = keyof typeof PATHS;
/** A path's name in the code, of one kind and one ship, or of any. */
export type PathId<K extends Kind = Kind, S extends Laid = Laid> = { [Z in S]: { [Q in K]: keyof (typeof PATHS)[Z][Q] & string }[K] }[S];
const LAID: Partial<Record<ChassisId, Record<Kind, Record<string, Path>>>> = PATHS;
/** The paths of one kind on a ship, or none if it has no such upgrades yet. */
export const pathsOf = <K extends Kind>(k: ChassisId, kind: K) => Object.entries(LAID[k]?.[kind] ?? {}) as [PathId<K>, Path][];
/** What a ship flies of one kind. */
export interface Armed<K extends Kind = Kind, S extends Laid = Laid> {
  readonly way: PathId<K, S>;
  readonly level: Level;
}
/** How far the hull has come: one for each kind in use. */
export type Stage = 'first' | 'second' | 'third';

/** One way to go in a tier, and one line on what it does. */
interface Way {
  readonly name: string;
  readonly line: string;
}
interface TierOf {
  readonly name: string;
  readonly ways: Readonly<Record<string, Way>>;
}
/** By ship. A ship's tiers follow from what is its own, so no two ships have the same ones, and no way may only raise a number: each
    has to be flown differently. */
export const CHOICES = {
  phantom: {
    hide: {
      name: 'Vanish',
      ways: {
        stalk: { name: 'Stalker', line: 'Stop shooting and you vanish, and your next Lance hits far harder' },
        double: { name: 'Double', line: 'Your decoy stays longer and fires whenever you do' },
      },
    },
    turn: {
      name: 'Turncoats',
      ways: {
        haunt: { name: 'Possession', line: 'Enemies that shoot your decoy fight for you' },
        feud: { name: 'Bad blood', line: 'Enemies caught in your Vortex fight each other' },
      },
    },
    rise: {
      name: 'Shades',
      ways: {
        guard: { name: 'Night guard', line: 'Enemies you beat rise, fly with you and fire when you do' },
        wraith: { name: 'Restless', line: 'Enemies you beat rise and throw themselves at the next one' },
      },
    },
  },
} as const satisfies Partial<Record<ChassisId, Record<string, TierOf>>>;
type All = typeof CHOICES;
/** The tiers of every ship, and the ways of all of them. No two ships may use the same name for either. */
export type Tier = { [K in keyof All]: keyof All[K] & string }[keyof All];
export type WayId = { [K in keyof All]: { [T in keyof All[K]]: All[K][T] extends { readonly ways: infer W } ? keyof W & string : never }[keyof All[K]] }[keyof All];
const NEW: Partial<Record<ChassisId, Record<string, TierOf>>> = CHOICES;
/** A ship's tiers in order, or none for a ship that still has the older upgrades. */
export const tiersOf = (k: ChassisId) => Object.entries(NEW[k] ?? {}) as [Tier, TierOf][];
const waysOf = (k: ChassisId, t: Tier) => Object.keys(NEW[k]?.[t]?.ways ?? {}) as WayId[];
/** Runes for the first way bought for a ship, the second and so on, whichever they are. Together what nine steps of the older kind cost. */
export const OPENS = [120, 140, 160, 180, 200, 220] as const;

/** What a freed boss lends. */
export const POWERS = {
  fire: { name: "Dragon's fire", line: 'Breathes fire wherever you aim', tap: 'Flame' },
  sting: { name: "Scorpion's sting", line: 'Your ship grows its tail, which stabs what you aim at and poisons it', tap: 'Sting' },
} as const satisfies Record<string, Way & { readonly tap: string }>;
export type PowerId = keyof typeof POWERS;
export const POWER_IDS = Object.keys(POWERS) as PowerId[];
/** Upgrades there used to be. What a save spent on them comes back as runes. */
const GONE = ['twin', 'flock', 'boom', 'burst', 'leaps', 'trail', 'quick', 'pull', 'decoy'];
/** Ways a ship had before it had paths. They were paid for by `OPENS`, and come back as runes too. */
const LEFT: Partial<Record<ChassisId, readonly string[]>> = { interceptor: ['through', 'shave', 'ring', 'wake', 'loaded', 'great'], dragonfly: ['fork', 'static', 'rider', 'rebound', 'toll', 'store'] };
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
  titan: 60,
  scorpion: 40,
  rose: 4, // a crystal in the desert
  shard: 2, // and one on the scorpion
  well: 15, // a well opened on the way to the den
  race: 20, // first through the gate
  fox: 40,
  secret: 15, // something hidden, the first time a save finds it
  vein: 8, // the same at a dead end under the lava, of which there are six
} as const satisfies Partial<Record<Target['kind'] | 'freed' | 'titan' | 'scorpion' | 'rose' | 'shard' | 'well' | 'race' | 'secret' | 'vein', number>>;

/** What a save has in runes, and what it has spent them on. */
export class Workshop {
  runes = 0;
  private readonly steps = new Map<UpgradeId, number>();
  /** The way in use in each tier that has one, by ship, and every way that was paid for. */
  private readonly ways = new Map<ChassisId, Partial<Record<Tier, WayId>>>();
  private readonly mine = new Map<ChassisId, Set<WayId>>();
  /** The path in use of each kind and its level, by ship, and how far each path is paid for. */
  private readonly arms = new Map<ChassisId, Partial<Record<Kind, Armed>>>();
  private readonly laid = new Map<ChassisId, Partial<Record<PathId, Level>>>();
  private readonly had = new Set<PowerId>();
  /** The power carried, whatever the ship. */
  power: PowerId | null = null;
  private readonly key: string;

  constructor(slot: SaveSlot) {
    this.key = keyOf('runes', slot);
    const d = load(this.key, null) as { runes?: unknown; steps?: unknown; ways?: unknown; mine?: unknown; arms?: unknown; laid?: unknown; powers?: unknown; carried?: unknown } | null;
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
      if (n === 1 || n === 2 || n === 3) for (let i = 0; i < n; i++) back += PAID[i];
    }
    const part = (q: unknown) => (typeof q === 'object' && q !== null ? q : {}) as Record<string, unknown>,
      w = part(d.ways),
      m = part(d.mine),
      flown = part(d.arms),
      laid = part(d.laid);
    for (const k of CHASSIS_IDS) {
      const { [k]: used } = w as Record<string, Record<string, unknown> | null | undefined>,
        { [k]: paid } = m,
        mine = new Set<WayId>(),
        on: Partial<Record<Tier, WayId>> = {},
        old = (LEFT[k] ?? []).filter(id => (Array.isArray(paid) && paid.includes(id)) || Object.values(used ?? {}).includes(id));
      old.forEach((_, i) => (back += OPENS[i]));
      this.lay(k, part(laid[k]), part(flown[k]));
      for (const [t] of tiersOf(k))
        for (const id of waysOf(k, t)) {
          if (used?.[t] === id) on[t] = id;
          if (on[t] === id || (Array.isArray(paid) && paid.includes(id))) mine.add(id);
        }
      if (!mine.size) continue;
      this.ways.set(k, on);
      this.mine.set(k, mine);
    }
    if (Array.isArray(d.powers)) for (const id of POWER_IDS) if (d.powers.includes(id)) this.had.add(id);
    this.power = POWER_IDS.find(id => id === d.carried && this.had.has(id)) ?? null;
    if (back) this.gain(back); // and they are gone from what is kept, so it comes back once
  }
  /** Takes over what a save has of a ship's paths, and leaves out what makes no sense. */
  private lay(k: ChassisId, laid: Record<string, unknown>, flown: Record<string, unknown>) {
    const done: Partial<Record<PathId, Level>> = {},
      arms: Partial<Record<Kind, Armed>> = {};
    for (const kind of KIND_IDS)
      for (const [way] of pathsOf(k, kind)) {
        const n = laid[way],
          a = flown[kind] as Partial<Armed> | null | undefined;
        if (n !== 1 && n !== 2 && n !== 3) continue;
        done[way] = n;
        if (a?.way === way && (a.level === 1 || a.level === 2 || a.level === 3) && a.level <= n) arms[kind] = { way, level: a.level };
      }
    this.laid.set(k, done);
    this.arms.set(k, arms);
  }
  /** How far a path is paid for, 0 to 3. */
  level(k: ChassisId, way: PathId): number {
    return this.laid.get(k)?.[way] ?? 0;
  }
  /** What a ship flies of one kind, or null while that is plain. */
  arm<K extends Kind, S extends ChassisId>(k: S, kind: K): Armed<K, S extends Laid ? S : Laid> | null {
    return (this.arms.get(k)?.[kind] as Armed<K, S extends Laid ? S : Laid> | undefined) ?? null;
  }
  /** The next level of a path can be paid for now. */
  near(k: ChassisId, way: PathId) {
    return (LEVELS[this.level(k, way)] ?? Infinity) <= this.runes;
  }
  /** Changes one kind over to a level of a path. The one after those that are owned has to be paid for, and any further one has to wait. */
  take(k: ChassisId, kind: Kind, way: PathId, level: Level) {
    if (!pathsOf(k, kind).some(([id]) => id === way)) return false;
    const done = this.level(k, way);
    if (level > done) {
      if (level > done + 1 || !this.near(k, way)) return false;
      this.runes -= LEVELS[done];
      this.laid.set(k, { ...this.laid.get(k), [way]: level });
    }
    this.arms.set(k, { ...this.arms.get(k), [kind]: { way, level } });
    this.keep();
    return true;
  }
  /** What the hull wears: a tier with its way, or a stage for each kind that is not plain any more, whichever they are. */
  worn(k: ChassisId): Readonly<Record<string, WayId | Stage | null>> {
    if (!LAID[k]) return Object.fromEntries(tiersOf(k).map(([t]) => [t, this.way(k, t)]));
    const n = KIND_IDS.filter(kind => this.arm(k, kind)).length;
    return { first: n > 0 ? 'first' : null, second: n > 1 ? 'second' : null, third: n > 2 ? 'third' : null };
  }
  /** How far each of a ship's three upgrades has got, 0 to 3. */
  far(k: ChassisId): number[] {
    if (LAID[k]) return KIND_IDS.map(kind => Math.max(...pathsOf(k, kind).map(([way]) => this.level(k, way))));
    if (NEW[k]) return tiersOf(k).map(([t]) => this.share(k, t));
    return upgradesOf(k).map(([id]) => this.step(id));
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
  /** The way in use in a tier, or null while there is none. */
  way(k: ChassisId, t: Tier): WayId | null {
    return this.ways.get(k)?.[t] ?? null;
  }
  owns(k: ChassisId, id: WayId) {
    return !!this.mine.get(k)?.has(id);
  }
  /** How much of a tier is paid for, 0 to 3: nothing, one of its two ways, or both. */
  private share(k: ChassisId, t: Tier) {
    return [0, 2, 3][waysOf(k, t).filter(id => this.owns(k, id)).length];
  }
  /** What one more way costs for a ship, or null when it has them all. */
  opens(k: ChassisId): number | null {
    return NEW[k] ? (OPENS[this.mine.get(k)?.size ?? 0] ?? null) : null;
  }
  /** Changes a tier over to one of its ways, which has to be paid for the first time. */
  choose(k: ChassisId, t: Tier, id: WayId) {
    if (!waysOf(k, t).includes(id)) return false;
    if (!this.owns(k, id)) {
      const cost = this.opens(k);
      if (cost === null || cost > this.runes) return false;
      this.runes -= cost;
      this.mine.set(k, (this.mine.get(k) ?? new Set()).add(id));
    }
    this.ways.set(k, { ...this.ways.get(k), [t]: id });
    this.keep();
    return true;
  }
  /** The powers this save has been lent. */
  get powers(): readonly PowerId[] {
    return POWER_IDS.filter(id => this.had.has(id));
  }
  /** A power won. Nothing is carried until one is put on at the forge. */
  lend(id: PowerId) {
    if (this.had.has(id)) return;
    this.had.add(id);
    this.keep();
  }
  /** Carries another of them. */
  carry(id: PowerId) {
    if (!this.had.has(id)) return false;
    this.power = id;
    this.keep();
    return true;
  }
  /** Something for this ship can be paid for now. */
  can(k: ChassisId) {
    if (LAID[k]) return KIND_IDS.some(kind => pathsOf(k, kind).some(([way]) => this.near(k, way)));
    if (NEW[k]) return (this.opens(k) ?? Infinity) <= this.runes;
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
    save(this.key, { runes: this.runes, steps: Object.fromEntries(this.steps), ways: Object.fromEntries(this.ways), mine: Object.fromEntries([...this.mine].map(([k, s]) => [k, [...s]])), arms: Object.fromEntries(this.arms), laid: Object.fromEntries(this.laid), powers: [...this.had], carried: this.power });
  }
}
