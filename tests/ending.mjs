/* A won run: the Void Titan falls, nothing new loads, and Skyhenge turns into home round the ship. In a run its rings stand there sealed, the sun is
   gone, and the Titan hangs over the islands. */
import { check, openGame, run, shot } from './lib.mjs';

const SIZES = [
  ['upright', { w: 393, h: 660, phone: true, insets: { left: 0, right: 0, top: 47, bottom: 34 } }],
  ['small-upright', { w: 375, h: 548, phone: true }],
  ['sideways', { w: 852, h: 342, phone: true, insets: { left: 59, right: 59, top: 0, bottom: 21 } }],
  ['desktop', { w: 1280, h: 720 }],
];
/** Puts into the page: `titan()`, which takes up a run at the Void Titan, `fell()`, which strikes it down there, `fly(s)`, and `all()`, everything
    about the map that home and a run differ in. */
const HELP = () => {
  window.fly = s => {
    for (let i = 0; i < s * 60; i++) game.tick(1 / 60);
  };
  window.titan = () => {
    game.checkpoint = { ship: game.ship, broken: [], score: 4321, left: 100, spent: 225, flow: 3, at: 'warden', canyon: 100 };
    game.start(true);
    for (let i = 0; i < 240; i++) ((game.skiff.hull = game.skiff.st.hull), game.tick(1 / 60));
  };
  window.fell = () => {
    const s = game.skiff,
      yaw = Math.atan2(40, 137);
    s.reset(40, 120, yaw);
    s.pos.y = s.mark.y = 75;
    game.rig.yaw = game.inp.yaw = yaw;
    game.rig.pitch = game.inp.pitch = 0;
    game.rig.snap = true;
    game.warden.core.alive = true;
    game.warden.core.hp = 1;
    game.warden.phase = 'last';
    game.coreHit(50);
  };
  window.all = () => {
    const { world: w, home: h, keeper: k } = game,
      seen = o => {
        for (; o; o = o.parent) if (!o.visible) return false;
        return true;
      },
      part = o => (o ? +seen(o) + o.scale.x.toFixed(2) : '-'),
      p = game.bay.pickups;
    return {
      stage: game.stage,
      state: game.state,
      classes: ['home', 'fight'].map(c => document.body.classList.contains(c)),
      walls: [w.colliders.length, Math.round(w.colliders.reduce((a, c) => a + c.top, 0)), w.hoops.length, w.calmed, w.lid],
      rings: w.rings.map(r => [r.stone, r.glow, r.disc].map(part)),
      gates: w.gates.map(g => [g.ring, g.rot].map(part)),
      rocks: w.airways.loose.seen.map(m => [m.visible, Math.round(m.instanceMatrix.array.reduce((a, b) => a + b, 0))]),
      ships: h.stands.map(s => [s.ship, s.won, seen(s.spot), s.spot.position.y.toFixed(1), seen(s.spirit), !!s.hull]),
      place: [seen(h.forge.spot), h.forge.spot.position.y.toFixed(2), seen(h.primer.spot), h.primer.spot.position.y.toFixed(2), h.gongs.map(g => g.alive)],
      doors: h.doors.map(d => [d.id, d.open, d.sheet.open, seen(d.seal.spot), !!d.seal.bonds?.crystals.visible, d.seal.k.toFixed(1)]),
      ground: h.growth.list.map(p => [p.edge, p.crystals.filter(c => c.parts[0].visible).length, p.own.map(c => c.parts[0].data.aLife[0])]),
      left: [p.barrels.map(b => b.alive && b.cage.visible), p.shells.map(s => s.body.visible), p.charges.map(c => c.root.visible)],
      foes: [game.crystals.left, game.drones.list.filter(d => d.alive).map(d => d.home), game.foes.list.filter(f => f.alive).length],
      fliers: [seen(h.flock.spot), h.flock.spot.position.y.toFixed(2), h.flock.state, h.flock.sleepers.map(q => q.k)],
      titan: [game.warden.root.visible, game.warden.robe.visible, game.eclipse],
      dragon: [k.settled, k.phase],
      ship: [game.skiff.whole, game.skiff.hull === game.skiff.st.hull, game.scale, game.time],
    };
  };
};

