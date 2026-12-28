/* Where the map stops. Looks outward from its edges, at every height a ship can reach, and makes sure that the cloud sea has turned
   into sky before it runs out, and that cloud covers the top of the canyon walls all the way round. */
import { check, openGame } from './lib.mjs';

export default async ({ browser, url }) => {
  const { page, context, errors } = await openGame(browser, url, { w: 320, h: 240, seed: 3 });
  const r = await page.evaluate(() => {
    const g = game,
      w = g.world,
      c = g.camera,
      gl = g.renderer.getContext(),
      SEA = -32,
      MID = -45;
    g.checkpoint = { ship: g.ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'islands' };
    g.start(true);
    g.drones.dismiss();
    for (let i = 0; i < 30; i++) g.tick(1 / 60);
    const sea = [], // the cloud sea's own meshes, and the clouds that stand on it
      heaps = w.rimmed.map(q => q.mesh);
    g.scene.traverse(o => o.isMesh && o.material.customProgramCacheKey?.() === 'cloud-sea' && sea.push(o));
    const shoot = (from, to) => {
        c.clearViewOffset();
        c.fov = 50;
        c.position.set(...from);
        c.up.set(0, 1, 0);
        c.lookAt(...to);
        c.updateProjectionMatrix();
        c.updateMatrixWorld();
        w.dive(c.position.y);
        for (const k of ['uVeil', 'uFast']) g.grade.uniforms[k].value = 0;
        g.draw();
        g.draw();
        const { width: W, height: H } = g.canvas,
          px = new Uint8Array(W * H * 4);
        gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
        return px;
      },
      worst = { golden: 0, eclipse: 0 };
    // the picture with and without the sea, along the very line where it stops: there must be nothing to tell them apart
    for (const [mood, e] of [['golden', 0], ['eclipse', 1]]) {
      w.setEclipse(e);
      for (const [turn, high] of [[0, 195], [1.6, 195], [2.4, 90], [4.7, 195], [5.5, 20]]) {
        const at = (d, y) => [Math.cos(turn) * d, y, Math.sin(turn) * d + MID],
          eye = at(345, high),
          rim = at(1290, SEA);
        for (const o of heaps) o.scale.setScalar(0); // out of the way: they would hide the line
        const a = shoot(eye, rim);
        for (const o of sea) o.visible = false;
        const b = shoot(eye, rim),
          { width: W, height: H } = g.canvas;
        for (const o of sea) o.visible = true;
        for (const o of heaps) o.scale.setScalar(1);
        for (let y = (H / 2 - 3) | 0; y < H / 2 + 3; y++)
          for (let x = (W * 0.4) | 0; x < W * 0.6; x++) for (let k = 0; k < 3; k++) worst[mood] = Math.max(worst[mood], Math.abs(a[(y * W + x) * 4 + k] - b[(y * W + x) * 4 + k]));
      }
    }
    w.setEclipse(0);
    // round the canyon, from as high as the sealed clouds allow: does something stand in front of the top of the wall?
    w.seal(true, true);
    const parts = w.curtain.parts.map(m => m.geometry.attributes.position),
      bare = [];
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2,
        dir = [Math.cos(a), Math.sin(a)];
      let wall = 250;
      while (wall < 470 && w.floor(dir[0] * wall, dir[1] * wall + MID) < -47) wall += 2;
      // the hem of the mist, the part of it level with the rim, and where it joins the clouds, in this direction
      let near = Infinity,
        joined = false;
      for (const p of parts)
        for (let k = 0; k < p.count; k++) {
          const x = p.getX(k),
            z = p.getZ(k) - MID;
          if ((x * dir[0] + z * dir[1]) / Math.hypot(x, z) < 0.9985) continue;
          if (p.getY(k) > -55 && p.getY(k) < -45) near = Math.min(near, Math.hypot(x, z));
          if (p.getY(k) > -36) joined = true;
        }
      if (near > wall || !joined) bare.push(i * 5);
    }
    return { worst, sea: sea.length, heaps: heaps.length, bare };
  });
  check(r.sea > 0 && r.heaps > 0, `there is a cloud sea to look at, in ${r.sea} pieces, with ${r.heaps} pieces of cloud round the edges`);
  for (const [mood, d] of Object.entries(r.worst)) check(d <= 4, `${mood}: where the cloud sea stops it is the colour of the sky behind it (off by ${d} of 255 at worst)`);
  check(!r.bare.length, `mist hangs in front of the top of the canyon walls all the way round${r.bare.length ? ', except at ' + r.bare.join(', ') + ' degrees' : ''}`);
  check(!errors.length, 'no errors' + (errors.length ? ': ' + errors[0] : ''));
  await context.close();
};
