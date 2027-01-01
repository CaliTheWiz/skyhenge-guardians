/* SKYHENGE GUARDIANS / carvings.ts
   What is cut into the stones, by place. Capital letters and spaces only. Many lines are fitted to the stones that hold them, one rune to a stone, so
   the length counts: where that is so it says how long a line may be. Nothing may be cut anywhere that isn't a line from here. */
import type { Vista } from './vistas';

/** The tall stones: a word on each of the four sides, read to the right, so four words to a stone. Short ones on the main island, where the stones are low. */
export const TALL = {
  low: ['THE SKY IS HOME', 'LOOK UP FLY HIGH', 'WE KEEP THE LIGHT', 'YOU ARE NOT ALONE', 'REST HERE A WHILE', 'ALL WINDS LEAD HOME', 'KIND HANDS CUT US'],
  high: ['THE DRAGON FLEW HERE', 'THE STARS KNOW YOU', 'CLOUDS ARE OLD FRIENDS', 'THE SUN COMES FIRST', 'WE STAND AS ONE', 'SING AND WE LISTEN', 'THE WIND TELLS TALES', 'EVERY ISLAND IS HOME'],
  deep: ['FIRE MADE THIS PLACE', 'THE DRAGON RESTS NEAR', 'LAVA REMEMBERS THE SUN', 'WE STOOD BEFORE FIRE', 'WARM STONES SLEEP WELL', 'THE CHAINS WILL BREAK', 'ABOVE US IS SKY', 'GUARD THE LITTLE ONES', 'EVEN FIRE CAN REST'],
} as const;
/** The Dragon's roosts: round the top, and round the lip. */
export const ROOST = { top: 'REST GREAT DRAGON', edge: 'HERE THE SKY DRAGON RESTS AND WATCHES OVER US ALL' } as const;
/** The kerb round the shaft: a word to each of fifteen stones, in three runs of five. */
export const SHAFT = 'WHO RIDES THIS WIND WILL SEE THE TOP OF THE WORLD AND COME HOME SAFE';
/** The great rings: down the left side, and up the right. Their feet stand in the ground, so a word may be 7 long at the Sun Gate and 6 at a portal. */
export const GATE = ['THE SUN', 'IS HOME'] as const;
export const DOORS: Readonly<Record<Vista, readonly [string, string]>> = {
  sand: ['DUNES', 'DREAM'],
  star: ['STARS', 'LISTEN'],
  ice: ['STILL', 'BRIGHT'],
  wild: ['TREES', 'SING'],
  storm: ['STORMS', 'PASS'],
  end: ['DAWN', 'COMES'],
  wood: ['', ''],
  home: ['', ''],
};
/** The ring that leads home from every world: a rune to a stone, 21 round, the last left blank. */
export const HOMEWARD = 'THE WAY HOME IS OPEN ';
/** What stands round that ring, a piece of home in another world: round its floor, one rune to a stone's width; four words down the obelisks; and both sides of the gates. */
export const ALTAR = { floor: 'ALL SKIES LEAD HOME LITTLE GUARDIAN ', tall: 'HOME KEEPS YOUR LIGHT', gate: ['COME HOME', 'FLY FREE'] } as const;
/** The rings in the tunnel behind a portal: 20 runes round, with the gap at the end. */
export const PASSAGE = 'SAFE ROADS GUARDIAN ';
/** Speed rings: 3, 2, 3 and 3 runes. */
export const RING = 'AIR IS OUR SEA';
/** The lava tunnel's arches from the vault to the mouth, 13 runes at the most, and the arch that the canyon sees. */
export const ARCHES = [
  'YOU ARE AWAKE',
  'WE KEPT WATCH',
  'ALL THIS TIME',
  'THE DARK IS',
  'WARM AND KIND',
  'FOLLOW THE',
  'RIVER OF FIRE',
  'DO NOT HURRY',
  'LEARN TO TURN',
  'LEARN TO RISE',
  'STONE BREAKS',
  'YOU WILL NOT',
  'OUR HANDS CUT',
  'THIS OLD ROAD',
  'OUR SONGS ARE',
  'STILL IN IT',
  'ABOVE YOU IS',
  'A WIDE SKY',
  'AND A FRIEND',
  'WHO WAITS',
  'BE BRAVE NOW',
  'BE KIND TOO',
  'NOT FAR NOW',
  'LIGHT IS NEAR',
  'GO WITH LOVE',
] as const;
export const MOUTHS = { out: 'THE SKY WAITS', back: 'HOME IS BELOW' } as const;
/** The stand of the shell in the tunnel: 8 round it. */
export const SHELL = 'OPEN ME ';
/** The hoops up the volcano's throat, from its door to the crater: 20 stones each, and the stones that fell are the gaps. */
export const THROAT = ['UP THROUGH THE DARK ', 'FOLLOW THE WARM AIR ', 'THE DRAGON FLEW OUT ', 'LOOK THERE IS LIGHT '] as const;
/** The arch round the volcano's door: 26. */
export const DEN = 'THE MOUNTAIN HAS A HEART';
/** The great stones on the volcano's rim: one of five runes out to the sky and one in to the crater. The broken ones have two. */
export const RIM = [['WATCH', 'BEGIN'], ['GUARD', 'DREAM'], ['LIGHT', 'EMBER'], ['PEACE', 'TRUST'], ['BRAVE', 'ALIVE'], ['CLOUD', 'AWAKE'], ['STARS', 'FLAME'], ['STONE', 'HEART']] as const;
export const STUMPS = [['WE', 'GO'], ['UP', 'ON'], ['IN', 'US']] as const;
/** The collars of the vents: ten blocks, a word to each. */
export const VENTS = [
  'THE FIRE BELOW LIFTS ALL WHO ARE BRAVE AND KIND',
  'OPEN YOUR WINGS AND LET THE WARM AIR CARRY YOU',
  'THE ONE IN CHAINS WILL RISE AND FLY WITH US',
  'FIRE IS OLDER THAN STONE AND WARM AS A FRIEND',
  'WHEN THE DRAGON IS FREE THE WIND WILL WAKE AGAIN',
] as const;
/** At home. The tutorial's obelisk has four runes to a side, the forge six, its guard stones four to a side. */
export const PRIMER = ['BACK', 'INTO', 'WARM', 'DARK'] as const;
export const FORGE = {
  front: ['STRONG', 'WINGS '],
  back: ['STEADY', 'HEART '],
  sides: ['SHAPED', 'BY SKY'],
  /** The floor, eight runes from the front and eight from behind. */
  floor: ['MADE NEW', 'BE BRAVE'],
  guards: [['HOLD', 'FAST'], ['FLY', 'TRUE'], ['REST', 'WELL'], ['COME', 'BACK']],
  /** What circles it, one rune to each: three for a ship with three, and all of it for one with four. */
  round: 'KIND',
} as const;
/** The stones round the shard that begins Skyhenge again, left to right as you face them from the front and from behind. */
export const ENCORE = { front: ['ONCE', 'MORE', 'WITH', 'LOVE'], back: ['EVEN', 'LONG', 'DARK', 'ENDS'] } as const;
/** The columns the stone fliers sleep on, read to the right round them. */
export const FLOCK = ['WE', 'DREAM', 'TOO'] as const;
/** The ships' island: the sun in its floor (9 round), the wall behind the ships, the six piers from in front and from behind, and the old
    stones at the back, read across from the single one on the left: go far, the wind will bring you home. */
