/* The last words of a won run: one line over the picture, on every screen, gone when the results come up. */
import { check, openGame, run, shot } from './lib.mjs';

const SIZES = [
  ['upright', { w: 393, h: 660, phone: true }],
  ['small-upright', { w: 375, h: 548, phone: true }],
  ['sideways', { w: 852, h: 342, phone: true, insets: { left: 59, right: 59, top: 0, bottom: 21 } }],
  ['desktop', { w: 1280, h: 720 }],
];

export default async ({ browser, url }) => {
  const one = async ([name, size]) => {
    const { page, context, errors } = await openGame(browser, url, size),
      words = () =>
        page.evaluate(([side, foot]) => {
          const e = document.getElementById('coda'),
            r = document.createRange();
          r.selectNodeContents(e);
          const a = r.getBoundingClientRect();
          return { on: getComputedStyle(e).visibility === 'visible', text: e.textContent, fits: a.left >= side && a.right <= innerWidth - side && a.bottom <= innerHeight - foot && a.top > innerHeight * 0.6 };
        }, [size.insets?.left ?? 0, size.insets?.bottom ?? 0]);
    check(!(await words()).on, `${name}: no last words before there is an end`);
    await page.evaluate(() => {
      game.checkpoint = { ship: game.ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'warden' };
      game.start(true);
      for (let i = 0; i < 240; i++) ((game.skiff.hull = game.skiff.st.hull), game.tick(1 / 60));
      game.win();
      while (game.winT < 3.4) game.tick(1 / 60);
    });
    await page.waitForTimeout(700); // the line fades in on the real clock
    await run(page, 1);
    const last = await words(),
      state = await page.evaluate(() => game.state);
    check(state === 'FINALE' && last.on && last.fits && last.text === 'The sky has its Dragon back.', `${name}: a win has its last words, under the picture ${state} ${JSON.stringify(last)}`);
    await shot(page, `ending-${name}`);
    await page.evaluate(() => { for (let i = 0; i < 600 && game.state !== 'SUMMARY'; i++) game.tick(1 / 60); });
    check((await page.evaluate(() => game.state)) === 'SUMMARY' && !(await words()).on, `${name}: and they are gone when the results come up`);
    check(!errors.length, `${name}: no errors ${errors.join(' | ')}`);
    await context.close();
  };
  await Promise.all(SIZES.map(one));
};
