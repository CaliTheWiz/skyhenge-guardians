/* SKYHENGE GUARDIANS / forge.ts
   The forge's screen: what a ship's runes can do for it. A ship whose parts are choices shows the two ways of each side by side,
   and a tap changes over. The others show their three upgrades, step by step. After them come the powers that freed bosses have
   lent, which any ship can carry. Everything on it is a real button, so thumbs, keys and a controller all work it the same way. */
import { CHASSIS_CONFIGS } from './config';
import { PARTS, POWERS, upgradesOf, waysOf } from './upgrades';
import type { Part, Workshop } from './upgrades';
import type { ChassisId } from './types';

const HEADS: Readonly<Record<Part, string>> = { gun: 'Gun', bomb: 'Bomb', move: 'Move' };

export class ForgeScreen {
  /** The ship on it. */
  ship: ChassisId = 'interceptor';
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
    const list = upgradesOf(ship),
      { powers } = this.shop();
    this.el.name.textContent = `${CHASSIS_CONFIGS[ship].name} upgrades`;
    this.el.screen.style.setProperty('--tint', CHASSIS_CONFIGS[ship].hue);
    this.el.list.replaceChildren(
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
      ...PARTS.flatMap(p => {
        const two = waysOf(ship, p);
        return two ? [this.part(HEADS[p], two.map(([id, way]) => this.way(id, way, () => this.shop().choose(ship, p, id))), p)] : [];
      }),
      ...(powers.length
        ? [
            this.part(
              'Boss power',
              powers.map(id =>
                this.way(id, POWERS[id], () => {
                  this.shop().carry(this.shop().power === id ? null : id);
                  return true;
                }),
              ),
            ),
          ]
        : []),
    );
    this.el.list.style.setProperty('--cols', String(this.el.list.children.length));
    this.say();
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
  /** One part of a ship under its name, with the ways it can work. */
  private part(head: string, ways: HTMLElement[], p?: Part) {
    const box = document.createElement('div'),
      top = document.createElement('p'),
      name = document.createElement('span'),
      cost = document.createElement('span');
    box.className = 'part';
    if (p) box.dataset.part = p;
    name.textContent = head;
    cost.className = 'cost';
    top.append(name, cost);
    box.append(top, ...ways);
    return box;
  }
  private way(id: string, { name, line }: { name: string; line: string }, go: () => boolean) {
    const b = document.createElement('button');
    b.className = 'way';
    b.dataset.id = id;
    b.innerHTML = '<strong></strong><span class="line"></span>';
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
    for (const p of PARTS) {
      const ways = waysOf(this.ship, p);
      if (!ways) continue;
      const used = shop.way(this.ship, p),
        afford = price !== null && price <= shop.runes,
        box = this.el.list.querySelector(`[data-part="${p}"]`)!;
      box.classList.toggle('shut', !used);
      box.querySelector('.cost')!.textContent = used ? '' : `${price} runes`;
      for (const [id, { name, line }] of ways) {
        mark(at(id), used === id && !(p === 'bomb' && shop.power), !used && afford);
        at(id).setAttribute('aria-label', `${name}. ${line}.${used ? '' : ` ${price} runes.`}`);
      }
    }
    for (const id of shop.powers) mark(at(id), shop.power === id, false);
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
