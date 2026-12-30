/* Drives the thumb controls with real multi-finger touches and reads what reaches the ship. */
import { check, hangar, fingers, openGame, run, shot } from './lib.mjs';

export default async ({ browser, url }) => {
  for (const [name, w, h] of [
    ['sideways', 852, 393],
    ['upright', 393, 852],
  ]) {
    const { page, context, errors } = await openGame(browser, url, { w, h, phone: true }),
      touch = await fingers(page),
      read = async () => {
        await run(page, 6);
        return page.evaluate(() => ({ ...game.inp, boost: game.inp.boost, speed: game.skiff.vel.length() }));
      },
      middle = async id => {
        const b = await page.locator(id).boundingBox();
        return [b.x + b.width / 2, b.y + b.height / 2];
      },
      /** How far a stick's middle is drawn from the middle of its ring, in px. */
      astray = id =>
        page.evaluate(q => {
          const [a, b] = [`${q} i`, `${q} .ring`].map(k => document.querySelector(k).getBoundingClientRect());
          return Math.hypot(a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2);
        }, id),
      say = text => `${name}: ${text}`;
    await page.tap('#launch');
    await run(page, 40);
    check((await page.evaluate(() => game.state)) === 'PLAYING', say('the launch button works'));
    const L = await middle('#stickZone'),
      up = [1, L[0], L[1] - 58],
      F = await middle('#btnFire'),
      B = await middle('#btnBoost');
    await touch('touchStart', [[1, ...L]]);
    await touch('touchMove', [up]);
    let r = await read();
    check(r.throttle > 0.9 && Math.abs(r.steer) < 0.05, say('left stick up flies forward'));
    check((await astray('#stick')) > 40, say('its middle follows the thumb'));
    await touch('touchMove', [[1, L[0], L[1] - 40]]);
    await touch('touchMove', [[1, L[0], L[1] - 20]]);
    r = await read();
    check(r.throttle > 0.02 && r.throttle < 0.7, say('a small push flies slower'));
    await touch('touchMove', [up]);
    await touch('touchStart', [up, [2, ...F]]);
    r = await read();
    check(r.throttle > 0.9 && r.fire, say('FIRE works while the left stick is held'));
    const yaw = r.yaw;
    await touch('touchMove', [up, [2, F[0] - 50, F[1]]]);
    r = await read();
    check(r.fire && r.throttle > 0.9 && r.yaw > yaw + 0.03, say('sliding on FIRE turns the view and keeps shooting'));
    await shot(page, `touch-${name}`);
    await touch('touchEnd', [[2, F[0] - 50, F[1]]]);
    r = await read();
    check(!r.fire && r.throttle > 0.9, say('letting go of FIRE stops shooting, never auto-fire'));
    await touch('touchStart', [up, [3, ...B]]);
    await run(page, 20);
    r = await read();
    check(r.boost, say('BOOST boosts'));
    await touch('touchEnd', []);
    r = await read();
    check(!r.throttle && !r.steer && !r.boost && !r.fire, say('letting go stops everything'));
    check((await astray('#stick')) < 1, say('and the middle of the left stick goes back to the centre'));
    await run(page, 300);
    r = await read();
    check(r.speed < 3, say(`the ship coasts to a stop by itself (${r.speed.toFixed(1)} m/s after five seconds)`));
    // the hull has a named gauge of its own, away from both thumbs, and it follows the ship
    const hull = left =>
      page.evaluate(k => {
        game.skiff.hull = game.skiff.st.hull * k;
        game.hud.update();
        const box = q => document.querySelector(q).getBoundingClientRect();
        return { full: new DOMMatrix(getComputedStyle(document.querySelector('#hull i')).transform).a, name: document.getElementById('hullName').innerText.trim(), low: document.getElementById('hull').classList.contains('low'), under: box('#dash').bottom, thumb: box('#stick .ring').top, wide: box('#hull').width };
      }, left);
    let g = await hull(0.6);
    check(Math.abs(g.full - 0.6) < 0.05 && g.name === 'Hull' && !g.low && g.wide > 50 && g.under < g.thumb, say('the hull shows on a gauge with its name on it, clear of the thumbs'));
    g = await hull(0.2);
    check(Math.abs(g.full - 0.2) < 0.05 && g.low, say('and it warns when little is left'));
    await hull(1);
    // the faint stick on the right is where it says it is: it aims, shoots nothing, and goes back to its place
    const ring = page.locator('#aim .ring'),
      rest = await ring.boundingBox(),
      A = [rest.x + rest.width / 2, rest.y + rest.height / 2],
      at = await page.evaluate(() => game.rig.yaw),
      hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y).id, A);
    check(hit === 'aimZone' && (await page.evaluate(() => +getComputedStyle(document.getElementById('aim')).opacity)) > 0.2, say('a faint aiming stick shows on the right, clear of the buttons'));
    await touch('touchStart', [[5, ...A]]);
    await touch('touchMove', [[5, A[0] - 40, A[1]]]);
    r = await read();
    check((await page.evaluate(() => game.rig.yaw)) > at + 0.03 && !r.fire, say('dragging it turns the view without shooting'));
    await touch('touchEnd', []);
    await page.waitForTimeout(250);
    const back = await ring.boundingBox();
    check(Math.hypot(back.x - rest.x, back.y - rest.y) < 1, say('letting go puts it back in its place'));
    check((await astray('#aim')) < 1, say('with its middle in the centre'));
    // BOMB is aimed while it is held and goes when it is let go
    const M = await middle('#btnBomb'),
      bomb = () =>
        page.evaluate(() => {
          const b = game.bay.bombs.items.find(q => q.life > 0);
          return { out: game.bombT > 0, held: document.querySelector('#reticle.bombing') !== null, yaw: game.rig.yaw, off: b ? b.v.clone().normalize().angleTo(game.rig.sight()) : null };
        }),
      before = await bomb();
    await touch('touchStart', [[6, ...M]]);
    await touch('touchMove', [[6, M[0] - 45, M[1]]]);
    await run(page, 30);
    const aimed = await bomb();
    check(!aimed.out && aimed.held && aimed.yaw > before.yaw + 0.2, say('holding BOMB throws nothing yet, and sliding it turns the view'));
    await shot(page, `touch-${name}-bomb`);
    await touch('touchEnd', []);
    await run(page, 3);
    const thrown = await bomb();
    check(thrown.out && !thrown.held && thrown.off < 0.15, say(`letting go throws it where the view points now (${thrown.off?.toFixed(2)} off)`));
    await page.evaluate(() => (game.bombT = game.bombGap = 0));
    await page.tap('#btnBomb');
    await run(page, 3);
    check((await bomb()).out, say('a quick tap on BOMB still throws one'));
    await page.evaluate(() => (game.bombT = game.bombGap = 0));
    await touch('touchStart', [[7, ...M]]);
    await run(page, 3);
    await page.evaluate(() => game.pause());
    await run(page, 1);
    await page.evaluate(() => game.resume());
    await touch('touchMove', [[7, M[0] - 5, M[1]]]);
    await touch('touchEnd', []);
    await run(page, 3);
    check(!(await bomb()).out, say('a pause while BOMB is held forgets the bomb'));
    await touch('touchStart', [[4, ...L]]);
    await touch('touchMove', [[4, L[0] + 58, L[1]]]);
    await page.evaluate(() => game.pause());
    await run(page, 1);
    await page.evaluate(() => game.resume());
    r = await read();
    check(!r.steer, say('pausing with a thumb down does not leave the stick stuck'));
    check((await astray('#stick')) < 1, say('nor its middle off the centre'));
    await touch('touchEnd', []);
    check(!errors.length, say('no errors ' + errors.join(' | ')));
    await context.close();
  }
  await lost(browser, url);
  await mouse(browser, url);
};

