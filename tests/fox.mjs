/* The fox at home and the wood it lives in: following it to where it tears the way in open, how that looks, that it is kept, the fight won with
   mouse and keys, thumbs and a controller, what a win brings, and going on after a loss from the tails it has left.

   FOX_SHIPS=phantom,needle npm test -- fox  fights it with those ships instead, one after the other
   FOX_SEED=7                                other luck */
import { check, controller, openGame, reopen, run, shot as snap } from './lib.mjs';

const HOME = '{"all":true,"first":"interceptor","beaten":["skyhenge"],"pieces":["sandhenge","starhenge","icehenge","wildhenge","stormhenge"],"times":{}}',
  SHIPS = process.env.FOX_SHIPS?.split(','),
  SEED = Number(process.env.FOX_SEED) || 3;

/** A picture of how things are now, once what fades has faded. */
const shot = async (page, name) => {
  await run(page, 1);
  await page.waitForTimeout(700);
  await run(page, 1);
  await snap(page, name);
};
/** A middling pilot, put into the page: it looks at the fox with a hand that wanders, and gets out of the way about half the time. */
const pilot = () => {
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)),
    clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  let ex = 0,
    ey = 0,
    side = 1,
    wait = 9,
    saw = '';
  window.toward = (q, hands, go, fire = false) => {
    const g = game,
      dt = 1 / 60,
      p = g.skiff.pos,
      dx = q.x - p.x,
      dy = q.y - p.y,
      dz = q.z - p.z,
      yaw = wrap(Math.atan2(-dx, -dz) + ex + (go < 0 ? Math.PI : 0) - g.rig.yaw),
      pitch = clamp(Math.atan2(dy, Math.hypot(dx, dz)) + ey, -1.1, 1.1) - g.rig.pitch,
      shoot = fire && Math.abs(yaw) < 0.35,
      ahead = go === 0 ? 0 : 1;
    if (hands === 'keys') {
      g.rig.gaze(clamp(-yaw * 6 * dt, -0.05, 0.05), clamp(pitch * 6 * dt, -0.05, 0.05));
      g.keys.clear();
      if (ahead) g.keys.add('KeyW');
      if (side && fire) g.keys.add(side > 0 ? 'KeyD' : 'KeyA');
      g.mouse = shoot;
    } else if (hands === 'thumbs') {
      const T = g.touch;
      T.fly.tilt.set(fire ? side * 0.6 : 0, -ahead);
      T.aim.tilt.set(clamp(-yaw * 2.6, -1, 1), clamp(-pitch * 3.4, -1, 1));
      T.state.fire = shoot;
    } else {
      const b = window.pads[0];
      b.axes = [fire ? side * 0.6 : 0, -ahead, clamp(-yaw * 2.2, -1, 1), clamp(-pitch * 2.6, -1, 1)];
      b.buttons[7] = { pressed: shoot, touched: shoot, value: shoot ? 1 : 0 };
    }
  };
  window.duel = hands => {
    const g = game,
      f = g.fox,
      dt = 1 / 60,
      D = f.pos.distanceTo(g.skiff.pos),
      flee = f.mode === 'storm' && D < 60;
    if (Math.random() < dt * 1.5) ((ex = (Math.random() - 0.5) * 0.25), (ey = (Math.random() - 0.5) * 0.12));
    if (Math.random() < dt * 0.7) side = Math.random() < 0.5 ? -1 : 1;
    if (g.skiff.st.trait === 'stoop') side = 0; // the Arrow banks instead of sliding, so it steers by looking
    toward(f.pos, hands, flee ? -1 : D > 40 ? 1 : 0, D < 130 && f.mode !== 'sit');
    if (saw !== f.mode) ((saw = f.mode), (wait = f.mode === 'pounce' && Math.random() < 0.6 ? 0.12 + Math.random() * 0.2 : 9));
    const o = g.drones.threat;
    if (((wait -= dt) < 0 && (wait = 9)) || (o && o.life > 0 && !o.back && o.tti < 0.3 && Math.random() < 0.1)) g.rollBuffer = 0.08;
    if (f.open && g.bombT <= 0 && Math.random() < dt * 2) g.bombBuffer = 0.2;
  };
};
/** Fights until the run ends or `most` seconds have gone. */
const duel = async (page, hands, most = 420) => {
  for (;;) {
    const r = await page.evaluate(hands => {
      let out = 0;
      for (let i = 0; i < 900 && game.state !== 'SUMMARY'; i++) {
        if (game.flying) duel(hands);
        if (hands === 'pad') game.pad.poll(1 / 60);
        game.tick(1 / 60);
        const p = game.skiff.pos;
        if (game.flying && !game.skiff.phased && game.world.solid(p.x, p.y, p.z)) out++;
      }
      return { over: game.state === 'SUMMARY', won: game.fox.mode === 'yield', sec: game.elapsed, act: game.fox.act, hull: Math.round(game.skiff.hull), rock: out };
    }, hands);
    if (r.over || r.sec > most) return r;
  }
};
const at = page =>
  page.evaluate(() => ({ state: game.state, stage: game.stage, mood: game.home.stray.mood, parked: game.home.stands.filter(s => s.hull).map(s => s.ship), levels: JSON.parse(localStorage.getItem('skyhenge-levels')) }));
