/* Packs the game into one HTML file, for trying out a branch before it is live: node tools/preview.mjs [out.html] [title]
   NEW=1 makes the first save a new game, which opens with the ship being woken, instead of one that has seen the tutorial.
   RUNES=2000 puts that many runes in the first save, for trying upgrades.
   SHIP=dragonfly starts the first save in that ship.
   Every ship and world is open, the tutorial has been seen, and a "Go to" list starts straight in each place. What it saves is kept apart from the real game.
   A speed recorder (tools/recorder.js) notes how smoothly it ran, behind the "Speed report" button on the pause screen; "What is slow" there times the picture with parts switched off. QUIET=1 leaves it out. */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { build } from 'vite';

const root = path.resolve(import.meta.dirname, '..'),
  out = path.resolve(process.argv[2] ?? path.join(root, 'dist/preview.html')),
  title = process.argv[3] ?? 'Skyhenge Guardians: next build',
  dir = path.join(root, '.test-build/preview');
process.chdir(root);
await build({ mode: 'preview', logLevel: 'error', build: { outDir: dir, rolldownOptions: { output: { codeSplitting: false } } } }); // the desert goes in the same file

const file = end => fs.readFileSync(path.join(dir, 'assets', fs.readdirSync(path.join(dir, 'assets')).find(f => f.startsWith('index') && f.endsWith(end))), 'utf8'),
  PLACES = [
    ['home', 'Home'],
    ['open', 'Home with every portal open'],
    ...['Sandhenge', 'Starhenge', 'Icehenge', 'Wildhenge', 'Stormhenge', 'The last world'].map((w, i) => [`burst${i + 1}`, `${w}'s island: sealed, then open`]),
    ['fleet', "The ships' island"],
    ['forge', "The upgrades' obelisk"],
    ['fliers', 'The stone fliers'],
    ['under', 'A hole in the lava at home'],
    ['hawk', 'The great room under the volcano'],
    ['new', 'A new game'],
    ['canyon', 'Skyhenge from the start'],
    ['keeper', 'The Sky Dragon'],
    ['islands', 'The sky islands'],
    ['warden', 'The Void Titan'],
    ['fall', 'The Void Titan, nearly beaten'],
    ['storm', 'The desert, on arriving'],
    ['sand', 'The desert race'],
    ['den', 'The Void Scorpion'],
    ['freed', 'The Void Scorpion, nearly freed'],
    ['oasis', 'The freed desert'],
    ['mirror', 'The desert, with its mirror piece to find and no fox at home yet'],
    ['wood', "The fox's wood"],
    ['space', 'Starhenge, and the hunt for the whale'],
    ['last', 'The whale, one crystal left'],
    ['belly', 'Inside the whale'],
    ['spout', "Out of the whale's blowhole"],
    ['wreck', 'Starhenge set free, at the islands in the debris'],
    ['comet', 'Starhenge set free, as a comet comes'],
    ['ice', 'Icehenge, from the first ice'],
    ['ice2', 'Icehenge, past its first gate'],
    ['ice3', 'Icehenge, past its second gate'],
    ['ring', 'Icehenge, where the octopus breaks out'],
    ['arms', "Icehenge, the octopus's four arms"],
    ['octo', 'Icehenge, the octopus itself'],
    ['thaw', 'Icehenge, one crystal left, then the great wave'],
    ['reef', 'Icehenge set free: the reef'],
  ],
  list = `<select class="toPlace" aria-label="Go to a place"><option value="">Go to a place…</option>${PLACES.map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select>`;

