# Views

## Contents

- [The views](#the-views)
- [Contract map](#contract-map)

A view shows structure in the chat; the code stays in the project files. Pick the smallest view that makes the point clear, and put it next to the one or two sentences it supports. Keep only the files, calls, types, and exceptions that the user needs for the current decision or confirmation.

## The views

A shallow **file tree** shows which files exist and what each one owns. Mark `+` new and `~` changed:

```text
shop/
├── ~ checkout.py                # Checkout.cancel and its boundaries
├── + _cancel.py                 # internal steps of cancel
├── ~ orders.py                  # Order.status, NotCancellableError
└── migrations/
    └── + 0007_cancel.sql        # orders.cancelled_at
```

A **dependency view** shows which way the dependencies point: one line for each module, with the modules and boundaries that it imports or receives. A boundary protocol is written with the module that declares it. The user checks the architecture here: a module that depends on the wrong side shows as a line.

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
  * _undo_refund        → Payments.charge   # compensation
  Orders.mark_cancelled
```

**Pseudocode** shows the logic of one body, in domain terms:

```text
cancel(order)
  if order is shipped
    raise NotCancellableError
  refund the payment
  release the stock
  mark the order cancelled
```

A **Mermaid diagram** shows what a tree cannot. Use a sequence diagram when three or more participants exchange calls and their order matters. Use a state diagram when the decision is about the states of a model and the allowed transitions. For one caller and its steps, the call tree is smaller.

```mermaid
sequenceDiagram
    participant Checkout
    participant Payments
    participant Inventory
    participant Orders
    Checkout->>Payments: refund
    Checkout->>Inventory: release
    Checkout->>Orders: mark_cancelled
```

```mermaid
stateDiagram-v2
    [*] --> paid: place
    paid --> cancelled: cancel
    cancelled --> cancelled: cancel (no effect)
```

A **diff** shows what changed. Match the view to the decision: files, dependencies, calls, a signature, or behavior.

```diff
 shop/
-├── checkout.py  # place and cancel
+├── checkout.py  # place
+├── _cancel.py  # cancel
 └── orders.py
```

```diff
 cancel(order)
+  if already cancelled
+    return success
   refund the payment
   release the stock
```

```diff
 Checkout.cancel(order_id) -> None
   Orders.find
+  order shipped?          → NotCancellableError
   Payments.refund
-  Orders.mark_cancelled
+  Orders.mark_cancelled   → OrderConflictError
```

```diff
-def cancel(self, order_id: OrderId) -> None:
+def cancel(self, order_id: OrderId, *, reason: CancelReason) -> None:
```

Show the whole block when most of it is new.

## Contract map

The contract map of a phase is a file tree, then a dependency view, then one call tree for each public operation, then one line each for the checks, the project-wide commands that did not run, and the comment style. In the specification phase the call tree has no steps yet: show the signature, its exceptions, and its boundaries.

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
└── ~ test_checkout.py  # 5 cancel scenarios
```

**Dependencies**

```text
shop.checkout   → shop.orders, Payments (protocol), Inventory (protocol)
shop.__main__   → shop.checkout, shop.payments, shop.inventory
```

**Operations**

```text
Checkout.cancel(order_id) -> None
  raises:     OrderNotFoundError, NotCancellableError
  boundaries: Payments.refund, Inventory.release
```

**Checks** · type check, lint, and tests of the changed files pass; 5 tests skipped as pending.

**Not run** · the test command on the whole project.

**Comments** · ASD-STE100, given-new flow.

Decomposition phase: the same map, with the steps under each operation as in the call tree above. An operation whose body kept its intent keeps its signature view from the specification phase. When the confirmation of the map confirms both phases, add the line `Confirms both phases: specification and decomposition.`
