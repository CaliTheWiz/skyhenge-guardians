/* npm test                       runs everything
   npm test -- layout touch       runs only those
   npm test -- group 3            runs the third of the groups below, which GitHub runs side by side
   npm run pilots                 flies full runs with every ship (slow); see play.mjs for its options */
import { build, checked, openBrowser, serve } from './lib.mjs';

/** Every test, in groups that take about as long as each other. A new one goes into the quickest: the times are printed after each.
    `layout:2/6` is the second sixth of the sizes in `layout`, which take forty minutes together on GitHub. */
const GROUPS = [
    ['home'],
    ['saves'],
    ['layout:1/6', 'cover'],
    ['layout:2/6'],
    ['layout:3/6'],
    ['layout:4/6'],
    ['layout:5/6'],
    ['layout:6/6'],
    ['touch', 'water', 'edges'],
    ['lava', 'clouds', 'freed'],
    ['flight'],
    ['plane', 'pad'],
    ['vents', 'spin', 'race'],
    ['sand', 'forge', 'wells'],
    ['tunnel', 'smoke'],
    ['play', 'scorpion', 'worlds'],
    ['fox', 'effects', 'ending'],
    ['rings', 'placing', 'sounds', 'nose', 'loop'],
    ['passage', 'ghost', 'graphics', 'offline', 'bombs', 'pausing', 'music'],
  ],
  ALL = [...new Set(GROUPS.flat().map(n => n.split(':')[0]))],
  asked = process.argv.slice(2);
if (asked[0] === 'groups') {
  console.log(JSON.stringify(GROUPS.map((_, i) => i + 1))); // for .github/workflows/test.yml
  process.exit();
}
const names = asked[0] === 'group' ? (GROUPS[asked[1] - 1] ?? []) : asked.length ? asked : ALL;
if (!names.length) throw new Error(`There are ${GROUPS.length} groups`);
for (const n of names) if (!ALL.includes(n.split(':')[0])) throw new Error(`No test called ${n}. Choose from: ${ALL.join(', ')}`);
console.log('building');
build();
const browser = await openBrowser(),
  site = await serve();
for (const name of names) {
  const [n, share] = name.split(':');
  process.env.SHARE = share ?? '1/1';
  console.log(name);
  const from = Date.now(),
    before = checked.count;
  try {
    await (await import(`./${n}.mjs`)).default({ browser, url: site.url });
    if (checked.count === before) throw new Error('it checked nothing');
  } catch (e) {
    console.log('  FAIL ' + e.message);
    process.exitCode = 1;
  }
  console.log(`  ${name} took ${Math.round((Date.now() - from) / 1000)} s`);
}
await browser.close();
site.stop();
console.log(process.exitCode ? 'Something failed.' : 'All good. Look at the pictures in shots/ too.');
process.exit(); // a test that failed half way can leave its own server running
