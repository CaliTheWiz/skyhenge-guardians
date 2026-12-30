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
};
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
/** The ships' island: the sun in its floor (9 round), the wall behind the ships, the six piers from in front and from behind, and the two great wings. */
export const FLEET = { floor: 'FLY HOME ', wall: ['SWIFT', 'WINGS', 'REST', 'HERE', 'UNTIL', 'DAWN'], piers: ['WINGED', 'FRIEND'], wings: [['ALL', 'FLY'], ['ONE', 'SKY']] } as const;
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
} as const;
/** Hulls: the drive stones, the Spark's flanks and vanes, the Hammer's faces, the Needle's wings, the hawk's spine and the turtle's shell. */
export const HULLS = { drive: 'FLIGHT', flanks: ['ZIP', 'ZAP'], vanes: 'DART', hammer: ['HI', 'GO'], needle: 'FLIT', spine: ['SOAR', 'HIGH'], shell: 'HOLD FAST' } as const;
