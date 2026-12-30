/* The stone fliers at home: in the middle of their island, asleep until somebody shoots at them, then a fight that costs nothing, and back in their places afterwards.
   With keys, thumbs upright and sideways, and a controller. */
import { check, controller, fingers, openGame, run, shot } from './lib.mjs';

const HOME = () => localStorage.setItem('skyhenge-levels', '{"all":true,"beaten":["skyhenge","foxwood"]}');
/** Out in the air in front of them, looking at the nearest, `far` metres off. */
const face = (page, far) =>
  page.evaluate(d => {
    const { skiff: s, rig, inp, home } = game,
      a = 0.3,
      at = home.flock.sleepers.map(q => q.heart).sort((p, q) => Math.sin(a) * (q.x - p.x) + Math.cos(a) * (q.z - p.z))[0];
    s.pos.set(at.x + Math.sin(a) * d, at.y, at.z + Math.cos(a) * d);
    s.vel.set(0, 0, 0);
    s.yaw = rig.yaw = inp.yaw = a;
    rig.pitch = inp.pitch = 0;
    rig.snap = true;
  }, far);
const now = page =>
  page.evaluate(() => {
    const { flock: f } = game.home;
    return {
      state: f.state,
      asleep: f.sleepers.filter(s => s.k === 1 && s.mesh.visible).length,
      up: f.flying.map(q => q.kind).join(),
      all: [...game.foes.list, ...game.drones.list].filter(q => q.alive).length,
      hull: game.skiff.hull / game.skiff.st.hull,
      stage: game.stage,
      says: document.getElementById('goal').textContent + document.getElementById('toast').textContent,
    };
  });
/** Presses on until they are all up. */
const until = async (page, ok, most = 300) => {
  for (let i = 0; i < most; i += 10) {
    await run(page, 10);
    if (ok(await now(page))) return true;
  }
  return false;
};

