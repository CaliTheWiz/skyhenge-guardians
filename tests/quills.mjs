/* The Arrow's gun as it is upgraded (src/quills.ts): that each level does what it says, on enemies that stand still in open air. */
import { check, openGame } from './lib.mjs';

const air = () => {
  /** A fresh run in open air with this gun, and enemies held still ahead: `n` of them, `far` metres off. */
  window.fresh = (arm, { n = 1, far = 50, gap = 14, hp = 500, deep = 0, brute = false } = {}) => {
    const g = game;
    g.pick('interceptor');
    g.checkpoint = { ship: 'interceptor', broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'islands' };
    g.start(true);
    g.drones.dismiss();
    g.foes.release(-1);
    for (let i = 0; i < 30; i++) g.tick(1 / 60);
    const s = g.skiff,
      F = g.rig.sight().clone(),
      R = F.clone().set(-F.z, 0, F.x).normalize();
    g.ways.quills.fit(arm);
    s.pos.y += 60;
    s.settle();
    const row = brute ? [g.foes.list.find(f => f.kind === 'brute')] : g.drones.list.slice(0, n);
    row.forEach((d, i) => {
      const at = s.pos.clone().addScaledVector(F, far + i * deep).addScaledVector(R, (i - (n - 1) / 2) * gap);
      if (brute) g.foes.call('brute', 0, at);
      else d.reset({ pos: at });
      if (!brute) d.sh = 0;
      d.hp = hp;
      d.pos.copy(at);
      d.pin = at;
    });
    window.row = row;
    window.fly = (k, each) => {
      for (let i = 0; i < k; i++) {
        s.safe = 9;
        for (const d of row) {
          d.cool = 99;
          if (d.alive) d.pos.copy(d.pin);
          if (d.face) d.face.copy(s.pos).sub(d.pos).setY(0).normalize();
        }
        g.tick(1 / 60);
        each?.(i);
      }
    };
    return row;
  };
  window.up = () => game.ways.quills.all.filter(q => q.live && q.mode === 'hang').length;
  window.tidy = () => ((game.mouse = false), game.keys.clear());
};
const plume = level => ({ way: 'plume', level }),
  claw = level => ({ way: 'claw', level });

