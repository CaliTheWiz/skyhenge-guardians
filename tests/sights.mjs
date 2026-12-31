/* Pictures of everything large that stands in the freed desert, from near by and from more than one side, since there one can fly round all of it.

   node tests/sights.mjs                        all of it, into shots/sights/
   SIGHTS=wreck,pyramid node tests/sights.mjs   only what has one of these in its name
   SIGHT_OUT=before                             into shots/before/
   BUILD_DIR=/some/older/build SIGHT_KEEP=1     of a build that is already there, to compare two versions from the same spots

   Nothing here checks anything: look at the pictures. */
import fs from 'node:fs';
import path from 'node:path';
import { SHOTS, build, openBrowser, openGame, serve } from './lib.mjs';

/** Where it stands (metres along the course, to the right of it, and how high to look), from how far off, how high the lens is, and from which sides in degrees. */
const SIGHTS = {
  wreck1: [780, 92, 14, 62, 16, [20, 140, 260]],
  wreck2: [3330, -96, 14, 62, 16, [20, 140, 260]],
  wreck3: [8290, 88, 14, 62, 16, [200]],
  pyramid1: [760, -330, 30, 150, 34, [0, 120, 240]],
  pyramid2: [1330, 340, 36, 170, 12, [60, 200]],
  pyramid3: [3620, 330, 30, 160, 20, [100, 280]],
  pyramid4: [8060, -350, 36, 170, 20, [0, 180]],
  pyramid5: [8560, 300, 30, 150, 20, [90, 270]],
  stands: [90, 60, 18, 90, 26, [180, 270, 0]],
  finish: [8600, 80, 18, 90, 26, [180, 0]],
  giant1: [208, 74, 22, 62, 24, [270, 180, 60]],
  giant2: [3000, 72, 20, 60, 20, [270, 90]],
  giant3: [4700, 58, 20, 60, 20, [270]],
  giant4: [8688, 66, 22, 70, 24, [225, 45]],
  marker: [680, 60, 10, 34, 10, [200, 20]],
  avenue: [-90, 0, 10, 90, 16, [170, 90]],
  bones: [1240, 0, 14, 74, 18, [190, 90, 320]],
  skull: [1144, 40, 6, 36, 10, [180, 300]],
  mesa: [1330, -220, 40, 150, 30, [90, 180]],
  bridge: [2190, 0, 46, 52, 8, [180]],
  camp: [-1330, 34, 6, 46, 14, [180, 300]],
  hulk: [-1300, -200, 14, 100, 24, [0, 90, 180, 270]],
  beak: [-1078, -73, 9, 46, 9, [0, 100, 200]],
  tail: [-1194, -6, 30, 80, 30, [0, 180]],
  column: [1790, -26, 18, 46, 12, [180, 60]],
  arch: [860, 0, 20, 60, 14, [180, 20]],
  low: [1424, 0, 14, 60, 14, [180]],
  wall: [2140, 0, 20, 66, 14, [180]],
  front: [1860, 40, 18, 60, 14, [150]],
  temple: [1880, -30, 20, 60, 14, [120]],
  stone: [680, 60, 13, 26, 8, [200]],
  left1: [860, 0, 12, 62, 14, [180, 20]],
  left2: [2960, 0, 10, 66, 14, [200]],
  left3: [1850, -30, 8, 60, 12, [150]],
  left4: [2140, 18, 6, 74, 16, [180]],
  left5: [1720, 74, 18, 66, 18, [230]],
  left6: [3010, 88, 12, 62, 16, [240]],
  left7: [8700, 0, 18, 110, 22, [180, 0]],
  left8: [1460, 40, 8, 44, 8, [200]],
  left9: [8760, -78, 6, 60, 22, [120]],
  gate: [8700, 0, 30, 120, 10, [180, 0]],
  entry: [0, 0, 32, 110, 14, [180, 0, 215]],
  grid: [44, 0, 6, 46, 20, [180, 60]],
  cavern: [4360, 0, 16, 60, 2, [180]],
  hall: [4850, 0, 20, 90, 2, [180]],
};
/** What is only there while the course is, before the storm has buried it. */
const RACE = /^(finish|giant[234]|marker|stone|mesa|bridge|column|arch|low|wall|front|temple|gate|cavern|hall)/;
const pose = ([s, a, up, far, lens, , way, race]) => {
  const S = game.sand,
    g = S.gorge,
    k = game.skiff,
    c = game.camera,
    V = k.pos.clone();
  if (s === -1300) (s = g.hulk.s), (a = g.hulk.a);
  // a pyramid stands where the ground there is flattest
  const tomb = Math.abs(a) >= 300 && S.wastes.tombs?.reduce((p, q) => (Math.abs(q.s - s) < Math.abs(p.s - s) ? q : p));
  if (tomb) s = tomb.s;
  if (g.buried === race) S.strata.bury?.(!race);
  g.jump(s);
  S.was = s;
  const yaw = g.at(s).yaw,
    t = (way * Math.PI) / 180 + yaw;
  g.place(s, a, 0, V);
  if (tomb) V.set(tomb.x, 0, tomb.z);
  const roofed = race && s > 3985 && s < 5955,
    high = (x, z) => (g.buried ? g.height(x, z) : g.ground?.(x, z, s)) ?? g.height(x, z),
    y = roofed ? V.y : high(V.x, V.z);
  const look = [V.x, y + up, V.z],
    // 0 looks on along the course, and it goes round to the left of whoever does
    eye = [V.x + Math.sin(t + Math.PI) * -far * -1, 0, V.z + Math.cos(t + Math.PI) * far];
  eye[1] = Math.max(look[1] - up + lens, roofed ? -1e4 : high(eye[0], eye[2]) + 2.5);
  k.pos.set(...eye);
  k.vel.set(0, 0, 0);
  game.tick(1 / 60);
  S.gust.reset(); // whoever is put down far out would be met by the storm at the edge
  c.clearViewOffset();
  c.fov = 60;
  c.position.set(...eye);
  c.up.set(0, 1, 0);
  c.lookAt(...look);
  c.updateProjectionMatrix();
  c.updateMatrixWorld();
  k.root && (k.root.visible = false);
  S.strata.update(0, c.position);
  S.wastes.update(0, c.position);
  game.fx?.clear?.();
  game.world.followSun(c.position, 0, 0);
  game.grade.uniforms.uVeil.value = 0;
  game.grade.uniforms.uFast.value = 0;
  game.draw();
  game.draw();
  k.root && (k.root.visible = true);
};
/** The den after the win, which is a place of its own. */
const den = i => {
  const g = game.sand.gorge,
    d = g.den,
    c = game.camera,
    k = game.skiff,
    [u, b, v, u1, b1, v1] = [[-60, 14, 40, -150, 10, 90], [100, 12, 60, 160, 8, 40], [0, 40, -120, 0, 20, 160], [140, 8, 0, 158, 8, 14]][i],
    V = k.pos.clone();
  g.jump(g.long - 1);
  game.sand.was = g.long - 1;
  d.put(u, b, v, k.pos);
  k.vel.set(0, 0, 0);
  game.tick(1 / 60);
  c.clearViewOffset();
  c.fov = 62;
  d.put(u, b, v, c.position);
  c.up.set(0, 1, 0);
  c.lookAt(d.put(u1, b1, v1, V));
  c.updateProjectionMatrix();
  c.updateMatrixWorld();
  k.root && (k.root.visible = false);
  game.sand.strata.update(0, c.position);
  game.fx?.clear?.();
  game.grade.uniforms.uVeil.value = 0;
  game.grade.uniforms.uFast.value = 0;
  game.draw();
  game.draw();
  k.root && (k.root.visible = true);
};

