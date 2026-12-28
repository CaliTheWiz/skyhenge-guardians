/* Turns the ship on the start menu with a mouse, a finger and the keyboard, and looks at every ship and skin all the way
   round to see that none leaves the screen or covers the menu. */
import { check, fingers, openGame, run, shot } from './lib.mjs';

const yaw = page => page.evaluate(() => game.stand.yaw),
  state = page => page.evaluate(() => game.state);
/** The box of the hull on show, in pixels, against the space the menu leaves it. A creature is measured in the pose its bones
    have it in, not stretched out straight as it was built. */
const box = page =>
  page.evaluate(() => {
    const p = game.skiff.pos.clone(),
      b = { l: 1e9, r: -1e9, t: 1e9, b: -1e9 };
    game.skiff.body.group.traverse(o => {
      if (!o.isMesh || !o.visible || !o.geometry.attributes.position) return;
      const at = o.geometry.attributes.position;
      for (let i = 0; i < at.count; i += 3) {
        o.getVertexPosition(i, p).applyMatrix4(o.matrixWorld).project(game.camera);
        const x = (p.x * 0.5 + 0.5) * innerWidth,
          y = (0.5 - p.y * 0.5) * innerHeight;
        b.l = Math.min(b.l, x);
        b.r = Math.max(b.r, x);
        b.t = Math.min(b.t, y);
        b.b = Math.max(b.b, y);
      }
    });
    return b;
  });

/** The brightest light any of a spread of angles throws at the lens, drawn with nothing but the ship. A flat facet of glass
    catching the sun once came out too bright for the picture to hold, and one such pixel can black out a whole phone screen. */
const glare = ships => {
  const { renderer, camera, scene, skiff, stand } = game,
    to = game.composer.renderTarget1,
    w = Math.floor(to.width),
    h = Math.floor(to.height),
    px = new Uint16Array(w * h * 4),
    masks = new Map();
  scene.traverse(o => {
    let p = o;
    while (p && p !== skiff.root) p = p.parent;
    if (!p && !o.isLight) (masks.set(o, o.layers.mask), (o.layers.mask = 0));
  });
  let top = 0;
  for (const i of ships) {
    game.pick(Object.keys(skiff.bodies)[i], true);
    game.dress('craft');
    for (let a = 0; a < 60; a++) {
      stand.yaw = a * 2.399963;
      stand.tip = -0.7 + (a / 60) * 1.7;
      game.tick(1 / 60);
      camera.updateMatrixWorld();
      renderer.setRenderTarget(to);
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(to, 0, 0, w, h, px);
      // half floats sort like whole numbers, and infinity and "not a number" come after all the rest
      for (let n = 0; n < px.length; n++) if ((n & 3) < 3 && (px[n] & 0x7fff) > top) top = px[n] & 0x7fff;
    }
  }
  renderer.setRenderTarget(null);
  for (const [o, m] of masks) o.layers.mask = m;
  return top >= 0x7c00 ? Infinity : 2 ** ((top >> 10) - 15) * (1 + (top & 1023) / 1024);
};

