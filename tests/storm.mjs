/* The storm behind the race, and the desert it leaves: that it comes up behind the line, is never overtaken by itself nor overtakes anybody, takes whoever turns back into
   it, waits at the gate, and that once the desert is free there is open sand over the course as far as the den, whose roof can be flown through. */
import { check, openGame } from './lib.mjs';

const hands = page =>
  page.evaluate(() => {
    game.draw = () => {};
    const merge = game.touch.merge.bind(game.touch);
    /** `way` 1 flies on along the course, -1 back along it, 0 leaves the nose alone. */
    window.stick = { throttle: 0, way: 1 };
    game.touch.merge = (i, dt) => {
      merge(i, dt);
      i.throttle = stick.throttle;
      if (!stick.way) return;
      const g = game.sand.gorge,
        L = g.lane,
        k = game.skiff,
        u = Math.max(2, Math.min(L.long - 4, g.along + 40 * stick.way)),
        o = { a: 0, b: 0 };
      g.guide(u, -1, o, L);
      const t = L.place(u, o.a, o.b, k.pos.clone()),
        d = Math.atan2(k.pos.x - t.x, k.pos.z - t.z) - game.rig.yaw;
      game.rig.yaw += Math.max(-3 * dt, Math.min(3 * dt, Math.atan2(Math.sin(d), Math.cos(d)) * 6 * dt));
      game.rig.pitch += (Math.atan2(t.y - k.pos.y, 40) - game.rig.pitch) * Math.min(1, 8 * dt);
      i.yaw = game.rig.yaw;
      i.pitch = game.rig.pitch;
    };
    window.go = (sec, each) => {
      let i = 0;
      for (; i < sec * 60 && !each?.(); i++) game.tick(1 / 60);
      return i / 60;
    };
    window.line = () => {
      Object.assign(stick, { throttle: 0, way: 1 });
      game.goSand(true);
      window.S = game.sand;
      window.G = S.gorge;
    };
    window.off = () => {
      line();
      go(12, () => S.state === 'race');
      S.raiders.list.forEach(r => ((r.wrecked = true), (r.root.visible = r.mark.alive = false)));
    };
    /** Straight to a place on the course, with the storm so far behind. */
    window.put = (s, gap, v = 80) => {
      const k = game.skiff,
        c = { ...G.at(s) };
      G.jump(s);
      S.was = s;
      G.place(s, 0, 12, k.pos);
      k.yaw = game.rig.yaw = game.inp.yaw = c.yaw;
      game.rig.pitch = game.inp.pitch = 0;
      k.vel.set(-Math.sin(c.yaw) * v, 0, -Math.cos(c.yaw) * v);
      S.squall.s = s - gap;
      S.squall.was = s;
    };
  });

/** Spots beside the start and the oasis with no ground at all above or below them: from behind the bank there, one would look out under the
    desert. Looks straight down on every few metres, at all the sand and rock that is there in one state of the desert. */
const gaps = (page, state) =>
  page.evaluate(now => {
    const T = game.sand.strata,
      cell = 16,
      map = new Map();
    for (const { o } of [...T.squares, ...T.parts].filter(q => q.when === 'both' || q.when === now)) {
      o.updateWorldMatrix(true, true);
      o.traverse(m => {
        if (!m.isMesh || m.isInstancedMesh || m.material !== T.rock) return;
        const p = m.geometry.attributes.position,
          idx = m.geometry.index,
          e = m.matrixWorld.elements,
          at = k => {
            const i = idx ? idx.getX(k) : k,
              [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
            return [e[0] * x + e[4] * y + e[8] * z + e[12], e[2] * x + e[6] * y + e[10] * z + e[14]];
          };
        for (let k = 0; k < (idx ?? p).count; k += 3) {
          const t = [at(k), at(k + 1), at(k + 2)],
            xs = t.map(q => Math.floor(q[0] / cell)),
            zs = t.map(q => Math.floor(q[1] / cell));
          for (let i = Math.min(...xs); i <= Math.max(...xs); i++)
            for (let j = Math.min(...zs); j <= Math.max(...zs); j++) {
              if (!map.has(`${i} ${j}`)) map.set(`${i} ${j}`, []);
              map.get(`${i} ${j}`).push(t);
            }
        }
      });
    }
    const covered = (x, z) =>
        (map.get(`${Math.floor(x / cell)} ${Math.floor(z / cell)}`) ?? []).some(([a, b, c]) => {
          const side = (p, q) => (q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0]),
            d = [side(a, b), side(b, c), side(c, a)];
          return d.every(v => v >= -1e-6) || d.every(v => v <= 1e-6);
        }),
      bad = [];
    for (let s = -800; s < 900; s += 8) {
      const c = game.sand.gorge.at(s);
      for (let a = -228; a <= 228; a += 8) if (!covered(c.x + Math.cos(c.yaw) * a + 0.13, c.z - Math.sin(c.yaw) * a + 0.17)) bad.push([s, a]);
    }
    return { count: bad.length, first: bad.slice(0, 4) };
  }, state);

