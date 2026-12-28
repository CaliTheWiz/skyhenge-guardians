/* The volcano: its door plugged and its crater quiet until the Sky Dragon goes free, then blown open, and a way up through the
   clouds for anyone who flies in, with keys and with thumbs, upright and sideways, let go of or held. The pictures
   (shots/volcano-*.png) show the plugged door, the moment it goes, the crater going after it, and the ride: look at them, at phone size. */
import { check, fingers, openGame, shot } from './lib.mjs';

/** Moves the game on with the enemies kept asleep and the clock and hull kept full, so only the volcano is at work. */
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
const begin = async (page, at, ship = 'interceptor') => {
  await page.evaluate(([at, ship]) => {
    game.toTitle();
    game.pick(ship, true);
    game.checkpoint = at ? { ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at } : null;
    game.start(!!at);
  }, [at, ship]);
  await page.waitForTimeout(30);
  await page.evaluate(() => game.state === 'PAUSED' && game.resume());
};
const volcano = page =>
  page.evaluate(() => {
    const w = game.world,
      { door, mouth } = w.airways,
      V = door.way.constructor;
    return { door: door.blow, mouth: mouth.blow, air: w.draftAt(mouth.x, 20, mouth.z), pull: w.airways.stream(w.peak.line[60], new V()).length() };
  });
/** Puts the ship in front of the door, `out` metres off and `side` to one side, still, and looking at it. */
const face = (page, out, side = 0) =>
  page.evaluate(
    ([out, side]) => {
      const s = game.skiff,
        { x, y, z, way } = game.world.airways.door,
        turn = Math.atan2(way.x, way.z);
      s.pos.set(x + way.x * out + way.z * side, y, z + way.z * out - way.x * side);
      s.vel.set(0, 0, 0);
      s.climb = s.lift = 0;
      game.rig.yaw = game.inp.yaw = s.yaw = turn + Math.atan2(side, Math.abs(out));
      game.rig.pitch = game.inp.pitch = 0;
      game.rig.snap = true;
    },
    [out, side],
  );
const ship = page =>
  page.evaluate(() => {
    const { pos: p, hull } = game.skiff,
      { door } = game.world.airways;
    return { x: p.x, y: p.y, z: p.z, hull, off: Math.hypot(p.x - door.x, p.y - door.y, p.z - door.z), deep: (p.x - door.x) * door.way.x + (p.z - door.z) * door.way.z, state: game.state, pitch: game.rig.pitch };
  });

/** Flies in at the door and lets go, or not. `go` holds the controls forward and returns how to let go. */
const ride = async (page, craft, go, hold, side) => {
  await begin(page, 'islands', craft);
  await run(page, 20, false);
  await face(page, 46, side);
  await run(page, 2, false);
  const before = await ship(page),
    drop = await go();
  let f = 0,
    s = before,
    inside = 0;
  for (; f < 720; f += 6) {
    await run(page, 6, false);
    s = await ship(page);
    if (!inside && s.deep < -6) {
      inside = f;
      if (!hold) await drop();
    }
    if (s.y > 12) break;
  }
  if (hold || !inside) await drop();
  return { took: s.y > 12 ? (f - inside) / 60 : Infinity, lost: before.hull - s.hull };
};
const rides = async (page, how, go, crafts) => {
  const took = [];
  let lost = 0;
  for (const c of crafts)
    for (const [hold, side] of [[false, 0], [true, 9], [true, -9]]) {
      const r = await ride(page, c, go, hold, side);
      took.push(r.took);
      lost += r.lost;
    }
  check(took.every(t => t < 8), `${how}: flying in at the door comes out of the crater ${took.filter(t => t < 8).length} times of ${took.length}, let go of or held, in ${Math.min(...took).toFixed(1)} to ${Math.max(...took).toFixed(1)} s`);
  check(lost <= 0, `${how}: and costs no hull`);
};

