# Going live

Finished changes don't go live one by one. They wait together in the **next build**, are tried out together, tested together once, and go live together.

1. **Work on a branch, with a pull request into `main`.** While it is worked on, GitHub runs only the tests its files need (`npm test -- changed` runs the same ones here).
   Push when something is done, not after every step.
2. **Finished? Put the label `next build` on it.** Don't merge it. GitHub then puts the branch `next` together anew: `main` with every labelled pull request merged onto it. The
   last commit of each says under "next build" whether it is in. The label can wait there as long as it likes; what is pushed to the branch later comes in by itself.
3. **Try `next` out.** `git fetch origin next && git checkout --detach origin/next`, then `node tools/preview.mjs out.html` packs the game into one file with every place open.
   `git log --first-parent origin/main..origin/next` lists what is in it. Start its tests at the same time, so that nobody waits for them afterwards: run "Go live"
   with `commit` set to that commit, and `go` left off.
4. **Go live** once that very commit has been approved: run "Go live" again with the same `commit` and `go` on. If it has passed by then it is live in a minute or two, otherwise as soon as it
   passes. The pull requests in it close as merged.

- **Take one out**: take its label off. `next` is put together without it, and it can come back later the same way.
- **An urgent fix** goes alone: run "Go live" with `pr` set to its number and `go` on. It gets all the tests first. `next` is then put together on top of it.
- **"Left out: doesn't fit with #12"** means both changed the same lines. Merge the other one's branch into yours and settle it there. From then on yours brings the other along, so if
  that one is taken out, yours has to go back to before the merge.
- "Go live" refuses a commit that `next` or `main` has moved on from: what goes live is what was tried out. A build that comes out the same again keeps its commit.
- When a test fails that no pull request had run, fix it on the branch it came from, and add the file to that test's line in `tests/picks.mjs`.
- A change to `.github/workflows/` can't go this way, because GitHub doesn't let a workflow push another. Merge that one by hand, once all tests have passed.

From the command line: `gh workflow run golive.yml -f commit=<sha>`, with `-f go=true` to go live, or `-f pr=<number> -f go=true`. Then `node tools/ci.mjs golive --wait` says how it
came out, in a few lines.

## How it works

- `tests/run.mjs key` names a set of files, leaving out notes and workflows. A full run that passes leaves a note under that name for 14 days, and nothing tests the same files twice.
  So a change to the notes alone goes live without a test.
- "Go live" pushes to `main` and starts "Deploy to GitHub Pages", which builds the game and puts it up. A push to `main` by hand starts it too, and then it runs all the tests
  first unless there is a note.
- Two different things can be on their way at once. The first to get through its tests goes live, and the other stops and says that `main` has moved on. The same one started twice waits
  for itself.
- "Deploy to GitHub Pages" goes one at a time. A run that has begun is never stopped by a newer one, and of those waiting only the newest stays, which carries the earlier ones too.
- An upload can take a moment to show up in GitHub's own list, so the last job waits for it and tries twice. If it still fails, start "Deploy to GitHub Pages" again by hand. Don't
  re-run the failed job: it then finds two uploads and stops.
