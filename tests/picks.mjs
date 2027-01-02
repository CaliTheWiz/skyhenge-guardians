/* Which tests there are, how long each takes, and which of them a change needs.

   A change gets the tests of the files it touches while it is worked on. All of them run once more on the whole build before it goes live, so what is missed
   here is still caught there. When that happens, add the file to the line of the test that caught it. */

/** `s`: seconds on GitHub, which the tests are dealt out by (they are printed after each test). `of`: the files in src/ it is about.
    `sharp`: it looks at the picture itself, so the game is drawn in full. The others get a small, rough one, which is most of the time saved.
    `parts`: how many machines it can be dealt out over. */
export const TESTS = {
  smoke: { s: 140, sharp: true, of: 'dom menu state score audio' },
  saves: { s: 280, of: 'saves progress skins riddle glyphs menu carry runes upgrades score' },
  place: { s: 160, of: 'saves progress sand hold scorpion secrets lands menu passage' },
  homeward: { s: 60, of: 'homeward altar vistas portals passage lands foxwood sand keepers wells carvings menu' },
  finds: { s: 40, of: 'progress menu volcano secrets' },
  home: { s: 320, parts: 3, of: 'home moorings obelisk carvings portals vistas seals seep overgrowth tokens primer dragonday uprush progress skins crags course dragon rift ripple crack encore' },
  fox: { s: 260, sharp: true, of: 'fox rift ripple stray crack wood ninetail foxwood foxfire shard cuts lands' },
  forge: { s: 200, of: 'forge obelisk upgrades runes carvings progress ways tail chain shades torrent fittings arrowworks sparkworks stormwing sunhawk nightworks abysswing riggings mothcourt leafwork' },
  stoop: { s: 60, of: 'stoop featherwork kindling ways entities foes' },
  swoop: { s: 60, of: 'swoop featherwork kindling ordnance caught ways entities' },
  quills: { s: 60, of: 'quills featherwork kindling ways upgrades foes entities' },
  spent: { s: 280, parts: 4, of: 'quills swoop stoop gloom haunt prowl volts dynamo tracer levin umbra veil shades chain winds scoops tempest funnel salvo ordnance kindling featherwork ways' },
  dynamo: { s: 60, of: 'dynamo levin caught chain salvo ordnance ways upgrades foes entities' },
  tracer: { s: 60, of: 'tracer levin ways upgrades foes entities' },
  levels: { s: 60, of: 'upgrades stingers volts joining entities home progress skins' },
  volts: { s: 60, of: 'volts stingers levin salvo ways upgrades foes entities' },
  prowl: { s: 60, of: 'prowl veil umbra shades ways upgrades foes entities' },
  storms: { s: 60, of: 'scoops tempest funnel winds ways caught ordnance upgrades foes entities' },
  winds: { s: 30, of: 'winds vapour ordnance caught upgrades foes entities' },
  haunt: { s: 60, of: 'haunt veil umbra shades caught ordnance ways upgrades foes entities' },
  gloom: { s: 60, of: 'gloom veil umbra shades salvo ways upgrades foes entities' },
  ending: { s: 95, of: 'planet dawn exodus hurl tethers home moorings obelisk seals overgrowth tokens shackles portals volcano pickups warden layout heavens encore' },
  touch: { s: 210, of: 'touch ordnance turntable' },
  spin: { s: 240, sharp: true, of: 'turntable menu crafts relics yard redtail cloth sailer moth leafwork glasswing hammer spark needle shard fox hulls smooth patina skins follow' },
  pad: { s: 95, of: 'pad menu' },
  tunnel: { s: 250, of: 'cave vault primer lava carvings engrave' },
  waking: { s: 60, of: 'vault cave pad entities' },
  story: { s: 90, of: 'prelude shore fall bound seals home warden dragon dragonfire vault cave pad' },
  race: { s: 45, of: 'sand raiders gust gale gorge hoops squall wastes secrets masonry ruins statues' },
  sand: { s: 220, of: 'bow sand gorge raiders hoops gust gale squall secrets wastes flora strata desert furrows hold keepers sting lands fabric masonry ruins statues geodes remnants hollows' },
  storm: { s: 60, of: 'squall remnants sand gorge strata wastes hollows raiders masonry statues' },
  scorpion: { s: 65, of: 'scorpion wayout sting hold rubble sand gorge squall scorpionday' },
  wells: { s: 130, of: 'bow oasis daybreak pools wells keepers hollows remnants desert critters furrows flora strata sand gorge scorpionday' },
  captive: { s: 90, of: 'wells hollows captive joining pools sand gorge progress skins glasswing' },
  mirror: { s: 150, of: 'mirror robbed ripple stray progress gorge ruins wastes' },
  worlds: { s: 110, of: 'lands passage portals seals sand wayout progress making foxwood' },
  icehenge: { s: 60, of: 'icehenge icefield icelook icework icereef icecoral icewave icedeep icestones icefall stalker tentacles icebreak shatter kraken nautili breakout crowned furrows lands homeward' },
  star: { s: 90, of: 'starhenge deep orbit orbs air stream pikes guards henges icering sunrock joining wake lands leviathan whale swim hunt mends belly gut heart shaft spindles feast sunder spout wreck crowned awake garden eddies shed soil scatter grove verge tors cascades petals lodes blight globe starfall frolic' },
  comet: { s: 90, of: 'comet comettail iceheart starhenge orbit deep whale runes upgrades' },
  awake: { s: 100, of: 'awake garden eddies shed bow soil scatter grove verge tors cascades petals lodes blight guards homeward globe starfall frolic starhenge deep orbit orbs air whale swim leviathan hunt spout henges' },
  hunt: { s: 40, of: 'starhenge hunt guards pikes orbit whale swim mends feast entities touch' },
  whale: { s: 60, of: 'starhenge deep whale swim leviathan hunt belly shaft feast sunder spout wreck crowned henges mirror saves progress' },
  belly: { s: 60, of: 'starhenge hunt mends belly gut heart shaft spindles crowned henges orbit saves' },
  passage: { s: 170, sharp: true, of: 'passage making carver chisel voxels readying lands sand strata wastes vistas portals orbs air' },
  flight: { s: 150, of: 'entities helm upgrades ways' },
  nose: { s: 95, of: 'entities helm sailer moth redtail glasswing follow' },
  plane: { s: 230, of: 'helm touch entities ordnance' },
  rings: { s: 80, of: 'layout peak volcano vents pickups entities stones' },
  lava: { s: 110, of: 'lava surge volcano' },
  water: { s: 25, of: 'water elements springs pools seep' },
  clouds: { s: 85, of: 'mist edges' },
  warren: { s: 150, of: 'warren burrow grotto walls aerie brink ooze hewn joining cave lava skins progress making peak' },
  vents: { s: 220, of: 'vents volcano peak uprush dragon dragonday keeper crags course' },
  cover: { s: 22, of: 'foes shots layout stones sight' },
  flock: { s: 60, of: 'flock home foes titan layout' },
  freed: { s: 45, of: 'keeper uprush dragon dragonfire surge shackles crags course dragonskin' },
  placing: { s: 10, of: 'layout moorings pickups springs seep stones leaves peak volcano wood edges' },
  bombs: { s: 30, of: 'ordnance pickups salvo cuts' },
  held: { s: 90, of: 'caught ordnance swoop cuts heavens winds tempest' },
  layout: { s: 880, parts: 3, of: 'menu forge touch dom glyphs upgrades' },
  offline: { s: 70, sharp: true, of: 'chisel' },
  graphics: { s: 115, sharp: true, of: 'sight post bake voxels seep patina grain textures edges leaves flora fabric geodes' },
  edges: { s: 30, sharp: true, of: 'edges mist planet' },
  skies: { s: 90, sharp: true, of: 'afar planet globe orbs home starhenge layout' },
  planet: { s: 40, sharp: true, of: 'planet home dawn progress layout sight edges' },
  effects: { s: 240, sharp: true, of: 'shots salvo embers fumes dragonfire torrent dragonskin surge foxfire cuts quills swoop stoop kindling featherwork ordnance foes titan hurl tethers heavens squall sting warden keeper winds vapour scoops tempest funnel exodus seals ways tail chain volts dynamo tracer levin gloom haunt prowl veil umbra shades' },
  sounds: { s: 48, of: 'audio engines dragonday' },
  loop: { s: 200, of: 'loop entities helm touch' },
  music: { s: 65, of: 'score tracks instruments audio lands' },
  pausing: { s: 90, of: 'audio state engines' },
  play: { s: 420, parts: 3, of: 'crowned warden titan hurl keeper foes entities layout helm upgrades crags course' },
};