export const FLEET = { floor: 'FLY HOME ', wall: ['SWIFT', 'WINGS', 'REST', 'HERE', 'UNTIL', 'DAWN'], piers: ['WINGED', 'FRIEND'], gates: [['FAR', 'THE'], ['WIND', 'WILL'], ['BRING', 'YOU']], lone: ['GO', 'HOME'] } as const;
/** The five tablets round a bomb charge, three runes each. */
export const CHARGE = ['SEE', 'THE', 'SUN', 'AND', 'FLY'] as const;
/** The Void Titan's wheel: five to each quarter. */
export const WHEEL = ['EVERY', 'NIGHT', 'MUST', 'END'] as const;
/** The ring of stones in the view through each portal: a word to each of its uprights, six runes at the most, round again when it runs out. */
export const HENGES = 'EVERY WORLD HAS A RING OF STONE AND EVERY RING IS A DOOR FOR A FRIEND';
/** Down each side of the Sky Dragon, from the neck back. */
export const SCALES = 'KEEPER OF THE SKY ';
/** The wheel on the ground where fire will fall: 8 round. */
export const FALLS = 'MOVE ON ';
/** The stones round the fox's clearing, four runes at the most to each. */
export const CLEARING = ['YOU', 'FOUND', 'THE', 'WAY', 'SO', 'COME', 'AND', 'PLAY'] as const;
/** Among the stars. A ring that is flown through has nine stones from the gap at its top on and six from the other gap, a word of four at the most to each.
    A gateway has two words over the way and two down each post, a standing stone a word down each side, and the stones round the cracked world a line on the
    side toward it and one on each edge. Round the hidden court, seven words up to the gap at the top and six down from it, and from behind two and three. */
