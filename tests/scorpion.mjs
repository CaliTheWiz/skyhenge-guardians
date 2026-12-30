/* The Void Scorpion, past the race: that its tail strikes at whoever is near the void's crystals, that it runs once they are gone and can be
   chased and shot, that its den shuts behind you, that it can only be hurt when one of its attacks has gone wrong, that all of its attacks can
   hurt, that being knocked out costs little, that starting over goes to the right place, that nothing overlaps on a phone in the fight,
   and that the race's rings and bomb charges can be had. */
import { check, openGame } from './lib.mjs';

const tools = page =>
  page.evaluate(() => {
    game.draw = () => {};
    window.push = { throttle: 0, steer: 0, fire: false };
    window.said = [];
    const { toast } = game.hud;
    game.hud.toast = (text, ms) => (said.push(text), toast(text, ms));
    const merge = game.touch.merge.bind(game.touch);
    game.touch.merge = (i, dt) => {
      merge(i, dt);
      Object.assign(i, push);
    };
    window.go = (n, f) => {
      let i = 0;
      for (; i < n && !f?.(); i++) game.tick(1 / 60);
      return i;
    };
    /** Puts the ship somewhere in the den, as seen from the scorpion, looking at it. */
    window.stand = (r, turn, high) => {
      const b = game.sand.boss,
        k = game.skiff,
        a = b.yaw + turn;
      k.pos.set(b.pos.x + Math.sin(a) * r, game.sand.gorge.den.y + high, b.pos.z + Math.cos(a) * r);
      k.vel.set(0, 0, 0);
      k.yaw = game.rig.yaw = game.inp.yaw = Math.atan2(k.pos.x - b.pos.x, k.pos.z - b.pos.z);
    };
    /** Straight into the fight. */
    window.den = () => {
      game.goSand(true, true);
      const s = game.sand;
      s.boss.wake = () => {};
      s.state = 'chase';
      s.gorge.last = 1e9;
      s.gorge.jump(s.gorge.long - 1);
      s.gorge.den.put(-80, 30, 0, game.skiff.pos);
      s.boss.corner();
      go(60 * 12, () => s.boss.mode === 'fight');
      delete s.boss.wake;
    };
  });

