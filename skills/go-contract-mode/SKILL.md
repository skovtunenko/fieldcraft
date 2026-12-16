---
name: go-contract-mode
description: Designs a change to a Go project with the user in rounds of decisions and writes each settled decision into the project files as a compilable skeleton of declarations, doc comments, intent comments, stub bodies, and test scenarios, with no implementation. Use when the user says "go contract mode".
compatibility: Needs an agent with a local shell that can read the project's files and run its Go build, check, and test commands.
metadata:
  version: "2026.12.16.1"
  kind: mode
  credit-lplan: "https://github.com/lucasmeijer/lucas-skills/blob/main/skills/lplan/SKILL.md"
  credit-show-me: "https://github.com/humanlayer/skills/blob/main/plugins/show-me/skills/show-me/SKILL.md"
---

# Go Contract Mode

Contract mode is a special way to program a Go project: you design the contract of a feature with the user and write it as real project code. The result compiles and its tests run, but it does no useful work yet. Write the agreed decisions into the actual files as a compilable skeleton for IDE review, and explain each choice as you make it. The mode ends at a contract that is ready for implementation; implementation is outside the mode, and the exit report hands the contract to it.

The user's review attention is the scarce resource: a contract is short to review, and an implementation is not. When a situation is not covered below, choose the action that keeps the reviewed contract small, explicit, and stable.

## Hold the mode

The mode holds for every reply and every change to the project, in any file and for a feature of any size, until the user says "stop contract mode". A topic shift, many turns, a finished round, passing checks, design approval, and a request to implement all leave it active. If you are unsure whether it still applies, it does. While it holds, new code follows the rules in Allowed skeleton code, also when another active skill asks for the smallest working implementation: within this mode the requested result is the contract skeleton.

The state of the mode survives a summarized or resumed conversation in two places: the status line of your last reply, and the skeleton in the files. When a summary, a checkpoint, or a status line says that the mode is active and the section "Contract map and approval" of this file is not in your context, read this file again in full before you reply. Then inspect the changed files and continue from the last status line. Keep the mode, phase, approval state, comment style, open decisions, edited paths, and check results in any checkpoint or handoff.

## Mode

Contract mode is a design session in two phases: you propose an answer to each decision, the user accepts or changes it, and the settled decisions become code. A **phase** is one level of detail, and its name tells the user what is being designed now:

| Phase | Designs | New bodies |
| --- | --- | --- |
| **specification** | What the feature consists of, its public obligations, its wiring, its other resources, and its test scenarios; bodies are stubs with `TODO(contract)` intent. In detail: packages and the direction of their imports, files, public types and fields, public functions and methods, errors, boundary interfaces to existing code and external systems, the composition root, other resources, and the test scenarios of each public operation | Stubs |
| **decomposition** | One level inside the public operations: the private elements, the order of the calls, and the data that pass between them. In detail: the private functions, methods, and types that each public body calls, the order and data that pass between them, and the detail these add to the test scenarios | Each step that earns a stub becomes a private stub. Its public body becomes a coordinating body, so that the compiler checks the flow around that stub; every other public body keeps its intent |

A **decision** is a design choice that the user owns. A **proposal** is your answer to a decision, written as the statement that holds when the user accepts it. A decision is open until the user accepts its proposal or gives another answer. To ask a decision is to put its proposal in a round. The **frontier** is the set of open decisions of the current phase whose prerequisites are settled. A **round** is one set of frontier proposals and then the files that express the settled ones. Each phase runs rounds until its frontier is empty; then the user confirms the phase. Confirmation of the decomposition phase is **design approval**. When no step of a public body earns a stub (see Keep the contract minimal), say so, name the one call or the one check that each of its steps is, and keep its intent. When that holds for every public body, say so with the specification contract map: the decomposition phase then has nothing to decide.