const text = (page, id) => page.evaluate(i => (document.getElementById(i).offsetHeight ? document.getElementById(i).textContent.trim() : ''), id);

/** From home, after the fox, through the sky, a win, and home again. */
const whole = async (browser, url) => {
  const { page, context, errors } = await openGame(browser, url, { w: 960, h: 540, seed: SEED, before: `localStorage.getItem('skyhenge-levels') ?? localStorage.setItem('skyhenge-levels', '${HOME}')` });
  await page.evaluate(pilot);
  check((await text(page, 'shipName')) === 'Arrow', 'fox: an old save opens on its own ship');
  // nothing on any page of the menu gives the ship or its skin away
  const told = await page.evaluate(() => {
    const m = game.menu,
      seen = [],
      say = p => {
        const e = document.getElementById('title');
        if (/shard|ninetail|\bfox|of 7/i.test(e.innerText + [...e.querySelectorAll('[aria-label]')].filter(b => b.offsetHeight).map(b => b.ariaLabel))) seen.push(p);
      };
    say('hangar');
    for (let i = 0; i < 14; i++) (m.beside(1), game.ship === 'shard' && seen.push('beside'));
    m.key(new KeyboardEvent('keydown', { code: 'Digit7' }));
    if (game.ship === 'shard') seen.push('7');
    for (const [p, tabs] of Object.entries({ main: [], saves: [], collection: ['skins', 'ships'], settings: ['controls', 'options'], credits: [] })) {
      m.open(p);
      say(p);
      for (const t of tabs) (m.turn(t), say(p + ' ' + t));
    }
    m.hangar(2, true);
    say('new game');
    m.open('main');
    const st = game.home.stray;
    let out = false;
    st.root.parent.traverseVisible(o => (out ||= o === st.root || o === st.rift.group || o === st.crack.group));
    if (out || game.home.stands.find(q => q.ship === 'shard').spot.visible) seen.push('home behind the menu');
    game.takeSave(1);
    m.hangar(1);
    return seen;
  });
  check(!told.length, 'and nothing in the menu gives the Shard away ' + told);
  await page.click('#ships [data-k="interceptor"]');
  await page.evaluate(() => {
    game.goHome();
    game.skiff.pos.set(6, 60, -196);
  });
  await run(page, 30);
  let s = await at(page);
  const hid = await page.evaluate(() => {
    const st = game.home.stray,
      q = game.home.stands.find(k => k.ship === 'shard'),
      p = q.at.clone(),
      way = p.clone().set(0, 0, -1),
      seen = [];
    st.root.traverse(o => o.isMesh && o.layers.test(game.camera.layers) && seen.push(o.type));
    p.z += 16;
    return { stand: q.spot.visible, says: game.home.sign(p, way)?.ship === 'shard', takes: game.home.boarding(q.at) === 'shard', loose: seen.length };
  });
  check(s.mood === 'held' && !hid.loose && !(await page.evaluate(() => game.home.stray.crack.open)), 'the fox is only in its rift, and the sky is whole');
  check(!s.parked.includes('shard') && !hid.stand && !hid.says && !hid.takes, 'nothing at home gives the Shard away until it is won ' + JSON.stringify(hid));
  await shot(page, 'fox-home');
  // its way, over the islands as they are at home: it waits on grass, and goes round what stands there
  const way = await page.evaluate(() => {
    const { way, stops } = game.home.stray,
      { world } = game,
      in_ = new Set();
    let step = 0;
    way.forEach(({ p, firm }, i) => {
      if (firm && Math.abs(world.ground(p.x, p.z, p.y + 9) - p.y) > 1) in_.add('no ground at ' + [p.x, p.z].map(Math.round));
      for (const c of [...world.colliders, ...world.trees]) if (Math.hypot(c.x - p.x, c.z - p.z) < c.r + 2 && c.top > p.y + 0.5 && c.low < p.y + 5) in_.add('something at ' + [c.x, c.z].map(Math.round));
      for (const d of game.home.doors) if (Math.abs((p.x - d.x) * d.nx + (p.z - d.z) * d.nz) < 5 && Math.hypot((p.x - d.x) * d.nz - (p.z - d.z) * d.nx, p.y + 2 - d.y) < 22 * d.size) in_.add('a portal at ' + [d.x, d.z].map(Math.round));
      if (i) step = Math.max(step, Math.abs(p.y - way[i - 1].p.y));
    });
    return { bad: [...in_], air: stops.slice(0, -2).filter(k => !way[k].firm).length, step };
  });
  check(!way.bad.length && !way.air && way.step < 5, 'its way is clear, without a jolt, and it waits on grass ' + JSON.stringify(way));
  // the rift: seen from every side, but never by much, and not at all from across home
  const seen = await page.evaluate(() => {
    const { camera: c, skiff, rig } = game,
      st = game.home.stray,
      mid = st.rift.group.position,
      box = document.createElement('canvas').getContext('2d', { willReadFrequently: true }),
      look = () => {
        game.draw();
        box.drawImage(game.renderer.domElement, 0, 0, 160, 90);
        return box.getImageData(0, 0, 160, 90).data;
      },
      was = skiff.pos.clone(),
      aim = rig.aim.clone(),
      words = new Set(),
      out = {};
    box.canvas.width = 160;
    box.canvas.height = 90;
    for (const [k, x, y, z] of [['front', -8, 6, 32], ['back', 0, 8, -32], ['left', -32, 8, 0], ['right', 32, 14, 0], ['above', 6, 34, 4], ['far', 0, 0, 236]]) {
      skiff.pos.copy(mid).add({ x, y, z });
      st.rift.update(0, skiff.pos, true);
      rig.cam.clearViewOffset();
      c.position.copy(skiff.pos);
      c.lookAt(mid);
      c.updateMatrixWorld();
      skiff.reveal(false);
      const on = st.rift.group.visible,
        a = look();
      st.rift.group.visible = false;
      const b = look();
      st.rift.group.visible = on;
      let d = 0;
      for (let i = 0; i < a.length; i += 4) d += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
      out[k] = +(d / (a.length / 4) / 3).toFixed(1);
      rig.aim.copy(mid).sub(skiff.pos).normalize();
      words.add(game.homeSign());
    }
    rig.aim.copy(aim);
    out.says = [...words].filter(Boolean).join();
    skiff.reveal(true);
    skiff.pos.copy(was);
    const at = (x, y, z) => st.rift.through(was.clone().copy(mid).add({ x, y, z }));
    // level with the tips of the tall stones you are clear over it, and the grass is no way round it
    const grass = game.world.ground(mid.x, mid.z, mid.y) - mid.y;
    out.over = !at(0, grass + 15, 0) && at(0, grass + 1.5, 0) && at(0, grass + 9, 0);
    out.any = at(6, 0, 0) && at(0, 6, 0) && at(0, 0, -6) && at(-4, -4, 3) && !at(0, 0, 14) && !at(12, 0, 0);
    return out;
  });
  check(['front', 'back', 'left', 'right', 'above'].every(k => seen[k] > 1 && seen[k] < 30) && !seen.far && seen.any && seen.over, 'the rift bends the view from every side, lets you in from any, and is flown over without a touch ' + JSON.stringify(seen));
  check(!/rift|fox/i.test(seen.says), 'and no line gives it away: "' + seen.says + '"');
  // let out and left alone, it goes back in and the rift closes
  const again = await page.evaluate(() => {
    const st = game.home.stray,
      p = game.skiff.pos,
      o = [];
    p.copy(st.rift.group.position);
    game.tick(1 / 60);
    o.push(st.mood, st.rift.whole);
    for (let i = 0; i < 60 * 40 && st.mood !== 'held'; i++) (p.set(0, 60, 250), game.skiff.vel.set(0, 0, 0), game.tick(1 / 60));
    for (let i = 0; i < 150; i++) game.tick(1 / 60);
    o.push(st.mood, st.rift.whole);
    p.set(6, 60, -196);
    return o.join();
  });
  check(again === 'run,false,held,true', 'flying into it lets it out, and left alone it is caught again: ' + again);
  // after it: it runs, and it does not lose a ship that only steers at it
  const chase = await page.evaluate(() => {
    const st = game.home.stray,
      moods = [];
    let t = 0,
      far = 0;
    for (; t < 180 * 60 && st.mood !== 'gone'; t++) {
      if (moods.at(-1) !== st.mood) moods.push(st.mood);
      toward(st.pos, 'keys', 1);
      game.tick(1 / 60);
      if (st.mood === 'run') far = Math.max(far, st.pos.distanceTo(game.skiff.pos));
    }
    return { moods: [...new Set(moods)].join(), sec: t / 60, far };
  });
  s = await at(page);
  check(s.mood === 'gone' && s.levels.crack === true && chase.sec > 15 && chase.sec < 120, `following it takes ${chase.sec.toFixed(0)} s, it is never more than ${chase.far.toFixed(0)} away, and it breaks the sky (${chase.moods})`);
  await shot(page, 'fox-crack');
  await reopen(page);
  await page.evaluate(pilot);
  await page.evaluate(() => (game.menu.hangar(), game.goHome()));
  await run(page, 10);
  check(await page.evaluate(() => game.home.stray.crack.open && game.home.stray.mood === 'gone'), 'the hole is still there after the page is opened again');
  // the way in: at the back of its own island on the grass, with nothing in front of it, open from every side, and no dark hole in the sky
  const hole = await page.evaluate(async () => {
    const { camera: c, skiff, rig, world } = game,
      { crack, rift } = game.home.stray,
      mid = crack.group.position,
      was = skiff.pos.clone(),
      box = document.createElement('canvas').getContext('2d', { willReadFrequently: true }),
      out = { light: {}, bend: {} };
    box.canvas.width = 160;
    box.canvas.height = 90;
    const look = (x, y, w, h) => {
      game.draw();
      box.drawImage(game.renderer.domElement, 0, 0, 160, 90);
      return box.getImageData(x, y, w, h).data;
    };
    game.home.portals.ask(crack.sheet);
    for (let i = 0; i < 3000 && crack.sheet.spread < 1; i++) {
      game.home.portals.update(1 / 30, was);
      await new Promise(r => setTimeout(r, 5)); // its shader is built beside everything else
    }
    out.painted = crack.sheet.spread;
    for (const [k, x, y, z] of [['front', 0, 11, 32], ['back', 0, 8, -34], ['left', -34, 8, 0], ['right', 34, 12, 0], ['above', 6, 36, 4]]) {
      skiff.pos.copy(mid).add({ x, y, z });
      crack.update(0, skiff.pos, true);
      rig.cam.clearViewOffset();
      c.position.copy(skiff.pos);
      c.lookAt(mid);
      c.updateMatrixWorld();
      skiff.reveal(false);
      const a = look(65, 30, 30, 30),
        wide = look(0, 0, 160, 90);
      crack.group.visible = false;
      const b = look(0, 0, 160, 90);
      crack.group.visible = true;
      let light = 0,
        d = 0;
      for (let i = 0; i < a.length; i += 4) light += a[i] * 0.3 + a[i + 1] * 0.55 + a[i + 2] * 0.15;
      for (let i = 0; i < b.length; i += 4) d += Math.abs(wide[i] - b[i]) + Math.abs(wide[i + 1] - b[i + 1]) + Math.abs(wide[i + 2] - b[i + 2]);
      out.light[k] = Math.round(light / (a.length / 4));
      out.bend[k] = Math.round(d / (b.length / 4) / 3);
    }
    skiff.reveal(true);
    skiff.pos.copy(was);
    out.grass = +(mid.y - world.ground(mid.x, mid.z, mid.y)).toFixed(1);
    out.back = +(rift.group.position.z - mid.z).toFixed(0);
    out.near = [...world.colliders, ...world.trees].filter(o => o.top > mid.y - 12 && o.low < mid.y + 12 && Math.hypot(o.x - mid.x, o.z - mid.z) < 10 + o.r).length;
    const at = (x, y, z) => crack.through(mid.clone().add({ x, y, z }));
    out.any = [[0, 0, 7], [0, 0, -7], [7, 0, 0], [-7, 0, 0], [0, 9, 0], [0, -8, 0]].every(p => at(...p)) && ![[0, 0, 14], [14, 0, 0], [0, 16, 0], [0, 30, 0]].some(p => at(...p)); // prettier-ignore
    return out;
  });
  check(hole.painted === 1 && Object.values(hole.light).every(v => v > 70) && Object.values(hole.bend).every(v => v > 6), 'its way in shows the wood, and brightly, from every side ' + JSON.stringify(hole));
  check(hole.grass > 9 && hole.grass < 14 && hole.back > 15 && !hole.near && hole.any, 'it stands at the back of the island on clear grass, and is flown into from any side');
  const named = await page.evaluate(() => {
    const c = game.home.stray.crack.group.position,
      words = new Set();
    game.skiff.pos.set(c.x, c.y + 20, c.z + 50); // over the stones in front of it
    for (let i = 0; i < 1200 && game.stage === 'home'; i++) (toward(c, 'keys', 1), game.tick(1 / 60), game.stage === 'home' && words.add(game.homeSign()));
    return [...words].filter(Boolean).join();
  });
  check(!/crack|fox/i.test(named), 'no line says what the hole is: "' + named + '"');
  await run(page, 20);
  s = await at(page);
  check(s.stage === 'away' && s.state === 'PLAYING' && (await text(page, 'goal')) === '', 'and flying through it leads to the wood, where nothing says what to do');
  const hint = await page.evaluate(() => {
    const { fox } = game.land,
      { mode } = fox,
      out = ['sit', 'crouch', 'storm', 'three', 'lap'].map(m => ((fox.mode = m), fox.line));
    fox.mode = mode;
    return out.join('|');
  });
  check(hint === '|Dodge its leap up close|||', 'but how to bring the fox down: ' + hint);
  await shot(page, 'fox-wood');
  await page.keyboard.press('Escape');
  await run(page, 1);
  check(/the fox will be waiting/.test(await text(page, 'pauseSay')) && (await page.evaluate(() => game.homeward.root.visible)), 'pausing there says so, and the ring that leads home stands open');
  await page.click('#resume');
  let r = await duel(page, 'keys');
  // the pilot is not a good one, so it may start over
  for (let i = 0; i < 3 && !r.won && r.over; i++) {
    await page.click('#again2');
    r = await duel(page, 'keys');
  }
  check(!(await page.evaluate(() => game.homeward.root.visible)), 'the ring was shut for the fight');
  check(r.won && r.sec > 75 && r.sec < 300 && !r.rock, `mouse and keys win in ${r.sec.toFixed(0)} s with ${r.hull} hull, and never inside the rock (${r.rock})`);
  s = await at(page);
  const said = await text(page, 'sSay');
  check(/You won the Shard/.test(said) && s.levels.beaten.includes('foxwood'), 'which wins the Shard: ' + said);
  await shot(page, 'fox-won');
  check((await text(page, 'carry')).trim() === 'Continue' && !(await page.evaluate(() => document.getElementById('again2').classList.contains('main'))), 'the big button goes on');
  await page.click('#carry');
  await run(page, 40);
  s = await at(page);
  check(s.stage === 'home' && s.mood === 'friend' && s.parked.includes('shard') && (await page.evaluate(() => game.home.stray.crack.open && !game.world.wood.on)), `home again, the fox has come along and the Shard is on its stand (${JSON.stringify(s)})`);
  const out = await page.evaluate(() => game.skiff.pos.distanceTo(game.home.stray.crack.group.position));
  check(out < 90, `coming out of the hole it went in by (${out.toFixed(0)} away)`);
  await shot(page, 'fox-friend');
  // the map outside the wood is as it was
  const book = await page.evaluate(() => {
    const m = game.menu;
    game.toTitle();
    m.open('collection');
    const said = document.getElementById('shelf').innerText,
      far = {};
    // turned round, each ship has the lens stand back far enough for all of it, and no further
    for (const k of ['needle', 'phantom', 'shard']) {
      game.pick(k);
      game.dress('relic', true);
      game.stand.yaw = 1;
      for (let i = 0; i < 90; i++) (game.tick(1 / 60), game.rig.chase(1 / 60, 1 / 60));
      far[k] = Math.round(game.camera.position.distanceTo(game.skiff.pos));
    }
    game.stand.reset();
    return { said: /Ships \d of 7/.test(said) && /Shard/.test(said), ...far };
  });
  check(book.said && book.shard < 40, 'won, it is in the collection, and the lens stands as near it as the others ' + JSON.stringify(book));
  await page.evaluate(() => (game.toTitle(), game.pick('shard'), game.start()));
  await run(page, 60);
  s = await at(page);
  check(s.stage === 'canyon' && (await page.evaluate(() => game.world.floor(0, 0) < 60 && game.world.trees.length > 0 && game.crystals.left > 0 && !document.getElementById('boss').classList.contains('three'))), 'and Skyhenge plays as before, in the Shard');
  check(!errors.length, 'fox: no errors ' + errors.join(' | '));
  await context.close();
};
/** Only the fight, in another pair of hands or another ship. */
const fight = async (browser, url, hands, ship, size) => {
  const name = `${ship} with ${hands}`,
    { page, context, errors } = await openGame(browser, url, { ...size, phone: hands === 'thumbs', seed: SEED, before: `localStorage.setItem('skyhenge-levels', '${HOME}')` });
  await page.evaluate(pilot);
  const set = hands === 'pad' ? await controller(page) : null;
  if (set) await set();
  await page.evaluate(([k, thumbs]) => (game.touch.setMode(thumbs, false), game.pick(k), game.intoWood()), [ship, hands === 'thumbs']);
  let r = await duel(page, hands),
    lives = 1;
  for (; !r.won && r.over && lives < 4; lives++) {
    if (await page.isVisible('#carry')) await page.click('#carry');
    else await page.click('#again2');
    r = await duel(page, hands);
  }
  check(r.won && r.sec < 300, `${name}: wins in ${r.sec.toFixed(0)} s with ${r.hull} hull left, on try ${lives}`);
  await shot(page, `fox-won-${hands}-${ship}`);
  check(!errors.length, `${name}: no errors ${errors.join(' | ')}`);
  await context.close();
};
const loss = async (browser, url) => {
  const { page, context, errors } = await openGame(browser, url, { w: 844, h: 390, phone: true, seed: SEED, before: `localStorage.setItem('skyhenge-levels', '${HOME}')` });
  const lose = () =>
    page.evaluate(() => {
      for (let i = 0; i < 30; i++) game.tick(1 / 60);
      game.skiff.safe = 0;
      game.skiff.damage(9999, 1, 0);
      for (let i = 0; i < 400 && game.state !== 'SUMMARY'; i++) game.tick(1 / 60);
    });
  await page.evaluate(() => game.intoWood());
  // nothing hurts it before it has begun to play
  const early = await page.evaluate(() => {
    const was = game.fox.hp;
    for (let i = 0; i < 20; i++) (game.fox.hurt(game.fox.targets[0], 50, true), game.tick(1 / 60));
    return was - game.fox.hp;
  });
  check(early < 1000 / 3 / 2, `it can not be beaten before it has begun (${early.toFixed(0)} of 1000)`);
  await lose();
  check((await text(page, 'sHead')) === 'Skiff lost' && !(await page.isVisible('#carry')), 'a loss in the first part starts over');
  await page.evaluate(() => game.intoWood(1));
  await lose();
  check(/with 6 tails left/.test(await text(page, 'carry')), 'a loss after its first three tails can go on from there: ' + (await text(page, 'carry')));
  await shot(page, 'fox-lost');
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('Enter'); // the same as the button that is lit
  await run(page, 20);
  const s = await page.evaluate(() => ({ act: game.fox.act, left: game.fox.left, hull: game.skiff.hull === game.skiff.st.hull, on: game.state }));
  check(s.act === 1 && s.left === 2 && s.hull && s.on === 'PLAYING', `with those tails and a whole ship ${JSON.stringify(s)}`);
  // won that way it still wins the Shard, but no time
  await page.evaluate(() => {
    game.lands.foxwood.caught();
    for (let i = 0; i < 900 && game.state !== 'SUMMARY'; i++) game.tick(1 / 60);
  });
  const l = (await at(page)).levels;
  check(l.beaten.includes('foxwood'), 'a win from there counts');
  check(!errors.length, 'loss: no errors ' + errors.join(' | '));
  await context.close();
};

export default async ({ browser, url }) => {
  const wide = { w: 480, h: 270 };
  if (SHIPS) return Promise.all(SHIPS.map(k => fight(browser, url, 'keys', k, wide)));
  await Promise.all([whole(browser, url), loss(browser, url), fight(browser, url, 'thumbs', 'phantom', { w: 390, h: 660 }), fight(browser, url, 'pad', 'orrery', wide)]);
};
