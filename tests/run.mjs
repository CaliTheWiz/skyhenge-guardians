/* npm test                       runs everything
   npm test -- layout touch       runs only those
   npm test -- group 3            runs the third of the groups below, which GitHub runs side by side
   npm run pilots                 flies full runs with every ship (slow); see play.mjs for its options */
import { build, openBrowser, serve } from './lib.mjs';

/** Every test, in groups that take about as long as each other. A new one goes into the quickest: the times are printed after each. */
const GROUPS = [
    ['home'],
    ['saves'],
    ['layout'],
    ['touch', 'water', 'edges'],
    ['lava', 'clouds'],
    ['flight', 'nose'],
    ['plane', 'pad'],
    ['vents', 'spin'],
    ['sand', 'forge'],
    ['tunnel', 'smoke'],
    ['play', 'scorpion', 'worlds'],
    ['fox', 'effects', 'ending'],
    ['rings', 'placing', 'sounds'],
    ['ghost', 'graphics', 'offline', 'bombs'],
  ],
  ALL = GROUPS.flat(),
  asked = process.argv.slice(2);
if (asked[0] === 'groups') {
  console.log(JSON.stringify(GROUPS.map((_, i) => i + 1))); // for .github/workflows/test.yml
  process.exit();
}
const names = asked[0] === 'group' ? (GROUPS[asked[1] - 1] ?? []) : asked.length ? asked : ALL;
if (!names.length) throw new Error(`There are ${GROUPS.length} groups`);
for (const n of names) if (!ALL.includes(n)) throw new Error(`No test called ${n}. Choose from: ${ALL.join(', ')}`);
console.log('building');
build();
const browser = await openBrowser(),
  site = await serve();
for (const n of names) {
  console.log(n);
  const from = Date.now();
  try {
    await (await import(`./${n}.mjs`)).default({ browser, url: site.url });
  } catch (e) {
    console.log('  FAIL ' + e.message);
    process.exitCode = 1;
  }
  console.log(`  ${n} took ${Math.round((Date.now() - from) / 1000)} s`);
}
await browser.close();
site.stop();
console.log(process.exitCode ? 'Something failed.' : 'All good. Look at the pictures in shots/ too.');
process.exit(); // a test that failed half way can leave its own server running
