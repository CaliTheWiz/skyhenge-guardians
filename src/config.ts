/* SKYHENGE GUARDIANS / config.ts
   Every tuning constant in one place, plus the dependency-free math the other modules share. */
import type { ChassisConfig, ChassisId, InputBufferAction, LegId, MedalRule, Mood, Random, SpringState } from './types';

/* ---------- leaderboard, stored on the player's own device ---------- */
export const BOARD = {
  size: 15, // rows in each part
  keep: 50, // runs remembered
  nameMax: 12,
};
/** Times to beat, on every list of the leaderboard. Gold and Silver are the ones their medals ask for (`MEDALS`), so the board
    and the end screen agree. */
export const TARGETS: readonly { readonly id: 'gold' | 'silver' | 'bronze'; readonly name: string; readonly time: number; readonly legs: Readonly<Record<LegId, number>> }[] = [
  { id: 'gold', name: 'Gold', time: 260, legs: { canyon: 120, islands: 140, sandhenge: 270 } },
  { id: 'silver', name: 'Silver', time: 380, legs: { canyon: 175, islands: 205, sandhenge: 360 } },
  { id: 'bronze', name: 'Bronze', time: 480, legs: { canyon: 220, islands: 260, sandhenge: 480 } },
];
/** The parts of the game that have a leaderboard of their own, after the one for all of Skyhenge. `tab` is a shorter name for where they stand side by side. */
export const LEGS: readonly { readonly id: LegId; readonly name: string; readonly tab?: string }[] = [
  { id: 'canyon', name: 'Lava canyon', tab: 'Canyon' },
  { id: 'islands', name: 'Sky islands', tab: 'Islands' },
  { id: 'sandhenge', name: 'Sandhenge' },
];

/** Phone and tablet controls. */
export const TOUCH = {
  radius: 58, // px the stick travels before the ring starts to follow your thumb
  dead: 0.1, // share of the travel that does nothing
  curve: 1.35, // above 1 softens small movements
  drift: 0.5, // how hard you must strafe while boosting before it becomes a drift
  turn: 2.7, // radians a second the view swings sideways with the aiming stick right over
  rise: 1.7, // the same up and down
  aimCurve: 1.6, // softer in the middle than the movement stick, for lining up shots
  hold: 0.6, // turning softens to this share while something is in your sights
  cone: 0.16, // how far off the crosshair a target can be and still be picked up, in radians
  assist: 1.1, // radians a second the view drifts onto a target while firing, fading out as the stick is pushed
  tap: 0.2, // seconds: a shorter press on BOOST is a roll
  // two quick taps on the empty space to the right turn you to the next target
  pat: 0.24, // longest a touch may last and still be a tap, in seconds
  patMove: 16, // furthest it may slide, in px: any more and it is aiming
  patGap: 0.34, // longest wait for the second tap
  patNear: 70, // and how far from the first it may land, in px
};
/** Game controllers. How far the sticks turn and how gently is shared with the thumb controls, in TOUCH. */
export const PAD = {
  dead: 0.16, // a stick at rest is never quite in the middle: this much of its travel does nothing
  full: 0.94, // nor does every stick reach the edge, so this counts as all the way
  trigger: 0.3, // how far a trigger has to be pulled
  wake: 0.5, // a stick pushed this far means the player has picked the controller up
  nudge: 12, // a mouse that moves this far in one go, in px, has been picked up in flight
  settle: 0.8, // seconds the end screen ignores presses that were meant for the fight
  repeat: [0.38, 0.13], // seconds before a direction held down in a menu moves on, and between steps after that
  scroll: 900, // px a second
  hush: 9, // seconds a silent run says how to get sound
};
/** How each ship answers the left stick. The thumbs never move; only the answer changes. Top speeds and how quickly each
    gets there are in CHASSIS_CONFIGS. */
