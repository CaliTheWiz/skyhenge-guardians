/* The comet of freed Starhenge: that one comes by itself and only there, where it can be seen, that it goes round everything in its way, that whoever is headed for it is taken along and can stay in
   its tail round every bend, that it sheds ice at whoever is there, and that it comes apart under a gun, pays for it, and lets the ship go. */
import { check, openGame } from './lib.mjs';

const SAVE = JSON.stringify({ all: true, beaten: ['foxwood', 'skyhenge', 'sandhenge', 'starhenge'] });

export default async ({ browser, url }) => {
  const { page, errors } = await openGame(browser, url, { w: 640, h: 360, seed: 7, before: `localStorage.getItem('skyhenge-levels') ?? localStorage.setItem('skyhenge-levels', '${SAVE}')` }),
    say = o => JSON.stringify(o);
  await page.evaluate(() => game.fetch('starhenge'));
  await page.evaluate(() => {
    game.go('starhenge');
    window.L = game.lands.starhenge;
    window.C = L.comet;
    // nothing else gets in the way of what is looked at here
    L.keepers.clearOut();
    game.skiff.damage = () => (hurt++, false);
    window.hurt = 0;
    window.fire = false;
    const merge = game.touch.merge.bind(game.touch);
    game.touch.merge = (inp, dt) => (merge(inp, dt), fire && Object.assign(inp, { fire: true }));
    window.pass = (secs, each, until) => {
      for (let i = 0; i < secs * 60; i++) {
        if (until?.()) return i / 60;
        each?.();
        game.tick(1 / 60);
      }
      return until ? -1 : secs;
    };
    /** Looks at the head of it no faster than a thumb turns the view, flies there, and shoots once there is something to be shot at. */
    window.after = () => {
      const { rig } = game,
        a = rig.angles(C.pos.clone()),
        cap = (x, m) => Math.max(-m, Math.min(m, x));
      rig.yaw += cap(Math.atan2(Math.sin(a.yaw - rig.yaw), Math.cos(a.yaw - rig.yaw)) * 0.12, 0.04);
      rig.pitch += cap((a.pitch - rig.pitch) * 0.12, 0.028);
      game.inp.yaw = rig.yaw;
      game.inp.pitch = rig.pitch;
      if (C.berth.d > 130 || !C.riding) game.keys.add('KeyW');
      else game.keys.delete('KeyW');
      fire = C.marks.includes(game.lock);
    };
  });

  let r = await page.evaluate(() => {
    const o = L.deep.orbit,
      out = { first: C.mood, seen: [], clear: 1e9, whale: 1e9, turn: 0, rest: [] };
    // one comes with nobody doing anything
    pass(1);
    game.draw();
    out.waits = pass(70, null, () => C.mood !== 'away');
    // from somewhere else each time, and never from behind a world
    for (let i = 0; i < 12; i++) {
      const eye = game.skiff.pos.clone();
      C.come(eye, game.camera.quaternion, 0.6);
      const way = C.pos.clone().sub(eye).normalize();
      out.seen.push(game.world.sight(eye, C.pos) && way.dot(game.rig.sight()) > 0.2);
      out.rest.push(C.pos.clone());
    }
    out.apart = Math.min(...out.rest.slice(1).map((w, i) => w.distanceTo(out.rest[i])));
    delete out.rest;
    // left alone it goes round, clear of everything, and leaves in the end
    const was = C.way.clone(),
      { bones } = L.deep.whale.body;
    out.left = pass(330, () => {
      if (C.mood === 'away') return;
      out.clear = Math.min(out.clear, ...o.orbs.map(q => C.pos.distanceTo(q.at) - q.R));
      for (const b of bones) out.whale = Math.min(out.whale, C.pos.distanceTo(b));
      out.turn = Math.max(out.turn, C.way.angleTo(was) * 60);
      was.copy(C.way);
    }, () => C.mood === 'away');
    out.next = C.rest;
    return out;
  });
  check(r.first === 'away' && r.waits > 20, 'a comet comes by itself, some time after coming in ' + say(r.waits));
  check(r.seen.every(Boolean) && r.apart > 1, 'from where it can be seen, and never the same place twice ' + say([r.seen, r.apart]));
  check(r.clear > 150 && r.whale > 200 && r.turn < 0.6, 'it goes round the worlds and the whale, and never turns sharply ' + say([r.clear, r.whale, r.turn]));
  check(r.left > 60 && r.next > 100, 'left alone it goes away again, and there is a while until the next ' + say([r.left, r.next]));

  r = await page.evaluate(() => {
    const s = game.skiff,
      out = { off: 0, lost: 0, stay: 0, bolts: 0, lumps: 0, extra: C.riding },
      runes = game.shop.runes;
    C.come(s.pos.clone(), game.camera.quaternion, 0.6);
    out.caught = pass(120, after, () => C.riding);
    pass(6, after);
    out.shut = !!L.deep.orbit.shut;
    // hands off, the ship stays where it is in the tail, round every bend
    fire = false;
    game.keys.clear();
    pass(1.5);
    const from = { ...C.berth },
      at = s.pos.clone();
    pass(9, () => (out.lumps = Math.max(out.lumps, C.loose.length)));
    out.stay = Math.hypot(C.berth.a - from.a, C.berth.b - from.b);
    out.gone = s.pos.distanceTo(at);
    out.hurt = hurt;
    // and it can be shot open
    out.open = pass(150, after, () => C.mood === 'open');
    out.left = C.left;
    fire = false;
    pass(3);
    out.paid = game.shop.runes - runes;
    out.done = pass(20, null, () => C.mood === 'away');
    out.free = !C.riding && !L.deep.orbit.shut && !C.root.visible && C.marks.every(m => !m.alive);
    pass(3);
    out.sane = [...s.pos.toArray(), ...s.vel.toArray()].every(Number.isFinite);
    return out;
  });
  check(r.caught > 0 && r.shut, 'whoever flies at it is in its tail before long ' + say(r));
  check(r.gone > 700 && r.stay < 25, 'and is carried in it with hands off, round its bends too ' + say([r.gone, r.stay]));
  check(r.lumps > 5 && r.hurt > 0, 'it sheds ice, which hits whoever stays where they are ' + say([r.lumps, r.hurt]));
  check(r.open > 5 && r.left === 0 && r.paid >= 45 && r.paid <= 68, 'its ice comes off and the stone opens, and it pays ' + say([r.open, r.paid]));
  check(r.done > 0 && r.free && r.sane, 'then it is gone, and the ship is its own master ' + say(r));

  // the loss of the ship, the way out, and a hunt begun again all end a ride
  r = await page.evaluate(() => {
    const out = {},
      s = game.skiff;
    C.come(s.pos.clone(), game.camera.quaternion, 0.6);
    out.caught = pass(120, after, () => C.riding);
    L.down();
    pass(0.2);
    out.down = C.riding || !!L.deep.orbit.shut;
    pass(3);
    out.back = !s.dead && C.mood !== 'away';
    pass(120, after, () => C.riding);
    game.toTitle();
    out.title = C.mood === 'away' && !C.root.visible && !L.deep.orbit.shut;
    // and there is none while the whale is not free
    game.progress.won.beaten = game.progress.won.beaten.filter(l => l !== 'starhenge');
    game.go('starhenge');
    pass(90);
    out.hunt = L.stage === 'hunt' && C.mood === 'away' && !C.marks.some(m => m.alive);
    return out;
  });
  check(!r.down && r.back && r.title && r.hunt, 'losing the ship or leaving lets go of it, and none comes while the whale is not free ' + say(r));
  check(!errors.length, 'nothing went wrong on the way ' + errors.slice(0, 3).join(' | '));
  await page.context().close();
};
