/* The Arrow's Dive as it is upgraded (src/stoop.ts): that each level does what it says and what the one before it does, on enemies that stand still in open air. */
import { check, openGame } from './lib.mjs';

const air = () => {
  /** A fresh run high up with this Dive. `at` is where enemies stand: metres ahead, to the right and up. */
  window.fresh = (arm, at = [], hp = 500) => {
    const g = game;
    g.keys.clear();
    g.pick('interceptor');
    g.checkpoint = { ship: 'interceptor', broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'islands' };
    g.start(true);
    g.drones.dismiss();
    g.foes.release(-1);
    for (let i = 0; i < 30; i++) g.tick(1 / 60);
    const s = g.skiff;
    s.pos.set(-20, 130, 235);
    s.vel.set(0, 0, 0);
    s.settle();
    g.rig.yaw = g.inp.yaw = s.yaw;
    g.rig.pitch = g.inp.pitch = 0;
    g.ways.reset();
    g.ways.stoop.fit(arm);
    window.F = g.rig.sight().clone().setY(0).normalize();
    window.from = s.pos.clone();
    window.spot = (far, side, up, o = from) => o.clone().addScaledVector(F, far).add({ x: -F.z * side, y: up, z: F.x * side });
    window.row = g.drones.list.slice(0, at.length);
    row.forEach((d, i) => {
      d.pin = spot(...at[i]);
      d.reset({ pos: d.pin });
      d.post = { pos: d.pin };
      d.sh = 0;
      d.hp = hp;
      d.pos.copy(d.pin);
    });
    window.fly = (k, each) => {
      for (let i = 0; i < k; i++) {
        s.safe = 9;
        for (const d of row) {
          d.cool = 99;
          if (d.alive && d.pin) d.pos.copy(d.pin);
        }
        g.tick(1 / 60);
        each?.(i);
      }
    };
    /** Holds the Dive for `k` frames, with the boost kept full unless told otherwise. */
    window.dive = (k, each, full = true) => {
      g.keys.add('KeyW').add('ShiftLeft');
      fly(k, i => {
        if (full) s.boost = 1;
        each?.(i);
      });
      g.keys.delete('ShiftLeft');
    };
    window.harm = () => row.map(d => (d.alive ? Math.round((hp - d.hp) * 10) / 10 : 'gone'));
  };
};
const ram = level => ({ way: 'ram', level }),
  slip = level => ({ way: 'slip', level });