export default async ({ browser, url }) => {
  /* ---------- plugged, and freed ---------- */
  {
    const { page, context, errors } = await openGame(browser, url, { w: 844, h: 390, phone: true, seed: 5 });
    let v = await volcano(page);
    check(v.door === 1 && v.mouth === 1, 'behind the title the volcano is awake');
    await begin(page, null);
    await run(page, 60);
    v = await volcano(page);
    check(!v.door && !v.mouth && !v.air && !v.pull, 'a run starts with its door plugged and no air rising');

    await run(page, 200); // past the line that opens a run
    await face(page, 40);
    await page.evaluate(() => (game.elapsed = 30));
    await page.evaluate(() => (game.tick(1 / 60), game.draw()));
    const say = await page.evaluate(() => document.getElementById('toast').textContent);
    check(say.includes('volcano is blocked. Free the Sky Dragon'), `coming close to it says so: "${say}"`);
    await run(page, 40);
    await shot(page, 'volcano-1-plugged');
    await page.evaluate(() => {
      const { way } = game.world.airways.door;
      game.skiff.vel.set(-way.x * 60, 0, -way.z * 60);
    });
    await run(page, 120);
    let s = await ship(page);
    check(s.deep > 1 && s.state === 'PLAYING', `a ship flown at the plug stops in front of it, ${s.deep.toFixed(1)} m off`);
    const wall = await page.evaluate(() => {
      const p = game.world.peak;
      let bad = 0;
      for (const [i, row] of p.rows.entries()) if (i > 3 && i < 52) for (const [j, q] of row.entries()) if (j % 9 === 0 && Math.abs(p.gap(q.x, q.y, q.z)) > 3 && Math.hypot(q.x - game.world.airways.door.x, q.y - game.world.airways.door.y, q.z - game.world.airways.door.z) > 26) bad++;
      return bad;
    });
    check(!wall, `what stops a ship is where the rock is drawn (${wall} places are not)`);

    // most of the hanging rocks are cleared away at home, and nothing unseen is left there to fly into
    const rocks = await page.evaluate(() => {
      const count = () => {
        let seen = 0;
        game.world.scene.traverse(m => m.isInstancedMesh && m.material === rock && m.visible && (seen += m.count));
        return [seen, game.world.colliders.filter(c => c.top > c.low).length];
      };
      const rock = game.world.airways.loose.seen[0].material,
        run = count();
      game.progress.beat('skyhenge');
      game.goHome();
      const home = count();
      game.toTitle();
      game.start();
      return { run, home, back: count() };
    });
    check(rocks.home[0] < rocks.run[0] / 5 && rocks.home[1] < rocks.run[1] && String(rocks.back) === String(rocks.run), `home has ${rocks.home[0]} hanging rocks where a run has ${rocks.run[0]}, and a run has them all again`);

    // the Dragon, set free
    await begin(page, 'keeper');
    await run(page, 500);
    v = await volcano(page);
    check(!v.door && !v.mouth, 'it stays plugged while the Dragon fights');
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
    await page.evaluate(() => {
      const { x, z } = game.world.airways.door,
        s = game.skiff;
      s.pos.set(x + 46, -84, z + 88);
      s.vel.set(0, 0, 0);
      game.rig.yaw = game.inp.yaw = s.yaw = 0.42;
      game.rig.pitch = game.inp.pitch = 0;
      game.rig.snap = true;
    });
    const log = await page.evaluate(() => {
      const k = game.keeper,
        order = [],
        air = game.world.airways,
        was = air.onBlow;
      air.onBlow = v => (order.push([v === air.door ? 'door' : 'crater', k.t]), was(v));
      for (const p of k.plates) while (p.alive) game.keeperHit(p, 50);
      while (k.phase === 'fight') game.keeperHit(k.heart, 50);
      window.order = order;
      return k.phase;
    });
    check(log === 'leaving', 'the Dragon is set free');
    let shots = 0,
      f = 0;
    for (; f < 1100; f += 6) {
      await run(page, 6, false);
      const n = await page.evaluate(() => order.length);
      if (n > shots) {
        await run(page, 14);
        await shot(page, n === 1 ? 'volcano-2-door-blows' : 'volcano-3-crater-blows');
        shots = n;
      }
      if (n === 2 && (await page.evaluate(() => game.stage)) === 'islands') break;
    }
    const order = await page.evaluate(() => order);
    check(order.length === 2 && order[0][0] === 'door', `its door goes as the Dragon leaves, ${order[0]?.[1].toFixed(1)} s after it is freed, and then the crater`);
    const sky = await page.evaluate(() => ({ stage: game.stage, open: game.world.open, say: document.getElementById('toast').textContent }));
    check(sky.stage === 'islands' && sky.say.includes('volcano'), `the second half begins and points the way: "${sky.say}"`);
    await run(page, 150);
    await shot(page, 'volcano-4-open');
    v = await volcano(page);
    check(v.air > 0.9 && v.pull > 30, 'the vent runs from the door to the sky');
    await begin(page, null);
    await run(page, 10);
    v = await volcano(page);
    check(!v.door && !v.mouth && !v.air, 'a new run finds it plugged again');
    // the Titan sits over the crater, and nothing blows through it
    await page.evaluate(() => {
      game.checkpoint = { ship: game.ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'warden' };
      game.start(true);
    });
    await run(page, 260);
    const top = await page.evaluate(() => [game.stage, game.world.airways.top, game.world.draftAt(0, 60, -17)]);
    check(top[0] === 'warden' && top[1] < 60 && !top[2], `while the Titan is over it, the air stops ${top[1].toFixed(0)} m up`);
    check(!errors.length, 'no errors ' + errors.join(' | '));
    await context.close();
  }

  /* ---------- keys, every ship ---------- */
  {
    const { page, context, errors } = await openGame(browser, url);
    await rides(
      page,
      'keys, every ship',
      async () => {
        await page.keyboard.down('KeyW');
        return () => page.keyboard.up('KeyW');
      },
      ['interceptor', 'vanguard', 'phantom', 'orrery', 'dragonfly', 'needle'],
    );
    const { pitch } = await ship(page);
    check(pitch > 1, `the view looks up the vent (${pitch.toFixed(2)})`);
    await run(page, 150, false);
    check(Math.abs((await ship(page)).pitch) < 0.35, 'and comes level again over the crater');
    // whoever turns the view keeps it
    await begin(page, 'islands');
    await face(page, 20);
    const kept = await page.evaluate(() => {
      const s = game.skiff;
      let most = 0;
      for (let i = 0; i < 150; i++) {
        game.rig.gaze(0, 0.0002);
        game.tick(1 / 60);
        most = Math.max(most, Math.abs(game.rig.pitch));
      }
      return [most, s.pos.y];
    });
    check(kept[0] < 0.1, `while the player turns the view, nothing else does (${kept[0].toFixed(2)})`);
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
    await rides(
      page,
      `thumbs, ${name}`,
      async () => {
        await touch('touchStart', [[1, x, y]]);
        await touch('touchMove', [[1, x, y - 70]]);
        return () => touch('touchEnd', []);
      },
      ['interceptor', 'vanguard'],
    );
    await begin(page, 'islands');
    await face(page, 60);
    await run(page, 40);
    await shot(page, `volcano-5-${name}`);
    await face(page, -20);
    await run(page, 45);
    await shot(page, `volcano-6-riding-${name}`);
    check(!errors.length, 'no errors ' + errors.join(' | '));
    await context.close();
  }
};
