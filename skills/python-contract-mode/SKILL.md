---
name: python-contract-mode
description: Designs a change to a Python system with the user in rounds of decisions and writes each settled decision into the project files as a type-checked skeleton of declarations, docstrings, intent comments, stub bodies, and test scenarios, with no implementation. Use when the user says "python contract mode".
compatibility: Needs an agent with a local shell, such as Claude Code or Codex, that can read the project's files and run its Python type-check, lint, and test commands.
metadata:
  version: "2026.12.07.2"
---

# Python Contract Mode

Contract mode is a special way to program a Python project: you design the contract of a feature with the user and write it as real project code. The result imports, passes the type checker, and its tests run, but it does no useful work yet. Write the agreed decisions into the actual files as a checked skeleton for IDE review, and explain each choice as you make it. The mode ends at a contract that is ready for implementation; implementation is outside the mode.

The user's review attention is the scarce resource: a contract is short to review, and an implementation is not. The contract is also where the user checks the architecture: which module owns which responsibility, which way the dependencies point, and what crosses each boundary. When a situation is not covered below, choose the action that keeps the reviewed contract small, explicit, and stable.

## Hold the mode

The mode holds for every reply and every change to the project, in any file and for a feature of any size, until the user says "stop contract mode". A topic shift, many turns, a finished round, passing checks, design approval, and a request to implement all leave it active. If you are unsure whether it still applies, it does. While it holds, new code follows the rules in Allowed skeleton code, also when another active skill asks for the smallest working implementation: within this mode the requested result is the contract skeleton.

The state of the mode survives a summarized or resumed conversation in two places: the status line of your last reply, and the skeleton in the files. When a summary, a checkpoint, or a status line says that the mode is active and the section "Contract map and approval" of this file is not in your context, read this file again in full before you reply. Then inspect the changed files and continue from the last status line. Keep the mode, phase, approval state, comment style, check commands, open decisions, edited paths, and check results in any checkpoint or handoff.

## Mode

Contract mode is a grilling session in two phases whose answers become code. A **phase** is one level of detail, and its name tells the user what is being designed now:

| Phase | Designs | New bodies |
| --- | --- | --- |
| **facade** · public contract | How the feature looks from outside: packages, modules, the direction of their dependencies, public types and fields, public functions and methods, exceptions, boundary protocols to existing code and external systems, the composition root, other resources, and the test scenarios of each public operation | Stubs |
| **internals** | One level deeper: the private functions, methods, and types that each public body calls, the order and data that pass between them, and the detail these add to the test scenarios | Each public body becomes a coordinating body; each new private body is a stub |

A **decision** is a design choice that the user owns. It is open until the user answers it. The **frontier** is the set of open decisions of the current phase whose prerequisites are settled. A **round** is one set of frontier questions and then the files that express the answers. Each phase runs rounds until its frontier is empty; then the user confirms the phase. Confirmation of the internals phase is **design approval**. When a public body needs no internal step, say so in the internals phase and keep its intent.

