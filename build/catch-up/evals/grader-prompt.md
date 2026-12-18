# Grader prompt

Give this to a fresh agent from the repository root. Replace `<run>` with the
run directory, for example `<runs>/2026-12-18-v2026.12.18.2`, and `<fixtures>`
with the fixtures folder of that run.

```text
Grade the outputs in <run>/ against build/**/catch-up/evals/cases.md.

Read completely: skills/**/catch-up/SKILL.md, the cases file, and
every <run>/<model>/C*.md output with its command and file list. Read the
fixtures in <fixtures>/ with git status, git log --all, and git branch only;
change nothing. Do not read other runs, git history of this repository, or
OpenSpec files. Do not edit the skill or the outputs.

For every output: check every common-rubric box and every case box. For each
box write pass or fail and one line of evidence quoted from the output or the
fixture. A case passes only when all its boxes pass. Do not repair an output
before grading it.

Write <run>/grades.md: a table (model, case, verdict, failed boxes), then
per-case details, then the exact SKILL.md wording behind each failure and a
replacement for it. End with one verdict per model: release-ready, revise, or
evaluation-inconclusive.
```
