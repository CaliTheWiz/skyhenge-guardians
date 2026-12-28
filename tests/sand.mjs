/* The race through the canyon, which only its own build opens so far: that it can be flown from the start to the gate with one thumb,
   with keys and with a controller, that every ship fits through it, and that nothing of the desert is left behind afterwards. */
import { check, controller, fingers, openGame, run } from './lib.mjs';

/** Lines up on the grid, and leaves a small co-pilot that only says which way the stick should go. */
const begin = (page, ship = 'interceptor') =>
  page.evaluate(ship => {
    game.pick(ship, true);
    game.goSand();
    const o = { a: 0, b: 0 };
    window.lean = () => {
      const s = game.sand,
        g = s.gorge,
        p = game.skiff.pos,
        w = g.barriers.find(q => !q.arch && q.s > g.s && q.s < g.s + 70);
      let at = g.s + 45;
      g.guide(at, 1, o);
      if (s.state === 'done') [at, o.a] = [Math.min(g.s + 45, 4996), 0];
      else if (w) {
        const wide = w.holes.reduce((m, h) => (h.a1 - h.a0 > m.a1 - m.a0 ? h : m));
        [at, o.a] = [w.s, (wide.a0 + wide.a1) / 2];
      }
      const t = g.place(at, o.a, 0, p.clone()),
        d = Math.atan2(p.x - t.x, p.z - t.z) - game.rig.yaw;
      return Math.max(-1, Math.min(1, Math.atan2(Math.sin(d), Math.cos(d)) * 3));
    };
  }, ship);
const now = page => page.evaluate(() => ({ state: game.sand.state, t: game.sand.t, place: game.sand.place, s: game.sand.gorge.s, lean: window.lean() }));
/** Flies the whole race through `steer`, which is told how far to lean, -1 left to 1 right. */
const race = async (page, name, steer) => {
  await begin(page);
  await run(page, 210); // the lamps
  let r = await now(page),
    line = 0;
  // `lean` is how far to turn left, as the view counts it
  for (let i = 0; i < 1100 && r.state === 'race'; i++) {
    await steer(-r.lean);
    await page.evaluate(() => {
      for (let i = 0; i < 8; i++) {
        game.pad.poll(1 / 60);
        game.tick(1 / 60);
      }
    });
    r = await now(page);
    line = Math.max(line, r.s);
  }
  check(r.state === 'done' && r.t < 130, `${name}: to the gate in ${r.t.toFixed(0)} seconds, place ${r.place} (${line.toFixed(0)} m)`);
};

