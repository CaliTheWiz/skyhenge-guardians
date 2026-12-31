/* Shared by every test: builds the game, serves it from a sub-folder the way GitHub Pages does, and opens a browser. */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/** Where the game that is tested lies. Point BUILD_DIR at an older build to take the same pictures of it. */
export const OUT = process.env.BUILD_DIR ?? path.join(ROOT, '.test-build');
export const SHOTS = path.join(ROOT, 'shots');
const BASE = '/skyhenge-guardians/';
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
};

/** A build in Vite's `test` mode. It is the real game, plus `window.game` when the address ends in #debug. */
export const build = () => {
  const vite = path.join(ROOT, 'node_modules/vite/bin/vite.js'),
    r = spawnSync(process.execPath, [vite, 'build', '--mode', 'test', '--outDir', OUT, '--logLevel', 'error'], {
      cwd: ROOT,
      encoding: 'utf8',
    });
  if (r.status !== 0) throw new Error(r.stdout + r.stderr);
};
/** `hide` holds paths to answer with 404, for testing a host that misbehaves. */
export const serve = async () => {
  const hide = new Set(),
    server = http.createServer((q, r) => {
      const url = q.url.split('?')[0],
        full = path.join(OUT, path.normalize(url.slice(BASE.length) || 'index.html'));
      if (!url.startsWith(BASE) || hide.has(url) || !full.startsWith(OUT) || !fs.existsSync(full)) {
        r.writeHead(404);
        return r.end('not found');
      }
      r.writeHead(200, { 'content-type': TYPES[path.extname(full)] ?? 'application/octet-stream' });
      r.end(fs.readFileSync(full));
    });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  return {
    url: `http://localhost:${server.address().port}${BASE}`,
    base: BASE,
    hide,
    stop: () => {
      server.close();
      server.closeAllConnections();
    },
  };
};

const CHROMES = [
  process.env.CHROME_PATH,
  '/opt/pw-browsers/chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
];
const LAUNCH = {
  executablePath: CHROMES.find(p => p && fs.existsSync(p)),
  // the flags draw 3D in software, so this works on machines with no graphics card
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
};
export const openBrowser = async () => {
  const { chromium } = await import('playwright');
  try {
    return await chromium.launch(LAUNCH);
  } catch (e) {
    throw new Error('No browser found for the tests. Install Chrome, or run: npx playwright install chromium\n' + e.message);
  }
};

/** Two pages load at a time and the others wait their turn. Loading draws in software and takes all a machine has, so five at once ran out of time. */
let loading = 0;
/** Milliseconds a page may take to load. Alone it takes 6 s, but beside others that are flying a run it can take over two minutes. */
const SLOW = 300000;
const queue = [],
  turn = async load => {
    if (loading >= 2) await new Promise(go => queue.push(go));
    else loading++;
    try {
      await load();
    } finally {
      if (queue.length) queue.shift()(); // hands its place on
      else loading--;
    }
  };

/** Opens the game and waits until it is ready. With `debug`, `window.game` exists and nothing moves until a test calls
    game.tick(). Without it, the game runs exactly as a player gets it. `seed` is where chance starts from, and is the same every time, so
    that a test which passed goes on passing until something changes. `SEED=5 npm test` starts it elsewhere, to look for rare trouble. Runs begin in the canyon
    unless `tunnel` is set. Save 1 is from before ships had to be won, so all can be flown, unless `fresh` is set. `before` runs in
    the page ahead of the game, to leave saves for it to find. The menu is turned to Save 1's ships, where #launch is, unless
    `tap` is set. With ROUGH in the environment, as tests/run.mjs sets it for most, a page with
    `debug` is drawn small, and what is on it is handed to the graphics chip only when it is first seen: a test that counts what the chip holds needs `sharp`. `desert` loads Sandhenge at once, which otherwise waits until somebody has a home. */
export const openGame = async (browser, url, { w = 1280, h = 720, phone = false, debug = true, insets = null, seed = +(process.env.SEED ?? 1), scale = 1, tunnel = false, fresh = false, before = null, tap = false, desert = false, sharp = !process.env.ROUGH } = {}) => {
  // Every page has a browser to itself. The pages of one browser share what draws for them, and beside two that fly, a third could wait for ever to load.
  const own = await browser.browserType().launch(LAUNCH),
    context = await own.newContext({ viewport: { width: w, height: h }, hasTouch: phone, isMobile: phone, deviceScaleFactor: scale }),
    page = await context.newPage(),
    errors = [];
  context.on('close', () => own.close());
  page.setDefaultTimeout(120000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  page.on('response', r => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
  if (insets) {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets });
  }
  if (!fresh) await page.addInitScript(() => localStorage.setItem('skyhenge-story', '1'));
  // the ship won off the way is never part of an old save, so it is given to the ones that say nothing of what they have won
  if (!fresh && !before) await page.addInitScript(() => localStorage.getItem('skyhenge-levels') ?? localStorage.setItem('skyhenge-levels', '{"all":true,"beaten":["foxwood"]}'));
  if (!tunnel)
    await page.addInitScript(() => {
      // every save has been through the tunnel
      for (const k of ['skyhenge-tunnel', 'skyhenge-2-tunnel', 'skyhenge-3-tunnel']) localStorage.setItem(k, '1');
    });
  if (before) await page.addInitScript(before);
  // short names for the worlds, which the game itself knows only by their ids
  if (debug) await page.addInitScript(() => {
    let game;
    Object.defineProperty(window, 'game', {
      get: () => game,
      set: g => {
        game = g;
        Object.defineProperties(g, { sand: { get: () => g.lands.sandhenge ?? null }, fox: { get: () => g.lands.foxwood?.fox ?? null } });
        g.goSand = (again = g.state !== 'TITLE' && !!g.sand?.on && !['roam', 'free'].includes(g.sand.state), late = false, free = false) => g.go('sandhenge', { again, late, free });
        g.intoWood = (act = 0) => g.go('foxwood', { act });
      },
    });
  });
  await page.addInitScript(s => {
    window.chance = from => (s = from); // starts chance again from there, whatever the game has used of it so far
    Math.random = () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }, seed);
  await turn(async () => {
    await page.goto(url + (debug ? (sharp ? '' : '?rough') + '#debug' : ''), { timeout: SLOW });
    // `.on`, because the message is always laid out and only hidden, so its height says nothing
    await page.waitForFunction(() => document.body.classList.contains('ready') || document.getElementById('fail').classList.contains('on'), null, { timeout: SLOW });
    if (debug) await page.waitForFunction(() => window.game, null, { timeout: SLOW });
  });
  if (debug && !tap) await hangar(page);
  if (desert) await page.evaluate(() => game.fetch('sandhenge'));
  return { page, context, errors };
};
/** Closes the page and opens it again, as a player who comes back later. */
export const reopen = page =>
  turn(async () => {
    await page.reload({ timeout: SLOW });
    await page.waitForFunction(() => window.game && document.body.classList.contains('ready'), null, { timeout: SLOW });
  });
