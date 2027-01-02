/* What every level of an upgrade gives whichever it is (src/upgrades.ts): a gun and a bomb that hit harder, bosses less so, and a boost that lasts longer.
   And that whatever is won is flown at once: a ship, a skin, an upgrade. */
import { check, openGame } from './lib.mjs';

const LAID = { interceptor: ['plume', 'flock', 'ram'], dragonfly: ['tree', 'zip', 'zigzag'], phantom: ['hide', 'own', 'silent'], orrery: ['scoop', 'rocks', 'cannon'] },
  OLD = { vanguard: ['pellets', 'shock', 'ram'], needle: ['run', 'seam', 'line'], shard: ['cuts', 'gap', 'slam'] },
  // these steps make for more damage by themselves
  MORE = ['pellets', 'shock', 'run', 'seam'];

const setup = () => {
    /** This ship in a fresh run, with all three of its upgrades at this level. */
    window.at = (ship, ids, n) => {
      const { shop } = game;
      shop.runes = 9999;
      shop.steps.clear();
      shop.arms.clear();
      shop.laid.clear();
      if (['interceptor', 'dragonfly', 'phantom', 'orrery'].includes(ship)) ['gun', 'bomb', 'boost'].forEach((kind, i) => { for (let l = 1; l <= n; l++) shop.take(ship, kind, ids[i], l); });
      else for (const id of ids) for (let l = 1; l <= n; l++) shop.buy(id);
      game.pick(ship);
      game.start(true);
      game.drones.dismiss();
      game.foes.release(-1);
      for (let i = 0; i < 20; i++) game.tick(1 / 60);
      game.skiff.pos.y += 60;
      game.skiff.settle();
    };
  };

export default async ({ browser, url }) => {
  const { page, context, errors } = await openGame(browser, url, { w: 480, h: 270, seed: 5 });
  await page.evaluate(setup);
  for (const [ship, ids] of Object.entries({ ...LAID, ...OLD })) {
    const got = await page.evaluate(
      ([ship, ids]) =>
        [0, 1, 2, 3].map(n => {
          at(ship, ids, n);
          const s = game.skiff,
            low = game.drones.list[0],
            { core } = game.warden,
            hits = ['gun', 'bomb'].flatMap(k => [game.might(k, low), game.might(k, core)]);
          s.boost = s.st.cell;
          let t = 0;
          game.keys.add('ShiftLeft');
          while (t < 60 * 20) {
            s.safe = 9;
            game.keys.add('KeyW');
            s.pos.y = Math.max(s.pos.y, 90);
            game.tick(1 / 60);
            t++;
            if (s.boost <= 0) break;
          }
          game.keys.clear();
          return [...hits, t / 60];
        }),
      [ship, ids],
    );
    const col = i => got.map(g => g[i]),
      climbs = (a, by) => a.every((v, i) => Math.abs(v - (1 + by * i)) < 1e-6),
      flat = a => a.every(v => v === 1);
    ['gun', 'bomb'].forEach((k, i) =>
      check(MORE.includes(ids[i]) ? flat(col(i * 2)) && flat(col(i * 2 + 1)) : climbs(col(i * 2), 0.2) && climbs(col(i * 2 + 1), 0.05), `${ship}: each level of its ${k} hits harder, or does by itself, and a boss feels less of it ${col(i * 2)}`),
    );
    const secs = col(4);
    check(secs[1] > secs[0] * 1.12 && secs[2] > secs[1] * 1.08 && secs[3] > secs[2] * 1.06 && secs[3] < secs[0] * 2.2, `${ship}: its boost lasts longer with each level (${secs.map(s => s.toFixed(1))} s)`);
  }

  /* ---------- how the stingers look ---------- */
  const looks = await page.evaluate(() => {
    const { stingers } = game.ways.volts,
      p = game.skiff.pos.clone(),
      d = p.clone().set(0, 0, -1),
      count = arm => {
        let n = 0,
          wide = 0;
        const r = { start() {}, end() {}, to: (x, y) => (n++, (wide = Math.max(wide, Math.hypot(x - p.x, y - p.y)))) };
        stingers.bolt(r, { life: 0.2, roll: 1 }, p, d, arm, 0.326);
        return [n, wide];
      };
    return ['tree', 'blitz'].map(way => [1, 2, 3].map(level => count({ way, level })));
  });
  for (const [i, way] of ['Fork', 'Blitz'].entries()) check([1, 2].every(l => looks[i][l][0] > looks[i][l - 1][0] * 1.3) && looks[i][2][1] > looks[i][0][1] * 1.1 && looks[i][2][1] < 4.5, `${way}: there is more to a stinger with each level, and it never gets as wide as a ship ${JSON.stringify(looks[i])}`);

  /* ---------- won, and flown ---------- */
  check(!errors.length, 'no errors ' + errors.join(' '));
  await context.close();
  // a new save, which has the Arrow and no skins
  const young = await openGame(browser, url, { w: 480, h: 270, seed: 5, fresh: true, before: () => localStorage.getItem('skyhenge-levels') ?? localStorage.setItem('skyhenge-levels', '{"all":false,"beaten":[]}') });
  await young.page.evaluate(setup);
  const won = await young.page.evaluate(() => {
    at('interceptor', ['plume', 'flock', 'ram'], 0);
    const out = {},
      now = () => `${game.ship} ${game.skinOn} ${game.skiff.kind}`,
      go = n => { for (let i = 0; i < n; i++) { game.skiff.safe = 9; game.tick(1 / 60); } };
    game.shop.runes = 999;
    game.shop.take('phantom', 'gun', 'hide', 1);
    game.progress.beat('skyhenge');
    game.cleared('sandhenge');
    go(20);
    out.before = now();
    go(160);
    out.ship = now();
    game.cleared('starhenge');
    go(180);
    out.next = now();
    out.arm = game.ways.gloom.arm?.level;
    game.found('phantom');
    game.become('phantom', 'relic');
    out.skin = now();
    game.goHome();
    go(30);
    out.home = now();
    const seat = () => { const s = game.home.stands.find(q => q.ship === 'interceptor'); return [s.woken, s.empty]; };
    out.seat = seat();
    game.found('interceptor');
    out.woken = seat();
    game.become('interceptor', 'relic');
    out.hawk = now();
    out.lost = game.home.stands.filter(s => !s.empty && !s.hull).length;
    return out;
  });
  check(won.before === 'interceptor craft interceptor' && won.ship === 'dragonfly craft dragonfly' && won.next === 'phantom craft phantom', 'a ship that is won is flown a moment later, right where it was won ' + JSON.stringify(won));
  check(won.arm === 1, 'with the upgrades it has');
  check(won.skin === 'phantom relic phantom' && won.home === won.skin, 'a skin goes on its ship at once and stays on it at home');
  check(!won.seat[0] && won.woken[0] && won.hawk === 'interceptor relic interceptor' && !won.lost, 'one that is won at home is on its stand at once, and can be flown without leaving');
  check(!young.errors.length, 'no errors with a new save ' + young.errors.join(' '));
  await young.context.close();
};
