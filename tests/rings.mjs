/* The two ways of speed rings round the volcano, the climb to the highest island and the lap round the mountain's foot: every ring faces along
   the way through it, the next one can be seen from the last, nothing stands in between, and every ship gets through all of them on boost,
   either way, before and after the volcano's door is open.
   With keys, and with real thumbs' controls. The pictures (shots/rings-*.png) are what you see coming out of a ring: look at them. */
import { check, openGame, shot } from './lib.mjs';

const SHIPS = { interceptor: 'Arrow', vanguard: 'Hammer', phantom: 'Shadow', orrery: 'Halo', dragonfly: 'Spark', needle: 'Needle', shard: 'Shard' },
  LAPS = [
    { name: 'the climb', from: 0, n: 13, loop: false },
    { name: "round the volcano's foot", from: 13, n: 8, loop: true },
  ],
  ROOM = 7, // metres of clear air on every side, on the straight line from ring to ring and on the rounder one a ship flies
  APART = 60, // metres between any two rings, whichever way they belong to, or they look like a heap and you can't tell which is next
  STEEP = 16; // degrees up or down from one ring to the next, at the most

const begin = async (page, ship, at = null) => {
  await page.evaluate(([ship, at]) => {
    game.toTitle();
    game.pick(ship, true);
    game.checkpoint = at ? { ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at } : null;
    game.start(!!at);
  }, [ship, at]);
  await page.waitForTimeout(30);
  await page.evaluate(() => game.state === 'PAUSED' && game.resume());
};
/** Flies one lap the way a person does: forward and boost held, looking at the next ring, turning no faster than a thumb can. */
const lap = (page, which, way, thumbs) =>
  page.evaluate(
    ([{ from, n }, way, thumbs]) => {
      const g = game,
        s = g.skiff,
        part = g.world.rings.slice(from, from + n),
        list = way > 0 ? part : [...part].reverse(),
        [p, q] = list,
        u = [p.nx, p.nz].map(v => v * Math.sign(p.nx * (q.x - p.x) + p.nz * (q.z - p.z))),
        wrap = v => Math.atan2(Math.sin(v), Math.cos(v)),
        clamp = (v, m) => Math.max(-m, Math.min(m, v)),
        dt = 1 / 60;
      s.pos.set(p.x - u[0] * 40, p.y, p.z - u[1] * 40); // a run-up along the way through the first
      s.vel.set(0, 0, 0);
      s.climb = s.lift = 0;
      s.boost = s.st.cell;
      g.rig.yaw = g.inp.yaw = s.yaw = Math.atan2(-u[0], -u[1]);
      g.rig.pitch = g.inp.pitch = 0;
      g.rig.snap = true;
      let i = 0,
        t = 0,
        hurt = 0,
        path = 0,
        miss = 0;
      const lost = [];
      for (const q of g.world.rings) q.cool = q.side = 0;
      for (; i < list.length && t < 70; t += dt) {
        g.elapsed = Math.min(g.elapsed, 2);
        g.time = Math.max(g.time, 60);
        const q = list[i],
          dx = q.x - s.pos.x,
          dy = q.y - s.pos.y,
          dz = q.z - s.pos.z,
          ey = wrap(Math.atan2(-dx, -dz) - g.rig.yaw),
          ep = Math.atan2(dy, Math.hypot(dx, dz)) - g.rig.pitch;
        if (thumbs) {
          // the left thumb pushes toward the ring, and the right one turns the view after it
          const pull = v => Math.sign(v) * Math.abs(clamp(v, 1)) ** 0.55;
          g.touch.fly.tilt.set(s.st.trait === 'stoop' ? 0 : -Math.sin(ey), -Math.cos(ey));
          g.touch.aim.tilt.set(pull(-ey * 2.6), pull(-ep * 3.4));
          g.touch.state.boost = true;
        } else {
          g.keys.add('KeyW');
          g.keys.add('ShiftLeft');
          g.rig.gaze(clamp(-ey * 9 * dt, 5 * dt), clamp(ep * 9 * dt, 5 * dt));
        }
        const hull = s.hull,
          x = s.pos.x,
          z = s.pos.z;
        g.tick(dt);
        path += Math.hypot(s.pos.x - x, s.pos.z - z);
        hurt += Math.max(0, hull - s.hull);
        if (q.cool > 0) i++;
        else if (s.speed > 5 && -(dx * q.nx + dz * q.nz) * Math.sign(s.vel.x * q.nx + s.vel.z * q.nz) > 12) (i++, miss++, lost.push([i - 1, dx, dy, dz].map(Math.round))); // gone by outside it, once it is under way: the Halo rocks back a little before it sets off
      }
      if (thumbs) {
        g.touch.fly.tilt.set(0, 0);
        g.touch.aim.tilt.set(0, 0);
        g.touch.state.boost = false;
      } else g.keys.clear();
      return { rings: list.length, hit: i - miss, t, hurt, pace: path / t, lost };
    },
    [LAPS[which], way, thumbs],
  );

