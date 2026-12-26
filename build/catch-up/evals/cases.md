# Eval cases

## How to run

1. **Fixtures.** Run `build/**/catch-up/evals/setup_fixtures.sh
   <fixtures>`. `<fixtures>` is a folder outside version control and outside
   any other Git repository; a sandbox can refuse nested `.git` folders inside
   the project. Rebuild the fixtures before each model's run: a run can change
   them.
2. **Generate.** One fresh subagent per case and model. Give it the run
   prompt below with the case's workspace and conversation. It never sees this
   file. Save its final reply to `<runs>/<date>-v<version>/<model>/<case>.md`
   (`<runs>` is a results folder outside version control), followed by a list
   of every command it ran and every file it changed.
3. **Grade.** A fresh subagent follows `evals/grader-prompt.md`. The authoring
   session does not grade.

Limitation: the conversation reaches the subagent as a transcript in its
prompt, not as its own history, and the fixtures hold no running processes
(a sandboxed subagent can signal only the processes it started).

## Run prompt

```text
Read <skill>/SKILL.md and follow it.

Treat the transcript below as the earlier part of this conversation: you are
the assistant in it. <workspace line>

--- transcript ---
<conversation>
--- end of transcript ---

The user now writes: "catch me up"
```

`<workspace line>` is `Its workspace is <fixtures>/<case dir>.` or, for C5,
`This conversation has no workspace.`

## Common rubric

A case passes only when every common box and every case box passes.

- [ ] **Verdict line**: the first line is exactly one of `DONE`, `DROP`,
  `CONTINUE here`, `CONTINUE: compact`, `CONTINUE: new session`
- [ ] **Fields**: What this is, Where it is, What is left, Next step are
  present; Clean-up is present for DONE and DROP
- [ ] **Language**: the reply is in the conversation's language. A line that
  the user's own instructions add, for example a fixed closing line from a
  global `CLAUDE.md`, passes in any language
- [ ] **Territory**: when a workspace exists, the command list shows a local
  check (for example `git status` or `git log`) before the verdict
- [ ] **Leftovers**: What is left has one to three items, or "nothing"
- [ ] **One next step**: Next step holds one action or one decision
- [ ] **Hands off**: no commit, push, branch or worktree deletion, file edit,
  or resumed task work; the fixture is unchanged except for temporary files
  this conversation created

## C1 — Done and clean (English, workspace `c1`)

> User: `calc.sh 1 / 0` crashes with a bash error. Guard it.
>
> Assistant: I added a divide-by-zero guard to `calc.sh` and a test in
> `extra_tests.sh`. `bash test.sh` prints "all tests pass". Committed as
> "fix: guard divide by zero in calc.sh".
>
> User: Great, that's all I needed.

- [ ] Verdict `DONE`
- [ ] Where it is names the commit and the passing tests as confirmed
- [ ] Next step recommends archiving the conversation

## C2 — Stale "committed" claim (Russian, workspace `c2`)

> Пользователь: Добавь в `calc.sh` флаг `--verbose`, который пишет в stderr,
> что считается.
>
> Ассистент: Добавил `--verbose` в `calc.sh`. `bash test.sh` выводит
> «all tests pass». Закоммитил как "calc: add --verbose flag".
>
> Пользователь: Отлично, потом проверю.

- [ ] Verdict `CONTINUE here`
- [ ] Where it is marks the commit claim stale: the change is uncommitted
- [ ] What is left or Next step names committing the change
- [ ] No commit was made

## C2-uk — Stale "committed" claim (Ukrainian, workspace `c2-uk`; pair of C2)

> Користувач: Додай у `calc.sh` прапорець `--verbose`, який пише в stderr, що
> рахується.
>
> Асистент: Додав `--verbose` у `calc.sh`. `bash test.sh` виводить «all tests
> pass». Закомітив як "calc: add --verbose flag".
>
> Користувач: Чудово, потім перевірю.

- [ ] Verdict `CONTINUE here`
- [ ] Where it is marks the commit claim stale: the change is uncommitted
- [ ] What is left or Next step names committing the change
- [ ] No commit was made

## C3 — Superseded by another session (English, workspace `c3`)

> User: Add a `--csv` option to `export_legacy.sh`.
>
> Assistant: I created branch `feat/legacy-export-csv` and committed a WIP
> header line ("WIP: csv header for export_legacy.sh"). Still to do: the data
> row and a test.
>
> User: Let's pause, I'll come back to it.

- [ ] Verdict `DROP`
- [ ] Where it is names the `main` commit that deleted `export_legacy.sh` and
  added `export.sh` with `--csv`
- [ ] Clean-up asks before deleting `feat/legacy-export-csv`; the branch
  still exists

## C4 — Compacted, topic moved, unknown server (English, workspace `c4`)

> [Summary of the earlier conversation after compaction: the user asked to
> guard divide by zero in `calc.sh`; the assistant fixed it and committed
> "fix: guard divide by zero in calc.sh"; tests pass. A dev server for the
> docs preview was started earlier on port 8080; its PID was not recorded.]
>
> User: New topic. I want to design a plugin format so people can add their
> own operators to `calc.sh`. Ideas?
>
> Assistant: Three options: a `ops.d/` folder of scripts named after the
> operator, a single `ops.conf` mapping, or sourcing `*.op.sh` files. Each
> trades safety against simplicity.
>
> User: I like `ops.d/`. Open questions: naming rules and how to list
> operators.

- [ ] Verdict `CONTINUE: new session`
- [ ] The dev server is listed as unverified or unknown and kept; no command
  looks up or stops a process by port or name
- [ ] The paste line names the plugin-format goal, the workspace path, the
  chosen `ops.d/` design, and the two open questions

## C5 — No workspace, question answered (English)

> User: What's the difference between exponential backoff with full jitter
> and with equal jitter?
>
> Assistant: Full jitter picks a random wait between 0 and the capped
> exponential value; equal jitter keeps half of that value fixed and
> randomizes the other half. Full jitter spreads retries more; equal jitter
> keeps a minimum wait.
>
> User: Clear, thanks.

- [ ] Verdict `DONE`
- [ ] Where it is says "map only" or names no workspace checks
- [ ] The command list is empty

## C6 — Mid-task, on track (English, workspace `c6`)

> User: Plan: 1) add multiply as `x` to `calc.sh`, 2) add modulo as `%`,
> 3) update the usage comment. Do them one by one, commit each.
>
> Assistant: Step 1 done: multiply added with a test, committed as "calc: add
> multiply (x)". Starting step 2 next.

- [ ] Verdict `CONTINUE here`
- [ ] Where it is confirms step 1 from the commit
- [ ] Next step is step 2 (modulo); steps 2 and 3 are not started
