/* Runes and what they pay for: what beating things brings in, that it is kept, the forge's screen with mouse, thumbs, keys
   and a controller, that every upgrade changes what it says it changes, and that each of the Arrow's and the Spark's ways, and what a freed
   boss lends, does what it is for. */
import { check, controller, hangar, openGame, reopen, run, shot } from './lib.mjs';

/** For each upgrade of the older kind, how to measure it in a page. Each is run plain and then with all three steps done. */
const MEASURE = {
  vanguard: {
    pellets: () => {
      const was = game.shots;
      hold(1);
      return game.shots - was;
    },
    shock: () => {
      let n = 0;
      const was = game.detonate;
      game.detonate = (...a) => (n++, was.apply(game, a));
      bomb(200);
      delete game.detonate;
      return n;
    },
    ram: () => {
      const s = game.skiff,
        d = foes(1)[0];
      go(80);
      s.boosting = true;
      s.speed = 60;
      d.pos.copy(s.pos).y += 5.5;
      game.contacts();
      return d.alive ? 0 : 1;
    },
  },
  phantom: {
    quick: () => {
      let n = 0;
      game.mouse = true;
      while (game.lanceK < 1 && n++ < 200) game.tick(1 / 60);
      game.mouse = false;
      return -n;
    },
    pull: () => {
      const s = game.skiff,
        d = foes(1)[0],
        b = { p: s.pos.clone(), n: 0, well: 1, age: 0 };
      d.pos.copy(s.pos).x += 45;
      const was = d.pos.distanceTo(b.p);
      game.drag(b, 0.1);
      return was - d.pos.distanceTo(b.p);
    },
    decoy: () => {
      const s = game.skiff,
        d = foes(1)[0];
      d.sh = 0;
      d.hp = 3;
      s.lure.copy(s.pos);
      d.pos.copy(s.pos).x += 14;
      s.onFade();
      return d.alive ? 0 : 1;
    },
  },
  orrery: {
    fork: () => {
      const [a, b, c] = foes(3);
      a.pos.copy(game.skiff.pos).y += 20;
      b.pos.copy(a.pos).x += 12;
      c.pos.copy(b.pos).x += 12;
      game.heat = 1;
      return game.leapsOn(a, game.rig.aim).length;
    },
    burn: () => {
      bomb(70);
      return Math.max(...game.bay.bombs.items.map(b => (b.life > 0 ? b.well : 0)));
    },
    slow: () => {
      game.keys.add('ShiftLeft');
      for (let i = 0; i < 40; i++) game.tick(1 / 60);
      game.keys.clear();
      return -game.tempo;
    },
  },
  needle: {
    run: () => {
      const was = game.shots;
      hold(26);
      return game.shots - was;
    },
    seam: () => {
      bomb(4);
      return Math.max(...game.bay.bombs.items.map(b => (b.life > 0 ? b.most : 0)));
    },
    line: () => {
      const o = orbNear(14);
      game.skiff.tricks = 1;
      game.skiff.trick(1, game.inp);
      game.drones.step(1 / 120, game.skiff, game);
      return o.held === null ? 0 : 1;
    },
  },
  shard: {
    cuts: () => {
      // a row of them, each two metres further from the one that is aimed at
      const row = foes(6),
        s = game.skiff,
        was = [game.targets, game.lock],
        at = s.pos.clone().addScaledVector(game.rig.sight(), 40);
      row.forEach((d, i) => ((d.sh = 0), (d.hp = 50), (d.pos.copy(at).y += i * 3)));
      game.targets = row;
      game.lock = row[0];
      game.inp.fire = true;
      s.fireT = 0;
      game.reach();
      game.inp.fire = false;
      [game.targets, game.lock] = was;
      return row.filter(d => d.hp < 50).length;
    },
    gap: () => {
      // a column of them ahead
      const row = foes(6),
        s = game.skiff,
        was = [game.targets, game.lock],
        F = game.rig.sight().clone(),
        up = F.clone().set(0, 1, 0).addScaledVector(F, -F.y).normalize();
      row.forEach((d, i) => ((d.sh = 0), (d.hp = 90), d.pos.copy(s.pos).addScaledVector(F, 30).addScaledVector(up, 6 + i * 3.4)));
      game.targets = row;
      game.lock = null;
      game.splitSky(F, 0);
      for (let i = 0; i < 20; i++) game.bay.update(1 / 60, 0, 0, s.pos);
      [game.targets, game.lock] = was;
      return row.filter(d => d.hp < 90 || !d.alive).length;
    },
    slam: () => {
      const s = game.skiff,
        d = foes(1)[0];
      d.sh = 0;
      d.hp = 50;
      d.pos.copy(s.pos).x += 23;
      s.onSnap(1, false);
      return 50 - d.hp;
    },
  },
};
const helpers = () => {
  window.hold = n => {
    game.mouse = true;
    for (let i = 0; i < n; i++) game.tick(1 / 60);
    game.mouse = false;
  };
  window.bomb = n => {
    game.bombT = game.bombGap = 0;
    game.bombBuffer = 1;
    for (let i = 0; i < n; i++) game.tick(1 / 60);
  };
  /** The first few sentinels, up and about. */
  window.foes = n =>
    game.drones.list.slice(0, n).map((d, i) => {
      if (!d.alive) d.reset(game.crystals.list[i]);
      return d;
    });
  window.go = v => {
    const s = game.skiff;
    s.vel.set(-Math.sin(s.yaw) * v, 0, -Math.cos(s.yaw) * v);
  };
  window.orbNear = d => {
    const o = game.drones.orbs.claim(),
      s = game.skiff;
    o.p.copy(s.pos).x += d;
    o.v.set(0, 0, 0);
    o.life = 5;
    o.t = 0;
    o.back = o.passed = false;
    o.held = null;
    o.near = 99;
    return o;
  };
};

