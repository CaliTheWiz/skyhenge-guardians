/* A bomb grows for as long as its button is held, locks on, and marks what it is going to hit. For every ship: a tap throws the
   smallest, a long hold the biggest, the crosshair and the button say when that is, and what was marked is what is hit. */
import { check, controller, openGame, shot } from './lib.mjs';

const SHIPS = { interceptor: 'Arrow', vanguard: 'Hammer', phantom: 'Shadow', orrery: 'Halo', dragonfly: 'Spark', needle: 'Needle', shard: 'Shard' };

/** Puts the ship in front of a crystal's guards on the islands, at a standstill and looking at one of them, and notes from then on whatever a bomb hits. */
const stage = ship => {
  game.toTitle();
  game.pick(ship);
  game.checkpoint = { ship: game.ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'islands' };
  game.start(true);
  for (let i = 0; i < 240; i++) game.tick(1 / 60);
  const s = game.skiff,
    back = 52;
  let best = null;
  for (const f of game.drones.list)
    for (let k = 0; k < 12 && !best && f.alive; k++) {
      const a = (k / 12) * Math.PI * 2,
        from = f.pos.clone().add({ x: Math.cos(a) * back, y: -back * 0.2, z: Math.sin(a) * back });
      if (game.world.sight(from, f.pos) && !game.world.solid(from.x, from.y - 4, from.z) && game.world.span(from, { x: 0, y: -1, z: 0 }, 60) > 8) best = { f, from };
    }
  const { f, from } = best,
    d = f.pos.clone().sub(from),
    yaw = Math.atan2(-d.x, -d.z);
  s.reset(from.x, from.z, yaw, from.y);
  window.still = () => {
    s.pos.copy(from);
    s.mark.copy(from);
    s.vel.set(0, 0, 0);
    s.hull = s.st.hull;
    s.safe = 9;
    game.elapsed = 0; // the enemies stay asleep
  };
  still();
  game.rig.yaw = game.inp.yaw = yaw;
  game.rig.pitch = game.inp.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
  game.rig.snap = true;
  for (let i = 0; i < 30; i++) (game.tick(1 / 60), still());
  window.was = new Set();
  for (const k of ['blastHit', 'smite']) {
    delete game[k];
    const real = game[k];
    game[k] = function (c, ...rest) {
      was.add(c);
      return real.call(game, c, ...rest);
    };
  }
  game.bombT = game.charges = 0;
};
const go = n => {
  for (let i = 0; i < n; i++) (game.tick(1 / 60), still());
  game.touch.sync();
  game.draw();
};
const look = () => ({
  n: game.size,
  lock: game.quarry.on,
  marks: game.quarry.also.length,
  shown: document.querySelectorAll('.prey.also.on').length,
  says: document.getElementById('bombTap').textContent,
  max: document.getElementById('reticle').classList.contains('max'),
  ring: document.querySelector('#reticle .swell').getBoundingClientRect().width,
  wide: document.getElementById('btnBomb').getBoundingClientRect().width,
});

