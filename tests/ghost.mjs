/* The ghost: off until switched on, and only ever a flight that was really flown here, from the canyon to the end, and won.
   The pilot flies a whole run while the test keeps its own notes of where the ship was. The ghost has to match them. */
import path from 'node:path';
import { ROOT, check, openGame, reopen, run, shot } from './lib.mjs';

const SWITCH = '#ghost',
  SAID = '#ghostSay';

export default async ({ browser, url }) => {
  const { page, context, errors } = await openGame(browser, url, { sharp: true, w: 960, h: 540, seed: 1 }),
    saved = () => page.evaluate(() => localStorage.getItem('skyhenge-ghost-route')),
    seen = () => page.evaluate(() => game.ghost.mesh.visible),
    said = () => page.textContent(SAID),
    /** Flies straight on for a few seconds and then ends the run one way or another. */
    dash = (secs, end, carry = false) =>
      page.evaluate(
        ([secs, end, carry]) => {
          game.start(carry);
          for (let i = 0; i < secs * 60; i++) ((game.skiff.hull = game.skiff.st.hull), game.tick(1 / 60));
          window.took = game.elapsed; // the clock is put away with the run
          if (end === 'win') game.win();
          if (end === 'lose') game.lose('hull');
          for (let i = 0; i < 900 && end === 'lose' && game.state !== 'SUMMARY'; i++) game.tick(1 / 60);
        },
        [secs, end, carry],
      );
  await page.addScriptTag({ path: path.join(ROOT, 'tests/pilot.js') });
  check((await page.textContent(SWITCH)) === 'Ghost: off' && /^No ghost yet/.test(await said()), 'it starts switched off, and says there is none yet');

  // switched on with nothing won, there is nothing to show
  await page.evaluate(() => game.menu.open('settings'));
  await page.click(SWITCH);
  check((await page.textContent(SWITCH)) === 'Ghost: on', 'the switch in the settings turns it on');
  await dash(3);
  check(!(await seen()), 'before the first win no ghost flies');
  await dash(3, 'lose');
  check(!(await saved()), 'a lost run leaves no ghost');
  await page.evaluate(() => (game.checkpoint = { ship: game.ship, at: 'islands', broken: [], score: 100, left: 200, spent: 90, flow: 1 }));
  await dash(3, 'win', true);
  check(!(await saved()), 'a win picked up from a checkpoint leaves no ghost');
  await page.evaluate(() => {
    game.start();
    game.elapsed = 200; // a clock that skips
    for (let i = 0; i < 60; i++) game.tick(1 / 60);
    game.win();
  });
  check(!(await saved()), 'a run with a hole in it leaves no ghost');

  // a whole run, noted down by the test as it is flown
  const flown = await page.evaluate(() => {
    game.toTitle();
    game.pick('dragonfly');
    game.start();
    window.pilot = makePilot(game, 'keys');
    window.notes = [];
    let sec = 0;
    const win = game.win;
    game.win = () => ((sec = game.elapsed), win.call(game));
    while (game.state !== 'SUMMARY' && game.stage !== 'home' && game.elapsed < 900) {
      if (game.flying) pilot(1 / 60);
      const live = game.flying;
      game.tick(1 / 60);
      if (live && game.stage !== 'home') notes.push([game.elapsed, ...game.skiff.view.toArray(), ...game.skiff.root.quaternion.toArray()]);
    }
    delete game.win;
    return { won: game.stage === 'home', sec, time: game.ghost.time, notes };
  });
  check(flown.won && Math.abs(flown.time - flown.sec) < 0.01, `a whole run that is won becomes the ghost (${flown.sec.toFixed(1)} s)`);
  const size = (await saved())?.length ?? 0;
  check(size > 1000 && size < 200000, `its route is small to keep (${Math.round(size / 1024)} KB)`);

  // the save is read back, and flown again
  await reopen(page);
  check((await page.textContent(SWITCH)) === 'Ghost: on', 'the switch stays as it was left');
  check(/^Flies your \d+:\d\d.* win in the Spark/.test(await said()), 'the menu says which flight it is: ' + (await said()));
  const off = await page.evaluate(
    notes => {
      const g = game.ghost,
        here = game.skiff.view.clone().set(0, 999, 0),
        out = [],
        turns = [];
      game.start();
      const drawn = g.mesh.visible && g.hull === 'dragonfly';
      let last = notes[0];
      for (const n of notes) {
        const jump = Math.hypot(n[1] - last[1], n[2] - last[2], n[3] - last[3]) > 3;
        last = n;
        if (!g.mesh.visible) break;
        g.fly(n[0], 0, here, true);
        const p = g.mesh.position,
          q = g.mesh.quaternion;
        if (!jump) out.push(Math.hypot(p.x - n[1], p.y - n[2], p.z - n[3]));
        turns.push(2 * Math.acos(Math.min(1, Math.abs(q.x * n[4] + q.y * n[5] + q.z * n[6] + q.w * n[7]))));
      }
      out.sort((a, b) => a - b);
      turns.sort((a, b) => a - b);
      return { drawn, n: out.length, of: notes.length, mid: out[out.length >> 1], most: out.at(-1), near: out[Math.floor(out.length * 0.99)], turn: turns[Math.floor(turns.length * 0.99)] };
    },
    flown.notes,
  );
  check(off.drawn, 'it flies in the ship that won');
  check(off.n > off.of * 0.98 && off.near < 0.5 && off.most < 8, `it is where the ship was, all the way (${off.mid.toFixed(2)} m off as a rule, ${off.near.toFixed(2)} at the 99th percentile, ${off.most.toFixed(1)} at worst)`);

  // what it looks like from the ship, a little way behind it
  await page.evaluate(() => {
    game.start();
    for (let i = 0; i < 400; i++) ((game.skiff.hull = game.skiff.st.hull), game.tick(1 / 60));
    const g = game.ghost.mesh.position,
      s = game.skiff;
    s.pos.set(g.x, g.y + 1, g.z + 22);
    game.inp.yaw = game.rig.yaw = 0;
    game.inp.pitch = game.rig.pitch = 0;
    game.rig.snap = true;
    for (let i = 0; i < 12; i++) game.tick(1 / 60);
    game.draw();
  });
  await shot(page, 'ghost-ahead');
  check((await page.evaluate(() => game.ghost.look.uA.value)) > 0.3, 'it can be seen from behind');

  // which win it keeps
  const old = await saved();
  await page.evaluate(() => {
    game.start();
    game.ghost.best.time = 5; // as if the best were a very quick run
  });
  await dash(8, 'win');
  check((await saved()) === old, 'a slower win does not replace it');
  await page.evaluate(() => (game.ghost.best.time = 9));
  await dash(8, 'win');
  const quick = await page.evaluate(() => [took, game.ghost.time]);
  check((await saved()) !== old && Math.abs(quick[0] - quick[1]) < 0.01, 'a faster one does ' + quick);
  await dash(1);
  await page.evaluate(() => game.toTitle());
  check(!(await seen()), 'it is gone on the menu');
  await page.evaluate(() => (document.getElementById('ghost').click(), game.start()));
  check(!(await seen()), 'switched off, it does not fly');
  await dash(7, 'win');
  const quiet = await page.evaluate(() => [took, game.ghost.time]);
  check(quiet[1] < quick[1] && Math.abs(quiet[0] - quiet[1]) < 0.01, 'but a win still counts while it is off ' + quiet);
  const left = await page.evaluate(() => {
    const count = () => {
      for (let i = 0; i < 5; i++) (game.start(), game.tick(1 / 60), game.draw());
      return game.renderer.info.memory.geometries;
    };
    game.ghost.toggle();
    return [count(), count()];
  });
  check(left[0] === left[1], 'restarting with it on leaves nothing behind ' + left);
  check(!errors.length, 'no errors ' + errors.join(' | '));
  await context.close();

  // saves that can't be trusted, and a best time from when no route was kept
  for (const [what, save] of [
    ['a damaged save', '{"map":2,"time":20,"ship":"phantom","path":"@@@"}'],
    ['a route cut short', JSON.stringify({ map: 2, time: 20, ship: 'phantom', path: Buffer.alloc(14 * 90).toString('base64') })],
    ['a route from an older map', JSON.stringify({ map: 0, time: 8.9, ship: 'phantom', path: Buffer.alloc(14 * 90).toString('base64') })],
    ['a best time with no route', null],
  ]) {
    const { page, context, errors } = await openGame(browser, url, { w: 480, h: 270, before: `
      localStorage.setItem('skyhenge-best', '{"time":6,"splits":[]}');
      localStorage.setItem('skyhenge-ghost-show', '1');
      ${save ? `localStorage.setItem('skyhenge-ghost-route', ${JSON.stringify(save)});` : ''}` });
    const r = await page.evaluate(() => {
      const before = document.getElementById('ghostSay').textContent;
      game.start();
      const shown = game.ghost.mesh.visible;
      for (let i = 0; i < 480; i++) ((game.skiff.hull = game.skiff.st.hull), game.tick(1 / 60));
      game.win();
      return { before, shown, time: game.ghost.time, best: game.best.time };
    });
    check(/^No ghost yet/.test(r.before) && !r.shown && !errors.length, `${what} shows no ghost ${errors.join(' | ')}`);
    check(r.time > 7 && r.best === 6, 'and the next win becomes one, without touching the best time');
    await context.close();
  }
};