export const FLIGHT = {
  // every ship: how far its nose goes past the view while that tips up or down, in radians, how soon it gets there, and how
  // much of that stays through a steady climb or dive
  lead: 0.3,
  leadBy: 0.75,
  poise: 0.22,
  // Kestrel, a jet: sideways banks into a turn, back brakes, and it never slides sideways or backs up
  bank: 1.9, // radians a second the view turns with the stick right over
  bankBoost: 0.8, // share of that while boosting: wider turns at speed
  bankDead: 0.14, // sideways travel that does nothing, so a push straight ahead stays straight
  brake: 4.2, // how fast pulling back stops it
  roll: 0.56, // how far the hull tips into a turn, in radians
  // Scarab, a heavy hovercraft: its engine has to wind up, so it creeps at first and then charges, in any direction, and it
  // skids for about a second when you let go. Timing alone was too faint to feel on a phone; the creep is what makes it
  // heavy. It used to stop dead, but so does the Dragonfly, and the heaviest ship should not stop like the lightest
  heave: 1.5, // how fast a sideways push builds, once wound up
  halt: 2.6, // how fast a sideways slide stops: a skid of about a second, the same as forwards
  ease: 2.4, // how fast it settles to a lower speed when the stick is only eased back
  windUp: 1.5, // seconds of pushing before the engine is at full pull
  windDown: 0.35, // seconds of letting go before it has to wind up from nothing again
  lug: [0.1, 1.9], // share of its thrust it has with the engine cold and with it wound up
  // Manta, a glider: it slides wide through turns, keeps going the way it was flying whatever you look at, and only
  // fades out slowly when you let go. The stick bends its course round and never costs it speed, unless it is pulled back
  airbrake: 3.2, // pulling back
  carve: 1.7, // radians a second the way it is going swings toward the stick, with the stick right over
  slip: 1.7, // how much further than other ships it slides off the middle of the screen, so the glide can be seen
  // Orrery, a weight on a long thread: a sideways push swings it across while the view stays where it is aimed. Every change
  // of speed eases in and eases out, it sinks into the fast middle of a swing and rises at the ends, and swinging from side
  // to side winds it up. It never turns the view
  swing: 7, // how eagerly it answers the stick, per second. Pushes build up and die away; nothing starts or stops at once
  settle: 4.2, // the same once the stick is let go: it eases to a stop in about a second
  dip: 1.7, // metres it hangs lower at full speed sideways than at the end of a swing
  dipSeen: 0.1, // share of that the camera leaves showing: any more and the hull sinks behind the gauges
  sweep: 1.1, // how much further than other ships it moves off the middle of the screen
  wind: 0.1, // how much of its spin one ship's-speed of sideways change is worth: a full swing across is two
  spin: [0.24, -0.12, -0.6], // spin gained or lost a second: flying straight, swinging, and otherwise
  heel: 0.2, // how far its bow swings toward the way it is sliding, in radians
  // Needle: the stick places it. It keeps a station and sits as far from it as the stick is held, so a flick is a dart
  // out and letting go is a dart home. A push that is held moves the station too, and that is how it travels
  arm: 7.5, // metres from its station at a full push...
  armBoost: 1.8, // ...and this many times further while it boosts
  armRoam: 0.5, // share of that reach it gives up while the station is moving, so stopping is not a long hop back
  snap: 12, // how eagerly it closes on where the stick puts it, per second
  dart: 95, // and no faster than this, in metres a second
  bite: 28, // how hard its drive grips: nothing slides
  roam: [0.5, 0.92], // how far the stick must be pushed before the station starts to move, and to move at full speed
  roamHold: [0.03, 0.2], // and for how many seconds it must be held, so a quick flick is only ever a dodge
  seen: 0.5, // share of its reach the camera does not follow, which is what shows the ship moving like the thumb
  // Shard: it falls whichever way the stick is pushed, and the longer it falls the faster it goes and the further apart its
  // pieces drift. Let go and it stops dead and snaps shut, which is a blow in itself
  fall: [0.62, 1.24], // share of its cruise speed as it starts to fall, and after `gather` seconds
  gather: 1.7,
  swerve: 0.2, // a push this far round from the last one (as a cosine) is a new fall...
  kept: 0.45, // ...which keeps this much of the last, so a thumb going side to side never loses it
  halted: 15, // how hard it stops, per second
  slack: 0.07, // seconds with the stick let go before it snaps, so crossing the middle is not letting go
  plunge: 0.9, // seconds for its boost to reach full speed
  bend: 0.4, // how much the stick still counts while it plunges at the crosshair
};
/** The Plane controls: the left stick turns the ship, a lever sets its speed. What each ship makes of a turn is its own. */
export const PLANE = {
  catch: 0.07, // share of the lever at either end that counts as that end
  lever: 1.1, // share of the lever a second that a key or a button moves it
  glance: 0.42, // how far the right thumb can turn the view off the way the ship flies before the ship comes round too, in radians
  rest: 0.3, // seconds after aiming before the view starts to come back
  back: 3.6, // and how quickly it does, per second
  still: 9, // slower than this with the lever down is a hover, in metres a second
  hold: 0.72, // turning softens to this share with something in your sights
  boosting: 0.8, // and to this while boosting
  calm: 0.6, // seconds with nothing touched before a nose that is nearly level comes level
  level: 0.13, // how near that is, in radians
  flick: 0.25, // seconds a dodge still counts if the ship isn't ready for it at once
  swipe: 34, // px a thumb has to cover for a swipe...
  swift: 0.28, // ...and the seconds it has to do it in. Any slower is looking round
  again: 0.55, // how long a dodge takes to come back, against the Space move of Classic
  fade: 6.4, // how fast the push of a dodge dies away, per second
  charge: 0.45, // seconds with a target near the crosshair for a held bomb to lock on
  cone: 0.13, // how near, in radians
  reach: 135, // how far away it can be, in metres
  slip: 0.85, // how far off the crosshair a locked target can get before it is lost, in radians
  chase: 3.2, // seconds a locked bomb goes after its target
  // turn and rise: radians a second with the stick right over. quick: how soon it answers, per second. slide: how much it also
  // moves the way it turns. hop: how hard a dodge throws it. bank: how far it tips over
  ships: {
    interceptor: { turn: 1.9, rise: 1.5, quick: 9, slide: 0, hop: 72, bank: 0.6, tip: 'turns hard and never slides' },
    vanguard: { turn: 1.2, rise: 1, quick: 3, slide: 0, hop: 50, bank: 0.5, tip: 'slow to turn, and skids wide' },
    phantom: { turn: 1.75, rise: 1.4, quick: 6.5, slide: 0, hop: 0, bank: 0.55, tip: 'drifts wide through every turn' },
    orrery: { turn: 1.5, rise: 1.25, quick: 4.5, slide: 0.55, hop: 46, bank: 0.45, tip: 'swings into turns, faster when straight' },
    dragonfly: { turn: 2.4, rise: 1.9, quick: 16, slide: 0.2, hop: 84, bank: 0.42, tip: 'turns and stops on the spot' },
    needle: { turn: 2, rise: 1.6, quick: 22, slide: 0.6, hop: 62, bank: 0.48, tip: 'jumps to the inside of a turn' },
    shard: { turn: 1.75, rise: 1.45, quick: 8, slide: 0, hop: 60, bank: 0.55, tip: 'gathers speed. Lever down snaps it shut' },
  } satisfies Record<ChassisId, { turn: number; rise: number; quick: number; slide: number; hop: number; bank: number; tip: string }>,
};
/** Turning to face the next target: a double tap on the right, or T. */
export const FACE = {
  turn: 9, // how eagerly the view swings round, per second
  most: 7.5, // and no faster than this, in radians a second
  done: 0.02, // close enough, in radians
  time: 0.9, // gives up after this long
  ahead: 0.16, // still this close to the crosshair, the last one it turned to counts as faced, and the next is picked
};
/** What one graphics setting draws. */
export interface Look {
  res: number; // share of the screen's own points that are drawn, each way
  samples: number; // for smooth edges
  bloom: number; // size of the buffer the glow is worked out in, against the picture's. The glow is soft anyway
  particles: number; // share of sparks, smoke and dust
  grass: number; // share of the grass
  turn: number; // how long the blur of a turning camera is
  shafts: boolean; // light streaming past things toward the sun
  shadow: number; // points along each side of the shadow map
}
const DESK: Look = { res: 1, samples: 4, bloom: 1, particles: 1, grass: 1, turn: 1, shafts: true, shadow: 2048 },
  PHONE: Look = { res: 0.82, samples: 2, bloom: 0.6, particles: 1, grass: 1, turn: 0.7, shafts: true, shadow: 1024 },
  PHONE_LOW: Look = { res: 0.58, samples: 2, bloom: 0.28, particles: 0.35, grass: 0.45, turn: 0, shafts: false, shadow: 512 };
