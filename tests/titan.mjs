/* Takes pictures of everything carved in the Sky Titan's image: the Titan in each of its moods, its servants, its crystals.

   node tests/titan.mjs                   all of them, into shots/titan/
   TITAN_OUT=before node tests/titan.mjs  into shots/before/, to compare two versions of the game
   TITAN_VIEWS=guard,open                 only the ones named
   TITAN_SIZE=844x390                     at this size
   TITAN_KEEP=1                           don't build first

   Nothing here checks anything: look at the pictures. */
import fs from 'node:fs';
import path from 'node:path';
import { SHOTS, build, openBrowser, openGame, serve } from './lib.mjs';

/** go: the phase of the fight to put it in, and frames to wait. act: run in the page before the wait's last `last` frames.
    off: camera from the Titan, in metres, turned with it. */
const TITAN = {
  guard: { go: 'anchors', wait: 100, off: [18, 4, 74] },
  open: { go: 'sky', wait: 100, off: [-16, 0, 70] },
  gather: { go: 'last', wait: 200, act: 'w.volley = 0.5; w.shotN = 0', last: 24, off: [10, 0, 78] },
  call: { go: 'last', wait: 200, act: 'w.rain(game.skiff, 4)', last: 40, off: [26, -14, 80] },
  reel: { go: 'last', wait: 200, act: 'w.stun()', last: 30, off: [-20, 6, 74] },
  point: { go: 'anchors', wait: 100, act: 'w.sweep(w.beams[0], game.skiff, 0)', last: 60, off: [30, 10, 84] },
  face: { go: 'sky', wait: 100, off: [7, 21, 27], at: [0, 20, 0] },
  back: { go: 'sky', wait: 100, off: [40, 16, -72] },
  loose: { go: 'last', wait: 120, act: 'game.win()', last: 210, off: [20, 6, 110], at: [0, 20, 0] },
};
/** The game's own camera, a set distance from the Titan. */
const FLIGHT = { far: { go: 'anchors', wait: 60, from: 105 }, near: { go: 'last', wait: 200, from: 62 } };

const pose = ([v, chase]) => {
  Math.random = () => 0.5;
  game.checkpoint = { score: 0, at: 'warden' };
  game.start(true);
  const w = game.warden,
    s = game.skiff,
    tick = n => {
      for (let i = 0; i < n; i++) {
        s.safe = 9;
        s.hull = s.st.hull;
        game.tick(1 / 60);
      }
    };
  tick(10);
  w.t = 9;
  tick(260);
  if (v.go !== 'anchors') {
    for (const n of w.nodes) {
      n.up = n.alive = n.g.visible = n.tether.visible = false;
      n.shield.hide();
    }
    w.shield.hide();
    w.go(v.go, game);
  }
  const hold = n => {
    for (let i = 0; i < n; i++) {
      s.pos.set(6, 60, 70);
      s.vel.set(0, 0, 0);
      if (v.go === 'sky') w.lap = Math.PI / 2;
      tick(1);
    }
  };
  if (v.act) {
    hold(v.wait);
    new Function('w', v.act)(w);
    hold(v.last);
  } else hold(v.wait);
  game.scale = 1;
  const c = game.camera,
    h = w.home;
  game.grade.uniforms.uVeil.value = game.grade.uniforms.uFast.value = 0;
  if (chase) {
    const dir = [0.12, -0.05, 1];
    s.reset(h.x + dir[0] * v.from, h.z + dir[2] * v.from, 0, 60);
    for (let i = 0; i < 40; i++) {
      s.pos.set(h.x + dir[0] * v.from, h.y - 8, h.z + v.from);
      s.vel.set(0, 0, 0);
      s.mark.copy(s.pos);
      tick(1);
    }
    return game.draw();
  }
  const a = w.root.rotation.y,
    [ox, oy, oz] = v.off,
    at = v.at ?? [0, 4, 0];
  c.clearViewOffset();
  c.fov = 55;
  c.position.set(h.x + ox * Math.cos(a) + oz * Math.sin(a), h.y + oy, h.z - ox * Math.sin(a) + oz * Math.cos(a));
  c.up.set(0, 1, 0);
  c.lookAt(h.x + at[0], h.y + at[1], h.z + at[2]);
  c.updateProjectionMatrix();
  c.updateMatrixWorld();
  game.world.lightAt?.(h);
  game.world.followRim(c);
  game.world.dive(c.position.y);
  game.draw();
};

const out = path.join(SHOTS, process.env.TITAN_OUT ?? 'titan'),
  all = { ...TITAN, ...FLIGHT },
  names = process.env.TITAN_VIEWS?.split(',') ?? Object.keys(all),
  [W, H] = (process.env.TITAN_SIZE ?? '844x475').split('x').map(Number);
if (!process.env.TITAN_KEEP) build();
fs.mkdirSync(out, { recursive: true });
const browser = await openBrowser(),
  site = await serve();
// two pages at once: more only slow one another down when the drawing is done in software
const queue = [...names];
await Promise.all(
  Array.from({ length: Math.min(3, names.length) }, async () => {
    const { page, context, errors } = await openGame(browser, site.url, { w: W, h: H, phone: Math.min(W, H) < 450, seed: 3 });
    await page.addStyleTag({ content: 'body > *:not(#view){display:none !important}' });
    for (let n; (n = queue.shift()); ) {
      await page.evaluate(pose, [all[n], n in FLIGHT]);
      await page.evaluate(() => game.draw());
      await page.screenshot({ path: path.join(out, n + '.png') });
      console.log('  ' + n);
    }
    if (errors.length) console.log('  errors: ' + errors.slice(0, 4).join(' | '));
    await context.close();
  }),
);
await browser.close();
site.stop();
process.exit();
