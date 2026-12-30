/* The free desert: that nothing in it hurts, that there is water and no message, that each of the old wells opens the way it should
   and no other, that what is open is kept in the save and seen at the oasis, that the ring leads
   back to the race, what answers a ship that goes by, and how the scorpion itself lives there. */
import { check, controller, fingers, openGame } from './lib.mjs';

export default async where => {
  await Promise.all([place(where), gap(where), skin(where)]);
};

const place = async ({ browser, url }) => {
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
    return { state: S.state, wet: S.oasis.on && S.oasis.pour.value === 1, marks: S.raiders.marks.some(m => m.alive) || S.hold.marks.some(m => m.alive), said: [...said], sign: S.sign(), hull, bow: S.wells.bow.visible };
  });
  check(free.state === 'free' && free.wet && !free.marks, 'the free desert has water in it, and no enemies');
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

  // the two slabs
  const slabs = await page.evaluate(() => {
    const w = S.wells.list[2],
      g = S.gorge,
      out = {};
    over(w, 46, 70);
    out.over = w.open;
    // past them on either side, and across the line in front of them
    for (const [name, a, z0, z1] of [['left', -26, -60, 60], ['right', 26, -60, 60], ['short', 0, -70, -22]]) {
      const k = game.skiff;
      jump(w.s + z0);
      for (let z = z0; z < z1; z += 1) {
        g.place(w.s + z, -24 + a, 14, k.pos);
        k.vel.set(0, 0, 0);
        game.tick(1 / 60);
      }
      out[name] = w.open;
    }
    const at = (a, b, z = 0) => g.solid(...g.place(w.s + z, -24 + a, b, game.skiff.pos.clone()).toArray());
    out.shots = [at(0, 14), at(9.5, 14), at(-9.5, 14), at(9.5, 14, 12)].map(Number).join('');
    over(w, 14, 60);
    out.open = w.open;
    const hold = w.at.clone().setY(w.at.y + 120);
    go(240, () => (game.skiff.pos.copy(hold), false));
    out.clear = [at(9.5, 14), !!g.tent].map(Number).join('');
    // they lie on the sand, and nothing of them is left in the air over the well
    out.lie = w.lock.children.map(o => {
      const p = o.localToWorld(game.skiff.pos.clone().set(0, 30, 0));
      return +(p.y - g.height(p.x, p.z)).toFixed(1);
    });
    return out;
  });
  check(!slabs.over && !slabs.left && !slabs.right && !slabs.short && slabs.shots === '0110', 'the third takes no notice of who flies over it, past it or up to it, and shots stop at its slabs ' + JSON.stringify(slabs));
  check(slabs.open && slabs.clear === '00' && slabs.lie.every(h => h > -4 && h < 9), 'it opens for whoever goes between them, and they come to lie on the sand');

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
    game.locker.open = false; // this save is from when every skin was open to everyone, and there is nothing to show of one that you have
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

  // and with the last of them comes the skin of the Spark, which is shown and changes nothing about whatever ship is there
  const gift = await page.evaluate(() => {
    const u = game.unveil,
      out = { earned: JSON.parse(localStorage.getItem('skyhenge-skins')).earned.join(), ship: game.ship, words: said.length };
    out.wait = go(300, () => u.root.visible);
    const name = [...document.querySelectorAll('#ships .ship')].map(b => b.dataset.k).find(k => game.skiff.hullOf(k, 'relic') === u.hull);
    out.n = go(900, () => !u.root.visible);
    return { ...out, name, same: game.ship === out.ship && game.skinOn === 'craft', after: said.length };
  });
  check(gift.earned === 'dragonfly' && gift.name === 'dragonfly' && !gift.words && !gift.after, 'the last one wins the Glasswing, which is shown, and no words say so ' + JSON.stringify(gift));
  check(gift.wait < 120 && gift.n > 120 && gift.n < 220 && gift.same, `it takes ${(gift.n / 60).toFixed(1)} s, and an Arrow stays as it is`);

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
  check(all.jets === 5 && all.bow && all.green, `with all five open there are ${all.jets} jets in the lake and a rainbow, and it is green round each`);
  check(all.boost > 0.9, 'flying through the water fills the boost');
  check(all.kept?.length === 5, `the save keeps them (${all.kept})`);

  // again, from the save
  await page.reload();
  await page.waitForFunction(() => document.body.classList.contains('ready') && window.game);
  await page.evaluate(() => game.fetch('sandhenge'));
  await tools();
  check((await wells()) === '11111', 'they are all open after the page is opened again');

  // how freely it flies: up, and out behind where one comes in
  const fly = await page.evaluate(() => {
    const k = game.skiff,
      { gorge: g } = S,
      head = (s, off, pitch, n) => {
        jump(s);
        g.place(s, 20, 20, k.pos);
        k.reset(k.pos.x, k.pos.z, g.at(s).yaw + off);
        k.pos.y = k.mark.y = g.at(s).y + 20;
        const from = (game.rig.yaw = game.inp.yaw = k.yaw);
        let up = 0,
          jerk = 0,
          was = 0;
        for (let i = 0; i < n; i++) {
          game.rig.pitch = game.inp.pitch = pitch;
          const y = k.yaw;
          push.throttle = 1;
          go(1);
          up = Math.max(up, g.b);
          const v = Math.atan2(Math.sin(k.yaw - y), Math.cos(k.yaw - y)) * 60;
          jerk = Math.max(jerk, Math.abs(v));
          was = Math.min(was, k.vel.y);
        }
        push.throttle = 0;
        return { up, turn: jerk, down: was, s: g.s, off: Math.abs(Math.atan2(Math.sin(k.yaw - from), Math.cos(k.yaw - from))) };
      };
    const high = head(-600, 0, 0.7, 600),
      back = head(-1050, Math.PI, 0, 600);
    return { high, back };
  });
  check(fly.high.up > 150 && fly.high.down > -25, `there is room to climb out there (${fly.high.up.toFixed(0)} m, and never pressed down at more than ${(-fly.high.down).toFixed(0)} m/s)`);
  check(fly.back.turn < 1.6 && fly.back.off > 0.5 && fly.back.s > -1490, `behind where one comes in a gust brings the ship round, and doesn't whip it (${fly.back.turn.toFixed(2)} at the most)`);

  // the ways back
  const back = await page.evaluate(() => {
    const k = game.skiff,
      put = (s, a, b) => {
        jump(s);
        S.gorge.place(s, a, b, k.pos);
      };
    put(-20, 0, 40);
    go(5);
    const words = [S.sign()];
    put(24, 0, 11);
    k.yaw = S.gorge.at(0).yaw;
    k.vel.set(-Math.sin(k.yaw) * 50, 0, -Math.cos(k.yaw) * 50);
    go(40, () => S.state !== 'free');
    const ring = S.state,
      shut = S.wells.list.some(w => w.root.visible);
    game.goSand(false, false, true);
    go(5);
    words.push(S.sign());
    return { ring, shut, words };
  });
  check(back.ring === 'grid' && !back.shut, 'the gold ring lines you up for the race, and the wells are out of its way');

  // what a ship does to the place by going past it
  const near = await page.evaluate(() => {
    game.goSand(false, false, true);
    go(30);
    const k = game.skiff,
      o = S.oasis,
      c = o.critters,
      f = S.furrows,
      out = {},
      m = o.mid,
      // along a line, `high` over the ground or the water
      by = (x, z, dx, dz, high, n, each = () => {}) => {
        for (let i = 0; i < n; i++) {
          const px = x + dx * (i / 60),
            pz = z + dz * (i / 60);
          k.pos.set(px, typeof high === 'function' ? high(px, pz) : high, pz);
          k.vel.set(dx, 0, dz);
          k.speed = Math.hypot(dx, dz);
          game.tick(1 / 60);
          each();
        }
      };
    // low over the sand, and high over it
    f.marks.length = 0;
    by(m.x + 20, m.z + 420, 0, -70, (x, z) => S.height(x, z) + 3, 30);
    out.sand = [f.marks.some(q => !q.wet && q.deep > 0.5), +f.low.toFixed(2), f.wave.visible];
    go(150, () => (k.pos.set(m.x, m.y + 200, m.z + 300), false));
    f.marks.length = 0;
    by(m.x + 20, m.z + 420, 0, -70, (x, z) => S.height(x, z) + 40, 30);
    out.high = [f.marks.length, +f.low.toFixed(2), f.wave.visible];
    // over the lake
    by(m.x + 74, m.z + 30, 0, -70, o.y + 3, 30);
    out.water = f.marks.some(q => q.wet && q.deep > 0.5);
    // through the great fall
    let wet = 0;
    const slap = game.audio.splash;
    game.audio.splash = () => wet++;
    by(m.x + 90, m.z - 22, 60, 0, o.y + 24, 50);
    game.audio.splash = slap;
    out.fall = wet;
    // birds and gazelles go, and are back when it is quiet
    const e = c.egrets[0].home;
    go(60 * 16, () => (k.pos.set(m.x, m.y + 200, m.z + 450), false));
    out.still = c.egrets.every(q => q.t < 0) && c.herd.every(q => q.v < 0.5);
    by(e.x, e.z + 30, 0, -20, e.y + 10, 90);
    out.up = c.egrets.filter(q => q.t >= 0).length;
    const h = c.herd[0].pos,
      was = h.clone(),
      from = c.meadow;
    by(h.x + 40, h.z + 6, -20, 0, h.y + 10, 90);
    out.ran = [c.meadow !== from, h.distanceTo(was)];
    go(60 * 16, () => (k.pos.set(m.x, m.y + 200, m.z + 450), false));
    out.back = c.egrets.every(q => q.t < 0) && c.herd.every(q => q.v < 0.5 && Math.abs(q.pos.y - o.ground(q.pos.x, q.pos.z)) < 0.5);
    out.fine = [...c.root.children].every(q => !q.isInstancedMesh || q.instanceMatrix.array.every(Number.isFinite));
    return out;
  });
  check(near.sand[0] && near.sand[1] > 0.6 && near.sand[2] && !near.high[0] && near.high[1] < 0.05 && !near.high[2], 'a ship that goes low leaves a furrow, and one that is high up leaves none ' + JSON.stringify(near));
  check(near.water, 'and a wake on the water');
  check(near.fall === 1, 'falling water is heard on the hull once for each time through it');
  check(near.still && near.up > 0 && near.ran[0] && near.ran[1] > 20, `birds go up and gazelles run from it (${near.up} up)`);
  check(near.back && near.fine, 'and all of them settle again');

  // coming out of the den: light, water, green and scorpion, in that order, and in front of whoever flies straight on
  const dawn = await page.evaluate(() => {
    const k = game.skiff,
      b = S.boss,
      o = S.oasis,
      come = away => {
        game.goSand(false, false, true);
        go(5);
        S.through();
        const at = {},
          first = (id, on) => on && (at[id] ??= +S.dawn.toFixed(1)),
          out = { at, jump: 0, early: b.root.visible, seen: 1 };
        let was = b.depth;
        push.throttle = +!away;
        if (away) game.rig.yaw = game.inp.yaw = game.rig.yaw + Math.PI;
        go(60 * 28, () => {
          first('sun', S.fair > 0.02);
          first('water', o.pour.value > 0.1);
          first('lake', S.oasis.t > 0 && o.pour.value > 0.9);
          first('green', o.reach > 5);
          if (b.digT >= 0) {
            if (at.dig === undefined) out.far = k.pos.distanceTo(b.pos);
            first('dig', true);
            first('claw', b.claws[0].wrist.y - b.depth > 8);
            first('up', b.depth < 1);
            if (was < 60) out.jump = Math.max(out.jump, was - b.depth); // all of it is under the sand before that
            if (b.depth > 1) out.seen = Math.min(out.seen, b.pos.clone().sub(k.pos).normalize().dot(game.rig.sight()));
          }
          was = b.depth;
          first('done', b.about && b.digT < 0);
          return at.done !== undefined && S.dawn < 0;
        });
        push.throttle = 0;
        out.free = S.gorge.glide;
        out.ok = b.about && b.mode === 'free' && o.reach === 260 && S.fair === 1 && S.gorge.mounds[0].w === 0 && !document.getElementById('goal').textContent;
        return out;
      };
    return { on: come(false), off: come(true) };
  });
  const { at } = dawn.on;
  check(at.sun < at.water && at.water < at.green && at.water < at.lake && at.green < at.up && at.dig < at.claw && at.claw < at.up && at.up < at.done, 'out of the den the sun breaks through, the water comes down, it goes green, and the scorpion digs itself out, claws first ' + JSON.stringify(dawn));
  check(!dawn.on.early && dawn.on.jump < 1 && dawn.on.far > 90 && dawn.on.seen > 0.3, `it comes up bit by bit, in front of a ship that flies straight on (${dawn.on.far.toFixed(0)} m off as it starts)`);
  check(dawn.off.at.dig > at.dig + 5, 'and waits a while for whoever looks the other way');
  check(dawn.on.ok && dawn.off.ok && !dawn.on.free && !dawn.off.free, 'after that the ship is as quick as ever, and nothing is written over it');

  // the scorpion: it goes its round, stays on the rock, the sand and out of the palms, looks at whoever comes by, and hides from shots
  const life = await page.evaluate(() => {
    game.goSand(false, false, true);
    const b = S.boss,
      k = game.skiff,
      m = S.gorge.main,
      out = { did: {}, near: 1e9, wide: 0, on: 0, bad: 0 },
      from = b.pos.clone(),
      hang = (x, y, z) => (k.pos.set(x, y, z), k.vel.set(0, 0, 0));
    for (let i = 0; i < 60 * 130; i++) {
      hang(b.pos.x, 240, b.pos.z + 230);
      game.tick(1 / 60);
      out.did[b.day.now] = 1;
      out.near = Math.min(out.near, Math.hypot(b.pos.x - S.oasis.mid.x, b.pos.z - S.oasis.mid.z));
      out.wide = Math.max(out.wide, Math.abs(m.side(b.pos.x, b.pos.z, m.at(-365))));
      out.on = Math.max(out.on, b.pos.distanceTo(from));
      out.bad += +(![b.pos.x, b.pos.y, b.yaw, b.depth].every(Number.isFinite) || b.depth > 21 || Math.abs(b.pos.y - S.gorge.height(b.pos.x, b.pos.z) + S.gorge.swell(b.pos.x, b.pos.z)) > 3); // it takes the step off the rock in its stride
    }
    out.did = Object.keys(out.did).sort().join();
    // somebody comes by and stays: it turns to them, and after a while it has had enough
    b.settle();
    const at = [b.pos.x + 60, b.pos.y + 24, b.pos.z - 60];
    const off = () => Math.abs(Math.atan2(Math.sin(b.yaw - Math.atan2(k.pos.x - b.pos.x, k.pos.z - b.pos.z)), Math.cos(b.yaw - Math.atan2(k.pos.x - b.pos.x, k.pos.z - b.pos.z))));
    go(60 * 5, () => (hang(...at), false));
    out.look = [+off().toFixed(2), +b.heed.toFixed(2)];
    go(60 * 7, () => (hang(...at), false));
    out.bored = +b.heed.toFixed(2);
    // it stops shots, minds them, and none of it can be hurt; nor does it hurt anybody
    const hull = k.hull;
    out.stops = S.gorge.solid(b.pos.x, b.pos.y - b.depth + 14, b.pos.z);
    go(40, () => (hang(...at), false));
    out.shy = b.shy > 0;
    go(60 * 5, () => (hang(...at), false));
    out.over = b.shy <= 0;
    out.targets = b.marks.filter(q => q.alive).length;
    go(120, () => (hang(b.pos.x, b.pos.y + 12, b.pos.z + 20), false));
    out.whole = k.hull === hull;
    out.words = S.sign() + said.join();
    return out;
  });
  check(life.did === 'bask,drink,groom,nap,walk' && life.on > 90 && !life.bad, 'the freed scorpion lives there and goes its round ' + JSON.stringify(life));
  check(life.near < 5 && life.wide < 92, 'on the flat rock in the middle and on the sand in front of it');
  check(life.look[0] < 0.4 && life.look[1] > 0.7 && life.bored < 0.3, 'it looks at whoever stays by, for a while');
  check(life.stops && life.shy && life.over && !life.targets && life.whole, 'shots stop at it and send it behind its claws, and nobody comes to harm');
  check(!life.words, 'and no words about it: ' + life.words);
  check(!back.words.join(''), `and neither says so in words (${back.words.join()})`);

  // the racer who overslept lives here if he was up before the storm came
  const racer = await page.evaluate(() => {
    const R = S.raiders,
      r = R.late,
      out = {},
      won = v => {
        const w = { ...game.progress.won };
        delete w.racer;
        game.progress.won = v === undefined ? w : { ...w, racer: v };
      },
      look = () => ({ there: r.root.visible && R.homeT >= 0, fire: S.secrets.hearth[0].visible, bed: S.secrets.him.visible });
    game.toTitle();
    won(undefined); // a save from before this was counted
    game.goSand(false, false, true);
    go(5);
    out.old = look();
    out.rock = 0;
    out.low = 1e9;
    out.reach = [1e9, -1e9, 1e9, -1e9];
    const at = r.mark.pos.clone();
    out.way = 0;
    for (let i = 0; i < 60 * 60; i++) {
      game.tick(1 / 60);
      const p = r.mark.pos;
      for (const [x, y, z] of [[0, -4, 0], [6, 0, 0], [-6, 0, 0], [0, 0, 6], [0, 0, -6], [0, 5, 0]]) if (S.gorge.solid(p.x + x, p.y + y, p.z + z)) out.rock++;
      out.low = Math.min(out.low, p.y - S.gorge.height(p.x, p.z));
      out.way += p.distanceTo(at);
      at.copy(p);
      out.reach = [Math.min(out.reach[0], r.s), Math.max(out.reach[1], r.s), Math.min(out.reach[2], r.a), Math.max(out.reach[3], r.a)].map(Math.round);
    }
    out.speed = Math.round(out.way / 60);
    out.gold = R.gilt && R.ribbons.every(o => o.mesh.visible);
    out.target = r.mark.alive;
    // the ring on the line takes him along into the race, and him only if he is there
    S.lineUp();
    out.many = [R.many];
    won(false);
    game.goSand(false, false, true);
    go(5);
    out.lost = look();
    S.gorge.jump(-1290);
    S.gorge.place(-1290, 34, 30, game.skiff.pos);
    S.was = -1290;
    go(5);
    out.camp = look();
    S.lineUp();
    out.many.push(R.many);
    // out of the den: straight from the win, and what is kept of it
    for (const up of [true, false]) {
      R.woken = up;
      S.freed();
      S.through();
      out[up ? 'saved' : 'gone'] = { kept: game.progress.racer, came: look().there };
      let bad = 0;
      if (up)
        go(60 * 13, () => {
          const p = r.mark.pos;
          bad += +S.gorge.solid(p.x, p.y - 4, p.z);
          return false;
        });
      out[up ? 'saved' : 'gone'].bad = bad;
    }
    out.disk = JSON.parse(localStorage.getItem('skyhenge-levels')).racer;
    return out;
  });
  check(racer.old.there && racer.old.fire && racer.gold && !racer.target && !racer.rock && racer.low > 12 && racer.speed > 25, `the racer who overslept flies over the oasis, clear of everything ${JSON.stringify(racer)}`);
  check(!racer.lost.there && !racer.lost.fire && !racer.camp.bed && !racer.camp.there, 'if nobody woke him there is only a cold camp');
  check(racer.many.join() === '4,3', 'and he races again only if he is there');
  check(racer.saved.kept && racer.saved.came && !racer.saved.bad && !racer.gone.kept && !racer.gone.came && racer.disk === false, 'beating the scorpion keeps in the save which of the two it is');
  check(!errors.length, `no errors (${errors.slice(0, 2)})`);
  await page.close();
};

