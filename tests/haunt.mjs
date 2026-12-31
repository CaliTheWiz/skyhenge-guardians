/* The Shadow's bomb as it is upgraded (src/haunt.ts): that each level does what it says and is no later than the one before, and how much of it a boss
   feels. Enemies stand still in open air. */
import { check, openGame } from './lib.mjs';

const air = () => {
  /** A fresh run in open air with this gun, and enemies held still ahead at `at`: metres off, to the right, up. */
  window.loose = false;
  window.fresh = (arm, { at = [[50, 0, 0]], hp = 500 } = {}) => {
    const g = game;
    chance(5); // or what the rest of the game has used of it so far decides whom the enemies hit when they turn on each other
    g.pick('phantom');
    g.checkpoint = { ship: 'phantom', broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'islands' };
    g.start(true);
    g.drones.dismiss();
    g.foes.release(-1);
    for (let i = 0; i < 30; i++) g.tick(1 / 60);
    const s = g.skiff,
      F = g.rig.sight().clone(),
      R = F.clone().set(-F.z, 0, F.x).normalize();
    g.ways.haunt.fit(arm);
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
    /** Throws one bomb, and flies on until it opens. Returns the steps that took. */
    window.toss = () => {
      g.holdBomb();
      fly(2);
      g.letBombGo();
      let n = 0;
      while (!g.bay.bombs.items.some(b => b.life > 0 && b.well > 0) && n++ < 120) fly(1);
      return n;
    };
    /** Until it goes off. */
    window.wait = each => {
      let n = 0;
      while (g.bay.bombs.items.some(b => b.life > 0 && b.well > 0) && n++ < 200) fly(1, each);
      return n;
    };
  };
  window.tidy = () => ((game.mouse = window.loose = false), game.keys.clear());
};
const own = level => ({ way: 'own', level }),
  bait = level => ({ way: 'bait', level });

