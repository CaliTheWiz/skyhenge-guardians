/* Films a bomb as it happens in play: the ship faces a group of enemies on the islands, throws it, and the camera stays put
   until it is over. For showing an effect before and after a change, moving, at phone size.

   node tests/clips.mjs                          the two bombs that hang in the air, into shots/clips/
   CLIP_SHIPS=dragonfly,vanguard node tests/clips.mjs   other ships (ids as in saves)
   CLIP_OUT=before node tests/clips.mjs          into shots/before/, to set two versions side by side
   CLIP_SIZE=390x844                             upright; 844x390 (sideways) is the default
   CLIP_CLOSE=1                                  a second take from close by with the ship and the buttons out of the
                                                 picture, where the detail shows
   CLIP_CHARGES=5                                how many charges the bomb has in it, 0 by default
   CLIP_KEEP=1                                   don't rebuild the game first

   It saves numbered frames, 30 a second, and joins them into a film when ffmpeg is installed. Nothing here checks
   anything: watch the films. */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { SHOTS, build, openBrowser, openGame, serve } from './lib.mjs';

const out = path.join(SHOTS, process.env.CLIP_OUT ?? 'clips'),
  ships = (process.env.CLIP_SHIPS ?? 'orrery,phantom').split(','),
  [W, H] = (process.env.CLIP_SIZE ?? '844x390').split('x').map(Number),
  takes = process.env.CLIP_CLOSE ? ['far', 'close'] : ['far'],
  CHARGES = Number(process.env.CLIP_CHARGES) || 0,
  SECONDS = { orrery: 8.2, phantom: 5.2, interceptor: 3.2, vanguard: 3.4, dragonfly: 2.6, needle: 3.6, shard: 2.6 };
/** The close take: the camera leaves the ship, goes part of the way and watches the bomb from there. */
const closeUp = () => {
  const c = game.camera,
    b = game.bay.bombs.items.find(q => q.life > 0),
    F = game.rig.sight();
  if (b && b.kind !== 'swarm') window.clip.look = b.p.clone(); // the swarm opens at once: watch what its seekers are after
  window.clip.look ??= window.clip.foe.pos.clone();
  c.position.copy(window.clip.at).addScaledVector(F, 16).add({ x: 0, y: 5, z: 0 });
  c.up.set(0, 1, 0);
  c.lookAt(window.clip.look);
  c.updateMatrixWorld();
  game.bend?.(1 / 30); // older versions have no bending
  game.turned(); // the jump from the ship's camera is a cut, not a turn: without this it would smear
  game.draw();
};

/** Puts the ship in front of the first crystal guard it has a clear view of, `back` metres from it, looking at it. */
const stage = ([ship, back]) => {
  game.toTitle();
  game.pick(ship);
  game.checkpoint = { ship: game.ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'islands' };
  game.start(true);
  for (let i = 0; i < 240; i++) game.tick(1 / 60);
  if (game.state === 'PAUSED') game.resume();
  const s = game.skiff,
    foes = game.drones.list.filter(f => f.alive); // the guards circling each crystal: a bomb thrown at one catches the crystal and its turrets too
  let best = null;
  for (const f of foes)
    for (let k = 0; k < 12 && !best; k++) {
      const a = (k / 12) * Math.PI * 2,
        from = f.pos.clone().add({ x: Math.cos(a) * back, y: -back * 0.2, z: Math.sin(a) * back }); // from below, so the bomb hangs clear above the ship
      if (game.world.sight(from, f.pos) && !game.world.solid(from.x, from.y - 4, from.z) && game.world.span(from, { x: 0, y: -1, z: 0 }, 60) > 8) best = { f, from };
    }
  if (!best) throw new Error('no enemy with a clear view');
  const { f, from } = best,
    d = f.pos.clone().sub(from),
    yaw = Math.atan2(-d.x, -d.z);
  s.reset(from.x, from.z, yaw, from.y);
  s.pos.copy(from);
  s.mark.y = from.y;
  game.rig.yaw = yaw;
  game.rig.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
  game.rig.snap = true;
  window.clip = { at: from.clone(), foe: f };
  hold();
  for (let i = 0; i < 30; i++) (game.tick(1 / 60), hold());
};
/** The ship stays where it was put and the enemies stay asleep, so every take is framed alike. */
const hold = () => {
  const s = game.skiff;
  s.pos.copy(window.clip.at);
  s.vel.set(0, 0, 0);
  s.hp = s.st.hull;
  game.elapsed = 0;
  game.time = 500;
};
const step = () => {
  for (let i = 0; i < 2; i++) (game.tick(1 / 60), hold());
  game.touch?.sync();
  game.draw();
};
const load = n => (game.charges = n);
const throwIt = () => {
  game.bombT = 0;
  game.bombGap = 0;
  game.bombBuffer = 1;
  game.bomb();
};

if (!process.env.CLIP_KEEP) build();
fs.mkdirSync(out, { recursive: true });
const browser = await openBrowser(),
  site = await serve(),
  { page, context, errors } = await openGame(browser, site.url, { w: W, h: H, phone: Math.min(W, H) < 500, seed: 7 });
await page.evaluate(`hold = ${hold}; step = ${step}; closeUp = ${closeUp}`);
for (const ship of ships)
  for (const take of takes) {
    const name = `${ship}-${take}${W < H ? '-upright' : ''}${CHARGES ? '-' + CHARGES : ''}`,
      dir = path.join(out, name);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    await page.evaluate(stage, [ship, 52]);
    await page.waitForTimeout(50);
    await page.evaluate(() => game.state === 'PAUSED' && game.resume());
    await page.addStyleTag({ content: take === 'close' ? '#hud, #touch { visibility: hidden !important }' : '#hud, #touch { visibility: visible }' });
    await page.evaluate(load, CHARGES);
    const frames = Math.round((SECONDS[ship] ?? 5) * 30);
    for (let i = 0; i < frames; i++) {
      if (i === 12) await page.evaluate(throwIt);
      await page.evaluate(step);
      if (take === 'close') await page.evaluate(closeUp);
      await page.screenshot({ path: path.join(dir, String(i).padStart(4, '0') + '.png') });
    }
    const film = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', path.join(dir, '%04d.png'), '-pix_fmt', 'yuv420p', '-crf', '18', path.join(out, name + '.mp4')]);
    console.log(`  ${name}: ${frames} frames${film.status === 0 ? ', ' + path.join(out, name + '.mp4') : ' (no ffmpeg: frames only)'}`);
  }
if (errors.length) console.log('  errors: ' + errors.join(' | '));
await context.close();
await browser.close();
site.stop();
process.exit();
