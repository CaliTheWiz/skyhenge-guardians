/* Going from world to world: through Sandhenge's portal at home and back out of it, what beating the scorpion wins and keeps, that a save from
   when Skyhenge was the only world loses nothing, and that the desert waits to be loaded. */
import { check, openGame, reopen, run, shot } from './lib.mjs';

const ALL = 'interceptor,vanguard,phantom,orrery,dragonfly,needle',
  say = (page, id) => page.evaluate(id => document.getElementById(id).textContent, id),
  ships = page => page.evaluate(ids => ids.filter(k => game.progress.has(k)).join(), [...ALL.split(','), 'shard']),
  kept = page => page.evaluate(() => JSON.parse(localStorage.getItem('skyhenge-levels'))),
  /** Flies through the portal of a world, and through the passage behind it. */
  through = (page, id) =>
    page.evaluate(async id => {
      const d = game.home.doors.find(q => q.id === id),
        k = game.skiff;
      k.pos.set(d.x + d.nx * 40, d.y, d.z + d.nz * 40);
      k.yaw = game.rig.yaw = game.inp.yaw = Math.atan2(d.nx, d.nz);
      k.vel.set(-d.nx * 40, 0, -d.nz * 40);
      game.keys.add('KeyW');
      const said = [];
      for (let i = 0, been = false; i < 3000 && game.stage === 'home' && !(been && !game.passage.on); i++) {
        game.tick(1 / 60);
        been ||= game.passage.on;
        if (i % 10 === 9) await new Promise(r => setTimeout(r)); // its file has to come in
        said.push(document.getElementById('goal').textContent, document.getElementById('toast').textContent);
      }
      game.keys.clear();
      return [...new Set(said)];
    }, id),
  /** The scorpion's heart goes, and the void with it. */
  slay = page =>
    page.evaluate(() => {
      const s = game.sand;
      s.state = 'chase';
      s.gorge.last = 1e9;
      s.gorge.jump(s.gorge.long - 1);
      s.gorge.den.put(-60, 30, 0, game.skiff.pos);
      s.boss.corner();
      for (let i = 0; i < 900 && s.boss.mode !== 'fight'; i++) game.tick(1 / 60);
      for (let i = 0; i < 6 && s.boss.mode === 'fight'; i++) {
        for (const m of s.boss.marks) if (m.hp > 0) ((m.alive = true), game.land.struck(m, 1e4, 'shot'));
        game.tick(1 / 60);
      }
      const mode = s.boss.mode;
      for (let i = 0; i < 400 && s.state !== 'won'; i++) game.tick(1 / 60);
      return [mode, s.state, game.state];
    });

