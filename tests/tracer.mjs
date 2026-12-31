/* The Spark's boost as it is upgraded (src/tracer.ts): that each level does what it says and is no later than the one before. Enemies stand
   still in open air, and the ship is flown with the keys. */
import { check, openGame } from './lib.mjs';

const air = () => {
  /** A fresh run in open air with this boost. */
  window.fresh = arm => {
    const g = game;
    g.pick('dragonfly');
    g.checkpoint = { ship: 'dragonfly', broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'islands' };
    g.start(true);
    g.drones.dismiss();
    g.foes.release(-1);
    for (let i = 0; i < 30; i++) g.tick(1 / 60);
    const s = g.skiff;
    g.ways.tracer.fit(arm);
    s.pos.y += 70;
    s.settle();
    window.F = g.rig.sight().clone();
    window.R = F.clone().set(-F.z, 0, F.x).normalize();
    window.row = [];
    /** Puts one there as seen from the ship: ahead, to the right, up. */
    window.put = (far, side, up = 0, hp = 500) => {
      const d = g.drones.list[row.length],
        pin = s.pos.clone().addScaledVector(F, far).addScaledVector(R, side).add({ x: 0, y: up, z: 0 });
      d.reset({ pos: pin });
      d.sh = 0;
      d.hp = hp;
      d.pos.copy(pin);
      d.pin = pin;
      row.push(d);
    };
    window.keys = (...on) => {
      g.keys.clear();
      for (const k of on) g.keys.add(k);
    };
    window.fly = (k, each) => {
      for (let i = 0; i < k; i++) {
        s.safe = 9;
        s.boost = 1;
        for (const d of row) {
          d.cool = 99;
          if (d.alive) d.pos.copy(d.pin);
        }
        g.tick(1 / 60);
        each?.(i);
      }
    };
    window.harm = () => row.map(d => Math.round((500 - d.hp) * 10) / 10);
  };
  window.tidy = () => game.keys.clear();
};
const LEVELS = [0, 1, 2, 3];

export default async ({ browser, url }) => {
  const { page, context, errors } = await openGame(browser, url, { w: 480, h: 270, seed: 5 });
  await page.evaluate(air);
  const on = (way, level, go, arg) => page.evaluate(`(() => { fresh(${level ? JSON.stringify({ way, level }) : 'null'}); const out = (${go})(${JSON.stringify(arg)}); tidy(); return out; })()`),
    all = async (way, go, arg) => {
      const out = [];
      for (const l of LEVELS) out.push(await on(way, l, go, arg));
      return out;
    };

  // corners. Everybody stands clear of the trail itself, which burns
  const turns = await all('zigzag', () => {
    keys('KeyW', 'ShiftLeft');
    fly(40);
    put(12, -13, 5);
    put(75, 2, 0);
    put(4, 24, 9);
    const from = game.skiff.pos.clone();
    let first = -1,
      far = 0;
    keys('KeyD', 'ShiftLeft');
    fly(26, i => {
      if (first < 0 && harm()[0] > 0) first = i;
      far = game.skiff.pos.distanceTo(from);
    });
    return [...harm(), first, Math.round(far)];
  });
  check(turns[0].slice(0, 3).every(n => n === 0) && turns[1][0] > 0 && turns[1][1] === 0, `a sharp turn bursts at the corner (${turns.map(a => a[0])})`);
  check(turns[2][0] === turns[1][0] && turns[2][1] > 0 && turns[3][1] > 0, `then a bolt goes straight on as well (${turns.map(a => a[1])})`);
  check(turns[3][4] > turns[2][4] + 12 && turns[3][0] > 0, `then the ship flashes ahead the new way (${turns.map(a => a[4])} m)`);
  check(turns[1][3] >= 0 && turns.slice(1).every(a => a[3] === turns[1][3]), `no level lands later than the one before (${turns.map(a => a[3])})`);
  const through = await all('zigzag', () => {
    keys('KeyW', 'ShiftLeft');
    fly(40);
    put(3, 22, 0);
    keys('KeyD', 'ShiftLeft');
    fly(40);
    return harm()[0];
  });
  check(through[3] >= 7 && through[3] > through[2], `and goes through whoever is there (${through})`);
  const calm = await on('zigzag', 3, () => {
    put(12, -13, 5);
    keys('KeyW', 'ShiftLeft');
    fly(60);
    keys('KeyW');
    fly(20);
    keys('KeyD');
    fly(30);
    return harm()[0];
  });
  check(calm === 0, 'no burst when it flies straight on, or turns without a boost');
  const wall = await on('zigzag', 3, () => {
    const g = game,
      s = g.skiff,
      was = g.world.span;
    keys('KeyW', 'ShiftLeft');
    fly(40);
    g.world.span = (p, d, far) => Math.min(far, 10);
    const from = s.pos.clone();
    keys('KeyD', 'ShiftLeft');
    fly(16);
    g.world.span = was;
    return Math.round(s.pos.distanceTo(from));
  });
  check(wall < 24, `it does not flash into a wall (${wall} m)`);

  // the trail
  const lit = await all('fuse', () => {
    keys('KeyW', 'ShiftLeft');
    put(30, 11, 0);
    put(230, 2, 0);
    put(235, 40, 8);
    fly(120);
    const was = harm();
    keys();
    let first = -1;
    fly(40, i => {
      if (first < 0 && harm()[0] > was[0]) first = i;
    });
    return [...harm().map((n, i) => Math.round((n - was[i]) * 10) / 10), first, game.ways.tracer.path.length];
  });
  check(lit[0].slice(0, 3).every(n => n === 0) && lit[1][0] > 6 && lit[1][1] === 0, `let go, and lightning runs up the trail (${lit.map(a => a[0])})`);
  check(lit[2][1] > 10 && lit[2][2] === 0, `then on out of the nose (${lit.map(a => a[1])})`);
  check(lit[3][1] === lit[2][1] && lit[3][2] > 0, `then it forks into the rest (${lit.map(a => a[2])})`);
  check(lit.slice(1).every(a => a[3] === lit[1][3] && a[4] === 0), `all of it as soon as before, and the trail is spent (${lit.map(a => a[3])})`);
  const [tap, long] = [12, 110].map(k => k);
  const nose = k => on('fuse', 2, k => {
    keys('KeyW', 'ShiftLeft');
    fly(k);
    put(60, 0, 0);
    keys();
    fly(40);
    return harm()[0];
  }, k);
  const [a, b, c] = [await nose(tap), await nose(45), await nose(long)];
  check(a === 0 && b > 0 && c > b * 1.3, `the longer the trail the harder, and a tap does nothing (${a}, ${b}, ${c})`);
  const shots = await all('fuse', () => {
    const g = game;
    keys('KeyW', 'ShiftLeft');
    const o = g.drones.orbs.claim();
    o.life = 9;
    o.back = false;
    o.held = null;
    o.v.set(0, 0, 0);
    o.p.copy(g.skiff.pos).addScaledVector(F, 40).add({ x: 0, y: 8, z: 0 });
    fly(100);
    keys();
    fly(30);
    return o.life > 0;
  });
  check(shots[0] && !shots[1], 'and shots near the trail are gone');

  const plain = await page.evaluate(() => {
    fresh({ way: 'fuse', level: 3 });
    game.pick('vanguard');
    game.start(true);
    return !!game.ways.tracer.on;
  });
  check(!plain, 'other ships boost as they always did');
  check(!errors.length, 'no errors ' + errors.join(' '));
  await context.close();
};
