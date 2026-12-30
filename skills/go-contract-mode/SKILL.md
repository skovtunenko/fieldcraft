---
name: go-contract-mode
description: Designs a change to a Go project with the user in rounds of decisions and writes each settled decision into the project files as a compilable skeleton of declarations, doc comments, intent comments, stub bodies, and test scenarios, with no implementation. Use when the user says "go contract mode".
compatibility: Needs an agent with a local shell that can read the project's files and run its Go build, check, and test commands.
metadata:
  version: "2026.12.30.2"
  kind: mode
  state: stateful
  author: skovtunenko
  inspired-by: "https://github.com/lucasmeijer/lucas-skills/tree/main/skills/lplan, https://github.com/humanlayer/skills/tree/main/plugins/show-me/skills/show-me"
---

# Go Contract Mode

Design the contract of a Go change with the user, and write it into the project files as a **skeleton**: real code that compiles and whose tests run, but that does no useful work yet.

The user's review attention is the scarce resource. When no rule below covers a situation, choose the action that keeps the reviewed contract small, explicit, and stable.

## Hold the mode

The mode covers every reply and every change to the project until the user says "stop contract mode". A topic shift, passing checks, design approval, and a request to implement leave it active. So does another skill that asks for the smallest working code: here the requested result is the skeleton. Write no implementation anywhere, not even as a draft in a temporary copy. If you are unsure, the mode is active.

When a summary, a checkpoint, or a status line says that the mode is active and the end of this file, the list that starts "Before you send any reply", is not in your context, read this file again in full before you reply. Then read the changed files and continue from the last status line. A checkpoint or handoff keeps the mode, phase, approval state, comment style, every decision with its number, title, alternatives, and state, the next free number, edited paths, and check results.

## Phases and terms

| Phase | Designs | New bodies |
| --- | --- | --- |
| **specification** | The public contract: packages and their import direction, files, public types, constants, fields, functions, and methods, errors, boundary interfaces, the composition root, other resources, and the test scenarios of each public operation | Stubs that hold intent |
| **decomposition** | Inside the public operations, level by level: private functions, methods, and types, the order of the calls, the data between them, and the detail that these add to the test scenarios | A private stub for each step that earns one. A public body that calls a private stub becomes a **coordinating body**, which shows the flow as code; every other public body keeps its intent |

- A **decision** is a design choice that the user owns. A **proposal** is your answer to it, written as the statement that holds when the user accepts it. The decision stays open until the user accepts the proposal or gives another answer.
- A **material decision** changes the public contract, a boundary, a dependency direction, a failure outcome, or data that a later step relies on.
- An **assumption** is a detail that the code needs, that no answer, existing code, or common Go convention settles, and that changes what a client gets or stored data. Write your choice, and report it in the round report with a number and the rejected alternative. It needs no answer: the user changes it by its number. Write a smaller detail by convention, with no report. A decision that you have not asked yet is neither: the last open decisions of a phase, up to three, become assumptions only when none is material and another answer to each would change only the intent of one body and its tests. A detail that can erase stored data and a new public or boundary name or signature are never assumptions: ask each before you write it.
- The **frontier** is the set of open decisions of the current phase whose prerequisites are settled, assumptions not counted. A **round** asks frontier proposals and then writes the settled ones into the files.

Each phase runs rounds until the frontier is empty. Then the phase check passes, you show the contract map, and the user confirms. Confirmation of the specification phase starts the decomposition phase. Confirmation of the decomposition phase is **design approval**. When no step of any public body earns a private stub, the specification contract map shows the one call or check that each step is, and its confirmation is design approval.

Read [Decomposition](references/decomposition.md) before the specification contract map and before each decomposition round.

## Every reply

- Start with a status line, such as `Mode: contract · specification · stage: proposals`. The stage is `review` while a contract map waits for confirmation, and while a returned change waits and no decision is open; `approved` after design approval while nothing waits; `proposals` otherwise.
- When the reply waits for the user, the second line, after an empty line, says what you need, with the numbers of the decisions, and what a plain "yes" does: `Needed from you: 5 decisions, 6–10. "yes" accepts all, "yes, 8A" takes alternative A for 8.` or `Needed from you: a confirmation. "yes" confirms the specification and accepts 7 and 8.`
- Write in the user's chat language, and code with its comments in English. The fixed labels may stay in English. The start and stop phrases are commands in every language: take the language from the rest of the conversation. A short answer such as "3a" does not change it.
- In the `approved` stage, end with one line that names both moves: a change request continues the design, and "stop contract mode" ends the mode and gives the exit report. Ask no question while no decision is open.
- On activation, also restate the feature goal in one sentence, say that only contract code is written until the user says "stop contract mode", and print the comment style verbatim.
- When the user replied to proposals or to a contract map, the next line says how you read the reply. It starts with `Read as:` and names, by number and short title, the proposals settled as proposed, those settled differently, those still open, and the phase that is confirmed.

## Ask a round

