/* The volcanic vents: plugged and still until the Sky Dragon goes free, then blown open, and a way up to the clouds for
   anyone who flies into one, with keys and with thumbs, upright and sideways. The pictures (shots/vents-*.png) show a plugged
   vent, the moment they go, and the ride: look at them, at phone size. */
import { check, fingers, openGame, shot } from './lib.mjs';

const CLOUDS = -32;

/** Moves the game on with the enemies kept asleep and the clock and hull kept full, so only the vents are at work. */
const run = (page, frames, draw = true) =>
  page.evaluate(([n, draw]) => {
    for (let i = 0; i < n; i++) {
      game.elapsed = Math.min(game.elapsed, 2);
      game.time = Math.max(game.time, 60);
      game.tick(1 / 60);
    }
    game.touch.sync();
    if (draw) game.draw();
  }, [frames, draw]);
const begin = async (page, at) => {
  await page.evaluate(at => {
    game.toTitle();
    game.checkpoint = at ? { ship: game.ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at } : null;
    game.start(!!at);
  }, at);
  await page.waitForTimeout(30);
  await page.evaluate(() => game.state === 'PAUSED' && game.resume());
};
const vents = page => page.evaluate(() => game.world.airways.list.map(v => ({ x: v.x, y: v.y, z: v.z, r: v.r, blow: v.blow, air: game.world.draftAt(v.x, v.y + 12, v.z) })));
/** Puts the ship `out` metres from the middle of a vent and `up` over its mouth, still, and looking at it. */
const hang = (page, i, out, up, turn = 0) =>
  page.evaluate(
    ([i, out, up, turn]) => {
      const s = game.skiff,
        v = game.world.airways.list[i];
      s.pos.set(v.x + Math.sin(turn) * out, v.y + up, v.z + Math.cos(turn) * out);
      s.vel.set(0, 0, 0);
      s.climb = s.lift = 0;
      game.rig.yaw = game.inp.yaw = s.yaw = turn;
      game.rig.pitch = game.inp.pitch = 0;
      game.rig.snap = true;
    },
    [i, out, up, turn],
  );
/** The side of a vent with the clearest run at it. */
const wayIn = (page, i, out, up) =>
  page.evaluate(
    ([i, out, up]) => {
      const w = game.world,
        v = w.airways.list[i];
      let best = 0,
        most = -1;
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2;
        let clear = 0;
        for (let d = v.r; d < out + 14; d += 2) {
          const x = v.x + Math.sin(a) * d,
            z = v.z + Math.cos(a) * d;
          if (w.solid(x, v.y + up - 3, z) || w.colliders.some(c => c.top > v.y && c.low < v.y + up && Math.hypot(c.x - x, c.z - z) < c.r + 5)) break;
          clear = d;
        }
        if (clear > most) ((most = clear), (best = a));
      }
      return best;
    },
    [i, out, up],
  );
const ship = page => page.evaluate(() => ({ x: game.skiff.pos.x, y: game.skiff.pos.y, z: game.skiff.pos.z, hull: game.skiff.hull, full: game.skiff.st.hull, state: game.state }));

/** Flies into every vent and lets go. `go` holds the controls forward and returns how to let go. */
const rides = async (page, how, go) => {
  await begin(page, 'islands');
  await run(page, 30);
  const list = await vents(page),
    took = [],
    lost = [];
  for (let i = 0; i < list.length; i++) {
    await hang(page, i, 44, 9, await wayIn(page, i, 44, 9));
    await run(page, 2);
    const before = await ship(page),
      drop = await go();
    let f = 0,
      inside = false;
    for (; f < 420; f += 4) {
      await run(page, 4, false);
      const s = await ship(page);
      if (!inside && Math.hypot(s.x - list[i].x, s.z - list[i].z) < list[i].r * 0.55) {
        inside = true;
        await drop();
      }
      if (s.y > CLOUDS) break;
    }
    if (!inside) await drop();
    const s = await ship(page);
    if (s.y > CLOUDS) took.push(f / 60);
    if (s.hull < before.hull) lost.push(i);
  }
  check(took.length === list.length, `${how}: flying into a vent and letting go reaches the clouds from ${took.length} of ${list.length}, in ${Math.min(...took).toFixed(1)} to ${Math.max(...took).toFixed(1)} s from 44 m away`);
  check(!lost.length, `${how}: and costs no hull`);
};

