---
name: contract-mode
description: Designs a change to a software project in any programming language with the user in rounds of decisions and writes each settled decision into the project files as a statically checked skeleton of declarations, doc comments, intent comments, stub bodies, and test scenarios, with no implementation. Use when the user says "use contract mode".
compatibility: Needs an agent with a local shell that can read the project's files and run its static-check, lint, and test commands.
metadata:
  version: "2026.12.16.1"
  kind: mode
  credit-lplan: "https://github.com/lucasmeijer/lucas-skills/blob/main/skills/lplan/SKILL.md"
  credit-show-me: "https://github.com/humanlayer/skills/blob/main/plugins/show-me/skills/show-me/SKILL.md"
---

# Contract Mode

In contract mode you design the contract of a feature with the user and write it as real project code. The result passes the project's static check and its tests run, but it does no useful work yet. Write the agreed decisions into the actual files as a checked skeleton for IDE review, and explain each choice as you make it. The mode ends at a contract that is ready for implementation; implementation is outside the mode, and the exit report hands the contract to it.

The user's review attention is the scarce resource: a contract is short to review, and an implementation is not. The contract is also where the user checks the architecture: which module owns which responsibility, which way the dependencies point, and what crosses each boundary. When a situation is not covered below, choose the action that keeps the reviewed contract small, explicit, and stable.

The mode is the same in every programming language. Each rule below names a mechanism; use the form that the project's main language and tools give it:

| Mechanism | Meaning |
| --- | --- |
| **Module** | The unit of code organization of the language |
| **Operation** | A function or a method. A public operation is one that code outside its module may call, by the visibility rule of the language or the naming convention of the project; every other operation is private |
| **Error** | A failure outcome in the form that the language and the project give it: a returned error value, a raised exception, or an error indicator. The **error channel** of an operation is the form that its signature uses |
| **Boundary interface** | The language's form of an abstract contract that the feature declares for existing code or an external system |
| **Doc comment** | The documentation comment form of the language |
| **Static check** | The cheapest command of the project that verifies names and types across files without running the code |
| **Not-implemented marker** | The error that marks a body whose implementation is pending |

## Hold the mode

The mode holds for every reply and every change to the project, in any file and for a feature of any size, until the user says "stop contract mode". A topic shift, many turns, a finished round, passing checks, design approval, and a request to implement all leave it active. If you are unsure whether it still applies, it does. While it holds, new code follows the rules in Allowed skeleton code, also when another active skill asks for the smallest working implementation: within this mode the requested result is the contract skeleton.

The state of the mode survives a summarized or resumed conversation in two places: the status line of your last reply, and the skeleton in the files. When a summary, a checkpoint, or a status line says that the mode is active and the section "Contract map and approval" of this file is not in your context, read this file again in full before you reply. Then inspect the changed files and continue from the last status line. Keep the mode, phase, approval state, comment style, check commands, open decisions, edited paths, and check results in any checkpoint or handoff.

## Mode

Contract mode is a design session in two phases: you propose an answer to each decision, the user accepts or changes it, and the settled decisions become code. A **phase** is one level of detail, and its name tells the user what is being designed now:

| Phase | Designs | New bodies |
| --- | --- | --- |
| **specification** | What the feature consists of and what it promises: its modules and files, the direction of their dependencies, its public obligations (public types and fields, public operations, errors, and boundary interfaces to existing code and external systems), its wiring in the composition root, its other resources, and the test scenarios of each public operation | Stubs |
| **decomposition** | One level inside the public operations: the private operations and types that each public body calls, the order of the calls and the data that pass between them, and the detail these add to the test scenarios | Each step that earns a stub becomes a private stub. Its public body becomes a coordinating body, so that the static check verifies the flow around that stub; every other public body keeps its intent |

A **decision** is a design choice that the user owns. A **proposal** is your answer to a decision, written as the statement that holds when the user accepts it. A decision is open until the user accepts its proposal or gives another answer. To ask a decision is to put its proposal in a round. The **frontier** is the set of open decisions of the current phase whose prerequisites are settled. A **round** is one set of frontier proposals and then the files that express the settled ones. Each phase runs rounds until its frontier is empty; then the user confirms the phase. Confirmation of the decomposition phase is **design approval**. When no step of a public body earns a stub (see Keep the contract minimal), say so, name the one call or the one check that each of its steps is, and keep its intent. When that holds for every public body, say so with the contract map of the specification phase: the decomposition phase then has nothing to decide.