export default async ({ browser, url }) => {
  await Promise.all([
    (async () => {
      for (const [name, w, h, x, y] of [
        ['sideways', 844, 390, 92, 298],
        ['upright', 390, 844, 84, 712],
      ]) {
        const { page, context, errors } = await openGame(browser, url, { w, h, phone: true, seed: 5 }),
          t = await fingers(page);
        let down = false;
        await race(page, `left thumb only, ${name}`, async lean => {
          if (!down) await t('touchStart', [[1, x, y]]);
          down = true;
          await t('touchMove', [[1, x + lean * 28, y - 50]]);
        });
        check(!errors.length, `no errors ${name} ${errors.slice(0, 2)}`);
        await context.close();
      }
    })(),
    (async () => {
      const { page, context, errors } = await openGame(browser, url, { w: 640, h: 360, seed: 5 }),
        held = {},
        key = async (k, on) => {
          if (!!held[k] === on) return;
          held[k] = on;
          await page.keyboard[on ? 'down' : 'up'](k);
        };
      await race(page, 'W, A and D', async lean => {
        await key('w', true);
        await key('a', lean < -0.25);
        await key('d', lean > 0.25);
      });
      for (const k of 'wad') await key(k, false);
      const pad = await controller(page);
      await race(page, 'controller', lean => pad({ l: [lean, -1] }));
      await pad(null);

      // the start, the raiders and the way out
      await begin(page);
      const grid = await page.evaluate(() => {
        const s = game.sand,
          r = s.raiders.list[0],
          held = !r.mark.alive;
        game.inp.throttle = 1;
        for (let i = 0; i < 100; i++) game.tick(1 / 60);
        const still = s.gorge.s;
        for (let i = 0; i < 110; i++) game.tick(1 / 60);
        const left = r.left,
          went = s.strike(r.mark, 19, game),
          spun = s.strike(r.mark, 5, game),
          again = s.strike(r.mark, 99, game);
        return { held, still, state: s.state, went, spun, again, lost: left - r.left, alive: r.mark.alive };
      });
      check(grid.held && Math.abs(grid.still - 34) < 1 && grid.state === 'race', 'nobody moves or can be shot before the last lamp');
      check(!grid.went && grid.spun && !grid.again && grid.lost === 1, 'enough hits spin a raider out, once at a time');
      const swarm = await page.evaluate(() => {
        const s = game.sand,
          list = s.raiders.mites;
        game.skiff.boost = 0;
        for (let i = 0; i < 60 * 40 && !list.some(m => m.mark.alive); i++) {
          game.inp.throttle = 1;
          game.tick(1 / 60);
        }
        const of = list.filter(m => m.mark.alive);
        for (const m of of) s.strike(m.mark, 9, game);
        return { many: of.length, left: of.filter(m => m.mark.alive).length, boost: game.skiff.boost / game.skiff.st.cell };
      });
      check(swarm.many > 3 && !swarm.left && swarm.boost > 0.95, `a swarm of ${swarm.many} comes down, and clearing it fills the boost`);
      // every way through every wall is wide enough for every ship, and stone is not
      const walls = await page.evaluate(() => {
        const bad = [];
        for (const ship of ['interceptor', 'vanguard', 'phantom', 'orrery', 'dragonfly', 'needle']) {
          game.pick(ship, true);
          game.goSand();
          const g = game.sand.gorge,
            k = game.skiff;
          for (let i = 0; i < 200; i++) game.tick(1 / 60);
          for (const w of g.barriers.filter(q => !q.arch))
            for (const h of w.holes) {
              g.s = w.s - 30;
              g.place(g.s, (h.a0 + h.a1) / 2, Math.min((h.b0 + h.b1) / 2, h.b0 + 8), k.pos);
              const yaw = g.at(g.s).yaw;
              game.rig.yaw = k.yaw = yaw;
              k.vel.set(-Math.sin(yaw) * 50, 0, -Math.cos(yaw) * 50);
              game.inp.throttle = 1;
              for (let i = 0; i < 90 && g.s < w.s + 8; i++) game.tick(1 / 60);
              if (g.s < w.s + 8) bad.push(`${ship} at ${w.s} (${h.a0}): ${g.s | 0} ${g.a | 0} ${g.b | 0}`);
            }
        }
        return bad;
      });
      check(!walls.length, `every ship fits through every opening ${walls}`);

      // back to the rest of the game
      const after = await page.evaluate(() => {
        const shown = () => game.world.outside.filter(o => o.visible).length,
          kept = !game.shop.runes && !game.score && !localStorage.getItem('skyhenge-run');
        game.start();
        game.draw();
        const w = game.world;
        return { kept, on: game.sand.on, sky: w.fog.color.r, lid: w.lid, shown: shown(), marks: game.targets.filter(c => c.kind === 'sand' && c.alive).length, ease: game.skiff.ease, edge: game.skiff.edgeTo };
      });
      check(after.kept, 'the desert pays nothing and saves nothing');
      check(!after.on && after.sky === 0 && after.shown > 20 && !after.marks, `Skyhenge is as it was afterwards ${JSON.stringify(after)}`);
      check(!errors.length, `no errors ${errors.slice(0, 2)}`);
      await context.close();
    })(),
  ]);
};
