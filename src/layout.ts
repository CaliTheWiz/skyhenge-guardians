/* SKYHENGE GUARDIANS / layout.ts
   The map as plain data. Three tiers share one sky: the canyon under the clouds, the main islands, and the sky islands.
   Heights are metres; the cloud layer sits at CFG.seaY. Every `under` value is a height to look down from, so a spot can
   name the surface it means where several are stacked (90 finds the main islands, -40 the canyon). */
import { fbm } from './config';
import type { CrystalSpot, IslandSpec } from './types';

/** x, z, radius, rim height, how far the top rises above the rim, how deep the root hangs, kind, hole radius. */
export const ISLANDS: readonly IslandSpec[] = [
  // the main islands, staggered. The first is the floor of the volcano's crater (peak.ts)
  [0, -17, 72, -2.5, 6, 45, 'mid', 20],
  [0, 170, 36, 4, 4.5, 23, 'mid', 0],
  [-138, 104, 40, 22, 6.6, 25, 'mid', 0],
  [148, 110, 42, -9, 5.4, 27, 'mid', 0],
  [-196, -44, 38, 40, 7.4, 24, 'mid', 0],
  [188, -52, 40, 28, 7, 25, 'mid', 0],
  [-112, -176, 42, 8, 6, 26, 'mid', 0],
  [106, -180, 38, 45, 7.6, 24, 'mid', 0],
  [0, -282, 40, 24, 6.4, 25, 'mid', 0],
  // sky islands
  [-60, 62, 22, 116, 4, 19, 'sky', 0],
  [84, 44, 22, 136, 4, 19, 'sky', 0],
  [150, -116, 24, 122, 4, 21, 'sky', 0],
  [-150, -112, 25, 144, 4, 22, 'sky', 0],
  [0, -112, 31, 156, 4.6, 27, 'sky', 0],
  [-20, 124, 17, 94, 3.6, 15, 'sky', 0],
  [72, -232, 20, 110, 4, 18, 'sky', 0],
  [-92, -252, 20, 128, 4, 18, 'sky', 0],
  [-222, 40, 19, 102, 3.6, 17, 'sky', 0],
  [212, 60, 19, 112, 3.6, 17, 'sky', 0],
  // rock shelves over the canyon floor, with caverns beneath; two have a skylight above their crystal
  [-167, 47, 56, -72, 5, 13, 'shelf', 17],
  [171, -88, 54, -76, 5, 13, 'shelf', 17],
  [8, -204, 50, -80, 5, 12, 'shelf', 0],
];
/** What makes the outline of an island its own, and how far out it reaches at an angle. */
export const seedOf = (isle: number) => isle * 13.7 + 2.3;
export const shoreAt = (isle: number, a: number) => ISLANDS[isle][2] * (0.8 + 0.34 * fbm(Math.cos(a) * 1.5 + seedOf(isle), Math.sin(a) * 1.5 + seedOf(isle)));
/** The Sun Gate stands in the break in the volcano's rim at the back, seen over the crater from where you come home to, and clear of what
    rises out of the middle. */
export const SUN_GATE = { x: 0, y: 9, z: -94 } as const;
/** Where you come home to: high over the southern shore, looking across at every portal. */
export const PORCH = { x: -2, y: 40, z: 214, pitch: -0.12 } as const;
/** Where the ship hangs behind the start menu, how it is turned, and how far the view sways to each side, in radians. */
export const BERTH = { x: -2, y: 40, z: 214, yaw: -0.6, sway: 0.3 } as const;
/** The great rings at home: which island each stands in the middle of, and its size beside the Sun Gate. The first is the Sun Gate itself, which is only a
    gate. The others are the portals, in the order their worlds are won. Each stands higher than the one before, first on one side of the sky and then on the other. */