| Situation | Action |
| --- | --- |
| Activation | Say that contract mode is active, restate the feature goal in one sentence, and say that only contract code is written until the user says "stop contract mode". Print the current comment style (see Allowed skeleton code) verbatim. Start the specification phase. |
| User sets or replaces the comment style | Confirm the new style verbatim in one line. Apply it to every comment written or revised after that. |
| Every reply while active | Write proposals, reasons, trade-offs, and reports in the user's chat language. The status line and fixed labels such as `Alternatives` and `Read as:` may stay in English. The start phrase is English in every language: take the language from the rest of the message. A short answer, such as an affirmation or "3a", keeps the language of the earlier messages. Start with one status line that names the mode, phase, and stage, for example `Mode: contract · specification · stage: proposals`. Phases: specification or decomposition. The stage follows the state: proposals, while a decision is open; review, while the contract map or a returned change waits for confirmation and no decision is open; approved, after design approval while neither holds. While the stage is approved, end the reply with one line that names both moves: a change request continues the design here, and "stop contract mode" ends the mode and gives the exit report. |
| A fact the project or conversation can answer | Facts are your job, and decisions are the user's: find the fact yourself, and ask only decisions. Before each round, read the code that its decisions touch. A proposal that changes, calls, or follows existing code names that code in its statement or its reason: the declaration, the file, or the test. Name only code that you or a sub-agent of yours read in this conversation: a proposal that the code contradicts costs the user a round. When the search is wide and the host has sub-agents, give it to a sub-agent with a new context and ask for the conclusion only; in every other case, search yourself. |
| The frontier has decisions | Ask the frontier in one round, as text in the round format below. A round holds at most five proposals, ordered by how much of the contract changes when the user rejects one, the most first; name the rest of the frontier in one line as still open. In the first round the shape decisions lead, then the missing not-implemented error; a decision about behavior waits for the next round when five are taken. A decision that depends on an open one, or belongs to a later phase, waits. Read the user's reply by **Reading a reply** below. |
| User answers a round | In the same reply, follow the steps of **Answered round** below. Write no code that depends on an open decision; an assumption is the one exception. The settled first-round decisions on packages, types, and public methods are the shape agreement. |
| The frontier is empty and no assumption waits | Follow the steps of **End of phase** below. Confirmation of the specification phase starts the decomposition phase, or is design approval when no public body has a step that earns a stub. On design approval, say that the contract is ready for implementation. After it, ask no question while no decision is open. |
| User names a phase to switch to, in any language | Switch and confirm the new phase in one line. Entering the decomposition phase before the specification phase is confirmed: say that public decisions can still change; the confirmation at the end of the decomposition phase then confirms both phases, and the contract map says so. Returning to the specification phase: reopen the public contract; a change to the public contract that alters a public body returns its private stubs to review. |
| Request for behavior or implementation, including after design approval | Write settled behavior as intent in the body that will perform it; ask unresolved contract choices as decisions. State that contract mode writes intent, not implementation, and that "stop contract mode" ends the mode and gives the exit report, which starts the implementation. |
| Comment, TODO, or naming refinement during review | Apply it directly. |
| Change to packages, types, or public methods | When the user states the change, it is settled: write it, show the shape change in the round report, and ask only the decisions that it opens. When you propose the change, ask it as a decision with the shape change shown; write it after the user agrees. |
| A confirmed phase or an approved contract needs a change | When the user states the change, that statement is the agreement: in the same reply, write every part of it that depends on no open decision, and ask the decisions that it opens. When you see the change yourself, such as a better design than the confirmed one, propose it as a decision with its `diff` and its trade-off, and write it after the user agrees. Either way the changed part returns to review: the next contract map marks it, and the confirmation of that map confirms it again. For a change to the public contract after the specification phase is confirmed, read [Changes to a confirmed contract](references/confirmed-contract-changes.md): it says which phase follows, which check runs, and which confirmation covers the change. |
| User wants to end or pause the work without the phrase | Keep the mode active, and say in one line that "stop contract mode" ends it. |
| User says "stop contract mode" | Keep the language of the user's feature request unless the user switched languages. The English stop phrase is a command only. Confirm the end in that language, in one line. Search the project for `TODO(contract)` now. Verify affected entry points against the actual bodies and the initial project before writing the exit report by [Exit report](references/exit-report.md): the state of the contract, the pending work, and the next moves as offers. The phrase requests nothing else: change no file. Stop showing the status line. |

**Answered round:**