export const STARS = {
  ring: ['NO ONE IS LOST WHO CAN SEE THE SUN', 'THE DARK IS FULL OF SUNS'],
  gate: [['FLY', 'FREE', 'EVERY', 'DOOR', 'OPENS', 'TWICE'], ['COME', 'BACK', 'WHO', 'LEFT', 'IS', 'LOVED']],
  stone: ['LITTLE', 'WORLDS', 'SHINE', 'TOO'],
  kerb: { inner: 'STILL A WORLD', edge: 'WE HOLD HANDS' },
  court: ['THE SUN HID ITS BEST FRIEND HERE', 'UNTIL YOU CAME TO THE DOOR', 'LOOK BACK', 'YOU FLEW FAR'],
  pillars: [['LIGHT', 'MADE', 'THE', 'SHADOW'], ['SHADOW', 'LOVES', 'THE', 'LIGHT']],
  /** The rings about the light inside the great world, from the smallest out: 22, 28 and 34 round, give or take. */
  heart: ['I SLEPT UNDER THE STORM', 'EVERY WORLD HAS A LIGHT IN IT', 'THE WHALE SINGS AND I AM AWAKE NOW'],
  /** The stone in the comet: three rows round it, 22, 27 and 22 with the gap at the end, and the lights in its tail, six to a word. */
  comet: ['I WAS A STAR LONG AGO ', 'ALL THAT SHINES COMES HOME ', 'WISH WELL AND FLY FAR '],
  wishes: ['FRIEND', 'THANKS', 'SHINE ', 'WANDER', 'BRIGHT', 'FOLLOW'],
} as const;
/** In gold down either flank of the creatures that are too large for anything smaller. */
export const BEASTS = { whale: 'STARS SLEEP IN ME' } as const;
/** Hulls: the drive stones, the lids on the upgraded Arrow's blades, left and right, the Spark's flanks and vanes, the Hammer's faces, the Needle's wings, the hawk's spine and the turtle's shell. */
export const HULLS = { drive: 'FLIGHT', lids: ['OUR', 'SKY'], flanks: ['ZIP', 'ZAP'], vanes: 'DART', hammer: ['HI', 'GO'], needle: 'FLIT', spine: ['SOAR', 'HIGH'], shell: 'HOLD FAST' } as const;
/** Under the lava. Round the great room from the left, between its ribs: 8, 10 and 8 at the most, and the same again past the door. */
export const NEST = ['THE HAWK', 'LOVES FIRE', 'AND SKY', 'FLY WITH', 'US AND SEE', 'THE SUN'] as const;
/** The five slabs that hang in each dead end. */
export const DEAD_ENDS = ['FOUND', 'LUCKY', 'EMBER', 'SHINE', 'MAGMA', 'GUEST'] as const;
/** Sandhenge. Down the four sides of the tall stones that show the way, a word to a side and eight runes at the most. */
export const WAYSTONES = ['FOLLOW THE GOLDEN WIND', 'WATER SLEEPS BELOW US', 'THE DUNES REMEMBER RAIN', 'RACE FAIR FLY FAR', 'EVERY ROAD FINDS SHADE', 'THE SCORPION IS KIND', 'SAND WAS ONCE STONE', 'GOLD WINGS LOVE DAWN', 'REST IN OUR SHADE'] as const;
/** The posts of its arches, left and right, on the near face and on the far one: three runes down each. Those of a sunk one show their top two. */
export const POSTS = { whole: [['FLY', 'FAR'], ['ALL', 'ONE']], sunk: [['GO', 'ON'], ['WE', 'DO']] } as const;
/** Down each side of a narrow way in a wall: four. */
export const SLIT = ['SLIP', 'PAST'] as const;
/** Over the steps the crowd sat on: seven at the most, end to end. */
export const LINTELS = ['WELCOME', 'GO WELL', 'BE KIND', 'ONE SKY'] as const;
/** Over the doors of old houses in the walls: seven at the most. */
export const SHOPS = ['BREAD', 'STORIES', 'FRIENDS', 'LAMPS', 'MUSIC'] as const;
/** The way through the mesa: its door, six down the left and five down the right, its two leaves, three to each half over and under the sun, and three on
    every rib of the hall. */