export default async ({ browser, url }) => {
  const { page, context, errors } = await openGame(browser, url, { w: 480, h: 270, seed: 5 });
  await page.evaluate(air);
  const on = (arm, o, go) => page.evaluate(`(() => { fresh(${JSON.stringify(arm)}, ${JSON.stringify(o)}); const out = (${go})(); tidy(); return out; })()`);

  // side shots
  const plated = arm => on(arm, { brute: true, far: 45 }, () => {
    const [b] = row,
      was = [b.hp, b.sh];
    game.mouse = true;
    fly(80);
    return [was[0] - b.hp, was[1] - b.sh, was[1]];
  });
  const [bare, plate, full] = await plated(null),
    [side, plate1] = await plated(plume(1));
  check(full > 0 && plate > 0 && bare === 0, `a plain bolt is stopped by a brute's plate (${plate} into it, ${bare} past it)`);
  check(side >= 5 && plate1 === 0, `side shots go past it (${plate1} into it, ${side} past it)`);
  const level = arm => on(arm, {}, () => {
    game.mouse = true;
    fly(120);
    return 500 - row[0].hp;
  });
  const [a, b, c] = [await level(null), await level(plume(1)), await level(plume(2))];
  check(b > a * 0.75 && b < a * 1.2 && c > a * 0.75 && c < a * 1.2, `on one bare enemy the wide way costs little (${a} plain, ${b}, ${c})`);

  // second pass
  const missed = arm => on(arm, { n: 2, gap: 100, far: 60 }, () => {
    game.mouse = true;
    fly(30);
    game.mouse = false;
    fly(120);
    return [1000 - row[0].hp - row[1].hp, game.bolts.pool.items.filter(q => q.life > 0).length];
  });
  const [no, none] = await missed(plume(1)),
    [yes, over] = await missed(plume(2));
  check(no === 0 && yes >= 3, `blades that hit nothing turn round for an enemy off to the side (${yes}, and side shots ${no})`);
  check(none === 0 && over === 0, 'and all of them are gone in the end');
  check((await on(plume(2), { far: 700 }, () => {
    game.mouse = true;
    fly(40);
    game.mouse = false;
    fly(90);
    return game.bolts.pool.items.filter(q => q.life > 0).length;
  })) === 0, 'with nobody about they come home and are gone');

  // the ring
  const ring = await on(plume(3), {}, () => {
    game.mouse = true;
    for (let i = 0; i < 90 && up() < 3; i++) fly(1);
    const held = [up(), 500 - row[0].hp];
    game.mouse = false;
    fly(4);
    const drawn = 500 - row[0].hp;
    fly(60);
    return [...held, drawn, 500 - row[0].hp, up()];
  });
  check(ring[0] === 3 && ring[1] === 0, `feathers wait round the target while FIRE is held (${ring[0]}, ${ring[1]} harm)`);
  check(ring[2] === 0 && ring[3] >= 4.5 && ring[4] === 0, `let go early, and those that are there strike together, harder than one by one (${ring[3]})`);
  // held down: nothing, then a whole ring at once, over and over. Near, far, and while the target moves. One that is early may already wait for the next ring
  const hold = (o, sway) => on(plume(3), o, `() => {
    const hits = [];
    let most = 0, was = 500;
    game.mouse = true;
    fly(300, i => {
      most = Math.max(most, up());
      if (row[0].hp < was) hits.push(+(was - row[0].hp).toFixed(1));
      was = row[0].hp;
      row[0].pin.y += Math.sin(i * 0.07) * ${sway};
    });
    return { most, hits };
  }`);
  for (const [say, o, sway] of [['close by', { far: 25 }, 0], ['further off', { far: 50 }, 0], ['far off', { far: 100 }, 0], ['on the move', { far: 50 }, 0.5]]) {
    const { most, hits } = await hold(o, sway);
    check(most <= 6 && hits.length >= 6 && hits.every(h => h === 7.5), `held on one enemy, every fifth feather sets off all five by itself, ${say} (${most} at most, hits of ${hits})`);
  }
  const next = await on(plume(3), { hp: 8 }, () => {
    game.mouse = true;
    fly(90);
    game.mouse = false;
    fly(60);
    return row.filter(d => d.alive).length;
  });
  check(next === 0, 'a ring brings down what it surrounds');
  const orphan = await on(plume(3), { n: 2, gap: 24 }, () => {
    game.mouse = true;
    fly(70);
    const c = game.ways.quills.all.find(q => q.live && q.mode === 'hang').t0,
      other = row.find(d => d !== c);
    game.wreck(c);
    game.mouse = false;
    fly(90);
    return [500 - other.hp, up()];
  });
  check(orphan[0] > 0 && orphan[1] === 0, `when their target is beaten the feathers go for the next (${orphan[0]})`);
  const tap = await on(plume(3), {}, () => {
    fly(10);
    game.mouse = true;
    fly(2);
    game.mouse = false;
    fly(50);
    return [500 - row[0].hp, up()];
  });
  check(tap[0] >= 1 && tap[1] === 0, `one tap is one hit (${tap[0]})`);

  // the claw
  const pace = (arm, fast) => on(arm, { far: 60 }, `() => {
    const s = game.skiff, v = s.vel.clone().copy(game.rig.sight()).multiplyScalar(${fast});
    game.mouse = true;
    const from = s.pos.clone();
    fly(60, () => { s.pos.copy(from); s.vel.copy(v); Object.defineProperty(s, 'x', { value: 0, configurable: true }); });
    return 500 - row[0].hp;
  }`);
  const slow = await pace(claw(1), 5),
    quick = await pace(claw(1), 86);
  check(quick > slow * 1.4, `the faster the ship, the harder its bolts (${slow} standing, ${quick} at full speed)`);
  const row3 = arm => on(arm, { n: 3, gap: 0, deep: 16, far: 60 }, () => {
    const s = game.skiff,
      v = s.vel.clone().copy(game.rig.sight()).multiplyScalar(80),
      from = s.pos.clone();
    game.mouse = true;
    fly(60, () => (s.pos.copy(from), s.vel.copy(v)));
    return row.map(d => Math.round(500 - d.hp));
  });
  const one = await row3(claw(1)),
    all = await row3(claw(2));
  check(one.filter(Boolean).length === 1 && all.filter(Boolean).length === 3, `at the pace of a boost they go through to the next (${one}, then ${all})`);
  const raked = await on(claw(3), { n: 3, gap: 11, far: 48 }, () => {
    const s = game.skiff;
    game.keys.add('KeyW').add('ShiftLeft');
    fly(12, () => (s.boost = 1));
    const was = game.shots;
    game.mouse = true;
    fly(20, () => (s.boost = 1));
    return [game.shots - was, ...row.map(d => Math.round(500 - d.hp))];
  });
  check(raked[0] === 1 && raked.slice(1).every(n => n === 6), `one rake takes all that stand side by side (${raked})`);
  const still = await on(claw(3), {}, () => {
    game.mouse = true;
    fly(60);
    return 500 - row[0].hp;
  });
  check(still > 4, `without a boost it shoots (${still})`);

  // in the tutorial, on other ships, and put away
  const plain = await page.evaluate(() => {
    fresh({ way: 'plume', level: 3 });
    game.pick('vanguard');
    game.start(true);
    game.mouse = true;
    for (let i = 0; i < 30; i++) game.tick(1 / 60);
    tidy();
    return game.bolts.pool.items.filter(b => b.quill && b.life > 0).length;
  });
  check(plain === 0, 'other ships shoot as they always did');
  check(!errors.length, 'no errors ' + errors.join(' '));
  await context.close();
};
