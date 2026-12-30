/* The story before a save's first run: that nothing is written over it, that what each part of it is about is in the picture on every screen, that it is
   told once, that holding anything leaves it and a tap does not, and that the world is as it was before it however it is left. */
import { check, controller, openGame, run, shot } from './lib.mjs';

/** Starts a new save's first run, `t` seconds into the story. */
const tell = (page, t = 0) =>
  page.evaluate(async t => {
    localStorage.removeItem('skyhenge-tunnel');
    localStorage.removeItem('skyhenge-film');
    game.toTitle();
    for (let i = 0; i < 600 && !(game.prelude && !game.warming); i++) {
      game.readStory(200);
      await new Promise(r => setTimeout(r, 5));
    }
    game.keys.clear();
    game.start();
    while (game.prelude.on && game.prelude.t < t) game.tick(1 / 60);
  }, t);
const on = page => page.evaluate(() => [game.prelude.on, game.asleep, +game.tunnel.vault.t.toFixed(2), game.state].join());
const words = page =>
  page.evaluate(() => {
    document.getAnimations().forEach(a => a.effect?.getComputedTiming().endTime !== Infinity && a.finish()); // the menu fades out
    return [...document.querySelectorAll('body *')]
      .filter(e => e.tagName === 'BUTTON' || [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()))
      .filter(e => e.getBoundingClientRect().width > 0 && e.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true }))
      .map(e => e.id || e.textContent.trim().slice(0, 30));
  });
/** Where things are in the picture: 0,0 the middle, 1 the edges. */
const shown = (page, what) =>
  page.evaluate(what => {
    game.touch.sync();
    game.draw();
    const on = v => (v = v.clone().project(game.camera), [v.x, v.y, v.z < 1 ? 1 : 0].map(q => +q.toFixed(2)));
    return { ring: () => on(game.home.doors[0].at), titan: () => on(game.warden.head.getWorldPosition(game.skiff.pos.clone())), dragon: () => on(game.keeper.body.mouth) }[what]();
  }, what);
const world = page =>
  page.evaluate(() => {
    const w = game.world,
      seal = game.home.doors[0].seal;
    return [w.hemi.intensity, w.hemi.color.getHex(), w.sun.intensity, w.scene.environmentIntensity, w.fog.color.r, game.eclipse, w.dome.visible, game.keeper.body.group.visible, game.warden.root.visible, game.warden.root.scale.x, w.outside.filter(o => o.visible).length, seal.soak, seal.held]
      .map(v => (typeof v === 'number' ? +v.toFixed(3) : v))
      .join();
  });

export default async ({ browser, url }) => {
  await Promise.all(
    [
      ['desktop', 1280, 720, false],
      ['upright', 390, 844, true],
      ['sideways', 844, 390, true],
      ['smallest', 320, 568, true],
    ].map(async ([name, w, h, phone]) => {
      const { page, context, errors } = await openGame(browser, url, { w, h, phone, tunnel: true });
      await page.evaluate(() => { HTMLCanvasElement.prototype.requestPointerLock = null; });
      await page.evaluate(() => game.toTitle());
      await run(page, 5);
      const own = await world(page);
      for (const [t, what, about] of [[9.4, 'ring', 'the ring that fell last'], [13, 'titan', 'the Titan before the sun'], [16.2, 'ring', 'the last ring as it is sealed'], [18, 'dragon', 'the Dragon'], [18, 'titan', 'and what it fights']]) {
        await tell(page, t);
        const [x, y, z] = await shown(page, what);
        check(Math.abs(x) < 0.95 && Math.abs(y) < 0.95 && z, `${name}: ${about} is in the picture at ${t} s ${x} ${y}`);
        const text = await words(page);
        check(!text.length, `${name}: and nothing is written over it ${text}`);
        await shot(page, `story-${name}-${t}`);
        // left for the menu from here, the world is as it was
        await page.evaluate(() => game.toTitle());
        await run(page, 5);
        check((await world(page)) === own, `${name}: given up at ${t} s, the world is as before ${await world(page)} / ${own}`);
      }

      // a tap is not enough, and holding is, whatever it is that is held
      const holds = [];
      if (phone) {
        const touch = type => page.evaluate(type => dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true })), type);
        holds.push(['a finger', () => touch('pointerdown'), () => touch('pointerup')]);
      } else {
        holds.push(['a key', () => page.keyboard.down('Space'), () => page.keyboard.up('Space')], ['the mouse', () => page.mouse.down(), () => page.mouse.up()]);
        const set = await controller(page);
        holds.push(['a controller', async () => { await set({ b: [0] }); await run(page, 1); }, async () => { await set({}); await run(page, 1); }]);
      }
      for (const [what, down, up] of holds) {
        await tell(page, 3);
        await down();
        await run(page, 12);
        const sign = await page.evaluate(() => {
          document.getAnimations().forEach(a => a.finish?.());
          const e = document.getElementById('leave'),
            b = e.getBoundingClientRect();
          return { seen: +getComputedStyle(e).opacity, in: b.left > 0 && b.top > 0 && b.right < innerWidth && b.bottom < innerHeight };
        });
        await up();
        await run(page, 30);
        check((await on(page)).startsWith('true,true,0,'), `${name}: a tap of ${what} leaves the story on ${await on(page)}`);
        check(sign.seen > 0.9 && sign.in, `${name}: a sign shows how far the hold has got ${JSON.stringify(sign)}`);
        await down();
        await run(page, 52);
        const after = await on(page);
        await up();
        check(after.startsWith('false,true,') && after.endsWith('PLAYING') && +after.split(',')[2] < 0.3, `${name}: holding ${what} goes on to the vault ${after}`);
      }

      // it is told once, all the way through, and ends in the vault
      await tell(page, 60);
      check((await on(page)).startsWith('false,true,'), `${name}: it ends in the vault ${await on(page)}`);
      const again = await page.evaluate(() => {
        game.toTitle();
        game.start();
        return [game.prelude.on, game.asleep].join();
      });
      check(again === 'false,true', `${name}: and is not told again ${again}`);
      check(!errors.length, `${name}: no errors ${errors.join(' | ')}`);
      await context.close();
    }),
  );
};