export default async ({ browser, url }) => {
  /* what a win puts up, on every screen */
  const card = async ([name, size]) => {
    const { page, context, errors } = await openGame(browser, url, { ...size, fresh: true });
    await page.evaluate(HELP);
    const say = () =>
      page.evaluate(({ left = 0, right = 0, top = 0 }) => {
        const e = document.getElementById('won'),
          parts = [...e.querySelectorAll('svg, b, span')].filter(q => getComputedStyle(q).display !== 'none').map(q => q.getBoundingClientRect());
        return {
          on: +getComputedStyle(e).opacity > 0.9,
          text: document.getElementById('wonTime').textContent + ' / ' + [...document.querySelectorAll('#wonSay span')].map(s => s.textContent).join(' / '),
          fits: parts.length > 2 && parts.every(a => a.left >= left && a.right <= innerWidth - right && a.top >= top && a.bottom < innerHeight * 0.55),
        };
      }, size.insets ?? {});
    await page.evaluate(() => titan());
    check(!(await say()).on, `${name}: nothing is said of a win before there is one`);
    await page.evaluate(() => {
      fell();
      fly(3);
      game.touch.sync();
      game.draw();
      for (const id of ['won', 'medal']) for (const a of document.getElementById(id).getAnimations()) (a.pause(), (a.currentTime = 3000));
    });
    const s = await say(),
      at = await page.evaluate(() => ({ state: game.state, stage: game.stage, summary: getComputedStyle(document.getElementById('summary')).visibility === 'visible' && document.getElementById('summary').classList.contains('on') }));
    check(at.state === 'PLAYING' && at.stage === 'home' && !at.summary, `${name}: you fly on through the win, with no screen in between ${JSON.stringify(at)}`);
    check(s.on && s.fits && /^3:4\d.* \/ Score [\d,]+$/.test(s.text), `${name}: its time and score stand over the view ${JSON.stringify(s)}`);
    await shot(page, `ending-${name}`);
    await page.evaluate(() => document.getElementById('won').getAnimations().forEach(a => a.finish()));
    check(!(await say()).on, `${name}: and go again by themselves`);
    // and then the skin that was won, by itself
    const skin = await page.evaluate(() => {
      const u = game.unveil,
        early = u.root.visible;
      fly(7.2);
      game.touch.sync();
      game.draw();
      const p = u.root.position.clone().project(game.camera),
        r = (u.root.scale.x * 0.95) / (3 * Math.tan((game.camera.fov * Math.PI) / 360)),
        { hull } = u,
        seat = () => game.home.stands.find(s => s.ship === game.ship);
      const out = { early, shown: u.root.visible && !!hull && hull === seat().hull, fits: p.y + r < 1 && r < game.camera.aspect && p.y - r > -0.2, skin: game.skinOn };
      window.after = () => (fly(3), !u.root.visible && hull.group.parent === seat().seat && hull.group.visible);
      return out;
    });
    check(!skin.early && skin.shown && skin.fits && skin.skin === 'craft' && !(await say()).on, `${name}: then the skin that was won is shown over the ship, which keeps its own ${JSON.stringify(skin)}`);
    await shot(page, `ending-skin-${name}`);
    check(await page.evaluate(() => after()), `${name}: and stands in its place at home`);
    check(!errors.length, `${name}: no errors ${errors.join(' | ')}`);
    await context.close();
  };

  /* the world, before, during and after */
  const world = async () => {
    const { page, context, errors } = await openGame(browser, url, { fresh: true, before: () => localStorage.getItem('skyhenge-levels') ?? localStorage.setItem('skyhenge-levels', '{"all":false,"beaten":[]}') });
    await page.evaluate(HELP);
    const sealed = await page.evaluate(() => {
      game.start();
      fly(1);
      const a = all(),
        hit = game.home.doors.slice(1).map(d => {
          const s = game.skiff;
          s.safe = 9;
          s.pos.set(d.at.x + d.nx * 24 * d.size, d.at.y, d.at.z + d.nz * 24 * d.size);
          s.vel.set(-d.nx * 60, 0, -d.nz * 60);
          for (let i = 0; i < 70; i++) {
            s.hull = s.st.hull;
            game.inp.yaw = game.rig.yaw = Math.atan2(d.nx, d.nz);
            game.tick(1 / 60);
            if ((s.pos.x - d.at.x) * d.nx + (s.pos.z - d.at.z) * d.nz < 0) return d.id;
          }
          return '';
        });
      return { doors: a.doors, ships: a.ships.some(s => s[2]), place: a.place, stage: game.stage, through: hit.join('') };
    });
    check(sealed.doors.slice(1).every(d => d[3] && d[4] && !d[2] && d[5] === '0.0') && !sealed.doors[0][3], 'in a run every ring but the Sun Gate stands sealed ' + JSON.stringify(sealed.doors));
    check(!sealed.ships && !sealed.place[0] && !sealed.place[2], 'and nothing else of home is there yet');
    check(!sealed.through && sealed.stage === 'canyon', 'and none of them lets you through ' + sealed.through);

    const first = await page.evaluate(() => {
      titan();
      const fed = game.home.dens.map(() => 0),
        w = game.warden;
      game.home.dens.forEach((d, i) => {
        const take = d.take;
        d.take = (p, hard) => (take(p, hard), fed[i]++);
      });
      fell();
      const same = [game.state, game.stage, game.home.doors[1].sheet.open],
        pos = game.skiff.pos.clone();
      fly(0.5);
      const step = game.skiff.pos.distanceTo(pos);
      fly(1);
      const mid = all();
      game.pause();
      const held = [game.state];
      game.resume();
      held.push(game.state, game.stage);
      let burst = 0;
      for (let i = 0; i < 60 * 12 && !burst; i++) (game.tick(1 / 60), (burst = game.home.doors[1].sheet.open ? i / 60 + 1.5 : 0));
      const fled = [fed, w.fleeing, w.robe.visible, w.head.visible && w.root.visible];
      fly(16);
      const here = all();
      game.goHome();
      fly(16);
      return { same, step, mid, held, burst, fled, here, home: all() };
    });
    check(first.same.join() === 'PLAYING,home,false' && first.step < 30, `the ship is where it was when the Titan falls (${first.step.toFixed(0)} m on)`);
    check(first.held.join() === 'PAUSED,PLAYING,home', 'it can be paused half way');
    check(first.burst > 3 && first.burst < 10, `the first portal bursts open while you are there to see it (${first.burst.toFixed(1)} s)`);
    check(first.fled[0].every(n => n > 20) && !first.fled.slice(1).some(Boolean), 'and by then all of the Titan has gone into the sealed ones, some into each ' + JSON.stringify(first.fled));
    const odd = (a, b) => Object.keys(a).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map(k => `${k}: ${JSON.stringify(a[k])} is not ${JSON.stringify(b[k])}`);
    check(!odd(first.here, first.home).length, 'what it has turned into is home, just as you find it when you come back ' + odd(first.here, first.home));
    check(first.home.doors.filter(d => d[2]).map(d => d[0]).join() === 'skyhenge,sandhenge', 'with the next world open, and the others still shut');

    // again, by the Sun Gate, with more won: every portal starts sealed, and they burst one after another
    const again = await page.evaluate(() => {
      for (const l of ['sandhenge']) game.progress.beat(l);
      game.goHome();
      titan();
      const shut = all().doors.slice(1).every(d => !d[2] && d[4]);
      fell();
      const at = {};
      for (let i = 0; i < 60 * 16; i++) {
        game.tick(1 / 60);
        for (const d of game.home.doors.slice(1)) if (d.sheet.open) at[d.id] ??= i / 60;
      }
      return { shut, at: Object.values(at), due: game.home.doors.filter(d => d.open).length - 1, stage: game.stage };
    });
    check(again.shut && again.due > 0 && again.at.length === again.due && again.at.every((t, i) => !i || t > again.at[i - 1] + 0.5) && again.stage === 'home', 'on a later run the open portals are sealed too, and burst open again one by one ' + JSON.stringify(again));

    // straight back through the Sun Gate as it falls, and leaving half way
    const odds = await page.evaluate(() => {
      titan();
      fell();
      fly(1);
      const g = game.home.doors[0],
        s = game.skiff;
      s.pos.set(g.at.x + g.nx * 20, g.at.y, g.at.z + g.nz * 20);
      s.vel.set(-g.nx * 70, 0, -g.nz * 70);
      game.inp.yaw = game.rig.yaw = Math.atan2(g.nx, g.nz);
      fly(0.7);
      const gate = [game.stage, game.state, !!game.going];
      game.goHome();
      fly(16);
      const left = all();
      titan();
      fell();
      fly(2);
      game.start();
      const w = game.world;
      return { gate, left, run: [w.rings.every(r => r.gate || (r.stone.visible && r.stone.scale.x > 0.5)), w.airways.loose.seen.every(m => m.visible), !w.calmed, game.crystals.left === 4, game.scale === 1, !game.skiff.whole], shut: all().doors.slice(1).every(d => !d[2]) };
    });
    check(odds.gate.join() === 'home,PLAYING,false', 'nobody is taken back into a run by the Sun Gate while it changes ' + odds.gate);
    const { doors: _, ...rest } = odds.left,
      { doors: __, ...was } = first.home;
    check(!odd({ ...rest, ships: 0 }, { ...was, ships: 0 }).length, 'leaving half way and coming back is home too ' + odd({ ...rest, ships: 0 }, { ...was, ships: 0 }));
    check(odds.run.every(Boolean) && odds.shut, 'and a run started half way is a whole run ' + odds.run);
    check(!errors.length, `no errors ${errors.join(' | ')}`);
    await context.close();
  };
  /* what comes before: the Titan has the sun all along, and hangs over the islands until their last crystal breaks */
  const over = async () => {
    const { page, context, errors } = await openGame(browser, url, { fresh: true, before: () => localStorage.getItem('skyhenge-levels') ?? localStorage.setItem('skyhenge-levels', '{"all":false,"beaten":[]}') });
    await page.evaluate(HELP);
    const at = await page.evaluate(() => {
      const w = game.warden,
        s = game.skiff,
        dark = [game.eclipse],
        full = () => (s.hull = s.st.hull);
      game.start();
      fly(1);
      dark.push(game.eclipse);
      game.checkpoint = { ship: game.ship, broken: [], score: 0, left: 100, spent: 225, flow: 1, at: 'islands', canyon: 100 };
      game.start(true);
      game.drones.dismiss();
      const seen = [w.phase, w.root.visible, w.active];
      let low = 1e9,
        thrown = 0;
      const down = game.audio.plunge;
      game.audio.plunge = (...a) => (thrown++, down.apply(game.audio, a));
      for (let i = 0; i < 60 * 40; i++) {
        full();
        s.safe = 9;
        game.tick(1 / 60);
        if (i % 60) continue;
        w.root.updateMatrixWorld(true);
        w.root.traverseVisible(o => {
          const g = o.geometry;
          if (!g || o === w.halo) return;
          g.boundingBox ?? g.computeBoundingBox();
          low = Math.min(low, g.boundingBox.clone().applyMatrix4(o.matrixWorld).min.y);
        });
      }
      dark.push(game.eclipse);
      /** The cords as they are now: h held, c cut, - none. And the furthest any held one is from its crystal, and where they meet from the Titan's heart. */
      const cords = () => w.tethers.list.map(q => ({ none: '-', held: 'h', cut: 'c' })[q.state]).join(''),
        ends = [0, 0],
        ties = [cords()];
      w.tethers.list.forEach((q, i) => {
        ends[0] = Math.max(ends[0], q.from.distanceTo(game.crystals.list[i + 4].pos));
      });
      ends[1] = w.tethers.heart.distanceTo(w.heart.getWorldPosition(game.camera.position.clone()));
      game.shatter(game.crystals.list[5]);
      game.hitstop = 0;
      for (const t of [0.1, 1.4]) (full(), fly(t), ties.push(cords()));
      /** One thrown at a ship that hovers and then goes on doing that, or gets out from under it: seconds it was warned, and what it cost. */
      const under = go => {
        for (const d of game.drones.list) d.alive = false;
        s.reset(0, 190, 0);
        s.pos.y = s.mark.y = 90;
        s.safe = 0;
        full();
        w.hurls.reset();
        w.next = 1.4;
        let warned = 0,
          cost = 0;
        for (let i = 0; i < 60 * 5; i++) {
          const fly = w.hurls.list.some(h => h.state === 'flying');
          if (fly) warned += 1 / 60;
          if (go && fly && warned > 0.7) s.vel.set(45, 0, 0);
          game.tick(1 / 60);
          if (w.hurls.list.some(h => h.state === 'open')) {
            cost = s.st.hull - s.hull;
            break;
          }
        }
        return [+warned.toFixed(2), cost];
      };
      const still = under(false),
        moved = under(true),
        text = document.getElementById('toast')?.textContent ?? '';
      full();
      game.crystals.clear([4, 5, 6, 7, 8]);
      fly(2);
      game.shatter(game.crystals.list[9]); // the last one, which brings it down
      game.hitstop = 0;
      const from = w.home.y,
        way = [];
      for (let i = 0; i < 60 * 4; i++) {
        full();
        game.tick(1 / 60);
        if (i % 40 === 0) way.push(Math.round(w.home.y));
        if (i === 10 || i === 100) ties.push(cords());
      }
      dark.push(game.eclipse);
      return { dark, seen, low, thrown, still, moved, text, from, way, ties, ends, phase: w.phase };
    });
    check(at.dark.every(e => e === 1), 'the sun is gone from the first menu to the fight with the Titan ' + at.dark);
    check(at.seen.join() === 'watch,true,false', 'which hangs over the islands and cannot be shot yet ' + at.seen);
    check(at.low > 198, `higher than any ship flies (its lowest is at ${at.low.toFixed(0)} m)`);
    check(at.ties[0] === 'hhhhhh' && at.ends[0] < 0.5 && at.ends[1] < 18, 'each crystal is tied to its heart ' + JSON.stringify([at.ties[0], at.ends]));
    check(at.ties[1] === 'hchhhh' && at.ties[2] === 'h-hhhh', 'one that breaks lets go, and the others hold ' + at.ties);
    check(at.ties[3] === '-----c' && at.ties[4] === '------', 'and the last lets go as it comes down ' + at.ties);
    check(at.thrown >= 3 && at.thrown <= 7, `it throws something down now and then (${at.thrown} in 40 s)`);
    check(at.still[1] > 0 && at.still[0] > 1.4, 'which hits whoever stays where it is marked ' + at.still);
    check(at.moved[1] === 0, 'and nobody who moves when it is ' + at.moved);
    check(at.from > 250 && at.way.at(-1) < 90 && at.way.every((y, i) => !i || y <= at.way[i - 1] + 3) && at.phase === 'anchors', 'and it comes down when the last crystal breaks ' + JSON.stringify([at.from, at.way, at.phase]));
    check(!errors.length, `no errors ${errors.join(' | ')}`);
    await context.close();
  };
  await Promise.all([over(), world(), ...SIZES.map(card)]);
};
