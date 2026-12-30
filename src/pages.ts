/* SKYHENGE GUARDIANS / pages.ts
   One page for each world, which fills in as it is played: its boss, its ship, its skin and its secrets. `SHEETS` says what is on them,
   `WorldPages` draws them, on the main menu and in the collection. What isn't found yet is a dark shape that tells what kind of thing it is
   and nothing more, and a world that isn't open yet has no name. */
import { BOSS, CHASSIS_CONFIGS, fmtTime } from './config';
import { LEVELS, WAY, shipsIn, skinsIn, wonIn } from './progress';
import type { Won } from './progress';
import type { ChassisId, FindId, LevelId, SaveSlot, Skin } from './types';

/** What a win comes to, for the card that is up for a few seconds after it. */
export interface Win {
  readonly score: number;
  readonly gains: { readonly glyph: Element; readonly text: string }[];
}

const drawing = (d: string) => {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'svg'),
    p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  g.setAttribute('viewBox', '0 0 48 40');
  g.setAttribute('aria-hidden', 'true');
  g.setAttribute('class', 'glyph');
  p.setAttribute('d', d);
  p.setAttribute('fill-rule', 'evenodd');
  g.append(p);
  return g;
};
/** The drawing of a ship, or of its skin. */
export const glyphOf = (ship: ChassisId, skin: Skin = 'craft') => drawing(CHASSIS_CONFIGS[ship].glyph[skin]);

/** The same half drawn on both sides of the middle. */
const pair = (half: (x: (n: number) => number) => string) => half(n => 24 - n) + half(n => 24 + n);
const hoop = (y: number, rx: number, ry: number) =>
  [[rx, ry], [rx - 3, ry - 1.9]].map(([a, b]) => `M${24 - a} ${y}A${a} ${b} 0 0 1 ${24 + a} ${y}A${a} ${b} 0 0 1 ${24 - a} ${y}Z`).join('');
const ART = {
  // each face from the front
  dragon:
    'M24 11L28 13C31 11 36 9 37 2C41 10 38 16 32 18L34 23L29.500 27L28 35L24 39L20 35L18.500 27L14 23L16 18C10 16 7 10 11 2C12 9 17 11 20 13Z' +
    pair(x => `M${x(8)} 20L${x(3.2)} 23L${x(4)} 25Z`),
  titan: 'M20 1L24 5L28 1V8L38 5V21L32 33L24 39L16 33L10 21V5L20 8ZM21 26H27V29H21Z' + pair(x => `M${x(10)} 15L${x(3)} 18V21L${x(9)} 20Z`),
  scorpion:
    'M24 11L28 14L30 21L27 27H21L18 21L20 14ZM22 28.500H26L30 33H34L37 30L35 25L41 29L38 37H28L22 32Z' +
    pair(x => `M${x(5.5)} 15L${x(13)} 14L${x(17)} 9L${x(16)} 2L${x(12.5)} 7L${x(10)} 3L${x(8.5)} 9L${x(10.5)} 11.500L${x(5)} 12Z`) +
    pair(x => `M${x(7)} 18.500L${x(17)} 18L${x(20)} 24L${x(15.5)} 20.500L${x(7.5)} 21Z`) +
    pair(x => `M${x(7)} 23L${x(14)} 24.500L${x(17)} 31L${x(12.5)} 27L${x(6)} 25.500Z`),
  fox: 'M7 2L19 11H29L41 2L39 18L32 28L24 38L16 28L9 18Z' + pair(x => `M${x(10)} 18L${x(4)} 22L${x(8)} 22.500Z`),
  // down into the mountain and out of its door
  crater: 'M3 38L16 13L20 17H28L32 13L45 38H29V31A5 5 0 0 0 19 31V38ZM24 13L20 2L24 4.500L28 2Z',
  climb: hoop(8, 10, 4.6) + hoop(19.5, 15, 5.4) + hoop(32, 20, 6.2),
  well: 'M24 1C27 7 32 12 32 17A8 8 0 0 1 16 17C16 12 21 7 24 1ZM6 27H42V31H39L36 39H12L9 31H6Z',
  sleeper: 'M4 15Q24 31 44 15L42.500 20.500L45 25L41.500 27L38.500 23.500L33 26L34 31L30 32L28.500 27.500H19.500L18 32L14 31L15 26L9.500 23.500L6.500 27L3 25L5.500 20.500Z',
  // the old ship, cracked through
  racer: 'M22 2H26L29 17L46 27V31L29 28L31 36L24 33L17 36L19 28L2 31V27L19 17ZM25 6L22 14L26 18L22 25L24 31L25.500 25L29 18L25 13Z',
};

interface Piece {
  readonly kind: 'Boss' | 'Ship' | 'Skin' | 'Secret';
  readonly name: string;
  readonly art: string;
  /** How many there are, for something that comes in parts. It is lit from the first on, and found with the last. */
  readonly of?: number;
  readonly got: (w: Won, ships: readonly ChassisId[], skins: readonly ChassisId[]) => number | boolean;
}
const boss = (name: string, art: string, got: Piece['got']): Piece => ({ kind: 'Boss', name, art, got }),
  prizes = (k: ChassisId): Piece[] => [
    { kind: 'Ship', name: CHASSIS_CONFIGS[k].name, art: CHASSIS_CONFIGS[k].glyph.craft, got: (_, ships) => ships.includes(k) },
    { kind: 'Skin', name: CHASSIS_CONFIGS[k].relic, art: CHASSIS_CONFIGS[k].glyph.relic, got: (_, __, skins) => skins.includes(k) },
  ],
  secret = (name: string, art: string, id: FindId): Piece => ({ kind: 'Secret', name, art, got: w => w.found.includes(id) }),
  /** The wells of the free desert, as many as wells.ts has. That file only loads with its world. */
  WELLS = 5;
