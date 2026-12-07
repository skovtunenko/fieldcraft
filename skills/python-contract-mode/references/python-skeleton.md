# Python skeleton patterns

Contents:

- [Choose the not-implemented exception](#choose-the-not-implemented-exception)
- [Write a stub](#write-a-stub)
- [Facade: write the intent in the public body](#facade-write-the-intent-in-the-public-body)
- [Internals: connect the public body to internal stubs](#internals-connect-the-public-body-to-internal-stubs)
- [Lint findings on a skeleton](#lint-findings-on-a-skeleton)
- [Composition root and other resources](#composition-root-and-other-resources)
- [Write test scenarios](#write-test-scenarios)

Use these patterns when writing bodies and tests. Adapt names and types to the project. The examples illustrate allowed structure, not a required architecture; fragments omit their imports. Tool names are examples: run the project's own commands.

## Choose the not-implemented exception

Every stub raises. A stub never returns a placeholder value, because a caller or a test would take the placeholder for a result.

1. Reuse the project's own not-implemented exception when one exists. Check how callers catch it and how tests recognize it.
2. Otherwise propose a subclass of the builtin in the project's or the feature's errors module, and create it only after consent. The builtin alone is no marker: abstract methods and generated base classes, such as a gRPC servicer, raise the builtin `NotImplementedError` for a different contract, so a test that skips on the builtin skips where it must fail.
3. If the user declines a new class, raise the builtin with a message that starts with `contract:` and names the stub, and match that prefix.

```py
class ContractNotImplementedError(NotImplementedError):
    """The implementation of this contract stub is pending."""
```

Raise it without a message and without parentheses; the traceback names the stub. The subclass is still a `NotImplementedError`: code with `except NotImplementedError` or `pytest.raises(NotImplementedError)` catches it, so treat that code as a caller that catches broadly.

## Write a stub

- Write the `TODO(contract):` block, then the raise; never `pass`, `...`, or a placeholder return. `...` is only the body of a `Protocol` method. Annotate every stub, `-> None` included: some checkers infer "never returns" for an unannotated function that only raises.
- A stub keeps its kind: a generator, an async generator, or a `@contextmanager` function raises, then holds an unreachable `yield`. Without the `yield` it is a different kind, and every caller breaks: an async generator becomes a coroutine, so `async for` over it fails in the type checker and with `TypeError` at run time; a generator or a context manager raises at the call instead of at the first item or at entry.
- Annotate a `@contextmanager` function as `Generator[T]`; checkers report `Iterator[T]` there as deprecated. Suppress only the unreachable-code finding on the `yield` line. This form passes ty, pyright strict, and mypy strict with and without `warn_unreachable`:

```py
@contextmanager
def reserved(inventory: Inventory, *, items: tuple[Item, ...]) -> Generator[ReservationId]:
    """Hold a reservation of items for the with-block."""
    # TODO(contract): reserve items with inventory.reserve; release them with
    # inventory.release when the block exits, also on error.
    raise ContractNotImplementedError
    yield  # type: ignore[unreachable, unused-ignore]  # keeps the context-manager kind
```

- Never stub code that runs at import or at construction: `__init__`, `__post_init__`, or module-level statements. A stub there stops every import or every test that builds the object. Validation that a value needs becomes a stub function that builds it.
- A comparison, a set, a log line, or a test report calls `__eq__`, `__hash__`, and `__repr__` without a visible call. Stub one only when the user decided that the type needs its own, and name in the round report the callers and tests that the stub stops.
- Avoid a `@property` stub. Its exception escapes `hasattr()` and `getattr(obj, name, default)`, which catch only `AttributeError`, so a serializer, an admin page, or a debugger that inspects the object fails. Declare a method; a property that the design requires is a decision.
- A transport adapter stub holds the intent, then the transport's not-implemented response: HTTP 501, for example `raise HTTPException(status_code=501, detail="contract: place_order")`; gRPC `context.abort(grpc.StatusCode.UNIMPLEMENTED, "contract: OrderService.Place")`, awaited in a `grpc.aio` handler; a CLI message on stderr that starts with `contract:`, then exit code 1 unless the project defines codes (2 means a usage error). A framework turns a raised exception into a server error (FastAPI answers 500). Do not declare the temporary 501 in the API definition. The `contract:` prefix separates the skeleton from a generated default, such as gRPC's `Method not implemented!`.
- A queue or stream consumer has no safe not-implemented response: by broker and configuration, a raising handler loses the message, redelivers it in a loop, or dead-letters it. Declare the handler as a stub with its intent, and write its subscription as intent at the composition root.

## Facade: write the intent in the public body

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
        #  1. Raise EmptyOrderError when request.items is empty or a quantity
        #     is not positive.
        #  2. Return the OrderId that request.key already placed, found with
        #     self._store.find; a repeated request has no new effect.
        #  3. Reserve request.items with self._inventory.reserve;
        #     OutOfStockError propagates, and nothing is reserved.
        #  4. Record the order with self._store.record under request.key.
        #  5. When step 4 raises StoreError, release the reservation with
        #     self._inventory.release, then raise the StoreError again. A
        #     release failure propagates with the StoreError as its context,
        #     and the stock stays reserved.
        #  6. Return the recorded OrderId.
        raise ContractNotImplementedError
```

The `Raises:` section declares the failures; the intent says when each one occurs and what state remains.

## Internals: connect the public body to internal stubs

The coordinating body replaces the intent in the same file. The constructor and the public docstring stay as in the facade.

```py
class OrderService:
    def place(self, request: PlaceRequest) -> OrderId:
        _validate(request)
        # Early return: a repeated request returns the order that it already placed.
        existing = self._placed(request)
        if existing is not None:
            return existing
        reservation = self._reserve(request)
        try:
            return self._record(request, reservation=reservation)
        except StoreError:
            # The compensation is visible in the flow; its work stays in the stub.
            self._release(reservation)
            raise

    def _placed(self, request: PlaceRequest) -> OrderId | None:
        # TODO(contract): find request.key with self._store.find; return the
        # OrderId that this key already placed, or None.
        raise ContractNotImplementedError

    def _reserve(self, request: PlaceRequest) -> ReservationId:
        # TODO(contract): reserve request.items with self._inventory.reserve;
        # OutOfStockError propagates, and nothing is reserved.
        raise ContractNotImplementedError

    def _record(self, request: PlaceRequest, *, reservation: ReservationId) -> OrderId:
        # TODO(contract): record the order with self._store.record under
        # request.key and return its OrderId; StoreError propagates, and no
        # order exists.
        raise ContractNotImplementedError

    def _release(self, reservation: ReservationId) -> None:
        # TODO(contract): release reservation with self._inventory.release; a
        # release failure propagates, and the stock stays reserved.
        raise ContractNotImplementedError


def _validate(request: PlaceRequest) -> None:
    # TODO(contract): raise EmptyOrderError when request.items is empty or a
    # quantity is not positive.
    raise ContractNotImplementedError
```

An exception raised in an `except` block carries the handled one as its context, so the compensation needs no code that joins two failures. A private stub needs no docstring; its intent states its behavior.

## Lint findings on a skeleton

A linter can report findings that exist only because a body is a stub, such as an unused parameter or a TODO comment. Suppress exactly the reported rules, and mark each suppression as a contract stub. In a new file where every body is a stub, use one file-level suppression, so that the reviewed declarations stay free of markers. In a file with working code, suppress on the line of the stub. Name the suppression in the round report, leave the project's lint configuration unchanged, and remove it with the stub.

Avoid other findings by the form of the intent: put text on the `TODO(contract):` line, and write steps as prose, because a linter can report a step written as code as commented-out code. For example, Ruff with all rules selected reports `ARG001`, `FIX002`, and `TD003` on this stub. In a file with working code the suppressions are on its lines; in a new skeleton file, one `# ruff: noqa: ARG001, FIX002, TD003 (contract stubs)` line replaces them:

```py
def price(sku: str) -> Money:  # noqa: ARG001 (contract stub)
    """Return the current price of sku in minor currency units."""
    # TODO(contract): read the price of sku from the price table.  # noqa: FIX002, TD003 (contract stub)
    raise ContractNotImplementedError
```

## Composition root and other resources

- In the composition root, write the construction of the feature's types, the passing of dependencies, and the registration of routes and handlers. The program imports and starts as before. Work at startup, such as a background loop, a connection to a new system, or a consumer subscription, is intent.
- Write in full the declarative files: schema migrations, protobuf, OpenAPI, and JSON Schema definitions, configuration keys, and code that the project's own command regenerates. When a framework generates the API definition from code, such as FastAPI from routes and models, the code is the contract.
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

The test holds no skip code. A small `conftest.py` hook turns the not-implemented exception from a fixture or the test into a skip that names the stub. An exception group, such as one from `asyncio.TaskGroup`, is a skip only when it holds nothing but stubs: a failure beside a stub stays a failure. For a declined class, match the builtin and the `contract:` prefix instead.

```py
import unittest
from collections.abc import Generator
from contextlib import contextmanager

import pytest

from orders.errors import ContractNotImplementedError


def _raiser(
    exc: ContractNotImplementedError | BaseExceptionGroup[ContractNotImplementedError],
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
    except ContractNotImplementedError as exc:
        # unittest.SkipTest is a skip under both pytest and unittest.
        raise unittest.SkipTest(f"contract stub: {_raiser(exc)}") from exc
    except BaseExceptionGroup as group:
        stubs, others = group.split(ContractNotImplementedError)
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
facade:    SKIPPED [5] .../_pytest/unittest.py:521: contract stub: OrderService.place
internals: SKIPPED [5] .../_pytest/unittest.py:521: contract stub: _validate
_validate implemented, cases unchanged:
           SKIPPED [4] .../_pytest/unittest.py:521: contract stub: OrderService._placed
           1 passed, 4 skipped in 0.01s
```

- `pytest.raises(EmptyOrderError)` does not catch the stub's exception, so that case skips. A legitimate builtin `NotImplementedError` still fails.
- The hook sees only an exception that reaches the test. When a caller catches exceptions broadly, a transport answers with its not-implemented response, or a coordinating body returns without reaching a stub (a loop over an empty stub result), give the case an explicit skip that names the pending bodies, and keep its real inputs and expected outcomes: `marks=pytest.mark.skip(reason="contract stub: OrderService.place")` in its `pytest.param`. In the internals phase, check each case again for this. An explicit skip also hides a failing assertion, so remove it together with the last stub that it names.
- A scenario for a pending data change holds an explicit skip that names the pending file, and it loads the change by its target name, so that the case needs no other edit when the file gets that name.
- A raising stub ends the test as a skip, so a later failure in that test stays hidden until the stub is implemented. The reason names the first stub that blocked the test, not every branch of the call chain.
- In a `unittest` project, put `skip_if_stub` in a test helper module and open it as the outer context of the pending call: `with skip_if_stub(), self.assertRaises(StoreError):`. Do the same in `setUp`, `tearDown`, and a registered cleanup that reaches a stub; the wrapper in the test method does not cover them.
- Do not use `xfail`. A strict `xfail` fails once the behavior is implemented, and a non-strict one reports an unexpected pass until someone removes the marker; either way the case does not run unchanged.

At design approval, keep the `TODO(contract)` intent, the stub raises, the explicit skips, and the hook; they mark the pending behavior. Keep the project's unrelated skips.
