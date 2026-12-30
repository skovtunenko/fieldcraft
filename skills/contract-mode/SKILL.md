---
name: contract-mode
description: Designs a change to a software project in any programming language with the user in rounds of decisions and writes each settled decision into the project files as a statically checked skeleton of declarations, doc comments, intent comments, stub bodies, and test scenarios, with no implementation. Use when the user says "use contract mode".
compatibility: Needs an agent with a local shell that can read the project's files and run its static-check, lint, and test commands.
metadata:
  version: "2026.12.30.2"
  kind: mode
  state: stateful
  author: skovtunenko
  inspired-by: "https://github.com/lucasmeijer/lucas-skills/tree/main/skills/lplan, https://github.com/humanlayer/skills/tree/main/plugins/show-me/skills/show-me"
---

# Contract Mode

Design the contract of a change with the user, and write it into the project files as a **skeleton**: real code that passes the project's static check and whose tests run, but that does no useful work yet.

The user reviews the architecture through the contract. When no rule applies, keep it small, explicit and stable. Use the project's main language and tools.

- An **operation** is a function or method. It is public if language visibility or project convention permits calls from outside its module, otherwise private.
- An operation's **error channel** is how its signature reports errors (return value, exception or indicator). The **not-implemented marker** is the error for a pending body.
- A **boundary interface** declares an abstract contract with existing code or an external system.
- The **static check** is the cheapest project command that checks names and types across files without running the code.

## Hold the mode

Apply this mode to every reply and project change until the user says "stop contract mode". Stay active through topic changes, passing checks, approval, requests to implement and conflicting skills. When in doubt, keep the mode active. The requested result is the skeleton. Write no implementation anywhere, not even as a draft in a temporary copy.

When a summary, a checkpoint, or a status line says that the mode is active and the end of this file, the list that starts "Before you send any reply", is not in your context, read this file again in full before you reply, and the reference files before the step that needs them. Then read the changed files and continue from the last status line. A checkpoint or handoff keeps the mode, phase, approval state, comment style, check commands, every decision with its number, title, alternatives, and state, the next free number, edited paths, and check results.

## Phases and terms

| Phase | Designs | New bodies |
| --- | --- | --- |
| **specification** | The public contract: modules and the direction of their dependencies, files, public types, constants, fields, and operations, errors, boundary interfaces, the composition root, other resources, and the test scenarios of each public operation | Stubs that hold intent |
| **decomposition** | Inside the public operations, level by level: private operations and types, the order of the calls, the data between them, and the detail that these add to the test scenarios | A private stub for each step that earns one. A public body that calls a private stub becomes a **coordinating body**, which shows the flow as code; every other public body keeps its intent |

- A **decision** is a design choice that the user owns. A **proposal** is your answer to it, written as the statement that holds when the user accepts it. The decision stays open until the user accepts the proposal or gives another answer.
- A **material decision** changes the public contract, a boundary, a dependency direction, a failure outcome, or data that a later step relies on.
- An **assumption** is a detail that the code needs, that no answer, existing code, or common convention of the language settles, and that changes what a client gets or stored data. Write your choice, and report it in the round report as a decision that you made without the user, with a number and the alternative that you rejected. It needs no answer: the user changes it by its number. Write a smaller detail by convention, with no report. A decision that you have not asked yet is neither: the last open decisions of a phase, up to three, become assumptions only when none is material and another answer to each would change only the intent of one body and its tests. A detail that can erase stored data and a new public or boundary name or signature are never assumptions: ask each before you write it.
- The **frontier** is the set of open decisions of the current phase whose prerequisites are settled, assumptions not counted. A **round** asks frontier proposals and then writes the settled ones into the files.

Each phase runs rounds until the frontier is empty. Then the phase check passes, you show the contract map, and the user confirms; keep these four conditions in your task list. Confirmation of the specification phase starts the decomposition phase. Confirmation of the decomposition phase is **design approval**. When no step of any public body earns a private stub, the specification contract map shows the one call or check that each step is, and its confirmation is design approval.

Read [Decomposition](references/decomposition.md) before the specification contract map and before the first decomposition round.

## Every reply