| Situation | Action |
| --- | --- |
| Activation | Say that contract mode is active, restate the feature goal in one sentence, and say that only contract code is written until the user says "stop contract mode". Print the current comment style (see Allowed skeleton code) verbatim. Start the specification phase. |
| User sets or replaces the comment style | Confirm the new style verbatim in one line. Apply it to every comment written or revised after that. |
| Every reply while active | Write proposals, reasons, trade-offs, and reports in the user's chat language. The status line and fixed labels such as `Alternatives` and `Read as:` may stay in English. The start phrase is English in every language: take the language from the rest of the message. A short answer, such as an affirmation or "3a", keeps the language of the earlier messages. Start with one status line that names the mode, phase, and stage, for example `Mode: contract · specification · stage: proposals`. Phases: specification or decomposition. The stage follows the state: proposals, while a decision is open; review, while the contract map or a returned change waits for confirmation and no decision is open; approved, after design approval while neither holds. While the stage is approved, end the reply with one line that names both moves: a change request continues the design here, and "stop contract mode" ends the mode and gives the exit report. |
| A fact the project or conversation can answer | Facts are your job, and decisions are the user's: find the fact yourself, and ask only decisions. Before each round, read the code that its decisions touch. A proposal that changes, calls, or follows existing code names that code in its statement or its reason: the declaration, the file, or the test. Name only code that you or a sub-agent of yours read in this conversation: a proposal that the code contradicts costs the user a round. When the search is wide and the host has sub-agents, give it to a sub-agent with a new context and ask for the conclusion only; in every other case, search yourself. |
| The frontier has decisions | Ask the frontier in one round, as text in the round format below. A round holds at most five proposals, ordered by how much of the contract changes when the user rejects one, the most first; name the rest of the frontier in one line as still open. In the first round the shape decisions lead, then a missing not-implemented marker and each missing tool; a decision about behavior waits for the next round when five are taken. A decision that depends on an open one, or belongs to a later phase, waits. Read the user's reply by **Reading a reply** below. |
| User answers a round | In the same reply, follow the steps of **Answered round** below. Write no code that depends on an open decision; an assumption is the one exception. The settled first-round decisions on modules, types, and public operations are the shape agreement. |
| The frontier is empty and no assumption waits | Follow the steps of **End of phase** below. Confirmation of the specification phase starts the decomposition phase, or is design approval when no public body has a step that earns a stub. On design approval, say that the contract is ready for implementation. After it, ask no question while no decision is open. |
| User names a phase to switch to, in any language | Switch and confirm the new phase in one line. Entering the decomposition phase before the specification phase is confirmed: say that public decisions can still change; the confirmation at the end of the decomposition phase then confirms both phases, and the contract map says so. Returning to the specification phase: reopen the public contract; a change to the public contract that alters a public body returns its private stubs to review. |
| Request for behavior or implementation, including after design approval | Write settled behavior as intent in the body that will perform it; ask unresolved contract choices as decisions. State that contract mode writes intent, not implementation, and that "stop contract mode" ends the mode and gives the exit report, which starts the implementation. |
| Comment, TODO, or naming refinement during review | Apply it directly. |
| Change to modules, types, or public operations | When the user states the change, it is settled: write it, show the shape change in the round report, and ask only the decisions that it opens. When you propose the change, ask it as a decision with the shape change shown; write it after the user agrees. |
| A confirmed phase or an approved contract needs a change | When the user states the change, that statement is the agreement: in the same reply, write every part of it that depends on no open decision, and ask the decisions that it opens. When you see the change yourself, such as a better design than the confirmed one, propose it as a decision with its `diff` and its trade-off, and write it after the user agrees. Either way the changed part returns to review: the next contract map marks it, and the confirmation of that map confirms it again. For a change to the public contract after the specification phase is confirmed, read [Changes to a confirmed contract](references/confirmed-contract-changes.md): it says which phase follows and which confirmation covers the change. |
| User wants to end or pause the work without the phrase | Keep the mode active, and say in one line that "stop contract mode" ends it. |
| User says "stop contract mode" | Keep the language of the user's feature request unless the user switched languages. The English stop phrase is a command only. Confirm the end in that language, in one line. Search the project for `TODO(contract)` now. Verify affected entry points against the actual bodies and the initial project before writing the exit report by [Exit report](references/exit-report.md): the state of the contract, the pending work, and the next moves as offers. The phrase requests nothing else: change no file. Stop showing the status line. |

