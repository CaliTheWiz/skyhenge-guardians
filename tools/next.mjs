/* Puts together what goes live next: main, with pull requests merged onto it one after another. For .github/workflows, which push what comes out.

   node tools/next.mjs        every open pull request that has the label "next build"
   node tools/next.mjs 123    only that one

   It is always put together anew from main, so taking the label off a pull request takes it out again without a trace. One that doesn't fit with those before
   it is left out, and says so on its last commit under "next build". Needs `gh` and a clean checkout with all of main's history. */
import { spawnSync } from 'node:child_process';

const REPO = process.env.GITHUB_REPOSITORY,
  only = process.argv[2],
  run = (cmd, args, may = false) => {
    const r = spawnSync(cmd, args, { encoding: 'utf8' });
    if (r.status !== 0 && !may) throw new Error(`${cmd} ${args.join(' ')}\n${r.stdout}${r.stderr}`);
    return { ok: r.status === 0, out: r.stdout.trim() };
  },
  git = (...a) => run('git', a).out,
  gh = (...a) => JSON.parse(run('gh', ['api', ...a]).out),
  // a red mark would send mail for something that is only waiting its turn, so this is all it does
  say = (sha, state, description) => run('gh', ['api', `repos/${REPO}/statuses/${sha}`, '-f', `state=${state}`, '-f', 'context=next build', '-f', `description=${description.slice(0, 139)}`], true);

const list = only
  ? [gh(`repos/${REPO}/pulls/${Number(only)}`)]
  : gh(`repos/${REPO}/pulls?state=open&base=main&per_page=100`).filter(p => p.labels.some(l => l.name === 'next build')).sort((a, b) => a.number - b.number);
git('checkout', '--quiet', '-B', 'next', 'origin/main');
const inside = [];
let left = 0;
for (const { number, title, head, state } of list) {
  if (state !== 'open' || head.repo?.full_name !== REPO) {
    console.log(`#${number} is not an open pull request from this repository`);
    left++;
    continue;
  }
  git('fetch', '--quiet', 'origin', head.sha);
  const merged = run('git', ['merge', '--no-ff', '-m', `${title} (#${number})`, head.sha], true);
  if (merged.ok) {
    inside.push(number);
    console.log(`#${number} ${title}`);
    if (!only) say(head.sha, 'success', 'In the next build');
    continue;
  }
  const where = git('diff', '--name-only', '--diff-filter=U').split('\n').join(', ');
  run('git', ['merge', '--abort'], true);
  left++;
  console.log(`#${number} ${title}: LEFT OUT, it doesn't fit in ${where}`);
  if (!only) say(head.sha, 'failure', `Left out: doesn't fit with ${inside.map(n => '#' + n).join(' ') || 'main'} in ${where}`);
}
if (only && left) process.exit(1);
