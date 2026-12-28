/* Flying through the clouds, both ways. They must tear open round the ship, so that it is never lost from sight, and close again;
   the mist must clear by itself; and none of it may touch how the ship flies. The pictures (shots/clouds-*.png) show the way
   down and the way up, upright and sideways, in both moods. */
import { check, openGame, shot } from './lib.mjs';

const SEA = -32;

const one = async (browser, url, [name, w, h, phone]) => {
  const { page, context, errors } = await openGame(browser, url, { w, h, phone, seed: 5 });
  await page.evaluate(SEA => {
    game.toTitle();
    game.checkpoint = { ship: game.ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'islands' };
    game.start(true);
    const W = game.world,
      s = game.skiff;
    window.calm = n => {
      for (let i = 0; i < n; i++) {
        game.elapsed = Math.min(game.elapsed, 2); // the enemies stay asleep
        game.tick(1 / 60);
      }
    };
    calm(240);
    if (game.state === 'PAUSED') game.resume();
    // open cloud, clear of islands, openings and pillars
    let spot = { m: 0 };
    for (let x = -240; x <= 240; x += 15)
      for (let z = -240; z <= 240; z += 15) {
        const m = Math.min(...W.islands.map(i => Math.hypot(i.x - x, i.z - z) - i.R), ...W.wells.map(q => Math.hypot(q.x - x, q.y - z) - q.z), ...W.colliders.map(c => Math.hypot(c.x - x, c.z - z) - c.r));
        if (Math.hypot(x, z) < 260 && m > spot.m) spot = { x, z, m };
      }
    /** Flies through the layer at a set speed. `stop` ends it as soon as the lens is `stop` metres past the middle of it. */
    window.cross = (up, stop = 99) => {
      const yaw = Math.atan2(spot.x, spot.z),
        way = up ? 1 : -1,
        S = Math.sin(yaw),
        C = Math.cos(yaw),
        out = { cut: 0, lost: 0, mist: 0, met: 0, off: 0 },
        hull = s.hull,
        met = game.audio.cloud;
      game.audio.cloud = () => out.met++;
      s.reset(spot.x + S * 25, spot.z + C * 25, yaw, SEA - way * 20 + 5);
      s.pos.y = s.mark.y = SEA - way * 20;
      Object.assign(game.rig, { yaw, pitch: way * 0.3, snap: true });
      for (let i = 0; i < 130; i++) {
        s.vel.set(-S * 38, way * 22, -C * 38);
        s.yaw = game.rig.yaw = yaw;
        game.rig.pitch = way * 0.3;
        const y = s.pos.y;
        calm(1);
        const c = game.camera.position,
          cut = game.mist.gap,
          k = (SEA - c.y) / (s.pos.y - c.y);
        out.off = Math.max(out.off, Math.abs((s.pos.y - y) * 60 - s.vel.y)); // nothing else moves it
        out.cut = Math.max(out.cut, cut.wide);
        out.mist = Math.max(out.mist, game.mist.lens.x);
        if (k > 0 && k < 1) {
          // where the line from the lens to the ship goes through the layer there has to be a hole
          const x = c.x + (s.pos.x - c.x) * k,
            z = c.z + (s.pos.z - c.z) * k,
            a = cut.from,
            b = cut.to,
            L = (b.x - a.x) ** 2 + (b.z - a.z) ** 2,
            t = Math.min(1, Math.max(0, ((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / Math.max(L, 0.01)));
          if (Math.hypot(x - a.x - (b.x - a.x) * t, z - a.z - (b.z - a.z) * t) > cut.wide - 2) out.lost++;
        }
        if ((c.y - SEA) * way > stop) break;
      }
      game.audio.cloud = met;
      out.hull = s.hull === hull;
      return out;
    };
  }, SEA);

  for (const up of [false, true]) {
    const way = up ? 'up' : 'down',
      r = await page.evaluate(up => cross(up), up);
    check(r.met === 1 || r.met === 2, `${name}, ${way}: it is heard once, or twice through a heap (${r.met})`);
    check(r.cut > 4 && r.lost <= 2, `${name}, ${way}: the clouds tear open and the ship stays in sight (hidden for ${r.lost} frames)`);
    check(r.mist > 0.5 && r.hull && r.off < 4, `${name}, ${way}: mist crosses the lens, and neither hull nor speed is touched`);
    const after = await page.evaluate(() => (calm(130), { wide: game.mist.gap.wide, mist: game.mist.lens.x, cling: game.mist.cling, drawn: game.mist.drawn }));
    check(after.wide <= 0 && after.mist < 0.05 && !after.cling && !after.drawn, `${name}, ${way}: two seconds later it has closed, cleared and costs nothing`);
    await page.evaluate(up => (cross(up, up ? 1 : -5), game.draw()), up);
    await shot(page, `clouds-${name}-${way}`);
  }

  const still = await page.evaluate(SEA => {
    const s = game.skiff;
    cross(true, -6);
    s.vel.set(0, 0, 0);
    s.pos.y = s.mark.y = SEA;
    calm(30);
    const at = s.pos.clone();
    calm(240);
    game.draw();
    return at.distanceTo(s.pos);
  }, SEA);
  check(still < 1, `${name}: a ship left hovering in the clouds stays there (${still.toFixed(2)} m in 4 s)`);
  await shot(page, `clouds-${name}-hover`);

  const well = await page.evaluate(SEA => Math.max(...game.world.wells.filter(w => w.z > 9).map(w => game.world.cloudAt(game.skiff.pos.clone().set(w.x, SEA, w.y)))), SEA);
  check(well < 0.05, `${name}: there is no mist in the openings over the vents`);

  await page.evaluate(() => {
    game.eclipse = game.eclipseTo = 1;
    game.world.setEclipse(1);
    cross(false, -5);
    game.draw();
  });
  await shot(page, `clouds-${name}-eclipse`);
  check(!errors.length, `${name}: no errors ${errors.join(' | ')}`);
  await context.close();
};

export default async ({ browser, url }) => {
  await Promise.all([
    one(browser, url, ['upright', 390, 844, true]),
    one(browser, url, ['sideways', 844, 390, true]),
    one(browser, url, ['desk', 1280, 720, false]),
  ]);
};