/** The graphics settings, and what `auto` steps down through while the game runs slowly. */
export const GRAPHICS = {
  maxPixelRatio: 2,
  phone: {
    high: { ...PHONE, res: 1, samples: 4, turn: 1, shadow: 2048 } as Look,
    medium: PHONE,
    low: PHONE_LOW,
    // shafts and the blur of a turn are extra work over the whole screen, so they are the first looks to go
    auto: [
      PHONE,
      { ...PHONE, bloom: 0.42, particles: 0.65, shafts: false },
      { ...PHONE_LOW, res: 0.7, bloom: 0.32, particles: 0.45, grass: 0.7 },
      PHONE_LOW,
    ] as readonly Look[],
    slowMs: 22, // an average frame longer than this (under 45 fps)...
    slowFor: 3000, // ...for this many milliseconds steps down once
  },
  desk: {
    high: DESK,
    medium: { ...DESK, res: 0.75, particles: 0.8, shadow: 1024 } as Look,
    low: { ...DESK, res: 0.5, samples: 2, bloom: 0.6, particles: 0.45, grass: 0.45, turn: 0, shafts: false, shadow: 512 } as Look,
    auto: [DESK, { ...DESK, res: 0.82, particles: 0.9 }, { ...DESK, res: 0.66, particles: 0.7, shadow: 1024 }, { ...DESK, res: 0.52, particles: 0.5, shadow: 1024 }] as readonly Look[],
    slowMs: 19.5,
    slowFor: 1400,
  },
};
export const SETTINGS = ['auto', 'low', 'medium', 'high'] as const;
export type Setting = (typeof SETTINGS)[number];

/** Mouse look. */
export const LOOK = {
  sens: 0.0021, // radians per pixel at look speed 1
  up: 1.42, // steepest climb and dive, in radians
  down: -1.42,
  jump: 240, // ignores the wild first reading some browsers send after capturing the mouse
  edge: 0.62, // without a captured mouse, the view keeps turning once the cursor is this far out...
  edgeTurn: 2.4, // ...at up to this many radians a second
  start: -0.03,
};

export const STEP = 1 / 120; // fixed physics slice, in seconds
export const MAX_DT = 0.05; // longest frame the simulation will accept

export const CFG = {
  // the clock is there to push you along, not to beat you
  time: 180, // the canyon
  keeperTime: 180, // added when the Gatekeeper rises
  islandsTime: 180, // added when the clouds open
  bounds: 335,
  middle: -45, // z of the arena's centre
  ceiling: 198, // highest the skiff will climb
  hover: 2.3,
  seaY: -32, // the cloud layer, which you can fly straight through
  lavaY: -128,
  // lava is too hot to skim. The speed rings round the foot of the volcano hang well clear of where it burns
  lavaWarn: 12, // metres over the lava where its heat starts to show
  lavaBurn: 5.5, // and where it burns
  lavaHurt: 8, // hull lost to each burn
  lavaEvery: 0.55, // seconds between burns for a ship that stays down
  lavaKick: 12, // each burn lifts the ship back up at this speed, fading over a second, so one touch is one burn
  lid: -47, // the highest you can fly while the clouds are sealed
  draft: 46, // climb speed inside a wind column
  hitstop: 0.035,
  boltSpeed: 215,
  lockRange: 84,
  lockFar: 125, // the same for a guardian as big as a hall
  // energy bomb
  bombSpeed: 120,
  bombLife: 1.9,
  bombGap: 0.4, // shortest pause between two bombs
  bombBlast: 16, // everything within this many metres is hit...
  bombCore: 9, // ...and takes the full force inside this
  bombCoreDamage: 44, // to the Warden's core
  // a throw puts every stored charge into one bomb. What each of them adds:
  bombWider: 0.12, // to its size and to how far it reaches...
  bombHarder: 0.5, // ...and to what it does to whatever it hits
  bombMost: 190, // the most one blast can take from the Warden's core. Doubled while it is stunned, this is still short of a whole phase
  // ship abilities
  ramSpeed: 44, // Vanguard: fast enough to break things with the nose
  hitSpeed: 56, // everyone else, and it costs them hull
  killFuel: 0.34, // Kestrel: share of the cell each kill gives back
  sunTime: 4.5, // seconds a little sun burns
  sunReach: 110, // the sunbeam's length
  slow: 0.42, // how fast everything else runs while the Orrery slows time
  blink: 30, // Manta: metres jumped
  decoy: 2.6, // seconds the decoy lasts
  lance: 0.72, // seconds to full charge
  lanceReach: 150,
  wellTime: 1.4,
  wellLonger: 0.2, // seconds each charge adds to that
  stitchRun: 5, // needles in one run of the Needle's gun...
  stitchStep: 0.045, // ...seconds from one to the next...
  stitchWide: 4.6, // ...and how far out along each wing the run starts
  seamGap: 11, // metres between the stitches of the Needle's seam...
  seamMost: 10, // ...and how many it lays before it pulls tight...
  seamMore: 2, // ...with this many more for each charge
  seamWait: 0.2, // seconds between the last stitch and the first blast...
  seamStep: 0.055, // ...and between one blast and the next
  seamBlast: 13, // how far from its stitch each blast reaches
  slingTime: 0.42, // seconds the Needle whirls, catching shots, before it lets them all go
  slingLine: 6.5, // how long its two lines are
  // the Shard
  cutRange: 130, // how far off its gun finds something to aim at
  cutOut: 60, // where a shot at nothing opens
  cutWide: 5, // how close to what is aimed at a thing has to be to be cut as well
  pieces: 8, // how many of its pieces are seen to be missing while it is out
  swirlReach: 10, // how far round it the storm of its own pieces cuts...
  swirlDmg: 4, // ...and what it does
  snapFrom: 0.4, // how far apart it must have come before shutting is a blow
  snapReach: [5, 10], // how far that blow reaches: at the least, and what a full fall adds
  snapDmg: [3, 6], // and what it does, the same way
  snapPlunge: 1.6, // both, this many times over at the end of a plunge
  slim: 0.9, // metres a shot must come within to hit it fully apart, against 1.9 whole
  splitFar: 150, // how far ahead its bomb cuts...
  splitWide: 0.42, // ...how far round to either side, as a cosine...
  splitTall: 9, // ...and how far above and below the line
  missiles: 8,
  missilesMore: 4, // seekers added by each charge
  // enemies that crystals call up
  wake: 175, // a crystal stirs when you are this close
  keeperHP: 230,
  keeperPlate: 40,
  flankHP: 3,
  turretHP: 9,
  turretRange: 125,
  bruteHP: 14,
  brutePlate: 26,
  // ether barrels and cracked shells
  barrelBlast: 13,
  barrelCore: 8,
  barrelHurt: 12,
  shellHP: 5,
  chargeMax: 5,
  chargeBack: 20, // seconds before a collected charge returns
  // crystals: the shield soaks bolts, then the first body hit cracks and the second shatters
  crystalShield: 14,
  crackHold: 0.17,
  // Sentinel Drones
  droneHP: 3,
  droneShield: 5,
  droneRange: 115,
  charge: 1.2,
  lockAt: 0.98,
  maxCharging: 2,
  glance: 0.12, // seconds between looks at whether rock or cloud hides you
  orbSpeed: 82,
  orbTurn: 1.1,
  orbCommit: 0.85,
  orbDamage: 15,
  // barrel roll
  rollTime: 0.56,
  // Flow multiplier
  flowMax: 8,
  flowHold: 5,
  flowDrain: 0.34,
  overdrive: 5,
  // The Aether Warden
  bossTime: 120,
  bossTurn: 30, // added each time the Warden moves the fight somewhere new
  nodeShield: 24,
  coreHP: 1500,
  returnDamage: 170,
  stagger: 2.4,
  beamWarn: 1.3,
  beamFire: 1.75,
  beamDamage: 14,
  // pickups
  soulTime: 6,
  soulBoost: 0.35,
};