export default async ({ browser, url }) => {
  /* ---------- plugged, and freed ---------- */
  {
    const { page, context, errors } = await openGame(browser, url, { w: 844, h: 390, phone: true, seed: 5 });
    check((await vents(page)).every(v => v.blow === 1), 'behind the title the vents are open');
    await begin(page, null);
    await run(page, 60);
    const list = await vents(page);
    check(list.length === 6 && list.every(v => v.blow === 0 && v.air === 0), 'a run starts with all six plugged and no air rising');

    await run(page, 200); // past the line that opens a run
    await hang(page, 2, 30, 12, await wayIn(page, 2, 30, 12));
    await page.evaluate(() => (game.elapsed = 30));
    await page.evaluate(() => (game.tick(1 / 60), game.draw()));
    check((await page.evaluate(() => document.getElementById('toast').textContent)).includes('vent is blocked. Free the Sky Dragon'), 'coming close to one says it is blocked');
    await run(page, 40);
    await shot(page, 'vents-1-plugged');
    await hang(page, 2, 0, 9);
    await run(page, 200);
    let s = await ship(page);
    check(s.y > list[2].y + 2 && s.y < list[2].y + 14, `a ship over a plug stays there, ${(s.y - list[2].y).toFixed(1)} m over the mouth`);

    // the Dragon, set free
    await begin(page, 'keeper');
    await run(page, 500);
    check((await vents(page)).every(v => v.blow === 0), 'they stay plugged while the Dragon fights');
    // a part whose faces are wound the wrong way still looks right from afar: only the light on it says which way is out
    const inward = await page.evaluate(() => {
      const { position: p, normal: n } = game.keeper.body.meshes[0].geometry.attributes,
        ix = game.keeper.body.meshes[0].geometry.index.array,
        V = game.skiff.pos.constructor,
        [a, b, c, m] = [new V(), new V(), new V(), new V()];
      let bad = 0;
      for (let i = 0; i < ix.length; i += 3) {
        a.fromBufferAttribute(p, ix[i]);
        b.fromBufferAttribute(p, ix[i + 1]).sub(a);
        c.fromBufferAttribute(p, ix[i + 2]).sub(a);
        m.fromBufferAttribute(n, ix[i]);
        if (b.cross(c).dot(m) < 0) bad++;
      }
      return bad / (ix.length / 3);
    });
    check(inward < 0.01, `every part of the Dragon faces outward (${(inward * 100).toFixed(2)}% does not)`);
    await hang(page, 4, 70, 22, await wayIn(page, 4, 70, 22));
    const log = await page.evaluate(() => {
      const k = game.keeper,
        order = [],
        was = game.world.airways.onBlow;
      game.world.airways.onBlow = v => (order.push([game.world.airways.list.indexOf(v), k.t, game.world.open]), was(v));
      for (const p of k.plates) while (p.alive) game.keeperHit(p, 50);
      while (k.phase === 'fight') game.keeperHit(k.heart, 50);
      window.order = order;
      return k.phase;
    });
    check(log === 'leaving', 'the Dragon is set free');
    let shots = 0,
      f = 0;
    for (; f < 900; f += 3) {
      await run(page, 3, false);
      const n = await page.evaluate(() => order.length);
      if (n && !shots) {
        await run(page, 18);
        await shot(page, 'vents-2-first-blows');
        shots = 1;
      }
      if ((await vents(page)).every(v => v.blow === 1)) break;
    }
    const order = await page.evaluate(() => order);
    check(order.length === 6 && order[0][0] === 4, `the vent it leaves over goes first, ${order[0]?.[1].toFixed(1)} s after it is freed; all six are open after ${(f / 60).toFixed(1)} s`);
    const sky = await page.evaluate(() => ({ stage: game.stage, open: game.world.open, say: document.getElementById('toast').textContent }));
    check(sky.stage === 'islands' && sky.say.includes('vent'), `the second half begins and points the way: "${sky.say}"`);
    await run(page, 150);
    await shot(page, 'vents-3-open');
    check((await vents(page)).every(v => v.air > 0.9), 'air rises in all six');
    await begin(page, null);
    await run(page, 10);
    check((await vents(page)).every(v => v.blow === 0 && v.air === 0), 'a new run finds them plugged again');
    check(!errors.length, 'no errors ' + errors.join(' | '));
    await context.close();
  }

  /* ---------- keys ---------- */
  {
    const { page, context, errors } = await openGame(browser, url);
    await rides(page, 'keys', async () => {
      await page.keyboard.down('KeyW');
      return () => page.keyboard.up('KeyW');
    });
    check(!errors.length, 'no errors ' + errors.join(' | '));
    await context.close();
  }

  /* ---------- thumbs ---------- */
  for (const [name, w, h] of [
    ['sideways', 844, 390],
    ['upright', 390, 844],
  ]) {
    const { page, context, errors } = await openGame(browser, url, { w, h, phone: true });
    const touch = await fingers(page),
      x = w * 0.2,
      y = h * 0.72;
    await rides(page, `thumbs, ${name}`, async () => {
      await touch('touchStart', [[1, x, y]]);
      await touch('touchMove', [[1, x, y - 70]]);
      return () => touch('touchEnd', []);
    });
    await begin(page, 'islands');
    await hang(page, 1, 60, 14, await wayIn(page, 1, 60, 14));
    await run(page, 40);
    await shot(page, `vents-4-${name}`);
    await hang(page, 1, 3, 12);
    await run(page, 45);
    await shot(page, `vents-5-riding-${name}`);
    check(!errors.length, 'no errors ' + errors.join(' | '));
    await context.close();
  }
};