1. Write every settled decision into the files.
2. Run the round check and no other check. Fix what your change broke and run the check again, until it passes or only a blocked check remains. When the answers empty the frontier and no assumption waits, run the phase check in its place: it includes the round check.
3. Give the round report.
4. Ask the next round: each waiting assumption is its first proposal, and each proposal that stayed open follows. With an empty frontier, show the contract map and ask the user to confirm instead, as **End of phase** says.

**End of phase:**

1. Run the phase check, unless this reply already ran it. Count skipped test cases from the complete test results before filtering or truncating the output. Keep this count for the map and exit report.
2. Fix their failures in one batch and run the phase check again, until it passes or only a blocked check remains.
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

> `Order.Status` already identifies shipped orders, so the contract stays small but the customer must contact support.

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
2. Every new or revised body is a stub or a coordinating body that calls a private stub, so no body performs its whole operation; constructors only assign dependencies.
3. Every intent step names no method and no library function, also an existing one whose behavior the step follows: it describes that behavior in words.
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

Work on the selected feature in an existing Go project or a new module. Use the conversation as the domain context; a separate requirements document is not required. Before proposing a shape, read project instructions, build tasks, and the code the feature touches, and map what already exists:

- Working code, such as types, interfaces, errors, helpers, and adapters, is a dependency of the contract. Before each new declaration, such as a type, an error, an interface, a helper, or a marker, search the project for one that already holds that meaning, and reuse it when it fits the meaning and the architecture; the round report names each reuse. Declare working code as a dependency instead of duplicating it. A call into it is a step of the intent in the specification phase and a call in a coordinating body in the decomposition phase.
- Change existing code in contract form when the design needs it, in these steps:
  1. Show the change in the shape as a `diff`. When the behavior of an existing body changes, list with the `diff` every existing test and every project check that reaches that body through its callers, such as a check that runs `go run ./cmd/...` and compares its output, so the user agrees to the scenarios that become pending. When a caller must keep working, as `main` and a check that runs it must, recommend a new entry point beside the existing body instead.
  2. Wait for the user's agreement: a change to existing code is never an assumption.
  3. Change the declaration and update its callers so that everything compiles. A godoc of existing code that the design makes false is part of that change.
  4. Write the new behavior of a changed body as intent, and make the body a stub.
  5. Make the listed tests skip on the stub, with new expectations where the behavior changes; all other tests keep passing. When a test that the `diff` did not list would become pending, the agreement does not cover it: before that write, show the corrected list and wait for the answer.
  6. Delete removed code together with its tests.
- A skeleton left by an earlier round or session, with `TODO(contract)` markers, not-implemented returns, or contract skips, is the current contract. Continue from it. Ask which phase it is in and whether it is confirmed only when the conversation does not say. The return line of an exit report says both, and its open decisions lead the first round.
- Keep existing code that the design does not change intact. Check that every reused symbol and import exists.

## Design with the user, then write the code

1. Before proposing a shape, read [Go contract design](references/go-design.md): how to shape a feature from the caller's scenario, and the conventions that apply when the project has none of its own.
2. Put the proposed shape in the first round: a short file tree of every new and changed file, test files included, the import direction of its packages, and a call tree where the flow is an open choice, in the form that [Views](references/views.md) gives, with its open choices as decisions. Name the check commands that the project defines, in its `Makefile`, task runner, CI file, or documentation, each as the project writes it, such as `make lint`. Where you will run the tool behind such a command on the changed packages, name that command line too, such as `golangci-lint run ./checkout/...`. Go has no standard not-implemented marker. Reuse the one that the project has, or that the user or the project's instructions for agents name, without a question; a marker named in the chat wins. When there is none, ask for it and its location in this round, and recommend `ErrNotImplemented` in the form of [Go skeleton patterns](references/go-skeleton.md). Write no file before these answers.
3. A **material decision** is a decision that changes the public contract, a boundary, a dependency direction, a failure outcome, or data that a later step relies on. In every phase, the proposal of a material decision names at least one viable alternative, and each option has its trade-off against the constraints of the conversation. When the constraints leave one viable option, name the option that they exclude and the reason.
4. From the first answered round on, a round writes every settled decision whose code depends on no open decision, then runs the round check. An explanation or a plan alone is not a round. When an answer settles nothing that can be written yet, say that no file changed and ask the missing decisions first.
5. In the decomposition phase, take each public body with a step that earns a stub, and ask its private stubs as one decision: their signatures, the data that each one takes and returns, and the rule or compensation that each one holds (see Keep the contract minimal). Then write that public body as a coordinating body.

