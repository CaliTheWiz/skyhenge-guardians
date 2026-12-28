/* SKYHENGE GUARDIANS / forge.ts
   The forge's screen: one ship's three upgrades and the runes to pay for them. Everything on it is a real button, so
   thumbs, keys and a controller all work it the same way. */
import { CHASSIS_CONFIGS } from './config';
import { upgradesOf } from './upgrades';
import type { UpgradeId, Workshop } from './upgrades';
import type { ChassisId } from './types';

export class ForgeScreen {
  /** The ship on it. */
  ship: ChassisId = 'interceptor';
  constructor(
    private readonly el: { screen: HTMLElement; name: HTMLElement; runes: HTMLElement; list: HTMLElement },
    private readonly shop: () => Workshop,
    /** An upgrade was paid for, or could not be. */
    private readonly onBuy: (id: UpgradeId, done: boolean) => void,
  ) {}
  get up() {
    return this.el.screen.classList.contains('on');
  }
  show(ship: ChassisId) {
    this.ship = ship;
    const list = upgradesOf(ship);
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
        b.onclick = () => {
          const done = this.shop().buy(id);
          this.say();
          b.animate(done ? [{ scale: 1 }, { scale: 1.04, offset: 0.25 }, { scale: 1 }] : [{ translate: '0' }, { translate: '-5px' }, { translate: '5px' }, { translate: '0' }], done ? 320 : 220);
          this.onBuy(id, done);
        };
        return b;
      }),
    );
    this.say();
  }
  /** Fills in what changes when something is bought. */
  private say() {
    const shop = this.shop();
    this.el.runes.textContent = `${shop.runes} rune${shop.runes === 1 ? '' : 's'}`;
    for (const [id, { says }] of upgradesOf(this.ship)) {
      const b = this.el.list.querySelector<HTMLElement>(`[data-id="${id}"]`)!,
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
