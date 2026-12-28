/* Films the opening as a player sees it, words included, for judging its framing and its pace. Nothing here checks anything:
   watch it.

   node tests/opening.mjs                 upright phone, into shots/opening/
   OPEN_SIZE=852x393 node tests/opening.mjs   another size (1280x720 and up counts as a computer)
   OPEN_SCALE=2                           a sharper film
   OPEN_EVERY=30                          only every 30th frame, at 60 a second, as one sheet of stills: quick to look over
   OPEN_NOTCH=1                           with room kept free for the notch
   OPEN_NAME=before                       another name for the film
   OPEN_KEEP=1                            don't rebuild the game first */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { SHOTS, build, openBrowser, openGame, serve } from './lib.mjs';

const env = process.env,
  [W, H] = (env.OPEN_SIZE ?? '393x852').split('x').map(Number),
  every = Number(env.OPEN_EVERY ?? 2),
  sheet = every > 4,
  phone = Math.min(W, H) < 500,
  name = env.OPEN_NAME ?? `${W}x${H}`,
  out = path.join(SHOTS, 'opening'),
  dir = path.join(out, name),
  insets = env.OPEN_NOTCH ? (W > H ? { left: 59, right: 59, top: 0, bottom: 21 } : { left: 0, right: 0, top: 59, bottom: 34 }) : null;

if (!env.OPEN_KEEP) build();
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir, { recursive: true });
const browser = await openBrowser(),
  site = await serve(),
  { page, errors } = await openGame(browser, site.url, { w: W, h: H, phone, insets, story: true, tap: true, seed: 5, scale: Number(env.OPEN_SCALE ?? 1) });
await page.evaluate(() => {
  // the words and the cuts fade by the real clock, and a frame here takes as long as it takes: put them on the film's clock
  const seen = new Map();
  let now = 0;
  window.film = frames => {
    for (let i = 0; i < frames; i++) (game.tick(1 / 60), (now += 1000 / 60));
    game.touch.sync();
    game.draw();
    for (const a of document.getAnimations()) {
      if (!seen.has(a)) seen.set(a, now);
      a.pause();
      a.currentTime = now - seen.get(a);
    }
    return [game.state, game.story.shot];
  };
});
await page.waitForFunction(() => getComputedStyle(document.getElementById('load')).visibility === 'hidden');
for (const id of ['#tap', '#newGame', '#launch']) await (phone ? page.tap(id) : page.click(id));
const cuts = [];
let n = 0,
  after = 0,
  was = -1;
// on into the first second of the run, to see it follow on
while (after * every < 60 && n * every < 3600) {
  const [state, shot] = await page.evaluate(k => film(k), n ? every : 1);
  if (shot !== was) cuts.push(`${shot < 0 ? 'run' : shot + 1} at ${((n * every) / 60).toFixed(1)}`);
  was = shot;
  if (state !== 'STORY') after++;
  await page.screenshot({ path: path.join(dir, String(n++).padStart(4, '0') + '.png') });
}
const ff = args => spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(60 / every), '-i', path.join(dir, '%04d.png'), ...args]).status === 0,
  file = path.join(out, name + (sheet ? '.jpg' : '.mp4')),
  cols = W > H ? 5 : 12,
  ok = sheet
    ? ff(['-vf', `scale=${W > H ? 400 : 200}:-1,tile=${cols}x${Math.ceil(n / cols)}`, '-frames:v', '1', '-q:v', '3', file])
    : ff(['-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-pix_fmt', 'yuv420p', '-crf', '19', '-movflags', '+faststart', file]);
console.log(`  ${name}: ${n} frames, ${ok ? file : 'no ffmpeg, so frames only'}\n  shots: ${cuts.join(', ')}${errors.length ? '\n  errors: ' + errors.join(' | ') : ''}`);
await browser.close();
site.stop();
process.exit();
