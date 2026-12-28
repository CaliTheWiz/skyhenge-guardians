/* Pictures and films of everything you fly into or shoot for a reward: bomb charges, sealed shells, ether barrels, speed
   rings and wind columns, as the game's own camera shows them. For judging their look by eye, before and after a change.

   node tests/pickups.mjs                        every picture, into shots/pickups/
   PICK_OUT=before node tests/pickups.mjs        into shots/before/, to set two versions side by side
   PICK_ONLY=charge,barrel                       only these scenes
   PICK_SIZE=844x390                             the default, a phone on its side; 390x844 is upright
   PICK_FILM=1                                   films instead: 30 frames a second, joined up when ffmpeg is installed
   PICK_KEEP=1                                   don't rebuild the game first

   Nothing here checks anything: look at the pictures. */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { SHOTS, build, openBrowser, openGame, serve } from './lib.mjs';

/** of: what to look at. back: how far away the picture is taken from. up: how far above it. near: how far off the ship
    waits, out of the picture behind the camera. fly: the ship flies through it instead, seen through the game's own
    camera, reaching it after so many seconds. act: what happens after `at` seconds. */
const SCENES = {
  charge: { of: 'game.bay.charges[1].p', back: 9, up: 1.5, near: 22, secs: 2 },
  chargeSky: { of: 'game.bay.charges[10].p', back: 10, up: 0.5, near: 24, secs: 2, look: 'keeper' },
  chargeFar: { of: 'game.bay.charges[0].p', back: 60, up: 6, near: 70, secs: 1 },
  chargeTake: { of: 'game.bay.charges[0].p', back: 50, up: 3, secs: 3.4, fly: 1.4 },
  chargeBack: { of: 'game.bay.charges[1].p', back: 9, up: 1.5, near: 22, secs: 2, first: 'game.stow(game.bay.charges[1]); for (let i = 0; i < 330; i++) (game.tick(1 / 60), hold())' },
  shell: { of: 'game.bay.shells[1].p', back: 12, up: 4, near: 24, secs: 4, shoot: 'game.bay.shells[1]' },
  barrel: { of: 'game.bay.barrels[3].p', back: 9, up: 3, near: 30, secs: 2 },
  barrelBlow: { of: 'game.bay.barrels[3].p', back: 38, up: 9, near: 42, secs: 3, at: 0.4, act: 'game.bay.light(game.bay.barrels[3], 0.3)' },
  barrelNear: { of: 'game.bay.barrels[3].p', back: 14, up: 5, near: 18, secs: 3, at: 0.4, act: 'game.bay.light(game.bay.barrels[3], 0.3)' },
  ring: { of: 'game.world.rings[2]', back: 20, up: 2, near: 40, secs: 2 },
  ringPass: { of: 'game.world.rings[2]', back: 50, up: 0, secs: 3, fly: 1.4 },
  wind: { of: '({ x: game.world.drafts[0].x, y: 72, z: game.world.drafts[0].z })', back: 40, up: 0, near: 46, secs: 2 },
  windIn: { of: '({ x: game.world.drafts[0].x, y: 72, z: game.world.drafts[0].z })', back: 40, up: 0, secs: 3, fly: 1.4 },
};
const out = path.join(SHOTS, process.env.PICK_OUT ?? 'pickups'),
  names = process.env.PICK_ONLY?.split(',') ?? Object.keys(SCENES),
  [W, H] = (process.env.PICK_SIZE ?? '844x390').split('x').map(Number),
  film = !!process.env.PICK_FILM;

