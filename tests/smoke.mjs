/* Loads, launches, pauses, restarts and quits with mouse and keyboard, without a single error. */
import { check, hangar, openGame, reopen, run, shot } from './lib.mjs';

export default async ({ browser, url }) => {
  const { page, context, errors } = await openGame(browser, url, { tap: true }),
    state = () => page.evaluate(() => game.state),
    at = () => page.evaluate(() => game.skiff.pos.toArray());
  await run(page, 30);
  await shot(page, 'desktop-title');
  check((await state()) === 'TITLE' && (await page.isVisible('#tap')) && !(await page.isVisible('#menu')), 'opens on a screen that only asks to start');
  await page.mouse.click(300, 300);
  check((await page.isVisible('#menu')) && (await page.isVisible('#board')), 'a click anywhere opens the main menu');
  await run(page, 30);
  await shot(page, 'desktop-menu');
  await hangar(page);
  await page.click('#launch');
  await run(page, 60);
  check((await state()) === 'PLAYING', 'the launch button starts a run');
  const from = await at();
  await page.keyboard.down('KeyW');
  await run(page, 60);
  await page.keyboard.up('KeyW');
  const to = await at();
  check(Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) > 15, 'W flies');
  const yaw = await page.evaluate(() => game.rig.yaw);
  await page.mouse.move(640, 360);
  await page.mouse.move(720, 360, { steps: 4 });
  check((await page.evaluate(() => game.rig.yaw)) < yaw - 0.05, 'moving the mouse right turns right');
  await page.mouse.down();
  await run(page, 30);
  await page.mouse.up();
  check((await page.evaluate(() => game.shots)) > 0, 'the left button fires');
  const bomb = async () => {
    await run(page, 3);
    return page.evaluate(() => {
      const out = game.bombT > 0;
      game.bombT = game.bombGap = 0;
      return out;
    });
  };
  for (const [name, down, up] of [
    ['the right button', () => page.mouse.down({ button: 'right' }), () => page.mouse.up({ button: 'right' })],
    ['F', () => page.keyboard.down('KeyF'), () => page.keyboard.up('KeyF')],
  ]) {
    await down();
    await page.mouse.move(700, 360);
    const early = await bomb();
    if (name === 'F') await shot(page, 'desktop-aiming-bomb');
    await up();
    check(!early && (await bomb()), `${name} throws a bomb when it is let go, not before`);
  }
  await shot(page, 'desktop-playing');
  await page.keyboard.press('Escape');
  check((await state()) === 'PAUSED', 'Escape pauses');
  await shot(page, 'desktop-paused');
  await page.click('#resume');
  check((await state()) === 'PLAYING', 'Resume goes on');
  await page.keyboard.press('KeyR');
  check((await page.evaluate(() => game.elapsed)) === 0, 'R restarts');
  // the first message of a first run, and with Plane controls the two that follow it, and when each came up
  const said = await page.evaluate(() => {
    const log = [],
      { toast } = game.hud;
    game.hud.toast = (text, ms) => (log.push(game.elapsed), toast(text, ms));
    game.greeted = false;
    game.start();
    for (let i = 0; i < 600; i++) game.tick(1 / 60);
    const plain = log.splice(0).length,
      { kind } = game.helm;
    game.setHelm('plane');
    game.greeted = false;
    game.planeSaid = 0;
    game.start();
    const stays = document.getElementById('toast').getAnimations()[0].effect.getTiming().duration / 1000;
    for (let i = 0; i < 1200; i++) game.tick(1 / 60);
    game.hud.toast = toast;
    game.setHelm(kind);
    return { plain, log, stays, gold: document.querySelector('#toast').textContent.includes('*') };
  });
  check(said.plain === 1, `a run begins with one message and no more (${said.plain})`);
  check(said.stays > 4 && said.log.length === 3 && said.log[1] - said.log[0] >= said.stays && said.log[2] - said.log[1] > 4 && !said.gold, `with Plane controls the first stays ${said.stays.toFixed(1)} s, and the two others wait their turn, at ${said.log.slice(1).map(t => t.toFixed(1))} s`);
  await page.keyboard.press('Escape');
  await page.click('#quit');
  check((await state()) === 'TITLE', 'Main menu goes back to the title');
  await hangar(page);
  const ships = [];
  for (let i = 1; i <= 7; i++) {
    await page.keyboard.press('Digit' + i);
    ships.push(await page.evaluate(() => game.ship));
  }
  check(new Set(ships).size === 7, 'keys 1 to 7 pick seven ships');
  check(!errors.length, 'no errors ' + errors.join(' | '));
  await context.close();

  // a best time saved by an older version, together with a recording of the flight, has to survive
  const old = await openGame(browser, url, { w: 480, h: 270, before: () => {
      if (localStorage.getItem('skyhenge-best')) return;
      localStorage.setItem('skyhenge-ghost-4', JSON.stringify({ v: 1, time: 171.25, splits: [20.5, 41], ship: 'phantom', flow: 4, score: 9000, path: 'AAAA' }));
      localStorage.setItem('skyhenge-ghost-on', '0');
    } }),
    saves = () => old.page.evaluate(() => ({ time: game.best.time, keys: Object.keys(localStorage).filter(k => /ghost-(4|on)$/.test(k)).length }));
  let kept = await saves();
  check(kept.time === 171.25 && !kept.keys, 'a best time from an older save carries over, and the recording goes');
  await reopen(old.page);
  kept = await saves();
  check(kept.time === 171.25 && !kept.keys, 'and is still there the next time');
  const beat = await old.page.evaluate(() => {
    game.start();
    const gap = game.best.split(21.5);
    return [gap, game.best.finish(180), game.best.time, game.best.finish(160), game.best.time];
  });
  check(JSON.stringify(beat) === '[1,171.25,171.25,171.25,160]', 'only a faster run replaces it ' + JSON.stringify(beat));
  check(!old.errors.length, 'no errors ' + old.errors.join(' | '));
  await old.context.close();

  // the same build without the test handle: the game's own frame loop has to run
  const live = await openGame(browser, url, { w: 480, h: 270, debug: false });
  check(!(await live.page.evaluate(() => 'game' in window)), 'players do not get the test handle');
  // By key, because on a slow machine a click can take so long that it counts as holding the ship. Then not a new game, which starts in the
  // tunnel with no clock. A forced click doesn't wait for the menu to turn its page, so this does
  await live.page.keyboard.press('Enter');
  for (const q of ['#loadGame', '.slot', '#launch']) {
    await live.page.waitForSelector(q);
    await live.page.click(q, { force: true });
  }
  await live.page.waitForFunction(() => document.getElementById('clock').textContent !== '3:00.0');
  check(!live.errors.length, 'the clock runs by itself ' + live.errors.join(' | '));
  await live.context.close();

  // a browser without 3D must say so instead of loading forever
  const broken = await browser.newContext(),
    p = await broken.newPage();
  await p.addInitScript(() => (HTMLCanvasElement.prototype.getContext = () => null));
  await p.goto(url);
  await p.waitForTimeout(1500);
  const top = await p.evaluate(() => document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest('#fail')?.id);
  check(top === 'fail', 'shows its message, on top, when the game cannot start');
  await broken.close();
};