const race = async ({ browser, url }) => {
  const { page, context, errors } = await openGame(browser, url, { w: 640, h: 360, seed: 5, desert: true });
  await hands(page);
  const start = await page.evaluate(() => {
    line();
    go(1.4);
    const early = S.squall.k;
    go(12, () => S.state === 'race');
    return { early, k: S.squall.k, gap: S.squall.gap, wall: S.squall.wall.visible };
  });
  check(start.k > 0.6 && start.wall && start.gap > 150, `the storm has come up behind the line by the time the race starts ${JSON.stringify(start)}`);

  const held = await page.evaluate(() => {
    const out = {};
    for (const [name, throttle] of [['fast', 1], ['slow', 0.35], ['still', 0]]) {
      off();
      put(640, 220, throttle && 80);
      stick.throttle = throttle;
      if (!throttle) stick.way = 0;
      let least = 1e9,
        back = 0,
        was = -1e9;
      const took = go(24, () => {
        game.skiff.hull = game.skiff.st.hull;
        least = Math.min(least, S.squall.gap);
        back = Math.max(back, was - S.squall.s);
        was = S.squall.s;
        return S.state !== 'race';
      });
      out[name] = { least: Math.round(least), back: +back.toFixed(2), took: Math.round(took), gap: Math.round(S.squall.gap), state: S.state };
    }
    return out;
  });
  for (const [name, q] of Object.entries(held)) check(q.state === 'race' && q.took === 24 && q.least > 60 && q.back < 0.01, `it goes on behind a ship that is ${name}, and never comes past ${JSON.stringify(q)}`);
  check(held.still.gap < 90 && held.fast.least > held.still.gap, 'and it is closer to a slow ship than to a fast one');

  const ways = await page.evaluate(() =>
    [0, 1].map(i => {
      off();
      const L = G.ways[i];
      put(L.from - 10, 180);
      const o = { a: 0, b: 0 };
      stick.throttle = 1;
      stick.way = 0;
      let been = false,
        least = 1e9;
      go(26, () => {
        been ||= G.aside;
        least = Math.min(least, S.squall.gap);
        const k = game.skiff,
          u = G.aside ? G.along : G.s - L.from;
        G.guide(u + 34, -1, o, L);
        const t = L.place(u + 34, o.a, o.b, k.pos.clone());
        game.rig.yaw = game.inp.yaw = Math.atan2(k.pos.x - t.x, k.pos.z - t.z);
        game.rig.pitch = game.inp.pitch = Math.atan2(t.y - k.pos.y, 34);
        return S.state !== 'race' || (been && !G.aside);
      });
      return { been, state: S.state, least: Math.round(least) };
    }),
  );
  check(ways.every(q => q.been && q.state === 'race' && q.least > 60), `nor on either shortcut ${JSON.stringify(ways)}`);

  const lost = await page.evaluate(() => {
    off();
    put(1000, 160);
    Object.assign(stick, { throttle: 1, way: -1 });
    const took = go(9, () => S.state !== 'race'),
      out = { took, state: S.state, phase: game.phase, dead: game.skiff.dead };
    go(3);
    out.say = document.getElementById('sSay').textContent;
    document.getElementById('again2').click();
    go(0.2);
    return { ...out, again: S.state, at: Math.round(G.s), k: S.squall.k, foot: S.squall.foot.visible };
  });
  check(lost.state === 'lost' && lost.dead && lost.took < 7 && /storm/.test(lost.say), `whoever turns and flies into it is lost ${JSON.stringify(lost)}`);
  check(lost.again === 'grid' && lost.at === 34 && !lost.k && !lost.foot, 'and starts the race again from the line, with the course clear');

  const thrown = await page.evaluate(() => {
    off();
    put(1000, 70, 0);
    stick.throttle = 0.2;
    const k = game.skiff,
      yaw = G.at(1000).yaw;
    for (let i = 0; i < 3; i++) {
      k.vel.set(Math.sin(yaw) * 95, 0, Math.cos(yaw) * 95);
      go(1.2);
    }
    return { state: S.state, gap: S.squall.gap };
  });
  check(thrown.state === 'race', `a ship that is only thrown back is not ${JSON.stringify(thrown)}`);

  const gate = await page.evaluate(() => {
    off();
    put(8600, 200);
    stick.throttle = 1;
    go(6, () => S.state === 'done');
    const out = { state: S.state, first: S.squall.gap };
    let least = 1e9;
    go(16, () => ((least = Math.min(least, 8700 - S.squall.s)), S.rest < 0));
    out.least = least;
    stick.throttle = 0;
    go(14, () => ((game.skiff.hull = game.skiff.st.hull), false));
    out.stands = 8700 - S.squall.s;
    // back through the gate and into it
    put(8760, 8760 - S.squall.s);
    Object.assign(stick, { throttle: 1, way: -1 });
    go(9, () => S.outT >= 0);
    out.out = S.outT >= 0;
    Object.assign(stick, { throttle: 0, way: 1 });
    go(2.2);
    return { ...out, up: !game.skiff.dead, at: Math.round(G.s), gap: Math.round(S.squall.gap), after: S.state };
  });
  check(gate.state === 'done' && gate.least > 150, `at the gate it waits well back while the others come in ${JSON.stringify(gate)}`);
  check(gate.stands > 80 && gate.stands < 100, 'and then comes up as far as the gate and stands there');
  check(gate.out && gate.up && gate.after === 'done' && gate.gap > 90, 'who flies into it there is put back ahead of it, with everything as it was');
  check(!errors.length, `no errors ${errors.join(' | ')}`);
  await context.close();
};

