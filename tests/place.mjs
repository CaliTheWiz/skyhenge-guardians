/* The desert keeps your place by itself: at the crystals, at the start of the chase and in the den, each time after the page is closed, with what was
   broken still broken, the racer who overslept still up, and a run left in Skyhenge untouched. Also that the menu says so and fits on a phone. */
import { check, openGame, reopen, run, shot } from './lib.mjs';

const LEVELS = {
    all: false,
    first: 'interceptor',
    had: ['interceptor', 'dragonfly'],
    beaten: ['skyhenge'],
    times: {},
  },
  RUN = {
    map: 2,
    ship: 'interceptor',
    at: 'islands',
    broken: [5],
    score: 700,
    left: 100,
    spent: 80,
    flow: 2,
  },
  text = (page, id) => page.evaluate(i => document.getElementById(i).textContent.trim(), id),
  stored = (page, what) => page.evaluate(k => JSON.parse(localStorage.getItem('skyhenge-' + k) ?? 'null'), what),
  /** Through the passage and out on the other side. */
  arrive = page =>
    page.evaluate(async () => {
      let been = false;
      for (let i = 0; i < 3000 && !(been && !game.passage.on); i++) {
        game.tick(1 / 60);
        been ||= game.passage.on;
        if (i % 10 === 9) await new Promise(r => setTimeout(r)); // the world's file has to come in
      }
      return been;
    }),
  now = page =>
    page.evaluate(() => {
      const s = game.sand,
        k = game.skiff;
      return {
        phase: game.state,
        stage: game.stage,
        state: s?.state,
        ship: game.ship,
        score: game.score,
        flow: game.flowPeak,
        hull: k.hull === k.st.hull,
        left: s?.hold.left,
        broken: s?.hold.broken.join(),
        parts: s?.boss.broken.join(),
        mode: s?.boss.mode,
        inside: s?.gorge.inside,
        racers: s?.raiders.many,
        him: s?.raiders.late.root.visible,
        others: s?.raiders.list.filter(r => r.i < 3 && r.root.visible).length,
        s: Math.round(s?.gorge.s),
        rock: s?.gorge.solid(k.pos.x, k.pos.y, k.pos.z),
        dead: k.dead,
      };
    }),
  /** Closes the page, opens it again and presses Continue. */
  back = async page => {
    await reopen(page);
    await run(page, 2);
    await page.click('#tap');
    await page.click('#goOn');
    const been = await arrive(page);
    await run(page, 5);
    return { been, ...(await now(page)) };
  },
  pause = async page => {
    await page.evaluate(() => game.state === 'PAUSED' || game.pause());
    const said = [await text(page, 'pauseSay'), await text(page, 'quit')];
    await page.evaluate(() => game.resume());
    return said;
  },
  /** Flies first through the gate, with everybody else out of it. */
  win = page =>
    page.evaluate(() => {
      game.go('sandhenge', { again: true });
      const s = game.sand;
      for (let i = 0; i < 400 && s.state !== 'race'; i++) game.tick(1 / 60);
      for (const r of s.raiders.list) if (r.i < 3) r.wrecked = true;
      game.score = 1234;
      s.arrive(game);
    }),
  shatter = (page, i) =>
    page.evaluate(
      n => ((game.sand.hold.roses[n].hp = 1), (game.sand.hold.roses[n].mark.alive = true), game.sand.struck(game.sand.hold.roses[n].mark, 5, 'shot')),
      i,
    );

const DEN = {
    map: 1,
    land: 'sandhenge',
    ship: 'dragonfly',
    at: 'den',
    broken: [1],
    score: 2000,
    flow: 3,
    when: 2,
  },
  desktop = (browser, url, more = '') =>
    openGame(browser, url, {
      w: 960,
      h: 540,
      desert: true,
      before: `if (!localStorage.getItem('skyhenge-levels')) { localStorage.setItem('skyhenge-levels', '${JSON.stringify(LEVELS)}'); localStorage.setItem('skyhenge-ship', 'dragonfly'); localStorage.setItem('skyhenge-run', '${JSON.stringify({ ...RUN, when: 1 })}'); ${more} }`,
    }),
  /** On until the scorpion fights. */
  fight = page =>
    page.evaluate(() => {
      const s = game.sand;
      for (let i = 0; i < 900 && s.boss.mode !== 'fight'; i++) {
        game.skiff.hull = game.skiff.st.hull;
        game.tick(1 / 60);
      }
      return s.boss.mode;
    }),
  cut = (page, i) => page.evaluate(n => ((game.sand.boss.limbs[n].alive = true), game.sand.struck(game.sand.boss.limbs[n], 1e4, 'shot')), i);