/** Between the two slabs of the third well, in every ship and both ways, held straight ahead by a thumb, a key and a controller. */
const gap = async ({ browser, url }) => {
  const before = `localStorage.setItem('skyhenge-levels', '{"all":true,"beaten":["skyhenge","sandhenge","foxwood"]}')`,
    /** `press` pushes the stick or key ahead, again for every ship: going to the menu lets go of it. */
    fly = async (page, press) => {
      const all = { bad: [], n: 0, slow: 0, ships: await page.evaluate(() => ((game.draw = () => {}), [...document.querySelectorAll('#ships .ship')].map(b => b.dataset.k))) };
      for (const ship of all.ships) {
        await page.evaluate(k => {
          if (game.state !== 'TITLE') game.toTitle();
          game.pick(k, true);
          game.goSand(false, false, true);
        }, ship);
        await page.waitForTimeout(30); // leaving for the menu lets go of the mouse a moment later, and that must not land in this flight as a pause
        await page.evaluate(() => game.state === 'PAUSED' && game.resume());
        await press();
        const r = await page.evaluate(ship => {
          const S = game.sand,
            g = S.gorge,
            k = game.skiff,
            w = S.wells.list[2],
            bad = [];
          let n = 0,
            slow = 0;
          // in at the mouth, off to a side of it, low and high; and straight at the edge of a slab
          for (const way of [1, -1])
            for (const [a, b, must] of [[0, 13, 1], [5, 11, 1], [-7, 17, 1], [3, 22, 1], [13, 12, 0], [-15, 16, 0]]) {
              S.wells.set(true, []);
              g.jump((S.was = w.s - 75 * way));
              g.place(w.s - 75 * way, -24 + a * way, b, k.pos);
              k.vel.set(0, 0, 0);
              k.yaw = game.rig.yaw = game.inp.yaw = g.at(w.s).yaw + (way < 0 ? Math.PI : 0);
              game.rig.pitch = game.inp.pitch = 0;
              game.rig.snap = true;
              const hull = k.hull;
              let i = 0,
                cam = 0;
              for (; i < 420 && (g.s - w.s) * way < 30; i++) {
                game.pad.poll(1 / 60);
                game.tick(1 / 60);
                const c = game.camera.position;
                if (g.leans(c.x, c.y, c.z)) cam++;
              }
              n++;
              slow = Math.max(slow, i / 60);
              if (i === 420 || k.hull !== hull || (must && (!w.open || cam))) bad.push([ship, way, a, b, i, w.open, k.hull - hull, cam, +k.speed.toFixed(0)].join(' '));
            }
          return { bad, n, slow };
        }, ship);
        all.bad.push(...r.bad);
        all.n += r.n;
        all.slow = Math.max(all.slow, r.slow);
      }
      return all;
    },
    told = (name, r, errors) => check(r.ships.length >= 6 && !r.bad.length && !errors.length, `${name}: ${r.ships.length} ships go between the slabs both ways, ${r.n} times, none stuck, hurt, or with the camera in the stone (${r.slow.toFixed(1)} s at the most) ${r.bad.slice(0, 6).join(' | ')} ${errors.slice(0, 2)}`);
  const thumb = async ([name, w, h, x, y]) => {
    const { page, context, errors } = await openGame(browser, url, { w, h, phone: true, seed: 5, desert: true, before }),
      t = await fingers(page);
    let down = false;
    told(
      name,
      await fly(page, async () => {
        if (down) await t('touchEnd', []);
        down = true;
        await t('touchStart', [[1, x, y]]);
        await t('touchMove', [[1, x, y - 50]]);
      }),
      errors,
    );
    await context.close();
  };
  await Promise.all([thumb(['thumb, upright', 390, 844, 84, 712]), thumb(['thumb, sideways', 844, 390, 92, 298])]);
  const { page, context, errors } = await openGame(browser, url, { w: 640, h: 360, seed: 5, desert: true, before });
  told(
    'W',
    await fly(page, async () => {
      await page.keyboard.up('w');
      await page.keyboard.down('w');
    }),
    errors,
  );
  await page.keyboard.up('w');
  const pad = await controller(page);
  told('controller', await fly(page, () => pad({ l: [0, -1] })), errors);
  await pad(null);
  // and a roll in front of it goes through, as at any other opening
  const rolled = await page.evaluate(() => {
    const out = [];
    for (const ship of ['interceptor', 'vanguard', 'dragonfly', 'phantom']) {
      game.toTitle();
      game.pick(ship, true);
      game.goSand(false, false, true);
      const S = game.sand,
        g = S.gorge,
        k = game.skiff,
        w = S.wells.list[2],
        yaw = g.at(w.s).yaw;
      S.wells.set(true, []);
      g.jump((S.was = w.s - 60));
      g.place(w.s - 60, -21, 14, k.pos);
      k.yaw = game.rig.yaw = game.inp.yaw = yaw;
      k.vel.set(-Math.sin(yaw) * 60, 0, -Math.cos(yaw) * 60);
      game.inp.throttle = 1;
      game.tick(1 / 60);
      const took = S.roll(),
        frame = S.frame.some(o => o.visible);
      for (let i = 0; i < 90; i++) game.tick(1 / 60);
      out.push(took && w.open && !frame);
    }
    return out;
  });
  check(rolled.every(Boolean), 'a roll in front of the slabs goes between them ' + rolled);
  await context.close();
};

