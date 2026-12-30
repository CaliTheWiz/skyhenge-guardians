/* How a new game opens: under the volcano, with the ship asleep in its cradle. That nothing is written there, that what matters is in the picture on
   every screen, that a press of anything goes on to the next part of it, that the first push is what breaks the ship out, and that the world has its own
   light back afterwards. */
import { check, controller, openGame, run, shot } from './lib.mjs';

/** A save's first run, `t` seconds in. */
const open = (page, t = 0) =>
  page.evaluate(t => {
    localStorage.removeItem('skyhenge-tunnel');
    game.toTitle();
    game.start();
    while (game.tunnel.vault.t < t) game.tick(1 / 60);
  }, t);
const at = page => page.evaluate(() => game.tunnel.vault.t);
/** Whatever of the page can be seen: words, buttons and gauges. */
const seen = page =>
  page.evaluate(() => {
    document.getAnimations().forEach(a => a.effect?.getComputedTiming().endTime !== Infinity && a.finish());
    return [...document.querySelectorAll('body *')]
      .filter(e => e.id !== 'game' && e.tagName !== 'CANVAS' && (e.tagName === 'BUTTON' || e.id === 'hull' || [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())))
      .filter(e => e.getBoundingClientRect().width > 0 && e.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true }))
      .map(e => e.id || e.textContent.trim().slice(0, 30));
  });
/** Where the ship's wing tips are on the screen: 0,0 the middle, 1 the edges. */
const shown = page =>
  page.evaluate(() => {
    game.touch.sync();
    game.draw();
    const c = game.camera,
      p = game.skiff.pos,
      on = v => (v = v.clone().project(c), [v.x, v.y, v.z < 1 ? 1 : 0]);
    return [-4.6, 4.6].map(x => on(game.skiff.root.localToWorld(p.clone().set(x, 0, 0))));
  });
const light = page =>
  page.evaluate(() => {
    const w = game.world;
    return [w.hemi.intensity, w.hemi.color.getHex(), w.hemi.groundColor.getHex(), w.scene.environmentIntensity, w.rim.intensity, w.sun.intensity, w.chill, game.tunnel.vault.parts.some(o => o.visible)].map(v => (typeof v === 'number' ? +v.toFixed(3) : v)).join();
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
      const { cough, yours } = { cough: 5.55, yours: 7.3 };
      await open(page, 2.7);
      const words = await seen(page);
      check(!words.length, `${name}: nothing is written while it sleeps, and there is nothing to press ${words}`);
      await shot(page, `waking-${name}-look`);
      for (const t of [4.4, cough + 0.1, 6.8, yours + 0.1]) {
        await page.evaluate(t => { while (game.tunnel.vault.t < t) game.tick(1 / 60); }, t);
        const tips = await shown(page);
        check(tips.every(p => Math.abs(p[0]) < 0.98 && Math.abs(p[1]) < 0.8 && p[2]), `${name}: the whole ship is in the picture at ${t} s ${tips.map(p => p.slice(0, 2).map(v => v.toFixed(2)))}`);
        if (t === 6.8) await shot(page, `waking-${name}-on`);
      }
      // it is handed over, and lies there until it is pushed
      const still = await page.evaluate(() => {
        const s = game.skiff,
          p = s.pos.clone();
        for (let i = 0; i < 300; i++) game.tick(1 / 60);
        const off = p.setY(s.pos.y).distanceTo(s.pos),
          { loose } = game.tunnel.vault;
        game.keys.add('KeyW');
        for (let i = 0; i < 90; i++) game.tick(1 / 60);
        game.keys.clear();
        return { off, loose, out: game.tunnel.vault.loose, far: p.setY(s.pos.y).distanceTo(s.pos), line: game.tunnel.line };
      });
      check(still.off < 0.1 && !still.loose, `${name}: it lies in its cradle until it is pushed ${JSON.stringify(still)}`);
      check(still.out && still.far > 8, `${name}: and the first push breaks it out ${still.far}`);
      check((await seen(page)).includes(phone ? 'btnFire' : 'hull'), `${name}: with everything it is flown by on the screen`);

      // whoever turns round then has the whole of the wall behind them in the picture, over the ship
      await open(page, yours + 0.3);
      const wall = await page.evaluate(() => {
        const { tunnel, rig, camera } = game,
          tick = n => { for (let i = 0; i < n; i++) game.tick(1 / 60); };
        game.keys.add('KeyW');
        tick(12);
        game.keys.clear();
        tick(60);
        for (let i = 0; i < 60; i++) (rig.gaze(Math.PI / 60, 0), tick(1));
        tick(100);
        game.draw();
        const c = { ...tunnel.at(22) },
          at = (x, y, z) => c && game.skiff.pos.clone().set(c.x + Math.cos(c.yaw) * x + Math.sin(c.yaw) * z, c.y + y, c.z - Math.sin(c.yaw) * x + Math.cos(c.yaw) * z).project(camera);
        return [[-13.4, 6], [13.4, 6], [-13.4, -3.8], [13.4, -3.8]].map(([x, y]) => at(x, y, 24)).map(v => [v.x, v.y, v.z].map(n => +n.toFixed(2)));
      });
      check(wall.every(([x, y, z]) => Math.abs(x) < 0.95 && Math.abs(y) < 0.9 && z < 1), `${name}: turned round, the wall behind it is all in the picture ${JSON.stringify(wall)}`);

      // a press goes on to the next part of it, and not all the way
      const presses = [];
      if (phone) presses.push(['a tap', () => page.touchscreen.tap(w / 2, h / 2)]);
      else {
        presses.push(['a key', () => page.keyboard.press('Space')], ['Enter', () => page.keyboard.press('Enter')], ['the mouse', () => page.mouse.click(w / 2, h / 2)]);
        const set = await controller(page);
        presses.push(['a controller', async () => { await set({ b: [0] }); await run(page, 3); await set({}); await run(page, 3); }]);
      }
      for (const [what, press] of presses) {
        await open(page, 1);
        await press();
        const one = await at(page);
        await press();
        const two = await at(page);
        await press();
        await run(page, 90);
        const r = await page.evaluate(() => [game.asleep, game.below, game.state, document.body.classList.contains('skips')].join());
        check(one > 4.1 && one < 4.4 && two > 6.4 && two < 6.7 && r === 'false,true,PLAYING,true', `${name}: ${what} goes on to the gold, then to the ship coming on, and no further ${one.toFixed(2)} ${two.toFixed(2)} ${r}`);
      }

      // and it leaves the world as it was, however it is left
      await page.evaluate(() => game.toTitle());
      await run(page, 5);
      const own = await light(page);
      for (const [when, t] of [['asleep', 0.8], ['shaken', 2.7], ['awake', 7.6]]) {
        await open(page, t);
        const under = await light(page);
        await page.evaluate(() => game.toTitle());
        await run(page, 5);
        check((await light(page)) === own && under !== own, `${name}: given up while ${when}, the menu is lit as before ${await light(page)} / ${own}`);
      }
      check(!errors.length, `${name}: no errors ${errors.join(' | ')}`);
      await context.close();
    }),
  );
};