export const HALL = { door: ['ALWAYS', 'OPEN'], leaves: ['BE OUR', 'FRIEND'], ribs: ['THE', 'WAY', 'OUT', 'HAS', 'THE', 'SUN'] } as const;
/** The arch of the finish: nine from the left foot over the top to the right one, on the near face and on the far one. A sun covers the fifth. Of the ruin only
    that half stands that is on the left from the near side. */
export const FINISH = { whole: ['WELL DONE', 'REST HERE'], ruin: ['DREAM    ', '     DAWN'] } as const;
/** The pylons at the start, left and right, on the near face and on the far one: five down each. */
export const ENTRANCE = [['READY', 'WINGS'], ['GREAT', 'HEART']] as const;
/** Its six towers as they are seen from the near side and from the far one: 3, 5, 7, 7, 5 and 3 runes at the most. In the ruin 1, 3, 5, 2, 2 and none show, and
    from the far side none, 2, 2, 5, 3 and 1. */
export const APPROACH = {
  whole: [['YOU', 'RACED', 'BRAVELY', 'WELCOME', 'HOME', 'NOW'], ['THE', 'DUNES', 'SING', 'FOREVER', 'FOR', 'YOU']],
  ruin: [['A', 'NEW', 'DAWN', 'IS', 'UP', ''], ['', 'IT', 'IS', 'CALM', 'NOW', '']],
} as const;
/** The two sides of a guardian's throne, and the backs of those that are deep in the sand: five at the most. */
export const THRONES = { sides: ['HOPE', 'REST'], backs: ['PEACE', 'DREAM', 'WATER', 'SHADE'] } as const;
/** The marker stones along the old road over that sea, down both sides of each. */
export const ICE_ROAD = ['FOLLOW THE TIDE', 'KEEP THE SEA', 'SLEEP LITTLE REEF', 'SHELLS REMEMBER', 'THE SUN IS NEAR', 'BREATHE SLOW', 'ALL WATERS MEET', 'SOFT STEPS', 'MIND THE ARMS', 'WARM DAYS COME BACK', 'THE RING IS OPEN'] as const;
/** The ring of stones on the frozen sea: a word down each leg, both sides of each stone that lies across, 14 runes at the most there. */
export const ICE_RING = {
  legs: ['THE TIDE KNOWS THE WAY', 'SALT AND LIGHT AND HOME', 'DEEP WATER IS WARM', 'THE REEF ONLY SLEEPS', 'GENTLE ARMS KEEP US', 'WAIT FOR THE SUN'],
  tops: ['THE SUN RISES', 'ICE IS WATER', 'SPRING COMES', 'WE HOLD THE SEA', 'THE REEF WAKES', 'LIGHT FINDS US', 'ALL ICE MELTS'],
} as const;
