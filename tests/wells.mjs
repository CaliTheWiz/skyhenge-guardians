/* The free desert: that nothing in it hurts, that there is water and no message, that the ring leads back to the race, what answers a ship that goes by, and how the scorpion itself lives there. */
import { check, controller, fingers, openGame } from './lib.mjs';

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

  const free = await page.evaluate(() => {
    go(240);
    const k = game.skiff,
      hull = k.hull;
    return { state: S.state, wet: S.oasis.on && S.oasis.pour.value === 1, marks: S.raiders.marks.some(m => m.alive) || S.hold.marks.some(m => m.alive), said: [...said], sign: S.sign(), hull };
  });
  check(free.state === 'free' && free.wet && !free.marks, 'the free desert has water in it, and no enemies');
  check(!free.said.length && !free.sign, `nothing is written over it (${[...free.said, free.sign].join() || 'no words'})`);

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
    const ring = S.state;
    game.goSand(false, false, true);
    go(5);
    words.push(S.sign());
    return { ring, words };
  });
  check(back.ring === 'grid', 'the free place on the line lines you up for the race');

  // the white birds that go round over the lake
  const birds = await page.evaluate(() => {
    game.goSand(false, false, true);
    const o = S.oasis,
      m = game.skiff.root.matrixWorld.clone(),
      far = () => (game.skiff.pos.set(o.mid.x, o.mid.y + 200, o.mid.z + 450), false),
      all = () => Array.from({ length: o.birds.count }, (_, i) => (o.birds.getMatrixAt(i, m), [...m.elements]));
    go(60, far);
    const [a, , b, , c] = Array.from({ length: 5 }, () => (go(20, far), all()));
    return a.map((_, i) => {
      const way = (p, q) => [q[i][12] - p[i][12], q[i][14] - p[i][14]],
        [u, v] = [way(a, b), way(b, c)],
        e = b[i],
        right = Math.sign(u[0] * v[1] - u[1] * v[0]); // 1 when it turns to its right
      return { ahead: (-e[8] * (u[0] + v[0]) - e[10] * (u[1] + v[1])) / Math.hypot(e[8], e[10]) / Math.hypot(u[0] + v[0], u[1] + v[1]), into: -e[1] * right };
    });
  });
  check(birds.every(q => q.ahead > 0.8 && q.into > 0), `birds fly head first and lean into their turn (${Math.min(...birds.map(q => q.ahead)).toFixed(2)} at the least)`);

  // what a ship does to the place by going past it
  const near = await page.evaluate(() => {
    game.goSand(false, false, true);
    S.boss.day.left = 1e9; // it stays on its rock meanwhile, as birds go up from it too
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
    // and they go up ahead of the scorpion
    for (let i = 0; i < 60; i++) o.update(1 / 60, k, k.pos, f, game.audio, e);
    out.trod = c.egrets.filter(q => q.t >= 0).length;
    out.fine = [...c.root.children].every(q => !q.isInstancedMesh || q.instanceMatrix.array.every(Number.isFinite));
    return out;
  });
  check(near.sand[0] && near.sand[1] > 0.6 && near.sand[2] && !near.high[0] && near.high[1] < 0.05 && !near.high[2], 'a ship that goes low leaves a furrow, and one that is high up leaves none ' + JSON.stringify(near));
  check(near.water, 'and a wake on the water');
  check(near.fall === 1, 'falling water is heard on the hull once for each time through it');
  check(near.still && near.up > 0 && near.trod > 0 && near.ran[0] && near.ran[1] > 20, `birds go up and gazelles run from it (${near.up} up, and ${near.trod} from the scorpion)`);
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

  // the scorpion: it goes all round the oasis, on top of the ground and with every foot on something it can reach, looks at whoever comes by, and hides from shots
  const life = await page.evaluate(() => {
    game.goSand(false, false, true);
    const b = S.boss,
      k = game.skiff,
      { mid } = S.oasis,
      out = { did: {}, been: {}, deep: 0, still: 0, bad: 0, high: null, palms: 0, t: 0 },
      hang = (x, y, z) => (k.pos.set(x, y, z), k.vel.set(0, 0, 0));
    // only the scorpion moves, as all the rest takes a hundred times as long. The ship is far down the desert, where the ground was once looked up from the wrong place
    const palms = S.oasis.green.flatMap(q => (q.isInstancedMesh && q.count > 9 && q.count < 60 && q.geometry.boundingSphere?.radius > 5 ? [q] : [])).flatMap(q => Array.from({ length: q.count }, (_, i) => [...q.instanceMatrix.array.slice(i * 16 + 12, i * 16 + 15)]));
    let last = b.pos.clone(),
      since = 0;
    hang(mid.x, mid.y + 240, mid.z + 230);
    S.gorge.jump(900);
    for (; out.t < 60 * 60 * 10 && Object.keys(out.been).length < 5; out.t++) {
      b.update(1 / 60, game);
      const x = b.pos.x - mid.x,
        u = mid.z - b.pos.z;
      out.did[b.day.now] = 1;
      for (const [k, on] of Object.entries({ rock: Math.hypot(x, u) < 8, left: x < -50 && u < -60, right: x > 45 && u > -80, front: u < -115, back: u > 150 })) if (on) out.been[k] = 1;
      out.deep = Math.max(out.deep, b.depth);
      if (last.distanceTo(b.pos) > 3) [last, since] = [b.pos.clone(), out.t];
      out.still = Math.max(out.still, (out.t - since) / 60);
      out.bad += +(![b.pos.x, b.pos.y, b.yaw, b.depth].every(Number.isFinite) || Math.abs(b.pos.y - b.ground(b.pos.x, b.pos.z)) > 3.5); // it takes the step off the rock in its stride
      if (out.t % 6) continue;
      const up = b.feet.find(f => b.ground(f.at.x, f.at.z) - b.pos.y > 14); // the bank beside the bridge goes up to 12
      if (up) out.high ??= [x, u, up.at.x - mid.x, mid.z - up.at.z, b.ground(up.at.x, up.at.z) - b.pos.y].map(Math.round); // where it was, and where it trod
      out.palms += palms.filter(p => Math.hypot(p[0] - b.pos.x, p[2] - b.pos.z) < 15).length;
    }
    out.trees = palms.length;
    S.gorge.jump(-600);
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
  check(life.did === 'bask,drink,groom,walk' && Object.keys(life.been).length === 5 && life.still < 25, 'the freed scorpion lives there, and goes to every side of the oasis ' + JSON.stringify(life));
  check(life.deep < 4 && !life.bad, `it rests on the ground and doesn't sink into it (${life.deep.toFixed(1)} m at the most)`);
  check(!life.high && life.trees === 96 && !life.palms, `no foot of it comes down on a ledge or the bridge, and it walks into no palm (${life.high}, ${life.palms} of ${life.trees})`);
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
    // the line takes him along into the race, and him only if he is there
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