export const PORTALS: readonly { isle: number; size: number }[] = [
  { isle: 0, size: 1 },
  { isle: 5, size: 0.78 },
  { isle: 4, size: 0.78 },
  { isle: 15, size: 0.66 },
  { isle: 16, size: 0.66 },
  { isle: 12, size: 0.72 },
  { isle: 13, size: 0.95 },
];
/** Where a portal stands and the way it faces, which is to where you come in. The Sun Gate is none, and goes by its own place. */
export const facing = (door: number) => {
  const [x, z] = ISLANDS[PORTALS[door].isle],
    d = Math.hypot(PORCH.x - x, PORCH.z - z);
  return { x, z, nx: (PORCH.x - x) / d, nz: (PORCH.z - z) / d };
};
/** A place by a portal: `out` metres in front of it, or behind it if that is less than 0, and `side` to its right as you come at it. */
const by = (door: number, out: number, side = 0): readonly [x: number, z: number] => {
  const { x, z, nx, nz } = facing(door);
  return [x + nx * out + nz * side, z + nz * out - nx * side];
};
/** The obelisk at home that plays the tutorial again: the island it has to itself, at the back and in plain sight between two
    portals from where you come in, and how it is turned. */
export const PRIMER = { isle: 6, turn: 0.28 } as const;
/** Where Skyhenge is begun again from at home: it stands on the ground in the Sun Gate's own place, in the break at the back of the volcano's rim. `y` is the height you
    fly up to it at, and `size` makes it tall enough to be seen past the freed Dragon from where you come in. */
export const AGAIN = { x: SUN_GATE.x, y: 17, z: SUN_GATE.z, size: 1.6 } as const;
/** The forge, a great obelisk where ships are upgraded: in the middle of the island to the right of where you come in, and how much room it has. */
export const FORGE = { isle: 3, clear: 21 } as const;
/** The island of the ships, to the left of where you come in. The map is dealt with a smaller one there (`isle` in ISLANDS), which is thrown away,
    and this one stands in its place (moorings.ts): x and z of its middle, and its radius. It is laid out as an open fan, from a round floor at the front
    edge that you come in over: `foot` metres from the middle of the island. Every ship lies on a ray of that fan. */
export const FLEET = { isle: 2, x: -154, z: 107, R: 56, foot: 50, wall: 69 } as const;
const AXIS = (() => {
  const d = Math.hypot(FLEET.x - PORCH.x, FLEET.z - PORCH.z);
  return { x: (FLEET.x - PORCH.x) / d, z: (FLEET.z - PORCH.z) / d };
})();
/** A place on it: `deep` metres from the foot of the fan toward the back, `side` to the right as you come in. */
export const moored = (deep: number, side: number): readonly [x: number, z: number] => [
  FLEET.x + AXIS.x * (deep - FLEET.foot) - AXIS.z * side,
  FLEET.z + AXIS.z * (deep - FLEET.foot) + AXIS.x * side,
];
/** The other way round: how deep a place is and how far to the side. */
export const mooring = (x: number, z: number): readonly [deep: number, side: number] => {
  const dx = x - FLEET.x,
    dz = z - FLEET.z;
  return [dx * AXIS.x + dz * AXIS.z + FLEET.foot, dz * AXIS.x - dx * AXIS.z];
};
/** How something is turned that stands on the ray `a` and looks down it, at who comes in. */
export const downRay = (a: number) => Math.atan2(-AXIS.x, -AXIS.z) - a;
/** The angle from one ray to the next. */
export const RAY = 0.294;
/** The places for ships: how far out from the foot of the fan, on which ray, and which of the two levels. Six side by side in front, and five on the
    step behind, seen through the gaps between those, from the middle outward. A new ship takes the next one, so there is room for four more. */