const desk = async ({ browser, url }) => {
  const { page, context, errors } = await openGame(browser, url, { before: HOME });
  await page.evaluate(() => (game.goHome(), 0));
  await run(page, 60);
  // the gongs hang on the far side of the island, seen from the volcano, and clear of everything
  const hung = await page.evaluate(() => {
    const w = game.world,
      isl = w.islands[7],
      from = p => Math.hypot(p.x, p.z + 17),
      room = g => Math.min(...[...w.colliders, ...w.trees].filter(c => c.top > g.from.y - 9 && c.low < g.from.y + 9).map(c => Math.hypot(c.x - g.from.x, c.z - g.from.z) - c.r - g.sway - g.size * 2.9));
    return game.home.gongs.map(g => ({ out: Math.round(from(g.from) - from(isl)), room: Math.round(room(g)), off: Math.round(Math.hypot(g.from.x - isl.x, g.from.z - isl.z)), rock: w.solid(g.from.x, g.from.y, g.from.z) }));
  });
  check(hung.every(g => g.out > 15 && g.room > 5 && g.off > 45 && !g.rock), 'the gongs hang off the outer side of the island, with room round them ' + JSON.stringify(hung));

  // they have the middle of it to themselves
  const mid = await page.evaluate(() => {
    const w = game.world,
      { at, post } = game.home.flock,
      isl = w.islands[7];
    return {
      off: Math.hypot(at.x - isl.x, at.z - isl.z),
      room: Math.min(...[...w.colliders, ...w.trees].filter(c => c !== post && c.top > at.y && c.low < at.y + 20).map(c => Math.hypot(c.x - at.x, c.z - at.z) - c.r - post.r)),
      dragon: Math.min(...game.keeper.day.ledges.map(t => Math.hypot(t.c.x - at.x, t.c.z - at.z))),
      fox: Math.min(...game.home.stray.way.map(q => Math.hypot(q.p.x - at.x, q.p.z - at.z))) - post.r,
    };
  });
  check(mid.off < 0.01 && mid.room > 5 && mid.dragon > 100 && mid.fox > 2, 'they stand in the very middle of the island, clear of the stones and the way of the fox, and the Dragon never lies down there ' + JSON.stringify(mid));

  await face(page, 60);
  await run(page, 240);
  let s = await now(page);
  check(s.state === 'asleep' && s.asleep === 3 && !s.all, 'nothing is up and nothing shoots ' + JSON.stringify(s));
  await shot(page, 'flock-asleep');
  // flying up to them, over them and round them does nothing
  await page.keyboard.down('KeyW');
  await run(page, 200);
  await page.keyboard.up('KeyW');
  const round = await page.evaluate(() => {
    const { skiff: k, home } = game,
      f = home.flock;
    for (let i = 0; i < 600; i++) {
      const a = i / 40;
      k.pos.set(f.at.x + Math.sin(a) * 12, f.at.y + 6 + i / 20, f.at.z + Math.cos(a) * 12);
      k.vel.set(0, 0, 0);
      game.tick(1 / 60);
    }
    return f.state;
  });
  check(round === 'asleep', 'they sleep on, however near anybody flies: ' + round);
  // nor does a stray shot or two, whichever of them it hits, and the cracks close again
  const stray = await page.evaluate(() => {
    const f = game.home.flock;
    for (let n = 0; n < 6; n++) {
      for (const { mark } of f.sleepers) for (let i = 0; i < 3; i++) game.strike(mark, mark.pos.x, mark.pos.y, mark.pos.z, 0, 1, 1);
      for (let i = 0; i < 200; i++) game.tick(1 / 60);
    }
    return f.state;
  });
  check(stray === 'asleep', 'a few stray shots do not wake them: ' + stray);
  await face(page, 45);
  await run(page, 5);
  await page.keyboard.press('KeyT');
  check(await page.evaluate(() => game.home.flock.sleepers.some(q => q.heart === game.face.at)), 'T turns to one of them, to shoot at');
  await face(page, 45);
  await run(page, 5);
  await page.evaluate(() => (game.mouse = true));
  const woke = await until(page, q => q.state !== 'asleep', 200);
  await page.evaluate(() => (game.mouse = false));
  await until(page, q => q.state === 'up', 150);
  s = await now(page);
  check(woke && s.up === 'flanker,drone,flanker' && s.all === 3 && !s.asleep && !s.says, 'shooting one of them wakes all three, and nothing is written over it ' + JSON.stringify(s));
  await page.keyboard.press('KeyT');
  check(await page.evaluate(() => game.home.flock.flying.some(q => q.pos === game.face.at)), 'T turns to one of them, not to a gong');

  // half a minute of being shot at in the open
  const hit = await page.evaluate(() => {
    const { skiff: k, home, drones } = game,
      hurt = k.damage.bind(k),
      launch = drones.launch.bind(drones);
    let hits = 0,
      shots = 0,
      low = 1,
      near = 1e9;
    k.damage = (...a) => (hurt(...a) ? (hits++, true) : false);
    drones.launch = (...a) => (shots++, launch(...a));
    for (let i = 0; i < 1800; i++) {
      k.pos.set(170, 74, -110);
      k.vel.set(0, 0, 0);
      game.tick(1 / 60);
      low = Math.min(low, k.hull / k.st.hull);
      for (const q of home.flock.flying) near = Math.min(near, q.pos.distanceTo(k.pos));
    }
    k.damage = hurt;
    drones.launch = launch;
    return { hits, shots, low, near: Math.round(near), state: game.state, up: home.flock.flying.length };
  });
  check(hit.shots > 15 && hit.hits > 3 && hit.low === 1 && hit.state === 'PLAYING' && hit.up === 3, 'they shoot and hit, and the hull stays whole ' + JSON.stringify(hit));

  // each is shot down with the gun
  const runes = await page.evaluate(() => game.shop.runes),
    down = await page.evaluate(() => {
      const { skiff: k, home } = game,
        took = [];
      while (home.flock.flying.length && took.length < 4) {
        const q = home.flock.flying[0];
        let n = 0;
        game.mouse = true;
        while (q.alive && n++ < 900) {
          k.pos.set(q.pos.x, q.pos.y, q.pos.z + 32);
          k.vel.set(0, 0, 0);
          game.rig.yaw = game.inp.yaw = game.rig.pitch = game.inp.pitch = 0;
          game.tick(1 / 60);
        }
        game.mouse = false;
        took.push(q.alive ? 'no' : n);
      }
      return { took, left: home.flock.flying.length };
    });
  // there were three, and a shot that goes by one may bring down the next, so it can take fewer than three goes
  check(!down.left && down.took.length <= 3 && !down.took.includes('no'), 'each can be shot down ' + down.took);
  check((await page.evaluate(() => game.shop.runes)) === runes, 'they pay no runes');
  await face(page, 90);
  check(await until(page, q => q.state === 'asleep', 600), 'and then they sit there again, in stone');
  s = await now(page);
  check(s.asleep === 3 && !s.all, 'all three ' + JSON.stringify(s));

  // back in stone, they wait to be shot at again, by a bomb as well
  const again = await page.evaluate(() => {
    const { skiff: k, home } = game,
      f = home.flock,
      wait = n => {
        for (let i = 0; i < n; i++) (k.pos.set(f.at.x, f.at.y + 14, f.at.z + 16), k.vel.set(0, 0, 0), game.tick(1 / 60));
        return f.state;
      },
      all = [wait(400)];
    game.blastHit(f.sleepers[1].mark, true, f.at, 1);
    all.push(f.state, wait(200));
    for (const q of f.flying) game.wreck(q);
    all.push(wait(600), wait(300));
    game.blastHit(f.sleepers[2].mark, true, f.at, 1);
    all.push(wait(200));
    // far off they give up
    for (let i = 0; i < 400; i++) (k.pos.set(-150, 80, 150), k.vel.set(0, 0, 0), game.tick(1 / 60));
    all.push(f.flying.length, [...game.foes.list, ...game.drones.list].filter(q => q.alive).length);
    for (let i = 0; i < 500; i++) (k.pos.set(-150, 80, 150), k.vel.set(0, 0, 0), game.tick(1 / 60));
    return [...all, f.state].join();
  });
  check(again === 'asleep,waking,up,asleep,asleep,up,0,0,asleep', 'they wake each time they are shot at and never by themselves, and go back to sleep when you are far away: ' + again);

  // going off into a run with them up leaves none of them in it
  await page.evaluate(() => {
    const f = game.home.flock;
    game.blastHit(f.sleepers[0].mark, true, f.at, 1);
    for (let i = 0; i < 200; i++) (game.skiff.pos.set(f.at.x, f.at.y + 14, f.at.z + 16), game.tick(1 / 60));
    if (f.flying.length !== 3) throw new Error('not up');
    game.start();
    for (let i = 0; i < 30; i++) game.tick(1 / 60);
  });
  check(await page.evaluate(() => game.foes.list.every(f => !f.post) && !game.home.flock.spot.parent.visible && game.home.flock.sleepers.every(q => !q.mark.alive)), 'none of it is in a run');
  await page.evaluate(() => (game.goHome(), 0));
  await run(page, 10);
  s = await now(page);
  check(s.state === 'asleep' && s.asleep === 3 && !s.all, 'and they are asleep when you are back ' + JSON.stringify(s));

  // a controller
  const pad = await controller(page);
  await face(page, 40);
  await pad({ b: [7] });
  check(await until(page, q => q.state !== 'asleep', 200), 'the trigger of a controller wakes them as well');
  await pad({});
  await pad(null);
  check(!errors.length, 'no errors ' + errors);
  await context.close();
};

const thumbs = async ({ browser, url }, [name, w, h]) => {
  const { page, context, errors } = await openGame(browser, url, { w, h, phone: true, before: HOME });
  await page.evaluate(() => (game.goHome(), 0));
  await run(page, 30);
  await face(page, 40);
  await run(page, 5);
  const touch = await fingers(page),
    box = await page.locator('#btnFire').boundingBox();
  await touch('touchStart', [[1, box.x + box.width / 2, box.y + box.height / 2]]);
  const woke = await until(page, q => q.state !== 'asleep', 200);
  await touch('touchEnd', []);
  await until(page, q => q.state === 'up', 150);
  const s = await now(page);
  check(woke && s.up === 'flanker,drone,flanker' && !s.says && s.hull === 1, `${name}: a thumb on FIRE wakes them ` + JSON.stringify(s));
  await run(page, 120);
  await shot(page, 'flock-' + name);
  check(!errors.length, `${name}: no errors ` + errors);
  await context.close();
};

export default async game => {
  await Promise.all([desk(game), thumbs(game, ['upright', 390, 844]), thumbs(game, ['sideways', 844, 390])]);
};