/** Runs ahead of the game: a page inside another may not be allowed to keep anything, so what is saved is held here, and copied out where that is allowed. */
const before = (fresh, runes, ship) => {
  let real = null;
  try {
    real = window.localStorage;
    real.getItem('x');
  } catch {
    real = null;
  }
  const KEY = 'skyhenge-preview';
  class Store {
    getItem(k) {
      return Object.hasOwn(this, k) ? this[k] : null;
    }
    setItem(k, v) {
      this[k] = String(v);
      keep();
    }
    removeItem(k) {
      delete this[k];
      keep();
    }
  }
  const store = new Store(),
    keep = () => {
      try {
        real?.setItem(KEY, JSON.stringify({ ...store }));
      } catch {}
    };
  Object.defineProperty(store, 'length', { get: () => Object.keys(store).length, enumerable: false });
  try {
    Object.assign(store, JSON.parse(real?.getItem(KEY) ?? '{}'));
  } catch {}
  if (!store['skyhenge-levels'])
    Object.assign(store, {
      'skyhenge-levels': JSON.stringify({ all: true, crack: !fresh, first: 'interceptor', beaten: fresh ? [] : ['skyhenge', 'sandhenge', 'foxwood'] }),
      'skyhenge-story': '1',
      'skyhenge-slot': '1',
      ...(ship ? { 'skyhenge-ship': ship } : {}),
      ...(fresh ? {} : { 'skyhenge-tunnel': '1' }),
      'skyhenge-2-tunnel': '1',
      'skyhenge-3-tunnel': '1',
    });
  if (runes) {
    // also into a save from an earlier look at the page, so that there is always enough
    let had = {};
    try {
      had = JSON.parse(store['skyhenge-runes'] ?? '{}') ?? {};
    } catch {}
    store.setItem('skyhenge-runes', JSON.stringify({ ...had, runes: Math.max(runes, +had.runes || 0) }));
  }
  Object.defineProperty(window, 'localStorage', { configurable: true, get: () => store });
};
const after = () => {
  for (const s of document.querySelectorAll('.toPlace'))
    s.addEventListener('change', async () => {
      const g = window.game,
        at = s.value;
      s.value = '';
      s.blur();
      if (!g || !at) return;
      if (at === 'home') g.goHome();
      else if (at === 'fleet') {
        // in front of it, over the way you would come
        g.goHome();
        const [a, b] = [g.home.stands[2], g.home.stands[3]],
          k = g.skiff,
          yaw = (a.yaw + b.yaw) / 2;
        k.reset((a.at.x + b.at.x) / 2 + Math.sin(yaw) * 92, (a.at.z + b.at.z) / 2 + Math.cos(yaw) * 92, yaw);
        k.pos.y = k.mark.y = a.at.y + 12;
        k.yaw = g.inp.yaw = g.rig.yaw = yaw;
        g.inp.pitch = g.rig.pitch = -0.1;
        g.rig.snap = true;
      }
      else if (at === 'forge') {
        // a way in front of it, with enough to buy something and see it light up
        g.goHome();
        if (g.shop.runes < 600) g.shop.gain(600);
        const f = g.home.hearth,
          k = g.skiff,
          yaw = Math.atan2(-2 - f.x, 214 - f.z);
        k.reset(f.x + Math.sin(yaw) * 105, f.z + Math.cos(yaw) * 105, yaw);
        k.pos.y = k.mark.y = f.y + 12;
        k.yaw = g.inp.yaw = g.rig.yaw = yaw;
        g.inp.pitch = g.rig.pitch = -0.06;
        g.rig.snap = true;
      }
      else if (at === 'open' || at.startsWith('burst')) {
        // a world that is not built yet has no way in: its ring can be looked at open, and flown through to the other side
        const h = g.home;
        if (!h.looking) {
          h.looking = true;
          const { sign, cross } = h;
          h.sign = (...a) => {
            const s = sign.apply(h, a);
            return s && 'door' in s && s.open && !s.door ? null : s;
          };
          h.cross = (...a) => {
            const c = cross.apply(h, a);
            return c && 'enter' in c && !c.enter ? null : c;
          };
        }
        g.goHome();
        if (at === 'open')
          for (const d of h.doors) {
            d.open = d.sheet.open = true;
            h.seals.set(d.seal, true);
          }
        else {
          // sealed long enough to look round, as after a win but slower
          const d = h.doors[+at.slice(5) - 1],
            k = g.skiff,
            far = 45 + 75 * d.size,
            yaw = Math.atan2(d.nx, d.nz);
          k.reset(d.x + d.nx * far, d.z + d.nz * far, yaw);
          k.pos.y = k.mark.y = d.y + 12;
          k.yaw = g.inp.yaw = g.rig.yaw = yaw;
          g.inp.pitch = g.rig.pitch = -0.08;
          g.rig.snap = true;
          d.open = true;
          d.sheet.open = false;
          h.seals.release(d.seal, 20);
        }
      }
      else if (at === 'fliers') {
        // a way in front of them, with the gongs behind
        g.goHome();
        const f = g.home.flock.at,
          k = g.skiff;
        k.reset(f.x + 14, f.z + 66, 0.22);
        k.pos.y = k.mark.y = f.y + 19;
        k.yaw = g.inp.yaw = g.rig.yaw = 0.22;
        g.inp.pitch = g.rig.pitch = 0;
        g.rig.snap = true;
      }
      else if (at === 'under' || at === 'hawk') {
        // just before the hole, or in at the door of the room with the hawk still to be caught
        const { won } = g.progress;
        if (at === 'hawk') won.found = won.found.filter(f => f !== 'hawk');
        g.goHome();
        const w = g.world.warren,
          k = g.skiff,
          room = at === 'hawk',
          m = w.ways[0].a;
        w.update(0, g, true);
        w.works?.finish();
        k.reset(room ? 0 : m.x, room ? 58 : m.z + 62, 0);
        k.pos.y = k.mark.y = room ? -280 : -88;
        k.yaw = g.inp.yaw = g.rig.yaw = 0;
        g.inp.pitch = g.rig.pitch = room ? 0 : -0.3;
        g.rig.snap = true;
      }
      else if (at === 'new') {
        // on the third save, which is emptied for it
        g.toTitle();
        for (const k of Object.keys(localStorage)) if (k.startsWith('skyhenge-3-')) localStorage.removeItem(k);
        localStorage.setItem('skyhenge-3-levels', JSON.stringify({ first: 'interceptor', beaten: [] }));
        g.takeSave(3);
        g.start();
      }
      else if (at === 'wood') g.go('foxwood', { act: 0 });
      else if (at === 'mirror') {
        // before the way into the hollow pyramid, in a save that has not met the fox
        const { won } = g.progress;
        Object.assign(won, { crack: false, pieces: [], beaten: won.beaten.filter(l => l !== 'foxwood') });
        await g.fetch('sandhenge');
        g.go('sandhenge', { free: true });
        const S = g.lands.sandhenge,
          p = S.gorge.robbed.mouth(210, 24),
          k = g.skiff,
          to = S.gorge.robbed.heart;
        k.pos.copy(p);
        k.vel.set(0, 0, 0);
        S.was = S.gorge.near(p.x, p.z).s;
        S.gorge.jump(S.was);
        k.yaw = g.rig.yaw = g.inp.yaw = Math.atan2(p.x - to.x, p.z - to.z);
        g.rig.pitch = g.inp.pitch = 0;
        g.rig.snap = true;
      }
      else if (['space', 'last', 'belly', 'spout', 'wreck', 'comet'].includes(at)) {
        const { won } = g.progress;
        Object.assign(won, { beaten: won.beaten.filter(l => l !== 'starhenge').concat(at === 'wreck' || at === 'comet' ? 'starhenge' : []), pieces: won.pieces.filter(l => l !== 'starhenge') });
        await g.fetch('starhenge');
        g.go('starhenge');
        const L = g.lands.starhenge,
          { hunt, deep } = L,
          go = (from, to, over) => L.place(from, to.clone().sub(from), 1.4, over);
        if (at === 'belly') L.inside();
        if (at === 'spout') L.inside(), L.out(), g.boss(null);
        if (at === 'last') {
          const { at: p, up } = hunt.lairs[0],
            way = p.clone().sub(deep.beads[4].at).cross(up).normalize();
          hunt.begun = true;
          hunt.marks.forEach((m, i) => {
            if (i === 1) return;
            m.hp = 0;
            m.alive = false;
            deep.whale.body.bare[i] = 104;
          });
          hunt.left = 1;
          go(p.clone().addScaledVector(way, 330).addScaledVector(up, 20), p, p.clone().addScaledVector(up, -900));
        }
        if (at === 'comet') L.comet.rest = 5;
        if (at === 'wreck') {
          const { home } = deep.feast;
          go(home.clone().set(home.x + 620, home.y + 60, home.z + 560), home);
        }
      }
      else if (['arms', 'octo', 'thaw', 'reef'].includes(at)) {
        await g.fetch('icehenge');
        g.go('icehenge', at === 'reef' ? { free: true } : { late: true });
        if (at === 'arms' || at === 'reef') return;
        const L = g.lands.icehenge,
          { octo } = L,
          wait = setInterval(() => {
            if (g.land !== L) return clearInterval(wait);
            if (octo.stage === 'arms') for (const l of octo.arms.limbs) l.free < 0 && L.struck(l.mark, 1e4, 'shot');
            if (octo.stage !== 'duel') return;
            clearInterval(wait);
            if (at === 'thaw') octo.duel.marks.forEach((m, i) => (m.hp = i < 2 ? 0 : 12));
          }, 200);
      }
      else if (['ice', 'ice2', 'ice3', 'ring'].includes(at)) {
        await g.fetch('icehenge');
        g.go('icehenge', { again: true });
        const L = g.lands.icehenge,
          from = { ice2: 1, ice3: 2, ring: 3 }[at];
        if (!from) return;
        for (const q of L.gems) if (q.gate < from) Object.assign(q.mark, { hp: 0, alive: false });
        L.set(at === 'ring' ? 4700 : L.field.gates[from - 1].s + 40);
      }
      else if (['storm', 'sand', 'den', 'freed', 'oasis'].includes(at)) {
        await g.fetch('sandhenge');
        g.go('sandhenge', at === 'oasis' || at === 'storm' ? { free: at === 'oasis' } : { again: true, late: at === 'den' || at === 'freed' });
        if (at !== 'freed') return;
        const n = g.lands.sandhenge,
          b = n.boss,
          d = n.gorge.den,
          k = g.skiff;
        n.state = 'chase';
        n.gorge.last = 1e9;
        n.gorge.jump(n.gorge.long - 1);
        d.put(-80, 30, 0, k.pos);
        k.vel.set(0, 0, 0);
        k.yaw = g.rig.yaw = g.inp.yaw = Math.atan2(k.pos.x - d.x, k.pos.z - d.z);
        g.rig.snap = true;
        b.corner();
        for (const c of b.claws) c.mark.hp *= 0.3;
        b.bulb.mark.hp *= 0.3;
        b.heart.mark.hp *= 0.3;
      } else {
        const fall = at === 'fall';
        g.checkpoint = at === 'canyon' ? null : { ship: g.ship, broken: [], score: 0, flow: 1, at: fall ? 'warden' : at };
        g.start(at !== 'canyon');
        const w = g.warden,
          wait = fall && setInterval(() => {
            if (g.stage !== 'warden') return clearInterval(wait);
            if (w.phase !== 'anchors') return; // it is still on its way in
            clearInterval(wait);
            for (const n of w.nodes) {
              n.up = n.alive = n.g.visible = n.tether.visible = false;
              n.shield.hide();
            }
            w.shield.hide();
            w.go('last', g);
            w.core.hp *= 0.05;
          }, 200);
      }
    });
};