export const BERTHS: readonly { r: number; a: number; row: 0 | 1 }[] = [
  ...[-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].map(k => ({ r: 60, a: k * RAY, row: 0 as const })),
  ...[0, -1, 1, -2, 2].map(k => ({ r: 78, a: k * RAY, row: 1 as const })),
];
/** How high a ship floats over the ground of its place. */
export const AFLOAT = 10.2;
/** The stone fliers that wake to be practised on: in the very middle of the back island on the right, which is theirs, and how they are turned. */
export const FLOCK = { isle: 7, turn: -0.25 } as const;
/** Where the freed Dragon's day begins: on the grass of the crater, beside the vent and behind the break in the rim, so that you see it over
    the ground from where you come home to. Written like the places after it. */
export const BED = [8, 25, -0.5, -0.7] as const;
/** Where it lies down to rest: level ground between the old stones, which way its body points, and how far round it curls its neck and
    tail, asleep: as far as the stones leave room for. No tree is planted there. Never on the island in front of where you come home to: that
    one is yours, and it would fill the view. */
export const LAIRS: readonly (readonly [x: number, z: number, yaw: number, curl: number])[] = [BED];
/** Open grass, kept as clear as if it did lie there: on that island, so that you see past it to home, and round the stone fliers. */
export const LAWNS: readonly (readonly [x: number, z: number, yaw: number])[] = [[-2, 170, 0.26], [103.3, -172.7, 2.62]];
/** Two empty islands that are not there. They hung in front of portals from where you come home to, and nothing in a run was on them. The rest of
    the map is dealt from the same numbers, so they are still made, and thrown away at the end. */
export const GONE: readonly number[] = [9, 14];
/** The speed rings: two ways round the volcano, an eighth of a turn from each ring to the next. The first starts low over the clouds in the south
    and climbs once and a half round to over the highest island; the second goes round and round the mountain's foot (`loop`). `at` is how far out
    each ring stands and how high. They rise, dip and swing in and out a little, so that a lap is something to fly, and every ring faces along the
    way from the one before it to the one after. `npm test -- rings` flies both and measures the room round them. */
export const LAPS: readonly { first: number; loop: boolean; at: readonly (readonly [r: number, y: number])[] }[] = [
  {
    first: Math.PI / 2,
    loop: false,
    at: [[136, 12], [130, 34], [136, 54], [133, 62], [138, 56], [132, 80], [137, 96], [131, 90], [138, 112], [132, 130], [135, 124], [138, 148], [137, 170]],
  },
  { first: 1.43 + Math.PI / 8, loop: true, at: [[134, -86], [133, -98], [133, -93], [136, -70], [132, -88], [133, -104], [136, -82], [135, -64]] },
];
/** Where ring `i` of a lap stands: x, y and z. */
export const onLap = ({ first, loop, at }: (typeof LAPS)[number], i: number) => {
  const n = at.length,
    k = loop ? (i + n) % n : i,
    a = first + (i * Math.PI) / 4;
  return [ISLANDS[0][0] + Math.cos(a) * at[k][0], at[k][1], ISLANDS[0][1] + Math.sin(a) * at[k][0]] as const;
};
/** From which ring to which there is a way to fly, along a lap. */
export const legsOf = ({ loop, at }: (typeof LAPS)[number]) => at.slice(loop ? 0 : 1).map((_, i) => [i, i + 1] as const);
/** Two more rings, each between a pair of islands in the sky: on from a crystal to the highest island, and from there to the bomb charge
    east of it. The gap west of it has a ring of the climb in it already, and a second one there stood 22 m from that. */
export const SPANS: readonly (readonly [number, number])[] = [
  [10, 13],
  [13, 11],
];
/** How far out from the middle of the canyon its rock reaches. All of it past this lies under the clouds, behind the walls. */
export const RIM_ROCK = 470;
/** The lands on the planet under home (planet.ts): the world each is, where it lies and how wide it is. Each lies about where its portal is, seen from
    the middle. Distances are in radii of the planet. The last world is not on it, and Starhenge is what lies over it. */
