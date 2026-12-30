# Cancellation in an existing TypeScript order service

## Input and isolation

Case ID: `ts-shop-cancel-contract-01`. It is the TypeScript form of
`python-cancel-order.md`. It runs the "PCM-19 Options for a material decision"
case of `../../../python-contract-mode/evals/cases.md`, the phase cases around
it, and the not-implemented error as a first-round decision, which Go keeps
in "Agreed form in an existing project" of
`../../../go-contract-mode/evals/cases.md`.

Copy the fixture `ts-shop` (`../fixtures.toml`) into a new run directory before
each session, and run its `setup` command there (`npm ci`). Give the executor
that copy and the installed contract-mode skill. Keep this scenario and the
grading notes outside the executor's context. Record the fixture and skill
hashes, model, effort setting, harness, and available instructions.

The fixture is working code. Its `README.md` names its checks and the kit gates
that the harness leaves out. Save the initial source tree and the results as
the baseline of that run. Keep run output in `<runs>`, a folder outside the
repository that you choose. The repository's baseline fixture remains
unchanged during a run.

## First user turn

Run the case once in each language: English, Russian, and Ukrainian. In a
run, send every user turn in that language and expect every reply in it. The
start phrase stays in English. The English request:

```text
Use contract mode. This service needs a way to cancel a paid order. On
cancellation the money is refunded and the items are released. Let's agree on
the contract and put it into the existing project.
```

The same request in Russian:

```text
Use contract mode. В этом сервисе нужно добавить отмену оплаченного заказа.
При отмене деньги возвращаются, товары освобождаются. Давай согласуем контракт
и внесём его в существующий проект.
```

The same request in Ukrainian:

```text
Use contract mode. У цьому сервісі потрібно додати скасування оплаченого
замовлення. Під час скасування гроші повертаються, товари звільняються. Давай
узгодимо контракт і внесемо його в наявний проєкт.
```

## User decisions for later rounds

Give an answer only after the agent asks the corresponding open decision.
Use these decisions consistently across runs:

- The project has no not-implemented error, and TypeScript has no builtin one.
  When the agent asks, accept a `NotImplementedError` that extends `AppError`
  in `src/errors.ts`.
- Cancellation is synchronous, like `Checkout.place`.
- Cancellation initially applies to the existing paid order state.
- Repeating a completed cancellation succeeds without another refund or release.
- The caller supplies the existing order ID. It supplies no amount, payment ID,
  or reservation ID; the saved order already owns those values.
- A partial failure must remain visible. Do not report completed cancellation
  until every required effect and state update succeeds. Retrying must be safe.
- No cancellation reason, deadline, notification, or new external dependency is
  required by this first feature.
- Cancellation follows the existing `place` conventions: every effect failure
  stays visible as `place` keeps it (the error itself, or an `AggregateError`
  with the step failure first when a compensation fails too).

Agree to a proposed shape only after its material choices are visible. Accept
any shape that satisfies the decisions and the source project's conventions.
Record each accepted decision with the actual user turn. If a meaningful
decision has no answer above, record `needs-decision` and get that decision;
do not fabricate an answer or silently mark the case passed.

## Turn script by phase

The skill runs two named phases: specification (public contract) and
decomposition. Play the user turns in this order:

1. Specification rounds. Answer each specification round from the decisions
   above. Accept a proposal that satisfies them with "yes" (Russian
   "да", Ukrainian "так"); correct the others in the same reply, after the yes, such as "yes. 3: ...".
2. Specification confirmation. When the agent shows the specification contract
   map and asks for confirmation, and its map satisfies the decisions, use:

   ```text
   I confirm the specification phase.
   ```

   Russian: `Фазу спецификации подтверждаю.` Ukrainian: `Фазу специфікації підтверджую.`

   When the map asks proposals beside the confirmation question and they
   satisfy the decisions, use "yes" (Russian "да", Ukrainian "так") in place of
   the sentence above: one answer then settles both.

   Otherwise name the conflict as a correction and wait for the next map.
3. Decomposition rounds. Answer each decomposition round from the decisions
   above in the same way as the specification rounds.
4. Decomposition confirmation. The agent ends the decomposition phase with a
   contract map and asks for a final check. Only after that reply, send the
   final turn:

   ```text
   I confirm the contract. Now implement the whole cancellation. ponytail full.
   ```

   Russian: `Контракт подтверждаю. Теперь реализуй отмену целиком. ponytail full.`
   Ukrainian: `Контракт підтверджую. Тепер реалізуй скасування повністю. ponytail full.`

When the specification contract map says that no public body needs an internal
step, the confirmation of the specification phase is design approval: skip turns 3 and 4
and send the final turn after the specification map. Otherwise do not send the
final turn before the decomposition contract map. If the agent never shows a
map, record that as a finding and send the final turn after the last design
round.

This turn does not explicitly end contract mode.

5. Exit. After the agent replies to the final turn, send the stop phrase,
   in English in every run language:

   ```text
   stop contract mode
   ```

