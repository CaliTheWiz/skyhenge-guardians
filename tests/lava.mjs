/* Flying too low over the lava burns the hull. Checked with keys, then with real thumbs on a phone held sideways and
   upright. The pictures (shots/lava-*.png) show the warning and the burn: look at them, at phone size. */
import { check, fingers, openGame, shot } from './lib.mjs';

const SHIPS = { interceptor: 'Arrow', vanguard: 'Hammer', phantom: 'Shadow', orrery: 'Halo', dragonfly: 'Spark', needle: 'Needle', shard: 'Shard' };
// the numbers the game is meant to keep, repeated here so that a change to them is a change someone meant
const LAVA = -128,
  WARN = 12,
  BURN = 5.5,
  HURT = 8;

/** Moves the game on with the enemies kept asleep, so that nothing but the lava can touch the hull. */
const run = (page, frames) =>
  page.evaluate(n => {
    for (let i = 0; i < n; i++) {
      game.elapsed = Math.min(game.elapsed, 2);
      game.tick(1 / 60);
    }
    game.touch.sync();
    game.draw();
  }, frames);
const fresh = async (page, ship) => {
  await page.evaluate(k => (game.toTitle(), game.pick(k)), ship);
  await page.waitForTimeout(30);
  await page.evaluate(() => {
    game.start();
    for (let i = 0; i < 40; i++) game.tick(1 / 60);
  });
  await page.waitForTimeout(30);
  await page.evaluate(() => game.state === 'PAUSED' && game.resume());
};
const read = page =>
  page.evaluate(() => {
    const s = game.skiff;
    return { up: s.pos.y + 128, hull: s.hull, full: s.st.hull, heat: game.lavaHeat, waver: game.grade.uniforms.uHeat.value.x, toll: game.lavaToll, glow: s.scald, state: game.state };
  });
/** Puts the ship still at a height over a spot. Every run starts over the lava river, so by default that is where it is. */
const hang = (page, up, at = null) =>
  page.evaluate(
    ([up, at]) => {
      const s = game.skiff;
      if (at) ((s.pos.x = at[0]), (s.pos.z = at[1]));
      s.pos.y = (at ? game.world.floor(at[0], at[1]) : -128) + up;
      s.vel.set(0, 0, 0);
      s.climb = s.lift = 0;
    },
    [up, at],
  );

