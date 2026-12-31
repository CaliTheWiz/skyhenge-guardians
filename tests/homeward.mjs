/* The way home: that a ring stands in every world wherever nothing is going on, that it leads home and out of that world's own portal, that it is shut in a race
   and in a fight, that it is off the way and never in rock, and that whoever finds none has the menu. And what keeps the crystals in the free desert, which is
   the only thing there that can hurt. */
import { check, homeward, menuHome, openGame, run, shot } from './lib.mjs';

export default async ({ browser, url }) => {
  const { page, context, errors } = await openGame(browser, url, {
    w: 640,
    h: 360,
    seed: 4,
    desert: true,
    before: `localStorage.getItem('skyhenge-levels') ?? localStorage.setItem('skyhenge-levels', '{"all":true,"beaten":["skyhenge","sandhenge"]}')`,
  });
  const ring = () => page.evaluate(() => (game.homeward.root.visible ? { ...game.homeward.at, away: Math.round(Math.hypot(game.homeward.at.x - game.skiff.pos.x, game.homeward.at.z - game.skiff.pos.z)) } : null));
  check(await page.evaluate(() => ['leave1', 'fly'].every(id => !document.getElementById(id))), 'no button leads home');
  const kept = (at, broken = []) => page.evaluate(([at, broken]) => game.go('sandhenge', { from: { land: 'sandhenge', at, broken, score: 0, flow: 1, ship: 'interceptor' } }), [at, broken]);

  for (const [what, go, door] of [
    ['Skyhenge', () => page.evaluate(() => game.start()), null],
    ["the fox's wood", () => page.evaluate(() => game.intoWood()), 'foxwood'],
    ['the desert before the race', () => page.evaluate(() => game.goSand(false)), 'sandhenge'],
    ["the desert's crystals", () => kept('crystals'), 'sandhenge'],
    ['the free desert', () => page.evaluate(() => game.goSand(false, false, true)), 'sandhenge'],
  ]) {
    await go();
    await run(page, 40);
    const r = await ring();
    check(r && r.away > 60 && r.away < 400, `in ${what} it stands near where one comes in, and not in the way ${JSON.stringify(r)}`);
    // all round its opening there is air
    const clear = await page.evaluate(() => {
      const { at } = game.homeward,
        k = game.skiff.pos.clone(),
        g = game.sand?.on ? game.sand.gorge : null;
      let low = 99;
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        k.set(at.x + Math.cos(a) * 15 * Math.cos(at.yaw), at.y + Math.sin(a) * 15, at.z - Math.cos(a) * 15 * Math.sin(at.yaw));
        low = Math.min(low, k.y - (g ? g.height(k.x, k.z) : game.land ? -99 : game.world.ground(k.x, k.z, k.y)));
      }
      return low;
    });
    check(clear > 1, `and its opening is clear of the ground (${clear.toFixed(1)} m)`);
    await run(page, 80); // where it was not there from the start it is still coming up
    // it stands on a piece of home that lies on the ground there, with nothing in the way to either side, and shows home from however far off
    const altar = await page.evaluate(() => {
      const { altar: A, at, door } = game.homeward,
        V = game.skiff.pos.constructor,
        c = Math.cos(at.yaw),
        s = Math.sin(at.yaw),
        turf = A.turf.geometry.attributes.position,
        gap = { most: 0, least: 0 },
        k = { pos: new V(), vel: new V() };
      if (at.bed.ground)
        for (let i = 0; i < turf.count; i += 7) {
          const x = turf.getX(i),
            z = turf.getZ(i),
            over = at.y + turf.getY(i) - game.sand.gorge.height(at.x + x * c + z * s, at.z - x * s + z * c);
          gap.most = Math.max(gap.most, over);
          gap.least = Math.min(gap.least, over);
        }
      const push = (x, y, z) => {
        k.pos.set(at.x + x * c + z * s, at.y + y, at.z - x * s + z * c);
        k.vel.set(0, 0, 0);
        const was = k.pos.clone();
        A.keep(k);
        return was.distanceTo(k.pos);
      };
      let way = 0;
      for (let z = -60; z <= 60; z += 2) for (const x of [-10, 0, 10]) for (const y of [-9, 0, 10]) way = Math.max(way, push(x, y, z));
      return { stands: A.root.visible, gap, way, stone: push(25.5, -8, 9.5), sharp: door.getW(0), solid: A.solid.length };
    });
    check(altar.stands && altar.sharp === 1 && altar.gap.most < 0.6 && altar.gap.least > -0.1, `it stands on a piece of home that lies on the ground ${JSON.stringify(altar)}`);
    check(!altar.way && altar.stone > 0.5, `nothing of which is in the way through, though its stones stop a ship ${JSON.stringify([what, altar.way, altar.stone])}`);
    check(await homeward(page), `flying through it leads home from ${what}`);
    const out = await page.evaluate(id => (id ? game.skiff.pos.distanceTo(game.home.outOf(id)) : 0), door);
    check(out < 40, `out of the portal of ${what} (${out.toFixed(0)} m)`);
    check(!(await ring()) && !(await page.evaluate(() => game.land)), 'where there is none, and nothing of the world is left');
  }

  // the den, from which one goes to the oasis, and from there home
  const den = await page.evaluate(() => {
    game.goSand(false, false, true);
    const S = game.sand,
      { den } = S.gorge,
      k = game.skiff,
      { at } = S.nook,
      cage = S.captive.root.position.clone();
    for (let h = 175; h > 50; h -= 2) (k.pos.set(den.x, den.y + h, den.z), k.vel.set(0, 0, 0), game.tick(1 / 60));
    for (let i = 0; i < 60; i++) (k.pos.set(den.x, den.y + 50, den.z), k.vel.set(0, 0, 0), game.tick(1 / 60));
    const door = den.put(0, 0, -den.r, k.pos.clone()),
      flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    return { up: S.nook.open && S.nook.root.visible, home: game.homeward.root.visible && flat(game.homeward.at, den) < den.r, door: flat(at, door), wall: den.r - flat(at, den), cage: flat(at, cage), middle: flat(cage, den), roof: den.top(at.x, at.z) - at.y, floor: at.y - den.floor(at.x, at.z), side: Math.abs((at.x - den.x) * Math.cos(den.yaw) - (at.z - den.z) * Math.sin(den.yaw)) };
  });
  check(den.up && den.door < 110 && den.side > 50 && den.wall > 25 && den.roof > 25 && den.floor > 23, `a ring stands in the den, beside the door that is shut ${JSON.stringify(den)}`);
  check(den.middle < 1 && den.cage > 70 && den.cage < 130, 'next to the cage, which is in the middle as ever');
  await shot(page, 'homeward-den');
  /** Flies into the ring at the side of the den, and says where that led. */
  const nook = () =>
    page.evaluate(() => {
      const S = game.sand,
        k = game.skiff,
        at = S.nook.at.clone(),
        to = at.clone();
      for (let i = 0; i < 400 && k.pos.distanceTo(at) < 260; i++) {
        to.copy(at).sub(k.pos).setLength(36);
        k.vel.copy(to);
        k.pos.addScaledVector(to, 1 / 60);
        game.tick(1 / 60);
      }
      return { state: S.state, dawn: S.dawn >= 0, lake: Math.hypot(k.pos.x - S.oasis.mid.x, k.pos.z - S.oasis.mid.z), playing: game.state };
    });
  const out = await nook();
  check(!den.home && out.state === 'free' && !out.dawn && out.lake < 320 && out.playing === 'PLAYING', `which leads to the oasis and not home ${JSON.stringify([den.home, out])}`);
  // both ways of coming to the oasis have the way home in the picture, on a screen held upright too
  const seen = () =>
    page.evaluate(() => {
      const { at } = game.homeward,
        k = game.skiff;
      if (!at || !game.homeward.root.visible) return null;
      const turn = Math.atan2(k.pos.x - at.x, k.pos.z - at.z) - game.rig.yaw;
      return [Math.hypot(at.x - k.pos.x, at.y - k.pos.y, at.z - k.pos.z), Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)))];
    });
  await run(page, 5);
  const near = await seen();
  check(near && near[0] < 200 && near[1] < 0.42, `the way home is in sight as one comes out there ${JSON.stringify(near)}`);
  await shot(page, 'homeward-oasis');
  check(await homeward(page), 'and leads home');

  // shut in the race and the fights
  await page.evaluate(() => game.goSand(true));
  await run(page, 60);
  check(!(await ring()), 'there is none in a race');
  await menuHome(page);
  await run(page, 20);
  check(await page.evaluate(() => game.stage === 'home'), 'but the menu leads home');
  await kept('den');
  await run(page, 60);
  check(!(await ring()), 'nor with the scorpion');
  // once that is free, the ring at the side opens with the one in the middle, and through it the oasis comes back as through the other
  const won = await page.evaluate(() => {
    const S = game.sand,
      k = game.skiff,
      { den } = S.gorge,
      before = S.nook.root.visible;
    S.state = 'won';
    S.boss.mode = 'freed';
    for (let i = 0; i < 420; i++) (k.pos.set(den.x, den.y + 60, den.z + 60), k.vel.set(0, 0, 0), game.tick(1 / 60));
    return { before, mid: S.way.open, side: S.nook.open, home: S.exits() };
  });
  check(!won.before && won.mid && won.side && !won.home, `both rings to the oasis open when it is free ${JSON.stringify(won)}`);
  const again = await nook();
  check(again.state === 'free' && again.dawn && again.lake < 320, `and the one at the side brings the oasis back as well ${JSON.stringify(again)}`);
  check(!(await page.evaluate(() => game.sand.exits())), 'with nothing in front of that');
  for (let i = 0; i < 40 && !(await page.evaluate(() => game.sand.exits())); i++) await run(page, 30);
  await run(page, 100);
  check(await ring(), 'but the way home opens after it');
  await page.evaluate(() => game.goHome());

  // what keeps the wells
  const wells = await page.evaluate(() => {
    game.goSand(false, false, true);
    const S = game.sand,
      k = game.skiff,
      go = n => {
        for (let i = 0; i < n; i++) game.tick(1 / 60);
      },
      by = (w, far) => {
        S.gorge.jump([1550, 3600, 5600, 7500, 10200][w.i]);
        for (let i = 0; i < 100; i++) (k.pos.set(w.at.x + far, w.at.y + 26, w.at.z), k.vel.set(0, 0, 0), game.tick(1 / 60));
      },
      up = () => S.guards.marks.filter(m => m.alive).length,
      out = { kinds: [], quiet: [up(), k.whole] };
    for (const w of S.wells.list) {
      by(w, 120);
      const band = Object.values(S.guards.bands).find(b => b.post === w.post);
      out.kinds.push([band.kind, up(), k.whole, band.guards.every(o => Math.abs(o.root.position.y - w.at.y) < 40)]);
    }
    const [w] = S.wells.list,
      runes = game.shop.runes,
      { score } = game;
    by(w, 120);
    const m = S.guards.marks.find(q => q.alive);
    S.struck(m, 99, 'shot');
    out.felled = [up(), game.shop.runes - runes, game.score - score];
    // knocked out: back in a moment, a way off, with nothing lost
    k.safe = 0;
    k.damage(999, 1, 0);
    go(20);
    out.down = [k.dead, game.state];
    go(110);
    out.back = [k.dead, game.state, k.hull === k.st.hull, Math.round(k.pos.distanceTo(w.at)), up(), k.whole];
    // whoever leaves finds them whole again, until the crystal is broken
    by(w, 700);
    by(w, 120);
    out.again = up();
    S.struck(w.mark, 99, 'shot');
    go(5);
    out.open = [w.open, up(), k.whole];
    by(w, 700);
    by(w, 120);
    out.after = up();
    return out;
  });
  check(wells.quiet[0] === 0 && wells.quiet[1], 'nothing in the free desert is after anybody by the oasis');
  check(wells.kinds.every(q => q[1] >= 3 && !q[2] && q[3]) && new Set(wells.kinds.map(q => q[0])).size === 3, `but each crystal in a well is kept, by three kinds in turn ${JSON.stringify(wells.kinds)}`);
  check(wells.felled[0] === 3 && !wells.felled[1] && !wells.felled[2], `they can be shot down, for no runes and no points ${wells.felled}`);
  check(wells.down[0] && wells.back[1] === 'PLAYING' && !wells.back[0] && wells.back[2] && wells.back[3] > 210 && wells.back[3] < 420 && !wells.back[4] && wells.back[5], `whoever they knock out is back a way off with a whole ship ${JSON.stringify([wells.down, wells.back])}`);
  check(wells.again === 4, `they are all there the next time ${wells.again}`);
  check(wells.open[0] && !wells.open[1] && wells.open[2] && !wells.after, `and gone for good with the crystal ${JSON.stringify([wells.open, wells.after])}`);
  check(!errors.length, 'no errors ' + errors.slice(0, 3));
  await context.close();

  // the first time through Skyhenge there is no home yet
  const first = await openGame(browser, url, { w: 640, h: 360, fresh: true });
  await first.page.evaluate(() => game.start());
  await run(first.page, 40);
  check(!(await first.page.evaluate(() => game.homeward.root.visible)), 'and none stands in Skyhenge before there is a home');
  await first.context.close();
};
