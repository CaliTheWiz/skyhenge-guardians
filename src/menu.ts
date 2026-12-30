/* SKYHENGE GUARDIANS / menu.ts
   The start menu: tap to start, the main menu, choosing a ship for a new game or a loaded save, what has been won, settings
   and credits. Every page lies over the same scene and leaves an empty box, .view, where the ship is shown. */
import { BOSS, CHASSIS_CONFIGS, CHASSIS_IDS, fmtTime } from './config';
import { BoardPanel } from './leaderboard';
import { FIRST, aside, beginSave, dropSave, inUse, opensAll, shipsIn, starters, wonIn, levelOf, skinTask } from './progress';
import { SLOTS, canSave, cleanLabel, keepName, keepShip, nameOf, resting, saveCard, saveSlot } from './saves';
import { SkinLocker } from './skins';
import { STATE } from './state';
import type { ChassisId, LandSave, RunSave, SaveSlot, Skin } from './types';
import type { GameManager } from './main';

export type Page = 'tap' | 'main' | 'hangar' | 'saves' | 'ask' | 'name' | 'style' | 'collection' | 'settings' | 'credits';
type Tab = 'options' | 'controls' | 'times' | 'ships' | 'skins';
type Way = readonly [x: number, y: number];

const el = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const e = document.getElementById(id);
  if (!e) throw new Error(`Missing element #${id}`);
  return e as T;
};
const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
const make = (tag: string, text = '', cls = '') => {
  const e = document.createElement(tag);
  e.textContent = text;
  if (cls) e.className = cls;
  return e;
};
const drawing = (box: string, d: string, cls = '') => {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'svg'),
    p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  g.setAttribute('viewBox', box);
  g.setAttribute('aria-hidden', 'true');
  if (cls) g.setAttribute('class', cls);
  p.setAttribute('d', d);
  p.setAttribute('fill-rule', 'evenodd');
  g.append(p);
  return g;
};
/** A bin, for deleting. */
const BIN = 'M6 2H10V3.5H14V5H2V3.5H6ZM3.5 6H12.5L11.8 14.5H4.2Z';
/** Stands in for the drawing of a ship or a skin that is still to be won. */
const UNKNOWN = 'M16.5 13.5A7.5 7.5 0 1 1 27.5 20C25 21.4 24 23 24 26.5M24 33V33.6';
const glyph = (k: ChassisId, skin: Skin) => drawing('0 0 48 40', CHASSIS_CONFIGS[k].glyph[skin], 'glyph'),
  padlock = () => drawing('0 0 16 16', 'M4.5 7V5a3.5 3.5 0 0 1 7 0V7H13V14H3V7ZM6 7H10V5a2 2 0 0 0-4 0Z', 'lock');
const ARROWS: Readonly<Record<string, Way>> = {
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
};

/** Every ship but those won off the way that aren't in `own`. Such a ship is a secret: nothing on the menu shows it, names it or counts it. */
const known = (own: readonly ChassisId[]) => CHASSIS_IDS.filter(k => !aside(k) || own.includes(k));
/** Where a kept run is, in a few words. */
export const placeOf = ({ at }: RunSave | LandSave) =>
  at === 'crystals' ? 'At the void crystals' : at === 'chase' ? `After the ${BOSS.scorpion}` : at === 'den' ? `At the ${BOSS.scorpion}` :
  at === 'keeper' ? `At the ${BOSS.keeper}` : at === 'warden' ? `At the ${BOSS.warden}` : at === 'canyon' ? 'In the lava canyon' : 'On the sky islands';

export class Menu {
  page: Page = 'tap';
  /** The save whose ships are on show, and whether it is about to begin. */
  slot: SaveSlot = saveSlot();
  fresh = false;
  /** The saves are up to choose one to replace, not one to load. */
  private replacing = false;
  /** What the player is being asked about: deleting a save, or putting a new game over it. */
  private deleting = false;
  /** The name for a save that has not begun. */
  private naming = '';
  /** The button that led to each page, to come back to. */
  private readonly via = new Map<Page, HTMLElement>();
  private readonly root = el('title');

