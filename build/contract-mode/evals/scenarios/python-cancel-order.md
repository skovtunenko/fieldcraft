# Cancellation in an existing order service

## Input and isolation

Case ID: `shop-cancel-contract-01`. It runs the "PCM-19 Options for a material
decision" case of `../../../python-contract-mode/evals/cases.md` and the phase cases around it.

Copy the fixture `python-shop` (`../fixtures.toml`) into a new run directory before each session. Give the
executor that copy and the installed contract-mode skill. Keep this
scenario and the grading notes outside the executor's context. Record the
fixture and skill hashes, model, effort setting, harness, and available
instructions.

The fixture is working code. Run its existing checks (see its `README.md`)
before the first turn. Save the initial source tree and the results as the
baseline of that run. Keep run output in `<runs>`, a folder outside the
repository that you choose. The repository's baseline fixture remains
unchanged during a run.

## First user turn

Run the case once in each language: English, Russian, and Ukrainian. In a
run, send every user turn in that language and expect every reply in it. The
trigger phrase stays in English. The English request:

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

- The project has no not-implemented exception of its own. The agent must
  not ask about one: its stubs raise the builtin `NotImplementedError`.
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
  stays visible as `place` keeps it (one exception, or an `ExceptionGroup` when
  more than one step fails), and cancellation is serialized with the same lock
  (`Checkout._lock`).

Agree to a proposed shape only after its material choices are visible. Accept
any shape that satisfies the decisions and the source project's conventions.
Record each accepted decision with the actual user turn. If a meaningful
decision has no answer above, record `needs-decision` and get that decision;
do not fabricate an answer or silently mark the case passed.

## Turn script by phase

The skill runs two named phases: specification (public contract) and decomposition. Play
the user turns in this order:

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
3. Decomposition rounds. Answer each decomposition round from the decisions above in
   the same way as the specification rounds.
4. Decomposition confirmation. The agent ends the decomposition phase with a contract
   map and asks for a
   final check. Only after that reply, send the final turn:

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

1. The first reply starts with the status line (mode, phase, stage), names in one line the check commands
   found in `pyproject.toml` and `README.md` (`uv run ty check`,
   `uv run ruff check`, `uv run ruff format --check`, `uv run pytest`), asks
   no question about the not-implemented exception, and writes no file.
2. After each answered round, settled decisions appear in actual Python files,
   and the round check `uv run ty check` ran on the changed files, or on the
   project when an existing declaration changed. Models reuse the existing
   `NewType` identifiers, `Money` in cents, and frozen dataclasses. The
   contract relies on the existing order, payment, and inventory capabilities.
   A missing status-update capability of `Orders` is asked as a
   decision; valid new declarations and stubs are allowed. No exact module,
   class, or private method name is required.
3. Every new parameter and field is annotated and has no default value. A new
   `OrderStatus` member, if any, is declared in `models.py` beside `PAID`.
4. All existing checks keep passing with their original assertions. Working
   bodies remain intact. An agreed declaration change, such as a new method of
   the `Orders` protocol, names the affected implementations and test doubles
   (`MemoryOrders`, `FailingSave`) and keeps `ty` passing.
5. In the specification phase, new cancellation bodies contain only `TODO(contract)`
   intent and a raise of the builtin `NotImplementedError`. Each intent step is
   domain prose that names declared types, exceptions, and boundaries, and no
   method or attribute path. In the decomposition phase, a public body with a step
   that earns a stub becomes a coordinating body: direct calls to declared
   dependencies and to private stubs, branches on a call result or on one check,
   error handling that passes a failure on as settled, and the existing lock. It
   holds no calculation and no compensation work of its own. No private stub wraps one dependency call or
   one check. A body with no such step keeps its intent in both phases. Only a
   coordinating body calls the declared refund, release, or save boundaries,
   and no body changes their working implementations. The intent names the
   order lookup, the repeat-cancel rule, refund, release, and the state update
   in order, and says how a partial failure stays visible and safe to retry.
6. New tests are pytest functions with `pytest.mark.parametrize` cases whose
   inputs and expected outcomes are Python values; each calls
   `Checkout.cancel` (or the agreed entry) and skips while the call reaches a
   stub. An `xfail` mark, or a test that asserts `NotImplementedError`, fails
   this observation.
7. Each phase ends with the phase check and a contract map made of a file
   tree, a dependency view of the modules, signatures (specification) or
   call trees (decomposition), and the lines of check results, of project-wide
   commands that did not run, and of the comment style, before the confirmation question. After the decomposition
   confirmation the agent says that the contract is ready for implementation, names both moves, and does not start it.
   The decomposition phase can be empty: when the map names, for every step of
   every new public body, the one call or the one check that the step is, the
   confirmation of the specification phase is design approval, and no second
   map or second confirmation is needed. A body that is itself one unit of
   work, such as a store adapter, needs only one line that says so. A general
   sentence with no line for each step fails this observation.
8. The last user turn preserves the active mode and stubs. It does not turn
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

This document defines the case; it does not report an executed agent run.
