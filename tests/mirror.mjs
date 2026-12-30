/* The piece of the broken mirror in the freed desert: that every ship can fly into the hollow pyramid to it and out again without passing through stone, that
   it is taken once, in silence, and kept, that it is only there when the desert is free, and that the fox stays away from home until every piece there is so far is held. */
import { check, openGame, reopen } from './lib.mjs';

/** The pieces that hang in other worlds so far. The one in Starhenge is looked at by whale.mjs. */
const OTHERS = ['starhenge'];
const SAVE = (o = {}) => JSON.stringify({ all: false, first: 'interceptor', had: ['interceptor', 'dragonfly', 'manta'], beaten: ['skyhenge', 'sandhenge'], pieces: OTHERS, ...o });

export default async ({ browser, url }) => {
  const { page, context, errors } = await openGame(browser, url, { w: 640, h: 360, seed: 7, desert: true, before: `localStorage.getItem('skyhenge-levels') ?? localStorage.setItem('skyhenge-levels', '${SAVE()}')` });
  const tools = () =>
    page.evaluate(() => {
      game.draw = () => {};
      window.push = { throttle: 0, steer: 0 };
      const merge = game.touch.merge.bind(game.touch);
      game.touch.merge = (i, dt) => {
        merge(i, dt);
        Object.assign(i, push);
      };
      window.said = [];
      const toast = game.hud.toast;
      game.hud.toast = t => (/^Runes/.test(t) || said.push(t), toast.call(game.hud, t));
      window.wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
      /** Puts the ship there, looking at that. */
      window.face = (at, to) => {
        const k = game.skiff,
          S = game.sand;
        k.pos.copy(at);
        k.vel.set(0, 0, 0);
        k.yaw = game.rig.yaw = game.inp.yaw = Math.atan2(at.x - to.x, at.z - to.z);
        game.rig.pitch = game.inp.pitch = 0;
        S.was = S.gorge.near(at.x, at.z).s;
        S.gorge.jump(S.was);
      };
      /** Looks at a spot and flies there. Gives the seconds that took, and how deep in stone the ship or the lens came to be. */
      window.fly = (to, near, most, until) => {
        const k = game.skiff,
          R = game.sand.gorge.robbed,
          p = k.pos,
          out = { t: 0, ship: 9, lens: 9 };
        while (out.t < most && p.distanceTo(to) > near && !until?.()) {
          game.rig.yaw += Math.max(-0.05, Math.min(0.05, wrap(Math.atan2(p.x - to.x, p.z - to.z) - game.rig.yaw)));
          game.rig.pitch += Math.max(-0.03, Math.min(0.03, Math.atan2(to.y - p.y, Math.hypot(to.x - p.x, to.z - p.z)) - game.rig.pitch));
          push.throttle = 1;
          game.tick(1 / 60);
          out.t += 1 / 60;
          out.ship = Math.min(out.ship, R.far(p.x, p.y, p.z));
          const c = game.camera.position;
          out.lens = Math.min(out.lens, R.far(c.x, c.y, c.z));
        }
        push.throttle = 0;
        out.there = p.distanceTo(to) <= near || !!until?.();
        return out;
      };
    });
  await tools();

  const before = await page.evaluate(() => {
    game.goSand(true);
    for (let i = 0; i < 30; i++) game.tick(1 / 60);
    const race = game.sand.piece.taken;
    game.goSand(false, false, true);
    for (let i = 0; i < 30; i++) game.tick(1 / 60);
    return { race, free: !game.sand.piece.taken, solid: ((r, h) => [game.world.solid(h.x, h.y, h.z), game.world.solid(...r.mouth(-50, 11).toArray())])(game.sand.gorge.robbed, game.sand.gorge.robbed.heart) };
  });
  check(before.race && before.free, 'mirror: the piece is in the desert once that is free, and not during the race');
  check(!before.solid[0] && before.solid[1], 'the pyramid is hollow, with thick walls that stop shots');

  // every ship in and out again, and the piece with the first
  for (const ship of ['interceptor', 'vanguard', 'orrery', 'phantom', 'dragonfly']) {
    const r = await page.evaluate(ship => {
      const { piece, gorge: g } = game.sand,
        R = g.robbed;
      game.pick(ship, true);
      if (game.progress.pieces.includes('sandhenge')) (piece.set(true, ...R.heart.toArray()), (game.sand.taken = 0));
      face(R.mouth(150, 16), R.heart);
      fly(R.mouth(88, 12), 9, 14); // down off the last dune first
      const into = fly(R.heart, 14, 14, () => piece.t >= 0),
        got = piece.t >= 0,
        home = JSON.parse(localStorage.getItem('skyhenge-levels')).pieces;
      let seen = 0;
      // let go, and it comes to the ship and goes in
      for (let i = 0; i < 60 * 4 && !piece.taken; i++) (game.tick(1 / 60), (seen = Math.max(seen, piece.group.visible ? piece.group.position.distanceTo(game.skiff.pos) : 0)));
      const turn = fly(R.mouth(40, 12), 9, 14),
        back = fly(R.mouth(135, 18), 14, 14);
      return { into, got, home, seen, turn, back, taken: piece.taken };
    }, ship);
    check(r.got && r.into.there && r.taken && r.home?.join() === [...OTHERS, 'sandhenge'].join(), `${ship}: in through the back in ${r.into.t.toFixed(1)} s, and it has the piece at once`);
    check(r.turn.there && r.back.there, `and it finds its way out again, in ${(r.turn.t + r.back.t).toFixed(1)} s`);
    const deep = Math.min(r.into.ship, r.turn.ship, r.back.ship),
      lens = Math.min(r.into.lens, r.turn.lens, r.back.lens);
    check(deep > 1.2 && lens > 0.3, `neither the ship nor the lens goes into the stone (${deep.toFixed(1)} and ${lens.toFixed(1)} m clear)`);
  }
  check(!(await page.evaluate(() => said.length)), 'nothing is said about it');
  // hard against the walls, from inside and out
  const walls = await page.evaluate(() => {
    const R = game.sand.gorge.robbed,
      k = game.skiff,
      at = (x, up, z) => R.heart.set(R.o.x + x * Math.cos(R.o.turn) + z * Math.sin(R.o.turn), R.o.level + up, R.o.z - x * Math.sin(R.o.turn) + z * Math.cos(R.o.turn));
    let least = 9;
    for (const [from, to] of [[[0, 15, 0], [60, 15, 0]], [[0, 15, 0], [0, 15, 60]], [[0, 15, 0], [30, 90, 30]], [[110, 20, 0], [0, 20, 0]], [[40, 20, -130], [30, 20, 0]], [[0, 130, -30], [0, 0, 0]]]) {
      const goal = at(...to).clone();
      face(at(...from), goal);
      for (let i = 0; i < 150; i++) {
        k.vel.subVectors(goal, k.pos).normalize().multiplyScalar(90);
        game.tick(1 / 60);
        least = Math.min(least, R.far(k.pos.x, k.pos.y, k.pos.z));
      }
    }
    return least;
  });
  check(walls > 1, `flown hard at it from inside, outside and above, a ship stays out of the stone (${walls.toFixed(1)} m)`);

  await reopen(page);
  await page.evaluate(() => game.fetch('sandhenge'));
  await tools();
  const again = await page.evaluate(() => {
    game.goSand(false, false, true);
    for (let i = 0; i < 30; i++) game.tick(1 / 60);
    const gone = game.sand.piece.taken && !game.sand.piece.group.visible;
    game.goHome();
    for (let i = 0; i < 30; i++) game.tick(1 / 60);
    const st = game.home.stray;
    return { gone, mood: st.mood, seen: st.root.visible || st.rift.group.visible || st.crack.group.visible };
  });
  check(again.gone, 'it is not there again after the page is opened again');
  check(again.mood === 'held' && again.seen, 'and with every piece there is so far, the fox is at home in its rift');
  // what a save has decides whether the fox is there
  const all = ['sandhenge', 'starhenge', 'icehenge', 'wildhenge', 'stormhenge'];
  for (const [o, mood, what] of [
    [{}, 'none', 'without the piece there is no fox and no broken air at home'],
    [{ pieces: all.slice(1) }, 'none', 'nor with others and one missing'],
    [{ pieces: all }, 'held', 'with all five there is'],
    [{ crack: true }, 'gone', 'whoever broke the sky before there were pieces still has the way to its wood'],
    [{ beaten: ['skyhenge', 'foxwood'] }, 'friend', 'and whoever won it still has the fox'],
  ]) {
    const got = await page.evaluate(o => {
      const { progress } = game;
      progress.won = { ...progress.won, pieces: [], crack: false, beaten: ['skyhenge', 'sandhenge'], ...o };
      game.goHome();
      for (let i = 0; i < 9; i++) game.tick(1 / 60);
      const st = game.home.stray;
      return { mood: st.mood, seen: st.root.visible || st.rift.group.visible || st.crack.group.visible };
    }, o);
    check(got.mood === mood && (mood !== 'none' || !got.seen), `${what} (${got.mood})`);
  }
  check(!errors.length, 'no errors ' + errors.slice(0, 2));
  await context.close();
};
