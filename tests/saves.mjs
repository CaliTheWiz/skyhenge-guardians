/* A run is kept at every crystal and boss and comes back after the page is closed; three saves stay apart; what was on the
   device before there were three belongs to Save 1. With mouse and keys, a finger and a controller. */
import { check, controller, openGame, run, shot } from './lib.mjs';

export default async ({ browser, url }) => {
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
    },
    hit = i => page.evaluate(n => game.shatter(game.crystals.list[n]), i);

  await run(page, 10);
  let s = await page.evaluate(() => ({ ship: game.ship, best: game.best.time, phantom: game.locker.of('phantom'), skins: JSON.parse(localStorage.getItem('skyhenge-skins')).earned, rows: game.board.saved.length }));
  check(s.ship === 'phantom' && s.best === 200 && s.phantom === 'relic' && s.rows === 1 && s.skins.includes('orrery'), 'what was on the device is in Save 1 ' + JSON.stringify(s));
  check((await text('slots')) === 'Save 1' && (await text('launch')) === 'Fly home' && (await text('other')) === 'New run', 'the menu opens on Save 1, with nothing to continue');

  // a run, kept at a crystal
  await page.click('#other');
  await run(page, 60);
  await page.keyboard.press('Escape');
  check((await text('quit')) === 'Main menu' && /Break a crystal/.test(await text('pauseSay')), 'before the first crystal there is no place to save');
  await page.click('#resume');
  await hit(1);
  await run(page, 90);
  const flown = await now();
  check(flown.kept?.at === 'canyon' && JSON.stringify(flown.kept.broken) === '[1]', 'a broken crystal saves the run by itself');
  await page.keyboard.press('Escape');
  check((await text('quit')) === 'Save and quit' && /1 of 10 crystals/.test(await text('pauseSay')), 'the pause menu says where you will come back');
  await shot(page, 'saves-pause');
  await page.click('#quit');
  await run(page, 2);
  check((await text('launch')) === 'Continue' && (await text('saveSay')) === '1 of 10 crystals', 'the menu offers to continue');
  await reopen();
  check((await text('launch')) === 'Continue', 'and still does after the page is closed and opened');
  await shot(page, 'saves-title');
  await page.click('#launch');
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
  await page.keyboard.press('Digit1');
  check((await text('launch')) === 'Fly home' && (await text('other')) === 'Continue', 'with another ship picked, the kept run is on the small button');
  await page.evaluate(() => game.start());
  await run(page, 30);
  r = await now();
  check(r.ship === 'interceptor' && r.crystals.length === 4 && r.kept.ship === 'phantom', 'a new run leaves the kept one alone at first');
  await page.keyboard.press('Escape');
  check(/kept until/.test(await text('pauseSay')), 'and the pause menu says so');
  await page.click('#quit');
  await page.waitForTimeout(150);
  await page.click('#other');
  await run(page, 1);
  check((await now()).ship === 'phantom', 'the small Continue goes back to the ship the run was flown in');

  // every other place, each time after closing the page
  for (const i of [0, 2, 3]) await hit(i);
  r = await now();
  check(r.stage === 'keeper' && r.kept.at === 'keeper', 'saved before the Sky Dragon');
  await reopen();
  check((await text('saveSay')) === 'At the Sky Dragon', 'the menu names the boss');
  await page.keyboard.press('Enter');
  await run(page, 2);
  r = await now();
  check(r.stage === 'keeper' && (await page.evaluate(() => game.keeper.active)), 'and comes back to it, with the Enter key');
  await page.evaluate(() => (game.keeperDown(), game.keeper.roam()));
  await hit(6);
  await hit(4);
  await reopen();
  check((await text('saveSay')) === '6 of 10 crystals', 'saved among the islands');
  await page.keyboard.press('Space');
  await run(page, 30);
  r = await now();
  check(r.stage === 'islands' && String(r.crystals) === '5,7,8,9', 'the islands come back with the same crystals gone ' + r.crystals);
  await shot(page, 'saves-islands');
  for (const i of r.crystals) await hit(i);
  check((await now()).kept.at === 'warden', 'saved before the Void Titan');
  const before = (await now()).kept;
  await reopen();
  await page.click('#launch');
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
  await page.click('#slots');
  check((await page.locator('#slotList .slot').count()) === 3, 'three saves to pick from');
  await page.keyboard.press('Space');
  await page.waitForTimeout(50);
  check((await now()).state === 'TITLE', 'picking a save never starts a run by itself');
  await page.click('#slots');
  await shot(page, 'saves-pick');
  await page.keyboard.press('Escape');
  check(await page.evaluate(() => !game.choosing && document.getElementById('title').classList.contains('on')), 'Escape goes back to the menu');
  await page.click('#slots');
  await page.click('#slotList .slot:nth-child(2)');
  s = await page.evaluate(() => ({ ship: game.ship, best: game.best.time, earned: [...game.locker.earned], rows: game.board.saved.length }));
  check(s.ship === 'interceptor' && s.best === null && !s.earned.length && s.rows === 1, 'Save 2 starts new, and shares the score board ' + JSON.stringify(s));
  check(await page.evaluate(() => !game.progress.has('dragonfly') && !game.progress.home), 'with only the Arrow in it');
  await page.evaluate(() => localStorage.setItem('skyhenge-2-levels', '{"all":true,"beaten":[]}'));
  await reopen();
  await page.keyboard.press('Digit5');
  await page.click('#launch');
  await run(page, 5);
  await hit(0);
  await reopen();
  s = await page.evaluate(() => ({ ship: game.ship, slot: document.getElementById('slots').textContent, one: localStorage.getItem('skyhenge-ship'), earned: [...game.locker.earned] }));
  check(s.slot === 'Save 2' && s.ship === 'dragonfly' && s.one === 'phantom' && !s.earned.length && (await text('launch')) === 'Continue', 'Save 2 is remembered, and Save 1 is untouched ' + JSON.stringify(s));
  await page.click('#slots');
  await page.click('#slotList .slot:nth-child(1)');
  s = await page.evaluate(() => ({ ship: game.ship, best: game.best.time, relic: game.locker.of('phantom'), launch: document.getElementById('launch').textContent }));
  check(s.ship === 'phantom' && s.best === 200 && s.relic === 'relic' && s.launch === 'Fly home', 'back to Save 1, all as it was ' + JSON.stringify(s));

  // damaged and out of date runs are dropped
  for (const bad of ['{', '[]', '{"map":1}', '{"map":0,"ship":"phantom","at":"warden","broken":[],"score":1,"left":1,"spent":1,"flow":1}', '{"map":1,"ship":"phantom","at":"canyon","broken":[0,1,2,3],"score":1,"left":1,"spent":1,"flow":1}', '{"map":1,"ship":"toString","at":"warden","broken":[],"score":1,"left":1,"spent":1,"flow":1}']) {
    await page.evaluate(v => (localStorage.setItem('skyhenge-run', v), game.toTitle()), bad);
    if ((await text('launch')) !== 'Fly home') check(false, 'a damaged run is ignored: ' + bad);
  }

  // with a controller alone
  await page.evaluate(() => localStorage.setItem('skyhenge-3-run', JSON.stringify({ map: 1, ship: 'needle', at: 'islands', broken: [5], score: 700, left: 100, spent: 80, flow: 2 })));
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
  check(await hunt('slots', [12, 12, 14, 12, 14, 13, 14]), 'the controller reaches the saves button ' + (await focus()));
  await press(0);
  check(await page.evaluate(() => game.choosing), 'A opens the saves');
  check(/slot on/.test(await focus()), 'with the save in use selected');
  await press(1);
  check(!(await page.evaluate(() => game.choosing)), 'B goes back');
  await hunt('slots', [12, 12, 14, 12, 14, 13, 14]);
  await press(0);
  await press(15);
  await press(15);
  await press(0);
  check((await text('slots')) === 'Save 3' && (await text('launch')) === 'Continue', 'and picks the third');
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
    before: () => {
      Storage.prototype.setItem = () => {
        throw new Error('blocked');
      };
    },
  }).catch(e => ({ failed: e }));
  if (phone.failed) return check(false, 'opens with storage blocked ' + phone.failed.message);
  const p = phone.page;
  await run(p, 2);
  check(/blocks saving/.test(await p.evaluate(() => document.getElementById('saveSay').textContent)), 'says so when the browser keeps nothing');
  await p.evaluate(() => (game.story.known = true));
  await p.tap('#launch');
  await run(p, 5);
  await p.evaluate(() => game.shatter(game.crystals.list[2]));
  await run(p, 5);
  await p.tap('#btnPause');
  await p.tap('#quit');
  await run(p, 2);
  await p.tap('#launch');
  await run(p, 2);
  check((await p.evaluate(() => game.crystals.left)) === 3, 'and Continue still works until the page is closed');
  check(!phone.errors.length, 'no errors ' + phone.errors.join(' | '));
  await phone.context.close();
};
