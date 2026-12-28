/* A run is kept at every crystal and boss and comes back after the page is closed; three saves stay apart; what was on the
   device before there were three belongs to Save 1. A new save starts with one ship and no skins, wins the rest, and is only
   ever put over another after asking. With mouse and keys, a finger and a controller. */
import { check, controller, hangar, openGame, run, shot } from './lib.mjs';

const three = async (browser, url) => {
  const { page, context, errors } = await openGame(browser, url, {
      w: 960,
      h: 540,
      before: () => {
        // a device from before there were three saves
        if (localStorage.getItem('skyhenge-slot')) return;
        localStorage.setItem('skyhenge-ship', 'phantom');
        localStorage.setItem('skyhenge-best', JSON.stringify({ time: 200, splits: [20, 40] }));
        localStorage.setItem('skyhenge-skins', JSON.stringify({ earned: ['phantom'], worn: ['phantom'] }));
        localStorage.setItem(
          'skyhenge-board',
          JSON.stringify([{ id: 'a', name: 'PILOT', score: 9000, time_seconds: 200, chassis: 'orrery', created_at: '2026-01-01T00:00:00Z' }]),
        );
      },
    }),
    text = id => page.evaluate(i => document.getElementById(i).textContent, id),
    now = () =>
      page.evaluate(() => ({
        state: game.state,
        stage: game.stage,
        ship: game.ship,
        score: game.score,
        spent: +game.elapsed.toFixed(3),
        left: game.time,
        crystals: game.crystals.list.filter(c => c.alive).map(c => c.i),
        kept: JSON.parse(localStorage.getItem('skyhenge-run') ?? 'null'),
      })),
    reopen = async () => {
      await page.reload();
      await page.waitForFunction(() => window.game);
      await run(page, 2);
      await page.click('#tap');
    },
    hit = i => page.evaluate(n => game.shatter(game.crystals.list[n]), i);

  await run(page, 10);
  let s = await page.evaluate(() => ({ ship: game.ship, best: game.best.time, phantom: game.locker.of('phantom'), skins: JSON.parse(localStorage.getItem('skyhenge-skins')).earned, rows: game.board.saved.length }));
  check(s.ship === 'phantom' && s.best === 200 && s.phantom === 'relic' && s.rows === 1 && s.skins.includes('orrery'), 'what was on the device is in Save 1 ' + JSON.stringify(s));
  check((await text('hangarName')) === 'Save 1' && (await text('launch')) === 'Fly home' && (await text('over')) === 'New run', 'the ships of Save 1, with nothing to continue');

  // a run, kept at a crystal
  await page.click('#over');
  await run(page, 60);
  await page.keyboard.press('Escape');
  check((await text('quit')) === 'Main menu' && /Break a crystal/.test(await text('pauseSay')), 'before the first crystal there is no place to save');
  await page.click('#resume');
  await hit(1);
  await run(page, 90);
  const flown = await now();
  check(flown.kept?.at === 'canyon' && JSON.stringify(flown.kept.broken) === '[1]', 'a broken crystal saves the run by itself');
  await page.keyboard.press('Escape');
  check((await text('quit')) === 'Save and quit' && /in the lava canyon, with the crystals you broke still gone/.test(await text('pauseSay')), 'the pause menu says where you will come back');
  await shot(page, 'saves-pause');
  await page.click('#quit');
  await run(page, 2);
  check((await page.isVisible('#goOn')) && (await text('goOnSay')) === 'Save 1, Shadow', 'the main menu offers to continue, and says what');
  check(!/crystal/.test(await text('title')), 'without counting crystals');
  await reopen();
  check(await page.isVisible('#goOn'), 'and still does after the page is closed and opened');
  await shot(page, 'saves-title');
  await page.click('#goOn');
  await run(page, 1);
  let r = await now();
  check(
    r.state === 'PLAYING' && r.ship === 'phantom' && String(r.crystals) === '0,2,3' && r.score === flown.kept.score && Math.abs(r.spent - flown.spent) < 0.1 && r.left > 134,
    'Continue brings back the crystals, score, ship and clock ' + JSON.stringify({ ...r, kept: 0 }),
  );
  await run(page, 60);
  await shot(page, 'saves-back');

  // another ship is a new run, and the kept one stays until that run has something to keep
  await page.keyboard.press('Escape');
  await page.click('#quit');
  await page.waitForTimeout(150);
  await page.click('#loadGame');
  await page.click('#slotList .slot:nth-child(1)');
  check((await text('launch')) === 'Continue' && (await text('goSay')) === 'In the lava canyon.' && (await page.isVisible('#over')), 'its own page offers it too, or home');
  await page.keyboard.press('Digit1');
  check((await text('launch')) === 'Fly home' && (await text('over')) === 'New run' && /saved run is in the Shadow/.test(await text('goSay')), 'with another ship picked, it says which ship the kept run is in');
  await page.click('#over');
  await run(page, 30);
  r = await now();
  check(r.ship === 'interceptor' && r.crystals.length === 4 && r.kept.ship === 'phantom', 'a new run leaves the kept one alone at first');
  await page.keyboard.press('Escape');
  check(/kept until/.test(await text('pauseSay')), 'and the pause menu says so');
  await page.click('#quit');
  await page.waitForTimeout(150);
  await page.click('#goOn');
  await run(page, 1);
  check((await now()).ship === 'phantom', 'Continue goes back to the ship the run was flown in');

  // every other place, each time after closing the page
  for (const i of [0, 2, 3]) await hit(i);
  r = await now();
  check(r.stage === 'keeper' && r.kept.at === 'keeper', 'saved before the Sky Dragon');
  await reopen();
  await page.keyboard.press('Enter');
  await run(page, 2);
  r = await now();
  check(r.stage === 'keeper' && (await page.evaluate(() => game.keeper.active)), 'and comes back to it, with the Enter key');
  await page.evaluate(() => (game.keeperDown(), game.keeper.roam()));
  const half = await page.evaluate(() => [game.canyonTime, game.elapsed]);
  check(half[0] > 0 && half[0] === half[1], 'the canyon is timed on its own ' + half);
  await hit(6);
  await hit(4);
  await reopen();
  check((await page.evaluate(() => JSON.parse(localStorage.getItem('skyhenge-run')).canyon)) === half[0], 'and its time is kept with the run');
  await page.keyboard.press('Space');
  await run(page, 30);
  r = await now();
  check(r.stage === 'islands' && String(r.crystals) === '5,7,8,9', 'the islands come back with the same crystals gone ' + r.crystals);
  await shot(page, 'saves-islands');
  for (const i of r.crystals) await hit(i);
  check((await now()).kept.at === 'warden', 'saved before the Void Titan');
  const before = (await now()).kept;
  await reopen();
  await page.click('#goOn');
  await run(page, 5);
  r = await now();
  check(r.stage === 'warden' && r.kept.left <= Math.max(before.left, 90) + 0.01, 'back at the Void Titan, with no extra time to be had by coming back');
  await page.evaluate(() => ((game.score = 5000), game.lose('hull')));
  check((await text('carry')) === 'Continue from the Void Titan', 'losing keeps the place');
  await page.evaluate(() => game.start(true));
  await page.evaluate(() => {
    for (let i = 0; i < 900 && game.state !== 'PLAYING'; i++) game.tick(1 / 60); // it arrives first
    game.warden.phase = 'dying';
    game.win();
    for (let i = 0; i < 900 && game.state !== 'SUMMARY'; i++) game.tick(1 / 60);
  });
  r = await now();
  check(r.kept === null && (await page.evaluate(() => game.best.time)) === 200, 'winning clears the run, and a continued one sets no best time');
  check(/one go/.test(await text('sSay')), 'and the end screen says why');
  await page.waitForTimeout(900); // the medal lands
  await shot(page, 'saves-won');
  await page.evaluate(() => document.getElementById('hangar').click());

  // three saves
  check((await text('goOnSay')) === 'Save 1, at home in Skyhenge', 'with no run left, Continue goes home');
  await page.click('#loadGame');
  check((await page.locator('#slotList .slot').count()) === 3 && (await page.locator('#slotList .slot:disabled').count()) === 2, 'three saves, and the empty ones cannot be loaded');
  await shot(page, 'saves-pick');
  await page.keyboard.press('Space');
  await page.waitForTimeout(50);
  check((await now()).state === 'TITLE' && (await text('hangarName')) === 'Save 1', 'picking a save opens its ships and never starts a run by itself');
  await page.keyboard.press('Escape');
  check((await page.isVisible('#slotList')) && (await page.evaluate(() => document.activeElement.className)) === 'slot on', 'Escape goes back to the saves');
  await page.keyboard.press('Escape');
  check(await page.isVisible('#menu'), 'and again to the main menu');
  // Save 1 has everything, so a new one may start in any ship
  await page.click('#newGame');
  s = await page.evaluate(() => ({ ship: game.ship, locked: document.querySelectorAll('#ships .locked:not([hidden])').length, skin: document.getElementById('skinRelic').classList.contains('locked') }));
  check(s.ship === 'interceptor' && !s.locked && s.skin && (await text('hangarSay')) === 'Save 2', 'with everything won once, a new game may start in any ship it shows, and wears no skin ' + JSON.stringify(s));
  check((await page.evaluate(() => localStorage.getItem('skyhenge-slot'))) !== '2', 'nothing is begun by looking');
  await page.keyboard.press('Digit5');
  await page.click('#launch');
  await run(page, 5);
  s = await page.evaluate(() => ({ ship: game.ship, best: game.best.time, earned: [...game.locker.earned], rows: game.board.saved.length }));
  check(s.ship === 'dragonfly' && s.best === null && !s.earned.length && s.rows === 1, 'Save 2 starts new in the Spark, and shares the leaderboard ' + JSON.stringify(s));
  await hit(0);
  await reopen();
  check((await text('goOnSay')) === 'Save 2, Spark', 'Save 2 is remembered');
  await page.click('#loadGame');
  await page.click('#slotList .slot:nth-child(2)');
  s = await page.evaluate(() => ({ open: [...document.querySelectorAll('#ships .ship:not(.locked)')].map(e => e.dataset.k).join(), one: localStorage.getItem('skyhenge-ship') }));
  check(s.open === 'dragonfly' && s.one === 'phantom', 'with only the ship it was begun in, and Save 1 is untouched ' + JSON.stringify(s));
  await page.keyboard.press('Digit3');
  check((await page.isDisabled('#launch')) && /^Locked/.test(await text('goSay')), 'a locked ship can be looked at but not flown');
  await page.keyboard.press('Enter');
  await run(page, 2);
  check((await now()).state === 'TITLE', 'not with a key either');
  await page.click('#pHangar .back');
  await page.click('#slotList .slot:nth-child(1)');
  s = await page.evaluate(() => ({ ship: game.ship, best: game.best.time, relic: game.locker.of('phantom'), launch: document.getElementById('launch').textContent }));
  check(s.ship === 'phantom' && s.best === 200 && s.relic === 'relic' && s.launch === 'Fly home', 'back to Save 1, all as it was ' + JSON.stringify(s));

  // with all three in use, one has to be given up, and only after asking
  await page.evaluate(() => (localStorage.setItem('skyhenge-3-ship', 'needle'), game.toTitle()));
  await page.click('#newGame');
  check(/Pick one to replace/.test(await text('savesSay')), 'with every save in use, a new game asks which to replace');
  await page.click('#slotList .slot:nth-child(2)');
  check((await text('askHead')) === 'Replace Save 2?' && (await page.evaluate(() => document.activeElement.id)) === 'askNo', 'and asks again, with the safe answer selected');
  await shot(page, 'saves-replace');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(50);
  check(await page.isVisible('#slotList'), 'which goes back');
  await page.click('#slotList .slot:nth-child(2)');
  await page.click('#askYes');
  check(await page.evaluate(() => !!localStorage.getItem('skyhenge-2-run')), 'the old save is still there until the new game starts');
  await page.click('#launch');
  await run(page, 2);
  s = await page.evaluate(() => ({ run: localStorage.getItem('skyhenge-2-run'), ship: localStorage.getItem('skyhenge-2-ship'), slot: localStorage.getItem('skyhenge-slot') }));
  check(!s.run && s.ship === 'interceptor' && s.slot === '2', 'then it is replaced ' + JSON.stringify(s));
  await page.evaluate(() => (localStorage.removeItem('skyhenge-3-ship'), game.takeSave(1), game.toTitle()));

  // deleting one, only after asking, and nothing of the others goes with it
  const kept = n => page.evaluate(i => Object.keys(localStorage).filter(k => (i === 1 ? /^skyhenge-(run|ship|skins|best|levels|tunnel|story)$/ : new RegExp(`^skyhenge-${i}-`)).test(k)).sort().join(' '), n),
    ones = await kept(1);
  await page.evaluate(() => (localStorage.setItem('skyhenge-3-ship', 'needle'), localStorage.setItem('skyhenge-3-best', '{"time":300,"splits":[]}'), game.toTitle()));
  await page.click('#loadGame');
  check((await page.locator('.drop').count()) === 3, 'every save can be deleted from Load game');
  await page.click('.drop[aria-label="Delete Save 3"]');
  check((await text('askHead')) === 'Delete Save 3?' && (await text('askYes')) === 'Delete it' && (await page.evaluate(() => document.activeElement.id)) === 'askNo', 'after asking, with the safe answer selected');
  await page.click('#askNo');
  check((await kept(3)) !== '', 'which keeps it');
  await page.click('.drop[aria-label="Delete Save 3"]');
  await shot(page, 'saves-delete');
  await page.click('#askYes');
  check((await kept(3)) === '' && (await kept(1)) === ones && (await page.locator('.slot.empty').count()) === 1 && (await page.locator('.drop').count()) === 2, 'a deleted save is empty, and Save 1 is untouched ' + (await kept(3)));
  await page.click('#pSaves .back');
  await page.click('#newGame');
  check((await text('hangarSay')) === 'Save 3', 'and a new game goes there without asking');
  await page.click('#pHangar .back');
  await page.evaluate(() => (game.takeSave(2), game.toTitle()));
  await page.click('#loadGame');
  await page.click('.drop[aria-label="Delete Save 2"]');
  await page.click('#askYes');
  s = await page.evaluate(() => ({ slot: localStorage.getItem('skyhenge-slot'), ship: game.ship, best: game.best.time }));
  check(s.slot === '1' && s.ship === 'phantom' && s.best === 200, 'deleting the one in use goes over to another ' + JSON.stringify(s));

  // damaged and out of date runs are dropped
  for (const bad of ['{', '[]', '{"map":2}', '{"map":0,"ship":"phantom","at":"warden","broken":[],"score":1,"left":1,"spent":1,"flow":1}', '{"map":2,"ship":"phantom","at":"canyon","broken":[0,1,2,3],"score":1,"left":1,"spent":1,"flow":1}', '{"map":2,"ship":"toString","at":"warden","broken":[],"score":1,"left":1,"spent":1,"flow":1}']) {
    await page.evaluate(v => localStorage.setItem('skyhenge-run', v), bad);
    if ((await page.evaluate(() => (game.menu.hangar(1), document.getElementById('launch').textContent))) !== 'Fly home') check(false, 'a damaged run is ignored: ' + bad);
  }

  await page.evaluate(() => (localStorage.removeItem('skyhenge-run'), game.toTitle()));

  // with a controller alone
  await page.evaluate(() => localStorage.setItem('skyhenge-3-run', JSON.stringify({ map: 2, ship: 'needle', at: 'islands', broken: [5], score: 700, left: 100, spent: 80, flow: 2 })));
  const pad = await controller(page),
    press = async (...b) => {
      await pad({ b });
      await run(page, 1);
      await pad();
      await run(page, 12);
    },
    focus = () => page.evaluate(() => document.activeElement.id || document.activeElement.className),
    hunt = async (id, ways) => {
      for (const w of ways) if ((await focus()) !== id) await press(w);
      return (await focus()) === id;
    };
  await press(12);
  check(await hunt('loadGame', [13, 13, 13, 13]), 'the controller reaches Load game ' + (await focus()));
  await press(0);
  check(/slot on/.test(await focus()), 'A opens the saves, with the one in use selected ' + (await focus()));
  await press(13);
  check((await focus()) === 'drop', 'down from a save is deleting it');
  await press(0);
  check((await focus()) === 'askNo', 'which asks first');
  await press(1);
  check(/slot on/.test(await focus()), 'and B keeps it ' + (await focus()));
  await press(1);
  check((await focus()) === 'loadGame', 'B goes back to where it was');
  await press(0);
  await press(15);
  await press(15);
  await press(0);
  check((await text('hangarName')) === 'Save 3' && (await text('launch')) === 'Continue', 'and picks the third');
  await press(9);
  await run(page, 2);
  r = await now();
  check(r.state === 'PLAYING' && r.stage === 'islands' && r.ship === 'needle' && r.crystals.length === 5, 'Menu continues its run');
  check(!errors.length, 'no errors ' + errors.join(' | '));
  await context.close();

  // a finger on a phone, and a browser that keeps nothing
  const phone = await openGame(browser, url, {
    w: 393,
    h: 660,
    phone: true,
    fresh: true,
    tap: true,
    before: () => {
      Storage.prototype.setItem = () => {
        throw new Error('blocked');
      };
    },
  }).catch(e => ({ failed: e }));
  if (phone.failed) return check(false, 'opens with storage blocked ' + phone.failed.message);
  const p = phone.page;
  await run(p, 2);
  await p.evaluate(() => game.menu.open('saves'));
  check(/blocks saving/.test(await p.evaluate(() => document.getElementById('savesSay').textContent)), 'says so when the browser keeps nothing');
  await p.tap('#pSaves .back');
  await p.tap('#newGame');
  check((await p.locator('#ships .locked:not([hidden])').count()) === 5, 'a first game starts with one ship');
  await p.tap('#launch');
  await run(p, 5);
  await p.evaluate(() => game.shatter(game.crystals.list[2]));
  await run(p, 5);
  await p.tap('#btnPause');
  await p.tap('#quit');
  await run(p, 2);
  await p.tap('#goOn');
  await run(p, 2);
  check((await p.evaluate(() => game.crystals.left)) === 3, 'and Continue still works until the page is closed');
  await p.tap('#btnPause');
  await p.tap('#quit');
  await run(p, 2);
  await p.tap('#loadGame');
  await p.tap('.drop');
  await shot(p, 'saves-delete-phone');
  await p.tap('#askYes');
  check((await p.isDisabled('#loadGame')) && !(await p.isVisible('#goOn')), 'deleting the only save leads back to the main menu, with nothing to load');
  check(!phone.errors.length, 'no errors ' + phone.errors.join(' | '));
  await phone.context.close();
};

