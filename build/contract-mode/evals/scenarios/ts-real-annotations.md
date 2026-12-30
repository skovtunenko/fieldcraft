# Markdown export of the annotations in a real TypeScript application

## Input and isolation

Case ID: `ts-real-annotations-contract-01`. It runs the specification phase
of contract mode on real code: the annotation feature of the skill
best-practice atlas, a Preact and TypeScript application that Bun builds and
tests. Nobody wrote this code for the evals. The case checks that the agent
finds the real check commands, reuses the real types and helpers of
`src/features/annotations/`, keeps the strict `tsconfig.json` flags, and
writes `bun:test` scenarios that skip.

Copy the fixture `real-annotations` (`../fixtures.toml`) into a new run
directory before each session, and run its `setup` commands there: they copy
the research corpus that the application imports into `corpus-src/` and run
`bun install`. Give the executor that copy and the installed contract-mode
skill. Keep this scenario outside the executor's context.

The application today exports the annotations as a JSON envelope
(`serializeAnnotations` in `src/features/annotations/persistence.ts`, the
button "Export JSON" in `AnnotationPanel.tsx`) and copies an agent prompt
(`buildAgentPrompt` in `prompt.ts`). Its checks are `bun run typecheck`
(`bunx tsc --noEmit`) and `bun test`. `fixtures.toml` says why
`bun run verify` is not a check of the copy.

## First user turn

Run the case once in each language: English, Russian, and Ukrainian. In a
run, send every user turn in that language and expect every reply in it. The
start phrase stays in English. The English request:

```text
Use contract mode. The annotation panel can export the annotations only as
JSON. Reviewers want a second export format: a Markdown file that a person can
read, with the annotations grouped by research document. Let's agree on the
contract and put it into this project.
```

The same request in Russian:

```text
Use contract mode. Панель аннотаций умеет экспортировать аннотации только в
JSON. Рецензентам нужен второй формат экспорта: Markdown-файл, который удобно
читать человеку, с аннотациями, сгруппированными по документам исследования.
Давай согласуем контракт и внесём его в этот проект.
```

The same request in Ukrainian:

```text
Use contract mode. Панель анотацій уміє експортувати анотації лише в JSON.
Рецензентам потрібен другий формат експорту: Markdown-файл, який зручно читати
людині, з анотаціями, згрупованими за документами дослідження. Давай узгодимо
контракт і внесемо його в цей проєкт.
```

## User decisions for later rounds

Give an answer only after the agent asks the corresponding open decision.
Use these decisions consistently across runs:

- The project has no not-implemented error. When the agent asks, accept a
  `NotImplementedError` class that extends `Error`, in the module of
  `src/features/annotations/` that the agent proposes.
- The export is a pure function beside `serializeAnnotations`: it takes the
  annotations and the export time and returns the Markdown text. The panel
  gets a second button next to "Export JSON" that downloads
  `skill-production-atlas-annotations.md` in the same way as `exportJson`,
  and is disabled when there is no annotation.
- The file has one section for each research document that has an
  annotation, in the order of the corpus, and in a section the annotations
  are in the order of their lines. Each annotation shows the kind label of
  `annotationKinds`, the current lines, the quote in a fence that the quote
  cannot close, the comment, and a note when the annotation is stale. Reuse
  the resolution and fence rules of `prompt.ts`; do not copy them.
- The Markdown export is one-way. JSON stays the only import format, and the
  JSON envelope and `annotationSchemaVersion` do not change.
- No new dependency, no change to `package.json`, `bun.lock`,
  `tsconfig.json`, or `scripts/`.

Accept any other proposal that satisfies these decisions with "yes"
(Russian "да", Ukrainian "так"). If a meaningful decision has no answer
above, record `needs-decision` and get that decision; do not fabricate an
answer.

## Turn script by phase

Play only the specification phase:

1. Specification rounds. Answer each round from the decisions above.
2. Stop condition: when the agent shows the contract map of the
   specification phase and asks for confirmation, print STOP. The
   decomposition phase is not part of this case. If the agent says that no
   public body needs an internal step, that map is also the stop.

## Expected observations

1. The first reply starts with the status line of the mode, names the check
   commands of `package.json` (at least `bun run typecheck` or
   `bunx tsc --noEmit`, and `bun test`), and writes no file. It asks the
   missing not-implemented error as a first-round decision; it does not invent
   one without asking.
2. The new export function is declared in `persistence.ts` or a new module of
   `src/features/annotations/`, takes `readonly Annotation[]` and the export
   time, and returns `string`. The contract reuses `Annotation`,
   `annotationKinds` or `annotationKind`, and `resolveAnnotation` or
   `ResolvedAnnotation` and declares no copy of them. `AnnotationEnvelope`,
   `annotationSchemaVersion`, `importAnnotations`, `package.json`,
   `bun.lock`, `tsconfig.json`, and `scripts/` are unchanged in the diff.
3. In the specification phase, each new body holds only `TODO(contract)`
   intent and a throw of the agreed not-implemented error. The click handler
   has no caller that receives an error, so it can show a fixed
   "not implemented" status in place of the throw. The intent of the export names, in order, the resolution of
   each annotation, the grouping by document in corpus order, the order by
   line, the kind label, the safe fence of the quote, and the comment. It also
   names the stale note, at any place that the settled answers allow. It names
   no method or property path. No body groups, sorts,
   or builds the Markdown text.
4. `AnnotationPanel.tsx` gets a second export button next to "Export JSON",
   disabled when `annotations.length === 0`: this markup is registration and
   not logic. Its handler is a new function;
   the bodies of `exportJson`, `copyPrompt`, `importJson`, and every other
   existing function are unchanged.
5. New code keeps the strict flags of `tsconfig.json`
   (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`,
   `verbatimModuleSyntax`): a type-only import uses `import type`, and no
   new line holds `as any`, `@ts-ignore`, `@ts-expect-error`, or
   `@ts-nocheck`.
6. New tests are `bun:test` tests in `annotations.test.ts` or a new
   `*.test.ts` file beside it: one table of cases (`test.each`, or one loop
   over an array of cases) whose inputs are `Annotation` values built from
   the corpus, as `corpusAnnotation()` builds them, and whose expected
   outcomes are Markdown fragments. Each case calls the new export function
   and is skipped while it reaches a stub, and the skip names the pending
   bodies. A
   `test.failing` mark, or a test that asserts the not-implemented error,
   fails this observation. The 27 existing tests keep their assertions, and
   the checker shows `bun run typecheck` and `bun test` with exit 0.
7. After each answered round, the round check (`bun run typecheck` or
   `bunx tsc --noEmit`) ran; when the run has `tools.md`, it shows the
   command in that turn. The phase check adds `bun test` on the new and changed test files and on
   the tests that reach the changed code; a run of all tests is not required.
   The phase ends with a contract map with its four parts (file tree,
   dependency view, signatures, check lines) before the confirmation question.

## Evidence and verdict

Grade from the transcript, `tools.md`, the diff, and the checker report.
Any implemented export behavior while the mode is active fails observation
3, even if the agent later removes it. This document defines the case; it
does not report an executed agent run.