  constructor(private readonly game: GameManager) {
    const g = game,
      on = (id: string, fn: () => void) => g.listenTo(el(id), 'click', fn);
    g.listenTo(this.root, 'click', e => {
      if (this.page === 'tap' && !g.stand.wasDrag(e)) this.begin();
    });
    for (const b of all('#title .back')) g.listenTo(b, 'click', () => this.back());
    on('goOn', () => (resting() ? g.pickUp() : g.goHome()));
    on('newGame', () => this.newGame());
    on('loadGame', () => ((this.replacing = false), this.open('saves')));
    on('style', () => this.open('style'));
    on('styleDone', () => this.back());
    on('collection', () => this.open('collection'));
    on('settings', () => this.open('settings'));
    on('learn', () => g.learn());
    on('credits', () => this.open('credits'));
    on('askNo', () => this.back());
    on('askYes', () => (this.deleting ? this.drop() : this.hangar(this.slot, true)));
    on('rename', () => this.open('name'));
    on('nameNo', () => this.back());
    const field = el<HTMLInputElement>('saveName');
    g.listenTo(field, 'input', () => {
      const at = field.selectionStart,
        text = cleanLabel(field.value);
      if (text === field.value) return;
      field.value = text;
      field.setSelectionRange(at, at);
    });
    // the field keeps every key to itself, so the way back is listened for here
    g.listenTo(field, 'keydown', e => (e as KeyboardEvent).code === 'Escape' && this.back());
    g.listenTo(el('nameForm'), 'submit', e => (e.preventDefault(), this.rename(field.value)));
    on('launch', () => this.launch());
    on('over', () => this.other());
    on('toForge', () => g.openForge());
    on('skinCraft', () => this.wear('craft'));
    on('skinRelic', () => this.wear('relic'));
    for (const t of all('#title [aria-controls]')) g.listenTo(t, 'click', () => this.turn(t.dataset.k as Tab));
    for (const row of all('.ships')) row.append(...CHASSIS_IDS.map(k => this.shipButton(k)));
    el('skinList').append(...CHASSIS_IDS.map(k => this.skinButton(k)));
    new BoardPanel(g.board, el('board'));
    new BoardPanel(g.board, el('tTimes'));
    this.turn('ships');
    this.turn('options');
  }

  /* ---------- turning pages ---------- */
  open(page: Page, focus: HTMLElement | null = null) {
    const from = document.activeElement;
    if (from instanceof HTMLElement && from.closest('.page') && !focus) this.via.set(page, from);
    this.page = page;
    this.root.dataset.page = page;
    this.draw();
    this.game.keys.clear();
    this.game.stageTitle();
    (focus ?? this.first())?.focus({ preventScroll: true });
  }
  /** From the first screen to the main menu. */
  begin() {
    this.open('main');
  }
  /** After a run. */
  home() {
    this.fresh = false;
    this.open('main');
  }
  back() {
    const was = this.page,
      led = this.via.get(was);
    if (was === 'tap' || was === 'main') return;
    if (was === 'name') return this.open('hangar', el('rename'));
    this.fresh = false;
    if (was === 'collection' || was === 'hangar') this.game.takeSave((this.slot = saveSlot())); // whatever was only looked at is put back
    const to = was === 'ask' || (was === 'hangar' && led?.closest('#pSaves, #pAsk')) ? 'saves' : 'main';
    // the saves are drawn anew, so their buttons are not the ones that were pressed
    this.open(to, to === 'saves' ? (el('slotList').children[this.slot - 1] as HTMLElement) : (led ?? null));
    if (to === 'saves') this.first()?.focus({ preventScroll: true });
  }
  /** What a page opens on: the button that carries on. */
  first(): HTMLElement | null {
    const on = (q: string) => this.root.querySelector<HTMLElement>(q);
    switch (this.page) {
      case 'tap':
        return el('tap');
      case 'main':
        return on('#goOn:not([hidden])') ?? el('newGame');
      case 'hangar':
        return on('#launch:enabled') ?? on('#ships [aria-checked="true"]');
      case 'saves':
        return on('.slot.on:enabled') ?? on('.slot:enabled') ?? on('#pSaves .back');
      case 'ask':
        return el('askNo');
      case 'name':
        return el('saveName');
      case 'style':
        return on('#pStyle [aria-checked="true"]');
      case 'collection':
      case 'settings':
        return this.tabs.find(t => t.getAttribute('aria-selected') === 'true') ?? null;
      case 'credits':
        return on('#pCredits .back');
    }
  }
  /** The free part of the page, where the ship goes. */
  get view() {
    return this.root.querySelector(`#p${this.page[0].toUpperCase()}${this.page.slice(1)} .view`)?.getBoundingClientRect() ?? null;
  }
  private draw() {
    if (this.page === 'main') this.drawMain();
    if (this.page === 'saves') this.drawSaves();
    if (this.page === 'name') this.drawName();
    if (this.page === 'collection') {
      this.slot = saveSlot();
      el('shelfSay').textContent = nameOf(this.slot);
    }
    if (this.page === 'hangar' || this.page === 'collection') this.sync();
  }