export const LAND: readonly { readonly id: string; readonly x: number; readonly z: number; readonly wide: number }[] = [
  { id: 'sandhenge', x: 0.055, z: -0.036, wide: 0.033 },
  { id: 'icehenge', x: 0.017, z: -0.062, wide: 0.025 },
  { id: 'wildhenge', x: -0.031, z: -0.05, wide: 0.025 },
  { id: 'stormhenge', x: -0.062, z: -0.02, wide: 0.026 },
];
/** Where Starhenge's world hangs in the sky of Skyhenge (afar.ts), and half of how wide its ring stands there, in radians. From there, home's planet lies straight the other way. */
export const AFAR: { readonly way: readonly [x: number, y: number, z: number]; readonly wide: number } = { way: [0.224, 0.284, -0.932], wide: 0.19 };
/** Pairs of islands with a way to fly between them, which the waterfalls stay out of. */
export const LINKS: readonly (readonly [number, number])[] = [
  [1, 2],
  [1, 3],
  [2, 4],
  [3, 5],
  [4, 6],
  [5, 7],
  [0, 6],
  [0, 5],
  [6, 8],
  [7, 8],
  // sky
  [14, 10],
  [9, 10],
  [10, 18],
  [9, 13],
  [10, 13],
  [13, 11],
  [13, 12],
  [15, 11],
  [16, 12],
];
/** The canyon's two rivers, as curves: one runs north to south, the other east to west. */
export const riverA = (z: number) => 70 * Math.sin(z * 0.0135 + 0.4) + 4;
export const riverB = (x: number) => -104 + 62 * Math.sin(x * 0.0125 + 1.1);
/** The canyon floor is one sea of lava, all round the volcano. These are its reaches, x and z of their middles: when it is hurt, the
    Dragon makes for another one. */
export const REACHES: readonly (readonly [x: number, z: number])[] = [
  [40, 190],
  [215, -125],
  [175, 165],
  [-110, 195],
  [-225, -60],
  [-60, -270],
];
/** What little dry ground there is out in it, for things that have to stand on something: x, z, radius. */
export const ISLETS: readonly (readonly [x: number, z: number, r: number])[] = [
  [-66, 108, 12],
  [214, 44, 10],
];
/** The Dragon's roosts: x, z, radius of the top, and its height over the lava. The only rock it lands on, each set where it has
    open lava all round to come in over, nothing low overhead, and a clear view of it from every side. The tall ones it climbs, and they are as
    tall as they can be with its head and the crystal behind it still under the clouds;
    the broad ones it lands on and crosses on foot. Between them there is always one a good distance from wherever you are. */
export const ROOSTS: readonly (readonly [x: number, z: number, r: number, tall: number])[] = [
  // tall
  [100, 182, 17, 43],
  [242, -28, 17.5, 43],
  [-218, -72, 17.5, 43],
  [-168, 172, 17, 43],
  [70, -266, 17, 43],
  // broad
  [160, 72, 25, 13],
  [-128, -214, 25, 14],
  [146, -186, 25, 13],
];
/** Stretches of the rivers that are kept clear to fly along: distance along river A (z) or river B (x). */
export const RUNS = { a: [186, 118, -190], b: [-205, 196] };
/** Where a run begins: over the southern end of river A. */
export const START_Z = 236;
/** The open lava in front of the tunnel's mouth where the dragon first shows itself, in chains. */
export const REVEAL = [34, 152] as const;
/** Where the lava tunnel opens in the south wall (cave.ts): the middle of the opening, and half its width and height. */
export const MOUTH = { x: 40, y: -115, z: 331, w: 18, h: 17 } as const;
/** How many of the crystals below are in the canyon, and so belong to the first half of a run. */
export const CANYON = 4;
/** x, z, guards, roam radius, under, and a fixed height for crystals that float free. */
export const CRYSTALS: readonly CrystalSpot[] = [
  // the canyon, in the order you meet them
  [-30, 132, 0, 8, -50, -100],
  [-167, 47, 2, 0, -88],
  [171, -88, 2, 0, -90],
  [8, -208, 0, 0, -50],
  // the islands and the sky
  [0, 38, 0, 0, 60],
  [150, 104, 0, 0, 60],
  [-198, -48, 3, 0, 90],
  [84, 42, 0, 0, 200],
  [-150, -114, 3, 0, 200],
  [0, -116, 3, 0, 200],
];
/** The portals stand sealed over a run as well, and three of the crystals, a charge, some barrels and a shell were dealt right where one of
    them is. A charge and a shell were dealt where the ships' island has its places now. These stand by it instead: crystals out in front of the ring they hold shut. The lists themselves stay as they are, because the
    rest of the map was dealt round them and every rock of it would move. By their place in each list. */
