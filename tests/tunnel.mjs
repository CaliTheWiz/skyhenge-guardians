/* The lava tunnel, which is the tutorial: every ship gets through it, however badly it is flown, and a player who does what each
   line says is taught all of it. What comes after is an ordinary run. Then who may skip it and how, and what the screen shows. */
import { check, controller, fingers, openGame, run, shot } from './lib.mjs';

const SHIPS = ['interceptor', 'vanguard', 'phantom', 'orrery', 'dragonfly', 'needle'],
  // who does nothing it is told waits for every lesson to give way by itself, which is long: half the ships each
  FLIGHTS = [
    ['ahead', SHIPS.slice(0, 2)],
    ['boost', SHIPS.slice(2, 4)],
    ['clumsy', SHIPS.slice(0, 3)],
    ['clumsy', SHIPS.slice(3)],
    ['learner', SHIPS],
  ];

/** Flies it to the end in the page. `ahead` holds the stick forward and does nothing else, `boost` holds boost too, `clumsy` waves
    the stick about, and `learner` does what it is told. */
const fly = ([ship, how]) => {
  game.pick(ship);
  game.start();
  const c = game.tunnel,
    s = game.skiff,
    { toast, hold } = game.hud,
    said = [],
    broke = [],
    shell = game.bay.shells.find(q => q.deep),
    charge = game.bay.charges.find(q => q.deep),
    wrap = a => Math.atan2(Math.sin(a), Math.cos(a)),
    /** Turns toward a point as fast as a thumb would, and says how far off it still is. */
    face = (to, most) => {
      const d = to.clone().sub(game.rig.eye),
        y = wrap(Math.atan2(-d.x, -d.z) - game.rig.yaw),
        p = Math.atan2(d.y, Math.hypot(d.x, d.z)) - game.rig.pitch,
        cap = v => Math.max(-most, Math.min(most, v * 0.12));
      game.rig.gaze(-cap(y), cap(p));
      return Math.abs(y) + Math.abs(p);
    };
  const note = text => text && c.on && !c.out && !said.includes(text) && said.push(text);
  game.hud.toast = (text, ms) => (note(text), toast(text, ms));
  game.hud.hold = text => (note(text), hold(text));
  let t = 0,
    low = 1,
    wait = 0,
    yaw = 0,
    pitch = 0,
    k = 0,
    lift = 0,
    took = false,
    lost = '',
    fast = 0, // the most it flies while there is something to learn, leaving out rings
    flung = 0,
    early = 0, // boosts and bombs let through before their lesson
    slid = [];
  while (t < 400 && !c.out) {
    t += 1 / 60;
    game.keys.clear();
    game.mouse = false;
    if (how !== 'clumsy' || k < 0.93) game.keys.add('KeyW');
    if (how === 'boost') game.keys.add('ShiftLeft');
    if (how === 'clumsy') {
      if ((wait -= 1 / 60) < 0) {
        wait = 0.3 + Math.random() * 0.9;
        yaw = (Math.random() - 0.5) * 1.1;
        pitch = (Math.random() - 0.5) * 0.4;
        k = Math.random();
      }
      game.rig.gaze(yaw / 60, pitch / 60);
      if (k < 0.2) game.keys.add('KeyA');
      else if (k < 0.4) game.keys.add('KeyD');
      else if (k < 0.55) game.keys.add('ShiftLeft');
      game.mouse = k > 0.5;
    }
    if (how === 'learner' && !c.open && t > 5) game.rig.gaze(0.02 * Math.sign(Math.sin(t * 3)), 0);
    if (how === 'learner' && c.open) {
      const gate = c.seals.find(q => q.alive && q.s > c.s && q.s - c.s < 75),
        jar = game.bay.barrels.find(q => q.deep && q.alive),
        near = shell.p.distanceTo(s.pos) < 70 && c.along(shell.p.x, shell.p.z, c.s) > c.s - 2;
      if (near && shell.hp > 0) {
        game.mouse = face(shell.p, 0.03) < 0.12;
        if (shell.p.distanceTo(s.pos) < 26) game.keys.delete('KeyW');
      } else if (near && !charge.away) face(charge.p, 0.03);
      else if (gate) {
        const off = face(gate.by === 'jar' && jar ? jar.p : gate.pos, 0.03);
        if (gate.s - c.s < 32) game.keys.delete('KeyW');
        if (gate.by !== 'bomb') game.mouse = off < 0.12;
        else if (off < 0.15 && gate.s - c.s < 45) game.bombBuffer = 0.15;
      } else {
        face(c.ahead(s.pos.clone(), game), 0.02);
        if (c.step >= 8) game.keys.add('ShiftLeft');
      }
    }
    game.tick(1 / 60);
    low = Math.min(low, s.hull / s.st.hull);
    lift = Math.max(lift, s.lift);
    took ||= charge.away > 0;
    if (s.burst > 0) flung = t;
    if (c.step < 8 && t - flung > 2.5) fast = Math.max(fast, Math.hypot(s.vel.x, s.vel.z));
    if ((c.step < 8 && s.boosting) || (c.step < 6 && game.bombT > 0)) early++;
    c.gates.forEach((q, i) => { if (!slid[i] && c.s > q.s) slid[i] = c.step > q.after ? 'open' : 'shut'; });
    for (const q of c.seals) if (!q.alive && !broke[q.i]) broke[q.i] = q.age;
    const q = c.at(c.s);
    if (!c.out && !lost && !(Math.hypot(s.pos.x - q.x, s.pos.z - q.z) <= q.w + 1 && Math.abs(s.pos.y - q.y) <= q.h + 1)) lost = `outside at ${c.s | 0}`;
  }
  const after = { score: game.score, time: game.time, hull: s.hull / s.st.hull, charges: game.charges };
  game.keys.clear();
  game.mouse = false;
  for (let i = 0; i < 90; i++) game.tick(1 / 60);
  const r = { t: Math.round(t), out: c.out, low, lost, after, state: game.state, z: s.pos.z, said, broke, lift, took, fast, early, slid };
  Object.assign(game.hud, { toast, hold });
  game.toTitle();
  return { ...r, gone: !c.on && !game.bay.barrels.some(q => q.deep && q.alive), sun: game.world.sun.intensity };
};

