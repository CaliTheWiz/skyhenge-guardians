/* The Halo's gun, bomb and boost as they are upgraded (src/scoops.ts, src/tempest.ts, src/funnel.ts): that each of the eighteen levels does what it says,
   on enemies that hold still in open air until the wind has them, and that no level does less than the one before. */
import { check, openGame } from './lib.mjs';
import { air } from './winds.mjs';

const more = () => {
  /** A whirlwind dropped ahead, flown with until it has gone. `each` gets the one that stands, if any does. */
  window.storm = each => {
    const g = game;
    g.bombBuffer = 0.3;
    fly(30);
    let stood = 0;
    for (let i = 0; i < 480 && (i < 60 || g.bay.bombs.items.some(b => b.life > 0)); i++) {
      fly(1);
      const on = g.bay.bombs.items.filter(b => b.life > 0 && b.well > 0);
      if (on.length) stood += 1 / 60;
      each?.(on, i);
    }
    for (let i = 0; i < 150; i++) (fly(1), each?.([], 0));
    return stood;
  };
  window.sum = list => list.reduce((a, b) => a + b, 0);
};

export default async ({ browser, url }) => {
  const { page, context, errors } = await openGame(browser, url, { w: 480, h: 270, seed: 5 });
  await page.evaluate(air);
  await page.evaluate(more);
  const each = (f, way) => page.evaluate(`[1, 2, 3].map(level => (${f})({ way: '${way}', level }))`);

  /* ---------- the gun ---------- */
  const scoop = await each(arm => {
    const out = {};
    // three in a row: how many it has at once, and how far it takes them
    fresh([[45, 0, 0], [60, 0, 0], [75, 0, 0], [60, 13, 0]], { arms: { scoops: arm } });
    puff();
    let crew = 0;
    fly(110, () => (crew = Math.max(crew, ...[...game.ways.scoops.crew.values()].map(c => c.length), 0)));
    Object.assign(out, { crew, far: Math.round(row[0].pos.distanceTo(row[0].pin)), lost: lost(), side: lost()[3] });
    // ended beside somebody it never touched, as it is where it meets what it can't carry
    fresh([[90, 15, 0]], { arms: { scoops: arm } });
    puff();
    const q = game.winds.pairs.find(o => o.life > 0);
    q.p.copy(at(90, 2, 0));
    game.ways.scoops.ends(q, F.clone(), true);
    game.winds.stop(q);
    return { ...out, beside: lost()[0] };
  }, 'scoop');
  check(scoop[0].crew >= 3 && scoop[0].far > 40, `one pair of rings carries off everybody in its way (${scoop[0].crew} of 3, ${scoop[0].far} m), and hurts them as it ends (${scoop[0].lost})`);
  check(!scoop[0].side && scoop[1].side > 0 && scoop[1].crew >= 4, `then it draws in who is beside its way (${scoop.map(s => s.side)})`);
  check(!scoop[1].beside && scoop[2].beside > 0, `and then it bursts on what it can't carry, and hurts who is near (${scoop.map(s => s.beside)})`);

  const squeeze = await each(arm => {
    fresh([[45, 0, 0], [45, 0, -8], [60, 16, 0]], { arms: { scoops: arm } });
    const w = game.winds,
      thrown = [];
    const { lone } = w;
    w.lone = (...a) => (thrown.push(a[1]), lone.apply(w, a));
    puff();
    fly(40);
    const held = row[0].pos.distanceTo(row[0].pin) < 3,
      one = lost()[0];
    fly(40);
    const later = lost()[0];
    fly(70);
    const gone = game.ways.scoops.cuffs.length;
    fresh([[45, 0, 0], [45, 0, -8], [60, 16, 0]], { arms: { scoops: arm } });
    for (let i = 0; i < 3; i++) (puff(), fly(18));
    fly(12);
    delete w.lone;
    return { held, one, later, gone, lost: lost(), thrown: thrown.length };
  }, 'squeeze');
  check(squeeze.every(s => s.held && s.later > s.one && !s.gone), `a ring stays on whoever it hits, holds them, goes on hurting, and lets go (${squeeze.map(s => s.one + ', ' + s.later)})`);
  check(!squeeze[0].lost[1] && squeeze[1].lost[1] > 0 && squeeze[1].lost[0] > squeeze[0].lost[0] + 8, `the third snaps shut and hurts the one next to it (${squeeze.map(s => s.lost.join('/'))})`);
  check(!squeeze[1].thrown && squeeze[2].thrown > 0 && squeeze[2].lost[2] > 0, `and then throws rings at the others (${squeeze.map(s => s.thrown)})`);

  /* ---------- the bomb ---------- */
  const rocks = await each(arm => {
    fresh([[50, 0, 0], [60, 70, 6]], { hp: 900, arms: { tempest: arm } });
    const T = game.ways.tempest;
    let up = 0,
      early = 0,
      great = 0;
    const stood = storm(on => {
      up = Math.max(up, T.rocks.filter(r => r.life > 0 && r.s).length);
      if (on.length) early = lost()[1];
      great = Math.max(great, T.great.fly);
    });
    return { up, early, late: lost()[1], all: sum(lost()), great, stood, left: T.rocks.filter(r => r.life > 0).length };
  }, 'rocks');
  check(rocks.every(r => r.up >= 8 && !r.left) && rocks[0].late > 0 && !rocks[0].early, `rocks go round in the whirlwind and fly at who is near as it ends (${rocks.map(r => r.up)} rocks, ${rocks[0].late} lost)`);
  check(rocks[1].early > 0 && rocks[1].late > rocks[0].late, `then it throws them all the while (${rocks.map(r => r.early)} lost before its end)`);
  check(!rocks[0].great && !rocks[1].great && rocks[2].great > 0 && rocks[2].all > rocks[1].all + 15, `and then the boulder comes down (${rocks.map(r => r.all.toFixed(0))} lost in all, ${rocks[2].great.toFixed(2)})`);

  const twins = await each(arm => {
    fresh([[50, 0, 0], [60, 12, 0]], { hp: 900, arms: { tempest: arm } });
    const g = game,
      T = g.ways.tempest;
    let most = 0,
      wide = 0,
      moved = 0,
      big = 0,
      from = null;
    const stood = storm((on, i) => {
      most = Math.max(most, on.length);
      if (on.length > 1) wide = Math.max(wide, on[0].p.distanceTo(on[1].p));
      for (const b of on) big = Math.max(big, T.size(b));
      if (on.length === 2) {
        const mid = on[0].p.clone().add(on[1].p).multiplyScalar(0.5);
        from ??= mid;
        moved = Math.max(moved, mid.distanceTo(from));
      }
      if (on.length) g.rig.yaw -= 0.006; // the view turns off to the side, and the clever ones follow
    });
    return { most, wide, moved, big, stood, lost: sum(lost()) };
  }, 'twins');
  check(twins.every(t => t.most === 2 && t.wide > 14), `two whirlwinds go round one another (${twins.map(t => t.wide.toFixed(0))} m apart)`);
  check(twins[1].moved > twins[0].moved + 10, `then they go after the aim (${twins.map(t => t.moved.toFixed(0))} m)`);
  check(twins[0].big < 1 && twins[1].big < 1 && twins[2].big > 1.3, `and then they become one giant (${twins.map(t => t.big)}), ${twins.map(t => t.stood.toFixed(1))} s`);

  /* ---------- the boost ---------- */
  const cannon = await each(arm => {
    const go = at => {
      fresh(at, { hp: 900, arms: { funnel: arm } });
      game.keys.add('ShiftLeft');
      let far = 0;
      const look = () => (far = Math.max(far, moved()[0]));
      fly(45, look);
      game.keys.clear();
      fly(60, look);
      return { far, lost: lost() };
    };
    const { far, lost: on } = go([[35, 0, 0], [115, 24, 3]]);
    return { far, on: on[1], side: go([[50, -24, 0]]).lost[0] };
  }, 'cannon');
  check(cannon[0].far > 25, `whoever is ahead is sucked in and fired out of the far end (${cannon[0].far} m)`);
  check(!cannon[0].on && cannon[1].on > 0 && cannon[2].on > 0, `then they are fired at the next enemy (${cannon.map(c => c.on)} lost)`);
  check(!cannon[1].side && cannon[2].side > 0, `and then two more barrels reach who is off to the side (${cannon.map(c => c.side)} lost)`);

  const front = await each(arm => {
    fresh([[40, 0, 0], [40, 20, 0], [150, 24, 0]], { hp: 900, arms: { funnel: arm } });
    const g = game,
      s = g.skiff;
    for (let i = 0; i < 5; i++) g.drones.launch(at(70 + i * 3, (i - 2) * 4, 1), s.pos, null);
    g.keys.add('ShiftLeft');
    let load = 0,
      far = 0;
    fly(80, () => ((load = Math.max(load, g.ways.funnel.load.size)), (far = Math.max(far, moved()[0]))));
    const shots = g.drones.orbs.items.filter(o => o.life > 0 && !o.back).length,
      held = lost();
    g.keys.clear();
    fly(110);
    return { shots, load, held, lost: lost(), far };
  }, 'front');
  check(front.every(f => !f.shots && f.held[0] > 0 && f.far > 20), `a wall of wind stops every shot and shoves who is ahead (${front.map(f => f.far)} m)`);
  check(!front[0].load && front[1].load > 0, `then it grows and carries them along (${front.map(f => f.load)})`);
  check(!front[1].lost[2] && front[2].lost[2] > 0, `and let go it rolls on over whoever is far ahead (${front.map(f => f.lost[2])} lost)`);

  check(!errors.length, 'no errors ' + errors.join(' '));
  await context.close();
};