/** Goes to the page where a ship is picked and a run is started, for the save in use. */
export const hangar = page => page.evaluate(() => (game.state !== 'TITLE' && game.toTitle(), game.menu.hangar()));
/** Plugs in a make-believe Xbox controller. `set` says what is held down: { b: [button numbers], l: [x, y], r: [x, y] }, with
    triggers 6 and 7 among the buttons. `null` unplugs it. */
export const controller = async page => {
  await page.evaluate(() => {
    window.pads = [];
    navigator.getGamepads = () => window.pads;
  });
  return (now = {}) =>
    page.evaluate(s => {
      window.pads = s && [
        {
          index: 0,
          id: 'Xbox Wireless Controller (test)',
          connected: true,
          mapping: 'standard',
          axes: [...(s.l ?? [0, 0]), ...(s.r ?? [0, 0])],
          buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: !!s.b?.includes(i), touched: false, value: s.b?.includes(i) ? 1 : 0 })),
        },
      ];
      window.pads ??= [];
    }, now);
};
/** Moves the game on by whole frames at 60 a second, then draws the last one. */
export const run = (page, frames) =>
  page.evaluate(n => {
    for (let i = 0; i < n; i++) {
      game.pad.poll(1 / 60);
      if (game.state !== 'PAUSED') game.tick(1 / 60);
    }
    game.touch.sync();
    game.draw();
  }, frames);
export const shot = async (page, name) => {
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name + '.png') });
};
/** Flies through the ring that leads home, from right in front of it, and waits until the ship is there. False if there is no ring, or it does not lead there. */
export const homeward = async page => {
  const there = await page.evaluate(() => {
    const { at } = game.homeward,
      k = game.skiff;
    if (!at) return false;
    const c = Math.cos(at.yaw),
      s = Math.sin(at.yaw);
    k.yaw = game.rig.yaw = game.inp.yaw = at.yaw;
    for (let i = 0; i < 120 && !game.passage.on; i++) {
      k.pos.set(at.x + s * (30 - i * 0.6), at.y, at.z + c * (30 - i * 0.6));
      k.vel.set(-s * 36, 0, -c * 36);
      game.tick(1 / 60);
    }
    return game.passage.on;
  });
  for (let i = 0; there && i < 40 && (await page.evaluate(() => game.passage.on)); i++) await run(page, 15);
  return there && (await page.evaluate(() => game.stage === 'home' && game.state === 'PLAYING'));
};
/** Home by way of the pause screen and the menu, which is there from everywhere. */
export const menuHome = page =>
  page.evaluate(() => {
    const id = n => document.getElementById(n);
    if (game.state !== 'TITLE') {
      if (game.state !== 'PAUSED') game.pause();
      id('quit').click();
    }
    game.menu.hangar();
    (id('over').offsetWidth ? id('over') : id('launch')).click();
  });
/** Sends real touches, any number of fingers. For touchStart and touchMove, [[id, x, y], ...] lists every finger that is down;
    for touchEnd it lists the ones that lift, and [] lifts them all. `after` is how many milliseconds the browser is told have gone
    by since the last touch: give it for whatever has to be quick, as a busy machine can take half a second over a tap. */
export const fingers = async page => {
  const cdp = await page.context().newCDPSession(page);
  let last = 0;
  return async (type, points, after = null) => {
    last = after === null ? Date.now() : last + after;
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })), timestamp: last / 1000 });
    await page.waitForTimeout(40);
  };
};
/** How many checks have run, so that a test which looks at nothing can't pass, and how many failed. `name` is the test that is running, and `last` the few checks
    that passed most recently, which tell how far a test that broke off had got. */
export const checked = { count: 0, failed: 0, name: '', last: [] };
/** Only a failure is printed, because whoever reads this pays for every line. With VERBOSE every check is. */
export const check = (ok, text) => {
  checked.count++;
  if (!ok) {
    checked.failed++;
    process.exitCode = 1;
    console.log(`FAIL ${checked.name}: ${text}`);
    return;
  }
  checked.last = [...checked.last.slice(-4), text];
  if (process.env.VERBOSE) console.log(`  ok   ${text}`);
};