/** How much bigger a bomb is, and how much harder it hits, with `n` charges in it. */
export const wider = (n: number) => 1 + CFG.bombWider * n;
export const harder = (n: number) => 1 + CFG.bombHarder * n;

/** Presses are remembered this long, so a roll tapped a hair early still parries. */
export const INPUT_BUFFER: Record<InputBufferAction, number> = { roll: 0.08, bomb: 0.15 };

/** Wall contact shallower than `angle` slides and scrapes; anything steeper is a crash. */
export const GLANCE = { angle: 45, keep: 0.985, minSpeed: 8 };

/** Collision shape of the Sun Gate: ring radius, half thickness and depth with room for the hull, and the open wedge at the top. */
export const GATE = { R: 21, half: 3.7, depth: 4.2, crown: 0.5 };

/** Spring-arm camera. The numbers ending in W are critically damped spring frequencies (rad/s): higher is stiffer. */
export const CAMERA = {
  arm: 10.6,
  armBoost: 2.6,
  armDrift: 0.8,
  armW: 7.5,
  height: 3.5,
  sway: 0.034, // metres the skiff slides off centre per m/s of sideways speed
  swayMax: 1.7,
  swayW: 6,
  lag: 0.05,
  lagMin: -1.3,
  lagMax: 2.6,
  lagW: 8.5,
  dip: 1.1,
  dipFrom: 40,
  dipTo: 78,
  dipW: 5,
  rollShare: 0.1,
  rollW: 9,
  fov: 62,
  fovSpeed: 5,
  fovBoost: 14,
  fovW: 13,
  shakeDecay: 1.5,
};

/** What players call the two bosses. In the code and its comments they are still the Gatekeeper (`keeper`) and the Aether
    Warden (`warden`), the names they were built under. */
export const BOSS = { keeper: 'Sky Dragon', warden: 'Void Titan', scorpion: 'Void Scorpion' } as const;
/** The first two in short. */
export const NICK = { keeper: 'Dragon', warden: 'Titan' } as const;

/** The five skiffs. Everything that differs between them, in flight and in combat, lives here. `name` and `relic` are what
    players read; comments and identifiers keep the names the ships were built under (see docs/names.md). */
