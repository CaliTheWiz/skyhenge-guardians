/* Icehenge's course: a pilot with a pair of thumbs gets from the first ice to the octopus in every ship, the gates hold until their crystals are gone, nothing that moves comes
   without a word, the octopus is seen in glimpses, whoever loses the hull goes on from the last stop, and under the ice one freezes, but not before there was time to get out.
   Then the octopus: it can be freed by somebody who is so so at it, what is won is kept, and that wins the Hammer. */
import path from 'node:path';
import { check, homeward, openGame, ROOT, run, shot } from './lib.mjs';

const say = o => JSON.stringify(o),
  SHIPS = (process.env.ICE_SHIPS ?? 'interceptor,vanguard,phantom,orrery,dragonfly,needle,shard').split(','),
  /** Who fights the octopus: the slowest of them, and one that is flown by nearly everybody. */
  FIGHT = (process.env.ICE_FIGHT ?? 'interceptor,vanguard').split(',');

/** The pilot. It sees what is there a tenth of a second late, turns no faster than a thumb, and shoots at what the game aims at. */
export const teach = () => {
  game.go('icehenge');
  const { icehenge: L } = game.lands,
    F = L.field,
    merge = game.touch.merge.bind(game.touch);
  window.hands = { fire: false, throttle: 0, boost: false, look: [0, 0], on: false };
  game.touch.merge = (i, dt) => {
    merge(i, dt);
    if (!hands.on) return;
    Object.assign(i, { fire: hands.fire, throttle: hands.throttle, boost: hands.boost });
    game.rig.gaze(...hands.look);
  };
  const S = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  window.mid = s => S(200, 900, s) * S(5300, 4500, s) * (86 * Math.sin(s / 610) + 38 * Math.sin(s / 263 + 1));
  window.fresh = () => {
    game.go('icehenge');
    for (let i = 0; i < 60; i++) game.tick(1 / 60);
  };
  /** How much room the octopus's arms have to the ice about them, in metres, 9 at most. Below 0 one is in it. */
  window.free = ({ field, limbs }) => {
    let room = 9;
    for (const a of limbs.arms) {
      if (a.t === null || a.out < 16) continue;
      const step = a.p.length - 1;
      for (let j = 0; j < step; j++) {
        // where it comes out of the ice it is in it
        if (a.p[j].distanceTo(a.at) < 20) continue;
        const r = 0.73 * (15 * (1 - j / step) ** 0.78 + 0.7);
        field.ice.about(a.p[j], r + 9, b => {
          if (b !== limbs && b !== a.host && b.on) room = Math.min(room, b.far(a.p[j]) - r);
        });
      }
    }
    return room;
  };
  window.want = null;
  window.pilot = (secs, until) => {
    const { skiff: s, rig } = game,
      V = s.pos.constructor;
    hands.on = true;
    for (let i = 0; i < secs * 60; i++) {
      if (until?.(i)) return ((hands.on = false), i / 60);
      if (i % 6 === 0) {
        const a = -2400 - s.pos.z,
          g = F.gates.find(k => k.broke < 0),
          sunk = L.gems.find(k => k.nth === null && F.gates[k.gate] === g && k.mark.hp > 0 && k.mark.pos.distanceTo(s.pos) < 420),
          gem = g && g.s - a < 330 ? L.gems.filter(k => k.nth !== null && F.gates[k.gate] === g && k.mark.hp > 0).sort((p, q) => p.mark.pos.distanceTo(s.pos) - q.mark.pos.distanceTo(s.pos))[0] : null,
          foe = L.nautili.marks.filter(m => m.alive && m.pos.z < s.pos.z - 30 && m.pos.distanceTo(s.pos) < 200)[0],
          aim = gem?.mark.pos ?? null;
        // under the ice, or on the way there
        const dive = sunk && g.s - a < 400 && !(gem && g.s - a < 200);
        if (F.below || dive) {
          const open = L.deep.cracks.filter(c => c.open && Math.abs(c.s - a) < 420 && (!g || c.s < g.s)),
            near = l => l.sort((p, q) => p.at.distanceTo(s.pos) - q.at.distanceTo(s.pos))[0],
            all = L.deep.cracks.filter(c => Math.abs(c.s - a) < 420 && (!g || c.s < g.s) && (F.below || c.lure)),
            // down there: up through whichever is nearest and not behind, shot open on the way
            hole = (F.below && (near(all.filter(c => c.s > a + (c.open ? -12 : 20))) ?? near(all))) || (near(open) ?? near(all)),
            to = F.below ? (sunk ? sunk.mark.pos.clone() : hole.at.clone().setY(242)) : hole.at.clone().setY(hole.open ? 232 : 240),
            far = to.distanceTo(s.pos),
            dir = to.clone().sub(s.pos).normalize(),
            yaw = Math.atan2(-dir.x, -dir.z),
            p = new V();
          let top = -1e9;
          for (const e of [0, 0.35, -0.35, 0.7, -0.7, 1.2, -1.2, 2, -2, 3.1])
            for (const f of [0, 0.3, -0.3, 0.7]) {
              const pitch = Math.max(-1.2, Math.min(1.2, Math.asin(dir.y) + f)),
                d = new V(-Math.sin(yaw + e) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw + e) * Math.cos(pitch)),
                most = Math.min(90, far - (F.below && sunk ? 24 : 4));
              let free = 0;
              for (; free < most; free += 5) {
                p.copy(s.pos).addScaledVector(d, free + 2);
                if (F.ice.gap(p, 6) < 4.5 || (F.below ? p.y < F.water.bed(p.x, p.z) + 5 || (p.y > 237 && !F.water.hole(p.x, p.z) && hole.at.distanceTo(p) > 17) : p.y < 243 && !F.water.hole(p.x, p.z, 4) && hole.at.distanceTo(p) > 24)) break;
              }
              const k = Math.min(1, free / Math.max(most, 1)) * 60 - Math.abs(e) * 16 - Math.abs(f) * 14;
              if (k > top) ((top = k), (want = d));
            }
          // what is still shut is shot at straight, as soon as nothing stands before it
          if (F.below && !sunk && !hole.open && far < 100 && F.ice.gap(p.copy(s.pos).addScaledVector(dir, far * 0.5), 6) > 4.5) want = dir;
          const faces = -(Math.sin(rig.yaw) * want.x + Math.cos(rig.yaw) * want.z) > 0.5;
          hands.throttle = !faces ? -0.6 : F.below && sunk ? (far > 75 ? 0.8 : far < 40 ? -1 : 0) : F.below && !hole.open ? (far > 62 ? 0.8 : far < 40 ? -1 : 0) : !F.below && !hole.open && far < 60 ? -0.5 : 1;
          hands.fire = true;
          const look = rig.angles(s.pos.clone().addScaledVector(want, 100)),
            cap = q => Math.max(-0.045, Math.min(0.045, q * 0.1));
          hands.look = [-cap(Math.atan2(Math.sin(look.yaw - rig.yaw), Math.cos(look.yaw - rig.yaw))), cap(look.pitch - rig.pitch)];
          game.tick(1 / 60);
          continue;
        }
        const room = g ? g.s - a : 999,
          // with a berg in between, round that first
          clear = () => {
            const p = new V(),
              to = aim.clone().sub(s.pos).normalize();
            for (let d = 8; d < Math.min(70, aim.distanceTo(s.pos) - 20); d += 7) if (F.ice.gap(p.copy(s.pos).addScaledVector(to, d), 6) < 3) return false;
            return true;
          };
        if (aim && room < 300 && clear()) {
          want = aim.clone().sub(s.pos).normalize();
          hands.throttle = room > 170 ? 0.7 : room < 110 ? -1 : 0;
          hands.fire = true;
        } else {
          let top = -1e9;
          for (const dx of [-70, -45, -22, 0, 22, 45, 70])
            for (const y of [16, 30, 46, 66]) {
              const to = new V(mid(a + 120) + dx, 240 + y, s.pos.z - 120).sub(s.pos).normalize(),
                p = new V();
              let free = 0;
              for (; free < 190; free += 7) {
                p.copy(s.pos).addScaledVector(to, free);
                if (F.ice.gap(p, 9) < 7 || p.y < 246) break;
                // cracks in the sea are a warning
                if (F.rises.some(r => r.t >= 0 && !r.block.on && Math.hypot(p.x - r.to.x, p.z - r.to.z) < 24)) break;
              }
              const k = free - Math.abs(dx) * 0.35 - Math.abs(y - 34) * 0.3 + (foe ? to.dot(foe.pos.clone().sub(s.pos).normalize()) * 26 : 0);
              if (k > top) ((top = k), (want = to));
            }
          if (top < 30) {
            // a corner: out of it by whichever way is open, up if need be
            for (let k = 0; k < 24; k++) {
              const to = new V(Math.sin((k % 12) * 0.5236), k < 12 ? 0.15 : 0.7, Math.cos((k % 12) * 0.5236)).normalize(),
                p = new V();
              let free = 0;
              for (; free < 90; free += 6) if (F.ice.gap(p.copy(s.pos).addScaledVector(to, free + 3), 5) < 4) break;
              if (free - to.z * 12 > top) ((top = free - to.z * 12), (want = to));
            }
          }
          hands.throttle = 1;
          hands.fire = !!foe || !!g;
        }
      }
      const to = rig.angles(s.pos.clone().addScaledVector(want, 100)),
        cap = q => Math.max(-0.045, Math.min(0.045, q * 0.1));
      hands.look = [-cap(Math.atan2(Math.sin(to.yaw - rig.yaw), Math.cos(to.yaw - rig.yaw))), cap(to.pitch - rig.pitch)];
      game.tick(1 / 60);
    }
    hands.on = false;
    return -1;
  };
};

