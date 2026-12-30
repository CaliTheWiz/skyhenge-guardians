/* Photographs ships and skins from fixed spots, for judging what they are made of. It checks nothing: look at the pictures.

   node tests/hulls.mjs                     every ship and skin, into shots/hulls/
   HULL_OUT=before BUILD_DIR=/some/build HULL_KEEP=1 node tests/hulls.mjs   the same pictures of another build
   HULL_ONLY=interceptor,orrery:relic       only these
   HULL_ONLY=dragonfly:craft:fork+toll      with these upgrades on, from the lists in src/upgrades.ts
   HULL_ONLY=interceptor:craft:first+second+third   or, for the Arrow, as far as this many kinds in use bring it
   HULL_VIEWS=chase,bow                     only these views: chase (the game's own camera), bow, stern and top
   HULL_SIZE=640x400                        at this size */
import fs from 'node:fs';
import path from 'node:path';
import { SHOTS, build, openBrowser, openGame, serve } from './lib.mjs';

const SHIPS = ['interceptor', 'vanguard', 'phantom', 'orrery', 'dragonfly', 'needle', 'shard'],
  all = [...SHIPS, ...SHIPS.map(k => k + ':relic')],
  only = process.env.HULL_ONLY?.split(',') ?? all,
  // the camera from the ship, and which way the ship is turned, so that all are lit alike with the cloud sea behind
  VIEWS = { chase: [], bow: [-5.6, 3.0, -7.4, 0.25], stern: [-5.6, 3.4, -7.0, 3.5], top: [0.4, 9.6, -3.2, 3.39] },
  views = process.env.HULL_VIEWS?.split(',') ?? Object.keys(VIEWS),
  out = path.join(SHOTS, process.env.HULL_OUT ?? 'hulls'),
  [w, h] = (process.env.HULL_SIZE ?? '640x400').split('x').map(Number);
/** The tiers of the ship these ways belong to, and which way each is given. */
const TIERS = [{ first: 'first', second: 'second', third: 'third' }, { dart: 'fork static', chain: 'rider rebound', clap: 'toll store' }, { hide: 'stalk double', turn: 'haunt feud', rise: 'guard wraith' }],
  worn = ways => {
    const on = ways.split('+'),
      of = TIERS.find(t => Object.values(t).some(w => w.split(' ').some(id => on.includes(id)))) ?? {};
    return Object.fromEntries(Object.entries(of).map(([t, w]) => [t, w.split(' ').find(id => on.includes(id)) ?? null]));
  };
if (!process.env.HULL_KEEP) build();
fs.mkdirSync(out, { recursive: true });
const browser = await openBrowser(),
  site = await serve(),
  { page, errors } = await openGame(browser, site.url, { w, h, seed: 3 });
await page.addStyleTag({ content: 'body > *:not(#view){display:none !important}' });
await page.evaluate(() => {
  game.checkpoint = { ship: game.ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'islands' };
  game.start(true);
  game.drones.dismiss();
  game.crystals.reset();
  for (let i = 0; i < 60; i++) game.tick(1 / 60);
});
for (const who of only) {
  const [kind, skin = 'craft', ways] = who.split(':');
  await page.evaluate(([k, s, on]) => {
    game.skiff.setChassis(k, s);
    game.skiff.fit(on);
    game.skiff.reset(14, 88, 0.25, 60);
    game.skiff.pos.y = game.skiff.mark.y = 34;
  }, [kind, skin, worn(ways ?? '')]);
  for (const v of views) {
    await page.evaluate(eye => {
      const s = game.skiff,
        c = game.camera;
      const turned = eye[3] ?? 0.25;
      s.reset(14, 88, turned, 60);
      for (let i = 0; i < 40; i++) {
        s.yaw = turned;
        s.pos.set(14, 34, 88);
        s.mark.copy(s.pos);
        s.vel.set(0, 0, 0);
        s.safe = 9;
        game.tick(1 / 60);
      }
      game.grade.uniforms.uVeil.value = game.grade.uniforms.uFast.value = 0;
      if (!eye.length) return void game.draw();
      const [x, y, z] = eye,
        a = 0.25;
      c.clearViewOffset();
      c.fov = 46;
      c.position.set(s.pos.x + x * Math.cos(a) + z * Math.sin(a), s.pos.y + y, s.pos.z + z * Math.cos(a) - x * Math.sin(a));
      c.up.set(0, 1, 0);
      c.lookAt(s.pos.x, s.pos.y, s.pos.z);
      c.updateProjectionMatrix();
      c.updateMatrixWorld();
      game.world.flock.visible = false;
      game.draw();
      game.draw();
    }, VIEWS[v]);
    await page.screenshot({ path: path.join(out, `${kind}${skin === 'relic' ? '-skin' : ''}${ways ? '-' + ways : ''}-${v}.png`) });
  }
  console.log('  ' + who);
}
if (errors.length) console.log('  errors: ' + [...new Set(errors)].join(' | ').slice(0, 3000));
await browser.close();
site.stop();
process.exit();