export const CHASSIS_CONFIGS: Record<ChassisId, ChassisConfig> = {
  interceptor: {
    name: 'Arrow',
    relic: 'Redtail',
    glyph: {
      craft: 'M24 1L26 11L31 16L46 34L30 27L28 31L25 39H23L20 31L18 27L2 34L17 16L22 11Z',
      relic:
        'M24 1L26.6 4L27.2 9L34.5 6L41 7.5L47 13L42.8 12.6L46.4 17.4L41.4 15.8L43.6 21L38.4 18.4L38.8 22.6L33.5 20.4L28.4 22L27 28L32.5 36L28.4 35.4L26.6 39L24 36.6L21.4 39L19.6 35.4L15.5 36L21 28L19.6 22L14.5 20.4L9.2 22.6L9.6 18.4L4.4 21L6.6 15.8L1.6 17.4L5.2 12.6L1 13L7 7.5L13.5 6L20.8 9L21.4 4Z',
    },
    trait: 'stoop',
    thrust: 2.7,
    surge: 5,
    coast: 1.5,
    ways: [0.5, 0.8, 0.65],
    glow: [0.35, 2.3, 2.1],
    trail: { craft: [0xe0603f, 0xf4e6cb], relic: [0xf4e6cb, 0xe0603f] },
    hue: '77 242 216',
    driveName: 'Dive',
    say: 'A jet with sabre wings. It banks into turns, brakes when you pull back, and dives fast',
    tip: ['Arrow: stick forward flies, sideways banks, back brakes', 'Arrow: W flies, A and D bank into a turn, S brakes'],
    bars: [1, 0.32, 0.7],
    kit: [
      ['Pulse cannon', 'Rapid bolts that curve toward your target'],
      ['Swarm', 'Splits into eight seeking missiles'],
      ['Double roll', 'Dodges sideways twice in a row and returns shots'],
      ['Dive', 'Sweeps its wings back and leaps to full speed; every kill refills a third'],
    ],
    cruise: 54,
    boost: 88,
    drain: 0.3,
    grip: 6.4,
    driftGrip: 3.8,
    hull: 70,
    cell: 1,
    gun: 'pulse',
    fireGap: 0.1,
    overGap: 0.06,
    reach: 0.42,
    dmg: 1,
    bolt: [1, 1],
    bomb: 'swarm',
    bombName: 'Swarm',
    bombCool: 6,
    trick: 'roll',
    trickName: 'Roll',
    tricks: 2,
    trickCool: 1.7,
    drive: 'afterburner',
    rollSafe: 0.5,
    rollWindow: 0.58,
    parry: 7.5,
    tint: [1.3, 3.6, 3.2],
  },
  vanguard: {
    name: 'Hammer',
    relic: 'Ringback',
    glyph: {
      craft: 'M24 1L29 6H41V4H47V19H41V17H33V30H36V38H12V30H15V17H7V19H1V4H7V6H19ZM17.5 19.5V23H20.5V19.5ZM27.5 19.5V23H30.5V19.5ZM17.5 25.5V29H20.5V25.5ZM27.5 25.5V29H30.5V25.5Z',
      relic:
        'M24 1L27 3.5V7L28 9L31 11L38 9L45 13L46 19L42 16L36 16.5L33.5 17L34.5 22L33 29L38 32L39 37L34 35L30.5 33L27 35L24 40L21 35L17.5 33L14 35L9 37L10 32L15 29L13.5 22L14.5 17L12 16.5L6 16L2 19L3 13L10 9L17 11L20 9L21 7V3.5ZM24 15.5A5.5 5.5 0 1 0 24 26.5A5.5 5.5 0 1 0 24 15.5ZM24 18A3 3 0 1 1 24 24A3 3 0 1 1 24 18Z',
    },
    trait: 'planted',
    thrust: 1.3,
    surge: 2.4,
    coast: 2.6,
    ways: [0.7, 0.62, 0.55],
    glow: [2.3, 1.35, 0.32],
    trail: { craft: [0xf0b04a, 0x2a7f69], relic: [0x38907a, 0xd9ceb4] },
    hue: '255 157 66',
    driveName: 'Ram',
    say: 'An armoured hovercraft. It creeps while its engine winds up, then charges, and skids to a stop',
    tip: ['Hammer: hold the stick and it winds up. Let go and it skids to a stop', 'Hammer: hold a key and it winds up. Let go and it skids to a stop'],
    bars: [0.41, 1, 0.3],
    kit: [
      ['Scatter cannon', 'Seven pellets; brutal up close, weak at range'],
      ['Siege bomb', 'Slow, with half again the blast'],
      ['Bulwark', 'A pulse that throws back every shot and hurts what is near'],
      ['Ram', 'A plate up front eats shots, and you can ram anything'],
    ],
    cruise: 34,
    boost: 68,
    drain: 0.26,
    grip: 10,
    driftGrip: 5,
    hull: 220,
    cell: 0.9,
    gun: 'scatter',
    fireGap: 0.46,
    overGap: 0.3,
    reach: 0.27,
    dmg: 1.3,
    bolt: [1.5, 0.55],
    bomb: 'siege',
    bombName: 'Siege',
    bombCool: 13,
    trick: 'bulwark',
    trickName: 'Bulwark',
    tricks: 1,
    trickCool: 3.6,
    drive: 'ram',
    rollSafe: 0.9,
    rollWindow: 0.9,
    parry: 19,
    tint: [3.4, 2.5, 0.8],
  },
  phantom: {
    name: 'Shadow',
    relic: 'Nightfin',
    glyph: {
      craft: 'M24 1L30 17L38 29L31 30L28 28L26 38H22L20 28L17 30L10 29L18 17ZM40 26L46 35L40 34ZM8 26V34L2 35Z',
      relic: 'M18 6L21 10H27L30 6L31 12L47 27L31 25L25 29L24 39L23 29L17 25L1 27L17 12Z',
    },
    trait: 'glide',
    thrust: 0.95,
    surge: 2.7,
    coast: 0.4,
    ways: [0.45, 0.85, 0.7],
    glow: [1.35, 0.8, 3.1],
    trail: { craft: [0x4a3aa0, 0x9c8bd0], relic: [0xb9a8e6, 0x4a3aa0] },
    hue: '183 146 255',
    driveName: 'Phase',
    say: 'A dark glider. It slides wide through turns and sails on when you let go',
    tip: ['Shadow: it slides, and glides on when you let go. Pull back to brake', 'Shadow: it slides, and glides on when you let go. Push back to brake'],
    bars: [0.8, 0.25, 0.55],
    kit: [
      ['Lance', 'Hold to charge, let go to pierce everything in line'],
      ['Vortex', 'Drags enemies into one spot, then collapses'],
      ['Blink', 'Jumps ahead and leaves a decoy that draws fire'],
      ['Phase', 'Nothing can touch you while boosting, pillars included'],
    ],
    cruise: 47,
    boost: 76,
    drain: 0.36,
    grip: 2.2,
    driftGrip: 1.1,
    hull: 55,
    cell: 1.6,
    gun: 'lance',
    fireGap: 0.18,
    overGap: 0.1,
    reach: 0.5,
    dmg: 16,
    bolt: [0.8, 3.4],
    bomb: 'well',
    bombName: 'Vortex',
    bombCool: 10,
    trick: 'blink',
    trickName: 'Blink',
    tricks: 1,
    trickCool: 2.6,
    drive: 'phase',
    rollSafe: 0.35,
    rollWindow: 0.5,
    parry: 9,
    tint: [2.6, 1.3, 4.2],
  },
  orrery: {
    name: 'Halo',
    relic: 'Starscale',
    glyph: {
      craft:
        'M24 0L27 9V11A17 11 0 0 1 27 32V36L24 40L21 36V32A17 11 0 0 1 21 11V9ZM21 15A12.5 7.4 0 0 0 21 28ZM27 15V28A12.5 7.4 0 0 0 27 15Z',
      relic:
        'M21.6 4.4L21 6.2L15.1 2.7L17.2 5.7L13.9 7.3L18.5 8.2L21 9L24.2 14.2L17 19.3L23.8 17.8L18.3 23.2L16.7 25.6L16.3 28.4L17.5 30.9L19.4 32.8L25.8 37L24.1 39.5L27 38.4L29.8 39.5L27 35.2L26.4 36L21.1 30.9L19.8 29.2L19.6 28L21.2 26L27.8 20.8L29.7 18.5L30.6 15.6L37.6 17.2L29.6 11.5L28.3 8.8L34.8 7.4L31.5 5.7L33.5 2.7L27.6 6.2L27 4.4L24.3 0.2Z',
    },
    say: 'A hull in a stone ring. It swings from side to side in long smooth arcs, and swinging spins it up',
    tip: ['Halo: it swings side to side while you aim. Keep swinging to speed up', 'Halo: A and D swing it side to side. Keep swinging to speed up'],
    bars: [0.85, 0.64, 0.4],
    kit: [
      ['Sunbeam', 'A steady ray that burns hotter the longer it stays on one target'],
      ['Little sun', 'Hangs where you throw it and burns everything near it'],
      ['Rewind', 'Back to where you were two seconds ago, hull and all'],
      ['Slow time', 'Enemies and their shots drop to under half speed; you do not'],
    ],
    trait: 'flywheel',
    thrust: 2,
    surge: 2.6,
    coast: 1.1,
    ways: [0.55, 1, 0.6],
    glow: [0.55, 1.35, 3.2],
    trail: { craft: [0xf0ebe4, 0x2f4fa8], relic: [0x2a4fb8, 0xcbb4ff] },
    hue: '99 174 255',
    cruise: 36,
    boost: 50,
    drain: 0.34,
    grip: 6,
    driftGrip: 3.4,
    hull: 140,
    cell: 1.1,
    gun: 'sun',
    fireGap: 0.1,
    overGap: 0.065,
    reach: 0,
    dmg: 1.05,
    bolt: [1, 1],
    bomb: 'sun',
    bombName: 'Sun',
    bombCool: 16,
    trick: 'rewind',
    trickName: 'Rewind',
    tricks: 1,
    trickCool: 4.5,
    drive: 'time',
    driveName: 'Slow',
    rollSafe: 0.5,
    rollWindow: 0.5,
    parry: 10,
    tint: [3.6, 2.5, 1],
  },
  dragonfly: {
    name: 'Spark',
    relic: 'Glasswing',
    glyph: {
      craft:
        'M24 1L28 14L29 23L24 39L19 23L20 14ZM29 14L41 5L47 12L45 14L40.5 10.5L30 19.5ZM30 20.5L40.5 29.5L45 26L47 28L41 35L29 26ZM19 14L7 5L1 12L3 14L7.5 10.5L18 19.5ZM18 20.5L7.5 29.5L3 26L1 28L7 35L19 26Z',
      relic:
        'M24 1L28 3.4L27.6 7L26.4 9L26.6 16L25.2 19L25 36L26.4 39.4L24 37.8L21.6 39.4L23 36L22.8 19L21.4 16L21.6 9L20.4 7L20 3.4ZM27.4 10.4Q38 2.6 45.6 4.4Q48.4 6.2 45 9.6Q38 13.8 27.4 12.6ZM27.2 14.2Q36 13.4 43 18.6Q46.4 22.4 42.6 25Q35 26.4 27 17.4ZM20.6 10.4Q10 2.6 2.4 4.4Q-0.4 6.2 3 9.6Q10 13.8 20.6 12.6ZM20.8 14.2Q12 13.4 5 18.6Q1.6 22.4 5.4 25Q13 26.4 21 17.4Z',
    },
    say: 'Four crystal vanes with lightning between the tips. Same speed in every direction, and stops on the spot',
    tip: ['Spark: flies any way you push, and stops on the spot', 'Spark: flies any way you push, and stops on the spot'],
    bars: [0.6, 0.45, 1],
    kit: [
      ['Stingers', 'Quick darts that stick; the fifth in one target bursts them all'],
      ['Storm', 'Lightning that leaps from enemy to enemy, seven times'],
      ['Dart', 'Three quick hops any way you steer, up and down included'],
      ['Live wake', 'Leaves a crackling trail that burns enemies and stops shots'],
    ],
    trait: 'hover',
    thrust: 7,
    surge: 7,
    coast: 6.5,
    ways: [1, 1, 1],
    glow: [0.75, 2.6, 0.5],
    trail: { craft: [0x2f9a5c, 0xf3e9cf], relic: [0x4fd35c, 0x149fd8] },
    hue: '162 244 92',
    cruise: 40,
    boost: 60,
    drain: 0.3,
    grip: 9,
    driftGrip: 6,
    hull: 100,
    cell: 1.2,
    gun: 'sting',
    fireGap: 0.105,
    overGap: 0.065,
    reach: 0.326,
    dmg: 0.7,
    bolt: [0.75, 0.8],
    bomb: 'storm',
    bombName: 'Storm',
    bombCool: 8,
    trick: 'dart',
    trickName: 'Dart',
    tricks: 3,
    trickCool: 1.15,
    drive: 'wake',
    driveName: 'Wake',
    rollSafe: 0.3,
    rollWindow: 0.45,
    parry: 7.5,
    tint: [1.7, 3.6, 0.9],
  },
  needle: {
    name: 'Needle',
    relic: 'Rubythroat',
    glyph: {
      craft: 'M24 0L25 11L28 14L36 18L42 26L45 38L37 29L30 25Q34 34 24 45Q14 34 18 25L11 29L3 38L6 26L12 18L20 14L23 11ZM24 23Q18 32 24 39Q30 32 24 23Z',
      relic: 'M24 0L25 11L28 14L44 6L46 10L31 23L29 31L34 40L24 36L14 40L19 31L17 23L2 10L4 6L20 14L23 11Z',
    },
    say: 'A slim skiff behind a long gold needle, with its eye standing at the back. It goes where your thumb is: a flick darts it out, letting go snaps it back',
    tip: ['Needle: goes where your thumb is. Flick to dodge, hold to fly', 'Needle: tap a key to dodge, hold it to fly'],
    bars: [0.68, 0.27, 0.9],
    kit: [
      ['Needles', 'Quick runs of five, wingtip to wingtip, that all close in on one spot'],
      ['Seam', 'A row of stitches ahead that holds enemies, then pulls tight and blows one after another'],
      ['Sling', 'Spin to catch shots on two lines, then sling them at what you are aiming at'],
      ['Long reach', 'Darts nearly twice as far and travels faster'],
    ],
    trait: 'station',
    thrust: 6,
    surge: 6,
    coast: 6,
    ways: [1, 1, 1],
    glow: [2.9, 2.2, 0.55],
    trail: { craft: [0xf2c04a, 0x124a70], relic: [0x18a4b6, 0xc7284a] },
    hue: '255 229 102',
    cruise: 43,
    boost: 72,
    drain: 0.34,
    grip: 9,
    driftGrip: 6,
    hull: 62,
    cell: 1.1,
    gun: 'stitch',
    fireGap: 0.3,
    overGap: 0.16,
    reach: 0.36,
    dmg: 0.95,
    bolt: [1, 1],
    bomb: 'seam',
    bombName: 'Seam',
    bombCool: 11.5,
    trick: 'sling',
    trickName: 'Sling',
    tricks: 1,
    trickCool: 2.1,
    drive: 'reach',
    driveName: 'Reach',
    rollSafe: 0.42,
    rollWindow: 0.55,
    parry: 12,
    tint: [3.4, 2.6, 0.7],
  },
  shard: {
    name: 'Shard',
    relic: 'Ninetail',
    glyph: {
      craft: 'M24 0L28 10L20 13ZM19 15L29 12L29 21L19 18ZM19 21L29 24L28 31L20 28ZM21 31L27 33L26 38L22 38ZM31 14L35 17L35 28L31 27ZM37 20L41 23L41 32L37 30ZM43 26L47 29L46 36L43 35ZM17 14L13 17L13 28L17 27ZM11 20L7 23L7 32L11 30ZM5 26L1 29L2 36L5 35Z',
      relic: 'M24 0L28 10L20 13ZM19 15L29 12L29 21L19 18ZM19 21L29 24L28 31L20 28ZM21 31L27 33L26 38L22 38ZM31 14L35 17L35 28L31 27ZM37 20L41 23L41 32L37 30ZM43 26L47 29L46 36L43 35ZM17 14L13 17L13 28L17 27ZM11 20L7 23L7 32L11 30ZM5 26L1 29L2 36L5 35Z',
    },
    say: 'A broken black ship held together by the light inside it. It falls whichever way you push, faster and faster, and comes apart so shots slip through. Let go and it snaps shut',
    tip: ['Shard: hold one way to fall faster. Let go near enemies to snap shut', 'Shard: hold a key to fall faster. Let go near enemies to snap shut'],
    bars: [0.9, 0.38, 0.75],
    kit: [
      ['Broken air', 'Cuts that open right on what you aim at, through walls and past plates'],
      ['Split', 'One cut across the whole sky ahead that hits everything along it'],
      ['Fly apart', 'Bursts into a storm of pieces that cuts what is near and sends shots back'],
      ['Plunge', 'Falls at the crosshair faster and faster, and snaps shut twice as hard'],
    ],
    trait: 'fall',
    thrust: 6.5,
    surge: 4.5,
    coast: 6,
    ways: [1, 1, 1],
    glow: [2.35, 2.05, 2.5],
    trail: { craft: [0x17111f, 0x8a2be0], relic: [0xe23cc8, 0x2f6fe0] },
    hue: '244 212 250',
    cruise: 50,
    boost: 82,
    drain: 0.32,
    grip: 7,
    driftGrip: 6,
    hull: 85,
    cell: 1.3,
    gun: 'cut',
    fireGap: 0.09,
    overGap: 0.055,
    reach: 0,
    dmg: 1.1,
    bolt: [1, 1],
    bomb: 'split',
    bombName: 'Split',
    bombCool: 14.5,
    trick: 'swirl',
    trickName: 'Fly apart',
    tricks: 1,
    trickCool: 3.1,
    drive: 'plunge',
    driveName: 'Plunge',
    rollSafe: 0.45,
    rollWindow: 0.5,
    parry: 11,
    tint: [1.5, 1.4, 1.65],
  },
};