const open = async ({ browser, url }, seed) => {
  const before = `localStorage.setItem('skyhenge-levels', '{"all":true,"beaten":["skyhenge","sandhenge","starhenge"]}')`,
    { page, errors } = await openGame(browser, url, { w: 640, h: 360, seed, before });
  await page.evaluate(() => (window.were = (({ colliders, trees, rings, hoops, realm }) => [colliders, trees, rings, hoops, realm, game.camera.far])(game.world)));
  await page.evaluate(() => game.fetch('icehenge'));
  await page.evaluate(teach);
  return { page, errors };
};
/** Right through, with some of the ships. */
const through = async (to, ships) => {
  const { page, errors } = await open(to, 5);
  for (const ship of ships) {
    const r = await page.evaluate(ship => {
      game.pick(ship, true);
      fresh();
      const L = game.lands.icehenge,
        s = game.skiff,
        o = { deaths: 0, hits: 0, seen: 0, all: 0, dives: 0, cold: 0, kinds: [], gates: [], in: [0, 0] },
        through = L.through.bind(L),
        down = L.down.bind(L),
        on = s.onDamage;
      L.down = () => (L.outT < 0 && o.deaths++, down());
      s.onDamage = (...a) => (o.hits++, on(...a));
      L.through = down => (down && o.dives++, through(down));
      o.secs = pilot(290, i => {
        o.cold = Math.max(o.cold, +L.deep.cold.toFixed(2));
        // whether an arm is in any ice, over it and under it
        if (i % 10 === 0 && L.limbs.seen) o.in[+L.field.below] = Math.min(o.in[+L.field.below], +free(L).toFixed(1));
        // how much of the way there is anything to be seen of it
        if (L.field.s > 350 && L.finale.t < 0 && i % 30 === 0) {
          const { kraken: k, stalker: t } = L;
          o.all++;
          if (L.limbs.arms.some(a => a.t !== null && a.out > 4 && a.at.z < s.pos.z)) o.seen++;
          // its arms are all anybody gets to see of it before the fight
          if (k.root.visible && [k.parts[0], ...k.eyes].some(p => p.visible)) o.whole = true;
          if (t.now && !o.kinds.includes(t.now)) o.kinds.push(t.now);
        }
        L.field.gates.forEach((g, k) => g.broke >= 0 && !o.gates[k] && (o.gates[k] = Math.round(i / 60)));
        return L.finale.over;
      });
      o.secs = Math.round(o.secs);
      o.s = Math.round(L.field.s);
      if (o.secs < 0) o.stuck = { x: Math.round(s.pos.x - mid(L.field.s)), y: Math.round(s.pos.y - 240), v: Math.round(s.vel.length()), yaw: +game.rig.yaw.toFixed(1), pitch: +game.rig.pitch.toFixed(1), gap: +L.field.ice.gap(s.pos, 30).toFixed(1), want: want?.toArray().map(q => +q.toFixed(1)) };
      L.down = down;
      L.through = through;
      s.onDamage = on;
      return o;
    }, ship);
    if (r.secs < 0) await shot(page, `icehenge-stuck-${ship}`);
    check(r.secs > 40 && r.secs < 290, `the ${ship} gets from the first ice to the octopus ${say(r)}`);
    check(r.deaths < 4 && r.hits > 0, `and it is neither deadly nor tame`);
    check(r.seen / r.all > 0.08 && r.seen / r.all < 0.45 && r.kinds.length > 4, `the octopus is seen in glimpses, ${r.seen} of ${r.all} half seconds, and in many ways`);
    check(Math.min(...r.in) > -1, `and its arms go through no ice, over it or under it ${say(r.in)}`);
    check(!r.whole, 'and only its arms, never the whole of it');
    check(r.dives >= 2 && r.cold > 0.1, `it has been under the ice, ${r.dives} times`);
  }
  if (ships.includes('interceptor')) await shot(page, 'icehenge-octopus');
  check(!errors.length, 'no errors ' + errors.slice(0, 3).join(' | '));
  await page.close();
};

