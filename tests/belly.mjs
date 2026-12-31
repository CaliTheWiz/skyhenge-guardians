/* Inside the Void Whale, and the rings that mend a ship on it: that each gate holds until its crystals are gone, that the heart can be fought from all round the room with nothing pulling a
   ship to it, that what guards it comes when it should and can be dodged, and that from anywhere in there the ship ends up outside. */
import { check, openGame, shot } from './lib.mjs';

const SAVE = JSON.stringify({ all: false, first: 'interceptor', had: ['interceptor', 'dragonfly'], beaten: ['skyhenge', 'sandhenge'] });

export default async ({ browser, url }) => {
  const { page, errors } = await openGame(browser, url, { w: 640, h: 360, seed: 7, before: `localStorage.getItem('skyhenge-levels') ?? localStorage.setItem('skyhenge-levels', '${SAVE}')` }),
    say = o => JSON.stringify(o);
  await page.evaluate(() => game.fetch('starhenge'));
  await page.evaluate(() => {
    window.pass = (secs, until) => {
      for (let i = 0; i < secs * 60; i++) {
        if (until?.()) return i / 60;
        game.tick(1 / 60);
      }
      return until ? -1 : secs;
    };
    game.go('starhenge');
    pass(1);
    window.L = game.lands.starhenge;
    window.S = game.skiff;
    window.v = (x, y, z) => new S.pos.constructor(x, y, z);
    window.hurts = [];
    S.damage = n => (hurts.push(n), false);
    /** In the room with the heart, with so many of its crystals gone, off the middle of it by that and going that way. */
    window.room = (gone, at, way) => {
      const { belly } = L;
      L.inside([0, 1, 2, 3, 4, 5, 6]);
      belly.deep = true;
      belly.again(S);
      for (let i = 0; i < gone; i++) L.struck(Object.assign(belly.chamber.marks[i], { alive: true }), 999, 'shot');
      belly.spindles.begin();
      L.place(heart.clone().add(at), way, 2.1);
      pass(0.1);
      S.safe = 0;
      hurts.length = 0;
    };
    window.heart = v(0, 9020, 3740);
    /** Looks that way at once. */
    window.face = p => {
      const a = game.rig.angles(p.clone());
      game.rig.yaw = game.inp.yaw = a.yaw;
      game.rig.pitch = game.inp.pitch = a.pitch;
    };
  });

  let r = await page.evaluate(() => {
    L.inside();
    const { belly } = L,
      gates = belly.webs.filter(w => w.gate >= 0),
      out = [];
    pass(1);
    const had = game.shop.runes;
    for (const w of gates) {
      const mine = belly.held.filter((_, i) => !belly.broken.includes(i)).slice(0, w.gate === 2 ? 3 : 2),
        try_ = () => {
          const h = belly.lamps.filter(l => l.home.distanceTo(w.mesh.getWorldPosition(v())) < 160)[0].home,
            to = v().setFromMatrixPosition(w.mesh.matrix);
          L.place(to.clone().add(h.clone().sub(to).setLength(60)), to.clone().sub(h), 1.75);
          belly.s = w.s - 60;
          pass(2, () => (S.vel.copy(to).sub(S.pos).setLength(90), S.pos.distanceTo(to) < 1.5) || belly.s > w.s);
          return belly.s > w.s + 1 || (pass(1, () => belly.s > w.s + 1), belly.s > w.s + 1);
        };
      const shut = !try_(),
        guards = belly.spindles.left;
      for (const m of mine) L.struck(m, 999, 'shot');
      out.push({ shut, guards, open: try_(), kept: JSON.parse(localStorage.getItem('skyhenge-place') ?? 'null')?.broken });
    }
    const paid = game.shop.runes - had;
    return out.map(o => ({ ...o, paid }));
  });
  check(r[0].paid === 28, 'the seven crystals of the gates pay ' + r[0].paid);
  check(r.length === 3 && r.every(g => g.shut && g.open), 'each gate throws a ship back until its crystals are gone, and lets it through after that ' + say(r));
  check(r.every(g => g.guards >= 2), 'something guards each of them ' + r.map(g => g.guards).join());
  check(r.map(g => g.kept?.length).join() === '2,4,7', 'every gate that opens is kept');

  r = await page.evaluate(() => {
    const { belly } = L;
    game.go('starhenge');
    L.enter({ from: { at: 'belly', broken: [0, 1] } });
    pass(0.5);
    const some = { s: belly.s, left: belly.left };
    // lost in the room, with some of the heart's crystals gone
    room(4, v(0, 0, 330), v(0, 0, -1));
    L.down();
    pass(3);
    return { some, back: { stage: L.stage, deep: belly.deep, left: belly.left, dead: S.dead, far: S.pos.distanceTo(heart) } };
  });
  check(r.some.s > 600 && r.some.left === 14, 'a save comes back behind the last gate that was opened ' + say(r.some));
  check(r.back.stage === 'belly' && r.back.deep && r.back.left === 5 && !r.back.dead, 'whoever is lost at the heart comes back there, and what was broken stays broken ' + say(r.back));

  r = await page.evaluate(() => {
    const { belly } = L,
      out = { pulled: 0, near: 0, far: [], hidden: 0 };
    // hands off, going past it far out
    room(0, v(300, 0, 200), v(-0.2, 0, -1));
    belly.chamber.nextRing = 99;
    let was = S.pos.clone();
    pass(3, () => {
      out.pulled = Math.max(out.pulled, was.distanceTo(S.pos));
      was = S.pos.clone();
      return false;
    });
    out.pulled *= 60;
    // every crystal from far off, with the gun a ship has
    belly.chamber.marks.forEach((m, i) => {
      room(0, v(0, 0, 330), v(0, 0, -1));
      const way = m.pos.clone().sub(heart).normalize();
      let secs = -1;
      for (const side of [[0, 0, 0], [0.35, 0, 0], [-0.35, 0, 0], [0, 0.35, 0], [0, -0.35, 0]]) {
        const at = way.clone().add(v(...side)).normalize().multiplyScalar(330);
        L.place(heart.clone().add(at), at.clone().negate(), 1);
        m.hp = 22;
        belly.chamber.nextRing = 99;
        const from = S.pos.clone();
        secs = pass(4, () => {
          S.pos.copy(from);
          S.vel.setLength(1);
          face(m.pos);
          game.mouse = true;
          return m.hp <= 0;
        });
        game.mouse = false;
        if (secs >= 0) break;
      }
      out.far.push(secs);
    });
    room(0, v(0, 0, 330), v(0, 0, -1));
    pass(0.1);
    out.hidden = belly.chamber.marks.filter(m => !m.alive).length;
    out.sight = game.land.sight;
    return out;
  });
  check(r.pulled < 130, 'nothing pulls a ship to the heart (' + r.pulled.toFixed(0) + ' m/s at the most)');
  check(r.far.every(s => s >= 0), 'every crystal on the heart can be shot from 200 metres off and more, in seconds: ' + r.far.map(s => s.toFixed(1)).join());
  check(r.hidden >= 3, 'and none of them through the heart');

  r = await page.evaluate(() => {
    const { belly } = L,
      out = { waves: [] };
    room(0, v(0, 0, 330), v(1, 0, 0));
    for (let i = 0; i < 8; i++) {
      L.struck(Object.assign(belly.chamber.marks[i], { alive: true }), 999, 'shot');
      out.waves.push(belly.spindles.left);
      belly.spindles.begin();
    }
    // the ring that a beat sends out: straight on it hits, and out of its plane it does not
    const ring = up => {
      room(1, v(260, 0, 0), v(0, 0, 1));
      belly.chamber.nextRing = 0;
      pass(4, () => {
        const w = belly.chamber.rings.find(q => q.t >= 0);
        S.safe = 0;
        const out1 = S.pos.clone().sub(heart);
        S.vel.copy(out1.clone().cross(v(0, -1, 0)).setLength(70));
        if (w && up) S.vel.addScaledVector(w.n, 45);
        return false;
      });
      return hurts.filter(h => h === 16).length;
    };
    out.straight = ring(false);
    out.over = ring(true);
    // two of them with a thread between: it sweeps back over whoever flies on, and not over whoever goes across it
    const sweep = dodge => {
      room(1, v(-120, -200, 300), v(0.1, 0, -1));
      belly.chamber.nextRing = 99;
      // round and round, half way out
      const round = () => {
        const to = S.pos.clone().sub(heart);
        return to.clone().cross(v(0, 1, 0)).setLength(80).addScaledVector(to, (260 - to.length()) / 160);
      };
      pass(3, () => (S.vel.copy(round()), false));
      belly.spindles.send([S.pos.clone().add(v(40, 30, -140)), S.pos.clone().add(v(-40, 30, -140))]);
      const a = belly.spindles.list[0];
      let swept = false;
      const secs = pass(9, () => {
        S.safe = 0;
        const o = a.mate,
          go = round();
        if (dodge && o && (a.mood === 'draw' || a.mood === 'sweep')) {
          const along = o.mark.pos.clone().sub(a.mark.pos).normalize(),
            off = go.clone().normalize().cross(along).normalize();
          go.addScaledVector(off, 55);
        }
        S.vel.copy(go);
        if (a.mood === 'sweep') swept = true;
        return swept && a.mood === 'turn';
      });
      return { secs, swept, hit: hurts.filter(h => h === 12).length };
    };
    // where it is drawn is left to chance, and about one in six misses whoever flies on: so a few tries, until one doesn't
    out.on = [];
    while (out.on.length < 8 && !out.on.some(o => o.hit)) out.on.push(sweep(false));
    out.off = [1, 2, 3, 4, 5].map(() => sweep(true));
    // and one of them shot
    L.struck(belly.spindles.list[0].mark, 99, 'shot');
    out.alone = [belly.spindles.left, belly.spindles.list[1].mate === null];
    return out;
  });
  check(r.waves[2] >= 5 && r.waves[5] >= 7 && r.waves.every((n, i) => i === 2 || i === 5 || !n), 'after every third crystal a wave comes out of the walls, the second larger than the first ' + r.waves.join());
  check(r.straight >= 1 && !r.over, 'the ring from the heart meets whoever flies on in its plane, and nobody who leaves that ' + say([r.straight, r.over]));
  check([...r.on, ...r.off].every(o => o.swept) && r.on.some(o => o.hit) && r.off.filter(o => !o.hit).length >= 3, 'the thread between two spindles does the same ' + say([r.on, r.off]));
  check(r.alone.join() === '1,true', 'and with one of them gone there is no thread');

  // out of it, from all round the room
  r = await page.evaluate(() => {
    const out = [];
    for (const at of [[0, -300, 0], [0, 0, 330], [300, 0, 0], [-300, 60, 0], [0, 40, -330], [0, 130, 20]]) {
      room(8, v(...at), v(0.3, 0.1, 1));
      const m = L.belly.chamber.marks[8];
      L.struck(Object.assign(m, { alive: true }), 999, 'shot');
      const { belly } = L;
      let in_ = 1e9,
        lens = 1e9;
      const secs = pass(16, () => {
        if (L.stage === 'belly' && !belly.shaft.riding) {
          in_ = Math.min(in_, belly.chamber.over(S.pos));
          lens = Math.min(lens, belly.chamber.over(game.camera.position));
        }
        return L.stage === 'race';
      });
      out.push({ secs: +secs.toFixed(1), heart: Math.round(in_), lens: Math.round(lens) });
    }
    return out;
  });
  check(r.every(o => o.secs > 5 && o.secs < 12), 'once the heart is free the ship is driven out through the roof from wherever it is ' + say(r));
  check(r.every(o => o.heart > 0 && o.lens > 0), 'and not through the heart');

  // the rings that mend, on the whale's body
  r = await page.evaluate(() => {
    game.go('starhenge');
    pass(1);
    L.hunt.begun = true;
    pass(0.2);
    const { mends } = L.hunt,
      { whale } = L.deep,
      near = { z: 0, x: 0, y: 0, deep: 0, bone: 0, off: v() },
      out = { n: mends.list.length, high: [], hull: [] };
    for (const m of mends.list) out.high.push(Math.round(-whale.near(m.stone.position, near).deep));
    const m = mends.list[3],
      through = hull => {
        const z = v(0, 0, 1).applyQuaternion(m.stone.quaternion);
        L.place(m.stone.position.clone().addScaledVector(z, -90), z, 3);
        pass(0.05);
        S.hull = hull;
        let t = 0;
        pass(2, () => {
          const to = m.stone.position.clone().addScaledVector(v(0, 0, 1).applyQuaternion(m.stone.quaternion), 40);
          S.vel.copy(to.sub(S.pos).setLength(330));
          return ++t > 40;
        });
        return Math.round((S.hull / S.st.hull) * 100);
      };
    out.hull.push(through(S.st.hull), through(S.st.hull * 0.3), through(S.st.hull * 0.3));
    m.t = 20;
    out.hull.push(through(S.st.hull * 0.3));
    return out;
  });
  check(r.n >= 8 && r.high.every(h => h > 50 && h < 85), 'rings that mend hang clear of its hide, all along it, where a ship flies ' + say(r.high));
  check(r.hull.join() === '100,60,30,60', 'each mends whoever needs it, and has its light back after a while ' + r.hull.join());
  await shot(page, 'whale-mend');

  // driven up and thrown out, it whirls, and is the right way up again by the time it is let go
  r = await page.evaluate(() => {
    game.go('starhenge');
    pass(1);
    room(8, v(0, 0, 330), v(0, 0, -1));
    const { belly } = L,
      o = { calm: 0, turns: 0, most: 0, far: 0 };
    L.struck(Object.assign(belly.chamber.marks[8], { alive: true }), 999, 'shot');
    pass(16, () => ((o.calm = Math.max(o.calm, S.whirl)), belly.shaft.riding));
    let was = 0;
    pass(20, () => {
      if (S.spun > was) o.turns += S.spun - was;
      was = S.spun;
      o.most = Math.max(o.most, S.whirl);
      o.far = Math.max(o.far, S.root.position.distanceTo(S.view));
      return L.stage === 'free';
    });
    o.turns = +(o.turns / 6.283).toFixed(1);
    o.home = S.whirl;
    pass(1.5);
    return { ...o, end: S.whirl + S.spun };
  });
  check(!r.calm && r.turns >= 4 && r.most > 0.9 && r.far < 8 && r.home < 0.15 && r.end < 0.05, 'the ship whirls all the way out of the blowhole, and has righted itself when it can be flown again ' + say(r));
  check(!errors.length, 'no errors ' + errors.join());
  await page.close();
};