const open = async ({ browser, url }) => {
  const { page, context, errors } = await openGame(browser, url, {
    w: 640,
    h: 360,
    seed: 5,
    desert: true,
    before: `localStorage.getItem('skyhenge-levels') ?? localStorage.setItem('skyhenge-levels', '{"all":true,"beaten":["skyhenge","sandhenge"]}')`,
  });
  await hands(page);
  const sand = await page.evaluate(() => {
    game.goSand(false, false, true);
    window.S = game.sand;
    window.G = S.gorge;
    const p = game.skiff.pos.clone(),
      out = { buried: G.buried, step: 0, lost: [] };
    // no cliffs in it, but for the hole over the den
    for (let s = 560; s < G.long - 260; s += 8)
      for (const a of [-120, -60, 0, 60, 120]) {
        G.place(s, a, 0, p);
        const y = G.wild(p.x, p.z);
        G.place(s + 8, a, 0, p);
        const d = Math.abs(G.wild(p.x, p.z) - y);
        if (d > out.step) Object.assign(out, { step: d, at: [s, a] });
        if (!Number.isFinite(y)) out.lost.push([s, a]);
      }
    return out;
  });
  check(sand.buried && !sand.lost.length && sand.step < 11, `the course lies under open sand ${JSON.stringify(sand)}`);
  for (const state of ['race', 'free']) {
    const q = await gaps(page, state);
    check(!q.count, `no hole in the ground round the start and the oasis, ${state} ${JSON.stringify(q)}`);
  }

  const flown = await page.evaluate(() => {
    stick.throttle = 0;
    stick.way = 0;
    const k = game.skiff,
      merge = game.touch.merge;
    // along where the course was, low, looking where it goes and not at what stands there
    game.touch.merge = (i, dt) => {
      merge(i, dt);
      i.throttle = 1;
      const t = G.place(Math.min(G.s + 90, G.long - 1), 6 * Math.sin(G.s / 300), 0, k.pos.clone()),
        d = Math.atan2(k.pos.x - t.x, k.pos.z - t.z) - game.rig.yaw;
      game.rig.yaw += Math.max(-2 * dt, Math.min(2 * dt, Math.atan2(Math.sin(d), Math.cos(d)) * 4 * dt));
      i.yaw = game.rig.yaw;
      i.pitch = game.rig.pitch = -0.02;
    };
    G.jump(420);
    S.was = 420;
    G.place(420, 0, 14, k.pos);
    k.vel.set(0, 0, 0);
    k.yaw = game.rig.yaw = G.at(420).yaw;
    let under = 0,
      stuck = 0,
      worst = 0,
      was = 420;
    const took = go(260, () => {
      if (G.s > 560) under = Math.max(under, G.wild(k.pos.x, k.pos.z) - k.pos.y);
      stuck = G.s - was < 0.2 ? stuck + 1 : 0;
      was = Math.max(was, G.s);
      worst = Math.max(worst, stuck);
      return G.s > G.long - 200;
    });
    game.touch.merge = merge;
    return { took: Math.round(took), s: Math.round(G.s), under: +under.toFixed(2), stuck: +(worst / 60).toFixed(1), hull: k.hull === k.st.hull };
  });
  check(flown.s > 11000 && flown.under <= 0 && flown.hull, `and can be flown over low, all the way to the den ${JSON.stringify(flown)}`);

  const den = await page.evaluate(() => {
    const d = G.den,
      k = game.skiff,
      merge = game.touch.merge,
      to = k.pos.clone(),
      out = {};
    game.touch.merge = (i, dt) => {
      merge(i, dt);
      i.throttle = 1;
      i.yaw = game.rig.yaw = Math.atan2(k.pos.x - to.x, k.pos.z - to.z);
      i.pitch = game.rig.pitch = Math.max(-1.2, Math.min(1.2, Math.atan2(to.y - k.pos.y, Math.hypot(to.x - k.pos.x, to.z - k.pos.z))));
    };
    const y = d.y + d.dome(0);
    k.pos.set(d.x + 200, y + 60, d.z);
    k.vel.set(0, 0, 0);
    G.jump(G.long - 1);
    to.set(d.x + 20, y + 50, d.z);
    go(8, () => d.far(k.pos.x, k.pos.z) < 34);
    out.over = !G.inside && k.pos.y > y;
    to.set(d.x + 40, d.y + 40, d.z);
    go(8, () => k.pos.y < d.y + 60);
    out.in = G.inside && k.pos.y < d.y + 62;
    // the way in on foot is still shut
    to.set(d.x + Math.sin(d.yaw) * 400, d.y + 20, d.z + Math.cos(d.yaw) * 400);
    go(5);
    out.shut = d.far(k.pos.x, k.pos.z) < d.r;
    to.set(d.x + 40, d.y + 60, d.z);
    go(6, () => d.far(k.pos.x, k.pos.z) < 46);
    to.set(d.x + 30, y + 120, d.z);
    go(8, () => !G.inside && k.pos.y > y + 20);
    out.out = !G.inside && k.pos.y > y + 15;
    to.set(d.x + 220, y + 20, d.z);
    go(6, () => d.far(k.pos.x, k.pos.z) > 150);
    out.away = !G.inside && k.pos.y > G.wild(k.pos.x, k.pos.z);
    game.touch.merge = merge;
    return out;
  });
  check(Object.values(den).every(Boolean), `the den is flown into and out of through its roof, and nowhere else ${JSON.stringify(den)}`);

  const again = await page.evaluate(() => {
    line();
    return { buried: G.buried, state: S.state, drift: S.squall.drift.visible };
  });
  check(!again.buried && again.state === 'grid' && !again.drift, `to race again the course is back ${JSON.stringify(again)}`);
  check(!errors.length, `no errors ${errors.join(' | ')}`);
  await context.close();
};

export default async q => {
  await Promise.all([race(q), open(q)]);
};