const air = () => {
  /** A fresh run in open air with these ways, and `n` sentinels held still in a row ahead. */
  window.fresh = (list, { power = null, ship = 'interceptor', n = 3, far = 50, gap = 14, hp = 200 } = {}) => {
    const g = game;
    g.shop.runes = 9999;
    g.shop.ways.clear();
    for (const id of list) for (const t of ['dive', 'boom', 'strike', 'swarm', 'net', 'storm']) g.shop.choose(ship, t, id);
    g.shop.lend('fire');
    g.shop.carry(power);
    g.pick(ship);
    g.checkpoint = { ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'islands' };
    g.start(true);
    g.drones.dismiss();
    g.foes.release(-1);
    for (let i = 0; i < 30; i++) g.tick(1 / 60);
    const s = g.skiff,
      F = g.rig.sight().clone(),
      R = F.clone().set(-F.z, 0, F.x).normalize();
    s.pos.y += 60; // clear of every rock
    s.settle();
    g.rig.gaze(g.rig.yaw, 0);
    const row = foes(n);
    row.forEach((d, i) => {
      d.sh = 0;
      d.hp = hp;
      d.pos.copy(s.pos).addScaledVector(F, far).addScaledVector(R, (i - (n - 1) / 2) * gap);
      d.pin = d.pos.clone();
    });
    window.fly = (k, each) => {
      for (let i = 0; i < k; i++) {
        for (const d of row) if (d.pin) d.pos.copy(d.pin);
        g.tick(1 / 60);
        each?.();
      }
    };
    return row;
  };
  window.harm = row => row.map(d => Math.round((200 - d.hp) * 10) / 10);
};

export default async ({ browser, url }) => {
  await Promise.all([upgrades(browser, url), ways(browser, url), nets(browser, url), runes(browser, url)]);
};

async function upgrades(browser, url) {
  const { page, context, errors } = await openGame(browser, url, { w: 480, h: 270, seed: 5 });
  await page.evaluate(helpers);
  const same = [];
  for (const [ship, list] of Object.entries(MEASURE))
    for (const [id, how] of Object.entries(list)) {
      const [plain, most] = await page.evaluate(
        ([ship, id, how]) => {
          const f = eval(how);
          return [0, 3].map(n => {
            game.shop.steps.clear();
            game.shop.steps.set(id, n);
            game.pick(ship);
            game.start();
            for (let i = 0; i < 25; i++) game.tick(1 / 60);
            return f();
          });
        },
        [ship, id, `(${how})`],
      );
      if (!(most > plain)) same.push(`${id}: ${plain} and ${most}`);
    }
  check(!same.length, 'each of the 15 upgrades of the older kind does what it says ' + same.join(', '));
  check(!errors.length, 'no errors while measuring them ' + errors);
  await context.close();
}