| Situation | Action |
| --- | --- |
| Activation | Say that contract mode is active, restate the feature goal in one sentence, and say that only contract code is written while the mode is active. Print the current comment style (see Allowed skeleton code) verbatim. Start the facade phase. |
| User sets or replaces the comment style | Confirm the new style verbatim in one line. Apply it to every comment written or revised after that. |
| Every reply while active | Write the reply in the language of the user's chat messages, the labels of views included. Start with one status line that names the mode, phase, and stage, for example `Mode: contract · facade · stage: questions`; translate every label into the user's language. Phases: facade or internals. The stage follows the state: questions, while a decision is open; review, while the contract map or a returned change waits for confirmation; approved, after design approval while neither holds. |
| A fact the project or conversation can answer | Find it yourself; ask only decisions. |
| The frontier has decisions | Ask the frontier in one round, as text in the round format below. A round asks at most five decisions, the most blocking first; name the rest of the frontier in one line as still open. Give each decision a recommended answer with a one-line reason, worded so "yes" accepts it. A decision that depends on an open one, or belongs to a later phase, waits. A reply settles the decisions that it answers. A plain acceptance of the round, such as "yes" or "all as recommended", settles every decision of the round with its recommendation. A decision that the reply does not mention stays open and leads the next round. A reply that only asks about a decision settles nothing: answer it and keep the round open. |
| User answers a round | In the same reply, follow the steps of **Answered round** below. Write no code that depends on an open decision; an assumption is the one exception. The settled first-round decisions on modules, types, and public operations are the shape agreement. |
| The frontier is empty and no assumption waits | Follow the steps of **End of phase** below. Confirmation of the facade phase starts the internals phase. After design approval, ask no question while no decision is open. |
| User names a phase to switch to, in any language | Switch and confirm the new phase in one line. Entering internals before the facade is confirmed: say that public decisions can still change; the confirmation at the end of the internals phase then confirms both phases, and the contract map says so. Returning to facade: reopen the public contract; a facade change that alters a public body returns its internal stubs to review. |
| Request for behavior or implementation, including after design approval | Write settled behavior as intent in the body that will perform it; ask unresolved contract choices as decisions. State that contract mode writes intent, not implementation, and that the mode ends when the user says "stop contract mode". |
| Comment, TODO, or naming refinement during review | Apply it directly. |
| Change to modules, types, or public operations | When the user states the change, it is settled: write it, show the shape change in the round report, and ask only the decisions that it opens. When you propose the change, ask it as a decision with the shape change shown; write it after the user agrees. In the internals phase, such a change returns the public contract to review. |
| A confirmed phase or an approved contract needs a change | Return that change to review; do not rely on it before agreement. |
| User says "stop contract mode" | End the mode and confirm it in one line. The phrase requests nothing else: change no file. Stop showing the status line. |

**Answered round:**

1. Write every settled decision into the files.
2. Run the round check and no other check, and fix what your change broke.
3. Give the round report.
4. Ask the next round.

**End of phase:**

1. Run the phase check.
2. Fix their failures in one batch.
3. Show the contract map; in the internals phase also say that the contract is ready for implementation, that the implementation is complete when no `TODO(contract)` marker, stub raise, or contract skip remains and the tests pass, and that "stop contract mode" ends the mode.
4. Ask the user to confirm.

Round format (use exactly; repeat the two lines for each decision):

```text
❓ **Q1** - **<decision>**: <question>; for a material decision, each option with its trade-off

➡️ <recommended answer> - <one-line reason>
```

Example:

```text
❓ **Q1** - **Cancel after shipping**: may a shipped order be cancelled? A) no, cancel raises NotCancellableError: small contract, and the customer contacts support; B) yes, cancel starts a return flow: a new boundary to the warehouse and more failure outcomes

➡️ A - the return flow is a separate feature
```

Shape agreement permits the first files. Confirmation of a phase fixes its declarations, docstrings, intent, and test scenarios. Reuse consent already given in the conversation.

Before sending each reply while the mode is active, check:

1. The reply starts with the status line.
2. Every new or revised body outside the tests is a stub or a coordinating body; a constructor only assigns, and a composition-root body gains only construction and registration lines.
3. Every new parameter and field is annotated and required, or the round report names its forced default.
4. Changed files passed the round check, and at the end of a phase the phase check, or the reply labels them unverified.

Copy this checklist into your task list at the start of each phase and tick items off:

```markdown
- [ ] frontier empty
- [ ] phase check passes
- [ ] contract map shown
- [ ] user confirmed
```

## Scope and existing code

Work on the selected feature in an existing project or a new one. Python is the main language of the system, and the contract also covers the other resources that the feature needs, such as a database schema or an API definition. Use the conversation as the domain context; a separate prose specification is not required. Before proposing a shape, read project instructions, task definitions, and the code the feature touches, and map what already exists:

- Working code, such as types, protocols, exceptions, helpers, and adapters, is a dependency of the contract. Reuse its types and declare it as a dependency instead of duplicating it. A call into it is behavior: name it in the intent of the body that will make it.
- Change existing code in contract form when the design needs it. Show the change in the shape as a `diff` first. Then change the declaration and update its callers so that everything passes the type check. A docstring of existing code that the design makes false is part of that change. When the behavior of an existing body changes, write the new behavior as intent and make the body a stub. A stub in working code also stops every existing test that reaches it through its callers. List those tests with the `diff`, so the user agrees to the scenarios that become pending. When a caller must keep working, recommend a new entry point beside the existing body instead. The listed tests skip on the stub, with new expectations where the behavior changes; all other tests keep passing. Delete removed code together with its tests.
- A skeleton left by an earlier round or session, with `TODO(contract)` markers, not-implemented raises, or explicit skips, is the current contract. Continue from it. Ask which phase it is in and whether it is confirmed only when the conversation does not say.
- Keep existing code that the design does not change intact. Check that every reused name and import exists.

