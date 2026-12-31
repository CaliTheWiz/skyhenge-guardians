/* What a new save starts with, what beating the Void Titan wins, and Skyhenge as home: flying free, gongs, changing ships
   and the portals. With mouse and keys, thumbs and a controller. */
import { check, controller, fingers, hangar, homeward, menuHome, openGame, reopen, run, shot } from './lib.mjs';

const SHIPS = ['interceptor', 'vanguard', 'phantom', 'orrery', 'dragonfly', 'needle', 'shard'];
/** In front of what Skyhenge is begun again from at home, so far off and turned to it. */
const shard = (page, off) => page.evaluate(k => (({ at }) => [at.x, at.y, at.z + k, 0])(game.home.encore), off);
/** Puts the ship somewhere, looking along `yaw`. */
const place = (page, x, y, z, yaw = 0, speed = 0) =>
  page.evaluate(
    ([x, y, z, yaw, v]) => {
      const { skiff: s, rig, inp } = game;
      s.pos.set(x, y, z);
      s.yaw = rig.yaw = inp.yaw = yaw;
      rig.pitch = inp.pitch = 0;
      s.vel.set(-Math.sin(yaw) * v, 0, -Math.cos(yaw) * v);
      rig.snap = true;
    },
    [x, y, z, yaw, speed],
  );
/** What stands behind the start menu, and whether the ship is in the picture with the volcano's crater behind it. */
const behind = page =>
  page.evaluate(() => {
    const { world: w, home: h, rig, skiff: s } = game,
      cam = rig.cam,
      at = v => v.clone().project(cam),
      ship = at(s.view),
      crater = at(s.view.clone().set(0, 20, -17)),
      free = game.menu.view;
    return {
      calm: w.calmed,
      open: w.open,
      rings: w.rings.some(r => !r.gate && r.stone.visible),
      crystals: game.crystals.left,
      portals: h.root.visible,
      shining: h.doors.filter(d => d.sheet.open).length,
      // what begins Skyhenge again, in the picture and where the Sun Gate stands in a run
      again: (g => h.place.visible && h.encore.spot.visible && g.z < 1 && Math.abs(g.x) < 1 && Math.abs(g.y) < 1)(at(h.encore.at)),
      gate: w.gateway.visible,
      on: h.on,
      ship: Math.abs((ship.x * 0.5 + 0.5) * game.W - (free.left + free.width / 2)) < free.width / 4,
      crater: crater.z < 1 && Math.abs(crater.x) < 1 && Math.abs(crater.y) < 1,
    };
  });
const now = page =>
  page.evaluate(() => ({
    state: game.state,
    stage: game.stage,
    ship: game.ship,
    home: game.home.on,
    parked: game.home.stands.filter(s => s.hull && s.ship !== game.ship).map(s => s.ship),
    clock: document.getElementById('clock').textContent,
    walls: game.world.colliders.length,
    goal: document.getElementById('goal').textContent,
    launch: document.getElementById('launch').textContent,
    off: document.getElementById('launch').disabled,
    other: document.getElementById('over').hidden ? '' : document.getElementById('over').textContent,
    kept: Object.fromEntries(['run', 'best', 'ship', 'levels'].map(k => [k, localStorage.getItem('skyhenge-' + k)])),
  }));