export default async ({ browser, url }) => {
  {
    const { page, context, errors } = await openGame(browser, url),
      hint = () => page.evaluate(() => getComputedStyle(document.getElementById('spinHint')).opacity > 0.05 && !document.getElementById('spinHint').classList.contains('off'));
    await run(page, 10);
    check(await hint(), 'desktop: a hint says the ship can be turned');
    await page.mouse.move(300, 200);
    await page.mouse.down();
    await page.mouse.move(420, 200, { steps: 8 });
    await run(page, 2);
    const held = await yaw(page);
    await page.mouse.up();
    check(held > 0.5, `desktop: dragging right turns it that way (${held.toFixed(2)})`);
    check((await state(page)) === 'TITLE', 'desktop: letting go of a drag does not launch');
    check(!(await hint()), 'desktop: the hint goes once it has been turned');
    await run(page, 40);
    const coast = await yaw(page);
    check(coast > held + 0.05, 'desktop: it coasts on after the drag');
    await run(page, 300);
    const rest = await yaw(page);
    await run(page, 60);
    check(Math.abs((await yaw(page)) - rest) < 0.001, 'desktop: and comes to rest');
    await page.keyboard.press('Digit2');
    await run(page, 2);
    check(Math.abs((await yaw(page)) - rest) < 0.001, 'desktop: the next ship is shown from the same side');
    await page.keyboard.down('KeyQ');
    await run(page, 60);
    await page.keyboard.up('KeyQ');
    check((await yaw(page)) < rest - 1, 'desktop: Q turns it too');
    await page.mouse.move(300, 200);
    await page.mouse.down();
    await page.mouse.move(300, 320, { steps: 6 });
    await page.mouse.up();
    check((await page.evaluate(() => game.stand.tip)) > 0.3, 'desktop: dragging down shows its back');
    await page.mouse.click(300, 200);
    await run(page, 2);
    check((await state(page)) === 'TITLE', 'desktop: a plain click on the scene does nothing');
    await page.click('#launch');
    await run(page, 2);
    const straight = await page.evaluate(() => {
      const f = game.skiff.vel.clone().set(0, 0, -1).applyQuaternion(game.skiff.root.quaternion);
      return f.dot(game.rig.sight());
    });
    check(straight > 0.95, 'desktop: and the run starts with the ship straight');
    check(!errors.length, 'desktop: no errors ' + errors.join(' | '));
    await context.close();
  }
  const all = async ([name, w, h]) => {
    const phone = name !== 'desktop',
      { page, context, errors } = await openGame(browser, url, { w, h, phone }),
      say = text => `${name}: ${text}`;
    await run(page, 10);
    await shot(page, `spin-${name}-hint`);
    if (phone) {
      const touch = await fingers(page),
        y = h * 0.42;
      await touch('touchStart', [[1, w * 0.45, y]]);
      for (let i = 1; i <= 6; i++) await touch('touchMove', [[1, w * 0.45 + i * 15, y]]);
      await run(page, 2);
      check((await yaw(page)) > 0.5, say('a finger turns it'));
      await touch('touchEnd', []);
      await run(page, 200);
      check((await state(page)) === 'TITLE', say('and does not launch'));
      const was = await yaw(page);
      await page.tap('#skinRelic');
      await page.tap('#skinCraft');
      await run(page, 2);
      check((await yaw(page)) === was, say('buttons do not turn it'));
    }
    const over = [];
    for (let i = 0; i < 6; i++)
      for (const skin of ['craft', 'relic'])
        for (let a = 0; a < 8; a++) {
          await page.evaluate(
            ([i, skin, a]) => {
              if (!a) {
                game.pick(Object.keys(game.skiff.bodies)[i], true);
                game.dress(skin);
              }
              game.stand.yaw = (a / 8) * Math.PI * 2;
              game.stand.tip = 0;
              for (let n = 0; n < (a ? 2 : 90); n++) game.tick(1 / 60);
            },
            [i, skin, a],
          );
          const b = await box(page);
          if (!(b.l >= 0 && b.r <= w && b.t >= 0)) over.push(`${i + 1} ${skin} at ${a * 45}: ${Object.values(b).map(Math.round).join(' ')}`);
        }
    if (phone && w < h) {
      const peak = await page.evaluate(glare, [0, 4]);
      check(peak < 64, say(`no angle flashes too brightly for the picture to hold (brightest ${peak.toFixed(1)})`));
    }
    const broken = await page.evaluate(() => {
      const bad = new Set();
      game.scene.traverse(o => {
        const at = o.geometry?.attributes.position;
        if (at && !at.array.every(Number.isFinite)) bad.add(`${o.type} ${o.geometry.type} ${at.count}`);
      });
      return [...bad];
    });
    check(!broken.length, say('no shape has a corner that is nowhere ' + broken.join(' | ')));
    check(!over.length, say('every ship and skin stays on screen all the way round' + over.map(o => '\n         ' + o).join('')));
    check(!errors.length, say('no errors ' + errors.join(' | ')));
    await context.close();
  };
  await Promise.all([
    ['upright', 393, 660],
    ['sideways', 812, 326],
    ['desktop', 1280, 720],
  ].map(all));
};
