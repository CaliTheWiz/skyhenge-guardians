/* Pictures of the places themselves, for judging rock, ground, plants, water, lava and weather by eye.

   node tests/scenes.mjs                      every place, sideways on a phone, into shots/scenes/
   SCENES=crater,dunes node tests/scenes.mjs  only some
   SCENE_OUT=before                           into shots/before/
   SCENE_SIZE=390x844 SCENE_SCALE=3           another size, or sharper
   BUILD_DIR=/some/older/build SCENE_KEEP=1   of a build that is already there, to compare two versions from the same spot

   Nothing here checks anything: look at the pictures. */
import fs from 'node:fs';
import path from 'node:path';
import { SHOTS, build, openBrowser, openGame, serve } from './lib.mjs';

/** eye and at: where the camera is and what it looks at. In the desert both are metres along the course, to the right of it and over its
    floor, and `s` is where the ship is. `at` a checkpoint starts the run there. `play`: the game's own camera after so many frames. */
const SCENES = {
  // Skyhenge, under the clouds
  volcanoFoot: { run: '', eye: [70, -112, 215], look: [10, -84, 60], fov: 62 },
  door: { run: '', eye: [30, -98, 168], look: [14, -92, 90], fov: 62 },
  walls: { run: '', eye: [-150, -96, 150], look: [-300, -92, 90], fov: 62 },
  floor: { run: '', eye: [-120, -112, -120], look: [-60, -124, -190], fov: 62 },
  lava: { run: '', eye: [90, -120, 150], look: [130, -136, 110], fov: 62 },
  roost: { run: '', roost: 1, fov: 60 },
  canyonPlay: { run: '', play: 150 },
  // and over them
  rimUp: { run: '', eye: [90, -120, 150], look: [150, -45, 60], fov: 62 },
  crater: { run: 'islands', eye: [90, 26, 110], look: [20, 10, 20], fov: 62 },
  volcano: { run: 'islands', eye: [210, 34, 190], look: [0, 0, -17], fov: 62 },
  flank: { run: 'islands', eye: [128, -6, 60], look: [70, 2, 10], fov: 62 },
  grass: { run: 'islands', ground: [12, 50, 1.6], look: [0, 4, 10], fov: 62 },
  trees: { run: 'islands', ground: [0, 52, 3], look: [-40, 6, 14], fov: 58 },
  lavaFall: { run: "islands", eye: [96, 2, 78], look: [62, -14, 34], fov: 50 },
  isles: { run: 'islands', eye: [60, 90, 120], look: [140, 60, -40], fov: 62 },
  under: { run: 'islands', eye: [90, 30, -120], look: [130, 66, -190], fov: 62 },
  clouds: { run: 'islands', eye: [220, 4, 220], look: [420, -30, 330], fov: 62 },
  falls: { run: 'islands', fall: 0, fov: 60 },
  birds: { run: 'islands', bird: 1, fov: 24 },
  // the desert
  dunes: { s: -300, eye: [-300, 0, 16], look: [-120, 60, 6], fov: 66 },
  sandClose: { s: 480, eye: [480, 10, 3], look: [520, 20, 0], fov: 62 },
  mesa: { s: 1330, eye: [1300, -60, 30], look: [1330, -220, 40], fov: 62 },
  canyon: { s: 1900, eye: [1880, 0, 18], look: [1960, -14, 24], fov: 66 },
  cliff: { s: 2150, eye: [2110, -14, 16], look: [2150, 40, 28], fov: 60 },
  cactus: { s: 640, cactus: 1, fov: 52 },
  boulders: { s: 3000, crag: 1, fov: 52 },
  twister: { s: 760, eye: [740, -10, 12], look: [880, 4, 40], fov: 66 },
  funnel: { s: 6000, eye: [5985, 20, 16], look: [6070, 0, 46], fov: 66 },
  palms: { s: -560, eye: [-600, 40, 8], look: [-560, 96, 8], fov: 60 },
  cave: { s: 4300, eye: [4290, 0, 24], look: [4360, 0, 20], fov: 66 },
  storm: { s: 8000, eye: [8000, 0, 26], look: [8000, 300, 60], fov: 70 },
  squall: { s: 9200, squall: 90, eye: [9225, 0, 16], look: [9120, 0, 40], fov: 70 },
  squallSide: { s: 9200, squall: 58, eye: [9200, 0, 16], look: [9200, -80, 40], fov: 70 },
  desertPlay: { s: 700, play: 90 },
  lair: { s: 1e5, play: 40 },
  // the other places: `go` is how to get there, and `play` for how long to be there
  pool: { run: 'islands', fall: 0, pool: 1, fov: 60 },
  river: { run: 'islands', fall: 0, over: 1, fov: 60 },
  ...Object.fromEntries([1, 2, 3, 4, 5].map(k => [`river${k}`, { run: 'islands', fall: k, over: 1, fov: 60 }])),
  home: { go: 'home', play: 2 },
  portals: { go: 'home', eye: [40, 52, 120], look: [60, 40, 0], fov: 62 },
  flock: { go: 'home', eye: [98, 62, -122], look: [109, 58, -151], fov: 62 },
  flockIn: { go: 'home', eye: [60, 66, -84], look: [109, 56, -160], fov: 62 },
  gongs: { go: 'home', eye: [214, 80, -262], look: [130, 56, -196], fov: 66 },
  tower: { go: 'home', eye: [-2, 46, 200], look: [-2, 42, 120], fov: 62 },
  forge: { go: 'home', eye: [88, 24, 152], look: [148, 17, 110], fov: 62 },
  forgeNear: { go: 'home', eye: [124, 14, 127], look: [148, 9, 110], fov: 62 },
  forgeFar: { go: 'home', eye: [30, 42, 192], look: [148, 6, 110], fov: 50 },
  forgeSide: { go: 'home', eye: [186, 22, 156], look: [148, 8, 110], fov: 62 },
  forgeTop: { go: 'home', eye: [120, 34, 132], look: [148, 28, 110], fov: 50 },
  forgeFire: { go: 'home', eye: [134, 8, 121], look: [148, 7, 110], fov: 62 },
  forgeFlank: { go: 'home', eye: [168, 14, 140], look: [148, 14, 110], fov: 62 },
  fleet: { go: 'home', eye: [-2, 40, 214], look: [-158, 36, 110], fov: 50 },
  fleetNear: { go: 'home', eye: [-74, 56, 166], look: [-160, 34, 108], fov: 62 },
  fleetIn: { go: 'home', eye: [-108, 40, 143], look: [-170, 37, 102], fov: 66 },
  fleetTop: { go: 'home', eye: [-120, 130, 135], look: [-160, 28, 108], fov: 56 },
  fleetSide: { go: 'home', eye: [-176, 48, 196], look: [-158, 34, 108], fov: 62 },
  fleetBack: { go: 'home', eye: [-250, 66, 48], look: [-150, 32, 114], fov: 62 },
  fleetUnder: { go: 'home', eye: [-84, 4, 160], look: [-158, 24, 110], fov: 62 },
  fleetShips: { go: 'home', eye: [-128, 40, 126], look: [-172, 36, 96], fov: 50 },
  fleetOne: { go: 'home', eye: [-146, 37, 124], look: [-170, 34, 122], fov: 50 },
  fleetWing: { go: 'home', eye: [-140, 52, 70], look: [-196, 56, 70], fov: 62 },
  fleetRun: { run: 'islands', eye: [-74, 56, 166], look: [-160, 34, 108], fov: 62 },
  tunnel: { go: 'tunnel', play: 60 },
  tunnelIn: { go: 'tunnel', play: 420 },
  wood: { go: 'wood', play: 4 },
  woodClose: { go: 'wood', eye: [8, 63, -2376], look: [-22, 63, -2410], fov: 62 },
  woodFar: { go: 'wood', eye: [60, 90, -2300], look: [-60, 50, -2480], fov: 66 },
};

