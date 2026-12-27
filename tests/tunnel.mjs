/* The lava tunnel a first flight comes out of: every ship gets through it, however badly it is flown, and what comes after is an
   ordinary run. Then the ways to skip it, what the screen shows, and that the canyon is the same with and without it. */
import { check, controller, fingers, openGame, run, shot } from './lib.mjs';

const SHIPS = ['interceptor', 'vanguard', 'phantom', 'orrery', 'dragonfly', 'needle'];

/** Flies it to the end in the page. `ahead` holds the stick forward and does nothing else, `boost` holds boost too, `clumsy` waves the stick about. */
const fly = ([ship, how]) => {
  game.pick(ship);
  game.start();
  const c = game.tunnel,
    s = game.skiff;
  let t = 0,
    low = 1,
    wait = 0,
    yaw = 0,
    pitch = 0,
    k = 0,
    lost = '';
  while (t < 90 && !c.out) {
    t += 1 / 60;
    game.keys.clear();
    if (how !== 'clumsy' || k < 0.93) game.keys.add('KeyW');
    if (how === 'boost') game.keys.add('ShiftLeft');
    if (how === 'clumsy') {
      if ((wait -= 1 / 60) < 0) {
        wait = 0.3 + Math.random() * 0.9;
        yaw = (Math.random() - 0.5) * 1.1;
        pitch = (Math.random() - 0.5) * 0.4;
        k = Math.random();
      }
      game.rig.gaze(yaw / 60, pitch / 60);
      if (k < 0.2) game.keys.add('KeyA');
      else if (k < 0.4) game.keys.add('KeyD');
      else if (k < 0.55) game.keys.add('ShiftLeft');
      game.mouse = k > 0.5;
    }
    game.tick(1 / 60);
    low = Math.min(low, s.hull / s.st.hull);
    const q = c.at(c.s);
    if (!c.out && !lost && !(Math.hypot(s.pos.x - q.x, s.pos.z - q.z) <= q.w + 1 && Math.abs(s.pos.y - q.y) <= q.h + 1)) lost = `outside at ${c.s | 0}`;
  }
  const after = { score: game.score, time: game.time, hull: s.hull / s.st.hull };
  game.keys.clear();
  game.mouse = false;
  for (let i = 0; i < 90; i++) game.tick(1 / 60);
  const r = { t: Math.round(t), out: c.out, low, lost, after, state: game.state, z: s.pos.z };
  game.toTitle();
  return { ...r, gone: !c.on, sun: game.world.sun.intensity };
};

export default async ({ browser, url }) => {
  await Promise.all(
    ['ahead', 'boost', 'clumsy'].map(async how => {
      const { page, context, errors } = await openGame(browser, url, { w: 320, h: 180, seed: 11, tunnel: true });
      for (const ship of SHIPS) {
        const r = await page.evaluate(fly, [ship, how]);
        check(r.out && !r.lost && r.t < 70 && r.low >= 0.29 && r.state === 'PLAYING', `${ship}, ${how}: out in ${r.t} s with at least ${Math.round(r.low * 100)}% of its hull ${r.lost}`);
        check(r.after.score === 0 && r.after.time > 179.9 && r.after.hull === 1 && r.gone && r.sun > 1, `${ship}, ${how}: the run then starts afresh`);
      }
      check(!errors.length, `no errors ${errors.join(' | ')}`);
      await context.close();
    }),
  );

  // the screen on each size, and the three ways past it
  await Promise.all(
    [
      ['desktop', 1280, 720, false],
      ['upright', 390, 844, true],
      ['sideways', 844, 390, true],
      ['small', 667, 375, true],
    ].map(async ([name, w, h, phone]) => {
      const { page, context, errors } = await openGame(browser, url, { w, h, phone, tunnel: true }),
        shown = () => page.evaluate(() => [getComputedStyle(document.getElementById('past')).display !== 'none', getComputedStyle(document.getElementById('top')).visibility !== 'hidden', game.below]);
      await page.evaluate(() => {
        game.start();
        for (let i = 0; i < 260; i++) game.tick(1 / 60);
      });
      check((await shown()).join() === 'false,false,true', `${name}: the first time there is no skipping, and no clock`);
      await page.evaluate(() => {
        game.skipTunnel();
        game.keys.add('KeyR');
      });
      check((await shown())[2], `${name}: nothing skips it before it has been flown`);
      // as if flown before
      await page.evaluate(() => {
        localStorage.setItem('skyhenge-tunnel', '1');
      });
      await page.reload();
      await page.waitForFunction(() => window.game);
      await page.evaluate(() => {
        game.start();
        for (let i = 0; i < 200; i++) game.tick(1 / 60);
        game.touch.sync();
        game.draw();
      });
      check((await shown()).join() === 'true,false,true', `${name}: after that the way past it shows`);
      const hits = await page.evaluate(() => {
        const box = e => e.getBoundingClientRect(),
          a = box(document.getElementById('past')),
          seen = [...document.querySelectorAll('#toast, #btnPause, #btnFire, #btnBoost, #btnBomb, #stick')].filter(e => box(e).width && getComputedStyle(e).display !== 'none');
        return [
          ...seen.filter(e => { const b = box(e); return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; }).map(e => e.id),
          ...(a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight || a.height < 40 ? ['off screen or too small'] : []),
        ];
      });
      check(!hits.length, `${name}: it covers nothing ${hits}`);
      await shot(page, `tunnel-${name}`);
      if (phone) {
        const touch = await fingers(page),
          b = await page.evaluate(() => { const r = document.getElementById('past').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
        await touch('touchStart', [[1, ...b]]);
        await touch('touchEnd', []);
        await page.waitForTimeout(60);
      } else {
        await page.keyboard.press('Enter');
      }
      await run(page, 3);
      check((await shown()).join() === 'false,true,false', `${name}: ${phone ? 'a tap' : 'Enter'} goes straight to the canyon`);
      if (!phone) {
        const set = await controller(page);
        await page.evaluate(() => { game.toTitle(); game.start(); });
        await page.waitForTimeout(400); // the browser says late that it gave the mouse back, which pauses
        await page.evaluate(() => game.resume());
        await run(page, 60);
        await set({ b: [8] });
        await run(page, 3);
        await set({});
        await run(page, 3);
        check((await shown()).join() === 'false,true,false', 'so does the View button of a controller');
        await page.evaluate(() => { game.toTitle(); game.start(); for (let i = 0; i < 200; i++) game.tick(1 / 60); game.pause(); game.resume(); game.start(); });
        check((await shown())[2], 'restarting in the tunnel wakes the ship again');
        await page.waitForTimeout(400);
        await page.evaluate(() => { game.resume(); game.skipTunnel(); for (let i = 0; i < 60; i++) game.tick(1 / 60); game.start(); });
        check(!(await shown())[2], 'restarting in the canyon stays in the canyon');
      }
      check(!errors.length, `${name}: no errors ${errors.join(' | ')}`);
      await context.close();
    }),
  );
};
