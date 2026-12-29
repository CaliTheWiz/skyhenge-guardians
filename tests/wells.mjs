/* The free desert: that nothing in it hurts, that water and the dragonfly are there and no message is, that each of the old wells opens the way it should
   and no other, that what is open is kept in the save and seen at the oasis, that the dragonfly leads to one that is shut, and that the ring and the
   claws lead back to the race and to the scorpion. */
import { check, openGame } from './lib.mjs';

export default async ({ browser, url }) => {
  const { page, errors } = await openGame(browser, url, {
    w: 640,
    h: 360,
    seed: 5,
    desert: true,
    before: `localStorage.getItem('skyhenge-levels') ?? localStorage.setItem('skyhenge-levels', '{"all":true,"beaten":["skyhenge","sandhenge"]}')`,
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
      /** To another part of the course, without going over the line on the way. */
      window.jump = s => {
        S.gorge.jump(s);
        S.was = s;
      };
      /** Puts the ship so far from a well and so high, looking at `at` or at the well. */
      window.stand = (w, far, high, at = w.at) => {
        const k = game.skiff,
          yaw = S.gorge.at(w.s).yaw;
        jump(w.s - far);
        k.pos.set(w.at.x + Math.sin(yaw) * far, w.at.y + high, w.at.z + Math.cos(yaw) * far);
        k.vel.set(0, 0, 0);
        k.yaw = game.rig.yaw = game.inp.yaw = Math.atan2(k.pos.x - at.x, k.pos.z - at.z);
        game.rig.pitch = game.inp.pitch = Math.atan2(at.y - k.pos.y, Math.hypot(at.x - k.pos.x, at.z - k.pos.z));
      };
      /** Flies over one, straight, at a height. */
      window.over = (w, high, speed) => {
        const k = game.skiff,
          yaw = S.gorge.at(w.s).yaw;
        jump(w.s - 60);
        for (let d = 60; d > -60; d -= speed / 60) {
          S.gorge.s = w.s - d;
          k.pos.set(w.at.x + Math.sin(yaw) * d, w.at.y + high, w.at.z + Math.cos(yaw) * d);
          k.vel.set(-Math.sin(yaw) * speed, 0, -Math.cos(yaw) * speed);
          k.yaw = yaw;
          game.tick(1 / 60);
        }
      };
    });
  await tools();
  const wells = () => page.evaluate(() => S.wells.list.map(w => +w.open).join(''));

  const free = await page.evaluate(() => {
    go(240);
    const k = game.skiff,
      hull = k.hull;
    return { state: S.state, wet: S.oasis.on && S.oasis.water.visible, fly: game.darner.mode, marks: S.raiders.marks.some(m => m.alive) || S.hold.marks.some(m => m.alive), said: [...said], sign: S.sign(), hull, bow: S.wells.bow.visible };
  });
  check(free.state === 'free' && free.wet && free.fly === 'with' && !free.marks, 'the free desert has water and the dragonfly in it, and no enemies');
  check(!free.said.length && !free.sign, `nothing is written over it (${[...free.said, free.sign].join() || 'no words'})`);

  // the crystal
  const pin = await page.evaluate(() => {
    const w = S.wells.list[0];
    stand(w, 90, 14, w.mark.pos);
    go(4);
    const before = game.shop.runes;
    push.fire = true;
    const n = go(600, () => w.open);
    push.fire = false;
    go(40);
    return { open: w.open, sec: n / 60, runes: game.shop.runes - before, words: said.length };
  });
  check(pin.open && pin.sec < 8 && pin.runes === 10 && !pin.words, `the first opens once its crystal is shot, in ${pin.sec.toFixed(1)} s, pays ${pin.runes} runes, and says nothing`);

  // the drift
  const drift = await page.evaluate(() => {
    const w = S.wells.list[1];
    over(w, 40, 70);
    const high = w.k;
    over(w, 9, 20);
    const slow = w.k;
    let n = 0;
    while (!w.open && n < 12) over(w, 9, 70), n++;
    return { high, slow, n, open: w.open };
  });
  check(drift.high === 0 && drift.slow === 0 && drift.open && drift.n >= 2 && drift.n <= 4, `the second is blown free by ${drift.n} low, fast passes, and by none that are high or slow`);

  // the wheel
  const wheel = await page.evaluate(() => {
    const w = S.wells.list[2],
      k = game.skiff,
      ring = (turns, r) => {
        const n = Math.round((Math.abs(turns) * 2 * Math.PI * r) / 1.1);
        for (let i = 0; i <= n; i++) {
          const a = (i / n) * turns * 2 * Math.PI;
          S.gorge.s = w.s;
          k.pos.set(w.at.x + Math.cos(a) * r, w.at.y + 14, w.at.z + Math.sin(a) * r);
          k.vel.set(0, 0, 0);
          game.tick(1 / 60);
        }
      };
    jump(w.s);
    ring(0.7, 36);
    const half = w.k;
    ring(1.3, 36);
    return { half, open: w.open };
  });
  check(wheel.half > 0.2 && wheel.half < 0.7 && wheel.open, `the third turns as it is flown round (${Math.round(wheel.half * 100)}% after less than one time round), and opens within two`);

  // the cap
  const cap = await page.evaluate(() => {
    const w = S.wells.list[3];
    stand(w, 80, 16, w.mark.pos);
    go(4);
    push.fire = true;
    go(240);
    push.fire = false;
    const shot = w.open;
    stand(w, 80, 22, w.mark.pos);
    game.bombT = game.bombGap = 0;
    game.bombBuffer = 0.15;
    const n = go(420, () => w.open);
    return { shot, open: w.open, n };
  });
  check(!cap.shot && cap.open, 'the fourth takes no notice of shots, and a bomb breaks it');

  // the hanging stone
  const stone = await page.evaluate(() => {
    const w = S.wells.list[4];
    stand(w, 90, 26, w.mark.pos);
    go(4);
    push.fire = true;
    const hit = go(600, () => w.fell >= 0);
    push.fire = false;
    const early = w.open,
      n = go(240, () => w.open);
    return { hit, early, open: w.open, sec: n / 60 };
  });
  check(stone.hit < 600 && !stone.early && stone.open, `the last opens when the stone over it is shot and comes down on it, ${stone.sec.toFixed(1)} s later`);

  const all = await page.evaluate(() => {
    const p = S.oasis.mid;
    jump(-300);
    game.skiff.pos.set(p.x, p.y + 60, p.z);
    go(300);
    // through one of them
    const w = S.wells.list[0],
      k = game.skiff;
    k.boost = 0;
    stand(w, 0, 9);
    go(3);
    return { jets: S.wells.jets.filter(j => j.k > 0.8).length, bow: S.wells.bow.visible, green: S.wells.list.every(w => w.reach.value.z > 30), boost: k.boost / k.st.cell, kept: JSON.parse(localStorage.getItem('skyhenge-levels')).wells };
  });
  check(all.jets === 5 && all.bow && all.green, `with all five open there are ${all.jets} jets round the shrine and a rainbow, and it is green round each`);
  check(all.boost > 0.9, 'flying through the water fills the boost');
  check(all.kept?.length === 5, `the save keeps them (${all.kept})`);

  // again, from the save
  await page.reload();
  await page.waitForFunction(() => document.body.classList.contains('ready') && window.game);
  await page.evaluate(() => game.fetchDesert());
  await tools();
  check((await wells()) === '11111', 'they are all open after the page is opened again');
  const lure = await page.evaluate(() => {
    const none = S.air.lure(game.skiff);
    game.progress.won = { ...game.progress.won, wells: [1, 2, 3, 4] };
    game.goSand(false, false, true);
    const at = S.air.lure(game.skiff),
      d = game.darner,
      far = at.distanceTo(d.pos);
    go(300);
    return { none, first: at === S.wells.list[0].at, far, now: at.distanceTo(d.pos) };
  });
  check(lure.none === null && lure.first && lure.now < 40, `the dragonfly goes to one that is shut (${lure.far.toFixed(0)} m away, then ${lure.now.toFixed(0)}), and to nothing once all are open`);

  // the ways back
  const back = await page.evaluate(() => {
    const k = game.skiff,
      put = (s, a, b) => {
        jump(s);
        S.gorge.place(s, a, b, k.pos);
      };
    put(24, 0, 11);
    k.yaw = S.gorge.at(0).yaw;
    k.vel.set(-Math.sin(k.yaw) * 50, 0, -Math.cos(k.yaw) * 50);
    go(40, () => S.state !== 'free');
    const ring = S.state,
      shut = S.wells.list.some(w => w.root.visible);
    game.goSand(false, false, true);
    go(5);
    const m = S.husk.mid,
      p = S.oasis.mid,
      d = p.clone().sub(m).setY(0).normalize();
    jump(-322);
    for (let x = 30; x > -30 && S.state === 'free'; x -= 1) {
      k.pos.copy(m).addScaledVector(d, x);
      k.vel.set(0, 0, 0);
      game.tick(1 / 60);
    }
    return { ring, shut, claws: S.state };
  });
  check(back.ring === 'grid' && !back.shut, 'the gold ring lines you up for the race, and the wells are out of its way');
  check(['done', 'chase'].includes(back.claws), 'through the claws the scorpion is there again');
  check(!errors.length, `no errors (${errors.slice(0, 2)})`);
};
