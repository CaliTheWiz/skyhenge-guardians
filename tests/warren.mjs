/* The tunnels under the lava at home: that they are there at home only and that nothing speaks of them, that every ship's gun breaks every kind of
   wall in them, that somebody who flies by hand gets from the lava to the great room, that its hawk wins the Arrow's skin once and for good, and that
   the shaft over it lets ships out and none in. The pictures (shots/warren-*.png) are of the tunnels and the room at phone size: look at them. */
import { check, openGame, reopen, shot } from './lib.mjs';

const SHIPS = ['interceptor', 'vanguard', 'phantom', 'orrery', 'dragonfly', 'needle', 'shard'],
  LEFT = 'm0 m1 m2 m3 a m4 m5 m6 b m7 m8 m9 c m10 m11 m12 m13 hall door sill',
  RIGHT = 'w0 w1 w2 w3 d w4 w5 e w6 w7 f w8 w9 w10 w11 hall door sill';
const before = () => localStorage.getItem('skyhenge-levels') ?? localStorage.setItem('skyhenge-levels', '{"all":true,"beaten":["skyhenge","foxwood"]}');

/** Home, with the tunnels built, and what the tests below fly with. */
const enter = page =>
  page.evaluate(() => {
    game.goHome();
    for (let i = 0; i < 3; i++) game.tick(1 / 60);
    const W = (window.W = game.world.warren);
    W.works?.finish();
    game.tick(1 / 60);
    const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)),
      most = (v, m) => Math.max(-m, Math.min(m, v)),
      spots = (window.spots = {});
    for (const w of W.ways) {
      if (w.from) spots[w.from] = w.a;
      if (w.to) spots[w.to] = w.b;
    }
    /** Puts the ship there, looking at something. */
    window.put = (x, y, z, at) => {
      const s = game.skiff;
      s.pos.set(x, y, z);
      s.vel.set(0, 0, 0);
      s.climb = s.lift = 0;
      s.yaw = game.rig.yaw = game.inp.yaw = Math.atan2(x - at.x, z - at.z);
      game.rig.pitch = game.inp.pitch = Math.atan2(at.y - y, Math.hypot(at.x - x, at.z - z));
      game.rig.snap = true;
    };
    /** Turns toward a point no faster than a hand does. Returns how far off it still is. */
    window.look = at => {
      const { skiff: s, rig, inp } = game,
        x = at.x - s.pos.x,
        z = at.z - s.pos.z,
        off = wrap(Math.atan2(-x, -z) - rig.yaw);
      rig.yaw = inp.yaw = rig.yaw + most(off * 6, 2.7) / 60;
      rig.pitch = inp.pitch = rig.pitch + most((Math.atan2(at.y - s.pos.y, Math.hypot(x, z)) - rig.pitch) * 6, 1.7) / 60;
      return Math.abs(off);
    };
    /** Flies from place to place and shoots what is in the way. */
    window.fly = (names, limit) => {
      const s = game.skiff,
        out = { t: 0, broke: 0, rock: 0, hull: s.hull };
      let i = 0;
      for (; i < names.length && out.t < limit && !s.dead; out.t += 1 / 60) {
        const g = spots[names[i]],
          to = s.pos.clone().set(g.x, g.y, g.z).sub(s.pos),
          far = to.length();
        if (far < Math.max(7, g.r * 0.62)) {
          i++;
          continue;
        }
        const wall = W.walls.find(w => {
            const d = w.p.clone().sub(s.pos),
              l = d.length();
            return w.whole && l < 60 && l < far + 8 && d.dot(to) / l / far > 0.55 && W.clear(s.pos, w.p);
          }),
          off = window.look(wall ? wall.p : g),
          d = wall ? wall.p.distanceTo(s.pos) : 99,
          whole = W.walls.filter(w => w.whole).length;
        game.keys.clear();
        if (d < 21 && s.speed > 6) game.keys.add('KeyS');
        else if (d > 26 && off < 1.2) game.keys.add('KeyW');
        game.mouse = !!wall && off < 0.35 && d < 50;
        game.tick(1 / 60);
        out.broke += whole - W.walls.filter(w => w.whole).length;
        const c = game.camera.position;
        if (W.has(c.x, c.y, c.z) && W.out(c.x, c.y, c.z) > -0.3) out.rock++;
      }
      game.keys.clear();
      game.mouse = false;
      return { ...out, t: +out.t.toFixed(1), there: i === names.length, at: names[i], hull: out.hull - s.hull };
    };
  });