/** Every place where an arm may come through: none of them lies in ice or goes through any, but for what breaks. */
const places = async to => {
  const { page, errors } = await open(to, 4);
  const r = await page.evaluate(() => {
    fresh();
    const L = game.lands.icehenge,
      { field: F, limbs, stalker: S } = L,
      s = game.skiff,
      o = { turns: 0, none: [], in: [], breaks: 0, broke: {}, stood: 0 };
    S.beats.forEach((turns, i) =>
      turns.forEach((turn, k) => {
        const [kind, ...at] = turn;
        if (kind === 'knock') return;
        const from = at[0][0] - 62 * S.lead[kind][0] - S.lead[kind][1],
          name = `${kind} ${at[0][0]}`,
          lane = (k % 3) * 20 - 20;
        o.turns++;
        L.set(from);
        o.stood += F.ice.blocks.filter(b => b.broken).length;
        S.next = 99;
        S.turn = turn;
        S.begin(kind, s, at[0][2]);
        S.turn = null;
        if (limbs.arms.filter(a => a.t !== null).length !== at.length) o.none.push(name);
        let worst = 9;
        for (let n = 0; n < 290; n++) {
          s.safe = 9;
          s.pos.set(mid(from + n * 1.03) + lane, 340, -2400 - from - n * 1.03);
          s.vel.set(0, 0, -62);
          game.tick(1 / 60);
          if (n % 3) continue;
          worst = Math.min(worst, free(L));
        }
        // what lies against it is pressed out of it, and has touched it
        if (worst < -0.4) o.in.push(`${name} ${worst.toFixed(1)}`);
        for (const b of F.ice.blocks) if (b.broken) ((o.breaks += 1), (o.broke[b.mould.id] = (o.broke[b.mould.id] ?? 0) + 1));
      }),
    );
    L.set(0);
    o.stood += F.ice.blocks.filter(b => b.broken).length;
    return o;
  });
  check(r.turns > 18 && !r.none.length, `there are ${r.turns} turns for the arms to come, and each finds its place ${say(r.none)}`);
  check(!r.in.length, `and none of them goes through ice ${say(r.in)}`);
  check(r.breaks > 8 && !r.stood, `but for ${r.breaks} blocks that break, and stand again afterwards ${say(r.broke)}`);
  check(!errors.length, 'no errors ' + errors.slice(0, 3).join(' | '));
  await page.close();
};

/** What holds, where one goes on from, what lives there, and that none of it stays behind. */
const rules = async to => {
  const { page, errors } = await open(to, 9);
  const r = await page.evaluate(() => {
    const o = {},
      s = game.skiff,
      run = n => {
        for (let i = 0; i < n * 60; i++) game.tick(1 / 60);
      };
    fresh();
    const L = game.lands.icehenge,
      F = L.field,
      gate = F.gates[0],
      // head on into the gate, as fast as it goes
      ram = last => {
        L.set(gate.s - 90);
        s.safe = 99;
        if (last) L.struck(last, 1e4, 'shot');
        s.pos.set(gate.at.x, 240 + 34, gate.at.z + 60);
        for (let i = 0; i < 150; i++) {
          s.vel.set(0, 0, -110);
          game.tick(1 / 60);
        }
        return gate.at.z - s.pos.z;
      };
    // knocked down onto the ice, where there is no hole
    L.set(700);
    s.safe = 99;
    o.sank = 0;
    for (let i = 0; i < 40; i++) {
      if (i % 10 === 0) s.pos.y = 237.5;
      s.vel.y = -110;
      game.tick(1 / 60);
      if (F.below || s.pos.y < 239) o.sank++;
    }
    o.shut = Math.round(ram());
    const mine = L.gems.filter(g => g.gate === 0);
    for (const g of mine.slice(1)) L.struck(g.mark, 1e4, 'shot');
    o.one = Math.round(ram());
    o.open = Math.round(ram(mine[0].mark));
    // the hull goes a little way on: the crystals stay broken, and it is not far back
    L.set(gate.s + 260);
    s.safe = 0;
    run(0.2);
    const s0 = F.s;
    L.down();
    run(2);
    o.back = { lost: Math.round(s0 - F.s), dead: s.dead, hull: s.hull > 0, broke: mine.every(g => !g.mark.alive) };
    // the reef that stands in the ice: a ship goes through it unharmed, and a shot breaks it
    L.set(300);
    run(0.1);
    s.safe = 0;
    const full = s.hull,
      c = L.coral.near.find(k => k.whole && k.r > 2 && F.ice.gap(k.mid, 14) > 12),
      d = L.coral.near.find(k => k.whole && k !== c && k.r > 2);
    s.pos.copy(c.mid);
    s.vel.set(0, 0, -60);
    run(1 / 60);
    F.chip(d.mid.x, d.mid.y, d.mid.z);
    o.coral = [c.whole, d.whole, s.hull === full];
    // right through the frozen wave, along the middle of its hollow
    L.set(4320);
    s.hurt = 0;
    const at = new s.pos.constructor();
    o.wave = 99;
    o.long = 0;
    for (let k = 4250; k < 5180; k += 10) {
      let room = -1;
      for (let a = -60; a < 180; a += 12) for (let y = 8; y < 120; y += 12) if (L.wave.hollow(at.set(mid(k) + a, 240 + y, -2400 - k))) room = Math.max(room, L.wave.far(at));
      if (room > 0) ((o.long += 10), (o.wave = Math.min(o.wave, room)));
    }
    o.near = L.loose.mesh.count;
    // an arm: the ice gives as it comes and not before, it lets go when it is shot, and the ice closes behind it
    L.set(3000);
    L.stalker.reset(1e9);
    const V = s.pos.constructor,
      arm = L.limbs.send('rear', new V(mid(3200), 240, -5600), new V(0, 1, 0), new V(1, 0, 0), 1),
      ice = arm.ice,
      step = () => (s.pos.set(mid(3000), 300, -5400), game.tick(1 / 60));
    o.arm = { early: false, blows: 0 };
    for (let i = 0; i < 240 && arm.out < 40; i++) (step(), (o.arm.early ||= arm.out > 2 && ice.t < 0));
    o.arm.broke = ice.on && ice.t >= 0;
    const until = arm.until,
      tip = arm.p[arm.p.length - 4];
    while (o.arm.blows < 30 && arm.until === until && L.limbs.chip(tip.x, tip.y, tip.z)) o.arm.blows++;
    for (let i = 0; i < 180 && arm.t !== null; i++) step();
    o.arm.gone = arm.t === null && ice.shutT >= 0;
    return o;
  });
  Object.assign(r, await page.evaluate(() => {
    const o = {},
      s = game.skiff,
      L = game.lands.icehenge,
      F = L.field,
      crack = L.deep.cracks[2],
      hold = (n, f) => {
        for (let i = 0; i < n * 60; i++) (f(i), game.tick(1 / 60));
      },
      run = n => hold(n, () => 0),
      at = (x, y, z) => (s.pos.set(x, 240 + y, z), s.vel.set(0, 0, 0)),
      { x, z } = crack.at;
    fresh();
    for (const g of L.gems) if (g.gate < 1 || (g.gate === 1 && g.nth !== null)) L.struck(g.mark, 1e4, 'shot');
    L.set(2500);
    s.safe = 99;
    // shut, it holds
    at(x, 12, z);
    hold(1.5, () => (s.vel.y = -50));
    o.held = s.pos.y > 240 && !F.below;
    for (let i = 0; i < 12 && !crack.open; i++) F.chip(x + 3, 240, z);
    o.cracked = crack.open > 0;
    at(x, 12, z);
    hold(1, () => (s.vel.y = -40));
    o.down = F.below;
    // the ice is overhead, the bed below, and under the gate there is no way through
    at(x, -20, z - 50);
    hold(1.5, () => (s.vel.y = 50));
    o.lid = F.below && s.pos.y < 240;
    hold(3, () => (s.vel.y = -50));
    o.bed = +(s.pos.y - L.reef.ground(s.pos.x, s.pos.z)).toFixed(1);
    at(x, -20, -2400 - 2840);
    hold(3, () => s.vel.set(0, 0, -90));
    o.past = Math.round(F.s);
    o.sunk = F.gates[1].broke < 0;
    // it gets colder and colder, and only then the hull goes
    L.deep.cold = 0;
    s.safe = 0;
    s.hull = s.st.hull;
    at(x + 30, -40, z - 40);
    let t = 0;
    const were = s.hull;
    while (s.hull >= were && t < 40) (hold(1 / 60, () => at(x + 30, -40, z - 40)), (t += 1 / 60));
    o.froze = +t.toFixed(1);
    hold(1.5, () => at(x + 30, -40, z - 40));
    o.bitten = +((were - s.hull) / 1.5 / were).toFixed(2);
    o.meter = getComputedStyle(document.getElementById('cold')).display;
    // the crystal, and up again
    s.safe = 99;
    const sunk = L.gems.find(g => g.gate === 1 && g.nth === null);
    L.struck(sunk.mark, 1e4, 'shot');
    o.gate = F.gates[1].broke >= 0;
    at(x, -14, z);
    hold(0.8, () => (s.vel.y = 40));
    o.up = !F.below && s.pos.y > 240;
    at(x, 30, z);
    hold(4.5, () => at(x, 30, z));
    o.warm = L.deep.cold;
    // and whoever freezes down there wakes up over the ice
    at(x, -20, z);
    hold(0.2, () => at(x, -20, z));
    s.safe = 0;
    L.down();
    run(2.2);
    o.woke = [s.dead, F.below, s.pos.y > 245, L.deep.cold];
    L.set(0);
    s.safe = 99;
    run(0.2);
    return o;
  }));
  r.home = await homeward(page);
  r.left = await page.evaluate(() => (({ colliders, trees, rings, hoops, realm }) => [colliders, trees, rings, hoops, realm, game.camera.far])(game.world).map((k, i) => k === were[i]).concat(!game.lands.icehenge.field.root.visible));
  r.again = await page.evaluate(() => {
    fresh();
    const { gems, field } = game.lands.icehenge;
    return { whole: gems.every(g => g.mark.hp > 0), shut: field.gates.every(g => g.broke < 0), s: Math.round(field.s) };
  });
  check(!r.sank, `whoever is knocked onto the ice stays on top of it, ${r.sank} frames under`);
  check(r.shut < 4 && r.one < 4, `a gate holds while one of its crystals does ${say([r.shut, r.one])}`);
  check(r.open > 20, `and lets through once the last is gone: ${r.open} m`);
  check(!r.back.dead && r.back.hull && r.back.broke && r.back.lost >= 0 && r.back.lost < 700, `whoever loses the hull goes on from a place not far back ${say(r.back)}`);
  check(!r.coral[0] && !r.coral[1] && r.coral[2], `coral breaks for a ship and for a shot, and does no harm ${say(r.coral)}`);
  check(!r.arm.early && r.arm.broke && r.arm.blows >= 5 && r.arm.blows < 10 && r.arm.gone, `an arm breaks the ice as it comes through, lets go after ${r.arm.blows} shots, and the ice closes behind it ${say(r.arm)}`);
  check(r.wave > 12 && r.long > 400, `the frozen wave can be flown through from end to end: ${r.long} m, with ${r.wave.toFixed(1)} m of room`);
  check(r.near < 600, `no more icicles than there is room for (${r.near})`);
  check(r.held && r.cracked && r.down, `cracked ice holds until it is shot open, and then lets one down ${say([r.held, r.cracked, r.down])}`);
  check(r.lid && r.bed > 1 && r.bed < 30 && r.past < 2890 && r.sunk, `down there one stays between the ice and the reef, and no way leads under a gate ${say([r.lid, r.bed, r.past])}`);
  check(r.froze > 28 && r.froze < 32 && r.bitten > 0.04 && r.bitten < 0.3 && r.meter !== 'none', `one is frozen through after ${r.froze} s, and then the hull goes, ${r.bitten} of it a second`);
  check(r.gate && r.up && r.warm === 0, `the crystal under the ice opens the gate, and up in the air one is warm again ${say([r.gate, r.up, r.warm])}`);
  check(!r.woke[0] && !r.woke[1] && r.woke[2] && !r.woke[3], `whoever is lost down there goes on over the ice ${say(r.woke)}`);
  check(r.home && r.left.every(k => k), `the portal behind leads home, which has everything back ${say([r.home, r.left])}`);
  check(r.again.whole && r.again.shut && r.again.s < 120, `and it is whole again the next time ${say(r.again)}`);
  check(!errors.length, 'no errors ' + errors.slice(0, 3).join(' | '));
  await page.close();
};