/** From the start of the race to the scorpion, with the page closed after each part. */
const through = async (browser, url) => {
  const { page, context, errors } = await desktop(browser, url);
  // the one who overslept is woken, and the game is closed before the race
  await page.evaluate(() => {
    game.takeSave(1);
    game.pick('dragonfly', true);
    game.go('sandhenge');
    game.sand.secrets.wake(game);
    for (let i = 0; i < 30; i++) game.tick(1 / 60);
  });
  check(
    !(await stored(page, 'place')) && /start over next time/.test((await pause(page))[0]),
    'before the race is won there is no place to keep, and the pause screen says so',
  );
  await reopen(page);
  await run(page, 2);
  await page.click('#tap');
  await page.evaluate(() => (game.pick('dragonfly', true), game.fetch('sandhenge').then(() => game.go('sandhenge'))));
  await run(page, 5);
  let n = await now(page);
  check(n.state === 'roam' && n.racers === 4, 'the racer who was woken is still up after closing the game ' + JSON.stringify(n));

  // the race
  await win(page);
  await run(page, 5);
  let place = await stored(page, 'place');
  check(place?.at === 'crystals' && !place.broken.length && place.ship === 'dragonfly', 'winning the race keeps the place ' + JSON.stringify(place));
  check((await stored(page, 'run'))?.at === 'islands', 'and the run left in Skyhenge stays');
  let said = await pause(page);
  check(/come back to the void crystals/.test(said[0]) && said[1] === 'Save and quit', 'the pause screen says where you will come back ' + said);
  n = await back(page);
  check(
    n.been && n.phase === 'PLAYING' && n.state === 'done' && n.left === 3 && n.ship === 'dragonfly' && n.score >= 1234,
    'Continue goes back to the crystals, through the passage ' + JSON.stringify(n),
  );
  check(n.racers === 4 && n.him && !n.others && !n.rock, 'the racer who overslept waits past the gate, and nobody else is there');
  await run(page, 60);
  await shot(page, 'place-crystals');

  // one crystal, then the others
  await shatter(page, 1);
  n = await back(page);
  check(n.left === 2 && n.broken === '1' && n.state === 'done', 'a crystal that was broken stays broken ' + JSON.stringify(n));
  await page.evaluate(() => {
    for (let i = 0; i < 120; i++) game.tick(1 / 60);
  });
  check((await now(page)).left === 2, 'and the rest still stand');
  check((await page.evaluate(() => ['.live', '.gem'].map(q => document.querySelectorAll(`#gems ${q}`).length).join())) === '2,3', 'two shards of three are lit over the words');
  await shatter(page, 0);
  await shatter(page, 2);
  check((await stored(page, 'place')).at === 'chase', 'with the last of them the chase is kept, at once');
  n = await back(page);
  check(n.left === 0 && n.state === 'done' && n.s > 9000, 'and Continue goes there ' + JSON.stringify(n));
  await run(page, 200);
  n = await now(page);
  check(n.state === 'chase' && !n.dead, 'where the scorpion comes up ' + JSON.stringify(n));
  await shot(page, 'place-chase');

  // the den
  await page.evaluate(() => {
    const s = game.sand;
    s.gorge.last = 1e9;
    s.gorge.jump(s.gorge.long - 1);
    s.gorge.den.put(-60, 30, 0, game.skiff.pos);
    s.boss.corner();
  });
  await fight(page);
  place = await stored(page, 'place');
  check(place.at === 'den' && !place.broken.length, 'the fight is kept once it begins ' + JSON.stringify(place));
  await cut(page, 1);
  said = await pause(page);
  check(/come back to the Void Scorpion/.test(said[0]), 'and the pause screen says that too ' + said);
  n = await back(page);
  check(n.inside && !n.rock && n.parts === '1' && n.mode !== 'gone', 'Continue goes into the den, with a freed claw still free ' + JSON.stringify(n));
  await shot(page, 'place-den');
  check((await fight(page)) === 'fight' && (await now(page)).state === 'fight', 'and the fight begins again by itself');
  check((await stored(page, 'place')).broken.join() === '1', 'with nothing of it forgotten');
  await run(page, 20);
  await shot(page, 'place-fight');
  // starting the chase again keeps the place that was reached
  await page.evaluate(() => game.again());
  check((await stored(page, 'place')).at === 'den' && (await pause(page))[1] === 'Save and quit', 'starting the chase again gives up nothing');

  check(!errors.length, 'no errors on the way through ' + errors.join(' | '));
  await context.close();
};

