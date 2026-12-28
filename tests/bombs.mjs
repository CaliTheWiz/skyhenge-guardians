/* Stored charges make the next bomb bigger. Checks, for every ship, that a throw takes the whole store, that more charges hit
   harder and reach further, that the button says how big the next one is, and that no bomb skips a part of a boss fight. */
import { check, openGame, run, shot } from './lib.mjs';

const SHIPS = { interceptor: 'Arrow', vanguard: 'Hammer', phantom: 'Shadow', orrery: 'Halo', dragonfly: 'Spark', needle: 'Needle', shard: 'Shard' };

/** The first round with the Void Titan, wide open, and a bomb with `n` charges thrown straight into its core. What it lost. */
const strike = ([ship, n, stunned]) => {
  game.toTitle();
  game.pick(ship);
  game.checkpoint = { ship: game.ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'warden' };
  game.start(true);
  const w = game.warden,
    s = game.skiff,
    tick = k => {
      for (let i = 0; i < k; i++) ((s.safe = 9), (s.hull = s.st.hull), (game.elapsed = 9), game.tick(1 / 60));
    };
  tick(10);
  w.t = 9;
  tick(260);
  for (const q of w.nodes) q.up = q.alive = q.g.visible = q.tether.visible = false;
  w.go('sky', game);
  tick(30);
  const was = w.core.hp;
  game.shoot = game.sear = () => {}; // nothing but the bomb
  const stay = () => {
    w.lap = Math.PI / 2; // it circles in this round; held in one place, every ship gets the same shot
    s.pos.set(w.core.pos.x, w.core.pos.y - 4, w.core.pos.z + 46);
    s.mark.copy(s.pos);
    s.vel.set(0, 0, 0);
    const d = w.core.pos.clone().sub(game.rig.eye);
    game.rig.yaw = Math.atan2(-d.x, -d.z);
    game.rig.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
  };
  for (let i = 0; i < 20; i++) (stay(), tick(1));
  if (stunned) w.stun();
  game.charges = n;
  game.bombT = game.bombGap = 0;
  game.lock = w.core;
  game.bombBuffer = 0.15;
  for (let i = 0; i < 420; i++) (stay(), tick(1));
  delete game.shoot;
  delete game.sear;
  return { lost: was - w.core.hp, phase: w.phase, stored: game.charges };
};

export default async ({ browser, url }) => {
  const { page, context, errors } = await openGame(browser, url, { w: 852, h: 393, phone: true, seed: 5 });
  const text = [];
  for (const [ship, name] of Object.entries(SHIPS)) {
    const at = async (n, stunned = false) => page.evaluate(strike, [ship, n, stunned]),
      none = await at(0),
      some = await at(2),
      max = await at(5),
      open = await at(5, true),
      say = r => Math.round(r.lost);
    text.push(`${name} ${say(none)}, ${say(some)}, ${say(max)}, stunned ${say(open)}`);
    check(
      none.lost > 0 && some.lost > none.lost && max.lost > some.lost && open.phase === 'sky' && open.lost < 390 && !max.stored,
      `the ${name}: a bomb takes ${say(none)} from the Void Titan with no charges, ${say(some)} with two, ${say(max)} with five, and ${say(open)} of the round's 390 while it is stunned`,
    );
  }
  // the store: all of it goes at once, and with nothing stored the bomb has to come back by itself
  const store = await page.evaluate(() => {
    game.toTitle();
    game.pick('vanguard');
    game.start();
    for (let i = 0; i < 60; i++) game.tick(1 / 60);
    const go = () => {
        game.bombGap = 0;
        game.bombBuffer = 0.15;
        const was = game.bay.bombs.next;
        game.tick(1 / 60);
        return game.bay.bombs.next === was ? null : game.bay.bombs.items[was].n;
      },
      out = [];
    for (const c of [3, 0, 1, 0]) ((game.charges = c), out.push(go(), game.charges));
    return out.join();
  });
  check(store === '3,0,,0,1,0,,0', 'three charges go into one bomb, then it is empty until one more is found: ' + store);
  // the Dragon: one bomb, one shackle
  const left = await page.evaluate(() => {
    game.start();
    for (let i = 0; i < 60; i++) game.tick(1 / 60);
    game.wakeKeeper();
    for (let i = 0; i < 400; i++) ((game.skiff.hull = game.skiff.st.hull), (game.skiff.safe = 9), game.tick(1 / 60));
    const k = game.keeper,
      p = k.targets.find(q => q.role === 'plate' && q.alive);
    game.bay.launch(p.pos.clone(), p.pos.clone().set(0, -1, 0), 0, null, 'siege', 5);
    game.explode(game.bay.bombs.items.find(b => b.life > 0 && b.n === 5));
    return k.platesLeft;
  });
  check(left === 3, `the biggest blast there is, on the Sky Dragon, breaks one shackle and leaves ${left}`);
  // the button
  const size = [];
  for (const n of [0, 1, 2, 3, 4, 5]) {
    await page.evaluate(c => {
      game.start();
      for (let i = 0; i < 20; i++) game.tick(1 / 60);
      game.charges = c;
    }, n);
    await run(page, 2);
    await page.evaluate(() => Promise.all(document.getElementById('btnBomb').getAnimations().map(a => a.finished)));
    size.push(await page.evaluate(() => [document.getElementById('btnBomb').getBoundingClientRect().width, document.getElementById('bombTap').textContent]));
    if (n % 5 === 0 || n === 2) await shot(page, `bombs-button-${n}`);
  }
  check(size.every(([w], i) => !i || w > size[i - 1][0] + 1), `the button grows with every charge: ${size.map(([w]) => Math.round(w)).join(', ')} px`);
  check(size[5][1] === 'MAX' && size[4][1] === 'Siege', 'and says MAX when the store is full');
  check(!errors.length, 'bombs: no errors ' + errors.join(' | '));
  await context.close();
};