export default async ({ browser, url }) => {
  const { page, context, errors } = await openGame(browser, url, { w: 480, h: 270, seed: 5 });
  await page.evaluate(air);
  const on = (arm, o, go) => page.evaluate(`(() => { fresh(${JSON.stringify(arm)}, ${JSON.stringify(o)}); const out = (${go})(); tidy(); return out; })()`),
    each = async (way, o, go) => [await on(null, o, go), await on(way(1), o, go), await on(way(2), o, go), await on(way(3), o, go)];

  // The first is what it is thrown at. Two stand where it draws in but does not blast, one far outside
  const crowd = { at: [[50, 0, 0], [54, -24, 0], [54, 24, 0], [60, 0, 70]], hp: [500, 12, 12, 500] },
    run = () => {
      const { haunt } = game.ways,
        out = {};
      toss();
      let torn = 0,
        first = -1,
        t = 0;
      const look = () => {
        t++;
        torn = Math.max(torn, haunt.torn.length);
        if (first < 0 && lost()[3] > 0) first = t;
      };
      out.drew = wait(look);
      out.then = lost();
      out.giant = !!haunt.giant;
      fly(420, look);
      Object.assign(out, { torn, first, end: lost(), left: haunt.torn.length + haunt.baits.length + haunt.flying.length + +!!haunt.giant });
      return out;
    };
  const o = await each(own, crowd, run);
  // whoever falls slows the world for a few steps, so with some beaten on the way it takes that little longer
  check(o.every(q => Math.abs(q.drew - o[0].drew) < 5), `it goes off when it always did (${o.map(q => q.drew)} steps)`);
  check(o[0].torn === 0 && o.slice(1).every(q => q.torn === 3), `each it has hold of loses its shadow, and nobody else (${o.map(q => q.torn)})`);
  check(o[0].then[1] === 0 && o[1].then[1] > 8 && o[1].then[2] > 8, `which goes for its owner at once (${o.map(q => q.then[1])})`);
  check(o[1].end[3] === 0 && o[2].end[3] > 0, `at level 2 it goes on to the next (${o.map(q => q.end[3])})`);
  check(!o[2].giant && o[3].giant && o[3].end[3] > o[2].end[3], `at level 3 a giant stands up when it goes off, and hits harder (${o.map(q => [q.giant, q.end])})`);
  check(o[3].first <= o[2].first + 3, `and no later (${o[2].first}, ${o[3].first} steps)`);
  check(o.every(q => q.left === 0), 'and all of them are gone in the end');

  // the bait
  const hid = arm => on(arm, { at: [[50, 0, 0], [54, -44, 0]] }, () => {
    const s = game.skiff;
    toss();
    window.loose = true;
    const was = row[1].pos.distanceTo(row[1].pin);
    fly(30);
    const b = game.bay.bombs.items.find(q => q.life > 0),
      out = [s.shrouded, s.mark.distanceTo(b.p), row[1].pos.distanceTo(row[1].pin) - was];
    wait();
    fly(30);
    out.push(s.shrouded);
    fly(90);
    out.push(s.shrouded);
    return out;
  });
  const [h0, h1] = [await hid(null), await hid(bait(1))];
  check(!h0[0] && h1[0] && h1[3] && !h1[4], 'the ship is out of sight while the bait is out and a moment longer');
  check(h1[1] < 2 && h0[1] > 20, `they aim at the bait (${h1[1].toFixed(1)} m from it, ${h0[1].toFixed(0)} without)`);
  check(h0[2] < 3 && h1[2] > 5, `and it draws them from further off (${h1[2].toFixed(0)} m, ${h0[2].toFixed(0)} without)`);
  const b = await each(bait, crowd, run);
  check(b.every(q => Math.abs(q.drew - b[0].drew) < 5), `it goes off when it always did (${b.map(q => q.drew)} steps)`);
  check(b[1].then[1] + b[1].then[2] === 0 && b[2].then[1] + b[2].then[2] > 0, `at level 2 they hit each other (${b.map(q => q.then.slice(1, 3))})`);
  check(b[2].then[3] < b[3].then[3] && b[3].first > 0 && b[3].first < b[3].drew, `at level 3 shadows of the ship reach whoever stayed away, before it goes off (${b.map(q => q.then[3])})`);
  check(b.every(q => q.left === 0), 'and all of it is gone in the end');

  // what is marked while it is held, and what a boss feels
  const more = await page.evaluate(() => {
    const out = [];
    for (const arm of [null, { way: 'bait', level: 1 }, { way: 'bait', level: 3 }]) {
      fresh(arm, { at: [[50, 0, 0], [54, -44, 0], [60, 0, 75]] });
      out.push(row.filter(d => game.ways.haunt.darts(row[0].pos, 0).includes(d)).length + 10 * +(game.ways.haunt.pull > 1));
    }
    const { haunt } = game.ways,
      real = game.smite,
      felt = { part: 0, core: 0 };
    game.smite = (c, x, y, z, nx, nz, dmg) => (felt[c.kind] += dmg);
    const purse = { part: 0, core: 0 };
    for (const kind of ['part', 'core']) for (let i = 0; i < 60; i++) haunt.hurt({ kind, alive: true, pos: row[0].pos }, 11, game.rig.aim.clone(), purse);
    delete game.smite;
    if (game.smite !== real) game.smite = real;
    const own = !!haunt.on;
    game.pick('vanguard');
    game.start(true);
    const gone = !!haunt.on || game.skiff.shrouded;
    tidy();
    return { out, felt, own, gone };
  });
  check(more.out.join() === '0,10,11', `whoever will be struck can be marked (${more.out})`);
  check(more.felt.part <= 8 && more.felt.core <= 40, `one bomb does only so much to a boss (${more.felt.part} to a shackle, ${more.felt.core} to the Titan)`);
  check(more.own && !more.gone, 'other ships throw what they always did');
  check(!errors.length, 'no errors ' + errors.join(' '));
  await context.close();
};