export default async ({ browser, url }) => {
  await Promise.all([
    (async () => {
      // a new save that has just won its home
      const { page, context, errors } = await openGame(browser, url, {
        seed: 3,
        before: () => localStorage.getItem('skyhenge-levels') ?? localStorage.setItem('skyhenge-levels', '{"all":false,"first":"interceptor","had":[],"beaten":[],"times":{}}'),
      });
      const early = await page.evaluate(() => (game.progress.beat('skyhenge', 300), !!performance.getEntriesByType('resource').find(r => /sand-/.test(r.name) && r.initiatorType !== 'link')));
      check((await ships(page)) === 'interceptor', 'the Void Titan wins no ship: ' + (await ships(page)));
      check(!early, 'the desert is not loaded until there is a home');
      await page.evaluate(() => (localStorage.setItem('skyhenge-run', JSON.stringify({ map: 2, ship: 'interceptor', at: 'islands', broken: [], score: 5, left: 60, spent: 90, flow: 1 })), game.goHome()));
      // the portal just won is still sealed as you arrive, right in front of you, and then bursts open
      const free = await page.evaluate(() => {
        const d = game.home.doors.find(q => q.id === 'sandhenge'),
          k = game.skiff,
          look = Math.abs(Math.atan2(k.pos.x - d.x, k.pos.z - d.z) - k.yaw),
          now = () => [d.sheet.open, d.seal.bonds.crystals.visible, d.seal.glow.visible, Math.max(...d.lights.map(p => Math.max(...p.tint.toArray()))) > 1].join(),
          was = now(),
          said = new Set();
        let at = 0;
        for (let i = 0; i < 300; i++) {
          game.tick(1 / 60);
          said.add(document.getElementById('toast').textContent);
          if (!at && d.sheet.open) at = i / 60;
        }
        return { look, was, at, is: now(), said: [...said].join('|') };
      });
      check(free.look < 0.02 && free.was === 'false,true,false,false' && free.at > 1.5 && free.at < 4 && free.is === 'true,false,true,true', 'coming home you see the next portal burst out of its irons and light up ' + JSON.stringify(free));
      check(!/open|welcome/i.test(free.said), 'and no message says so: ' + free.said);
      await page.evaluate(() => (game.toTitle(), game.goHome()));
      await run(page, 0.1);
      check(await page.evaluate(() => (d => d.sheet.open && !d.seal.bonds.crystals.visible && d.seal.k === 1)(game.home.doors.find(q => q.id === 'sandhenge'))), 'the next time home it is simply open');
      check(await page.evaluate(() => game.home.doors.filter(d => d.open).map(d => d.id).join() === 'skyhenge,sandhenge'), 'and only that portal opens beside the first');
      const locked = await page.evaluate(() => ((game.home.aimed = game.home.stands.find(s => s.ship === 'dragonfly')), game.home.aimed.won));
      check(!locked, 'the Spark is still to be won there');
      await page.evaluate(() => game.fetch('sandhenge'));
      const said = await through(page, 'sandhenge');
      check(said.includes('Sandhenge: fly through to start') && (await page.evaluate(() => game.stage === 'away' && game.level === 'sandhenge' && game.sand.state === 'roam')), 'the portal leads into the desert ' + said);
      await run(page, 90);
      await shot(page, 'worlds-arrival');
      const pay = await page.evaluate(() => {
        const was = game.shop.runes,
          s = game.sand;
        game.goSand(true);
        for (let i = 0; i < 300; i++) game.tick(1 / 60);
        const t = s.clock;
        s.arrive(game);
        return { t, race: game.shop.runes - was, state: s.state };
      });
      check(pay.t > 0.5 && pay.race > 0 && pay.state === 'done', 'the race is timed from the start and pays runes ' + JSON.stringify(pay));
      const end = await slay(page);
      check(end.join() === 'freeing,won,PLAYING', 'the scorpion freed wins the level, and the ship stays in your hands ' + end);
      const says = await page.evaluate(() => [document.getElementById('wonTime').textContent, document.getElementById('wonSay').textContent, getComputedStyle(document.getElementById('top')).display, document.getElementById('boss').className].join('|'));
      check(/^[\d:.]+( s)?\|.*Best time.*New ship: Spark.*New skin: Redtail\|none\|(?!.*\bon\b)/.test(says), 'what it came to is up for a while, with no gauge of the run left: ' + says);
      await page.waitForTimeout(1500);
      await run(page, 0.5);
      await shot(page, 'worlds-won');
      // the way out opens in the middle, and takes nobody who only happens to be there
      const way = await page.evaluate(() => {
        const { sand: s, skiff: k } = game,
          { way: w, boss: b } = s,
          states = new Set();
        let opens = 0;
        for (let i = 0; i < 1500; i++) {
          k.pos.copy(w.at);
          k.vel.set(0, 0, 0);
          game.tick(1 / 60);
          states.add(game.state + s.state);
          if (!opens && w.open) opens = i / 60;
        }
        const whole = b.coats.every(c => c.free.value > 0.99) && b.claws.every(c => c.hand.visible),
          aside = Math.hypot(b.pos.x - s.gorge.den.x, b.pos.z - s.gorge.den.z);
        s.gorge.den.put(70, 34, 40, k.pos);
        const from = k.pos.clone();
        for (let i = 0; i < 3600; i++) (game.tick(1 / 60), k.pos.copy(from), states.add(game.state + s.state));
        return { opens, states: [...states].join(), whole, mode: b.mode, aside, said: s.sign() + s.warning(), hull: k.hull };
      });
      check(way.opens > 6 && way.opens < 14, 'light breaks in, and a way out opens in it ' + JSON.stringify(way));
      check(way.states === 'PLAYINGwon', 'you can stay for as long as you like, and no screen comes up');
      check(way.whole && way.mode === 'freed' && way.aside > 75, 'the scorpion is whole, with nothing of the void left on it, and has made room');
      check(!/portal|fly/i.test(way.said), 'and nothing tells you what to do');
      await shot(page, 'worlds-way');
      const out1 = await page.evaluate(() => {
        const { sand: s, skiff: k } = game,
          d = s.way.at.clone().sub(k.pos).normalize(),
          states = new Set(),
          green = [];
        k.yaw = game.rig.yaw = game.inp.yaw = Math.atan2(-d.x, -d.z);
        let n = 0;
        for (; n < 200 && s.state === 'won'; n++) {
          k.vel.copy(d).multiplyScalar(70);
          k.pos.addScaledVector(d, 0.6);
          game.tick(1 / 60);
          states.add(game.state);
        }
        const at = [s.state, Math.round(k.vel.length()), s.oasis.on, k.pos.distanceTo(s.oasis.mid) < 400];
        for (let i = 0; i < 720; i++) {
          game.tick(1 / 60);
          states.add(game.state);
          if (i % 180 === 179) green.push(Math.round(s.oasis.reach));
        }
        return { n, at, green, states: [...states].join(), boss: s.boss.mode + s.boss.about, calm: s.fair, score: game.score, whole: k.whole };
      });
      check(out1.n < 200 && out1.at[0] === 'free' && out1.at[1] > 30 && !out1.at[2] && out1.at[3], 'through it the ship comes out over the dry hollow, still flying ' + JSON.stringify(out1));
      check(out1.green[0] > 0 && out1.green[1] > out1.green[0] && out1.green[3] === 260 && out1.calm === 1 && out1.boss === 'freetrue', 'and there it goes green, the storm lets go, and the scorpion comes up');
      check(out1.states === 'PLAYING' && out1.score === 0 && out1.whole, 'with no screen in between');
      await page.waitForTimeout(300);
      await run(page, 1);
      await shot(page, 'worlds-end');
      check((await ships(page)) === 'interceptor,dragonfly', 'and that is the only ship it wins: ' + (await ships(page)));
      let save = await kept(page);
      check(save.beaten.join() === 'skyhenge,sandhenge' && save.times.sandhenge > 0 && save.had.length === 2, 'the save has it ' + JSON.stringify(save));
      const board = await page.evaluate(() => JSON.parse(localStorage.getItem('skyhenge-runs') ?? localStorage.getItem(Object.keys(localStorage).find(k => /"legs"/.test(localStorage.getItem(k))) ?? '') ?? '[]'));
      check(board.length === 1 && board[0].legs.sandhenge > 0 && board[0].score > 0, 'the time goes on this device\'s board by itself: ' + JSON.stringify(board));
      await page.evaluate(() => game.goHome());
      await run(page, 5);
      const out = await page.evaluate(() => {
        const d = game.home.doors.find(q => q.id === 'sandhenge'),
          p = game.skiff.pos;
        return { near: p.distanceTo(d.at) < 45, stage: game.stage, sand: game.sand.on, seen: game.sand.gorge.root.visible, run: !!localStorage.getItem('skyhenge-run'), whole: game.skiff.whole };
      });
      check(out.near && out.stage === 'home' && !out.sand && !out.seen && out.run && out.whole, 'home is out of the same portal, with the run left in Skyhenge still there ' + JSON.stringify(out));
      await shot(page, 'worlds-home');
      // only the scorpion again, from the pause screen: that wins, but sets no time
      await page.evaluate(() => (game.goSand(true), (game.sand.state = 'chase')));
      await page.waitForTimeout(400); // the browser gives the mouse back in its own time
      await page.evaluate(() => game.state === 'PAUSED' || game.pause());
      await page.waitForTimeout(400);
      const said1 = await say(page, 'pauseSay');
      await page.click('#again1');
      await page.waitForTimeout(400);
      const again = await page.evaluate(said => ({ said, state: game.sand.state, carried: game.carried, on: game.state }), said1);
      check(/starts the chase again/.test(again.said) && again.carried && again.on === 'PLAYING', 'starting the chase again counts as going on ' + JSON.stringify(again));
      await page.evaluate(t => { game.progress.won.times.sandhenge = t; }, 999);
      await slay(page);
      const late = await page.evaluate(() => ({ says: document.getElementById('wonSay').textContent, runs: Object.values(localStorage).filter(v => /"legs"/.test(v)).map(v => JSON.parse(v).length ?? 0).join() }));
      check((await kept(page)).times.sandhenge === 999 && !/Best time/.test(late.says) && late.runs === '1', 'and sets no time: ' + JSON.stringify([late, (await kept(page)).times]));
      // from the den Restart leads out into the free desert too, and from there the ring on the line starts the whole race
      await page.evaluate(() => game.again(true));
      check(await page.evaluate(() => game.sand.state === 'free' && game.sand.oasis.reach === 260 && game.state === 'PLAYING'), 'from there Restart is the free desert');
      check(!errors.length, 'no errors ' + errors);
      await context.close();
    })(),
    (async () => {
      // saves from when there was one world
      for (const [name, was, has] of [
        ['a save that had won every ship', '{"all":false,"first":"interceptor","beaten":["skyhenge"],"times":{"skyhenge":200}}', ALL],
        ['a save from before ships had to be won', '{"all":true,"first":"interceptor","beaten":["skyhenge","foxwood"],"times":{}}', ALL + ',shard'],
        ['a save that had won nothing yet', '{"all":false,"first":"interceptor","beaten":[],"times":{}}', 'interceptor'],
      ]) {
        const { page, context, errors } = await openGame(browser, url, { w: 320, h: 180, before: `localStorage.getItem('skyhenge-levels') ?? localStorage.setItem('skyhenge-levels', '${was}')` });
        check((await ships(page)) === has, `${name} still has the same: ${await ships(page)}`);
        await page.evaluate(() => game.progress.beat('skyhenge', 150));
        await reopen(page);
        const save = await kept(page);
        check((await ships(page)) === has && save.times.skyhenge === 150, `and after the next win and a restart: ${await ships(page)} ${JSON.stringify(save)}`);
        check(!errors.length, 'no errors ' + errors);
        await context.close();
      }
    })(),
    (async () => {
      // nothing to load it from: you come back out of the portal, and it says so
      const { page, context } = await openGame(browser, url, { w: 480, h: 270, before: () => localStorage.setItem('skyhenge-levels', '{"all":true,"beaten":["skyhenge"]}') });
      await page.route('**/assets/sand-*', r => r.abort());
      await page.evaluate(() => game.goHome());
      await page.waitForTimeout(300);
      await through(page, 'sandhenge');
      await page.waitForTimeout(500);
      await run(page, 5);
      check((await page.evaluate(() => game.stage)) === 'home' && /did not load/.test(await say(page, 'toast')), 'with no way to load it you are back at home: ' + (await say(page, 'toast')));
      await context.close();
    })(),
  ]);
};
