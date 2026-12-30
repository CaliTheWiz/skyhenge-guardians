/* The page each world has: dark shapes until something is found, nothing told of what they are, and each find in its place, on the main menu
   and in the collection. And what counts as finding the secrets of Skyhenge. Those of the desert are found in sand and wells, the dive in vents. */
import { check, openGame, reopen, run, shot } from './lib.mjs';

/** What a save's pages show: the name of each world, then a line for each thing in it, `kind` for a dark shape. */
const read = (page, box) =>
  page.evaluate(
    box =>
      [...document.querySelectorAll(`${box} section`)].map(s => ({
        name: s.querySelector('h3').textContent,
        tiles: [...s.querySelectorAll('li')].map(l => (l.className === 'got' ? l.querySelector('b').textContent + (l.querySelector('i') ? ' ' + l.querySelectorAll('u.on').length : '') : '?' + l.textContent)),
        dark: new Set([...s.querySelectorAll('li:not(.got)')].map(l => l.querySelector('em').outerHTML + !!l.querySelector('svg'))).size,
        foot: s.querySelector('p').innerText.replace(/\s+/g, ' ').trim(),
      })),
    box,
  );
const flat = l => l.map(s => `${s.name}: ${s.tiles.join(', ')} (${s.foot})`).join(' | ');

export default async ({ browser, url }) => {
  const { page, context, errors } = await openGame(browser, url, {
      w: 1280,
      h: 720,
      before: () => {
        if (localStorage.getItem('skyhenge-levels')) return;
        localStorage.setItem('skyhenge-levels', '{"all":false,"first":"interceptor","had":[],"beaten":[]}');
        localStorage.setItem('skyhenge-tunnel', '1');
      },
    }),
    main = () => page.evaluate(() => (game.state === 'TITLE' || game.toTitle(), game.menu.open('main')));
  await run(page, 2);
  await main();
  let s = await read(page, '#board');
  check(
    flat(s) === 'Skyhenge: ?Boss, ?Boss, Arrow, ?Skin, ?Secret, ?Secret (1 of 6 found) | Locked: ?Boss, ?Ship, ?Skin, ?Secret, ?Secret, ?Secret (0 of 6 found)',
    'a new save has the Arrow, and dark shapes with no names, in a world that has none either ' + flat(s),
  );
  check(s.every(q => q.dark === 1), 'and all of those are the same shape');
  await shot(page, 'pages-new');

  // the climb: only the whole of it, one ring after another
  const climbed = await page.evaluate(() => {
    game.start();
    const at = () => game.progress.won.found.join(),
      rings = game.world.rings.filter(r => r.climb),
      fly = list => list.forEach(r => game.passRing(r)),
      was = game.shop.runes;
    fly(rings.slice(1));
    const most = at();
    game.ringChain = 0; // the chain is lost
    fly(rings.slice(0, 1));
    const broken = at();
    game.ringChain = 0;
    fly(rings);
    const once = [at(), game.shop.runes - was];
    game.ringChain = 0;
    fly(rings);
    return { n: rings.length, most, broken, once, twice: game.shop.runes - was };
  });
  check(climbed.n === 13 && !climbed.most && !climbed.broken && climbed.once[0] === 'climb' && climbed.once[1] > 0 && climbed.twice === climbed.once[1], 'every ring round the volcano in one go is a find, and pays once ' + JSON.stringify(climbed));

  // what else a run finds, each in its place
  await page.evaluate(() => (game.keeperDown(), game.keeper.roam()));
  await main();
  s = await read(page, '#board');
  check(s[0].tiles.join() === 'Sky Dragon,?Boss,Arrow,?Skin,?Secret,Ring climb' && /^3 of 6/.test(s[0].foot), 'the Sky Dragon is on the page once it is free ' + flat(s));
  await page.evaluate(() => {
    game.locker.earn('interceptor');
    game.progress.beat('skyhenge');
    game.progress.openWell(3);
    game.progress.raced(101.234);
    window.said = [game.progress.raced(140), game.progress.raced(95.5)];
  });
  check((await page.evaluate(() => said.join())) === 'false,true', 'only a faster race is a better one');
  await main();
  s = await read(page, '#board');
  check(
    flat(s) === 'Skyhenge: Sky Dragon, Void Titan, Arrow, Redtail, ?Secret, Ring climb (5 of 6 found) | Sandhenge: ?Boss, ?Ship, ?Skin, Old wells 1, ?Secret, ?Secret (0 of 6 found Best race 1:35.5)',
    'the next world has its name once it is open, and its best race ' + flat(s),
  );
  await reopen(page);
  await page.evaluate(() => {
    for (let i = 0; i < 5; i++) game.progress.openWell(i);
    for (const id of ['crater', 'sleeper', 'racer']) game.progress.find(id);
    game.progress.beat('sandhenge');
    game.locker.earn('dragonfly');
    game.menu.open('collection');
  });
  s = await read(page, '#tWorlds');
  check(s.every(q => /^6 of 6/.test(q.foot)) && !/\?/.test(flat(s)) && s.length === 2, 'both can be filled, and nothing says that there is more: ' + flat(s));
  await shot(page, 'pages-full');
  await page.evaluate(() => (game.progress.beat('foxwood'), game.menu.open('collection')));
  s = await read(page, '#tWorlds');
  check(s.length === 3 && s[2].tiles.join() === 'Ninetail,Shard,?Skin', 'the wood gets its page when it is won ' + flat(s));
  await page.evaluate(() => game.menu.open('saves'));
  check(/14 of 15 found/.test(await page.textContent('.slot')), 'a save says how much of it is found ' + (await page.textContent('.slot')));
  check(!errors.length, 'no errors ' + errors.join(' | '));
  await context.close();
};