const run = (at, go) => {
  game.toTitle();
  if (go) {
    if (go === 'home') game.goHome();
    else if (go === 'wood') game.intoWood();
    else game.learn();
    for (let i = 0; i < 40; i++) game.tick(1 / 60);
    return;
  }
  game.checkpoint = at ? { ship: game.ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at } : null;
  game.start(!!at);
  game.drones.dismiss();
  for (let i = 0; i < 120; i++) game.tick(1 / 60);
};
const pose = v => {
  const s = game.skiff,
    c = game.camera,
    w = game.world,
    sand = v.s !== undefined;
  let eye = v.eye,
    look = v.look;
  if (sand) {
    const g = game.sand.gorge;
    v.s = Math.min(v.s, g.long - 1);
    g.jump(v.s);
    g.place(v.s, 0, 14, s.pos);
    s.mark?.copy?.(s.pos);
    game.rig.yaw = s.yaw = g.at(v.s).yaw;
    for (let i = 0; i < (v.play ?? 2); i++) (v.play && (game.inp.throttle = 1), game.tick(1 / 60));
    if (v.play) return game.draw();
    const V = s.pos.clone(),
      spot = p => g.place(p[0], p[1], p[2], V).toArray();
    if (eye) [eye, look] = [spot(eye), spot(look)];
    else {
      // the biggest one of its kind near here
      let best = null;
      game.sand.gorge.root.traverse(o => {
        if (!o.isInstancedMesh || !o.visible) return;
        const n = o.geometry.attributes.position.count,
          plant = o.castShadow && !o.geometry.attributes.aGlow,
          stone = o.castShadow && o.geometry.attributes.aGlow;
        if (v.cactus ? !plant : !stone) return;
        const m = o.matrix.clone();
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, m);
          const p = V.clone().setFromMatrixPosition(m),
            big = Math.hypot(...m.elements.slice(0, 3)),
            d = p.distanceTo(s.pos);
          if (d < 190 && (!best || big > best.big)) best = { p, big, n };
        }
      });
      const k = best.big;
      look = [best.p.x, best.p.y + k * (v.cactus ? 5 : 1.6), best.p.z];
      const away = s.pos.clone().sub(best.p).setY(0).normalize();
      eye = [best.p.x + away.x * k * 13, best.p.y + k * (v.cactus ? 6 : 5) + 2, best.p.z + away.z * k * 13];
    }
  } else if (v.play) {
    for (let i = 0; i < v.play; i++) game.tick(1 / 60);
    return game.draw();
  } else {
    if (v.ground) eye = [v.ground[0], w.ground(v.ground[0], v.ground[1], 60) + v.ground[2], v.ground[1]];
    if (v.roost !== undefined) {
      const q = w.roosts[v.roost],
        r = q.r * 3.4;
      look = [q.x, (q.top + -139) / 2 + 4, q.z];
      eye = [q.x + r * 0.7, q.top + 2, q.z + r * 0.7];
    }
    if (v.fall !== undefined) {
      const q = w.falls[Math.min(v.fall, w.falls.length - 1)];
      const out = [q.x - q.isl.x, q.z - q.isl.z].map(k => k / Math.hypot(q.x - q.isl.x, q.z - q.isl.z));
      look = [q.x - out[0] * 6, q.isl.base - 3, q.z - out[1] * 6];
      if (v.over) {
        look = [q.x - out[0] * 9, q.isl.base, q.z - out[1] * 9];
        eye = [q.x - out[0] * 2 - out[1] * 9, q.isl.base + 8, q.z - out[1] * 2 + out[0] * 9];
      } else if (v.pool) {
        const p = q.pool;
        look = [p.x, p.y, p.z];
        eye = [p.x + out[0] * 5 - out[1] * 6, p.y + 5, p.z + out[1] * 5 + out[0] * 6];
      } else eye = [q.x + out[0] * 30 - out[1] * 16, q.isl.base + 12, q.z + out[1] * 30 + out[0] * 16];
    }
    if (v.bird) {
      eye = [0, 33, -20];
      look = [60, 38, -80];
    }
    s.pos.set(...eye);
    game.tick(1 / 60);
  }
  c.clearViewOffset();
  c.fov = v.fov;
  c.position.set(...eye);
  c.up.set(0, 1, 0);
  c.lookAt(...look);
  c.updateProjectionMatrix();
  c.updateMatrixWorld();
  if (sand) {
    // the storm that comes on behind whoever chases the scorpion, stood at a distance of our choosing
    const q = game.sand.squall;
    q.reset();
    if (v.squall) {
      game.sand.gorge.s = v.s;
      q.k = 1;
      q.s = v.s - v.squall;
      q.yaw = game.sand.gorge.at(v.s).yaw;
      q.update(0, game, true, 0);
    }
  }
  s.root && (s.root.visible = false);
  if (sand) {
    game.sand.strata.update(0, c.position);
    game.sand.wastes.update(0, c.position);
  } else {
    w.followSun(c.position, 0, 0);
    w.lightAt(c.position);
    w.dive(c.position.y);
  }
  game.fx?.clear?.();
  w.followRim(c);
  game.grade.uniforms.uVeil.value = 0;
  game.grade.uniforms.uFast.value = 0;
  game.draw();
  game.draw();
  s.root && (s.root.visible = true);
};