/** The Spark's skin: won by the last well and by nothing else, and shown without touching the ship that won it, not even a Spark. */
const skin = async ({ browser, url }) => {
  /** A save that has freed the desert in the Spark, with some wells open. */
  const open = (wells, skins) =>
    openGame(browser, url, {
      w: 390,
      h: 844,
      phone: true,
      fresh: true,
      desert: true,
      before: `if (!localStorage.getItem('skyhenge-levels')) {
        localStorage.setItem('skyhenge-levels', '{"all":false,"first":"interceptor","had":["interceptor","dragonfly"],"beaten":["skyhenge","sandhenge"],"wells":[${wells}]}');
        localStorage.setItem('skyhenge-ship', 'dragonfly');
        ${skins ? `localStorage.setItem('skyhenge-skins', '${skins}');` : ''}
      }`,
    });
  const { page, errors } = await open('0,1,2,3', '');
  const was = await page.evaluate(() => {
    const out = { ship: game.ship, had: game.locker.has('dragonfly') };
    game.pick('dragonfly', true);
    game.menu.sync();
    game.beaten('sandhenge', 100);
    out.level = game.earned || game.locker.has('dragonfly');
    game.pick('interceptor', true);
    game.beaten('sandhenge', 100);
    out.other = game.earned && game.locker.has('interceptor');
    game.pick('dragonfly', true);
    return out;
  });
  check(was.ship === 'dragonfly' && !was.had && !was.level && was.other, 'beating a level wins the skins of other ships, and not that of the Spark ' + JSON.stringify(was));
  const won = await page.evaluate(() => {
    game.draw = () => {};
    const go = (n, f) => {
      let i = 0;
      for (; i < n && !f?.(); i++) game.tick(1 / 60);
      return i;
    };
    const said = [],
      toast = game.hud.toast;
    game.hud.toast = t => (/^Runes/.test(t) || said.push(t), toast.call(game.hud, t));
    game.goSand(false, false, true);
    const S = game.sand,
      w = S.wells.list[4],
      k = game.skiff,
      made = !!game.unveil.prepare('dragonfly'),
      yaw = S.gorge.at(w.s).yaw;
    S.gorge.jump((S.was = w.s - 60));
    k.pos.set(w.at.x + Math.sin(yaw) * 60, w.at.y + 26, w.at.z + Math.cos(yaw) * 60);
    k.vel.set(0, 0, 0);
    go(10);
    k.hull -= 20;
    const hull = k.hull,
      body = k.body;
    S.strike(w.mark, 99, game);
    go(300, () => w.open);
    const u = game.unveil,
      merge = game.touch.merge.bind(game.touch);
    game.touch.merge = (q, dt) => (merge(q, dt), Object.assign(q, { throttle: 1 }));
    go(300, () => u.root.visible);
    const from = k.pos.clone(),
      mid = u.root.position.clone(),
      at = [];
    let n = 0;
    for (; n < 900 && u.root.visible; n++) {
      game.tick(1 / 60);
      if (u.t < 2.4) {
        // where it is on the screen, and how far over the ship
        mid.copy(u.root.position).project(game.camera);
        const r = u.root.scale.x / (3 * Math.tan((game.camera.fov * Math.PI) / 360)),
          y = k.pos.clone().project(game.camera).y;
        at.push(mid.y + r * 0.95 < 1 && mid.y - r * 0.95 > y && r * 0.95 < game.camera.aspect && Math.abs(mid.x) < 0.01);
      }
    }
    return { made, n, clear: at.length > 60 && at.every(Boolean), far: k.pos.distanceTo(from), same: game.skinOn === 'craft' && k.body === body && body.group.visible && !k.hullOf('dragonfly', 'relic').group.visible, home: k.hullOf('dragonfly', 'relic').group.parent === k.root, hull: k.hull - hull, said, kept: JSON.parse(localStorage.getItem('skyhenge-skins')) };
  });
  check(!won.made, 'the skin was made on the way in, and not at the well');
  check(won.n > 120 && won.n < 220 && won.same && won.home && Math.abs(won.hull) < 1, `it is shown for ${(won.n / 60).toFixed(1)} s, and the Spark is as it was afterwards ` + JSON.stringify(won));
  check(won.far > 60 && won.clear, `one flies on meanwhile (${won.far.toFixed(0)} m), and it is in the picture over the ship, not in its way`);
  check(won.kept.earned.includes('dragonfly') && !won.kept.worn.includes('dragonfly') && !won.said.length, 'it is kept, not put on, and without a word');
  await page.reload();
  await page.waitForFunction(() => document.body.classList.contains('ready') && window.game);
  check(await page.evaluate(() => game.locker.has('dragonfly') && game.locker.of('dragonfly') === 'craft'), 'and it is there to be put on after the page is opened again');
  check(!errors.length, `no errors (${errors.slice(0, 2)})`);
  await page.close();

  for (const [name, wells, skins, want] of [
    ['a save that had all five open before they won anything has the skin', '0,1,2,3,4', '', true],
    ['one with four of them has not, and nothing says how to get it', '0,1,2,3', '', false],
    ['nor has a damaged one', '0,1,2,3,9,3', '', false],
    ['a skin that was won by beating a level stays won', '', '{"earned":["dragonfly"],"worn":[]}', true],
  ]) {
    const { page } = await open(wells, skins),
      got = await page.evaluate(() => {
        game.dress('relic', true);
        game.menu.sync();
        // every word of every page of the menu, and what is said at the ship's place at home and when it is flown through
        const hint = /\bwells?\b/i.exec(document.body.textContent) ?? '';
        return { has: game.locker.has('dragonfly'), say: document.getElementById('say').textContent, hint: String(hint) + (game.locker.has('dragonfly') ? '' : game.unwon('dragonfly')) };
      });
    check(got.has === want && (want ? got.say !== '' : got.say === '') && !got.hint, `${name} (${got.say || 'nothing said'}${got.hint})`);
    await page.close();
  }
};