/** Which of the two Continue means, the portal at home, and what ends it. */
const around = async (browser, url) => {
  const { page, context, errors } = await desktop(browser, url, `localStorage.setItem('skyhenge-place', '${JSON.stringify(DEN)}');`);
  let n, said;
  await page.evaluate(() => game.toTitle());
  await page.evaluate(() => game.menu.hangar());
  check(
    (await text(page, 'launch')) === 'Continue' && (await text(page, 'goSay')) === 'At the Void Scorpion.',
    'its page says where it goes on ' + (await text(page, 'goSay')),
  );
  await shot(page, 'place-menu');
  await page.evaluate(() => game.menu.choose('interceptor'));
  check(
    (await text(page, 'launch')) === 'Continue' && (await text(page, 'goSay')) === 'On the sky islands.',
    'and with the other ship picked, it is the run in Skyhenge ' + (await text(page, 'goSay')),
  );
  await page.click('#launch');
  await run(page, 5);
  n = await now(page);
  check(n.stage === 'islands' && n.ship === 'interceptor' && (await stored(page, 'place')).at === 'den', 'which goes on, and leaves the desert as it is');
  await page.evaluate(() => (game.pause(), game.toTitle()));
  check(/Arrow/.test(await text(page, 'goOnSay')), 'then that was flown last, so Continue goes there ' + (await text(page, 'goOnSay')));

  // through the portal at home
  const gate = async ship => {
    await page.evaluate(
      k => (game.toTitle(), game.pick(k, true), game.locker, localStorage.setItem('skyhenge-ship', k), game.goHome(), game.depart('sandhenge')),
      ship,
    );
    await arrive(page);
    await run(page, 3);
    return now(page);
  };
  n = await gate('interceptor');
  check(n.state === 'roam' && (await stored(page, 'place')).at === 'den', 'the portal starts from the beginning in another ship ' + JSON.stringify(n));
  said = await pause(page);
  check(/kept until you win this race/.test(said[0]) && said[1] === 'Main menu', 'which gives up nothing yet, and says so ' + said);
  n = await gate('dragonfly');
  check(n.inside && n.parts === '1', 'and goes on in the ship it was flown in ' + JSON.stringify(n));

  // the scorpion is freed
  await fight(page);
  for (const i of [0, 2]) await cut(page, i);
  await page.evaluate(() => {
    const b = game.sand.boss;
    b.heart.mark.alive = true;
    game.sand.struck(b.heart.mark, 1e4, 'shot');
    for (let i = 0; i < 400 && game.sand.state !== 'won'; i++) game.tick(1 / 60);
  });
  check(
    (await now(page)).state === 'won' && !(await stored(page, 'place')) && (await stored(page, 'run'))?.at === 'islands',
    'freeing it ends that, and Skyhenge still as it was left',
  );
  await page.evaluate(() => (game.toTitle(), game.pickUp()));
  check((await now(page)).stage === 'islands', 'so Continue is the run in Skyhenge again');

  // racing in the free desert is kept too, until somebody goes to look round there
  await page.evaluate(() => (game.toTitle(), game.pick('dragonfly', true)));
  await win(page);
  check((await stored(page, 'place'))?.at === 'crystals', 'a race flown again is kept as well');
  n = await gate('dragonfly');
  check(n.state === 'free' && !(await stored(page, 'place')), 'the portal still leads into the free desert, which lets go of it ' + JSON.stringify(n));

  // what can't be right is left alone
  const ok = {
    map: 1,
    land: 'sandhenge',
    ship: 'dragonfly',
    at: 'den',
    broken: [0],
    score: 1,
    flow: 1,
  };
  for (const [bad, why] of [
    ['{', 'no json'],
    [{ ...ok, map: 0 }, 'an old map'],
    [{ ...ok, at: 'toString' }, 'no such place'],
    [{ ...ok, broken: [3] }, 'no such part'],
    [{ ...ok, broken: [0, 0] }, 'the same twice'],
    [{ ...ok, at: 'crystals', broken: [0, 1, 2] }, 'nothing left there'],
    [{ ...ok, ship: 'boat' }, 'no such ship'],
    [{ ...ok, land: 'skyhenge' }, 'no such world'],
  ]) {
    await page.evaluate(
      v => (localStorage.removeItem('skyhenge-run'), localStorage.setItem('skyhenge-place', v), game.toTitle(), game.menu.hangar()),
      typeof bad === 'string' ? bad : JSON.stringify(bad),
    );
    if ((await text(page, 'launch')) !== 'Fly home') check(false, 'a damaged place is ignored: ' + why);
  }
  await page.evaluate(v => (localStorage.setItem('skyhenge-place', v), game.toTitle(), game.menu.open('saves')), JSON.stringify(ok));
  check(/At the Void Scorpion/.test(await text(page, 'slotList')), 'Load game says where it is');
  await page.click('.drop[aria-label="Delete Save 1"]');
  await page.click('#askYes');
  check((await stored(page, 'place')) === null, 'and deleting the save deletes it');
  check(!errors.length, 'no errors ' + errors.join(' | '));
  await context.close();
};

