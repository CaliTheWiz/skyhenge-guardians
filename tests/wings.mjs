/* Films the Sky Dragon in flight, for judging whether its wings carry it, which a still picture can't show.

   node tests/wings.mjs               into shots/wings/
   WINGS_OUT=before                   into shots/before/, to set two versions side by side
   WINGS=side,behind,fight,hang       which: at home from its side and from behind and above, and in the fight on its way
                                      somewhere, from its side, and hanging in one place, from the ship
   WINGS_SIZE=390x844                 844x390 (sideways) is the default
   WINGS_FPS=60  WINGS_SECS=8         30 and 12 are the default
   WINGS_KEEP=1                       don't rebuild the game first

   It prints how far the strokes lift the chest and how much its speed changes. Nothing here checks anything: watch the films. */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { SHOTS, build, openBrowser, openGame, serve } from './lib.mjs';

const env = process.env,
  out = path.join(SHOTS, env.WINGS_OUT ?? 'wings'),
  [W, H] = (env.WINGS_SIZE ?? '844x390').split('x').map(Number),
  fps = Number(env.WINGS_FPS ?? 30),
  secs = Number(env.WINGS_SECS ?? 12),
  views = (env.WINGS ?? 'side,behind,fight,hang').split(',');

const stage = view => {
  chance(7);
  const k = game.keeper,
    s = game.skiff,
    fight = view === 'fight' || view === 'hang',
    V = (x, y, z) => s.pos.clone().set(x, y, z);
  game.toTitle();
  game.pick('interceptor');
  game.checkpoint = { ship: game.ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'keeper' };
  game.start(true);
  if (!fight) game.goHome();
  if (game.state === 'PAUSED') game.resume();
  const far = fight ? V(26, -100, 146) : V(-262, 92, -120),
    keep = () => {
      s.hull = s.st.hull;
      s.safe = 9;
      s.pos.copy(far);
      s.vel.set(0, 0, 0);
    };
  if (fight) {
    k.spot.set(20, -128, 210);
    k.lay(20, -188, 210, 0, 1, 0);
    const until = view === 'hang' ? () => k.mode === 'hold' && k.modeT > 1 : () => k.mode === 'cross' && k.modeT > 0.8;
    for (let i = 0; i < 6000 && !until(); i++) (keep(), game.tick(1 / 60));
    if (view === 'hang') k.gap = 99;
  } else {
    k.settle();
    k.top = null;
    k.waits = false;
    k.to('cross');
    k.lay(-130, 90, 150, 1, 0, 0.3);
    k.speed = 30;
    k.set('soar');
    for (let i = 0; i < 120; i++) (keep(), game.tick(1 / 60));
  }
  window.wings = { keep, at: k.pos.clone(), v: k.k.v.clone(), rows: [], view };
};
const step = ([n, show]) => {
  const k = game.keeper,
    { at, v, rows, view, keep } = wings,
    s = game.skiff;
  for (let i = 0; i < n; i++) {
    keep();
    if (view === 'hang') k.gap = 99;
    game.tick(1 / 60);
    // the lens keeps to its way on the whole, and not to every stroke, or none of them would show
    v.lerp(k.k.v, 0.02);
    at.addScaledVector(v, 1 / 60).lerp(k.pos, 0.02);
    rows.push([k.body.bob.y, k.speed, k.mode]);
  }
  if (!show) return;
  game.touch?.sync();
  const c = game.camera,
    a = k.yaw.x,
    put = (side, up, ahead) => at.clone().set(at.x + Math.cos(a) * side + Math.sin(a) * ahead, at.y + up, at.z - Math.sin(a) * side + Math.cos(a) * ahead);
  c.clearViewOffset();
  if (view === 'behind') c.position.copy(put(30, 34, -92));
  // hanging there it faces the ship, and the way between them is clear
  else if (view === 'hang') c.position.copy(s.pos).sub(at).setLength(100).add(at);
  else c.position.copy(put(view === 'side' ? -105 : -95, view === 'side' ? 8 : 4, 24));
  c.up.set(0, 1, 0);
  c.lookAt(put(0, 0, view === 'behind' ? 10 : -4));
  c.fov = 50;
  c.updateProjectionMatrix();
  c.updateMatrixWorld();
  game.bend?.(1 / 30);
  game.turned();
  game.draw();
};

if (!env.WINGS_KEEP) build();
const browser = await openBrowser(),
  site = await serve(),
  { page, context, errors } = await openGame(browser, site.url, { w: W, h: H, phone: Math.min(W, H) < 500, seed: 7 });
await page.evaluate(`step = ${step}`);
await page.addStyleTag({ content: 'body.bare > *:not(#view) { display: none !important }' });
for (const view of views) {
  const dir = path.join(out, view);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  await page.evaluate(stage, view);
  await page.evaluate(() => document.body.classList.add('bare'));
  for (let i = 0; i < secs * fps; i++) {
    await page.evaluate(step, [Math.round(60 / fps), true]);
    await page.screenshot({ path: path.join(dir, String(i).padStart(4, '0') + '.jpg'), type: 'jpeg', quality: 92 });
  }
  const film = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', path.join(dir, '%04d.jpg'), '-pix_fmt', 'yuv420p', '-crf', '18', path.join(out, view + '.mp4')]),
    rows = await page.evaluate(() => wings.rows),
    span = j => [Math.min(...rows.map(r => r[j])), Math.max(...rows.map(r => r[j]))].map(x => x.toFixed(1)).join(' to ');
  console.log(`  ${view}: chest ${span(0)} m, speed ${span(1)} m/s, ${[...new Set(rows.map(r => r[2]))]}${film.status === 0 ? '' : ' (no ffmpeg: frames only)'}`);
}
if (errors.length) console.log('  errors: ' + errors.slice(0, 4).join(' | '));
await context.close();
await browser.close();
site.stop();
process.exit();
