/* What there is to find is found by playing: each secret pays once in a save, and no screen says that there are any, how many, or which have
   been found. The ring climb of Skyhenge is tried here, the dive in vents, and those of the desert in sand and wells. */
import { check, openGame, reopen, run, shot } from './lib.mjs';

/** All that the menu says, page by page. */
const words = page =>
  page.evaluate(() => {
    if (game.state !== 'TITLE') game.toTitle();
    const out = {};
    for (const [p, tabs] of Object.entries({ main: [''], saves: [''], collection: ['ships', 'skins'], settings: ['options', 'controls'] }))
      for (const t of tabs) {
        game.menu.open(p);
        if (t) game.menu.turn(t);
        out[`${p} ${t}`.trim()] = document.querySelector(`#title .page:is([style*="grid"], #p${p[0].toUpperCase()}${p.slice(1)})`).innerText.replace(/\s+/g, ' ');
      }
    game.menu.open('main');
    return out;
  });

export default async ({ browser, url }) => {
  const { page, context, errors } = await openGame(browser, url, {
    w: 1280,
    h: 720,
    before: () => {
      if (localStorage.getItem('skyhenge-levels')) return;
      localStorage.setItem('skyhenge-levels', '{"all":false,"first":"interceptor","had":[],"beaten":[]}');
      localStorage.setItem('skyhenge-tunnel', '1');
    },
  });
  await run(page, 2);
  const before = await words(page);
  check(Object.values(before).every(t => t.length > 10) && !/secret|found|crater|climb|well|sleep|\bbest\b/i.test(Object.values(before).join(' ')), 'no page of the menu says that there is something to find ' + JSON.stringify(before.main));
  await shot(page, 'finds-menu');
  check((await page.evaluate(() => [...document.querySelectorAll('#shelf > .tabs button')].map(t => t.textContent).join(' | '))) === 'Ships 1 of 6 | Skins 0 of 6', 'the collection has a tab for ships and one for skins');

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

  const race = await page.evaluate(() => [game.progress.raced(101.234), game.progress.raced(140), game.progress.raced(95.5)].join());
  check(race === 'false,false,true', 'only a faster race is a better one ' + race);
  await page.evaluate(() => {
    for (let i = 0; i < 4; i++) game.progress.openWell(i); // the fifth would win a skin, and that does show (see wells)
    for (const id of ['crater', 'sleeper', 'racer']) game.progress.find(id);
  });
  await reopen(page);
  const kept = await page.evaluate(() => ({ found: [...game.progress.won.found].sort().join(), race: game.progress.won.race, again: game.progress.find('climb') }));
  check(kept.found === 'climb,crater,racer,sleeper' && kept.race === 95.5 && !kept.again, 'the save keeps what was found, so none of it pays again ' + JSON.stringify(kept));
  const after = await words(page),
    told = Object.keys(before).filter(k => k !== 'saves' && k !== 'main' && after[k] !== before[k]);
  check(!told.length && !/secret|found|crater|climb|well|sleep|\bbest\b/i.test(Object.values(after).join(' ')), 'and with all of it found the menu says no more than before ' + told);
  check(!errors.length, 'no errors ' + errors.join(' | '));
  await context.close();
};
