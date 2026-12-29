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
/** Where something is on the screen: 0,0 the middle, 1 the edges. */
const shown = (page, what) =>
  page.evaluate(what => {
    game.touch.sync();
    game.draw();
    const c = game.camera,
      p = game.skiff.pos,
      on = v => (v = v.clone().project(c), [v.x, v.y, v.z < 1 ? 1 : 0]);
    // its wing tips, or the Dragon's head
    if (what === 'ship') return [-4.6, 4.6].map(x => on(game.skiff.root.localToWorld(p.clone().set(x, 0, 0))));
    const { k, neck } = game.tunnel.vault;
    return [on(k.at.clone().add(neck))];
  }, what);
const light = page =>
  page.evaluate(() => {
    const w = game.world;
    return [w.hemi.intensity, w.hemi.color.getHex(), w.hemi.groundColor.getHex(), w.scene.environmentIntensity, w.rim.intensity, w.sun.intensity, w.chill, game.keeper.body.group.visible, game.tunnel.vault.parts.some(o => o.visible)].map(v => (typeof v === 'number' ? +v.toFixed(3) : v)).join();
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
      const { cough, yours } = { cough: 7.75, yours: 9.5 };
      await open(page, 3.4);
      const words = await seen(page);
      check(!words.length, `${name}: nothing is written while it sleeps, and there is nothing to press ${words}`);
      const [head] = await shown(page, 'head');
      check(Math.abs(head[0]) < 0.35 && Math.abs(head[1]) < 0.6 && head[2], `${name}: the Dragon looks in, in the middle of the picture ${head.map(v => v.toFixed(2))}`);
      await shot(page, `waking-${name}-look`);
      for (const t of [6.6, cough + 0.1, 9, yours + 0.1]) {
        await page.evaluate(t => { while (game.tunnel.vault.t < t) game.tick(1 / 60); }, t);
        const tips = await shown(page, 'ship');
        check(tips.every(p => Math.abs(p[0]) < 0.98 && Math.abs(p[1]) < 0.8 && p[2]), `${name}: the whole ship is in the picture at ${t} s ${tips.map(p => p.slice(0, 2).map(v => v.toFixed(2)))}`);
        if (t === 9) await shot(page, `waking-${name}-on`);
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
        check(one > 6.3 && one < 6.7 && two > 8.6 && two < 9 && r === 'false,true,PLAYING,true', `${name}: ${what} goes on to the gold, then to the ship coming on, and no further ${one.toFixed(2)} ${two.toFixed(2)} ${r}`);
      }

      // and it leaves the world as it was, however it is left
      await page.evaluate(() => game.toTitle());
      await run(page, 5);
      const own = await light(page);
      for (const [when, t] of [['asleep', 3.4], ['chained', 5], ['awake', 9.8]]) {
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
