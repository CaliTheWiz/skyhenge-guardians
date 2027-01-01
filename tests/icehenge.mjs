/* Icehenge's course: a pilot with a pair of thumbs gets from the first ice to the octopus in every ship, the gates hold until their crystals are gone, nothing that moves comes
   without a word, what swims below is always there to be seen, and whoever loses the hull goes on from the last stop, and what lives there keeps clear of the ice. */
import { check, homeward, openGame, shot } from './lib.mjs';

const say = o => JSON.stringify(o),
  SHIPS = (process.env.ICE_SHIPS ?? 'interceptor,vanguard,phantom,orrery,dragonfly,needle,shard').split(',');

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
          gem = g && g.s - a < 330 ? L.gems.filter(k => F.gates[k.gate] === g && k.mark.hp > 0).sort((p, q) => p.mark.pos.distanceTo(s.pos) - q.mark.pos.distanceTo(s.pos))[0] : null,
          foe = L.nautili.marks.filter(m => m.alive && m.pos.z < s.pos.z - 30 && m.pos.distanceTo(s.pos) < 200)[0],
          aim = gem?.mark.pos ?? null;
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
        o = { deaths: 0, hits: 0, seen: 0, all: 0, gates: [] },
        down = L.down.bind(L),
        on = s.onDamage;
      L.down = () => (L.outT < 0 && o.deaths++, down());
      s.onDamage = (...a) => (o.hits++, on(...a));
      o.secs = pilot(200, i => {
        // how far the shadow is from where one looks
        if (L.field.s > 350 && L.finale.t < 0 && i % 30 === 0) {
          o.all++;
          const d = s.pos.z - L.kraken.at.z;
          if (L.kraken.shown > 0.9 && d > -60 && d < 420 && Math.abs(L.kraken.at.x - s.pos.x) < 190) o.seen++;
        }
        L.field.gates.forEach((g, k) => g.broke >= 0 && !o.gates[k] && (o.gates[k] = Math.round(i / 60)));
        return L.finale.over;
      });
      o.secs = Math.round(o.secs);
      o.s = Math.round(L.field.s);
      if (o.secs < 0) o.stuck = { x: Math.round(s.pos.x - mid(L.field.s)), y: Math.round(s.pos.y - 240), v: Math.round(s.vel.length()), yaw: +game.rig.yaw.toFixed(1), pitch: +game.rig.pitch.toFixed(1), gap: +L.field.ice.gap(s.pos, 30).toFixed(1), want: want?.toArray().map(q => +q.toFixed(1)) };
      L.down = down;
      s.onDamage = on;
      return o;
    }, ship);
    if (r.secs < 0) await shot(page, `icehenge-stuck-${ship}`);
    check(r.secs > 40 && r.secs < 230, `the ${ship} gets from the first ice to the octopus ${say(r)}`);
    check(r.deaths < 4 && r.hits > 0, `and it is neither deadly nor tame`);
    check(r.seen / r.all > 0.8, `and the shadow was there to be seen nearly all the way: ${r.seen} of ${r.all}`);
  }
  if (ships.includes('interceptor')) await shot(page, 'icehenge-octopus');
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
    // what lives there has somewhere to be
    const at = new s.pos.constructor(),
      m = L.folk.penguins.mesh.instanceMatrix.array;
    o.folk = 0;
    o.inIce = 0;
    o.near = [];
    for (let k = 100; k < 5300; k += 260) {
      L.set(k);
      s.safe = 99;
      run(0.2);
      const n = L.folk.penguins.mesh.count;
      for (let i = 0; i < n; i++) {
        at.set(m[i * 16 + 12], m[i * 16 + 13] + 1.5, m[i * 16 + 14]);
        o.folk++;
        if (F.ice.gap(at, 2) < 0) o.inIce++;
      }
      o.near.push(L.loose.mesh.count);
    }
    o.near = [Math.min(...o.near), Math.max(...o.near)];
    L.set(0);
    s.safe = 99;
    run(0.2);
    return o;
  });
  r.home = await homeward(page);
  r.left = await page.evaluate(() => (({ colliders, trees, rings, hoops, realm }) => [colliders, trees, rings, hoops, realm, game.camera.far])(game.world).map((k, i) => k === were[i]).concat(!game.lands.icehenge.field.root.visible));
  r.again = await page.evaluate(() => {
    fresh();
    const { gems, field } = game.lands.icehenge;
    return { whole: gems.every(g => g.mark.hp > 0), shut: field.gates.every(g => g.broke < 0), s: Math.round(field.s) };
  });
  check(r.shut < 4 && r.one < 4, `a gate holds while one of its crystals does ${say([r.shut, r.one])}`);
  check(r.open > 20, `and lets through once the last is gone: ${r.open} m`);
  check(!r.back.dead && r.back.hull && r.back.broke && r.back.lost >= 0 && r.back.lost < 700, `whoever loses the hull goes on from a place not far back ${say(r.back)}`);
  check(r.folk > 100 && r.inIce < r.folk * 0.01, `the penguins stand on the ice and not in it: ${r.inIce} of ${r.folk}`);
  check(r.near[1] < 600, `no more icicles than there is room for ${say(r.near)}`);
  check(r.home && r.left.every(k => k), `the portal behind leads home, which has everything back ${say([r.home, r.left])}`);
  check(r.again.whole && r.again.shut && r.again.s < 120, `and it is whole again the next time ${say(r.again)}`);
  check(!errors.length, 'no errors ' + errors.slice(0, 3).join(' | '));
  await page.close();
};

export default async to => {
  await Promise.all([...[0, 1, 2].map(i => through(to, SHIPS.filter((_, k) => k % 3 === i))), rules(to)]);
};
