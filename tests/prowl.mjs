/* The Shadow's boost as it is upgraded (src/prowl.ts): that each level does what it says and is no later than the one before, and how much of it a boss
   feels. Enemies stand still in open air. */
import { check, openGame } from './lib.mjs';

const air = () => {
  /** A fresh run in open air with this boost, and enemies held still ahead at `at`: metres off, to the right, up. */
  window.loose = false;
  window.fresh = (arm, { at = [[130, 0, 0]], hp = 500 } = {}) => {
    const g = game;
    g.pick('phantom');
    g.checkpoint = { ship: 'phantom', broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'islands' };
    g.start(true);
    g.drones.dismiss();
    g.foes.release(-1);
    for (let i = 0; i < 30; i++) g.tick(1 / 60);
    const s = g.skiff,
      F = g.rig.sight().clone(),
      R = F.clone().set(-F.z, 0, F.x).normalize();
    g.ways.prowl.fit(arm);
    g.bombT = g.charges = 0;
    s.pos.y += 60;
    s.settle();
    window.row = g.drones.list.slice(0, at.length);
    row.forEach((d, i) => {
      const p = s.pos.clone().addScaledVector(F, at[i][0]).addScaledVector(R, at[i][1]);
      p.y += at[i][2];
      d.reset({ pos: p });
      d.sh = 0;
      d.hp = Array.isArray(hp) ? hp[i] : hp;
      d.was = d.hp;
      d.pos.copy(p);
      d.pin = p;
    });
    window.fly = (k, each) => {
      for (let i = 0; i < k; i++) {
        s.safe = 9;
        for (const d of row) {
          d.cool = 99;
          d.held = 0.2; // their own minds do nothing
          if (d.alive && !window.loose) d.pos.copy(d.pin);
        }
        g.tick(1 / 60);
        each?.(i);
      }
    };
    /** How much each has lost. */
    window.lost = () => row.map(d => Math.round((d.was - Math.max(0, d.hp)) * 10) / 10);
    /** Boosts straight ahead for `n` steps and lets go. */
    window.dash = (n, each) => {
      g.keys.add('KeyW');
      g.keys.add('ShiftLeft');
      fly(n, each);
      g.keys.delete('ShiftLeft');
    };
  };
  window.tidy = () => ((game.mouse = window.loose = false), game.keys.clear());
};
const silent = level => ({ way: 'silent', level }),
  pack = level => ({ way: 'pack', level });

