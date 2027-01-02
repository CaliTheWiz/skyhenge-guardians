/* A pilot for the octopus of Icehenge, in three grades. It has a pair of hands like anybody: it turns the view no faster than a thumb, sees what happens some time after it does,
   aims a little beside, and does not always get out of the way. What it does not get is anything a player could not see. `octoPilot('average')` gives a function for each frame. */
window.GRADES = {
  weak: { see: 0.5, turn: 0.026, off: 4.2, dodge: 0.3, roll: 2.4, boost: 0.2, sly: false, bomb: 0 },
  average: { see: 0.28, turn: 0.042, off: 2, dodge: 0.65, roll: 1, boost: 0.5, sly: true, bomb: 0.3 },
  good: { see: 0.14, turn: 0.065, off: 0.8, dodge: 0.93, roll: 0.4, boost: 0.9, sly: true, bomb: 1 },
};
window.octoPilot = grade => {
  const G = GRADES[grade],
    L = game.lands.icehenge,
    { octo: O, field: F, kraken: K } = L,
    { skiff: s, rig } = game,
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
  let t = 0,
    pick = null,
    side = 1,
    sideT = 0,
    evade = null,
    told = null,
    rolled = 0,
    bombT = 6,
    seen = [],
    drift = v(0, 275, 0);
  const ring = F.ring;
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
    const dodge = (id, way) => {
      if (told === id) return;
      told = id;
      seen.push({ at: t + G.see * (0.8 + Math.random() * 0.5), way, yes: Math.random() < G.dodge });
    };
    seen = seen.filter(q => t < q.at || (q.yes && (evade = { way: q.way.clone().normalize(), t: 0.9 }), false));
    const away = (from, k = side) => {
      const d = p.clone().sub(from).setY(0).normalize();
      return v(-d.z * k, 0, d.x * k);
    };
    if (O.stage === 'arms') {
      const live = O.arms.limbs.filter(l => l.free < 0);
      if (!pick || pick.free >= 0 || (pick.way === 'hunt' && !pick.mark.alive)) pick = live.filter(l => l.way !== 'hunt' || l.mark.alive || live.length === 1).sort((a, b) => a.at.distanceTo(p) - b.at.distanceTo(p))[0] ?? null;
      for (const l of live) {
        if (l.way === 'whip' && l.step === 'wind' && l.at.distanceTo(p) < 220) dodge('whip' + Math.round(t - l.t), away(l.at));
        if (l.way === 'hunt' && l.step === 'under' && Math.hypot(l.at.x - p.x, l.at.z - p.z) < 60) dodge('hunt' + Math.round(t / 2), p.clone().sub(l.at).setY(0).add(away(l.at)));
        if (l.way === 'hunt' && l.step === 'under' && G.bomb && bombT < 0 && Math.hypot(l.at.x - p.x, l.at.z - p.z) < 110 && Math.random() < G.bomb * 0.05) {
          bombT = 9;
          game.holdBomb();
          game.letBombGo();
        }
      }
      bombT -= dt;
      for (const r of O.arms.rocks) if (r.state === 'flying' && r.block.at.distanceTo(p) < 170) dodge('rock' + Math.round(t - r.t), away(r.block.at));
      if (pick) {
        const m = pick.mark,
          far = m.alive ? m.pos.distanceTo(p) : 1e9;
        // whoever is quick has the block out of its grip
        const held = pick.way === 'throw' && G.bomb === 1 && pick.block?.state === 'held' && pick.block.mark.alive ? pick.block.mark : null;
        aim = held ? held.pos : m.alive ? m.pos : pick.at.clone().setY(285);
        fire = m.alive && far < 260;
        if (pick.way === 'coil' && G.sly && pick.arm) {
          const ax = pick.arm.b.clone().setY(0).normalize(),
            on = Math.sign(p.clone().sub(m.pos).dot(ax)) || 1,
            spot = m.pos.clone().addScaledVector(ax, on * 62);
          want.copy(spot).sub(p);
          // through it, if it is open
          const line = p.clone().sub(m.pos).setY(0).normalize().dot(ax) * on;
          if (line > 0.93 && Math.abs(p.y - m.pos.y) < 14 && pick.step === 'open' && grade === 'good') want.copy(m.pos).sub(p);
        } else {
          const d = p.clone().sub(aim).setY(0),
            r = d.length();
          want.copy(d.normalize()).multiplyScalar(r > 120 ? -1 : r < 75 ? 1 : 0).add(away(aim).multiplyScalar(0.8));
          want.multiplyScalar(60);
          want.y = 278 + 12 * Math.sin(t * 0.6) - p.y;
        }
      } else {
        aim = ring.clone().setY(270);
        want.copy(away(ring)).multiplyScalar(60);
        want.y = 280 - p.y;
      }
    } else if (O.stage === 'duel') {
      const D = O.duel,
        sw = D.swing;
      if (sw && sw.blow !== 'grab') dodge(sw.blow + Math.round(t - sw.t), sw.blow === 'slam' ? away(K.at) : v(0, 1, 0).multiplyScalar(p.y > 280 ? -1 : 1));
      if (sw?.blow === 'grab') dodge('grab' + Math.round(t - sw.t), p.clone().sub(K.at).setY(0).add(away(K.at)));
      if (D.held > 0) {
        if (D.held > G.roll && rolled < 0) ((rolled = 1), (game.rollBuffer = 0.1));
      }
      rolled -= dt;
      const live = D.marks.filter(m => m.alive).sort((a, b) => a.pos.distanceTo(p) - b.pos.distanceTo(p));
      if (live.length) {
        aim = live[0].pos;
        fire = aim.distanceTo(p) < 330;
        const front = v(0, 0, 1).applyQuaternion(K.root.quaternion).setY(0).normalize();
        want.copy(K.at).addScaledVector(front, 150).setY(325).sub(p);
      } else {
        aim = K.at.clone().setY(300);
        fire = !!sw && sw.blow === 'grab';
        const pools = O.pools.all.filter(q => q.r > 12 && !(q.shut > 0)).sort((a, b) => a.at.distanceTo(K.at) - b.at.distanceTo(K.at));
        if (G.sly && pools.length && t > 6) {
          const q = pools[0].at,
            d = q.clone().sub(K.at).setY(0).normalize();
          want.copy(q).addScaledVector(d, 84).setY(290).sub(p);
          if (want.length() < 30) want.copy(away(K.at)).multiplyScalar(20);
        } else {
          if (drift.distanceTo(p) < 50 || Math.random() < dt / 9) drift.set(ring.x + (Math.random() - 0.5) * 420, 265 + Math.random() * 50, ring.z + (Math.random() - 0.5) * 420);
          if (drift.distanceTo(K.at) < 110) drift.x = ring.x - Math.sign(K.at.x - ring.x) * 200;
          want.copy(drift).sub(p);
        }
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
    if (evade && !O.duel.held) {
      want.copy(evade.way).multiplyScalar(80);
      boost = Math.random() < G.boost;
    }
    // never into the sea, nor into what stands about
    if (O.stage !== 'free') want.y += p.y < 258 ? 40 : p.y > 335 ? -40 : 0;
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
    const on = s.damage.bind(s),
      down = L.down.bind(L);
    s.damage = (n, ...a) => {
      const was = s.hull,
        ok = on(n, ...a);
      if (was > s.hull) {
        const k = `${O.stage}:${O.duel.swing?.blow ?? ''}${n}`;
        r.hits[k] = (r.hits[k] ?? 0) + 1;
        r.lost += was - s.hull;
      }
      return ok;
    };
    L.down = () => {
      if (L.outT < 0 && O.shut) (r.deaths++, r.where.push(O.stage + Math.round(O.at)));
      down();
    };
  }
  for (let i = 0; i < most * 60 && O.stage !== 'free'; i++) {
    if (!s.dead) r.fly(1 / 60);
    game.tick(1 / 60);
    const k = O.stage === 'duel' ? 'duel' + O.duel.left : O.stage === 'arms' ? 'arms' + O.arms.left : O.stage;
    r.secs[k] = (r.secs[k] ?? 0) + 1 / 60;
  }
  return { ...r, fly: 0, stage: O.stage, secs: Object.fromEntries(Object.entries(r.secs).map(([a, b]) => [a, Math.round(b)])), lost: Math.round(r.lost), bar: L.bar, left: O.arms.limbs.map(l => l.way + Math.round(l.mark.hp)).join(' ') };
};
