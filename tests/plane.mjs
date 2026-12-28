/* The Plane controls: the left stick turns the ship, a lever sets its speed, and the right thumb shoots, looks, swipes to dodge
   and holds a bomb to lock on. Real touches first, then keys and a controller. Classic has to stay exactly as it was: `flight`,
   `touch` and `pad` check that. */
import { check, controller, fingers, openGame, run, shot } from './lib.mjs';

const SHIPS = { interceptor: 'Arrow', vanguard: 'Hammer', phantom: 'Shadow', orrery: 'Halo', dragonfly: 'Spark', needle: 'Needle', shard: 'Shard' },
  /** The enemies stay asleep, so a stray shot can't spoil a measurement. */
  calm = page => page.evaluate(() => { const t = game.tick.bind(game); game.tick = d => ((game.elapsed = Math.min(game.elapsed, 2)), t(d)); }),
  fresh = async (page, ship) => {
    await page.evaluate(k => {
      game.toTitle();
      game.pick(k);
      game.setHelm('plane');
      game.start();
      for (let i = 0; i < 40; i++) game.tick(1 / 60);
      if (game.state === 'PAUSED') game.resume();
      game.skiff.pos.set(-100, -72, 230); // the longest open stretch of the canyon
      game.skiff.vel.set(0, 0, 0);
      game.rig.yaw = game.inp.yaw = game.skiff.yaw = -Math.PI / 3;
      game.rig.snap = true;
    }, ship);
    await page.waitForTimeout(30); // leaving a run lets go of the mouse a moment later, which must not land in the next run as a pause
    await page.evaluate(() => game.state === 'PAUSED' && game.resume());
  },
  read = page =>
    page.evaluate(() => {
      const s = game.skiff;
      return { speed: s.vel.length(), course: Math.atan2(-s.vel.x, -s.vel.z), yaw: game.rig.yaw, pitch: game.rig.pitch, ship: game.inp.yaw, x: s.pos.x, y: s.pos.y, z: s.pos.z, tricks: s.tricks, lever: game.helm.lever, roll: s.roll };
    }),
  turn = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b)),
  mid = (page, id) => page.evaluate(i => { const r = document.getElementById(i).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, r.top, r.bottom]; }, id);