const arriving = async ({ browser, url }) => {
  /* ---- behind the start menu ---- */
  for (const [name, w, h, phone] of [['desktop', 1280, 720], ['upright', 390, 844, true], ['sideways', 844, 390, true]]) {
    const { page, context, errors } = await openGame(browser, url, { w, h, phone, before: () => localStorage.setItem('skyhenge-levels', '{"all":true,"beaten":["skyhenge"]}') });
    const seen = [];
    for (const k of [-1, 0, 1]) {
      await page.evaluate(k => (game.rig.clock = Math.asin(k) / 0.16), k);
      await run(page, 30);
      seen.push(await behind(page));
    }
    check(seen.every(q => q.ship && q.crater), `${name}: the menu shows the ship with the volcano behind it, all through its sway`);
    const beast = await page.evaluate(() => {
      const at = game.keeper.pos.clone(),
        here = game.keeper.settled && game.keeper.mode === 'stand' && game.keeper.laid === 1 && game.keeper.pos.distanceTo({ x: 3, y: 9, z: 33 }) < 8;
      game.goHome();
      return here && game.keeper.settled && at.distanceTo(game.keeper.pos) < 1;
    });
    check(beast, `${name}: with the Dragon lying on the grass of the crater, where it still is when you fly home`);
    await page.evaluate(() => game.toTitle());
    check(seen.every(q => q.calm && q.open === 1 && !q.rings && !q.crystals && q.portals && q.shining && !q.gate && !q.on), `${name}: in the calm of home, with this save's portals`);
    check(seen.some(q => q.again), `${name}: and what begins Skyhenge again ` + seen.map(q => q.again));
    await shot(page, `home-menu-${name}`);
    await page.evaluate(() => game.start());
    await run(page, 5);
    const q = await behind(page).catch(() => page.evaluate(() => ({ calm: game.world.calmed, portals: game.home.root.visible, shining: game.home.doors.filter(d => d.sheet.open).length, crystals: game.crystals.left })));
    check(!q.calm && q.portals && !q.shining && q.crystals > 0, `${name}: and a run has its speed rings and crystals back, and its portals sealed`);
    await page.evaluate(() => (game.toTitle(), game.goHome()));
    await run(page, 5);
    check(await page.evaluate(() => game.home.on && game.world.calmed && game.home.stands.every(s => s.seat.visible)), `${name}: and home its ships`);
    check(!errors.length, `${name}: no errors ${errors}`);
    await context.close();
  }
  /* ---- the menu goes by the save that has come furthest ---- */
  {
    const { page, context } = await openGame(browser, url, {
      before: `localStorage.setItem('skyhenge-levels', '{"all":false,"beaten":[]}');localStorage.setItem('skyhenge-3-levels', '{"all":false,"beaten":["skyhenge","sandhenge"]}');localStorage.setItem('skyhenge-slot', '1')`,
    });
    await run(page, 5);
    // the ways into the desert and into Starhenge
    const far = await page.evaluate(() => [game.home.seen, game.home.doors.filter(d => d.sheet.open).length, game.progress.home, game.eclipse]);
    check(far[0] && far[1] === 2 && !far[2] && !far[3], 'with a new save in use the menu still shows how far another has come ' + far);
    await page.evaluate(() => game.start());
    await run(page, 5);
    check(await page.evaluate(() => game.home.doors.every(d => !d.sheet.open) && !game.home.place.visible && game.eclipse === 1 && !game.keeper.settled), 'and the run in it starts from nothing');
    await context.close();
  }
  /* ---- the light on the very first menu, which only a page that draws everything ahead of time could get wrong ---- */
  await Promise.all(
    [[1, '[]'], [0, '["skyhenge"]']].map(async ([dark, beaten]) => {
      const { page, context } = await openGame(browser, url, { w: 320, h: 180, sharp: true, tap: true, before: `localStorage.setItem('skyhenge-levels', '{"all":false,"beaten":${beaten}}')` });
      check((await page.evaluate(() => game.world.fog.color.r)) === dark, dark ? 'the game opens under the eclipse for a save without a home' : 'and in daylight once home is won');
      await context.close();
    }),
  );
  /* ---- a new save ---- */
  {
    const { page, context, errors } = await openGame(browser, url, {
      w: 960,
      h: 540,
      before: () => localStorage.getItem('skyhenge-levels') ?? localStorage.setItem('skyhenge-levels', '{"all":false,"beaten":[]}'),
    });
    await run(page, 5);
    const locks = () => page.evaluate(() => [...document.querySelectorAll('#ships .ship.locked:not([hidden])')].map(e => e.dataset.k));
    const bare = await behind(page);
    check(bare.calm && bare.portals && !bare.shining && !bare.again && bare.gate && !(await page.evaluate(() => game.keeper.settled)), 'the menu of a save without a home shows Skyhenge with every portal sealed');
    let s = await now(page);
    check(s.ship === 'interceptor' && !s.off && (await locks()).length === SHIPS.length - 2 && !(await locks()).includes('shard') && !(await page.evaluate(() => game.locker.has('interceptor'))), 'a new save has the Arrow and no skins');
    const said = async () => (await page.textContent('#goSay')) + (await page.textContent('#say'));
    await page.click('#ships [data-k="phantom"]');
    s = await now(page);
    check(s.off && !(await said()), 'a locked ship whose world is not there is only locked');
    await page.click('#ships [data-k="dragonfly"]');
    check(!(await said()), 'and so is one that can be won: nothing says how');
    await page.keyboard.press('Enter');
    await page.evaluate(() => (game.start(), game.goHome()));
    await run(page, 2);
    check((await now(page)).state === 'TITLE' && (await now(page)).kept.ship !== 'phantom', 'and it can not be flown or kept');
    await shot(page, 'home-locked');
    await page.keyboard.press('Digit1');
    await page.click('#launch');
    await run(page, 30);
    check((await now(page)).state === 'PLAYING', 'the Arrow flies');
    await page.keyboard.press('Escape');
    check((await page.isVisible('#quit')) && !(await page.evaluate(() => game.homeward.root.visible)), 'without a home no ring leads there');
    await page.click('#resume');
    // the Titan falls, and the run turns into home (more of that in ending.mjs)
    await page.evaluate(() => {
      game.win();
      for (let i = 0; i < 900; i++) game.tick(1 / 60);
    });
    s = await now(page);
    check(s.state === 'PLAYING' && s.stage === 'home' && !s.parked.length && s.kept.run === null, 'beating the Void Titan wins a home and no ship, and the seats of the ships still to be won are bare ' + s.parked);
    await shot(page, 'home-won');
    await page.evaluate(() => (game.progress.beat('sandhenge'), game.goHome()));
    await run(page, 30);
    s = await now(page);
    check(s.parked.join() === 'dragonfly', 'the next world won puts its own ship in its place: ' + s.parked);
    // the rest as in a save that had them
    await page.evaluate(ids => ((game.progress.won = { ...game.progress.won, had: ids.filter(k => k !== 'shard') }), game.progress.beat('sandhenge'), game.goHome()), SHIPS);
    await run(page, 30);
    s = await now(page);
    check(s.stage === 'home' && s.parked.length === SHIPS.length - 2 && !s.parked.includes('interceptor') && !s.parked.includes('shard'), 'with every ship won they are all in their places, and the one won off the way is still not shown');
    await page.keyboard.press('Escape');
    await page.click('#quit');
    await run(page, 2);
    check((await page.textContent('#goOnSay')) === 'Save 1, at home in Skyhenge', 'Continue on the main menu goes home');
    await hangar(page);
    s = await now(page);
    check(!(await locks()).length && !(await page.isVisible('#ships [data-k="shard"]')) && s.launch === 'Fly home' && !s.other, 'the menu then offers home and no other button, and every ship but that one, which it does not name');
    await reopen(page);
    await hangar(page);
    await run(page, 2);
    check((await now(page)).launch === 'Fly home' && (await page.evaluate(() => !game.locker.has('interceptor') && !game.locker.has('phantom'))), 'and so it does after the page is opened again, and the run won no skin in the Arrow, whose skin is won elsewhere');
    check(!errors.length, 'no errors' + errors);
    await context.close();
  }
};
const living = async ({ browser, url }) => {
  /* ---- home ---- */
  const { page, context, errors } = await openGame(browser, url, {
    w: 960,
    h: 540,
    before: () => {
      localStorage.setItem('skyhenge-levels', '{"all":true,"beaten":["skyhenge","foxwood"]}');
      localStorage.setItem('skyhenge-run', JSON.stringify({ map: 2, ship: 'vanguard', at: 'canyon', broken: [1], score: 500, left: 60, spent: 90, flow: 3 }));
    },
  });
  await run(page, 5);
  const before = await now(page);
  check(before.launch === 'Continue' && before.other === 'Fly home', 'with a run kept, home is the small button');
  await page.click('#over');
  await run(page, 60);
  let s = await now(page);
  check(s.stage === 'home' && !s.clock, 'no clock runs at home');
  check(await page.evaluate(() => ['clock', 'score'].every(i => document.getElementById(i).offsetHeight === 0)), 'and none is shown');
  const hurt = await page.evaluate(() => {
    const k = game.skiff;
    k.damage(9999, 1, 0);
    game.tick(1 / 60);
    return { hull: k.hull, of: k.st.hull, state: game.state };
  });
  check(hurt.hull === hurt.of && hurt.state === 'PLAYING', 'nothing hurts');
  // the ships lie side by side in the order they are won, clear of the stones, and the one you fly at is the one you get
  const fleet = await page.evaluate(() => {
    const h = game.home,
      at = h.stands.map(q => q.at),
      p = game.skiff.pos.clone();
    let other = 0,
      ways = 0;
    // in from in front, however slanted, level, from the height you come home at and from high over them
    for (const q of h.stands)
      for (const y of [q.at.y, 40, 70])
        for (let a = Math.PI / 2 - q.yaw - 0.8; a < Math.PI / 2 - q.yaw + 0.8; a += 0.1) {
          ways++;
          h.spent = null;
          h.calm = 0;
          for (let k = 0; k < 1.2; k += 0.008) {
            p.set(q.at.x + Math.cos(a) * 75 * (1 - k), y + (q.at.y - y) * k, q.at.z + Math.sin(a) * 75 * (1 - k));
            const got = h.boarding(p);
            if (!got) continue;
            if (got !== q.ship) other++;
            break;
          }
        }
    h.spent = null;
    h.calm = 0;
    return {
      order: h.stands.map(q => q.ship).join(),
      // seen from where you come in: how far round from the first each next one is
      round: at.slice(0, 6).map(p => Math.atan2(p.x + 2, 214 - p.z)),
      level: Math.max(...at.slice(0, 6).map(p => Math.abs(p.y - at[0].y))),
      step: at[6].y - at[0].y,
      room: game.home.stands.map(q => Math.round(q.seat.scale.x * 10) / 10),
      over: at[0].y - game.world.ground(at[0].x, at[0].z, 90),
      apart: Math.min(...at.flatMap((p, i) => at.slice(i + 1).map(q => p.distanceTo(q)))),
      hit: at.flatMap(p => [...game.world.colliders, ...game.world.trees].filter(c => !h.stands.some(q => q.post === c) && Math.hypot(c.x - p.x, c.z - p.z) < c.r + 7 && c.top > p.y - 5 && c.low < p.y + 8)).length,
      other: other / ways,
    };
  });
  check(
    fleet.order === 'interceptor,dragonfly,phantom,vanguard,orrery,needle,shard' && fleet.round.every((a, i) => !i || a > fleet.round[i - 1] + 0.03) && fleet.level < 0.5 && fleet.step > 3 && fleet.step < 8 && fleet.over < 12 && fleet.apart > 15 && !fleet.hit && fleet.other < 0.03,
    'the ships lie side by side in the order they are won, low over the ground and easy to pick from ' + JSON.stringify(fleet),
  );
  // every one can be reached at full speed along its own way from the foot of the fan, and flown on from, with nothing in the way
  const lanes = await page.evaluate(() => {
    const h = game.home,
      k = game.skiff,
      bad = [];
    for (const q of h.stands) {
      const nx = Math.sin(q.yaw),
        nz = Math.cos(q.yaw),
        was = game.ship === q.ship ? game.skinOn : game.ship;
      k.reset(q.at.x + nx * 62, q.at.z + nz * 62, q.yaw);
      k.pos.y = k.mark.y = q.at.y;
      k.yaw = game.inp.yaw = game.rig.yaw = q.yaw;
      game.inp.pitch = game.rig.pitch = 0;
      h.settle();
      let bump = 0,
        side = 0,
        got = false;
      game.keys.add('KeyW');
      for (let i = 0; i < 300; i++) {
        const v = k.vel.length();
        game.tick(1 / 60);
        got ||= (game.ship === q.ship ? game.skinOn : game.ship) !== was || h.spent === q;
        const deep = (k.pos.x - q.at.x) * -nx + (k.pos.z - q.at.z) * -nz;
        if (deep > 44) break; // past the old stones at the back
        side = Math.max(side, Math.abs((k.pos.x - q.at.x) * nz - (k.pos.z - q.at.z) * nx));
        if (v > 12 && k.vel.length() < v * 0.6) bump++;
      }
      game.keys.delete('KeyW');
      if (!got || bump || side > 3) bad.push([q.ship, got, bump, side.toFixed(1)].join(' '));
    }
    h.settle();
    return bad;
  });
  check(!lanes.length, 'each is flown into straight along its way, and on through the old stones behind ' + lanes);
  // the line at the top names the ship right in front of you, not one that stands behind it
  const named = await page.evaluate(() =>
    game.home.stands.filter(q => {
      const p = game.skiff.pos.clone(),
        d = p.clone().set(0, -0.12, -1).normalize();
      p.set(q.at.x, q.at.y + 1.5, q.at.z + 18);
      return game.home.sign(p, d)?.ship !== q.ship;
    }).map(q => q.ship).join(),
  );
  check(!named, 'the line at the top names the ship right in front of you ' + named);
  // gongs: guns, a bomb, and whole again
  const guns = [];
  for (const ship of SHIPS) {
    if ((await now(page)).ship !== ship) {
      const at = await page.evaluate(k => game.home.stands.find(q => q.ship === k).at.toArray(), ship);
      await place(page, at[0], at[1], at[2] + 9, 0, 30);
      // the stick is held: the Needle stops dead without it
      await page.keyboard.down('KeyW');
      await run(page, 30);
      await page.keyboard.up('KeyW');
      await run(page, 15);
    }
    s = await now(page);
    const seen = await page.evaluate(() => game.skiff.body.group.visible && game.skiff.body.group.parent === game.skiff.root);
    const drawn = await page.evaluate(() => game.skiff.root.children.filter(c => c.isGroup && c.visible).length);
    check(drawn === 1, `and only its own hull is drawn (${drawn})`);
    check(s.ship === ship && seen && s.parked.length === SHIPS.length - 1 && !s.parked.includes(ship) && s.kept.ship === ship, `flying through it takes the ${ship}`);
    const broke = await page.evaluate(() => {
      const g = game.home.gongs[1],
        k = game.skiff;
      for (const q of game.home.gongs) game.home.hang(q);
      let n = 0;
      game.mouse = true;
      while (g.alive && n++ < 240) {
        k.pos.set(g.pos.x, g.pos.y, g.pos.z + 34);
        k.vel.set(0, 0, 0);
        game.rig.yaw = game.inp.yaw = game.rig.pitch = game.inp.pitch = 0;
        game.tick(1 / 60);
      }
      game.mouse = false;
      return g.alive ? 0 : n;
    });
    if (!broke) guns.push(ship);
    // and wake the stone fliers, whichever of them it goes for
    const slept = await page.evaluate(() => {
      const { flock } = game.home,
        k = game.skiff,
        out = [];
      for (const { mark: g } of flock.sleepers) {
        const a = Math.atan2(g.pos.x - flock.at.x, g.pos.z - flock.at.z);
        flock.wake();
        let n = 0;
        game.mouse = true;
        while (flock.state === 'asleep' && n++ < 300) {
          k.pos.set(g.pos.x + Math.sin(a) * 34, g.pos.y, g.pos.z + Math.cos(a) * 34);
          k.vel.set(0, 0, 0);
          game.rig.yaw = game.inp.yaw = a;
          game.rig.pitch = game.inp.pitch = 0;
          game.tick(1 / 60);
        }
        game.mouse = false;
        if (flock.state === 'asleep') out.push(g.pos.y | 0);
      }
      flock.wake();
      return out;
    });
    if (slept.length) guns.push(`${ship} at the stone fliers ${slept}`);
  }
  check(!guns.length, 'every ship can break a gong and wake the stone fliers with its gun ' + guns);
  const bombed = await page.evaluate(() => {
    const g = game.home.gongs.at(-1);
    for (const q of game.home.gongs) game.home.hang(q);
    game.blastHit(g, true, g.pos, 0, 0);
    const once = g.alive;
    game.blastHit(g, true, g.pos, 0, 4);
    const gone = !g.alive;
    for (let i = 0; i < 330; i++) game.tick(1 / 60);
    return { once, gone, back: g.alive && g.hp === g.full };
  });
  check(bombed.once && bombed.gone && bombed.back, 'the great gong takes bombs, and grows back ' + JSON.stringify(bombed));
  await place(page, 200, 60, -178, Math.PI / 2);
  await run(page, 20);
  await page.keyboard.press('KeyT');
  check(await page.evaluate(() => game.home.gongs.some(g => g.pos === game.face.at)), 'T turns to a gong');
  // the view in each ring is painted once, in the first moments at home, and none comes out blank or like another. The one in the
  // way into the wood, which comes last, is painted only when somebody is about to see it
  check(await page.evaluate(() => !game.home.portals.book.todo.includes('wood')), 'the view of the wood is left until it is wanted');
  await page.evaluate(() => game.home.stray.crack.ready());
  for (let i = 0; i < 400; i++) {
    if (!(await page.evaluate(() => (game.tick(1 / 60), game.home.portals.book.todo.length)))) break;
    await new Promise(r => setTimeout(r, 20));
  }
  const views = await page.evaluate(() => {
    const { renderer: r, home } = game,
      { page, size } = home.portals.book,
      gl = r.getContext(),
      fb = gl.createFramebuffer(),
      px = new Uint8Array(size * size * 4),
      tell = [];
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    for (let i = 0; i < home.portals.sheets.length; i++) {
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, r.properties.get(page.texture).__webglTexture, 0, i);
      gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const sum = [0, 0, 0],
        near = [255, 0];
      let low = 255,
        high = 0;
      for (let k = 0; k < px.length; k += 4) {
        for (let c = 0; c < 3; c++) sum[c] += px[k + c];
        low = Math.min(low, px[k + 1]);
        high = Math.max(high, px[k + 1]);
        near[0] = Math.min(near[0], px[k + 3]);
        near[1] = Math.max(near[1], px[k + 3]);
      }
      tell.push({ mean: sum.map(v => v / size / size), range: high - low, depth: near[1] - near[0] });
    }
    gl.deleteFramebuffer(fb);
    r.resetState();
    return tell;
  });
  check(views.length === 8 && views.every(v => v.range > 90 && v.depth > 60), 'every portal, and the ring that leads home, has a view behind it, with depth: ' + JSON.stringify(views.map(v => [v.range, v.depth])));
  check(views.every((v, i) => views.every((q, k) => k <= i || Math.hypot(...v.mean.map((c, j) => c - q.mean[j])) > 12)), 'and no two are alike: ' + views.map(v => v.mean.map(Math.round)).join(' / '));
  // the portals: which are open and which are sealed can be told by looking at them
  const looks = await page.evaluate(() => {
    game.tick(1 / 60);
    return game.home.doors.map(d => ({ open: d.open, held: !!d.seal.bonds?.crystals.visible, glow: d.seal.glow.visible, runes: Math.min(...d.lights.map(p => Math.max(...p.tint.toArray()))) }));
  });
  check(looks.some(d => d.open) && looks.some(d => !d.open) && looks.every(d => d.held === !d.open && d.glow === d.open && (d.open ? d.runes > 1 : d.runes < 0.1)), 'an open portal shines and its runes are lit; a sealed one is in irons and grown over with crystals, and every light on it is out ' + JSON.stringify(looks));
  const door = i => page.evaluate(n => (d => [d.at.x + d.nx * 24 * d.size, d.at.y, d.at.z + d.nz * 24 * d.size, Math.atan2(d.nx, d.nz)])(game.home.doors[n]), i);
  for (const i of [1, 2, 3, 4, 5]) {
    await place(page, ...(await door(i)), 60);
    let near = '';
    await run(page, 3);
    near = (await now(page)).goal;
    await page.keyboard.down('KeyW');
    await run(page, 70);
    await page.keyboard.up('KeyW');
    const side = await page.evaluate(n => (d => (game.skiff.pos.x - d.at.x) * d.nx + (game.skiff.pos.z - d.at.z) * d.nz)(game.home.doors[n]), i);
    check(side > 0 && (await now(page)).stage === 'home' && /not open yet|Win every world/i.test(near), `shut portal ${i} turns you back: "${near}"`);
  }
  // the ways in, from the front and from behind: no stone, column or tree stands between you and a portal
  const barred = await page.evaluate(() =>
    game.home.doors.flatMap((d, i) =>
      [...game.world.colliders.filter(c => !game.home.posts.includes(c) && !game.home.feet.includes(c)), ...game.world.trees]
        .filter(c => {
          const dx = c.x - d.x,
            dz = c.z - d.z,
            side = Math.abs(dx * d.nx + dz * d.nz),
            across = Math.abs(dx * d.nz - dz * d.nx);
          return side < 50 * d.size && across < 17 * d.size + c.r && c.top > d.y - 12 * d.size && c.low < d.y + 19 * d.size;
        })
        .map(c => `${i}: ${(c.x - d.x).toFixed(0)},${(c.z - d.z).toFixed(0)}`),
    ),
  );
  barred.push(...(await page.evaluate(() => {
    const p = game.bay.pickups;
    return [...p.barrels.filter(b => b.alive), ...p.shells.filter(s => s.hp > 0), ...p.charges.filter(c => c.root.visible)].filter(c => game.home.idle(c.p)).map(c => c.p.toArray().map(Math.round));
  })));
  check(!barred.length, 'nothing stands in the way of a portal ' + barred);
  // some islands have taken on the look of the world behind their ring. The void has all of that while the ring is sealed, and burns off outward
  const ground = await page.evaluate(() => {
    const { growth, seals } = game.home;
    return growth.list.map(p => {
      const { rim } = game.world.islands.find(isl => isl.seep === p.seep),
        [long, wide] = p.seep.reach,
        look = () => ({ void: p.crystals.map(c => c.parts.every(o => o.visible)), life: p.own.map(c => Math.min(...c.parts.map(o => o.data.aLife[0]))) }),
        was = p.seal.open,
        wait = s => { for (let t = 0; t < s; t += 1 / 60) (seals.update(1 / 60), growth.update(1 / 60)); return look(); };
      seals.set(p.seal, false);
      const sealed = wait(0.1);
      seals.set(p.seal, true);
      const open = wait(0.02);
      seals.release(p.seal, 0.2);
      const before = wait(0.3);
      while (!p.seal.open) wait(0.02);
      const burning = wait(1.5),
        after = wait(4),
        // and the other way, while a ring is only now being sealed
        { soak } = p.seal,
        soaked = k => ((p.seal.soak = k), wait(0.02));
      seals.set(p.seal, false);
      const [dry, half, whole] = [0, 0.5, 1].map(soaked);
      p.seal.soak = soak;
      seals.set(p.seal, was);
      growth.update(0);
      return {
        // the last of it ends a little past `reach`
        share: (Math.PI * long * wide * 1.12) / (rim.slice(1).reduce((n, r) => n + r * r, 0) * (Math.PI / (rim.length - 1))),
        dead: [sealed, before, whole].every(q => q.void.every(v => v) && q.life.every(k => k === 0)),
        alive: [open, after, dry].every(q => !q.void.some(v => v) && q.life.every(k => k === 1)),
        // near the ring first
        spreads: burning.void.some(v => v) && burning.void.some(v => !v) && Math.max(...p.crystals.filter((c, i) => !burning.void[i]).map(c => c.q)) < Math.min(...p.crystals.filter((c, i) => burning.void[i]).map(c => c.q)),
        soaks: half.void.some(v => v) && half.void.some(v => !v) && Math.max(...p.crystals.filter((c, i) => half.void[i]).map(c => c.q)) < Math.min(...p.crystals.filter((c, i) => !half.void[i]).map(c => c.q)),
      };
    });
  });
  check(ground.length && ground.every(g => g.share < 0.5), 'a world has come through onto half of its island at the most: ' + ground.map(g => g.share.toFixed(2)));
  check(ground.every(g => g.dead && g.alive && g.spreads && g.soaks), 'the void has all of that while the ring is sealed; it soaks in and burns off from the ring outward, and what grows there dies and comes to life ' + JSON.stringify(ground));
  const climb = await page.evaluate(() => game.home.doors.map(d => Math.round(d.y)));
  check(climb.every((y, i) => !i || y > climb[i - 1]), 'each portal stands higher than the one before: ' + climb);
  // home is quiet: what a run needs is out of sight here, and what can't be seen can't be flown into, ridden or won either
  const quiet = await page.evaluate(() => {
    const w = game.world,
      s = game.skiff,
      seen = o => !!o && o.visible;
    let hit = '';
    for (const r of w.rings.filter(r => !r.gate).slice(0, 12)) {
      s.pos.set(r.x + r.nx * 3, r.y, r.z + r.nz * 3);
      s.vel.set(-r.nx * 40, 0, -r.nz * 40);
      const score = game.score;
      for (let i = 0; i < 12; i++) game.tick(1 / 60);
      if (game.score !== score) hit += ' ring';
    }
    return {
      seen: w.rings.filter(r => !r.gate && [r.stone, r.glow, r.disc].some(seen)).length + w.gates.filter(g => seen(g.ring) || seen(g.rot)).length + w.airways.loose.seen.filter(seen).length,
      // the vents still blow, faintly to look at, and none of them stands between where you come in and a portal, or rises over the crater
      wind: [w.draftAt(w.drafts[0].x, 14, w.drafts[0].z), ...w.drafts.slice(1).map(d => w.draftAt(d.x, 60, d.z))].map(k => +k.toFixed(1)).join(),
      // a ship let go of over the way to the ships' island is still there three seconds on
      hover: (() => {
        const s = game.skiff,
          v = w.drafts[1],
          y = game.home.stands[2].at.y;
        s.reset(v.x, v.z, game.home.stands[2].yaw);
        s.pos.y = s.mark.y = y;
        for (let i = 0; i < 180; i++) game.tick(1 / 60);
        return Math.abs(s.pos.y - y);
      })(),
      faint: w.draftU.value,
      tip: w.draftTip.value,
      inWay: w.drafts.slice(1).filter(v => game.home.doors.some(d => {
        const at = (x, z) => Math.atan2(x + 2, 224 - z),
          far = (x, z) => Math.hypot(x + 2, z - 224);
        return far(v.x, v.z) < far(d.x, d.z) && Math.abs(at(v.x, v.z) - at(d.x, d.z)) < (21 * d.size) / far(d.x, d.z) + (v.r * 1.1) / far(v.x, v.z);
      })).length,
      // the water, by the island it runs from, and how much of it is in line with a portal from where you come in
      falls: w.water.list.map(f => w.islands.indexOf(f.isl)).sort((a, b) => a - b).join(),
      wet: w.water.list.filter(f => game.home.doors.some(d => {
        const at = (x, z) => Math.atan2(x + 2, 224 - z),
          far = (x, z) => Math.hypot(x + 2, z - 224);
        // its top, as high as you see it, against the foot of the ring
        const over = (f.isl.base - 45) / far(f.x, f.z) > (d.y - 21 * d.size - 45) / far(d.x, d.z);
        return over && far(f.x, f.z) < far(d.x, d.z) && Math.abs(at(f.x, f.z) - at(d.x, d.z)) < (21 * d.size) / far(d.x, d.z);
      })).length,
      // islands whose stones have their light
      runes: (() => {
        let lit = 0;
        game.draw();
        w.scene.traverse(m => {
          if (m.isBatchedMesh && m.material === w.glyphMat) lit = Math.max(lit, m.instanceCount);
        });
        return lit;
      })(),
      // old stones stand on the islands to the sides,
      ruins: [2, 3, 4, 5, 6, 7, 8].filter(i => w.colliders.some(c => Math.hypot(c.x - w.islands[i].x, c.z - w.islands[i].z) < w.islands[i].R && c.low > w.islands[i].base - 8)).length,
      hit,
    };
  });
  // and a run finds the map just as it was
  const back = await page.evaluate(() => {
    const w = game.world,
      tell = () =>
        JSON.stringify([
          w.colliders.map(c => [c.x, c.z, c.r, c.low]),
          w.trees.map(c => [c.x, c.z, c.r]),
          w.rings.map(r => [r.stone, r.glow, r.disc].map(p => !p || p.visible)),
          w.gates.map(g => [g.ring, g.rot].map(p => !p || p.visible)),
          w.airways.loose.seen.map(m => m.visible),
          w.airways.loose.hits.map(h => h.c.top),
          w.water.list.map(f => [f.x, f.z]),
          w.drafts.map(d => w.draftAt(d.x, 60, d.z)),
          w.islands.map(o => [w.ground(o.x, o.z, o.base + 40), w.solid(o.x, o.base - 3, o.z)]),
        ]),
      home = game.home;
    home.close();
    const first = tell(),
      falls = w.falls.length > 5 && w.water.list.length === w.falls.length && w.airways.loose.seen.every(m => m.visible) && !w.calmed;
    game.goHome();
    const here = tell();
    home.close();
    const again = tell();
    game.goHome();
    game.goHome();
    home.close();
    const twice = tell();
    game.goHome();
    return falls && first !== here && first === again && first === twice;
  });
  check(back, 'and a run finds all of it back in its place');
  check(quiet.wind === '0,0,1,1,1,1' && quiet.hover < 1 && quiet.faint < 0.7 && quiet.tip === 1 && !quiet.inWay, 'the vents blow at home, faint, right up to their last wisps, clear of the way to every portal, and low in front of the ships ' + JSON.stringify([quiet.wind, quiet.hover, quiet.faint, quiet.tip, quiet.inWay]));
  check(!quiet.seen && !quiet.hit, 'home puts away the rings, gates and hanging rocks, for the eye and for the ship ' + JSON.stringify(quiet));
  check(quiet.falls === '1,2,3,4,5,6,7,8,10,12,16,18' && !quiet.wet && quiet.ruins === 7 && quiet.runes > 8, 'and keeps the rest of the place: its water, clear of the portals, and its old stones ' + JSON.stringify(quiet));
  // the Dragon you freed lives as it likes: a whole day of it, with nobody near, and then with you
  const day = await page.evaluate(() => {
    game.goHome();
    const k = game.keeper,
      s = game.skiff,
      full = s.hull,
      did = new Set(),
      was = k.pos.clone(),
      rung = new Set();
    // out by the edge, where there is nothing for it to come to
    s.pos.set(-262, 92, -120);
    s.settle();
    s.mark.copy(s.pos);
    let t = 0,
      harm = 0,
      rock = [],
      jump = 0,
      still = 0,
      idle = 0,
      hour = 0,
      glide = 0;
    const wing = { up: -9, down: 9, glides: 0, longest: 0, shoved: [99, -99] };
    while (t < 900 && !(did.has('up:cross') && k.day.now === 'soar' && hour > 1)) {
      t += 1 / 60;
      k.update(1 / 60, s, game, false);
      const now = `${k.day.now}:${k.mode}`;
      if (!did.has(now)) did.add(now);
      if (k.day.now === 'soar') hour += 1 / 60;
      if (k.targets.some(q => q.alive) || k.move) harm++;
      const { bob, gliding, drive } = k.body;
      if (k.mode === 'cross' && k.modeT > 2) {
        wing.up = Math.max(wing.up, bob.y);
        wing.down = Math.min(wing.down, bob.y);
        if (gliding && !glide) wing.glides++;
        wing.longest = Math.max(wing.longest, (glide = gliding ? glide + 1 / 60 : 0));
        wing.shoved = [Math.min(wing.shoved[0], drive), Math.max(wing.shoved[1], drive)];
      }
      if (k.pos.y > -24 && k.mode === 'cross' && k.day.room(k.pos.x, k.pos.y + bob.y, k.pos.z) < 3) rock.push(`${k.day.now} ${k.pos.toArray().map(Math.round)}`);
      // it swims out of sight, and only there may it be somewhere else at once
      if (k.mode !== 'rise') jump = Math.max(jump, k.pos.distanceTo(was) * 60);
      idle = k.mode === 'stand' || k.mode === 'under' || k.mode === 'hold' ? 0 : k.pos.distanceTo(was) * 60 < 0.2 ? idle + 1 / 60 : 0;
      still = Math.max(still, idle);
      was.copy(k.pos);
      if (k.rang) rung.add('gongs');
    }
    return { did: [...did].sort().join(' '), t: Math.round(t), harm, rock: rock.filter((_, i) => i % 9 === 0), jump: Math.round(jump), still, hurt: full - s.hull, wing };
  });
  const does = q => day.did.includes(q);
  check(['soar:cross', 'rest:stand', 'down:cross', 'bathe:dive', 'bathe:hold', 'sleep:stand', 'watch:stand', 'up:cross'].every(does) && /(stoke|light|look):hold|chime:cross/.test(day.did), 'the freed Dragon has a day: it circles, rests, dives, bathes, sleeps, keeps watch and comes back up ' + JSON.stringify(day));
  check(day.wing.up - day.wing.down > 6 && day.wing.up < 7 && day.wing.down > -7 && day.wing.glides > 3 && day.wing.longest < 8 && day.wing.shoved[0] < -0.8 && day.wing.shoved[1] > 0.8, 'its wings carry it: every stroke throws it up and on, and it glides only between them ' + JSON.stringify(day.wing));
  check(!day.harm && !day.hurt && !day.rock.length && day.jump < 170 && day.still < 2, 'without harm to anyone, a way through rock, or a moment stuck');
  const seen = await page.evaluate(() => {
    const k = game.keeper,
      s = game.skiff,
      out = {},
      go = (n, f) => {
        for (let i = 0; i < n; i++) {
          f?.(i);
          game.tick(1 / 60);
        }
      },
      off = e => {
        k.day.now = e;
        k.set(e);
      },
      till = (f, n = 3000) => {
        for (let i = 0; i < n; i++) {
          s.vel.set(0, 0, 0);
          game.tick(1 / 60);
          if (f()) return true;
        }
        return false;
      };
    // each thing it sees to
    game.goHome();
    for (const e of ['stoke', 'light', 'look']) {
      if (k.mode === 'hold') k.to('cross');
      off(e);
      out[e] = till(() => k.mode === 'hold' && k.jet.live === (e !== 'look') && k.modeT > 3);
      if (e === 'look') continue;
      // its head bobs a little under the stream: what counts is where that goes on the whole
      out[e + 'Aim'] = 0;
      go(60, () => (s.vel.set(0, 0, 0), (out[e + 'Aim'] += k.face.angleTo(k.toward.clone().sub(k.mouth)) / 60)));
    }
    out.fed = false;
    off('chime');
    out.chime = till(() => k.rang) && game.home.gongs.some(g => Math.abs(g.spin) > 1);
    // it falls in with a ship that comes up to it, and rolls when that does: on a way through open sky, because where the
    // map ends it has to turn round and leaves you
    game.goHome();
    k.top = null;
    k.waits = false;
    k.to('cross');
    k.pos.set(-90, 74, 100);
    off('soar');
    go(60, () => s.vel.set(0, 0, 0));
    k.shy = 0;
    const a = 1.4;
    s.pos.set(k.pos.x - Math.sin(a) * 60, k.pos.y, k.pos.z - Math.cos(a) * 60);
    s.yaw = game.inp.yaw = game.rig.yaw = a + Math.PI;
    s.vel.set(Math.sin(a), 0, Math.cos(a)).multiplyScalar(28);
    game.keys.add('KeyW');
    let ahead = 0;
    go(360, i => i > 180 && k.mode === 'beside' && k.pos.distanceTo(s.pos) < 130 && ahead++);
    out.beside = k.mode;
    out.ahead = ahead;
    out.says = game.homeSign();
    s.rollT = 0.6;
    go(20);
    out.twirl = k.twirl;
    game.keys.clear();
    go(60 * 30);
    out.after = k.mode;
    game.draw();
    game.start();
    out.run = k.phase;
    game.goHome();
    return out;
  });
  check(seen.stoke && seen.light && seen.look && seen.chime && seen.stokeAim < 0.3 && seen.lightAim < 0.3, 'it feeds the volcano, lights a portal, looks over the ships and rings the gongs ' + JSON.stringify(seen));
  check(seen.beside === 'beside' && seen.ahead > 120 && seen.twirl > 0 && seen.after !== 'beside' && seen.run === 'off', 'it flies with a ship that comes up to it, rolls when that rolls, and goes its own way again');
  check(!/Dragon/.test(seen.says), 'and no line at the top says what you can see it doing: "' + seen.says + '"');
  // you come home to it on the grass: it gets up, roars, flies off across in front of you, and its day begins
  const wall = page.viewportSize();
  for (const [w, h] of [[390, 844], [844, 390]]) {
    await page.setViewportSize({ width: w, height: h });
    const hail = await page.evaluate(() => {
      game.resize?.();
      game.goHome();
      const k = game.keeper,
        v = k.pos.clone(),
        r = { down: 0, roars: 0, off: 0, left: 0, near: 99, deep: 0, seen: 0, n: 0, close: 999, rock: 99 },
        roar = game.audio.roar;
      game.audio.roar = () => r.roars++;
      k.day.room(0, 200, 0);
      for (let i = 0; i < 60 * 12; i++) {
        game.tick(1 / 60);
        if (k.mode === 'stand') r.down = i / 60;
        else r.off ||= i / 60;
        for (const { position: p } of k.body.bones) r.near = Math.min(r.near, k.day.clear(p.x, p.y, p.z, 30), p.y > 4 ? game.world.peak.gap(p.x, p.y, p.z) : 30);
        if (k.mode === 'stand') for (const l of k.body.legs) if (l.step >= 1) r.deep = Math.max(r.deep, Math.abs(l.sole - (k.body.bones[l.joints[l.fore ? 2 : 3]].position.y - k.under(l.foot.x, l.foot.z))));
        if (k.mode === 'cross' && k.modeT > 1.5) r.rock = Math.min(r.rock, k.day.room(k.pos.x, k.pos.y, k.pos.z));
        r.close = Math.min(r.close, k.near);
        if (i > 60 && i < 60 * 10) {
          game.camera.updateMatrixWorld();
          r.n++;
          // any of its trunk or its head
          if ([k.pos, k.k.hipsAt, k.mouth].some(p => (v.copy(p).project(game.camera), v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1))) r.seen++;
        }
        if (k.pos.x > 30) r.left ||= i / 60;
      }
      game.audio.roar = roar;
      for (const q in r) r[q] = +r[q].toFixed(1);
      return { ...r, now: k.day.now, w: innerWidth };
    });
    check(hail.down > 3 && hail.off < 6 && hail.roars === 1 && hail.left > hail.off && hail.seen / hail.n > 0.8, `${w}x${h}: you come home to the Dragon on the grass; it gets up, roars, flies off and crosses in front of you ` + JSON.stringify(hail));
    // chance has a part in where it steps: over 45 tries a sole went 1.5 to 2 m under as it landed, and it came by a stone 0.2 to 7 m clear
    check(hail.near > 0 && hail.deep < 2.3 && hail.rock > 8 && hail.close > 40, 'its feet on the ground, its wings clear of the stones and the rim, and not into you ' + JSON.stringify(hail));
  }
  await page.setViewportSize(wall);
  // it comes down on its feet, lies like an animal, and gets up again: in the crater, and on a rock in the lava
  const lain = await page.evaluate(() => {
    const k = game.keeper,
      s = game.skiff,
      out = [];
    game.goHome();
    s.pos.set(-262, 92, -120);
    const at = s.pos.clone(),
      step = f => {
        for (let i = 0; i < 6000; i++) {
          s.pos.copy(at);
          s.mark.copy(at);
          s.vel.set(0, 0, 0);
          k.update(1 / 60, s, game, false);
          if (f()) return true;
        }
        return false;
      };
    for (const e of [0, 'sleep']) {
      if (e === 'sleep') {
        at.y = -60;
        k.settle();
        k.top = null;
        k.waits = false;
        k.to('cross');
        k.lay(65, -76, 162, 0.3, 0, 1);
        k.speed = 30;
        k.site = { kind: 'air' };
        k.day.hour = 8;
        k.onward(s);
      } else {
        k.settle();
        k.top = null;
        k.waits = false;
        k.to('cross');
        k.lay(-130, 90, 150, 1, 0, 0.3);
        k.speed = 30;
        k.set('rest');
        k.day.now = 'rest';
      }
      const b = k.body,
        r = { e, deep: 0, near: 99, wide: 99, back: 99, low: 99, lay: 0, first: '' },
        stones = k.day.tall.filter(c => c.r < 17);
      r.down = step(() => k.mode === 'land' || k.mode === 'stand');
      r.up = step(() => {
        const x = Math.sin(k.stance),
          z = Math.cos(k.stance),
          over = p => p.y - k.under(p.x, p.z),
          tall = k.day.tall;
        for (const l of b.legs) {
          const foot = b.bones[l.joints[l.fore ? 2 : 3]].position;
          r.deep = Math.max(r.deep, l.sole - over(foot));
          if (!r.first && l.on > 0.9) r.first = l.fore ? 'fore' : 'hind';
        }
        k.day.tall = stones;
        if (k.top?.c.top > -40) for (const { position: p } of b.bones) r.near = Math.min(r.near, k.day.clear(p.x, p.y, p.z, 30));
        k.day.tall = tall;
        r.lay = Math.max(r.lay, k.k.nap);
        if (k.k.nap > 0.98) {
          for (const l of b.legs) {
            const [hip, , c, d] = l.joints.map(j => b.bones[j].position),
              foot = l.fore ? c : d,
              dx = foot.x - k.mid.x,
              dz = foot.z - k.mid.z;
            // each foot on its own side, clear of the belly, and the back ones not far from under their hips
            r.wide = Math.min(r.wide, (dx * z - dz * x) * l.side);
            if (!l.fore) r.back = Math.min(r.back, 8 - Math.hypot(foot.x - hip.x, foot.z - hip.z));
          }
          r.low = Math.min(r.low, over(k.pos), over(k.k.hipsAt));
        }
        return k.mode !== 'land' && k.mode !== 'stand' && k.mode !== 'spring';
      });
      for (const q of ['deep', 'near', 'wide', 'back', 'low', 'lay']) r[q] = +r[q].toFixed(1);
      out.push(r);
    }
    game.goHome();
    return out;
  });
  check(lain.every(r => r.down && r.up && r.first === 'hind' && r.deep < 2.3 && r.near > 0), 'the Dragon comes down on its back feet first, with no foot in the ground and clear of the old stones ' + JSON.stringify(lain));
  check(lain.every(r => r.lay > 0.9 && r.wide > 4 && r.back > 0 && r.low > 7), 'and lies with its legs folded under it, each on its own side, and its belly on the ground');
  // it never comes down on the island you arrive over, and with you behind it, it keeps its head to one side
  const shy = await page.evaluate(() => {
    const k = game.keeper,
      s = game.skiff,
      turn = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b)),
      yours = game.world.islands[1],
      out = { apart: Math.min(...k.day.ledges.map(t => Math.hypot(t.c.x - yours.x, t.c.z - yours.z) - 36)) };
    game.goHome();
    for (const [i, top] of k.day.ledges.entries()) {
      k.settle();
      k.waits = false;
      const [, , yaw, curl] = [[8, 25, -0.5, -0.7]][i];
      k.top = top;
      k.mid.set(top.c.x, top.c.top, top.c.z);
      k.stance = yaw;
      k.curl = curl;
      k.lay(top.c.x + Math.sin(yaw) * 8, top.c.top + 9, top.c.z + Math.cos(yaw) * 8, Math.sin(yaw), 0, Math.cos(yaw));
      k.k.foot = 1;
      k.land();
      const r = (out[i] = { swings: 0, wide: 0, near: 99, rock: 99 });
      let ref = null,
        dir = 0;
      for (let f = 0; f < 720; f++) {
        const a = yaw + Math.PI + 0.3 * Math.sin(f / 45);
        s.pos.set(k.mid.x + Math.sin(a) * 45, k.mid.y + 16, k.mid.z + Math.cos(a) * 45);
        s.vel.set(0, 0, 0);
        k.lazed = 0;
        game.tick(1 / 60);
        if (f < 240) continue; // it has seen you by then
        const y = turn(Math.atan2(k.face.x, k.face.z), k.stance);
        r.wide = Math.max(r.wide, Math.abs(y));
        ref ??= y;
        if (dir * (y - ref) > 0) ref = y;
        else if (Math.abs(y - ref) > 0.25) ((dir = Math.sign(y - ref)), (ref = y), r.swings++);
        const h = k.mouth;
        r.near = Math.min(r.near, k.day.clear(h.x, h.y, h.z, 30));
        r.rock = Math.min(r.rock, game.world.peak.gap(h.x, h.y, h.z));
      }
    }
    game.goHome();
    return out;
  });
  check(shy.apart > 30 && [0].every(i => shy[i].swings < 2 && shy[i].wide < 1.9), 'the Dragon never lands where you arrive, and does not swing its head about with you behind it ' + JSON.stringify(shy));
  // out of the wind, every ship still gets up to the highest portal quickly
  const up = await page.evaluate(ships =>
    ships.map(ship => {
      game.goHome();
      game.pick(ship, true);
      const s = game.skiff,
        d = game.home.doors.at(-1),
        v = s.pos.clone();
      game.keys.add('KeyW');
      let n = 0;
      for (; n < 1500; n++) {
        v.set(d.x - s.pos.x, d.y - s.pos.y, d.z - s.pos.z);
        const far = v.length();
        if (far < 24) break;
        game.inp.yaw = game.rig.yaw = Math.atan2(-v.x, -v.z);
        game.inp.pitch = game.rig.pitch = Math.asin(v.y / far);
        game.tick(1 / 60);
      }
      game.keys.clear();
      return Math.round(n / 6) / 10;
    }), SHIPS);
  check(up.every(t => t < 18), 'every ship climbs to the highest portal by itself, in seconds: ' + up);
  await page.evaluate(() => (game.goHome(), game.pick('vanguard', true)));
  await page.keyboard.press('Escape');
  check(/dark crystal/.test(await page.textContent('#pauseSay')) && !(await page.isVisible('#again1')) && (await page.textContent('#quit')) === 'Main menu', 'the pause menu knows you are home');
  await shot(page, 'home-paused');
  await page.click('#resume');
  await page.keyboard.press('KeyR');
  await run(page, 2);
  check((await page.evaluate(() => game.skiff.pos.z)) > 170 && (await now(page)).stage === 'home', 'R goes back to where you came in');
  s = await now(page);
  check(s.kept.run === before.kept.run, 'the kept run is left alone');
  await page.evaluate(() => (game.locker.wear('orrery', 'relic'), game.goHome()));
  await run(page, 20);
  check(await page.evaluate(() => (h => h && h === game.skiff.hullOf('orrery', 'relic') && h.group.visible)(game.home.stands.find(q => q.ship === 'orrery').hull)), 'a parked ship wears its skin');
  const outside = await page.evaluate(() =>
    ['sandhenge', 'starhenge', 'icehenge', 'end', 'nowhere'].map(id => {
      game.start();
      game.level = id;
      game.goHome();
      for (let i = 0; i < 20; i++) game.tick(1 / 60);
      const d = game.home.doors.find(q => q.id === id),
        p = game.skiff.pos;
      return d ? (p.x - d.x) * d.nx + (p.z - d.z) * d.nz > 10 * d.size && p.distanceTo(d.at) < 45 && game.rig.sight().dot({ x: d.nx, y: 0, z: d.nz }) > 0.9 : p.z > 170;
    }),
  );
  check(outside.every(Boolean), 'home from a world is out of its portal, looking away from it ' + outside);
  await page.evaluate(() => game.goHome());
  // what begins Skyhenge again is in the picture where you come in, in the Sun Gate's place, and waits to be flown up to
  await page.evaluate(() => game.goHome());
  await run(page, 120);
  const first = [await behind(page), await now(page)];
  check(first[0].again && !first[0].gate && first[1].stage === 'home', 'the shard is there to see as you come home, with no gate, and does nothing by itself');
  check(
    await page.evaluate(() => {
      // nothing to run into is left of the gate: only the four stones round the shard
      const { at, posts } = game.home.encore,
        w = game.world;
      return w.hoops.length === 6 && !w.hoops.some(h => h.z === at.z) && !w.colliders.some(c => !posts.includes(c) && Math.abs(c.z - at.z) < 4 && Math.abs(c.x) < 30) && posts.every(p => w.colliders.includes(p));
    }),
    'and what is not there any more can not be flown into',
  );
  await place(page, ...(await shard(page, 62)), 40);
  await run(page, 2);
  const sign = (await now(page)).goal;
  await page.keyboard.down('KeyW');
  const asks = () => page.evaluate(() => document.getElementById('offer').classList.contains('on') && game.state === 'PAUSED' && game.stage === 'home');
  for (let i = 0; i < 12 && !(await asks()); i++) await run(page, 10);
  await page.keyboard.up('KeyW');
  const say = await page.evaluate(() => [game.eclipse, document.activeElement.id, ...['offerHead', 'offerSay', 'offerYes'].map(id => document.getElementById(id).textContent)]);
  check((await asks()) && say.join() === '0,offerYes,Skyhenge,Go on with the run you left?,Go on', 'the shard asks before it takes you in ' + say);
  await shot(page, 'home-again');
  await page.click('#offerNo');
  await run(page, 120);
  const no = await page.evaluate(() => [game.state, game.stage, game.eclipse, game.home.encore.called]);
  check(no.join() === 'PLAYING,home,0,-1' && !(await asks()), 'Not now goes on flying, and it lets you be ' + no);
  await place(page, ...(await shard(page, 50)));
  await run(page, 2);
  await place(page, ...(await shard(page, 26)));
  await run(page, 2);
  check(await asks(), 'from a little way off, it asks again');
  await page.keyboard.press('Enter');
  await run(page, 30);
  const dim = await page.evaluate(() => [game.stage, game.eclipse]);
  check(dim[0] === 'home' && dim[1] > 0.2, 'and with a yes the sky goes dark ' + dim);
  await run(page, 60);
  check(!(await page.evaluate(() => game.passage.on)), 'with no passage behind it, as it leads to the very same place');
  s = await now(page);
  const walls = await page.evaluate(() => game.home.feet.length); // the sealed rings stand in a run too, and so do the Sun Gate's two
  check(sign === 'Go on with your run' && s.stage === 'canyon' && !s.home && !s.clock && s.walls === before.walls + walls + 2 && !s.parked.length, `and then a run starts ("${sign}") `);
  check(await page.evaluate(() => Object.values(game.skiff.bodies).every(h => h.group.parent === game.skiff.root && h.group.visible === (h === game.skiff.body)) && getComputedStyle(document.getElementById('gems')).display !== 'none'), 'every hull is back with the ship, and the crystals are back on screen');
  check(!errors.length, 'no errors ' + errors);
  // a controller all the way: menu, home, portal
  const pad = await controller(page);
  await page.evaluate(() => game.toTitle());
  await pad({});
  await run(page, 2);
  await page.evaluate(() => localStorage.removeItem('skyhenge-run'));
  await page.evaluate(() => game.toTitle());
  for (let i = 0; i < 3 && (await now(page)).stage !== 'home'; i++) {
    await pad({ b: [0] });
    await run(page, 2);
    await pad({});
    await run(page, 40);
  }
  check((await now(page)).stage === 'home', 'a controller gets there from the menu');
  await place(page, ...(await shard(page, 60)), 20);
  await pad({ l: [0, -1] });
  for (let i = 0; i < 12 && !(await asks()); i++) await run(page, 10);
  await pad({});
  await run(page, 40);
  check(await asks(), 'and flies up to the shard, which asks');
  await pad({ b: [0] });
  await run(page, 2);
  await pad({});
  await run(page, 80);
  check((await now(page)).stage === 'canyon' && (await page.evaluate(() => game.world.hoops.length === 7 && game.world.gateway.visible)), 'A is a yes; the Sun Gate stands again in the run');
  await context.close();
};
const leaving = async ({ browser, url }) => {
  /* ---- thumbs ---- */
  const phone = await openGame(browser, url, { w: 393, h: 660, phone: true, before: () => localStorage.setItem('skyhenge-levels', '{"all":false,"beaten":["skyhenge"]}') }),
    touch = await fingers(phone.page);
  await run(phone.page, 5);
  await phone.page.tap('#launch');
  await run(phone.page, 60);
  const p0 = await phone.page.evaluate(() => game.skiff.pos.z),
    c = await phone.page.evaluate(() => (r => [r.x + r.width / 2, r.y + r.height / 2])(document.querySelector('#stick .ring').getBoundingClientRect()));
  await touch('touchStart', [[1, ...c]]);
  await touch('touchMove', [[1, c[0], c[1] - 45]]);
  await run(phone.page, 60);
  await touch('touchEnd', []);
  const p1 = await phone.page.evaluate(() => game.skiff.pos.z);
  check((await now(phone.page)).stage === 'home' && p0 - p1 > 10, 'on a phone, the button and the stick work at home');
  // held upright the picture is narrow, and the Dragon that flies with you still stays in it, bends and all
  const along = await phone.page.evaluate(() => {
    const k = game.keeper,
      s = game.skiff,
      at = k.pos.clone();
    let all = 0,
      seen = 0,
      rock = 0;
    for (const start of [2, 5, 8]) {
      game.goHome();
      k.settle();
      k.rouse();
      for (let i = 0; i < start * 60 || k.mode !== 'cross' || k.day.now !== 'soar' || k.pos.y < 60; i++) {
        s.pos.set(-2, 40, 214);
        s.vel.set(0, 0, 0);
        k.update(1 / 60, s, game, false);
      }
      k.shy = 0;
      const a = k.yaw.x;
      s.pos.set(k.pos.x - Math.sin(a) * 60, Math.max(60, k.pos.y), k.pos.z - Math.cos(a) * 60);
      s.yaw = game.inp.yaw = game.rig.yaw = a + Math.PI;
      s.vel.copy(k.k.v);
      game.keys.add('KeyW');
      for (let i = 0; i < 60 * 14; i++) {
        // round the volcano, in bends with straights between them
        const { x, z } = s.pos,
          to = Math.atan2(x, z + 17) + 1.57 + (Math.hypot(x, z + 17) > 175 ? 0.45 : 0) + Math.PI - game.inp.yaw;
        if (i % 240 < 150) game.inp.yaw += Math.atan2(Math.sin(to), Math.cos(to)) * 0.02;
        game.rig.yaw = game.inp.yaw;
        game.inp.pitch = game.rig.pitch = (88 - s.pos.y) * 0.006;
        game.tick(1 / 60);
        if (k.mode !== 'beside' || k.modeT < 3) continue;
        game.camera.updateMatrixWorld();
        at.copy(k.pos).project(game.camera);
        all++;
        if (at.z < 1 && Math.abs(at.x) < 1 && Math.abs(at.y) < 0.9) seen++;
        if (k.day.room(k.pos.x, k.pos.y, k.pos.z) < 3) rock++;
      }
      game.keys.clear();
    }
    game.goHome();
    return { all, part: seen / all, rock };
  });
  check(along.all > 600 && along.part > 0.7 && !along.rock, 'and the Dragon that flies with you stays in the narrow picture, clear of rock ' + JSON.stringify(along));
  await shot(phone.page, 'home-phone');
  check(!phone.errors.length, 'no errors on a phone ' + phone.errors);
  /* ---- home from the middle of a level, and back ---- */
  {
    const q = phone.page,
      quiet = () => q.evaluate(() => ({ stage: game.stage, tunnel: game.tunnel.on, boss: game.warden.active || game.keeper.active, dark: game.eclipseTo, dead: game.skiff.dead, foes: game.foes.list.filter(f => f.alive).length }));
    await q.evaluate(() => (game.pause(), 0));
    await q.evaluate(() => (game.resume(), game.start()));
    await run(q, 30);
    await q.evaluate(() => {
      game.crystals.clear([0, 1]);
      game.stage = 'canyon';
      game.mark();
      game.pause();
    });
    await shot(q, 'home-leave');
    await q.evaluate(() => (game.resume(), 0));
    await homeward(q);
    await run(q, 30);
    let w = await quiet();
    check(w.stage === 'home' && (await now(q)).state === 'PLAYING' && JSON.parse((await now(q)).kept.run).broken.length === 2, 'the ring by the start of a run leads home, and the run is kept');
    await place(q, ...(await shard(q, 60)), 40);
    await run(q, 2);
    const on = (await now(q)).goal;
    // by thumb
    const t = await fingers(q),
      m = await q.evaluate(() => (r => [r.x + r.width / 2, r.y + r.height / 2])(document.querySelector('#stick .ring').getBoundingClientRect()));
    await t('touchStart', [[1, ...m]]);
    await t('touchMove', [[1, m[0], m[1] - 60]]);
    const asks = () => q.evaluate(() => document.getElementById('offer').classList.contains('on') && game.state === 'PAUSED');
    for (let i = 0; i < 12 && !(await asks()); i++) await run(q, 10);
    await t('touchEnd', []);
    await shot(q, 'home-again-phone');
    await q.tap('#offerYes');
    await run(q, 90);
    check(/Go on with your run/.test(on) && (await quiet()).stage === 'canyon' && (await q.evaluate(() => game.crystals.broken(1).length)) === 2, `the shard goes on with it ("${on}")`);
    // from every other part of a level, with nothing of it left behind
    for (const [what, go] of [
      ['the dragon fight', () => game.wakeKeeper()],
      ['the Titan fight', () => (game.keeperDown(), game.keeper.roam(), game.crystals.clear(game.crystals.list.map((_, i) => i)), game.summon())],
      ['the tutorial', () => game.start(false, 'home')],
    ]) {
      await q.evaluate(go);
      await run(q, 90);
      check(!(await q.evaluate(() => game.homeward.root.visible)), `no ring leads out of ${what}`);
      await menuHome(q);
      await run(q, 60);
      w = await quiet();
      check(w.stage === 'home' && !w.tunnel && !w.boss && !w.dark && !w.dead && !w.foes, `home from ${what} leaves nothing of it behind ` + JSON.stringify(w));
    }
    // a lost run
    await q.evaluate(() => {
      game.start();
      for (let i = 0; i < 30; i++) game.tick(1 / 60);
      game.lose('hull');
      for (let i = 0; i < 400 && game.state !== 'SUMMARY'; i++) game.tick(1 / 60);
    });
    await shot(q, 'home-lost');
    await q.tap('#hangar');
    await menuHome(q);
    await run(q, 30);
    w = await quiet();
    check(w.stage === 'home' && !w.dead && !phone.errors.length, 'and from the end screen of a lost run the menu leads home ' + phone.errors);
  }
  await phone.context.close();

  /* ---- skins, and ships still to be won ---- */
  {
    const t = await openGame(browser, url, {
        w: 960,
        h: 540,
        before: () => {
          localStorage.setItem('skyhenge-levels', '{"all":false,"beaten":["skyhenge"]}');
          localStorage.setItem('skyhenge-skins', '{"earned":["phantom"],"worn":[]}');
        },
      }),
      q = t.page,
      // up to a ship from in front, clear of its neighbours, through it at a crawl, and off again
      pass = (ship, slow = 0.12) =>
        q.evaluate(
          ([ship, slow]) => {
            const { at, yaw } = game.home.stands.find(s => s.ship === ship),
              p = game.skiff.pos,
              skins = [];
            let signs = '';
            for (let d = 34; d > -34; d -= Math.abs(d) < 9 ? slow : 1) {
              p.set(at.x + Math.sin(yaw) * d, at.y, at.z + Math.cos(yaw) * d);
              game.skiff.vel.set(0, 0, 0);
              game.tick(1 / 60);
              if (skins.at(-1) !== game.skinOn) skins.push(game.skinOn);
              if (game.home.sign(p, p.clone().set(-Math.sin(yaw), 0, -Math.cos(yaw)))?.ship === ship) signs = ship;
            }
            return { ship: game.ship, signs, skins: skins.join(), kept: JSON.parse(localStorage.getItem('skyhenge-skins')).worn.join(), says: document.getElementById('toast').textContent, parked: game.home.stands.filter(s => s.hull).length };
          },
          [ship, slow],
        );
    await q.evaluate(() => (game.goHome(), 0));
    await run(q, 10);
    let w = await pass('interceptor');
    check(w.ship === 'interceptor' && w.skins === 'craft' && w.says === '' && !w.signs, `there is nothing in its own place before its skin is won, and nothing is said of it: "${w.says}${w.signs}"`);
    check(await q.evaluate(() => game.home.stands.filter(s => s.spirit.visible).map(s => s.ship).join() === 'phantom'), 'a spirit circles the one ship whose skin is won');
    w = await pass('phantom');
    check(w.ship === 'phantom' && w.skins === 'craft', 'one slow pass takes the ship and leaves its skin');
    const lone = await q.evaluate(() => {
      const twice = [];
      for (const k of ['orrery', 'needle', 'phantom']) {
        game.trade(k);
        if (game.skiff.root.children.filter(g => g.visible && [...Object.values(game.skiff.bodies), ...game.skiff.relics.values()].some(h => h.group === g)).length !== 1) twice.push(k);
      }
      return twice;
    });
    check(!lone.length, 'a skin still in stone is not drawn on the ship as well ' + lone);
    w = await pass('phantom');
    check(w.skins === 'craft,relic' && w.kept === 'phantom' && w.parked === 6, 'the next one wakes its skin, once, and keeps it ' + JSON.stringify(w));
    await shot(q, 'home-skin');
    w = await pass('phantom');
    check(w.skins === 'relic,craft' && w.kept === '', 'and one more turns it back');
    check(await q.evaluate(() => Object.values(game.skiff.bodies).filter(h => h.group.parent === game.skiff.root && h.group.visible).length === 1), 'with one hull on the ship');
    await pass('orrery');
    w = await pass('orrery');
    check(w.ship === 'orrery' && w.skins === 'craft' && w.says === '' && !w.signs, `nor of one that a level wins: "${w.says}${w.signs}"`);
    await pass('phantom');
    // no other ship is held back until the world that wins it is built, so this one is made to be
    await q.evaluate(() => {
      const p = game.progress,
        has = p.has.bind(p);
      p.has = k => k !== 'needle' && has(k);
      game.goHome();
    });
    w = await pass('needle');
    check(w.ship === 'phantom' && w.parked === 5 && !w.signs && (await q.evaluate(() => (n => n.spot.visible && n.seat.children.length === 0 && !n.spirit.visible)(game.home.stands.find(k => k.ship === 'needle')))), 'of a ship still to be won there is only a bare seat, and nothing to take');
    check(!t.errors.length, 'no errors' + t.errors);
    await t.context.close();
  }

  /* ---- the tutorial again ---- */
  {
    // a save that won Skyhenge before there was a tutorial, with a run kept
    const t = await openGame(browser, url, {
        w: 960,
        h: 540,
        tunnel: true,
        before: () => {
          localStorage.setItem('skyhenge-levels', '{"all":false,"beaten":["skyhenge"]}');
          localStorage.setItem('skyhenge-run', JSON.stringify({ map: 2, ship: 'vanguard', at: 'canyon', broken: [1], score: 500, left: 60, spent: 90, flow: 3 }));
        },
      }),
      q = t.page,
      all = () => q.evaluate(() => JSON.stringify(Object.fromEntries(Object.entries(localStorage).filter(([k]) => /^skyhenge-(\d-)?(run|ship|levels|tunnel|runes|best|skins)$/.test(k)).sort()))),
      where = () => q.evaluate(() => ({ stage: game.stage, state: game.state, below: game.below, on: game.tunnel.on, page: game.menu.page, tab: document.querySelector('#book > .tabs [aria-selected=true]').dataset.k, at: document.activeElement.id, dark: getComputedStyle(document.getElementById('dark')).opacity })),
      through = () =>
        q.evaluate(() => {
          const c = game.tunnel;
          let shown = 0;
          // no lesson goes by without being done, and doing them is what the tunnel test is for
          c.open = true;
          c.step = 9;
          for (const s of c.seals) c.shatter(s, game);
          for (let i = 0; i < 24000 && !c.out; i++) {
            game.keys.clear();
            game.keys.add('KeyW');
            if (c.step >= 8) game.keys.add('ShiftLeft');
            game.tick(1 / 60);
          }
          for (let i = 0; i < 600 && c.on; i++) {
            shown++;
            if (i === 90) game.draw();
            game.tick(1 / 60);
          }
          game.keys.clear();
          return shown / 60;
        });
    await q.evaluate(() => (game.goHome(), 0));
    await run(q, 10);
    const was = await all();
    await q.evaluate(() => {
      const { at } = game.home.primer;
      game.skiff.pos.set(at.x, at.y + 14, at.z + 50);
      game.rig.yaw = game.inp.yaw = game.rig.pitch = game.inp.pitch = 0;
    });
    await run(q, 2);
    const line = (await now(q)).goal;
    await q.keyboard.down('KeyW');
    const asks = () => q.evaluate(() => document.getElementById('offer').classList.contains('on')); // it fades out after a no
    for (let i = 0; i < 12 && !(await asks()); i++) await run(q, 15);
    await q.keyboard.up('KeyW');
    let w = await where();
    check((await asks()) && w.state === 'PAUSED' && w.stage === 'home' && w.at === 'offerYes' && !(await q.isVisible('#resume')), 'the obelisk asks first ' + JSON.stringify(w));
    await shot(q, 'home-lesson');
    // no, in each way there is to say it, and it does not ask again until you have been away
    const back = () => q.evaluate(() => { const { at } = game.home.primer; game.skiff.pos.set(at.x, at.y + 14, at.z + 50); for (let i = 0; i < 5; i++) game.tick(1 / 60); game.skiff.pos.set(at.x, at.y + 14, at.z + 9); for (let i = 0; i < 2; i++) game.tick(1 / 60); });
    await q.click('#offerNo');
    await run(q, 30);
    check(!(await asks()) && (await where()).state === 'PLAYING' && (await where()).stage === 'home', 'Not now goes on flying');
    await back();
    check(await asks(), 'coming back, it asks again');
    await q.waitForTimeout(450);
    await q.keyboard.press('Escape');
    await run(q, 5);
    check(!(await asks()) && (await where()).state === 'PLAYING', 'Escape is a no');
    const stick = await controller(q);
    await stick({ l: [0, -1] });
    await run(q, 2);
    await stick({});
    await back();
    await run(q, 40);
    await stick({ b: [1] });
    await run(q, 2);
    await stick({});
    await run(q, 2);
    check(!(await asks()) && (await where()).state === 'PLAYING', 'and so is B on a controller');
    await back();
    await run(q, 40);
    await stick({ b: [0] });
    await run(q, 2);
    await stick({}); // still plugged in: pulling it out pauses
    await run(q, 5);
    w = await where();
    check(/tutorial/.test(line) && w.below, `and A, Play it, plays the tutorial ("${line}")`);
    await q.keyboard.press('Escape');
    check(/only the tutorial/.test(await q.textContent('#pauseSay')) && (await q.isVisible('#skip1')), 'the pause menu says what it is, and offers to skip it');
    await q.click('#again1');
    await run(q, 30);
    check((await where()).below, 'Restart starts the tutorial again');
    let secs = await through();
    w = await where();
    check(w.stage === 'home' && w.state === 'PLAYING' && !w.on && secs > 2 && secs < 5, `it ends ${secs.toFixed(1)} s after the canyon opens, back at home ` + JSON.stringify(w));
    check(await q.evaluate(() => game.skiff.pos.distanceTo(game.home.primer.at) < 80), 'beside the obelisk');
    await q.keyboard.down('KeyW');
    await run(q, 150);
    await q.keyboard.up('KeyW');
    check((await where()).stage === 'home', 'flying straight on does not start it once more');
    check((await all()) === was, 'and nothing the save keeps has changed');
    await q.evaluate(() => (localStorage.removeItem('skyhenge-run'), game.start()));
    await run(q, 10);
    w = await where();
    check(w.stage === 'canyon' && !w.below, 'a run in a level that is won never starts with the tutorial');
    // from the settings, in a save that has not begun
    await q.evaluate(() => (game.toTitle(), game.takeSave(2), game.menu.open('settings')));
    const none = await all();
    await q.click('#learn');
    await run(q, 30);
    check((await where()).below, 'the button in the settings plays it');
    await q.keyboard.press('Escape');
    check((await q.textContent('#quit')) === 'Main menu', 'and leaving that goes to the main menu');
    await q.click('#resume');
    secs = await through();
    await run(q, 5);
    w = await where();
    check(w.state === 'TITLE' && w.page === 'settings' && w.tab === 'options' && w.at === 'learn', 'it comes back to the settings ' + JSON.stringify(w));
    check((await all()) === none, 'and the empty save is still empty');
    await q.evaluate(() => game.start());
    await run(q, 10);
    check((await where()).below, "that save's first run still has its tutorial");
    check(!t.errors.length, 'no errors ' + t.errors);
    await t.context.close();
  }

  /* ---- what each level wins, in a save that was begun with another ship ---- */
  const last = await openGame(browser, url, {
      w: 320,
      h: 180,
      before: () => {
        if (localStorage.getItem('skyhenge-2-levels')) return;
        localStorage.setItem('skyhenge-2-levels', JSON.stringify({ all: false, first: 'needle', beaten: [] }));
        localStorage.setItem('skyhenge-slot', '2');
      },
    }),
    p = last.page,
    ships = () => p.evaluate(ids => ids.filter(k => game.progress.has(k)).join(), SHIPS);
  await run(p, 2);
  check((await ships()) === 'needle', 'a save begun with another ship has that one only: ' + (await ships()));
  await p.evaluate(() => game.progress.beat('skyhenge'));
  check((await ships()) === 'needle', 'Skyhenge wins no ship');
  await p.evaluate(() => game.progress.beat('sandhenge'));
  check((await ships()) === 'dragonfly,needle', 'and Sandhenge only its own: ' + (await ships()));
  check(!last.errors.length, 'no errors ' + last.errors);
  await last.context.close();
};

/** `home:1/3` is the first of these. */
export default async game => {
  const [share, shares] = process.env.SHARE.split('/').map(Number);
  for (const [i, part] of [arriving, living, leaving].entries()) if (i % shares === share - 1) await part(game);
};
