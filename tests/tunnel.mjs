/* The lava tunnel, which is the tutorial: every ship gets through it, however badly it is flown, and a player who does what each
   line says is taught all of it. What comes after is an ordinary run. Then which runs go through it, and what the screen shows. */
import { check, controller, openGame, reopen, run, shot } from './lib.mjs';

const SHIPS = ['interceptor', 'vanguard', 'phantom', 'orrery', 'dragonfly', 'needle', 'shard'],
  FLIGHTS = [
    ['idle', SHIPS.slice(0, 1)],
    ['push', SHIPS.slice(2, 4)],
    ['clumsy', SHIPS],
    ['learner', SHIPS],
    // the same with the Plane controls, where W raises a lever that stays up and S brings it down
    ['learner', SHIPS, true],
    ['push', SHIPS.slice(0, 1), true],
  ],
  /** Pictures until the ship has been woken (tests/waking.mjs looks at that) and the first line is up. */
  WOKEN = 640;

/** Flies it to the end in the page. `learner` does what it is told. `idle` first does nothing at all for half a minute whenever a
    line comes up, `push` only holds the stick forward for as long, and `clumsy` waves the stick about every other few seconds. */
const fly = ([ship, how, plane]) => {
  game.pick(ship);
  game.setHelm(plane ? 'plane' : 'classic');
  localStorage.removeItem('skyhenge-tunnel'); // as on a save's first run
  game.start();
  const c = game.tunnel,
    s = game.skiff,
    { toast, hold } = game.hud,
    said = [],
    broke = [],
    up = {}, // seconds each lesson's line is on the screen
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
  const note = text => {
    text = text.replaceAll('*', ''); // they only mark what is shown in gold
    if (text && c.on && !c.out && !said.includes(text)) said.push(text);
  };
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
    slid = [],
    parted = []; // how far each stone door was open, and how fast the ship was, just short of it
  const moved = [], // lessons that went on although nobody did what they say
    held = {};
  while (t < 600 && !c.out) {
    t += 1 / 60;
    game.keys.clear();
    game.mouse = false;
    const step = c.step,
      stood = c.seals.filter(q => q.alive).length,
      late = (how === 'idle' || how === 'push') && c.line && (held[step] ??= 0) < 30;
    if (late) {
      held[step] += 1 / 60;
      if (how === 'push') game.keys.add('KeyW');
    } else if (how === 'clumsy' && t % 7 < 3) {
      if ((wait -= 1 / 60) < 0) {
        wait = 0.3 + Math.random() * 0.9;
        yaw = (Math.random() - 0.5) * 1.1;
        pitch = (Math.random() - 0.5) * 0.4;
        k = Math.random();
      }
      game.rig.gaze(yaw / 60, pitch / 60);
      if (k < 0.93) game.keys.add('KeyW');
      if (k < 0.2) game.keys.add('KeyA');
      else if (k < 0.4) game.keys.add('KeyD');
      else if (k < 0.55) game.keys.add('ShiftLeft');
      game.mouse = k > 0.5;
    } else {
      game.keys.add('KeyW');
      if (c.step === 8 && game.drones.threat?.tti < 0.3) game.rollBuffer = 0.08; // sends it back as it lands
      if (c.step === 1 && c.line) game.rig.gaze(0.02 * Math.sign(Math.sin(t * 3)), 0);
      if (c.open && (how === 'idle' || how === 'push') && !c.line) face(c.ahead(s.pos.clone(), game), 0.02); // only on to the next line
      else if (c.open) {
        const gate = c.seals.find(q => q.alive && q.s > c.s && q.s - c.s < 75),
          jar = game.bay.barrels.find(q => q.deep && q.alive),
          near = shell.p.distanceTo(s.pos) < 70 && (c.step === 5 || c.along(shell.p.x, shell.p.z, c.s) > c.s - 2); // it goes back for it
        if (near && shell.hp > 0) {
          game.mouse = face(shell.p, 0.03) < 0.12;
          if (shell.p.distanceTo(s.pos) < 26) game.keys.delete('KeyW');
        } else if (near && !charge.away) face(charge.p, 0.03);
        else if (gate) {
          const off = face(gate.by === 'jar' && jar ? jar.p : gate.pos, 0.03);
          if (gate.s - c.s < 32) game.keys.delete('KeyW');
          if (gate.by !== 'bomb') game.mouse = off < 0.12;
          else if (off < 0.15 && gate.s - c.s < 45 && (how !== 'learner' || c.line)) game.bombBuffer = 0.15; // it reads first, as the Shard's bomb hits at once
        } else {
          // with the lever up it would circle something beside it for good, so it slows down to turn, as anybody would
          if (face(c.ahead(s.pos.clone(), game), 0.02) > 1.2) game.keys.delete('KeyW');
          if (c.step > 9 || (c.step === 9 && (how !== 'learner' || c.since > 2.5))) game.keys.add('ShiftLeft'); // reads first, then boosts from where it stands
        }
      }
    }
    if (plane && !late && !game.keys.has('KeyW')) game.keys.add('KeyS');
    game.tick(1 / 60);
    // holding the stick forward is what the first lesson asks for, and it can carry a ship through a ring or over the vent
    if (late && ((c.step !== step && !(how === 'push' && [0, 2, 7].includes(step))) || c.seals.filter(q => q.alive).length !== stood)) moved.push(step);
    if (c.line) up[c.step] = (up[c.step] ?? 0) + 1 / 60;
    low = Math.min(low, s.hull / s.st.hull);
    lift = Math.max(lift, s.lift);
    took ||= charge.away > 0;
    if (s.burst > 0 || s.parryT > 0) flung = t; // the Arrow's roll throws it aside
    if (c.step < 9 && t - flung > 2.5) fast = Math.max(fast, Math.hypot(s.vel.x, s.vel.z));
    if ((c.step < 9 && s.boosting) || (c.step < 6 && game.bombT > 0)) early++;
    c.gates.forEach((q, i) => { if (!parted[i] && c.s > q.s - 8) parted[i] = [q.open, Math.hypot(s.vel.x, s.vel.z)]; });
    c.gates.forEach((q, i) => { if (!slid[i] && c.s > q.s) slid[i] = q.open > 0.7 && c.step > (q.after ?? -1) ? 'open' : 'shut'; });
    for (const q of c.seals) if (!q.alive && !broke[q.i]) broke[q.i] = q.age;
    const q = c.at(c.s);
    if (!c.out && !lost && !(Math.hypot(s.pos.x - q.x, s.pos.z - q.z) <= q.w + 1 && Math.abs(s.pos.y - q.y) <= q.h + 1)) lost = `outside at ${c.s | 0}`;
  }
  const after = { score: game.score, time: game.elapsed, hull: s.hull / s.st.hull, charges: game.charges };
  game.keys.clear();
  game.mouse = false;
  for (let i = 0; i < 90; i++) game.tick(1 / 60);
  const r = { t: Math.round(t), out: c.out, low, lost, after, state: game.state, z: s.pos.z, said, broke, up, lift, took, fast, early, slid, parted, moved, held: Object.keys(held).length };
  Object.assign(game.hud, { toast, hold });
  game.toTitle();
  return { ...r, gone: !c.on && !game.bay.barrels.some(q => q.deep && q.alive), sun: game.world.sun.intensity };
};