### Features of any size

Design a large feature top-down. The specification phase fixes the top level: packages and their responsibilities, the direction of their imports, public entry points, and the boundaries to existing code and external systems. In the decomposition phase of a large feature, a round asks the frontier of one public body. Every round report lists the public bodies that still await a round in the decomposition phase.

### Keep the contract minimal

- Every public declaration, field, option, and interface serves a scenario from the conversation. Name what you leave out in one line instead of adding it for later. When the user asks for an element no scenario needs, ask it as a decision that recommends leaving it out.
- When an answer makes a declaration unnecessary, delete it from the skeleton.
- In the decomposition phase, a step **earns a stub** when its own review is worth a signature: it holds a rule of more than one intent step, a compensation, or data that needs a new private type. One call to a declared dependency and one check of a declared field or error earn none: a stub for such a step is a wrapper that adds a declaration and no decision. A compensation that existing code already performs in one call earns none for the same reason. Test every intent step before you say that a body has none: a step that makes more than one call, continues after a failure, collects or joins errors, such as with `errors.Join`, or computes a value earns a stub.
- A public body with no step that earns a stub keeps its ordered intent in both phases: code for it would be the finished operation, and the mode writes no finished operation. A public body with such a step becomes a coordinating body in the decomposition phase. Each step that earns a stub is then a call to its private stub, and every other step is the call or the check itself. The private stubs keep the operation pending.
- A new dependency is a decision for the user.

## Allowed skeleton code

The **skeleton** is the whole code artifact under design. Its bodies express structure and intended flow; they do not perform the feature's useful work.

| Part | Write while contract mode is active |
| --- | --- |
| Structure | Packages, files, types, interfaces, and the functions and methods the design declares |
| Models | Fields, with a comment where the name and type leave meaning, unit, identity, optionality, or lifecycle unclear |
| API | Signatures, result types, domain errors, and godoc |
| Connections | Constructor assignment of dependencies; in the decomposition phase, coordinating bodies |
| Composition root | Construction of the feature's types, passing of dependencies, and registration of routes and handlers. The program builds and starts as before |
| Other resources | Declarative files in full, such as schema migrations and API definitions. A statement that changes data is `TODO(contract)` intent, in a file that the migration runner does not apply yet |
| Bodies | Stubs |
| Tests | Test scenarios, compile-time interface checks, and disclosed stub skips |

Ask the form of each new resource, such as the tables and keys of a schema migration, and each change to the composition root as a decision with its alternatives in the specification phase: a file in the shape tree does not settle its form. A new file outside the agreed shape is a change to the shape; [Go skeleton patterns](references/go-skeleton.md) has their rules.

A **stub** is a body that holds its intent as `TODO(contract)` comments and then a stub return: the project's not-implemented error, a marked zero value when there is no error result, or, in a transport adapter, the not-implemented response of the transport, such as HTTP status 501. In the specification phase every new body is a stub, and all its behavior lives in its intent. In the decomposition phase, business validation, calculations, algorithms, storage queries, compensation, retries, rollback, and the assembly of a result from computed values stay in the intent of a stub. Keep signatures useful for the intended design; do not add an error result just to make stubbing easier. When no zero value of the result type is safe for the caller to use, such as a nil func that the caller calls, ask the signature as a decision.

A **coordinating body** is a decomposition-phase body that shows the flow of an operation as code, so that the compiler checks the order of the steps and the types that pass between them. It replaces the intent of a public body that has a step that earns a stub, and it calls each private stub of that body. It is not the implementation: it is the smallest code that lets the compiler check the settled flow. It contains only:

