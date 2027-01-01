# PR Diagram Bot — reviewing `.drawio` changes as pictures

Goal: in CI, for every `.drawio` file a pull request touches, render the base
version, the head version, and a colour-coded diff, then post them as a
sticky PR comment (and the job summary) so reviewers see pictures instead of
raw XML diffs.

Read this when you're setting up (or troubleshooting) automated PR diagram
review for a repo.

## Before you set it up (local change)

This sends diagrams off the machine: the images land in GitHub build artifacts
and the report in a PR comment, where everyone with access to the repository
can read them. For a confidential diagram, run `prdiff.py` locally instead (last
section). Set up CI only after the user agrees to this for the repository.

Never reference the upstream project's GitHub Actions: they run upstream's code,
not this offline copy, with a token that can write to the PR.

## Pieces

`scripts/prdiff.py` does the work. `changed_drawios()` finds what changed
(`git diff --name-status`); for each file it exports base/head PNGs via the
draw.io CLI and, for modified files, chains `drawiodiff.py` ->
`autolayout.py` -> CLI export into a third diff PNG; `render_markdown()`
turns all of that into one Markdown report.

## Adopting it in your own repo

1. Copy this skill's `scripts/` and `styles/` folders, side by side, into the
   repository.
2. Write a `pull_request` workflow with `paths: ["**/*.drawio"]`. Check out with
   `fetch-depth: 0`, because `prdiff.py` needs both refs. Pin every third-party
   action to a commit.
3. Run `prdiff.py` as in the last section and append the report to
   `$GITHUB_STEP_SUMMARY`. Upload the PNG files as an artifact.
4. Only for a PR comment, add `permissions: pull-requests: write`; otherwise
   `contents: read` is enough.

## Runner tooling

The runner needs the draw.io desktop CLI, Graphviz (`dot`, for `autolayout.py`)
and, because the CLI is Electron-based, a virtual display (`xvfb-run`). The
bundled scripts add `xvfb-run` themselves on headless Linux.

If the draw.io CLI is missing (or fails), `prdiff.py` does **not** hard-fail
the run — the Markdown report still lists every changed file and its status,
just without images, with a note that image export was skipped. `git`
missing (or `--repo` not being a git repository) IS fatal, since without git
there is nothing to diff.

## Keeping one comment per PR

Start the comment body with an HTML marker, for example
`<!-- drawio-pr-diff-bot -->`. Before posting, look for a comment that starts
with it (`gh api .../issues/<n>/comments`) and `PATCH` that one; otherwise create
it with `gh pr comment`.

## Running it locally

```
python3 skills/drawio-skill/scripts/prdiff.py --base origin/main --head HEAD \
  --out-dir drawio-pr -o drawio-pr/report.md
```

`--base`/`--head` are any git refs or SHAs (`--head` defaults to `HEAD`);
`--repo` points at a different working tree (default: current directory).
Open `drawio-pr/report.md` to preview exactly what the PR comment will say.
