/* SKYHENGE GUARDIANS / forge.ts
   The forge's screen: what a ship's runes can do for it. A ship with paths shows its gun, its bomb and its boost one at a time, the two paths
   of each side by side and their three levels under each other. A ship with tiers shows the two ways of each. A tap buys one, and changes over
   between those that are owned. The others show their three upgrades, step by step. After them come the powers that freed bosses have
   lent, which any ship can carry. Everything on it is a real button, so thumbs, keys and a controller all work it the same way. */
import { CHASSIS_CONFIGS } from './config';
import { KINDS, KIND_IDS, LEVELS, POWERS, pathsOf, tiersOf, upgradesOf } from './upgrades';
import type { Kind, Level, PowerId, WayId, Workshop } from './upgrades';
import type { ChassisId } from './types';

export class ForgeScreen {
  /** The ship on it. */
  ship: ChassisId = 'interceptor';
  /** What of it is shown, if it has paths. */
  private tab: Kind | 'boss' = 'gun';
  constructor(
    private readonly el: { screen: HTMLElement; name: HTMLElement; runes: HTMLElement; list: HTMLElement },
    private readonly shop: () => Workshop,
    /** An upgrade was paid for or a part changed over, or it could not be. */
    private readonly onBuy: (done: boolean) => void,
  ) {}
  get up() {
    return this.el.screen.classList.contains('on');
  }
  show(ship: ChassisId) {
    this.ship = ship;
    if (this.tab === 'boss') this.tab = 'gun'; // it opens on what runes pay for
    this.lay();
  }
  private lay() {
    const { ship } = this,
      tabs = this.tabs,
      list = upgradesOf(ship),
      { powers } = this.shop();
    this.el.name.textContent = `${CHASSIS_CONFIGS[ship].name} upgrades`;
    this.el.screen.style.setProperty('--tint', CHASSIS_CONFIGS[ship].hue);
    this.el.list.classList.toggle('paths', !!tabs.length);
    this.el.list.replaceChildren(
      ...(tabs.length ? this.leaf(tabs) : []),
      ...list.map(([id, { name, line }]) => {
        const b = document.createElement('button');
        b.className = 'up';
        b.dataset.id = id;
        b.innerHTML = '<span class="steps" aria-hidden="true"><i></i><i></i><i></i></span><strong></strong><span class="line"></span><span class="now"></span><span class="next"></span><span class="cost"></span>';
        b.querySelector('strong')!.textContent = name;
        b.querySelector('.line')!.textContent = line;
        this.works(b, () => this.shop().buy(id));
        return b;
      }),
      ...tiersOf(ship).map(([t, { name, ways }]) =>
        this.part(
          name,
          Object.entries(ways).map(([id, way]) => this.way(id, way, () => this.shop().choose(ship, t, id as WayId))),
          t,
        ),
      ),
      ...(powers.length && !tabs.length ? [this.part('Boss ability', this.lent())] : []),
    );
    this.el.list.style.setProperty('--cols', String(this.el.list.children.length));
    this.say();
  }
  /** The kinds of a ship that has paths, and what bosses lent. */
  private get tabs(): (Kind | 'boss')[] {
    if (!pathsOf(this.ship, 'gun').length) return [];
    return this.shop().powers.length ? [...KIND_IDS, 'boss'] : [...KIND_IDS];
  }
  private lent() {
    return this.shop().powers.map((id: PowerId) => this.way(id, POWERS[id], () => this.shop().carry(id)));
  }
  /** One kind at a time: the row of tabs, and the two paths of the one that is open. */
  private leaf(tabs: readonly (Kind | 'boss')[]) {
    const row = document.createElement('div'),
      { tab } = this;
    row.className = 'tabs';
    row.setAttribute('role', 'tablist');
    for (const t of tabs) {
      const b = document.createElement('button');
      b.dataset.tab = t;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(t === tab));
      b.innerHTML = t === 'boss' ? '<span></span>' : '<span></span><span class="steps" aria-hidden="true"><i></i><i></i><i></i></span>';
      b.querySelector('span')!.textContent = t === 'boss' ? 'Boss' : KINDS[t];
      b.onclick = () => this.turn(t);
      row.append(b);
    }
    if (tab === 'boss') return [row, ...this.lent()];
    return [
      row,
      ...pathsOf(this.ship, tab).map(([id, { name, levels }]) =>
        this.part(
          name,
          levels.map((way, i) => this.way(`${id}-${i + 1}`, way, () => this.shop().take(this.ship, tab, id, (i + 1) as Level))),
          id,
        ),
      ),
    ];
  }
  private turn(to: Kind | 'boss') {
    this.tab = to;
    this.lay();
    const b = this.el.list.querySelector<HTMLElement>(`[data-tab="${to}"]`);
    b?.focus({ preventScroll: true });
    return b;
  }
  /** The next kind along, going round at the ends. */
  beside(step: number) {
    const { tabs } = this;
    return tabs.length ? this.turn(tabs[(tabs.indexOf(this.tab) + step + tabs.length) % tabs.length]) : null;
  }
  /** What a button does when it is pressed, and how it answers. */
  private works(b: HTMLButtonElement, go: () => boolean) {
    b.onclick = () => {
      const done = go();
      this.say();
      b.animate(done ? [{ scale: 1 }, { scale: 1.04, offset: 0.25 }, { scale: 1 }] : [{ translate: '0' }, { translate: '-5px' }, { translate: '5px' }, { translate: '0' }], done ? 320 : 220);
      this.onBuy(done);
    };
  }
  /** One tier or path under its name, with what there is of it. */
  private part(head: string, ways: HTMLElement[], tier?: string) {
    const box = document.createElement('div'),
      top = document.createElement('p'),
      name = document.createElement('span');
    box.className = 'part';
    if (tier) box.dataset.part = tier;
    name.textContent = head;
    top.append(name);
    box.append(top, ...ways);
    return box;
  }
  private way(id: string, { name, line }: { name: string; line: string }, go: () => boolean) {
    const b = document.createElement('button');
    b.className = 'way';
    b.dataset.id = id;
    b.innerHTML = '<strong></strong><span class="cost"></span><span class="line"></span>';
    b.querySelector('strong')!.textContent = name;
    b.querySelector('.line')!.textContent = line;
    this.works(b, go);
    return b;
  }
  /** Fills in what changes when something is bought. */
  private say() {
    const shop = this.shop();
    this.el.runes.textContent = `${shop.runes} rune${shop.runes === 1 ? '' : 's'}`;
    const at = (id: string) => this.el.list.querySelector<HTMLElement>(`[data-id="${id}"]`)!,
      price = shop.opens(this.ship),
      mark = (b: HTMLElement, used: boolean, able: boolean) => {
        b.classList.toggle('used', used);
        b.classList.toggle('able', able);
        b.setAttribute('aria-pressed', String(used));
      };
    for (const kind of this.tabs) {
      if (kind === 'boss') continue;
      const arm = shop.arm(this.ship, kind);
      this.el.list.querySelectorAll(`[data-tab="${kind}"] i`).forEach((e, i) => e.classList.toggle('on', !!arm && i < arm.level));
      if (kind !== this.tab) continue;
      for (const [id, { levels }] of pathsOf(this.ship, kind)) {
        const done = shop.level(this.ship, id);
        levels.forEach(({ name, line }, i) => {
          const b = at(`${id}-${i + 1}`),
            own = i < done;
          mark(b, arm?.way === id && arm.level === i + 1, i === done && shop.near(this.ship, id));
          b.classList.toggle('shut', !own);
          b.classList.toggle('under', arm?.way === id && i + 1 < arm.level);
          b.querySelector('.cost')!.textContent = own ? '' : String(LEVELS[i]);
          b.setAttribute('aria-label', `Level ${i + 1}, ${name}. ${line}.${own ? '' : ` ${LEVELS[i]} runes.`}${i > done ? ` Level ${i} comes first.` : ''}`);
        });
      }
    }
    for (const [t, { ways }] of tiersOf(this.ship)) {
      for (const [id, { name, line }] of Object.entries(ways)) {
        const own = shop.owns(this.ship, id as WayId),
          b = at(id);
        mark(b, shop.way(this.ship, t) === id, !own && price !== null && price <= shop.runes);
        b.classList.toggle('shut', !own);
        b.querySelector('.cost')!.textContent = own ? '' : String(price);
        b.setAttribute('aria-label', `${name}. ${line}.${own ? '' : ` ${price} runes.`}`);
      }
    }
    // while nothing is carried, what has been won is lit, and so is the way to it
    this.el.list.querySelector('[data-tab="boss"]')?.classList.toggle('waits', !shop.power);
    if (!this.tabs.length || this.tab === 'boss') for (const id of shop.powers) mark(at(id), shop.power === id, !shop.power);
    for (const [id, { says }] of upgradesOf(this.ship)) {
      const b = at(id),
        n = shop.step(id),
        cost = shop.price(id);
      b.querySelectorAll('i').forEach((e, i) => e.classList.toggle('on', i < n));
      b.classList.toggle('able', cost !== null && cost <= shop.runes);
      b.classList.toggle('done', cost === null);
      b.querySelector('.now')!.textContent = says[n];
      b.querySelector('.next')!.textContent = cost === null ? '' : says[n + 1];
      b.querySelector('.cost')!.textContent = cost === null ? 'Finished' : `${cost} runes`;
      b.setAttribute('aria-label', `${b.querySelector('strong')!.textContent}, step ${n} of 3. ${b.querySelector('.line')!.textContent}. ${says[n]} now${cost === null ? '' : `, ${says[n + 1]} next`}. ${b.querySelector('.cost')!.textContent}`);
    }
  }
}