export default async ({ browser, url }) => {
  await Promise.all([
    (async () => {
      const { page, context, errors } = await openGame(browser, url, { w: 640, h: 360, seed: 5, desert: true });
      await tools(page);
      const race = await page.evaluate(() => {
        const s = game.goSand(true) ?? game.sand,
          g = s.gorge,
          k = game.skiff,
          out = { near: 0, far: 0, bombs: 0, back: 0, blocked: 0 };
        go(300, () => s.state === 'race');
        const by = (q, off) => {
          g.jump(q.s - 8);
          g.a = q.a + off;
          g.place(q.s - 8, q.a + off, q.b, k.pos);
          k.yaw = game.rig.yaw = game.inp.yaw = g.at(q.s).yaw;
          k.vel.set(-Math.sin(k.yaw) * 60, 0, -Math.cos(k.yaw) * 60);
          go(14);
        };
        const some = s.darts.filter(d => !d.d.free && d.d.lane === g.main && d.d.s > 200 && d.d.s < 1300 && !g.main.barriers.some(w => Math.abs(w.s - d.d.s) < 30));
        some.forEach((d, i) => {
          s.chain = 0;
          by(d.d, i % 2 ? 9 : 17);
          out[i % 2 ? 'near' : 'far'] += s.chain;
        });
        out.rings = some.length;
        game.charges = 0;
        g.last = 1e9;
        for (const r of s.raiders.list) r.wrecked = true; // nobody to wait for at the gate
        for (const q of g.bombs) {
          if (q.lane.pillars.some(p => Math.abs(p.s - q.s) < p.r + 10 && Math.abs(p.a - q.a) < p.r + 3)) out.blocked++;
          if (q.lane !== g.main) continue;
          by(q, 5);
          out.bombs += game.charges;
          game.charges = 0;
        }
        out.all = g.bombs.length;
        game.goSand(true);
        out.back = game.bay.charges.filter(c => c.dry && !c.away).length;
        game.toTitle();
        out.left = game.bay.charges.filter(c => c.dry && c.gem.visible).length;
        return out;
      });
      check(race.near >= Math.floor(race.rings / 2) && !race.far, `a ring counts from its edge inward, and not from well outside it ${JSON.stringify(race)}`);
      check(race.bombs === race.all - 2 && !race.blocked && race.back === race.all + 1 && !race.left, 'the bomb charges can be picked up, are back for the next race, and stay in the desert');

      const tail = await page.evaluate(() => {
        game.goSand(true);
        const s = game.sand,
          g = s.gorge,
          k = game.skiff,
          j = s.sting.jab,
          r = s.hold.roses[0];
        s.state = 'done';
        g.held = g.barred = false;
        const at = r.at.clone(),
          wait = (dx, dz, n) => {
            let jabs = 0,
              was = -1,
              least = 1e9;
            for (let i = 0; i < n; i++) {
              if (i % 4 === 0 && was < 0) {
                g.jump(8965);
                k.pos.set(at.x + dx, at.y + 18, at.z + dz);
                k.vel.set(0, 0, 0);
              }
              go(1);
              if (j.t >= 0 && was < 0) jabs++;
              if (j.t >= 0) least = Math.min(least, Math.hypot(s.sting.barb.position.x - k.pos.x, s.sting.barb.position.z - k.pos.z));
              was = j.t;
            }
            return { jabs, least: Math.round(least) };
          };
        const near = wait(50, 30, 60 * 24);
        s.hold.clear();
        go(60 * 4);
        return { near, whole: k.hull > 0 && !k.dead };
      });
      check(tail.near.jabs >= 2 && tail.near.jabs <= 5 && tail.near.least < 12 && tail.whole, `near a void crystal the tail comes up now and then and strikes where you are ${JSON.stringify(tail)}`);

      const chase = await page.evaluate(() => {
        game.goSand(true, true);
        const s = game.sand,
          g = s.gorge,
          b = s.boss,
          k = game.skiff,
          out = { modes: [], gap: [], arms: [[], []], head: [], knees: 0 };
        const follow = () => {
          if (b.mode === 'run') {
            if (Math.round(b.t * 60) % 120 === 0) out.gap.push(Math.round(s.squall.gap));
            b.claws.forEach((c, i) => out.arms[i].push(c.wrist.z));
            out.head.push(b.neck.rotation.y);
            out.knees += +b.thighs.visible;
          }
          if (b.mode !== out.modes.at(-1)) out.modes.push(b.mode);
          if (b.mode === 'wait' || b.mode === 'rise' || b.mode === 'fight') return;
          const at = Math.min(b.s - 50, g.long - 1);
          if (at > g.s) {
            g.jump(at);
            g.place(at, b.a * 0.6, 20, k.pos);
          }
        };
        const until = (n, f) => {
          let i = 0;
          for (; i < n && !f(); i++) {
            follow();
            go(1);
          }
          return i;
        };
        until(60 * 8, () => b.mode === 'run' && b.t > 1);
        out.from = g.s;
        out.open = b.ripe;
        // one after another they come up, all the way to its den, and each is broken as soon as it can be
        out.at = [];
        until(60 * 90, () => {
          for (const o of b.shards.slice(1)) {
            if (!o.mark.alive) continue;
            out.at.push(b.s | 0);
            for (let i = 0; i < 60 && o.mark.alive; i++) s.strike(o.mark, 2, game);
          }
          return b.left === 1;
        });
        out.left = b.left;
        out.sign = s.sign();
        // whoever leaves one on it finds it going round under the floor of its den
        until(60 * 60, () => b.mode === 'ring');
        out.ring = b.mode;
        g.jump(g.long - 1);
        g.den.put(-90, 30, 0, k.pos);
        go(30);
        out.inside = g.inside;
        go(5);
        s.strike(b.shards[0].mark, 99, game);
        until(60 * 20, () => b.mode === 'fight');
        go(60);
        out.state = s.state;
        out.shut = g.den.shut;
        out.bar = document.getElementById('boss').classList.contains('on');
        // the sand in the way out stands over the top of it, everywhere from one side to the other, and goes on past both
        const den = g.den;
        out.lowest = 1e9;
        for (let a = -den.gap.w - 4; a <= den.gap.w + 4; a++) {
          const on = Math.sqrt(den.r ** 2 - a * a) - 1;
          den.put(a, 0, -on, k.mark);
          out.lowest = Math.min(out.lowest, k.mark.y - den.y - den.gap.h);
        }
        out.lowest = +out.lowest.toFixed(1);
        out.under = -1e9;
        // there is no way out while it lives
        for (let i = 0; i < 240; i++) {
          const y = Math.atan2(k.pos.x - g.at(g.long - 60).x, k.pos.z - g.at(g.long - 60).z);
          k.vel.set(-Math.sin(y) * 90, 0, -Math.cos(y) * 90);
          k.hull = k.st.hull;
          go(1);
          out.under = Math.max(out.under, den.floor(k.pos.x, k.pos.z) - k.pos.y);
        }
        // each ring in there mends the hull, and comes back. The ship may have been through one on its way to the door just now
        out.met = s.springs.map(o => +o.t.toFixed(1));
        out.mend = [];
        for (const o of s.springs) for (let i = 0; i < 2; i++) {
          if (!i) o.t = -1;
          k.hull = k.st.hull * 0.2;
          k.pos.copy(o.stone.position);
          go(1);
          const once = k.hull / k.st.hull;
          go(1);
          out.mend.push(+once.toFixed(2), +(k.hull / k.st.hull).toFixed(2));
          for (let n = 0; n < 60 * 13; n++) {
            g.den.put(0, 40, -140, k.pos);
            k.safe = 1;
            go(1);
          }
        }
        out.far = Math.round(g.den.far(k.pos.x, k.pos.z));
        out.r = g.den.r;
        // one low and one high: over the reach of the claws, and with all of it clear of the roof
        out.high = s.springs.map(o => Math.round(o.stone.position.y - g.den.floor(o.stone.position.x, o.stone.position.z)));
        out.room = Math.min(...s.springs.map(o => g.den.top(o.stone.position.x, o.stone.position.z) - o.stone.position.y));
        out.sand = [s.squall.drift.visible && s.squall.drift.scale.y === 1 && s.squall.door.visible, s.squall.ring.visible, s.squall.wall.visible];
        const span = l => Math.round((Math.max(...l) - Math.min(...l)) * 10) / 10,
          [l, r] = out.arms;
        // the two arms take turns: when one is in front the other is behind
        out.turns = l.reduce((n, z, i) => n + +(z > 28 !== r[i] > 28), 0) / l.length;
        out.arms = [span(l), span(r)];
        out.head = span(out.head);
        out.gap = [out.gap[0], out.gap.at(-1)];
        // a ship that stops is carried on by the storm
        const kept = { arms: out.arms, head: out.head, gap: out.gap };
        Object.assign(out, { arms: [[], []], head: [], gap: [] });
        game.goSand(true, true);
        s.hold.clear();
        until(60 * 40, () => g.s > 10900);
        const from = g.s;
        for (let i = 0; i < 60 * 14; i++) go(1);
        out.blown = Math.round(g.s - from);
        Object.assign(out, kept);
        return out;
      });
      check(chase.open === 1 && chase.left === 1 && /1 left$/.test(chase.sign) && chase.at.at(-1) - chase.at[0] > 1200 && chase.at.every((q, i, l) => !i || q - l[i - 1] > 300), `the scorpion runs, and the crystals on its back come up one by one along the way ${JSON.stringify(chase)}`);
      check(chase.ring === 'ring' && chase.inside && chase.state === 'fight' && chase.bar, 'with the last of them gone it comes up in its den and fights');
      check(chase.mend.length === 8 && chase.mend.every(q => q > 0.4 && q < 0.6), `each ring in there mends the hull, once, and is back after a while ${chase.mend}`);
      check(chase.high[0] < 40 && chase.high[1] > 70 && chase.room > 18, `one of them is low and one high up under the roof ${JSON.stringify([chase.high, chase.room])}`);
      check(chase.shut === 1 && chase.far < chase.r + 2, 'and there is no way out');
      check(chase.lowest > 2 && chase.under < 0, `the sand in it leaves no gap, and nobody gets into it ${[chase.lowest, chase.under.toFixed(1)]}`);
      check(chase.gap[0] > 300 && chase.gap[1] < 150 && chase.blown > 150, `a storm comes up behind the chase and carries on whoever stops ${JSON.stringify([chase.gap, chase.blown])}`);
      check(chase.sand[0] && chase.sand[1] && !chase.sand[2], `and it fills the way out of the den ${chase.sand}`);
      check(Math.min(...chase.arms) > 35 && chase.turns > 0.6 && chase.head > 0.2 && chase.knees, `it drags itself along arm over arm ${JSON.stringify([chase.arms, chase.turns, chase.head])}`);
      const told = await page.evaluate(() => said);
      check(!told.length, `and no message says what to do ${told}`);
      check(!errors.length, `no errors on the way ${errors.slice(0, 2)}`);
      await context.close();
    })(),
    (async () => {
      const { page, context, errors } = await openGame(browser, url, { w: 640, h: 360, seed: 5, desert: true });
      await tools(page);
      const fight = await page.evaluate(() => {
        den();
        const s = game.sand,
          b = s.boss,
          k = game.skiff,
          out = { calm: 0, hits: {} };
        const spared = () => {
          k.hull = k.st.hull;
          k.safe = 0;
        };
        // walking about, nothing on it can be hurt
        b.restT = 99;
        for (let i = 0; i < 90; i++) {
          stand(80, 0.3, 26);
          go(1);
          out.calm += +b.bare;
        }
        // every attack catches whoever stays where they are
        const hit = (move, r, turn, high, n) => {
          b.reset();
          b.corner();
          s.state = 'fight';
          b.turnTo('fight');
          b.root.visible = true;
          b.depth = 0;
          b.plant();
          b.restT = 99;
          spared();
          stand(r, turn, high);
          go(20, () => (stand(r, turn, high), false));
          b.go(move);
          b.side = turn > 0 ? 0 : 1;
          k.hull = k.st.hull;
          const at = k.pos.clone();
          for (let i = 0; i < n && k.hull === k.st.hull; i++) {
            k.safe = 0;
            k.pos.copy(at);
            k.vel.set(0, 0, 0);
            go(1);
          }
          out.hits[move] = Math.round(k.st.hull - k.hull);
        };
        hit('claw', 46, 0.5, 24, 90);
        hit('stab', 70, 0.1, 24, 110);
        hit('spray', 80, 0.1, 30, 200);
        hit('charge', 80, 0, 16, 200);
        hit('stomp', 50, 0.6, 10, 140);
        // and one that has left gets away from it
        const slip = move => {
          b.restT = 99;
          b.go('walk');
          b.restT = 99;
          stand(56, 0.4, 24);
          go(30);
          k.hull = k.st.hull;
          k.safe = 0;
          b.go(move);
          for (let i = 0; i < 80; i++) {
            stand(56, 0.4 + Math.max(0, i - 40) * 0.035, 24);
            go(1);
          }
          return k.st.hull - k.hull;
        };
        out.slip = [slip('claw'), slip('stab')];
        // standing about it is never still: its weight, its head, its feet
        b.go('walk');
        b.restT = 99;
        const seen = { x: [], neck: [], sting: [], feet: 0 };
        for (let i = 0; i < 300; i++) {
          stand(80, 0.3, 26);
          go(1);
          seen.x.push(b.trunk.position.x);
          seen.neck.push(b.neck.rotation.y);
          seen.sting.push(b.barb.position.x);
          seen.feet += +b.feet.some(f => f.t < 1);
        }
        out.alive = ['x', 'neck', 'sting'].map(q => +(Math.max(...seen[q]) - Math.min(...seen[q])).toFixed(2)).concat(seen.feet);
        // the quick ones before the great ones: they come back, open nothing, and miss whoever is moving
        const quick = (move, mt, ships = [0, 1], sway = 0) => {
          const at = [];
          for (const fly of ships) {
            b.go('walk');
            b.restT = 99;
            stand(54, 0.3, 24);
            go(20);
            spared();
            b.go(move);
            b.mt = mt;
            b.side = 0;
            stand(54, fly ? -0.5 : 0.3, 24);
            if (fly) k.yaw = b.yaw - 0.5 + 1.2;
            // one place in the den, and not one place beside the scorpion, which turns
            const spot = k.pos.clone();
            let bare = 0;
            for (let i = 0; b.move === move && b.mt < -0.02 && i < 200; i++) {
              if (fly) k.vel.set(Math.cos(b.yaw - 0.2) * 62, 0, -Math.sin(b.yaw - 0.2) * 62);
              else (k.pos.copy(spot), k.vel.set(0, 0, 0));
              if (sway) b.give.wx[0] = b.give.wz[0] = sway;
              k.safe = 0;
              go(1);
              bare += +b.bare;
            }
            at.push(Math.round(k.st.hull - k.hull), bare);
          }
          return at;
        };
        out.quick = [quick('claw', -0.9), quick('stab', -1.12)];
        // the sting finds a ship that hangs still, whichever way its tail sways just then
        out.sure = [-9, 0, 9].map(sway => quick('stab', -1.12, [0], sway)[0]);
        // the parts of it in turn
        den();
        const open = f => {
          let n = 0;
          b.go('walk');
          b.restT = 0;
          for (; n < 60 * 40 && !f(); n++) {
            spared();
            stand(Math.min(78, 40 + n * 0.02), 0.2, 30);
            go(1);
          }
          return n < 60 * 40;
        };
        for (const c of b.claws) {
          const ok = open(() => c.mark.alive);
          (out.claws ??= []).push(ok && !b.heart.mark.alive && !b.bulb.mark.alive);
          s.strike(c.mark, 99, game);
        }
        out.sting = open(() => b.bulb.mark.alive) && !b.heart.mark.alive;
        s.strike(b.bulb.mark, 999, game);
        out.walk = b.heart.mark.alive;
        let rocks = 0;
        out.heart = open(() => {
          rocks = Math.max(rocks, b.rubble.rocks.filter(o => o.state !== 'none' && !o.thrown).length);
          return b.heart.mark.alive;
        });
        out.dazed = b.move;
        go(60);
        out.rocks = Math.max(rocks, b.rubble.rocks.filter(o => o.state !== 'none').length);
        // knocked out: back at the side of the den, with what is broken still broken
        k.safe = 0;
        k.damage(9999, 1, 0);
        go(20);
        out.out = [k.dead, game.state];
        go(60 * 3);
        out.back = [k.dead, b.parts, k.hull === k.st.hull, s.state, Math.round(s.gorge.den.far(k.pos.x, k.pos.z)) < s.gorge.den.r];
        // starting over in the fight starts the chase, and not the race
        game.again();
        go(60 * 5);
        out.over = [s.state, b.left, s.gorge.s > 8900];
        den();
        for (const m of [...b.claws.map(c => c.mark), b.bulb.mark]) s.strike(m, 999, game);
        out.last = open(() => b.heart.mark.alive);
        s.strike(b.heart.mark, 999, game);
        go(60 * 4);
        out.won = [s.state, document.getElementById('boss').classList.contains('on'), s.sign()];
        go(60 * 12);
        out.way = s.way.open;
        game.goSand(true);
        out.race = [s.state, Math.round(s.gorge.s), s.hold.left, b.mode];
        game.toTitle();
        out.gone = [s.on, b.marks.some(m => m.alive), document.body.classList.contains('fight')];
        return out;
      });
      check(!fight.calm, 'nothing on it can be hurt while it walks about');
      check(Object.values(fight.hits).length === 5 && Object.values(fight.hits).every(n => n > 0), `all five of its attacks hurt whoever stays put ${JSON.stringify(fight.hits)}`);
      check(fight.slip.every(n => !n), `and miss whoever moves off in time ${fight.slip}`);
      check(fight.alive[0] > 2 && fight.alive[1] > 0.05 && fight.alive[2] > 6 && fight.alive[3] > 60, `it is never quite still ${fight.alive}`);
      check(fight.quick.every(q => q[0] > 0 && !q[1] && !q[2]), `it has quick blows too, which leave it covered and miss a ship that flies on ${JSON.stringify(fight.quick)}`);
      check(fight.sure.every(n => n > 0), `and the sting always finds one that hangs still ${fight.sure}`);
      check(fight.claws.every(Boolean) && fight.sting && !fight.walk && fight.heart && fight.dazed === 'dazed', `claws, then the stinger, then the heart once it has hit a wall ${JSON.stringify(fight)}`);
      check(fight.rocks >= 8, `the roof comes down when it does (${fight.rocks} rocks)`);
      check(fight.out[0] && fight.out[1] === 'PLAYING' && !fight.back[0] && fight.back[1] === 1 && fight.back[2] && fight.back[3] === 'fight' && fight.back[4], `being knocked out costs a moment and nothing that was won ${JSON.stringify([fight.out, fight.back])}`);
      check(fight.over[0] === 'chase' && fight.over[1] === 5 && fight.over[2], `starting over goes back to the chase ${fight.over}`);
      check(fight.won[0] === 'won' && !fight.won[1] && fight.way, `it can be beaten, and the way out opens ${fight.won}`);
      check(fight.race[0] === 'grid' && fight.race[1] === 34 && fight.race[2] === 3 && fight.race[3] === 'gone', `and after that there can be a new race ${fight.race}`);
      check(!fight.gone[0] && !fight.gone[1] && !fight.gone[2], 'nothing of it is left behind');
      const told = await page.evaluate(() => said.filter(t => !/^Back in the fight/.test(t)));
      check(!told.length, `and no message says how to win ${told}`);
      check(!errors.length, `no errors in the fight ${errors.slice(0, 2)}`);
      await context.close();
      // what is on the screen in the fight, on a phone
      for (const [name, w, h] of [['sideways', 844, 390], ['upright', 390, 844]]) {
        const { page, context, errors } = await openGame(browser, url, { w, h, phone: true, seed: 5, desert: true });
        await tools(page);
        await page.evaluate(() => {
          den();
          go(30);
        });
        // the bar fades in, which takes a slow machine longer
        await page.waitForFunction(() => +getComputedStyle(document.getElementById('boss')).opacity > 0.9, null, { timeout: 30000 }).catch(() => {});
        const seen = await page.evaluate(() => {
          const box = id => {
              const e = document.getElementById(id),
                r = e?.getBoundingClientRect(),
                c = e && getComputedStyle(e);
              return e && r.width && c.visibility !== 'hidden' && c.display !== 'none' && +c.opacity > 0.05 ? [r.left, r.top, r.right, r.bottom].map(Math.round) : null;
            },
            all = Object.fromEntries(['boss', 'hull', 'pause', 'btnPause', 'btnBoost', 'btnBomb', 'btnPower', 'btnFire', 'stick'].map(id => [id, box(id)]).filter(q => q[1])),
            list = Object.entries(all),
            bad = [];
          for (const [a, p] of list) {
            if (p[0] < -1 || p[1] < -1 || p[2] > innerWidth + 1 || p[3] > innerHeight + 1) bad.push(`${a} is off the screen`);
            for (const [b, q] of list) if (a < b && !(/^btn/.test(a) && /^btn/.test(b)) && p[0] < q[2] && q[0] < p[2] && p[1] < q[3] && q[1] < p[3]) bad.push(`${a} over ${b}`);
          }
          return { all, bad };
        });
        check(seen.all.boss && !seen.bad.length, `${name}: its bar and the controls have room ${JSON.stringify(seen)}`);
        check(!errors.length, `no errors ${name} ${errors.slice(0, 2)}`);
        await context.close();
      }
    })(),
    (async () => {
      const { page, context, errors } = await openGame(browser, url, { w: 640, h: 360, seed: 5, desert: true });
      await tools(page);
      // the tail against every ship: flying straight on is hit, and a boost or a Space move once the tail is up is enough to be clear of it
      const dodge = await page.evaluate(() => {
        const out = { on: {}, hit: [], near: 99, rose: {}, roseHit: [], open: {} };
        let tail = false; // the crystals' guards shoot as well, and that is not what is asked here
        const { sting } = game.goSand(true) ?? game.sand,
          defend = sting.defend.bind(sting),
          fight = () => game.sand.boss.mt;
        sting.defend = (...a) => ((tail = true), defend(...a), (tail = false));
        /** Flies straight on at cruising speed until `end`, and does `what` once `clock` says `at`. How much it was hurt, and how near the sting came. */
        const pass = (what, at, clock, end, tip) => {
          const k = game.skiff;
          let done = false,
            hurt = 0,
            near = 99;
          const real = k.damage;
          k.damage = (...a) => ((hurt += tail || clock === fight ? a[0] : 0), real.apply(k, a));
          push.throttle = 1;
          for (let i = 0; i < 240 && clock() < end; i++) {
            if (what && !done && clock() >= at) {
              done = true;
              if (what === 'boost') push.boost = true;
              else k.trick(1, game.inp);
            }
            go(1);
            if (tip()) near = Math.min(near, tip().distanceTo(k.pos));
          }
          delete k.damage;
          Object.assign(push, { throttle: 0, boost: false });
          return [hurt, near];
        };
        const line = (x, y, z, yaw) => {
          const k = game.skiff,
            v = k.st.cruise;
          k.pos.set(x, y, z);
          k.vel.set(-Math.sin(yaw) * v, 0, -Math.cos(yaw) * v);
          k.yaw = game.rig.yaw = game.inp.yaw = yaw;
          game.rig.pitch = game.inp.pitch = 0;
          k.hull = k.st.hull;
          k.boost = k.st.cell;
          k.tricks = k.st.tricks;
          k.rollCd = k.hurt = k.safe = k.phaseT = k.burst = 0;
          k.dodgeT = 99;
        };
        const WAYS = [[null, 0], ['boost', 0.5], ['boost', 1.05], ['boost', 1.1], ['roll', 0.5], ['roll', 1.05], ['roll', 1.1]];
        for (const ship of ['interceptor', 'vanguard', 'phantom', 'orrery', 'dragonfly', 'needle', 'shard']) {
          game.pick(ship, true);
          den();
          const s = game.sand,
            b = s.boss,
            k = game.skiff,
            d = s.gorge.den;
          for (const [what, at] of WAYS) {
            b.go('walk');
            b.restT = 99;
            b.pos.set(d.x, d.y, d.z);
            b.pace = b.slip = 0;
            line(d.x + k.st.cruise * 1.9, d.y + 26, d.z + 58, Math.PI / 2);
            b.yaw = Math.atan2(k.pos.x - d.x, k.pos.z - d.z);
            push.throttle = 1;
            go(36);
            b.go('stab');
            const [hurt, near] = pass(what, at, fight, 1.55, () => b.mt > 1.15 && b.out(b.curve.getPoint(1)));
            if (!what) out.on[ship] = hurt;
            else {
              if (hurt) out.hit.push(`${ship} ${what} ${at}`);
              out.near = Math.min(out.near, Math.round(near));
            }
          }
          // the same near the crystals before the chase
          game.goSand(true);
          const j = s.sting.jab,
            r = s.hold.roses[0].at;
          s.state = 'done';
          s.gorge.held = s.gorge.barred = false;
          for (const [what, at] of [[null, 0], ['boost', 0.5], ['boost', 0.95], ['roll', 0.5], ['roll', 0.95]]) {
            j.t = -1;
            j.wait = 99;
            s.gorge.jump(8965);
            line(r.x + 60 + k.st.cruise * 1.2, r.y + 18, r.z + 50, Math.PI / 2);
            push.throttle = 1;
            go(6);
            j.wait = 0;
            go(30, () => j.t >= 0);
            const [hurt] = pass(what, at, () => (j.t < 0 ? 0 : j.t), 1.6, () => null);
            if (!what) out.rose[ship] = hurt;
            else if (hurt) out.roseHit.push(`${ship} ${what} ${at}`);
          }
        }
        // how long it lies open each time it has run into the side: longer once only its heart is left
        den();
        const s = game.sand,
          b = s.boss,
          lie = mark => {
            b.go('dazed');
            let n = 0;
            for (let i = 0; i < 60 * 8 && b.move === 'dazed'; i++) {
              stand(80, 0.3, 40);
              game.skiff.hull = game.skiff.st.hull;
              go(1);
              n += +mark.alive;
            }
            return +(n / 60).toFixed(1);
          };
        for (const c of b.claws) ((c.mark.alive = true), s.strike(c.mark, 999, game));
        out.open.sting = lie(b.bulb.mark);
        b.bulb.mark.alive = true;
        s.strike(b.bulb.mark, 999, game);
        out.open.heart = lie(b.heart.mark);
        return out;
      });
      check(Object.values(dodge.on).every(n => n > 0) && Object.values(dodge.rose).every(n => n > 0), `the tail hits whoever flies straight on, in every ship ${JSON.stringify([dodge.on, dodge.rose])}`);
      check(!dodge.hit.length && dodge.near > 12, `and a boost or a Space move gets every ship clear of it ${JSON.stringify([dodge.hit, dodge.near])}`);
      check(!dodge.roseHit.length, `near the crystals as well ${dodge.roseHit}`);
      check(dodge.open.heart > dodge.open.sting + 1 && dodge.open.heart < 7, `it lies open longest when only its heart is left ${JSON.stringify(dodge.open)}`);
      check(!errors.length, `no errors in all of that ${errors.slice(0, 2)}`);
      await context.close();
    })(),
  ]);
};
