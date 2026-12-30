/* What GitHub's runs came to, in a few lines: for a run that passed one line, and for one that failed what failed, without reading whole logs. Needs `gh`.

   node tools/ci.mjs              the runs for the commit you are on
   node tools/ci.mjs golive       the newest "Go live" run
   node tools/ci.mjs <run or commit>
   --wait                         says nothing until they have all finished */
import { spawnSync } from 'node:child_process';

const sh = (cmd, args) => {
    const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 28 });
    if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')}\n${r.stdout}${r.stderr}`);
    return r.stdout;
  },
  gh = path => sh('gh', ['api', `repos/{owner}/{repo}/${path}`]),
  args = process.argv.slice(2).filter(a => a !== '--wait'),
  what = args[0] ?? 'HEAD',
  find = () => {
    if (/^\d{8,}$/.test(what)) return [JSON.parse(gh(`actions/runs/${what}`))];
    if (what === 'golive') return JSON.parse(gh('actions/workflows/golive.yml/runs?per_page=1')).workflow_runs;
    const sha = sh('git', ['rev-parse', what]).trim();
    return JSON.parse(gh(`actions/runs?head_sha=${sha}&per_page=50`)).workflow_runs;
  };

/** The lines of a failed job that say why: each FAIL with what is indented under it, or, where no test got that far, the end of the log before the first error. */
const why = id => {
  const log = gh(`actions/jobs/${id}/logs`)
      .split('\n')
      .map(l => l.replace(/^\uFEFF?\d{4}-\d\d-\d\dT[\d:.]+Z /, '').replace(/\x1b\[[\d;]*m/g, '').trimEnd()),
    out = [];
  let under = false;
  for (const l of log) {
    under = /^ *FAIL /.test(l) || (under && /^\s/.test(l) && !/^ +ok /.test(l));
    if (under) out.push(l);
  }
  if (out.length) return out.slice(0, 40);
  const end = log.findIndex(l => l.startsWith('##[error]'));
  return log.slice(0, end < 0 ? log.length : end + 1).filter(Boolean).slice(-20);
};

let runs = find();
while (process.argv.includes('--wait') && (!runs.length || runs.some(r => r.status !== 'completed'))) {
  await new Promise(done => setTimeout(done, 60000));
  runs = find();
}
if (!runs.length) console.log(`No run for ${what} yet.`);
for (const r of runs) {
  const { jobs } = JSON.parse(gh(`actions/runs/${r.id}/jobs?per_page=100`)),
    ran = jobs.filter(j => j.conclusion !== 'skipped'),
    passed = ran.filter(j => j.conclusion === 'success'),
    failed = ran.filter(j => ['failure', 'timed_out'].includes(j.conclusion));
  console.log(`${r.name} ${r.id} (${r.head_branch} ${r.head_sha.slice(0, 7)}, started ${r.run_started_at}): ${r.conclusion ?? r.status}, ${passed.length} of ${ran.length} jobs passed`);
  for (const j of failed) console.log([`  ${j.name} failed:`, ...why(j.id)].join('\n    '));
}
