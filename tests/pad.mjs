/* Plays with a make-believe Xbox controller and nothing else: every menu, the intro, flying, fighting, pausing and saving a
   score. Then checks that the mouse, the keyboard and thumbs take over again. */
import { check, controller, fingers, openGame, shot as picture } from './lib.mjs';

const A = 0, X = 2, LB = 4, RB = 5, LT = 6, RT = 7, MENU = 9, RS = 11, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15, B = 1, Y = 3;

/** Moves the game on without drawing it, which is most of the work: only the pictures need that. */
const run = (page, frames) =>
  page.evaluate(n => {
    for (let i = 0; i < n; i++) {
      game.pad.poll(1 / 60);
      if (game.state !== 'PAUSED') game.tick(1 / 60);
    }
    game.touch.sync();
  }, frames);
const shot = async (page, name) => {
  await page.evaluate(() => game.draw());
  await picture(page, name);
};
/** A quick press, with the frames round it. */
const hands = async page => {
  const set = await controller(page),
    tap = async (...b) => {
      await set({ b });
      await run(page, 3);
      await set({});
      await run(page, 3);
    };
  return { set, tap };
};
const state = page => page.evaluate(() => game.state),
  at = page => page.evaluate(() => document.activeElement.id || document.activeElement.dataset.k || document.activeElement.tagName);

/** Walks the screen with the D-pad from where it is, and lists the buttons it can never get to. */
const stranded = page =>
  page.evaluate(() => {
    const id = e => e.id || e.dataset.k,
      pad = game.pad,
      all = pad.choices(),
      seen = new Set([pad.first()]);
    for (const from of seen)
      for (const way of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (from.type === 'range' && way[0]) continue;
        const ship = game.ship;
        pad.select(from);
        pad.go(from, way);
        seen.add(document.activeElement);
        if (game.ship !== ship) game.menu.choose(ship); // coming to a ship puts it on: put the other back
      }
    pad.select(pad.first());
    return all.filter(e => !seen.has(e)).map(id);
  });

