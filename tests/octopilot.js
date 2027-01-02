/* A pilot for the octopus of Icehenge, in three grades. It has a pair of hands like anybody: it turns the view no faster than a thumb, sees what happens some time after it does,
   aims a little beside, and does not always get out of the way. What it does not get is anything a player could not see. `octoPilot('average')` gives a function for each frame. */
window.GRADES = {
  weak: { see: 0.5, turn: 0.026, off: 4.2, dodge: 0.3, roll: 2.4 },
  average: { see: 0.28, turn: 0.042, off: 2, dodge: 0.65, roll: 1 },
  good: { see: 0.14, turn: 0.065, off: 0.8, dodge: 0.93, roll: 0.4 },
};
window.octoPilot = grade => {
  const G = GRADES[grade],
    L = game.lands.icehenge,
    { octo: O, field: F, kraken: K } = L,
    { skiff: s, rig } = game,
    SEA = 240,
    V = s.pos.constructor,
    v = (x = 0, y = 0, z = 0) => new V(x, y, z),
    hands = { on: true, steer: 0, throttle: 0, lift: 0, boost: false, fire: false, look: [0, 0] };
  if (!game.octoHands) {
    const merge = game.touch.merge.bind(game.touch);
    game.touch.merge = (i, dt) => {
      merge(i, dt);
      const h = game.octoHands;
      if (!h?.on) return;
      Object.assign(i, { steer: h.steer, throttle: h.throttle, lift: h.lift, boost: h.boost, fire: h.fire });
      rig.gaze(...h.look);
    };
  }
  game.octoHands = hands;
  const B = O.beast;
  let t = 0,
    side = 1,
    sideT = 0,
    evade = null,
    rolled = 0,
    warm = false,
    seen = [];
  const ring = F.ring,
    { onTell: tell, onStrike: strike } = (B.own ??= { onTell: B.onTell, onStrike: B.onStrike, onHit: B.onHit, onSqueeze: B.onSqueeze, ink: O.ink.onHurt, damage: s.damage.bind(s), down: L.down.bind(L) }),
    away = (from, k = side) => {
      const d = s.pos.clone().sub(from).setY(0).normalize();
      return v(-d.z * k, 0, d.x * k);
    },
    ways = { sweep: 1, ring: 1, rift: 1, whirl: 1, clap: 1, slam: 0, stab: 0, leap: 0, burst: 0, throw: 0, jet: 0, volley: 0, lunge: 0, grab: 0 };
  // it knows that something is coming from when it is seen to begin, and moves about when it comes, some earlier and some later
  const plan = (blow, at, secs) => {
    if (!(blow in ways) || Math.random() > G.dodge) return;
    const up = ways[blow] ? v(0, s.pos.y > SEA + 95 ? -1 : 1, 0) : v(0, 0, 0);
    seen.push({ at: t + Math.max(G.see, secs + (Math.random() - 0.35) * G.see * 1.6), way: up, flat: !ways[blow] || blow === 'clap', from: at.clone(), roll: Math.random() < 0.6 });
  };
  B.onTell = (blow, at, secs) => (tell(blow, at, secs), plan(blow, at, secs));
  B.onStrike = (blow, at) => (strike(blow, at), plan(blow === 'stab' || blow === 'jet' ? blow : '', at, 0.1));
  return dt => {
    t += dt;
    sideT -= dt;
    evade && (evade.t -= dt) < 0 && (evade = null);
    if (sideT < 0) ((side = Math.random() < 0.5 ? 1 : -1), (sideT = 2 + Math.random() * 4));
    const p = s.pos,
      want = v();
    let aim = null,
      fire = false,
      boost = false;
    for (const q of seen)
      if (t >= q.at) {
        evade = { way: q.way.clone().add(q.flat ? away(q.from) : v()).normalize(), t: 0.55, boost: !q.roll };
        if (q.roll) game.rollBuffer = 0.1;
      }
    seen = seen.filter(q => t < q.at);
    const live = B.marks.filter(m => m.alive && m.hp > 0).sort((x, y) => x.pos.distanceTo(p) - y.pos.distanceTo(p)),
      openings = O.pools.all.filter(q => q.r > 12 && !(q.shut > 0)).sort((x, y) => x.at.distanceTo(p) - y.at.distanceTo(p));
    if (O.stage === 'fight') {
      if (B.held > 0) {
        if (B.held > G.roll && rolled < 0) ((rolled = 1), (game.rollBuffer = 0.1));
      }
      rolled -= dt;
      if (L.cold > 0.72) warm = true;
      if (L.cold < 0.1) warm = false;
      const hole = openings[0]?.at;
      if (F.below) {
        const up = warm || B.part !== 'deep' || !live.length;
        aim = up && hole ? hole.clone().setY(SEA + 40) : live[0]?.pos ?? K.at;
        if (up && hole) {
          want.copy(hole).sub(p);
          const flat = Math.hypot(want.x, want.z);
          want.y = flat < 18 ? 60 : SEA - 30 - p.y;
        } else {
          const d = p.clone().sub(aim),
            r = d.length();
          want.copy(aim).sub(p).setY(0).normalize().multiplyScalar(r > 70 ? 60 : r < 45 ? -50 : 0).add(away(aim).multiplyScalar(18));
          want.y = (SEA - 40 - p.y) * 2;
          fire = r < 130;
        }
      } else if (B.part === 'deep' && !warm && hole) {
        want.copy(hole).sub(p);
        const flat = Math.hypot(want.x, want.z);
        aim = flat < 50 ? hole.clone().setY(SEA - 60) : hole.clone().setY(SEA + 20);
        want.y = flat < 16 ? -60 : SEA + 26 - p.y;
      } else {
        const m = live.find(q => B.stuck >= 0 && q === B.marks[[0, 7, 2, 5].indexOf(B.stuck)]) ?? live[0];
        aim = m ? m.pos : K.at.clone().setY(SEA + 70);
        fire = !!m && aim.distanceTo(p) < 300;
        const r = Math.hypot(p.x - K.at.x, p.z - K.at.z),
          d = p.clone().sub(K.at).setY(0).normalize();
        want.copy(d).multiplyScalar(r < 110 ? 50 : r > 190 ? -60 : 0).add(away(K.at).multiplyScalar(45));
        want.y = (SEA + 44 + 16 * Math.sin(t * 0.6) - p.y) * 2;
      }
    } else if (O.stage === 'ride') {
      const c = O.breaker.middle(-2400 - p.z + 150, v());
      aim = c;
      want.copy(c).sub(p);
      // round the ice, or through what was shot
      for (const { block: b } of O.drift) if (b.on && b.at.z < p.z && b.at.distanceTo(p) < 190) {
        const off = b.at.clone().sub(p);
        if (Math.hypot(off.x, off.y) < 22) ((aim = grade === 'weak' ? c : b.at), (fire = grade !== 'weak'), Math.random() < G.dodge && want.add(v(-Math.sign(off.x) * 120, 0, 0)));
      }
    } else {
      aim = p.clone().add(v(0, 0, -200)).setY(262);
      want.set(0, 0, -50);
    }
    if (evade && !(B.held > 0)) {
      want.copy(evade.way).multiplyScalar(80);
      boost = evade.boost;
    }
    // never into the sea, nor into what stands about
    if (O.stage !== 'free' && !F.below && !(B.part === 'deep' && !warm)) want.y += p.y < SEA + 18 ? 40 : p.y > SEA + 95 ? -40 : 0;
    if (want.lengthSq() > 1) {
      const dir = want.clone().normalize();
      // round whatever is in the way, by the side that is open
      if (F.ice.gap(p.clone().addScaledVector(dir, 16), 14) < 6) {
        const open = [0.7, -0.7, 1.3, -1.3, 2, -2].map(e => dir.clone().applyAxisAngle(v(0, 1, 0), e * side)).find(d => F.ice.gap(p.clone().addScaledVector(d, 18), 14) > 7);
        if (open) want.copy(open).multiplyScalar(60);
        else want.y += 90;
      }
    }
    const k = Math.min(1, want.length() / 24);
    want.normalize().multiplyScalar(k);
    // into what the stick does: along the view, to the left, and up
    const f = v(-Math.sin(rig.yaw), 0, -Math.cos(rig.yaw)),
      l = v(f.z, 0, -f.x);
    hands.throttle = Math.max(-1, Math.min(1, want.dot(f)));
    hands.steer = Math.max(-1, Math.min(1, want.dot(l)));
    hands.lift = Math.max(-1, Math.min(1, want.y));
    hands.boost = boost;
    if (aim) {
      const at = aim.clone(),
        off = (G.off * Math.PI) / 180,
        far = at.distanceTo(p);
      at.x += Math.sin(t * 2.3) * off * far;
      at.y += Math.sin(t * 1.7 + 1) * off * far;
      const to = rig.angles(at),
        cap = q => Math.max(-G.turn, Math.min(G.turn, q * 0.14));
      hands.look = [-cap(Math.atan2(Math.sin(to.yaw - rig.yaw), Math.cos(to.yaw - rig.yaw))), cap(to.pitch - rig.pitch)];
      const miss = Math.abs(Math.atan2(Math.sin(to.yaw - rig.yaw), Math.cos(to.yaw - rig.yaw))) + Math.abs(to.pitch - rig.pitch);
      hands.fire = fire && miss < 0.35;
    } else ((hands.look = [0, 0]), (hands.fire = false));
  };
};
/** Flies the fight in slices, from where it is, and says how it went: how long each part took, what hit the ship, and how often the hull went. */
window.octoRun = (grade, most = 400) => {
  const L = game.lands.icehenge,
    O = L.octo,
    s = game.skiff,
    r = (window.octoLog ??= { grade, secs: {}, hits: {}, lost: 0, deaths: 0, where: [] });
  if (!r.fly) {
    r.fly = octoPilot(grade);
    let blow = '';
    const { onHit: hit, onSqueeze: crush, ink, damage: on, down } = O.beast.own,
      as = (k, f) => (...a) => ((blow = k ?? a[3]), f(...a), (blow = ''));
    O.beast.onHit = as(null, hit);
    O.beast.onSqueeze = as('grip', crush);
    O.ink.onHurt = as('ink', ink);
    s.damage = (n, ...a) => {
      const was = s.hull,
        ok = on(n, ...a);
      if (was > s.hull) {
        const k = `${O.stage === 'fight' ? O.beast.part : O.stage}:${blow || 'other'}`;
        r.hits[k] = (r.hits[k] ?? 0) + 1;
        r.lost += was - s.hull;
      }
      return ok;
    };
    L.down = () => {
      if (L.outT < 0 && O.shut) (r.deaths++, r.where.push(O.stage === 'fight' ? O.beast.part : O.stage));
      down();
    };
  }
  for (let i = 0; i < most * 60 && O.stage !== 'free'; i++) {
    if (!s.dead) r.fly(1 / 60);
    game.tick(1 / 60);
    const k = O.stage === 'fight' ? O.beast.part + O.beast.left() : O.stage;
    r.secs[k] = (r.secs[k] ?? 0) + 1 / 60;
  }
  return { ...r, fly: 0, stage: O.stage, secs: Object.fromEntries(Object.entries(r.secs).map(([a, b]) => [a, Math.round(b)])), lost: Math.round(r.lost), bar: L.bar, left: O.beast.marks.map(m => Math.round(m.hp)).join(' ') };
};
