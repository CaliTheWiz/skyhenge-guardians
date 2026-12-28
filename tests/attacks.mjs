/* Films every attack made against the player, as it is seen in play: the Sky Dragon's, the Void Titan's and the enemies'. For judging
   how they look, and for showing a change moving, at phone size.

   node tests/attacks.mjs                          all of them, into shots/attacks/
   ATTACKS=lob,storm node tests/attacks.mjs        only these (the names are the keys of TAKES below)
   ATTACK_OUT=before node tests/attacks.mjs        into shots/before/, to set two versions side by side
   ATTACK_SIZE=390x844                             upright; 844x390 (sideways) is the default
   ATTACK_SIDE=1                                   from beside the fight instead of from the ship, without the gauges
   ATTACK_STILLS=1                                 a contact sheet's worth of stills, 8 to an attack, instead of a film
   ATTACK_STILLS=1.2,2.5                           stills at these seconds
   ATTACK_EYE=30,-110,0,-8,-124,2                  with ATTACK_SIDE: where the camera is, and what it looks at
   ATTACK_KEEP=1                                   don't rebuild the game first

   Films need ffmpeg; without it the numbered frames are left. Nothing here checks anything: watch them. */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { SHOTS, build, openBrowser, openGame, serve } from './lib.mjs';

/** who: where it is staged. s: how many seconds to film. */
const TAKES = {
  spit: { who: 'dragon', s: 4 },
  breath: { who: 'dragon', s: 5 },
  lob: { who: 'dragon', s: 8 },
  storm: { who: 'dragon', s: 9 },
  lunge: { who: 'dragon', s: 4.5 },
  scythe: { who: 'dragon', s: 5 },
  wave: { who: 'dragon', s: 5.5 },
  leap: { who: 'dragon', s: 11 }, // from under the lava, until it has pulled itself loose
  dive: { who: 'dragon', s: 11 }, // under the lava, across, and up again somewhere else
  volley: { who: 'titan', s: 3.6 },
  sweep: { who: 'titan', s: 4 },
  lances: { who: 'titan', s: 3 },
  shard: { who: 'titan', s: 2.6 },
  sentinel: { who: 'drone', s: 3.4 },
  flanker: { who: 'flanker', s: 3 },
  turret: { who: 'turret', s: 2.6 },
  brute: { who: 'brute', s: 3 },
  slam: { who: 'brute', s: 1.8 },
};