export default async ({ browser, url }) => {
  /* ---------- keys and mouse ---------- */
  const { page, context, errors } = await openGame(browser, url, { w: 640, h: 360, before });

  const run = await page.evaluate(() => {
    game.start();
    for (let i = 0; i < 5; i++) game.tick(1 / 60);
    const w = game.world.warren;
    return { on: w.on, has: w.has(231, -118, -138), seals: w.seals.length };
  });
  check(!run.on && !run.has, 'during a run there is nothing under the lava ' + JSON.stringify(run));

  await enter(page);
  const shape = await page.evaluate(() => {
    const tight = W.ways.flatMap(w => [0, 0.25, 0.5, 0.75, 1].map(t => -W.out(w.a.x + (w.b.x - w.a.x) * t, w.a.y + (w.b.y - w.a.y) * t, w.a.z + (w.b.z - w.a.z) * t)));
    return { on: W.on, walls: W.walls.filter(w => w.whole && W.solid(w.p.x, w.p.y, w.p.z)).length, tight: Math.min(...tight), kinds: new Set(W.walls.map(w => w.kind)).size };
  });
  check(shape.on && shape.walls === 13 && shape.kinds === 3 && shape.tight > 5, `at home every way is open all along but for the walls ${JSON.stringify(shape)}`);

  const say = await page.evaluate(() => {
    const s = game.home.stands.find(q => q.ship === 'interceptor'),
      p = game.skiff.pos;
    for (let d = 30; d > 0; d--) {
      p.set(s.at.x + Math.sin(s.yaw) * d, s.at.y, s.at.z + Math.cos(s.yaw) * d);
      game.tick(1 / 60);
    }
    return document.getElementById('toast').textContent;
  });
  check(!/skin|lava|tunnel|find/i.test(say), `nothing at home says where the Arrow's skin is: "${say}"`);

  // every gun on every kind of wall, held on the middle of it from where one stops before it
  const guns = await page.evaluate(ships => {
    const out = {};
    for (const k of ships) {
      game.pick(k, true);
      out[k] = [0, 1, 5].map(i => {
        W.mend();
        const w = W.walls[i],
          s = game.skiff;
        put(w.p.x - w.d.x * 24, w.p.y - w.d.y * 24, w.p.z - w.d.z * 24, w.p);
        game.heat = 0;
        let t = 0;
        for (; t < 8 && w.whole; t += 1 / 60) {
          look(w.p);
          game.mouse = true;
          game.tick(1 / 60);
        }
        game.mouse = false;
        const side = (s.pos.x - w.p.x) * w.d.x + (s.pos.y - w.p.y) * w.d.y + (s.pos.z - w.p.z) * w.d.z;
        for (let j = 0; j < 90; j++) game.tick(1 / 60);
        return { t: +t.toFixed(1), side: Math.round(side), open: !W.solid(w.p.x, w.p.y, w.p.z) };
      });
    }
    return out;
  }, SHIPS);
  const times = Object.values(guns).flat();
  check(times.every(g => g.t > 0.5 && g.t < 5.5 && g.open), 'every gun breaks every kind of wall in a few seconds ' + JSON.stringify(Object.fromEntries(Object.entries(guns).map(([k, l]) => [k, l.map(g => g.t).join('/')]))));
  check(times.every(g => g.side < -5), 'and no ship is through a wall before it breaks');

  // all the way in, by either hole
  for (const [how, ship, way] of [
    ['left', 'interceptor', LEFT],
    ['right', 'vanguard', RIGHT],
  ]) {
    const f = await page.evaluate(
      ([ship, names]) => {
        game.pick(ship, true);
        W.mend();
        const m = spots[names[0]];
        put(m.x + 6, -95, m.z + 10, { x: m.x, y: -112, z: m.z });
        return window.fly(names, 75);
      },
      [ship, way.split(' ')],
    );
    check(f.there && f.broke === 5 && f.hull <= 0 && f.rock < 30, `from the hole on the ${how} to the great room ${JSON.stringify(f)}`);
  }

  // a dead end pays once
  const veins = await page.evaluate(() => {
    const was = game.shop.runes,
      visit = () => {
        const p = spots.a2;
        put(p.x, p.y, p.z + 3, p);
        for (let i = 0; i < 20; i++) game.tick(1 / 60);
        return game.shop.runes - was;
      };
    return [visit(), visit()];
  });
  check(veins[0] > 0 && veins[0] === veins[1], `what lies at a dead end pays once ${veins}`);

  // out by the shaft and not in
  const shaft = await page.evaluate(() => {
    game.pick('interceptor', true);
    const s = game.skiff,
      up = { x: s.pos.x, y: 0, z: s.pos.z };
    put(-6, -150, 2, { x: -5, y: -300, z: 1 });
    game.rig.pitch = game.inp.pitch = -1.3;
    game.keys.add('KeyW');
    let low = 0;
    for (let i = 0; i < 300; i++) {
      game.tick(1 / 60);
      low = Math.min(low, s.pos.y);
    }
    game.keys.clear();
    put(0, -285, -17, up);
    let t = 0;
    for (; t < 40 && s.pos.y < 0; t += 1 / 60) {
      game.rig.pitch = game.inp.pitch = 0;
      if (s.pos.y < -225) game.keys.add('Space');
      else game.keys.clear();
      game.tick(1 / 60);
    }
    return { low: Math.round(low), t: +t.toFixed(1), y: Math.round(s.pos.y) };
  });
  check(shaft.low > -205, `nobody gets down the shaft into the great room, however hard they push ${JSON.stringify(shaft)}`);
  check(shaft.y >= 0, `and it carries a ship out of the crater from there, in ${shaft.t} s`);

  /* ---------- the hawk ---------- */
  const hawk = await page.evaluate(() => {
    game.locker.earned.delete('interceptor');
    const fought = [game.locker.earn('interceptor'), game.locker.earn('phantom')],
      s = game.skiff,
      b = W.bird.group;
    put(0, -279, 40, b.position);
    for (let i = 0; i < 6; i++) game.tick(1 / 60);
    const there = b.visible;
    let t = 0;
    for (; t < 25 && !W.joining.on; t += 1 / 60) {
      look(b.position);
      game.keys.add('KeyW');
      game.tick(1 / 60);
    }
    game.keys.clear();
    const caught = +t.toFixed(1),
      has = game.locker.earned.has('interceptor');
    for (t = 0; t < 10 && W.joining.on; t += 1 / 60) game.tick(1 / 60);
    for (let i = 0; i < 30; i++) game.tick(1 / 60);
    return { fought, there, caught, has, came: +t.toFixed(1), gone: !b.visible, on: `${game.ship} ${game.skinOn}`, dead: s.dead, says: document.getElementById('toast').textContent };
  });
  check(!hawk.fought[0], "beating a level in the Arrow doesn't win its skin any more");
  check(hawk.there && hawk.has && hawk.caught < 25 && hawk.came > 2 && hawk.came < 6 && hawk.gone && hawk.on === 'interceptor relic', 'whoever comes near the hawk has it, and flies it as soon as it is in ' + JSON.stringify(hawk));
  check(!/skin|hawk|redtail/i.test(hawk.says), `without a word ("${hawk.says}")`);
  await reopen(page);
  await enter(page);
  const later = await page.evaluate(() => {
    put(0, -279, 40, { x: 0, y: -279, z: 0 });
    for (let i = 0; i < 10; i++) game.tick(1 / 60);
    return { skin: game.locker.has('interceptor'), bird: W.bird.group.visible, walls: W.walls.filter(w => w.whole).length };
  });
  check(later.skin && !later.bird && later.walls === 13, 'later the skin is still there, the room is empty, and the walls stand again ' + JSON.stringify(later));
  check(!errors.length, 'no errors ' + errors.join(' | '));
  await context.close();

  /* ---------- phones ---------- */
  await Promise.all(
    [
      ['sideways', 844, 390],
      ['upright', 390, 844],
    ].map(async ([name, w, h]) => {
      const p = await openGame(browser, url, { w, h, phone: true, before });
      await enter(p.page);
      for (const [what, i] of [['wall', 1], ['seal', 12], ['room', -1]]) {
        await p.page.evaluate(i => {
          const w = W.walls[i];
          if (w) put(w.p.x - w.d.x * 24, w.p.y - w.d.y * 24, w.p.z - w.d.z * 24, w.p);
          else put(0, -279, 44, { x: 0, y: -274, z: 0 });
          for (let j = 0; j < 20; j++) game.tick(1 / 60);
          game.touch.sync();
          game.draw();
        }, i);
        await shot(p.page, `warren-${what}-${name}`);
      }
      const eye = await p.page.evaluate(() => W.out(game.camera.position.x, game.camera.position.y, game.camera.position.z));
      check(eye < 0 && !p.errors.length, `${name}: the lens is inside the room, and no errors ${p.errors.join(' | ')}`);
      await p.context.close();
    }),
  );
};