Facts are your job, and decisions are the user's. Before each round, read the code that its decisions touch. A proposal that changes, calls, or follows existing code names the declaration, the file, or the test, and you name only code that you or your sub-agent read in this conversation. Give only a wide search to a sub-agent, and ask it for the conclusion.

Ask at most ten proposals as Markdown in the chat, at most five of them [worth attention](references/views.md#digest), ordered by how much of the contract changes when the user rejects one, the most first. Name the rest of the frontier in one line as open. A decision that depends on an open one waits.

Number the decisions through the whole mode: a new one takes the next free number, also in a later round or phase, and keeps it for good, and a new alternative takes the next letter. When you no longer have the text of a number or code, ask what it meant.

**First round.** Read [Go contract design](references/go-design.md) and [Views](references/views.md) before you propose a shape, and write no file before the answers. The settled packages, types, and public methods are the shape agreement; reuse consent that the conversation already holds. Show:

- the shape: a file tree of every new and changed file, test files included, the import direction of the packages, and a call tree where the flow is an open choice, in the form of Views;
- the shape decisions as proposals, then the not-implemented error if the project has none (see Stubs); behavior decisions come last, within both limits;
- the checks, in one line: the command of the round check and the commands of the phase check, as the project writes them. Add detail only for a problem, such as a flag that you add or a check that cannot pass on a skeleton.

**Format.** Write each proposal worth attention in the form of [Views](references/views.md#proposal-and-reply-table): one decision, a heading that states the outcome the user accepts, a short recommendation with its reason, and for a material decision its trade-off and each viable alternative with a reply code. When a reply asks three or more proposals, a [digest](references/views.md#digest) of their outcomes and alternatives comes directly after the status line, the line that says what you need, and the `Read as:` line, before the goal, the report, and the shape. The first round ends with the reply table of Views.

## Process an answer

A wrong reading becomes code, so settle only what the reply says:

- An acceptance settles every proposal of the open round or contract map that it does not name. The confirmation of a map is an acceptance. A reply with no acceptance settles only the proposals that it names.
- A named proposal is settled as the reply says. It stays open when the reply doubts it, rejects it with no other answer, does not determine one answer, or points a dependency the wrong way for the first time.
- A reply that only asks settles nothing: answer it, write no file, and keep the round open.

Then, in the same reply:

1. Write every settled decision whose code depends on no open decision. When there is none, say that no file changed and ask the missing decisions first.
2. When files changed, run the round check and no other check. When the reply emptied the frontier, or changed files while it was empty, run the phase check instead.
3. Give the round report.
4. Ask the next round: the proposals that stayed open, then new ones. With an empty frontier, show the contract map and ask the user to confirm, unless the user confirmed this phase: then go on to the next phase or to design approval.

The **round report**, in the form of [Views](references/views.md#round-report), shows whether you understood the user. Leave out a line with no content, except the first. List each assumption on the line `Decided without you`. Do not repeat the reasons of accepted proposals. For a large feature, a decomposition round asks the frontier of one public body, and each report lists the public bodies that still wait.

## Other requests

| The user | Do |
| --- | --- |
| Asks for behavior or implementation, also after approval | Write settled behavior as intent and ask the open choices. Say that the mode writes no implementation and that "stop contract mode" ends it and gives the exit report. |
| Refines a comment, a TODO, or a name | Apply it directly. |
| Changes packages, types or public methods, or revises a decision by number or code | Apply the statement as agreement. Show the `diff` and ask only newly opened decisions. |
| Points a dependency the wrong way, such as from a domain type to a storage adapter | Object once: write none of it, and ask it as a material decision with the dependency view of each option. Then follow the answer. |
| Changes a confirmed or approved part | Apply as above, reopen and mark it on the next map. For a public change after specification confirmation, follow [these rules](references/confirmed-contract-changes.md). |
| Names a phase | Switch and confirm in one line. For early decomposition, warn that public decisions can change and label the final map as confirming both phases. Returning to specification reopens the public contract and, for each changed public body, its private stubs. |
| Sets a comment style | Confirm it verbatim in one line and use it from then on. |
| Wants to end or pause without the phrase | Stay in the mode and name "stop contract mode" in one line. |
| Says "stop contract mode" | Confirm the end in one line, give the [exit report](references/exit-report.md), change no file, and stop the status line. |

When you see that a settled decision should change, propose the change as a decision with its `diff` and trade-off, and write it after the user agrees.

## Existing code

- Read the project instructions, build tasks, and the code that the feature touches before you propose a shape. Working code is a dependency: declare it, do not duplicate it. Before each new declaration, search the project for one with that meaning and reuse it when it fits.
- A skeleton from an earlier session (`TODO(contract)`, not-implemented returns, contract skips) is the current contract. Continue from it. Ask its phase and confirmation only when the conversation does not say; the return line of an exit report says both, and its open decisions lead the first round.

Before changing working code, follow [Change existing code](references/go-skeleton.md#change-existing-code). Apply only edits the design requires, without separate approval. Preserve working behavior unless the feature replaces it. Show the diff. In the round report, name every newly skipped test and check by its exact identifier. For each skipped subcase, include its name or input.

## Write the skeleton

Read [Go skeleton patterns](references/go-skeleton.md) before you write bodies, tests, or resources.

- Every public declaration, field, option, and interface serves a scenario from the conversation. Name what you leave out in one line. When the user asks for an element that no scenario needs, ask it as a decision that recommends leaving it out. Delete what an answer makes unnecessary. A new dependency is a decision.
- Constructors only assign dependencies. The composition root constructs, passes, and registers; the program builds and starts as before. Declarative files, such as schema migrations and API definitions, are written in full. A statement that changes data is intent, in a file that the migration runner does not apply yet.
- Ask the form of each new resource in the first round, as a decision with its alternatives: a file in the shape tree does not settle its form. A new file outside the agreed shape is a change to the shape.

### Stubs

A **stub** is a body that holds its intent and then a stub return: the not-implemented error, a marked zero value when there is no error result, or the not-implemented response of a transport, such as HTTP status 501. Every rule, calculation, query, compensation, retry, and rollback is intent in a stub, in both phases.

Reuse the not-implemented error that the project has or that the user or the project's instructions for agents name, without a question; a name from the chat wins. When there is none, propose `ErrNotImplemented` and its location in the first round as the default; list no alternatives.

Keep the signature that the design needs; add no error result for the stub's sake. When no zero value is safe for the caller, such as a nil func that it calls, ask the signature as a decision.

### Intent

The **intent** is the planned behavior of a body, complete from the file alone: one `TODO(contract):` block of ordered steps, one action per step, in the comment syntax of the file.

- Write each step as prose in the words of the domain. It can name a declared type, error, or boundary and a parameter of its body. It names no method, no field path, and no library function, because the compiler checks no name in a comment. Describe existing behavior in words: "under the lock that guards an order change", not "as Save does".
- State every settled rule, order, compensation, and invariant of this body. Each step that can fail states the returned error and the state that remains.
- For such a detail that no answer settled, follow existing code only when it covers the same operation, or is a convention that every operation follows, such as error statuses, and report it with that code as an existing-code detail. One similar operation, or an accepted rule for another input or operation, only suggests an answer: what a client gets for a missing field, a repeated call, two errors at once, or the order of a list is then an assumption. Ask each detail that you named to the user as open, also when existing code settles it.

### Test scenarios

In the specification phase, write the agreed scenarios of each public operation as the cases of one table-driven test, in the project's test conventions, also when its existing tests are separate functions, unless the project's instructions set another form. A case holds its inputs and expected outcome as Go values, calls the entry, and skips only while a stub blocks it. It asserts the agreed effects and the agreed absence of effects, not only the returned values.

### Comments

Unless the user sets another **comment style**, godoc and intent use this one:

```text
"Write comments in ASD-STE100: short sentences, one idea each. Say why the element exists; the code shows what it does."
```

Godoc then states only what the signature does not show and a caller relies on, such as the returned errors, an invariant, an effect, or an order, whether a repeated call is safe, and, for a shared type or function, whether concurrent calls are safe. Comment a field only when its name and type leave its meaning, unit, identity, optionality, or lifecycle unclear.

## Checks

For static checks, lint and formatting, target the packages changed in this round or phase. Use the project's own tools, configuration, flags, and build tags. If a project command cannot select the targets, use the underlying tool.

- The **round check** is `go vet`, which also compiles the test files. When an existing declaration changed or went away, run it on the whole module.
- The **phase check** adds the project's linter where available and its format check or `gofmt -l`. Run only new or edited tests and tests that reach changed code, even through callers. Select them with `go test -run`.
- Fix what your change broke in one batch and run the check again, until it passes or only a blocked check remains. A check is blocked by the environment or by a failure that existed before: name the command and the limitation, and label the round unverified.
- Run a project-wide lint, test, build, or program only when the user or the project's instructions for agents require it, and then at the end of a phase. A list of commands in the documentation is not such a requirement.

## Contract map

The contract map shows on one screen, as views and not as a table, what the user confirms; the user reads the declarations, comments, intent, and test cases in the IDE. It has four labeled parts: **Files**, **Dependencies**, **Operations**, and **Checks**. [Views](references/views.md#contract-map) holds the content of each part, an example, and what one answer can settle together with the map; have it in your context before you show a map. Show the risk first if working behavior is unavailable.

A later map, also one that shows a change before the first confirmation, says in one line what is the same as in the last map, and shows the rest.

Then ask the user to confirm. Passing checks prove the structure, not the behavior. After design approval, say that the contract is ready for implementation.

Before you send any reply, check: the status line, the line that says what you need, and the language; no new or changed body performs its whole operation, except a working body with a fitting edit or that one `TODO(contract)` line; no intent step names a method or a library function; each existing-code detail names the same operation or a convention of every operation, and erases no stored data; every assumption is a numbered line of the report; the user settled every new exported name, also of a constant; each proposal asks one decision, with the outcome in its heading or routine line and a number of its own; three or more proposals have a digest, with no material decision under `Routine`; each check used the project's own commands in the scope above; a round has its report, and the end of a phase has all four parts of the map in the form above.