/** The way past it, there from a save's very first run: by key, tap, controller and the pause screen. */
const past = async (page, name, phone) => {
  const there = () => page.evaluate(() => [getComputedStyle(document.getElementById('past')).display !== 'none', game.below].join()),
    first = drill =>
      page.evaluate(([drill, n]) => {
        localStorage.removeItem('skyhenge-tunnel');
        game.toTitle();
        game.start(false, drill);
        for (let i = 0; i < n; i++) game.tick(1 / 60);
      }, [drill, WOKEN]),
    tick = () => run(page, 5),
    done = () => page.evaluate(() => [game.below, game.state, localStorage.getItem('skyhenge-tunnel'), game.elapsed < 2, game.score].join()),
    PAST = 'false,PLAYING,1,true,0';
  await first(null);
  check((await there()) === 'true,true', `${name}: it can be skipped on a save's first run`);
  // every line it shows, with the button there
  const hits = await page.evaluate(() => {
    const box = e => e.getBoundingClientRect(),
      past = document.getElementById('past'),
      a = box(past),
      out = [];
    const cross = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    for (const e of document.querySelectorAll('#btnPause, #btnTouch, #btnFire, #btnBoost, #btnBomb, #btnPower, #stick, #aim, #hull, #reticle, #lockHint')) if (box(e).width && getComputedStyle(e).display !== 'none' && cross(a, box(e))) out.push(e.id);
    for (const l of game.tunnel.lessons)
      for (const text of [...l.say, ...(l.plane ?? [])]) {
        game.hud.hold('');
        game.hud.hold(text);
        document.getElementById('toast').getAnimations().forEach(q => q.finish());
        const r = document.createRange();
        r.selectNodeContents(document.getElementById('toast'));
        if ([...r.getClientRects()].some(q => cross(a, q))) out.push(text);
      }
    if (a.left < 0 || a.top < 0 || a.right > innerWidth || a.height < 40) out.push('off screen or too small');
    return out;
  });
  check(!hits.length, `${name}: the button covers nothing ${hits}`);
  if (phone) {
    await page.tap('#past');
  } else await page.keyboard.press('Enter');
  await tick();
  check((await done()) === PAST && (await there()) === 'false,false', `${name}: ${phone ? 'a tap' : 'Enter'} goes to the canyon, and the save has done it ${await done()}`);
  await first(null);
  await page.evaluate(() => game.pause());
  check(await page.evaluate(() => { const e = document.getElementById('skip1'); return e.offsetHeight >= 40 && (e.click(), true); }), `${name}: the pause screen offers it as well`);
  await tick();
  check((await done()) === PAST, `${name}: so does the pause screen ${await done()}`);
  await page.evaluate(() => game.pause());
  check(await page.evaluate(() => document.getElementById('skip1').hidden), `${name}: which offers it only in the tutorial`);
  if (!phone) {
    const set = await controller(page);
    await first(null);
    await set({ b: [8] });
    await tick();
    await set({});
    await tick();
    check((await done()) === PAST, `View on a controller does too ${await done()}`);
    // played again from the settings, by the keys alone: the press that leaves it must not begin it anew
    await set(null);
    await page.evaluate(() => {
      localStorage.removeItem('skyhenge-tunnel');
      game.toTitle();
      game.menu.turn('options');
      game.menu.open('settings', document.getElementById('learn'));
    });
    await page.keyboard.press('Enter');
    await run(page, WOKEN);
    check((await there()) === 'true,true', 'played again from the settings, it can be skipped too');
    await page.keyboard.press('Enter');
    await run(page, 5);
    check((await page.evaluate(() => [game.state, localStorage.getItem('skyhenge-tunnel')].join())) === 'TITLE,', 'and goes back there, and changes nothing in the save');
    await page.evaluate(() => localStorage.setItem('skyhenge-levels', '{"all":true,"beaten":["skyhenge"]}'));
    await reopen(page);
    const again = await controller(page);
    await again();
    await first('home');
    await again({ b: [8] });
    await tick();
    check((await page.evaluate(() => [game.stage, game.below].join())) === 'home,false', 'and from home, back home');
  }
};