/** The ship stays where it was put (or on its way in) and nothing shoots at it. */
const hold = () => {
  const s = game.skiff,
    k = window.pick;
  s.pos.lerpVectors(k.from, k.end, k.go);
  s.vel.copy(k.vel);
  s.hp = s.st.hull;
  game.elapsed = 0;
  game.time = 500;
  game.rig.yaw = k.yaw;
  game.rig.pitch = k.pitch;
};
const stage = v => {
  game.toTitle();
  game.checkpoint = { ship: game.ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at: v.look ?? 'islands' };
  game.start(true);
  for (let i = 0; i < 200; i++) game.tick(1 / 60);
  if (game.state === 'PAUSED') game.resume();
  game.drones.dismiss();
  const t = new Function('return ' + v.of)(),
    s = game.skiff,
    at = s.pos.clone().set(t.x, t.y, t.z);
  let from = null;
  const first = t.yaw !== undefined ? t.yaw + 0.25 : 0.6;
  for (let up = v.up; up < v.up + 30 && !from; up += 5)
    for (let k = 0; k < 24 && !from; k++) {
      const a = first + (k / 24) * Math.PI * 2,
        p = at.clone().add({ x: Math.sin(a) * v.back, y: up, z: Math.cos(a) * v.back }),
        clear = at.clone().add({ x: 0, y: 2.5, z: 0 });
      if (game.world.sight(p, clear) && !game.world.solid(p.x, p.y - 2, p.z) && !game.world.solid(p.x + Math.sin(a) * 9, p.y + 2, p.z + Math.cos(a) * 9)) from = p;
    }
  if (!from) throw new Error('no clear view');
  const eye = from.clone();
  if (!v.fly) from = at.clone().add(eye.clone().sub(at).setLength(v.near));
  const d = at.clone().sub(from),
    yaw = Math.atan2(-d.x, -d.z);
  s.reset(from.x, from.z, yaw, from.y);
  s.mark.y = from.y;
  const end = v.fly ? at.clone().addScaledVector(d.clone().normalize(), 30) : from;
  window.pick = { from, end, eye, at, go: 0, vel: d.clone().normalize().multiplyScalar(v.fly ? d.length() / v.fly : 0), yaw, pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)), t: 0, done: false };
  game.rig.snap = true;
  hold();
  for (let i = 0; i < 30; i++) (game.tick(1 / 60), hold());
  if (v.first) new Function('hold', v.first)(hold);
};
const step = ([v, show]) => {
  const k = window.pick;
  for (let i = 0; i < 2; i++) {
    k.t += 1 / 60;
    if (v.fly) {
      const whole = k.end.distanceTo(k.from);
      k.go = Math.min(1, (k.vel.length() * k.t) / whole);
    }
    if (v.act && !k.done && k.t > v.at) {
      k.done = true;
      new Function(v.act)();
    }
    if (v.shoot && k.t > 0.5 + (k.n ?? 0) * 0.45) {
      k.n = (k.n ?? 0) + 1;
      const h = new Function('return ' + v.shoot)();
      if (h.hp > 0) game.chip(h, 1);
    }
    game.tick(1 / 60);
    hold();
  }
  if (!show) return;
  game.touch?.sync();
  if (!v.fly) {
    const c = game.camera;
    c.clearViewOffset();
    c.fov = 55;
    c.position.copy(k.eye);
    c.up.set(0, 1, 0);
    c.lookAt(k.at);
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    game.world.lightAt?.(k.at);
    game.world.followRim(c);
    game.turned?.(); // a cut, not a turn: without this it would smear
  }
  game.draw();
};

if (!process.env.PICK_KEEP) build();
fs.mkdirSync(out, { recursive: true });
const browser = await openBrowser(),
  site = await serve(),
  { page, context, errors } = await openGame(browser, site.url, { w: W, h: H, phone: Math.min(W, H) < 500, seed: 7, scale: film ? 1 : 2 });
await page.addStyleTag({ content: '.bare > *:not(#view) { visibility: hidden !important }' });
await page.evaluate(`hold = ${hold}; step = ${step}`);
for (const n of names) {
  const v = SCENES[n],
    dir = path.join(out, n);
  await page.evaluate(stage, v);
  await page.evaluate(on => document.body.classList.toggle('bare', on), !v.fly);
  await page.waitForTimeout(50);
  await page.evaluate(() => game.state === 'PAUSED' && game.resume());
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const frames = Math.round(v.secs * 30);
  for (let i = 0; i < frames; i++) {
    const show = film || i % 6 === 5;
    await page.evaluate(step, [v, show]);
    if (show) await page.screenshot({ path: path.join(dir, String(film ? i : (i - 5) / 6).padStart(4, '0') + '.png') });
  }
  if (film) spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', path.join(dir, '%04d.png'), '-pix_fmt', 'yuv420p', '-crf', '18', path.join(out, n + '.mp4')]);
  console.log('  ' + n);
}
if (errors.length) console.log('  errors: ' + errors.join(' | '));
await context.close();
await browser.close();
site.stop();
process.exit();
