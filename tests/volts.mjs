/* The Spark's gun as it is upgraded (src/volts.ts): that each level does what it says, on enemies that stand still in open air. */
import { check, openGame } from './lib.mjs';

const air = () => {
  /** A fresh run in open air with this gun, and enemies held still ahead at `at`: metres off, to the right, up. */
  window.fresh = (arm, { at = [[50, 0, 0]], hp = 500, brute = false } = {}) => {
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
    g.ways.volts.fit(arm);
    s.pos.y += 60;
    s.settle();
    const row = brute ? [g.foes.list.find(f => f.kind === 'brute')] : g.drones.list.slice(0, at.length);
    row.forEach((d, i) => {
      const p = s.pos.clone().addScaledVector(F, at[i][0]).addScaledVector(R, at[i][1]);
      p.y += at[i][2];
      if (brute) g.foes.call('brute', 0, p);
      else d.reset({ pos: p });
      if (!brute) d.sh = 0;
      d.hp = hp;
      d.pos.copy(p);
      d.pin = p;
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
    /** How much each has lost. */
    window.lost = () => row.map(d => Math.round((hp - d.hp) * 10) / 10);
  };
  window.tidy = () => ((game.mouse = false), game.keys.clear());
};
const tree = level => ({ way: 'tree', level }),
  blitz = level => ({ way: 'blitz', level }),
  crowd = [[50, 0, 0], [54, -18, 3], [54, 19, 3], [60, -34, 0], [60, -30, 14], [60, 36, 0]];

export default async ({ browser, url }) => {
  const { page, context, errors } = await openGame(browser, url, { w: 480, h: 270, seed: 5 });
  await page.evaluate(air);
  const on = (arm, o, go) => page.evaluate(`(() => { fresh(${JSON.stringify(arm)}, ${JSON.stringify(o)}); const out = (${go})(); tidy(); return out; })()`);
  const burst = () => {
    game.mouse = true;
    fly(100);
    return lost();
  };

  // from one to the next
  const hit = a => a.slice(1).filter(n => n > 0).length,
    lone = [];
  for (const arm of [null, tree(1), tree(2), tree(3)]) lone.push(await on(arm, { at: crowd }, burst));
  // the plain gun's own burst reaches 8 m, and nobody stands that near
  check(hit(lone[0]) === 0, `plain stingers hurt only what they hit (${lone[0]})`);
  check(hit(lone[1]) === 1 && hit(lone[2]) === 2 && hit(lone[3]) === 5, `one more, then two more, then everybody about (${lone.slice(1).map(hit)})`);
  check(lone[3].slice(3).every(n => n < lone[3][1]) && lone[3][1] < lone[3][0] * 0.6, `less the further it goes (${lone[3]})`);
  check(lone.every(a => Math.abs(a[0] - lone[0][0]) < lone[0][0] * 0.1), `and the one you aim at gets what it always got (${lone.map(a => a[0])})`);
  const off = await on(tree(3), { at: [[50, 0, 0], [50, 60, 0]] }, burst);
  check(off[1] === 0, 'it does not reach somebody far away');

  // through and through
  const one = [];
  for (const arm of [null, blitz(1), blitz(2), blitz(3)]) one.push((await on(arm, {}, burst))[0]);
  check(one.every((n, i) => !i || n > one[i - 1]) && one[3] < one[0] * 2, `harder on one enemy at each level, and never twice as hard (${one})`);
  const plate = arm => on(arm, { brute: true, at: [[45, 0, 0]] }, () => {
    const { sh } = row[0];
    let bare = 0;
    game.mouse = true;
    fly(70, () => (bare ||= row[0].sh > 0 && 500 - row[0].hp));
    return [bare, sh];
  });
  const [stop, past] = [await plate(null), await plate(blitz(1))];
  check(past[1] > 0 && past[0] > stop[0], `the bolt goes through a brute's plate (${past[0]}, and ${stop[0]} plain)`);
  const line = await on(blitz(1), { at: [[40, 0, 0], [28, 3.4, 0]] }, burst);
  check(line[1] > 0 || line[0] > 0, `others in its way get some of it (${line})`);
  // the first time through comes at once at every level
  const first = level => on(blitz(level), {}, () => {
    let was = 0,
      at = -1;
    game.mouse = true;
    fly(90, i => {
      const n = game.ways.volts.passes.length;
      if (n && !was && at < 0) at = i;
      was = n;
    });
    return [at, game.ways.volts.passes.length];
  });
  const firsts = [await first(1), await first(2), await first(3)].map(a => a[0]);
  check(firsts[0] > 0 && firsts.every(n => n === firsts[0]), `no level lands later than the one before (${firsts})`);
  const gone = await on(blitz(3), { hp: 9 }, () => {
    game.mouse = true;
    fly(90);
    game.mouse = false;
    fly(60);
    return [row[0].alive, game.ways.volts.passes.length, game.ways.volts.levin.all.length];
  });
  check(!gone[0] && gone[1] === 0 && gone[2] === 0, 'it brings its enemy down, and nothing is left in the air');

  // in the tutorial, on other ships
  const plain = await page.evaluate(() => {
    fresh({ way: 'tree', level: 3 });
    const { volts } = game.ways,
      own = !!volts.on;
    game.pick('vanguard');
    game.start(true);
    const other = !!volts.on;
    tidy();
    return [own, other];
  });
  check(plain[0] && !plain[1], 'other ships shoot as they always did');
  check(!errors.length, 'no errors ' + errors.join(' '));
  await context.close();
};
