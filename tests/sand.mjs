/* The race over the desert: that it can be flown from the start to the gate with one thumb,
   with keys and with a controller, that every ship fits through it, that both shortcuts lead somewhere, that a roll goes through an
   opening, that there is room on every side with something hidden behind the start, that the crystals past the finish can be broken, that
   what is in it does what it should, and that nothing of the desert is left behind afterwards. */
import { check, controller, fingers, openGame, run } from './lib.mjs';

/** Lines up on the grid, and leaves a small co-pilot that only says which way the stick should go. */
const begin = (page, ship = 'interceptor') =>
  page.evaluate(ship => {
    game.pick(ship, true);
    game.goSand(true);
    const o = { a: 0, b: 0 };
    window.lean = () => {
      const s = game.sand,
        g = s.gorge,
        p = game.skiff.pos,
        // only up to its face: whoever is in an opening already looks out of it, and not across to the widest one
        w = g.main.barriers.find(q => !q.arch && q.s - q.deep / 2 - 1 > g.s && q.s < g.s + 70);
      let at = g.s + 45;
      g.guide(at, 1, o);
      if (s.state === 'done') [at, o.a] = [Math.min(g.s + 45, 8872), 0];
      else if (w) {
        const wide = w.holes.reduce((m, h) => (h.b0 < 20 && h.a1 - h.a0 > m.a1 - m.a0 ? h : m));
        [at, o.a] = [w.s, (wide.a0 + wide.a1) / 2];
      }
      const t = g.place(at, o.a, 0, p.clone()),
        d = Math.atan2(p.x - t.x, p.z - t.z) - game.rig.yaw;
      return Math.max(-1, Math.min(1, Math.atan2(Math.sin(d), Math.cos(d)) * 3));
    };
  }, ship);
const now = page => page.evaluate(() => ({ state: game.sand.state, t: game.sand.t, place: game.sand.place, s: game.sand.gorge.s, lean: window.lean() }));
/** Flies the whole race through `steer`, which is told how far to lean, -1 left to 1 right. */
const race = async (page, name, steer) => {
  await begin(page);
  // this is about the course and the controls. Who may win and what the hull takes is in race.mjs
  await page.evaluate(() => {
    game.sand.raiders.match = 0.6;
    game.goSand(true);
    game.skiff.whole = true;
  });
  await run(page, 210); // the lamps
  let r = await now(page),
    line = 0;
  // `lean` is how far to turn left, as the view counts it
  for (let i = 0; i < 1700 && r.state === 'race'; i++) {
    await steer(-r.lean);
    await page.evaluate(() => {
      for (let i = 0; i < 8; i++) {
        game.pad.poll(1 / 60);
        game.tick(1 / 60);
      }
    });
    r = await now(page);
    line = Math.max(line, r.s);
  }
  check(r.state === 'done' && r.t < 200, `${name}: to the gate in ${r.t.toFixed(0)} seconds, place ${r.place} (${line.toFixed(0)} m)`);
};

