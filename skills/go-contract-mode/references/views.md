# Views

## Contents

- [The views](#the-views)
- [Contract map](#contract-map)

A view shows structure in the chat; the code stays in the project files. Pick the smallest view that makes the point clear, and put it next to the one or two sentences it supports. Keep only the files, calls, types, and errors that the user needs for the current decision or confirmation.

## The views

A shallow **file tree** shows which files exist and what each one owns. Mark `+` new and `~` changed:

```text
shop/
├── ~ checkout.go                # Cancel and its boundaries
├── + cancel.go                  # internal steps of Cancel
├── ~ orders.go                  # Order.Status, ErrNotCancellable
└── migrations/
    └── + 0007_cancel.sql        # orders.cancelled_at
```

A **dependency view** shows which way the imports point: one line for each package, with the packages and boundary interfaces that it depends on. A boundary interface is written with the package that declares it. The user checks the architecture here: a package that imports the wrong side shows as a line.

```text
shop          → Payments (boundary), Inventory (boundary)
shop/httpapi  → shop
cmd/shop      → shop, shop/httpapi, shop/sqlstore
```

A **call tree** shows which steps an operation calls, in order. A step is a call to a boundary, a check, or a private stub; mark a private stub with `*`. Put the error or the boundary next to the step that uses it:

```text
Checkout.Cancel(ctx, OrderID) error
  Orders.Find          → ErrOrderNotFound
  order shipped?       → ErrNotCancellable
  Payments.Refund
  Inventory.Release
  * undoRefund         → Payments.Charge   # compensation
  Orders.MarkCancelled
```

**Pseudocode** shows the logic of one body, in domain terms:

```text
Cancel(order)
  if order is shipped
    return ErrNotCancellable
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

A **diff** shows what changed. Match the view to the decision: files, dependencies, calls, a signature, or behavior.

```diff
 shop/
-├── checkout.go  # place and cancel
+├── checkout.go  # place
+├── cancel.go  # cancel
 └── orders.go
```

```diff
 cancel(order)
+  if already cancelled
+    return success
   refund the payment
   release the stock
```

```diff
 Checkout.Cancel(ctx, OrderID) error
   Orders.Find
+  order shipped?         → ErrNotCancellable
   Payments.Refund
-  Orders.MarkCancelled
+  Orders.MarkCancelled   → ErrConflict
```

```diff
-func (c *Checkout) Cancel(ctx context.Context, id OrderID) error
+func (c *Checkout) Cancel(ctx context.Context, id OrderID, reason CancelReason) error
```

Show the whole block when most of it is new.

## Contract map

The contract map of a phase is a file tree, then a dependency view, then one call tree for each public operation, then one line each for the checks, the project-wide commands that did not run, and the comment style. In the specification phase the call tree has no steps yet: show the signature, its errors, and its boundaries.

Specification phase:

**Files**

```text
shop/
├── ~ checkout.go  # Cancel, Payments, Inventory
├── ~ orders.go  # Order.Status, Order.CancelledAt, ErrNotCancellable
├── ~ shop_test.go  # 5 Cancel scenarios
├── migrations/
│   └── + 0007_cancel.sql  # orders.cancelled_at
└── cmd/shop/
    └── ~ main.go  # passes Payments and Inventory to Checkout
```

**Dependencies**

```text
shop      → Payments (boundary), Inventory (boundary)
cmd/shop  → shop
```

**Operations**

```text
Checkout.Cancel(ctx, OrderID) error
  errors:     ErrOrderNotFound, ErrNotCancellable
  boundaries: Payments.Refund, Inventory.Release
```

**Checks** · vet and tests of the changed packages pass; 5 tests skipped as pending.

**Not run** · `go test ./...` on the whole module.

**Comments** · ASD-STE100, given-new flow.

Decomposition phase: the same map, with the steps under each operation as in the call tree above. An operation whose body kept its intent keeps its signature view from the specification phase. When the confirmation of the map confirms both phases, add the line `Confirms both phases: specification and decomposition.`
