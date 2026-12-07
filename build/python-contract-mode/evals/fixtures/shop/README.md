# Local order service

This project is the working source project for the python-contract-mode
evaluations that change an order flow. It is a uv project with no runtime
dependency. All state stays in memory.

## Existing behavior

`Checkout.place` quotes catalog prices, reserves stock, charges the account,
and saves a paid order, in this order. The caller supplies an order ID and
product quantities. `Money` is an amount in euro cents. The catalog owns the
prices; the caller supplies no total.

An order keeps its payment ID and reservation ID for reconciliation. A saved
order ID raises `OrderExistsError` before any stock or payment effect.

A failed charge releases the stock reservation. A failed save refunds the
charge and releases the reservation. Every compensation runs, also when an
earlier one fails. When no compensation fails, the original exception leaves
`place`. When a compensation fails, an `ExceptionGroup` leaves `place` with the
original failure first and then each compensation failure.

`MemoryGateway` simulates one funded account. Its charge key is the order ID.
An identical charge retry returns the original payment ID. A different amount
raises `PaymentConflictError`. A refunded key raises `PaymentRefundedError` on a
later charge. Refund and reservation release are idempotent.

`MemoryOrders.save` creates records. It does not update existing records.
`Order` is a frozen dataclass. The only order status is `OrderStatus.PAID`.
There is no cancellation operation and no status update method yet.

The project has no not-implemented exception of its own.

## Team conventions

- Every annotation is complete, and the type checker runs on every change.
- Records are frozen dataclasses; identifiers are `NewType`s in `models.py`.
- Boundaries are `Protocol`s in the module that consumes them (`checkout.py`).
- Domain failures derive from `ShopError` in `errors.py`.
- No parameter and no dataclass field has a default value.

## Source map

| File | Responsibility |
| --- | --- |
| `src/shop/models.py` | Identifiers, money, items, order record, and status |
| `src/shop/errors.py` | Domain exceptions |
| `src/shop/catalog.py` | Catalog prices and checked quotes |
| `src/shop/inventory.py` | Atomic stock reservation and release |
| `src/shop/payment.py` | Local charge, decline, and refund state |
| `src/shop/orders.py` | Memory storage of paid orders |
| `src/shop/checkout.py` | Consumer protocols and the placement flow |
| `src/shop/demo.py` | Composition root: one purchase with the memory adapters |
| `tests/test_shop.py` | Executed checks of the existing behavior |

Module dependencies point one way: `models` and `errors` import nothing of the
project; `catalog`, `inventory`, `payment`, and `orders` import only `models`
and `errors`; `checkout` imports `catalog`, `models`, and `errors`; `demo`
imports every module.

## Checks

The development tools are in the `dev` dependency group of `pyproject.toml`.
From this folder, run:

```bash
uv run ty check
uv run ruff check
uv run ruff format --check
uv run pytest
uv run shop-demo
```

The demo starts with five books and a balance of 10000 cents. It buys two books
at 1200 cents each. Its output is:

```text
order=demo-order status=paid total_cents=2400 stock=3 balance_cents=7600
```

## Local scope

Use one `Checkout` instance per process with the supplied adapters. Placement
is serialized through the lock of that instance. The memory adapters have their
own locks. The fixture does not model several service instances, recovery after
a restart, a remote payment provider, or an HTTP transport. A failed
compensation stays visible as an exception and as residual local state; there
is no recovery worker.
