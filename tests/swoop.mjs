/* The Arrow's bomb as it is upgraded (src/swoop.ts): that each level does what it says, that what is marked is what is hit, and that no
   bomb thrown without holding breaks a shackle. Enemies stand still in open air. */
import { check, openGame } from './lib.mjs';

const air = () => {
  /** A fresh run in open air with this bomb, and enemies held still at these places: ahead, to the right, up. */
  window.fresh = (arm, at = [[50, 0, 0]], hp = 500) => {
    const g = game;
    g.pick('interceptor');
    g.checkpoint = { ship: 'interceptor', broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'islands' };
    g.start(true);
    g.drones.dismiss();
    g.foes.release(-1);
    for (let i = 0; i < 30; i++) g.tick(1 / 60);
    const s = g.skiff,
      F = g.rig.sight().clone(),
      R = F.clone().set(-F.z, 0, F.x).normalize();
    g.ways.swoop.fit(arm);
    s.pos.y += 70;
    s.settle();
    window.spot = ([far, side, up]) => s.pos.clone().addScaledVector(F, far).addScaledVector(R, side).add({ x: 0, y: up, z: 0 });
    window.row = [];
    window.put = p => {
      const d = g.drones.list[row.length],
        pin = spot(p);
      d.reset({ pos: pin });
      d.sh = 0;
      d.hp = hp;
      d.pos.copy(pin);
      d.pin = pin;
      row.push(d);
    };
    at.forEach(put);
    window.free = false;
    window.fly = (k, each) => {
      for (let i = 0; i < k; i++) {
        s.safe = 9;
        for (const d of row) {
          d.cool = 99;
          if (d.alive && !free) d.pos.copy(d.pin);
        }
        g.tick(1 / 60);
        each?.(i);
      }
    };
    g.bombT = g.charges = 0;
    window.home = s.pos.clone();
  };
  /** Holds the bomb this many steps and lets it go. */
  window.toss = k => {
    game.holdBomb();
    fly(k);
    game.letBombGo();
    fly(1);
  };
  window.harm = () => row.map(d => (d.alive ? Math.round((500 - d.hp) * 10) / 10 : 999)); // a blast ends a drone however strong it is
  window.birds = mode => game.ways.swoop.birds.filter(b => b.live && (!mode || b.mode === mode)).length;
  window.tidy = () => ((game.mouse = false), game.keys.clear());
};
const flock = level => ({ way: 'flock', level }),
  strike = level => ({ way: 'strike', level }),
  ALL = [1, 2, 3].flatMap(l => [flock(l), strike(l)]);