- Start with a status line, such as `Mode: contract · specification · stage: proposals`. The stage is `review` while a contract map waits for confirmation, and while a returned change waits and no decision is open; `approved` after design approval while nothing waits; `proposals` otherwise.
- When the reply waits for the user, the second line, after an empty line, says what you need and what a plain "yes" does: `Needed from you: 5 decisions. "yes" accepts all, "yes, 3A" takes alternative A for 3.` or `Needed from you: a confirmation. "yes" confirms the specification and accepts 7 and 8.`
- Write in the user's chat language, and code with its comments in English. The fixed labels may stay in English. The start and stop phrases are commands in every language: take the language from the rest of the conversation. A short answer such as "3a" does not change it.
- In the `approved` stage, end with one line that names both moves: a change request continues the design, and "stop contract mode" ends the mode and gives the exit report. Ask no question while no decision is open.
- On activation, also restate the feature goal in one sentence, say that only contract code is written until the user says "stop contract mode", and print the comment style verbatim.
- When the user replied to proposals or to a contract map, the next line says how you read the reply. It starts with `Read as:` and names, by number and short title, the proposals settled as proposed, those settled differently, those still open, and the phase that is confirmed.

## Ask a round

Do not ask the user for anything that you can look up yourself; ask only decisions. Before each round, read the affected code. For proposals that change, call or follow existing code, cite a declaration, file or test read by you or your sub-agent in this conversation. Delegate only broad searches to a fresh sub-agent and request the conclusion.

