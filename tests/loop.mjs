/* Flying over the top. Straight up and straight down are no walls: every ship loops all the way round, with nothing jumping or
   leaving the picture on the way, and one that is let go upside down rolls the right way up about its crosshair. Upside down, left, right
   and up are still those of the picture. Turning is the same everywhere: whichever way the stick is pushed, what is looked at moves exactly that
   way and never slower. Every ship, both sets of controls: with thumbs, mouse and keys, and a controller. */
import { check, controller, fingers, openGame, shot } from './lib.mjs';

const SHIPS = { interceptor: 'Arrow', vanguard: 'Hammer', phantom: 'Shadow', orrery: 'Halo', dragonfly: 'Spark', needle: 'Needle', shard: 'Shard' };

/** High in open sky, facing the middle. `pose` is how the view is turned to begin with. */
const stage = (page, ship, helm, pose = {}) =>
  page.evaluate(
    ([ship, helm, { pitch = 0, over = 0, y = 80 }]) => {
      game.toTitle();
      game.pick(ship);
      game.setHelm(helm);
      game.checkpoint = { ship: game.ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'islands' };
      game.start(true);
      for (let i = 0; i < 40; i++) game.tick(1 / 60);
      if (game.state === 'PAUSED') game.resume();
      const s = game.skiff;
      s.reset(-250, -45, -Math.PI / 2, 60);
      s.pos.y = y;
      game.helm.reset();
      game.rig.upright();
      game.rig.yaw = -Math.PI / 2;
      game.rig.pitch = pitch;
      game.rig.over = over;
      game.rig.snap = true;
      window.was = null;
    },
    [ship, helm, pose],
  );
/** Flies on with whatever is held down. For each frame: how far the picture and the hull turned, how far the hull is off the view, both in
    degrees, where on the screen the ship is, how far round the loop it has come, and which way up the picture is. */
const watch = (page, frames, drag = 0) =>
  page.evaluate(([n, drag]) => {
    const log = [],
      s = game.skiff,
      cam = game.camera,
      V = s.pos.constructor;
    for (let i = 0; i < n; i++) {
      game.elapsed = 0; // the enemies stay asleep
      if (drag) window.dispatchEvent(new MouseEvent('mousemove', { movementX: 0, movementY: -drag, clientX: innerWidth / 2, clientY: innerHeight / 2 }));
      game.pad.poll(1 / 60);
      game.tick(1 / 60);
      const eye = cam.quaternion.clone(),
        hull = s.root.quaternion.clone(),
        F = new V(0, 0, -1).applyQuaternion(eye),
        U = new V(0, 1, 0).applyQuaternion(eye),
        R = new V(1, 0, 0).applyQuaternion(eye),
        at = s.view.clone().project(cam),
        now = { eye, hull, F };
      log.push({
        eye: was ? eye.angleTo(was.eye) * 57.3 : 0,
        hull: was ? hull.angleTo(was.hull) * 57.3 : 0,
        off: hull.angleTo(eye) * 57.3,
        out: Math.max(Math.abs(at.x), Math.abs(at.y)),
        up: was ? Math.asin(Math.max(-1, Math.min(1, F.clone().sub(was.F).dot(U)))) * 57.3 : 0,
        right: was ? F.clone().sub(was.F).dot(R) * 57.3 : 0,
        high: U.y,
        F: F.toArray(),
        side: s.vel.dot(R),
        over: game.rig.over,
        pitch: game.rig.pitch,
        speed: s.vel.length(),
      });
      was = now;
    }
    game.touch.sync();
    return log;
  }, [frames, drag]);
const sum = (log, k) => log.reduce((n, q) => n + q[k], 0),
  most = (log, k) => Math.max(...log.map(q => Math.abs(q[k])));

/** `hands`: go() sets off, pull(way) turns up or down for as long as it is held, drag is how far a mouse moves every frame meanwhile, rest() stops
    turning, off() lets go of everything. A dive begins at the very top of the sky: from any lower a ship that turns wide scrapes the rocks on its way
    round, and that shakes the view. */
