/* The stone fliers at home: asleep until somebody flies up to them, then a fight that costs nothing, and back in their places afterwards.
   With keys, thumbs upright and sideways, and a controller. */
import { check, controller, fingers, openGame, run, shot } from './lib.mjs';

const HOME = () => localStorage.setItem('skyhenge-levels', '{"all":true,"beaten":["skyhenge","foxwood"]}');
/** Out in the air behind them, looking at them, `far` metres off. */
const face = (page, far) =>
  page.evaluate(d => {
    const { skiff: s, rig, inp, home } = game,
      { at } = home.flock,
      a = 0.3;
    s.pos.set(at.x + Math.sin(a) * d, at.y + 13, at.z - Math.cos(a) * d);
    s.vel.set(0, 0, 0);
    s.yaw = rig.yaw = inp.yaw = Math.atan2(Math.sin(a), -Math.cos(a));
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

  await face(page, 60);
  await run(page, 240);
  let s = await now(page);
  check(s.state === 'asleep' && s.asleep === 3 && !s.all, 'nothing is up and nothing shoots until somebody flies up to them ' + JSON.stringify(s));
  await shot(page, 'flock-asleep');
  await page.keyboard.down('KeyW');
  const woke = await until(page, q => q.state !== 'asleep');
  await page.keyboard.up('KeyW');
  await until(page, q => q.state === 'up', 150);
  s = await now(page);
  check(woke && s.up === 'flanker,drone,flanker' && s.all === 3 && !s.asleep && !s.says, 'flying up to them wakes all three, and nothing is written over it ' + JSON.stringify(s));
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
      k.pos.set(150, 74, -262);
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
      return took;
    });
  check(down.length === 3 && !down.includes('no'), 'each can be shot down ' + down);
  check((await page.evaluate(() => game.shop.runes)) === runes, 'they pay no runes');
  await face(page, 90);
  check(await until(page, q => q.state === 'asleep', 600), 'and then they sit there again, in stone');
  s = await now(page);
  check(s.asleep === 3 && !s.all, 'all three ' + JSON.stringify(s));

  // whoever stays beside them is left alone until coming back
  const again = await page.evaluate(() => {
    const { skiff: k, home } = game,
      f = home.flock,
      at = d => (k.pos.set(f.at.x, f.at.y + 14, f.at.z - d), k.vel.set(0, 0, 0), game.tick(1 / 60)),
      wait = (d, n) => { for (let i = 0; i < n; i++) at(d); return f.state; };
    const first = wait(10, 200),
      all = [first];
    for (const q of f.flying) game.wreck(q);
    all.push(wait(10, 500), wait(10, 200)); // back, and still there
    wait(60, 5);
    all.push(wait(10, 200));
    // far off they give up
    for (let i = 0; i < 400; i++) (k.pos.set(-150, 80, 150), k.vel.set(0, 0, 0), game.tick(1 / 60));
    all.push(f.flying.length, [...game.foes.list, ...game.drones.list].filter(q => q.alive).length);
    for (let i = 0; i < 400; i++) (k.pos.set(-150, 80, 150), k.vel.set(0, 0, 0), game.tick(1 / 60));
    return [...all, f.state].join();
  });
  check(again === 'up,asleep,asleep,up,0,0,asleep', 'they wake once each time you come, and go back to sleep when you are far away: ' + again);

  // going off into a run with them up leaves none of them in it
  await page.evaluate(() => {
    const f = game.home.flock;
    for (let i = 0; i < 200; i++) (game.skiff.pos.set(f.at.x, f.at.y + 14, f.at.z - 10), game.tick(1 / 60));
    game.start();
    for (let i = 0; i < 30; i++) game.tick(1 / 60);
  });
  check(await page.evaluate(() => game.foes.list.every(f => !f.post) && !game.home.flock.spot.parent.visible), 'none of it is in a run');
  await page.evaluate(() => (game.goHome(), 0));
  await run(page, 10);
  s = await now(page);
  check(s.state === 'asleep' && s.asleep === 3 && !s.all, 'and they are asleep when you are back ' + JSON.stringify(s));

  // a controller
  const pad = await controller(page);
  await face(page, 40);
  await pad({ l: [0, -1] });
  check(await until(page, q => q.state !== 'asleep'), 'a controller flies up to them as well');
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
    box = await page.locator('#stick .ring').boundingBox(),
    c = [box.x + box.width / 2, box.y + box.height / 2];
  await touch('touchStart', [[1, ...c]]);
  await touch('touchMove', [[1, c[0], c[1] - 45]]);
  const woke = await until(page, q => q.state !== 'asleep');
  await touch('touchEnd', []);
  await until(page, q => q.state === 'up', 150);
  const s = await now(page);
  check(woke && s.up === 'flanker,drone,flanker' && !s.says && s.hull === 1, `${name}: a thumb on the stick flies up to them and wakes them ` + JSON.stringify(s));
  await run(page, 120);
  await shot(page, 'flock-' + name);
  check(!errors.length, `${name}: no errors ` + errors);
  await context.close();
};

export default async game => {
  await Promise.all([desk(game), thumbs(game, ['upright', 390, 844]), thumbs(game, ['sideways', 844, 390])]);
};