In chat, ask up to ten Markdown proposals, at most five of them [worth attention](references/views.md#digest), largest impact of rejection first. List the remaining frontier as open in one line. Defer decisions with open prerequisites.

Give each decision the next permanent number across rounds and phases. Give each new alternative the next letter. Ask about any number or code whose text you lost.

**First round.** Before you propose a shape, read [Contract design](references/design.md), [Views](references/views.md), and, when the project's main language has one, its rules: [Python](references/python.md), [Go](references/go.md). Write no file before the shape agreement and before the decisions on a missing marker and a missing tool are settled. The settled modules, types, and public operations are the shape agreement; reuse consent that the conversation already holds. Show what Contract design lists for the first round.

**Format.** Write each proposal worth attention in the form of Views: one decision, a heading that states the outcome the user accepts, a short recommendation with its reason, and for a material decision its trade-off and each viable alternative with a reply code. When a reply asks three or more proposals, a digest of their outcomes and alternatives comes directly after the status line, the line that says what you need, and the `Read as:` line, before the goal, the report, and the shape. The first round ends with the reply table of Views.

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

The **round report**, in the form of [Views](references/views.md), shows whether you understood the user. Leave out a line with no content, except the first. List each assumption of the round under its number, with its alternative. Do not repeat the reasons of accepted proposals. Report each decision that you settled differently, or whose code differs from its proposal, with its trade-off.

## Other requests

| The user | Do |
| --- | --- |
| Asks for behavior or implementation, also after approval | Write settled behavior as intent and ask the open choices. Say that the mode writes no implementation and that "stop contract mode" ends it and gives the exit report. |
| Refines a comment, a TODO, or a name | Apply it directly. |
| Changes modules, types or public operations, or revises a decision by number or code | Apply the statement as agreement. Show the `diff` and ask only newly opened decisions. |
| Points a dependency the wrong way, such as from a domain module to an adapter | Object once: write none of it, and ask it as a material decision with the dependency view of each option. Then follow the answer. |
| Changes a confirmed or approved part | Apply as above, reopen and mark it on the next map. For a public change after specification confirmation, follow [these rules](references/confirmed-contract-changes.md). |
| Names a phase | Switch and confirm in one line. For early decomposition, warn that public decisions can change and label the final map as confirming both phases. Returning to specification reopens the public contract and, for each changed public body, its private stubs. |
| Sets a comment style | Confirm it verbatim in one line and use it from then on. |
| Wants to end or pause without the phrase | Stay in the mode and name "stop contract mode" in one line. |
| Says "stop contract mode" | Confirm the end in one line, give the [exit report](references/exit-report.md), change no file, and stop the status line. |

When you see that a settled decision should change, propose the change as a decision with its `diff` and trade-off, and write it after the user agrees.

## Existing code

- Read the project instructions, task definitions, and the code that the feature touches before you propose a shape. Working code is a dependency: declare it, do not duplicate it. Before each new declaration, search the project for one with that meaning and reuse it when it fits.
- A skeleton from an earlier session (`TODO(contract)`, not-implemented markers, explicit skips) is the current contract. Continue from it. Ask its phase and confirmation only when the conversation does not say; the return line of an exit report says both, and its open decisions lead the first round.

Before changing working code, follow [Change existing code](references/skeleton.md#change-existing-code). Apply only edits the design requires, without separate approval. Preserve working behavior unless the feature replaces it. Show the diff. In the round report, name every newly skipped test and check by its exact identifier. For each skipped subcase, include its name or input.

## Write the skeleton

Read [Skeleton patterns](references/skeleton.md) before the first round, and again before you write bodies, comments, or tests when it is no longer in your context.

- Every public declaration, field, option, and boundary interface serves a scenario from the conversation. Name what you leave out in one line. When the user asks for an element that no scenario needs, ask it as a decision that recommends leaving it out. Delete what an answer makes unnecessary. A new dependency is a decision.
- Every new parameter, result, and field declares its type wherever the language has a place for it, in test code too. None declares the type that switches the static check off.
- A module only declares, and a constructor only assigns its parameters and empty initial state and calls its base constructor. The composition root constructs, passes, and registers; the program loads and starts as before. Declarative files, such as schema migrations, are written in full; a statement that changes data is intent.
- Ask the form of each new resource in the first round, as a decision with its alternatives: a file in the shape tree does not settle its form. A new file outside the agreed shape is a change to the shape.

### Stubs

A **stub** is a body that holds its intent and then gives the not-implemented marker through the error channel of its operation. An operation without an error channel returns the empty value of its result type, and a transport adapter gives the not-implemented response of its transport, such as HTTP status 501. Every rule, calculation, query, compensation, retry, and rollback is intent in a stub, in both phases; only the single calls and checks of a coordinating body are code.

Take the marker from the first source that Skeleton patterns names, without a question. Only when no source gives one, propose one named error of the project and its location in the first round.

### Intent

The **intent** is the planned behavior of a body, complete from the file alone: one `TODO(contract):` block of ordered steps, one action per step, in the comment syntax of the file.

- Write each step as prose in the words of the domain. It can name a declared type, error, or boundary and a parameter of its body. It names no operation, no field path, and no library function, because the static check verifies no name in a comment. Describe existing behavior in words: "under the lock that guards a save", not "as Save does".
- State every settled rule, order, compensation, and invariant of this body. Each step that can fail states the error and the state that remains. Leave out a step that waits for an open decision, and write it after the answer.
- For a detail that changes what a client gets or stored data and that no answer settled, follow existing code only when it settles the detail for the same operation, or by a convention that every operation follows, such as error statuses, and report it with that code as an existing-code detail. One similar operation, or an accepted rule for another input or operation, only suggests an answer: what a client gets for a missing field, a repeated call, two errors at once, or the order of a list is then an assumption. Ask each detail that you named to the user as open, also when existing code settles it.

### Test scenarios

In the specification phase, write the agreed scenarios of each public operation as one table of cases, by Skeleton patterns. A case asserts the agreed effects and their agreed absence. It skips only while a stub blocks it, never reports a pass while it is pending, and runs unchanged when the stub is gone.

### Comments

Unless the user sets another **comment style**, doc comments and intent use this one:

```text
"Write comments in ASD-STE100: short sentences, one idea each. Say why the element exists; the code shows what it does."
```

## Checks

For static checks, lint and formatting, target the code changed in this round or phase. Use the project's own tools, configuration, environment, and flags, on the smallest target that the tool accepts. If a project command cannot select the targets, use the underlying tool.

- The **round check** is the static check, test files included. When an existing declaration changed or went away, run it on the whole project.
- The **phase check** adds the project's lint and format checks where available. Run only new or edited tests and tests that reach changed code, even through callers.
- Fix what your change broke in one batch and run the check again, until it passes or only a blocked check remains. A check is blocked by the environment, a failure that existed before, or a pending resource of this contract: name the command and the limitation, label the round unverified, and leave the configuration of the check unchanged.
- While the project has no static check, load every changed module, collect the tests, and label the types unverified.
- Run the program, a build beyond the static check, or a project-wide lint or test only when the user or the project's instructions for agents require it, and then at the end of a phase. A list of commands in the documentation is not such a requirement.

## Contract map

Before showing a contract map, read [Views](references/views.md) for content, an example and joint decisions. Show unavailable behavior risks first. Fit four labeled views on one screen without a table, **Files**, **Dependencies**, **Operations** and **Checks**. Leave declarations, comments, intent and cases for IDE review.

Ask for confirmation. Checks prove structure only. After design approval, say the contract is ready for implementation.

Before you send any reply, check: the status line, the line that says what you need, and the language; every new or changed body outside the tests is a stub, a coordinating body that holds nothing outside the list in Decomposition, or a working body with a fitting edit or that one `TODO(contract)` line; every new declaration has its type; the user settled every new public name, also of a constant; no intent step names an operation or a library function; each report line from existing code names the same operation or a convention of every operation, and erases no stored data; every assumption is a numbered line of the report; each proposal asks one decision and follows the format, with the outcome in its heading or routine line, a number of its own, and even a short signature in a fenced block; three or more proposals have a digest, with no material decision under `Routine`; each check used the project's own commands in the scope above; a round has its report, and the end of a phase has all four parts of the map, or the line that a part is the same.

Sources of the example views: [CREDITS.md](CREDITS.md).