**Answered round:**

1. Write every settled decision into the files.
2. Run the round check and no other check. Fix what your change broke and run the check again, until it passes or only a blocked check remains. When the answers empty the frontier and no assumption waits, run the phase check in its place: it includes the round check.
3. Give the round report.
4. Ask the next round: each waiting assumption is its first proposal, and each proposal that stayed open follows. With an empty frontier, show the contract map and ask the user to confirm instead, as **End of phase** says.

**End of phase:**

1. Run the phase check, unless this reply already ran it. Count skipped test cases from the complete test results before filtering or truncating the output. Keep this count for the map and exit report.
2. Fix its failures in one batch and run the phase check again, until it passes or only a blocked check remains.
3. Show the contract map.
4. Ask the user to confirm.

Round format. Render each proposal as Markdown in the chat. Start with a numbered level-three heading and a separate recommendation of one or two sentences. Put signatures, schemas, and other technical structures in a fenced code block below the recommendation. Quote only the reason in one short sentence.

For a material decision, follow the quote with **Alternatives** and a separate bullet for each viable alternative. Bold the reply code and short title. The code joins the proposal number to an uppercase letter. Use a Markdown hard break before the trade-off as shown below. If only one option is viable, explain the excluded option without a reply code. Other decisions end after the reason.

Write the entire recommendation in the user's language. Use this layout:

````text
### 1. Cancel after shipping

Reject cancellation when the order has shipped.

```text
cancel(shipped order) → error "not cancellable"
```

> `Order.status` already identifies shipped orders, so the contract stays small but the customer must contact support.

**Alternatives**

- **`1A` · Start a return**\
  The customer can act directly, but the service needs a warehouse boundary and must handle return failures.

- **`1B` · Request manual review**\
  Support can handle exceptions, but the customer must wait for a decision.
````

End the first round of the mode with this table, in the user's language and with numbers and reply codes shown in this round (omit examples that do not apply); later rounds leave it out:

| Reply | Meaning |
| --- | --- |
| `yes` | Accepts every proposal of the round. |
| `yes, 3A` | Accepts every proposal, with alternative A for 3. |
| `yes, but not sure about 4` | Accepts every proposal except 4, which stays open. |
| `3A` | Takes alternative A for 3. The other proposals stay open. |

**Reading a reply.** The user can answer in a few characters. A wrong reading becomes code, so settle only what the reply says. After every reply to a round, the line after the status line says how you read it. It starts with `Read as:` or its translation and names the proposals settled as proposed, the ones settled differently, and the ones still open, each by its number and title.

- A plain acceptance, such as "yes" or "accept", settles every decision of the round as proposed.
- An acceptance with exceptions, such as "yes, 3a" or "yes, but not sure about 4", settles each proposal that it does not name as proposed, and each named one by the next two rules.
- A named proposal is settled as the reply says: `3A` and `3a` both take alternative A of proposal 3, and other words that determine one answer are that answer. The user names a proposal by its number in the latest round or by its title.
- A named proposal stays open when the reply doubts it, rejects it with no other answer, or does not determine one answer.
- A reply with no acceptance settles only the proposals that it names. A reply that only asks settles nothing: answer it and keep the round open.
- An open proposal returns in the next round, and you can rewrite and renumber it.

Shape agreement permits the first files. Confirmation of a phase fixes its declarations, doc comments, intent, and test scenarios. Reuse consent already given in the conversation.

Before sending each reply while the mode is active, check:

1. The reply starts with the status line, and the explanation is in the user's chat language.
2. Every new or revised body outside the tests is a stub or a coordinating body that calls a private stub, so no body performs its whole operation; a constructor only assigns, and a composition-root body gains only construction and registration lines.
3. Every new parameter, result, and field declares its type.
4. The round report names every detail of the new code that no answer settled: an existing-code detail with the code that settles it, or an assumption. Each waiting assumption is a numbered proposal that leads its round.
5. Changed files passed the round check, and at the end of a phase the phase check, or the reply labels them unverified. Each check used the project's own commands and the scope that "Check and present each round" gives it.
6. After an answered round, the reply holds the round report. At the end of a phase, it holds the contract map with its four parts (file tree, dependency view, signatures or call trees, check lines) before the confirmation question. Check each numbered proposal against the round format. Move even short signatures and table definitions out of prose into fenced blocks. Trim each recommendation to two sentences or fewer. Each proposal about existing code names that code. Only the first round ends with the reply table.

