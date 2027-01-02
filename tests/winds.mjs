/* The Halo's wind (src/winds.ts): rings that hit, knock back and make things crash, a whirlwind that carries and hurls, a sail that catches shots and
   blows them back, and a tunnel that flings aside what is ahead. On enemies in open air. */
import { check, openGame, shot } from './lib.mjs';

const air = () => {
  /** A fresh run in open air, and enemies ahead at `at`: metres off, to the right, up. They hold still until they are knocked. */
  window.fresh = (at, { hp = 400, steps = {} } = {}) => {
    const g = game;
    g.pick('orrery');
    g.shop.steps.clear();
    for (const [id, n] of Object.entries(steps)) g.shop.steps.set(id, n);
    g.checkpoint = { ship: 'orrery', broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'islands' };
    g.start(true);
    g.drones.dismiss();
    g.foes.release(-1);
    for (let i = 0; i < 30; i++) g.tick(1 / 60);
    const s = g.skiff,
      F = (window.F = g.rig.sight().clone()),
      R = (window.R = F.clone().set(-F.z, 0, F.x).normalize());
    s.pos.y += 90;
    s.settle();
    window.at = (d, r, u) => s.pos.clone().addScaledVector(F, d).addScaledVector(R, r).add({ x: 0, y: u, z: 0 });
    window.row = g.drones.list.slice(0, at.length);
    row.forEach((d, i) => {
      const p = at_(at[i]);
      d.reset({ pos: p });
      d.sh = 0;
      d.hp = d.was = hp;
      d.pos.copy(p);
      d.pin = p;
      d.held = 0;
      d.loose = false;
    });
    fly(20); // the lens catches up, and something is aimed at
  };
  window.at_ = a => at(...a);
  window.fly = (k, each) => {
    for (let i = 0; i < k; i++) {
      game.skiff.safe = 9;
      for (const d of row) {
        d.cool = 99;
        // it stays where it was put until the wind has hold of it
        d.loose ||= game.winds.flung.has(d) || d.held > 0;
        if (!d.loose && d.alive) d.pos.copy(d.pin);
      }
      game.tick(1 / 60);
      each?.(i);
    }
  };
  window.lost = () => row.map(d => Math.round((d.was - Math.max(0, d.hp)) * 10) / 10);
  window.moved = () => row.map(d => Math.round(d.pos.distanceTo(d.pin)));
  /** One pull of the trigger. */
  window.puff = () => {
    const n = game.shots;
    game.mouse = true;
    for (let i = 0; i < 60 && game.shots === n; i++) fly(1);
    game.mouse = false;
  };
};