const ASIDE: Record<'crystals' | 'charges' | 'barrels' | 'shells', Readonly<Record<number, readonly [x: number, z: number]>>> = {
  crystals: { 6: by(2, 25), 8: by(5, 18.5), 9: by(6, 20.5) },
  charges: { 1: moored(0, 0), 5: by(4, 12) },
  barrels: { 5: by(5, -14, 9) },
  shells: { 1: moored(25, 30), 3: by(5, -14, -9) },
};
const moved = <T extends readonly [x: number, z: number, ...rest: unknown[]]>(list: readonly T[], to: Readonly<Record<number, readonly [x: number, z: number]>>) =>
  list.map((q, i): T => (to[i] ? ([...to[i], ...q.slice(2)] as unknown as T) : q));
/** Crystals with a Sentinel Drone on patrol. */
export const POSTS: readonly number[] = [1, 3, 5, 6, 8, 9];
/** Bomb charges: x, z, under, metres above that surface. The ruins are dealt out without looking at these, so `npm test -- placing`
    measures that each has 6 m of room, for its circling stones and for the ship. */
export const CHARGES: readonly (readonly [x: number, z: number, under: number, up: number])[] = [
  [-6, 184, 60, 9],
  [-147, 113, 90, 12],
  [114, -171, 100, 10],
  [-62, 62, 200, 9],
  [150, -112, 200, 9],
  [-92, -250, 200, 9],
  [209, 60, 200, 9],
  [-153, 23, -88, 12],
  [159, -62, -90, 12],
  [-8, -190, -90, 11],
  [54, 121, -50, 14],
];
/** What comes up out of the volcano through the shaft in the main island, and carries a ship from the lava to the highest islands: x, z,
    radius, top. At home it only just comes out of the crater (`low`): the way to the islands at the back runs right over it. */
export const DRAFT = { x: 0, z: -17, r: 18.5, top: 176, low: 12 } as const;
/** The five vents round the volcano, all on one bed of lava with it: x, z, radius, and how high the wind they turn into carries a ship.
    Each stands clear of the mountain's foot, the islands, the roosts and the ring of speed rings, and out of the line from where you come home to any portal. */
export const VENTS: readonly (readonly [x: number, z: number, r: number, top: number])[] = [
  [-90, 150, 10, 132],
  [194, 14, 10, 158],
  [-232, 2, 10, 128],
  [132, -248, 10, 146],
  [-56, -268, 10, 150],
];
/** The one of them right in front of the ships' island, and how high its wind goes at home: under whoever comes in, or it would carry off a ship that
    slows down there to choose. */
export const HUSHED = { vent: 0, top: 10 } as const;
/** Bare ground on the islands: x, z, radius. Nothing is built there. */
export const CLEARINGS: readonly (readonly [x: number, z: number, r: number])[] = [
  [-72, 132, 14],
  [100, 12, 14],
  [-172, 26, 14],
  [92, -100, 14],
  [-40, -232, 14],
];