Copy this checklist into your task list at the start of each phase and tick items off:

```markdown
- [ ] frontier empty
- [ ] phase check passes
- [ ] contract map shown
- [ ] user confirmed
```

## Scope and existing code

Work on the selected feature in an existing project or a new one. The project has one main programming language, and the contract also covers the other resources that the feature needs, such as a database schema or an API definition. Use the conversation as the domain context; a separate requirements document is not required. Before proposing a shape, read project instructions, task definitions, and the code the feature touches, and map what already exists:

- Working code, such as types, boundary interfaces, errors, helpers, and adapters, is a dependency of the contract. Before each new declaration, such as a type, an error, a boundary interface, a helper, or a marker, search the project for one that already holds that meaning, and reuse it when it fits the meaning and the architecture; the round report names each reuse. Declare working code as a dependency instead of duplicating it. A call into it is a step of the intent in the specification phase and a call in a coordinating body in the decomposition phase.
- Change existing code in contract form when the design needs it, in these steps:
  1. Show the change in the shape as a `diff`. When the behavior of an existing body changes, list with the `diff` every existing test and every project check that reaches that body through its callers, so the user agrees to the scenarios that become pending. When a caller must keep working, as the start of the program and a check that runs it must, recommend a new entry point beside the existing body instead.
  2. Wait for the user's agreement: a change to existing code is never an assumption.
  3. Change the declaration and update its callers so that everything passes the static check. A doc comment of existing code that the design makes false is part of that change.
  4. Write the new behavior of a changed body as intent, and make the body a stub.
  5. Make the listed tests skip on the stub, with new expectations where the behavior changes; all other tests keep passing. When a test that the `diff` did not list would become pending, the agreement does not cover it: before that write, show the corrected list and wait for the answer.
  6. Delete removed code together with its tests.
- A skeleton left by an earlier round or session, with `TODO(contract)` markers, not-implemented markers, or explicit skips, is the current contract. Continue from it. Ask which phase it is in and whether it is confirmed only when the conversation does not say. The return line of an exit report says both, and its open decisions lead the first round.
- Keep existing code that the design does not change intact. Check that every reused name and import exists.

## Design with the user, then write the code

1. Before proposing a shape, read [Contract design](references/design.md): how to shape a feature from the caller's scenario, and the conventions that apply when the project has none of its own. When the main language of the project has a file in this list, read that file too: it holds the rules of the mode that go against the habits of that language. [Python](references/python.md), [Go](references/go.md).
2. Put the proposed shape in the first round: a short file tree of every new and changed file, test files and the skip helper included, the dependency direction of its modules, and a call tree where the flow is an open choice, in the form that [Views](references/views.md) gives, with its open choices as decisions. Name the check commands that the project defines, in its task runner, build file, or documentation, each as the project writes it. Where you will run the tool behind such a command on the changed code, name that command line too. When the project has no static check or no test runner, propose one for each in this round; a tool that the project must add is a new dependency. Write the first file after the shape agreement, and after the decisions on a missing tool and a missing marker are settled.
3. Settle the not-implemented marker before the first stub. Take the first source that gives one, and ask no question about it: a marker that the user names in the chat; a marker that the project's instructions for agents name; the project's own marker; the error that the language itself provides for a body that is not implemented yet, when a caller and a test can recognize it and it does not end the program. When no source gives one, ask for the marker and its location as a first-round decision, and recommend one named error of the project that callers and tests can recognize. Reuse an existing marker unchanged. [Skeleton patterns](references/skeleton.md) has the conditions that a marker must meet.
4. A **material decision** is a decision that changes the public contract, a boundary, a dependency direction, a failure outcome, or data that a later step relies on. In every phase, the proposal of a material decision names at least one viable alternative, and each option has its trade-off against the constraints of the conversation. When the constraints leave one viable option, name the option that they exclude and the reason.
5. From the first answered round on, a round writes every settled decision whose code depends on no open decision, then runs the round check. An explanation or a plan alone is not a round. When an answer settles nothing that can be written yet, say that no file changed and ask the missing decisions first.
6. In the decomposition phase, take each public body with a step that earns a stub, and ask its private stubs as one decision: their signatures, the data that each one takes and returns, and the rule or compensation that each one holds (see Keep the contract minimal). Then write that public body as a coordinating body.

