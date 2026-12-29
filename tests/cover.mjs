/* Rock is cover. Nothing takes aim or fires at a ship it cannot see: one under an island is safe from what stands on top, and one over a
   shelf from what is in the cavern below. Getting behind rock calls off an aim and a shot already on its way. In the open they all still
   attack, which is measured too, or a game with no enemies would pass. */
import { check, openGame } from './lib.mjs';

/** Runs in the page. `watch(at, seconds)` holds the ship at a point and counts what is aimed and fired at it with and without a clear line. */
const setup = at => {
  const g = game,
    W = g.world,
    s = g.skiff,
    V = s.pos.constructor,
    CLOUDS = -32;
  g.toTitle();
  g.checkpoint = at ? { ship: g.ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at } : null;
  g.start(!!at);
  if (g.state === 'PAUSED') g.resume();
  // measured finely and by itself, not with what the enemies use
  window.open = (a, b) => {
    const n = Math.ceil(a.distanceTo(b) / 0.5),
      p = new V();
    for (let i = 1; i < n; i++) if ((p.lerpVectors(a, b, i / n), W.solid(p.x, p.y, p.z))) return false;
    if ((a.y - CLOUDS) * (b.y - CLOUDS) >= 0 || Math.min(Math.abs(a.y - CLOUDS), Math.abs(b.y - CLOUDS)) < 10) return true;
    p.lerpVectors(a, b, (CLOUDS - a.y) / (b.y - a.y));
    return W.wells.some(w => Math.hypot(w.x - p.x, w.y - p.z) < w.z + 4);
  };
  window.hold = p => {
    s.pos.copy(p);
    s.vel.set(0, 0, 0);
    s.climb = s.lift = 0;
    s.hull = s.st.hull;
    g.time = Math.max(g.time, 90);
    g.tick(1 / 60);
  };
  window.foes = () => [...g.drones.list, ...g.foes.list].filter(f => f.alive);
  window.aims = f => f.state === 'charge' || f.state === 'aim';
  const launch = g.drones.launch.bind(g.drones);
  let count = null;
  g.drones.launch = (from, aim, src, ...rest) => {
    if (count) count[open(from, s.pos) ? 'seen' : 'blind']++;
    return launch(from, aim, src, ...rest);
  };
  window.watch = (p, seconds) => {
    for (let i = 0; i < 20; i++) hold(p); // the ship has jumped here from far off, which nothing sees until its next glance
    count = { seen: 0, blind: 0, aimed: 0, near: 0 };
    const lost = new Map();
    for (let i = 0; i < seconds * 60; i++) {
      hold(p);
      for (const f of foes()) {
        if (f.pos.distanceTo(p) < 115) count.near = Math.max(count.near, foes().filter(q => q.pos.distanceTo(p) < 115).length);
        const n = aims(f) && !open(f.pos, s.pos) ? (lost.get(f) ?? 0) + 1 : 0;
        lost.set(f, n);
        if (n === 18) count.aimed++; // a third of a second at something it cannot see
      }
    }
    const got = count;
    count = null;
    return got;
  };
  /** Middles of the air under an island, or over it. */
  window.beside = (i, over) => {
    const isl = W.islands[i];
    return [[0, 0], [0.45, 0], [-0.3, 0.4], [-0.2, -0.45]]
      .map(([x, z]) => new V(isl.x + x * isl.R, 0, isl.z + z * isl.R))
      .map(p => p.setY(over ? W.ground(p.x, p.z, isl.base + 20) + 9 : isl.base - isl.depth - 9))
      .filter(p => !W.solid(p.x, p.y, p.z) && p.y > W.ground(p.x, p.z, p.y) + 4);
  };
  for (let i = 0; i < 200; i++) g.tick(1 / 60);
};
const total = list => list.reduce((a, b) => ({ seen: a.seen + b.seen, blind: a.blind + b.blind, aimed: a.aimed + b.aimed, near: a.near + b.near }), { seen: 0, blind: 0, aimed: 0, near: 0 });
const report = (r, where) => {
  check(r.near > 0, `${where}: there is something close enough to attack (${r.near})`);
  check(!r.blind && !r.aimed, `${where}: nothing attacks through rock or cloud (${r.blind} shots, ${r.aimed} times taking aim)`);
};

export default async ({ browser, url }) => {
  const { page, errors } = await openGame(browser, url, { seed: 5, w: 480, h: 300 });
  await page.evaluate(setup, 'islands');
  report(total(await page.evaluate(() => [3, 4, 10, 12, 13].flatMap(i => beside(i, false).map(p => watch(p, 8))))), 'under the islands');

  const out = await page.evaluate(() => {
    const V = game.skiff.pos.constructor;
    return foes().filter(f => f.kind === 'drone' || f.kind === 'turret').map(f => {
      const from = f.pos.clone();
      for (let k = 0; k < 40; k++) {
        const p = from.clone().add(new V(Math.cos(k * 2.4) * 45, 10, Math.sin(k * 2.4) * 45));
        if (!game.world.solid(p.x, p.y, p.z) && open(from, p)) return { kind: f.kind, ...watch(p, 9) };
      }
    }).filter(Boolean);
  });
  check(out.length > 5 && out.every(r => r.seen), `in the open they all still fire (${out.map(r => r.seen).join(', ')} shots)`);
  check(!out.some(r => r.blind), 'and none of those shots is through rock');

  const duck = await page.evaluate(() => {
    const d = foes().find(f => f.kind === 'drone' && beside(13, false).length && f.home === 9),
      under = beside(13, false)[0],
      V = under.constructor,
      up = d.pos.clone().add(new V(0, 26, 34)),
      others = foes().filter(f => f !== d),
      quiet = () => others.forEach(f => (f.cool = 9));
    let n = 0;
    d.relax(0.5); // from the start of an aim, not the end of one
    while (d.state !== 'charge' && n++ < 900) (quiet(), hold(up));
    for (let i = 0; i < 20; i++) hold(up);
    const aimed = d.state === 'charge';
    let held = 0;
    while (d.state === 'charge' && held < 120) (quiet(), hold(under), held++);
    // and again, this time with the shot in the air
    for (n = 0; !game.drones.orbs.items.some(o => o.life > 0 && o.src === d) && n < 900; n++) (quiet(), hold(up));
    const o = game.drones.orbs.items.find(q => q.life > 0 && q.src === d);
    for (let i = 0; i < 12; i++) hold(under);
    const way = o.v.clone().normalize();
    let turned = 0;
    for (let i = 0; i < 90 && o.life > 0; i++) (quiet(), hold(under), (turned = Math.max(turned, way.angleTo(o.v))));
    return { aimed, held, turned };
  });
  check(duck.aimed && duck.held < 18, `getting under the island calls off an aim (${duck.held} frames)`);
  check(duck.turned < 0.02, `and a shot in the air stops turning after the ship (${duck.turned.toFixed(2)} radians)`);

  await page.evaluate(setup, null);
  report(total(await page.evaluate(() => (game.crystals.list.forEach((c, i) => i < 4 && !c.alive && game.crystals.wake(1)), game.drones.wake(), [19, 20, 21].flatMap(i => beside(i, true).map(p => watch(p, 8)))))), 'over the shelves in the canyon');
  check(!errors.length, 'no errors ' + errors.join(' '));
  await page.close();
};