/** Files that everything goes through, and the tests that between them play every part of the game: menus, flying, a full run, home and the desert. */
const SHARED = 'main config types world',
  BROAD = ['smoke', 'layout', 'touch', 'flight', 'play', 'home', 'sand', 'saves'],
  /** What else can change how the game behaves. */
  OTHERS = [
    [/^src\/(style|lettering)\.css$/, ['layout', 'touch', 'smoke']],
    [/^index\.html$/, ['layout', 'smoke', 'offline', 'saves']],
    [/^public\//, ['offline']],
    [/^tests\/pilot\.js$/, ['play']],
    [/^src\/vite-env\.d\.ts$/, []],
  ];
/** Notes, tools for looking at things, and how GitHub is told to run all this: nothing the game is made of. */
export const NONE = /(^|\/)[^/]+\.md$|^docs\/|^tools\/|^\.github\/|^\.gitignore$|^LICENSE$/;

const words = s => s.split(' ').filter(Boolean),
  all = () => Object.keys(TESTS);

/** The tests that a list of changed files needs. */
export const pick = files => {
  const out = new Set();
  for (const f of files) {
    const [, src] = f.match(/^src\/(\w+)\.ts$/) ?? [],
      [, test] = f.match(/^tests\/(\w+)\.mjs$/) ?? [];
    if (NONE.test(f)) continue;
    const other = OTHERS.find(([q]) => q.test(f))?.[1],
      own = src && all().filter(t => words(TESTS[t].of).includes(src));
    if (other) other.forEach(t => out.add(t));
    else if (src && words(SHARED).includes(src)) BROAD.forEach(t => out.add(t));
    else if (own?.length) own.forEach(t => out.add(t));
    else if (/^(lib|run|picks)$/.test(test)) return all(); // what every test stands on
    else if (test) TESTS[test] && out.add(test); // the rest in tests/ takes pictures and checks nothing
    else return all(); // the tools the game is built with, or something nobody has thought of
  }
  return all().filter(t => out.has(t));
};

/** Files in src/ that no test is about. */
export const orphans = files => files.filter(f => f.endsWith('.ts') && !f.endsWith('.d.ts')).map(f => f.slice(0, -3)).filter(f => !words(SHARED).includes(f) && !all().some(t => words(TESTS[t].of).includes(f)));

/** Deals tests out over as few machines as get them done about as soon as the longest one allows, and never more than `most`. */
export const deal = (tests, most = 18) => {
  const jobs = tests.flatMap(t => {
      const { s, parts = 1 } = TESTS[t];
      return Array.from({ length: parts }, (_, i) => ({ name: parts > 1 ? `${t}:${i + 1}/${parts}` : t, s: s / parts }));
    }).sort((a, b) => b.s - a.s),
    sum = jobs.reduce((n, j) => n + j.s, 0),
    n = Math.min(most, Math.max(1, Math.ceil(sum / Math.max(jobs[0]?.s ?? 1, 240)))),
    piles = Array.from({ length: n }, () => ({ s: 0, names: [] }));
  for (const j of jobs) {
    const p = piles.reduce((a, b) => (b.s < a.s ? b : a));
    p.names.push(j.name);
    p.s += j.s;
  }
  return piles.filter(p => p.names.length).map(p => p.names.join(' '));
};
