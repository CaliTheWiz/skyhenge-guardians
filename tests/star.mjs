/* Starhenge: rides the river, swings round a world and is thrown out of it, with thumbs, with the mouse and keys and with a controller,
   and checks that nobody is left with nothing to fly to, and that leaving puts everything back. */
import { check, controller, fingers, openGame, run, shot } from './lib.mjs';

/** How fast somebody who wants to stay on the way round would turn the view now, in radians a second. */
const want = page =>
  page.evaluate(() => {
    const { skiff: s, rig, lands } = game,
      { pikes, deep } = lands.starhenge,
      { loop, step } = pikes;
    let k = 0,
      best = Infinity;
    loop.forEach((q, i) => {
      const d = q.distanceToSquared(s.pos);
      if (d < best) [best, k] = [d, i];
    });
    const a = rig.angles(loop[(k + Math.max(6, Math.round(Math.max(90, s.speed * 0.7) / step))) % loop.length].clone()),
      way = x => Math.atan2(Math.sin(x), Math.cos(x)),
      cap = x => Math.max(-1.5, Math.min(1.5, x * 4)),
      t = (window.seen ??= { fast: 0, swung: 0, flung: 0, off: 0, near: new Set(), t: 0 });
    if (!t.flung) {
      const { onFling } = deep.orbit;
      t.flung = 0;
      deep.orbit.onFling = e => (t.flung++, onFling(e));
      t.flung = 1e-9;
    }
    t.fast = Math.max(t.fast, s.speed);
    t.swung = Math.max(t.swung, deep.orbit.swung);
    t.off = Math.max(t.off, Math.sqrt(best));
    if (deep.orbit.near) t.near.add(deep.orbit.near.R);
    return { x: cap(-way(a.yaw - rig.yaw)), y: cap(a.pitch - rig.pitch), on: game.state };
  });
const TURN = 2.7,
  RISE = 1.7,
  /** How far over the aiming stick has to be for that. */
  tilt = ({ x, y }) => [
    [x, TURN],
    [y, RISE],
  ].map(([v, most]) => Math.sign(v) * Math.min(1, Math.abs(v) / most) ** (1 / 1.6)),
  tick = (page, n) =>
    page.evaluate(n => {
      for (let i = 0; i < n; i++) {
        game.pad.poll(1 / 60);
        if (game.state === 'PLAYING') game.tick(1 / 60);
      }
      game.touch.sync();
    }, n);

const lap = async (page, name, hand, secs = 32) => {
  await page.evaluate(() => {
    game.go('starhenge');
    const s = game.skiff;
    s.damage = () => false; // how well somebody dodges is not what this is about
    delete window.seen;
  });
  for (let f = 0; f < secs * 60; f += 5) {
    const w = await want(page);
    if (w.on !== 'PLAYING') break;
    await hand(w);
    await tick(page, 5);
    if (f === 60 * 9 || f === 60 * 19) {
      await page.evaluate(() => game.draw());
      await shot(page, `star-${name.replace(/\W+/g, '-')}-${f / 60}`);
    }
  }
  const r = await page.evaluate(() => ({ ...window.seen, near: [...window.seen.near], flung: Math.round(window.seen.flung), state: game.state, own: game.skiff.st.cruise }));
  check(r.state === 'PLAYING' && r.near.includes(820) && r.flung >= 1, `${name}: rides to the great world, swings round and is thrown out ${JSON.stringify(r)}`);
  check(r.fast > r.own * 2.2, `${name}: far faster than the ship goes of itself, ${r.fast.toFixed(0)} against ${r.own}`);
};