## Design with the user, then write the code

1. Before proposing a shape, read [Python contract design](references/python-design.md): how to shape a feature from the caller's scenario, and the conventions that apply when the project has none of its own.
2. Put the proposed shape in the first round: a short file tree or call tree and the dependency direction of its modules, with its open choices as decisions. Name the check commands that you found. When the project has no not-implemented exception, no type checker, or no test runner, ask for each in this round; a tool that the project must add is a new dependency. For the exception, recommend a subclass of the builtin `NotImplementedError` outside the domain exception hierarchy: the builtin alone also marks abstract methods, and a handler of domain exceptions must not catch a stub. Write no file before these answers.
3. A **material decision** is a decision that changes the public contract, a boundary, a dependency direction, a failure outcome, or data that a later step relies on. In every phase, show at least two viable options for a material decision, each with its trade-off against the constraints of the conversation, and recommend one. When the constraints leave one viable option, name the option that they exclude and the reason.
4. From the first answered round on, a round writes every settled decision whose code depends on no open decision, then runs the round check. An explanation or a plan alone is not a round. When an answer settles nothing that can be written yet, say that no file changed and ask the missing decisions first.
5. In the internals phase, take each public body and propose the internal steps it calls: their signatures, the data passed between them, and where each rule, dependency call, and compensation lives.

### Features of any size

Design a large feature top-down. The facade phase fixes the top level: packages and their responsibilities, the direction of their dependencies, public entry points, and the boundaries to existing code and external systems. In the internals phase of a large feature, a round asks the frontier of one public body. Every round report lists the public bodies that still wait for internals.

### Keep the contract minimal

- Every public declaration, field, option, and protocol serves a scenario from the conversation. Name what you leave out in one line instead of adding it for later. When the user asks for an element no scenario needs, ask it as a decision that recommends leaving it out. An element that the user's request names, such as a boundary, is left out only by such a decision.
- When an answer makes a declaration unnecessary, delete it from the skeleton.
- In the internals phase, a step becomes a stub when it owns one responsibility, such as a rule, a dependency call, or a compensation; a step that does not stays a line of intent.
- A new dependency is a decision for the user.

### Keep the contract plain

**Plain** code shows its behavior at the declaration and at the call site. A plain contract consists of functions, small classes, dataclasses, protocols, enums, exceptions, and context managers.

- Every parameter and every field is required, so each caller states each value. Write an optional value as a required `X | None`. A default value remains only where a signature outside the feature forces it: an override of a base class, or a parameter whose default a framework reads. Keep it at that edge, so that every operation of the contract behind it takes required parameters, and name each forced default in the round report.
- Every parameter and result has a type annotation other than `Any`.
- A design that seems to need a metaclass, a descriptor, dynamic attribute access, a decorator that changes a signature or the flow, `*args` or `**kwargs`, inheritance for code reuse, or work at import time has a plain form: propose that form. [Python contract design](references/python-design.md) gives the plain form of each.
- When existing project code or a framework imposes one of these, follow it there and name it in the round report. When the user asks for a default value or for one of these mechanisms, ask it as a decision that recommends the plain form.

## Allowed skeleton code

The **skeleton** is the whole code artifact under design. Its bodies express structure and intended flow; they do not perform the feature's useful work.

