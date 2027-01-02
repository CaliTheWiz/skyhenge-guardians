/* Nothing a ship fires stays behind. Every gun, bomb and boost of every ship, plain and with every path fully upgraded, is used and then cut short in each way that can
   happen: it runs into rock, meets nothing, loses its target, the ship is changed in the middle of it, or the ship is lost. A while later no line, flame or feather of it may be left. */
import { check, openGame } from './lib.mjs';

const ARMS = {
  interceptor: { quills: ['plume', 'claw'], swoop: ['flock', 'strike'], stoop: ['ram', 'slip'] },
  phantom: { gloom: ['hide', 'rise'], haunt: ['own', 'bait'], prowl: ['silent', 'pack'] },
  orrery: { scoops: ['scoop', 'squeeze'], tempest: ['rocks', 'twins'], funnel: ['cannon', 'front'] },
  dragonfly: { volts: ['tree', 'blitz'], dynamo: ['zip', 'charge'], tracer: ['zigzag', 'fuse'] },
};
const KIND = { quills: 'gun', gloom: 'gun', scoops: 'gun', volts: 'gun', swoop: 'bomb', haunt: 'bomb', tempest: 'bomb', dynamo: 'bomb', stoop: 'boost', prowl: 'boost', funnel: 'boost', tracer: 'boost' };
const ALL = [];
for (const [ship, files] of Object.entries(ARMS)) for (const [file, ways] of Object.entries(files)) for (const way of ways) for (const level of [1, 2, 3]) ALL.push({ ship, kind: KIND[file], file, way, level });
for (const ship of ['interceptor', 'vanguard', 'phantom', 'orrery', 'dragonfly', 'needle', 'shard']) for (const kind of ['gun', 'bomb', 'boost']) ALL.push({ ship, kind });
const ENDS = ['rock', 'air', 'beaten', 'changed', 'lost'];