const out = path.join(SHOTS, process.env.SIGHT_OUT ?? 'sights'),
  want = process.env.SIGHTS?.split(','),
  on = n => !want || want.some(w => n.includes(w)),
  [w, h] = (process.env.SIGHT_SIZE ?? '844x390').split('x').map(Number);
if (!process.env.SIGHT_KEEP) build();
fs.mkdirSync(out, { recursive: true });
const browser = await openBrowser(),
  site = await serve();
const { page, context, errors } = await openGame(browser, site.url, {
  w, h, phone: true, seed: 3, scale: Number(process.env.SIGHT_SCALE) || 1.5, desert: true,
  before: () => localStorage.setItem('skyhenge-levels', '{"all":true,"beaten":["skyhenge","sandhenge","foxwood"]}'),
});
await page.evaluate(() => {
  game.renderer.debug.checkShaderErrors = true;
  game.renderer.debug.onShaderError = (gl, p, v, f) => console.error('shader: ' + (gl.getShaderInfoLog(v) || gl.getShaderInfoLog(f) || gl.getProgramInfoLog(p)).slice(0, 300));
});
await page.addStyleTag({ content: 'body > *:not(#view){display:none !important}' });
await page.evaluate(() => { game.pick('interceptor', true); game.goSand(false, false, true); for (let i = 0; i < 230; i++) game.tick(1 / 60); });
const shot = async (n, f, v) => {
  try {
    await page.evaluate(f, v);
    await page.screenshot({ path: path.join(out, n + '.png') });
    console.log('  ' + n);
  } catch (e) {
    console.log(`  ${n}: ${e.message.split('\n')[0]}`);
  }
};
for (const [n, v] of Object.entries(SIGHTS)) if (on(n)) for (const [i, way] of v[5].entries()) await shot(`${n}-${'abcd'[i]}`, pose, [...v, way, RACE.test(n)]);
if (on('den')) {
  await page.evaluate(() => { game.goSand(true, true); for (let i = 0; i < 200; i++) game.tick(1 / 60); });
  for (let i = 0; i < 4; i++) await shot(`den-${'abcd'[i]}`, den, i);
}
if (errors.length) console.log('  errors: ' + [...new Set(errors)].join(' | ').slice(0, 1500));
await context.close();
await browser.close();
site.stop();
process.exit();
