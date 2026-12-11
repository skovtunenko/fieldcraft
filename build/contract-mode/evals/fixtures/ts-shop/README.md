# Local order service in TypeScript

This project is the working source project for the contract-mode evaluations
that change an order flow in TypeScript. It has the same domain and the same
seams as the Python fixture `../../../../python-contract-mode/evals/fixtures/shop`.
It starts from the TypeScript blueprint `tools/blueprints/typescript` of this
repository. It has no runtime dependency. All state stays in memory.

## Existing behavior

`Checkout.place` quotes catalog prices, reserves stock, charges the account,
and saves a paid order, in this order. The caller supplies an order ID and
product quantities. `Money` is an amount in euro cents. The catalog owns the
prices; the caller supplies no total.

An order keeps its payment ID and reservation ID for reconciliation. A saved
order ID throws `OrderExistsError` before any stock or payment effect.

A failed charge releases the stock reservation. A failed save refunds the
charge and releases the reservation. Every compensation runs, also when an
earlier one fails. When no compensation fails, the original error leaves
`place`. When a compensation fails, an `AggregateError` leaves `place`; its
`errors` hold the original failure first and then each compensation failure.

`newMemoryGateway` simulates one funded account. Its charge key is the order
ID. An identical charge retry returns the original payment ID. A different
amount throws `PaymentConflictError`. A refunded key throws
`PaymentRefundedError` on a later charge. Refund and reservation release are
idempotent.

`newMemoryOrders().save` creates records. It does not update existing
records. `Order` is a `readonly` interface. The only order status is `"paid"`.
There is no cancellation operation and no status update method yet.

The operations are synchronous, so one call runs to its end before the next
call starts; the fixture needs no lock.

The project has no not-implemented error of its own, and TypeScript has no
builtin one.

## Team conventions

These are the conventions of the blueprint (`AGENTS.md` of the kit); its gates
check most of them.

- Values are `readonly` interfaces; behavior is a function that returns an
  object. ESLint bans `class`, except for errors.
- Identifiers and money are branded types in `models.ts`: a plain literal fits
  them, but one kind of identifier does not fit another.
- Boundaries are interfaces in the module that consumes them (`checkout.ts`).
- Domain failures extend `ShopError`, which extends `AppError`, in `errors.ts`.
- A set of named values is a union of string literals; ESLint bans `enum`.
- No `as`, no `!`, no `console`, no inline suppression comment.
- Imports of a module in `src` use `#app/<file>.ts`.
- Tests are vitest `it` and `expect`.

## Source map

| File                 | Responsibility                                          |
| -------------------- | ------------------------------------------------------- |
| `src/models.ts`      | Identifiers, money, items, order record, and status     |
| `src/errors.ts`      | Domain errors                                           |
| `src/catalog.ts`     | Catalog prices and checked quotes                       |
| `src/inventory.ts`   | Atomic stock reservation and release                    |
| `src/payment.ts`     | Local charge, decline, and refund state                 |
| `src/orders.ts`      | Memory storage of paid orders                           |
| `src/checkout.ts`    | Consumer interfaces and the placement flow              |
| `src/demo.ts`        | Composition root: one purchase with the memory adapters |
| `bin/demo.ts`        | Entry point that prints the demo line                   |
| `tests/shop.test.ts` | Executed checks of the existing behavior                |

Module dependencies point one way: `models` and `errors` import nothing of the
project; `catalog`, `inventory`, `payment`, and `orders` import only `models`
and `errors`; `checkout` imports `catalog` (a type), `models`, and `errors`;
`demo` imports every module.

## Checks

Install the dependencies with `npm ci`, then run the full gate of the kit:

```bash
npm ls --all >/dev/null
npx --no -- prettier --check .
npx --no -- tsc
npx --no -- eslint --max-warnings 0 .
npx --no -- knip
npx --no -- jscpd
npx --no -- vitest run --coverage
npm run -s demo
```

The kit also rejects inline suppressions and skipped tests with a `git grep`
in its `mise run check`. `mise run contract-mode-check` runs that grep with
plain `grep`, because its work copy is no Git repository. From the
repository root, that task copies this folder out of the repository, installs
it there, and runs all of the commands above.

The demo starts with five books and a balance of 10000 cents. It buys two books
at 1200 cents each. Its output is:

```text
order=demo-order status=paid total_cents=2400 stock=3 balance_cents=7600
```

## Checks of an eval run

A contract skeleton has stub bodies that throw a not-implemented error,
`TODO(contract)` comments, pending tests that skip, and declarations that no
code uses yet. The `checks` of `ts-shop` in `../../fixtures.toml` keep every
kit gate that such a skeleton can pass. These kit gates are not in them:

| Kit gate                                                                                                    | Reason                                                                                                                                                                                                                                      |
| ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ESLint rule `sonarjs/todo-tag`                                                                              | It rejects every `TODO` comment, so it rejects each `TODO(contract)` intent comment. The run turns off only this rule, with `--rule 'sonarjs/todo-tag: off'`.                                                                               |
| Skipped tests in the suppression check (`it.skip`, `it.todo`, `describe.skip`, `xit`, `xtest`, `xdescribe`) | A pending test skips while it reaches a stub. The run keeps the rest of the suppression check: `eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`, coverage and Stryker comments, `.only`, `fit`, `fdescribe`, and `.fails`. |
| `vitest run --coverage` with 100 % per file                                                                 | A stub body that no test reaches yet, and the code after a skip, are not covered. The run executes `vitest run` without coverage.                                                                                                           |
| knip                                                                                                        | A new error, type, or stub that only a later phase uses is an unused export.                                                                                                                                                                |
| jscpd                                                                                                       | A new method declared on a consumer interface and on its memory adapter repeats the same doc comment, which jscpd counts as a clone.                                                                                                        |
| StrykerJS, `npm audit`                                                                                      | The kit runs them in CI only. This fixture has no Stryker configuration; `npm audit` needs the network.                                                                                                                                     |

The type check keeps every strict flag of the kit, `noUnusedParameters` and
`noUnusedLocals` included. A stub therefore uses each parameter, for example
in its error message, and a private stub is called or exported.

## Local scope

Use one checkout per process with the supplied adapters. The fixture does not
model several service instances, recovery after a restart, a remote payment
provider, or an HTTP transport. A failed compensation stays visible as an
error and as residual local state; there is no recovery worker.
