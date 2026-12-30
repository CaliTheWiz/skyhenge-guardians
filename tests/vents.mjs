/* The volcano: its door plugged and its crater quiet until the Sky Dragon goes free, then blown open, and a way up through the
   clouds for anyone who flies in, with keys and with thumbs, upright and sideways, let go of or held. The pictures
   (shots/volcano-*.png) show the plugged door, the moment it goes, the crater going after it, and the ride: look at them, at phone size.
   And the five vents round it, which are plugged and go with it, and lift a ship to the clouds. At home all of it is still open:
   you can dive down through the crater to the lava, and come back up. */
import { check, fingers, openGame, shot } from './lib.mjs';

const CLOUDS = -32;

/** Moves the game on with the enemies kept asleep and the hull kept full, so only the volcano is at work. */
const run = (page, frames, draw = true) =>
  page.evaluate(([n, draw]) => {
    for (let i = 0; i < n; i++) {
      game.elapsed = Math.min(game.elapsed, 2);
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
/** Puts the ship `out` metres from the middle of a vent and `up` over its mouth, still, and looking at it. */
const hang = (page, i, out, up, turn = 0) =>
  page.evaluate(
    ([i, out, up, turn]) => {
      const s = game.skiff,
        v = game.world.chimneys.list[i];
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
        v = w.chimneys.list[i];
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
const vents = page => page.evaluate(() => game.world.chimneys.list.map(v => ({ x: v.x, z: v.z, r: v.r, blow: v.blow, air: game.world.draftAt(v.x, v.y + 12, v.z), wind: game.world.draftAt(v.x, 40, v.z) })));
/** Puts the ship in front of the door, `out` metres off and `side` to one side, still, and looking at it. */
const face = (page, out, side = 0) =>
  page.evaluate(
    ([out, side]) => {
      const s = game.skiff,
        { x, y, z, way } = game.world.airways.door,
        turn = Math.atan2(way.x, way.z);
      s.pos.set(x + way.x * out + way.z * side, y, z + way.z * out - way.x * side);
      s.vel.set(0, 0, 0);
      s.gust.set(0, 0, 0); // still: what is left of the vent's wind would carry it backward, and the Shadow turns that into a wide sweep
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

/** Flies into every vent and lets go. */
const lifts = async (page, how, go, home = false) => {
  await begin(page, 'islands');
  if (home) await page.evaluate(() => (game.progress.beat('skyhenge'), game.goHome()));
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
      inside = false,
      s = before;
    for (; f < 420; f += 4) {
      await run(page, 4, false);
      s = await ship(page);
      if (!inside && Math.hypot(s.x - list[i].x, s.z - list[i].z) < list[i].r * 0.55) {
        inside = true;
        await drop();
      }
      if (s.y > CLOUDS) break;
    }
    if (!inside) await drop();
    if (s.y > CLOUDS) took.push(f / 60);
    if (s.hull < before.hull) lost.push(i);
  }
  check(took.length === list.length, `${how}: flying into a vent and letting go reaches the clouds from ${took.length} of ${list.length}, in ${Math.min(...took).toFixed(1)} to ${Math.max(...took).toFixed(1)} s from 44 m away`);
  check(!lost.length, `${how}: and costs no hull`);
};
/** At home: into the crater nose down, out at the door by the lava, a rest there, and back in at the door and up. */
const dives = async (page, how, go, crafts) => {
  const down = [],
    up = [];
  let hurt = 0;
  await page.evaluate(() => (game.progress.beat('skyhenge'), (game.progress.won = { ...game.progress.won, found: [] }), game.goHome()));
  await page.waitForTimeout(30);
  for (const c of crafts) {
    await page.evaluate(c => {
      if (game.state === 'PAUSED') game.resume();
      game.goHome();
      game.pick(c, true);
      const s = game.skiff;
      s.pos.set(9, 24, 6); // not over the middle of it
      s.vel.set(0, 0, 0);
      game.rig.yaw = game.inp.yaw = s.yaw = 0;
      game.rig.pitch = game.inp.pitch = -1.3;
      game.rig.snap = true;
    }, c);
    await run(page, 2, false);
    const before = await ship(page);
    let drop = await go(),
      f = 0,
      s = before;
    for (; f < 900; f += 6) {
      await run(page, 6, false);
      s = await ship(page);
      if (s.y < -60 && s.deep > 14) break;
    }
    await drop();
    down.push(s.y < -60 && s.deep > 14 ? f / 60 : Infinity);
    await run(page, 60, false);
    await face(page, 46);
    await run(page, 2, false);
    drop = await go();
    let inside = false;
    for (f = 0; f < 720; f += 6) {
      await run(page, 6, false);
      s = await ship(page);
      if (!inside && s.deep < -6) {
        inside = true;
        await drop();
      }
      if (s.y > 6) break;
    }
    if (!inside) await drop();
    up.push(s.y > 6 ? f / 60 : Infinity);
    hurt += before.hull - s.hull;
  }
  const say = l => `${Math.min(...l).toFixed(1)} to ${Math.max(...l).toFixed(1)} s`;
  check(down.every(t => t < 12), `${how}: at home a dive into the crater comes out by the lava, in ${say(down)}`);
  check(up.every(t => t < 12), `${how}: and the vent carries every ship back up, in ${say(up)}`);
  check(hurt <= 0, `${how}: and costs no hull`);
  check(await page.evaluate(() => game.progress.won.found.includes('crater')), `${how}: and the dive goes on the world's page`);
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
    let round = await vents(page);
    check(round.length === 5 && round.every(q => !q.blow && !q.air && !q.wind), 'and so do the five vents round it');

    await run(page, 200); // past the line that opens a run
    await face(page, 40);
    await page.evaluate(() => (game.elapsed = 30));
    await page.evaluate(() => (game.tick(1 / 60), game.draw()));
    const say = await page.evaluate(() => document.getElementById('toast').textContent);
    check(!/volcano|vent/i.test(say), `coming close to it brings up no message: "${say}"`);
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

    // the hanging rocks are cleared away at home, and nothing unseen is left there to fly into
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
    check(!rocks.home[0] && rocks.run[0] > 100 && rocks.home[1] < rocks.run[1] && String(rocks.back) === String(rocks.run), `home has none of the ${rocks.run[0]} hanging rocks, and a run has them all again`);

    // the Dragon, set free
    await begin(page, 'keeper');
    await run(page, 500);
    v = await volcano(page);
    check(!v.door && !v.mouth && (await vents(page)).every(q => !q.blow), 'it stays plugged while the Dragon fights, and so do the vents');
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
      // the way it goes: through the door and out of the crater, with none of it in the rock
      const way = (window.way = { fast: 0, near: 99, inside: 0, out: false }),
        V = game.skiff.pos.constructor,
        v = new V(),
        rock = game.world.peak,
        tick = game.tick.bind(game);
      let n = 0;
      game.tick = dt => {
        tick(dt);
        const b = k.body,
          { x, y, z } = k.pos,
          r = k.rush;
        if (!k.away || k.mode !== 'exit' || y > 20) return;
        if (y < 2 && rock.has(x, y, z) && rock.gap(x, y, z) > 0 && Math.hypot(x, z + 17) < 100) {
          way.inside += dt;
          way.fast = Math.max(way.fast, k.speed);
        }
        if (y > 0 && Math.hypot(x, z + 17) < 12) way.out = true;
        const s = k.course.s;
        if (s < r.door - 40 || n++ % 4) return;
        b.bones.forEach(q => q.updateMatrixWorld(true));
        b.group.traverse(m => {
          if (!m.isSkinnedMesh) return;
          m.skeleton.update();
          for (let i = n % 29; i < m.geometry.attributes.position.count; i += 29) {
            m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld);
            if (v.y < 2 && rock.has(v.x, v.y, v.z)) way.near = Math.min(way.near, rock.gap(v.x, v.y, v.z));
          }
        });
      };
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
    const way = await page.evaluate(() => way);
    check(way.out && way.inside > 1 && way.fast > 90, `it goes in at the door and out of the crater, ${way.inside.toFixed(1)} s inside at up to ${way.fast.toFixed(0)} m/s`);
    check(way.near > 0.5, `with its wings and legs clear of the rock all the way, by ${way.near.toFixed(1)} m`);
    const sky = await page.evaluate(() => ({ stage: game.stage, open: game.world.open, say: document.getElementById('toast').textContent, goal: document.getElementById('goal').textContent }));
    check(sky.stage === 'islands' && !/volcano|vent/i.test(sky.say) && /^Islands and sky/.test(sky.goal), `the second half begins, and only the goal says where to go: "${sky.goal}"`);
    await run(page, 210);
    await shot(page, 'volcano-4-open');
    v = await volcano(page);
    check(v.air > 0.9 && v.pull > 30, 'the vent runs from the door to the sky');
    round = await vents(page);
    check(round.every(q => q.blow === 1 && q.air > 0.9 && q.wind > 0.9), 'and air rises over the other five, under the clouds and above them');
    await hang(page, 1, 60, 14, await wayIn(page, 1, 60, 14));
    await run(page, 40);
    await shot(page, 'volcano-7-vent-open');
    await begin(page, null);
    await run(page, 10);
    v = await volcano(page);
    check(!v.door && !v.mouth && !v.air && (await vents(page)).every(q => !q.blow && !q.air), 'a new run finds them all plugged again');
    await run(page, 200);
    await hang(page, 1, 30, 12, await wayIn(page, 1, 30, 12));
    await page.evaluate(() => (game.elapsed = 30));
    await page.evaluate(() => (game.tick(1 / 60), game.draw()));
    const stop = await page.evaluate(() => document.getElementById('toast').textContent);
    check(!/volcano|vent/i.test(stop), `coming close to a vent brings up no message: "${stop}"`);
    await run(page, 40);
    await shot(page, 'volcano-8-vent-plugged');
    await hang(page, 1, 0, 9);
    await run(page, 200);
    s = await ship(page);
    const lid = await page.evaluate(() => game.world.chimneys.list[1].y);
    check(s.y > lid + 2 && s.y < lid + 14, `a ship over a plug stays there, ${(s.y - lid).toFixed(1)} m over the mouth`);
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
    const W = async () => {
      await page.keyboard.down('KeyW');
      return () => page.keyboard.up('KeyW');
    };
    await lifts(page, 'keys', W);
    await lifts(page, 'keys, at home', W, true);
    await dives(page, 'keys, every ship', W, ['interceptor', 'vanguard', 'phantom', 'orrery', 'dragonfly', 'needle', 'shard']);
    // nose level, on the key that goes down
    await dives(
      page,
      'keys, held down',
      async () => {
        const low = await page.evaluate(() => game.skiff.pos.y < -60);
        await page.keyboard.down(low ? 'KeyW' : 'KeyQ');
        return () => page.keyboard.up(low ? 'KeyW' : 'KeyQ');
      },
      ['interceptor', 'phantom'],
    );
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
    const go = async () => {
      await touch('touchStart', [[1, x, y]]);
      await touch('touchMove', [[1, x, y - 70]]);
      return () => touch('touchEnd', []);
    };
    await rides(page, `thumbs, ${name}`, go, ['interceptor', 'vanguard']);
    await lifts(page, `thumbs, ${name}`, go);
    await dives(page, `thumbs, ${name}`, go, ['interceptor', 'vanguard', 'phantom']);
    await shot(page, `volcano-9-home-${name}`);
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
