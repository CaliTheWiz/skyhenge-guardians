/* Films a ship being flown through one fixed routine: forward, side to side, a turn of the view, a boost, and letting go. For
   judging how a hull moves, which a still picture can't show.

   node tests/fly.mjs                         the Halo's skin, into shots/fly/
   FLY_SHIP=orrery:craft node tests/fly.mjs   the regular ship; any id from the saves works
   FLY_OUT=before node tests/fly.mjs          into shots/before/, to set two versions side by side
   FLY_SIZE=390x844                           upright; 844x390 (sideways) is the default
   FLY_CAMS=chase,side,top                    the game's own camera, and two that keep level with the ship and never turn
   FLY_FPS=60                                 frames a second; 30 is quicker to film
   FLY_SCALE=2                                sharper
   FLY_FROM=4 FLY_TO=6                        only these seconds of the routine
   FLY_CLEAN=1                                without the buttons and gauges
   FLY_KEEP=1                                 don't rebuild the game first

   Nothing here checks anything: watch the films. */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { SHOTS, build, openBrowser, openGame, serve } from './lib.mjs';

const env = process.env,
  out = path.join(SHOTS, env.FLY_OUT ?? 'fly'),
  [ship, skin = 'relic'] = (env.FLY_SHIP ?? 'orrery').split(':'),
  [W, H] = (env.FLY_SIZE ?? '844x390').split('x').map(Number),
  fps = Number(env.FLY_FPS ?? 30),
  cams = (env.FLY_CAMS ?? 'chase').split(','),
  from = Number(env.FLY_FROM ?? 0),
  to = Number(env.FLY_TO ?? 99);
/** The routine: until when in seconds, then steer (right is positive), throttle, boost, and how fast the view turns. */
const ROUTINE = [
  [1.2, 0, 0, 0, 0],
  [2.8, 0, 1, 0, 0],
  [4.4, 1, 0, 0, 0],
  [5.9, -1, 0, 0, 0],
  [7.2, 1, 0.3, 0, 0],
  [8.4, -1, 0.3, 0, 0],
  [10, 0, 1, 0, 0.9],
  [11.6, 0, 1, 1, 0],
  [14, 0, 0, 0, 0],
];

const stage = ([ship, skin]) => {
  localStorage.setItem('skyhenge-skins', JSON.stringify({ won: [ship], worn: { [ship]: true } }));
  game.toTitle();
  game.pick(ship);
  game.checkpoint = { ship: game.ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'islands' };
  game.start(true);
  game.skiff.setChassis(ship, skin);
  for (let i = 0; i < 200; i++) game.tick(1 / 60);
  if (game.state === 'PAUSED') game.resume();
  const s = game.skiff;
  s.reset(96, 128, 0.62, 60); // from here the way ahead is open sky
  s.pos.y = 58;
  game.rig.yaw = 0.62;
  game.rig.pitch = -0.06;
  game.rig.snap = true;
  const merge = game.touch.merge.bind(game.touch);
  window.fly = { steer: 0, throttle: 0, boost: 0, turn: 0 };
  game.touch.merge = (i, dt) => {
    merge(i, dt);
    i.steer = -fly.steer;
    i.throttle = fly.throttle;
    i.boost = !!fly.boost;
    i.analog = true;
    game.rig.yaw -= fly.turn * dt;
  };
};
const step = ([cam, n, q, show]) => {
  Object.assign(fly, q);
  for (let i = 0; i < n; i++) {
    game.elapsed = 0; // the enemies stay asleep
    game.time = 500;
    game.tick(1 / 60);
  }
  if (!show) return;
  game.touch?.sync();
  if (cam !== 'chase') {
    const c = game.camera,
      p = game.skiff.view,
      off = cam === 'side' ? { x: 12.5, y: 2.2, z: 1.5 } : { x: 0.01, y: 14, z: 3 };
    c.position.copy(p).add(off);
    c.up.set(0, 1, 0);
    c.lookAt(p.x, p.y, p.z + 1.5);
    c.fov = 48;
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    game.bend?.(1 / 30);
    game.turned();
  }
  game.draw();
};

if (!env.FLY_KEEP) build();
const browser = await openBrowser(),
  site = await serve(),
  { page, context, errors } = await openGame(browser, site.url, { w: W, h: H, phone: Math.min(W, H) < 500, seed: 7, scale: Number(env.FLY_SCALE ?? 1) });
await page.evaluate(`step = ${step}`);
for (const cam of cams) {
  const name = `${ship}-${skin}-${cam}${W < H ? '-upright' : ''}`,
    dir = path.join(out, name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  await page.evaluate(stage, [ship, skin]);
  await page.waitForTimeout(50);
  await page.evaluate(() => game.state === 'PAUSED' && game.resume());
  await page.addStyleTag({ content: cam === 'chase' && !env.FLY_CLEAN ? '#hud, #touch { visibility: visible }' : '#hud, #hud *, #touch, #touch *, button { visibility: hidden !important }' });
  const frames = Math.round(Math.min(to, ROUTINE.at(-1)[0]) * fps);
  for (let i = 0, n = 0; i < frames; i++) {
    const [, steer, throttle, boost, turn] = ROUTINE.find(r => i / fps < r[0]);
    const show = i >= from * fps;
    await page.evaluate(step, [cam, Math.round(60 / fps), { steer, throttle, boost, turn }, show]);
    if (!show) continue;
    await page.screenshot({ path: path.join(dir, String(n++).padStart(4, '0') + '.jpg'), type: 'jpeg', quality: 95 });
  }
  const film = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', path.join(dir, '%04d.jpg'), '-pix_fmt', 'yuv420p', '-crf', '17', path.join(out, name + '.mp4')]);
  console.log(`  ${name}${film.status === 0 ? '' : ' (no ffmpeg: frames only)'}`);
}
if (errors.length) console.log('  errors: ' + errors.join(' | '));
await context.close();
await browser.close();
site.stop();
process.exit();