/** Phones sometimes fail to report that a finger lifted. Whatever goes missing, nothing may stay held down. `window.eat` lists
    the events that get lost. */
const lost = async (browser, url) => {
  const { page, context, errors } = await openGame(browser, url, {
      w: 852,
      h: 393,
      phone: true,
      before: () => {
        localStorage.setItem('skyhenge-levels', '{"all":true,"beaten":["foxwood"]}'); // all seven ships
        window.eat = [];
        for (const type of ['pointermove', 'pointerup', 'pointercancel', 'lostpointercapture', 'touchstart', 'touchend', 'touchcancel'])
          addEventListener(type, e => window.eat.includes(type) && e.stopImmediatePropagation(), true);
      },
    }),
    touch = await fingers(page),
    lose = (...types) => page.evaluate(t => (window.eat = t), types),
    middle = async id => {
      const b = await page.locator(id).boundingBox();
      return [b.x + b.width / 2, b.y + b.height / 2];
    },
    read = async () => {
      await run(page, 6);
      return page.evaluate(() => ({ ...game.inp, shots: game.shots, lit: document.querySelectorAll('#touch button.down').length }));
    };
  for (const ship of ['phantom', 'interceptor', 'vanguard', 'orrery', 'dragonfly', 'needle', 'shard']) {
    const say = text => `${ship}, lost lifts: ${text}`;
    await hangar(page);
    await page.evaluate(k => game.pick(k), ship);
    await page.tap('#launch');
    await run(page, 40);
    const L = await middle('#stickZone'),
      F = await middle('#btnFire'),
      B = await middle('#btnBoost'),
      side = [1, L[0] + 50, L[1]],
      hold = async () => {
        await touch('touchStart', [[1, ...L]]);
        await touch('touchMove', [side]);
        await touch('touchStart', [side, [2, ...F]]);
      },
      still = r => !r.fire && !r.boost && !r.steer && !r.throttle && !r.lit;
    // the browser goes quiet about a finger it had been following
    await hold();
    await lose('pointermove', 'pointerup', 'pointercancel', 'lostpointercapture');
    await touch('touchMove', [[1, L[0], L[1] - 58], [2, ...F]]);
    let r = await read();
    check(r.throttle > 0.9 && r.fire, say('the stick still follows a thumb the browser stopped reporting'));
    await touch('touchEnd', []);
    check(still(await read()), say('and lets go when it lifts'));
    // nothing at all is said about the lift
    await lose();
    await hold();
    await lose('pointerup', 'pointercancel', 'lostpointercapture', 'touchend', 'touchcancel');
    await touch('touchEnd', []);
    await lose();
    await touch('touchStart', [[3, ...L]]);
    await touch('touchMove', [[3, L[0], L[1] - 58]]);
    r = await read();
    check(r.throttle > 0.9 && Math.abs(r.steer) < 0.05 && !r.fire, say('the next touch has the stick, and FIRE stops'));
    await touch('touchEnd', []);
    // a missed lift still throws the bomb, as soon as any other finger is heard of; one the phone took away does not
    const M = await middle('#btnBomb'),
      thrown = async () => (await run(page, 3), page.evaluate(() => game.bombT > 0));
    await page.evaluate(() => (game.bombT = game.bombGap = 0));
    await touch('touchStart', [[8, ...M]]);
    await lose('pointerup', 'pointercancel', 'lostpointercapture', 'touchend', 'touchcancel');
    await touch('touchEnd', []);
    await lose();
    const waits = !(await thrown());
    await touch('touchStart', [[9, ...L]]);
    check(waits && (await thrown()), say('a bomb whose lift was missed goes with the next touch'));
    await touch('touchEnd', []);
    await page.evaluate(() => (game.bombT = game.bombGap = 0));
    await touch('touchStart', [[10, ...M]]);
    await touch('touchCancel', []);
    check(!(await thrown()) && (await page.evaluate(() => !game.bombHeld)), say('and one the phone took away does not'));
    // a new thumb is missed as it lands, and noticed as it moves
    await lose('touchstart');
    await touch('touchStart', [[4, ...L]]);
    await lose();
    await touch('touchMove', [[4, L[0], L[1] - 20]]);
    await touch('touchMove', [[4, L[0], L[1] - 80]]);
    check((await read()).throttle > 0.9, say('a thumb whose landing was missed still steers'));
    await touch('touchEnd', []);
    // paused with both thumbs down, lifted meanwhile without a word, then tapped
    await hold();
    await lose('pointerup', 'pointercancel', 'lostpointercapture', 'touchend', 'touchcancel');
    await page.evaluate(() => game.pause());
    await touch('touchEnd', []);
    await lose();
    await page.evaluate(() => game.resume());
    await touch('touchStart', [[5, ...F]]);
    await touch('touchEnd', []);
    await touch('touchStart', [[6, ...B]]);
    await touch('touchEnd', []);
    r = await read();
    check(still(r), say('a pause and a tap on FIRE and BOOST leave nothing held'));
    await run(page, 60);
    const { shots } = await read();
    await run(page, 120);
    check((await read()).shots === shots, say('no shot goes off by itself'));
  }
  check(!errors.length, 'lost lifts: no errors ' + errors.join(' | '));
  await context.close();
};

/** The thumb controls can be switched on by hand on a laptop, and then the mouse works them. */
const mouse = async (browser, url) => {
  const { page, context, errors } = await openGame(browser, url, { before: () => localStorage.setItem('skyhenge-touch', '1') }),
    read = async () => {
      await run(page, 6);
      return page.evaluate(() => ({ ...game.inp }));
    };
  await page.click('#launch');
  await run(page, 40);
  const f = await page.locator('#btnFire').boundingBox(),
    x = f.x + f.width / 2,
    y = f.y + f.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 40, y);
  const r = await read();
  check(r.fire, 'mouse on the thumb controls: FIRE shoots while held');
  await page.mouse.up();
  check(!(await read()).fire, 'mouse on the thumb controls: and stops when let go');
  await page.mouse.move(300, 400);
  await page.mouse.down();
  await page.mouse.move(300, 340);
  check((await read()).throttle > 0.9, 'mouse on the thumb controls: a drag on the left flies');
  await page.mouse.up();
  check(!(await read()).throttle, 'mouse on the thumb controls: letting go stops');
  check(!errors.length, 'mouse on the thumb controls: no errors ' + errors.join(' | '));
  await context.close();
};