export default async ({ browser, url }) => {
  const all = async ([name, w, h, phone]) => {
    const { page, context, errors } = await openGame(browser, url, { w, h, phone, tap: true }),
      say = text => `${name}: ${text}`,
      { set, tap } = await hands(page),
      ship = () => page.evaluate(() => game.ship);
    await set({});
    await run(page, 5);
    check(!(await page.evaluate(() => game.pad.on)), say('a controller lying on the desk changes nothing'));

    // the start menu
    await tap(X);
    check((await page.evaluate(() => game.pad.on)) && (await state(page)) === 'TITLE' && (await at(page)) === 'newGame', say('any button opens the main menu, with New game selected'));
    await shot(page, `pad-${name}-title`);
    let lost = await stranded(page);
    check(!lost.length, say('the D-pad reaches everything on the main menu ' + lost));
    for (const id of ['style', 'collection', 'settings', 'credits']) {
      await page.evaluate(i => game.pad.select(document.getElementById(i)), id);
      await tap(A);
      const open = await page.evaluate(() => game.menu.page);
      await tap(B);
      check(open === id && (await at(page)) === id, say(`A opens ${id} and B comes back to it`));
    }
    const tabs = async (id, list, each = async () => {}) => {
      await page.evaluate(i => game.pad.select(document.getElementById(i)), id);
      await tap(A);
      for (const tab of list) {
        lost = await stranded(page);
        check((await page.evaluate(() => document.activeElement.dataset.k)) === tab && !lost.length, say(`everything in the ${id} under ${tab} can be reached ` + lost));
        await each(tab);
        await tap(RB); // on to the next
      }
      await tap(B);
    };
    await tabs('collection', ['worlds', 'ships', 'skins']);
    await tabs('settings', ['options', 'controls'], async tab => {
      if (tab === 'controls') {
        await shot(page, `pad-${name}-controls`);
        const pages = await page.evaluate(() => ({ pads: document.querySelector('#book .pads').offsetHeight, keys: document.querySelector('#book .keys').offsetHeight, thumbs: document.querySelector('#book .thumbs').offsetHeight }));
        check(pages.pads > 50 && !pages.keys && !pages.thumbs, say('the controls are the controller\'s'));
      }
    });
    await page.evaluate(() => game.pad.select(document.getElementById('newGame')));
    await tap(A);
    check((await at(page)) === 'launch', say('New game opens on Start'));
    lost = await stranded(page);
    check(!lost.length, say('the D-pad reaches everything beside the ship ' + lost));
    // a new game has the one ship, so what changes ships is tried on the page of a save
    const single = await ship();
    await tap(RB);
    check((await ship()) === single, say('RB changes nothing in a new game, which has one ship'));
    await page.evaluate(() => game.pad.select(document.getElementById('launch')));
    await set({ r: [1, 0] });
    await run(page, 40);
    await set({});
    check((await page.evaluate(() => game.stand.yaw)) > 0.8, say('the right stick spins the ship'));
    await set({ r: [0, 1] });
    await run(page, 40);
    await set({});
    check((await page.evaluate(() => game.stand.tip)) > 0.3, say('and tips it'));
    await tap(B);
    check((await at(page)) === 'newGame', say('B goes back to New game'));
    await page.evaluate(() => (game.menu.hangar(1), game.pad.select(document.getElementById('launch')))); // nor would the tunnel, where a new game starts, do for the run below
    lost = await stranded(page);
    check(!lost.length, say('the D-pad reaches everything beside the ships of a save ' + lost));
    await page.evaluate(() => game.pad.select(document.getElementById('launch')));
    const first = await ship();
    await tap(RB);
    const second = await ship();
    await tap(LB);
    check(second !== first && (await ship()) === first, say('RB and LB change ship'));
    await page.evaluate(() => game.pad.select(document.querySelector('#ships [aria-checked=true]')));
    await tap(RIGHT);
    check((await ship()) === second, say('so does going along the row'));
    await set({ l: [1, 0] });
    await run(page, 60);
    await set({});
    await run(page, 3);
    check((await ship()) !== second, say('and holding the left stick runs along it'));
    check(await page.evaluate(() => !!document.activeElement.closest('#ships')), say('and stops at the end of it'));
    await tap(A);
    check((await at(page)) === 'launch', say('A on a chosen ship goes to Start'));
    await page.evaluate(() => game.pad.select(document.getElementById('skinCraft')));
    await tap(RIGHT);
    check((await page.evaluate(() => game.skinOn)) === 'relic', say('a skin can be put on'));
    await tap(LEFT);
    await page.evaluate(k => (game.menu.choose(k), game.pad.select(document.getElementById('launch'))), first);

    // the run
    await set({ b: [A] });
    await run(page, 2);
    check((await state(page)) === 'PLAYING', say('A launches'));
    const lift = await page.evaluate(() => game.inp.lift);
    await run(page, 10);
    check(!lift && !(await page.evaluate(() => game.inp.lift)), say('the press that launched does not also climb'));
    await set({});
    await run(page, 60);
    await shot(page, `pad-${name}-flying`);
    check(!(await page.evaluate(() => document.querySelector('#touch').classList.contains('on'))), say('no thumb controls while a controller is in use'));

    // flying, well clear of the rocks
    await page.evaluate(() => {
      game.skiff.pos.y += 40;
      game.foes.reset();
    });
    const from = await page.evaluate(() => game.skiff.pos.toArray());
    await set({ l: [0, -1] });
    await run(page, 60);
    const to = await page.evaluate(() => game.skiff.pos.toArray());
    check(Math.hypot(...to.map((v, i) => v - from[i])) > 12, say('the left stick flies'));
    await set({ l: [0.1, 0.1] });
    await run(page, 2);
    check((await page.evaluate(() => Math.abs(game.inp.steer) + Math.abs(game.inp.throttle))) === 0, say('a stick that rests off centre does not'));
    const look = () => page.evaluate(() => [game.rig.yaw, game.rig.pitch]);
    let was = await look();
    await set({ r: [0.7, 0] });
    await run(page, 15);
    let is = await look();
    check(is[0] < was[0] - 0.1, say('the right stick right turns right'));
    was = is;
    await set({ r: [0, -0.7] });
    await run(page, 15);
    is = await look();
    check(is[1] > was[1] + 0.05, say('and up looks up'));
    await set({ b: [RT] });
    await run(page, 30);
    check((await page.evaluate(() => game.inp.fire && (game.shots > 0 || game.heat > 0 || game.lanceK > 0))), say('RT fires'));
    await set({ b: [LT], l: [0, -1] });
    await run(page, 10);
    check(await page.evaluate(() => game.skiff.boosting), say('LT boosts'));
    await set({ b: [A] });
    await run(page, 2);
    check((await page.evaluate(() => game.inp.lift)) === 1, say('A climbs'));
    await set({ b: [B] });
    await run(page, 2);
    check((await page.evaluate(() => game.inp.lift)) === -1, say('B sinks'));
    await set({});
    await run(page, 30);
    const tricks = await page.evaluate(() => {
      game.tricks = 0;
      const t = game.skiff.trick.bind(game.skiff);
      game.skiff.trick = (...a) => (game.tricks++, t(...a));
      game.bombT = game.bombGap = 0;
      return 0;
    });
    await tap(LB);
    check((await page.evaluate(() => game.tricks)) > tricks, say("LB does the ship's move"));
    await set({ b: [RB], r: [0.8, 0] });
    const start = await look();
    await run(page, 20);
    const early = await page.evaluate(() => game.bombT > 0),
      turned = await look();
    await set({});
    await run(page, 2);
    check(!early && Math.abs(turned[0] - start[0]) > 0.05 && (await page.evaluate(() => game.bombT)) > 0, say('RB is held while the right stick aims, and throws a bomb when it is let go'));
    for (const [b, n] of [[Y, 'Y'], [RS, 'clicking the right stick']]) {
      await page.evaluate(() => (game.face.at = null));
      await set({ b: [b] });
      await run(page, 1);
      check(await page.evaluate(() => !!game.face.last), say(`${n} faces the next target`));
      await set({});
      await run(page, 60);
    }

    // paused
    await tap(MENU);
    check((await state(page)) === 'PAUSED' && (await at(page)) === 'resume', say('Menu pauses, with Resume selected'));
    await shot(page, `pad-${name}-paused`);
    lost = await stranded(page);
    check(!lost.length, say('the D-pad reaches everything on the pause screen ' + lost));
    await page.evaluate(() => game.pad.select(document.getElementById('lookSpeed')));
    await tap(RIGHT);
    check(Math.abs((await page.evaluate(() => game.lookSpeed)) - 1.1) < 0.01 && (await page.evaluate(() => localStorage.getItem('skyhenge-look'))) === '1.1' && (await at(page)) === 'lookSpeed', say('left and right set the turning speed'));
    await tap(LEFT);
    await tap(B);
    check((await state(page)) === 'PLAYING', say('B goes on'));
    await tap(MENU);
    await tap(MENU);
    check((await state(page)) === 'PLAYING', say('and so does Menu'));

    // the end of a run, with A still being hammered
    await page.evaluate(() => {
      game.score = 4321;
      game.lose('hull');
    });
    for (let i = 0; i < 90 && (await state(page)) !== 'SUMMARY'; i++) await tap(A);
    await tap(A);
    check((await state(page)) === 'SUMMARY', say('hammering A as the run ends does not skip the results'));
    await run(page, 60);
    await tap(UP);
    await shot(page, `pad-${name}-results`);
    lost = await stranded(page);
    check(!lost.length, say('the D-pad reaches everything on the end screen ' + lost));
    await page.evaluate(() => game.pad.select(document.getElementById('hangar')));
    await tap(A);
    check((await state(page)) === 'TITLE' && (await at(page)) === 'newGame', say('Main menu goes back'));

    // a save's name
    await page.evaluate(() => {
      game.menu.hangar(1);
      game.menu.open('name');
      const f = document.getElementById('saveName');
      f.value = 'ZED';
      game.pad.select(f);
    });
    await tap(A);
    await tap(DOWN); // Z to 0
    await tap(RIGHT);
    await tap(UP); // E to D
    await tap(RIGHT);
    await tap(RIGHT); // a new letter
    await tap(DOWN); // A to B
    await shot(page, `pad-${name}-name`);
    await tap(X);
    await tap(A);
    const spelled = await page.evaluate(() => document.getElementById('saveName').value);
    check(spelled === '0DD', say('a name can be spelled ' + spelled));
    await page.evaluate(() => game.pad.select(document.getElementById('nameYes')));
    await tap(A);
    check((await page.evaluate(() => document.getElementById('hangarName').textContent)) === '0DD', say('and is kept'));
    await tap(B);

    // Menu launches too, and an unplugged controller pauses
    await tap(MENU);
    await tap(MENU);
    check((await state(page)) === 'PLAYING', say('Menu presses the button that carries on'));
    await run(page, 30);
    await set(null);
    await run(page, 2);
    check((await state(page)) === 'PAUSED' && /disconnected/.test(await page.textContent('#pauseSay')), say('losing the controller pauses and says why'));
    check((await page.evaluate(() => document.body.classList.contains('touch'))) === phone, say('and the usual controls are back'));
    await set({});
    await tap(A);
    await tap(A);
    check((await state(page)) === 'PLAYING', say('it can be plugged in again'));

    // the other ways to play take over
    if (phone) {
      const touch = await fingers(page);
      await touch('touchStart', [[1, w * 0.75, h * 0.35]]);
      await touch('touchEnd', []);
      await run(page, 2);
      check(await page.evaluate(() => !game.pad.on && game.touch.on && document.getElementById('touch').classList.contains('on')), say('a finger on the glass brings the thumb controls back'));
    } else {
      await page.mouse.move(600, 300);
      await page.mouse.move(700, 300, { steps: 2 });
      check(!(await page.evaluate(() => game.pad.on)), say('moving the mouse takes over'));
      await tap(RT);
      check(await page.evaluate(() => game.pad.on), say('and a trigger takes it back'));
      await page.keyboard.press('KeyT');
      check(!(await page.evaluate(() => game.pad.on)), say('and so does a key'));
    }
    check(!errors.length, say('no errors ' + errors.join(' | ')));
    await context.close();
  };
  await Promise.all([
    ['desktop', 1280, 720, false],
    ['upright', 393, 660, true],
    ['sideways', 812, 326, true],
  ].map(all));

  // a page that may not use controllers at all still has to work
  const barred = await openGame(browser, url, { w: 480, h: 270, before: () => (navigator.getGamepads = () => { throw new DOMException('no', 'SecurityError'); }) });
  await run(barred.page, 5);
  check(!barred.errors.length, 'a page that forbids controllers still runs');
  await barred.context.close();
};