/** In through its portal at home, past the octopus, and home again with what it gives, with a save that has come so far. */
const visit = async ({ browser, url }) => {
  const won = (...beaten) => `localStorage.getItem('skyhenge-levels') ?? localStorage.setItem('skyhenge-levels', '${JSON.stringify({ all: false, first: 'interceptor', had: ['interceptor', 'dragonfly', 'phantom'], beaten })}')`,
    /** Flies at its portal from in front of it, and says where that led. */
    knock = page =>
      page.evaluate(async () => {
        await game.fetch('icehenge');
        game.goHome();
        for (let i = 0; i < 60; i++) game.tick(1 / 60);
        const d = game.home.doors.find(q => q.id === 'icehenge'),
          s = game.skiff;
        for (let i = 0; i < 90 && !game.passage.on; i++) {
          if (!i) s.pos.set(d.x + d.nx * 40, d.at.y, d.z + d.nz * 40);
          s.vel.set(-d.nx * 40, 0, -d.nz * 40);
          game.tick(1 / 60);
        }
        return { open: d.sheet.open, in: game.passage.on };
      }),
    early = await openGame(browser, url, { w: 320, h: 180, seed: 5, before: won('skyhenge', 'sandhenge') }),
    shut = await knock(early.page);
  check(!shut.open && !shut.in, `its portal is shut until Starhenge is free ${say(shut)}`);
  await early.context.close();
  const { page, errors } = await openGame(browser, url, { w: 640, h: 360, seed: 5, before: won('skyhenge', 'sandhenge', 'starhenge') }),
    has = () => page.evaluate(() => [game.progress.done('icehenge'), game.progress.has('vanguard')]),
    open = await knock(page);
  check(open.open && open.in, `and open from then on ${say(open)}`);
  for (let i = 0; i < 400 && (await page.evaluate(() => game.passage.on)); i++) await run(page, 15);
  check(await page.evaluate(() => game.stage === 'away' && game.level === 'icehenge' && game.state === 'PLAYING'), 'it leads to the frozen sea');
  await page.evaluate(teach);
  const secs = await page.evaluate(() => Math.round(pilot(290, () => game.lands.icehenge.octo.stage === 'fight')));
  check(secs > 40, `whoever gets to the end of the course is in the fight, after ${secs} s`);
  check(!(await page.evaluate(() => game.lands.icehenge.exits()?.length)), 'and nobody flies out of a fight');
  check(say(await has()) === '[false,false]', 'nothing is won by getting there');
  await page.addScriptTag({ path: path.join(ROOT, 'tests/octopilot.js') });
  let r;
  for (let t = 0; t < 420 && r?.stage !== 'free'; t += 30) r = await page.evaluate(() => octoRun('good', 30));
  check(r.stage === 'free', `the octopus is freed ${say(r)}`);
  await run(page, 360);
  check(say(await has()) === '[true,true]' && (await page.evaluate(() => game.ship === 'vanguard')), 'that wins the Hammer, which is flown at once');
  check(await homeward(page), 'and from the reef a portal leads home');
  await page.reload();
  await page.waitForFunction(() => window.game?.state === 'TITLE');
  check(say(await has()) === '[true,true]', 'it is all still so when the game is opened again');
  const again = await page.evaluate(async () => {
    await game.fetch('icehenge');
    game.go('icehenge', {});
    for (let i = 0; i < 60; i++) game.tick(1 / 60);
    const L = game.lands.icehenge,
      free = L.octo.stage;
    game.go('icehenge', L.restart());
    for (let i = 0; i < 60; i++) game.tick(1 / 60);
    return [free, L.octo.stage, Math.round(L.field.s) < 120, L.field.gates.every(g => g.broke < 0)];
  });
  check(say(again) === '["free","none",true,true]', `it stays a reef, and starting it over freezes it again ${say(again)}`);
  check(!errors.length, 'no errors ' + errors.slice(0, 3).join(' | '));
  await page.close();
};