/** On a phone, where the browser may keep nothing at all. */
const phone = async (browser, url, w, h, blocked) => {
  const { page, context, errors } = await openGame(browser, url, {
      w,
      h,
      phone: true,
      desert: true,
      before: `localStorage.getItem('skyhenge-levels') ?? localStorage.setItem('skyhenge-levels', '${JSON.stringify(LEVELS)}');${blocked ? "Storage.prototype.setItem = () => { throw new Error('blocked'); };" : ''}`,
    }),
    name = `${w}x${h}`;
  await page.evaluate(() => game.progress.home || game.progress.beat('skyhenge', 300)); // where nothing can be stored, it is still known until the page is closed
  await win(page);
  await page.evaluate(() => {
    for (let i = 0; i < 60; i++) game.tick(1 / 60);
  });
  await page.tap('#btnPause');
  const fits = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('button, p')]
          .filter(e => e.offsetHeight && getComputedStyle(e).visibility === 'visible' && e.closest('#pause, #title'))
          .every(e => (r => r.left >= -0.5 && r.right <= innerWidth + 0.5 && r.top >= -0.5 && r.bottom <= innerHeight + 0.5)(e.getBoundingClientRect())),
      ),
    said = await text(page, 'pauseSay');
  check(/void crystals/.test(said) && /blocks saving/.test(said) === !!blocked, `${name}: the pause screen says where you will come back ${said}`);
  check(await fits(), `${name}: and all of it fits`);
  await page.waitForTimeout(600); // it fades in
  await shot(page, `place-pause-${name}`);
  // the smallest screens there are, where what doesn't fit is scrolled to, with the longest line
  for (const [sw, sh] of w < h ? [[375, 548]] : [[667, 325], [812, 326]]) {
    await page.setViewportSize({ width: sw, height: sh });
    await page.waitForTimeout(100);
    await shot(page, `place-pause-${sw}x${sh}`);
    const reach = await page.evaluate(() =>
      [...document.querySelectorAll('#pause button, #pause p')]
        .filter(e => e.offsetHeight)
        .every(e => {
          e.scrollIntoView({ block: 'nearest' });
          const r = e.getBoundingClientRect();
          return r.left >= -0.5 && r.right <= innerWidth + 0.5 && r.top >= -0.5 && r.bottom <= innerHeight + 0.5;
        }),
    );
    check(reach, `${name}: all of it can be reached at ${sw}x${sh}`);
  }
  await page.setViewportSize({ width: w, height: h });
  await page.tap('#quit');
  await run(page, 2);
  check(await page.isVisible('#goOn'), `${name}: Continue is on the menu`);
  await page.tap('#goOn');
  await arrive(page);
  await run(page, 30);
  const n = await now(page);
  check(n.state === 'done' && n.left === 3 && n.phase === 'PLAYING', `${name}: and goes back ${JSON.stringify(n)}`);
  await shot(page, `place-back-${name}`);
  check(!errors.length, `${name}: no errors ${errors.join(' | ')}`);
  await context.close();
};

export default async ({ browser, url }) => {
  await Promise.all([through(browser, url), around(browser, url), phone(browser, url, 393, 660, true), phone(browser, url, 734, 343, false)]);
};