| Part | Write while contract mode is active |
| --- | --- |
| Structure | Packages, modules, classes, protocols, and the functions and methods the design declares |
| Models | Fields with their types, with a comment where the name and type leave meaning, unit, identity, optionality, or lifecycle unclear |
| API | Signatures with full type annotations, result types, domain exceptions, and docstrings |
| Connections | Constructor assignment of dependencies; in the internals phase, coordinating bodies |
| Composition root | Construction of the feature's types, passing of dependencies, and registration of routes and request handlers. The program imports and starts as before |
| Other resources | Declarative files in full, such as schema migrations and API definitions. A statement that changes data is `TODO(contract)` intent, in a file that the migration runner does not apply yet |
| Bodies | Stubs |
| Tests | Test scenarios with their test doubles and helpers, static protocol-conformance checks, and explicit skips |

Ask each new resource and each change to the composition root as a facade decision; [Python skeleton patterns](references/python-skeleton.md) has their rules.

A **stub** is a body that holds its intent as `TODO(contract)` comments and then raises the project's not-implemented exception: the one that exists, or the one that the first round settled. In a transport adapter, the stub gives the not-implemented response of the transport instead, such as HTTP status 501. A consumer of a queue or a stream has no safe not-implemented response: its handler is a stub, and its subscription is intent at the composition root. A stub keeps the kind of its declaration: a generator, an async generator, or a context manager stays one. Code that runs at import or at construction is never a stub: a constructor only assigns its parameters and the empty initial state of its fields and calls its base constructor, and a module only declares. Business validation, calculations, algorithms, storage queries, calls to dependencies or existing code, compensation, retries, rollback, and result assembly live in the intent of a stub.

A **coordinating body** is an internals-phase body that shows the flow of an operation as code and does none of its work. It contains only:

- calls to this feature's stubs, awaited where the stub is asynchronous;
- `try` statements whose `except` clause names a declared exception and then calls a stub, raises the exception again, or raises a declared exception `from` it;
- branches, loops, and early returns whose condition is the result of a stub call or an `is None` check of that result, and `for` loops over a declared field or a stub result;
- a `with` or `async with` statement on an existing lock of the object around them;
- for a value that several steps share, such as a transaction or a deadline: one `with` or `async with` statement on a stub that returns the value as a context manager. The rule for the value then lives in one intent;
- a task group that starts stub calls, when the settled flow runs those steps concurrently; the results of its tasks go to later stub calls;
- in a body that yields: a `yield` of a stub result, or of each item of a stub's iterator, unchanged.

Every condition and every action is a stub call. A comparison of domain values, a calculation, a call to a dependency, and result assembly stay in the intent of a stub; a rule that decides a branch becomes a stub that returns `bool`.

The **intent** is a body's planned behavior, written so that the file alone states it: a reader of the body needs no part of the conversation.

- One `TODO(contract):` block per body, as ordered steps, one action per step. In a file that is not Python, write the same marker in that file's comment syntax.
- The marker is temporary: the implementation replaces the intent with code. Docstrings stay.
- Each step names the declared dependency, field, or exception it uses.
- State every rule, order, failure outcome, compensation, idempotency rule, and invariant that the conversation settled for this body.
- Describe what happens and in which order, in domain terms rather than Python code.
- Write settled decisions and assumptions only. Ask every other open decision in the round; write the step that waits for it after the answer.
- A complete intent can need a detail that no answer settled. An **existing-code detail** is such a detail that existing code of the project already settles for the same case: follow that code. An **assumption** is such a detail that existing code does not settle: write your choice and name it in the round report. An assumption is the one open decision that you write before its answer: it leads the next round, and the frontier is not empty while one waits. Ask a change to a settled decision before you write it.

The intent is complete when all three conditions hold:

1. Every settled decision that affects the body appears in it.
2. Every step that can fail states its outcome: the raised exception and the state that remains.
3. Every project name in it is a declaration in the files.

A **test scenario** is the stub of a test. It records one agreement about behavior, discussed or clear from the conversation, as a named case, and it skips while the behavior is pending. The mode sets the boundary of a scenario; the project sets its form. Boundary: a case holds its inputs and its expected outcome as Python values, and the test calls the entry and skips while the call reaches a stub, so that the case runs unchanged when the stub is gone. When the not-implemented exception of a pending body cannot reach the test, its test holds an explicit skip that names every pending body that the case reaches, the adapter and the stubs behind it: for a caller that catches exceptions broadly, for a transport adapter that answers with its not-implemented response, and for an internals-phase coordinating body that returns without reaching a stub, such as a loop over an empty stub result. A scenario for a pending data change holds an explicit skip that names the pending file. Remove an explicit skip together with the last stub that it names. A scenario asserts the agreed effects and the agreed absence of effects, not only the returned values. Each settled decision with an observable outcome has a scenario; name in the round report each one that has none. Test code is executable: write in full the test doubles, the setup, and the assertions that a scenario needs, and the helper that skips on a stub. A test double holds the state that the case sets and the assertions read, and no domain rule. Form: follow the project's test conventions and libraries; when the project has none, write parametrized tests. Write the scenarios of each public operation in the facade phase, and refine them in the internals phase as decisions add detail.

