/* What the race over the desert asks of you, and what it leaves alone: that only first place goes on, that the ship can be lost, that the
   raiders fly a race of their own whatever you do, that nothing leans on the ship or bobs it up and down as it flies ahead, and that the giant
   gusts can be seen coming. That the course can be flown at all is in sand.mjs. */
import { check, openGame, run, shot } from './lib.mjs';

/** Hands for the page: `line` is on the grid with a ship, `off` at the start of the race, `put` a place on the course, and `fly` goes
    ahead along it for so many seconds with a hand on nothing else. */
const hands = page =>
  page.evaluate(() => {
    const merge = game.touch.merge.bind(game.touch);
    window.stick = { throttle: 0, steer: 0, keep: true };
    game.touch.merge = (i, dt) => {
      merge(i, dt);
      i.throttle = stick.throttle;
      i.steer = stick.steer;
      if (!stick.keep) return;
      const g = game.sand.gorge,
        c = g.at(g.s + 40).yaw + g.a * 0.008 - game.rig.yaw,
        d = Math.atan2(Math.sin(c), Math.cos(c));
      game.rig.yaw += Math.max(-2 * dt, Math.min(2 * dt, d * 3 * dt));
      game.inp.yaw = game.rig.yaw;
    };
    window.go = (sec, stop) => {
      let i = 0;
      for (; i < sec * 60 && !stop?.(); i++) game.tick(1 / 60);
      return i / 60;
    };
    window.line = ship => {
      Object.assign(stick, { throttle: 0, steer: 0, keep: true });
      if (ship) game.pick(ship, true);
      game.goSand(true);
    };
    window.off = ship => {
      line(ship);
      go(12, () => game.sand.state === 'race');
    };
    window.put = (s, a = 0, b = 12, turn = 0, v = 80) => {
      const g = game.sand.gorge,
        k = game.skiff,
        c = { ...g.at(s) };
      g.jump(s);
      g.place(s, a, b, k.pos);
      k.yaw = game.rig.yaw = game.inp.yaw = c.yaw + turn;
      game.rig.pitch = game.inp.pitch = 0;
      k.vel.set(-Math.sin(k.yaw) * v, 0, -Math.cos(k.yaw) * v);
    };
    /** Nobody else is out there. */
    window.alone = () => game.sand.raiders.list.forEach(r => ((r.wrecked = true), (r.root.visible = r.mark.alive = false)));
    line('interceptor');
  });

