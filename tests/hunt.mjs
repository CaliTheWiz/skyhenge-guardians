/* The hunt for the Void Whale: what is on its back can be shot at from far off while it swims, its hide does not hold a ship down, its crystals are kept, what it does to
   whoever rides it ends with its last crystal, and a ship that is swallowed or blown out flies neither forward nor back by itself. */
import { check, openGame, run, shot } from './lib.mjs';

const SAVE = JSON.stringify({ all: false, first: 'interceptor', had: ['interceptor', 'dragonfly'], beaten: ['skyhenge', 'sandhenge'] }),
  say = o => JSON.stringify(o);

export default async ({ browser, url }) => {
  const { page, errors } = await openGame(browser, url, { w: 640, h: 360, seed: 7, before: `localStorage.getItem('skyhenge-levels') ?? localStorage.setItem('skyhenge-levels', '${SAVE}')` });
  await page.evaluate(() => game.fetch('starhenge'));
  await page.evaluate(() => {
    window.pass = (secs, until) => {
      for (let i = 0; i < secs * 60; i++) {
        if (until?.(i)) return i / 60;
        game.tick(1 / 60);
      }
      return until ? -1 : secs;
    };
    const merge = game.touch.merge.bind(game.touch);
    window.hands = { fire: false, throttle: 0, boost: false, look: [0, 0] };
    game.touch.merge = (i, dt) => {
      merge(i, dt);
      Object.assign(i, { fire: hands.fire, throttle: hands.throttle, boost: hands.boost });
      game.rig.gaze(...hands.look);
    };
    game.skiff.damage = () => false;
    window.hunting = () => {
      game.go('starhenge');
      pass(1);
      const L = game.lands.starhenge;
      L.hunt.begun = true;
      L.hunt.onStart();
      pass(2);
      return L;
    };
    /** Puts the ship somewhere, at rest, looking at a place. */
    window.stand = (at, to) => {
      const { rig, inp, skiff: s } = game;
      game.lands.starhenge.deep.orbit.begin();
      s.pos.copy(at);
      s.vel.set(0, 0, 0);
      const a = rig.angles(to.clone());
      rig.yaw = inp.yaw = a.yaw;
      rig.pitch = inp.pitch = a.pitch;
      rig.snap = true;
      for (const b of game.bolts.pool.items) b.life = 0;
    };
    /** Straight off its skin by a crystal on its back, along it, and across. */
    window.sides = c => {
      const { whale } = game.lands.starhenge.deep,
        V = c.pos.constructor,
        n = { off: new V() };
      whale.near(c.pos, n);
      const up = n.off.clone(),
        on = new V(0, 0, 1).applyQuaternion(whale.body.ways[n.bone]);
      return [up, on, new V().crossVectors(up, on)];
    };
  });

  let r = await page.evaluate(() => {
    const { hunt, deep } = hunting(),
      { rig, skiff: s } = game,
      out = [];
    // somebody who sees what was there a sixth of a second ago, and turns no faster than a thumb does
    for (const [i, off, along, across] of [[0, 1, 0.3, 0.2], [3, 0.35, -1, 0], [3, 0.5, 1, 0.1], [6, 0.8, 0.1, 1]]) {
      const c = hunt.marks[i],
        [up, on, x] = sides(c),
        d = up.multiplyScalar(off).addScaledVector(on, along).addScaledVector(x, across).normalize();
      stand(c.pos.clone().addScaledVector(d, 1250), c.pos);
      hands = { fire: true, throttle: 1, boost: false, look: [0, 0] };
      const seen = [],
        full = (c.hp = 24),
        o = { i, jump: 0, first: 0, from: 0 },
        was = deep.orbit.tilt.clone(),
        v = c.vel.clone();
      o.jerk = 0;
      o.secs = pass(16, k => {
        const D = c.pos.distanceTo(s.pos),
          a = rig.angles(c.pos.clone());
        seen.push([Math.atan2(Math.sin(a.yaw - rig.yaw), Math.cos(a.yaw - rig.yaw)) * Math.cos(rig.pitch), a.pitch - rig.pitch]);
        const [y, p] = seen[Math.max(0, seen.length - 10)],
          cap = q => Math.max(-0.04, Math.min(0.04, q * 0.08));
        hands.look = [-cap(y), cap(p)];
        if (k > 90) {
          o.jump = Math.max(o.jump, was.angleTo(deep.orbit.tilt));
          o.jerk = Math.max(o.jerk, v.distanceTo(c.vel));
        }
        was.copy(deep.orbit.tilt);
        v.copy(c.vel);
        if (game.lock === c) o.from ||= Math.round(D);
        if (c.hp < full) o.first ||= Math.round(D);
        return c.hp <= 0;
      });
      o.at = Math.round(c.pos.distanceTo(s.pos));
      out.push(o);
    }
    hands = { fire: false, throttle: 0, boost: false, look: [0, 0] };
    return out;
  });
  check(r.every(o => o.secs > 0 && o.at > 60), 'every crystal on its back breaks before the ship is on top of it ' + say(r));
  check(r.every(o => o.from > 500 && o.first > 300), 'they are aimed at, and hit, from far off');
  check(r.every(o => o.jump < 0.09), 'and nothing swings the view round on the way there');
  check(r.every(o => o.jerk < 6), 'nor does a crystal jerk about, as a shot sees it');

  r = await page.evaluate(() => {
    const { hunt, deep } = hunting(),
      s = game.skiff,
      c = hunt.marks[3],
      n = { off: s.pos.clone() };
    return [60, 140, 250].map(h => {
      const [up] = sides(c);
      stand(c.pos.clone().addScaledVector(up, h), c.pos);
      const from = -deep.whale.near(s.pos, n).deep;
      pass(4);
      return [Math.round(from), Math.round(-deep.whale.near(s.pos, n).deep)];
    });
  });
  check(r.every(([a, b]) => b > a - 12 && b < a + 70), 'a ship that hangs over its back stays there, and is not drawn down to it ' + say(r));

  r = await page.evaluate(() => {
    const L = hunting(),
      { hunt, guards } = L,
      s = game.skiff,
      out = { n: guards.posts.map((_, i) => guards.at(i)), back: guards.posts.filter(p => [0, 3, 6].some(i => hunt.marks[i].pos === p.at)).length };
    let darts = 0;
    const dart = guards.onDart;
    guards.onDart = p => (darts++, dart(p));
    out.fights = guards.posts.map(p => {
      stand(p.at.clone().addScaledVector(p.up, 170), p.at);
      darts = 0;
      pass(7);
      return darts;
    });
    guards.onDart = dart;
    // one crystal goes, and what kept it goes with it. The others stay
    const [p] = guards.posts,
      c = hunt.marks.find(m => m.pos === p.at);
    stand(p.at.clone().addScaledVector(p.up, 300), p.at);
    pass(0.2);
    out.seen = guards.marks.filter(m => m.alive).length;
    c.alive = true;
    L.struck(c, 999, 'shot');
    pass(0.1);
    out.after = guards.posts.map((_, i) => guards.at(i));
    // and one that is shot does not come back
    const at = guards.marks.findIndex(m => m.hp > 0);
    guards.marks[at].alive = true;
    L.struck(guards.marks[at], 99, 'shot');
    pass(1);
    out.shot = guards.at(1);
    // for the picture: from the side, and turned to it again once the ship has come to rest
    const { at: here, up } = guards.posts[2],
      side = up.clone().set(0.3, 0.5, 0.8).cross(up).normalize();
    stand(here.clone().addScaledVector(up, 70).addScaledVector(side, 230), here);
    pass(1.6);
    stand(s.pos.clone(), here);
    pass(0.3);
    return out;
  });
  check(say(r.n) === '[3,2,3,2,3,2,3]' && r.back === 1, 'two or three keep each crystal about the worlds, and one group is on the whale ' + say(r));
  check(r.fights.every(n => n > 0 && n < 6), 'they go for whoever comes near, one at a time');
  check(r.seen >= 3 && say(r.after) === '[0,2,3,2,3,2,3]' && r.shot === 1, 'they go with their crystal, and those that are shot stay gone ' + say(r));
  await page.evaluate(() => (game.draw(), game.draw()));
  await shot(page, 'hunt-guards');

  // what it does to whoever rides it ends as its last crystal goes, though it was under way
  r = await page.evaluate(() => {
    const L = hunting(),
      { hunt, guards } = L,
      c = hunt.marks[3],
      [up] = sides(c),
      hurt = hunt.onHurt,
      out = { hits: 0 };
    stand(c.pos.clone().addScaledVector(up, 90), c.pos);
    pass(12, () => hunt.walls.some(w => w.on));
    pass(0.6);
    out.walls = hunt.walls.filter(w => w.on).length;
    out.rings = hunt.mends.list.filter(m => m.stone.visible).length;
    hunt.onHurt = () => out.hits++;
    for (const m of hunt.marks) {
      m.alive = true;
      L.struck(m, 999, 'shot');
    }
    pass(0.8);
    out.then = [hunt.walls.filter(w => w.on || w.mesh.visible).length, hunt.mends.list.filter(m => m.stone.visible).length, guards.marks.filter(m => m.alive).length, L.stage];
    pass(6);
    hunt.onHurt = hurt;
    return out;
  });
  check(r.walls > 0 && r.rings === 8 && say(r.then) === '[0,0,0,"gulp"]' && !r.hits, 'its waves, its rings and what kept its crystals are gone before it eats the world ' + say(r));

  // drawn in and blown out, with everything held that would make a ship fly
  r = await page.evaluate(() => {
    const L = hunting(),
      { feast } = L.deep,
      s = game.skiff,
      out = {};
    for (const m of L.hunt.marks) {
      m.alive = true;
      L.struck(m, 999, 'shot');
    }
    pass(80, () => feast.pull > 0);
    const held = until => {
      const o = { boost: 0, fly: 0, tricks: s.tricks };
      pass(0.7, until);
      hands = { ...hands, throttle: 1, boost: true };
      o.secs = pass(14, k => {
        o.boost += +s.boosting;
        if (L.stage === 'gulp') o.fly = Math.max(o.fly, s.fwd);
        if (k === 20) o.trick = s.trick(1, game.inp);
        return until();
      });
      hands = { ...hands, throttle: 0, boost: false };
      return o;
    };
    out.gulp = held(() => L.stage === 'belly');
    pass(0.5);
    out.free = !s.swept;
    // the first time out wins a ship, which is flown a moment later. Ships are not all as fast, so that is over before they are compared
    L.out();
    out.won = pass(14, () => L.stage === 'free') > 0;
    pass(3);
    // forward, back or neither: it is out as soon
    out.race = [1, 0, -1].map(k => {
      L.out();
      pass(0.05);
      hands = { ...hands, throttle: k, boost: k > 0 };
      const secs = pass(14, () => L.stage === 'free');
      hands = { ...hands, throttle: 0, boost: false };
      return +secs.toFixed(2);
    });
    pass(0.1);
    hands = { ...hands, throttle: 1 };
    pass(1);
    out.again = [s.swept, Math.round(s.fwd)];
    hands = { ...hands, throttle: 0 };
    return out;
  });
  check(r.gulp.secs > 0 && !r.gulp.boost && r.gulp.fly < 90 && r.gulp.trick === false && r.free, 'drawn in, a ship neither flies nor boosts, and inside it does again ' + say(r));
  check(r.won && r.race.every(t => t > 0 && Math.abs(t - r.race[1]) < 0.15), 'blown out, it gets to the moon as soon whatever is held');
  check(!r.again[0] && r.again[1] > 20, 'and flies by itself once it is there');

  await run(page, 1);
  check(errors.length === 0, 'no errors: ' + errors.slice(0, 3).join(' | '));
  await page.context().close();
};
