/* Pictures of freed Starhenge's awake world, for judging its ground, rock, water and plants by eye. It checks nothing.

   node tests/wilds.mjs                      every place, sideways on a phone, into shots/wilds/
   WILDS=shore,wood node tests/wilds.mjs    only some
   WILDS_OUT=before                          into shots/before/
   WILDS_SIZE=390x844 WILDS_SCALE=2         another size, or sharper
   BUILD_DIR=/some/older/build WILDS_KEEP=1  of a build that is already there, to compare two versions from the same spot */
import fs from 'node:fs';
import path from 'node:path';
import { SHOTS, build, openBrowser, openGame, serve } from './lib.mjs';

/** `n`: over which spot of the ground, `turn` which way from there, `up` how high over the ground (or the water), `tip` how far the lens looks down. The rest is found by what is there. */
const PLACES = {
  space: { from: [0.55, 0.5, 0.75], far: 1500 },
  low: { from: [0.55, 0.5, 0.75], far: 800, tip: 0.75 },
  shore: { find: 'shore', nth: 0, up: 7, tip: 0.12 },
  shore2: { find: 'shore', nth: 3, up: 16, tip: 0.3 },
  water: { find: 'shore', nth: 1, up: 4, tip: 0.2, back: 0.02 },
  sea: { find: 'sea', up: 22, tip: 0.2 },
  wood: { find: 'wood', nth: 0, up: 12, tip: 0.05 },
  wood2: { find: 'wood', nth: 2, up: 45, tip: 0.45 },
  tree: { find: 'tree', nth: 0 },
  hill: { find: 'hill', nth: 0, up: 20, tip: 0.12 },
  cliff: { find: 'cliff', nth: 0, up: 8, tip: 0 },
  snow: { find: 'snow', up: 12, tip: 0.2 },
  fall: { fall: 0, out: 60 },
  fall2: { fall: 2, out: 34 },
  fallTop: { fall: 1, out: 34, over: 1 },
  mouth: { mouth: 0, up: 26, tip: 0.35 },
  gate: { mouth: 1, up: 9, tip: 0.0 },
  temple: { lump: 2 },
  glade: { glade: 1, up: 14, tip: 0.1 },
  sore: { sore: 0 },
  cave: { way: 1, at: 13 },
  bore: { way: 5, at: 9 },
  dell: { way: 3, at: 8 },
  lode: { lode: 0, out: 40 },
  drip: { lode: 1, out: 30 },
  hollow: { way: 0, at: 28 },
  night: { from: [0, 0, 0], night: 1, far: 650, tip: 0.35 },
};