const measure = page =>
  page.evaluate(laps => {
    const w = game.world,
      D = 180 / Math.PI,
      fold = a => ((a = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)))), Math.min(a, Math.PI - a) * D);
    /** How far a point is from the nearest thing a ship can hit. */
    const room = (x, y, z) => {
      let d = w.peak.has(x, y, z) ? w.peak.gap(x, y, z) : 99;
      const solid = (c, r) => {
        const out = Math.hypot(c.x - x, c.z - z) - r,
          over = Math.max(c.low - y, y - c.top);
        d = Math.min(d, out > 0 && over > 0 ? Math.hypot(out, over) : Math.max(out, over));
      };
      for (const c of w.colliders) solid(c, c.r);
      for (const c of w.trees) solid(c, c.r);
      for (const g of w.gates) d = Math.min(d, Math.max(0, Math.hypot(g.x - x, g.y - y, g.z - z) - 8));
      for (const [vx, vz, vr] of w.chimneys.list.map(v => [v.x, v.z, v.r])) d = Math.min(d, Math.hypot(vx - x, vz - z) - vr);
      for (const [u, v] of [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4]]) d = Math.min(d, y - w.ground(x + u, z + v, y), w.roof(x + u, z + v, y) - y);
      return d;
    };
    return laps.map(({ from, n, loop }) => {
      const l = w.rings.slice(from, from + n),
        along = (p, q) => Math.atan2(q.x - p.x, q.z - p.z),
        legs = l.slice(loop ? 0 : 1).map((q, k) => (loop ? [q, l[(k + 1) % n]] : [l[k], q])),
        out = r => Math.hypot(r.x, r.z + 17);
      let least = 99;
      const tight = [];
      for (const [p, q] of legs)
        for (let t = 0; t <= 1; t += 0.02) {
          const x = p.x + (q.x - p.x) * t,
            y = p.y + (q.y - p.y) * t,
            z = p.z + (q.z - p.z) * t,
            k = (out(p) + (out(q) - out(p)) * t) / Math.hypot(x, z + 17);
          const free = Math.min(room(x, y, z), room(x * k, y, (z + 17) * k - 17));
          least = Math.min(least, free);
          if (free < 7) tight.push([x, y, z, free].map(Math.round).join('/'));
        }
      return {
        least,
        tight,
        low: Math.min(...l.map(r => r.y)),
        high: Math.max(...l.map(r => r.y)),
        end: l[n - 1].y,
        top: Math.max(...w.islands.map(i => i.base + i.rise)),
        flat: l.filter(r => r.R !== 7.4 || r.gate).length,
        apart: Math.max(...legs.map(([p, q]) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z))),
        steep: Math.max(...legs.map(([p, q]) => (Math.atan2(Math.abs(p.y - q.y), Math.hypot(p.x - q.x, p.z - q.z)) * 180) / Math.PI)),
        turned: Math.max(...legs.map(([p, q]) => Math.max(fold(p.yaw - along(p, q)), fold(q.yaw - along(p, q))))),
        dips: legs.filter(([p, q]) => q.y < p.y).length,
      };
    });
  }, LAPS);