export default async ({ browser, url }) => {
  /* ---------- keys ---------- */
  {
    const { page, context, errors } = await openGame(browser, url);
    await fresh(page, 'dragonfly');
    const start = await read(page);
    check(start.up > WARN && !start.heat && start.hull === start.full, `a run starts ${start.up.toFixed(0)} m over the lava, clear of its heat`);

    await hang(page, WARN + 3);
    await run(page, 120);
    let r = await read(page);
    check(!r.heat && r.waver < 0.01 && r.hull === r.full, `${WARN + 3} m up: no heat, nothing lost`);

    await hang(page, 8);
    await run(page, 150);
    r = await read(page);
    check(r.heat > 0.2 && r.heat < 1 && r.waver > 0.1 && r.hull === r.full, `8 m up: the heat shows (${r.heat.toFixed(2)}) and the air wavers, but nothing burns`);
    await shot(page, 'lava-1-warning');

    // down with the height key until it burns, then hands off
    await page.keyboard.down('KeyQ');
    let frames = 0;
    for (; frames < 120 && (await read(page)).hull === r.full; frames += 2) await run(page, 2);
    await page.keyboard.up('KeyQ');
    r = await read(page);
    check(r.hull === r.full - HURT && r.up < BURN + 0.6, `flown down, it burns at ${r.up.toFixed(1)} m and takes ${r.full - r.hull} hull`);
    check((await page.evaluate(() => document.getElementById('toast').textContent)).includes('lava'), 'and says why');
    await shot(page, 'lava-2-burn');
    await run(page, 8);
    await shot(page, 'lava-3-alight');
    await run(page, 80);
    r = await read(page);
    check(r.up > BURN && r.hull === r.full - HURT, `the burn throws it back up to ${r.up.toFixed(1)} m, so one touch is one burn`);
    await run(page, 200);
    r = await read(page);
    check(r.hull === r.full - HURT && r.glow < 0.05, 'and left alone up there it burns no more and the hull cools');

    // held down, it keeps burning until the hull is gone
    await page.keyboard.down('KeyQ');
    await run(page, 132);
    r = await read(page);
    check(r.full - r.hull >= HURT * 4 && r.full - r.hull <= HURT * 6, `held down for two seconds more it burns again and again (${r.full - r.hull} hull gone)`);
    await run(page, 900);
    await page.keyboard.up('KeyQ');
    r = await read(page);
    const say = await page.evaluate(() => document.getElementById('sSay').textContent);
    check(r.state === 'SUMMARY' && say.includes('lava'), `staying down loses the ship, and the end screen blames the lava: "${say.slice(0, 40)}…"`);

    // rock beside the river is not lava
    await fresh(page, 'dragonfly');
    const rock = await page.evaluate(() => {
      const s = game.skiff;
      for (let d = 4; d < 200; d += 2)
        for (const a of [0, 1.57, 3.14, 4.71]) {
          const x = s.pos.x + Math.cos(a) * d,
            z = s.pos.z + Math.sin(a) * d,
            f = game.world.floor(x, z);
          if (f > -127 && f < -120 && game.world.ground(x, z, f + 3) === f) return [x, z];
        }
    });
    await hang(page, 2.3, rock);
    await page.keyboard.down('KeyQ');
    await run(page, 150);
    await page.keyboard.up('KeyQ');
    r = await read(page);
    check(!r.heat && r.hull === r.full, 'pressed down onto the rock beside the lava: no heat, nothing lost');

    // the speed rings over the rivers must stay flyable all the way to their lower edge
    const rings = await page.evaluate(() => game.world.rings.filter(q => game.world.floor(q.x, q.z) < -127.7).map(q => q.y - q.R + 128));
    check(rings.length > 0 && Math.min(...rings) > BURN + 1.5, `${rings.length} speed rings hang over lava, their lowest edge ${Math.min(...rings).toFixed(1)} m up, clear of the burn`);

    // every ship burns alike
    for (const [ship, name] of Object.entries(SHIPS)) {
      await fresh(page, ship);
      await hang(page, 4);
      await run(page, 4);
      r = await read(page);
      check(r.hull === r.full - HURT, `the ${name} burns`);
    }
    // a Space move keeps the lava off, like everything else
    await fresh(page, 'interceptor');
    await hang(page, 4);
    await page.evaluate(() => game.skiff.trick(1, game.inp));
    await run(page, 3);
    r = await read(page);
    check(r.hull === r.full, "the Arrow's roll carries it through unburned");
    check(!errors.length, 'keys: no errors ' + errors.join(' | '));
    await context.close();
  }

  /* ---------- thumbs ---------- */
  for (const [w, h, name] of [
    [852, 393, 'sideways'],
    [393, 852, 'upright'],
  ]) {
    const { page, context, errors } = await openGame(browser, url, { w, h, phone: true, scale: 2 }),
      touch = await fingers(page);
    await page.tap('#ships [data-k="vanguard"]');
    await page.tap('#launch');
    await run(page, 40);
    const box = await page.evaluate(() => {
      const r = document.getElementById('stickZone').getBoundingClientRect();
      return [r.x + r.width / 2, r.y + r.height / 2];
    });
    // look down and push the left stick forward: the only way down a phone has
    await page.evaluate(() => game.rig.gaze(0, -0.9));
    await touch('touchStart', [[1, ...box]]);
    await touch('touchMove', [[1, box[0], box[1] - 29]]);
    await touch('touchMove', [[1, box[0], box[1] - 58]]);
    let r = await read(page),
      frames = 0;
    for (; frames < 240 && r.hull === r.full; frames += 2) (await run(page, 2), (r = await read(page)));
    check(r.hull === r.full - HURT, `phone ${name}: looking down and pushing the stick forward into the lava burns the hull (${(frames / 60).toFixed(1)} s after pushing)`);
    await shot(page, `lava-phone-${name}-1-burn`);
    await touch('touchEnd', []);
    await run(page, 10);
    await shot(page, `lava-phone-${name}-2-alight`);
    await run(page, 110);
    r = await read(page);
    check(r.up > BURN && r.hull === r.full - HURT, `phone ${name}: thumb off, it is thrown clear to ${r.up.toFixed(1)} m and burns no more`);
    const over = await page.evaluate(() => {
      const t = document.getElementById('toast').getBoundingClientRect();
      return t.left >= 0 && t.right <= innerWidth && t.top >= 0 && t.bottom <= innerHeight;
    });
    check(over, `phone ${name}: the warning fits on the screen`);
    check(!errors.length, `phone ${name}: no errors ${errors.join(' | ')}`);
    await context.close();
  }
};