const stage = () => {
  /** What is drawn of the ship's own doings now, by name, leaving out what is not there. */
  window.left = () => {
    const g = game,
      { kindling: k, umbra: u, swoop, quills, scoops, tempest, funnel } = g.ways,
      { salvo } = g.bay,
      out = {
        lines: salvo.ribbons.n,
        bolts: g.bolts.pool.items.filter(b => b.life > 0).length,
        seekers: g.bay.missiles.items.filter(m => m.life > 0).length,
        bombs: g.bay.bombs.items.filter(b => b.life > 0).length,
        bands: k.lit ? k.streams.n : 0,
        bells: k.lit ? k.bells.n : 0,
        shapes: [...k.ms.values()].reduce((n, m) => n + m.count, 0),
        dark: u.n + u.twins.count,
        quills: quills.all.filter(q => q.live).length,
        birds: swoop.birds.filter(b => b.live).length,
        rings: g.winds.pairs.filter(q => q.life > 0).length + [...scoops.balls, ...scoops.bands].filter(m => m.shown).length,
        tunnels: g.winds.tubes.filter(t => t.long > 0).length,
        walls: [funnel.wall, funnel.wave].filter(m => m.shown).length,
        rocks: tempest.rocks.filter(r => r.life > 0).length + (tempest.great.fly >= 0 ? 1 : 0),
      };
    return Object.fromEntries(Object.entries(out).filter(([, n]) => n));
  };
  window.use = ({ ship, kind, file, way, level }, end) => {
    const g = game;
    if (g.state !== 'TITLE') g.toTitle();
    g.pick(ship);
    g.checkpoint = { ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'islands' };
    g.start(true);
    const alone = () => {
      g.drones.dismiss();
      g.foes.release(-1);
      for (const o of g.drones.orbs.items) o.life = 0;
    };
    alone();
    for (const f of ['quills', 'swoop', 'stoop', 'gloom', 'haunt', 'prowl', 'volts', 'dynamo', 'tracer', 'scoops', 'tempest', 'funnel']) g.ways[f].fit(f === file ? { way, level } : null);
    if (ship === 'phantom') g.ways.umbra.light();
    for (let i = 0; i < 20; i++) g.tick(1 / 60);
    const s = g.skiff;
    // rock 45 m ahead of the ship, or nothing for a long way
    const d = s.pos.clone(),
      from = s.pos.clone();
    let best = null;
    for (let y = end === 'rock' ? 0 : 60; !best && y < 140; y += 6)
      for (let a = 0; a < 63; a++) {
        const p = from.clone().setY(from.y + y),
          L = g.world.span(p, d.set(-Math.sin(a / 10), 0, -Math.cos(a / 10)), 260);
        if (end === 'rock' ? L < 200 && L > 50 : L >= 260) {
          best = { p: end === 'rock' ? p.addScaledVector(d, L - 45) : p, yaw: a / 10 };
          break;
        }
      }
    if (!best) throw new Error('nowhere to stand');
    s.pos.copy(best.p);
    s.vel.set(0, 0, 0);
    s.yaw = best.yaw;
    s.settle();
    g.rig.yaw = g.inp.yaw = best.yaw;
    g.rig.pitch = g.inp.pitch = 0.01;
    const F = g.rig.sight().clone(),
      foes = end === 'rock' || end === 'air' ? [] : g.drones.list.slice(0, 3);
    foes.forEach((c, i) => {
      const at = s.pos.clone().addScaledVector(F, 55 + i * 12).add({ x: -F.z * (i - 1) * 12, y: 0, z: F.x * (i - 1) * 12 });
      c.reset({ pos: at });
      c.pos.copy(at);
      c.pin = at;
      c.sh = 0;
      c.hp = 200;
    });
    let most = 0;
    const fly = (n, each, dt = 1 / 60) => {
      for (let i = 0; i < n; i++) {
        s.safe = 9;
        s.hull = s.st.hull;
        for (const c of foes) if (c.alive) (c.pos.copy(c.pin), (c.cool = 99));
        each?.(i);
        if (g.state === 'PAUSED') g.resume();
        g.tick(dt);
        const now = left();
        most = Math.max(most, Object.values(now).reduce((a, b) => a + b, 0));
      }
    };
    g.keys.clear();
    g.mouse = false;
    if (kind === 'gun') {
      if (way === 'claw' && end !== 'rock') g.keys.add('KeyW').add('ShiftLeft');
      g.mouse = true;
      fly(ship === 'phantom' ? 45 : 70);
      if (ship === 'phantom') {
        g.mouse = false;
        fly(3);
      }
    } else if (kind === 'bomb') {
      g.bombT = 0;
      g.holdBomb();
      fly(30);
      g.letBombGo();
      fly(24);
    } else {
      g.keys.add('KeyW').add('ShiftLeft');
      s.boost = s.st.cell;
      fly(end === 'rock' ? 20 : 95, i => i > 40 && i < 70 && (g.rig.yaw = g.inp.yaw += 0.05));
    }
    if (end === 'beaten') for (const c of foes) if (c.alive) g.wreck(c);
    if (end === 'changed') g.trade(ship === 'vanguard' ? 'needle' : 'vanguard');
    if (end === 'lost') g.lose('hull');
    if (end !== 'beaten') g.mouse = false;
    fly(2);
    g.mouse = false;
    g.keys.clear();
    if (end !== 'lost') alone();
    foes.length = 0;
    // whoever comes back meanwhile would have shots of their own in the air
    const wait = seconds => fly(20 * seconds, i => i % 4 || alone(), 1 / 20);
    wait(3);
    const soon = left();
    wait(g.skiff.dead ? 5 : 19); // the hawks stay up longest, 18 seconds
    const late = left();
    return { most, soon, late };
  };
};

export default async ({ browser, url }) => {
  const [n, of] = (process.env.SHARE ?? '1/1').split('/').map(Number),
    mine = ALL.filter((_, i) => i % of === n - 1 && (!process.env.ONLY || JSON.stringify(ALL[i]).includes(process.env.ONLY)));
  const { page, context, errors } = await openGame(browser, url, { w: 480, h: 270, seed: 5 });
  await page.evaluate(stage);
  for (const end of ENDS) {
    const bad = [],
      quiet = [];
    for (const arm of mine) {
      const name = [arm.ship, arm.way ?? 'plain', arm.level ?? arm.kind].join(' '),
        { most, soon, late } = await page.evaluate(([a, e]) => use(a, e), [arm, end]);
      if (process.env.VERBOSE) console.log(end, name, most, JSON.stringify(soon), JSON.stringify(late));
      if (Object.keys(late).length) bad.push(`${name} ${JSON.stringify(late)}`);
      if (!most) quiet.push(name);
    }
    check(!bad.length, `${end}: nothing is left of any attack or boost (${bad.join(', ') || mine.length})`);
    if (quiet.length) console.log(end, 'drew nothing:', quiet.join(', '));
  }
  check(!errors.length, `no errors (${errors})`);
  await context.close();
};
