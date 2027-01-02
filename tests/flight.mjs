/* Each ship answers the stick its own way, and none of them flies itself. Checked with real touches on a phone held
   sideways, then with keys. Also the two aids for keeping your bearings: the level line and turning to the next target. */
import { check, hangar, fingers, openGame, shot } from './lib.mjs';

/** Moves the game on by whole frames, like `run` in lib.mjs, but with the enemies kept asleep: they wake 2.5 seconds into a
    run, and one stray shot knocks a coasting ship about enough to spoil a measurement. */
const run = (page, frames) =>
  page.evaluate(n => {
    for (let i = 0; i < n; i++) {
      game.elapsed = Math.min(game.elapsed, 2);
      game.tick(1 / 60);
    }
    game.touch.sync();
    game.draw();
  }, frames);

const SHIPS = { interceptor: 'Arrow', vanguard: 'Hammer', phantom: 'Shadow', orrery: 'Halo', dragonfly: 'Spark', needle: 'Needle', shard: 'Shard' };

/** Speed along the view, across it (right is positive) and in total, plus where the view points. */
const read = page =>
  page.evaluate(() => {
    const s = game.skiff;
    return { fwd: s.fwd, side: s.side, speed: s.vel.length(), yaw: game.rig.yaw, pitch: game.rig.pitch, x: s.pos.x, y: s.pos.y, z: s.pos.z, fire: game.inp.fire };
  });
/** A fresh run in one ship, a moment after launch. */
const fresh = async (page, ship) => {
  await page.evaluate(k => (game.toTitle(), game.pick(k)), ship);
  await page.waitForTimeout(30); // leaving a run lets go of the mouse a moment later, and that must not land in the next run as a pause
  await page.evaluate(() => {
    game.start();
    for (let i = 0; i < 40; i++) game.tick(1 / 60);
  });
  await page.waitForTimeout(30);
  await page.evaluate(() => game.state === 'PAUSED' && game.resume());
};
/** Moves the ship to the end of the longest open stretch of canyon, looking along it: up the middle a fast one soon meets the volcano. */
const open = page =>
  page.evaluate(() => {
    game.skiff.pos.set(-100, -72, 230);
    game.skiff.vel.set(0, 0, 0);
    game.rig.yaw = game.inp.yaw = game.skiff.yaw = -Math.PI / 3;
    game.rig.snap = true;
  });
/** How far off the crosshair the nearest thing that needs breaking is, in radians, and which one it is. */
const facing = page =>
  page.evaluate(() => {
    const p = game.skiff.pos,
      eye = game.rig.eye,
      F = game.rig.sight(),
      goals = game.targets.filter(c => c.alive && ['crystal', 'part', 'node', 'core'].includes(c.kind)).sort((a, b) => a.pos.distanceTo(p) - b.pos.distanceTo(p)),
      off = c => {
        const d = c.pos.clone().sub(eye);
        return Math.acos(Math.min(1, d.dot(F) / d.length()));
      };
    return goals.map(off);
  });

