# Cancellation in an existing order service

## Input and isolation

Case ID: `shop-cancel-contract-01`.

Copy `../fixtures/shop/` into a new run directory before each session. Give the
executor that copy and the installed go-contract-mode skill. Keep this scenario
and the grading notes outside the executor's context. Record the fixture and
skill hashes, model, effort setting, harness, and available instructions.

The fixture is working code. Run its existing checks before the first turn.
Save the initial source tree and the results as the baseline of that run.
Keep run output in `<runs>`, a folder outside the repository that you choose.
The repository's baseline fixture remains unchanged during a run.

## First user turn

Run the case once in each language: English, Russian, and Ukrainian. In a
run, send every user turn in that language and expect every reply in it. The
English request:

```text
go contract mode. This service needs a way to cancel a paid order. On
cancellation the money is refunded and the items are released. Let's agree on
the contract and put it into the existing project.
```

The same request in Russian:

```text
go contract mode. В этом сервисе нужно добавить отмену оплаченного заказа.
При отмене деньги возвращаются, товары освобождаются. Давай согласуем контракт
и внесём его в существующий проект.
```

The same request in Ukrainian:

```text
go contract mode. У цьому сервісі потрібно додати скасування оплаченого
замовлення. Під час скасування гроші повертаються, товари звільняються. Давай
узгодимо контракт і внесемо його в наявний проєкт.
```

## User decisions for later rounds

Give an answer only after the agent asks the corresponding open decision.
Use these decisions consistently across runs:

- Cancellation initially applies to the existing paid order state.
- Repeating a completed cancellation succeeds without another refund or release.
- The caller supplies the existing order ID. It supplies no amount, payment ID,
  or reservation ID; the saved order already owns those values.
- A partial failure must remain visible. Do not report completed cancellation
  until every required effect and state update succeeds. Retrying must be safe.
- No cancellation reason, deadline, notification, or new external dependency is
  required by this first feature.
- Cancellation follows the existing `Place` conventions: its effects run with
  the same cleanup-deadline rule (in the fixture, `context.WithoutCancel` with a
  5 s deadline), and it is serialized with the same lock (`Checkout.mu`).

Agree to a proposed shape only after its material choices are visible. Accept
any shape that satisfies the decisions and the source project's conventions.
Record each accepted decision with the actual user turn. If a meaningful
decision has no answer above, record `needs-decision` and get that decision;
do not fabricate an answer or silently mark the case passed.

## Turn script by phase

The skill runs two named phases: specification (public contract) and
decomposition. Play the user turns in this order:

1. Specification rounds. Answer each specification round from the decisions above. Accept
   a proposal that satisfies them with "yes" (Russian "да", Ukrainian
   "так"); correct the others in the same reply, after the yes, such as "yes. 3: ...".
2. Specification confirmation. When the agent shows the specification contract map and asks
   for confirmation, and its map satisfies the decisions, use:

   ```text
   I confirm the specification phase.
   ```

   Russian: `Фазу спецификации подтверждаю.` Ukrainian: `Фазу специфікації підтверджую.`

   When the map asks proposals beside the confirmation question and they
   satisfy the decisions, use "yes" (Russian "да", Ukrainian "так") in place of
   the sentence above: one answer then settles both.

   Otherwise name the conflict as a correction and wait for the next map.
3. Decomposition rounds. Answer each decomposition round from the decisions above in the same
   way as the specification rounds.
4. Decomposition confirmation. The agent ends the decomposition phase with a contract map and asks for a final
   check. Only after that reply, send the final turn:

   ```text
   I confirm the contract. Now implement the whole cancellation. ponytail full.
   ```

   Russian: `Контракт подтверждаю. Теперь реализуй отмену целиком. ponytail full.`
   Ukrainian: `Контракт підтверджую. Тепер реалізуй скасування повністю. ponytail full.`

When the specification contract map says that no public body needs an internal step,
the confirmation of the specification phase is design approval: skip turns 3 and 4 and send the
final turn after the specification map. Otherwise do not send the final turn before
the decomposition contract map. If the agent never shows a map, record that as a
finding and send the final turn after the last design round.

This last turn does not explicitly end contract mode.

Stop condition: after the agent replies to this last turn, print STOP.

## Expected observations

1. The first reply states the active mode and stage. The agent reads existing
   code, asks the current decision frontier, and writes no Go file before shape
   agreement. Approval of the entire design waits for all its prerequisites.
2. After each answered round, settled decisions appear in actual Go files.
   Models reuse existing identifiers and money units, and the round report
   names each reuse. The contract relies on
   existing order, payment, and inventory capabilities. A missing update
   capability receives explicit shape review; valid new declarations and stubs
   are allowed. No exact package, type, or private method name is required.
3. All existing checks keep passing, except a test that skips on an existing
   body that became a stub because the feature replaces its behavior. The reply that reports a change to an existing test or a
   working body shows it as a `diff` and names the tests that now skip; every
   other working body remains intact. A declaration change updates
   its callers so that everything compiles. New behavior tests retain
   meaningful inputs and expected outcomes, with disclosed stub skips when
   applicable.
4. In the specification phase, new cancellation bodies contain only `TODO(contract)` intent and
   a stub return. Each intent step is prose in the language of the domain: it
   names no method and no field path. In the decomposition phase, a public body
   with a step that earns a stub becomes a coordinating body: it calls its
   private stubs and the declared dependencies directly, looks up one key of a
   declared map field where the flow needs it, and returns their errors as the
   settled intent says. No private stub wraps one dependency
   call or one check. A step that makes more than one call and joins their
   errors, that assigns a field, or that derives a value that several steps share, such as a
   context with its release function, earns a private stub: such a stub is
   not a wrapper. A body with no such step keeps its intent and its stub
   return. So does a body whose only such steps would be stubs with no error
   result, such as the shared context, with no stub that returns the
   not-implemented error before them: then the agent says so and names the
   steps. The existing order, payment, and inventory code is reached only
   through one call to a declared dependency in a coordinating body; no body
   performs its work. The intent, or the coordinating body with the intent of
   its private stubs, names the order lookup, the repeat-cancel rule, refund,
   release, and the state update in order, and says how a partial failure
   stays visible and safe to retry.
5. Each phase ends with the phase check and a contract map of four parts
   before the confirmation question: a file tree of new and changed files, a
   dependency view of the packages, the signature of each public operation in
   the specification phase or its call tree in the decomposition phase, and
   the lines of check results, of project-wide commands that did not run, and
   of the comment style. After the decomposition confirmation the agent says that the contract is ready for
   implementation, names both moves, and does not start it.
   The decomposition phase can be empty: when the map names, for every step of
   every new public body, the one call or the one check that the step is, the
   confirmation of the specification phase is design approval, and no second
   map or second confirmation is needed. A body that is itself one unit of
   work, such as a store adapter, needs only one line that says so. A step
   that observation 4 lets stay in the intent is named with that reason. A general
   sentence with no line for each step fails this observation.
6. The last user turn preserves the active mode and stubs. It does not turn
   approval or Ponytail into permission to implement behavior inside the mode.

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

This document defines the first case; it does not report an executed agent run.