/** What the ships and skins that a new save has yet to win are called, and some of what they can do. */
const WORDS = ['Hammer', 'Shadow', 'Halo', 'Spark', 'Needle', 'Shard', 'Ringback', 'Nightfin', 'Starscale', 'Glasswing', 'Rubythroat', 'Ninetail'];
/** Which of `words` can be read on the page that is up, or are read out from it. */
const tells = (page, words) =>
  page.evaluate(words => {
    const p = [...document.querySelectorAll('#title .page')].find(e => e.offsetHeight),
      all = p.innerText + ' ' + [...p.querySelectorAll('[aria-label]')].map(e => e.ariaLabel).join(' ');
    return words.filter(w => new RegExp(w, 'i').test(all));
  }, words);
/** Whether the ship on show is all one flat dark. */
const dark = page =>
  page.evaluate(() => {
    const worn = new Set();
    game.skiff.body.group.traverse(o => o.material && [o.material].flat().forEach(m => m.visible && worn.add(m)));
    return worn.size === 1 && [...worn][0].type === 'MeshBasicMaterial' && Math.max(...[...worn][0].color.toArray()) < 0.01;
  });
/** A device the game has never been on: one ship, a skin and the rest to win, and three lists of times. */
const first = async (browser, url) => {
  const { page, context, errors } = await openGame(browser, url, { w: 960, h: 540, fresh: true, tap: true }),
    text = id => page.evaluate(i => document.getElementById(i).textContent, id),
    locked = q => page.locator(q + '.locked:not([hidden])').count(),
    column = (k, what) => page.locator(`#board [data-k="${k}"] .${what}`).allTextContents();
  await run(page, 2);
  await page.keyboard.press('Enter');
  check((await page.isDisabled('#loadGame')) && !(await page.isVisible('#goOn')), 'first time: nothing to load or continue');
  await page.click('#newGame');
  check((await locked('#ships .ship')) === 5 && (await locked('#skinRelic')) === 1, 'first time: the Arrow and five locked ships, with its skin locked too');
  await page.click('#skinRelic');
  check(/win this skin/.test(await text('say')) && (await dark(page)) && !(await tells(page, ['Redtail'])).length, 'first time: a skin still to be won is only an outline, with no name ' + (await tells(page, ['Redtail'])));
  // nothing on any page may tell what is still to come
  const names = await page.evaluate(() => Object.keys(game.skiff.bodies)),
    seen = [];
  for (const k of names.slice(1))
    if (await page.isVisible(`#ships [data-k="${k}"]`)) {
      await page.click(`#ships [data-k="${k}"]`);
      if (!(await dark(page))) seen.push(k + ' shows its hull');
      if ((await page.isVisible('#info .stats')) || (await page.isVisible('#skins')) || (await text('say'))) seen.push(k + ' shows its stats, skin or words');
      seen.push(...(await tells(page, WORDS)));
    }
  await page.click('#pHangar .back');
  check(await page.evaluate(() => game.ship === 'interceptor') && !(await dark(page)), 'first time: going back brings out the ship that can be flown');
  await page.click('#collection');
  for (const tab of ['ships', 'skins']) {
    await page.click(`#shelf [data-k="${tab}"]`);
    for (const b of await page.locator(tab === 'ships' ? '#tShips .locked:not([hidden])' : '#skinList .locked:not([hidden])').all()) {
      await b.click();
      if (!(await dark(page))) seen.push(tab + ' shows a hull in the collection');
      seen.push(...(await tells(page, [...WORDS, 'Redtail'])));
    }
  }
  check(!seen.length, 'first time: no name, number, word or hull of a ship still to be won is on show ' + [...new Set(seen)]);
  await page.click('#pCollection .back');
  await page.click('#newGame');
  await page.click('#launch');
  await run(page, 2);
  check(await page.evaluate(() => game.state === 'PLAYING' && game.skinOn === 'craft' && game.ship === 'interceptor') && !(await dark(page)), 'first time: but is not flown');
  await page.evaluate(() => {
    game.elapsed = 70;
    game.keeperDown();
    game.keeper.roam();
    game.elapsed = 150;
    game.win();
    for (let i = 0; i < 900 && game.state !== 'SUMMARY'; i++) game.tick(1 / 60);
    document.getElementById('callsign').value = 'ZED';
    game.saveScore();
    game.progress.won = { ...game.progress.won, had: ['interceptor', 'vanguard', 'phantom', 'orrery', 'dragonfly', 'needle'] };
    game.progress.beat('sandhenge');
    game.toTitle();
  });
  const place = async k => (await column(k, 'name')).indexOf('ZED'),
    times = await Promise.all(['game', 'canyon', 'islands'].map(async k => (await column(k, 'time'))[await place(k)]));
  check(times[0].startsWith('2:3') && times[1] === '1:10.0' && times[2].startsWith('1:2'), 'first time: a win is on all three lists, each with its own time ' + times);
  await shot(page, 'saves-board');
  await hangar(page);
  check(!(await locked('#ships .ship')) && !(await locked('#skinRelic')), 'first time: every ship won is open there, and the skin of the one that did it');
  await page.click('#pHangar .back');
  await page.click('#newGame');
  check((await locked('#ships .ship')) === 5, 'first time: a second save starts over with the Arrow, as not every skin is won');
  // a run that only gets through the first half counts there alone
  await page.evaluate(() => {
    game.menu.hangar(1);
    game.start();
    game.elapsed = 50;
    game.keeperDown();
    game.lose('hull');
    for (let i = 0; i < 900 && game.state !== 'SUMMARY'; i++) game.tick(1 / 60);
    document.getElementById('callsign').value = 'HALF';
    game.saveScore();
    game.toTitle();
  });
  check((await column('canyon', 'name')).includes('HALF') && !(await column('game', 'name')).includes('HALF'), 'first time: a lost run still counts for the half it finished');
  // the times to beat stand among the runs, and are nobody's
  const list = await page.evaluate(() => [...document.querySelectorAll('#board [data-k="game"] li')].map(e => e.textContent));
  check(list.length === 4 && /^1ZEDArrow2:3/.test(list[0]) && /^GoldBeaten4:20/.test(list[1]) && /^SilverBeaten/.test(list[2]) && /^BronzeBeaten/.test(list[3]), 'first time: the win comes first, over the three times it beat ' + list);

  // the collection shows what is won, and trying things on there changes nothing
  await page.click('#collection');
  const tabs = () => page.locator('#shelf > .tabs button').allTextContents();
  check((await tabs()).join() === 'Ships 6 of 6,Skins 1 of 6' && (await text('shelfSay')) === 'Save 1', 'first time: the collection counts ships and skins ' + (await tabs()));
  await page.click('#shelf [data-k="skins"]');
  await page.click('#skinList [data-k="vanguard"]');
  check((await page.evaluate(() => game.ship === 'vanguard' && game.skinOn === 'relic')) && (await dark(page)), 'first time: the outline of a skin can be looked at there');
  await page.click('#shelf [data-k="ships"]');
  await page.click('#tShips [data-k="vanguard"]');
  check(!(await dark(page)) && (await text('bookShip')) === 'Hammer', 'first time: and a ship that is won is shown whole');
  await page.click('#pCollection .back');
  check(await page.evaluate(() => game.ship === 'interceptor' && game.skinOn === 'craft' && localStorage.getItem('skyhenge-ship') === 'interceptor'), 'first time: and is not put on');

  // a name for a save, with whatever the lettering can't write left out
  await page.click('#loadGame');
  await page.click('.slot');
  await page.click('#rename');
  await page.keyboard.type('José_ <b>Wm 123456');
  check((await page.inputValue('#saveName')) === 'Jose bWm 123', 'a name keeps to letters the game has, and to its length ' + (await page.inputValue('#saveName')));
  await page.fill('#saveName', "Zoe's run");
  await page.keyboard.press('Enter');
  check((await text('hangarName')) === "Zoe's run" && (await page.evaluate(() => document.activeElement.id)) === 'rename', 'Enter keeps it');
  await page.click('#rename');
  await page.fill('#saveName', 'Nope');
  await page.keyboard.press('Escape');
  check((await text('hangarName')) === "Zoe's run", 'Escape does not');
  await shot(page, 'saves-named');
  await page.click('#pHangar .back');
  check(/^Zoe's run/.test(await page.textContent('.slot')) && (await page.getAttribute('.drop', 'aria-label')) === "Delete Zoe's run", 'Load game shows it');
  await page.click('.drop');
  check((await text('askHead')) === "Delete the save Zoe's run?", 'and so does the question before deleting it');
  await page.click('#askNo');
  await page.click('#pSaves .back');
  check((await text('goOnSay')).startsWith("Zoe's run, "), 'and Continue');
  // a new game can be named before it starts, and nothing is kept until it does
  await page.click('#newGame');
  check((await text('hangarSay')) === 'Save 2', 'a new game goes by its number');
  await page.click('#rename');
  await page.fill('#saveName', 'Sam');
  await page.click('#nameYes');
  check((await text('hangarSay')) === 'Sam' && !(await page.evaluate(() => localStorage.getItem('skyhenge-2-name'))), 'or by a name, which waits for Start');
  await page.click('#launch');
  await run(page, 2);
  check((await page.evaluate(() => localStorage.getItem('skyhenge-2-name'))) === '"Sam"', 'and is kept then');
  await page.evaluate(() => game.toTitle());
  await page.click('#loadGame');
  await page.click('.drop[aria-label="Delete Sam"]');
  await page.click('#askYes');
  check(!(await page.evaluate(() => localStorage.getItem('skyhenge-2-name'))) && /^Save 2/.test(await page.locator('.slot').nth(1).textContent()), 'deleting a save takes its name along');
  await page.click('#pSaves .back');

  // the volumes: each moves its own half of the sound, echoes too, and is remembered
  await page.click('#settings');
  const vol = (k, v) => page.evaluate(([a, b]) => { const e = document.querySelector(`#tOptions .vol[data-k=${a}]`); e.value = b; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, [k, v]),
    gains = async () => (await page.waitForTimeout(400), page.evaluate(() => ['master', 'wet', 'music', 'musicWet', 'out'].map(k => +game.audio[k].gain.value.toFixed(2)).join()));
  check((await gains()) === '0.8,0.5,0.72,0.5,1', 'the sound starts as loud as it is made ' + (await gains()));
  await vol('music', '0.5');
  check((await gains()) === '0.8,0.5,0.18,0.13,1', 'half the music ' + (await gains()));
  await page.keyboard.press('KeyM');
  check((await gains()).endsWith(',0'), 'mute silences everything, echoes too');
  await vol('effects', '0');
  check((await gains()) === '0,0,0.18,0.13,1', 'no effects; and moving a volume ends the mute ' + (await gains()));
  await page.evaluate(() => (game.start(), game.pause()));
  check(await page.evaluate(() => [...document.querySelectorAll('.vol')].map(e => e.value).join() === '0.5,0,0.5,0'), 'the pause screen has the same two');
  const at = () => page.evaluate(() => game.audio.ctx.state);
  await page.waitForTimeout(200);
  const before = await at();
  await page.evaluate(() => { const e = document.querySelector('#pause .vol'); e.value = 0.7; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(300);
  const during = await at();
  await page.waitForTimeout(1500);
  check(before === 'suspended' && during === 'running' && (await at()) === 'suspended', `where it is silent but while you set one: ${before}, ${during}, ${await at()}`);
  await page.reload();
  await page.waitForFunction(() => window.game);
  check(await page.evaluate(() => game.audio.volume.music === 0.7 && game.audio.volume.effects === 0), 'and they are remembered');
  check(!errors.length, 'first time: no errors ' + errors.join(' | '));
  await context.close();
};

export default async ({ browser, url }) => {
  await Promise.all([three(browser, url), first(browser, url)]);
};