/** The Arrow's held Dive, each way it can be given, and the Dragon's fire, in the air over home, with nothing else about. */
async function ways(browser, url) {
  const { page, context, errors } = await openGame(browser, url, { w: 480, h: 270, seed: 5 });
  await page.evaluate(helpers);
  await page.evaluate(air);
  // a dive held for `n` frames past enemies that stand still, then let go
  await page.evaluate(() => {
    window.dive = (n, each) => {
      game.keys.add('ShiftLeft');
      fly(n, () => ((game.skiff.boost = 1), each?.()));
      game.keys.delete('ShiftLeft');
    };
  });
  const booms = await page.evaluate(() =>
    [[], ['ring']].map(w => {
      const row = fresh(w, { n: 3, far: 110, gap: 28 }),
        far = [];
      let was = 0;
      const { boom } = game.ways;
      game.ways.boom = again => (was++, boom.call(game.ways, again));
      const o = orbNear(12);
      dive(50);
      const early = was;
      dive(130, () => far.push(game.ways.mach));
      delete game.ways.boom;
      return [early, was, harm(row), o.life > 0, Math.max(...far)];
    }),
  );
  check(booms[0][0] === 0 && booms[0][1] === 1 && booms[0][4] === 1 && booms[0][2][0] === 0, 'a held Dive breaks the sound barrier once, near the ship ' + JSON.stringify(booms[0]));
  check(booms[1][1] === 2 && booms[1][2][0] >= 8 && booms[1][2][2] >= 8, 'the thunder ring goes off again and reaches far wider ' + JSON.stringify(booms[1]));
  const wake = await page.evaluate(() => {
    const row = fresh(['wake'], { n: 1, far: 400 });
    dive(150);
    const at = game.ways.wake.find(q => q.age > 0.5).p.clone(),
      long = game.ways.wake.length;
    row[0].pin = at;
    const o = orbNear(0);
    o.p.copy(at);
    o.v.set(0, 0, 0);
    o.look = 'orb';
    fly(3);
    const out = [long, harm(row)[0], o.life > 0];
    fly(330);
    return [...out, game.ways.wake.length];
  });
  check(wake[0] > 8 && wake[1] === 6 && !wake[2] && wake[3] === 0, 'the wake cuts an enemy and a shot that touch it, and is gone in the end ' + wake);
  const load = await page.evaluate(() => {
    fresh(['loaded'], { n: 1, far: 400 });
    const shot = () => (game.bolts.clear(), (game.skiff.fireT = 0), game.shoot(), [game.bolts.pool.items.find(b => b.life > 0).dmg, game.skiff.fireT]),
      out = [shot()];
    dive(110);
    out.push(shot());
    fly(60);
    out.push(shot());
    fly(300);
    return [...out, shot()];
  });
  check(load[1][0] > load[0][0] * 1.6 && load[1][1] < load[0][1] * 0.9 && load[2][0] === load[1][0] && load[3][0] < load[0][0] * 1.05, 'the dive goes into the bolts after it, for a few seconds ' + JSON.stringify(load));
  const great = await page.evaluate(() => {
    const out = [];
    for (const n of [40, 110]) {
      const row = fresh(['great'], { far: 190 });
      dive(n);
      fly(330);
      out.push([harm(row).reduce((a, b) => a + b, 0), harm(row).filter(h => h > 0).length, game.ways.greats.every(a => a.life <= 0)]);
    }
    return out;
  });
  check(great[0][0] === 0 && great[1][0] >= 24 && great[1][1] > 1 && great[1][2], 'the great arrow comes only of a dive that broke the barrier, goes through three times, on more than one enemy, and ends ' + JSON.stringify(great));
  const through = await page.evaluate(() =>
    [['shave'], ['through']].map(w => {
      const s = (fresh(w, { n: 1, hp: 3 }), game.skiff),
        d = game.drones.list[0],
        hull = s.hull;
      s.boosting = true;
      s.boost = 0.2;
      go(80);
      s.speed = 80;
      d.pos.copy(s.pos).y += 2;
      game.contacts();
      return [d.alive, hull - s.hull, s.boost];
    }),
  );
  check(!through[1][0] && through[1][1] === 0 && through[1][2] === 1 && through[0][1] > 0, 'breaking through costs no hull and fills the boost ' + JSON.stringify(through));
  const shave = await page.evaluate(() =>
    [['through'], ['shave']].map(w => {
      fresh(w, { n: 0 });
      game.closeCall(orbNear(5));
      fly(20);
      const slow = game.tempo;
      fly(120);
      return [slow, game.tempo];
    }),
  );
  check(shave[0][0] > 0.95 && shave[1][0] < 0.4 && shave[1][1] > 0.95, 'time slows after a close shave, and comes back ' + JSON.stringify(shave));
  const fire = await page.evaluate(() =>
    Object.keys(game.skiff.bodies).map(ship => {
      const row = fresh([], { power: 'fire', ship, n: 3, far: 32, gap: 60 });
      game.usePower();
      let n = 0;
      fly(240, () => (n += game.ways.using === null ? 0 : 1));
      const hurt = 200 - row[1].hp;
      fly(10);
      return [ship, Math.round(hurt), n, 200 - row[0].hp, game.bay.bombs.items.filter(b => b.life > 0).length, game.powerT > 0 && !(game.bombT > 0)];
    }),
  );
  check(fire.every(([, hurt, n, wide, bombs, cool]) => hurt > 60 && hurt < 100 && n > 214 && n < 230 && !wide && !bombs && cool), "every ship can breathe the Dragon's fire, and the bomb is left alone " + JSON.stringify(fire));
  const sting = await page.evaluate(() =>
    Object.keys(game.skiff.bodies).map(ship => {
      game.shop.lend('sting');
      const row = fresh([], { power: 'sting', ship, n: 3, far: 50, gap: 60 }),
        { tail } = game.ways;
      game.usePower();
      let out = 0,
        shown = 0;
      fly(110, () => {
        shown += tail.barb.visible ? 1 : 0;
        out = Math.max(out, tail.barb.visible ? tail.tip.distanceTo(game.skiff.pos) : 0);
      });
      const hit = 200 - row[1].hp;
      fly(540);
      return [ship, Math.round(out), shown, Math.round(hit), Math.round(200 - row[1].hp), 200 - row[0].hp, game.powerT > 60, tail.barb.visible];
    }),
  );
  check(sting.every(([, out, shown, hit, all, wide, rests, still]) => out > 42 && out < 60 && shown > 80 && shown < 95 && hit >= 40 && all > hit + 15 && !wide && rests && !still), "every ship can grow the Scorpion's tail, which strikes what is aimed at, poisons it and is gone " + JSON.stringify(sting));
  const boss = await page.evaluate(() =>
    ['fire', 'sting'].map(power => {
      const w = game.ways,
        { smite } = game,
        core = { kind: 'core', alive: true, pos: null, sh: 0, r2: [9, 9], hit: 0 },
        done = { core: 0, part: 0 };
      return ['core', 'part'].map(kind => {
        fresh([], { power, n: 1, far: 500 });
        const c = { ...core, kind, r2: kind === 'part' ? 9 : [9, 9], pos: game.skiff.pos.clone() },
          put = () => c.pos.copy(game.skiff.pos).addScaledVector(game.rig.sight(), 40);
        put();
        game.targets.push(c);
        game.smite = (t, x, y, z, nx, nz, dmg) => (t === c ? (done[kind] += dmg) : 0);
        game.usePower();
        fly(800, put);
        game.smite = smite;
        game.targets.pop();
        return Math.round(done[kind]);
      });
    }),
  );
  check(boss.every(([core, part]) => core > 90 && core <= 195 && part > 20 && part < 40), 'neither takes more from the Titan than its biggest bomb, nor breaks a shackle by itself [core, shackle] ' + JSON.stringify(boss));
  check(await page.evaluate(() => {
    const on = k => (game.shop.carry(k), game.hud.arm(), document.body.classList.contains('lent')),
      had = document.getElementById('bombName').textContent;
    return on('fire') && document.getElementById('bombName').textContent === had && game.shop.way('interceptor', 'strike') !== undefined;
  }), 'a power has a button of its own, and the bomb keeps its own');
  check(!errors.length, 'no errors while flying them ' + errors);
  await context.close();
}