export default async ({ browser, url }) => {
  const { page, context, errors } = await openGame(browser, url, { w: 480, h: 270, seed: 5 });
  await page.evaluate(air);
  const on = (arm, o, go) => page.evaluate(`(() => { fresh(${JSON.stringify(arm)}, ${JSON.stringify(o)}); const out = (${go})(); tidy(); return out; })()`),
    each = async (way, o, go) => [await on(null, o, go), await on(way(1), o, go), await on(way(2), o, go), await on(way(3), o, go)];

  const seen = arm => on(arm, {}, () => {
    const s = game.skiff,
      out = [];
    dash(40);
    out.push(s.shrouded, s.mark.distanceTo(s.pos));
    fly(60);
    out.push(s.shrouded);
    fly(60);
    out.push(s.shrouded);
    return out;
  });
  const [u0, u1] = [await seen(null), await seen(silent(1))];
  check(!u0[0] && u1[0] && u1[2] && !u1[3], `out of sight in the boost and a moment longer (${u1})`);
  check(u0[1] < 5 && u1[1] > 12, `they aim at where they last saw it (${u1[1].toFixed(0)} m behind, plain ${u0[1].toFixed(0)})`);

  // three ahead, the last of them up and to the right of the first, and one behind
  const crowd = { at: [[130, 0, 0], [130, 12, 3], [130, 38, 38], [-60, 0, 0]] },
    cut = n => {
      let first = -1,
        t = 0;
      const { prowl } = game.ways,
        look = () => {
          t++;
          if (first < 0 && lost().some(q => q > 0)) first = t;
        };
      dash(n);
      for (const q of prowl.cuts) q.slant = Math.PI / 4;
      const out = { cuts: prowl.cuts.filter(q => row.includes(q.c)).length, during: Math.max(...lost()) };
      fly(60, look);
      return Object.assign(out, { first, hit: lost().filter(q => q > 0).length, most: Math.max(...lost()), behind: lost()[3], left: prowl.cuts.length });
    };
  const c = await each(silent, crowd, `() => (${cut})(45)`),
    tap = await each(silent, crowd, `() => (${cut})(9)`);
  check(c[1].cuts === 0 && c[1].hit === 0, 'level 1 hurts nobody');
  check(c[2].cuts === 3 && c[2].during === 0 && c[2].hit === 3, `at level 2 those ahead are cut, and burst as it lets go (${c[2].cuts} cut, ${c[2].hit} hurt)`);
  check(tap[2].cuts === 1 && tap[2].hit === 1 && tap[3].cuts === 1 && tap[3].hit > 1 && c[3].most >= c[2].most, `at level 3 one cut tears on through whoever is near (${tap[2].hit}, ${tap[3].hit} hurt)`);
  check(c[3].first <= c[2].first && c[2].first < 8, `and no later (${c[2].first}, ${c[3].first} steps)`);
  check(c.every(q => q.left === 0 && q.behind === 0), 'nobody behind is touched, and no cut is left');

  // the pack: two weak ones in the way, a strong one at the end, and one who stands off to the side of that
  const way = { at: [[60, -6, 0], [75, 6, 0], [160, 0, 0], [160, 9, 0]], hp: [6, 6, 500, 500] },
    run = () => {
      const { prowl } = game.ways;
      let first = -1,
        t = 0,
        most = 0;
      const look = () => {
        t++;
        most = Math.max(most, prowl.pack.length);
        if (first < 0 && lost()[0] > 0) first = t;
      };
      dash(75, look);
      const then = lost();
      fly(100, look);
      return { first, most, then, end: lost(), left: prowl.pack.length };
    };
  const p = await each(pack, way, run);
  check(p[0].most === 0 && p[1].most === 1 && p[1].then[0] >= 6 && p[1].then[1] >= 6, `its shadow runs ahead and strikes those in the way (${p[1].then})`);
  check(p[2].most === 3, `at level 2 whoever that beats runs along (${p.map(q => q.most)})`);
  const after = p.map(q => q.end[2] + q.end[3] - q.then[2] - q.then[3]);
  check(after[3] > after[2] && after[3] >= 14, `at level 3 they charge as the boost ends (${after})`);
  check(p[2].first <= p[1].first && p[3].first <= p[1].first, `and none of it is later (${p.slice(1).map(q => q.first)} steps)`);
  check(p.every(q => q.left === 0), 'and all of them are gone in the end');

  const more = await page.evaluate(() => {
    fresh({ way: 'pack', level: 3 }, {});
    const { prowl } = game.ways,
      felt = { part: 0, core: 0 };
    game.smite = (c, x, y, z, nx, nz, dmg) => (felt[c.kind] += dmg);
    for (const kind of ['part', 'core']) for (let i = 0; i < 60; i++) prowl.hurt({ kind, alive: true, pos: row[0].pos }, 22, game.rig.aim.clone());
    delete game.smite;
    const own = !!prowl.on;
    game.pick('vanguard');
    game.start(true);
    const gone = !!prowl.on || prowl.pack.length > 0 || game.skiff.shrouded;
    tidy();
    return { felt, own, gone };
  });
  check(more.felt.part <= 6 && more.felt.core <= 26, `one boost does only so much to a boss (${more.felt.part} to a shackle, ${more.felt.core} to the Titan)`);
  check(more.own && !more.gone, 'other ships boost as they always did');
  check(!errors.length, 'no errors ' + errors.join(' '));
  await context.close();
};
