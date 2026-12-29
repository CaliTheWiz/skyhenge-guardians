/* Pictures of the Sky Dragon under its curse and coming out of it, for judging by eye. It checks nothing.

   node tests/curse.mjs               into shots/curse/
   CURSE_OUT=before                   into shots/before/
   CURSE_KEEP=1                       don't rebuild the game first
   CURSE=face,side                    only these views
   CURSE_SIZE=390x844                 1000x600 is the default */
import fs from 'node:fs';
import path from 'node:path';
import { SHOTS, build, openBrowser, openGame, serve } from './lib.mjs';

const out = path.join(SHOTS, process.env.CURSE_OUT ?? 'curse'),
  [w, h] = (process.env.CURSE_SIZE ?? '1000x600').split('x').map(Number),
  views = (process.env.CURSE ?? 'face,side,ship').split(',');
if (!process.env.CURSE_KEEP) build();
fs.mkdirSync(out, { recursive: true });
const browser = await openBrowser(),
  site = await serve(),
  { page, context, errors } = await openGame(browser, site.url, { w, h, phone: Math.min(w, h) < 500, seed: 7 });
await page.evaluate(() => {
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)),
    s = game.skiff,
    k = game.keeper;
  game.toTitle();
  game.pick('interceptor');
  game.checkpoint = { ship: game.ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'keeper' };
  game.start(true);
  if (game.state === 'PAUSED') game.resume();
  const V = (x, y, z) => s.pos.clone().set(x, y, z),
    pos = V(26, -100, 146);
  k.spot.set(20, -128, 210);
  k.lay(20, -188, 210, 0, 1, 0);
  window.curse = {
    step: n => {
      while (n--) {
        s.hull = s.st.hull;
        s.safe = 9;
        s.pos.copy(pos);
        s.vel.set(0, 0, 0);
        k.plan = ['spit'];
        k.gap = 9;
        k.hang = 'shake';
        const e = game.rig.eye,
          l = V(k.mouth.x, Math.max(k.mouth.y - 7, -118), k.mouth.z),
          x = l.x - e.x,
          z = l.z - e.z;
        game.rig.gaze(-wrap(Math.atan2(-x, -z) - 0.2 - game.rig.yaw) * 0.3, (Math.atan2(l.y - e.y, Math.hypot(x, z)) - 0.06 - game.rig.pitch) * 0.3);
        game.tick(1 / 60);
      }
    },
    show: view => {
      game.touch?.sync();
      const c = game.camera,
        q = k.body.skullTurn,
        at = (x, y, z) => V(x, y, z).applyQuaternion(q).add(k.mouth),
        g = k.pos;
      if (view !== 'ship') {
        c.clearViewOffset();
        if (view === 'face') (c.position.copy(at(13, 5, 15)), c.up.set(0, 1, 0), c.lookAt(at(0, 1, -8)));
        if (view === 'side') (c.position.copy(V(g.x + 62, g.y + 10, g.z - 40)), c.up.set(0, 1, 0), c.lookAt(V(g.x, g.y - 6, g.z + 12)));
        c.updateMatrixWorld();
        game.bend?.(1 / 30);
        game.turned();
      }
      document.body.classList.toggle('bare', view !== 'ship');
      game.draw();
    },
    snap: i => ((k.plates[i].hp = 0.01), k.hurt(k.plates[i], 9), (k.flee = false)),
  };
  for (let i = 0; i < 700 && k.mode !== 'hold'; i++) curse.step(1);
  curse.step(40);
});
await page.addStyleTag({ content: 'body.bare > *:not(#view) { display: none !important }' });
const take = async name => {
  for (const v of views) {
    await page.evaluate(v => curse.show(v), v);
    await page.screenshot({ path: path.join(out, `${v}-${name}.png`) });
  }
};
const step = n => page.evaluate(n => curse.step(n), n);
await take('0-bound');
await page.evaluate(() => curse.snap(0));
await step(20);
await take('1-breaking');
await step(30);
await take('1-glimpse');
await step(120);
await take('2-one-gone');
await page.evaluate(() => curse.snap(2));
await page.evaluate(() => curse.snap(1));
await step(200);
await take('3-three-gone');
await page.evaluate(() => curse.snap(3));
await step(200);
await take('4-only-the-neck');
await page.evaluate(() => ((game.keeper.heart.hp = 0.01), game.keeper.hurt(game.keeper.heart, 9)));
await step(30);
await take('5-breaking-free');
await step(50);
await take('6-free');
if (errors.length) console.log('errors: ' + errors.slice(0, 4).join(' | '));
await context.close();
await browser.close();
site.stop();