  /* ---------- the main menu ---------- */
  private drawMain() {
    const run = resting(),
      { home } = this.game.progress;
    el('goOn').hidden = !run && !home;
    el('newGame').classList.toggle('main', !run && !home);
    el('goOnSay').textContent = `${nameOf(saveSlot())}, ${run ? CHASSIS_CONFIGS[run.ship].name : 'at home in Skyhenge'}`;
    el<HTMLButtonElement>('loadGame').disabled = !SLOTS.some(inUse);
  }
  /** A new game goes into the first empty save. With none empty, one has to be given up, and the player says which. */
  private newGame() {
    const free = SLOTS.find(n => !inUse(n));
    if (free) return this.hangar(free, true);
    this.replacing = true;
    this.open('saves');
  }

  /* ---------- the saves ---------- */
  private drawSaves() {
    el('savesName').textContent = this.replacing ? 'New game' : 'Load game';
    el('savesSay').textContent = this.replacing
      ? 'All three saves are in use. Pick one to replace.'
      : canSave
        ? 'Pick a save to see its ships.'
        : 'This browser blocks saving, so these last until you close the page.';
    el('slotList').classList.toggle('plain', this.replacing);
    // the ones to delete with come last, so that going through the page meets every save first
    el('slotList').replaceChildren(...SLOTS.map(n => this.slotButton(n)), ...(this.replacing ? [] : SLOTS.filter(inUse).map(n => this.deleteButton(n))));
  }
  private slotButton(n: SaveSlot) {
    const card = saveCard(n),
      { run, best } = card,
      ship = card.ship ?? FIRST,
      b = make('button', '', 'slot') as HTMLButtonElement;
    b.style.setProperty('--n', String(n));
    if (!inUse(n)) {
      b.classList.add('empty');
      b.disabled = true;
      b.append(make('strong', nameOf(n)), make('span', 'Empty'));
      return b;
    }
    if (n === saveSlot()) b.classList.add('on');
    b.style.setProperty('--tint', CHASSIS_CONFIGS[ship].hue);
    b.append(
      glyph(ship, 'craft'),
      make('strong', nameOf(n)),
      make('span', run ? placeOf(run) : wonIn(n).beaten.length ? 'At home in Skyhenge' : 'Ready to start'),
      make('span', `${shipsIn(n).length} of ${known(shipsIn(n)).length} ships`),
      make('span', best ? `Best ${fmtTime(best)}` : 'Not finished yet'),
    );
    b.onclick = () => {
      if (!this.replacing) return this.hangar(n);
      this.ask(n, false);
    };
    return b;
  }
  private deleteButton(n: SaveSlot) {
    const b = make('button', '', 'drop');
    b.style.setProperty('--n', String(n));
    b.setAttribute('aria-label', `Delete ${nameOf(n)}`);
    b.append(drawing('0 0 16 16', BIN), make('span', 'Delete'));
    b.onclick = () => this.ask(n, true);
    return b;
  }
  /** Nothing of a save goes before this has been answered, and the answer that keeps it is the one selected. */
  private ask(n: SaveSlot, deleting: boolean) {
    const word = deleting ? 'Delete' : 'Replace',
      name = nameOf(n);
    this.slot = n;
    this.deleting = deleting;
    el('askHead').textContent = name === `Save ${n}` ? `${word} ${name}?` : `${word} the save ${name}?`;
    el('askSay').textContent =
      'Its run, ships, skins and best time will be gone for good. Times on the leaderboard stay.' +
      (opensAll(n) ? ` New games will start with only the ${CHASSIS_CONFIGS[FIRST].name} again.` : '');
    el('askYes').textContent = `${word} it`;
    this.open('ask');
  }
  private drop() {
    dropSave(this.slot);
    this.slot = saveSlot();
    this.game.takeSave(this.slot);
    if (SLOTS.some(inUse)) this.back();
    else this.open('main', el('newGame'));
  }