const pose = v => {
  const L = game.lands.starhenge,
    { awake } = L.deep,
    { globe, garden, blight } = awake,
    C = awake.root.position,
    s = game.skiff,
    c = game.camera,
    V = s.pos.constructor,
    R = 605,
    vec = (...a) => new V(...a),
    sun = awake.light.uSun.value.clone().normalize(),
    slope = (n, d = 0.02) => {
      const x = vec(-n.y, n.x, 0).normalize(),
        y = n.clone().cross(x),
        h = (a, b) => globe.height(n.clone().addScaledVector(x, a * d).addScaledVector(y, b * d).normalize());
      return { x, y, g: vec().addScaledVector(x, h(1, 0) - h(-1, 0)).addScaledVector(y, h(0, 1) - h(0, -1)) };
    },
    ground = n => R + Math.max(globe.height(n), -10);
  let eye, look, up;
  const stand = (n, way, high, tip) => {
    up = n.clone();
    eye = n.clone().multiplyScalar(ground(n) + high);
    const f = way.clone().addScaledVector(n, -way.dot(n)).normalize();
    look = eye.clone().addScaledVector(f, Math.cos(tip) * 50).addScaledVector(n, -Math.sin(tip) * 50);
  };
  if (v.from) {
    const n = v.night ? sun.clone().negate().add(vec(0.5, 0.6, 0.1)).normalize() : sun.clone().add(vec(...v.from)).normalize();
    if (v.night || v.tip) {
      up = n;
      eye = n.clone().multiplyScalar(v.far);
      const f = vec(0, 1, 0).cross(n).normalize();
      look = eye.clone().addScaledVector(f, Math.cos(v.tip) * 50).addScaledVector(n, -Math.sin(v.tip) * 50);
    } else [eye, look, up] = [n.multiplyScalar(v.far), vec(), vec(0, 1, 0)];
  } else if (v.find) {
    const good = [];
    for (let i = 0; i < 9000; i++) {
      const y = 1 - ((i + 0.5) / 9000) * 2,
        a = i * 2.39996,
        k = Math.sqrt(1 - y * y),
        n = vec(Math.cos(a) * k, y, Math.sin(a) * k);
      if (n.dot(sun) < 0.35 || good.some(g => g.n.angleTo(n) < 0.35) || globe.mouths.some(m => m.n.angleTo(n) * R < m.r * 2.4) || blight.sores.some(q => q.up.angleTo(n) * R < 230 && !q.inside)) continue;
      const h = globe.height(n),
        { g } = slope(n),
        steep = g.length(),
        w = Math.sin(n.x * 6 + 4) + Math.sin(n.y * 7 - n.z * 4 + 1) + Math.sin(n.z * 8 + n.x * 5 + 2);
      if (v.find === 'shore' && h > -8 && h < -4 && steep > 5) good.push({ n, way: g.negate() });
      if (v.find === 'sea' && h < -22 && steep < 3) good.push({ n, way: vec(0.3, 1, 0.2) });
      if ((v.find === 'wood' || v.find === 'tree') && w > 1.3 && h > 5 && h < 40 && steep < 8) good.push({ n, way: g.lengthSq() ? g.negate() : vec(0, 1, 0) });
      if (v.find === 'hill' && h > 28 && h < 55 && w < 0) good.push({ n, way: g.negate() });
      if (v.find === 'cliff' && steep > 32) good.push({ n: n.clone().addScaledVector(g.normalize(), -0.075).normalize(), way: g });
      if (v.find === 'snow' && h > 90) good.push({ n, way: g.negate() });
    }
    const q = good[Math.min(v.nth ?? 0, good.length - 1)];
    if (v.back) q.n.addScaledVector(q.way.clone().normalize(), v.back).normalize();
    if (v.find === 'tree') {
      // the nearest tree to there, from a ship's length or two away
      const m = c.matrix.clone(),
        p = vec();
      let best = 1e9,
        big = 1;
      awake.root.traverse(o => {
        if (!o.isInstancedMesh || !o.geometry.attributes.kind) return;
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, m);
          p.setFromMatrixPosition(m);
          const d = p.distanceTo(q.n.clone().multiplyScalar(R + 15)),
            tall = Math.hypot(...m.elements.slice(4, 7));
          if (d < best && tall > 28) [best, big, look] = [d, tall, p.clone()];
        }
      });
      // the same from what the newer build keeps of them
      garden.scattered?.forEach(k => k.spots.forEach(q2 => {
        const d = q2.at.distanceTo(q.n.clone().multiplyScalar(R + 15));
        if (d < best && q2.size > 28) [best, big, look] = [d, q2.size, q2.at.clone()];
      }));
      up = look.clone().normalize();
      const side = q.way.clone().addScaledVector(up, -q.way.dot(up)).normalize();
      look.addScaledVector(up, big * 0.55);
      eye = look.clone().addScaledVector(side, big * 1.25).addScaledVector(up, big * 0.1);
    } else stand(q.n, q.way, v.up, v.tip);
  } else if (v.fall !== undefined) {
    const lit = (garden.cascades ?? garden).drops.filter(d => d.top.clone().normalize().dot(sun) > 0.2),
      d = lit[v.fall % lit.length];
    up = d.foot.clone().normalize();
    const f = d.foot.clone().sub(d.top);
    f.addScaledVector(up, -f.dot(up)).normalize();
    if (v.over) {
      look = d.top.clone().addScaledVector(f, 14);
      eye = d.top.clone().addScaledVector(up, 26).addScaledVector(f, -v.out).addScaledVector(up.clone().cross(f), 16);
    } else {
      look = d.foot.clone().lerp(d.top, 0.45);
      eye = d.foot.clone().addScaledVector(f, v.out).addScaledVector(up, 16).addScaledVector(up.clone().cross(f), 18);
    }
  } else if (v.mouth !== undefined) {
    const lit = [...globe.mouths].sort((a, b) => b.n.dot(sun) - a.n.dot(sun)),
      m = lit[v.mouth],
      { x } = slope(m.n);
    stand(m.n.clone().addScaledVector(x, (m.r * 2.6) / R).normalize(), x.clone().negate(), v.up, v.tip);
  } else if (v.glade) {
    const { x } = slope(globe.glade.n);
    stand(globe.glade.n.clone().addScaledVector(x, 0.13).normalize(), x.clone().negate(), v.up, v.tip);
  } else if (v.lump !== undefined) {
    const l = awake.lumps.filter(q => q.r > 11 && q.at.clone().sub(C).normalize().dot(sun) > 0.3)[v.lump];
    look = l.at.clone().sub(C);
    up = look.clone().normalize();
    const { x } = slope(up);
    eye = look.clone().addScaledVector(x, 62).addScaledVector(up, 14);
  } else if (v.lode !== undefined) {
    // the largest one that has room before it
    const q = [...awake.lodes[v.lode].spots].filter(o => o.at.length() > 300).sort((a, b) => b.size - a.size)[2],
      n = globe.out(q.at, vec()).normalize();
    look = q.at.clone().addScaledVector(n, q.size * 0.3);
    up = Math.abs(n.dot(look.clone().normalize())) > 0.8 ? vec(-n.y, n.x, 0.1).normalize() : look.clone().normalize();
    eye = q.at.clone().addScaledVector(n, v.out * 0.75).addScaledVector(up.clone().cross(n).normalize(), v.out * 0.6);
    if (v.lode) [up, look] = [look.clone().normalize(), q.at.clone().addScaledVector(n, 3)];
  } else if (v.sore !== undefined) {
    const q = blight.sores[v.sore],
      { x } = slope(q.up);
    look = q.at.clone();
    up = q.up.clone();
    eye = look.clone().addScaledVector(x, 120).addScaledVector(up, 40);
  } else {
    const w = globe.ways[v.way].at;
    [eye, look, up] = [w[v.at].clone(), w[v.at + 2 < w.length ? v.at + 2 : v.at + 1].clone(), w[v.at].clone().normalize()];
  }
  if (!v.way && v.way !== 0) for (let i = 0; i < 40 && globe.depth(eye) < 3.5; i++) eye.addScaledVector(up, 1.5);
  eye.add(C);
  look.add(C);
  s.pos.copy(eye).addScaledVector(look.clone().sub(eye).normalize(), 14);
  s.vel.set(0, 0, 0);
  s.damage = () => false;
  game.inp.throttle = 0;
  game.tick(1 / 600);
  s.pos.copy(eye).addScaledVector(look.clone().sub(eye).normalize(), 14);
  game.tick(1 / 6000);
  c.clearViewOffset();
  c.fov = 62;
  c.position.copy(eye);
  c.up.copy(up);
  c.lookAt(look);
  c.updateProjectionMatrix();
  c.updateMatrixWorld();
  s.root.visible = false;
  game.fx?.clear?.();
  game.grade.uniforms.uVeil.value = 0;
  game.grade.uniforms.uFast.value = 0;
  for (let i = 0; i < 6; i++) awake.look?.(c, game.renderer); // grass is worked out a little at a time
  game.draw();
  game.draw();
  const gl = game.renderer.getContext(),
    done = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)),
    time = [];
  for (let i = 0; i < 3; i++) {
    done();
    const from = performance.now();
    game.draw();
    done();
    time.push(performance.now() - from);
  }
  const { triangles, calls } = game.renderer.info.render;
  s.root.visible = true;
  return `${Math.round(triangles / 1000)}k triangles, ${calls} draws, ${Math.round(Math.min(...time))} ms`;
};

