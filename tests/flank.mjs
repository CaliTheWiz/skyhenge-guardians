/* Nobody has to fight a boss face to face: the Sky Dragon, the Void Titan and the Void Scorpion turn at a pace of their own, stop, and only after a while
   look where you have got to, so that whoever flies round one gets behind it, and it does have to come round in the end. And between attacks they keep
   their distance, which they close to strike. The ship here circles each of them at a speed every ship has, and then hangs in front of it. */
import { check, openGame } from './lib.mjs';

/** Flies round one boss for a while. `how` is 'round' or 'still'. Gives shares of the time and metres. */
const watch = ([who, how, secs, far]) => {
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)),
    s = game.skiff,
    V = () => s.pos.clone(),
    boss = {
      dragon: () => ({ at: game.keeper.pos, yaw: game.keeper.yaw.x, head: Math.atan2(game.keeper.face.x, game.keeper.face.z), on: game.keeper.phase === 'fight' && ['hold', 'stand'].includes(game.keeper.mode), busy: !!game.keeper.move, name: game.keeper.move, free: game.keeper.winded <= 0 && game.keeper.stun <= 0 }),
      titan: () => ({ at: game.warden.home, yaw: game.warden.yaw, head: game.warden.yaw, on: ['sky', 'last'].includes(game.warden.phase), busy: game.warden.charge > 0 || game.warden.shotN > 0, name: 'volley', free: true }),
      scorpion: () => ({ at: game.sand.boss.pos, yaw: game.sand.boss.yaw, head: game.sand.boss.yaw, on: game.sand.boss.mode === 'fight', busy: game.sand.boss.move !== 'walk', name: game.sand.boss.move, free: true }),
    }[who.split('/')[0]];
  game.draw = () => {};
  game.toTitle();
  game.pick('interceptor');
  if (who === 'scorpion') {
    game.goSand(true, true);
    const d = game.sand;
    d.boss.wake = () => {};
    d.state = 'chase';
    d.gorge.last = 1e9;
    d.gorge.jump(d.gorge.long - 1);
    d.gorge.den.put(-80, 30, 0, s.pos);
    d.boss.corner();
    for (let i = 0; i < 720 && d.boss.mode !== 'fight'; i++) game.tick(1 / 60);
    delete d.boss.wake;
  } else {
    game.checkpoint = { ship: game.ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at: who === 'dragon' ? 'keeper' : 'warden' };
    game.start(true);
    if (game.state === 'PAUSED') game.resume();
    for (let i = 0; i < 1500 && who === 'dragon' && game.keeper.phase !== 'fight'; i++) ((s.hull = s.st.hull), game.tick(1 / 60));
    if (who !== 'dragon') {
      const w = game.warden;
      for (let i = 0; i < 270; i++) ((s.hull = s.st.hull), game.tick(1 / 60));
      for (const n of w.nodes) (n.up = n.alive = n.g.visible = n.tether.visible = false), n.shield.hide();
      w.shield.hide();
      w.lap = Math.PI / 2;
      if (who === 'titan/sky') w.home.set(0, 170, 180);
      w.go(who.split('/')[1], game);
      s.pos.copy(w.home).add({ x: 0, y: 0, z: 60 });
    }
  }
  const out = { on: 0, behind: 0, longest: 0, turning: 0, idle: [], least: 999, strike: [], moves: {}, most: 0 };
  let run = 0,
    was = null,
    busy = false,
    low = 0;
  const to = V(),
    lag = V();
  for (let i = 0; i < secs * 60; i++) {
    const b = boss();
    s.hull = s.st.hull;
    s.safe = 9;
    const x = s.pos.x - b.at.x,
      z = s.pos.z - b.at.z,
      d = Math.hypot(x, z) || 1;
    if (how === 'round') {
      // round it at 45 m/s, working in or out to the distance it keeps
      const out = Math.max(-1, Math.min(1, (far - d) / 12));
      to.set(x / d * out - (z / d), Math.max(-0.5, Math.min(0.5, (b.at.y + 4 - s.pos.y) / 20)), z / d * out + x / d).normalize().multiplyScalar(45);
    } else if (!b.on && d > 90) to.set(-x / d * 40, 0, -z / d * 40);
    else to.set(0, 0, 0);
    if (how === 'round' && b.on) to.add(lag); // and keeps up with it
    s.vel.copy(to);
    const ax = b.at.x,
      az = b.at.z;
    game.tick(1 / 60);
    lag.set(boss().at.x - ax, 0, boss().at.z - az).multiplyScalar(60).clampLength(0, 40);
    const n = boss(),
      off = Math.abs(wrap(Math.atan2(s.pos.x - n.at.x, s.pos.z - n.at.z) - n.yaw));
    if (!n.on) {
      run = 0;
      was = null;
      continue;
    }
    out.on++;
    if (off > 1.75) (out.behind++, run++, (out.longest = Math.max(out.longest, run)));
    else run = 0;
    if (was !== null) {
      const v = Math.abs(wrap(n.yaw - was)) * 60;
      if (v > 0.12) out.turning++;
      out.most = Math.max(out.most, v);
    }
    was = n.yaw;
    const gap = n.at.distanceTo(s.pos);
    out.least = Math.min(out.least, gap);
    if (!n.busy && n.free) out.idle.push(gap);
    if (n.busy && !busy) out.moves[n.name] = (out.moves[n.name] ?? 0) + 1;
    busy = n.busy;
  }
  const mid = l => (l.length ? Math.round(l.sort((a, b) => a - b)[l.length >> 1]) : null);
  return { secs: +(out.on / 60).toFixed(0), behind: +(out.behind / out.on).toFixed(2), longest: +(out.longest / 60).toFixed(1), turning: +(out.turning / out.on).toFixed(2), most: +out.most.toFixed(2), least: Math.round(out.least), idle: mid(out.idle), moves: out.moves };
};

export default async ({ browser, url }) => {
  const got = {};
  await Promise.all(
    ['dragon', 'titan/sky', 'titan/last', 'scorpion'].map(async who => {
      const { page, context, errors } = await openGame(browser, url, { w: 300, h: 200, seed: 5, desert: who === 'scorpion' });
      for (const how of ['round', 'still']) got[`${who} ${how}`] = await page.evaluate(watch, [who, how, who === 'dragon' ? 120 : 45, who === 'titan/last' ? 60 : 70]);
      check(!errors.length, `no errors ${errors.slice(0, 2)}`);
      await context.close();
    }),
  );
  const all = Object.entries(got),
    say = f => all.filter(([k]) => f.test(k)).map(([k, v]) => `${k} ${JSON.stringify(v)}`).join('\n       '),
    round = all.filter(([k]) => / round/.test(k)).map(([, v]) => v);
  check(round.every(v => v.behind > 0.2 && v.longest > 2), `whoever flies round a boss gets behind it, and has time there\n       ${say(/ round/)}`);
  check(round.every(v => v.longest < 9 && Object.values(v.moves).reduce((a, b) => a + b, 0) * 15 > v.secs), 'but never for good, and it goes on fighting');
  check(round.every(v => v.turning < 0.85), 'it does not turn after them all the time');
  check(['dragon still', 'scorpion still'].every(k => got[k].idle > 80), `hanging still, one is given room between attacks\n       ${say(/ still/)}`);
};
