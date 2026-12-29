/* The Dragon can be freed at any moment of its fight: in the air, on rock, halfway up a wall, about to jump, or in the lava. Whatever
   it was doing, it has to end that, fly out through the volcano, and open the second half. If it carries on instead, the run can't go on. */
import { check, openGame } from './lib.mjs';

const MOMENTS = ['spring', 'spring:late', 'cross:early', 'cross', 'stand', 'land', 'climb', 'hold', 'rise', 'dive', 'lunge', 'leap', 'mired', 'slam'];

export default async ({ browser, url }) => {
  const { page, context, errors } = await openGame(browser, url, { w: 300, h: 200, seed: 5 }),
    got = {};
  for (const moment of MOMENTS)
    got[moment] = await page.evaluate(moment => {
      const [mode, when] = moment.split(':'),
        after = { early: 0, late: 0.3 }[when] ?? 0.15,
        s = game.skiff,
        k = game.keeper;
      game.toTitle();
      game.checkpoint = { ship: game.ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'keeper' };
      game.start(true);
      if (game.state === 'PAUSED') game.resume();
      const step = () => {
        // round and round the middle of the canyon, and never out of time or shot down
        const a = game.elapsed * 0.35;
        s.hull = s.st.hull;
        game.time = 300;
        s.vel.set((Math.cos(a) * 90 - s.pos.x) * 1.5, (-84 - s.pos.y) * 1.5, (186 + Math.sin(a) * 60 - s.pos.z) * 1.5).clampLength(0, 40);
        game.tick(1 / 60);
      };
      for (let i = 0; i < 1200 && k.phase !== 'fight'; i++) step();
      const hit = p => {
        for (let i = 0; i < 400 && p.alive && k.phase === 'fight'; i++) game.keeperHit(p, 50);
      };
      k.plates.forEach(hit);
      for (let i = 0; i < 60 * 150 && !(k.mode === mode && k.modeT >= after && k.heart.alive); i++) step();
      if (k.mode !== mode || !k.heart.alive) return { met: false };
      hit(k.heart);
      const from = game.elapsed;
      while (game.stage === 'keeper' && game.elapsed < from + 30) step();
      return { met: true, on: game.stage === 'islands', secs: +(game.elapsed - from).toFixed(1) };
    }, moment);
  const met = Object.entries(got).filter(([, r]) => r.met),
    stuck = met.filter(([, r]) => !r.on).map(([m]) => m);
  check(met.length > 9, `the Dragon is freed at ${met.length} different moments of its fight (not seen: ${MOMENTS.filter(m => !got[m].met).join(', ') || 'none'})`);
  check(!stuck.length, `and flies out every time, after ${Math.min(...met.map(([, r]) => r.secs))} to ${Math.max(...met.map(([, r]) => r.secs))} s` + (stuck.length ? ': it never does from ' + stuck.join(', ') : ''));
  check(!errors.length, 'no errors ' + errors.join(' | '));
  await context.close();
};
