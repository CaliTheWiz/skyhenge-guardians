/* The lava tunnel, which is the tutorial: every ship gets through it, however badly it is flown, and a player who does what each
   line says is taught all of it. What comes after is an ordinary run. Then which runs go through it, and what the screen shows. */
import { check, openGame, shot } from './lib.mjs';

const SHIPS = ['interceptor', 'vanguard', 'phantom', 'orrery', 'dragonfly', 'needle', 'shard'],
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
    if (c.line) up[c.step] = (up[c.step] ?? 0) + 1 / 60;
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
  const r = { t: Math.round(t), out: c.out, low, lost, after, state: game.state, z: s.pos.z, said, broke, up, lift, took, fast, early, slid };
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
        // most go up on the vent's air at 26 to 43 m/s, and one that brushes its edge at 19. One that waves the stick about can, once in
        // twenty flights or so, happen to be pointing up there and climb out by itself, so for that one getting out is enough
        if (how !== 'clumsy') check(r.lift > 15, `${ship}, ${how}: the vent carries it up`);
        check(!r.early && r.slid.join() === 'open,open', `${ship}, ${how}: boost and bombs wait for their lesson, and so do the stone doors ${r.early} ${r.slid}`);
        if (how !== 'learner') continue;
        check(r.t > 50 && r.fast < 40, `${ship}: the lessons take their time, at ${Math.round(r.fast)} m/s at most`);
        check(r.broke.every(a => a < 12) && r.took, `${ship}: guns break the crystal, a jar the rock, a bomb the great crystal, after ${r.broke.map(a => a.toFixed(1))} s, and the charge is taken: ${r.took}`);
        check(r.up[2] > 4.5 && r.up[3] > 4.5, `${ship}: the two long lines, for rings and for shooting, can be read: ${r.up[2].toFixed(1)} s and ${r.up[3].toFixed(1)} s`);
        const words = ['to fly', 'look around', 'through rings', 'break the crystal', 'jars', 'shell', 'needs a bomb', 'vent', 'open the door', 'falling in'],
          order = words.map(w => r.said.findIndex(q => q.includes(w)));
        check(r.said.length === words.length && order.every((q, i) => q === i), `${ship}: every line is said once, in order ${order}`);
      }
      check(!errors.length, `no errors ${errors.join(' | ')}`);
      await context.close();
    }),
  );

  // the screen on each size, and which runs go through it
  await Promise.all(
    [
      ['desktop', 1280, 720, false],
      ['upright', 390, 844, true],
      ['sideways', 844, 390, true],
      ['small', 667, 375, true],
    ].map(async ([name, w, h, phone]) => {
      const { page, context, errors } = await openGame(browser, url, { w, h, phone, tunnel: true }),
        // whether the clock shows, and whether the ship is in the tunnel
        shown = async () => (await page.evaluate(() => [getComputedStyle(document.getElementById('top')).visibility !== 'hidden', game.below])).join(),
        IN = 'false,true',
        OUT = 'true,false',
        launch = (n = 260) =>
          page.evaluate(n => {
            game.toTitle();
            game.start();
            for (let i = 0; i < n; i++) game.tick(1 / 60);
          }, n);
      await launch();
      check((await shown()) === IN, `${name}: a save's first run starts in the tunnel, with no clock`);
      await page.evaluate(() => {
        game.touch.sync();
        game.draw();
      });
      const hits = await page.evaluate(() => {
        const box = e => e.getBoundingClientRect(),
          a = box(document.getElementById('toast')),
          seen = [...document.querySelectorAll('#btnPause, #btnFire, #btnBoost, #btnBomb, #stick')].filter(e => box(e).width && getComputedStyle(e).display !== 'none');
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
      check((await shown()) === OUT, `${name}: at the end of it the run begins`);
      await launch(60);
      check((await shown()) === OUT, `${name}: the save's next run starts where it comes out`);
      await page.evaluate(() => { game.pause(); game.start(); for (let i = 0; i < 60; i++) game.tick(1 / 60); });
      check((await shown()) === OUT, `${name}: and so does one started over`);
      if (!phone) {
        await page.reload();
        await page.waitForFunction(() => window.game);
        await launch(60);
        check((await shown()) === OUT, 'that is remembered when the page is opened again');
        await page.evaluate(() => { game.toTitle(); game.takeSave(2); });
        await launch(60);
        check((await shown()) === IN, 'another save has its own first time');
        await page.evaluate(() => { game.toTitle(); game.takeSave(1); });
        await launch(60);
        check((await shown()) === OUT, 'and the first one has still had it');
      }
      check(!errors.length, `${name}: no errors ${errors.join(' | ')}`);
      await context.close();
    }),
  );
};