export default async ({ browser, url }) => {
  const thumbs = async ([w, h]) => {
    const { page, context, errors } = await openGame(browser, url, { w, h, phone: true }),
      touch = await fingers(page),
      where = w > h ? 'sideways' : 'upright';
    // a busy computer can take so long between landing and sliding that it isn't a swipe any more, so it has three goes
    const swipe = async ([x, y], dx, dy, ...held) => {
      for (let i = 0; i < 3 && !(await page.evaluate(() => game.helm.flick.t > 0)); i++) {
        if (i) await touch('touchEnd', held);
        await touch('touchStart', [...held, [2, x, y]]);
        await touch('touchMove', [...held, [2, x + dx, y + dy]]);
      }
    };
    await calm(page);
    for (const [ship, name] of Object.entries(SHIPS)) {
      if (w < h && ship !== 'interceptor') continue;
      await fresh(page, ship);
      const [lx, , top, bottom] = await mid(page, 'lever'),
        stick = [w * 0.27, h * 0.7],
        right = [w * 0.62, h * 0.3];
      await run(page, 60);
      let a = await read(page);
      const idle = a.speed < 2.5;
      // the lever
      await touch('touchStart', [[1, lx, bottom - 20]]);
      await touch('touchMove', [[1, lx, top + 10]]);
      await touch('touchEnd', []);
      await run(page, 150);
      a = await read(page);
      check(idle && a.lever === 1 && a.speed > 25, `${name}, ${where}: hovers until the lever goes up, then flies on by itself with no thumb down (${a.speed.toFixed(0)} m/s)`);
      // a turn
      await touch('touchStart', [[1, ...stick]]);
      await touch('touchMove', [[1, stick[0] + 58, stick[1]]]);
      await run(page, 60);
      let b = await read(page);
      await touch('touchEnd', []);
      const round = turn(a.yaw, b.yaw);
      check(round > 0.7 && b.speed > a.speed * 0.8 && b.roll < -0.2, `${name}, ${where}: the stick banks it round to the right (${round.toFixed(2)} rad in a second, ${b.speed.toFixed(0)} m/s, leaning ${b.roll.toFixed(2)})`);
      if (ship === 'interceptor') await shot(page, `plane-turn-${where}`);
      // up is up
      await fresh(page, ship);
      await page.evaluate(() => game.helm.throttle(1));
      await run(page, 90);
      a = await read(page);
      await touch('touchStart', [[1, ...stick]]);
      await touch('touchMove', [[1, stick[0], stick[1] - 58]]);
      await run(page, 40);
      b = await read(page);
      check(b.pitch > a.pitch + 0.25 && b.y > a.y + 1, `${name}, ${where}: up pulls the nose up (${(b.pitch - a.pitch).toFixed(2)} rad) and it climbs`);
      await touch('touchEnd', []);
      // a swipe, with the left thumb still flying, that begins on the ship in the middle of the screen
      await fresh(page, ship);
      await page.evaluate(() => { game.helm.throttle(1); game.skiff.hull = 30; });
      await run(page, 130);
      const from = [w * 0.47, h * 0.6];
      a = await read(page);
      await touch('touchStart', [[1, ...stick]]);
      await swipe(from, 60, 0, [1, ...stick]);
      await run(page, 24);
      b = await read(page);
      await touch('touchEnd', []);
      const dx = b.x - a.x, dz = b.z - a.z, C = Math.cos(a.ship), S = Math.sin(a.ship),
        side = dx * C - dz * S;
      check(b.tricks < a.tricks + 1 && side > 5, `${name}, ${where}: a swipe to the right dodges that way (${side.toFixed(1)} m)`);
      // upwards
      await run(page, 260);
      a = await read(page);
      await swipe(right, 0, -50);
      await run(page, 24);
      b = await read(page);
      await touch('touchEnd', []);
      check(b.y - a.y > 3, `${name}, ${where}: a swipe up dodges up (${(b.y - a.y).toFixed(1)} m)`);
      // the view leans off while FIRE is slid, the ship flies on, and the view comes back
      await fresh(page, ship);
      await page.evaluate(() => game.helm.throttle(1));
      await run(page, 120);
      const [fx, fy] = await mid(page, 'btnFire');
      a = await read(page);
      await touch('touchStart', [[2, fx, fy]]);
      await touch('touchMove', [[2, fx - 40, fy]]);
      await run(page, 14);
      await touch('touchMove', [[2, fx, fy]]);
      await run(page, 4);
      b = await read(page);
      await touch('touchEnd', []);
      await run(page, 120);
      const c = await read(page);
      check(turn(b.yaw, a.yaw) > 0.12 && Math.abs(turn(b.ship, a.ship)) < 0.1 && Math.abs(turn(c.yaw, c.ship)) < 0.02, `${name}, ${where}: sliding FIRE aims off to the side (${turn(b.yaw, a.yaw).toFixed(2)} rad) without turning the ship, and the view comes back`);
      // lever down
      await touch('touchStart', [[1, lx, top + 20]]);
      await touch('touchMove', [[1, lx, bottom]]);
      await touch('touchEnd', []);
      await run(page, ship === 'phantom' ? 600 : 240);
      b = await read(page);
      check(b.lever === 0 && b.speed < 3, `${name}, ${where}: the lever all the way down is a hover (${b.speed.toFixed(1)} m/s)`);
    }
    // setting the speed does nothing else: every way a thumb can slip off the lever, and on to the buttons next to it
    await fresh(page, 'interceptor');
    const [lx, ly, top, bottom] = await mid(page, 'lever'),
      [fx, fy] = await mid(page, 'btnFire'),
      [bx, by] = await mid(page, 'btnBomb'),
      slips = [];
    await page.evaluate(() => { game.touch.sync?.(); window.shots0 = game.shots; });
    for (const [name, from, ...to] of [
      ['down on to FIRE', [lx, top + 10], [lx, bottom], [fx, fy]],
      ['across to the bomb', [lx, ly], [bx, by]],
      ['flicked up', [lx, bottom - 6], [lx, top - 40]],
      ['begun beside it', [lx - 36, bottom - 12], [lx - 36, top]],
      ['begun at the edge of the screen', [w - 3, bottom - 12], [w - 3, top]],
      ['begun at its foot, over FIRE', [lx, bottom - 2], [lx, top]],
    ]) {
      const was = await page.evaluate(() => (game.helm.throttle(0.5), [game.shots, game.skiff.tricks].join()));
      let bad = false;
      await touch('touchStart', [[1, ...from]]);
      for (const at of to) {
        await touch('touchMove', [[1, ...at]]);
        await run(page, 3);
        bad ||= await page.evaluate(() => game.inp.fire || game.inp.boost || game.bombHeld || game.helm.flick.t > 0);
      }
      await touch('touchEnd', []);
      await run(page, 6);
      const now = await page.evaluate(() => [[game.shots, game.skiff.tricks].join(), game.bombT > 0, game.helm.lever]);
      if (bad || now[1] || now[0] !== was || now[2] === 0.5) slips.push(`${name} ${[bad, was, ...now]}`);
    }
    check(!slips.length, `${where}: a thumb on the lever never shoots, bombs, boosts or dodges, wherever it slips to ${slips}`);
    // the lock
    await fresh(page, 'interceptor');
    for (const ship of w > h ? Object.keys(SHIPS) : ['interceptor']) {
      await fresh(page, ship);
      const [bx, by] = await mid(page, 'btnBomb');
      await page.evaluate(() => {
        const c = game.crystals.list.find(c => c.alive && !c.dormant),
          s = game.skiff;
        window.prey = c;
        for (let i = 0; i < 48; i++) {
          const a = i * 0.9, R = 62, p = c.pos.clone().add({ x: Math.sin(a) * R, y: 6 + (i % 4) * 4, z: Math.cos(a) * R });
          if (!game.world.sight(p, c.pos) || game.world.solid(p.x, p.y - 4, p.z)) continue;
          s.pos.copy(p);
          s.vel.set(0, 0, 0);
          game.rig.yaw = game.inp.yaw = s.yaw = a;
          game.rig.pitch = -Math.atan2(p.y - c.pos.y, R);
          break;
        }
        game.rig.snap = true;
        game.bombT = 0;
      });
      await run(page, 2);
      await touch('touchStart', [[2, bx, by]]);
      await run(page, 40);
      if (ship === 'interceptor') await shot(page, `plane-lock-${where}`);
      const locked = await page.evaluate(() => game.quarry.on && !!game.quarry.t);
      // looks well away before letting go
      await page.evaluate(() => { game.rig.yaw += 0.45; });
      await run(page, 1);
      const still = await page.evaluate(() => game.quarry.on);
      await touch('touchEnd', []);
      let hit = false;
      for (let i = 0; i < 12 && !hit; i++) {
        await run(page, 30);
        hit = await page.evaluate(() => !prey.alive || prey.cracked);
      }
      check(locked && still && hit, `${SHIPS[ship]}, ${where}: a held bomb locks on (${locked}), keeps it when you look away (${still}) and hits it (${hit})`);
    }
    check(!errors.length, `${where}: no errors ${errors.join(' | ')}`);
    await context.close();
  };
  /* ---------- keys and a controller ---------- */
  const desk = async () => {
    const { page, context, errors } = await openGame(browser, url, {}),
      key = async (code, type) => page.evaluate(([c, t]) => dispatchEvent(new KeyboardEvent(t, { code: c })), [code, type]);
    await calm(page);
    await fresh(page, 'interceptor');
    await key('KeyW', 'keydown');
    await run(page, 80);
    await key('KeyW', 'keyup');
    await run(page, 60);
    let a = await read(page);
    await key('ArrowLeft', 'keydown');
    await run(page, 40);
    let b = await read(page);
    await shot(page, 'plane-desktop');
    await key('Space', 'keydown');
    await run(page, 20);
    await key('ArrowLeft', 'keyup');
    await key('Space', 'keyup');
    const c = await read(page);
    check(a.speed > 40 && turn(b.yaw, a.yaw) > 0.5 && c.tricks < 2, `keys: W raises the lever (${a.speed.toFixed(0)} m/s), an arrow banks, Space with it dodges`);
    const set = await controller(page);
    await fresh(page, 'interceptor');
    await set({ b: [0] });
    await run(page, 80);
    await set({});
    await run(page, 60);
    a = await read(page);
    await set({ l: [1, 0] });
    await run(page, 40);
    b = await read(page);
    await set({ l: [1, 0], b: [4] });
    await run(page, 5);
    const d = await read(page);
    check(a.speed > 40 && turn(a.yaw, b.yaw) > 0.5 && d.tricks < 2, `controller: A raises the lever (${a.speed.toFixed(0)} m/s), the left stick banks, LB with it dodges`);
    await set({ b: [1] });
    await run(page, 80);
    await set({});
    await run(page, 200);
    check((await read(page)).speed < 3, 'controller: B brings it down to a hover');
    check(!errors.length, `no errors ${errors.join(' | ')}`);
    await context.close();
  };
  /* ---------- the setting ---------- */
  const setting = async () => {
    const { page, context, errors } = await openGame(browser, url, { w: 393, h: 660, phone: true }),
      now = () => page.evaluate(() => [game.helm.kind, localStorage.getItem('skyhenge-controls'), [...document.querySelectorAll('.helm [aria-checked="true"]')].map(e => e.dataset.k).join('+'), document.getElementById('styleNow').textContent].join());
    check((await now()).startsWith('classic,') && (await now()).endsWith('classic+classic+classic,Classic'), `Classic is what the game starts with (${await now()})`);
    const words = await page.evaluate(() => document.getElementById('tControls').textContent);
    await page.evaluate(() => game.menu.begin());
    await page.tap('#style');
    await page.tap('#pStyle [data-k="plane"]');
    await page.tap('#styleDone');
    check((await now()) === 'plane,plane,plane+plane+plane,Plane' && (await page.evaluate(() => game.menu.page)) === 'main', `Plane can be tapped from the start menu, which then says so (${await now()})`);
    await page.evaluate(() => (game.menu.open('settings'), game.menu.turn('controls')));
    await page.tap('#tControls [data-k="classic"]');
    await page.tap('#tControls [data-k="plane"]');
    check((await now()) === 'plane,plane,plane+plane+plane,Plane', `Plane can be tapped in the settings, and is kept (${await now()})`);
    await page.reload();
    await page.waitForFunction(() => window.game);
    check((await now()) === 'plane,plane,plane+plane+plane,Plane', 'it is still on after closing the game');
    await page.evaluate(() => { game.start(); for (let i = 0; i < 30; i++) game.tick(1 / 60); game.pause(); });
    await page.tap('#pause [data-k="classic"]');
    check((await now()) === 'classic,classic,classic+classic+classic,Classic', `Classic can be tapped on the pause screen, and is kept (${await now()})`);
    check((await page.evaluate(() => document.getElementById('tControls').textContent)) === words, 'and the list of controls is as it was');
    check(!errors.length, `the setting: no errors ${errors.join(' | ')}`);
    await context.close();
  };
  // PART=upright npm test -- plane looks at one part only, for a re-run
  const parts = { sideways: () => thumbs([852, 393]), upright: () => thumbs([393, 660]), desk, setting };
  await Promise.all(Object.entries(parts).filter(([k]) => k.includes(process.env.PART ?? '')).map(([, f]) => f()));
};
