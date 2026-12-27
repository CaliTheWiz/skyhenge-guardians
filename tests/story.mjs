/* The intro: told once before a first run, ended by one tap, click or key, and it hands over to a run that is ready to fly.
   Saves a picture of every shot at phone and desktop sizes, and of the last words after a win. */
import { check, openGame, run, shot } from './lib.mjs';

const SIZES = [
  ['upright', { w: 393, h: 660, phone: true }],
  ['small-upright', { w: 375, h: 548, phone: true }],
  ['sideways', { w: 852, h: 342, phone: true, insets: { left: 59, right: 59, top: 0, bottom: 21 } }],
  ['desktop', { w: 1280, h: 720 }],
];
const state = page => page.evaluate(() => game.state),
  frames = (page, n) => page.evaluate(n => { for (let i = 0; i < n; i++) game.tick(1 / 60); game.touch.sync(); }, n);

export default async ({ browser, url }) => {
  const one = async ([name, size]) => {
    const { page, context, errors } = await openGame(browser, url, { ...size, story: true }),
      press = q => (size.phone ? page.tap(q) : page.click(q));
    await press('#launch');
    check((await state(page)) === 'STORY', `${name}: a first launch tells the story`);
    const lines = [];
    let sec = 0,
      moved = 0;
    for (let i = 0; i < 5; i++) {
      const [text, long] = await page.evaluate(() => {
        const shot = game.story.shot;
        let n = 0;
        // near the end of this shot
        while (game.story.shot === shot && game.story.t < 2.5 && n < 600) (game.tick(1 / 60), n++);
        return [document.getElementById('tale').textContent, n];
      });
      lines.push(text);
      sec += long / 60;
      await page.waitForTimeout(700); // the line fades in on the real clock
      await run(page, 1);
      const fits = await page.evaluate(([side, foot]) => {
        const a = document.getElementById('tale').getBoundingClientRect(),
          b = document.getElementById('skip').getBoundingClientRect();
        return a.left >= side && a.right <= innerWidth - side && a.bottom <= innerHeight - foot && (!a.height || a.top > innerHeight * 0.65) && b.top >= 0 && b.right <= innerWidth - side && b.bottom < innerHeight * 0.3;
      }, [size.insets?.left ?? 0, size.insets?.bottom ?? 0]);
      check(fits, `${name}: "${text}" sits under the picture, and the way out in the corner`);
      await shot(page, `story-${name}-${i + 1}`);
      const [rest, jump] = await page.evaluate(() => {
        const was = game.story.shot,
          at = game.camera.position.clone();
        let n = 0;
        while (game.state === 'STORY' && game.story.shot === was && n < 600) (at.copy(game.camera.position), game.tick(1 / 60), n++);
        return [n / 60, at.distanceTo(game.camera.position)];
      });
      sec += rest;
      moved = jump;
    }
    check(new Set(lines).size === 3 && !lines[0] && lines.length === 5 && sec > 20 && sec < 25, `${name}: five shots, two lines, ${sec.toFixed(1)} seconds`);
    // the first frame of the run picks up where the last one of the story left the lens
    check(moved < 0.6, `${name}: and no jump into the run (${moved.toFixed(2)} m)`);
    const ready = await page.evaluate(() => ({ s: game.state, t: game.time, e: game.elapsed, k: game.keeper.active, w: game.warden.active, dark: game.eclipse, shut: game.world.open < 0.5, left: game.crystals.left, ship: game.skiff.body.group.visible }));
    check(ready.s === 'PLAYING' && ready.e < 0.1 && !ready.k && !ready.w && !ready.dark && ready.shut && ready.left === 4 && ready.ship, `${name}: then the run begins, with nothing left over from the story ${JSON.stringify(ready)}`);
    await frames(page, 60);
    await page.waitForTimeout(700); // the story fades out on the real clock too
    await page.evaluate(() => game.draw());
    await shot(page, `story-${name}-run`);

    // told once: the next launch flies at once, and so does a restart
    await page.evaluate(() => game.toTitle());
    await press('#launch');
    check((await state(page)) === 'PLAYING', `${name}: the next launch goes straight to flying`);

    // again from the menu, ended by one tap, and back to the menu
    await page.evaluate(() => game.toTitle());
    await run(page, 30);
    await press('#tabHelp');
    await press('#retell');
    check((await state(page)) === 'STORY', `${name}: the Controls panel can tell it again`);
    await frames(page, 90);
    if (size.phone) await page.touchscreen.tap(size.w / 2, size.h / 3);
    else await page.mouse.click(size.w / 2, size.h / 3);
    check((await state(page)) === 'TITLE', `${name}: one ${size.phone ? 'tap' : 'click'} ends it, back at the menu`);
    await run(page, 30);
    await shot(page, `story-${name}-menu`);

    // the last words
    await page.evaluate(() => {
      game.openPanel(false);
      game.checkpoint = { ship: game.ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'warden' };
      game.start(true);
      for (let i = 0; i < 240; i++) ((game.skiff.hull = game.skiff.st.hull), game.tick(1 / 60));
      game.win();
      while (game.winT < 3.4) game.tick(1 / 60);
    });
    await page.waitForTimeout(700);
    await run(page, 1);
    const last = await page.evaluate(() => [game.state, getComputedStyle(document.getElementById('story')).visibility, document.getElementById('tale').textContent.trim()].join(', '));
    check(last === 'FINALE, visible, The sky has its Dragon back.', `${name}: a win has its last words (${last})`);
    await shot(page, `story-${name}-win`);
    await page.evaluate(() => { for (let i = 0; i < 600 && game.state !== 'SUMMARY'; i++) game.tick(1 / 60); });
    check(await page.evaluate(() => game.state === 'SUMMARY' && !document.getElementById('story').classList.contains('coda')), `${name}: and they are gone when the results come up`);
    check(!errors.length, `${name}: no errors ${errors.join(' | ')}`);
    await context.close();
  };
  const keys = async () => {
    // a key ends it too, does nothing else, and a double click on the launch button doesn't
    const { page, context, errors } = await openGame(browser, url, { story: true });
    await page.dblclick('#launch');
    check((await state(page)) === 'STORY', 'a double click on the launch button leaves it running');
    await frames(page, 60);
    await page.keyboard.press('KeyM');
    check((await state(page)) === 'STORY', 'M only mutes');
    await page.keyboard.press('KeyP');
    check((await state(page)) === 'PLAYING', 'any other key starts the run');
    await run(page, 10);
    check((await page.evaluate(() => game.shots)) === 0, 'and fires nothing');
    check(!errors.length, 'no errors ' + errors.join(' | '));
    await context.close();
  };

  const alone = async () => {
    // and the way a player gets it, on its own clock
    const live = await openGame(browser, url, { w: 320, h: 180, debug: false, story: true });
    await live.page.click('#launch', { force: true });
    await live.page.waitForFunction(() => document.getElementById('hud').classList.contains('on'), null, { timeout: 300000 });
    check(!live.errors.length, 'it ends by itself and the run begins ' + live.errors.join(' | '));
    await live.context.close();
  };
  await Promise.all([...SIZES.map(one), keys()]); // side by side, because drawing in software is slow
  await alone(); // by itself, because it runs on the real clock
};