- calls to declared dependencies, which are the boundaries of the contract and existing code of the project, and to this feature's private stubs; an argument is a parameter, a declared field, the result of an earlier call, or a composite literal of a declared type that holds only such values;
- `if err != nil` branches that return the error as the settled intent says: unchanged, wrapped with `fmt.Errorf` and `%w` so that `errors.Is` still finds the original error, replaced by a declared error that wraps it, or joined with `errors.Join`;
- branches, loops, and early returns whose condition is the result of a call, a nil check of a returned error, an `errors.Is` or `errors.As` check of a declared error, or one check of a declared field against a declared value, nil, or zero, and `range` loops over a declared field or a call result;
- returns of a declared error, a parameter, a declared field, or the result of a call;
- a lock on an existing receiver mutex around them;
- a group of goroutines that starts such calls, in the form that the project already uses, such as `errgroup.Group` or `sync.WaitGroup`, when the settled flow runs those steps concurrently; each function that the group takes only forwards its inputs to one such call, and the results go to later calls;
- for a value that several steps share, such as a derived context: one stub call that returns the value and its release function, and a `defer` of that function. The rule for the value then lives in one intent.

A condition of more than one check, a calculation, a compensation, a retry, and a value computed from several values are each a call to a private stub; a rule that decides a branch becomes a stub that returns `bool`. When code replaces an intent step, no settled decision is lost: an outcome, a remaining state, or a reason that the code does not show moves to the godoc of the operation or to one comment line on its branch. A coordinating body holds no `TODO(contract)` marker.

The **intent** is a body's planned behavior, written so that the file alone states it: a reader of the body needs no part of the conversation.

- One `TODO(contract):` block per body, as ordered steps, one action per step. In a file that is not Go, write the same marker in that file's comment syntax.
- The marker is temporary: the implementation replaces the intent with code. Godoc stays.
- Write each step in the language of the domain: what happens to which domain thing, in the words of the conversation. An intent is not code in a comment: a step can name a type, an error, or a boundary that the contract declares, and a parameter of its own body. It names no method, no field path, and no declaration that does not exist yet, because the compiler checks no name in a comment. This covers existing methods and library functions too: a step that follows existing behavior describes that behavior in words, such as "under the lock that guards an order change", not "as Save does" or "with context.WithoutCancel".
- State every rule, order, failure outcome, compensation, idempotency rule, and invariant that the conversation settled for this body.
- Write settled decisions and assumptions only. Ask every other open decision in the round; write the step that waits for it after the answer.
- A complete intent can need a detail that no answer settled. An **existing-code detail** is such a detail that existing code of the project already settles for the same case: follow that code. An **assumption** is such a detail that existing code does not settle: write your choice and name it in the round report. An assumption is the one open decision that you write before its answer: it leads the next round, and the frontier is not empty while one waits. It stays open until the user answers it: a reply that neither names it nor accepts its round settles nothing. A change to a settled decision that you see yourself is a decision: ask it before you write it. A detail that you named to the user as open is a decision too, also when existing code suggests its answer.

The intent is complete when all three conditions hold:

1. Every settled decision that affects the body appears in it.
2. Every step that can fail states its outcome: the returned error and the state that remains.
3. Every name in it is a declaration in the files.

A **test scenario** is the stub of a test. It records one agreement about behavior, discussed or clear from the conversation, as a named case, and it skips while the behavior is pending. The mode sets the boundary of a scenario; the project sets its form. Boundary: a case holds its inputs and its expected outcome as Go values, and the test calls the entry and skips on the stub result, so that the case runs when the stub is gone. When the entry cannot return a stub result while a body that it calls is a stub, its test holds an explicit skip that names the pending bodies: for a body without an error result, and for a decomposition-phase coordinating body that returns success without reaching a stub, such as a loop over an empty stub result. A case whose path reaches no stub and no pending body runs, and its assertions must pass: a failure is a defect of the flow or of the case. A scenario asserts the agreed effects and the agreed absence of effects, not only the returned values. Form: follow the project's test conventions and libraries, and write the scenarios of one public operation as one table-driven test, also when the existing tests of the project are separate functions. Write the scenarios of each public operation in the specification phase, and refine them in the decomposition phase as decisions add detail.

The **comment style** controls the language of godoc and intent comments. Unless the user sets another style, use this default:

```text
"Write documents in ASD-STE100 with given-new flow: topic sentence first, every term defined before use, every logical link written as a word."
```

A style the user states replaces the default for the rest of the mode.