/** What there is to find in each world. A new world gets a line here, and a secret of its own a name in `FindId`. */
const SHEETS: Readonly<Record<LevelId, readonly Piece[]>> = {
  skyhenge: [
    boss(BOSS.keeper, ART.dragon, w => w.found.includes('dragon') || w.beaten.includes('skyhenge')),
    boss(BOSS.warden, ART.titan, w => w.beaten.includes('skyhenge')),
    ...prizes('interceptor'),
    secret('Crater dive', ART.crater, 'crater'),
    secret('Ring climb', ART.climb, 'climb'),
  ],
  sandhenge: [
    boss(BOSS.scorpion, ART.scorpion, w => w.beaten.includes('sandhenge')),
    ...prizes('dragonfly'),
    { kind: 'Secret', name: 'Old wells', art: ART.well, of: WELLS, got: w => w.wells?.length ?? 0 },
    secret('Sleeping racer', ART.sleeper, 'sleeper'),
    secret('Stone ship', ART.racer, 'racer'),
  ],
  foxwood: [boss(CHASSIS_CONFIGS.shard.relic, ART.fox, w => w.beaten.includes('foxwood')), ...prizes('shard')],
};

interface Tile {
  readonly piece: Piece;
  /** How much of it has been found, of `piece.of` or of 1. */
  readonly n: number;
}
interface Sheet {
  readonly id: LevelId;
  readonly open: boolean;
  readonly name: string;
  readonly tiles: readonly Tile[];
  readonly found: number;
  /** The fastest race won there. */
  readonly race?: number;
}
/** The pages of a save. One off the way through the worlds is a secret until it has been won. */
export const sheetsIn = (n: SaveSlot, skins = skinsIn(n)): Sheet[] => {
  const won = wonIn(n),
    ships = shipsIn(n);
  return LEVELS.filter(l => !l.aside || won.beaten.includes(l.id)).map(({ id }) => {
    const i = WAY.findIndex(l => l.id === id),
      open = i < 1 || won.beaten.includes(id) || won.beaten.includes(WAY[i - 1].id),
      tiles = SHEETS[id].map(piece => ({ piece, n: Number(piece.got(won, ships, skins)) }));
    return {
      id,
      open,
      name: open ? id[0].toUpperCase() + id.slice(1) : 'Locked',
      tiles,
      found: tiles.filter(t => t.n >= (t.piece.of ?? 1)).length,
      race: id === 'sandhenge' ? won.race : undefined,
    };
  });
};
/** How much of a save's pages is filled in. */
export const tally = (n: SaveSlot) => {
  const all = sheetsIn(n);
  return `${all.reduce((a, s) => a + s.found, 0)} of ${all.reduce((a, s) => a + s.tiles.length, 0)} found`;
};

const make = (tag: string, text = '', cls = '') => {
  const e = document.createElement(tag);
  e.textContent = text;
  if (cls) e.className = cls;
  return e;
};
/** Draws the pages into `box`. Where there is room they stand one above the other; where there isn't, a row of tabs shows one at a time.
    style.css decides which. */
export class WorldPages {
  private shown: LevelId | null = null;

  constructor(private readonly box: HTMLElement) {}
  /** `skins` are those of the save in use, which a browser that blocks storage can't be asked for. */
  draw(n: SaveSlot, skins: readonly ChassisId[]) {
    const all = sheetsIn(n, skins),
      row = make('div', '', 'tabs');
    row.setAttribute('role', 'tablist');
    row.setAttribute('aria-label', 'Worlds');
    row.append(
      ...all.map(s => {
        const t = make('button', s.name);
        t.dataset.k = s.id;
        t.setAttribute('role', 'tab');
        t.onclick = () => this.show(s.id);
        return t;
      }),
    );
    this.box.replaceChildren(row, ...all.map(s => this.sheet(s)));
    // it opens on the world that is being played
    if (!all.some(s => s.id === this.shown && s.open)) this.shown = null;
    this.show(this.shown ?? all.filter(s => s.open && WAY.some(l => l.id === s.id)).at(-1)!.id);
  }
  private show(id: LevelId) {
    this.shown = id;
    for (const t of this.box.querySelectorAll<HTMLElement>('.tabs button')) t.setAttribute('aria-selected', String(t.dataset.k === id));
    for (const s of this.box.querySelectorAll('section')) s.classList.toggle('on', s.dataset.k === id);
  }
  private sheet({ id, open, name, tiles, found, race }: Sheet) {
    const e = make('section'),
      list = make('ul'),
      foot = make('p');
    e.dataset.k = id;
    e.classList.toggle('locked', !open);
    list.append(...tiles.map(t => this.tile(t)));
    foot.append(make('span', `${found} of ${tiles.length} found`));
    if (race) foot.append(make('span', `Best race ${fmtTime(race)}`));
    e.append(make('h3', name), list, foot);
    return e;
  }
  private tile({ piece: { kind, name, art, of }, n }: Tile) {
    const e = make('li', '', n ? 'got' : ''),
      say = make('span');
    if (!n) say.append(make('small', kind));
    else {
      say.append(make('b', name));
      if (of) {
        const pips = make('i');
        pips.append(...Array.from({ length: of }, (_, i) => make('u', '', i < n ? 'on' : '')));
        say.append(pips);
        e.setAttribute('aria-label', `${name}, ${n} of ${of}`);
      } else say.append(make('small', kind));
    }
    e.append(n ? drawing(art) : make('em'), say);
    return e;
  }
}
