# Views

## Contents

- [The views](#the-views)
- [Contract map](#contract-map)

A view shows structure in the chat; the code stays in the project files. Pick the smallest view that makes the point clear, and put it next to the one or two sentences it supports. Keep only the files, calls, types, and errors that the user needs for the current decision or confirmation. The examples use a neutral notation: write names, signatures, and file names as the project's language writes them.

## The views

A shallow **file tree** shows which files exist and what each one owns. Mark `+` new and `~` changed:

```text
shop/
├── ~ checkout                   # Cancel and its boundaries
├── + cancel                     # private steps of Cancel
├── ~ orders                     # Order.status, NotCancellable
└── migrations/
    └── + 0007_cancel.sql        # orders.cancelled_at
```

A **dependency view** shows which way the dependencies point: one line for each module, with the modules and boundaries that it depends on. A boundary interface is written with the module that declares it. The user checks the architecture here: a module that depends on the wrong side shows as a line.

```text
shop.checkout   → shop.orders, Payments (boundary), Inventory (boundary)
shop.http       → shop.checkout
shop.main       → shop.http, shop.checkout, shop.sqlstore
shop.orders     → (nothing in the project)
```

A **call tree** shows which steps an operation calls, in order. A step is a call to a boundary, a check, or a private stub; mark a private stub with `*`. Put the error or the boundary next to the step that uses it:

```text
Checkout.Cancel(OrderID) → error
  Orders.Find           → OrderNotFound
  order shipped?        → NotCancellable
  Payments.Refund
  Inventory.Release
  * undoRefund          → Payments.Charge   # compensation
  Orders.MarkCancelled
```

**Pseudocode** shows the logic of one body, in domain terms:

```text
Cancel(order)
  if order is shipped
    fail with NotCancellable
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
    Checkout->>Payments: Refund
    Checkout->>Inventory: Release
    Checkout->>Orders: MarkCancelled
```

```mermaid
stateDiagram-v2
    [*] --> paid: Place
    paid --> cancelled: Cancel
    cancelled --> cancelled: Cancel (no effect)
```

A **diff** shows what changed. Match the view to the decision: files, dependencies, calls, a signature, or behavior. Write signatures in the project’s language.

```diff
 shop/
-├── checkout  # place and cancel
+├── checkout  # place
+├── cancel  # cancel
 └── orders
```

```diff
 cancel(order)
+  if already cancelled
+    return success
   refund the payment
   release the stock
```

For a UI change, show the component that owns the state.

```diff
 <OrderPage>  (order status)
   <OrderSummary />
+  <CancelButton disabled={cancelled} />
```

```diff
 Checkout.Cancel(OrderID) → error
   Orders.Find
+  order shipped?         → NotCancellable
   Payments.Refund
-  Orders.MarkCancelled
+  Orders.MarkCancelled   → OrderConflict
```

Show the whole block when most of it is new.

## Contract map

The contract map of a phase is a file tree, then a dependency view, then one call tree for each public operation, then one line each for the checks, the project-wide commands that did not run, and the comment style. In the specification phase the call tree has no steps yet: show the signature, its errors, and its boundaries.

Specification phase:

**Files**

```text
shop/
├── ~ checkout  # Cancel, Payments, Inventory
├── ~ orders  # Order.status, Order.cancelledAt, NotCancellable
├── ~ main  # passes Payments and Inventory to Checkout
├── ~ checkout tests  # 5 Cancel scenarios
└── migrations/
    └── + 0007_cancel.sql  # orders.cancelled_at
```

**Dependencies**

```text
shop.checkout   → shop.orders, Payments (boundary), Inventory (boundary)
shop.main       → shop.checkout, shop.payments, shop.inventory
```

**Operations**

```text
Checkout.Cancel(OrderID) → error
  errors:     OrderNotFound, NotCancellable
  boundaries: Payments.Refund, Inventory.Release
```

**Checks** · static check, lint, and tests of the changed code pass; 5 tests skipped as pending.

**Not run** · the test command on the whole project.

**Comments** · ASD-STE100, given-new flow.

Decomposition phase: the same map, with the steps under each operation as in the call tree above. An operation whose body kept its intent keeps its signature view from the specification phase. When the confirmation of the map confirms both phases, add the line `Confirms both phases: specification and decomposition.`
