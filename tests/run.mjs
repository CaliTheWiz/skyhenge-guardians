/* npm test                       runs everything
   npm test -- layout touch       runs only those
   npm test -- changed            runs what the files you changed since main need: see picks.mjs
   npm run pilots                 flies full runs with every ship (slow); see play.mjs for its options
   A test that passes prints one line, and one that fails also says what failed. --all, or VERBOSE=1, prints every check.

   Most tests draw the game small and rough, because drawing is what takes the time. SHARP=1 draws it in full, for pictures worth looking at.
   For .github/workflows: `groups` prints the tests dealt out over machines, all of them or with `groups changed` only what a change needs, and `key`
   prints a name for exactly these files, notes left out, so that what has passed once isn't tested again. */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, build, checked, openBrowser, serve } from './lib.mjs';
import { NONE, TESTS, deal, orphans, pick } from './picks.mjs';

const ALL = Object.keys(TESTS),
  asked = process.argv.slice(2).filter(a => a !== '--all'),
  git = (...a) => {
    const r = spawnSync('git', a, { cwd: ROOT, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`git ${a.join(' ')}: ${r.stderr}`);
    return r.stdout.split('\n').filter(Boolean);
  },
  /** Every file that differs from where this branch left main, whether it is committed or not. */
  changed = () => {
    const from = git('merge-base', process.env.BASE ?? 'origin/main', 'HEAD')[0];
    return [...new Set([...git('diff', '--name-only', '--no-renames', from), ...git('ls-files', '--others', '--exclude-standard')])];
  };

if (process.argv.includes('--all')) process.env.VERBOSE = '1';

const lost = orphans(fs.readdirSync(path.join(ROOT, 'src')));
if (lost.length) throw new Error(`No test in tests/picks.mjs is about ${lost.map(f => `src/${f}.ts`).join(', ')}. Add each to the \`of\` of the tests that would notice if it broke.`);

if (asked[0] === 'key') {
  const files = git('ls-tree', '-r', 'HEAD').filter(l => !NONE.test(l.split('\t')[1]));
  console.log(crypto.createHash('sha1').update(files.join('\n')).digest('hex'));
  process.exit();
}
if (asked[0] === 'groups') {
  const need = asked[1] === 'changed' ? pick(changed()) : ALL;
  console.log(`list=${JSON.stringify(deal(need))}\nall=${need.length === ALL.length}`); // as steps of a workflow hand things on
  process.exit();
}
const names = asked[0] === 'changed' ? pick(changed()) : asked.length ? asked : ALL;
for (const n of names) if (!TESTS[n.split(':')[0]]) throw new Error(`No test called ${n}. Choose from: ${ALL.join(', ')}`);
if (asked[0] === 'changed') console.log(names.length ? `These changes need: ${names.join(' ')}` : 'These changes need no test.');
if (!names.length) process.exit();
build();
const browser = await openBrowser(),
  site = await serve(),
  wrong = [];
for (const name of names) {
  const [n, share] = name.split(':');
  process.env.SHARE = share ?? '1/1';
  if (TESTS[n].sharp || process.env.SHARP) delete process.env.ROUGH;
  else process.env.ROUGH = '1';
  const from = Date.now(),
    { count, failed } = checked;
  let broke = false;
  Object.assign(checked, { name, last: [] });
  try {
    await (await import(`./${n}.mjs`)).default({ browser, url: site.url });
    if (checked.count === count) throw new Error('it checked nothing');
  } catch (e) {
    broke = true;
    process.exitCode = 1;
    console.log(`FAIL ${name}: ${e.message}`);
    if (checked.last.length && !process.env.VERBOSE) console.log(['  The last checks that passed before that:', ...checked.last].join('\n    '));
  }
  const all = checked.count - count,
    bad = checked.failed - failed,
    took = `${Math.round((Date.now() - from) / 1000)} s`;
  if (broke || bad) wrong.push(name);
  console.log(`${broke || bad ? 'FAIL' : 'ok  '} ${name}: ${bad ? `${bad} of ${all} checks failed` : broke ? `broke off after ${all} checks` : `${all} checks`}, ${took}`);
}
await browser.close();
site.stop();
console.log(wrong.length ? `${wrong.length} of ${names.length} tests failed. Again: npm test -- ${wrong.join(' ')}` : 'All good. Look at the pictures in shots/ too.');
process.exit(); // a test that failed half way can leave its own server running