let html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const swap = (a, b) => {
  if (html.split(a).length !== 2) throw new Error(`index.html no longer has exactly one ${a}`);
  html = html.replace(a, () => b);
};
html = html.replace(/<script type="module"[^>]*><\/script>/, '').replace(/<link rel="(manifest|icon|apple-touch-icon|modulepreload|prefetch|stylesheet)"[^>]*>/g, '');
html = html.replace(/<title>.*?<\/title>/s, () => `<title>${title}</title><meta name="claude:search" content="A playable preview of Skyhenge Guardians, a 3D flying action game, with the changes that go live next. A list starts straight in any place: home, the lava canyon, the sky islands, the bosses, the desert race or the fox's wood. Plays with thumbs, mouse and keys, or a controller.">`);
swap('<nav id="menu" aria-label="Main menu">', '<nav id="menu" aria-label="Main menu">' + list);
swap('<button class="btn main" id="resume">Resume</button>', '<button class="btn main" id="resume">Resume</button>' + list);
swap('</head>', `<style>${file('.css')}
.toPlace{font:inherit;font-size:16px;height:44px;min-width:0;max-width:220px;padding:0 10px;border-radius:8px;border:1px solid #ffffff66;background:#1b1230;color:#fff;pointer-events:auto}
#menu .toPlace{grid-column:1/-1;max-width:none;width:100%}</style></head>`);
swap('<body>', `<body><script>(${before})(${!!process.env.NEW}, ${+(process.env.RUNES ?? 0)}, ${JSON.stringify(process.env.SHIP ?? null)})</script>`);
const commit = execSync('git rev-parse --short HEAD').toString().trim(),
  recorder = process.env.QUIET ? '' : `<script>${fs.readFileSync(path.join(root, 'tools/recorder.js'), 'utf8').trimEnd()}('${commit}');</script>`;
const end = html.lastIndexOf('</body>');
html = `${html.slice(0, end)}<script>(${after})()</script>${recorder}<script type="module">${file('.js').replaceAll('</script', '<\\/script')}</script>${html.slice(end)}`;
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log(`${out}: ${(html.length / 1e6).toFixed(1)} MB`);
