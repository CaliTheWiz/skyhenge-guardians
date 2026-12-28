/* Which way the nose tips, as you see it: up on the screen when the ship is pointed up, down when it is pointed down, from the
   first moment to a steady climb or dive. The view tips with the ship, so a hull that only follows looks as if it tips the other
   way. Every ship, both sets of controls: with thumbs, then with mouse and keys, then with a controller. */
import { check, controller, fingers, openGame, shot } from './lib.mjs';

const SHIPS = { interceptor: 'Arrow', vanguard: 'Hammer', phantom: 'Shadow', orrery: 'Halo', dragonfly: 'Spark', needle: 'Needle', shard: 'Shard' };

/** High in open sky with nothing in the way, facing the middle, level. */
const stage = (page, ship, helm, way) =>
  page.evaluate(
    ([ship, helm, way]) => {
      game.toTitle();
      game.pick(ship);
      game.setHelm(helm);
      game.checkpoint = { ship: game.ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'islands' };
      game.start(true);
      for (let i = 0; i < 40; i++) game.tick(1 / 60);
      if (game.state === 'PAUSED') game.resume();
      const s = game.skiff;
      s.reset(-250, -45, -Math.PI / 2, 60);
      s.pos.y = way > 0 ? 100 : 145;
      game.rig.yaw = -Math.PI / 2;
      game.rig.pitch = 0;
      game.rig.snap = true;
      game.helm.reset();
    },
    [ship, helm, way],
  );
/** Flies on for some frames with whatever is held down. Returns, for each, how far up the picture the nose points, in degrees,
    how high the view does, and the speed. */
const watch = (page, frames) =>
  page.evaluate(n => {
    const log = [],
      s = game.skiff,
      V = s.pos.constructor;
    for (let i = 0; i < n; i++) {
      game.elapsed = 0; // the enemies stay asleep
      game.time = 500;
      game.pad.poll(1 / 60);
      game.tick(1 / 60);
      const nose = new V(0, 0, -1).applyQuaternion(s.root.quaternion),
        up = new V(0, 1, 0).applyQuaternion(game.camera.quaternion);
      log.push({ nose: Math.asin(nose.dot(up)) * 57.3, view: game.rig.pitch * 57.3, speed: s.vel.length() });
    }
    game.touch.sync();
    return log;
  }, frames);

/** One ship, up and then down. `hands` says how it is flown: go() sets off, tip(way) starts to turn it, hold() stops turning, off() lets go. */
const trial = async (page, how, ship, helm, hands) => {
  const said = [];
  let ok = true;
  for (const way of [1, -1]) {
    await stage(page, ship, helm, way);
    await page.waitForTimeout(20);
    await page.evaluate(() => game.state === 'PAUSED' && game.resume());
    await hands.go();
    const level = (await watch(page, 140)).at(-1);
    await hands.tip?.(way);
    const tip = [];
    for (let i = 1; i <= 17; i++) {
      await hands.slide?.(way, i); // a mouse is on the move all the while
      tip.push(...(await watch(page, 2)));
    }
    if (ship === 'interceptor') await page.evaluate(() => game.draw()), await shot(page, `nose-${how}-${helm}-${way > 0 ? 'up' : 'down'}`);
    await hands.hold();
    const held = await watch(page, 45);
    await hands.off();
    const seen = q => (q.nose - level.nose) * way,
      worst = Math.min(...tip.map(seen)),
      most = Math.max(...tip.map(seen)),
      after = seen(held.at(-1)),
      turned = (tip.at(-1).view - level.view) * way;
    ok &&= level.speed > 20 && turned > 12 && worst > -1.5 && most > 5 && after > 3;
    said.push(`${way > 0 ? 'climbing' : 'diving'} ${turned.toFixed(0)}° it goes ${most.toFixed(0)}° ${way > 0 ? 'up' : 'down'} the picture, never more than ${Math.max(0, -worst).toFixed(1)}° the wrong way, and stays ${after.toFixed(0)}°`);
  }
  check(ok, `${SHIPS[ship]}, ${helm}, ${how}: ${said.join('; ')}`);
};

export default async ({ browser, url }) => {
  const thumbs = async (w, h) => {
    const { page, context, errors } = await openGame(browser, url, { w, h, phone: true, seed: 7 }),
      touch = await fingers(page),
      how = w > h ? 'sideways' : 'upright',
      left = [w * 0.25, h * 0.72],
      right = [w * 0.62, h * 0.35],
      push = [1, left[0], left[1] - 58];
    for (const ship of Object.keys(SHIPS)) {
      if (w < h && ship !== 'interceptor') continue;
      await trial(page, how, ship, 'classic', {
        go: async () => (await touch('touchStart', [[1, ...left]]), await touch('touchMove', [push])),
        tip: async way => (await touch('touchStart', [push, [2, ...right]]), await touch('touchMove', [push, [2, right[0], right[1] - 58 * way]])),
        hold: () => touch('touchEnd', [[2, ...right]]),
        off: () => touch('touchEnd', []),
      });
      await trial(page, how, ship, 'plane', {
        go: () => page.evaluate(() => game.helm.throttle(1)),
        tip: async way => (await touch('touchStart', [[1, ...left]]), await touch('touchMove', [[1, left[0], left[1] - 58 * way]])),
        hold: () => touch('touchEnd', []),
        off: () => {},
      });
    }
    check(!errors.length, `${how}: no errors ${errors.join(' | ')}`);
    await context.close();
  };
  const desk = async () => {
    const { page, context, errors } = await openGame(browser, url, { seed: 7 });
    for (const ship of Object.keys(SHIPS)) {
      await trial(page, 'mouse and keys', ship, 'classic', {
        go: async () => (await page.mouse.move(640, 360), await page.keyboard.down('w')),
        slide: (way, i) => page.mouse.move(640, 360 - 20 * i * way),
        hold: () => {},
        off: () => page.keyboard.up('w'),
      });
      let key;
      await trial(page, 'mouse and keys', ship, 'plane', {
        go: async () => (await page.mouse.move(640, 360), await page.evaluate(() => game.helm.throttle(1))),
        tip: way => page.keyboard.down((key = way > 0 ? 'ArrowUp' : 'ArrowDown')),
        hold: () => page.keyboard.up(key),
        off: () => {},
      });
    }
    check(!errors.length, `mouse and keys: no errors ${errors.join(' | ')}`);
    await context.close();
  };
  const pad = async () => {
    const { page, context, errors } = await openGame(browser, url, { seed: 7 }),
      hold = await controller(page);
    for (const ship of Object.keys(SHIPS)) {
      await trial(page, 'controller', ship, 'classic', {
        go: () => hold({ l: [0, -1] }),
        tip: way => hold({ l: [0, -1], r: [0, -way] }),
        hold: () => hold({ l: [0, -1] }),
        off: () => hold({}),
      });
      await trial(page, 'controller', ship, 'plane', {
        go: () => page.evaluate(() => game.helm.throttle(1)),
        tip: way => hold({ l: [0, -way] }),
        hold: () => hold({}),
        off: () => {},
      });
    }
    check(!errors.length, `controller: no errors ${errors.join(' | ')}`);
    await context.close();
  };
  // two at a time: four games loading at once can take a busy computer past the time a page gets to open
  await Promise.all([thumbs(844, 390).then(() => thumbs(390, 844)), desk().then(pad)]);
};
