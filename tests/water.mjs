/* The waterfalls and the plumes. Every fall must reach the clouds, a ship must be able to fly through one at any height and
   come out wet but on its way, and one that hovers in the water must not be carried off. Steam and smoke must keep out of
   the ring lanes and never touch the ship. The pictures (shots/water-*.png) show a phone's view of both. */
import { check, openGame, shot } from './lib.mjs';

const SEA = -32;

export default async ({ browser, url }) => {
  const { page, context, errors } = await openGame(browser, url, { w: 844, h: 390, phone: true, seed: 3 });
  await page.evaluate(() => {
    game.toTitle();
    game.pick('dragonfly');
    game.checkpoint = { ship: game.ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'islands' };
    game.start(true);
    /** Moves on with the enemies asleep, so that nothing but the water can touch the ship. */
    window.calm = n => {
      for (let i = 0; i < n; i++) {
        game.elapsed = Math.min(game.elapsed, 2);
        game.tick(1 / 60);
      }
    };
    /** Puts the ship `back` metres short of a point, facing it, at a speed. */
    window.aimAt = (x, y, z, yaw, back, speed) => {
      const s = game.skiff,
        S = Math.sin(yaw),
        C = Math.cos(yaw);
      s.reset(x + S * back, z + C * back, yaw, y + 5);
      s.pos.y = s.mark.y = y;
      game.rig.yaw = yaw;
      game.rig.pitch = 0;
      s.vel.set(-S * speed, 0, -C * speed);
    };
    calm(40);
  });

  const falls = await page.evaluate(() =>
    game.world.falls.map(f => ({
      foot: f.isl.base - f.drop,
      lands: game.world.peak.height(f.x, f.z) > f.isl.base - f.drop - 1, // on the side of the volcano
      windy: game.world.drafts.some(d => Math.hypot(d.x - f.x, d.z - f.z) < d.r + 5),
      blocked: (() => {
        for (let y = f.isl.base - 4; y > Math.max(-32, f.isl.base - f.drop + 3); y -= 2) if (game.world.ground(f.x, f.z, y + 1) > y - 1) return true;
        return false;
      })(),
    })),
  );
  check(falls.length > 10 && falls.every(f => f.foot < SEA || f.lands), `all ${falls.length} waterfalls reach the clouds or the volcano`);
  check(!falls.some(f => f.blocked || f.windy), 'none comes down through an island or inside a wind column');

  const pools = await page.evaluate(() =>
    game.world.falls.map(({ isl, pool: p }) => {
      const W = game.world,
        near = low => Math.abs(low - isl.base) < 14;
      return {
        r: p.r,
        sunk: W.islandHeight(isl, p.x, p.z) > p.y,
        tall: p.y - W.islandHeight(isl, p.x + Math.cos(p.a) * p.r, p.z + Math.sin(p.a) * p.r),
        crowded: W.colliders.some(q => near(q.low) && Math.hypot(q.x - p.x, q.z - p.z) < q.r + p.r) || W.trees.some(t => near(t.low) && Math.hypot(t.x - p.x, t.z - p.z) < p.r + 0.5),
      };
    }),
  );
  check(pools.every(p => p.r > 1.7 && p.r < 3.1 && !p.sunk && p.tall < 2 && !p.crowded), `each runs out of a pool of its own, clear of stones and trees (${Math.min(...pools.map(p => p.r)).toFixed(1)} to ${Math.max(...pools.map(p => p.r)).toFixed(1)} m across the half, up to ${Math.max(...pools.map(p => p.tall)).toFixed(1)} m high)`);

  const through = await page.evaluate(() => {
    const out = [];
    for (const f of game.world.falls)
      for (const k of [0.12, 0.5, 0.88]) {
        const y = f.isl.base - (f.isl.base + 32) * k;
        aimAt(f.x, y, f.z, Math.atan2(f.s, -f.c), 9, 44); // along the rim, where there is no rock behind it
        let wet = 0,
          after = 0;
        const v = game.skiff.vel.clone();
        for (let i = 0; i < 30; i++) {
          if (!wet) game.skiff.vel.copy(v); // held at speed until it meets the water
          calm(1);
          if (!wet && game.skiff.wet > 0.9) ((wet = i + 1), (after = Math.hypot(game.skiff.vel.x, game.skiff.vel.z)));
        }
        out.push({ wet, keep: after / 44, hull: game.skiff.hull === game.skiff.st.hull });
      }
    return out;
  });
  check(through.every(t => t.wet), `the water meets the ship at the top, middle and foot of every one (${through.filter(t => t.wet).length} of ${through.length})`);
  check(through.every(t => t.keep > 0.8), `it takes a little speed and no more (keeps ${Math.round(Math.min(...through.map(t => t.keep)) * 100)}% or better)`);
  check(through.every(t => t.hull), 'and never the hull');

  const hover = await page.evaluate(() => {
    const f = game.world.falls[3],
      y = f.isl.base - 24;
    aimAt(f.x, y, f.z, 0, 0, 0);
    game.skiff.pos.set(f.x, y, f.z);
    calm(300);
    const s = game.skiff;
    return { moved: Math.hypot(s.pos.x - f.x, s.pos.y - y, s.pos.z - f.z), wet: s.wet };
  });
  check(hover.moved < 6, `a ship left hovering in the water stays there (${hover.moved.toFixed(1)} m in 5 s)`);

  await page.evaluate(() => {
    const f = game.world.falls[9];
    aimAt(f.x, 0, f.z, Math.atan2(f.c, f.s), 16, 40);
    calm(26);
    game.draw();
  });
  await shot(page, 'water-1-through');

  const plumes = await page.evaluate(() => {
    game.checkpoint = null;
    game.start();
    calm(40);
    const w = game.world,
      list = w.plumes.list;
    return {
      steam: list.filter(p => !p.kind).length,
      smoke: list.filter(p => p.kind).length,
      rings: Math.min(...list.flatMap(p => w.rings.filter(r => r.y < -60).map(r => Math.hypot(r.x - p.x, r.z - p.z)))),
      top: Math.max(...list.filter(p => p.y < -40).map(p => p.y + p.tall)), // the volcano smokes above them too
      near: list.map((p, i) => [i, Math.hypot(p.x - game.skiff.pos.x, p.z - game.skiff.pos.z)]).sort((a, b) => a[1] - b[1])[0],
    };
  });
  check(plumes.steam > 15 && plumes.smoke > 5, `${plumes.steam} steam vents and ${plumes.smoke} smoke plumes in the canyon`);
  check(plumes.rings > 14, `none in the way of a ring (nearest ${plumes.rings.toFixed(0)} m)`);
  check(plumes.top < SEA, 'what rises from the lava stops under the clouds');

  const cut = await page.evaluate(() => {
    const p = game.world.plumes.list.find(q => !q.kind),
      s = game.skiff,
      fly = clear => {
        aimAt(p.x + 1, p.y + 10, p.z, 0, 4, 40);
        const at = game.world.plumes.at;
        if (clear) game.world.plumes.at = () => null;
        let inside = false;
        for (let i = 0; i < 40; i++) (calm(1), (inside ||= !!at.call(game.world.plumes, s.pos)));
        game.world.plumes.at = at;
        return { inside, v: s.vel.length(), hull: s.hull === s.st.hull };
      };
    const a = fly(true),
      b = fly(false);
    game.draw();
    return { ...b, same: Math.abs(a.v - b.v) < 0.5 };
  });
  check(cut.inside && cut.hull && cut.same, 'steam can be flown through and does nothing to the ship');
  await shot(page, 'water-2-steam');
  check(!errors.length, `no errors ${errors.join(' | ')}`);
  await context.close();
};
