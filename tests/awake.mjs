/* Freed Starhenge: that the sky is dark until the whale is free and then fills with stars, that the great world wakes then and not before, that a ship can fly down through
   it and out again while its ground stops ship, shot and lens, and that the whale leaps, sings, and carries whoever flies along with its song. */
import { check, openGame, reopen } from './lib.mjs';

const SAVE = JSON.stringify({ all: false, first: 'interceptor', had: ['interceptor', 'dragonfly'], beaten: ['skyhenge', 'sandhenge'] });

export default async ({ browser, url }) => {
  const { page, errors } = await openGame(browser, url, { w: 640, h: 360, seed: 7, before: `localStorage.getItem('skyhenge-levels') ?? localStorage.setItem('skyhenge-levels', '${SAVE}')` });
  const tools = async () => {
      await page.evaluate(() => game.fetch('starhenge'));
      await page.evaluate(() => {
        window.land = () => game.lands.starhenge;
        window.pass = (secs, until) => {
          for (let i = 0; i < secs * 60; i++) {
            if (until?.()) return i / 60;
            game.tick(1 / 60);
          }
          return until ? -1 : secs;
        };
        /** Looks at a spot, no faster than a thumb turns the view, and flies there. */
        window.toward = to => {
          const { rig } = game,
            a = rig.angles(to.clone()),
            cap = (x, m) => Math.max(-m, Math.min(m, x));
          rig.yaw += cap(Math.atan2(Math.sin(a.yaw - rig.yaw), Math.cos(a.yaw - rig.yaw)) * 0.12, 0.04);
          rig.pitch += cap((a.pitch - rig.pitch) * 0.12, 0.028);
          game.inp.yaw = rig.yaw;
          game.inp.pitch = rig.pitch;
          game.keys.add('KeyW');
        };
        window.now = () => {
          const L = land(),
            { awake, stars, orbit, whale } = L.deep,
            V = game.skiff.pos.constructor;
          return { stage: L.stage, lit: +stars.sky.value.w.toFixed(1), awake: awake.root.visible, ground: orbit.orbs.includes(awake.orb), storm: L.deep.worlds[0].ball.visible, plays: L.frolic.on && L.frolic.root.visible, whale: Math.round(whale.speed), pikes: L.pikes.marks.filter(m => m.alive).length, sores: awake.blight.marks.filter(m => m.alive).length, exits: (L.exits() ?? []).map(e => Math.round(awake.globe.depth(new V(e.x, e.y, e.z).sub(awake.root.position)))) };
        };
        game.skiff.damage = () => false;
      });
    },
    say = o => JSON.stringify(o),
    asleep = o => o.lit < 0 && !o.awake && !o.ground && o.storm && !o.plays,
    alive = o => o.stage === 'free' && o.lit > 3 && o.awake && o.ground && !o.storm && o.plays;
  await tools();

  let r = await page.evaluate(() => {
    game.go('starhenge');
    pass(1);
    const out = { hunt: now() },
      L = land();
    out.first = out.hunt.exits.length;
    pass(4);
    out.pikes = now().pikes;
    L.hunt.begun = true;
    L.go('belly');
    pass(3);
    out.belly = now();
    // the world that wakes is built while the ship is inside
    out.built = L.rest === null;
    pass(12, () => L.rest === null);
    out.ready = L.rest === null;
    L.out();
    pass(0.1);
    out.race = now();
    pass(3);
    out.half = now();
    pass(12, () => L.stage === 'free');
    out.moon = now();
    pass(8);
    out.end = now();
    L.adrift = 20;
    out.text = L.sign();
    L.adrift = 0;
    return out;
  });
  check(asleep(r.hunt) && asleep(r.belly), 'the sky is dark and the great world a storm for as long as the whale is not free ' + say([r.hunt, r.belly]));
  check(r.ready, 'what is to wake is built by the time it is wanted');
  check(r.race.lit >= 0 && r.race.lit < 1 && r.moon.lit > r.race.lit, 'the stars go out of the blowhole and on over the sky ' + say([r.race, r.moon]));
  check(alive(r.end), 'the storm goes down, and there is a world under it ' + say(r.end));
  check(r.race.storm && r.half.storm && r.half.awake, 'it is seen to go, on the way to the moon ' + say(r.half));
  check(r.pikes && !r.end.pikes && !r.text, 'the pikes go with the void, and nothing says where to fly any more ' + say([r.pikes, r.end.pikes, r.text]));
  check(r.first === 1 && !r.belly.exits.length && !r.race.exits.length && r.end.exits.length === 3 && r.end.exits.every(d => d > 15) && r.end.exits[2] < 24, 'the ring home hangs where one comes in, not during the fight, and in three places after it, the last on the ground ' + say([r.first, r.end.exits]));

  // the void's crystals there: one is shot at from the air, and what was dead round it lives
  r = await page.evaluate(() => {
    const L = land(),
      { awake } = L.deep,
      { blight } = awake,
      { ground } = awake.orb,
      s = game.skiff,
      out = { all: now().sores, rooms: blight.sores.map(q => Math.round(awake.globe.depth(q.at))), fell: [], kept: [] },
      merge = game.touch.merge.bind(game.touch);
    for (const i of [0, 5]) {
      const q = blight.sores[i],
        m = blight.marks[i],
        side = q.up.clone().cross(q.up.clone().set(0.3, 1, 0.2)).normalize();
      // from wherever there is a clear way to it
      let from = null;
      for (let k = 0; k < 24 && !from; k++) {
        const p = m.pos.clone().addScaledVector(side.clone().applyAxisAngle(q.up, k * 0.6), i ? 85 : 230).addScaledVector(q.up, 60);
        if ([0, 0.2, 0.4, 0.6, 0.8].every(f => ground.clear(p.clone().lerp(m.pos, f)) > 8)) from = p;
      }
      if (!from) {
        out.fell.push('no way');
        continue;
      }
      // what keeps it goes for whoever comes near, and is never in the rock
      L.place(from, m.pos.clone().sub(from), 0.1);
      s.damage = () => (bites++, false);
      let bites = 0,
        deep = 1e9,
        n = 0;
      // nine seconds, and on until one of them gets there: about one dart in four goes by, and there are only two in that time
      pass(45, () => {
        s.pos.copy(from);
        s.vel.set(0, 0, 0);
        for (const [j, q] of L.keepers.marks.entries()) if (q.alive && L.keepers.of[j] === i) deep = Math.min(deep, ground.clear(q.pos));
        return ++n > 540 && bites > 0;
      });
      s.damage = () => false;
      out.kept.push([L.keepers.at(i), bites, Math.round(deep)]);
      L.place(from, m.pos.clone().sub(from), 0.3);
      game.touch.merge = (inp, dt) => (merge(inp, dt), Object.assign(inp, { fire: true }));
      const secs = pass(25, () => (toward(m.pos), game.keys.clear(), !m.alive));
      game.touch.merge = merge;
      out.fell.push(+secs.toFixed(1));
      pass(0.2);
      out.kept.push(L.keepers.at(i));
      out.dead ??= awake.light.uBlight.value[i].w;
    }
    pass(6);
    return { ...out, still: awake.light.uBlight.value[0].w, end: now().sores, kept: out.kept, saved: game.progress.healed, others: [1, 2, 3, 4].map(k => L.keepers.at(k)) };
  });
  check(r.all === 6 && r.rooms.every(d => d > 15 && d < 40), 'the void has left six crystals on the awake world, each clear of the ground ' + say(r.rooms));
  check(r.kept[0][0] === 3 && r.kept[2]?.[0] === 2 && [0, 2].every(k => r.kept[k]?.[1] > 0 && r.kept[k][2] > 3), 'each is kept, by what goes for a ship that comes near and stays out of the rock ' + say(r.kept));
  check(!r.kept[1] && !r.kept[3] && r.others.join() === '3,3,3,2', 'its keepers go with it, and those of the others stay ' + say([r.kept, r.others]));
  check(r.fell.every(t => t > 0) && r.dead > 0 && !r.still && r.end === 4, 'they break, out on the ground and inside, and what was dead round them lives ' + say(r));

  // down one of the ways to the hollow in the middle, past the light there, and up another
  r = await page.evaluate(() => {
    const L = land(),
      { awake, orbit } = L.deep,
      { globe } = awake,
      { ground } = awake.orb,
      C = awake.root.position,
      s = game.skiff,
      V = s.pos.constructor,
      out = [];
    for (const [a, b] of [[0, 1], [3, 4]]) {
      const over = (i, h) => globe.mouths[i].n.clone().multiplyScalar(605 + h).add(C),
        inside = i => globe.ways[i].at.filter((_, k) => k % 2).map(p => p.clone().add(C)),
        between = globe.ways[a].at[29].clone().normalize().add(globe.ways[b].at[29].clone().normalize()).normalize(),
        route = [over(a, 110), ...inside(a), between.multiplyScalar(165).add(C), ...inside(b).reverse(), over(b, 110)];
      L.place(over(a, 190), route[1].clone().sub(over(a, 190)), 1.2);
      let k = 0,
        ship = 1e9,
        lens = 1e9,
        core = 1e9,
        fast = 0;
      const secs = pass(90, () => {
        while (k < route.length && (route[k].distanceTo(s.pos) < 30 || (route[k + 1] && route[k + 1].distanceTo(s.pos) < route[k + 1].distanceTo(route[k])))) k++;
        if (k === route.length) return true;
        toward(route[k]);
        ship = Math.min(ship, ground.clear(s.pos));
        lens = Math.min(lens, ground.clear(game.camera.position));
        core = Math.min(core, s.pos.distanceTo(C));
        fast = Math.max(fast, s.speed);
        return false;
      });
      out.push({ secs: Math.round(secs), at: k, ship: +ship.toFixed(1), lens: +lens.toFixed(1), core: Math.round(core), fast: Math.round(fast) });
    }
    // and the light in its middle mends
    s.hull = 1;
    L.place(C.clone().add(new V(50, 10, 0)), new V(0, 0, 1), 0.5);
    pass(1);
    const mended = s.hull === s.st.hull;
    game.keys.clear();
    return { out, mended, near: orbit.near === awake.orb };
  });
  check(r.out.every(o => o.secs > 0 && o.core < 230), 'there is a way down into its middle and out again on another side ' + say(r.out));
  check(r.out.every(o => o.ship > 1 && o.lens > 0.3), 'neither the ship nor the lens goes into the rock on the way');
  check(r.mended, 'the light in the middle mends a ship');

  // straight at the ground, all over the world, at full speed
  r = await page.evaluate(() => {
    const L = land(),
      { awake, orbit } = L.deep,
      { ground } = awake.orb,
      C = awake.root.position,
      s = game.skiff,
      V = s.pos.constructor;
    let ship = 1e9,
      lens = 1e9,
      far = 0;
    for (let i = 0; i < 14; i++) {
      const y = 1 - ((i + 0.5) / 14) * 2,
        a = i * 2.4,
        n = new V(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y)),
        side = new V(n.z, 0, -n.x).normalize();
      L.place(C.clone().addScaledVector(n, 790), side.addScaledVector(n, -1.2).normalize(), 2);
      game.keys.add('KeyW');
      pass(3, () => {
        game.inp.pitch = game.rig.pitch;
        ship = Math.min(ship, ground.clear(s.pos));
        lens = Math.min(lens, ground.clear(game.camera.position));
        far = Math.max(far, s.pos.distanceTo(C));
        return false;
      });
    }
    game.keys.clear();
    // what is fired at it stops there too
    const { mouths, ways } = awake.globe,
      n = mouths[0].n,
      hits = p => !!orbit.solid(p.x + C.x, p.y + C.y, p.z + C.z),
      out = { ship, lens, far, shot: hits(new V(...[0.3, 0.8, 0.5]).normalize().multiplyScalar(500)), open: hits(ways[0].at[12]) || hits(n.clone().multiplyScalar(720)) };
    return out;
  });
  check(r.ship > 1 && r.lens > 0.3, `its ground holds up a ship that dives at it, and the lens (${r.ship.toFixed(1)} and ${r.lens.toFixed(1)} m clear)`);
  check(r.shot && !r.open, 'shots stop at its rock and not in the ways through it ' + say(r));

  // what a ship does to its water and to what grows there
  r = await page.evaluate(() => {
    const { awake } = land().deep,
      { globe, garden, eddies, light } = awake,
      { skiff: s, camera: c, renderer: gl } = game,
      V = s.pos.constructor,
      C = awake.root.position,
      half = h => ((h >> 15 ? -1 : 1) * ((h >> 10) & 31 ? 2 ** (((h >> 10) & 31) - 15) * (1 + (h & 1023) / 1024) : (h & 1023) / 2 ** 24)),
      most = (page, k) => {
        const { width: w } = page,
          b = new Uint16Array(w * w * 4);
        gl.readRenderTargetPixels(page, 0, 0, w, w, b);
        let m = 0;
        for (let i = k; i < b.length; i += 4) m = Math.max(m, Math.abs(half(b[i])));
        return +m.toFixed(3);
      },
      along = (n, f, high, secs, speed) => {
        for (let t = 0; t < secs; t += 1 / 60) {
          const a = ((t - secs / 2) * speed) / 605;
          s.pos.copy(n).multiplyScalar(Math.cos(a)).addScaledVector(f, Math.sin(a));
          s.pos.multiplyScalar(605 + high).add(C);
          s.vel.copy(f).multiplyScalar(Math.cos(a) * speed).addScaledVector(n, -Math.sin(a) * speed);
          game.tick(1 / 60);
          awake.look(c, gl);
        }
      },
      across = n => new V(0.3, 1, 0.2).addScaledVector(n, -n.dot(new V(0.3, 1, 0.2))).normalize(),
      out = {};
    s.damage = () => false;
    let sea = null;
    for (let i = 0; i < 4000 && !sea; i++) {
      const y = 1 - ((i + 0.5) / 4000) * 2,
        k = Math.sqrt(1 - y * y),
        n = new V(Math.cos(i * 2.4) * k, y, Math.sin(i * 2.4) * k),
        f = across(n);
      if ([-0.09, -0.045, 0, 0.045, 0.09].every(a => globe.height(n.clone().addScaledVector(f, a).normalize()) < -16)) sea = n;
    }
    along(sea, across(sea), -5, 1.4, 60);
    out.wave = most(eddies.pages[0], 0);
    out.foam = most(eddies.pages[0], 2);
    out.sheet = eddies.bow.mesh.visible;
    const tree = garden.woods[0].spots.find(q => q.size > 24 && q.sore < 0),
      n = tree.at.clone().normalize();
    along(n, across(n), tree.at.length() - 605 + tree.size * 0.62, 1, 60);
    out.bent = most(eddies.pages[2], 0);
    out.leaves = garden.shed.next;
    // it all comes to rest again
    for (let i = 0; i < 500; i++) {
      s.pos.copy(n).multiplyScalar(605 + 140).add(C);
      s.vel.set(0, 0, 0);
      game.tick(1 / 60);
      awake.look(c, gl);
    }
    out.rest = [most(eddies.pages[0], 0), most(eddies.pages[2], 0)];
    // One tree, looked at from one spot late in a long game while a ship goes by behind the lens (between the two, the tree would open round it): its leaves stir, and never jump about
    const up = n,
      side = across(n),
      mid = tree.at.clone().addScaledVector(up, tree.size * 0.55).add(C),
      was = light.uTime.value,
      g = gl.getContext(),
      [w, h] = [g.drawingBufferWidth, g.drawingBufferHeight];
    s.root.visible = false;
    c.clearViewOffset();
    c.up.copy(up);
    c.position.copy(mid).addScaledVector(side, 44).addScaledVector(up, 9);
    c.lookAt(mid);
    c.updateMatrixWorld();
    let last = null;
    out.jump = [];
    for (let i = 0; i < 9; i++) {
      light.uTime.value = 3000 + i / 60;
      light.uWaker.value.copy(mid).addScaledVector(side, 70).addScaledVector(side.clone().cross(up), (i - 5) * 12);
      game.draw();
      const b = new Uint8Array(w * h * 4);
      g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, b);
      if (last) {
        let d = 0;
        for (let k = 1; k < b.length; k += 4) d += Math.abs(b[k] - last[k]);
        out.jump.push(+(d / (w * h)).toFixed(1));
      }
      last = b;
    }
    light.uTime.value = was;
    s.root.visible = true;
    return out;
  });
  check(r.wave > 0.3 && r.foam > 0.2 && r.sheet, 'a ship that flies low over its water leaves waves and foam, and throws up a sheet of it ' + say(r));
  check(r.bent > 0.3 && r.leaves > 5, 'trees bend as it goes through them, and lose leaves');
  check(r.rest.every(k => k < 0.06), 'and all of it comes to rest again ' + say(r.rest));
  check(r.jump.slice(1).every(d => d < 6), 'leaves never jump about, however long the game has been open ' + say(r.jump));

  // the whale: once round, and then its song
  r = await page.evaluate(() => {
    const L = land(),
      { whale, awake } = L.deep,
      { frolic } = L,
      { mouths } = awake.globe,
      s = game.skiff,
      out = { splash: 0, top: -1e9, low: 1e9, near: 1e9 },
      was = frolic.onSplash;
    L.place(mouths[0].n.clone().multiplyScalar(900).add(awake.root.position), mouths[0].n.clone(), 0.5);
    frolic.onSplash = (p, up, head) => {
      out.splash += +head;
      was(p, up, head);
    };
    pass(100, () => {
      s.vel.set(0, 0, 0);
      out.top = Math.max(out.top, whale.head.y - 4000);
      out.low = Math.min(out.low, whale.head.y - 4000);
      for (const b of whale.body.bones) out.near = Math.min(out.near, b.distanceTo(awake.root.position));
      return out.splash >= 4;
    });
    frolic.onSplash = was;
    // ahead of it, going the way its song goes
    const V = s.pos.constructor,
      ride = { caught: 0, on: 0, far: 0, let: 0 },
      p = new V();
    frolic.onCatch = (f => () => (ride.caught++, f()))(frolic.onCatch);
    frolic.onLeave = (f => () => (ride.let++, f()))(frolic.onLeave);
    // (a ship that is headed out into nothing is turned back, wherever the whale has got to: then to one side of it)
    for (const turn of [0, 1.5, -1.5]) {
      if (ride.caught) break;
      const way = whale.head.clone().sub(awake.root.position).setY(300).normalize().applyAxisAngle(new V(0, 1, 0), turn);
      L.place(whale.head.clone().addScaledVector(way, 700), way, 1.3);
      frolic.rest = 0.1;
      let t = 0;
      pass(16, () => {
        p.copy(s.pos);
        game.keys.add('KeyW');
        game.tick(1 / 60);
        if (frolic.riding) {
          ride.on += 1 / 60;
          ride.far += p.distanceTo(s.pos);
        }
        return ride.let > 0 || (!ride.caught && (t += 1 / 30) > 5);
      });
    }
    game.keys.clear();
    pass(1);
    return { ...out, ride, dead: s.dead, end: now() };
  });
  check(r.splash >= 4 && r.top > 500 && r.low < -500, 'it leaps out of the pools and dives again ' + say(r));
  check(r.near > 760, `and goes round the world, not through it (${Math.round(r.near)} m from its middle)`);
  check(r.ride.caught === 1 && r.ride.let === 1 && r.ride.on > 2 && r.ride.far / r.ride.on > 220 && !r.dead, 'its song takes along whoever flies with it, once, and lets go ' + say(r.ride));

  await reopen(page);
  await tools();
  r = await page.evaluate(() => {
    game.go('starhenge');
    pass(0.5);
    const out = { back: now() },
      L = land();
    // in through its mouth
    const { whale } = L.deep,
      s = game.skiff,
      V = s.pos.constructor;
    pass(6);
    const q = new s.root.quaternion.constructor(),
      z = new V(0, 0, 1),
      to = whale.throat(new V(), q).addScaledVector(z.applyQuaternion(q), 1100);
    L.place(to, z.clone().negate(), 1);
    out.secs = pass(15, () => (toward(whale.throat(new V())), L.stage !== 'free'));
    game.keys.clear();
    pass(2);
    out.again = now();
    L.go('belly');
    pass(1);
    L.out();
    pass(14, () => L.stage === 'free');
    pass(8);
    out.end = now();
    return out;
  });
  check(alive(r.back), 'whoever comes back finds it lit and awake ' + say(r.back));
  check(r.again.stage === 'hunt' && asleep(r.again), 'going in through its mouth brings the dark and the storm back ' + say([r.secs, r.again]));
  check(alive(r.end), 'and it can all be won again ' + say(r.end));
  check(r.back.sores === 4 && !r.again.sores && r.end.sores === 4, 'crystals that are broken there stay broken, also when the whale is fought again ' + say([r.back.sores, r.again.sores, r.end.sores]));
  check(!errors.length, 'no errors ' + errors.slice(0, 3).join(' | '));
};