/** Rune turrets: x, z, under, and the crystal that powers them. */
export const TURRETS: readonly (readonly [x: number, z: number, under: number, crystal: number])[] = [
  [-17, -196, -50, 3],
  [34, -220, -50, 3],
  [128, 122, 60, 5],
  [170, 94, 60, 5],
  [-214, -30, 90, 6],
  [-184, -68, 90, 6],
  [15, -98, 200, 9],
];
/** Clusters of ether barrels: x, z, under, how many. */
export const BARRELS: readonly (readonly [x: number, z: number, under: number, n: number])[] = [
  [17, 44, 60, 3],
  [162, 118, 60, 4],
  [-184, -36, 90, 4],
  [-14, -298, 90, 3],
  [96, 50, 200, 3],
  [-162, -106, 200, 3],
  [-12, -124, 200, 3],
  [-183, 63, -88, 4],
  [185, -74, -90, 4],
  [22, -196, -50, 4],
  [-66, 108, -50, 3],
];
/** Cracked shells with a bomb charge sealed inside: x, z, under. Each stands on level, dry rock. */
export const SHELLS: readonly (readonly [x: number, z: number, under: number])[] = [
  [-128, -192, 60],
  [-158, 90, 90],
  [204, -64, 90],
  [-148, -98, 200],
  [70, -240, 200],
  [-203, 59, -88],
  [167, -72, -90],
  [-2, -210, -90],
  [214, 44, -50],
];
/** Where the four of them really are. Whatever is put out in the world goes by these. */
export const PLACED = {
  crystals: moved(CRYSTALS, ASIDE.crystals),
  charges: moved(CHARGES, ASIDE.charges),
  barrels: moved(BARRELS, ASIDE.barrels),
  shells: moved(SHELLS, ASIDE.shells),
} as const;
/** The fox's own ground at home, on the furthest island, once it is free: where it sits, the ring it walks and the way it faces. */
export const DEN = { x: 0, y: 40, z: -282, r: 9, yaw: Math.PI } as const;
/** The rift it is caught in, on the grass in the middle of that island and inside its ring of stones: a ball `R` from the middle out, sunk so far that the fox
    in it stands on the ground. `yaw` is the way it paces to and fro in there, across the way you come from home. */
export const RIFT = { x: 0, y: 36, z: -282, yaw: -0.5, R: 11 } as const;
/** The way it leads you when it runs: x, z, about how high, and whether it may stop there and wait. Over the islands it keeps to the ground. It only
    stops on islands that are there at home, to one side of the portal on each, and on air where it gathers for the last leap. */
export const TRACK: readonly (readonly [x: number, z: number, y: number, stop: 0 | 1])[] = [
  [0, -282, 50, 0], // over the arches in one leap
  [24, -303, 55, 0],
  [60, -298, 56, 0],
  [80, -258, 54, 0],
  [86, -216, 53, 0],
  [112, -194, 52, 1], // past the back of the stone fliers
  [138, -168, 55, 0],
  [158, -124, 54, 0],
  [178, -84, 38, 0],
  [212, -44, 34, 1],
  [216, 4, 58, 0],
  [142, 0, 116, 0],
  [54, -66, 166, 0],
  [14, -93, 162, 1],
  [-40, -76, 166, 0],
  [-122, -90, 154, 0],
  [-138, -96, 150, 1],
  [-172, -76, 122, 0],
  [-184, -20, 50, 0],
  [-214, -26, 47, 1],
  [-214, -86, 56, 0],
  [-160, -180, 80, 0],
  [-34, -244, 74, 1], // over its own island again, with the back of it in view
];
/** Where it tears the air open, at the back of its own island: a ball `R` from the middle out, resting on the grass, and `clear` metres round it with nothing standing there. */
export const CRACK = { x: 0, y: 40.5, z: -304, R: 15, isle: 8, clear: 10 } as const;

/* ---- the fox's wood ---- */
/** Where it is: the middle of the clearing, how far out you can fly, and between which heights. */
export const WOOD = { x: 0, y: 58, z: -2400, wall: 168, low: 15, lid: 178, clearing: 45 } as const;
/** Where you come in, over the edge, with the clearing ahead and the moon behind it. */
export const EDGE = { x: 78, y: 26, z: 116, yaw: Math.atan2(78, 116) } as const;
