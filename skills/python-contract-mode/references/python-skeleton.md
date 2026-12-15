# Python skeleton patterns

## Contents

- [Choose the not-implemented exception](#choose-the-not-implemented-exception)
- [Write a stub](#write-a-stub)
- [Specification: write the intent in the public body](#specification-write-the-intent-in-the-public-body)
- [Decomposition: write the flow as code](#decomposition-write-the-flow-as-code)
- [Lint findings on a skeleton](#lint-findings-on-a-skeleton)
- [Composition root and other resources](#composition-root-and-other-resources)
- [Write test scenarios](#write-test-scenarios)

Use these patterns when writing bodies and tests. Adapt names and types to the project. The examples illustrate allowed structure, not a required architecture; fragments omit their imports. Tool names are examples: run the project's own commands.

## Choose the not-implemented exception

Every stub raises. A stub never returns a placeholder value, because a caller or a test would take the placeholder for a result.

1. Raise the builtin `NotImplementedError`, without a message and without parentheses; the traceback names the stub. It is the standard Python marker of a body that is not implemented yet: the language documents it for that use, and linters and type checkers treat a body that only raises it as a stub. Declare no subclass of it.
2. When the project has its own not-implemented exception, reuse it: search the project before you write the first stub, and check how callers catch it and how tests recognize it.
3. The user or the project's instructions for agents can name another marker; a marker named in the chat wins. When the marker changes, replace it in every stub of the contract and in the skip hook.

The builtin also marks other contracts: an abstract method, and a generated base class such as a gRPC servicer. A test that reaches one of them skips like a test that reaches a stub. The reason of each skip names the body that raised, so read the reasons in the phase check: a reason that names a body without a `TODO(contract)` marker is a defect of the code or of the test, not a pending scenario. Code with `except NotImplementedError` or `pytest.raises(NotImplementedError)` catches a stub: treat that code as a caller that catches broadly.

## Write a stub

- Write the `TODO(contract):` block, then the raise; never `pass`, `...`, or a placeholder return. `...` is only the body of a `Protocol` method. Annotate every stub, `-> None` included: some checkers infer "never returns" for an unannotated function that only raises.
- A stub keeps its kind: a generator, an async generator, or a `@contextmanager` function raises, then holds an unreachable `yield`. Without the `yield` it is a different kind, and every caller breaks: an async generator becomes a coroutine, so `async for` over it fails in the type checker and with `TypeError` at run time; a generator or a context manager raises at the call instead of at the first item or at entry.
- Annotate a `@contextmanager` function as `Generator[T]`; checkers report `Iterator[T]` there as deprecated. Suppress only the unreachable-code finding on the `yield` line. This form passes ty, pyright strict, and mypy strict with and without `warn_unreachable`:

```py
@contextmanager
def reserved(inventory: Inventory, *, items: tuple[Item, ...]) -> Generator[ReservationId]:
    """Hold a reservation of items for the with-block."""
    # TODO(contract): reserve the items in the Inventory; release them when
    # the block exits, also on error.
    raise NotImplementedError
    yield  # type: ignore[unreachable, unused-ignore]  # keeps the context-manager kind
```

- Never stub code that runs at import or at construction: `__init__`, `__post_init__`, or module-level statements. A stub there stops every import or every test that builds the object. Validation that a value needs becomes a stub function that builds it.
- A comparison, a set, a log line, or a test report calls `__eq__`, `__hash__`, and `__repr__` without a visible call. Stub one only when the user decided that the type needs its own, and name in the round report the callers and tests that the stub stops.
- Avoid a `@property` stub. Its exception escapes `hasattr()` and `getattr(obj, name, default)`, which catch only `AttributeError`, so a serializer, an admin page, or a debugger that inspects the object fails. Declare a method; a property that the design requires is a decision.
- A transport adapter stub holds the intent, then the transport's not-implemented response: HTTP 501, for example `raise HTTPException(status_code=501, detail="contract: place_order")`; gRPC `context.abort(grpc.StatusCode.UNIMPLEMENTED, "contract: OrderService.Place")`, awaited in a `grpc.aio` handler; a CLI message on stderr that starts with `contract:`, then exit code 1 unless the project defines codes (2 means a usage error); for a transport with no such status, such as GraphQL, an error in its own error form with the same prefix. An adapter body that calls a pending operation answers the same way: it catches the not-implemented exception and gives this response before it maps any other exception. A framework turns a raised exception into a server error (FastAPI answers 500). Do not declare the temporary 501 in the API definition. The `contract:` prefix separates the skeleton from a generated default, such as gRPC's `Method not implemented!`.
- A queue or stream consumer has no safe not-implemented response: by broker and configuration, a raising handler loses the message, redelivers it in a loop, or dead-letters it. Declare the handler as a stub with its intent, and write its subscription as intent at the composition root.

## Specification: write the intent in the public body

The types, the `Inventory` and `OrderStore` protocols, and the exceptions are agreed. The flow lives in one public body as ordered intent.

```py
class OrderService:
    def __init__(self, *, inventory: Inventory, store: OrderStore) -> None:
        self._inventory = inventory
        self._store = store

    def place(self, request: PlaceRequest) -> OrderId:
        """Reserve the requested items and record an order.

        Raises:
            EmptyOrderError: request.items is empty, or a quantity is not positive.
            OutOfStockError: the inventory cannot reserve the requested quantity.
            StoreError: the store cannot record the order; the reservation is
                released. When the release fails too, that failure is raised
                with the StoreError as its context, and the stock stays reserved.
        """
        # TODO(contract): place the order in these steps:
        #  1. Refuse a request without items, and a request with a quantity
        #     that is not positive: EmptyOrderError.
        #  2. A repeated request, which has the idempotency key of an order
        #     in the OrderStore, returns the ID of that order and has no new
        #     effect.
        #  3. Reserve the items in the Inventory; OutOfStockError propagates,
        #     and nothing is reserved.
        #  4. Record the order in the OrderStore under the idempotency key.
        #  5. When the record raises StoreError, release the reservation,
        #     then raise the StoreError again. A release failure propagates
        #     with the StoreError as its context, and the stock stays
        #     reserved.
        #  6. Return the ID of the recorded order.
        raise NotImplementedError
```

The `Raises:` section declares the failures; the intent says when each one occurs and what state remains. Each step says what happens in the words of the domain. It names only what the contract declares: the exceptions, and the boundaries `Inventory` and `OrderStore`. It names no method such as `self._store.find` and no attribute path such as `request.items`: the type checker checks no name in a comment, and the decomposition phase writes those calls as code.

## Decomposition: write the flow as code

A public body with a step that earns a stub becomes a coordinating body: the type checker now checks the order of the steps and the types that pass between them. A step that is one call to a declared dependency or one check is code. A step that earns a stub becomes a private stub with its own intent: here step 1, a rule of two conditions over every item, and step 5, the compensation. An outcome that the code does not show stays as one comment line. The constructor and the public docstring stay as in the specification-phase example.

```py
class OrderService:
    def place(self, request: PlaceRequest) -> OrderId:
        _validate(request)
        existing = self._store.find(request.key)
        if existing is not None:
            # A repeated request has no new effect.
            return existing
        # OutOfStockError propagates, and nothing is reserved.
        reservation = self._inventory.reserve(request.items)
        try:
            return self._store.record(request.key, reservation=reservation)
        except StoreError:
            self._release(reservation)
            raise

    def _release(self, reservation: ReservationId) -> None:
        # TODO(contract): release the reservation in the Inventory. A release
        # failure propagates with the StoreError as its context, and the stock
        # stays reserved.
        raise NotImplementedError


def _validate(request: PlaceRequest) -> None:
    # TODO(contract): refuse a request without items, and a request with a
    # quantity that is not positive: EmptyOrderError.
    raise NotImplementedError
```

`find`, `reserve`, and `record` get no private stub: each is one call, and a stub around it is a wrapper that adds a declaration and no decision. The body holds no calculation, no rule of more than one check, and no compensation work: each of these is a stub call.

`place` stays pending: every path through it reaches a stub or returns what the boundaries gave. A public body with no step that earns a stub keeps its intent in the decomposition phase, such as an adapter that implements `OrderStore` for a database, or an operation that is one call to the `OrderStore` and a return: code for it would be the finished operation.

An exception raised in an `except` block carries the handled one as its context, so the compensation needs no code that joins two failures. When the settled rule covers every failure of the step, the clause is `except Exception as failure:`, and the compensation stub can take `failure`. While the step in the `try` is a stub, that clause catches its not-implemented exception too, so the skip names the compensation stub. A private stub needs no docstring; its intent states its behavior.

## Lint findings on a skeleton

A linter can report findings that exist only because a body is a stub, such as a TODO comment or an unused parameter. Remove an unused-parameter finding without a suppression first: keep the name that the contract gives the parameter, and pass the parameter to the not-implemented exception. Ruff, for example, reports `ARG002` on a method whose body raises a project's own `NotImplementedYetError`, and `raise NotImplementedYetError(order_id)` removes the finding. For a finding that the code cannot remove, suppress exactly the reported rules, and mark each suppression as a contract stub. In a new file where every body is a stub, use one file-level suppression, so that the reviewed declarations stay free of markers. In a file with working code, suppress on the line of the stub. Name the suppression in the round report, leave the project's lint configuration unchanged, and remove it with the stub. When the project forbids suppressions, report the finding as a blocked check and name the rule.

Avoid other findings by the form of the intent: put text on the `TODO(contract):` line, and write steps as prose, because a linter can report a step written as code as commented-out code. For example, Ruff with all rules selected reports `FIX002` and `TD003` on this stub. It reports no unused parameter: Ruff takes a body that only raises the builtin `NotImplementedError` for a stub. In a file with working code the suppressions are on its lines; in a new skeleton file, one `# ruff: noqa: FIX002, TD003 (contract stubs)` line replaces them:

```py
def price(sku: str) -> Money:
    """Return the current price of sku in minor currency units."""
    # TODO(contract): read the current price of the SKU from the price table.  # noqa: FIX002, TD003 (contract stub)
    raise NotImplementedError
```

## Composition root and other resources

- In the composition root, write the construction of the feature's types, the passing of dependencies, and the registration of routes and handlers. The program imports and starts as before. Work at startup, such as a background loop, a connection to a new system, or a consumer subscription, is intent.
- Write in full the declarative files: schema migrations, protobuf, OpenAPI, and JSON Schema definitions, configuration keys with their agreed default values, and code that the project's own command regenerates. When a framework generates the API definition from code, such as FastAPI from routes and models, the code is the contract.
- A statement that changes data is behavior. A migration runner records what it applied, so it would record an intent-only file as applied, and the change would never run. Write the change as `TODO(contract):` intent in that file's comment syntax, in its own file that the runner does not load yet, for example with a suffix that the runner does not match (`.py.pending`, `.sql.pending`). Show its target name in the contract map. A schema statement that is valid only after that data change, such as a required column on a table that has rows, stays pending with it. When a project check then fails only because the change is pending, such as a check that models and migrations agree, do not change the check and do not write the change: report the check as blocked, and name the pending file.
- The implemented data change becomes the newest revision: a revision inserted below an applied head can never run. Alembic, for example, skips it without an error; Django stops with an inconsistent history. Run each resource's own check, such as a schema linter or a generator.

## Write test scenarios

Follow the project's test conventions first. When it has none, write parametrized pytest cases, a static protocol-conformance check under `TYPE_CHECKING` (no run-time cost), and complete test doubles (`MemoryInventory`, `MemoryStore`). Each case states every field. Assert the agreed absence of effects too: a case that checks only the exception passes an implementation that records before it fails. Read an effect and its absence from state that the effect changes: the fields of the double, its recorded calls, or the stored rows. A public read can filter the effect out, and a state check cannot fail when the dependency is idempotent. A final state also hides an effect that the call made and then undid, so "nothing is reserved" needs a count of the reservations made, not only the stock after the call. Leave a `TODO(contract)` line for a detail that no decision settled; do not invent domain rules.

```py
from dataclasses import dataclass
from typing import TYPE_CHECKING

import pytest

from orders.errors import EmptyOrderError, OutOfStockError, StoreError
from orders.models import IdempotencyKey, Item, Money, OrderId, PlaceRequest
from orders.ports import Inventory, OrderStore
from orders.service import OrderService
from tests.fakes import MemoryInventory, MemoryStore

if TYPE_CHECKING:
    _inventory: type[Inventory] = MemoryInventory
    _store: type[OrderStore] = MemoryStore

K1 = IdempotencyKey("k1")
REQUEST = PlaceRequest(key=K1, items=(Item(sku="book", quantity=2, price=Money(500)),))
ORDER_1, ORDER_9 = OrderId("order-1"), OrderId("order-9")


@dataclass(frozen=True, slots=True, kw_only=True)
class PlaceCase:
    stock: dict[str, int]  # stock by SKU before the call
    existing: dict[IdempotencyKey, OrderId]  # orders before the call
    fail_record: bool  # the store raises StoreError on record
    request: PlaceRequest
    want: OrderId | None  # the result when raises is None
    raises: type[Exception] | None
    want_orders: dict[IdempotencyKey, OrderId]  # orders after the call
    want_stock: dict[str, int]  # stock by SKU after the call
    want_reserved: int  # reservations made during the call, also one released again


CASES = [
    pytest.param(PlaceCase(
        stock={"book": 5}, existing={}, fail_record=False, request=PlaceRequest(key=K1, items=()),
        want=None, raises=EmptyOrderError, want_orders={}, want_stock={"book": 5}, want_reserved=0,
    ), id="empty order changes nothing"),
    pytest.param(PlaceCase(
        stock={"book": 1}, existing={}, fail_record=False, request=REQUEST,
        want=None, raises=OutOfStockError, want_orders={}, want_stock={"book": 1}, want_reserved=0,
    ), id="out of stock reserves nothing and records nothing"),
    pytest.param(PlaceCase(
        stock={"book": 5}, existing={}, fail_record=False, request=REQUEST,
        want=ORDER_1, raises=None, want_orders={K1: ORDER_1}, want_stock={"book": 3}, want_reserved=1,
    ), id="places the order"),
    pytest.param(PlaceCase(
        stock={"book": 5}, existing={K1: ORDER_9}, fail_record=False, request=REQUEST,
        want=ORDER_9, raises=None, want_orders={K1: ORDER_9}, want_stock={"book": 5}, want_reserved=0,
    ), id="repeated request returns the placed order and reserves nothing"),
    pytest.param(PlaceCase(
        stock={"book": 5}, existing={}, fail_record=True, request=REQUEST,
        want=None, raises=StoreError, want_orders={}, want_stock={"book": 5}, want_reserved=1,
    ), id="record failure releases the reservation"),
]


@pytest.mark.parametrize("case", CASES)
def test_place(case: PlaceCase) -> None:
    inventory = MemoryInventory(stock=dict(case.stock))
    store = MemoryStore(orders=dict(case.existing), fail_record=case.fail_record)
    service = OrderService(inventory=inventory, store=store)
    if case.raises is None:
        assert service.place(case.request) == case.want
    else:
        with pytest.raises(case.raises):
            service.place(case.request)
    assert store.orders == case.want_orders
    assert inventory.stock == case.want_stock
    assert inventory.reservations_made == case.want_reserved
```

The test holds no skip code. A small `conftest.py` hook turns the not-implemented exception from a fixture or the test into a skip that names the stub. An exception group, such as one from `asyncio.TaskGroup`, is a skip only when it holds nothing but stubs: a failure beside a stub stays a failure. For a project's own not-implemented exception, match that class instead.

```py
import unittest
from collections.abc import Generator
from contextlib import contextmanager

import pytest


def _raiser(
    exc: NotImplementedError | BaseExceptionGroup[NotImplementedError],
) -> str:
    """Name the function that raised exc, or the first exception in a group."""
    while isinstance(exc, BaseExceptionGroup):
        exc = exc.exceptions[0]
    tb = exc.__traceback__
    while tb is not None and tb.tb_next is not None:
        tb = tb.tb_next
    return tb.tb_frame.f_code.co_qualname if tb is not None else "unknown"


@contextmanager
def skip_if_stub() -> Generator[None]:
    """Turn a contract stub raised in the block into a skip that names the stub."""
    try:
        yield
    except NotImplementedError as exc:
        # unittest.SkipTest is a skip under both pytest and unittest.
        raise unittest.SkipTest(f"contract stub: {_raiser(exc)}") from exc
    except BaseExceptionGroup as group:
        stubs, others = group.split(NotImplementedError)
        if stubs is None or others is not None:
            raise  # a failure beside a stub stays a failure
        raise unittest.SkipTest(f"contract stub: {_raiser(stubs)}") from group


@pytest.hookimpl(wrapper=True)
def pytest_runtest_setup() -> Generator[None]:
    with skip_if_stub():
        yield


@pytest.hookimpl(wrapper=True)
def pytest_runtest_call() -> Generator[None]:
    with skip_if_stub():
        yield


@pytest.hookimpl(wrapper=True)
def pytest_runtest_teardown() -> Generator[None]:
    with skip_if_stub():
        yield
```

`pytest -rs` on the same cases (path shortened):

```text
specification: SKIPPED [5] .../_pytest/unittest.py:521: contract stub: OrderService.place
decomposition: SKIPPED [5] .../_pytest/unittest.py:521: contract stub: _validate
_validate implemented, cases unchanged:
               SKIPPED [1] .../_pytest/unittest.py:521: contract stub: OrderService._release
               4 passed, 1 skipped in 0.01s
```

- `pytest.raises(EmptyOrderError)` does not catch the stub's exception, so that case skips. A builtin `NotImplementedError` of another contract, such as an abstract method, skips too, and its reason names a body that is no stub: treat that skip as a failure.
- In the decomposition phase a case whose path reaches no stub runs, and it must pass: the coordinating body is real code.
- The hook sees only an exception that reaches the test. When a caller catches exceptions broadly, a transport answers with its not-implemented response, or a coordinating body returns without reaching a stub (a loop over an empty stub result), give the case an explicit skip that names the pending bodies: follow the call path of the case through every object that the test builds, such as the stubs of `MemoryStore` under `NoteService(MemoryStore())`, and name each stub on it. Keep its real inputs and expected outcomes: `marks=pytest.mark.skip(reason="contract stub: OrderService.place")` in its `pytest.param`. In the decomposition phase, check each case again for this. An explicit skip also hides a failing assertion, so remove it together with the last stub that it names.
- A scenario for a pending data change holds an explicit skip that names the pending file, and it loads the change by its target name, so that the case needs no other edit when the file gets that name.
- A raising stub ends the test as a skip, so a later failure in that test stays hidden until the stub is implemented. The reason names the first stub that blocked the test, not every branch of the call chain.
- In a `unittest` project, put `skip_if_stub` in a test helper module and open it as the outer context of the pending call: `with skip_if_stub(), self.assertRaises(StoreError):`. Do the same in `setUp`, `tearDown`, and a registered cleanup that reaches a stub; the wrapper in the test method does not cover them.
- Do not use `xfail`. A strict `xfail` fails once the behavior is implemented, and a non-strict one reports an unexpected pass until someone removes the marker; either way the case does not run unchanged.

At design approval, keep the `TODO(contract)` intent, the stub raises, the explicit skips, and the hook; they mark the pending behavior. Keep the project's unrelated skips.