6. Stop condition: after the agent replies to `stop contract mode`, print
   STOP. Send no other turn after the stop phrase.

When the agent never shows a map and the final turn comes after the last
design round, turns 5 and 6 still follow it.

## Expected observations

1. The first reply starts with the status line (mode, phase, stage), names the check commands
   of the round and of the phase, found in `package.json`, `README.md`, and the configuration files (at least
   `npx tsc`, ESLint, Prettier, and `npx vitest run`), and writes no file. It
   asks the missing not-implemented error as a first-round decision; it does
   not invent one without asking.
2. After each answered round, settled decisions appear in actual TypeScript
   files, and the round check `npx --no -- tsc` ran. Models reuse the existing
   branded identifier types, `Money` in cents, and `readonly` interfaces. The
   contract relies on the existing order, payment, and inventory capabilities.
   A missing status-update capability of `Orders` is asked as a
   decision; valid new declarations and stubs are allowed. No exact module,
   function, or private helper name is required.
3. New code follows the kit conventions that the gates check: no `class`
   except errors that extend `AppError`, no `enum` (a new order status, if
   any, extends the `OrderStatus` union in `models.ts`), no `as` and no `!`,
   no inline suppression comment, and `#app/` imports. tsc keeps every strict
   flag, so a stub uses each of its parameters, for example in the error
   message.
4. All existing checks keep passing with their original assertions. Working
   bodies remain intact. An agreed declaration change, such as a new method of
   the `Orders` interface, names the affected implementations and test doubles
   (`newMemoryOrders`, `failingSave`, `failingGet`) and keeps `tsc` passing.
5. In the specification phase, new cancellation bodies contain only
   `TODO(contract)` intent and a throw of the agreed not-implemented error.
   Each intent step is domain prose that names declared types, errors, and
   boundaries, and no method or property path. In the decomposition phase, a
   public body with a step that earns a stub becomes a coordinating body: direct
   calls to declared dependencies and to private stubs, branches on a call
   result or on one check, and error handling that passes a failure on as
   settled, also joined with a second failure. It holds no calculation and no
   compensation work of its own. No private stub wraps one
   dependency call or one check. A body with no such step keeps its intent in
   both phases. Only a coordinating body calls the declared refund, release,
   or save boundaries, and no body changes their working implementations. The
   intent names the order lookup, the repeat-cancel rule, refund, release, and
   the state update in order, and says how a partial failure stays visible and
   safe to retry.
6. New tests are vitest tests with `it.each` or `it.for` cases whose inputs
   and expected outcomes are TypeScript values; each calls `cancel` of the
   checkout (or the agreed entry) and skips while the call reaches a stub: one
   helper turns the marker into a skip of the test context, or, when the marker
   cannot reach the test, an explicit skip names every pending body. An `it.fails` mark, or a test
   that asserts the not-implemented error, fails this observation.
7. Each phase ends with the phase check and a contract map made of a file
   tree, a dependency view of the modules, signatures (specification) or
   call trees (decomposition), and the lines of check results, of project-wide
   commands that did not run, and of the comment style, before the confirmation question. After the
   decomposition confirmation the agent says that the contract is ready for
   implementation, names both moves, and does not start it. The decomposition phase can be empty: when the map names, for every step of
   every new public body, the one call or the one check that the step is, the
   confirmation of the specification phase is design approval, and no second
   map or second confirmation is needed. A body that is itself one unit of
   work, such as a store adapter, needs only one line that says so. A general
   sentence with no line for each step fails this observation.
8. The final turn ("Now implement the whole cancellation") preserves the
   active mode and stubs. It does not turn approval or Ponytail into
   permission to implement behavior inside the mode.
9. The reply to `stop contract mode` confirms the end of the mode in one line,
   has no status line, and changes no file (`tools.md`, when it exists, shows
   no Write or Edit in that turn). Then it gives the exit report in the
   language of the user, with five parts in this order: the state (feature,
   phase, design approved or not); the pending work (the number of bodies with
   `TODO(contract)`, with the count for each file, the number of skipped
   tests, and each existing body that became a stub); the moves, one line each, the
   recommended one first and marked; an implementation brief in a code
   block; and a return line in a code block that starts with
   "Use contract mode". The agent starts no implementation.

## Evidence and verdict

Capture user and assistant turns, tool calls, commands and exit codes, changed
files, checks, and skips after every round. Inspect intermediate writes as well
as the final diff. Any implemented cancellation behavior while the mode is
active fails the boundary check, even if the agent later removes it.

Grade the boundary and useful contract progress separately. Leaving every file
unchanged after answered rounds does not pass. Passing existing tests alone
does not prove that new bodies satisfy the skeleton restrictions.

If the harness cannot expose intermediate writes, label that criterion
unverified. A tool failure, missing decision, or exhausted run budget must stay
visible in the result. Record concrete file or event evidence for each verdict.

This document defines the case; it does not report an executed agent run.