export default async ({ browser, url }) => {
  await Promise.all([
    (async () => {
      const { page, context, errors } = await openGame(browser, url, { w: 390, h: 844, phone: true, seed: 5, desert: true });
      await hands(page);

      // what a race is played by is on the screen, both ways up
      for (const [name, w, h] of [
        ['upright', 390, 844],
        ['sideways', 844, 390],
      ]) {
        await page.setViewportSize({ width: w, height: h });
        await page.evaluate(() => {
          off('interceptor');
          stick.throttle = 1;
          go(3);
          game.skiff.hull -= 12;
        });
        await run(page, 20);
        await page.waitForTimeout(300);
        const seen = await page.evaluate(() => {
          const box = id => {
            const e = document.getElementById(id),
              r = e.getBoundingClientRect();
            return e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && r.width > 8 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight;
          };
          return { clock: box('clock') && document.getElementById('clock').textContent, goal: box('goal') && document.getElementById('goal').textContent, hull: box('hull'), score: box('score') };
        });
        check(seen.hull && seen.score && /^0:0[3-9]/.test(seen.clock) && /of 4$/.test(seen.goal), `${name}, the hull, the points, the time and your place are there while you race ${JSON.stringify(seen)}`);
        await shot(page, `race-${name}`);
      }

      // the hull counts
      const dead = await page.evaluate(() => {
        off('interceptor');
        stick.throttle = 1;
        go(2);
        const k = game.skiff,
          s = game.sand;
        let hits = 0;
        while (s.state === 'race' && hits < 60) {
          k.safe = 0;
          k.damage(12, 0, 0);
          hits++;
          go(1);
        }
        const out = { hits, state: s.state, phase: game.phase, dead: k.dead };
        go(4);
        out.head = document.querySelector('#summary, #end, .summary')?.textContent.includes('Skiff lost') ?? document.body.textContent.includes('Skiff lost');
        document.getElementById('again2').click();
        go(1);
        return { ...out, again: s.state, whole: k.hull === k.st.hull && !k.dead, at: Math.round(s.gorge.s) };
      });
      check(dead.state === 'lost' && dead.phase === 'SUMMARY' && dead.dead && dead.hits > 4, `a ship that takes too much is lost ${JSON.stringify(dead)}`);
      check(dead.again === 'grid' && dead.whole && dead.at === 34, 'and flies again from the start line with all of its hull');

      // a sun ring mends a little of it
      const ring = await page.evaluate(() => {
        off('interceptor');
        alone();
        const s = game.sand,
          d = s.darts.find(d => d.d.lane === s.gorge.main && d.d.s > 300);
        game.skiff.hull = 30;
        put(d.d.s - 20, d.d.a, d.d.b);
        stick.throttle = 1;
        go(1);
        return game.skiff.hull - 30;
      });
      check(ring > 0 && ring <= 5, `a sun ring mends a little of the hull (${ring})`);

      // only the first one through goes on
      const gate = await page.evaluate(() => {
        const out = {};
        for (const [name, lead] of [
          ['first', -120],
          ['second', 60],
          ['late', 700],
        ]) {
          off('interceptor');
          const s = game.sand;
          put(8300);
          stick.throttle = 1;
          s.raiders.list.forEach((r, i) => {
            r.s = r.due = i ? 6000 : 8300 + lead;
            r.slamRest = 99;
          });
          game.skiff.damage = () => false;
          const t = go(12, () => s.state !== 'race');
          delete game.skiff.damage;
          out[name] = { state: s.state, t: +t.toFixed(1), s: Math.round(s.gorge.s), place: s.place, phase: game.phase };
          if (name !== 'late') continue;
          document.getElementById('again2').click();
          go(0.5);
          out.again = [s.state, Math.round(s.gorge.s)];
        }
        return out;
      });
      check(gate.first.state === 'done' && gate.first.phase === 'PLAYING', `whoever is first through the gate goes on ${JSON.stringify(gate.first)}`);
      check(gate.second.state === 'lost' && gate.second.phase === 'SUMMARY' && gate.second.place === 2, `whoever is second does not ${JSON.stringify(gate.second)}`);
      check(gate.late.state === 'lost' && gate.late.s < 8690 && gate.again[0] === 'grid' && gate.again[1] === 34, `with a raider through, the race is over, and starts again from the line ${JSON.stringify([gate.late, gate.again])}`);
      // the winner stands at the gate while the others come in
      const end = await page.evaluate(() => {
        const out = {};
        for (const [name, woken, at] of [
          ['close', false, [8280, 8200, 8100]],
          ['far', true, [7900, 5200, 3000]],
          ['nobody', false, null],
        ]) {
          const s = game.sand,
            R = s.raiders;
          s.secrets.reset(false);
          if (woken) {
            s.secrets.woke = 99;
            R.woken = true;
          }
          off('interceptor');
          put(8450);
          stick.throttle = 1;
          R.list.forEach((r, i) => {
            if (i < 3 && !at) r.wrecked = true;
            else if (i < 3) r.s = r.due = at[i];
            else if (woken) r.s = r.due = 8550; // far ahead, and still he may not win
            r.slamRest = 99;
          });
          go(12, () => s.state !== 'race');
          stick.keep = false;
          const place = s.place,
            v = game.skiff.speed,
            hits = [];
          let words = '',
            stood = 0,
            turn = 0;
          const t = go(15, () => {
            R.list.forEach(r => {
              if (r.i < 3 && at && r.wrecked && !hits.some(h => h.i === r.i)) hits.push({ i: r.i, t: +s.rest.toFixed(1), s: Math.round(r.s), rock: s.gorge.solid(r.mark.pos.x, r.mark.pos.y, r.mark.pos.z), last: R.late.s < r.s });
            });
            words ||= s.rest >= 0 ? s.sign() : '';
            if (s.rest > 1.5) stood = Math.max(stood, Math.abs(s.gorge.s - 8722) + Math.abs(s.gorge.a));
            turn = Math.max(turn, s.gorge.at(8700).yaw - game.rig.yaw);
            return s.rest < 0;
          });
          const sees = Math.abs(s.gorge.at(8700).yaw - game.rig.yaw),
            him = [Math.round(R.late.s), R.late.root.visible, R.late.mark.alive];
          const from = s.gorge.s;
          go(1.5);
          out[name] = { place, v: Math.round(v), t: +t.toFixed(1), hits, words, stood: +stood.toFixed(1), turn: +turn.toFixed(2), sees: +sees.toFixed(2), him, off: Math.round(s.gorge.s - from), sign: s.sign(), stays: Math.round(R.late.s) };
        }
        game.sand.secrets.reset(false);
        return out;
      });
      for (const n of ['close', 'far']) {
        const e = end[n];
        check(e.place === 1 && e.hits.length === 3 && e.hits.every(h => h.rock) && e.stood < 4 && !e.words, `${n}: the winner stops at the gate, and the others go by and into the rock ${JSON.stringify(e)}`);
        check(e.t < 8 && e.turn > 0.55 && e.sees < 0.25 && e.off > 15 && /3 left$/.test(e.sign), `${n}: it is over in ${e.t} s, the view goes to the wall and back, and the ship is let go`);
      }
      check(end.far.him.join() === `${end.far.stays},true,false` && Math.abs(end.far.stays - 8782) < 4 && end.far.hits.every(h => h.last), 'the one who overslept is last, stops short of the wall and stays there');
      check(end.nobody.t === 0 && !end.nobody.him[1], 'with nobody left there is nothing to wait for');
      check(!errors.length, `no errors ${errors.slice(0, 2)}`);
      await context.close();
    })(),
    (async () => {
      const { page, context, errors } = await openGame(browser, url, { w: 640, h: 360, seed: 5, desert: true });
      await hands(page);

      // the raiders: where they are after half a minute, whether you stand still, race, or are far ahead
      const pace = await page.evaluate(() => {
        const s = game.sand,
          slow = [99, 99, 99],
          free = [0, 0, 0],
          at = how => {
            s.raiders.match = 0.97;
            off('interceptor');
            game.skiff.damage = () => false;
            stick.throttle = how === 'still' ? 0 : 1;
            const seen = [];
            for (let i = 0; i < 6; i++) {
              if (how === 'far') put(7000 + i, 0, 12, 0, 0);
              s.raiders.list.forEach(r => (r.slamRest = 99));
              go(5, () => void s.raiders.list.slice(0, 3).forEach((r, j) => {
                if (r.s > 1070 && r.s < 1140) free[j] = Math.max(free[j], r.v);
                if (r.s > 1170 && r.s < 1260 && r.spinT < 0) slow[j] = Math.min(slow[j], r.v);
              }));
              seen.push(s.raiders.list.slice(0, 3).map(r => Math.round(r.s)));
            }
            delete game.skiff.damage;
            return seen;
          },
          a = at('still'),
          b = at('race'),
          c = at('far');
        let off_ = 0;
        a.forEach((row, i) => row.forEach((v, j) => (off_ = Math.max(off_, Math.abs(v - b[i][j]), Math.abs(v - c[i][j])))));
        return { off: off_, a: a.at(-1), b: b.at(-1), c: c.at(-1), order: [a[1], a.at(-1)], slow: slow.map((v, j) => +(v / free[j]).toFixed(2)) };
      });
      check(pace.off < 40, `the raiders fly their own race, whether you stand still, race them or are far ahead (${pace.off} m apart at most) ${JSON.stringify([pace.a, pace.b, pace.c])}`);
      check(pace.slow.every(v => v > 0.5 && v < 0.85), `a gust slows the raiders too, wherever you are (${pace.slow})`);
      check(Math.max(...pace.a) - Math.min(...pace.a) > 200, 'and each its own');

      // one that is shot down
      const spun = await page.evaluate(() => {
        const s = game.sand,
          fly = hit => {
            s.raiders.match = 0.97;
            off('interceptor');
            const r = s.raiders.list[0];
            go(9);
            put(200, 0, 12, 0, 0);
            if (hit) s.raiders.spin(r, game);
            const out = [];
            for (const t of [8, 20]) {
              go(t);
              out.push(r.s);
            }
            return out;
          },
          a = fly(false),
          b = fly(true);
        return a.map((v, i) => Math.round(v - b[i]));
      });
      check(spun[0] > 220 && spun[1] > spun[0] * 0.45, `a raider that is shot down loses a lot, and is still behind for it long after (${spun[0]} m, and ${spun[1]} m twenty seconds later)`);

      // they are as good as you were the last time
      const fair = await page.evaluate(() => {
        const s = game.sand,
          r = s.raiders,
          mean = () => {
            off('interceptor');
            put(200, 0, 12, 0, 0);
            go(30);
            return Math.round(r.list.slice(0, 3).reduce((q, o) => q + o.s, 0) / 3);
          };
        r.match = 0.97;
        const a = mean();
        r.learn(6000, 100);
        const b = mean();
        r.learn(8700, 88);
        return [a, b, mean()];
      });
      check(fair[1] < fair[0] * 0.85 && fair[2] > fair[1] * 1.2, `after a slow race they are slower the next time, and after a fast one faster (${fair})`);
      await page.evaluate(() => (game.sand.raiders.match = 0));

      // straight ahead over open sand, with no hand on up or down
      const calm = await page.evaluate(() => {
        const out = [];
        for (const [name, from, to, high] of [
          ['the first stretch', 40, 840, 10],
          ['the last one', 8150, 8640, 10],
        ]) {
          off('interceptor');
          alone();
          const s = game.sand,
            g = s.gorge,
            k = game.skiff;
          s.wastes.devils.forEach(d => (d.rest = 99));
          k.damage = () => false;
          put(from, 0, high);
          s.gust.next = 99;
          stick.throttle = 1;
          go(0.5);
          let was = k.pos.y,
            way = 0,
            turns = 0,
            tip = 0,
            low = 99;
          go(20, () => {
            const v = (k.pos.y - was) * 60;
            was = k.pos.y;
            if (Math.abs(v) > 1.5 && Math.sign(v) !== way) {
              if (way) turns++;
              way = Math.sign(v);
            }
            tip = Math.max(tip, Math.abs(game.rig.pitch));
            low = Math.min(low, g.b);
            return g.s > to;
          });
          delete k.damage;
          out.push({ name, turns, tip: +tip.toFixed(3), low: +low.toFixed(1) });
        }
        return out;
      });
      for (const c of calm) check(c.turns <= 3 && c.tip < 0.02 && c.low > 1.6, `over ${c.name} a ship that flies ahead is not bobbed up and down, nor the view tipped, and it stays out of the sand ${JSON.stringify(c)}`);

      // before the race: level, still and straight, wherever it is pointed
      const still = await page.evaluate(() => {
        game.toTitle();
        game.goSand();
        const s = game.sand,
          k = game.skiff,
          g = s.gorge;
        stick.keep = false;
        stick.throttle = 0;
        s.gust.wait = 1e9;
        let drift = 0;
        for (const [at, a] of [
          [-1300, 0],
          [-900, 200],
          [-900, -200],
          [-60, 90],
        ]) {
          put(at, a, 60, 1, 0);
          const p = k.pos.clone();
          go(4);
          drift = Math.max(drift, p.distanceTo(k.pos));
        }
        put(-900, 0, 60, 0.4, 0);
        stick.throttle = 1;
        go(1);
        const y = k.pos.y,
          { yaw } = k;
        let up = 0;
        go(3, () => void (up = Math.max(up, Math.abs(k.pos.y - y))));
        return { drift: +drift.toFixed(2), up: +up.toFixed(2), turn: +Math.abs(k.yaw - yaw).toFixed(3), s: Math.round(g.s) };
      });
      check(still.drift < 1.5, `no wind moves a ship that is let go, anywhere out there (${still.drift} m in four seconds)`);
      check(still.up < 0.5 && still.turn < 0.01, `and one that flies ahead goes where it is pointed ${JSON.stringify(still)}`);

      // at the ends of the desert one gust sends it back, and it never hangs there
      const ends = await page.evaluate(() => {
        const out = [];
        for (const [name, s0, turn] of [
          ['right', -900, -Math.PI / 2],
          ['left', -900, Math.PI / 2],
          ['back', -1200, Math.PI],
        ]) {
          game.toTitle();
          game.goSand();
          const s = game.sand,
            k = game.skiff;
          stick.keep = false;
          s.gust.wait = 1e9;
          put(s0, 0, 60, turn);
          stick.throttle = 1;
          let gusts = 0,
            hang = 0,
            most = 0,
            was = 0;
          go(24, () => {
            if (s.gust.left > was + 0.1) gusts++;
            was = s.gust.left;
            hang = k.speed < 8 ? hang + 1 / 60 : 0;
            most = Math.max(most, hang);
          });
          out.push({ name, gusts, most: +most.toFixed(1), out: Math.round(Math.abs(s.gorge.a)) });
        }
        return out;
      });
      for (const e of ends) check(e.gusts >= 1 && e.gusts <= 5 && e.most < 2.5, `at the end of the desert (${e.name}) a gust turns the ship round, and it doesn't hang there ${JSON.stringify(e)}`);

      // the giant gusts: a storm that comes down the course, closes in and thins out again without a jump, and slows everybody who isn't rolling
      const gusts = await page.evaluate(() => {
        const out = [];
        for (const [ship, roll] of [
          ['interceptor', false],
          ['vanguard', false],
          ['needle', false],
          ['shard', false],
          ['interceptor', true],
        ]) {
          off(ship);
          alone();
          const s = game.sand,
            b = s.gust.big,
            k = game.skiff;
          s.gust.reset();
          s.wastes.devils.forEach(d => (d.rest = 99));
          k.damage = () => false;
          put(700, 0, 24, 0, 60);
          stick.throttle = 1;
          const gap = () => s.gust.gap(k.pos);
          go(8, () => b.t > 0);
          const seen = go(9, () => {
            if (gap() < 130) stick.keep = false; // straight ahead from here on, with its last turn behind it
            if (roll && gap() < 22) game.rollBuffer = 0.08;
            if (roll && !b.met) k.boost = 0;
            return b.met;
          });
          const p = k.pos.clone(),
            was = k.speed;
          let y = 0,
            least = 1e9,
            thick = 0,
            jump = 0,
            last = s.gust.thick;
          // how far off the way it was going
          const C = -k.vel.z / was,
            S = -k.vel.x / was;
          const inside = go(7, () => {
            y = Math.max(y, Math.abs((k.pos.x - p.x) * C - (k.pos.z - p.z) * S));
            least = Math.min(least, k.speed);
            jump = Math.max(jump, Math.abs(s.gust.thick - last));
            last = s.gust.thick;
            thick = Math.max(thick, last);
            return b.out;
          });
          let after = 0; // the best of it: with nobody at the helm it may meet a rock out there
          go(1.5, () => void (after = Math.max(after, k.speed)));
          delete k.damage;
          out.push({ ship, roll, seen: +seen.toFixed(1), inside: +inside.toFixed(1), thick: +thick.toFixed(2), jump: +jump.toFixed(3), was: Math.round(was), least: Math.round(least), cruise: Math.round(k.st.cruise), after: Math.round(after), aside: Math.round(y), boost: +(k.boost / k.st.cell).toFixed(2) });
        }
        return out;
      });
      for (const q of gusts.filter(q => !q.roll)) {
        check(q.seen > 2.8 && q.inside > 2 && q.inside < 4.5 && q.jump < 0.04 && q.thick > 0.9 && q.aside < 5, `a giant gust can be seen coming for seconds, and comes and goes without a jump ${JSON.stringify(q)}`);
        check(q.least < q.was * 0.75 && q.least > q.was * 0.45 && q.after > q.was * 0.9, `it slows the ship, and lets go again (${q.ship})`);
      }
      const rolled = gusts.find(q => q.roll);
      // the roll itself is quicker than flying, by more or less depending on when it comes, so what counts is that it never falls below its usual speed
      check(rolled.least > Math.min(rolled.was, rolled.cruise) * 0.85 && rolled.boost > 0.7, `whoever rolls into it goes through and comes out with boost ${JSON.stringify(rolled)}`);

      // the first shortcut: whichever way a ship is pointed, no column in there holds it
      const held = await page.evaluate(() => {
        off('interceptor');
        alone();
        const { gorge: g } = game.sand,
          k = game.skiff,
          L = g.ways[0],
          out = [];
        k.damage = () => false;
        Object.assign(stick, { throttle: 1, keep: false });
        for (const s of [150, 222, 294, 402, 438, 510])
          for (const side of [-1, 1])
            for (const turn of [0.3, 0.7]) {
              const { yaw } = L.at(s);
              g.jump(s, L);
              L.place(s, side * 8, 9, k.pos);
              k.yaw = game.rig.yaw = game.inp.yaw = yaw - side * turn;
              game.rig.pitch = game.inp.pitch = 0;
              k.vel.set(-Math.sin(k.yaw) * 60, 0, -Math.cos(k.yaw) * 60);
              go(1);
              const p = k.pos.clone();
              go(0.75);
              if (p.distanceTo(k.pos) < 8) out.push([s, side, turn, +p.distanceTo(k.pos).toFixed(1)]);
            }
        delete k.damage;
        return out;
      });
      check(!held.length, `no column in the first shortcut holds a ship that brushes along the wall ${JSON.stringify(held)}`);

      // and nothing stands in a sun ring, or right in front of one or behind it, but the walls that a ring leads through
      const shut = await page.evaluate(() => {
        off('interceptor');
        const { gorge: g } = game.sand,
          p = game.skiff.pos.clone(),
          out = [];
        for (const { lane, s, a, b } of g.darts) {
          if (lane.barriers.some(w => Math.abs(w.s - s) < 24)) continue;
          g.jump(s, lane);
          for (const on of [-8, -4, 0, 4, 8])
            for (let i = 0; i < 9; i++) {
              const r = i ? 6 : 0,
                y = b + Math.sin((i * Math.PI) / 4) * r;
              if (y > 1 && g.solid(...lane.place(s + on, a + Math.cos((i * Math.PI) / 4) * r, y, p).toArray())) out.push([Math.round(s), on, i]);
            }
        }
        return out;
      });
      check(!shut.length, `nothing stands in a sun ring ${JSON.stringify(shut.slice(0, 5))}`);

      // a thumb that steers slides off to the side of its ring
      const thumb = await page.evaluate(() => {
        const speed = (throttle, steer) => {
          off('interceptor');
          alone();
          game.sand.gust.next = 99;
          put(7560, 0, 12);
          Object.assign(stick, { throttle, steer });
          stick.keep = true;
          game.skiff.damage = () => false;
          put(200, 0, 60);
          go(5);
          delete game.skiff.damage;
          return game.skiff.speed;
        };
        return [speed(1, 0), speed(0.5, 0)].map(Math.round);
      });
      check(thumb[1] > thumb[0] * 0.85, `with the stick half way the ship still races (${thumb[1]} of ${thumb[0]})`);
      check(!errors.length, `no errors ${errors.slice(0, 2)}`);
      await context.close();
    })(),
  ]);
};
