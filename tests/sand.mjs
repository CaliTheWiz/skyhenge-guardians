/* The desert, which only its own build opens so far: the well, drawing the river with thumbs, keys and a controller, shutting the
   scorpion in, and that nothing of the desert is left behind afterwards. */
import { check, controller, fingers, openGame, run } from './lib.mjs';

/** A fresh start with the well open and the ship lined up to fly through it. */
const begin = page =>
  page.evaluate(() => {
    game.toTitle();
    game.pick('interceptor', true);
    game.goSand();
    const s = game.sand,
      k = game.skiff;
    s.strike(s.well, 99);
    k.reset(0, 3110, 0);
    k.pos.y = s.height(0, 3110) + 12;
    game.rig.yaw = 0;
    game.rig.pitch = -0.02;
  });
/** Flies on until something is so, and says how many seconds that took. */
const till = (page, code, most = 15) =>
  page.evaluate(
    ([code, most]) => {
      const so = new Function('s', `return ${code}`);
      let n = 0;
      while (!so(game.sand) && n++ < most * 60) {
        game.pad.poll(1 / 60);
        game.tick(1 / 60);
      }
      return n / 60;
    },
    [code, most],
  );
/** The scorpion ahead and to the left, in no hurry. */
const beside = page =>
  page.evaluate(() => {
    const s = game.sand,
      k = game.skiff,
      x = -Math.sin(k.yaw),
      z = -Math.cos(k.yaw);
    s.step = 3;
    s.boss.wake(k.pos, k.yaw);
    s.boss.pos.set(k.pos.x + x * 25 + z * 32, 0, k.pos.z + z * 25 - x * 32);
    s.boss.restT = 99;
  });
const STUCK = "s.boss.state === 'stuck'";
/** Forward until there is some river, then round to the left. */
const ring = async (page, name, ahead, round) => {
  await begin(page);
  await run(page, 2);
  await ahead();
  const lead = await till(page, 's.long > 140');
  await beside(page);
  await round();
  const shut = await till(page, STUCK);
  check(lead < 6 && shut < 7, `${name}: the river comes along, and one bend held shuts the scorpion in (${lead.toFixed(1)} and ${shut.toFixed(1)} seconds)`);
};

export default async ({ browser, url }) => {
  await Promise.all([
    ...[
      ['sideways', 844, 390, 92, 298],
      ['upright', 390, 844, 84, 712],
    ].map(async ([name, w, h, x, y]) => {
      const { page, context, errors } = await openGame(browser, url, { w, h, phone: true, seed: 5 }),
        t = await fingers(page);
      await ring(
        page,
        `left thumb only, ${name}`,
        async () => (await t('touchStart', [[1, x, y]]), await t('touchMove', [[1, x, y - 60]])),
        () => t('touchMove', [[1, x - 45, y - 45]]),
      );
      check(!errors.length, `no errors ${name} ${errors.slice(0, 2)}`);
      await context.close();
    }),
    (async () => {
      const { page, context, errors } = await openGame(browser, url, { w: 640, h: 360, seed: 5 });
      await ring(page, 'W, then W and A', () => page.keyboard.down('w'), () => page.keyboard.down('a'));
      await page.keyboard.up('a');
      await page.keyboard.up('w');
      // its shell, its crystal, and the end of it
      const fight = await page.evaluate(() => {
        const s = game.sand,
          b = s.boss,
          ready = b.mark.hp;
        b.strike(ready - 1);
        const held = b.round;
        b.strike(1);
        const one = [b.round, b.state];
        b.strike(999);
        const shell = b.round;
        for (let i = 0; i < 2; i++) (b.stick(b.pos.x, b.pos.z), b.strike(999));
        for (let i = 0; i < 60 * 8; i++) game.tick(1 / 60);
        return { held, one, shell, end: b.state, lake: s.near(b.pos.x, b.pos.z) };
      });
      check(fight.held === 0 && fight.one[0] === 1 && fight.one[1] === 'loose', 'its crystal breaks once it has taken enough');
      check(fight.shell === 1, 'nothing gets through its shell while it is loose');
      check(fight.end === 'gone' && fight.lake > 0.95, 'three crystals beat it, and the lake fills');
      const high = await page.evaluate(() => {
        const s = game.sand;
        s.leading = true;
        for (let i = 0; i < 90; i++) {
          game.skiff.pos.y = 70;
          game.tick(1 / 60);
        }
        return s.leading;
      });
      check(!high, 'flying high lets go of the river');
      // back to the rest of the game
      const after = await page.evaluate(() => {
        const shown = () => game.world.outside.filter(o => o.visible).length,
          kept = !game.shop.runes && !game.score && !localStorage.getItem('skyhenge-run');
        game.start();
        game.draw();
        const w = game.world;
        return { kept, on: game.sand.on, sky: w.fog.color.r, lid: w.lid, shown: shown(), posts: w.colliders.filter(c => c.z > 2000).length, marks: game.targets.filter(c => c.kind === 'sand' && c.alive).length, whole: game.skiff.whole };
      });
      check(after.kept, 'the desert pays nothing and saves nothing');
      check(!after.on && after.sky === 0 && after.shown > 20 && !after.posts && !after.marks && !after.whole, `Skyhenge is as it was afterwards ${JSON.stringify(after)}`);
      const pad = await controller(page);
      await ring(page, 'controller', () => pad({ l: [0, -1] }), () => pad({ l: [-0.75, -0.75] }));
      check(!errors.length, `no errors ${errors.slice(0, 2)}`);
      await context.close();
    })(),
  ]);
};
