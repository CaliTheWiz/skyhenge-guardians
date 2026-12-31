/* The Spark's bomb as it is upgraded (src/dynamo.ts): that each level does what it says and is no later than the one before, and that no bomb
   thrown without holding breaks a shackle. Enemies stand still in open air. */
import { check, openGame } from './lib.mjs';

const air = () => {
  /** A fresh run in open air with this bomb, and enemies held still at these places: ahead, to the right, up. */
  window.fresh = (arm, at = [[50, 0, 0]], hp = 500) => {
    const g = game;
    g.pick('dragonfly');
    g.checkpoint = { ship: 'dragonfly', broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'islands' };
    g.start(true);
    g.drones.dismiss();
    g.foes.release(-1);
    for (let i = 0; i < 30; i++) g.tick(1 / 60);
    const s = g.skiff,
      F = g.rig.sight().clone(),
      R = F.clone().set(-F.z, 0, F.x).normalize();
    g.ways.dynamo.fit(arm);
    s.pos.y += 70;
    s.settle();
    window.spot = ([far, side, up]) => s.pos.clone().addScaledVector(F, far).addScaledVector(R, side).add({ x: 0, y: up, z: 0 });
    window.row = [];
    window.put = p => {
      const d = g.drones.list[row.length],
        pin = spot(p);
      d.reset({ pos: pin });
      d.sh = 0;
      d.hp = hp;
      d.pos.copy(pin);
      d.pin = pin;
      row.push(d);
    };
    at.forEach(put);
    window.free = false;
    window.fly = (k, each) => {
      for (let i = 0; i < k; i++) {
        s.safe = 9;
        for (const d of row) {
          d.cool = 99;
          if (d.alive && !free) d.pos.copy(d.pin);
        }
        g.tick(1 / 60);
        each?.(i);
      }
    };
    g.bombT = g.charges = 0;
    window.home = s.pos.clone();
  };
  /** Holds the bomb this many steps and lets it go. */
  window.toss = k => {
    game.holdBomb();
    fly(k);
    game.letBombGo();
    fly(1);
  };
  window.harm = () => row.map(d => (d.alive ? Math.round((500 - d.hp) * 10) / 10 : 999)); // a blast ends a drone however strong it is
  window.tidy = () => ((game.mouse = false), game.keys.clear());
};
const zip = level => ({ way: 'zip', level }),
  charge = level => ({ way: 'charge', level }),
  ALL = [null, ...[1, 2, 3].flatMap(l => [zip(l), charge(l)])];