export default async ({ browser, url }) => {
  const open = async o => {
    const all = await openGame(browser, url, { seed: 3, ...o });
    await all.page.evaluate(() => game.fetch('starhenge'));
    return all;
  };
  await Promise.all([
    ...[
      ['sideways', 844, 390, 92, 298],
      ['upright', 390, 844, 84, 712],
    ].map(async ([name, w, h, x, y]) => {
      const { page, context, errors } = await open({ w, h, phone: true }),
        t = await fingers(page);
      let fire = null;
      await lap(page, `thumbs ${name}`, async v => {
        if (!fire) {
          fire = await page.evaluate(() => {
            const r = document.getElementById('btnFire').getBoundingClientRect();
            return [r.x + r.width / 2, r.y + r.height / 2];
          });
          await t('touchStart', [[1, x, y]]);
          await t('touchStart', [[1, x, y], [2, ...fire]]);
        }
        const [a, b] = tilt(v);
        await t('touchMove', [[1, x, y - 56], [2, fire[0] + a * 58, fire[1] - b * 58]]);
      });
      check(!errors.length, `no errors ${name} ${errors.slice(0, 2)}`);
      await context.close();
    }),
    (async () => {
      const { page, context, errors } = await open({ w: 640, h: 360 });
      let going = false;
      await lap(page, 'mouse and W', async v => {
        if (!going) await page.keyboard.down('w');
        going = true;
        await page.evaluate(({ x, y }) => {
        const r = game.rig, was = r.yaw, k = 1e-3;
        // what one step of the mouse turns, and then as many as it takes
        r.gaze(k, 0);
        const one = Math.atan2(Math.sin(was - r.yaw), Math.cos(was - r.yaw)) / k || 1;
        r.gaze(-k, 0);
        r.gaze((x * 5) / 60 / one, (y * 5) / 60 / one);
        }, v);
      });
      await page.keyboard.up('w');
      const pad = await controller(page);
      await lap(page, 'controller', v => {
        const [a, b] = tilt(v);
        return pad({ l: [0, -1], r: [a, -b] });
      });
      await pad(null);
      // what gives way to a ship, and what hides in the sun
      const found = await page.evaluate(() => {
        game.go('starhenge');
        const s = game.skiff,
          { deep } = game.lands.starhenge,
          { sun, orbit, airs } = deep,
          V = s.pos.constructor,
          out = {};
        s.damage = () => false;
        game.locker.has = () => false;
        sun.clear(true);
        const put = (at, to, fast) => {
          s.pos.copy(at);
          s.vel.subVectors(to, at).setLength(fast);
          orbit.begin();
          const a = game.rig.angles(to);
          game.rig.yaw = game.inp.yaw = a.yaw;
          game.rig.pitch = game.inp.pitch = a.pitch;
        };
        const l = deep.lumps.find(q => q.loose && q.r > 2 && orbit.orbs.every(o => q.at.distanceTo(o.at) > o.R + 420)),
          home = l.at.clone();
        put(home.clone().add(new V(9, 0, 0)), home, 70);
        for (let i = 0; i < 60; i++) game.tick(1 / 60);
        out.knocked = l.at.distanceTo(home);
        const way = new V(-0.52, 0.27, -0.81).normalize(),
          from = orbit.orbs[0].at.clone().addScaledVector(way, 1500);
        put(from, from.clone().addScaledVector(way, 100), 80);
        out.hidden = !sun.root.visible;
        const seen = [];
        let was = [],
          jump = 0,
          grown = 0,
          slow = 1;
        for (let i = 0; i < 60 * 40 && sun.off > 90; i++) {
          const a = game.rig.angles(sun.set ? sun.heart : s.pos.clone().addScaledVector(way, 300)),
            to = x => Math.max(-0.03, Math.min(0.03, Math.atan2(Math.sin(x), Math.cos(x)) * 0.1));
          game.rig.gaze(-to(a.yaw - game.rig.yaw), to(a.pitch - game.rig.pitch));
          game.keys.add('KeyW');
          game.tick(1 / 60);
          if (sun.root.visible && !seen.length) seen.push(Math.round(sun.off));
          const now = [sun.near.value, sun.glare.visible ? sun.glare.material.uniforms.uK.value : 0, s.speed / 100];
          if (i > 60) jump = Math.max(jump, ...now.map((x, j) => Math.abs(x - was[j])));
          if (i > 60 && i % 60 === 0) slow = Math.min(slow, sun.near.value - grown);
          if (i % 60 === 0) grown = sun.near.value;
          was = now;
        }
        Object.assign(out, { jump: +jump.toFixed(4), slow: +slow.toFixed(4) });
        game.keys.delete('KeyW');
        Object.assign(out, { seen: seen[0], off: Math.round(sun.off), sign: game.lands.starhenge.sign(), sight: sun.marks.filter(m => m.alive).length });
        // its cage holds until the whale is free
        for (const m of sun.marks) game.lands.starhenge.struck(m, 99, 'shot');
        out.holds = sun.marks.filter(m => m.alive).length;
        game.lands.starhenge.freed = true;
        for (const m of sun.marks) game.lands.starhenge.struck(m, 99, 'shot');
        const earned = [];
        for (const l of ['skyhenge', 'sandhenge', 'starhenge']) game.progress.beat(l); // or there would be no ship for it
        delete game.locker.has; // and the real one again
        const earn = game.locker.earn.bind(game.locker);
        game.locker.earn = (k, by) => earn(k, by) && !!earned.push(k); // the real one: it takes no skin that is won some other way
        const stay = sun.heart.clone().addScaledVector(way, -260); // clear of its way round
        const round = [];
        for (let i = 0; i < 60 * 26; i++) {
          s.pos.copy(stay);
          s.vel.set(0, 0, 0);
          game.tick(1 / 60);
          if (i > 60 * 9 && i % 60 === 0) round.push(sun.hull.group.position.distanceTo(sun.heart));
        }
        Object.assign(out, { early: earned.length, round: [Math.min(...round), Math.max(...round)].map(Math.round) });
        const flyer = sun.hull.group;
        s.pos.copy(flyer.position).add(new V(0, 14, 0));
        s.vel.set(0, 0, -50);
        let step = 0,
          out2 = 0;
        const last = new V(),
          own = () => flyer.position.clone().sub(s.view),
          big = flyer.scale.x,
          beat = new Set();
        game.tick(1 / 60);
        out.won = earned.length;
        last.copy(own());
        for (let i = 0; i < 60 * 6 && sun.joining.on; i++) {
          game.tick(1 / 60);
          if (!sun.joining.on) break;
          const now = own();
          step = Math.max(step, now.distanceTo(last));
          last.copy(now);
          // how much of the way round is in the picture, on whatever screen this is
          const p = flyer.position.clone().project(game.camera);
          if (Math.abs(p.x) > 1.05 || Math.abs(p.y) > 1.05 || p.z > 1) out2++;
          out.small = flyer.scale.x / big;
          out.secs = i / 60;
          flyer.traverse(o => o.type === 'Group' && beat.add(Math.round(o.rotation.z * 20)));
        }
        out.rocked = s.rocked;
        Object.assign(out, { hidden2: +(out2 / 60).toFixed(2), beat: beat.size });
        for (let i = 0; i < 90; i++) game.tick(1 / 60);
        return { ...out, earned, step: +step.toFixed(2), back: !flyer.visible && !sun.joining.ribbons.some(r => r.mesh.visible) && s.rocked < 0.05, now: `${game.ship} ${game.skinOn}`, clouds: !!airs.chart.map };
      });
      check(found.knocked > 5, 'a small rock is knocked away ' + JSON.stringify(found));
      check(found.sight && found.holds === found.sight, 'its cage holds until the world is free ' + found.holds + ' of ' + found.sight);
      check(found.hidden && found.seen > 900 && found.off <= 90 && !found.sign, 'the rock in the sun shows only to whoever flies right into it');
      check(found.jump < 0.02 && found.slow > 0.005, 'the sun grows all the way in, without a wait or a jump');
      check(found.sight === 4 && !found.early && found.round[0] > 90 && found.round[1] < 140, 'its cage breaks, and the creature flies round the island and waits');
      check(found.won === 1 && found.earned.join() === 'phantom' && found.now === 'phantom relic', 'whoever flies up to it wins it at once, and flies it from the moment it is in ' + JSON.stringify([found.now, found.won, found.earned]));
      check(found.secs > 3 && found.step < 3 && found.beat > 15 && found.hidden2 < 0.6 && found.small < 0.15 && found.rocked > 0.5 && found.back, 'it winds round the ship in full view with its wings beating, never jumps, dives in, and the ship takes the blow');
      check(found.clouds, 'the clouds can be felt');
      // away again: the sky, the ship and the lens are as they were
      const out = await page.evaluate(() => {
        const land = game.lands.starhenge;
        game.pad.poll(1 / 60);
        game.progress.beat('skyhenge', 300);
        game.goHome();
        for (let i = 0; i < 30; i++) game.tick(1 / 60);
        return { on: land.deep.on, seen: land.deep.root.visible, far: game.camera.far, up: game.camera.up.y, tilt: !!game.rig.tilt, stage: game.stage, y: game.skiff.pos.y };
      });
      check(!out.on && !out.seen && out.far < 9000 && !out.tilt && out.stage === 'home', 'home is as it was ' + JSON.stringify(out));
      await run(page, 1);
      await shot(page, 'star-home-after');
      check(!errors.length, 'no errors ' + errors.slice(0, 2));
      await context.close();
    })(),
  ]);
};
