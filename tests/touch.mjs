/* Drives the thumb controls with real multi-finger touches and reads what reaches the ship. */
import { check, fingers, openGame, run, shot } from './lib.mjs';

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
    await run(page, 300);
    r = await read();
    check(r.speed < 3, say(`the ship coasts to a stop by itself (${r.speed.toFixed(1)} m/s after five seconds)`));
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
    await page.tap('#btnBomb');
    await run(page, 3);
    check((await page.evaluate(() => game.bombT)) > 0, say('BOMB throws a bomb'));
    await touch('touchStart', [[4, ...L]]);
    await touch('touchMove', [[4, L[0] + 58, L[1]]]);
    await page.evaluate(() => game.pause());
    await run(page, 1);
    await page.evaluate(() => game.resume());
    r = await read();
    check(!r.steer, say('pausing with a thumb down does not leave the stick stuck'));
    await touch('touchEnd', []);
    check(!errors.length, say('no errors ' + errors.join(' | ')));
    await context.close();
  }
};