/** The fight, the thaw and the way out, with somebody who is so so at it, and what each of them has to do. */
const fight = async (to, ships) => {
  const { page, errors } = await open(to, 3);
  await page.addScriptTag({ path: path.join(ROOT, 'tests/octopilot.js') });
  for (const ship of ships) {
    await page.evaluate(ship => {
      octoLog = null;
      game.pick(ship, true);
      game.go('icehenge', { late: true });
    }, ship);
    let r;
    for (let t = 0; t < 540 && r?.stage !== 'free'; t += 30) r = await page.evaluate(() => octoRun('average', 30));
    const secs = Object.values(r.secs).reduce((a, b) => a + b, 0);
    check(r.stage === 'free', `the ${ship} frees the octopus ${say(r)}`);
    check(secs > 90 && secs < 540 && r.deaths < 5, `in ${secs} s, with ${r.deaths} hulls lost`);
  }
  check(!errors.length, 'no errors ' + errors.slice(0, 3).join(' | '));
  await page.close();
};
/** What the octopus does, one thing at a time: that it moves, strikes, can be got away from, takes one under and takes hold of one, and what is kept when the hull goes. */
const grip = async to => {
  const { page, errors } = await open(to, 3);
  const r = await page.evaluate(() => {
    const L = game.lands.icehenge,
      { octo: O, kraken: K, field: F } = L,
      B = O.beast,
      s = game.skiff,
      ring = F.ring,
      o = { blows: {}, dodged: {} },
      fly = (n, f) => {
        for (let i = 0; i < n * 60; i++) {
          if (f?.(i / 60) === false) return i / 60;
          game.tick(1 / 60);
        }
        return -1;
      },
      safe = () => void (s.safe = 9),
      whole = () => void (s.hull = s.st.hull),
      // the ship hangs somewhere before it while it does one thing, and maybe rolls in time
      one = (name, args, [x, y, z], secs, roll = -1) => {
        let hit = 0;
        const on = s.damage;
        B.cut();
        B.shaken = false;
        K.at.copy(ring);
        K.rise('haul', 42);
        // (it has run up to the ship, as it does before each of those)
        B.after = true;
        fly(1.2, () => (s.pos.set(ring.x + x, ring.y + y, ring.z + z), s.vel.set(0, 0, 0), safe()));
        s.damage = (...a) => (hit++, on.call(s, ...a));
        s.safe = s.hurt = 0;
        B.script = B[name](...args);
        fly(secs, t => {
          if (roll < 0 || t < roll) {
            s.pos.set(ring.x + x, ring.y + y, ring.z + z);
            s.vel.set(0, 0, 0);
          } else if (t < roll + 0.02) {
            s.safe = s.hurt = 0;
            game.rollBuffer = 0.1;
          }
          if (roll < 0) s.safe = 0;
          whole();
        });
        s.damage = on;
        return hit;
      };
    game.go('icehenge', { late: true });
    fly(7, safe);
    o.marks = B.left('ice');
    // it goes about, and not only on the spot
    let was = K.at.clone(),
      gone = 0,
      under = 0;
    fly(26, () => {
      safe();
      gone += Math.min(3, K.at.distanceTo(was));
      was.copy(K.at);
      under += K.up <= 0 ? 1 / 60 : 0;
    });
    o.moved = [Math.round(gone), +under.toFixed(1)];
    for (const [name, args, at, secs] of [
      ['slam', [], [0, 36, 150], 2.2],
      ['sweep', [], [0, 30, 140], 3],
      ['stabs', [1], [0, 40, 150], 2],
      ['clap', [], [0, 36, 140], 2.6],
      ['ring', [], [0, 14, 120], 3.4],
      ['rift', [1], [0, 14, 150], 3.6],
      ['volley', [], [0, 40, 150], 4],
      ['jet', [], [0, 40, 150], 4.5],
      ['leap', [false], [0, 30, 150], 3],
      ['burst', [], [0, 30, 150], 3],
    ])
      o.blows[name] = one(name, args, at, secs);
    for (const [name, args, at, secs, roll] of [
      ['slam', [], [0, 36, 150], 1.9, 1.0],
      ['stabs', [1], [0, 40, 150], 1.6, 0.8],
      ['sweep', [], [0, 30, 140], 1.9, 1.15],
    ])
      o.dodged[name] = Math.min(...[0, 0.12, 0.24].map(k => one(name, args, at, secs, roll + k)));
    L.struck(B.marks[0], 999, 'shot');
    fly(2, safe);
    L.down();
    fly(4, safe);
    o.kept = [O.stage, B.left('ice'), s.dead, K.mine[0]];
    for (const m of B.marks.slice(0, 4)) L.struck(m, 999, 'shot');
    fly(9, safe);
    o.deep = [B.part, F.below, B.marks.slice(4, 7).filter(m => m.alive).length];
    for (const m of B.marks.slice(4, 7)) L.struck(m, 999, 'shot');
    fly(3, safe);
    s.pos.set(ring.x + 40, ring.y + 50, ring.z + 150);
    F.below = false;
    fly(7, safe);
    // while there is ink on it nothing gets through that
    o.head = [B.part, B.marks[7].alive, L.struck(B.marks[7], 50, 'shot')];
    B.cut();
    B.script = B.tired();
    fly(1, safe);
    o.bare = B.marks.slice(7).filter(m => m.alive).length;
    const grab = () => {
      B.cut();
      K.at.copy(ring);
      s.pos.set(ring.x, ring.y + 50, ring.z + 130);
      B.script = B.grab();
      return fly(5, () => {
        s.safe = 0;
        whole();
        s.vel.set(0, 0, 0);
        return !B.held;
      });
    };
    o.grab = +grab().toFixed(1);
    o.early = O.hint;
    s.hull = s.st.hull;
    fly(1.5);
    o.hint = O.hint;
    o.hurt = s.hull < s.st.hull;
    game.rollBuffer = 0.08;
    fly(0.1);
    o.free = !B.held;
    fly(2, safe);
    o.again = +grab().toFixed(1);
    o.thrown = +fly(8, () => (whole(), B.held > 0)).toFixed(1);
    return o;
  });
  check(r.marks === 4 && r.moved[0] > 400 && r.moved[1] > 1, `it has four crystals on its arms, and goes about, over the ice and under it ${say(r.moved)}`);
  check(Object.values(r.blows).every(n => n > 0), `whoever hangs there is hit by all it does ${say(r.blows)}`);
  check(Object.values(r.dodged).every(n => n === 0), `and by nothing after a roll in time ${say(r.dodged)}`);
  check(say(r.kept) === '["fight",3,false,1]', `an arm that is free stays free when the hull goes ${say(r.kept)}`);
  check(say(r.deep) === '["deep",true,3]', `after its arms it takes one under the ice, where there are three more ${say(r.deep)}`);
  check(say(r.head) === '["head",false,false]' && r.bare === 3, `then it is its head, which can only be got at when it is out of breath ${say([r.head, r.bare])}`);
  check(r.grab > 0 && r.hurt && !r.early && r.hint, `it takes hold of a ship, and whoever stays in its grip is told what to do: ${r.hint}`);
  check(r.free, 'a roll gets one out of it');
  check(r.again > 0 && r.thrown > 3 && r.thrown < 6, `and whoever does nothing is thrown after ${r.thrown} s`);
  check(!errors.length, 'no errors ' + errors.slice(0, 3).join(' | '));
  await page.close();
};
/** What the octopus brings with it: how it comes out of the ice, the mark before each of its blows, rings and bombs over the ice and under it, and its colors once it is free. */
const arena = async to => {
  const { page, errors } = await open(to, 3);
  const r = await page.evaluate(() => {
    const L = game.lands.icehenge,
      { octo: O, kraken: K, field: F } = L,
      B = O.beast,
      s = game.skiff,
      ring = F.ring,
      V = ring.constructor,
      o = { marks: {}, late: {}, rings: [], bombs: [] },
      fly = (n, f) => {
        for (let i = 0; i < n * 60; i++) {
          if (f?.(i / 60) === false) return i / 60;
          game.tick(1 / 60);
        }
        return -1;
      },
      safe = () => void (s.safe = 9);
    // what is only seen at the end has been to the graphics chip long before that
    game.go('icehenge', {});
    fly(1, () => (safe(), game.draw()));
    o.unseen = L.unseen.length;
    o.hidden = !K.root.visible && !O.rings.on;
    // how it comes out: every arm is somewhere else from one moment to the next, and no two do the same
    for (const g of F.gates) g.broke = 99;
    L.most = 5000;
    L.set(4760);
    s.pos.set(ring.x, ring.y + 34, ring.z + 560);
    const were = Array.from({ length: 8 }, () => new V()),
      tip = new V(),
      way = new V();
    o.still = o.high = 0;
    o.near = 1e9;
    let seen = 0;
    fly(30, () => {
      safe();
      const t = L.finale.t;
      if (O.stage === 'fight') return false;
      game.rig.yaw = game.inp.yaw = 0;
      if (t < 0 || t > 5) s.vel.set(0, 0, -60);
      if (t < 5.8 || t > 10) return;
      seen++;
      o.high = Math.max(o.high, K.high);
      o.near = Math.min(o.near, Math.hypot(s.pos.x - K.at.x, s.pos.z - K.at.z));
      let slow = 0;
      were.forEach((w, a) => {
        K.bone(a, 18, tip).sub(K.at);
        if (way.copy(tip).sub(w).length() < 0.15) slow++;
        w.copy(tip);
      });
      if (slow > 4) o.still++;
    });
    o.still = +(o.still / seen).toFixed(2);
    o.stage = O.stage;
    // the mark on the ship: before each blow in time, and a roll that waits for it gets away
    const one = (name, args, [y, z], secs, roll) => {
      let hit = -1,
        mark = -1,
        rolled = 0;
      const on = s.damage;
      B.cut();
      B.shaken = false;
      K.at.copy(ring);
      K.rise('haul', 42);
      B.after = true;
      fly(1.2, () => (s.pos.set(ring.x, ring.y + y, ring.z + z), s.vel.set(0, 0, 0), safe()));
      s.safe = s.hurt = 0;
      s.damage = (...a) => (hit < 0 && (hit = now), on.call(s, ...a));
      let now = 0,
        lands = 0;
      B.script = B[name](...args);
      fly(secs, t => {
        now = t;
        if (!rolled) {
          s.pos.set(ring.x, ring.y + y, ring.z + z);
          s.vel.set(0, 0, 0);
          s.safe = 0;
        }
        s.hull = s.st.hull;
        const d = game.danger();
        if (d && hit < 0) lands = t + d.tti;
        if (d && d.tti < d.win && mark < 0) {
          mark = t;
          if (roll) {
            rolled = 1;
            s.safe = s.hurt = s.rollCd = 0;
            s.tricks = 3;
            game.rollBuffer = 0.1;
          }
        }
      });
      s.damage = on;
      return [mark, hit, lands].map(x => +x.toFixed(2));
    };
    for (const [name, args, at, secs] of [
      ['slam', [], [36, 150], 2.2],
      ['sweep', [], [30, 140], 3],
      ['stabs', [1], [40, 150], 2],
      ['clap', [], [36, 140], 2.6],
      ['ring', [], [14, 120], 3.4],
      ['leap', [false], [30, 150], 3],
      ['grab', [], [50, 130], 4],
    ]) {
      o.marks[name] = one(name, args, at, secs, false);
      if (name !== 'ring') o.late[name] = [0, 1, 2].map(() => one(name, args, at, secs, true)[1]);
    }
    // each ring, flown through from in front of it, and each bomb
    B.cut();
    B.script = (function* () {
      while (true) yield;
    })();
    const on = (at, d, t) => s.pos.copy(at).addScaledVector(d, 30 - t * 84);
    for (const g of O.rings.all) {
      const d = new V(0, 0, 1).applyQuaternion(g.q);
      K.at.set(ring.x - (g.at.x - ring.x) * 0.5, 240, ring.z - (g.at.z - ring.z) * 0.5);
      s.hull = 1;
      s.boost = 0;
      s.safe = 9;
      g.t = 99;
      let least = 1e9;
      fly(0.8, t => {
        F.below = g.at.y < 240;
        on(g.at, d, t);
        s.vel.copy(d).multiplyScalar(-84);
        L.deep.cold = 0;
        least = Math.min(least, F.ice.gap(s.pos, 20));
      });
      o.rings.push([g.at.y < 240, +(s.hull / s.st.hull).toFixed(2), +s.boost.toFixed(1), g.t < 1, +least.toFixed(0)]);
    }
    for (const { c } of O.bombs) {
      game.charges = 0;
      F.below = c.p.y < 240;
      fly(0.3, () => {
        safe();
        s.pos.copy(c.p);
        s.vel.set(0, 0, 0);
        F.below = c.p.y < 240;
      });
      o.bombs.push([c.p.y < 240, c.away > 0]);
    }
    F.below = false;
    // free: nothing of all that is left, and its colors come and go
    game.go('icehenge', { free: true });
    fly(1, safe);
    o.left = [O.rings.on, O.bombs.length];
    const tones = new Set();
    fly(80, () => (safe(), (s.hull = s.st.hull), tones.add(K.tone)));
    o.tones = [...tones];
    return o;
  });
  check(r.unseen === 0 && r.hidden, `what only the end shows is with the graphics chip long before ${say([r.unseen, r.hidden])}`);
  check(r.stage === 'fight' && r.high > 90 && r.near > 60, `it bursts out of the ice ${Math.round(r.high)} m high and comes down in front of the ship, not on it ${say(r.near)}`);
  check(r.still < 0.05, `and its arms are never still while it does ${say(r.still)}`);
  check(Object.values(r.marks).every(([mark, hit, lands]) => mark >= 0 && hit - mark > 0.3 && hit - lands > -0.15 && hit - lands < 0.7), `the mark is on the ship before each blow lands, and knows when: seen, hit, foretold ${say(r.marks)}`);
  check(Object.values(r.late).every(l => l.every(h => h < 0)), `and whoever rolls when they see it is hit by nothing ${say(r.late)}`);
  check([true, false].every(under => r.rings.filter(g => g[0] === under).length >= 3) && r.rings.every(g => g[1] >= 0.15 && g[2] > 0 && g[3]), `rings over the ice and under it mend and push ${say(r.rings)}`);
  check([true, false].every(under => r.bombs.filter(b => b[0] === under).length >= 2) && r.bombs.every(b => b[1]), `and there are bombs on both sides ${say(r.bombs)}`);
  check(!r.left[0] && !r.left[1], 'none of which is left in the reef');
  check(r.tones.includes('own') && r.tones.length >= 3, `where it takes on the colors of what it swims by and its own again ${say(r.tones)}`);
  check(!errors.length, 'no errors ' + errors.slice(0, 3).join(' | '));
  await page.close();
};
/** How it carries itself in its fight: it does not turn with whoever flies round it, keeps away between its attacks and comes close for them, and its arms bend like arms. */
const bearing = async to => {
  const { page, errors } = await open(to, 11);
  const r = await page.evaluate(() => {
    game.go('icehenge', { late: true });
    const L = game.lands.icehenge,
      { octo: O, kraken: K } = L,
      B = O.beast,
      s = game.skiff,
      o = { off: 0, back: 0, n: 0, close: 0, apart: 0, apartN: 0, rushes: 0, bend: 0, twist: 0, longest: 0 },
      v = () => s.pos.clone(),
      P = Array.from({ length: 20 }, v),
      U = Array.from({ length: 20 }, v),
      t0 = v(),
      t1 = v();
    for (let i = 0; i < 250; i++) game.tick(1 / 60);
    const told = B.onTell;
    B.onTell = (...a) => (a[0] === 'rush' && o.rushes++, told(...a));
    let was = s.pos.clone(),
      round = 0;
    for (let i = 0; i < 60 * 70 && O.stage === 'fight'; i++) {
      // round it at the pace of a ship that takes its time
      round += 0.28 / 60;
      const at = was.clone().set(K.at.x + Math.sin(round) * 170, 296, K.at.z + Math.cos(round) * 170).sub(s.pos);
      s.pos.add(at.clampLength(0, 62 / 60));
      s.vel.set(0, 0, 0);
      s.hull = s.st.hull;
      s.safe = 9;
      for (const m of B.marks) if (m.alive) m.hp = Math.max(m.hp, 50);
      game.tick(1 / 60);
      const dx = s.pos.x - K.at.x,
        dz = s.pos.z - K.at.z,
        far = Math.hypot(dx, dz),
        f = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - K.yaw), Math.cos(Math.atan2(dx, dz) - K.yaw)));
      if (K.up <= 0 || K.loose) continue;
      o.n++;
      if (f > Math.PI / 3) o.off++;
      if (f > (Math.PI * 2) / 3) o.back++;
      if (!B.after && B.blows.length === 0) ((o.apart += far), o.apartN++);
      if (i % 3) continue;
      for (let a = 0; a < 8; a++) {
        for (let b = 0; b < 20; b++) {
          const q = (a * 20 + b) * 4;
          P[b].set(K.data[q], K.data[q + 1], K.data[q + 2]).applyMatrix4(K.root.matrixWorld);
          U[b].set(K.data[q + 640], K.data[q + 641], K.data[q + 642]).transformDirection(K.root.matrixWorld);
        }
        for (let b = 1; b < 19; b++) {
          t0.subVectors(P[b], P[b - 1]).normalize();
          t1.subVectors(P[b + 1], P[b]).normalize();
          o.bend = Math.max(o.bend, t0.angleTo(t1));
          const t = t0.add(t1).normalize();
          o.twist = Math.max(o.twist, U[b - 1].clone().addScaledVector(t, -U[b - 1].dot(t)).angleTo(U[b].clone().addScaledVector(t, -U[b].dot(t))));
        }
      }
    }
    return { ...o, off: +(o.off / o.n).toFixed(2), back: +(o.back / o.n).toFixed(2), apart: Math.round(o.apart / o.apartN), bend: +o.bend.toFixed(2), twist: +o.twist.toFixed(2) };
  });
  check(r.off > 0.15 && r.back > 0.02, `one gets round to its side and behind it ${say(r)}`);
  check(r.rushes >= 2 && r.apart > 140, `it keeps away between its attacks, and runs up for them: ${r.apart} m, ${r.rushes} times`);
  check(r.bend < 1.8 && r.twist < 0.7, `and no arm is ever kinked or wrung: ${r.bend} and ${r.twist}`);
  check(!errors.length, 'no errors ' + errors.slice(0, 3).join(' | '));
  await page.close();
};
/** The end of it: the octopus leaps and dives with all of its arms, the sea answers, it swims whole in the water of the great wave, nobody looks back in there, and nothing slows that down. */
const wave = async to => {
  const { page, errors } = await open(to, 3);
  const r = await page.evaluate(() => {
    const L = game.lands.icehenge,
      { octo: O, kraken: K } = L,
      s = game.skiff,
      v = () => s.pos.clone(),
      _a = v(),
      _b = v(),
      // how high the highest of it is over the sea, and the longest way from one of its bones to the next
      top = () => {
        let y = K.at.y - 240;
        for (let a = 0; a < 8; a++) for (let b = 0; b < 20; b++) y = Math.max(y, K.bone(a, b, _a).y - 240);
        return y;
      },
      gap = () => {
        let m = 0;
        for (let a = 0; a < 8; a++) {
          m = Math.max(m, K.bone(a, 0, _a).distanceTo(K.at) - 12);
          for (let b = 0; b < 19; b++) m = Math.max(m, K.bone(a, b, _a).distanceTo(K.bone(a, b + 1, _b)));
        }
        return m;
      },
      ride = back => {
        const o = { secs: 0, yaw: 0, dry: 0, wet: 0, near: 1e9, gap: 0, dives: [], late: 0 };
        game.go('icehenge', { late: true });
        for (let i = 0; i < 200; i++) game.tick(1 / 60);
        O.skip(9);
        O.beast.marks[9].alive = true;
        L.struck(O.beast.marks[9], 999, 'shot');
        let n = O.splashes.count,
          since = -1,
          flew = false;
        for (let i = 0; i < 60 * 70 && (O.stage !== 'free' || O.at < 7); i++) {
          if (O.stage === 'ride' && back) game.rig.gaze(0.2, 0);
          if (O.stage === 'ride' && back) s.vel.z = Math.max(s.vel.z, 30);
          game.tick(1 / 60);
          if (K.loose) o.gap = Math.max(o.gap, gap());
          // a leap is over when it has gone in: from then on, how long any of it is still out
          if (O.flying) flew = true;
          else if (flew) {
            if (since < 0) since = i;
            if (top() < 1 || i - since > 240) {
              o.dives.push([+((i - since) / 60).toFixed(1), !O.splashes.last.out && O.splashes.last.at.distanceTo(_a.copy(K.at).setY(240)) < 160, O.splashes.count - n]);
              ((flew = false), (since = -1), (n = O.splashes.count));
            }
          }
          if (O.stage !== 'ride') continue;
          o.secs += 1 / 60;
          if (O.at < 3.5) continue;
          o.yaw = Math.max(o.yaw, Math.abs(Math.atan2(Math.sin(game.rig.yaw), Math.cos(game.rig.yaw))));
          // whether each part of it is in the water, while it is in there
          if (O.breaker.within.w > 0.99) for (let a = 0; a < 8; a++) for (let b = 0; b < 20; b += 3) {
            const p = K.bone(a, b, _a),
              m = O.breaker.middle(-2400 - p.z, _b);
            Math.hypot((p.x - m.x) / 1.3, p.y - m.y) > 58 * ((m.y - 240) / 55) - 3 ? o.wet++ : o.dry++;
          }
          o.near = Math.min(o.near, s.pos.z - K.at.z);
        }
        o.stage = O.stage;
        o.secs = +o.secs.toFixed(1);
        o.gap = +o.gap.toFixed(1);
        return o;
      };
    return [ride(false), ride(true)];
  });
  const [still, back] = r;
  check(still.stage === 'free' && back.stage === 'free' && Math.abs(still.secs - back.secs) < 1.5, `the wave takes everybody out in the same time, whatever they do ${say(r)}`);
  check(back.yaw < 0.9, 'and nobody turns round in it');
  check(r.every(o => o.dives.length === 2 && o.dives.every(([secs, splash, n]) => secs < 2.5 && splash && n >= 2)), `it leaps and dives before the wave and after it, with no arm left over the water, and the sea answers ${say(r.map(o => o.dives))}`);
  check(r.every(o => o.gap < 9), 'its arms and its body are never apart');
  check(still.wet > 500 && still.dry / (still.wet + still.dry) < 0.04, `the octopus is in the water of the wave with all of it ${still.wet} ${still.dry}`);
  check(still.near > 60, 'and ahead of the ship');
  check(!errors.length, 'no errors ' + errors.slice(0, 3).join(' | '));
  await page.close();
};

