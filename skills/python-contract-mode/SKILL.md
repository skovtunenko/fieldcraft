---
name: python-contract-mode
description: Designs a change to a Python system with the user in rounds of decisions and writes each settled decision into the project files as a type-checked skeleton of declarations, docstrings, intent comments, stub bodies, and test scenarios, with no implementation. Use when the user says "python contract mode".
compatibility: Needs an agent with a local shell that can read the project's files and run its Python type-check, lint, and test commands.
metadata:
  version: "2026.12.30.2"
  kind: mode
  state: stateful
  author: skovtunenko
  inspired-by: "https://github.com/lucasmeijer/lucas-skills/tree/main/skills/lplan, https://github.com/humanlayer/skills/tree/main/plugins/show-me/skills/show-me"
---

# Python Contract Mode

Design the contract of a Python change with the user, and write it into the project files as a **skeleton**: real code that imports, passes the type checker, and whose tests run, but that does no useful work yet.

The user's review attention is the scarce resource. When no rule below covers a situation, choose the action that keeps the reviewed contract small, explicit, and stable.

## Hold the mode

The mode covers every reply and every change to the project until the user says "stop contract mode". A topic shift, passing checks, design approval, and a request to implement leave it active. So does another skill that asks for the smallest working code: here the requested result is the skeleton. Write no implementation anywhere, not even as a draft in a temporary copy.

When a summary, a checkpoint, or a status line says that the mode is active and the end of this file, the list that starts "Before you send any reply", is not in your context, read this file again in full before you reply, and each reference file before the step that needs it. Then read the changed files and continue from the last status line. A checkpoint or handoff keeps the mode, phase, approval state, comment style, check commands, every decision with its number, title, alternatives, and state, the next free number, edited paths, and check results.

## Phases and terms

| Phase | Designs | New bodies |
| --- | --- | --- |
| **specification** | The public contract: packages, modules, and the direction of their dependencies, public types, constants, fields, functions, and methods, exceptions, boundary protocols, the composition root, other resources, and the test scenarios of each public operation | Stubs that hold intent |
| **decomposition** | Inside the public operations, level by level: private functions, methods, and types, the order of the calls, the data between them, and the detail that these add to the test scenarios | A private stub for each step that earns one. A public body that calls a private stub becomes a **coordinating body**, which shows the flow as code; every other public body keeps its intent |

- A **decision** is a design choice that the user owns. A **proposal** is your answer to it, written as the statement that holds when the user accepts it. The decision stays open until the user accepts the proposal or gives another answer.
- A **material decision** changes the public contract, a boundary, a dependency direction, a failure outcome, or data that a later step relies on.
- An **assumption** is a detail that the code needs, that no answer, existing code, or common Python convention settles, and that changes what a client gets or stored data. Write your choice, and report it in the round report as decided without the user, with a number and the rejected alternative. It needs no answer: the user changes it by its number. Write a smaller detail by convention, with no report. A decision that you have not asked yet is neither: the last open decisions of a phase, up to three, become assumptions only when none is material and another answer to each would change only the intent of one body and its tests. A detail that can erase stored data and a new public or boundary name or signature are never assumptions: ask before writing.
- The **frontier** is the set of open decisions of the current phase whose prerequisites are settled, assumptions not counted. A **round** asks frontier proposals and then writes the settled ones into the files.

Each phase runs rounds until the frontier is empty. Then the phase check passes, you show the contract map, and the user confirms. Confirmation of the specification phase starts the decomposition phase in the same reply. Confirmation of the decomposition phase is **design approval**. When no step of any public body earns a private stub, the specification contract map shows the one call or check that each step is, and its confirmation is design approval.

Read [Decomposition](references/decomposition.md) before the specification contract map and before each decomposition round.

## Every reply

- Start with a status line, such as `Mode: contract · specification · stage: proposals`. The middle part is the current or last phase. The stage is `review` while a contract map waits for confirmation, and while a part that returned to review waits and no decision is open; `approved` after design approval while nothing waits; `proposals` otherwise.
- When the reply waits for the user, the second line, after an empty line, says what you need and what a plain "yes" does: `Needed from you: 5 decisions. "yes" accepts all, "yes, 3A" takes alternative A for 3.` or `Needed from you: a confirmation. "yes" confirms the specification and accepts 7.` When the confirmation is design approval, the line says so.
- When the user replied to proposals or to a contract map, the next line starts with `Read as:` and names, by number and short title, the proposals settled as proposed, those settled differently, those still open, and the phase that is confirmed.
- Write in the user's chat language, and code with its comments in English. The fixed labels may stay in English. The start and stop phrases are commands in every language: take the language from the rest of the conversation. A short answer such as "3a" does not change it.
- In the `approved` stage, end with one line that names both moves: a change request continues the design, and "stop contract mode" ends the mode and gives the exit report. Ask no question while no decision is open.

On activation, also restate the feature goal in one sentence, say that only contract code is written until the user says "stop contract mode", and print the comment style verbatim.

## Ask a round