/** Medal rules, best first: finish at or under `time` seconds with at least `flow` peak multiplier. */
export const MEDALS: readonly MedalRule[] = [
  { id: 'S_RANK', name: 'S-Rank', time: 180, flow: 8 },
  { id: 'GOLD', name: 'Gold', time: 260, flow: 7 },
  { id: 'SILVER', name: 'Silver', time: 380, flow: 5 },
  { id: 'BRONZE', name: 'Bronze', time: Infinity, flow: 1 },
];

/** All three moods. Sky colours are linear RGB and get baked into the shaders; light colours are sRGB hex. */
export const PALETTE: { golden: Mood; eclipse: Mood; desert: Mood; freed: Mood } = {
  golden: {
    horizonFar: [0.5, 0.36, 0.52],
    horizonSun: [1.02, 0.5, 0.21],
    midFar: [0.21, 0.24, 0.46],
    midSun: [0.6, 0.33, 0.33],
    zenith: [0.055, 0.115, 0.3],
    sun: 0xffc48a,
    sunPower: 4.1,
    sky: 0x8fa8ff,
    ground: 0xb07a6a,
    bounce: 0.6,
    rim: 0x86b4ff,
    rimPower: 1.15,
    fog: 0.0016,
    reflect: 0.9,
    rune: [0.55, 2.1, 1.85],
  },
  eclipse: {
    horizonFar: [0.06, 0.042, 0.155],
    horizonSun: [0.36, 0.06, 0.135],
    midFar: [0.035, 0.032, 0.125],
    midSun: [0.15, 0.04, 0.17],
    zenith: [0.007, 0.01, 0.048],
    sun: 0xc79bff,
    sunPower: 2.1,
    sky: 0x6a5ce0,
    ground: 0x7a2747,
    bounce: 0.8,
    rim: 0x5fd8ff,
    rimPower: 1.4,
    fog: 0.0021,
    reflect: 2.1,
    rune: [2.7, 0.42, 1.25],
  },
  desert: {
    horizonFar: [0.66, 0.44, 0.25],
    horizonSun: [1.12, 0.7, 0.33],
    midFar: [0.42, 0.28, 0.18],
    midSun: [0.8, 0.49, 0.25],
    zenith: [0.3, 0.22, 0.18],
    sun: 0xffcf94,
    sunPower: 3.9,
    sky: 0xd6ab94,
    ground: 0xb9693c,
    bounce: 1.05,
    rim: 0xffe0b0,
    rimPower: 0.9,
    fog: 0.0027,
    reflect: 0.55,
    rune: [2.4, 1.7, 0.55],
  },
  /** The same desert once the void is out of it and the storm has blown over: a clear sky, and light that is less yellow. */
  freed: {
    horizonFar: [0.66, 0.66, 0.62],
    horizonSun: [0.92, 0.74, 0.55],
    midFar: [0.24, 0.47, 0.66],
    midSun: [0.5, 0.62, 0.66],
    zenith: [0.075, 0.24, 0.5],
    sun: 0xffe0b4,
    sunPower: 4.1,
    sky: 0xa9cdf0,
    ground: 0xc08a58,
    bounce: 1.1,
    rim: 0xfff0d8,
    rimPower: 0.8,
    fog: 0.00125,
    reflect: 0.7,
    rune: [2.4, 1.7, 0.55],
  },
};