export default async ({ browser, url }) => {
  /* ---------- thumbs ---------- */
  {
    const { page, context, errors } = await openGame(browser, url, { w: 852, h: 393, phone: true }),
      touch = await fingers(page),
      box = await page.evaluate(() => {
        const r = document.getElementById('stickZone').getBoundingClientRect();
        return [r.x + r.width / 2, r.y + r.height / 2];
      }),
      /** Holds the left stick at x, y (each -1 to 1; up is forward) for some frames. */
      stick = async (x, y, frames) => {
        await touch('touchStart', [[1, ...box]]);
        await touch('touchMove', [[1, box[0] + x * 29, box[1] - y * 29]]);
        await touch('touchMove', [[1, box[0] + x * 58, box[1] - y * 58]]);
        await run(page, frames);
      },
      let_go = async frames => {
        await touch('touchEnd', []);
        await run(page, frames);
      };

    // picked the way a player picks them, from the menu, because a style that only a test can switch on is no use
    for (const [ship, name] of Object.entries(SHIPS)) {
      await hangar(page);
      await run(page, 5);
      await page.tap(`#ships [data-k="${ship}"]`);
      await page.tap('#launch');
      await run(page, 40);
      await open(page);
      const flown = await page.evaluate(() => game.skiff.kind);
      await stick(0, 1, 180);
      const go = await read(page);
      await let_go(300);
      const five = await read(page);
      await run(page, 180);
      const eight = await read(page);
      // the Shadow is a glider, so it gets longer to fade out, but it still has to stop
      check(
        flown === ship && go.speed > 25 && (ship === 'phantom' ? five.speed < go.speed / 4 && eight.speed < 3 : five.speed < 3),
        `${name}: picked from the menu, it flies when the stick is pushed (${go.speed.toFixed(0)} m/s) and stops by itself when it is let go (${five.speed.toFixed(1)} m/s after five seconds, ${eight.speed.toFixed(1)} after eight)`,
      );
    }

    // Arrow: a jet
    await fresh(page, 'interceptor');
    let a = await read(page);
    await stick(0, 1, 90);
    let b = await read(page);
    check(Math.abs(b.yaw - a.yaw) < 0.01, 'Arrow: a push straight ahead flies straight');
    await let_go(1);
    await stick(1, 0.6, 60);
    let c = await read(page);
    // the way it goes trails its nose by a fraction of a second, so the quicker it turns the more of its speed is to the side
    check(c.yaw < b.yaw - 0.5 && Math.abs(c.side) < 10 * (b.yaw - c.yaw), `Arrow: the stick to the right banks it round to the right (${(b.yaw - c.yaw).toFixed(2)} rad in a second) without sliding sideways`);
    await shot(page, 'flight-arrow-bank');
    await let_go(1);
    await stick(0, 1, 120);
    await let_go(1);
    await stick(0, -1, 50);
    b = await read(page);
    await run(page, 120);
    c = await read(page);
    check(b.speed < 8 && c.fwd > -1 && c.speed < 1.5, `Arrow: pulling back brakes hard (${b.speed.toFixed(1)} m/s within a second) and never backs up`);
    await let_go(1);
    // banking must not cost it speed: momentum used to die whenever the thumb went from forward to the side
    const at = (x, y) => touch('touchMove', [[1, box[0] + x * 58, box[1] - y * 58]]);
    await fresh(page, 'interceptor');
    await open(page);
    await stick(0, 1, 150);
    a = await read(page);
    await at(1, 0);
    await run(page, 75);
    b = await read(page);
    await at(0, -0.12); // across the middle, a little behind it, the way a thumb goes
    await run(page, 3);
    await at(-1, 0);
    await run(page, 50);
    c = await read(page);
    check(
      b.speed > a.speed * 0.9 && c.speed > a.speed * 0.9 && Math.abs(c.yaw - a.yaw) > 0.3,
      `Arrow: keeps its speed through a bank (${a.speed.toFixed(0)} m/s flying straight, ${b.speed.toFixed(0)} after 1.25 s with the stick hard right, ${c.speed.toFixed(0)} after swinging it hard left)`,
    );
    await let_go(1);

    // Spark: free in every direction
    await fresh(page, 'dragonfly');
    a = await read(page);
    await stick(1, 0, 60);
    b = await read(page);
    check(b.side > 25 && Math.abs(b.yaw - a.yaw) < 0.01, `Spark: the stick to the right slides it right (${b.side.toFixed(0)} m/s) and leaves the view alone`);
    await let_go(1);

    // Hammer: its engine winds up, so it creeps and then charges, and it skids to a stop
    await fresh(page, 'vanguard');
    const top = await page.evaluate(() => game.skiff.st.cruise);
    await touch('touchStart', [[1, ...box]]);
    await touch('touchMove', [[1, box[0], box[1] - 58]]);
    await run(page, 30);
    a = await read(page);
    await run(page, 120);
    b = await read(page);
    await let_go(15);
    c = await read(page);
    await run(page, 60);
    const d = await read(page);
    check(
      a.fwd < top * 0.15 && b.fwd > top * 0.8 && c.speed > top * 0.35 && d.speed < 3,
      `Hammer: creeps while its engine winds up (${a.fwd.toFixed(0)} of ${top} m/s after half a second), then charges (${b.fwd.toFixed(0)} m/s after two and a half) and skids to a stop (${c.speed.toFixed(0)} m/s a quarter second after letting go, ${d.speed.toFixed(1)} a second after that)`,
    );
    await run(page, 60); // long enough for the engine to go cold
    await stick(1, 0, 30);
    a = await read(page);
    await run(page, 120);
    b = await read(page);
    check(a.side < 6 && b.side > top * 0.5, `Hammer: sideways is heavy too (${a.side.toFixed(0)} m/s after half a second, ${b.side.toFixed(0)} after two and a half)`);
    await let_go(1);

    // Shadow: keeps its course while you look elsewhere
    await fresh(page, 'phantom');
    await stick(0, 1, 150);
    a = await read(page);
    await let_go(1);
    await page.evaluate(() => game.rig.gaze(Math.PI / 2, 0)); // look hard right
    await run(page, 45);
    b = await read(page);
    const course = Math.atan2(-(b.x - a.x), -(b.z - a.z)); // the way it actually went, as a view angle
    check(Math.abs(Math.atan2(Math.sin(course - a.yaw), Math.cos(course - a.yaw))) < 0.25 && b.speed > 18, `Shadow: let go and it glides on the way it was going while you look elsewhere (still ${b.speed.toFixed(0)} m/s after 0.75 s)`);
    // and with the stick still pushed it slides wide through a turn, where the Spark just goes the new way
    const slide = async ship => {
      await fresh(page, ship);
      await stick(0, 1, 150);
      await page.evaluate(() => game.rig.gaze(Math.PI / 2, 0)); // look hard right, stick still forward
      await run(page, 30);
      const r = await read(page);
      await let_go(1);
      return -r.side; // what is left of the old course, which is now to the left
    };
    const glide = await slide('phantom'),
      fly = await slide('dragonfly');
    check(glide > 18 && fly < 3, `Shadow: slides wide through a turn (${glide.toFixed(0)} m/s still on its old course half a second after turning; the Spark ${fly.toFixed(0)})`);
    await fresh(page, 'phantom');
    await stick(0, 1, 150);
    await let_go(1);
    await stick(0, -1, 40);
    c = await read(page);
    check(c.fwd < 12, `Shadow: pulling back brakes the glide (${c.fwd.toFixed(0)} m/s forward after 0.7 s)`);
    await let_go(1);
    // the stick bends its course round and never costs it speed, even pushed from one side straight to the other
    await fresh(page, 'phantom');
    await open(page);
    await stick(0, 1, 150);
    a = await read(page);
    await at(1, 0);
    await run(page, 60);
    b = await read(page);
    await at(0, -0.12);
    await run(page, 3);
    await at(-1, 0);
    let low = 99;
    for (let i = 0; i < 12; i++) {
      await run(page, 10);
      low = Math.min(low, (await read(page)).speed);
    }
    c = await read(page);
    check(
      b.speed > a.speed * 0.9 && b.side > 25 && low > a.speed * 0.9 && c.side < -25,
      `Shadow: the stick carves its course round at full speed (${a.speed.toFixed(0)} m/s flying straight, ${b.side.toFixed(0)} to the right a second after the stick goes right, never under ${low.toFixed(0)} while swinging it hard left, then ${(-c.side).toFixed(0)} to the left)`,
    );
    await let_go(1);

    // Halo: under sail. It slides across while the view stays put, and every swing from side to side wins it more wind, without a jolt
    {
      await fresh(page, 'orrery');
      await open(page);
      await page.evaluate(() => game.drones.dismiss());
      await run(page, 30);
      /** Flies on with the stick as it is and notes, for every frame, how fast it goes sideways and its height. */
      const watch = frames =>
          page.evaluate(n => {
            const log = [];
            for (let i = 0; i < n; i++) {
              game.elapsed = 0; // the enemies stay asleep
              game.tick(1 / 60);
              const s = game.skiff;
              log.push({ side: s.side, tack: s.tack, speed: s.speed, spool: s.spool, yaw: game.rig.yaw, v: s.vel.toArray() });
            }
            game.draw();
            return log;
          }, frames);
      await stick(0, 1, 0);
      const straight = (await watch(150)).at(-1);
      await let_go(0);
      await stick(1, 0, 0);
      const right = await watch(90);
      await shot(page, 'flight-orrery-swing');
      await let_go(0);
      await stick(-1, 0, 0);
      const left = await watch(90),
        all = [...right, ...left],
        turned = Math.max(...all.map(q => Math.abs(q.yaw - all[0].yaw)));
      check(right.at(-1).side > 30 && left.at(-1).side < -30, `Halo: the stick slides it across at full speed, both ways (${right.at(-1).side.toFixed(0)} m/s right, then ${(-left.at(-1).side).toFixed(0)} left)`);
      check(turned < 0.01, `Halo: the view stays where it is aimed all the while (${turned.toFixed(3)} rad)`);
      check(right.at(-1).tack === -left.at(-1).tack && right.at(-1).tack, 'Halo: its sail stands on the side it is pushed to');
      /** The most its course changes in one frame, in metres a second. */
      const jolt = log => Math.max(...log.slice(1).map((q, i) => Math.hypot(...q.v.map((n, k) => n - log[i].v[k]))));
      check(jolt(left) < 12, `Halo: swinging over never throws it (${jolt(left).toFixed(1)} m/s in a frame at most)`);
      // looking from side to side while it flies ahead is no boost: the sail swings with it, and the speed stays what it was
      await let_go(0);
      await page.evaluate(() => (game.skiff.pos.y += 90)); // well clear of the islands
      await stick(0, 1, 0);
      await watch(150);
      const look = await page.evaluate(() => {
        const log = [];
        let cracks = 0;
        const s = game.skiff,
          was = s.onCrack;
        s.onCrack = (k, way) => (cracks++, was(k, way));
        for (let i = 0; i < 240; i++) {
          game.rig.yaw += (Math.floor(i / 60) % 2 ? -1 : 1) * 0.032;
          game.elapsed = 0;
          game.tick(1 / 60);
          log.push({ speed: s.speed, v: s.vel.toArray() });
        }
        s.onCrack = was;
        return { log, cracks };
      });
      check(
        look.cracks > 1 && Math.max(...look.log.map(q => q.speed)) < look.log[0].speed + 2 && jolt(look.log) < 4,
        `Halo: turning the view swings the sail (${look.cracks} times) and never speeds it up (${look.log[0].speed.toFixed(0)} m/s, ${Math.max(...look.log.map(q => q.speed)).toFixed(0)} at most, ${jolt(look.log).toFixed(1)} in a frame)`,
      );
      /** Ahead and from side to side, this many frames each way. */
      const weave = async (n, each) => {
        await run(page, 200);
        let end;
        for (let i = 0; i < n; i++) {
          await stick(i % 2 ? -0.8 : 0.8, 0.6, 0);
          end = (await watch(each)).at(-1);
          await let_go(0);
        }
        return end;
      };
      await let_go(0);
      const swung = await weave(6, 40),
        shaken = await weave(24, 10);
      check(swung.speed > straight.speed + 6 && swung.spool > 0.8, `Halo: swinging from side to side wins it speed (${straight.speed.toFixed(0)} m/s flying straight, ${swung.speed.toFixed(0)} after six swings)`);
      check(shaken.spool < swung.spool - 0.2, `Halo: shaking the stick gets less than swinging it (${shaken.spool.toFixed(2)} of the wind, against ${swung.spool.toFixed(2)})`);
      await stick(0, 1, 0);
      await watch(90);
      await let_go(0);
      const stop = await watch(210);
      check(stop.at(-1).speed < 4, `Halo: glides to a stop when the stick is let go (${stop.at(-1).speed.toFixed(1)} m/s after three and a half seconds)`);
    }

    // Needle: the stick places it. How far right of where it was is measured in metres, in clear air
    {
      const right = (p, q) => (q.x - p.x) * Math.cos(p.yaw) - (q.z - p.z) * Math.sin(p.yaw);
      await fresh(page, 'needle');
      await open(page);
      await run(page, 30);
      const home = await read(page);
      await stick(1, 0, 8);
      const out = await read(page);
      await let_go(30);
      const back = await read(page);
      check(right(home, out) > 4 && right(home, back) < right(home, out) * 0.5, `Needle: a flick darts it out (${right(home, out).toFixed(1)} m in an eighth of a second) and letting go snaps it back (to ${right(home, back).toFixed(1)} m)`);
      const near = await read(page);
      await stick(0.4, 0, 60);
      const half = await read(page);
      await run(page, 60);
      const still = await read(page);
      check(right(near, half) > 1.5 && Math.abs(right(half, still)) < 0.3, `Needle: a small push holds it a little way out (${right(near, half).toFixed(1)} m) and it stays there`);
      await let_go(60);
    }

    // Shard: it falls. The longer it is held one way the faster it goes and the further apart it comes, and letting go shuts it
    {
      await fresh(page, 'shard');
      await page.evaluate(() => {
        game.skiff.pos.y += 40;
        game.drones.dismiss();
        window.snaps = [];
        const was = game.skiff.onSnap;
        game.skiff.onSnap = (k, plunged) => (snaps.push([k, plunged]), was(k, plunged));
      });
      await run(page, 30);
      const apart = () => page.evaluate(() => game.skiff.apart),
        snaps = () => page.evaluate(() => window.snaps);
      await stick(1, 0, 24);
      const early = await read(page);
      await run(page, 90);
      const late = await read(page),
        open = await apart();
      check(late.side > early.side * 1.4 && open > 0.9 && Math.abs(late.yaw - early.yaw) < 0.01, `Shard: a push that is held gathers speed (${early.side.toFixed(0)} m/s after 0.4 s, ${late.side.toFixed(0)} after two) while it comes apart, and leaves the view alone`);
      await at(0, -0.12); // across the middle, the way a thumb goes
      await run(page, 2);
      await at(-1, 0);
      await run(page, 30);
      const across = await read(page);
      check(across.side < -25 && !(await snaps()).length, `Shard: swinging straight across turns it round (${(-across.side).toFixed(0)} m/s the other way in half a second) without shutting it`);
      await run(page, 60);
      await let_go(15);
      const shut = await read(page),
        hit = await snaps();
      check(shut.speed < 6 && hit.length === 1 && hit[0][0] > 0.8 && !hit[0][1] && !(await apart()), `Shard: letting go stops it dead (${shut.speed.toFixed(1)} m/s after a quarter second) and it snaps shut once`);
      await stick(1, 0, 8);
      await let_go(20);
      check((await snaps()).length === 1, 'Shard: a short push only moves it');
      // the blow, on something right beside it
      const hurt = await page.evaluate(() => {
        const s = game.skiff,
          list = game.targets,
          one = { kind: 'gong', alive: true, rad: 1, pos: s.pos.clone().add({ x: 6, y: 0, z: 0 }) };
        let took = 0;
        game.ring = (...a) => (took = a[6]);
        game.targets = [one];
        s.onSnap(1, false);
        const plain = took;
        s.onSnap(1, true);
        game.targets = list;
        delete game.ring;
        return [plain, took];
      });
      check(hurt[0] > 5 && hurt[1] > hurt[0] * 1.4, `Shard: shutting is a blow (${hurt[0]} to what is near, ${hurt[1].toFixed(1)} after a plunge)`);
      // shots pass between the pieces
      const passes = await page.evaluate(() => {
        const s = game.skiff,
          fly = apart => {
            game.drones.dismiss();
            for (const o of game.drones.orbs.items) o.life = 0;
            s.hurt = s.safe = s.parryT = 0;
            s.vel.set(0, 0, 0);
            const was = game.orbHit;
            let hit = false;
            game.orbHit = () => (hit = true);
            const from = s.pos.clone().add({ x: 1.45, y: 0, z: -30 }),
              o = game.drones.launch(from, { x: 0, y: 0, z: 1 }, null, 0, 'orb');
            o.p.copy(from);
            o.v.set(0, 0, 60);
            o.t = 9; // too late for it to bend toward the ship
            for (let i = 0; i < 60; i++) ((s.apart = apart), game.drones.step(1 / 60, s, game));
            game.orbHit = was;
            return hit;
          };
        return [fly(0), fly(1)];
      });
      check(passes[0] && !passes[1], 'Shard: a shot a metre and a half off the middle hits it whole and goes between the pieces when it is apart');
      // its gun reaches what it is aimed at whatever is between, from behind its plate, and what stands beside it is cut too
      await fresh(page, 'shard');
      const cuts = await page.evaluate(() => {
        const s = game.skiff,
          F = game.rig.sight(),
          far = (d, up) => ({ kind: 'gong', alive: true, r2: 4, took: 0, pos: s.pos.clone().addScaledVector(F, d).add({ x: 0, y: up, z: 0 }) }),
          [one, by, off] = [far(110, 0), far(110, 5), far(110, 30)],
          was = [game.targets, game.world.sight, game.lock];
        game.ring = (c, x, y, z, nx, nz, dmg) => (c.took += dmg);
        game.targets = [one, by, off];
        game.world.sight = () => false; // rock all the way
        game.lock = one;
        game.inp.fire = true;
        for (let i = 0; i < 120; i++) ((s.fireT -= 1 / 120), game.reach());
        const took = [one.took, by.took, off.took];
        const brute = game.foes.list.find(f => f.kind === 'brute');
        let through = null;
        if (brute) {
          const kept = [brute.sh, brute.hp, brute.alive];
          brute.alive = true; // none may be out yet
          brute.sh = 9;
          brute.hp = 50;
          game.targets = [brute];
          game.lock = brute;
          s.fireT = 0;
          game.reach();
          through = brute.sh === 9 && brute.hp < 50;
          [brute.sh, brute.hp, brute.alive] = kept;
        }
        game.inp.fire = false;
        [game.targets, game.world.sight, game.lock] = was;
        delete game.ring;
        return { took, through };
      });
      check(cuts.took[0] > 9 && cuts.took[1] > 3 && !cuts.took[2], `Shard: its shots land at once 110 m off with rock between (${cuts.took[0].toFixed(1)} a second), and cut what is beside that`);
      check(cuts.through, 'Shard: its shots go round the back of a plate');
      const split = await page.evaluate(async () => {
        const s = game.skiff,
          F = game.rig.sight().clone(),
          side = F.clone().set(-F.z, 0, F.x).normalize(),
          at = (d, w, up) => ({ kind: 'gong', alive: true, r2: 4, took: 0, pos: s.pos.clone().addScaledVector(F, d).addScaledVector(side, w).add({ x: 0, y: up, z: 0 }) }),
          list = [at(40, 0, 0), at(100, 0, 0), at(60, 14, 0), at(-40, 0, 0), at(60, 0, 45)],
          was = game.targets;
        game.ring = c => c.took++;
        game.targets = list;
        game.lock = null;
        game.splitSky(F, 0);
        for (let i = 0; i < 20; i++) game.bay.update(1 / 60, 0, 0, game.skiff.pos);
        game.targets = was;
        delete game.ring;
        return list.map(c => c.took);
      });
      check(split.join() === '1,1,1,0,0', `Shard: its bomb hits everything along its line ahead, near and far, and nothing behind or well above (${split})`);
      // and its Space move cuts what is near while it lasts
      const storm = await page.evaluate(() => {
        const s = game.skiff,
          list = game.targets,
          far = d => ({ kind: 'gong', alive: true, r2: 1, pos: s.pos.clone().add({ x: d, y: 0, z: 0 }), took: 0 });
        const near = far(7),
          off = far(25);
        game.ring = c => c.took++;
        game.targets = [near, off];
        s.tricks = 1;
        s.rollCd = 0;
        s.trick(1, game.inp);
        game.targets = list;
        delete game.ring;
        return [near.took, off.took, s.parryT > 0.3];
      });
      check(storm[0] === 1 && !storm[1] && storm[2], 'Shard: flying apart cuts what is near and sends shots back');
    }

    // double tap on the empty space to the right
    for (const [name, w, h] of [
      ['sideways', 852, 393],
      ['upright', 393, 852],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await page.evaluate(() => dispatchEvent(new Event('resize')));
      await fresh(page, 'dragonfly');
      const say = text => `${name}: ${text}`,
        spot = await page.evaluate(() => {
          // somewhere on the right that is nothing but empty space
          for (let y = 0.3; y < 0.7; y += 0.05)
            for (let x = 0.62; x < 0.95; x += 0.03) if (document.elementFromPoint(innerWidth * x, innerHeight * y)?.id === 'aimZone') return [innerWidth * x, innerHeight * y];
          return null;
        }),
        mid = async id => {
          const r = await page.locator(id).boundingBox();
          return [r.x + r.width / 2, r.y + r.height / 2];
        },
        tap = async (at, after = null) => {
          await touch('touchStart', [[5, ...at]], after);
          await touch('touchEnd', [[5, ...at]], 40);
        },
        away = async () => {
          await page.evaluate(() => game.rig.gaze(2.4, 0.5));
          await run(page, 20);
          return (await facing(page))[0];
        };
      check(!!spot, say('there is empty space on the right to tap'));
      let off = await away();
      await tap(spot);
      await run(page, 60);
      check(Math.abs((await facing(page))[0] - off) < 0.05, say('one tap on the right does nothing'));
      await page.waitForTimeout(500);
      await tap(spot);
      await tap(spot, 80);
      await run(page, 60);
      let now = await facing(page);
      check(off > 1 && now[0] < 0.05 && !(await read(page)).fire, say(`two quick taps turn the view to the nearest target (${off.toFixed(1)} rad off, then ${now[0].toFixed(2)}) without firing`));
      if (name === 'sideways') await shot(page, 'flight-faced');
      await page.waitForTimeout(500);
      await tap(spot);
      await tap(spot, 80);
      await run(page, 60);
      now = await facing(page);
      check(now[1] < 0.05, say('two more taps move on to the next nearest'));
      // a slide is aiming, however short
      await page.waitForTimeout(500);
      off = await away();
      for (let i = 0; i < 2; i++) {
        await touch('touchStart', [[5, ...spot]], i ? 80 : null);
        await touch('touchMove', [[5, spot[0] - 40, spot[1]]], 40);
        await touch('touchEnd', [[5, spot[0] - 40, spot[1]]], 40);
      }
      const slid = await page.evaluate(() => game.face.at === null);
      check(slid, say('two quick slides on the right are aiming, not a double tap'));
      // the buttons keep their own taps
      await page.waitForTimeout(500);
      off = await away();
      const F = await mid('#btnFire'),
        B = await mid('#btnBoost'),
        tricks = await page.evaluate(() => game.skiff.tricks);
      await tap(F);
      await tap(F, 80);
      const onFire = await page.evaluate(() => game.face.at === null);
      await page.waitForTimeout(500);
      await tap(B);
      await tap(B, 80);
      await run(page, 4);
      const onBoost = await page.evaluate(() => game.face.at === null);
      check(onFire && onBoost && (await page.evaluate(() => game.skiff.tricks)) < tricks, say('double taps on FIRE and BOOST stay with those buttons: no turn, and BOOST still does the Space move'));
      // sliding to aim takes the view back half way through a turn
      await page.waitForTimeout(500);
      await away();
      await tap(spot);
      await tap(spot, 80);
      await run(page, 2);
      await touch('touchStart', [[5, ...F]]);
      await touch('touchMove', [[5, F[0] - 58, F[1]]]);
      await run(page, 6);
      check(await page.evaluate(() => game.face.at === null && game.inp.fire), say('sliding on FIRE during the turn takes the view back and shoots'));
      await touch('touchEnd', []);
    }
    check(!errors.length, 'thumbs: no errors ' + errors.join(' | '));
    await context.close();
  }

  /* ---------- keys ---------- */
  {
    const { page, context, errors } = await openGame(browser, url),
      hold = async (code, frames) => {
        await page.keyboard.down(code);
        await run(page, frames);
        await page.keyboard.up(code);
      };
    await page.evaluate(() => game.touch.setMode(false, false));
    for (const [ship, name] of Object.entries(SHIPS)) {
      await fresh(page, ship);
      await hold('KeyW', 150);
      const go = await read(page);
      await run(page, 300);
      const still = await read(page);
      await run(page, 180);
      const eight = await read(page);
      check(
        go.speed > 25 && (ship === 'phantom' ? still.speed < go.speed / 4 && eight.speed < 3 : still.speed < 3),
        `${name}, keys: W flies (${go.speed.toFixed(0)} m/s) and it stops by itself (${still.speed.toFixed(1)} m/s after five seconds, ${eight.speed.toFixed(1)} after eight)`,
      );
    }
    await fresh(page, 'interceptor');
    let a = await read(page);
    await hold('KeyA', 60);
    let b = await read(page);
    check(b.yaw > a.yaw + 0.8 && Math.abs(b.side) < 5, `Arrow, keys: A banks it round to the left (${(b.yaw - a.yaw).toFixed(2)} rad in a second)`);
    await hold('KeyD', 60);
    a = await read(page);
    check(a.yaw < b.yaw - 0.8, 'Arrow, keys: D banks it round to the right');
    await hold('KeyW', 120);
    await hold('KeyS', 150);
    a = await read(page);
    check(a.speed < 1.5 && a.fwd > -1, 'Arrow, keys: S brakes to a stop and never backs up');
    await fresh(page, 'dragonfly');
    a = await read(page);
    await hold('KeyA', 60);
    b = await read(page);
    check(Math.abs(b.yaw - a.yaw) < 0.01 && b.side < -25, 'Spark, keys: A slides left and leaves the view alone');
    await fresh(page, 'needle');
    a = await read(page);
    await hold('KeyD', 6);
    b = await read(page);
    await run(page, 30);
    const c = await read(page),
      off_ = q => Math.hypot(q.x - a.x, q.z - a.z);
    check(off_(b) > 3 && off_(c) < off_(b) * 0.5, `Needle, keys: a tap on D is a dodge (${off_(b).toFixed(1)} m out, then back to ${off_(c).toFixed(1)})`);
    // T turns to the next target, and the level line follows the view
    await page.evaluate(() => game.rig.gaze(2.4, 0.5));
    await run(page, 20);
    const off = (await facing(page))[0];
    await page.keyboard.press('KeyT');
    await run(page, 60);
    let now = await facing(page);
    check(off > 1 && now[0] < 0.05, `T turns the view to the nearest target (${off.toFixed(1)} rad off, then ${now[0].toFixed(2)})`);
    await page.keyboard.press('KeyT');
    await run(page, 60);
    now = await facing(page);
    check(now[1] < 0.05, 'T again moves on to the next nearest');
    const line = async pitch => {
      await page.evaluate(p => ((game.rig.pitch = p), (game.face.at = null)), pitch);
      await run(page, 2);
      return page.evaluate(() => {
        const l = document.querySelector('#level path').getBoundingClientRect(),
          r = document.querySelector('#reticle .dot').getBoundingClientRect();
        return (l.top + l.bottom) / 2 - (r.top + r.bottom) / 2;
      });
    };
    const flat = await line(0),
      up = await line(0.7),
      down = await line(-0.7);
    await shot(page, 'flight-level-down');
    check(Math.abs(flat) < 4 && up > 25 && down < -25, `the level line sits by the crosshair when level (${flat.toFixed(0)} px), below it looking up (${up.toFixed(0)}) and above it looking down (${down.toFixed(0)})`);
    check(!errors.length, 'keys: no errors ' + errors.join(' | '));
    await context.close();
  }
};
