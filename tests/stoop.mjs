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
  /** A shot that will go by `side` metres to the side of the ship, if it flies on. */
  window.shot = (side, ahead = 60) => {
    const s = game.skiff,
      d = game.drones.list.at(-1),
      o = game.drones.launch(spot(ahead, side, 0, s.pos), spot(0, side, 0, s.pos), d, 1);
    o.v.copy(F).multiplyScalar(-40);
    return o;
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

  const escape = async ({ on }) => {
    const shaved = arm => on(arm, [], 500, () => {
      const s = game.skiff;
      dive(30);
      s.boost = 0.3;
      const o = shot(4.5);
      let slow = 1;
      dive(50, () => (slow = Math.min(slow, game.ways.tempo)), false);
      return [slow, s.boost, o.life > 0];
    });
    const plain = await shaved(null);
    check(plain[0] === 1 && plain[1] < 0.3, 'a plain Dive takes no notice of a near miss');
    for (const l of [1, 2, 3]) {
      const [slow, boost, left] = await shaved(slip(l));
      check(slow < 0.5 && boost > 0.6 && !left, `level ${l}: a near miss slows time, fills the boost and takes the shot (${slow}, ${boost.toFixed(2)})`);
    }
    // somebody who comes along behind, once the ship is past
    const chased = arm => on(arm, [[60, 60, 40]], 500, () => {
      const way = [];
      dive(150, () => way.push(game.skiff.pos.clone()));
      const d = row[0];
      d.pin = null;
      const hurt = [];
      fly(60, i => {
        const q = way[Math.min(way.length - 1, 95 + i)];
        d.post = { pos: q };
        d.pos.copy(q);
        if (i === 40) hurt.push(harm()[0]);
      });
      return hurt[0];
    });
    const [c1, c2] = [await chased(slip(1)), await chased(slip(2))];
    check(c1 === 0 && c2 >= 6, `level 2: the hoops cut whoever comes after the ship (${c2}, level 1 ${c1})`);
    // the cry
    const cried = arm => on(arm, [[205, 10, 3], [215, -12, 0]], 500, () => {
      dive(118);
      const o = shot(9, 70);
      row.forEach(d => (d.pin = null));
      const was = row.map(d => d.pos.distanceTo(game.skiff.pos)),
        at = row.map(d => d.pos.clone());
      let most = 0;
      fly(75, () => (most = Math.max(most, ...row.map(d => d.scared))));
      return [most > 0, o.life > 0, Math.round(Math.min(...row.map((d, i) => d.pos.distanceTo(at[i])))), was.map(Math.round), row.map(d => d.state)];
    });
    const [k2, k3] = [await cried(slip(2)), await cried(slip(3))];
    check(!k2[0] && k3[0] && k3[2] > 20, `level 3: letting go sends small enemies off (${k3[2]} m, level 2 ${k2[2]} m)`);
    check(!k3[1], 'and shots ahead drop out of the air');
    const short = await on(slip(3), [[90, 8, 0]], 500, () => {
      dive(40);
      fly(20);
      return row[0].scared;
    });
    check(!(short > 0), 'a Dive that did not reach the barrier has no cry');
    const back = await on(slip(3), [[205, 10, 3]], 500, () => {
      dive(118);
      row[0].pin = null;
      fly(300);
      return [row[0].scared, game.ways.stoop.cry, game.ways.stoop.way.length, game.ways.stoop.curls.length];
    });
    check(back[0] <= 0 && !back[1] && !back[2] && !back[3], 'they come to themselves again, and nothing is left hanging');
  };
  await Promise.all([attack(A), escape(B)]);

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