/** Metres from the middle of the arena at which the cloud sea starts to turn into sky, and at which it is nothing else. The second
    is well inside the sea's real rim (1400 m) and, from anywhere a ship can be, inside the lens's reach (1800 m). */
export const MELT = [560, 1080] as const;

/** The air under the clouds: at the first height it is cool, at the second as hot as it gets. */
export const HEAT_AT = [-50, -122] as const;

/** 84.3 -> '1:24.3' */
export const fmtTime = (t: number) =>
  t >= 60 ? `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}` : t.toFixed(1) + ' s';

/* ---------- shared math ---------- */
export const TAU = Math.PI * 2;
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
/** Plain square root: Math.hypot guards against overflow this game can't reach, and allocates on every call. */
export const len = (x: number, y: number, z = 0) => Math.sqrt(x * x + y * y + z * z);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Exponential approach that behaves the same at any frame rate. */
export const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
/** Exact critically damped spring. `s` is {x, v}; it never overshoots and never depends on frame rate. */
export const spring = (s: SpringState, target: number, w: number, dt: number) => {
  const d = s.x - target,
    t = (s.v + w * d) * dt,
    e = Math.exp(-w * dt);
  s.v = (s.v - w * t) * e;
  s.x = target + (d + t) * e;
  return s.x;
};
/** How hot the air is at a height under the clouds, 0 to 1. The shaders have the same function, in GL_DEEP. */
export const heatAt = (y: number) => smooth(HEAT_AT[0], HEAT_AT[1], y);
export const wrapAngle = (a: number) => {
  a = (a + Math.PI) % TAU;
  return (a < 0 ? a + TAU : a) - Math.PI;
};
export const rand = (a = 1, b?: number) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const seeded =
  (seed: number): Random =>
  () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