export default async ({ browser, url }) => {
  const { page, context, errors } = await openGame(browser, url, { w: 480, h: 270, seed: 5 });
  await page.evaluate(air);
  const on = (arm, at, hp, go, arg) => page.evaluate(`(() => { fresh(${JSON.stringify(arm)}, ${JSON.stringify(at)}, ${hp}); const out = (${go})(${JSON.stringify(arg)}); tidy(); return out; })()`),
    sum = a => Math.round(a.slice(1).reduce((n, q) => n + q, 0) * 10) / 10,
    each = async go => [await go(null), await go(1), await go(2), await go(3)];

  // along the chain and back. The first is in the blast itself
  const crowd = [[50, 0, 0], [60, 30, 0], [85, 0, 0], [70, -36, 0], [95, -66, 0]],
    run = await each(l => on(l && zip(l), crowd, 500, () => {
      let first = 0;
      toss(2);
      fly(420, i => (first ||= harm()[1] > 0 ? i : 0));
      return [harm(), first, game.ways.dynamo.runs.length];
    })),
    sums = run.map(r => sum(r[0]));
  check(run[0][0].slice(1).every(n => n > 0), `the plain Storm strikes everybody once (${run[0][0]})`);
  check(sums.every((n, i) => !i || n > sums[i - 1] * 1.15) && sums[2] < sums[0] * 2.6, `back along the chain, then there and back, then the dragonfly: more each time (${sums})`);
  check(run.every(r => r[1] === run[0][1]), `and the first blow comes when it always did (${run.map(r => r[1])})`);
  check(run.every(r => r[2] === 0), 'nothing is left in the air');
  const lone = [[50, 0, 0], [80, 80, 0]],
    [no, yes] = [await on(zip(2), lone, 12, () => (toss(2), fly(300), row[1].alive)), await on(zip(3), lone, 12, () => (toss(2), fly(300), row[1].alive))];
  check(no && !yes, 'the dragonfly finds one that the chain could not reach');
  const back = await on(zip(3), crowd, 500, () => {
    let near = 1e9;
    toss(2);
    fly(420, () => {
      const f = game.ways.dynamo.runs[0]?.flier;
      if (f) near = Math.min(near, f.p.distanceTo(game.skiff.pos));
    });
    return Math.round(near);
  });
  check(back > 24, `it never comes back to the ship (${back} m)`);

  // the charged ship
  const dart = arm => on(arm, [[45, 0, 0], [50, 14, 0], [50, -14, 0], [56, 20, 6], [56, -20, 6], [60, 0, 16]], 500, () => {
    fly(2);
    if (game.ways.dynamo.arm) game.ways.dynamo.thrown(0);
    const s = game.skiff;
    s.tricks = 1;
    s.rollCd = 0;
    s.trick(1, game.inp);
    fly(30);
    return harm();
  });
  const darts = await each(l => dart(l && charge(l))),
    others = darts.map(a => a.slice(1).filter(n => n > 0).length);
  check(others[0] === 0 && others[1] === 3 && others[2] === 4 && others[3] >= 5 && darts[1][0] > darts[0][0], `a charged Dart strikes harder and reaches more (${others}; ${darts.map(a => a[0])} on the one it goes to)`);
  const shots = await each(l => on(l && charge(l), [], 500, () => {
    const s = game.skiff,
      { dynamo } = game.ways;
    if (dynamo.arm) dynamo.thrown(0);
    const all = [0, 1, 2].map(i => {
      const o = game.drones.orbs.claim();
      o.life = 9;
      o.back = false;
      o.held = null;
      o.v.set(0, 0, 0);
      o.p.copy(s.pos).add({ x: i * 4 - 4, y: 13, z: 0 });
      return o;
    });
    fly(40);
    return [all.filter(o => o.life > 0).length, dynamo.fed];
  }));
  check(shots[1][0] === 3 && shots[2][0] === 0 && shots[3][0] === 0 && shots[2][1] === 3, `from the second level it swallows shots, and each is worth something (${shots.map(a => a[0])} left)`);
  const cut = await each(l => on(l && charge(l), [[8, 6, 0], [40, 0, 0]], 500, () => {
    if (game.ways.dynamo.arm) game.ways.dynamo.thrown(0);
    fly(60);
    const now = harm();
    fly(500);
    const then = harm()[0];
    fly(60);
    return [...now, harm()[0] - then, game.ways.dynamo.left <= 0];
  }));
  check(cut[2][0] === 0 && cut[3][0] > 6 && cut[3][1] === 0 && cut[3][2] === 0 && cut[3][3], `with wings it cuts what is near, until the charge runs out (${cut[3][0]} harm in a second)`);
  const real = await on(charge(1), [], 500, () => (toss(2), game.ways.dynamo.left > 5));
  check(real, 'a bomb that is thrown charges the ship at once');

  // bosses
  const boss = (arm, kind, hold) => on(arm, [], 500, ([kind, hold]) => {
    const g = game,
      was = g.targets,
      c = { kind, pos: spot([60, 0, 0]), r2: kind === 'core' ? [20, 20] : 20, rad: 4, hp: 1e6, sh: 0, hit: 0, alive: true, role: 'plate' };
    let sum = 0;
    g.coreHit = d => (sum += d);
    g.keeperHit = (q, d) => (sum += d);
    g.targets = [c];
    toss(hold);
    fly(400);
    g.targets = was;
    delete g.coreHit;
    delete g.keeperHit;
    return Math.round(sum * 10) / 10;
  }, [kind, hold]);
  const taps = [],
    cores = [];
  for (const arm of ALL) {
    taps.push(await boss(arm, 'part', 2));
    cores.push(await boss(arm, 'core', 112));
  }
  check(taps.every(n => n > 20 && n < 40), `no bomb thrown without holding breaks a shackle, which takes 40 (${taps})`);
  check(cores.every(n => n < cores[0] * 1.35), `a boss feels a full one a little more than the plain one (${cores})`);

  const plain = await page.evaluate(() => {
    fresh({ way: 'charge', level: 3 });
    game.pick('vanguard');
    game.start(true);
    fly(30);
    toss(3);
    fly(5);
    return [!!game.ways.dynamo.on, game.ways.dynamo.left];
  });
  check(!plain[0] && !plain[1], 'other ships throw what they always did');
  check(!errors.length, 'no errors ' + errors.join(' '));
  await context.close();
};