const trial = async (page, how, ship, helm, hands) => {
  const said = [];
  let ok = true;
  for (const way of [1, -1]) {
    await stage(page, ship, helm, { y: way > 0 ? 80 : 195 });
    await page.waitForTimeout(20);
    await page.evaluate(() => game.state === 'PAUSED' && game.resume());
    await hands.go();
    await watch(page, 50);
    // all the way round without letting go
    await hands.pull(way);
    const loop = [];
    let shown = 0;
    for (let i = 0; i < 400 && Math.abs(sum(loop, 'up')) < 372; i++) {
      loop.push(...(await watch(page, 6, (hands.drag ?? 0) * way)));
      if (ship === 'interceptor' && way > 0 && Math.abs(sum(loop, 'up')) > 60 + shown * 60 && shown < 5) {
        await page.evaluate(() => game.draw());
        await shot(page, `loop-${how}-${helm}-${++shown}`);
      }
    }
    await hands.rest();
    const end = (await watch(page, 60)).at(-1),
      round = Math.abs(sum(loop, 'up')),
      low = Math.min(...loop.map(q => q.high));
    ok &&= round > 360 && low < -0.95 && end.high > 0.8 && Math.abs(end.over) < 0.01 && most(loop, 'eye') < 5 && most(loop, 'hull') < 9 && most(loop, 'off') < 65 && most(loop, 'out') < 0.95;
    said.push(`${way > 0 ? 'backward' : 'forward'} all round in ${(loop.length / 60).toFixed(1)} s, at most ${most(loop, 'eye').toFixed(1)}° a frame, hull ${most(loop, 'hull').toFixed(1)}° and ${most(loop, 'off').toFixed(0)}° off the view, ship out to ${(most(loop, 'out') * 100).toFixed(0)}% of the picture`);
    // half way, and let go
    await hands.off();
    await stage(page, ship, helm, { y: way > 0 ? 80 : 195 });
    await page.waitForTimeout(20);
    await page.evaluate(() => game.state === 'PAUSED' && game.resume());
    await hands.go();
    const from = (await watch(page, 50)).at(-1);
    await hands.pull(way);
    const half = [];
    for (let i = 0; i < 400 && Math.abs(sum(half, 'up')) < 168; i++) {
      half.push(...(await watch(page, 3, (hands.drag ?? 0) * way)));
    }
    await hands.rest();
    const settle = await watch(page, 20), // the thumb's last push dies away
      roll = await watch(page, 160),
      last = roll.at(-1),
      dot = (a, b) => a.reduce((n, v, i) => n + v * b[i], 0),
      strayed = Math.acos(Math.min(1, dot(settle.at(-1).F, last.F))) * 57.3;
    ok &&= last.high > 0.9 && Math.abs(last.over) < 0.03 && dot(from.F, last.F) < -0.75 && strayed < (helm === 'plane' ? 12 : 3) && most(roll, 'eye') < 6;
    said.push(`let go upside down it is upright facing back, crosshair moved ${strayed.toFixed(1)}°`);
    await hands.off();
  }
  check(ok, `${SHIPS[ship]}, ${helm}, ${how}: ${said.join('; ')}`);
};
/** What the picture does with a push to one side, whichever way up it is. */
const sides = async (page, how, ship, helm, { look, move }) => {
  for (const [name, pose] of [['upside down', { over: Math.PI }], ['straight up', { pitch: 1.55, y: 0 }], ['straight down', { pitch: -1.55, y: 150 }]]) {
    const turned = [];
    for (const way of [1, -1]) {
      await stage(page, ship, helm, pose);
      await page.waitForTimeout(20); // leaving a run lets go of the mouse a moment later, which pauses the next one
      await page.evaluate(() => game.state === 'PAUSED' && game.resume());
      await watch(page, 1);
      await look(way);
      const log = await watch(page, 16);
      turned.push(sum(log, 'right') * way);
      await look(0);
    }
    check(Math.min(...turned) > 5, `${SHIPS[ship]}, ${helm}, ${how}: ${name}, looking right and left turns the picture that way (${turned.map(t => t.toFixed(0) + '°').join(', ')})`);
  }
  if (!move) return;
  const slid = [];
  for (const way of [1, -1]) {
    await stage(page, ship, helm, { over: Math.PI });
    await page.waitForTimeout(20);
    await page.evaluate(() => game.state === 'PAUSED' && game.resume());
    await move(way);
    slid.push((await watch(page, 14)).at(-1).side * way);
    await move(0);
  }
  check(Math.min(...slid) > 4, `${SHIPS[ship]}, ${helm}, ${how}: upside down, right and left slide it that way on the screen (${slid.map(t => t.toFixed(0)).join(', ')} m/s)`);
};
/** Holds the stick in every direction, from level, from steep and from upside down. `push(x, y)` holds it, right and up positive. */
const every = async (page, how, helm, push) => {
  for (const [name, pose] of [['level', {}], ['looking 45° up', { pitch: 0.785 }], ['looking 70° down', { pitch: -1.22, y: 150 }], ['upside down', { over: Math.PI }]]) {
    let slow = 1,
      bent = 0,
      spun = 0;
    for (let k = 0; k < 16; k++) {
      const a = (k / 8) * Math.PI,
        x = Math.cos(a),
        y = Math.sin(a);
      await stage(page, 'dragonfly', helm, pose);
      await page.waitForTimeout(20);
      await page.evaluate(() => game.state === 'PAUSED' && game.resume());
      await push(x, y);
      await watch(page, 30);
      const log = await page.evaluate(([x, y]) => {
        const out = [],
          { rig } = game,
          V = game.skiff.pos.constructor,
          E = game.camera.rotation.constructor,
          q = game.camera.quaternion.clone();
        let was = null;
        for (let i = 0; i < 200; i++) {
          game.elapsed = 0;
          game.hitstop = 0; // brushing an island freezes everything for a moment, on purpose
          game.pad.poll(1 / 60);
          game.tick(1 / 60);
          q.setFromEuler(new E(rig.pitch, rig.yaw, rig.over, 'YXZ'));
          const [R, U, B] = [new V(1, 0, 0), new V(0, 1, 0), new V(0, 0, 1)].map(v => v.applyQuaternion(q));
          if (was) {
            const d = was.B.clone().sub(B),
              r = d.dot(was.R),
              u = d.dot(was.U);
            out.push({ pace: Math.hypot(r, u) * 60, bent: Math.abs(Math.atan2(r * y - u * x, r * x + u * y)) * 57.3, spun: q.angleTo(was.q) * 60 });
          }
          was = { R, U, B, q: q.clone() };
        }
        return out;
      }, [x, y]);
      await push(0, 0);
      const pace = log.map(q => q.pace);
      slow = Math.min(slow, Math.min(...pace) / Math.max(...pace));
      bent = Math.max(bent, ...log.map(q => q.bent));
      spun = Math.max(spun, ...log.map(q => q.spun));
    }
    check(slow > 0.95 && bent < 10 && spun < 4.5, `${helm}, ${how}: ${name}, held in 16 directions the view never drops below ${(slow * 100).toFixed(0)}% of its pace, goes within ${bent.toFixed(0)}° of where the stick points, and the picture turns at most ${spun.toFixed(1)} rad/s`);
  }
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
      if (w < h && !['interceptor', 'orrery'].includes(ship)) continue;
      await trial(page, how, ship, 'classic', {
        go: async () => (await touch('touchStart', [[1, ...left]]), await touch('touchMove', [push])),
        pull: async way => (await touch('touchStart', [push, [2, ...right]]), await touch('touchMove', [push, [2, right[0], right[1] - 58 * way]])),
        rest: () => touch('touchEnd', [[2, ...right]]),
        off: () => touch('touchEnd', []),
      });
      await trial(page, how, ship, 'plane', {
        go: () => page.evaluate(() => game.helm.throttle(1)),
        pull: async way => (await touch('touchStart', [[1, ...left]]), await touch('touchMove', [[1, left[0], left[1] - 58 * way]])),
        rest: () => touch('touchEnd', []),
        off: () => {},
      });
    }
    await sides(page, how, 'dragonfly', 'classic', {
      look: async way => (way ? (await touch('touchStart', [[2, ...right]]), await touch('touchMove', [[2, right[0] + 58 * way, right[1]]])) : await touch('touchEnd', [])),
      move: async way => (way ? (await touch('touchStart', [[1, ...left]]), await touch('touchMove', [[1, left[0] + 58 * way, left[1]]])) : await touch('touchEnd', [])),
    });
    await sides(page, how, 'dragonfly', 'plane', {
      look: async way => (way ? (await touch('touchStart', [[1, ...left]]), await touch('touchMove', [[1, left[0] + 58 * way, left[1]]])) : await touch('touchEnd', [])),
    });
    if (w > h)
      await every(page, how, 'classic', async (x, y) => (x || y ? (await touch('touchStart', [[2, ...right]]), await touch('touchMove', [[2, right[0] + 58 * x, right[1] - 58 * y]])) : await touch('touchEnd', [])));
    check(!errors.length, `${how}: no errors ${errors.join(' | ')}`);
    await context.close();
  };
  const desk = async () => {
    const { page, context, errors } = await openGame(browser, url, { seed: 7 });
    for (const ship of Object.keys(SHIPS)) {
      await trial(page, 'mouse and keys', ship, 'classic', {
        go: async () => (await page.mouse.move(640, 360), await page.keyboard.down('w')),
        pull: () => {},
        drag: 18,
        rest: () => {},
        off: () => page.keyboard.up('w'),
      });
      let key;
      await trial(page, 'mouse and keys', ship, 'plane', {
        go: async () => (await page.mouse.move(640, 360), await page.evaluate(() => game.helm.throttle(1))),
        pull: way => page.keyboard.down((key = way > 0 ? 'ArrowUp' : 'ArrowDown')),
        rest: () => page.keyboard.up(key),
        off: () => {},
      });
    }
    let held;
    await sides(page, 'mouse and keys', 'dragonfly', 'classic', {
      look: way => page.evaluate(x => window.dispatchEvent(new MouseEvent('mousemove', { movementX: x, movementY: 0, clientX: 640, clientY: 360 })), 120 * way),
      move: async way => (way ? await page.keyboard.down((held = way > 0 ? 'd' : 'a')) : await page.keyboard.up(held)),
    });
    check(!errors.length, `mouse and keys: no errors ${errors.join(' | ')}`);
    await context.close();
  };
  const pad = async () => {
    const { page, context, errors } = await openGame(browser, url, { seed: 7 }),
      hold = await controller(page);
    for (const ship of ['interceptor', 'orrery', 'needle']) {
      await trial(page, 'controller', ship, 'classic', {
        go: () => hold({ l: [0, -1] }),
        pull: way => hold({ l: [0, -1], r: [0, -way] }),
        rest: () => hold({ l: [0, -1] }),
        off: () => hold({}),
      });
      await trial(page, 'controller', ship, 'plane', {
        go: () => page.evaluate(() => game.helm.throttle(1)),
        pull: way => hold({ l: [0, -way] }),
        rest: () => hold({}),
        off: () => {},
      });
    }
    await every(page, 'controller', 'classic', (x, y) => hold({ l: [0, -1], r: [x, -y] }));
    await every(page, 'controller', 'plane', (x, y) => hold({ l: [x, -y] }));
    check(!errors.length, `controller: no errors ${errors.join(' | ')}`);
    await context.close();
  };
  // two at a time: four games loading at once can take a busy computer past the time a page gets to open
  await Promise.all([thumbs(844, 390).then(() => thumbs(390, 844)), desk().then(pad)]);
};