export default async ({ browser, url }) => {
  const open = async () => {
      const o = await openGame(browser, url, { w: 480, h: 270, seed: 5 });
      await o.page.evaluate(air);
      return { ...o, on: (arm, at, hp, go) => o.page.evaluate(`(() => { fresh(${JSON.stringify(arm)}, ${JSON.stringify(at)}, ${hp}); const out = (${go})(); game.keys.clear(); return out; })()`) };
    },
    [A, B] = await Promise.all([open(), open()]);

  const attack = async ({ on }) => {
    const through = arm => on(arm, [[135, 0, 0]], 500, () => {
      const s = game.skiff;
      let up = 0;
      dive(130, () => !up && !row[0].alive && (up = s.boost), false);
      return [row[0].alive, up];
    });
    const no = await through(null);
    for (const l of [1, 2, 3]) {
      const yes = await through(ram(l));
      check(!yes[0] && yes[1] > 0.98 && no[1] < 0.95, `level ${l}: the Dive goes through an enemy and is filled right up (${yes[1].toFixed(2)}, plain ${no[1].toFixed(2)})`);
    }
    // rings: how often, and how far
    const rings = arm => on(arm, [[190, 32, 0]], 500, () => {
      let n = 0;
      const { sonicBoom } = game.audio;
      game.audio.sonicBoom = () => n++;
      dive(200);
      game.audio.sonicBoom = sonicBoom;
      return [n, harm()[0]];
    });
    const [r1, r2, r3] = [await rings(ram(1)), await rings(ram(2)), await rings(ram(3))];
    check(r1[0] === 1 && r1[1] === 0, `level 1: one boom for one Dive, and close by (${r1})`);
    check(r2[0] >= 2 && r2[1] >= 8 && r3[0] === r2[0] && r3[1] >= 8, `level 2: a ring again and again, 32 m to the side as well, and level 3 has them too (${r2}; ${r3})`);
    // wings: what they add over the rings, to both sides, and not to what is far off
    const sides = [[185, -14, 3], [185, 18, 4], [185, 70, 0]],
      wings = arm => on(arm, sides, 500, () => (dive(200), harm()));
    const [w2, w3] = [await wings(ram(2)), await wings(ram(3))];
    check(w3[0] >= w2[0] + 6 && w3[1] >= w2[1] + 6 && w3[2] === 0, `level 3: wings cut on both sides (${w3}, with rings alone ${w2})`);
    const early = await on(ram(3), [[45, 14, 3]], 500, () => (dive(60), harm()[0]));
    check(early === 0, 'they only open past the barrier');
    // a boss takes a share
    const part = await on(ram(3), [], 500, () => {
      let sum = 0;
      const c = { kind: 'part', pos: spot(190, 12, 2), alive: true, hp: 1e6, sh: 0, r2: 9 },
        g = game,
        was = g.targets;
      g.keeperHit = (q, d) => (sum += d);
      Object.defineProperty(g, 'targets', { value: [c], writable: true, configurable: true });
      dive(200);
      delete g.keeperHit;
      g.targets = was;
      return Math.round(sum * 10) / 10;
    });
    check(part > 3 && part < 24, `one pass at a boss's shackle, which takes 40, is felt and does not break it (${part})`);
  };

  const speed = async ({ on }) => {
    /** For a held Dive: when each boom comes and how far it reaches, how fast it goes at the end, and what a shot at the hull does then. */
    const flown = (arm, k = 170) => on(arm, [], 500, `() => {
      const s = game.skiff, booms = [], was = {};
      let i = 0;
      for (const [k, f] of [['sonicBoom', () => booms.push(i)], ['gearUp', () => booms.push(i)]]) (was[k] = game.audio[k]), (game.audio[k] = f);
      dive(${k}, j => (i = j));
      Object.assign(game.audio, was);
      const pace = s.speed;
      s.safe = 0;
      game.keys.add('KeyW').add('ShiftLeft');
      for (let j = 0; j < 8; j++) (s.boost = 1), (s.hurt = 0), game.tick(1 / 60);
      const hit = s.damage(5, 1, 0);
      game.keys.delete('ShiftLeft');
      for (let j = 0; j < 30; j++) game.tick(1 / 60);
      s.hurt = 0;
      return [booms, Math.round(pace), hit, s.damage(5, 1, 0)];
    }`);
    const [p, a, b, c] = [await flown(null), await flown(slip(1)), await flown(slip(2)), await flown(slip(3))];
    check(p[0].length === 1 && p[0][0] > 60 && a[0].length === 1 && a[0][0] < 15, `level 1: the boom comes at once (after ${a[0]} frames, plain ${p[0]})`);
    check(b[0].length === 2 && b[0][0] === a[0][0] && b[1] > a[1] * 1.25, `level 2: a second boom and more speed (${b[0]}; ${b[1]} m/s, before ${a[1]})`);
    check(c[0].length === 3 && c[0][1] === b[0][1] && c[1] > b[1] * 1.2, `level 3: and a third (${c[0]}; ${c[1]} m/s)`);
    check(p[2] && a[2] && b[2] && !c[2], 'only at Mach 5 does nothing hit the ship');
    check(c[3], 'and once it has slowed down it can be hit again');
    // each boom reaches further than the one before
    const reach = (arm, far, k) => on(arm, [[far, 26, 0]], 500, `() => (dive(${k}), [harm()[0], row[0].scared > 0])`);
    const near = await on(slip(1), [[22, 12, 0]], 500, () => {
      const o = game.drones.launch(spot(24, -8, 0), spot(0, -40, 0), game.drones.list.at(-1), 1);
      dive(20);
      return [harm()[0], row[0].scared > 0, o.life > 0];
    });
    check(near[0] >= 5 && near[1] && !near[2], `the boom hurts who is near, throws them back and breaks shots (${near})`);
    const [r1, r2] = [await reach(slip(1), 88, 70), await reach(slip(2), 88, 70)];
    check(!r1[0] && r2[0] >= 5, `level 2: 26 m to the side as well (${r2}, level 1 ${r1})`);
    const [r3, r4] = [await on(slip(2), [[165, 40, 0]], 500, () => (dive(125), harm()[0])), await on(slip(3), [[165, 40, 0]], 500, () => (dive(125), harm()[0]))];
    check(!r3 && r4 >= 5, `level 3: and 40 m (${r4}, level 2 ${r3})`);
    // tapping the boost is no shield
    const taps = await on(slip(3), [], 500, () => {
      let n = 0;
      const { gearUp } = game.audio;
      game.audio.gearUp = () => n++;
      for (let i = 0; i < 9; i++) dive(9), fly(8);
      game.audio.gearUp = gearUp;
      return n;
    });
    check(taps >= 1 && taps <= 2, `tapping the boost for two and a half seconds makes ${taps} booms`);
    const race = await on(slip(3), [], 500, () => {
      const { dunes } = game.world;
      game.world.dunes = { gorge: { racing: true }, has: () => false };
      try { dive(110); } finally { game.world.dunes = dunes; }
      return game.skiff.haste;
    });
    check(race === 1, 'in the race it is no faster than a plain Dive');
    const left = await on(slip(3), [], 500, () => (dive(118), fly(200), [game.ways.stoop.clouds.length, game.ways.stoop.gear, game.skiff.haste]));
    check(!left[0] && !left[1] && left[2] === 1, 'nothing is left behind once it is over');
  };
  await Promise.all([attack(A), speed(B)]);

  const other = await A.page.evaluate(() => {
    fresh({ way: 'ram', level: 3 });
    game.pick('vanguard');
    game.start(true);
    fly(30);
    game.keys.add('KeyW').add('ShiftLeft');
    fly(120);
    game.keys.clear();
    return [game.ways.through, game.ways.stoop.wing];
  });
  check(!other[0] && !other[1], 'other ships boost as they always did');
  for (const { errors, context } of [A, B]) {
    check(!errors.length, 'no errors ' + errors.join(' '));
    await context.close();
  }
};