export default async ({ browser, url }) => {
  // for a re-run, PART=plane npm test -- tunnel looks only at the flights with the Plane controls, and PART=screens at none of the flights
  const some = process.env.PART === 'plane';
  for (const plane of some ? [true] : process.env.PART === 'screens' ? [] : [false, true]) await Promise.all( // more pages than this at once and they time out while loading
    FLIGHTS.filter(f => !!f[2] === plane).map(async ([how, ships]) => {
      const { page, context, errors } = await openGame(browser, url, { w: 320, h: 180, seed: 11, tunnel: true });
      for (const kind of ships) {
        const r = await page.evaluate(fly, [kind, how, plane]),
          ship = kind + (plane ? ' with Plane' : '');
        check(r.out && !r.lost && r.t < (how === 'learner' ? 112 : 590) && r.low >= 0.28 && r.state === 'PLAYING', `${ship}, ${how}: out in ${r.t} s with at least ${Math.round(r.low * 100)}% of its hull ${r.lost}`);
        check(r.after.score === 0 && r.after.time < 0.1 && r.after.hull === 1 && r.after.charges === 0 && r.gone && r.sun > 1, `${ship}, ${how}: the run then starts afresh`);
        // most go up on the vent's air at 26 to 43 m/s, and one that brushes its edge at 19. One that waves the stick about can, once in
        // twenty flights or so, happen to be pointing up there and climb out by itself, so for that one getting out is enough
        if (how !== 'clumsy') check(r.lift > 15, `${ship}, ${how}: the vent carries it up`);
        check(!r.early && r.slid.join() === 'open,open,open', `${ship}, ${how}: boost and bombs wait for their lesson, and so do the stone doors ${r.early} ${r.slid}`);
        check(r.parted[2][0] > 0.9, `${ship}, ${how}: the first door is wide by the time the ship is there ${r.parted[2][0].toFixed(2)}`);
        check(r.parted[1][0] === 1 && (how === 'clumsy' || r.parted[1][1] > 28), `${ship}, ${how}: the last door is wide open before a boost is there, and takes nothing from it ${r.parted.map(q => q.map(v => v.toFixed(2)))}`);
        if (how === 'idle' || how === 'push') check(!r.moved.length && r.held > 8, `${ship}, ${how}: nothing goes on by itself in half a minute at each of ${r.held} lessons ${r.moved}`);
        if (how !== 'learner') continue;
        check(r.t > 45 && r.fast < 46, `${ship}: the lessons take their time, at ${Math.round(r.fast)} m/s at most`);
        check(r.broke.every(a => a < 12) && r.took, `${ship}: guns break the crystal, a jar the rock, a bomb the great crystal, after ${r.broke.map(a => a.toFixed(1))} s, and the charge is taken: ${r.took}`);
        check(r.up[2] > 4.5 && r.up[3] > 4.5, `${ship}: the two long lines, for rings and for shooting, can be read: ${r.up[2].toFixed(1)} s and ${r.up[3].toFixed(1)} s`);
        const words = [plane ? 'to fly faster' : 'to fly', plane ? 'to steer' : 'look around', 'through rings', 'break the crystal', 'jars', 'shell', 'needs a bomb', 'vent', 'send it back', 'open the door', 'falling in'],
          order = words.map(w => r.said.findIndex(q => q.includes(w)));
        check(r.said.length === words.length && order.every((q, i) => q === i), `${ship}: every line is said once, in order ${order}`);
      }
      check(!errors.length, `no errors ${errors.join(' | ')}`);
      await context.close();
    }),
  );

  if (some) return;
  // the screen on each size, and which runs go through it
  await Promise.all(
    [
      ['desktop', 1280, 720, false],
      ['upright', 390, 844, true],
      ['sideways', 844, 390, true],
      ['small', 667, 375, true],
      ['smallest', 320, 568, true],
    ].map(async ([name, w, h, phone]) => {
      const { page, context, errors } = await openGame(browser, url, { w, h, phone, tunnel: true }),
        // whether the score shows, and whether the ship is in the tunnel
        shown = async () => (await page.evaluate(() => [getComputedStyle(document.getElementById('score')).visibility !== 'hidden', game.below])).join(),
        IN = 'false,true',
        OUT = 'true,false',
        launch = (n = WOKEN) =>
          page.evaluate(n => {
            game.toTitle();
            game.start();
            for (let i = 0; i < n; i++) game.tick(1 / 60);
          }, n);
      // a run given up and begun again in one breath would be paused by the mouse coming free, which no hand is quick enough to do
      const free = () => page.evaluate(() => { document.exitPointerLock(); HTMLCanvasElement.prototype.requestPointerLock = null; });
      await free();
      await launch();
      check((await shown()) === IN, `${name}: a save's first run starts in the tunnel, with no score`);
      await page.evaluate(() => {
        game.touch.sync();
        game.draw();
      });
      const hits = await page.evaluate(() => {
        const box = e => e.getBoundingClientRect(),
          a = box(document.getElementById('toast')),
          seen = [...document.querySelectorAll('#btnPause, #btnFire, #btnBoost, #btnBomb, #btnPower, #stick, #past, #hull')].filter(e => box(e).width && getComputedStyle(e).display !== 'none');
        return [
          ...seen.filter(e => { const b = box(e); return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; }).map(e => e.id),
          ...(a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight ? ['off screen'] : []),
        ];
      });
      check(!hits.length, `${name}: the line covers nothing ${hits}`);
      await shot(page, `tunnel-${name}`);
      await page.evaluate(() => { game.pause(); game.start(); for (let i = 0; i < 60; i++) game.tick(1 / 60); });
      check((await shown()) === IN, `${name}: given up half way, it starts again at the beginning`);
      await page.evaluate(() => {
        // everything learnt, and out at the far end
        const c = game.tunnel;
        c.open = true;
        c.step = 10;
        for (const q of c.seals) c.shatter(q, game);
        for (let i = 0; i < 24000 && !c.out; i++) {
          game.keys.clear();
          game.keys.add('KeyW');
          if (c.step >= 9) game.keys.add('ShiftLeft');
          game.tick(1 / 60);
        }
        game.keys.clear();
      });
      check((await shown()) === OUT, `${name}: at the end of it the run begins`);
      await launch(60);
      check((await shown()) === OUT, `${name}: the save's next run starts where it comes out`);
      await page.evaluate(() => { game.pause(); game.start(); for (let i = 0; i < 60; i++) game.tick(1 / 60); });
      check((await shown()) === OUT, `${name}: and so does one started over`);
      if (!phone) {
        await reopen(page);
        await free();
        await launch(60);
        check((await shown()) === OUT, 'that is remembered when the page is opened again');
        await page.evaluate(() => { game.toTitle(); game.takeSave(2); });
        await launch(60);
        check((await shown()) === IN, 'another save has its own first time');
        await page.evaluate(() => { game.toTitle(); game.takeSave(1); });
        await launch(60);
        check((await shown()) === OUT, 'and the first one has still had it');
      }
      // the chained Dragon goes back under, and the lava it threw up rolls on after it
      await page.evaluate(() => localStorage.removeItem('skyhenge-tunnel'));
      await launch();
      const dived = await page.evaluate(() => {
        const k = game.keeper,
          rings = () => k.surge.bursts.filter(b => b.mesh.visible).length;
        k.vision(game.skiff, 34, 152);
        game.sighted = 1;
        for (let i = 0; i < 700 && game.sighted; i++) game.tick(1 / 60);
        for (let i = 0; i < 60; i++) game.tick(1 / 60);
        const after = rings();
        for (let i = 0; i < 360; i++) game.tick(1 / 60);
        return [after, rings(), k.gone, k.active];
      });
      check(dived[0] > 0 && !dived[1] && dived[2] && !dived[3], `${name}: the Dragon's dive leaves a wave that settles by itself ${dived}`);
      // a ring is enough for the door past it, though the ship has not looked round yet and the ring's line has never been up
      await page.evaluate(() => localStorage.removeItem('skyhenge-tunnel'));
      await launch();
      const ring = await page.evaluate(() => {
        const c = game.tunnel,
          k = game.skiff;
        game.keys.add('KeyW');
        for (let i = 0; i < 60; i++) game.tick(1 / 60);
        const p = c.at(240);
        k.reset(p.x, p.z, p.yaw, p.y - 30);
        k.pos.y = k.mark.y = p.y;
        c.s = 240;
        c.step = 1;
        c.since = -1;
        c.line = '';
        game.rig.yaw = game.inp.yaw = p.yaw;
        game.rig.pitch = game.inp.pitch = 0;
        let i = 0;
        for (; i < 600 && c.s < 338; i++) game.tick(1 / 60);
        game.keys.clear();
        return { open: c.gates[0].open, step: c.step, at: Math.round(c.s), frames: i };
      });
      check(ring.open === 1 && ring.step === 1 && ring.frames < 600, `${name}: the door past the rings is wide before the ship is there, on a ring alone ${JSON.stringify(ring)}`);
      // the crystal that shoots: nothing thrown at it counts, and its own shot sent back does, by the button a player has
      await page.evaluate(() => localStorage.removeItem('skyhenge-tunnel'));
      await launch();
      const spat = await page.evaluate(() => {
        const c = game.tunnel,
          g = c.seals[3],
          k = game.skiff;
        game.keys.add('KeyW'); // the first push frees it from its cradle
        for (let i = 0; i < 60; i++) game.tick(1 / 60);
        game.keys.clear();
        c.open = true;
        for (const q of c.seals.slice(0, 3)) c.shatter(q, game);
        c.step = 8;
        c.since = -1;
        c.line = '';
        const p = c.at(1100);
        k.reset(p.x, p.z, p.yaw, p.y - 30);
        k.pos.y = k.mark.y = p.y;
        c.s = 1100;
        game.rig.yaw = game.inp.yaw = p.yaw;
        game.rig.pitch = game.inp.pitch = -0.25;
        for (let i = 0; i < 150; i++) game.tick(1 / 60);
        c.hurt(g, 99, game, false);
        c.hurt(g, 99, game, true);
        const tough = g.alive;
        let hull = k.hull;
        for (let i = 0; i < 900 && k.hull === hull; i++) game.tick(1 / 60); // the first one is let through
        hull = (hull - k.hull) / k.st.hull;
        for (let i = 0; i < 900 && !(game.drones.threat?.tti < 0.35); i++) game.tick(1 / 60);
        game.touch.sync();
        game.draw();
        return { tough, hull, lit: !document.body.classList.contains('no-boost'), boost: c.may('boost'), line: c.line };
      });
      await shot(page, `tunnel-send-${name}`);
      if (phone) await page.tap('#btnBoost');
      else await page.keyboard.press('Space');
      await run(page, 90);
      const back = await page.evaluate(() => [game.tunnel.seals[3].alive, game.tunnel.step].join());
      check(spat.tough && spat.hull > 0 && spat.hull < 0.12 && spat.lit && !spat.boost && back === 'false,9', `${name}: a shot sent back breaks the crystal that fired it, and nothing else does ${JSON.stringify(spat)} ${back}`);
      await past(page, name, phone);
      check(!errors.length, `${name}: no errors ${errors.join(' | ')}`);
      await context.close();
    }),
  );
};
