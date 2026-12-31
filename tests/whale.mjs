/* The Void Whale: that its last crystal has it eat a world and then the ship, that a save comes back inside it, that the way out leads to the free world, and
   that there the world it ate is gone for good, with islands in its place and a piece of the mirror under one of them. */
import { check, openGame, reopen, run, shot } from './lib.mjs';

const SAVE = JSON.stringify({ all: false, first: 'interceptor', had: ['interceptor', 'dragonfly'], beaten: ['skyhenge', 'sandhenge'] });

export default async ({ browser, url }) => {
  const { page, errors } = await openGame(browser, url, { w: 640, h: 360, seed: 7, before: `localStorage.getItem('skyhenge-levels') ?? localStorage.setItem('skyhenge-levels', '${SAVE}')` });
  const tools = async () => {
      await page.evaluate(() => game.fetch('starhenge'));
      await page.evaluate(() => {
        window.land = () => game.lands.starhenge;
        window.pass = (secs, until) => {
          for (let i = 0; i < secs * 60; i++) {
            if (until?.()) return i / 60;
            game.tick(1 / 60);
          }
          return until ? -1 : secs;
        };
        /** Looks at a spot, no faster than a thumb turns the view, and flies there. */
        window.toward = to => {
          const { rig } = game,
            a = rig.angles(to.clone()),
            cap = x => Math.max(-0.04, Math.min(0.04, x));
          rig.yaw += cap(Math.atan2(Math.sin(a.yaw - rig.yaw), Math.cos(a.yaw - rig.yaw)));
          rig.pitch += cap(a.pitch - rig.pitch);
          game.keys.add('KeyW');
        };
        window.now = () => {
          const L = land(),
            { feast, wreck, worlds } = L.deep;
          return { stage: L.stage, world: worlds[1].root.visible, gone: feast.gone, isles: wreck.root.visible, piece: L.piece.there, stuck: game.skiff.dead, place: JSON.parse(localStorage.getItem('skyhenge-place') ?? 'null'), beaten: game.progress.done('starhenge'), shadow: game.progress.has('phantom') };
        };
        game.skiff.damage = () => false;
      });
    },
    say = o => JSON.stringify(o);
  await tools();

  const ways = await page.evaluate(() => {
    const { progress } = game,
      was = progress.won,
      out = {};
    for (const [name, o] of [['titan', { beaten: ['skyhenge'], had: ['interceptor'] }], ['desert', {}], ['old', { had: ['interceptor', 'phantom'] }]]) {
      progress.won = { ...was, ...o };
      game.goHome();
      out[name] = [game.home.doors.find(d => d.id === 'starhenge').open, progress.has('phantom')].join();
    }
    progress.won = was;
    return out;
  });
  check(ways.titan === 'false,false' && ways.desert === 'true,false', 'its portal at home opens once the desert is free, and the Shadow is still to be won ' + say(ways));
  check(ways.old === 'true,true', 'a save that had the Shadow keeps it');

  // the crystals: one light for each, all of them lit to begin with, and one good pass at the pace a ship has out here breaks one
  let r = await page.evaluate(() => {
    game.go('starhenge');
    pass(2);
    const { hunt, deep } = land(),
      s = game.skiff,
      V = s.pos.constructor,
      lights = () => ['.live', '.pip'].map(q => document.querySelectorAll(`#bossPips ${q}`).length).join(),
      merge = game.touch.merge.bind(game.touch);
    hunt.begun = true;
    hunt.onStart();
    pass(0.1);
    const out = { before: lights(), left: [], had: game.shop.runes };
    game.touch.merge = (i, dt) => (merge(i, dt), Object.assign(i, { fire: true, throttle: 1 }));
    // three that hang in space, and one that the whale carries
    for (const [m, up] of [[1, hunt.lairs[0].up], [5, hunt.lairs[3].up], [8, hunt.lairs[5].up], [3, null]]) {
      const c = hunt.marks[m],
        off = (up ?? c.pos.clone().sub(deep.whale.at)).clone().normalize(),
        side = new V(0.3, 0.5, 0.8).cross(off).normalize();
      s.pos.copy(c.pos).addScaledVector(off, 220).addScaledVector(side, 520);
      s.vel.set(0, 0, 0);
      deep.orbit.tilt.identity();
      deep.orbit.back.identity();
      const a = game.rig.angles(c.pos.clone());
      game.rig.yaw = game.inp.yaw = a.yaw;
      game.rig.pitch = game.inp.pitch = a.pitch;
      game.rig.snap = true;
      pass(9, () => (toward(c.pos), c.hp <= 0));
      out.left.push(c.hp);
    }
    pass(0.1);
    out.paid = game.shop.runes - out.had;
    out.after = lights();
    game.keys.clear();
    game.touch.merge = merge;
    game.goHome();
    return out;
  });
  check(r.before === '9,9' && r.after === '5,9', 'nine crystals are nine lights, and each one broken puts one out ' + say(r));
  check(r.left.every(hp => hp <= 0), 'one pass at full speed is enough to break one');
  check(r.paid >= 16, 'and each of them pays ' + r.paid);

  r = await page.evaluate(() => {
    game.go('starhenge');
    pass(2);
    const { hunt, deep } = land(),
      { whale } = deep,
      { body } = whale,
      s = game.skiff,
      V = s.pos.constructor,
      Q = s.root.quaternion.constructor,
      n = { off: new V() },
      at = new V(),
      { position, pos1, pos2, how } = body.root.children[0].geometry.attributes,
      out = { bare: 0, deepest: -1e9, lens: -1e9, ways: 0 };
    // every point of its skin from the navel to the chin, laid out as it is drawn, is on what a ship is stopped by or inside that
    for (const g of [0.05, 0.14]) {
      body.gape = g;
      const k = [(g - 0.5) * (g - 1) * 2, -4 * g * (g - 1), g * (g - 0.5) * 2],
        of = (i, q) => position.array[i * 3 + q] * k[0] + pos1.array[i * 3 + q] * k[1] + pos2.array[i * 3 + q] * k[2];
      for (let i = 0; i < how.count; i++) {
        if (how.getY(i) > 0.5 || Math.abs(how.getZ(i)) > 0.5 || of(i, 2) < -900) continue;
        body.place(of(i, 2), of(i, 0), of(i, 1), at);
        out.bare = Math.min(out.bare, whale.near(at, n).deep);
      }
    }
    // and a ship flown at it from ahead, from under its throat and from one side stays out, and so does the lens
    hunt.begun = true;
    hunt.onStart();
    s.damage = () => false;
    for (const [way, z, y] of [[[0, 0, 1], 2200, 0], [[0, -0.4, 1], 1900, -140], [[0, -1, 0.1], 860, -280], [[0.7, -0.3, 0.6], 1500, -140]]) {
      const q = new Q(),
        to = body.place(z, 0, y, new V(), q),
        d = new V(...way).normalize().applyQuaternion(q);
      s.pos.copy(to).addScaledVector(d, 900);
      s.vel.copy(d).multiplyScalar(-200);
      deep.orbit.begin();
      const a = game.rig.angles(to);
      game.rig.yaw = game.inp.yaw = a.yaw;
      game.rig.pitch = game.inp.pitch = a.pitch;
      game.rig.snap = true;
      let touched = false;
      pass(11, () => {
        if (!touched) toward(body.place(z, 0, y, at));
        game.keys.add('KeyW');
        const { deep: far } = whale.near(s.pos, n);
        touched ||= far > -6;
        out.deepest = Math.max(out.deepest, far);
        out.lens = Math.max(out.lens, whale.near(game.camera.position, n).deep);
        return false;
      });
      out.ways += +touched;
    }
    game.keys.clear();
    const { glare } = deep.sun;
    out.sun = glare.material.depthTest;
    game.goHome();
    return out;
  });
  check(r.bare > -40, `what stops a ship reaches as far out as the skin that is drawn, jaw and throat too (${r.bare.toFixed(0)} m)`);
  check(r.ways === 4 && r.deepest < 1 && r.lens < 1, 'no ship gets inside it, from ahead, from below or from the side ' + say(r));
  check(r.sun, 'what stands before the sun hides its glare');

  r = await page.evaluate(() => {
    game.go('starhenge');
    pass(2);
    const L = land();
    L.hunt.begun = true;
    pass(0.2);
    return { start: now(), some: L.reached() };
  });
  check(r.start.stage === 'hunt' && r.start.world && !r.start.isles && !r.start.piece && !r.some, 'the hunt has both worlds, no islands and no piece of the mirror, and keeps no place ' + say(r.start));
  // the swallowing, from between the two worlds, from round the back of the great one, and from down on the world that it eats: the whale swims all of it, a step a frame, and
  // whatever draws the ship has been seen to
  for (const where of ['on', 'behind', 'between']) {
    r = await page.evaluate(where => {
      game.go('starhenge');
      pass(2);
      const L = land(),
        { feast, whale, orbit } = L.deep,
        { skiff: s, camera } = game,
        [G, C] = orbit.orbs,
        V = s.pos.constructor;
      L.hunt.begun = true;
      const home = feast.home.clone(),
        out = home.clone().sub(G.at).normalize(),
        side = new V(0, 1, 0).cross(out).normalize(),
        at = where === 'on' ? home.clone().addScaledVector(side, C.R + 40) : G.at.clone().addScaledVector(out, where === 'behind' ? -G.R - 200 : G.R + 500);
      L.place(at, where === 'on' ? new V(0, 1, 0) : home.clone().sub(at), 1);
      pass(6); // down to the height a ship hangs at
      for (const m of L.hunt.marks) {
        m.alive = true;
        L.struck(m, 999, 'shot');
      }
      const was = new V(),
        ship = new V(),
        vel = new V(),
        p = new V(),
        o = { step: 0, unseen: 0, blocked: false, with: false, deep: 1e9 };
      o.secs = pass(80, () => {
        if (L.stage === 'belly') return true;
        if (L.stage === 'gulp' && was.lengthSq()) {
          o.step = Math.max(o.step, whale.at.distanceTo(was));
          // what moved it besides its own speed
          const own = p.copy(s.pos).sub(ship).multiplyScalar(60).sub(vel).length();
          if (L.at > 0.5 && feast.torn < 0 && !feast.eaten) o.unseen = Math.max(o.unseen, own);
          if (feast.pull && !o.pulled) {
            o.pulled = true;
            o.with = feast.taken && !feast.coming;
            whale.throat(p);
            const ray = p.clone().sub(s.pos),
              k = Math.max(0, Math.min(1, G.at.clone().sub(s.pos).dot(ray) / ray.lengthSq()));
            o.blocked = ray.multiplyScalar(k).add(s.pos).distanceTo(G.at) < G.R;
            p.project(camera);
            o.inView = p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1;
            o.gape = whale.body.gape;
            o.dust = feast.dust.visible && feast.stones.visible;
          }
          if (!feast.pull) for (let b = 6; b < 20; b++) o.deep = Math.min(o.deep, whale.body.bones[b].distanceTo(G.at) - G.R);
        }
        was.copy(whale.at);
        ship.copy(s.pos);
        vel.copy(s.vel);
        return false;
      });
      const end = now(),
        kept = L.reached();
      // and in there it has let go
      pass(0.1);
      ship.copy(s.pos);
      pass(1, () => {
        o.held = Math.max(o.held ?? 0, s.pos.distanceTo(ship) * 60);
        ship.copy(s.pos);
        return false;
      });
      return { ...o, end, kept };
    }, where);
    const { end, kept, ...rest } = r;
    check(r.secs > 10 && r.secs < 60 && end.stage === 'belly', `${where}: when the last crystal has gone it eats a world and comes for the ship ` + say(rest));
    check(r.step < 25 && r.deep > 250, `${where}: it swims all the way, and not through the great world`);
    check(r.held < 130, `${where}: inside it nothing pulls the ship any more (${r.held.toFixed(0)} m/s)`);
    check(r.unseen < 25, `${where}: nothing moves the ship while there is nothing to see`);
    check(where === 'on' ? r.with : !r.with && !r.blocked && r.inView && r.gape > 0.5 && r.dust, where === 'on' ? 'whoever is down on that world goes with it' : `${where}: it draws the ship in with its mouth open and in full view, and dust and stones too`);
  }
  check(r.kept?.at === 'belly', 'whoever has been swallowed has a place kept');
  await run(page, 20);
  await shot(page, 'whale-inside');

  await reopen(page);
  await run(page, 2);
  await page.click('#tap');
  const says = await page.evaluate(() => document.getElementById('goOnSay').textContent);
  await page.click('#goOn');
  r = await page.evaluate(async () => {
    let been = false,
      worst = 0;
    for (let i = 0; i < 3000 && !(been && !game.passage.on); i++) {
      const t = performance.now();
      game.tick(1 / 60);
      worst = Math.max(worst, performance.now() - t);
      been ||= game.passage.on;
      if (i % 10 === 9) await new Promise(r => setTimeout(r)); // the world's file has to come in
    }
    return { been, worst: Math.round(worst), stage: game.lands.starhenge?.stage, at: game.stage, beaten: game.progress.done('starhenge') };
  });
  r.says = says;
  await tools();
  check(r.been && r.stage === 'belly' && !r.beaten, 'a save goes on inside the whale, through its portal at home ' + say(r));

  r = await page.evaluate(() => {
    const L = land();
    L.out();
    // up out of its blowhole: the ship begins under its skin, comes through the hole and nowhere else, and the top of its head faces the way it goes
    const { whale } = L.deep,
      s = game.skiff,
      V = s.pos.constructor,
      n = { off: new V() },
      hole = { deep: whale.near(s.pos, n).deep, off: 0, lens: 0 },
      rest = p => {
        const q = p.clone().sub(L.hole),
          up = new V(0, 1, 0).applyQuaternion(whale.body.ways[n.bone]);
        return Math.sqrt(Math.max(0, q.lengthSq() - q.dot(up) ** 2));
      };
    pass(1, () => {
      if (whale.near(s.pos, n).deep > 0) hole.off = Math.max(hole.off, rest(s.pos));
      if (whale.near(game.camera.position, n).deep > 0) hole.lens = Math.max(hole.lens, rest(game.camera.position));
      return false;
    });
    hole.out = whale.near(s.pos, n).deep;
    hole.faces = n.off.dot(s.pos.clone().sub(L.hole).normalize());
    const race = now(),
      back = L.reached()?.at,
      had = game.shop.runes;
    const secs = pass(12, () => L.stage === 'free'),
      moon = game.skiff.pos.distanceTo(L.deep.orbit.orbs[2].at),
      paid = game.shop.runes - had;
    pass(3);
    // nothing of the void is left on any part of it, from its chin to the tips of its fins and tail
    const { position } = whale.body.root.children[0].geometry.attributes,
      { bare } = whale.body,
      holds = whale.body.own.uHold.value;
    let crust = 0;
    for (let i = 0; i < position.count; i++) {
      const p = new V().fromBufferAttribute(position, i);
      if (!holds.some((h, k) => bare[k] - 250 > p.distanceTo(new V(h.x, h.y, h.z)))) crust++;
    }
    return { hole, crust, race, back, secs, moon, paid, end: now(), state: game.state, left: L.reached() };
  });
  check(r.crust === 0 && r.crust !== undefined, `nothing of the void's crust is left on it once it is free (${r.crust} points)`);
  check(r.paid === 40, 'the whale pays as it is set free ' + r.paid);
  check(r.hole.deep > 40 && r.hole.off < 45 && r.hole.lens < 60 && r.hole.out < -100 && r.hole.faces > 0.9, 'the ship comes up through its blowhole, which faces the way it goes ' + say(r.hole));
  check(r.race.stage === 'race' && r.back === 'belly' && !r.race.world, 'out of the top of its head, and the world it ate is gone ' + say(r.race));
  check(r.end.stage === 'free' && r.end.beaten && !r.left && !r.end.world && r.end.isles && r.end.piece && r.end.shadow && !r.race.shadow && r.state === 'PLAYING', 'a few seconds on the world is free and the Shadow won, with islands where the other one stood, and flying goes on ' + say(r.end));

  check(r.secs >= 0 && r.moon < 500 && !r.race.stuck, `the ship is thrown to the moon, past the islands ${say([r.secs, r.moon])}`);

  // up into the hollow island from below, from all round. By now it is the Shadow that is flown, which slides wide of where it is steered, and this is about
  // the way in and not the ship
  check(await page.evaluate(() => game.ship === 'phantom'), 'the ship this world wins is flown from there on');
  r = await page.evaluate(() => {
    game.pick('interceptor', true);
    const L = land(),
      { wreck } = L.deep,
      s = game.skiff,
      V = s.pos.constructor,
      took = L.piece.onTake,
      out = [];
    L.piece.onTake = () => {};
    for (let i = 0; i < 9; i++) {
      const a = (i / 8) * Math.PI * 2,
        way = i === 8 ? new V(0.02, 1, 0) : new V(0.45 * Math.cos(a), 0.9, 0.45 * Math.sin(a)).normalize(),
        from = wreck.room.clone().addScaledVector(way, -170);
      L.hang(true);
      L.place(from, way, 1, from.clone().sub(new V(0, 0, 1).cross(way)));
      let bump = 0,
        least = 999;
      const t = pass(7, () => (toward(wreck.room), (bump += +!!wreck.solid(s.pos)), (least = Math.min(least, s.pos.distanceTo(wreck.room))), L.piece.t >= 0));
      out.push(t < 0 ? 'missed by ' + Math.round(least) : bump ? 'bumped' : 'in');
    }
    // and out again
    L.piece.onTake = took;
    L.hang(true);
    const under = wreck.room.clone().addScaledVector(new V(0, 1, 0), -120);
    L.place(under, new V(0.02, 1, 0), 1, under.clone().sub(new V(1, 0, 0)));
    pass(7, () => (toward(wreck.room), L.piece.t >= 0));
    const pieces = [...game.progress.pieces];
    game.keys.delete('KeyW');
    pass(6);
    return { out, pieces, dead: s.dead, lit: L.piece.group.visible };
  });
  check(r.out.filter(o => o === 'in').length >= 6 && r.out[8] === 'in', 'the piece is reached from below, and from most sides of that ' + r.out.join());
  check(r.pieces.join() === 'starhenge' && !r.dead && !r.lit, 'it is taken once and kept ' + say(r));

  await reopen(page);
  await tools();
  r = await page.evaluate(() => {
    game.go('starhenge');
    pass(2);
    const back = now(),
      L = land(),
      { wreck, feast } = L.deep;
    const solid = !!wreck.solid(wreck.isles[1].group.position.clone());
    // in through its mouth, and it is all there to do again
    const { throat } = L.deep.whale;
    L.cover(0, 0, 0, 0.1, () => {});
    pass(1);
    L.deep.feast.clear();
    game.goHome();
    pass(1);
    return { back, solid, home: game.stage, gone: feast.gone, throat: !!throat };
  });
  check(r.back.stage === 'free' && !r.back.world && r.back.isles && !r.back.piece && r.back.beaten, 'whoever comes back finds it free, the world still gone, and no second piece ' + say(r.back));
  check(r.home === 'home', 'and home is there to go back to');
  check(!errors.length, 'no errors ' + errors.slice(0, 3).join(' | '));
};