export const hash2 = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
/** The random numbers noise2 has on its whole points, as it asks for each of them again and again. Every place in the table remembers
    which point it holds, and gives way to the next one that belongs there. */
const HELD = 128,
  heldX = new Float64Array(HELD * HELD).fill(NaN),
  heldY = new Float64Array(HELD * HELD),
  held = new Float64Array(HELD * HELD);
const knot = (ix: number, iy: number) => {
  const k = (iy & (HELD - 1)) * HELD + (ix & (HELD - 1));
  if (heldX[k] === ix && heldY[k] === iy) return held[k];
  heldX[k] = ix;
  heldY[k] = iy;
  return (held[k] = hash2(ix, iy));
};
export const noise2 = (x: number, y: number) => {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    fx = x - ix,
    fy = y - iy,
    u = fx * fx * (3 - 2 * fx),
    v = fy * fy * (3 - 2 * fy);
  return lerp(lerp(knot(ix, iy), knot(ix + 1, iy), u), lerp(knot(ix, iy + 1), knot(ix + 1, iy + 1), u), v);
};
export const fbm = (x: number, y: number) =>
  noise2(x, y) * 0.57 + noise2(x * 2.1 + 7, y * 2.1 + 3) * 0.29 + noise2(x * 4.3 + 1, y * 4.3 + 9) * 0.14;
/** The ships, in the order they stand on the menu. */
export const CHASSIS_IDS: readonly ChassisId[] = ['interceptor', 'vanguard', 'phantom', 'orrery', 'dragonfly', 'needle', 'shard'];
