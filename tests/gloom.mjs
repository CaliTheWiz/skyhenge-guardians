/* The Shadow's gun as it is upgraded (src/gloom.ts): that each level does what it says, on enemies that stand still in open air. */
import { check, openGame } from './lib.mjs';

const air = () => {
  /** A fresh run in open air with this gun, and enemies held still ahead at `at`: metres off, to the right, up. */
  window.fresh = (arm, { at = [[50, 0, 0]], hp = 500 } = {}) => {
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
    g.ways.gloom.fit(arm);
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
          if (d.alive) d.pos.copy(d.pin);
        }
        g.tick(1 / 60);
        each?.(i);
      }
    };
    /** How much each has lost. */
    window.lost = () => row.map(d => Math.round((d.was - Math.max(0, d.hp)) * 10) / 10);
    /** One full Lance. */
    window.lance = () => {
      let n = 0;
      g.mouse = true;
      const shots = g.shots;
      while (g.shots === shots && n++ < 90) fly(1);
      g.mouse = false;
      return n;
    };
  };
  window.tidy = () => ((game.mouse = false), game.keys.clear());
};
const hide = level => ({ way: 'hide', level }),
  rise = level => ({ way: 'rise', level });

export default async ({ browser, url }) => {
  const { page, context, errors } = await openGame(browser, url, { w: 480, h: 270, seed: 5 });
  await page.evaluate(air);
  const on = (arm, o, go) => page.evaluate(`(() => { fresh(${JSON.stringify(arm)}, ${JSON.stringify(o)}); const out = (${go})(); tidy(); return out; })()`);

  // out of sight while it charges, and they go on aiming at where they lost it
  const fade = arm => on(arm, {}, () => {
    const s = game.skiff;
    game.keys.add('KeyD');
    fly(40);
    game.mouse = true;
    fly(6);
    const early = s.shrouded;
    fly(30);
    const at = s.mark.distanceTo(s.pos),
      dark = s.shrouded;
    game.mouse = false;
    fly(3);
    return [early, dark, at, s.shrouded];
  });
  const [plain, one] = [await fade(null), await fade(hide(1))];
  check(!plain[1] && !one[0] && one[1] && !one[3], `it is gone while the Lance charges, and back after it (${one})`);
  check(one[2] > 5 && plain[2] < 3, `they aim at where they last saw it (${one[2].toFixed(1)} m behind, plain ${plain[2].toFixed(1)})`);

  // the rip
  const shot = () => {
    const n = lance();
    fly(1);
    return [n, ...lost()];
  };
  const side = { at: [[50, 0, 0], [50, 8, 0], [50, 30, 0]] },
    hits = [];
  for (const arm of [null, hide(1), hide(2), hide(3)]) hits.push(await on(arm, side, shot));
  check(hits[1][1] === hits[0][1] && hits[2][1] > hits[1][1] * 1.3 && hits[2][1] < hits[1][1] * 1.8, `a rip hits harder (${hits.map(h => h[1])})`);
  check(hits[1][2] === 0 && hits[2][2] > 0 && hits.every(h => h[3] === 0), `and whoever is close by, but nobody far off (${hits.map(h => h.slice(2).join(' '))})`);
  check(hits.every(h => h[0] === hits[0][0]), `no level fires later than the plain Lance (${hits.map(h => h[0])})`);
  const boss = await page.evaluate(() => {
    fresh({ way: 'hide', level: 3 });
    const { gloom } = game.ways;
    game.ways.veil.hold(1);
    const t = gloom.fired(1, game.rig.aim.clone());
    tidy();
    return t.boss;
  });
  check(boss < 1.3, `a boss feels less of it (${boss})`);

  // whoever it beats
  const next = arm => on(arm, { at: [[50, 0, 0], [70, 0, 0]], hp: [5, 500] }, () => {
    row[1].pin.y += 40;
    const first = lance();
    fly(4);
    const dark = game.skiff.shrouded,
      still = !!row[0].alive;
    fly(12);
    return [first, dark, still, lance()];
  });
  const [n2, n3] = [await next(hide(2)), await next(hide(3))];
  check(!n2[1] && n3[1] && !n3[2], `beating someone keeps it hidden at level 3 only (${n2[1]}, ${n3[1]})`);
  check(n3[3] < n2[3] / 2, `and the next Lance is ready (${n3[3]} frames, ${n2[3]} before)`);
  const over = await on(hide(3), { hp: 5 }, () => (lance(), fly(150), [game.skiff.shrouded, game.lanceK]));
  check(!over[0] && over[1] === 0, 'it wears off by itself, and no Lance goes off alone');

  // what gets up
  const get = arm => on(arm, { at: [[50, 0, 0], [60, 16, 0], [60, -20, 0]], hp: [5, 500, 500] }, () => {
    const { gloom } = game.ways;
    let first = -1,
      most = 0;
    const each = () => {
      clock++;
      most = Math.max(most, gloom.risen.length);
      if (first < 0 && row[1].hp + row[2].hp < 1000) first = clock;
    };
    let clock = 0;
    game.mouse = true;
    fly(330, each);
    game.mouse = false;
    fly(500, each);
    return [first, most, gloom.risen.length, Math.round(1000 - row[1].hp - row[2].hp)];
  });
  const g = [];
  for (const arm of [null, rise(1), rise(2), rise(3)]) g.push(await get(arm));
  check(g[0][1] === 0 && g[1][1] === 1 && g[2][1] === 1 && g[3][1] === 2, `one gets up, one, then two (${g.map(a => a[1])})`);
  check(g[1][3] > 5, `it throws itself at the next (${g.map(a => a[3])})`);
  check(g.every(a => a[2] === 0), 'and none is left over');
  // beside the ship: aim at a tough one, and count what each Lance does to it
  const by = arm => on(arm, { at: [[45, 0, 0], [60, 0, 0], [64, 0, 0]], hp: [5, 500, 500] }, () => {
    lance();
    fly(70);
    const was = row.map(d => d.hp),
      { risen } = game.ways.gloom,
      at = risen.length;
    game.mouse = true;
    let n = 0;
    const s = game.shots;
    while (game.shots === s && n++ < 90) fly(1);
    game.mouse = false;
    fly(20);
    return [at, was[1] - row[1].hp, was[2] - row[2].hp].map(v => Math.round(v * 10) / 10);
  });
  const b = [await by(rise(1)), await by(rise(2)), await by(rise(3))];
  check(b[0][0] === 0 && b[1][0] === 1 && b[2][0] === 2, `from level 2 they stay beside the ship (${b.map(a => a[0])})`);
  check(b[1][1] > b[0][1] && b[2][1] > b[1][1], `and fire with it (${b.map(a => a[1])})`);
  check(b[1][2] === b[0][2] && b[2][2] > b[1][2], `at level 3 right through (${b.map(a => a[2])})`);

  // in the tutorial, on other ships
  const other = await page.evaluate(() => {
    fresh({ way: 'hide', level: 3 });
    const { gloom } = game.ways,
      own = !!gloom.on;
    game.pick('vanguard');
    game.start(true);
    const out = !!gloom.on || game.skiff.shrouded;
    tidy();
    return [own, out];
  });
  check(other[0] && !other[1], 'other ships shoot as they always did');
  check(!errors.length, 'no errors ' + errors.join(' '));
  await context.close();
};