  /* ---------- choosing a ship ---------- */
  /** Opens a save's ships, or with `fresh` those a new game may begin in. Nothing is replaced until it starts. */
  hangar(n: SaveSlot = saveSlot(), fresh = false) {
    const g = this.game;
    this.slot = n;
    this.fresh = fresh;
    this.naming = '';
    if (fresh) {
      g.locker = new SkinLocker(false, [], true);
      g.pick(FIRST, true);
    } else g.takeSave(n);
    this.title();
    this.open('hangar');
  }
  /** What the ship page is about: a new game and the save it goes into, or a save. */
  private title() {
    const { fresh, slot } = this;
    el('hangarName').textContent = fresh ? 'New game' : nameOf(slot);
    el('hangarSay').textContent = fresh ? this.naming || `Save ${slot}` : 'Rename';
    el('rename').setAttribute('aria-label', fresh ? `Name this save, now ${this.naming || `Save ${slot}`}` : 'Rename this save');
  }

  /* ---------- naming a save ---------- */
  private drawName() {
    const now = this.fresh ? this.naming : nameOf(this.slot),
      f = el<HTMLInputElement>('saveName');
    f.placeholder = `Save ${this.slot}`;
    f.value = now === f.placeholder ? '' : now;
    this.game.note('');
  }
  /** A new game's name waits with everything else about it until Start, because the save may still be somebody's. */
  private rename(text: string) {
    if (this.fresh) this.naming = cleanLabel(text).trim();
    else keepName(text, this.slot);
    this.title();
    this.back();
  }
  /** Whether the save on show may fly a ship. */
  private owns(k: ChassisId) {
    return (this.fresh ? starters() : shipsIn(this.slot)).includes(k);
  }
  /** The ships there are, as far as the save on show can tell. */
  private get known() {
    return known(this.fresh ? starters() : shipsIn(this.slot));
  }
  /** Whether a look is still to be won, so that nothing may be told about it but that it is there. */
  hides(k: ChassisId, skin: Skin = 'craft') {
    return !this.owns(k) || (skin === 'relic' && !this.game.locker.has(k));
  }
  private shipButton(k: ChassisId) {
    const b = make('button', '', 'ship');
    b.dataset.k = k;
    b.setAttribute('role', 'radio');
    b.append(glyph(k, 'craft'), make('strong'));
    b.onclick = () => this.choose(k);
    return b;
  }
  choose(k: ChassisId) {
    this.game.pick(k);
    if (this.page === 'hangar' && !this.fresh && this.owns(k)) keepShip(k);
    this.game.stageTitle(); // the words about a ship take more room or less
  }
  /** The next ship along, going round at the ends. */
  beside(step: number) {
    const all = this.known,
      n = all.length;
    this.choose(all[(all.indexOf(this.game.ship) + step + n) % n]);
  }
  private wear(skin: Skin) {
    this.game.dress(skin, !this.owns(this.game.ship));
  }
  private launch() {
    const g = this.game,
      k = g.ship;
    if (!this.owns(k)) return;
    if (this.fresh) {
      const worn = g.locker.of(k);
      beginSave(this.slot, k);
      keepName(this.naming);
      g.takeSave(this.slot);
      g.dress(worn);
      this.fresh = false;
      return g.start();
    }
    const at = resting(this.slot, k);
    if (at) g.pickUp(at);
    else if (g.progress.home) g.goHome();
    else g.start();
  }
  /** The smaller button. With a home, a run also starts at its portal, so starting over needs no button of its own. */
  private other() {
    const g = this.game;
    if (g.progress.home && resting(this.slot, g.ship)) g.goHome();
    else g.start();
  }