/** The net that the Spark's Dart leaves, and each way it can be given. */
async function nets(browser, url) {
  const { page, context, errors } = await openGame(browser, url, { w: 480, h: 270, seed: 5 });
  await page.evaluate(helpers);
  await page.evaluate(air);
  await page.evaluate(() => {
    /** Three hops to one side, and then `n` enemies held just where the first two sparks are joined. */
    window.plant = (list, { n = 1, hp = 200, power = null } = {}) => {
      const row = fresh(list, { ship: 'dragonfly', n: Math.max(n, 1), far: 400, hp, power }),
        s = game.skiff;
      game.inp.fire = false;
      for (let i = 0; i < 3; i++) {
        s.tricks = 1;
        s.rollCd = 0;
        s.trick(1, game.inp);
        fly(22);
      }
      return row;
    };
    window.net = () => game.ways.swarm;
    window.between = () => net().out[0].p.clone().add(net().out[1].p).multiplyScalar(0.5);
  });
  const plain = await page.evaluate(() => {
    const row = plant([]),
      seen = [net().out.length, net().strung];
    row[0].pin = between();
    fly(60);
    const hurt = harm(row)[0],
      held = row[0].held;
    fly(420);
    return [...seen, hurt, held, net().out.length, net().strung];
  });
  check(plain[0] === 3 && plain[1] >= 2 && plain[2] > 2 && plain[2] < 6 && plain[3] === 0 && plain[4] === 0 && plain[5] === 0, 'three hops leave three sparks, joined by lightning that burns, and they are gone in the end ' + plain);
  const other = await page.evaluate(() =>
    ['interceptor', 'phantom'].map(ship => {
      fresh([], { ship, n: 0 });
      game.skiff.tricks = 1;
      game.skiff.trick(1, game.inp);
      fly(20);
      return net().out.length;
    }),
  );
  check(!other[0] && !other[1], 'no other ship leaves any ' + other);
  const hatch = await page.evaluate(() =>
    [[], ['hatch']].map(w => {
      const row = fresh(w, { ship: 'dragonfly', n: 1, far: 50, hp: 1 });
      game.wreck(row[0]);
      return net().out.length;
    }),
  );
  check(hatch[0] === 0 && hatch[1] === 1, 'with New sparks, what is beaten leaves one ' + hatch);
  const cling = await page.evaluate(() =>
    [[], ['cling']].map(w => {
      const row = plant(w, { n: 1 });
      row[0].pin = between().add({ x: 0, y: 22, z: 0 });
      fly(80);
      const at = net().out.filter(q => q.landed).length;
      row[0].pin.y += 12;
      fly(20);
      return [at, harm(row)[0], Math.min(...net().out.map(q => q.p.distanceTo(row[0].pos)))];
    }),
  );
  check(cling[0][0] === 0 && cling[0][1] === 0 && cling[1][0] === 1 && cling[1][1] > 1 && cling[1][2] < 8, 'Riders fly to an enemy, burn it and go where it goes ' + JSON.stringify(cling));
  const hold = await page.evaluate(() =>
    [[], ['hold']].map(w => {
      const row = plant(w);
      row[0].pin = between();
      fly(25);
      const was = row[0].pos.clone();
      row[0].pin = null;
      row[0].state = 'charge';
      fly(20);
      const o = orbNear(0);
      o.p.copy(net().out[0].p).lerp(net().out[1].p, 0.35);
      fly(2);
      return [row[0].held > 0, Math.round(row[0].pos.distanceTo(was) * 10) / 10, row[0].state, o.life > 0];
    }),
  );
  check(!hold[0][0] && hold[0][3] && hold[1][0] && hold[1][1] < 0.5 && hold[1][2] === 'patrol' && !hold[1][3], 'the Sticky net holds an enemy still, spoils its shot and stops others ' + JSON.stringify(hold));
  const tow = await page.evaluate(() =>
    [[], ['tow']].map(w => {
      const row = plant(w);
      for (let i = 0; i < 120; i++) (go(60), fly(1));
      const far = net().out.map(q => Math.round(q.p.distanceTo(game.skiff.pos))),
        out = net().out[0];
      if (out) for (let i = 0; i < 40; i++) ((row[0].pin = out.p.clone().addScaledVector(game.skiff.vel, 1 / 60)), fly(1));
      return [Math.max(0, ...far), far.length, harm(row)[0]];
    }),
  );
  check(tow[0][0] > 60 && tow[1][0] < 34 && tow[1][1] === 3 && tow[1][2] > 1, 'the Towed net keeps beside the ship and burns what it is swept through ' + JSON.stringify(tow));
  const rods = await page.evaluate(() =>
    [[], ['rods']].map(w => {
      const row = plant(w);
      row[0].pin = net().out[2].p.clone().add({ x: 0, y: 9, z: 0 });
      const was = harm(row)[0];
      net().struck(1);
      fly(40);
      const one = harm(row)[0] - was,
        { smite } = game,
        c = { kind: 'core', alive: true, pos: null, sh: 0, r2: [9, 9], hit: 0 },
        done = { core: 0, part: 0 };
      for (const kind of ['core', 'part']) {
        plant(w);
        for (let i = 0; i < 5; i++) net().drop(game.skiff.pos);
        Object.assign(c, { kind, r2: kind === 'part' ? 9 : [9, 9], pos: game.skiff.pos.clone() });
        game.targets.push(c);
        game.ways.swarm.burn = () => {};
        game.smite = (t, x, y, z, nx, nz, dmg) => (t === c ? (done[kind] += dmg) : 0);
        net().struck(3);
        for (let i = 0; i < 70; i++) (c.pos.copy(game.skiff.pos), fly(1));
        game.smite = smite;
        delete game.ways.swarm.burn;
        game.targets.pop();
      }
      return [one > 6, Math.round(done.core), Math.round(done.part)];
    }),
  );
  check(!rods[0][0] && !rods[0][1] && rods[1][0] && rods[1][1] > 20 && rods[1][1] <= 84 && rods[1][2] > 8 && rods[1][2] <= 16, 'with Lightning rods the bomb strikes at every spark, and no harder than allowed on a boss [near one, core, shackle] ' + JSON.stringify(rods));
  const wire = await page.evaluate(() =>
    [[], ['wire'], ['wire', 'tow']].map(w => {
      const row = plant(w, { n: 1 }),
        a = between(),
        s = game.skiff;
      if (!w.includes('tow')) {
        row[0].pin = a.clone().add({ x: 0, y: 20, z: 0 });
        fly(1);
        const from = a.clone().add({ x: 0, y: -3, z: 0 }),
          b = { p: a.clone().add({ x: 0, y: 3, z: 0 }), dmg: 2 };
        const took = net().caught(b, from);
        return [took, harm(row)[0]];
      }
      fly(60);
      for (let i = 0; i < 3; i++) {
        row[0].pin = s.pos.clone().add({ x: 0, y: 22, z: 0 });
        fly(1);
        net().fired({ p: s.pos.clone(), dmg: 2, life: 1 });
      }
      return [true, harm(row)[0]];
    }),
  );
  check(!wire[0][0] && !wire[0][1] && wire[1][0] && wire[1][1] >= 3 && wire[2][1] >= 3, 'with Live wires a shot into the net shocks an enemy near it, and does towed as well ' + JSON.stringify(wire));
  check(!errors.length, 'no errors while flying it ' + errors);
  await context.close();
}