export default async ({ browser, url }) => {
  const open = async () => {
      const o = await openGame(browser, url, { w: 480, h: 270, seed: 5 });
      await o.page.evaluate(air);
      o.on = (arm, at, hp, go, arg) => o.page.evaluate(`(() => { fresh(${JSON.stringify(arm)}, ${JSON.stringify(at)}, ${hp}); const out = (${go})(${JSON.stringify(arg)}); tidy(); return out; })()`);
      return o;
    },
    [A, B] = await Promise.all([open(), open()]);

  const flocks = async ({ on }) => {
    const six = [-25, -15, -5, 5, 15, 25].map(x => [55, x, 0]),
      down = () => (toss(2), fly(200), row.filter(d => !d.alive).length);
    check((await on(flock(1), six, 4, down)) === 6, 'thrown without holding, each seeker takes an enemy of its own');
    const aside = [[50, 0, 0], [-25, 40, 0]],
      [plain, on2] = [await on(null, aside, 4, down), await on(flock(1), aside, 4, down)];
    check(plain === 1 && on2 === 2, `and one that has beaten its own flies on to one off to the side (${on2}, a plain one ${plain})`);
    const up = await on(flock(2), [], 500, () => {
      toss(2);
      fly(150);
      const up = birds('ring');
      put([90, 0, 0]);
      fly(60);
      const far = harm()[0];
      put([40, 20, 0]);
      fly(120);
      const near = harm()[1];
      fly(900);
      return [up, far, near, birds()];
    });
    check(up[0] === 8 && up[1] === 0 && up[2] >= 28 && up[3] === 0, `swallows with nobody to hit stay up (${up[0]}), dive at what comes close (${up[2]} harm; far off ${up[1]}), and are gone in the end`);
    const [idle, shot] = [0, 1].map(k => [k]);
    const hawks = k => on(flock(3), [[100, 0, 0]], 500, k => {
      toss(40);
      fly(140);
      game.mouse = !!k;
      game.shoot = () => {}; // only what the hawks do is counted
      fly(620);
      delete game.shoot;
      return [harm()[0]];
    }, k[0]);
    const [a, b] = [await hawks(idle), await hawks(shot)];
    check(a[0] <= 45 && b[0] >= a[0] * 1.9, `hawks come back and go again for what the ship shoots at (${b[0]} harm, ${a[0]} if it does not shoot)`);
  };
  const strikes = async ({ on, page }) => {
    const three = [[50, 0, 0], [50, 5, 0], [50, 22, 0]],
      one = await on(strike(1), three, 500, () => {
        toss(40);
        const seen = [];
        fly(200, () => seen.at(-1) !== row[0].hp && seen.push(row[0].hp));
        return [seen.length - 1, seen[0] - seen[1], seen.at(-2) - seen.at(-1), harm()];
      });
    check(one[0] >= 8 && one[2] > one[1] && one[3][1] > 0 && one[3][2] === 0, `they hit one spot one after another (${one[0]} blows), each harder, and the last one reaches what stands right beside it (${one[3]})`);
    const on2 = await on(strike(1), [[50, 0, 0], [65, 20, 0]], 6, () => (toss(40), fly(260), row.filter(d => d.alive).length));
    check(on2 === 0, 'those that are left when it is beaten go on to the next');
    // the bigger ones are the same rope and more, and nobody waits for them
    const [land1, land2, land3] = await [1, 2, 3].reduce(async (all, l) => [...(await all), await on(strike(l), [[70, 0, 0]], 500, () => {
      toss(40);
      let first = 0;
      fly(150, i => (first ||= row[0].hp < 500 ? i : 0));
      return first;
    })], []);
    check(land2 > 0 && land3 > 0 && land2 <= land1 && land3 <= land2, `two ropes, and two with the great hawk, are there no later than one (${land1}, ${land2} and ${land3} steps)`);
    for (const l of [2, 3]) {
      const [near, far, shot, ends] = await on(strike(l), [[60, 0, 0], [60, 17, 0], [60, 60, 0]], 500, () => {
        toss(40);
        free = true;
        for (const d of row) ((d.orbit = { R: 0, h: 0 }), (d.post = { pos: d.pin.clone() }));
        const gap = i => row[i].pos.distanceTo(row[0].pos);
        let near = 99,
          far = 99,
          shot = 0;
        fly(150, () => {
          if (row[1].alive) near = Math.min(near, gap(1));
          if (row[2].alive && row[0].alive) far = Math.min(far, gap(2));
          if (game.ways.swoop.strikes[0]?.tied > 0 && game.ways.swoop.strikes[0].done < 0 && row[0].alive) shot = Math.max(shot, row[0].pos.distanceTo(game.ways.swoop.strikes[0].at));
        });
        return [near, far, shot, [row[0].alive, row[1].alive, row[2].alive]];
      });
      check(near < 8 && far > 50 && shot < 1 && !ends[0] && !ends[1] && ends[2], `${l === 2 ? 'two ropes' : 'and with the hawk they'} tie their target down (it moves ${shot.toFixed(1)} m) and drag in who stands near (to ${near.toFixed(1)} m), but not who is far off`);
    }
    const bare = await on(strike(2), [], 500, () => (toss(2), fly(20), game.ways.swoop.strikes.length * 10 + (fly(130), game.ways.swoop.strikes.length)));
    check(bare === 10, 'with nobody there they strike the place aimed at, and are gone');
    const back = await on(strike(3), [[55, 0, 0], [55, 24, 0]], 500, () => {
      toss(40);
      free = true;
      const q = game.drones.orbs.claim();
      q.life = 9;
      q.back = false;
      q.held = null;
      q.v.set(0, 0, 0);
      row[1].orbit = { R: 0, h: 0 };
      row[1].post = { pos: row[1].pin.clone() };
      let most = 0;
      fly(190, () => {
        if (q.life > 0) q.p.copy(row[0].pos).add({ x: 0, y: 14, z: 0 });
        most = Math.max(most, row[1].pos.distanceTo(row[1].pin));
      });
      return [most, q.life <= 0];
    });
    check(back[0] > 8 && back[1], `the great hawk throws back who stands round it, and shots in the air are gone (${Math.round(back[0])} m)`);
    // bosses
    const boss = (arm, kind, hold) => on(arm, [], 500, ([kind, hold, arm3]) => {
      // the guns are quiet: only what the hawks do is counted
      const g = game,
        was = g.targets,
        c = { kind, pos: spot([60, 0, 0]), r2: kind === 'core' ? [20, 20] : 20, rad: 4, hp: 1e6, sh: 0, hit: 0, alive: true, role: 'plate' };
      let sum = 0;
      g.coreHit = d => (sum += d);
      g.keeperHit = (q, d) => (sum += d);
      g.targets = [c];
      g.shoot = () => {};
      toss(hold);
      g.mouse = arm3;
      fly(700);
      g.mouse = false;
      delete g.shoot;
      g.targets = was;
      delete g.coreHit;
      delete g.keeperHit;
      return Math.round(sum * 10) / 10;
    }, [kind, hold, arm === ALL[4]]);
    const taps = [],
      fulls = [],
      cores = [];
    for (const arm of ALL) {
      taps.push(await boss(arm, 'part', 2));
      fulls.push(await boss(arm, 'part', 112));
      cores.push(await boss(arm, 'core', 112));
    }
    check(taps.every(n => n > 20 && n < 40), `no bomb thrown without holding breaks a shackle, which takes 40 (${taps})`);
    check(fulls.every(n => n >= 60 && n <= 190) && cores.every(n => n >= 100 && n <= 190), `a full one is felt, and none by more than the most there is (${fulls}; the Titan's heart ${cores})`);
  };
  await Promise.all([flocks(A), strikes(B)]);

  // what is marked is what is hit
  const near = [[50, 0, 0], [54, 9, 3], [60, -14, 0], [48, -26, 4], [70, 22, -3], [66, 4, 12]],
    missed = await Promise.all([[A, ALL.slice(0, 3)], [B, ALL.slice(3)]].map(async ([{ on }, arms]) => {
      const out = [];
      for (const arm of arms)
        for (const hold of [45, 112])
          out.push(await on(arm, near, 500, k => {
            game.holdBomb();
            fly(k);
            const marks = [...game.quarry.also];
            game.letBombGo();
            fly(230);
            return [marks.length, marks.filter(d => d.alive && d.hp === 500).length];
          }, hold));
      return out;
    }));
  check(missed.flat().every(([n, no]) => n > 0 && !no), `everything marked is hit, at any size (marked and missed: ${missed.flat().join('; ')})`);

  const plain = await A.page.evaluate(() => {
    fresh({ way: 'flock', level: 3 });
    game.pick('vanguard');
    game.start(true);
    fly(30);
    toss(3);
    fly(30);
    return birds();
  });
  check(plain === 0, 'other ships throw what they always did');
  for (const { errors, context } of [A, B]) {
    check(!errors.length, 'no errors ' + errors.join(' '));
    await context.close();
  }
};