/** The free reef: deep and shallow, with its ways kept open, and full wherever one flies. */
const reef = async to => {
  const { page, errors } = await open(to, 7);
  const r = await page.evaluate(() => {
    game.go('icehenge', { free: true });
    const L = game.lands.icehenge,
      { field: F, reef, kraken: K, octo: O } = L,
      { fishes, corals, caverns } = O.lagoon,
      s = game.skiff,
      deep = (x, along) => 240 - reef.ground(x, -2400 - along),
      o = { dry: 0, flat: 0, mid: 0, far: 0 };
    for (let i = 0; i < 60; i++) game.tick(1 / 60);
    for (let x = -700; x <= 700; x += 20)
      for (let a = 5900; a < 9400; a += 20) {
        const d = deep(x, a);
        o[d < 0 ? 'dry' : d < 14 ? 'flat' : d < 60 ? 'mid' : 'far']++;
      }
    // along the octopus's own round
    o.round = 1e9;
    for (let i = 0; i < 1800; i++) {
      game.tick(1 / 60);
      s.hull = s.st.hull;
      if (i % 10 === 0) o.round = Math.min(o.round, 240 - reef.ground(K.at.x, K.at.z));
    }
    // a flight through it under water, from place to place, as high over the floor as anybody would
    const kinds = new Set(),
      plants = new Set();
    o.least = 1e9;
    o.in = 1e9;
    o.hurt = 0;
    o.calls = o.tris = 0;
    for (const [x, a, yaw] of [
      [-300, 6400, 0],
      [-430, 7500, 0.3],
      [330, 7200, -0.5],
      [100, 8300, 0.4],
    ]) {
      F.below = true;
      s.pos.set(x, Math.min(232, 240 - deep(x, a) + 10), -2400 - a);
      for (let i = 0; i < 480; i++) {
        const f = [-Math.sin(yaw), -Math.cos(yaw)],
          y = Math.min(233, Math.max(reef.ground(s.pos.x, s.pos.z), reef.ground(s.pos.x + f[0] * 35, s.pos.z + f[1] * 35)) + 9);
        s.yaw = game.rig.yaw = game.inp.yaw = yaw;
        game.rig.pitch = game.inp.pitch = Math.max(-0.5, Math.min(0.5, (y - s.pos.y) * 0.03));
        s.vel.set(f[0] * 45, (y - s.pos.y) * 1.6, f[1] * 45);
        game.tick(1 / 60);
        o.in = Math.min(o.in, s.pos.y - reef.ground(s.pos.x, s.pos.z));
        if (i < 120 || i % 30) continue;
        let n = 0;
        for (const k of fishes.all)
          for (const h of k.schools)
            if (h.at.distanceTo(s.pos) < 130) {
              n++;
              kinds.add(k.kind.id);
            }
        o.least = Math.min(o.least, n);
        corals.near.forEach((k, j) => k.g.instanceCount && plants.add(j));
        const { calls, triangles } = (game.renderer ?? game.gl).info.render;
        o.calls = Math.max(o.calls, calls);
        o.tris = Math.max(o.tris, triangles);
      }
      o.hurt += s.st.hull - s.hull;
      s.hull = s.st.hull;
    }
    o.kinds = kinds.size;
    o.plants = plants.size;
    o.cold = L.deep.cold;
    // one of its rocks, flown at from either side and from above
    o.rocks = caverns.blocks.length;
    o.inside = 0;
    for (const b of caverns.blocks.slice(0, 8))
      for (const [dx, dz] of [
        [1, 0.2],
        [-0.3, 1],
      ]) {
        const at = s.pos.clone().set(b.at.x, Math.min(230, b.at.y + 12), b.at.z);
        s.pos.set(at.x + dx * 70, Math.max(at.y, reef.ground(at.x + dx * 70, at.z + dz * 70) + 6), at.z + dz * 70);
        for (let i = 0; i < 150; i++) {
          s.vel.copy(at).sub(s.pos).setLength(40);
          s.safe = 0;
          s.hull = s.st.hull;
          game.tick(1 / 60);
          if (b.far(s.pos) < -1.5) o.inside++;
        }
      }
    return o;
  });
  check(r.dry > 60 && r.flat > 900 && r.mid > 2500 && r.far > 500, `some of it stands out of the sea, and most is from just under it to deep down ${say(r)}`);
  check(r.round > 20, `the octopus has water under it all the way round, ${Math.round(r.round)} m at least`);
  check(r.in > 0.5, 'the floor is never flown through');
  check(r.least >= 8 && r.kinds >= 14, `there are never fewer than ${r.least} shoals about, and ${r.kinds} kinds of animals on one flight`);
  check(r.plants >= 11, `and ${r.plants} kinds of coral and grass`);
  check(!(r.cold > 0), 'nobody freezes in it');
  check(r.rocks > 15 && !r.inside, `its ${r.rocks} rocks stop a ship ${r.inside}`);
  check(!errors.length, 'no errors ' + errors.slice(0, 3).join(' | '));
  await page.close();
};

/** `ICE_PARTS=grip,fight` runs only those. */
const PARTS = { through: to => Promise.all([0, 1, 2].map(i => through(to, SHIPS.filter((_, k) => k % 3 === i)))), rules, places, visit, grip, bearing, arena, wave, reef, fight: to => fight(to, FIGHT) };
export default async to => {
  await Promise.all((process.env.ICE_PARTS?.split(',') ?? Object.keys(PARTS)).map(k => PARTS[k](to)));
};
