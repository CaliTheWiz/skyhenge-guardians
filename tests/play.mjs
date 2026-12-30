/* The automated pilot flies whole runs, then the game restarts over and over to catch leaks.

   npm run pilots                     every ship, with keys and with thumbs
   PILOT_SHIPS=orrery npm run pilots  only the ships named (interceptor, vanguard, phantom, orrery, dragonfly, needle, shard)
   PILOT_HANDS=thumbs                 only one set of controls (keys, thumbs or plane)
   PILOT_SEED=7                       other luck. The same seed and code always give the same runs

   A pilot that loses uses the game's own Continue button, like a player would, up to three times. What is checked is that
   every run can be finished; the losses are printed because they are the first sign of a change in difficulty. */
import path from 'node:path';
import { ROOT, check, openGame, run, shot } from './lib.mjs';

const list = (name, all) => process.env[name]?.split(',') ?? all,
  SHIPS = list('PILOT_SHIPS', ['interceptor', 'vanguard', 'phantom', 'orrery', 'dragonfly', 'needle', 'shard']),
  HANDS = list('PILOT_HANDS', ['keys', 'thumbs', 'plane']),
  SEED = Number(process.env.PILOT_SEED) || 1,
  CONTINUES = 3;

/** Flies until the run ends, in slices so the page stays responsive. */
const fly = async (page, hands, how) => {
  await page.evaluate(
    ([hands, how]) => {
      if (how === 'carry') game.start(true);
      else game.start();
      window.pilot = makePilot(game, hands);
      window.rock = 0;
    },
    [hands, how],
  );
  for (;;) {
    const r = await page.evaluate(() => {
      const p = game.skiff.pos,
        over = () => game.state === 'SUMMARY' || game.stage === 'home';
      // a win ends in Skyhenge, where the time flown and the score stand still at nothing, so they are read just before
      for (let i = 0; i < 1200 && !over(); i++) {
        window.last = { sec: game.elapsed, score: game.score, flow: game.flowPeak };
        if (game.flying) pilot(1 / 60);
        game.tick(1 / 60);
        if (game.flying && !game.skiff.phased && game.world.solid(p.x, p.y, p.z)) rock++;
      }
      return {
        over: over(),
        won: game.stage === 'home',
        stage: game.stage + (game.stage === 'warden' ? '/' + game.warden.phase : ''),
        ...(game.stage === 'home' ? last : { sec: game.elapsed, score: game.score, flow: game.flowPeak }),
        hull: Math.round(game.skiff.hull),
        lava: game.lavaToll,
        rock,
      };
    });
    if (r.over || r.sec > 1500) return r;
  }
};

export default async ({ browser, url }) => {
  // `play:1/3` is the first of three machines, each with a set of controls of its own
  const [share, shares] = process.env.SHARE.split('/').map(Number);
  for (const hands of HANDS.filter((_, i) => i % shares === share - 1)) {
    const { page, context, errors } = await openGame(browser, url, { w: 480, h: 270, phone: hands !== 'keys', seed: SEED });
    await page.addScriptTag({ path: path.join(ROOT, 'tests/pilot.js') });
    await page.evaluate(on => game.touch.setMode(on, false), hands !== 'keys');
    for (const ship of SHIPS) {
      await page.evaluate(k => (game.toTitle(), game.pick(k)), ship);
      const lost = [];
      let r = await fly(page, hands, 'fresh'),
        rock = r.rock,
        lava = r.lava;
      while (!r.won && lost.length < CONTINUES) {
        lost.push(`hull gone at ${r.stage}`);
        if (!(await page.evaluate(() => game.checkpoint !== null))) await page.evaluate(() => game.toTitle());
        r = await fly(page, hands, (await page.evaluate(() => game.checkpoint !== null)) ? 'carry' : 'fresh');
        rock += r.rock;
        lava += r.lava;
      }
      const tale = `${r.sec.toFixed(0)} s, score ${Math.round(r.score)}, Flow ${r.flow}x`;
      if (r.won && lost.length) console.log(`  ${ship}, ${hands}: finished, after losing ${lost.length}: ${lost.join(', ')}`);
      check(r.won, `${ship}, ${hands}: ${r.won ? 'finished' : `stopped at ${r.stage}`} in ${tale}${lost.length ? `. Lost ${lost.length}: ${lost.join(', ')}` : ''}`);
      check(rock < 30, `${ship}, ${hands}: never stuck inside rock (${rock} frames)`);
      // one burn is 8 hull. The pilot knows where the lava is, so more than a few means its way through the canyon got worse
      check(lava <= 40, `${ship}, ${hands}: kept up out of the lava's heat (${lava} hull burned away)`);
    }
    await run(page, 1);
    await shot(page, `play-over-${hands}`);
    if (hands === HANDS[0]) {
      const { page, context } = await openGame(browser, url, { w: 480, h: 270, phone: hands !== 'keys', sharp: true });
      const stats = () =>
          page.evaluate(() => {
            game.toTitle();
            game.tick(1 / 60);
            game.draw();
            const { geometries, textures } = game.renderer.info.memory;
            return `${geometries} geometries, ${textures} textures, ${game.renderer.info.programs.length} shaders`;
          }),
        again = n =>
          page.evaluate(n => {
            for (let i = 0; i < n; i++) {
              game.start();
              for (let k = 0; k < 20; k++) game.tick(1 / 60);
              game.draw();
            }
          }, n);
      // the menu and the start of a run each draw a few things for the first time, which are then kept
      await stats();
      await again(1);
      const first = await stats();
      await again(20);
      const last = await stats();
      check(first === last, `20 restarts leave nothing behind: ${first === last ? last : `${first} became ${last}`}`);
      await context.close();
    }
    check(!errors.length, `${hands}: no errors ${errors.join(' | ')}`);
    await context.close();
  }
};