export default async ({ browser, url }) => {
  const { page, context, errors } = await openGame(browser, url, { w: 480, h: 270, seed: 5 });
  await page.evaluate(air);
  const go = f => page.evaluate(f);

  const ring = await go(() => {
    fresh([[45, 0, 0]]);
    const d = game.skiff.st.dmg;
    puff();
    let far = 0;
    fly(70, () => (far = Math.max(far, row[0].pos.distanceTo(row[0].pin))));
    return { lost: lost()[0], d, far };
  });
  check(ring.lost >= ring.d * 0.9 && ring.lost < ring.d * 2.2, `one pair of rings hits once (${ring.lost} of a shot worth ${ring.d})`);
  check(ring.far > 8 && ring.far < 40, `and knocks an enemy ${ring.far.toFixed(0)} m away`);

  const two = await go(() => {
    fresh([[45, 0, 0], [45, 12, 0]]);
    game.winds.knock(row[0], R, 42);
    fly(40);
    return lost();
  });
  check(two[0] > 4 && two[1] > 4, `one knocked into another hurts both (${two})`);

  const wide = await go(() => {
    const met = [0, 3].map(n => {
      fresh([[60, 0, 0], [60, 5.6, 0]], { steps: n ? { hoop: n } : {} });
      puff();
      game.winds.knock = () => {}; // only what the ring itself meets
      fly(45);
      delete game.winds.knock;
      return lost().filter(n => n > 0).length;
    });
    return met;
  });
  check(wide[0] === 1 && wide[1] === 2, `its upgrade makes the rings wide enough to go through two abreast (${wide})`);

  const whirl = await go(() => {
    fresh([[50, -6, 0], [50, 6, 0], [58, 0, 3]]);
    const g = game;
    let up = 0,
      whole = 0,
      most = 0;
    g.bombBuffer = 0.3;
    fly(30);
    for (let i = 0; i < 420 && (g.bay.bombs.items.some(b => b.life > 0 && !b.blown) || i < 60); i++) {
      fly(1);
      const b = g.bay.bombs.items.find(q => q.life > 0 && q.well > 0);
      if (b) ((whole += 1 / 60), (up = Math.max(up, ...row.map(d => d.pos.y - d.pin.y))));
      most = Math.max(most, ...moved());
    }
    fly(60, () => (most = Math.max(most, ...moved())));
    return { up, whole, most, lost: lost(), held: g.winds.flung.size };
  });
  check(whirl.whole > 2.4 && whirl.whole < 3.6, `the whirlwind stands for ${whirl.whole.toFixed(1)} s`);
  check(whirl.up > 6 && whirl.lost.every(n => n > 10), `it carries them up (${whirl.up.toFixed(0)} m) and hurts all three (${whirl.lost})`);
  check(whirl.most > 30 && !whirl.held, `and hurls them (${whirl.most} m), and then lets go of them`);

  const back = await go(() => {
    fresh([[38, 0, 0], [60, 9, 0]]);
    const g = game,
      s = g.skiff;
    for (let i = 0; i < 6; i++) g.drones.launch(at(9 + i, (i - 2.5) * 1.5, 1), s.pos, null);
    const hull = s.hull;
    s.trick(1, g.inp);
    let held = 0,
      sent = 0;
    fly(100, () => {
      const on = g.drones.orbs.items.filter(o => o.life > 0);
      held = Math.max(held, on.filter(o => o.held !== null).length);
      sent = Math.max(sent, on.filter(o => o.back).length);
    });
    return { held, sent, down: row.filter(d => !d.alive).length, hurt: hull - s.hull };
  });
  check(back.held >= 4, `thrown back, the sail catches what comes at it (${back.held} of 6 shots)`);
  check(back.sent >= 4 && back.down === 2 && back.hurt <= 0, `and blows them back, shared out between the enemies ahead (${back.down} of 2 down)`);

  const gale = await go(() => {
    fresh([[40, 2, 0], [48, -2, 0], [40, 30, 0]]);
    const s = game.skiff;
    for (let i = 0; i < 3; i++) game.drones.launch(at(30 + i * 4, 0, 1), s.pos, null);
    game.keys.add('ShiftLeft');
    let off = [0, 0, 0],
      far = 0;
    fly(40, () => {
      off = off.map((n, i) => Math.max(n, moved()[i]));
      far = Math.max(far, game.winds.long);
    });
    const shots = game.drones.orbs.items.filter(o => o.life > 0 && !o.back).length;
    game.keys.clear();
    fly(20);
    return { off, far, shots, most: game.up('gale'), shut: game.winds.long, lost: lost(), pace: s.speed };
  });
  check(gale.far > gale.most * 0.9 && gale.shut === 0, `the boost runs a tunnel ${gale.far.toFixed(0)} m ahead and shuts it again`);
  check(gale.off[0] > 8 && gale.off[1] > 8 && gale.lost[0] > 0 && !gale.lost[2], `it flings aside who is in it and leaves who is not (${gale.off} m, ${gale.lost})`);
  check(!gale.shots, 'and no shot comes down it');

  // looking from side to side while it flies ahead is no boost: the sail swings with it, and the speed stays what it was
  const look = await go(() => {
    fresh([]);
    const g = game,
      s = g.skiff,
      was = s.onCrack,
      log = [];
    let cracks = 0,
      jolt = 0;
    g.keys.add('KeyW');
    fly(150);
    s.onCrack = (k, way) => (cracks++, was(k, way));
    const v = s.vel.clone();
    fly(320, i => {
      g.rig.yaw += (Math.floor(i / 80) % 2 ? -1 : 1) * 0.032;
      log.push(s.speed);
      jolt = Math.max(jolt, v.distanceTo(s.vel));
      v.copy(s.vel);
    });
    s.onCrack = was;
    g.keys.clear();
    return { cracks, jolt, from: log[0], most: Math.max(...log), least: Math.min(...log) };
  });
  check(
    look.cracks > 1 && look.most < look.from + 2 && look.least > look.from * 0.7 && look.jolt < 4,
    `turning the view swings the sail (${look.cracks} times) and never speeds it up (${look.from.toFixed(0)} m/s, then ${look.least.toFixed(0)} to ${look.most.toFixed(0)}, ${look.jolt.toFixed(1)} in a frame at most)`,
  );
  await shot(page, 'winds-after');
  check(!errors.length, 'no errors ' + errors.join(' '));
  await context.close();
};