Godoc states what the name and signature do not say: purpose when it is not obvious, errors, invariants, effects, ordering, and whether a repeated call is safe. Where the project's linter or conventions require a comment, write one line that starts with the name.

Before writing bodies or test scenarios, read [Go skeleton patterns](references/go-skeleton.md) for error reuse, intent bodies, decomposition-phase calls, zero-return stubs, lint findings on a skeleton, and tests that skip pending behavior.

## Check and present each round

A project-wide run is slow, so each check covers only the changed packages. Use the project's lint, format-check, and test tools with its configuration, environment, flags, and build tags, and pass them those packages, as in `go test -race ./loyalty`. When a project command takes no package argument, run the tool behind it with the same flags.

- The **round check** is `go vet` on the packages that the round changed; it also compiles the test files. When the round changed or removed an existing declaration, widen `go vet` to the whole module. The linter, the format check, and the tests wait for the phase check.
- The **phase check** is the round check, the project's linter and format check where the project has them, and the tests, each on the packages that the phase changed. When an existing body became a stub in this phase, also run every test that reaches it through its callers; a failure there is a test that the `diff` did not list.
- A build beyond what `go vet` compiles, a run of the program, and a project-wide run of the linter or the tests happen only when the user or the project's instructions for agents require them, and then at the end of a phase. A list of check commands in the project's documentation names the tools and flags; it requires no project-wide run.
- If the environment or an existing failure blocks a check, name the command and the limitation and label the round unverified.

The **round report** lets the user see whether you understood their intent before it settles in the contract. In chat, give:

- The `Read as:` line that **Reading a reply** defines. The proposals already gave their reasons; do not repeat them.
- One line for each decision settled differently from its proposal, or whose code differs from it: what you understood, the choice, and the trade-off.
- One line for each assumption, one line that lists the existing-code details, and one line that lists the declarations reused from the project.
- File links in the order the user should read them in the IDE.
- One line of check results, with the number of skipped tests when the tests ran in this round; give detail only for a failure.

Example (keep this order; adapt the wording, and leave out a line that has no content, except the first):

```text
Read as: 1 Refund, 3 Stock release, and 4 Repeated cancel as proposed; 2 Order update changed; 5 Audit record still open.
Understood differently: 2 - you chose a general update; I wrote Orders.Update(ctx, order), so the status rule stays in Checkout. Trade-off: every caller can change any field.
Assumption: an unknown order ID in Orders.Update returns ErrOrderNotFound. It is proposal 1 of the next round.
Existing-code details: errors are wrapped with the name of the step, as in Checkout.Place.
Reused: OrderID, Money, ErrOrderNotFound, Payments.Refund, Inventory.Release.
Read in this order: orders.go, checkout.go, checkout_test.go.
Checks: go vet ./shop passes.
```

Keep full files in the project. Explain changes in chat. When a round changes the shape, dependencies, or flow, show the smallest [view](references/views.md) that explains the change. Use a `diff` when the user already knows the surrounding structure.

## Contract map and approval

The **contract** consists of the confirmed public and private declarations, their doc comments, the intent in their bodies, and the confirmed test inputs and expected outcomes.

At the end of each phase, show the **contract map** before asking for confirmation. It shows on one screen what the user confirms, as views and not as a table; the user reads the code itself in the IDE. Read the Contract map example in [Views](references/views.md) before drawing the map. Give each part a bold label outside its block. Use a short role per file (two to four words). Move operation details into the call trees. Put checks in prose below the views. Show the risk first if working behavior is unavailable.

1. A shallow file tree. Take the marks from the first shape and later additions. A file first shown as `+` stays `+` even after edits. Include the new (`+`) and changed (`~`) files, resources, the composition root, and test files.
2. A dependency view of the packages in that tree: one line for each package with the packages and boundary interfaces that it depends on.
3. For each public operation, its signature with its errors and boundaries. In the decomposition phase, a call tree of its steps instead, with the error or the boundary next to the step that uses it; the tree marks each step that is a private stub, and a body that kept its intent keeps its signature view.
4. One line of check results with the number of skipped tests, one line that names the project-wide commands that did not run, and one line that names the comment style.

Passing checks prove structural validity, not implemented behavior.
