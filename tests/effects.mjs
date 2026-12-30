/* Pictures of every attack and ability, and of the lava's burn, in black and white, for the rule that no two may look alike.
   Nothing here can judge that for you: open shots/effects-*.png and compare them. If two can only be told apart in colour,
   they are the same effect. The pictures are staged close to the lens and slowed down so the shapes can be seen. */
import { check, openGame, run, shot } from './lib.mjs';

const SHIPS = ['interceptor', 'vanguard', 'phantom', 'orrery', 'dragonfly', 'needle', 'shard'];
// a point `d` metres ahead of the lens, `s` to the right and `u` up
const AT = `(d, s, u) => { const F = game.rig.sight(), e = game.rig.eye.clone(); return e.addScaledVector(F, d).add({ x: F.z * -s, y: u, z: F.x * s }); }`;

export default async ({ browser, url }) => {
  const { page, context, errors } = await openGame(browser, url, { w: 844, h: 390 });
  const fresh = async ship => {
    await page.evaluate(k => (game.toTitle(), game.pick(k)), ship);
    await page.waitForTimeout(30);
    await page.evaluate(() => {
      game.start();
      for (let i = 0; i < 40; i++) game.tick(1 / 60);
    });
    await page.waitForTimeout(30);
    await page.evaluate(() => {
      if (game.state === 'PAUSED') game.resume();
      const s = game.skiff;
      s.pos.y += 8;
      s.vel.set(0, 0, 0);
      game.rig.gaze(game.rig.yaw, 0.14);
      game.elapsed = 0; // enemies stay asleep
      document.documentElement.style.filter = 'grayscale(1)';
    });
    await run(page, 30);
  };

  // every enemy shot in a row, drifting across the view
  await fresh('dragonfly');
  await page.evaluate(at => {
    const AT = eval(at),
      F = game.rig.sight();
    ['orb', 'needle', 'slug', 'fang', 'disc', 'shard', 'kit'].forEach((k, i) => {
      const from = AT(24, (i - 3) * 6.5 - 4, 5),
        aim = from.clone().add({ x: -F.z, y: 0, z: F.x }).addScaledVector(F, -0.5);
      game.drones.launch(from, aim, null, 0, k).v.multiplyScalar(0.12);
    });
  }, AT);
  await run(page, 50);
  await shot(page, 'effects-enemy-shots');

  for (const ship of SHIPS) {
    await fresh(ship);
    const gun = await page.evaluate(() => game.skiff.st.gun);
    if (gun === 'pulse' || gun === 'scatter' || gun === 'sting' || gun === 'stitch') {
      await page.evaluate(at => {
        const AT = eval(at),
          F = game.rig.sight();
        for (let i = 0; i < 5; i++) game.bolts.fire(AT(13, (i - 2) * 2.4, 3), F.clone().set(-F.z, 0.15, F.x).normalize(), 0, null, game.skiff.st, false);
        for (const b of game.bolts.pool.items) b.v.multiplyScalar(0.004);
      }, AT);
      await run(page, 3);
      await shot(page, `effects-${ship}-1-gun`);
      await page.evaluate(() => game.bolts.clear());
    } else if (gun === 'cut') {
      await page.evaluate(at => {
        const AT = eval(at);
        for (let i = 0; i < 5; i++) game.cuts.cut(game.skiff.muzzle[0], AT(22, (i - 2) * 4, 5), 1.5, game.camera.position);
      }, AT);
      await run(page, 2);
      await shot(page, `effects-${ship}-1-gun`);
    } else {
      // the ray and the beam are lines, so each is laid across the view
      await page.evaluate(
        ([at, gun]) => {
          const AT = eval(at),
            salvo = game.bay.salvo,
            from = AT(16, -9, 3),
            to = AT(16, 9, 4);
          if (gun === 'lance') return salvo.ray(from, to, 1);
          game.sear = () => {}; // or it goes out, because nobody is holding fire
          salvo.beam.from.copy(from);
          salvo.beam.to.copy(to);
          salvo.beam.heat = 0.6;
          salvo.beam.on = true;
        },
        [AT, gun],
      );
      await run(page, 5);
      await shot(page, `effects-${ship}-1-gun`);
      await run(page, 9);
      await shot(page, `effects-${ship}-1-gun-later`);
      await page.evaluate(() => {
        delete game.sear;
        game.bay.salvo.beam.on = false;
      });
    }
    // the Shard's bomb isn't thrown: it is there at once, from side to side
    if (await page.evaluate(() => game.skiff.st.bomb === 'split')) {
      await page.evaluate(() => (delete game.stepBombs, game.splitSky(game.rig.sight(), 0)));
      await run(page, 20);
      check(await page.evaluate(() => game.sky.t < 0.6), 'the Shard: its bomb cuts the sky and the picture');
      await shot(page, `effects-${ship}-2-bomb`);
      continue;
    }
    // the Needle's bomb is a row, so it is laid across the view from far enough off to see it whole
    const seam = await page.evaluate(() => game.skiff.st.bomb === 'seam');
    if (seam) {
      await page.evaluate(at => {
        delete game.stepBombs; // the last ship's was held still
        const AT = eval(at),
          F = game.rig.sight();
        game.bay.launch(AT(62, -46, 14), F.clone().set(-F.z, 0, F.x).addScaledVector(F, 0.25).normalize(), 0, null, 'seam');
      }, AT);
      await run(page, 40);
      await shot(page, `effects-${ship}-2-bomb`);
      for (let i = 0; i < 90 && (await page.evaluate(() => !game.bay.bombs.items.some(b => b.blown > 3))); i++) await run(page, 1);
      check(await page.evaluate(() => game.bay.bombs.items.some(b => b.blown > 3)), 'the Needle: its row of stitches goes off in turn');
      await shot(page, `effects-${ship}-4-burst`);
      await run(page, 9);
      await shot(page, `effects-${ship}-5-burst-later`);
    } else {
      // the bomb in flight, drifting across, then hanging if it is one that hangs
      await page.evaluate(at => {
        const AT = eval(at),
          F = game.rig.sight();
        game.bay.launch(AT(15, -3, 3), F.clone().set(-F.z, 0, F.x), 0, null, game.skiff.st.bomb);
        for (const b of game.bay.bombs.items) if (b.life > 0) (b.v.multiplyScalar(0.06), (b.age = 0.2));
        game.stepBombs = () => {}; // it stays where it is put
      }, AT);
      await run(page, 26);
      await shot(page, `effects-${ship}-2-bomb`);
      if (ship === 'phantom' || ship === 'orrery' || ship === 'shard') {
        await page.evaluate(() => {
          for (const b of game.bay.bombs.items) if (b.life > 0) ((b.well = b.kind === 'sun' ? 2.2 : 0.7), b.v.set(0, 0, 0));
        });
        await run(page, 12);
        await shot(page, `effects-${ship}-3-bomb-hanging`);
      }
      await page.evaluate(at => {
        const AT = eval(at);
        for (const b of game.bay.bombs.items) if (b.life > 0) (b.p.copy(AT(48, 0, 6)), (b.well = 0), game.explode(b));
      }, AT);
      await run(page, 4);
      await shot(page, `effects-${ship}-4-burst`);
      await run(page, 9);
      await shot(page, `effects-${ship}-5-burst-later`);
    }
    await run(page, 150);
    await page.evaluate(() => game.skiff.vel.addScaledVector(game.rig.sight(), 30));
    await run(page, 150);
    await page.evaluate(() => game.skiff.trick(1, { ...game.inp, steer: 1, throttle: 0, lift: 0.25 }));
    await run(page, 5);
    await shot(page, `effects-${ship}-6-space-move`);
    await run(page, 200);
    await page.evaluate(() => game.skiff.onBoost());
    await run(page, 4);
    await shot(page, `effects-${ship}-7-boost`);
  }
  // what the forge makes of the Arrow's, and what the freed bosses lend on another ship, as they are met in play
  for (const [id, hold, wait] of [['boom', 82, 8], ['ram-1', 60, 6], ['ram-2', 82, 10], ['ram-3', 110, 10], ['slip-1', 0, 25], ['slip-2', 150, 30], ['slip-3', 100, 14], ['fire', 0, 100], ['sting', 0, 28]]) {
    const lent = id === 'fire' || id === 'sting';
    await fresh(lent ? 'vanguard' : 'interceptor');
    await page.evaluate(([id, lent]) => {
      const g = game;
      const [way, level] = id.split('-');
      g.shop.runes = 9999;
      for (let i = 1; i <= level; i++) g.shop.take('interceptor', 'boost', way, i);
      if (lent) g.shop.lend(id), g.shop.carry(id);
      else {
        // the Dive needs open air
        g.checkpoint = { ship: g.ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'islands' };
        g.start(true);
        for (let i = 0; i < 30; i++) g.tick(1 / 60);
        g.skiff.pos.y += 62;
        g.skiff.settle();
      }
      g.fit();
      const F = g.rig.sight().clone();
      g.drones.list.slice(0, 3).forEach((d, i) => {
        if (!d.alive) d.reset(g.crystals.list[i]);
        d.sh = 0;
        d.hp = 200;
        d.pos.copy(g.skiff.pos).addScaledVector(F, 40 + i * 5);
        d.pos.x += (i - 1) * 13;
        d.pos.y += 6;
      });
      if (lent) g.usePower();
      if (id === 'slip-1') {
        const o = g.drones.orbs.claim();
        Object.assign(o, { life: 5, t: 0, back: false, passed: false, held: null });
        o.p.copy(g.skiff.pos).addScaledVector(F, 4);
        o.v.copy(F).multiplyScalar(-40);
        g.ways.missed(o);
      }
    }, [id, lent]);
    if (hold) {
      // a held Dive past the sound barrier, kept from running out or into anything
      await page.evaluate(() => game.keys.add('ShiftLeft'));
      for (let i = 0; i < hold; i += 10) {
        await page.evaluate(() => ((game.skiff.boost = 1), (game.skiff.safe = 9)));
        await run(page, 10);
      }
      await page.evaluate(id => {
        const s = game.skiff,
          F = game.rig.sight().clone();
        if (id.startsWith('slip')) game.keys.delete('ShiftLeft');
        game.drones.list.slice(0, 3).forEach((d, i) => (d.pos.copy(s.pos).addScaledVector(F, 60 + i * 5), (d.pos.x += (i - 1) * 13)));
        if (id === 'slip-2') game.rig.yaw += 2.6; // to look back at it
      }, id);
    }
    await run(page, wait);
    await shot(page, `effects-way-${id}`);
    await page.evaluate(() => {
      game.mouse = false;
      game.keys.clear();
      game.shop.arms.clear();
      game.fit();
      game.shop.carry(null);
    });
  }
  // the Spark's chain lightning: a strike, the thunderclap after it, and what the ways add
  for (const [name, list, wait] of [['bolt', [], 5], ['clap', [], 100], ['fork', ['fork'], 11], ['static', ['static'], 30], ['toll', ['toll'], 104], ['store', ['store'], 118]]) {
    await fresh('dragonfly');
    await page.evaluate(([list, wait]) => {
      const g = game,
        s = g.skiff;
      g.shop.runes = 9999;
      for (const id of list) for (const t of ['dart', 'chain', 'clap']) g.shop.choose('dragonfly', t, id);
      g.checkpoint = { ship: g.ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'islands' };
      g.start(true);
      for (let i = 0; i < 30; i++) g.tick(1 / 60);
      s.pos.y += 62;
      s.settle();
      const F = g.rig.sight().clone(),
        R = F.clone().set(-F.z, 0, F.x).normalize(),
        row = g.drones.list.slice(0, 4);
      row.forEach((d, i) => {
        if (!d.alive) d.reset(g.crystals.list[i]);
        d.sh = 0;
        d.hp = 200;
        d.pin = s.pos.clone().addScaledVector(F, 50 + (i % 2) * 14).addScaledVector(R, (i - 1.5) * 17);
      });
      const hold = n => {
        for (let i = 0; i < n; i++) {
          for (const d of row) d.pos.copy(d.pin);
          g.tick(1 / 60);
        }
      };
      hold(2);
      for (let i = 0; i < 3; i++) {
        s.rollCd = 0;
        s.trick(1, g.inp);
        hold(i < 2 ? 16 : wait);
      }
      if (list.includes('static')) (g.ways.chain.stung(row[1], 2), hold(1));
      if (list.includes('store')) (g.ways.chain.bombed(row[1].pos), hold(12));
    }, [list, wait]);
    await shot(page, `effects-way-${name}`);
    await page.evaluate(() => game.shop.ways.clear());
  }
  // the Shadow among enemies ahead of it: out of sight, beside its decoy, with enemies turned and with what it beat fighting for it
  for (const id of ['stalk', 'double', 'haunt', 'guard', 'wraith']) {
    await fresh('phantom');
    await page.evaluate(id => {
      const g = game,
        s = g.skiff;
      g.shop.runes = 9999;
      for (const t of ['hide', 'turn', 'rise']) g.shop.choose('phantom', t, id);
      g.checkpoint = { ship: g.ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'islands' };
      g.start(true);
      for (let i = 0; i < 30; i++) g.tick(1 / 60);
      s.pos.y += 62;
      s.settle();
      const F = g.rig.sight().clone(),
        R = F.clone().set(-F.z, 0, F.x).normalize(),
        row = g.drones.list.slice(0, 4);
      row.forEach((d, i) => {
        if (!d.alive) d.reset(g.crystals.list[i]);
        d.sh = 0;
        d.hp = 60;
        d.pin = s.pos.clone().addScaledVector(F, 34 + i * 7).addScaledVector(R, (i - 1.5) * 13);
      });
      const hold = n => {
        for (let i = 0; i < n; i++) {
          s.vel.multiplyScalar(0.9);
          s.safe = 9;
          for (const d of row) if (!d.turned) d.pos.copy(d.pin);
          g.tick(1 / 60);
        }
      };
      hold(1);
      if (id === 'haunt') for (const d of [row[1], row[2]]) g.ways.shades.take(d, 8, true);
      if (id === 'guard' || id === 'wraith') for (const d of [row[0], row[3]]) g.smite(d, d.pos.x, d.pos.y, d.pos.z, 0, 0, 99);
      if (id === 'double') {
        s.tricks = 1;
        s.rollCd = 0;
        s.trick(1, g.inp);
      }
      hold({ stalk: 135, double: 20, haunt: 75, guard: 105, wraith: 50 }[id]);
      if (id === 'guard' || id === 'double') {
        g.lock = row[1];
        g.lance(1);
        hold(4);
      }
    }, id);
    await run(page, 2);
    await shot(page, `effects-way-${id}`);
    await page.evaluate(() => game.shop.ways.clear());
  }
  // the lava: its heat from 8 m up, then a burn and what it leaves on the hull. Every run starts over the river
  await fresh('vanguard');
  const over = up => page.evaluate(up => ((game.skiff.pos.y = -128 + up), game.skiff.vel.set(0, 0, 0)), up);
  await over(8);
  await run(page, 70);
  await shot(page, 'effects-lava-1-heat');
  await over(4);
  await run(page, 5);
  await shot(page, 'effects-lava-2-burn');
  await run(page, 40);
  await shot(page, 'effects-lava-3-cooling');
  // the Sky Dragon's attacks, each caught in the act from a ship hovering over the great lake
  for (const [move, at] of [['breath', 2.1], ['lob', 1.6], ['lunge', 1], ['storm', 3]]) {
    await page.evaluate(
      ([move, at]) => {
        game.checkpoint = { ship: game.ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'keeper' };
        game.start(true);
        const k = game.keeper,
          s = game.skiff,
          wrap = a => Math.atan2(Math.sin(a), Math.cos(a)),
          step = () => {
            s.hull = s.st.hull;
            s.pos.set(-8, -100, 2);
            s.vel.set(0, 0, 0);
            const e = game.rig.eye,
              f = k.mouth,
              x = f.x - e.x,
              z = f.z - e.z;
            game.rig.gaze(-wrap(Math.atan2(-x, -z) - game.rig.yaw) * 0.3, (Math.atan2(Math.max(f.y, -112) - e.y, Math.hypot(x, z)) - 0.08 - game.rig.pitch) * 0.3);
            game.tick(1 / 60);
          };
        k.spot.set(-14, -128, -62);
        k.lay(-14, -188, -62, 0, 1, 0);
        k.plan = [move];
        for (let i = 0; i < 600 && k.move !== move; i++) step();
        for (let i = 0; i < at * 60; i++) step();
        game.draw();
      },
      [move, at],
    );
    await shot(page, `effects-dragon-${move}`);
  }
  // its head keeps up with its body: with the ship right over where it comes up, and behind it while it is stuck, its neck once turned over in a frame
  const whip = await page.evaluate(() => {
    const k = game.keeper,
      s = game.skiff,
      top = { rise: 0, leap: 0, mired: 0 },
      seen = [],
      turned = q => q.toArray().map(v => +v.toFixed(2));
    let fast = null;
    for (const plan of ['spit', 'leap']) {
      game.toTitle();
      game.checkpoint = { ship: game.ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'keeper' };
      game.start(true);
      s.pos.set(plan === 'leap' ? -172 : 20, -98, plan === 'leap' ? -148 : 206);
      const at = s.pos.clone();
      k.spot.set(plan === 'leap' ? -242 : 20, -128, plan === 'leap' ? -165 : 210);
      k.phase = 'fight';
      k.plan = [plan];
      k.lay(k.spot.x, -230, k.spot.z, 0, 1, 0);
      k.course.s = k.course.long;
      k.to('under');
      let last = null;
      for (let i = 0; i < 660; i++) {
        s.hull = s.st.hull;
        s.pos.copy(at);
        s.vel.set(0, 0, 0);
        game.tick(1 / 60);
        const head = k.mouth.clone().sub(k.pos);
        const v = last?.mode === k.mode && k.mode in top ? Math.round(head.distanceTo(last.head) * 60) : 0;
        if (v) top[k.mode] = Math.max(top[k.mode], v);
        last = { mode: k.mode, head };
        // it has been seen to happen once and not again, so the frames around the first time are kept to tell why
        seen.push([plan, i, k.mode, v, 'at', ...turned(k.pos), 'head', ...turned(head), 'looks', ...turned(k.gaze), 'chest', ...turned(k.k.turn), 'skull', ...turned(k.body.skullTurn)].join(' '));
        if (v >= 130) fast ??= seen.length;
      }
    }
    return { top, frames: fast ? seen.slice(Math.max(0, fast - 6), fast + 3) : [] };
  });
  check(Object.values(whip.top).every(v => v > 5 && v < 130), 'the Dragon\'s head never whips round, rising, leaping or stuck, in m/s: ' + [JSON.stringify(whip.top), ...whip.frames].join('\n    '));
  check(!errors.length, 'effects: every shot, bomb, Space move, boost and Dragon attack, and the lava, was set off with no errors ' + errors.join(' | '));
  await context.close();
};