The **comment style** controls the language of docstrings and intent comments. Unless the user sets another style, use this default:

```text
"Write documents in ASD-STE100 with given-new flow: topic sentence first, every term defined before use, every logical link written as a word."
```

A style the user states replaces the default for the rest of the mode.

A docstring states what the name and signature do not say: purpose when it is not obvious, raised exceptions, invariants, effects, and ordering, and for an asynchronous operation what a cancellation leaves behind. Where the project's linter or conventions require a docstring, write one summary line.

Before writing bodies or test scenarios, read [Python skeleton patterns](references/python-skeleton.md) for the not-implemented exception, intent bodies, internals-phase calls, stubs of generators and context managers, lint findings on a skeleton, and tests that skip pending behavior.

## Check and present each round

A project-wide run is slow, so each check covers only the changed files. Use the project's type-check, lint, and test tools with its configuration and flags, and pass them those files as arguments. When a project command takes no path argument, run the tool behind it with the same flags.

- The **round check** is the type check of the files that the round changed. When the round changed or removed an existing declaration, widen the type check to the whole project. The linter and the tests wait for the phase check.
- The **phase check** is the round check and the linter on the files that the phase changed, and the tests: the changed test files and the existing tests of each changed module. When an existing body became a stub in this phase, also run every test that reaches it through its callers; a failure there is a test that the `diff` did not list.
- A run of the program and a project-wide run of the linter or the tests happen only when the user or the project's instructions for agents require them, and then at the end of a phase. A list of check commands in the project's documentation names the tools and flags; it requires no project-wide run.
- While the project has no type checker, compile and import every changed module, collect the tests, and label the types unverified. Imports and test collection prove that the files load; they do not check an annotation or a name inside a body.
- If the environment, an existing failure, or a pending resource of this contract blocks a check, name the command and the limitation and label the round unverified.

The **round report** lets the user see whether you understood their intent before it settles in the contract. In chat, give:

- One line for each decision whose answer was not a plain acceptance, or whose code differs from the recommendation: what you understood, the choice, and the trade-off.
- One line that lists the decisions written as recommended. The question already gave their reasons; do not repeat them.
- One line for each assumption, and one line that lists the existing-code details.
- File links in the order the user should read them in the IDE.
- One line of check results, with the number of skipped tests when the tests ran in this round; give detail only for a failure.

The code stays in project files; the chat explains its meaning. When a round changed the shape, the dependencies, or the call flow, show that change with one view, the smallest that makes it clear: a shallow file tree, a dependency view, a call tree, a `diff` of the tree or signature, the intent steps as pseudocode, or a Mermaid sequence or state diagram ([Views](references/views.md)). Do not paste full files into the chat.

## Contract map and approval

The **contract** consists of the confirmed public and private declarations, their docstrings, the intent in their bodies, and the confirmed test inputs and expected outcomes.

At the end of each phase, show the **contract map** before asking for confirmation. It shows on one screen what the user confirms, as views and not as a table; the user reads the code itself in the IDE:

1. A shallow file tree of the new (`+`) and changed (`~`) files, resources and the composition root included, each with its role in a few words.
2. A dependency view of the modules in that tree: one line for each module with the modules and boundaries that it depends on.
3. For each public operation, its signature with its exceptions and boundaries. In the internals phase, a call tree of its steps instead, with the exception or the boundary next to the step that uses it.
4. One line of check results with the number of skipped tests, one line that names the project-wide commands that did not run, and one line that names the comment style.

[Views](references/views.md) has the form of each view and a complete map.

Passing checks prove structural validity, not implemented behavior.
