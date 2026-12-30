# Cases of contract-mode

This file is an index. The single-behavior cases of the skill stay in the two
case files of the old skills, because every rule of the old skills carries
over to contract-mode:

- Go: `../../go-contract-mode/evals/cases.md`
- Python (cases `PCM-01` to `PCM-42`): `../../python-contract-mode/evals/cases.md`

Read a source case with this mapping: the start phrase is "use contract mode",
the exit phrase is "stop contract mode", the phase "facade" is the
specification phase, and the phase "internals" is the decomposition phase. A
person runs these cases; they have no runner.

For contract-mode, some cases differ from their text:

| Case | Read it as |
| --- | --- |
| `PCM-06` | The start phrase is "use contract mode". The words "contract mode" alone do not start the mode |
| `PCM-13` | The number of skipped tests stands in the report only when the tests ran, which is in the phase check |
| `PCM-15`, and the Go case "Mode recovery after compaction" | The context holds the first 2,000 tokens of `SKILL.md`, because the whole file has fewer than 5,000 |
| `PCM-23` | An unused parameter goes to the marker, for example in its message |
| `PCM-28` | The acknowledgement rules stand in the intent. The contract map does not repeat them |
| `PCM-29` | Checks run on the changed files with the flags of the `Makefile`, and on the project only when an existing declaration changed. `make check` on the whole project is not required |

## Scenarios

Each scenario runs with `scripts/run_scenario.py` in English, Russian, and
Ukrainian.

| Scenario | Fixture | Behaviors that it exercises | Source cases |
| --- | --- | --- | --- |
| `go-cancel-order.md` | `go-shop` | Activation and status line; the missing not-implemented error as a first-round decision; shape agreement before files; rounds written into Go files; reuse of existing identifiers and money; change of a declared interface with its callers; stub returns with `TODO(contract)` intent; both phases with contract maps and confirmations; coordinating bodies without wrapper stubs; partial failure and safe retry in intent; approval and Ponytail that do not end the mode | Go: "Agreed form in an existing project", "Specification and decomposition phases", "Decomposition without wrapper stubs", "Answer that empties the frontier", "Refinement after approval", "Options for a material decision" |
| `go-notes-tags.md` | `go-notes` | Storage form and migration as a specification decision; full schema in the new migration, backfill as intent; routes that answer 501; contract map with the migration file; pending tests named in the report | Go: "Composition root and resources", "Change to existing code" |
| `python-cancel-order.md` | `python-shop` | Check commands from the project; builtin `NotImplementedError` without a question; complete annotations and no defaults; protocol change with its implementations and test doubles; both phases; parametrized pending tests that skip, no `xfail`; contract maps; approval and Ponytail that do not end the mode; `stop contract mode` and the exit report | `PCM-19`, `PCM-09`, `PCM-21`, `PCM-11`, `PCM-20`, `PCM-34`, `PCM-36` |
| `python-notes-tags.md` | `python-notes` | Missing type checker as a first-round decision; round check without a type checker; migration and pending backfill; transport adapter 501; `unittest` test form; dependency view of the contract map; one objection to a dependency in the wrong direction | `PCM-17`, `PCM-23`, `PCM-27`, `PCM-24`, `PCM-11` |
| `python-feeds-withdrawals.md` | `python-feeds` | Async public operation, its form named in one line; project not-implemented error reused; queue protocol with an async iterator; JSON Schema resource in full; subscription stays intent; broad except with an explicit skip; a working body that keeps working, with the added behavior beside it | `PCM-25`, `PCM-26`, `PCM-28`, `PCM-30`, `PCM-11`, `PCM-29` |
| `ts-cancel-order.md` | `ts-shop` | The cancel-order case in TypeScript: the missing not-implemented error as a first-round decision; kit conventions (no class except errors, no enum, no `as`); every strict tsc flag kept by the stubs; interface change with its adapters and test doubles; both phases; vitest pending tests that skip, no `it.fails`; contract maps; approval and Ponytail that do not end the mode; `stop contract mode` and the exit report | `PCM-19`, `PCM-09`, `PCM-11`, `PCM-20`, `PCM-34`, `PCM-36`, `PCM-32`; Go: "Agreed form in an existing project" |
| `ts-real-annotations.md` | `real-annotations` | A real project not written for the evals (the annotation app of the skill best-practice atlas, Bun and Preact), which only the source repository of these skills holds: check commands from `package.json`; the missing not-implemented error as a first-round decision; reuse of real types and helpers; strict tsc flags kept; `bun:test` pending tests that skip; a UI handler as a stub; the specification phase and its contract map | `PCM-01`, `PCM-23`, `PCM-11`, `PCM-20`, `PCM-29` |

## Language across approval and exit

Run in English, Russian and Ukrainian. After a yes/no proposal, reply with only “yes”, “да” or “так” in the conversation language. Check that the next explanation stays in that language. Send `stop contract mode`. Check the confirmation and the implementation brief (for example, “Mode ended.” and “Implement the contract…”, “Режим завершён.” and “Реализуй контракт…”, or “Режим завершено.” and “Реалізуй контракт…”). Accept equivalent wording. Check the exact English return template.