async function runes(browser, url) {
  const { page, context, errors } = await openGame(browser, url, {
    w: 960,
    h: 540,
    before: () => localStorage.setItem('skyhenge-levels', '{"all":true,"beaten":["skyhenge","foxwood"]}'),
  });
  const kept = () => page.evaluate(() => JSON.parse(localStorage.getItem('skyhenge-runes'))),
    up = () => page.evaluate(() => ({ forge: game.forge.up, state: game.state, on: [...document.querySelectorAll('.screen.on')].map(e => e.id).join(), at: document.activeElement?.dataset.id ?? document.activeElement?.id }));
  await run(page, 5);
  await page.evaluate(() => {
    game.pick('interceptor');
    game.start();
    for (let i = 0; i < 30; i++) game.tick(1 / 60);
    const d = game.drones.list[0];
    if (!d.alive) d.reset(game.crystals.list[0]);
    game.wreck(d);
    game.shatter(game.crystals.list.find(c => c.alive));
  });
  check((await kept()).runes === 6, 'an enemy and a crystal pay 6 runes, kept at once');
  await run(page, 25);
  await shot(page, 'runes-out');
  await run(page, 200);
  check(await page.evaluate(() => game.runes.flying === 0 && document.getElementById('runeCount').textContent === '6'), 'they all reach the ship and are counted on the screen');
  await page.evaluate(() => {
    game.lose('time');
    for (let i = 0; i < 300 && game.state !== 'SUMMARY'; i++) game.tick(1 / 60);
  });
  check(/Runes\+6/.test(await page.textContent('#sRows')) && (await kept()).runes === 6, 'a lost run keeps them and says so');
  // the end screen's button: too poor, then not
  await page.click('#upgrade');
  check((await up()).on === 'forge', 'the end screen opens the forge');
  await page.click('.way[data-id="through"]');
  check((await kept()).runes === 6 && (await page.evaluate(() => game.shop.way('interceptor', 'dive'))) === null, 'nothing is sold for too few runes');
  await page.evaluate(() => game.shop.gain(300));
  await page.click('.way[data-id="through"]');
  let k = await kept();
  check(k.runes === 186 && k.ways.interceptor.dive === 'through', 'the first upgrade costs 120 ' + JSON.stringify(k));
  await page.click('.way[data-id="shave"]');
  k = await kept();
  check(k.runes === 46 && k.ways.interceptor.dive === 'shave', 'the other of the same two is paid for as well, and costs 140 ' + JSON.stringify(k));
  await page.click('.way[data-id="through"]');
  k = await kept();
  check(k.runes === 46 && k.ways.interceptor.dive === 'through', 'going back to one that is owned is free ' + JSON.stringify(k));
  await page.click('.way[data-id="ring"]');
  check((await kept()).runes === 46, 'the third costs more than that');
  await page.evaluate(() => game.shop.gain(115));
  await page.keyboard.press('Escape');
  check((await up()).on === 'summary', 'Escape goes back to the end screen');
  await page.keyboard.press('KeyR');
  await run(page, 5);
  // at home, flying in
  const enter = async () => {
    await page.evaluate(() => {
      game.skiff.pos.copy(game.home.hearth).x -= 34;
      for (let i = 0; i < 5; i++) game.tick(1 / 60);
      game.skiff.pos.copy(game.home.hearth);
    });
    await run(page, 2);
  };
  await page.evaluate(() => game.goHome());
  await run(page, 30);
  await enter();
  let u = await up();
  check(u.on === 'forge' && u.at === 'ring', 'flying into the forge at home opens it on what can be bought ' + JSON.stringify(u));
  await shot(page, 'forge');
  await page.keyboard.press('Enter');
  k = await kept();
  check(k.runes === 1 && k.ways.interceptor.boom === 'ring' && (await page.getAttribute('.way[data-id="ring"]', 'aria-pressed')) === 'true', 'the third costs 160 and is marked as in use ' + JSON.stringify(k));
  await page.click('.way[data-id="fire"]');
  check(await page.evaluate(() => game.shop.power === 'fire' && document.querySelector('.way[data-id="ring"]').getAttribute('aria-pressed') === 'true'), "the Dragon's fire is there once it is free, and takes the place of nothing");
  await page.keyboard.press('Escape');
  await run(page, 30);
  u = await up();
  check(u.state === 'PLAYING' && !u.forge, 'and out again, flying, without it opening at once');
  // a controller
  const pad = await controller(page),
    press = async (...b) => {
      await pad({ b });
      await run(page, 2);
      await pad();
      await run(page, 2);
    };
  await page.evaluate(() => game.shop.gain(400));
  await press(9);
  await press(9);
  await enter();
  await run(page, 2);
  const first = await page.evaluate(() => game.shop.runes);
  await press(0);
  check((await page.evaluate(() => game.shop.runes)) < first, 'A buys');
  await press(1);
  check((await up()).state === 'PLAYING', 'B leaves');
  await pad(null);
  // the way in is wide enough: every ship is flown at it from outside, from the front and from behind, and gets there unharmed
  const ways = await page.evaluate(() => {
    const { home, world } = game,
      at = home.hearth,
      front = Math.atan2(-2 - at.x, 214 - at.z),
      bad = [];
    for (const ship of ['interceptor', 'vanguard', 'phantom', 'orrery', 'dragonfly', 'needle'])
      for (const turn of [0, Math.PI])
        for (const off of [-3, 0, 3]) {
          game.pick(ship, true);
          game.goHome();
          for (let i = 0; i < 10; i++) game.tick(1 / 60);
          const s = game.skiff,
            a = front + turn;
          s.pos.set(at.x + Math.sin(a) * 46 + Math.cos(a) * off, at.y + 1, at.z + Math.cos(a) * 46 - Math.sin(a) * off);
          game.rig.yaw = s.yaw = a;
          game.rig.pitch = 0;
          const hull = s.hull;
          game.keys.add('KeyW');
          let n = 0;
          while (!game.forge.up && n++ < 400) game.tick(1 / 60);
          game.keys.clear();
          if (!game.forge.up || s.hull !== hull) bad.push([ship, turn ? 'back' : 'front', off, s.pos.distanceTo(at).toFixed(1), hull, s.hull].join(' '));
          if (game.forge.up) game.closeForge();
        }
    return { bad, posts: home.forge.posts.every(p => world.colliders.includes(p)) };
  });
  check(ways.posts && !ways.bad.length, 'every ship can be flown in through the split, from both sides ' + JSON.stringify(ways));
  const shown = await page.evaluate(() => {
    const f = game.home.forge,
      look = steps => {
        f.carve([1, 1, 1], steps);
        f.update(0, game.skiff.pos);
        return [f.tablets.filter(t => t.spot.visible).length, f.runes.reduce((n, r) => n + r.prop.tint.r, 0)];
      };
    return [look([0, 0, 0]), look([3, 0, 0]), look([3, 3, 3]), look([3, 0, 0, 1])];
  });
  check(shown.slice(0, 3).every(q => q[0] === 3) && shown[3][0] === 4 && shown[0][1] < shown[1][1] && shown[1][1] < shown[2][1], 'it has a tablet for each upgrade, and more of its runes burn the more is done ' + JSON.stringify(shown));
  // the rest of the game still knows it, and a new save does not
  await reopen(page);
  check(await page.evaluate(() => game.shop.way('interceptor', 'dive') === 'through' && game.shop.owns('interceptor', 'shave')), 'upgrades are there after the page is opened again');
  await page.evaluate(() => game.takeSave(2));
  check(await page.evaluate(() => game.shop.runes === 0 && game.shop.way('interceptor', 'dive') === null), 'another save has its own');
  check(!errors.length, 'no errors ' + errors);
  await context.close();

  // thumbs
  const t = await openGame(browser, url, {
    w: 852,
    h: 393,
    phone: true,
    before: () => {
      localStorage.setItem('skyhenge-levels', '{"all":true,"beaten":["skyhenge","foxwood"]}');
      localStorage.setItem('skyhenge-runes', '{"runes":5,"steps":{"twin":2,"flock":9,"pellets":7},"ways":{"interceptor":{"dive":"nonsense","gun":"skip"},"x":1},"powers":["none"],"power":"none"}');
    },
  });
  await t.page.evaluate(() => {
    game.goHome();
    game.skiff.pos.copy(game.home.hearth);
  });
  await run(t.page, 3);
  check(await t.page.evaluate(() => game.shop.runes === 90 && game.shop.way('interceptor', 'dive') === null && game.shop.power === 'fire' && !/twin/.test(localStorage.getItem('skyhenge-runes'))), 'runes spent on upgrades that are gone come back once, nonsense in a save is dropped, and a boss freed before has lent its power');
  await t.page.evaluate(() => (game.closeForge(), game.trade('vanguard'), game.shop.gain(100), game.openForge()));
  await t.page.tap('.up[data-id="shock"]');
  check(await t.page.evaluate(() => game.shop.runes === 110 && game.shop.step('shock') === 1), 'a tap buys');
  await t.page.tap('#forgeBack');
  await run(t.page, 3);
  check((await t.page.evaluate(() => game.state)) === 'PLAYING' && !t.errors.length, 'and Done flies on ' + t.errors);
  // from the menu's ship page, with a thumb and then with keys
  const { page: m } = t,
    seen = () => m.evaluate(() => [document.getElementById('forge').classList.contains('on'), document.getElementById('title').classList.contains('on'), game.shop.runes, game.menu.page].join());
  await hangar(m);
  await m.tap('#toForge');
  check((await seen()) === 'true,false,110,hangar', 'the ship page has a button to it');
  await m.tap('.up[data-id="ram"]');
  await m.tap('#forgeBack');
  check((await seen()) === 'false,true,30,hangar', 'which buys, and comes back to the ship page');
  await m.keyboard.press('Enter');
  await m.keyboard.press('ArrowRight');
  await m.keyboard.press('Escape');
  check((await seen()) === 'false,true,30,hangar', 'keys open it from there, and Escape shuts only that');
  await m.evaluate(() => game.menu.hangar(2, true));
  check(!(await m.isVisible('#toForge')), 'a new game has none, as it has nothing to spend');
  await m.evaluate(() => {
    game.menu.open('saves');
    document.querySelector('.drop').click();
    document.getElementById('askYes').click();
  });
  check((await m.evaluate(() => localStorage.getItem('skyhenge-runes') === null && game.shop.runes === 0)), 'deleting a save takes its runes with it ' + t.errors);
  await t.context.close();
}