export default async ({ browser, url }) => {
  await Promise.all(
    FLIGHTS.map(async ([how, ships]) => {
      const { page, context, errors } = await openGame(browser, url, { w: 320, h: 180, seed: 11, tunnel: true });
      for (const ship of ships) {
        const r = await page.evaluate(fly, [ship, how]);
        check(r.out && !r.lost && r.t < (how === 'learner' ? 100 : 390) && r.low >= 0.28 && r.state === 'PLAYING', `${ship}, ${how}: out in ${r.t} s with at least ${Math.round(r.low * 100)}% of its hull ${r.lost}`);
        check(r.after.score === 0 && r.after.time > 179.9 && r.after.hull === 1 && r.after.charges === 0 && r.gone && r.sun > 1, `${ship}, ${how}: the run then starts afresh`);
        check(r.lift > 20, `${ship}, ${how}: the vent carries it up`);
        check(!r.early && r.slid.join() === 'open,open', `${ship}, ${how}: boost and bombs wait for their lesson, and so do the stone doors ${r.early} ${r.slid}`);
        if (how !== 'learner') continue;
        check(r.t > 50 && r.fast < 40, `${ship}: the lessons take their time, at ${Math.round(r.fast)} m/s at most`);
        check(r.broke.every(a => a < 12) && r.took, `${ship}: guns break the crystal, a jar the rock, a bomb the great crystal, after ${r.broke.map(a => a.toFixed(1))} s, and the charge is taken: ${r.took}`);
        const words = ['imprisoned', 'to fly', 'look around', 'a ring', 'break the crystal', 'jars', 'shell', 'needs a bomb', 'vent', 'open the door', 'falling in'],
          order = words.map(w => r.said.findIndex(q => q.includes(w)));
        check(r.said.length === words.length && order.every((q, i) => q === i), `${ship}: every line is said once, in order ${order}`);
      }
      check(!errors.length, `no errors ${errors.join(' | ')}`);
      await context.close();
    }),
  );

  // the screen on each size: no way past it on a save's first run, and three ways past it on every run after
  await Promise.all(
    [
      ['desktop', 1280, 720, false],
      ['upright', 390, 844, true],
      ['sideways', 844, 390, true],
      ['small', 667, 375, true],
    ].map(async ([name, w, h, phone]) => {
      const { page, context, errors } = await openGame(browser, url, { w, h, phone, tunnel: true }),
        // the way past it, the clock, and whether the ship is in the tunnel
        shown = async () => (await page.evaluate(() => [getComputedStyle(document.getElementById('past')).display !== 'none', getComputedStyle(document.getElementById('top')).visibility !== 'hidden', game.below])).join(),
        launch = (n = 260) =>
          page.evaluate(n => {
            game.toTitle();
            game.start();
            for (let i = 0; i < n; i++) game.tick(1 / 60);
          }, n),
        past = async () => {
          if (!phone) return page.keyboard.press('Enter');
          const touch = await fingers(page),
            b = await page.evaluate(() => { const r = document.getElementById('past').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
          await touch('touchStart', [[1, ...b]]);
          await touch('touchEnd', []);
          await page.waitForTimeout(60);
        };
      await launch();
      check((await shown()) === 'false,false,true', `${name}: a save's first run starts in the tunnel, with no clock and no way past it`);
      await page.evaluate(() => (document.getElementById('past').click(), game.skipTunnel(), game.tick(1 / 60)));
      if (!phone) await page.keyboard.press('Enter');
      await run(page, 3);
      check((await shown()) === 'false,false,true', `${name}: nothing gets past it then`);
      await page.evaluate(() => {
        // out at the far end
        const c = game.tunnel;
        for (let i = 0; i < 24000 && !c.out; i++) {
          game.keys.clear();
          game.keys.add('KeyW');
          if (c.step >= 8) game.keys.add('ShiftLeft');
          game.tick(1 / 60);
        }
        game.keys.clear();
      });
      check((await shown()) === 'false,true,false', `${name}: at the end of it the run begins`);

      await launch();
      check((await shown()) === 'true,false,true', `${name}: the next run starts there too, and can go past it`);
      await page.evaluate(() => {
        game.touch.sync();
        game.draw();
      });
      const hits = await page.evaluate(() => {
        const box = e => e.getBoundingClientRect(),
          a = box(document.getElementById('past')),
          seen = [...document.querySelectorAll('#toast, #btnPause, #btnFire, #btnBoost, #btnBomb, #stick')].filter(e => box(e).width && getComputedStyle(e).display !== 'none');
        return [
          ...seen.filter(e => { const b = box(e); return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; }).map(e => e.id),
          ...(a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight || a.height < 40 ? ['off screen or too small'] : []),
        ];
      });
      check(!hits.length, `${name}: the button covers nothing ${hits}`);
      await shot(page, `tunnel-${name}`);
      await past();
      await run(page, 3);
      check((await shown()) === 'false,true,false', `${name}: ${phone ? 'a tap' : 'Enter'} goes straight to the canyon`);
      if (phone) {
        // a run carried on from a saved place is past it already
        await page.evaluate(() => { game.shatter(game.crystals.list[2]); game.tick(1 / 60); game.toTitle(); game.launch(); game.tick(1 / 60); });
        check((await shown()) === 'false,true,false', `${name}: a run carried on does not go through it again`);
      } else {
        const set = await controller(page);
        await launch(90);
        await set({ b: [8] });
        await run(page, 3);
        await set({});
        await run(page, 3);
        check((await shown()) === 'false,true,false', 'so does the View button of a controller');
        await page.evaluate(() => { game.pause(); game.start(); for (let i = 0; i < 90; i++) game.tick(1 / 60); });
        check((await shown()) === 'true,false,true', 'restarting starts in the tunnel as well');
        await page.evaluate(() => { game.toTitle(); game.takeSave(2); });
        await launch();
        check((await shown()) === 'false,false,true', 'another save has its own first time');
        await page.evaluate(() => { game.toTitle(); game.takeSave(1); });
        await launch();
        check((await shown()) === 'true,false,true', 'and the first one still knows the way');
      }
      check(!errors.length, `${name}: no errors ${errors.join(' | ')}`);
      await context.close();
    }),
  );
};