export default async ({ browser, url }) => {
  const { page, context, errors } = await openGame(browser, url, { w: 852, h: 393, phone: true, seed: 5 }),
    cdp = await context.newCDPSession(page),
    touch = (type, at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at.map(([id, x, y]) => ({ x, y, id })) });
  await page.evaluate(`window.go = ${go}`);
  const only = process.env.HELD?.split(',') ?? Object.keys(SHIPS);
  for (const ship of only.filter(k => SHIPS[k])) {
    await page.evaluate(stage, ship);
    const bomb = await page.evaluate(() => {
        const r = document.getElementById('btnBomb').getBoundingClientRect();
        return [1, r.left + r.width / 2, r.top + r.height / 2];
      });
    // a tap
    await page.evaluate(() => {
      window.sizes = [];
      delete game.audio.bombAway;
      const real = game.audio.bombAway;
      game.audio.bombAway = function (k, n) {
        sizes.push(n);
        return real.call(this, k, n);
      };
    });
    await touch('touchStart', [bomb]);
    await page.evaluate(() => go(6));
    await touch('touchEnd', []);
    await page.evaluate(() => go(4));
    const tap = await page.evaluate(() => sizes.join());
    await page.evaluate(stage, ship);
    // and a hold, step by step
    await touch('touchStart', [bomb]);
    const at = [];
    for (const f of [40, 34, 46]) {
      await page.evaluate(n => go(n), f);
      await page.evaluate(() => Promise.all(document.getAnimations().filter(a => a.effect.getTiming().iterations === 1).map(a => a.finished)));
      at.push(await page.evaluate(look));
      await shot(page, `held-${ship}-${at.length}`);
    }
    const marked = await page.evaluate(() => {
      window.kept = [...game.quarry.also];
      was.clear();
      return kept.length;
    });
    await touch('touchEnd', []);
    await page.evaluate(() => go(20));
    await shot(page, `held-${ship}-4`);
    await page.evaluate(() => go(460));
    const end = await page.evaluate(() => ({ sizes: sizes.join(), missed: kept.filter(c => !was.has(c) && c.alive).map(c => c.kind), more: [...was].filter(c => !kept.includes(c)).map(c => c.kind), charges: game.charges, left: document.querySelectorAll('.prey.on').length }));
    const [a, b, c] = at;
    check(tap === '0' && end.sizes.endsWith(',5'), `the ${SHIPS[ship]}: a tap throws the smallest bomb and a long hold the biggest (${end.sizes})`);
    check(a.n < b.n && b.n < c.n && c.n === 5 && a.ring < b.ring && b.ring < c.ring && a.wide < b.wide && !b.max && c.max && c.says === 'MAX', `the ${SHIPS[ship]}: it grows as it is held, ${at.map(q => `size ${q.n}, ring ${Math.round(q.ring)} px, button ${Math.round(q.wide)} px`).join('; ')}`);
    check(a.lock && c.lock && c.marks > 1 && c.shown === c.marks - 1 && b.marks <= c.marks && !end.missed.length, `the ${SHIPS[ship]}: locked on, it marks ${at.map(q => q.marks).join(', ')} and hits all of them (missed: ${end.missed}; hit besides: ${end.more})`);
    check(!end.left, `the ${SHIPS[ship]}: and the marks are gone afterwards`);
  }
  // after a full-size one, a short rest: a stored bomb can't be held, and the free one takes that much longer
  const rest = async (frames) => {
    await page.evaluate(stage, 'interceptor');
    const r = await page.evaluate(() => document.getElementById('btnBomb').getBoundingClientRect().toJSON()),
      at = [1, r.left + r.width / 2, r.top + r.height / 2];
    await touch('touchStart', [at]);
    await page.evaluate(n => go(n), frames);
    await touch('touchEnd', []);
    await page.evaluate(() => (go(2), (game.charges = 2)));
    const free = await page.evaluate(() => game.bombT - game.skiff.st.bombCool);
    await touch('touchStart', [at]);
    const look = () => page.evaluate(() => (go(0), { n: game.size, ready: document.getElementById('btnBomb').classList.contains('ready') }));
    await page.evaluate(() => go(70));
    const soon = await look();
    await page.evaluate(() => go(110));
    const later = await look();
    await touch('touchEnd', []);
    await page.evaluate(() => go(200));
    return { free, soon, later };
  };
  const full = await rest(130),
    small = await rest(4);
  check(full.soon.n === 0 && !full.soon.ready && full.later.n > 0 && full.later.ready && full.free > 1.5, 'a full-size bomb is followed by a rest ' + JSON.stringify(full));
  check(small.soon.n > 0 && small.soon.ready && small.free <= 0, 'and a small one is not ' + JSON.stringify(small));
  check(!errors.length, 'held: no errors ' + errors.join(' | '));
  await context.close();
  // the same with the mouse, a key and a controller
  const desk = await openGame(browser, url, { seed: 5 }),
    pad = await controller(desk.page),
    ways = {
      'the right button': [() => desk.page.mouse.down({ button: 'right' }), () => desk.page.mouse.up({ button: 'right' })],
      F: [() => desk.page.keyboard.down('KeyF'), () => desk.page.keyboard.up('KeyF')],
      RB: [() => pad({ b: [5] }), () => pad()],
    };
  await desk.page.mouse.move(640, 360);
  for (const [name, [down, up]] of Object.entries(ways)) {
    await desk.page.evaluate(stage, 'interceptor');
    await desk.page.waitForTimeout(50);
    await desk.page.evaluate(() => game.state === 'PAUSED' && game.resume()); // a new run lets go of the mouse, which pauses it
    const go = n => desk.page.evaluate(k => {
      for (let i = 0; i < k; i++) (game.pad.poll(1 / 60), game.tick(1 / 60), still());
      game.draw();
      return [game.size, game.quarry.on, game.bombT > 0, document.getElementById('bombName').textContent].join();
    }, n);
    await down();
    const at = [await go(60), await go(60)];
    if (name === 'F') await shot(desk.page, 'held-desktop');
    await up();
    at.push(await go(3));
    check(/^2,true,false,Swarm 5,true,false,MAX 0,false,true/.test(at.join(' ')), `${name} grows it, locks on and throws it: ${at.join(' ')}`);
  }
  check(!desk.errors.length, 'and no errors ' + desk.errors.join(' | '));
  await desk.context.close();
};
