/* The five wells on the open way to the scorpion's den and the creature that is held there: that any ship breaks a crystal by shooting it, that the water
   comes, fills its pool and stays, that nothing but the fifth well opens the cage, and that flying up to what was in it wins the Spark's skin, once and in silence. */
import { check, openGame } from './lib.mjs';

export default async ({ browser, url }) => {
  const { page, errors } = await openGame(browser, url, {
    w: 640,
    h: 360,
    seed: 7,
    desert: true,
    before: `localStorage.getItem('skyhenge-levels') ?? localStorage.setItem('skyhenge-levels', '{"all":false,"first":"interceptor","had":["interceptor","dragonfly","manta"],"beaten":["skyhenge","sandhenge"]}')`,
  });
  const tools = () =>
    page.evaluate(() => {
      game.draw = () => {};
      window.push = { throttle: 0, steer: 0, fire: false };
      const merge = game.touch.merge.bind(game.touch);
      game.touch.merge = (i, dt) => {
        merge(i, dt);
        Object.assign(i, push);
      };
      window.go = (n, f) => {
        let i = 0;
        for (; i < n && !f?.(); i++) game.tick(1 / 60);
        return i;
      };
      window.said = [];
      const toast = game.hud.toast;
      game.hud.toast = t => (/^Runes/.test(t) || said.push(t), toast.call(game.hud, t));
      game.goSand(false, false, true);
      window.S = game.sand;
      window.W = S.wells;
      window.C = S.captive;
      /** Puts the ship so far from a spot and so high over it, looking at it. */
      window.face = (at, far, high, side = 0) => {
        const k = game.skiff;
        k.pos.set(at.x + Math.sin(side) * far, at.y + high, at.z + Math.cos(side) * far);
        k.vel.set(0, 0, 0);
        k.yaw = game.rig.yaw = game.inp.yaw = Math.atan2(k.pos.x - at.x, k.pos.z - at.z);
        game.rig.pitch = game.inp.pitch = Math.atan2(at.y - k.pos.y, Math.hypot(at.x - k.pos.x, at.z - k.pos.z));
        S.was = S.gorge.near(k.pos.x, k.pos.z).s;
        S.gorge.jump(S.was);
      };
      /** Down through the hole in the roof. */
      window.drop = () => {
        const o = C.root.position,
          k = game.skiff;
        for (let h = 175; h > 60; h -= 2) {
          k.pos.set(o.x + 42, o.y + h, o.z);
          k.vel.set(0, -60, 0);
          go(1);
        }
        k.vel.set(0, 0, 0);
      };
    });
  await tools();

  // the wells, each with another ship and the last with a bomb, from the way one comes by
  const wells = await page.evaluate(() => {
    const out = [];
    W.list.forEach((w, i) => {
      const { mark } = w,
        ship = ['dragonfly', 'vanguard', 'orrery', 'phantom', 'interceptor'][i];
      game.pick(ship, true);
      face(mark.pos, 50, 8, S.gorge.at(w.s ?? [1550, 3600, 5600, 7500, 10200][i]).yaw);
      go(3);
      const dry = !w.open && !w.jet.visible && w.green.every(o => !o.visible);
      push.fire = i < 4;
      if (i === 4) {
        game.bombT = game.bombGap = 0;
        game.charges = 5;
      }
      let t = 0;
      while (!w.open && t++ < 60 * 12) {
        if (i === 4 && t % 200 === 1) {
          game.bombT = 0;
          game.bombBuffer = 0.15;
        }
        go(1);
      }
      push.fire = false;
      const others = W.list.slice(i + 1).every(q => !q.open),
        held = C.t < 0,
        locks = C.locks.filter(p => p.visible).length;
      go(120);
      const jet = w.jet.visible && w.t;
      go(60 * 8);
      out.push({ ship, dry, open: w.open, t: +(t / 60).toFixed(1), others, held, locks, jet: jet > 1, green: w.green.every(o => o.visible), full: W.count, kept: [...game.progress.springs].length });
    });
    return { out, words: [...said], sign: S.sign() };
  });
  if (wells.out.some(w => !w.dry || !w.jet || !w.green || !w.others || !w.held)) console.log(JSON.stringify(wells.out));
  check(wells.out.every(w => w.open && w.t < 9), 'every well comes open to shots or a bomb: ' + wells.out.map(w => `${w.ship} ${w.t} s`).join(', '));
  check(wells.out.every(w => w.dry && w.jet && w.green && w.others), 'it is dry before that, and then the water stands in it and it goes green round it, there and nowhere else');
  check(wells.out.every((w, i) => w.kept === i + 1 && w.held && w.locks === 4 - i), 'each is kept, and takes one lock off the cage');
  check(!wells.words.length && !wells.sign, `nothing is written about any of it (${[...wells.words, wells.sign].join() || 'no words'})`);

  // the cage: it holds against shots, bombs and whoever flies at it, until the fifth
  const cage = await page.evaluate(() => {
    const o = C.root.position,
      k = game.skiff,
      mid = { x: o.x, y: o.y + 14, z: o.z };
    game.pick('interceptor', true);
    drop();
    C.set(true, [0, 1, 2, 3], false);
    face(mid, 90, 2, 1);
    go(5);
    push.fire = true;
    go(240);
    push.fire = false;
    game.bombT = game.bombGap = 0;
    game.bombBuffer = 0.15;
    go(200);
    const shut = C.t < 0 && C.hull.group.visible;
    let near = 1e9;
    for (const side of [0, 1, 2, 3, 4, 5]) {
      face(mid, 80, 0, side);
      push.throttle = 1;
      go(150, () => ((near = Math.min(near, Math.hypot(k.pos.x - o.x, k.pos.z - o.z))), k.dead));
      push.throttle = 0;
    }
    const wait = [C.away, S.gorge.inside];
    // from above, through the hole
    let deep = 1e9;
    face(mid, 6, 90, 0);
    for (let i = 0; i < 240; i++) {
      k.vel.y = -40;
      go(1);
      if (Math.hypot(k.pos.x - o.x, k.pos.z - o.z) < 12) deep = Math.min(deep, k.pos.y - o.y);
    }
    // the fifth, with somebody there and with nobody
    C.set(true, [0, 1, 2, 3, 4], false);
    const m = C.hull.group.position.clone();
    k.pos.y = S.gorge.den.y + 900;
    const inside = S.gorge.inside;
    return { shut, near, wait, deep, dead: k.dead, inside, m: m.toArray() };
  });
  check(cage.shut && cage.wait[0] === 0, 'four are not enough: the cage stands against shots and bombs');
  check(cage.near > 20 && cage.deep > 24 && !cage.dead, `and nobody flies into it (${cage.near.toFixed(0)} m from the side, ${cage.deep.toFixed(0)} m from above) or is hurt by it`);

  // free: it waits for somebody to see it, flies round, clear of the rock, and can be caught by every ship
  const free = await page.evaluate(() => {
    game.goSand(false, false, true);
    const k = game.skiff,
      { den } = S.gorge,
      o = C.root.position,
      far = (go(120), C.t);
    drop();
    face({ x: o.x, y: o.y + 14, z: o.z }, 130, 30, 1);
    go(60);
    const seen = C.t;
    let wide = 0,
      low = 1e9,
      high = 0,
      fast = 0,
      hit = false;
    const b = C.hull.group.position,
      was = b.clone();
    k.pos.set(o.x, o.y + 105, o.z);
    for (let i = 0; i < 60 * 45; i++) {
      k.vel.set(0, 0, 0);
      k.pos.set(o.x + 52, o.y + 100, o.z);
      go(1);
      if (C.away < 7) {
        was.copy(b);
        continue;
      }
      wide = Math.max(wide, Math.hypot(b.x - o.x, b.z - o.z));
      low = Math.min(low, b.y - den.floor(b.x, b.z));
      high = Math.max(high, b.y - den.y);
      fast = Math.max(fast, was.distanceTo(b) * 60);
      hit ||= den.posts.some(q => b.y < q.top + 3 && Math.hypot(q.x - b.x, q.z - b.z) < q.r + 5);
      was.copy(b);
    }
    return { far, seen, wide, low, high, fast, hit, r: den.r, h: den.h, there: C.there, won: game.locker.won('dragonfly') };
  });
  check(free.far < 0 && free.seen > 0, 'with all five open the cage waits until somebody is there, and opens');
  check(free.there && !free.won && free.wide < free.r - 25 && free.low > 12 && free.high < free.h - 25 && free.fast < 34 && !free.hit, `what was in it flies round the den, slowly and clear of everything ${JSON.stringify(free)}`);

  const caught = await page.evaluate(() => {
    const k = game.skiff,
      b = C.hull.group.position,
      looks = () => [k.hull?.id ?? '', game.ship, game.skinOn, JSON.stringify(localStorage.getItem('skyhenge-skins'))],
      before = looks().slice(1, 3).join();
    let near = 0;
    said.length = 0;
    // flown by hand: it steers for it, and never gets there by being put there
    const t = go(60 * 40, () => {
      const dx = b.x - k.pos.x,
        dy = b.y - k.pos.y,
        dz = b.z - k.pos.z;
      game.rig.yaw = game.inp.yaw = Math.atan2(-dx, -dz);
      game.rig.pitch = game.inp.pitch = Math.atan2(dy, Math.hypot(dx, dz));
      push.throttle = 1;
      near = Math.hypot(dx, dy, dz);
      return C.joining.on;
    });
    push.throttle = 0;
    const at = near,
      won = game.locker.won('dragonfly'),
      size = C.hull.group.scale.x,
      s = go(60 * 8, () => !C.there);
    go(60);
    return { t: t / 60, at, won, size, s: s / 60, gone: !C.hull.group.visible, same: looks().slice(1, 3).join() === before, words: said.join(), can: k.dead };
  });
  check(caught.won && caught.t < 30 && caught.at > 20, `it joins whoever flies up to it (after ${caught.t.toFixed(1)} s, from ${caught.at.toFixed(0)} m)`);
  check(caught.gone && caught.s > 1 && caught.s < 6 && caught.same && !caught.words && !caught.can, `and is inside the ship ${caught.s.toFixed(1)} s later, which stays as it was, with nothing written`);

  // and later on: the wells run, the cage stands open and empty, and the race has none of it
  const later = await page.evaluate(() => {
    game.goSand(false, false, true);
    go(5);
    const free = [W.count, C.root.visible, C.there, C.t > 5, W.marks.some(m => m.alive)];
    game.goSand(false, true);
    go(30);
    const race = [S.state, C.root.visible, W.on, W.marks.some(m => m.alive), S.gorge.pen(C.root.position.x, C.root.position.y + 5, C.root.position.z)];
    return { free, race, saved: Object.fromEntries(Object.keys(localStorage).filter(k => /levels|skins/.test(k)).map(k => [k, localStorage.getItem(k)])) };
  });
  check(later.free.join() === '5,true,false,true,false', `after that the water stays and the cage is empty (${later.free.join()})`);
  check(later.race.slice(1).join() === 'false,false,false,false', `and in the race there is none of it (${later.race.join()})`);

  // who has a skin by other ways, and what is said of this one
  const rule = await page.evaluate(() => {
    const L = game.locker.constructor,
      l = new L(false, [], true);
    return { level: l.earn('dragonfly'), found: l.earn('dragonfly', 'found'), other: l.earn('phantom', 'found'), same: l.earn('vanguard') };
  });
  check(!rule.level && rule.found && !rule.other && rule.same, 'beating a level in the Spark does not win it, and the other ships go by their own ways ' + JSON.stringify(rule));
  check(!errors.length, `no errors (${errors.slice(0, 2)})`);
};