const out = path.join(SHOTS, process.env.SCENE_OUT ?? 'scenes'),
  names = process.env.SCENES?.split(',') ?? Object.keys(SCENES),
  [w, h] = (process.env.SCENE_SIZE ?? '844x390').split('x').map(Number);
if (!process.env.SCENE_KEEP) build();
fs.mkdirSync(out, { recursive: true });
const browser = await openBrowser(),
  site = await serve();
for (const part of ['sky', 'sand']) {
  const mine = names.filter(n => (SCENES[n].s !== undefined) === (part === 'sand'));
  if (!mine.length) continue;
  const { page, context, errors } = await openGame(browser, site.url, { w, h, phone: true, seed: 3, scale: Number(process.env.SCENE_SCALE) || 1.5, desert: part === 'sand', before: () => localStorage.setItem('skyhenge-levels', '{"all":true,"beaten":["skyhenge","foxwood"]}') });
  // a shader that does not compile draws nothing at all and says nothing
  await page.evaluate(() => {
    game.renderer.debug.checkShaderErrors = true;
    game.renderer.debug.onShaderError = (gl, p, v, f) => console.error('shader: ' + (gl.getShaderInfoLog(v) || gl.getShaderInfoLog(f) || gl.getProgramInfoLog(p)).slice(0, 300));
  });
  await page.evaluate(f => (window.run = eval(`(${f})`)), run.toString());
  await page.addStyleTag({ content: 'body > *:not(#view){display:none !important}' });
  if (process.env.SCENE_LEVEL) await page.evaluate(k => game.setGraphics(k), process.env.SCENE_LEVEL);
  if (part === 'sand') await page.evaluate(() => { game.pick('interceptor', true); game.goSand(true); for (let i = 0; i < 230; i++) game.tick(1 / 60); });
  let at = null;
  for (const n of mine) {
    const v = SCENES[n];
    if (part === 'sky' && (v.go ?? v.run) !== at) await page.evaluate(([a, b]) => run(a, b), [v.run, v.go]), (at = v.go ?? v.run);
    try {
      await page.evaluate(pose, v);
      await page.screenshot({ path: path.join(out, n + '.png') });
      console.log('  ' + n);
    } catch (e) {
      console.log(`  ${n}: ${e.message.split('\n')[0]}`);
    }
  }
  if (errors.length) console.log('  errors: ' + [...new Set(errors)].join(' | ').slice(0, 1500));
  await context.close();
}
await browser.close();
site.stop();
process.exit();