export default async ({ browser, url }) => {
  await Promise.all([
    (async () => {
      for (const [name, w, h, x, y] of [
        ['sideways', 844, 390, 92, 298],
        ['upright', 390, 844, 84, 712],
      ]) {
        const { page, context, errors } = await openGame(browser, url, { w, h, phone: true, seed: 5, desert: true }),
          t = await fingers(page);
        let down = false;
        await race(page, `left thumb only, ${name}`, async lean => {
          if (!down) await t('touchStart', [[1, x, y]]);
          down = true;
          await t('touchMove', [[1, x + lean * 28, y - 50]]);
        });
        check(!errors.length, `no errors ${name} ${errors.slice(0, 2)}`);
        await context.close();
      }
    })(),
    (async () => {
      const { page, context, errors } = await openGame(browser, url, { w: 640, h: 360, seed: 5, desert: true }),
        held = {},
        key = async (k, on) => {
          if (!!held[k] === on) return;
          held[k] = on;
          await page.keyboard[on ? 'down' : 'up'](k);
        };
      await race(page, 'W, A and D', async lean => {
        await key('w', true);
        await key('a', lean < -0.25);
        await key('d', lean > 0.25);
      });
      for (const k of 'wad') await key(k, false);
      const pad = await controller(page);
      await race(page, 'controller', lean => pad({ l: [lean, -1] }));
      await pad(null);
      await page.evaluate(() => game.pad.poll(1 / 60));

      // the first time you come in over the desert, and nothing happens until you line up
      const first = await page.evaluate(() => {
        game.toTitle();
        game.goSand();
        const s = game.sand,
          g = s.gorge,
          k = game.skiff,
          go = (n, f) => {
            for (let i = 0; i < n && !f?.(); i++) game.tick(1 / 60);
          },
          came = s.state,
          hit = k.damage;
        let hurt = 0;
        k.damage = (...a) => (hurt++, hit.apply(k, a));
        game.inp.throttle = 0;
        go(60 * 12);
        k.damage = hit;
        return { came, hurt, calm: s.state === 'roam' && !game.targets.some(c => c.kind === 'sand' && c.alive), early: s.sting.pass.been };
      });
      await key('w', true);
      const passing = await page.evaluate(() => {
        const s = game.sand,
          g = s.gorge,
          p = s.sting.pass,
          at = game.skiff.pos.clone();
        let shake = 0,
          off = 0;
        for (let i = 0; i < 60 * 9; i++) {
          game.tick(1 / 60);
          shake = Math.max(shake, game.rig.trauma);
          if (p.t < 0 && p.been) break;
          if (p.t < 0) continue;
          game.rig.cam.updateMatrixWorld();
          g.place(p.s, p.a, 4, at).project(game.rig.cam);
          if (at.z > 1 || Math.abs(at.x) > 1) off++;
        }
        return { seen: p.been, off, shake, s: g.s };
      });
      check(first.came === 'roam' && first.calm && first.hurt === 0, `coming in, nothing attacks ${JSON.stringify(first)}`);
      check(!first.early && passing.seen && passing.off === 0, `something goes by under the sand once it can be seen, and stays on screen ${JSON.stringify(passing)}`);
      check(passing.shake < 0.4, `and the view hardly shakes (${passing.shake.toFixed(2)} of 1)`);
      const second = await page.evaluate(() => {
        const s = game.sand,
          g = s.gorge,
          k = game.skiff,
          go = (n, f) => {
            for (let i = 0; i < n && !f?.(); i++) game.tick(1 / 60);
          };
        // over the gateway or round the outside of it is not a start, and the storm lets nobody by
        const from = (a, b) => {
          g.jump(-60);
          g.place(-60, a, b, k.pos);
          game.rig.yaw = k.yaw = g.at(-60).yaw;
        };
        const past = [[0, 72], [66, 34]].map(([a, b]) => {
          from(a, b);
          go(400);
          return [s.state, Math.round(g.s)];
        });
        // through it is, also beside the middle
        from(-22, 11);
        go(400, () => s.state !== 'roam');
        const lined = s.state;
        go(120);
        const put = [g.s, g.a, g.b];
        go(60 * 6, () => s.state === 'race');
        const race = s.state,
          rivals = s.raiders.list.slice(0, 3).map(r => Math.abs(r.s - 56) + Math.abs(r.b - 8));
        // from here on, starting over goes to the line
        game.goSand();
        const again = [s.state, g.s];
        game.toTitle();
        game.goSand();
        const back = s.state;
        // whoever has come in over the gateway need not go back: the free place on the line counts as well
        g.jump(20);
        s.was = 20;
        g.place(20, 0, 11, k.pos);
        const { yaw } = g.at(20);
        go(60, () => (k.vel.set(-Math.sin(yaw) * 40, 0, -Math.cos(yaw) * 40), s.state !== 'roam'));
        return { past, place: s.state, lined, put, race, rivals, again, back };
      });
      await key('w', false);
      check(second.past.every(p => p[0] === 'roam' && p[1] > -400 && p[1] < 130), `flying over the gateway or round it starts nothing and leads nowhere ${second.past.join(' ')}`);
      check(second.place === 'grid', 'and the free place on the line can be taken from there');
      check(second.lined === 'grid' && Math.abs(second.put[0] - 34) < 1 && Math.abs(second.put[1]) < 1 && Math.abs(second.put[2] - 9) < 1 && second.race === 'race', 'whoever flies in through the gateway is put on the line, and the race starts');
      check(second.rivals.every(q => q < 12), `the raiders are on the line by then ${second.rivals.map(q => q.toFixed(1))}`);
      check(second.again[0] === 'grid' && second.again[1] === 34 && second.back === 'roam', 'starting over goes to the line, and only coming in anew does not');

      // the start, the raiders and the way out
      await begin(page);
      const grid = await page.evaluate(() => {
        const s = game.sand,
          r = s.raiders.list[0],
          held = !r.mark.alive;
        game.inp.throttle = 1;
        for (let i = 0; i < 100; i++) game.tick(1 / 60);
        const still = s.gorge.s;
        for (let i = 0; i < 110; i++) game.tick(1 / 60);
        const left = r.left,
          went = s.strike(r.mark, 19, game),
          spun = s.strike(r.mark, 5, game),
          again = s.strike(r.mark, 99, game);
        return { held, still, state: s.state, went, spun, again, lost: left - r.left, alive: r.mark.alive };
      });
      check(grid.held && Math.abs(grid.still - 34) < 1 && grid.state === 'race', 'nobody moves or can be shot before the last lamp');
      check(!grid.went && grid.spun && !grid.again && grid.lost === 1, 'enough hits spin a raider out, once at a time');
      const swarm = await page.evaluate(() => {
        const s = game.sand,
          list = s.raiders.mites;
        game.skiff.boost = 0;
        s.gorge.jump(2350);
        s.gorge.place(2350, 0, 9, game.skiff.pos);
        game.rig.yaw = game.skiff.yaw = s.gorge.at(2350).yaw;
        for (let i = 0; i < 60 * 40 && !list.some(m => m.mark.alive); i++) {
          game.inp.throttle = 1;
          game.tick(1 / 60);
        }
        const of = list.filter(m => m.mark.alive);
        for (const m of of) s.strike(m.mark, 9, game);
        return { many: of.length, left: of.filter(m => m.mark.alive).length, boost: game.skiff.boost / game.skiff.st.cell };
      });
      check(swarm.many > 3 && !swarm.left && swarm.boost > 0.95, `a swarm of ${swarm.many} comes down, and clearing it fills the boost`);
      await key('w', true);
      // every way through every wall is wide enough for every ship, and stone is not
      const walls = await page.evaluate(() => {
        const bad = [];
        for (const ship of ['interceptor', 'vanguard', 'phantom', 'orrery', 'dragonfly', 'needle', 'shard']) {
          game.pick(ship, true);
          game.goSand(true);
          const g = game.sand.gorge,
            k = game.skiff;
          for (let i = 0; i < 200; i++) game.tick(1 / 60);
          for (const L of [g.main, ...g.ways])
            for (const w of L.barriers.filter(q => !q.arch && !q.door))
              for (const h of w.holes) {
              g.jump(w.s - 30, L);
              const side = L.at(w.s).w - 3;
              L.place(w.s - 30, Math.max(-side, Math.min(side, (h.a0 + h.a1) / 2)), Math.min((h.b0 + h.b1) / 2, h.b0 + 8), k.pos);
              const yaw = L.at(w.s - 30).yaw;
              game.rig.yaw = k.yaw = yaw;
              k.vel.set(-Math.sin(yaw) * 50, 0, -Math.cos(yaw) * 50);
              game.inp.throttle = 1;
              for (let i = 0; i < 90 && g.along < w.s + 8; i++) game.tick(1 / 60);
              if (g.lane !== L || g.along < w.s + 8) bad.push(`${ship} at ${w.s} (${h.a0}): ${g.along | 0} ${g.a | 0} ${g.b | 0}`);
              }
        }
        return bad;
      });
      check(!walls.length, `every ship fits through every opening ${walls}`);

      // the two ways that leave the course
      const ways = await page.evaluate(() => {
        const s = game.sand,
          g = s.gorge,
          k = game.skiff,
          fly = i => {
            const L = g.ways[i];
            game.pick('interceptor', true);
            game.goSand(true);
            for (let i = 0; i < 200; i++) game.tick(1 / 60);
            g.jump(L.from - 10);
            g.place(L.from - 10, 0, 9, k.pos);
            const o = { a: 0, b: 0 };
            let been = false,
              shut = true,
              n = 0;
            for (; n < 60 * 24 && !(been && !g.aside && g.s > L.to - 60); n++) {
              been ||= g.aside;
              const u = g.aside ? g.along : g.s - L.from;
              g.guide(u + 34, -1, o, L);
              const t = L.place(u + 34, o.a, o.b, k.pos.clone());
              game.rig.yaw = Math.atan2(k.pos.x - t.x, k.pos.z - t.z);
              game.rig.pitch = Math.atan2(t.y - k.pos.y, 34);
              game.inp.throttle = 1;
              if (!been) shut &&= !g.door.holes.length;
              game.tick(1 / 60);
            }
            return { been, shut, out: !g.aside && g.s > L.to - 70, u: g.along | 0, t: n / 60 };
          };
        return { first: fly(0), hidden: fly(1) };
      });
      check(ways.first.shut && ways.first.out, `the door in the mesa opens by itself for whoever flies in, and it leads through in ${ways.first.t.toFixed(1)} seconds ${JSON.stringify(ways.first)}`);
      // the ground over the cavern once hung down across it, and everybody flew through a wall of rock
      const across = await page.evaluate(() => {
        const s = game.sand,
          g = s.gorge,
          V = () => game.skiff.pos.clone(),
          [p, q, e1, e2, h, t, d] = [V(), V(), V(), V(), V(), V(), V()],
          v = [V(), V(), V()],
          found = [];
        g.root.updateMatrixWorld(true);
        const rock = [];
        g.root.traverse(o => o.isMesh && !o.isInstancedMesh && o.material === s.strata.rock && rock.push(o));
        for (let at = 3900; at < 4300; at += 20) {
          g.main.place(at, 0, 14, p);
          g.main.place(at + 20, 0, 14, q);
          d.subVectors(q, p);
          for (const m of rock) {
            m.geometry.boundingSphere ?? m.geometry.computeBoundingSphere();
            const ball = m.geometry.boundingSphere;
            if (t.copy(ball.center).applyMatrix4(m.matrixWorld).distanceTo(p) > ball.radius + 20) continue;
            const at3 = m.geometry.attributes.position,
              ix = m.geometry.index,
              n = ix ? ix.count : at3.count;
            for (let i = 0; i < n; i += 3) {
              v.forEach((w, k) => w.fromBufferAttribute(at3, ix ? ix.getX(i + k) : i + k).applyMatrix4(m.matrixWorld));
              e1.subVectors(v[1], v[0]);
              e2.subVectors(v[2], v[0]);
              h.crossVectors(d, e2);
              const a = e1.dot(h);
              if (Math.abs(a) < 1e-9) continue;
              t.subVectors(p, v[0]);
              const u = t.dot(h) / a;
              t.cross(e1);
              const w = d.dot(t) / a,
                x = e2.dot(t) / a;
              if (u >= 0 && w >= 0 && u + w <= 1 && x >= 0 && x <= 1) found.push(at);
            }
          }
        }
        return found;
      });
      check(!across.length, `no rock lies across the way down into the cavern ${across}`);
      const hid = await page.evaluate(() => game.sand.gorge.ways[1].long < (game.sand.gorge.ways[1].to - game.sand.gorge.ways[1].from) * 0.75);
      check(hid && ways.hidden.been && (ways.hidden.out || ways.hidden.u > 300), `the hidden way can be flown into, and is shorter ${JSON.stringify(ways.hidden)}`);

      // what is out there does something: to the raiders too
      const wild = await page.evaluate(() => {
        const s = game.sand,
          g = s.gorge,
          k = game.skiff,
          put = (at, a = 0, b = 9) => {
            g.jump(at);
            g.place(at, a, b, k.pos);
            game.rig.yaw = k.yaw = g.at(at).yaw;
            k.vel.set(-Math.sin(k.yaw) * 60, 0, -Math.cos(k.yaw) * 60);
          },
          go = n => {
            for (let i = 0; i < n; i++) {
              game.inp.throttle = 1;
              game.tick(1 / 60);
            }
          };
        game.goSand(true);
        go(200);
        // a tooth of the cavern's roof, let go over a raider
        put(4100);
        go(2);
        const tooth = s.marks.find(m => m.role === 'tooth' && m.alive),
          d = g.drops.find(q => q.gem && q.s > 4100),
          r = s.raiders.list[0];
        s.strike(tooth, 9, game);
        for (let i = 0; i < 90 && d.t < 1.19; i++) {
          r.s = d.s;
          r.a = d.a;
          game.tick(1 / 60);
        }
        go(4);
        const left = r.left,
          // a tornado
          w = s.wastes.devils[3];
        k.boost = 0;
        k.rollT = 0;
        put(w.s - 12, w.a);
        go(20);
        const whirled = k.rollT > 0 && k.boost > 0;
        // the tail comes down where the ship is making for
        s.sting.reset();
        put(3500);
        let tail = false;
        for (let i = 0; i < 200; i++) {
          go(1);
          tail ||= s.sting.tail.visible;
        }
        put(4600);
        go(60);
        return { left, whirled, tail, sky: game.world.fog.color.r };
      });
      check(wild.left === 2, `a tooth of the roof that is shot down takes the raider under it ${wild.left}`);
      check(wild.whirled, 'a tornado spins the ship and gives it boost');
      check(wild.tail, 'the tail comes up out of the sand');
      check(wild.sky < -1.8, `it is dark in the cavern ${wild.sky}`);

      await key('w', false);

      // back to the rest of the game
      const after = await page.evaluate(() => {
        const shown = () => game.world.outside.filter(o => o.visible).length,
          kept = !localStorage.getItem('skyhenge-run');
        game.start();
        game.draw();
        const w = game.world;
        return { kept, on: game.sand.on, sky: w.fog.color.r, lid: w.lid, shown: shown(), marks: game.targets.filter(c => c.kind === 'sand' && c.alive).length, ease: game.skiff.ease, edge: game.skiff.edgeTo };
      });
      check(after.kept, 'the desert keeps no place in a run');
      check(!after.on && after.sky === 1 && after.shown > 20 && !after.marks, `Skyhenge is as it was afterwards ${JSON.stringify(after)}`);
      check(!errors.length, `no errors ${errors.slice(0, 2)}`);
      await context.close();
    })(),
    (async () => {
      const { page, context, errors } = await openGame(browser, url, { w: 640, h: 360, seed: 5, desert: true });
      await page.evaluate(() => {
        game.draw = () => {};
        // full ahead, whatever keys the game thinks are down
        game.touch.merge = i => {
          i.throttle = 1;
          i.steer = 0;
        };
        window.set = (s, a, b, turn = 0) => {
          const g = game.sand.gorge,
            k = game.skiff,
            c = { ...g.at(s) };
          g.jump(s);
          g.a = a;
          g.place(s, a, 0, k.pos);
          k.pos.y = c.y + g.rise(c, s, a, k.pos.x, k.pos.z) + b;
          k.yaw = game.rig.yaw = game.inp.yaw = c.yaw + turn;
          game.rig.pitch = game.inp.pitch = 0;
          k.vel.set(-Math.sin(k.yaw) * 60, 0, -Math.cos(k.yaw) * 60);
        };
        window.go = (n, f) => {
          let i = 0;
          for (; i < n && !f?.(); i++) game.tick(1 / 60);
          return i;
        };
      });

      // a roll started in front of an opening goes through the middle of it, and any ship can do it
      const rolls = await page.evaluate(() => {
        const bad = [];
        for (const ship of ['interceptor', 'vanguard', 'phantom', 'orrery', 'dragonfly', 'needle', 'shard']) {
          game.pick(ship, true);
          game.goSand(true);
          go(200);
          const g = game.sand.gorge,
            k = game.skiff,
            w = g.main.barriers.find(q => !q.arch && !q.door && q.holes.some(h => h.slit)),
            h = w.holes.find(h => h.slit),
            s = w.s - w.deep / 2 - 45;
          set(s, (h.a0 + h.a1) / 2 + 4, Math.max(h.b0 + 3, 9));
          k.tricks = 2;
          go(1);
          const hull = k.hull;
          // the last ship asks for it with a swipe on the Plane controls, which comes in by another way
          if (ship === 'shard') {
            game.setHelm('plane');
            game.helm.throttle(1);
            game.helm.dodge(1, 0);
            go(1);
          } else game.freeRoll();
          const took = !!g.thread;
          go(150, () => took && !g.thread);
          if (!took || g.along < w.s || k.hull < hull) bad.push(`${ship} ${took} ${(g.along - w.s) | 0}`);
        }
        game.setHelm('classic');
        game.pick('interceptor', true);
        return bad;
      });
      check(!rolls.length, `a roll in front of a gap carries every ship through it ${rolls}`);

      // room to fly on every side, and no step anywhere
      const room = await page.evaluate(() => {
        game.toTitle();
        game.goSand();
        game.sand.sting.roam = () => {};
        const k = game.skiff,
          g = game.sand.gorge,
          out = {};
        let jump = 0,
          low = 99;
        for (const [name, s, a, turn] of [
          ['back', -900, 0, Math.PI],
          ['side', -500, 0, Math.PI / 2],
          ['end', 8950, 0, 0],
        ]) {
          game.sand.state = s > 0 ? 'done' : 'roam';
          if (s > 0) g.held = g.barred = false;
          set(s, a, 16, turn);
          const was = k.pos.clone(),
            from = k.pos.clone();
          let far = 0;
          go(60 * 14, () => {
            jump = Math.max(jump, was.distanceTo(k.pos));
            was.copy(k.pos);
            low = Math.min(low, k.pos.y - game.world.floor(k.pos.x, k.pos.z));
            far = Math.max(far, Math.hypot(k.pos.x - from.x, k.pos.z - from.z));
          });
          out[name] = far | 0;
        }
        return { ...out, jump, low };
      });
      check(room.back > 250 && room.side > 120 && room.end > 350, `there is room behind the start, to the side and past the finish ${JSON.stringify(room)}`);
      check(room.jump < 4 && room.low > 0, 'and nothing out there moves the ship by a leap or lets it into the sand');

      // the sand has no cliffs in it: along both sides of the open stretches, from the crest of the bank outward
      const ledges = await page.evaluate(() => {
        game.goSand();
        const { strata: st, gorge: g } = game.sand,
          L = g.main,
          C = 16,
          grid = new Map(),
          add = o => {
            const p = o.geometry.attributes.position.array,
              ix = o.geometry.index.array;
            for (let i = 0; i < ix.length; i += 3) {
              const [a, b, c] = [ix[i] * 3, ix[i + 1] * 3, ix[i + 2] * 3],
                t = [p[a], p[a + 1], p[a + 2], p[b], p[b + 1], p[b + 2], p[c], p[c + 1], p[c + 2]],
                far = (k, f) => Math.floor(f(t[k], t[k + 3], t[k + 6]) / C);
              for (let u = far(0, Math.min); u <= far(0, Math.max); u++)
                for (let v = far(2, Math.min); v <= far(2, Math.max); v++) {
                  const k = u * 100003 + v;
                  grid.has(k) ? grid.get(k).push(t) : grid.set(k, [t]);
                }
            }
          },
          top = (x, z) => {
            let y = -1e9;
            for (const t of grid.get(Math.floor(x / C) * 100003 + Math.floor(z / C)) ?? []) {
              const d = (t[5] - t[8]) * (t[0] - t[6]) + (t[6] - t[3]) * (t[2] - t[8]);
              if (Math.abs(d) < 1e-9) continue;
              const u = ((t[5] - t[8]) * (x - t[6]) + (t[6] - t[3]) * (z - t[8])) / d,
                v = ((t[8] - t[2]) * (x - t[6]) + (t[0] - t[6]) * (z - t[8])) / d,
                w = 1 - u - v;
              if (Math.min(u, v, w) > -1e-4) y = Math.max(y, u * t[1] + v * t[4] + w * t[7]);
            }
            return y;
          },
          p = game.skiff.pos.clone(),
          bad = [];
        for (const q of st.squares) add(q.o);
        for (const q of st.parts) if (q.o.material === st.rock && !q.o.isInstancedMesh && q.o.geometry.attributes.aCut) add(q.o);
        for (let s = -1500; s < 8700; s += 18)
          for (const k of [-1, 1]) {
            const c = { ...L.at(s) };
            if (c.run <= c.h) continue;
            for (let e = 6, was = null; e < 230; e += 1.5) {
              L.place(s, k * (c.w + c.run + e), 0, p);
              if (!g.clear(p.x, p.z, 30)) {
                was = null;
                continue;
              }
              const y = top(p.x, p.z);
              if (y < -1e8 || (was !== null && Math.abs(y - was) > 6)) {
                bad.push(`${s} ${k * e | 0} ${(y - was).toFixed(1)}`);
                break;
              }
              was = y;
            }
          }
        return bad;
      });
      check(!ledges.length, `no cliffs or holes in the sand beside the course ${ledges.slice(0, 5)}`);

      const lost = await page.evaluate(() => {
        const g = game.sand.gorge,
          m = g.main,
          p = game.skiff.pos.clone(),
          bad = [];
        for (let s = -1400; s < 9400; s += 20) {
          const c = { ...m.at(s) };
          if (c.run <= c.h) continue;
          for (const k of [-1, 1])
            for (let q = 0; q <= 1; q += 0.25) {
              const a = k * q * (c.w + c.run + g.open(s, k));
              m.place(s, a, 0, p);
              const off = m.along(p.x, p.z, s - 1.5) - s;
              if (Math.abs(off) > 2) bad.push(`${s} ${a | 0} ${off.toFixed(1)}`);
            }
        }
        return bad;
      });
      check(!lost.length, `it is known how far along a ship is, however wide it flies ${lost.slice(0, 5)}`);

      // the first stretch: through the sun rings, as high as it goes, and wide on either side
      const ways = await page.evaluate(() => {
        const fly = (a0, h, rings) => {
          game.goSand(true);
          const S = game.sand,
            g = S.gorge,
            k = game.skiff,
            p = k.pos;
          for (let i = 0; i < 400 && S.state !== 'race'; i++) game.tick(1 / 60);
          for (const r of S.raiders.list) r.mark.alive = false;
          const y = g.at(120).yaw;
          g.jump(120);
          S.was = 120;
          g.place(120, Math.sign(a0) * 60, 0, p);
          k.reset(p.x, p.z, y);
          p.y = k.mark.y = g.at(120).y + Math.min(h, 45);
          k.vel.set(-Math.sin(y) * 70, 0, -Math.cos(y) * 70);
          let n = 0,
            up = 0;
          for (; n < 60 * 40 && g.s < 1400; n++) {
            let a = a0,
              b = h;
            const d = rings && S.darts.filter(d => !d.d.free && d.d.lane === g.main && !d.been && d.d.s > g.s + 4).sort((p, q) => p.d.s - q.d.s)[0];
            if (d && d.d.s - g.s < 140) ({ a, b } = d.d);
            game.rig.yaw = game.inp.yaw = g.at(g.s + 20).yaw - Math.max(-0.7, Math.min(0.7, (a - g.a) * 0.02));
            game.rig.pitch = game.inp.pitch = Math.max(-0.35, Math.min(0.35, (b - g.b) * 0.02));
            game.keys.add('KeyW');
            game.tick(1 / 60);
            up = Math.max(up, g.b);
          }
          game.keys.clear();
          return { t: Math.round(n / 6) / 10, up: Math.round(up) };
        };
        return { rings: fly(0, 11, true), over: fly(0, 185), left: fly(-300, 185), right: fly(300, 185) };
      });
      check(ways.over.up > 150 && Math.min(ways.over.t, ways.left.t, ways.right.t) > ways.rings.t * 1.3, `there is a high sky, and neither over nor round is a way to win ${JSON.stringify(ways)}`);

      // what is hidden behind the start
      const hid = await page.evaluate(() => {
        game.toTitle();
        game.goSand();
        const s = game.sand,
          g = s.gorge,
          k = game.skiff,
          h = g.hulk,
          { toast } = game.hud,
          said = [];
        game.hud.toast = (text, ms) => (said.push(text), toast(text, ms));
        s.sting.roam = () => {};
        const before = [s.raiders.many, s.secrets.gilt];
        // the mirror on the old ship's tail flashes at whoever comes toward it, and at nobody else
        const flashes = way => {
          let n = 0,
            was = false;
          s.secrets.reset(false);
          for (let i = 0; i < 60 * 9; i++) {
            const d = s.secrets.mirror.position.clone().sub(k.pos).setY(0).normalize();
            if (i % 180 === 0) set(-600, 0, 20, Math.PI);
            k.vel.copy(d).multiplyScalar(45 * way);
            game.tick(1 / 60);
            const on = s.secrets.glint.visible;
            if (on && !was) n++;
            was = on;
          }
          return n;
        };
        const glints = [flashes(1), flashes(-1)];
        // a shot that isn't a bolt wakes him too
        s.secrets.reset(false);
        set(-1240, 34, 30, Math.PI);
        go(1);
        s.secrets.hear(s.secrets.heart);
        go(1);
        const heard = s.secrets.woke >= 0;
        s.secrets.reset(false);
        set(-1290, 34, 9, Math.PI);
        go(60 * 6, () => {
          set(-1296, 34, 9, Math.PI);
          return s.raiders.woken;
        });
        const woken = s.raiders.woken;
        // through the old hull from its open end
        const n = Math.sin(h.yaw),
          c = Math.cos(h.yaw);
        g.jump(h.s - 75);
        k.pos.set(h.x + 75 * n, h.y + 9, h.z + 75 * c);
        k.yaw = game.rig.yaw = game.inp.yaw = h.yaw;
        k.vel.set(-n * 50, 0, -c * 50);
        go(200, () => s.secrets.gilt);
        const gilt = s.secrets.gilt && k.golden;
        game.goSand(true);
        const kept = s.secrets.gilt && k.golden && s.raiders.many === 4;
        go(220);
        const sign = s.sign();
        game.hud.toast = toast;
        game.toTitle();
        game.goSand();
        return { found: game.progress.won.found.join(), said: said.filter(t => /woke|five|gold\b(?! ring)/i.test(t)), before, glints, heard, woken, gilt, kept, sign, after: [s.raiders.many, s.secrets.gilt, k.golden] };
      });
      check(hid.before[0] === 3 && !hid.before[1] && hid.woken, `flying low over the camp wakes the one who sleeps there ${JSON.stringify(hid)}`);
      check(hid.glints[0] >= 2 && hid.glints[0] <= 4 && !hid.glints[1], `the old ship's mirror flashes now and then as you fly toward it, and never as you leave (${hid.glints})`);
      check(hid.heard, 'a shot with no bolt near the camp wakes him as well');
      check(hid.gilt, 'flying through the old hull turns the trail to gold');
      check(/sleeper/.test(hid.found) && /racer/.test(hid.found), 'both count as found ' + hid.found);
      check(!hid.said.length, 'neither brings up a message ' + JSON.stringify(hid.said));
      check(hid.kept && / of 5$/.test(hid.sign), `both last from race to race ${hid.sign}`);
      check(hid.after[0] === 4 && !hid.after[1] && !hid.after[2], `coming in anew he is still up, and the gold is to be found again ${hid.after}`);

      // the one who overslept, once he is up: to the line by himself, whatever the ship does, through the old hull and into nothing else
      const trip = await page.evaluate(() => {
        game.toTitle();
        delete game.progress.won.racer; // the save knows him by now, and he has to be asleep
        game.goSand();
        const s = game.sand,
          g = s.gorge,
          h = g.hulk,
          k = game.skiff,
          R = s.raiders,
          him = R.late,
          line = 34 + 22,
          out = { early: R.gilt, through: 0, stuck: 0, back: 0, t: 0 },
          at = k.pos.clone(),
          stay = () => set(-1296, 34, 9, Math.PI);
        s.sting.roam = () => {};
        stay();
        go(60 * 6, () => (stay(), R.woken));
        for (let was = him.s; him.s < line - 0.5 && out.t < 60 * 30; out.t++, was = him.s) {
          stay();
          game.tick(1 / 60);
          at.copy(him.mark.pos);
          if (him.s < was) out.back++;
          const u = (at.x - h.x) * Math.sin(h.yaw) + (at.z - h.z) * Math.cos(h.yaw),
            v = (at.x - h.x) * Math.cos(h.yaw) - (at.z - h.z) * Math.sin(h.yaw);
          if (Math.abs(u) < h.half) out.through = Math.max(out.through, Math.hypot(v, at.y - h.y) / h.r(u));
          g.jump(him.s);
          if (g.solid(at.x, at.y - 2, at.z) || g.blocks.some(q => q.top > at.y - 2 && Math.hypot(q.x - at.x, q.z - at.z) < q.r + 5)) out.stuck++;
        }
        out.t = Math.round(out.t / 60);
        out.gold = R.gilt && R.ribbons.every(o => o.mesh.visible);
        out.own = s.secrets.gilt || k.golden;
        go(120, () => (stay(), false));
        out.waits = Math.abs(him.s - line) < 1 && s.state === 'roam';
        // he has lit the hull, and it is still there to be flown through
        g.jump(h.s - 75);
        k.pos.set(h.x + 75 * Math.sin(h.yaw), h.y + 9, h.z + 75 * Math.cos(h.yaw));
        k.yaw = game.rig.yaw = game.inp.yaw = h.yaw;
        k.vel.set(-Math.sin(h.yaw) * 50, 0, -Math.cos(h.yaw) * 50);
        go(200, () => s.secrets.gilt);
        out.mine = s.secrets.gilt && k.golden;
        game.goSand(true);
        out.keeps = R.gilt && R.many === 4;
        game.toTitle();
        game.goSand();
        out.anew = !R.woken || !R.gilt || s.secrets.gilt; // up and gold himself, and the ship plain again
        return out;
      });
      check(trip.waits && !trip.back && trip.t > 8 && trip.t < 25, `once awake he goes straight to the line and waits there ${JSON.stringify(trip)}`);
      check(trip.through && trip.through < 0.75 && !trip.stuck, 'through the middle of the old hull, and through no rock');
      check(!trip.early && trip.gold && trip.keeps && !trip.own && trip.mine && !trip.anew, 'which turns his trail to gold for the races as well, and leaves the ship to do it for itself');

      // the crystals past the finish
      const rose = await page.evaluate(() => {
        game.goSand(true);
        go(200);
        const s = game.sand,
          g = s.gorge,
          h = s.hold,
          early = h.marks.some(m => m.alive);
        s.gale.gone = 1;
        set(8640, 0, 14);
        go(60 * 4, () => s.state === 'done');
        go(60 * 14, () => s.rest < 0); // the others come in
        go(30);
        const at = [s.state, h.left, s.sign()],
          seen = [];
        for (const [i, place, a] of [
          [0, 8965, -112],
          [1, 9100, 116],
          [2, 9275, 0],
        ]) {
          const r = h.roses[i],
            { kind, guards } = Object.values(s.guards.bands).find(q => q.post === r.post);
          let up = 0;
          for (let j = 0; j < 60 * 5; j++) {
            set(place - 60, a, 16);
            go(1);
            up = Math.max(up, guards.filter(o => o.mark.alive).length);
          }
          const shut = !r.mark.alive,
            soft = guards[0].mark.hp;
          s.strike(guards[0].mark, 0.5, game);
          const turned = guards[0].mark.hp > soft - 0.4;
          for (const o of guards) if (o.mark.alive) for (let n = 0; n < 60 && o.mark.alive; n++) s.strike(o.mark, 2, game);
          go(60 * 2);
          const open = r.mark.alive;
          if (open) s.strike(r.mark, 99, game);
          go(20);
          seen.push({ kind, up, shut, turned, open, left: h.left });
        }
        go(60);
        const here = g.s;
        go(60);
        const next = [s.state, s.boss.mode, g.s - here];
        game.goSand(true);
        const back = [h.left, s.boss.mode];
        return { early, at, seen, next, back };
      });
      check(!rose.early && rose.at[0] === 'done' && rose.at[1] === 3 && /3 left$/.test(rose.at[2]), `past the finish the line says how many crystals are left ${rose.at}`);
      check(rose.seen.every((q, i) => q.up >= 3 && q.open && q.left === 2 - i) && new Set(rose.seen.map(q => q.kind)).size === 3, `each has its own kind of guard, and can be broken ${JSON.stringify(rose.seen)}`);
      check(rose.seen[2].shut && !rose.seen[0].shut, 'the last one is safe in its storm until its guards are down');
      check(rose.next[0] === 'chase' && rose.next[1] !== 'gone' && Math.abs(rose.next[2]) < 200, `once all are broken the scorpion comes up, and nobody is taken anywhere ${rose.next}`);
      check(rose.back[0] === 3 && rose.back[1] === 'gone', 'and they are back for the next race');
      check(!errors.length, `no errors out in the open ${errors.slice(0, 2)}`);
      await context.close();
    })(),
  ]);
};