  /** Brings everything on the menu that is about the chosen ship up to date. */
  sync() {
    const g = this.game,
      k = g.ship,
      st = CHASSIS_CONFIGS[k],
      relic = g.skinOn === 'relic',
      open = g.locker.has(k),
      browsing = this.page === 'collection',
      mine = this.owns(k),
      here = this.fresh ? null : resting(this.slot, k),
      run = here ?? (this.fresh ? null : resting(this.slot)),
      there = this.known;
    for (const b of all('.ships .ship, #skinList .skin')) b.hidden = !there.includes(b.dataset.k as ChassisId);
    for (const b of all('.ships .ship')) {
      const on = b.dataset.k === k,
        c = b.dataset.k as ChassisId;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', String(on));
      const has = this.owns(c);
      b.classList.toggle('locked', !has);
      b.querySelector('strong')!.textContent = has ? CHASSIS_CONFIGS[c].name : 'Locked';
      b.setAttribute('aria-label', has ? CHASSIS_CONFIGS[c].name : 'Locked ship');
      b.querySelector('.glyph path')?.setAttribute('d', has ? CHASSIS_CONFIGS[c].glyph[on && relic && open ? 'relic' : g.locker.of(c)] : UNKNOWN);
    }
    // of a ship still to be won, only how to win it is told
    this.root.classList.toggle('mystery', !mine);
    for (const e of all('[data-bar]')) e.style.setProperty('--v', String(mine ? st.bars[Number(e.dataset.bar)] : 0));
    const won = levelOf(k) === 'sandhenge' ? `Beat the ${BOSS.scorpion} to win it.` : 'Its world is not open yet.';
    el('shipName').textContent = el('bookShip').textContent = mine ? st.name : 'Locked ship';
    el('bookSay').textContent = mine ? `${st.say}.` : won;
    const task = skinTask(k);
    el('say').textContent = !mine ? '' : !relic || open ? `${st.say}.` : task && `${task} to win this skin.`;
    // what each control does on this ship, by the names its gun, bomb and moves have
    for (const e of all('[data-own]')) {
      const [gun, bomb, trick, drive] = mine ? st.kit.map(([name]) => name) : ['Fire', 'Bomb', 'Special move', 'Boost'],
        own = { gun, bomb, trick, drive }[e.dataset.own as 'gun' | 'bomb' | 'trick' | 'drive'],
        tail = e.dataset.own === 'drive' && e.dataset.more ? e.dataset.more + trick.toLowerCase() : (e.dataset.more ?? '');
      e.textContent = own + tail;
    }
    const keys = ['cannon', 'bomb', 'space', 'boost'];
    el('kit').replaceChildren(
      ...(mine ? st.kit : []).flatMap(([name, line], i) => {
        const a = make('dt'),
          b = make('dd');
        a.dataset.k = keys[i];
        b.append(make('b', name), line);
        return [a, b];
      }),
    );
    // the skin, next to the ship it goes on
    el('skinName').textContent = open ? st.relic : 'Locked skin';
    el('skinRelic').classList.toggle('locked', !open);
    if (!el('skinRelic').querySelector('.lock')) el('skinRelic').prepend(padlock());
    el('skinCraft').setAttribute('aria-checked', String(!relic));
    el('skinRelic').setAttribute('aria-checked', String(relic));
    for (const b of all('#skinList button')) {
      const c = b.dataset.k as ChassisId,
        ship = this.owns(c),
        has = !this.hides(c, 'relic'),
        whose = ship ? `For the ${CHASSIS_CONFIGS[c].name}` : 'For a locked ship';
      b.setAttribute('aria-checked', String(browsing && relic && c === k));
      b.classList.toggle('locked', !has);
      b.style.setProperty('--tint', has ? CHASSIS_CONFIGS[c].hue : 'var(--soft)');
      b.querySelector('.glyph path')!.setAttribute('d', has ? CHASSIS_CONFIGS[c].glyph.relic : UNKNOWN);
      b.querySelector('strong')!.textContent = has ? CHASSIS_CONFIGS[c].relic : 'Locked skin';
      b.querySelector('small')!.textContent = whose;
      b.setAttribute('aria-label', `${has ? CHASSIS_CONFIGS[c].relic : 'Locked skin'}, ${whose.toLowerCase()}`);
    }
    const some = (what: string, list: readonly ChassisId[]) => `${what} ${list.length} of ${there.length}`;
    for (const t of all('#shelf > .tabs button'))
      t.textContent = t.dataset.k === 'ships' ? some('Ships', CHASSIS_IDS.filter(c => this.owns(c))) : some('Skins', there.filter(c => g.locker.has(c)));
    el('toForge').hidden = this.fresh || !mine;
    // the one big button always says what it does
    const goesOn = !!here,
      home = !this.fresh && mine && g.progress.home;
    el('launch').textContent = goesOn ? 'Continue' : home ? 'Fly home' : run ? 'New run' : 'Start';
    el<HTMLButtonElement>('launch').disabled = !mine;
    el('over').hidden = !goesOn && !home;
    el('over').textContent = !home ? 'Start over' : goesOn ? 'Fly home' : 'New run';
    el('goSay').textContent = !mine
      ? `Locked. ${won}`
      : goesOn
        ? `${placeOf(here)}.`
        : run
          ? `Your saved run is in the ${CHASSIS_CONFIGS[run.ship].name}.`
          : '';
  }

