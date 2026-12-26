/* Takes pictures of the ships in src/drafts.ts, which are not in the game yet, beside the ships that are.

   node tests/drafts.mjs                    every subject from every side, into shots/drafts/
   DRAFT_WHO=squid,phantom:relic            only these: a draft's key, or a ship's id with :relic for its skin
   DRAFT_VIEWS=behind,front                 only these views
   DRAFT_SIZE=640x480  DRAFT_SCALE=2        picture size and sharpness
   DRAFT_POSE=fly                           as it looks at speed, rather than hovering (also: boost)
   DRAFT_CLIP=36                            so many frames of each moving, twelve to the second, into shots/drafts/clip/
   DRAFT_FPS=20  DRAFT_PACE=0.37            a clip's frames to the second, and how hard the ship is flown in it

   Nothing here checks anything: look at the pictures. */
import fs from 'node:fs';
import path from 'node:path';
import { SHOTS, build, openBrowser, openGame, serve } from './lib.mjs';

/** Where the camera sits and what it looks at, measured from the ship: x to its right, y up, z behind it. */
const VIEWS = {
  // the game's own camera, as in play
  chase: { chase: true },
  rear: { eye: [7.6, 6.2, 14.5], at: [0, 0, 0.7], fov: 25 },
  front: { eye: [-11.5, 4.6, -12.5], at: [0, 0.1, 0.5], fov: 25 },
  side: { eye: [-20, 1.2, 0.5], at: [0, 0.2, 0.5], fov: 25 },
  above: { eye: [0.01, 24, 1.0], at: [0, 0, 0.9], fov: 25 },
};
const POSES = {
  hover: { pace: 0, boost: 0 },
  fly: { pace: 0.8, boost: 0 },
  boost: { pace: 1, boost: 1 },
};

const setup = () => {
  game.checkpoint = { score: 0, at: 'islands' };
  game.start(true);
  game.drones.dismiss();
  game.crystals.reset();
  for (let i = 0; i < 90; i++) game.tick(1 / 60);
  game.world.seal(false, true);
  game.keeper.lay(0, 110, 400, 1, 0, 0);
};
/** Where in its stroke each draft is caught, in radians: arms part open, wings spread. */
const STROKE = { squid: 2.45, squidRelic: 2.45, bat: 1.6, batRelic: 3.6, hummer: 0.5, hummerRelic: 0.5 };
/** Puts a hull on the player's ship. A draft is built afresh each time, so that its rhythm starts from nothing. */
const wear = who => {
  const s = game.skiff,
    d = window.drafts[who];
  if (window.made) s.root.remove(window.made.group);
  window.made = window.beat = null;
  if (!d) {
    const [kind, skin] = who.split(':');
    s.setChassis(kind, skin || 'craft');
    return;
  }
  s.setChassis('interceptor');
  const h = (window.made = d.make(s.mats));
  window.beat = d.beat;
  s.root.add(h.group);
  for (const b of [...Object.values(s.bodies), ...s.relics.values()]) b.group.visible = false;
  s.body = h;
  h.dress();
  s.pods = h.pods;
  s.gunAt = h.gun;
  // the light of the ship: the same sums setChassis does
  s.st = { ...s.st, glow: d.glow };
  const [r, g, b] = d.glow,
    top = Math.max(r, g, b);
  s.gem.color.setRGB(0.04 + (r / top) * 0.5, 0.04 + (g / top) * 0.5, 0.04 + (b / top) * 0.5);
  s.gem.emissive.setRGB(r / top, g / top, b / top).multiplyScalar(0.07);
  s.film.color.setRGB(r / top, g / top, b / top).lerp({ r: 1, g: 1, b: 1 }, 0.22);
  s.film.emissive.copy(s.gem.emissive).multiplyScalar(3);
};
const pose = ([v, p, spot, frames, stroke]) => {
  const s = game.skiff,
    [x, z, yaw, up] = spot,
    h = game.world.ground(x, z, 60) + up;
  s.reset(x, z, yaw, 60);
  s.pos.y = s.mark.y = h;
  for (let i = 0; i < frames; i++) {
    game.tick(1 / 60);
    s.pos.set(x, h, z);
    s.vel.set(0, 0, 0);
  }
  // let the hull settle into the pose asked for: its joints follow with a lag
  const m = { ...s.motion, ...p, steer: 0, drift: 0, turn: 0, rise: 0, dt: 1 / 60 };
  for (let i = 0; i < 40; i++) {
    m.t += 1 / 60;
    if (!window.beat || p.pace) s.body.flex(m);
  }
  if (window.beat && !p.pace) {
    // a draft hovering has run at its own beat since it was built: carry it on to the point asked for
    const TAU = Math.PI * 2,
      now = (window.beat * frames) / 60,
      on = (((stroke - now) % TAU) + TAU) % TAU;
    s.body.flex({ ...m, dt: on / window.beat });
  }
  s.root.updateMatrixWorld(true);
  if (v.chase) {
    game.world.lightAt?.(s.pos);
    return game.draw();
  }
  s.arc.visible = s.pool.visible = false;
  const c = game.camera,
    V = c.position.constructor,
    eye = new V(...v.eye).applyMatrix4(s.root.matrixWorld),
    at = new V(...v.at).applyMatrix4(s.root.matrixWorld);
  c.clearViewOffset();
  c.fov = v.fov;
  c.position.copy(eye);
  c.up.set(0, 1, 0);
  c.lookAt(at);
  c.updateProjectionMatrix();
  c.updateMatrixWorld();
  game.world.followSun(s.view, c.position.x < at.x ? 0.5 : -0.5, c.position.z < at.z ? 0.5 : -0.5);
  game.world.lightAt?.(s.pos);
  game.world.followRim(c);
  game.world.dive(c.position.y);
  game.grade.uniforms.uVeil.value = 0;
  game.grade.uniforms.uFast.value = 0;
  game.draw();
};