/** Puts the ship where the attack can be seen and sets it going. Leaves `film.step`, one sixtieth of a second. */
const stage = ([name, who, side, from]) => {
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)),
    s = game.skiff,
    at = { dragon: 'keeper', titan: 'warden' }[who] ?? 'islands',
    tick = (look, pos) => {
      s.hull = s.st.hull;
      s.pos.copy(pos);
      s.vel.set(0, 0, 0);
      const e = game.rig.eye,
        x = look.x - e.x,
        z = look.z - e.z;
      s.safe = 9; // shots pass through, so the whole of each one is seen
      // it looks a little past the attacker, or its own ship would be in the way
      game.rig.gaze(-wrap(Math.atan2(-x, -z) - 0.2 - game.rig.yaw) * 0.3, (Math.atan2(look.y - e.y, Math.hypot(x, z)) - 0.06 - game.rig.pitch) * 0.3);
      game.tick(1 / 60);
    };
  game.toTitle();
  game.pick('interceptor');
  game.checkpoint = { ship: game.ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at };
  game.start(true);
  if (game.state === 'PAUSED') game.resume();
  const V = (x, y, z) => s.pos.clone().set(x, y, z);
  let pos,
    look,
    eye,
    aim;
  if (who === 'dragon') {
    const k = game.keeper,
      l = V(0, 0, 0);
    pos = V(26, -100, 146);
    look = () => l.set(k.mouth.x, Math.max(k.mouth.y - 7, -118), k.mouth.z);
    k.spot.set(20, -128, 210);
    k.lay(20, -188, 210, 0, 1, 0);
    k.plan = [name === 'dive' ? 'spit' : name];
    eye = V(-42, -96, 156);
    aim = V(16, -104, 182);
    for (let i = 0; name !== 'leap' && i < 700 && k.mode !== 'hold'; i++) tick(look(), pos);
    if (name === 'dive') {
      // straight to the nearest lava, and then up at a chosen place across from it
      const pool = (x, z) => k.crags.pools.reduce((a, b) => (Math.hypot(a.p.x - x, a.p.z - z) < Math.hypot(b.p.x - x, b.p.z - z) ? a : b));
      const from = pool(-40, 200),
        to = pool(85, 135);
      k.chart(s, [{ kind: 'lava', pool: from }], false);
      k.depart();
      k.choose = () => k.spot.copy(to.p);
      eye = V(-6, -92, 116);
      aim = V(42, -120, 170);
      const L = V(0, 0, 0);
      look = () => (k.mode === 'under' ? L.copy(k.spot).setY(-112) : L.set(k.pos.x, Math.max(k.pos.y, -112), k.pos.z));
      pos = V(30, -96, 96);
      for (let i = 0; i < 900 && k.mode !== 'dive'; i++) tick(look(), pos);
    } else if (name === 'leap') {
      pos = V(-172, -98, -148);
      k.lay(-240, -230, -165, 0, 1, 0);
      k.went.set(-250, -128, -60);
      k.spot.set(-242, -128, -165);
      k.course.s = k.course.long;
      k.plan = ['leap'];
      k.to('under');
      const safe = V(-164, -84, -186);
      look = () => {
        if (k.mode === 'leap') pos.lerp(safe, 0.035); // out of its way, so that it misses and sticks
        return k.mode === 'under' ? l.copy(k.spot).setY(-112) : l.set(k.pos.x, Math.max(k.pos.y, -118), k.pos.z);
      };
      eye = V(-168, -94, -78);
      aim = V(-168, -110, -150);
    } else for (let i = 0; i < 700 && k.move !== name; i++) tick(look(), pos);
  } else if (who === 'titan') {
    const w = game.warden;
    for (let i = 0; i < 10; i++) game.tick(1 / 60);
    w.t = 9;
    for (let i = 0; i < 260; i++) ((s.hull = s.st.hull), game.tick(1 / 60));
    if (name !== 'shard') {
      for (const n of w.nodes) {
        n.up = n.alive = n.g.visible = n.tether.visible = false;
        n.shield.hide();
      }
      w.shield.hide();
      w.go('last', game);
    }
    pos = V(w.home.x + 6, w.home.y - 4, w.home.z + 72);
    look = () => (name === 'shard' ? w.nodes.reduce((a, b) => (a.pos.distanceTo(pos) < b.pos.distanceTo(pos) ? a : b)).pos : w.home);
    eye = pos.clone().add({ x: 46, y: 10, z: -10 });
    aim = pos.clone().lerp(w.home, 0.35);
    const quiet = () => ((w.volley = 9), (w.beamCd = 9), (w.lanceT = 9), w.nodes.forEach(n => (n.cool = 9)));
    for (let i = 0; i < 90; i++) (quiet(), tick(look(), pos));
    if (name === 'volley') w.volley = 1;
    if (name === 'sweep') w.sweep(w.beams[0], s, 0);
    if (name === 'lances') w.rain(s, 4);
    if (name === 'shard') w.nodes.forEach(n => (n.cool = 0.3));
  } else {
    for (let i = 0; i < 200; i++) game.tick(1 / 60);
    const all = who === 'drone' ? game.drones.list : game.foes.list;
    const f = all.find(q => q.alive && (who === 'drone' || q.kind === who)) ?? all.find(q => q.kind === who);
    if (!f.alive) game.foes.raise(f, 7, V(-6, 26, 72));
    if (who !== 'turret') f.pos.set(-6, 26, 72);
    const back = name === 'slam' ? 14 : 36;
    // somewhere in front of it with nothing in the way
    for (let k = 0; k < 24 && !pos; k++) {
      const a = k * 2.4,
        q = f.pos.clone().add({ x: Math.cos(a) * back, y: 3, z: Math.sin(a) * back });
      if (game.world.sight(q, f.pos) && !game.world.solid(q.x, q.y - 3, q.z)) pos = q;
    }
    look = () => f.pos;
    const d = f.pos.clone().sub(pos).normalize();
    eye = pos.clone().lerp(f.pos, 0.4).add({ x: -d.z * 26, y: 5, z: d.x * 26 });
    aim = pos.clone().lerp(f.pos, 0.5);
    const spot = f.pos.clone(),
      others = [...game.drones.list, ...game.foes.list].filter(q => q !== f);
    for (let i = 0; i < 40; i++) {
      f.cool = 9;
      f.pos.copy(spot);
      tick(f.pos, pos);
    }
    f.t = 0;
    f.shots = 3;
    f.face?.copy(d).negate();
    f.aim?.copy(s.mark);
    f.state = who === 'drone' ? 'charge' : name === 'slam' ? 'fire' : 'aim';
    window.film = { pre: () => (f.pos.copy(spot), others.forEach(q => (q.cool = 9))) };
  }
  if (from) {
    eye = V(...from);
    aim = V(...from.slice(3));
  }
  window.film = {
    ...(window.film ?? {}),
    pre: who === 'dragon' || who === 'titan' ? () => {} : window.film.pre,
    step: () => {
      film.pre();
      tick(look(), pos);
    },
    show: () => {
      game.touch?.sync();
      if (side) {
        const c = game.camera;
        c.clearViewOffset();
        c.position.copy(eye);
        c.up.set(0, 1, 0);
        c.lookAt(aim);
        c.updateMatrixWorld();
        game.bend?.(1 / 30);
        game.turned();
      }
      game.draw();
    },
  };
};