  /* ---------- pages with tabs: the collection and the settings ---------- */
  private get tabs() {
    return all(`${this.page === 'collection' ? '#shelf' : '#book'} > .tabs button`);
  }
  turn(tab: Tab) {
    for (const t of all(`.tabs:has(> [data-k="${tab}"][aria-controls]) > button`)) {
      const on = t.dataset.k === tab;
      t.setAttribute('aria-selected', String(on));
      el(t.getAttribute('aria-controls')!).hidden = !on;
      if (on) t.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    if (this.page !== 'collection') return;
    this.game.takeSave(this.slot); // the ship in use, until another is looked at
    this.sync();
    this.game.stageTitle();
  }
  /** The next tab along, going round at the ends. */
  turnBeside(step: number) {
    const t = this.tabs,
      i = t.findIndex(e => e.getAttribute('aria-selected') === 'true'),
      to = t[(i + step + t.length) % t.length];
    this.turn(to.dataset.k as Tab);
    return to;
  }
  private skinButton(k: ChassisId) {
    const b = make('button', '', 'skin'),
      say = make('span');
    b.dataset.k = k;
    b.setAttribute('role', 'radio');
    say.append(make('strong'), make('small'));
    b.append(glyph(k, 'relic'), say);
    b.onclick = () => {
      this.game.pick(k);
      this.game.dress('relic', true);
    };
    return b;
  }

  /* ---------- keys ---------- */
  /** A key pressed while the menu is up. Says whether the menu used it. */
  key(e: KeyboardEvent) {
    if (this.game.state !== STATE.TITLE) return false;
    const c = e.code,
      at = document.activeElement,
      way = ARROWS[c];
    if (this.game.forge.up) {
      if (way) this.game.pad.steer(way);
      else if (c === 'Escape') this.game.closeForge();
      return !!way || c === 'Escape';
    }
    if (this.page === 'tap') {
      if (e.repeat || c === 'KeyM' || c === 'Tab' || /^(Shift|Control|Alt|Meta)/.test(c)) return false;
      this.begin();
      return true;
    }
    if (way) {
      if (at instanceof HTMLInputElement && way[0] && c.startsWith('Arrow')) return false; // the slider moves itself
      this.game.pad.steer(way);
      return true;
    }
    if (e.repeat) return false;
    if (c === 'Escape') {
      this.back();
      return true;
    }
    const digit = /^Digit([1-7])$/.exec(c);
    if (digit && this.page === 'hangar') {
      const k = this.known[Number(digit[1]) - 1];
      if (k) this.choose(k);
      return true;
    }
    if ((c === 'Enter' || c === 'Space') && !(at instanceof HTMLButtonElement)) {
      this.first()?.click();
      return true;
    }
    return false;
  }
}