const out = path.join(SHOTS, process.env.WILDS_OUT ?? 'wilds'),
  names = process.env.WILDS?.split(',') ?? Object.keys(PLACES),
  [w, h] = (process.env.WILDS_SIZE ?? '844x390').split('x').map(Number);
if (!process.env.WILDS_KEEP) build();
fs.mkdirSync(out, { recursive: true });
const browser = await openBrowser(),
  site = await serve(),
  { page, errors } = await openGame(browser, site.url, { w, h, phone: !process.env.WILDS_PC, seed: 3, scale: Number(process.env.WILDS_SCALE) || 1.5, sharp: true, before: () => localStorage.setItem('skyhenge-levels', '{"all":true,"beaten":["skyhenge","sandhenge","starhenge"]}') });
// a shader that does not compile draws nothing at all and says nothing
await page.evaluate(() => {
  game.renderer.debug.checkShaderErrors = true;
  game.renderer.debug.onShaderError = (gl, p, v, f) => console.error('shader: ' + (gl.getShaderInfoLog(v) || gl.getShaderInfoLog(f) || gl.getProgramInfoLog(p)).slice(0, 400));
});
const took = await page.evaluate(async () => {
  const from = performance.now();
  await game.fetch('starhenge');
  return performance.now() - from;
});
console.log(`  loaded in ${Math.round(took)} ms`);
await page.evaluate(() => {
  game.go('starhenge');
  for (let i = 0; i < 400; i++) game.tick(1 / 60);
});
await page.addStyleTag({ content: 'body > *:not(#view){display:none !important}' });
for (const n of names) {
  try {
    const said = await page.evaluate(pose, PLACES[n]);
    await page.screenshot({ path: path.join(out, n + '.jpg'), type: 'jpeg', quality: 90 });
    console.log(`  ${n.padEnd(8)} ${said}`);
  } catch (e) {
    console.log(`  ${n}: ${e.message.split('\n')[0]}`);
  }
}
if (errors.length) console.log('  errors: ' + [...new Set(errors)].join(' | ').slice(0, 1500));
await browser.close();
site.stop();
process.exit();