const out = path.join(SHOTS, process.env.ATTACK_OUT ?? 'attacks'),
  names = process.env.ATTACKS?.split(',') ?? Object.keys(TAKES),
  [W, H] = (process.env.ATTACK_SIZE ?? '844x390').split('x').map(Number),
  side = !!process.env.ATTACK_SIDE,
  at = process.env.ATTACK_STILLS?.split(',').map(Number),
  from = process.env.ATTACK_EYE ? process.env.ATTACK_EYE.split(',').map(Number) : undefined;
if (!process.env.ATTACK_KEEP) build();
fs.mkdirSync(out, { recursive: true });
const browser = await openBrowser(),
  site = await serve(),
  queue = [...names];
await Promise.all(
  Array.from({ length: Math.min(2, names.length) }, async () => {
    for (let name; (name = queue.shift()); ) {
      const take = TAKES[name],
        { page, context, errors } = await openGame(browser, site.url, { w: W, h: H, phone: Math.min(W, H) < 500, seed: 7 }),
        dir = path.join(out, name + (side ? '-side' : '') + (W < H ? '-upright' : ''));
      fs.rmSync(dir, { recursive: true, force: true });
      fs.mkdirSync(dir, { recursive: true });
      if (side) await page.addStyleTag({ content: 'body > *:not(#view) { display: none !important }' });
      await page.evaluate(stage, [name, take.who, side, from]);
      const when = at?.length > 1 ? at : at && Array.from({ length: 8 }, (_, i) => ((i + 1) * take.s) / 8),
        frames = when?.length ?? Math.round(take.s * 30);
      for (let i = 0, gone = 0; i < frames; i++) {
        const ticks = when ? Math.round(when[i] * 60) - gone : 2;
        gone += ticks;
        await page.evaluate(n => {
          for (let q = 0; q < n; q++) film.step();
          film.show();
        }, ticks);
        await page.screenshot({ path: path.join(dir, String(i).padStart(4, '0') + '.png') });
      }
      const film = when || spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', path.join(dir, '%04d.png'), '-pix_fmt', 'yuv420p', '-crf', '18', dir + '.mp4']);
      console.log(`  ${name}: ${frames} ${when ? 'stills' : film.status === 0 ? 'frames, ' + dir + '.mp4' : 'frames (no ffmpeg)'}`);
      if (errors.length) console.log('  errors: ' + errors.slice(0, 4).join(' | '));
      await context.close();
    }
  }),
);
await browser.close();
site.stop();
process.exit();