export default async ({ browser, url }) => {
  for (const phone of [false, true]) {
    const { page, context, errors } = await openGame(browser, url, phone ? { w: 852, h: 393, phone } : {});
    if (!phone) {
      await begin(page, 'interceptor');
      (await measure(page)).forEach((l, k) => {
        const { name, n, loop } = LAPS[k];
        check(!l.flat && l.turned < 28, `${name}: ${n} rings from ${l.low} to ${l.high} m, none turned more than ${l.turned.toFixed(0)} degrees from the way to its neighbours`);
        check(l.least > ROOM && l.apart < 125 && l.steep < STEEP, `${name}: each is in sight of the last, at most ${l.apart.toFixed(0)} m on and ${l.steep.toFixed(0)} degrees up or down, with ${l.least.toFixed(0)} m or more of clear air all the way ${l.tight.join(' ')}`);
        check(loop ? l.dips > 1 && l.dips < n - 1 : l.end === l.high && l.end > l.top, loop ? `${name}: it rises and dips` : `${name}: it ends at the top, ${(l.end - l.top).toFixed(0)} m over the highest island`);
      });
      const [near, p, q] = await page.evaluate(() => {
        const w = game.world,
          l = w.rings.slice(0, w.rings.indexOf(w.gateRing)); // after it come the lava tunnel's, which are one straight way
        return l.flatMap((p, i) => l.slice(0, i).map((q, k) => [Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z), k, i])).sort((a, b) => a[0] - b[0])[0];
      });
      check(near > APART, `no two speed rings anywhere stand closer than ${near.toFixed(0)} m (${p} and ${q})`);
    }
    for (const [ship, name] of Object.entries(SHIPS)) {
      const seen = [];
      for (const at of [null, 'islands']) {
        await begin(page, ship, at);
        for (const which of [1, 0]) {
          if (!at && !which) continue; // the clouds are still shut
          for (const way of [1, -1]) seen.push({ at, which, way, ...(await lap(page, which, way, phone)) });
        }
      }
      const bad = seen.filter(q => q.hit < q.rings || q.hurt > 0);
      check(!bad.length, `${name}, ${phone ? 'thumbs' : 'keys'}: ${seen.map(q => `${q.hit}/${q.rings} in ${q.t.toFixed(0)} s`).join(', ')}${bad.length ? ' ' + JSON.stringify(bad) : ''}`);
    }
    if (phone) {
      for (const [i, name] of [[13, 'low'], [1, 'climb'], [10, 'high']]) {
        await begin(page, 'interceptor', i === 13 ? null : 'islands');
        await page.evaluate(i => {
          const r = game.world.rings[i],
            s = game.skiff,
            k = i === 13 ? 1 : Math.sign(r.nx * (game.world.rings[i + 1].x - r.x) + r.nz * (game.world.rings[i + 1].z - r.z));
          s.pos.set(r.x - r.nx * k * 34, r.y, r.z - r.nz * k * 34);
          s.vel.set(0, 0, 0);
          game.rig.yaw = game.inp.yaw = s.yaw = Math.atan2(-(r.x - s.pos.x), -(r.z - s.pos.z));
          game.rig.pitch = game.inp.pitch = 0;
          game.rig.snap = true;
          for (let n = 0; n < 30; n++) game.tick(1 / 60);
          game.draw();
        }, i);
        await shot(page, `rings-${name}`);
      }
    }
    check(!errors.length, `${phone ? 'thumbs' : 'keys'}: no errors ${errors.join(' | ')}`);
    await context.close();
  }
};