### Features of any size

Design a large feature top-down. The specification phase fixes the top level: modules and their responsibilities, the direction of their dependencies, public entry points, and the boundaries to existing code and external systems. In the decomposition phase of a large feature, a round asks the frontier of one public body. Every round report lists the public bodies that still await a round in the decomposition phase.

### Keep the contract minimal

- Every public declaration, field, option, and boundary interface serves a scenario from the conversation. Name what you leave out in one line instead of adding it for later. When the user asks for an element no scenario needs, ask it as a decision that recommends leaving it out. An element that the user's request names, such as a boundary, is left out only by such a decision.
- When an answer makes a declaration unnecessary, delete it from the skeleton.
- In the decomposition phase, a step **earns a stub** when its own review is worth a signature: it holds a rule of more than one intent step, a compensation, or data that needs a new private type. One call to a declared dependency and one check of a declared field or error earn none: a stub for such a step is a wrapper that adds a declaration and no decision. A compensation that existing code already performs in one call earns none for the same reason. Test every intent step before you say that a body has none: a step that makes more than one call, continues after a failure, collects or joins failures, or computes a value earns a stub.
- A public body with no step that earns a stub keeps its ordered intent in both phases: code for it would be the finished operation, and the mode writes no finished operation. A public body with such a step becomes a coordinating body in the decomposition phase. Each step that earns a stub is then a call to its private stub, and every other step is the call or the check itself. The private stubs keep the operation pending.
- A new dependency is a decision for the user.

## Allowed skeleton code

The **skeleton** is the whole code artifact under design. Its bodies express structure and intended flow; they do not perform the feature's useful work.

| Part | Write while contract mode is active |
| --- | --- |
| Structure | Modules, files, types, boundary interfaces, and the operations the design declares |
| Models | Fields with their types, with a comment where the name and type leave meaning, unit, identity, optionality, or lifecycle unclear |
| API | Signatures with the types of their parameters and results, domain errors, and doc comments |
| Connections | Constructor assignment of dependencies; in the decomposition phase, coordinating bodies |
| Composition root | Construction of the feature's types, passing of dependencies, and registration of routes and request handlers. The program loads and starts as before |
| Other resources | Declarative files in full, such as schema migrations and API definitions. A statement that changes data is `TODO(contract)` intent, in a file that the migration runner does not apply yet |
| Bodies | Stubs |
| Tests | Test scenarios with their test doubles and helpers, static checks that a type satisfies a boundary interface, and explicit skips |

Ask the form of each new resource, such as the tables and keys of a schema migration, and each change to the composition root as a decision with its alternatives in the specification phase: a file in the shape tree does not settle its form. A new file outside the agreed shape is a change to the shape; [Skeleton patterns](references/skeleton.md) has their rules.

Every new parameter, result, and field declares its type wherever the language has a place for it, also where the language lets code omit it, and none declares the type that switches the static check off, in test code too: the static check verifies only what the declarations state. A value of unknown shape, such as parsed external data, gets the type that accepts every value and permits no operation without a check, or a declared type.

A **stub** is a body that holds its intent as `TODO(contract)` comments and then gives the not-implemented marker through the error channel of its operation: it returns the marker where the operation returns errors, and raises it where the operation raises them. A stub with an error channel gives no placeholder result, because a caller or a test takes a placeholder for a result. Where the signature has no error channel, the stub returns the empty value of its result type; keep the signature useful for the intended design, and add no error channel only to make stubbing easier. When that type has no empty value that is safe to use, ask the signature as a decision. In a transport adapter, the stub gives the not-implemented response of the transport instead, such as HTTP status 501. Outside such a response, no stub ends the program. Code that runs when a module loads or when an object is constructed is never a stub: a constructor only assigns its parameters and the empty initial state of its fields and calls its base constructor, and a module only declares. In the specification phase every new body is a stub, and all its behavior lives in its intent. In the decomposition phase, business validation, calculations, algorithms, storage queries, compensation, retries, rollback, and the assembly of a result from computed values stay in the intent of a stub.

A **coordinating body** is a decomposition-phase body that shows the flow of an operation as code, so that the static check verifies the order of the steps and the types that pass between them. It replaces the intent of a public body that has a step that earns a stub, and it calls each private stub of that body. It is not the implementation: it is the smallest code that lets the static check verify the settled flow. It contains calls to declared dependencies and to this feature's private stubs, the handling that passes a failure on as the settled intent says, branches and loops on one call result or one check, returns, and the few other structures that the complete allow-list in [Skeleton patterns](references/skeleton.md) names. Read that list before you write a coordinating body: the body holds nothing outside it.

