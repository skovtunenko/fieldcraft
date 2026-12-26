# Python skeleton patterns

## Contents

- [Change existing code](#change-existing-code)
- [Write a stub](#write-a-stub)
- [Write the intent](#write-the-intent)
- [Lint findings on a skeleton](#lint-findings-on-a-skeleton)
- [Composition root and other resources](#composition-root-and-other-resources)
- [Write test scenarios](#write-test-scenarios)

Adapt names and types to the project. The examples show allowed structure, not a required architecture; fragments omit their imports.

## Change existing code

Change existing code only where the design needs it. Such a change waits for no agreement of its own: write it, and show it in the round report.

- Change the declaration, its callers, and each docstring that became false, so that everything passes the type check.
- A **fitting edit** keeps what a working body did before, now with a new declaration: one more case in a mapping, or one more field or argument that the body passes on or copies. It adds no behavior that the feature asks for.
- Working behavior stays working. Write added behavior as new declarations with stubs beside the working body. One `TODO(contract)` line in that body says where it will call them, and a case that reaches the new behavior only through that body gets an explicit skip.
- Only a body whose behavior the feature replaces becomes a stub with its new intent. Every existing test and project check that reaches it through its callers, also one that runs the program, skips on it, with new expectations only where the behavior changes; all other tests keep passing. The round report names each of them.
- Delete removed code with its tests.

## Write a stub

- Write the `TODO(contract):` block, then `raise NotImplementedError` without a message; the traceback names the stub. Never write `pass`, `...`, or a placeholder return: a caller or a test would take the placeholder for a result. `...` is only the body of a `Protocol` method. Declare no subclass of the builtin.
- Before you reuse a project's own not-implemented exception, check how callers catch it and how tests recognize it. When the user names another marker, replace it in every stub of the contract and in the skip hook.
- Annotate every stub, `-> None` included: some checkers infer "never returns" for an unannotated function that only raises.
- A generator, an async generator, or a `@contextmanager` function raises, then holds an unreachable `yield`: without the `yield` it is a different kind, and every caller breaks. Annotate a `@contextmanager` function as `Generator[T]`, because checkers report `Iterator[T]` there as deprecated, and suppress only the unreachable-code finding:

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
- Stub `__eq__`, `__hash__`, or `__repr__` only when the user decided that the type needs its own: a comparison, a set, or a test report calls them without a visible call. Name in the round report the callers and tests that the stub stops.
- Declare a method instead of a `@property` stub: `hasattr()` and `getattr(obj, name, default)` catch only `AttributeError`, so a serializer or a debugger that inspects the object fails. A property that the design requires is a decision.
- A transport adapter stub holds the intent, then the not-implemented response of the transport, with the prefix `contract:` that separates it from a generated default: HTTP `raise HTTPException(status_code=501, detail="contract: place_order")`; gRPC `context.abort(grpc.StatusCode.UNIMPLEMENTED, "contract: OrderService.Place")`, awaited in a `grpc.aio` handler; a CLI message on stderr, then exit code 1 unless the project defines codes; for a transport with no such status, such as GraphQL, an error in its own error form. An adapter body that calls a pending operation catches the not-implemented exception and gives this response before it maps any other exception. An existing mapping of exceptions to responses takes an agreed new exception as one more case. Do not declare the temporary 501 in the API definition.
- A queue or stream consumer has no safe not-implemented response: a raising handler loses the message, redelivers it in a loop, or dead-letters it. Declare the handler as a stub, and write its subscription as intent at the composition root.

## Write the intent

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
                released.
            ExceptionGroup: the release fails too. The group holds both
                failures, and the stock stays reserved.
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
        #     then raise the StoreError again. When the release fails too,
        #     raise an ExceptionGroup of both failures, and the stock stays
        #     reserved.
        #  6. Return the ID of the recorded order.
        raise NotImplementedError
```

The `Raises:` section declares the failures; the intent says when each one occurs and what state remains. The steps name only what the contract declares: the exceptions, and the boundaries `Inventory` and `OrderStore`.

## Lint findings on a skeleton

A linter can report findings that exist only because a body is a stub.

- Unused parameter: keep its name and pass it to the not-implemented exception, as in `raise NotImplementedYetError(order_id)`. Ruff reports none on a body that only raises the builtin.
- A finding that the code cannot remove: suppress exactly the reported rules, marked as a contract stub, on the line of the stub. In a new file where every body is a stub, use one file-level line instead, such as `# ruff: noqa: FIX002, TD003 (contract stubs)`. Name the suppression in the round report, and remove it with the stub.
- When the project forbids suppressions, report the finding as a blocked check and name the rule.
- Put text on the `TODO(contract):` line and write steps as prose: a linter can report a step written as code as commented-out code.

For example, Ruff with all rules selected reports `FIX002` and `TD003` on this stub:

```py
def price(sku: str) -> Money:
    """Return the current price of sku in minor currency units."""
    # TODO(contract): read the current price of the SKU from the price table.  # noqa: FIX002, TD003 (contract stub)
    raise NotImplementedError
```

## Composition root and other resources

- Work at startup, such as a background loop, a connection to a new system, or a consumer subscription, is intent.
- Write the declarative files in full: schema migrations, protobuf, OpenAPI, and JSON Schema definitions, configuration keys with their agreed default values, and code that the project's own command regenerates. When a framework generates the API definition from code, the code is the contract. Run each resource's own check, such as a schema linter or a generator.
- A migration runner records each applied file, so an intent-only file would count as applied and the change would never run. Put a data change as `TODO(contract):` intent in its own file that the runner does not match, for example with a suffix (`.py.pending`, `.sql.pending`), and show its target name in the contract map.
- A schema statement that is valid only after that data change, such as a required column on a table that has rows, stays pending with it. When a project check fails only because the change is pending, report the check as blocked and name the pending file.
- The implemented data change becomes the newest revision: a revision inserted below an applied head never runs. Say so in its intent.

## Write test scenarios

Follow the project's test layout, helpers, and libraries; write one table of cases for each operation unless the project's instructions set another form.

Give each settled outcome a case: the success, every exception that the docstring lists with each input that raises it, a repeated call, and a concurrent call where the contract promises its result. Each case states every field. A case that checks only the exception passes an implementation that records before it fails, so assert the absence of effects too. Read an effect from state that it changes: the fields of the double, its recorded calls, or the stored rows. A final state hides an effect that the call made and then undid, so "nothing is reserved" needs a count of the reservations made, not only the stock after the call.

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

### Skip on the stub exception

The test holds no skip code. A `conftest.py` hook turns the not-implemented exception from a fixture or the test into a skip that names the stub. An exception group is a skip only when it holds nothing but stubs: a failure beside a stub stays a failure. For a project's own not-implemented exception, match that class instead.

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

- The skip reason names the function that raised, such as `contract stub: OrderService.place`. The builtin also marks an abstract method and a generated base class, such as a gRPC servicer: read each reason: one that names a body without a `TODO(contract)` marker is a defect of the code or of the test.
- In a `unittest` project, put `skip_if_stub` in a test helper module and open it as the outer context of the pending call: `with skip_if_stub(), self.assertRaises(StoreError):`. Do the same in `setUp`, `tearDown`, and a registered cleanup that reaches a stub.
- Do not use `xfail`: a case marked with it does not run unchanged when the stub is gone.

### Skip explicitly

When the not-implemented exception cannot reach the test, give the case an explicit skip: `marks=pytest.mark.skip(reason="contract stub: OrderService.place")` in its `pytest.param`. The reason names every pending body that the case reaches, for each call that the case makes, from the entry through every object that the test builds: for `NoteService(MemoryStore())`, both `NoteService.set_tags` and `MemoryStore.set_tags`. It names no complete body. When a case gets one more call, check its reason again. This applies to:

- a caller that catches exceptions broadly, or that has `except NotImplementedError`;
- a transport adapter that answers with its not-implemented response;
- a working body that does not call its pending stub yet;
- a coordinating body that can return without reaching a stub, such as a loop over an empty stub result;
- a pending data change: the reason names the pending file, and the case loads the change by its target name.

Keep the real inputs and expected outcomes. Remove the skip together with the last stub that it names.

### After decomposition

Check each case again for the conditions above. A case whose path reaches no stub and no pending body runs and must pass: the coordinating body is real code, and a failure is a defect of the flow or of the case. The markers, the stub raises, the explicit skips, and the hook stay after design approval, and so do unrelated skips of the project.
