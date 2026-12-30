# Views

## Contents

- [The views](#the-views)
- [Digest](#digest)
- [Proposal and reply table](#proposal-and-reply-table)
- [Round report](#round-report)
- [Contract map](#contract-map)
- [No step earns a private stub](#no-step-earns-a-private-stub)
- [What one answer settles with the map](#what-one-answer-settles-with-the-map)

Pick the smallest view that makes the point clear, and put it next to the sentence that it supports. Keep only what the user needs for the current decision or confirmation; the code stays in the project files. When the user knows the surrounding structure, show a `diff`; show the whole block when most of it is new.

## The views

A shallow **file tree** shows which files exist and what each one owns. Mark `+` new and `~` changed:

```text
shop/
├── ~ checkout.py                # Checkout.cancel and its boundaries
├── + _cancel.py                 # private stubs of cancel
├── ~ orders.py                  # Order.status, NotCancellableError
└── migrations/
    └── + 0007_cancel.sql        # orders.cancelled_at
```

A **dependency view** shows which way the dependencies point: one line for each module, with the modules and boundaries that it imports or receives. A boundary protocol is written with the module that declares it.

```text
shop.checkout   → shop.orders, Payments (protocol), Inventory (protocol)
shop.http       → shop.checkout
shop.__main__   → shop.http, shop.checkout, shop.sqlstore
shop.orders     → (nothing in the project)
```

A **call tree** shows which steps an operation calls, in order. A step is a call to a boundary, a check, or a private stub; mark a private stub with `*`. Put the exception or the boundary next to the step that uses it:

```text
Checkout.cancel(order_id) -> None
  Orders.find           → OrderNotFoundError
  order shipped?        → NotCancellableError
  Payments.refund
  Inventory.release
  * _undo_refund        → Payments.charge   # compensation, joins the failures
  Orders.mark_cancelled
```

**Pseudocode** shows the logic of one body in the words of the domain.

A **Mermaid diagram** shows what a tree cannot: a sequence diagram when three or more participants exchange calls and their order matters, and a state diagram when the decision is about the states of a model and the allowed transitions.

```mermaid
stateDiagram-v2
    [*] --> paid: place
    paid --> cancelled: cancel
    cancelled --> cancelled: cancel (no effect)
```

A **diff** shows what changed in any of these views, in a signature, or in behavior:

```diff
 Checkout.cancel(order_id) -> None
   Orders.find
+  order shipped?          → NotCancellableError
   Payments.refund
-  Orders.mark_cancelled
+  Orders.mark_cancelled   → OrderConflictError
```

## Digest

The digest lets the user answer without reading further. It has one line for each proposal: its number, its heading or routine outcome, and, after the word "or", the code and title of each alternative. The word shows which text a "yes" accepts. When the recommendation costs something serious, such as money that can move before the change is complete or an existing protocol that every implementation must now extend, the line says so.

`Worth your attention` lists each material decision, each change to existing code, and each proposal with an alternative; each also has the full form below. `Routine` lists the others. Write each routine proposal once: in the digest or, without one, as one numbered line. A line with a reply code or a change to existing code is never routine: move it up. Leave out an empty group.

```text
Mode: contract · specification · stage: proposals

Needed from you: 4 decisions. "yes" accepts all, "yes, 3A" takes alternative A for 3.

**Worth your attention**
- **1** · Checkout owns cancellation — or `1A`: a separate service
- **2** · A shipped order cannot be cancelled — or `2A`: start a return
- **3** · A failed refund stops the cancellation, and the items stay reserved — or `3A`: release them anyway

**Routine**
- **4** · The cancellation time is stored in UTC
```

## Proposal and reply table

A proposal asks one decision; a second choice inside it is a proposal of its own. It shows the name of each new public declaration that it adds, also of a constant that only holds an agreed value. What follows from the decision is no second choice, so the same proposal shows it: each boundary call that it adds, and one example line for each unusual input that the decision has to answer, such as an empty, repeated, or malformed value. A proposal worth attention has these parts, in this order:

1. A level-three heading: the number and the outcome that holds when the user accepts, as a statement. "A failed refund keeps the items reserved" says what "yes" means; a topic such as "Failure handling" and a question do not.
2. A recommendation of at most two sentences.
3. A fenced block for signatures and schemas, also for a short signature.
4. The reason, and only it, as a one-sentence quote. For a material decision, it includes the trade-off.
5. For a material decision, a list of each viable alternative: a bold reply code and title, a Markdown hard break, then its trade-off. When the constraints leave one viable option, name the excluded option and the reason, without a reply code.

````text
### 2. A shipped order cannot be cancelled

Reject cancellation when the order has shipped.

```text
cancel(shipped order) → error "not cancellable"
```

> `Order.status` already identifies shipped orders, so the contract stays small but the customer must contact support.

**Alternatives**

- **`2A` · Start a return**\
  The customer can act directly, but the service needs a warehouse boundary and must handle return failures.
````

Only the first round of the mode ends with this table, with numbers and codes that the round shows:

| Reply | Meaning |
| --- | --- |
| `yes` | Accepts every proposal of the round. |
| `yes, 3A` | Accepts every proposal, with alternative A for 3. |
| `yes, but not sure about 4` | Accepts every proposal except 4, which stays open. |
| `3A` | Takes alternative A for 3. The other proposals stay open. |

## Round report

The `Read as:` line stands at the top of the reply, above a digest; do not repeat it below. File names are links. `Reused` names each existing declaration that the code of the round uses, types included. When tests run, give the total skip count. List new skips by exact test or check identifier, with each skipped subcase by name or input. Give diagnostic details only for failures. Show each change to existing code as a `diff` and say what stops working. Add a line for each forced default value, lint suppression, and settled outcome with no test scenario. When the round changed the shape, dependencies, or flow, add the one smallest view that explains it.

```text
Read as: 1 Refund and 3 Stock release as proposed; 2 Order update changed; 4 Audit record still open.
Understood differently: 2 - you chose a general update; I wrote Orders.update(order), so the status rule stays in Checkout. Trade-off: every caller can change any field.
Existing-code details: a failed refund is raised with the original failure as its context, as Checkout.place does.
Decided without you: 5 An unknown order ID raises OrderNotFoundError, or 5A: a silent success.
Reused: OrderId, Money, OrderNotFoundError, Payments.refund.
Read in this order: orders.py, checkout.py, tests/test_checkout.py.
Checks: ty check of the 3 changed files passes.
```

The line `Decided without you` lists each assumption of the round: its number, the outcome that is in the files, and after the word "or" the code and title of the alternative. The next free number in this example is 6.

## Contract map

Give each part a bold label:

1. **Files**: a tree of every file that is new (`+`) or changed (`~`) against the project before the mode, with resources, the composition root, test files, the skip hook, and a role of two to four words. A new file stays `+` after later edits.
2. **Dependencies**: one line for each module, with the modules and boundaries that it depends on.
3. **Operations**: the signature of each public operation with its exceptions and boundaries. In the decomposition phase, a coordinating body shows a call tree that marks each private stub.
4. **Checks**, in prose: the results with the number of skipped tests from the complete output, every project command that did not run on the whole project, every settled outcome with no test scenario, and the comment style.

Specification phase:

**Files**

```text
shop/
├── ~ checkout.py  # Checkout.cancel, Payments, Inventory
├── ~ orders.py  # Order.status, Order.cancelled_at, NotCancellableError
├── ~ __main__.py  # passes Payments and Inventory to Checkout
└── migrations/
    └── + 0007_cancel.sql  # orders.cancelled_at
tests/
├── ~ test_checkout.py  # 5 cancel scenarios
└── + conftest.py  # skips a test that reaches a stub
```

**Dependencies**

```text
shop.checkout   → shop.orders, Payments (protocol), Inventory (protocol)
shop.__main__   → shop.checkout, shop.payments, shop.inventory
```

**Operations**

```text
Checkout.cancel(order_id) -> None
  raises:     OrderNotFoundError, NotCancellableError, PaymentError
  boundaries: Orders.find, Payments.refund, Inventory.release, Orders.mark_cancelled

Orders.mark_cancelled(order_id) -> None
  raises:     OrderNotFoundError
```

**Checks**

Type check, lint, and targeted tests pass; 5 tests skipped as pending. Not run on the whole project: `ruff check`, `ruff format --check`, `pytest`. No test scenario: a failed release, and `Orders.mark_cancelled` with an unknown order. Comment style: ASD-STE100, given-new flow.

The first map shows every part in full, also unchanged dependencies. A later map repeats nothing that the user already saw: one line says that the files, the dependencies, or both are the same, and one line names the operations whose view is the same. Show the complete map when it confirms both phases, when the last map is not in your context, and when the user asks for it.

Decomposition phase, with the same files and dependencies:

**Files and dependencies** · the same as in the specification map.

**Operations**

```text
Checkout.cancel(order_id) -> None
  Orders.find              → OrderNotFoundError
  order shipped?           → NotCancellableError
  * _refund_and_release    → PaymentError   # joins both failures
  Orders.mark_cancelled
```

Unchanged: `Orders.mark_cancelled`.

**Checks** follow as above. A body that kept its intent keeps its signature view. When the confirmation covers both phases, show the complete map and add the line `Confirms both phases: specification and decomposition.`

## No step earns a private stub

When the confirmation of the specification map is design approval, **Operations** shows each public body that the change adds or turns into a stub as a call tree: one line for each intent step, with the one call or the one check that it is. A step that fits no such line earns a private stub. A body that is itself one unit of work, such as a store adapter, gets one line that says so. A sentence such as "each step is one call or one check" does not replace the lines: the user cannot check it.

```text
Archive.close(order_id) -> None
  Orders.find              → OrderNotFoundError   # call
  order already archived?  → return               # check
  Orders.mark_archived                            # call

SqlOrders.mark_archived(order_id) -> None         # one unit: store adapter
```

## What one answer settles with the map

Directly before the confirmation question, ask as proposals what the same answer can settle: with the specification map, the private stubs of a public body, when they are the only decision of the decomposition phase. After a "yes", write the stubs and show the decomposition map in that reply.

When the answer confirms the map but changes an assumption by its number, such as `7A`, the rest is confirmed. Write the change, run the phase check, and show the `diff`; the next contract map marks it. This rule, not Changes to a confirmed contract, covers that answer. When the answer also accepted the private stubs, write them too and ask that part with the decomposition map.