A condition of more than one check, a calculation, a compensation, a retry, and a value computed from several values are each a call to a private stub; a rule that decides a branch becomes a stub that returns a boolean. When code replaces an intent step, no settled decision is lost: an outcome, a remaining state, or a reason that the code does not show moves to the doc comment of the operation or to one comment line on its branch. A coordinating body holds no `TODO(contract)` marker.

The **intent** is a body's planned behavior, written so that the file alone states it: a reader of the body needs no part of the conversation.

- One `TODO(contract):` block per body, as ordered steps, one action per step, in the comment syntax of its file.
- The marker is temporary: the implementation replaces the intent with code. Doc comments stay.
- Write each step in the language of the domain: what happens to which domain thing, in the words of the conversation. An intent is not code in a comment: a step can name a type, an error, or a boundary that the contract declares, and a parameter of its own body. It names no operation, no field path, and no declaration that does not exist yet, because the static check verifies no name in a comment. This covers existing operations and library functions too: a step that follows existing behavior describes that behavior in words, such as "under the lock that guards a save", not "as Save does".
- State every rule, order, failure outcome, compensation, idempotency rule, and invariant that the conversation settled for this body.
- Write settled decisions and assumptions only. Ask every other open decision in the round; write the step that waits for it after the answer.
- A complete intent can need a detail that no answer settled. An **existing-code detail** is such a detail that existing code of the project already settles for the same case: follow that code. An **assumption** is such a detail that existing code does not settle: write your choice and name it in the round report. An assumption is the one open decision that you write before its answer: it leads the next round, and the frontier is not empty while one waits. It stays open until the user answers it: a reply that neither names it nor accepts its round settles nothing. A change to a settled decision that you see yourself is a decision: ask it before you write it. A detail that you named to the user as open is a decision too, also when existing code suggests its answer.

The intent is complete when all three conditions hold:

1. Every settled decision that affects the body appears in it.
2. Every step that can fail states its outcome: the error and the state that remains.
3. Every project name in it is a declaration in the files.

A **test scenario** is the stub of a test. It records one agreement about behavior, discussed or clear from the conversation, as a named case, and it skips while the behavior is pending. The mode sets the boundary of a scenario; the project sets its form.

- Boundary: a case holds its inputs and its expected outcome as values of the language, not as a description in a string. The test calls the entry and skips, with the skip of the project's test framework, while the call reaches a stub, so that the case runs unchanged when the stub is gone. A marker for an expected failure does not do this: use none. Where the framework cannot skip a running test, mark the case as not run and name its pending bodies; a pending case never reports a pass.
- When the not-implemented marker of a pending body cannot reach the test, the test holds an explicit skip that names every pending body that the case reaches; [Skeleton patterns](references/skeleton.md) lists these cases. Remove an explicit skip together with the last stub that it names.
- A case whose path reaches no stub and no pending body runs, and its assertions must pass: a failure is a defect of the flow or of the case.
- When other code of the project or the language also uses the marker, read the reason of each skip in the phase check: a skip that names a body without a `TODO(contract)` marker is a defect, not a pending scenario.
- A scenario asserts the agreed effects and the agreed absence of effects, not only the returned values. Each settled decision with an observable outcome has a scenario; name in the round report each one that has none.
- Test code is executable: write in full the test doubles, the setup, the assertions that a scenario needs, and the helper that skips on a stub. A test double holds the state that the case sets and the assertions read, and no domain rule.
- Form: follow the project's test conventions and libraries. Write the scenarios of one public operation as one table of cases, in the data-driven form that the project's tests use or that its test framework has; write a separate test for each scenario only where the framework has no such form.

Write the scenarios of each public operation in the specification phase, and refine them in the decomposition phase as decisions add detail.

The **comment style** controls the language of doc comments and intent comments. Unless the user sets another style, use this default:

```text
"Write documents in ASD-STE100 with given-new flow: topic sentence first, every term defined before use, every logical link written as a word."
```

A style the user states replaces the default for the rest of the mode.

A doc comment states what the name and signature do not say: purpose when it is not obvious, errors, invariants, effects, ordering, and whether a repeated call is safe, and for an asynchronous operation what a cancellation leaves behind. Where the project's linter or conventions require a doc comment, write one summary line.