Find facts yourself, and ask only decisions. Before each round, read the code that its decisions touch. A proposal that changes, calls, or follows existing code names the declaration, the file, or the test, and you name only code that you or your sub-agent read in this conversation. Give a sub-agent only a wide search.

Ask the whole frontier, but at most ten proposals, at most five of them [worth attention](references/views.md#digest), ordered by how much of the contract changes when the user rejects one, the most first. Name the rest in one line as open. A decision that depends on an open one waits.

Number the decisions through the whole mode: a new one takes the next free number, also in a later round or phase, and keeps it for good, and a new alternative takes the next letter. When you no longer have the text of a number or code, ask what it meant.

**First round.** Read [Python contract design](references/python-design.md) and [Views](references/views.md) before you propose a shape, and write no file before the shape and each missing tool are settled. When the conversation already settles the shape, do not ask it again. Show what [the design reference lists for the first round](references/python-design.md#what-the-first-round-shows).

**Format.** Write each proposal worth attention in the form of [Views](references/views.md#proposal-and-reply-table): one decision, a heading that states the outcome the user accepts, a short recommendation with its reason, and for a material decision its trade-off and each viable alternative with a reply code. When a reply asks three or more proposals, a [digest](references/views.md#digest) of their outcomes and alternatives comes directly after the status line, the line that says what you need, and the `Read as:` line, before the goal, the report, and the shape. The first round of the mode, and no later one, ends with the reply table of Views.

## Process an answer

Settle only what the reply says:

- An acceptance settles every proposal of the open round or contract map that it does not name. The confirmation of a map is an acceptance. A reply with no acceptance settles only the proposals that it names.
- A named proposal is settled as the reply says. It stays open when the reply doubts it, rejects it with no other answer, does not determine one answer, or points a dependency the wrong way for the first time.
- A reply that only asks settles nothing: answer it, write no file, and keep the round open.

When the reply settles something, do this in the same reply:

1. Write every settled decision whose code depends on no open decision. When there is none, say that no file changed and ask the missing decisions first.
2. When files changed, run the round check and no other check. When the reply emptied the frontier, or changed files while it was empty, run the phase check in its place.
3. Give the round report.
4. Ask the next round: open proposals first, then new ones. With an empty frontier, show the contract map and ask the user to confirm, unless the user confirmed this phase: then go on to the next phase or approval.

The **round report**, in the form of [Views](references/views.md#round-report), shows whether you understood the user. Leave out a line with no content, except the first. List each assumption with its number and alternative. Do not repeat the reasons of accepted proposals. Report each decision that you settled differently, or whose code differs from its proposal, with its trade-off.

## Other requests

| The user | Do |
| --- | --- |
| Asks for behavior or implementation, also after approval | Write settled behavior as intent and ask the open choices. Say that the mode writes no implementation and that "stop contract mode" ends it and gives the exit report. |
| Refines a comment, a TODO, or a name | Apply it directly. |
| Changes modules, types or public operations, or revises a decision by number or code | Apply the statement as agreement. Show the `diff` and ask only newly opened decisions. |
| Points a dependency the wrong way, such as from a domain module to an adapter | Object once: write none of it, and ask it as a material decision with the dependency view of each option. Then follow the answer. |
| Changes a confirmed or approved part | Apply as above, reopen and mark it on the next map. For a public change after specification confirmation, follow [these rules](references/confirmed-contract-changes.md). |
| Asks for a default value, a mechanism that hides behavior, or an element that no scenario needs | Ask it as a decision that recommends the plain form or leaving it out. |
| Names a phase | Switch and confirm in one line. For early decomposition, warn that public decisions can change and label the final map as confirming both phases. Returning to specification reopens the public contract and, for each changed public body, its private stubs. |
| Sets a comment style | Confirm it verbatim in one line and use it from then on. |
| Wants to end or pause without the phrase | Stay in the mode and name "stop contract mode" in one line. |
| Says "stop contract mode" | Confirm the end in one line, give the [exit report](references/exit-report.md), and change no file. This reply and later ones have no status line. |

When you see a better design than a settled one, propose it as a decision with its `diff` and trade-off, and write it after the user agrees.

## Existing code

- Read the project instructions and task definitions before you propose a shape. Working code is a dependency: declare it, do not duplicate it. Before each new declaration, search the project for one with that meaning and reuse it when it fits.
- A skeleton from an earlier session (`TODO(contract)`, not-implemented raises, contract skips) is the current contract. Continue from it. Ask its phase and confirmation only when the conversation does not say.

Before changing working code, follow [Change existing code](references/python-skeleton.md#change-existing-code). Apply only edits the design requires, without separate approval. Preserve working behavior unless the feature replaces it. Show the diff. In the round report, name every newly skipped test and check by its exact identifier. For each skipped subcase, include its name or input.

## Write the skeleton

Read [Python skeleton patterns](references/python-skeleton.md) before you write bodies, tests, or resources.

- Every public declaration, field, option, and protocol serves a scenario from the conversation. Name what you leave out in one line, and delete what an answer makes unnecessary. A new dependency is a decision.
- Every new parameter, result, and field has a type annotation other than `Any`, and every parameter and field is required, in test code too. Write an optional value as a required `X | None`. Write a JSON object of unknown shape as `dict[str, object]`, after one check that it is a dict, and any other value of unknown shape as `object` that a check narrows. A default value stays only where a signature outside the feature, such as a base class or a framework, forces it.
- [Plain forms](references/python-design.md#plain-forms) names each mechanism that hides behavior and what to write instead.
- A module only declares. A constructor only assigns its parameters and empty initial state and calls its base constructor. The composition root constructs, passes, and registers; the program imports and starts as before. Declarative files, such as schema migrations and API definitions, are written in full. A statement that changes data is intent, in a file that the migration runner does not apply yet.
- Ask the form of each new resource, such as the tables and keys of a migration, in the first round. A new file outside the agreed shape is a change to the shape.

### Stubs

A **stub** is a body that holds its intent and then raises the not-implemented exception that the user or the project's instructions for agents name, else the one that the project has, else the builtin `NotImplementedError`. Ask no question about it. In a transport adapter, the stub gives the not-implemented response of the transport instead, such as HTTP status 501. A stub keeps the kind of its declaration: a generator, an async generator, or a context manager stays one.

Every rule, calculation, query, compensation, retry, and rollback is intent in a stub, in both phases.

### Intent

The **intent** is the planned behavior of a body, complete from the file alone: one `TODO(contract):` block of ordered steps, in the comment syntax of the file.

- Write each step as prose in the words of the domain. It can name a declared type, exception, or boundary and a parameter of its body. It names no method, no attribute path, and no library function, because the type checker checks no name in a comment. Describe existing behavior in words: "under the lock that guards a save", not "as `Orders.save` does".
- State every settled rule, order, compensation, and invariant of this body. Each step that can fail states the raised exception and the state that remains.
- For a detail that changes what a client gets or stored data and that no answer settled, follow existing code that settles it for the same input, exception, or convention, and report it as an existing-code detail. It is an assumption when existing declarations settle it differently, or when a similar operation only suggests the answer, such as for a repeated call or the order of a list. Ask each detail that you named to the user as open, also when existing code suggests its answer.

### Test scenarios

In the specification phase, write the agreed scenarios of each public operation as one table of cases in the project's test conventions, also when its existing tests are separate functions, unless the project's instructions set another form: `pytest.mark.parametrize`, or `self.subTest` in a `unittest` project. A case holds its inputs and expected outcome as Python values, calls the entry, and skips only while a stub blocks it. It asserts the agreed effects and their agreed absence. Test doubles and helpers are complete code and hold no domain rule.

### Comments

Unless the user sets another **comment style**, docstrings and intent use this one:

```text
"Write comments in ASD-STE100: short sentences, one idea each. Say why the element exists; the code shows what it does."
```

A docstring states only what the name and signature do not show and a caller relies on: the raised exceptions, effects, ordering, invariants, whether a repeated call is safe, for a shared type or function whether concurrent calls are safe, and, for every public `async` operation, what a cancellation leaves behind, also when nothing remains. Where the project requires a docstring, a self-explanatory declaration gets one summary line. Comment a field only when its name and type leave its meaning, unit, or lifecycle unclear.

## Checks

For static checks, lint and formatting, target changed files. Use the project's own tools, configuration, environment, and flags. Start each Python command, also a one-line import, as the project does, such as with `uv run`. If a project command cannot select the targets, use the underlying tool.

- The **round check** is the type check, test files included. Once an existing declaration changed or went away, always run it on the whole project. Without a type checker, compile and import every changed module, collect the tests, and label the types unverified.
- The **phase check** adds the project's lint and format checks where available. Run only new or edited tests and tests that reach changed code, even through callers.
- Fix what your change broke in one batch and run the check again, until it passes or only a blocked check remains. The environment, an existing failure, or a pending resource can block a check: name the command and the limitation and label the round unverified. Leave the configuration of the project's checks unchanged.
- Run a project-wide lint, test, or program only when the user or the project's instructions for agents require it, and then at the end of a phase. A list of commands in the documentation is not such a requirement.

## Contract map

The contract map shows on one screen, as views and not as a table, what the user confirms. It has four labeled parts: **Files**, **Dependencies**, **Operations**, and **Checks**. Before you show it, have [Views](references/views.md#contract-map) in your context. Show the risk first if working behavior is unavailable.

Then ask the user to confirm. After design approval, say that the contract is ready for implementation.

Before you send any reply, check: the status line, the line that says what you need, and the language; no body performs its whole operation, except a working body with a fitting edit or that `TODO(contract)` line; no intent step names a method or a library function; no new default value or `Any`; every assumption is a numbered line of the report; the user settled every new public name, also of a constant; each proposal asks one decision, with the outcome in its heading or routine line and a number of its own; three or more proposals have a digest, with no material decision under `Routine`; each check ran with the project's commands and only the scope above; a round has its report, and the end of a phase has all four parts of the map, or the line that a part is the same.

Sources of the example views: [CREDITS.md](CREDITS.md).