/** How hard each draft is flown for a clip, chosen so that its rhythm comes round as the clip ends. */
const CLIP_PACE = { squid: 0.9, squidRelic: 0.9, bat: 0.72, batRelic: 0.45, hummer: 0.5, hummerRelic: 0.5 };
const step = ([pace, fps]) => {
  const s = game.skiff,
    m = (window.clipM ??= { ...s.motion, pace: 0, boost: 0, steer: 0, drift: 0, turn: 0, rise: 0 });
  m.pace = pace;
  m.dt = 1 / fps;
  m.t += m.dt;
  s.body.flex(m);
  game.draw();
};

const out = path.join(SHOTS, process.env.DRAFT_OUT ?? 'drafts'),
  views = process.env.DRAFT_VIEWS?.split(',') ?? Object.keys(VIEWS),
  scale = Number(process.env.DRAFT_SCALE) || 1,
  [W, H] = (process.env.DRAFT_SIZE ?? '960x640').split('x').map(Number),
  poseName = process.env.DRAFT_POSE ?? 'hover',
  // x, z, heading and height above the ground: a clear stretch of sky, with the sun behind the camera's shoulder
  spot = (process.env.DRAFT_SPOT ?? '22,36,2.97,9').split(',').map(Number),
  frames = Number(process.env.DRAFT_FRAMES ?? 3),
  clip = Number(process.env.DRAFT_CLIP ?? 0);
if (!process.env.DRAFT_KEEP) build();
fs.mkdirSync(path.join(out, clip ? 'clip' : ''), { recursive: true });
const browser = await openBrowser(),
  site = await serve(),
  { page, context, errors } = await openGame(browser, site.url, { w: W, h: H, seed: 3, scale });
await page.addStyleTag({ content: 'body > *:not(#view){display:none !important}' });
await page.evaluate(setup);
const who = process.env.DRAFT_WHO?.split(',') ?? (await page.evaluate(() => Object.keys(window.drafts)));
for (const w of who) {
  for (const v of views) {
    await page.evaluate(wear, w);
    await page.evaluate(pose, [VIEWS[v], POSES[poseName], spot, VIEWS[v].chase ? 90 : frames, Number(process.env.DRAFT_STROKE ?? STROKE[w] ?? 0)]);
    await page.evaluate(() => game.draw()); // again, so that moving the camera into place is not taken for a turn and blurred
    await page.screenshot({ path: path.join(out, `${w.replace(':', '-')}-${v}${poseName === 'hover' ? '' : '-' + poseName}.png`) });
    for (let f = 0; f < clip; f++) {
      if (!f) await page.evaluate(() => (window.clipM = null));
      await page.evaluate(step, [Number(process.env.DRAFT_PACE ?? CLIP_PACE[w] ?? 0.5), Number(process.env.DRAFT_FPS ?? 12)]);
      await page.screenshot({ path: path.join(out, 'clip', `${w.replace(':', '-')}-${v}-${String(f).padStart(3, '0')}.png`) });
    }
  }
  console.log('  ' + w);
}
if (errors.length) console.log('  errors: ' + errors.join(' | '));
await context.close();
await browser.close();
site.stop();
process.exit();
