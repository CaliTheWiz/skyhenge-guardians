/* The two laps of speed rings round the volcano: every ring faces exactly along its circle, the next one can be seen from the last,
   nothing stands in the way, and every ship gets round both on boost, either way round, before and after the volcano's door is open.
   With keys, and with real thumbs' controls. The pictures (shots/rings-*.png) are what you see coming out of a ring: look at them. */
import { check, openGame, shot } from './lib.mjs';

const SHIPS = { interceptor: 'Arrow', vanguard: 'Hammer', phantom: 'Shadow', orrery: 'Halo', dragonfly: 'Spark', needle: 'Needle', shard: 'Shard' },
  LAPS = ['over the clouds', 'round the foot of the volcano'],
  ROOM = 7; // metres of clear air on every side, along the circle and on the straight line from ring to ring alike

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
    ([which, way, thumbs]) => {
      const g = game,
        s = g.skiff,
        all = g.world.rings.filter(r => !r.gate && Math.hypot(r.x, r.z + 17) < 155 && r.y < 60 && r.y < -32 === !!which),
        round = r => Math.atan2(r.z + 17, r.x) * way,
        list = all.sort((p, q) => round(p) - round(q)),
        a = Math.atan2(list[0].z + 17, list[0].x) - way * 0.3,
        r = Math.hypot(list[0].x, list[0].z + 17),
        wrap = v => Math.atan2(Math.sin(v), Math.cos(v)),
        clamp = (v, m) => Math.max(-m, Math.min(m, v)),
        dt = 1 / 60;
      s.pos.set(Math.cos(a) * r, list[0].y, -17 + Math.sin(a) * r);
      s.vel.set(0, 0, 0);
      s.climb = s.lift = 0;
      s.boost = s.st.cell;
      g.rig.yaw = g.inp.yaw = s.yaw = Math.atan2(Math.sin(a) * way, -Math.cos(a) * way);
      g.rig.pitch = g.inp.pitch = 0;
      g.rig.snap = true;
      let i = 0,
        t = 0,
        hurt = 0,
        path = 0,
        miss = 0;
      const lost = [];
      for (const q of g.world.rings) q.cool = q.side = 0;
      for (; i < list.length && t < 45; t += dt) {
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
        else if ((dx * q.nx + dz * q.nz) * way < -12) (i++, miss++, lost.push([i - 1, dx, dy, dz].map(Math.round))); // gone by outside it
      }
      if (thumbs) {
        g.touch.fly.tilt.set(0, 0);
        g.touch.aim.tilt.set(0, 0);
        g.touch.state.boost = false;
      } else g.keys.clear();
      return { rings: list.length, hit: i - miss, t, hurt, pace: path / t, lost };
    },
    [which, way, thumbs],
  );

const TANGENT = page =>
  page.evaluate(() => {
    const w = game.world,
      D = 180 / Math.PI,
      fold = a => ((a = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)))), Math.min(a, Math.PI - a) * D),
      all = w.rings.filter(r => !r.gate && Math.hypot(r.x, r.z + 17) < 155 && r.y < 60);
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
    return [r => r.y > -32, r => r.y < -32].map(of => {
      const l = all.filter(of).sort((p, q) => Math.atan2(p.z + 17, p.x) - Math.atan2(q.z + 17, q.x));
      let least = 99;
      l.forEach((p, k) => {
        const q = l[(k + 1) % l.length];
        for (let t = 0; t <= 1; t += 0.02) {
          const x = p.x + (q.x - p.x) * t,
            y = p.y + (q.y - p.y) * t,
            z = p.z + (q.z - p.z) * t,
            k = Math.hypot(p.x, p.z + 17) / Math.hypot(x, z + 17);
          least = Math.min(least, room(x, y, z), room(x * k, y, (z + 17) * k - 17));
        }
      });
      return {
        n: l.length,
        turned: Math.max(...l.map(r => fold(r.yaw - Math.atan2(-(r.z + 17), r.x)))),
        out: [Math.min, Math.max].map(f => f(...l.map(r => Math.hypot(r.x, r.z + 17)))),
        least,
        apart: Math.max(...l.map((p, k) => Math.hypot(p.x - l[(k + 1) % l.length].x, p.z - l[(k + 1) % l.length].z))),
      };
    });
  });

export default async ({ browser, url }) => {
  for (const phone of [false, true]) {
    const { page, context, errors } = await openGame(browser, url, phone ? { w: 852, h: 393, phone } : {});
    if (!phone) {
      await begin(page, 'interceptor');
      (await TANGENT(page)).forEach((l, k) => {
        check(l.n === 8 && l.turned < 0.5 && l.out[1] - l.out[0] < 0.5, `${LAPS[k]}: ${l.n} rings on one circle ${l.out[0].toFixed(0)} m out, none turned more than ${l.turned.toFixed(1)} degrees away from it`);
        check(l.least > ROOM && l.apart < 140, `the next is always in sight, at most ${l.apart.toFixed(0)} m on, with ${l.least.toFixed(0)} m or more of clear air all the way`);
      });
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
      for (const [i, name] of [[8, 'low'], [0, 'high']]) {
        await begin(page, 'interceptor', i ? null : 'islands');
        await page.evaluate(i => {
          const r = game.world.rings[i],
            s = game.skiff,
            a = Math.atan2(r.z + 17, r.x) - 0.24,
            R = Math.hypot(r.x, r.z + 17);
          s.pos.set(Math.cos(a) * R, r.y, -17 + Math.sin(a) * R);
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