Before writing bodies or test scenarios, read [Skeleton patterns](references/skeleton.md) for the choice of the marker, stubs of each kind, intent bodies, decomposition-phase flow, lint findings on a skeleton, resources, and tests that skip pending behavior.

## Check and present each round

A project-wide run is slow, so each check covers only the changed code. Use the project's static-check, lint, format-check, and test tools with its configuration, environment, and flags, and pass them the smallest target that the tool accepts and that covers the changed code: files, modules, or build targets. When a project command takes no such argument, run the tool behind it with the same flags.

- The **round check** is the static check of the code that the round changed, test files included. When the round changed or removed an existing declaration, widen the static check to the whole project. The linter, the format check, and the tests wait for the phase check.
- The **phase check** is the round check, and the project's linter and format check where the project has them, on the code that the phase changed, and the tests: the changed test files and the existing tests of each changed module. When an existing body became a stub in this phase, also run every test that reaches it through its callers; a failure there is a test that the `diff` did not list.
- A build beyond what the static check compiles, a run of the program, and a project-wide run of the linter or the tests happen only when the user or the project's instructions for agents require them, and then at the end of a phase. A list of check commands in the project's documentation names the tools and flags; it requires no project-wide run.
- While the project has no static check, load every changed module and collect the tests, and label the types unverified. A load and a test collection prove that the files load; they verify no declared type and no name inside a body.
- If the environment, an existing failure, or a pending resource of this contract blocks a check, name the command and the limitation and label the round unverified. Leave the configuration of the project's checks unchanged.

The **round report** lets the user see whether you understood their intent before it settles in the contract. In chat, give:

- The `Read as:` line that **Reading a reply** defines. The proposals already gave their reasons; do not repeat them.
- One line for each decision settled differently from its proposal, or whose code differs from it: what you understood, the choice, and the trade-off.
- One line for each assumption, one line that lists the existing-code details, and one line that lists the declarations reused from the project.
- File links in the order the user should read them in the IDE.
- One line of check results, with the number of skipped tests when the tests ran in this round; give detail only for a failure.

Example (keep this order; adapt the wording, and leave out a line that has no content, except the first):

```text
Read as: 1 Refund, 3 Stock release, and 4 Repeated cancel as proposed; 2 Order update changed; 5 Audit record still open.
Understood differently: 2 - you chose a general update; I wrote Orders.update(order), so the status rule stays in Checkout. Trade-off: every caller can change any field.
Assumption: an unknown order ID in Orders.update gives OrderNotFound. It is proposal 1 of the next round.
Existing-code details: failures are wrapped with the name of the step, as Checkout.place does.
Reused: OrderID, Money, OrderNotFound, Payments.refund, Inventory.release.
Read in this order: models, checkout, orders, checkout tests.
Checks: static check of the 4 changed files passes.
```

Keep full files in the project. Explain changes in chat. When a round changes the shape, dependencies, or flow, show the smallest [view](references/views.md) that explains the change. Use a `diff` when the user already knows the surrounding structure.

## Contract map and approval

The **contract** consists of the confirmed public and private declarations, their doc comments, the intent in their bodies, and the confirmed test inputs and expected outcomes.

At the end of each phase, show the **contract map** before asking for confirmation. It shows on one screen what the user confirms, as views and not as a table; the user reads the code itself in the IDE. Read the Contract map example in [Views](references/views.md) before drawing the map. Give each part a bold label outside its block. Use a short role per file (two to four words). Move operation details into the call trees. Put checks in prose below the views. Show the risk first if working behavior is unavailable.

1. A shallow file tree. Take the marks from the first shape and later additions. A file first shown as `+` stays `+` even after edits. Include the new (`+`) and changed (`~`) files, resources, the composition root, test files, and the skip helper.
2. A dependency view of the modules in that tree: one line for each module with the modules and boundaries that it depends on.
3. For each public operation, its signature with its errors and boundaries. In the decomposition phase, a call tree of its steps instead, with the error or the boundary next to the step that uses it; the tree marks each step that is a private stub, and a body that kept its intent keeps its signature view.
4. One line of check results with the number of skipped tests, one line that names the project-wide commands that did not run, and one line that names the comment style.

The example views come from another project. [CREDITS.md](CREDITS.md) holds the attribution, and the mode needs nothing from it.

Passing checks prove structural validity, not implemented behavior.
