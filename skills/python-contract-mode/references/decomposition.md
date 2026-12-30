# Decomposition

## Contents

- [Which step earns a private stub](#which-step-earns-a-private-stub)
- [Ask and write](#ask-and-write)
- [What a coordinating body can contain](#what-a-coordinating-body-can-contain)
- [Example](#example)

## Which step earns a private stub

Test every intent step of each public body. A step earns a private stub when its own review is worth a signature:

- it holds a rule of more than one intent step or more than one check, or it assigns an attribute or computes a value;
- it is a compensation, or it continues after a failure;
- it makes more than one call, or it collects or joins failures, such as in an `ExceptionGroup`;
- it needs a new private type for its data.

One call to a declared dependency and one check of a declared field or exception earn none, also when that one call is a compensation that existing code performs: a stub around it adds a declaration and no decision. Such a step stays outside the stub of a neighboring step.

When no step of a public body earns a stub, say so and name the one call or the one check that each step is, in the form of [Views](views.md#no-step-earns-a-private-stub). That body keeps its intent and its stub raise in both phases, because code for it would be the finished operation.

Continue level by level: test the intent steps of each private stub in the same way. A private stub with a step that earns a stub becomes a coordinating body in a later round, by the rules of a public body. Stop at a body with no such step, because its code would be the implementation, and stop when the user says that the depth is enough.

## Ask and write

1. Ask the private stubs of one public body as one decision: their signatures, the data that each one takes and returns, and the rule or compensation that each one holds. When this is the only decision of the phase and the specification phase is not confirmed yet, ask it with the specification contract map. Do not ask the form of the public body: with an earned stub, it becomes a coordinating body. For a large feature, a round asks the frontier of one public body, and each report lists the public bodies that still wait.
2. Write each private stub with its own intent.
3. Replace the intent of the public body with the flow. An outcome, a remaining state, or a reason that the code does not show moves to the docstring of the operation or to one comment line on its branch. The coordinating body holds no `TODO(contract)` marker; its private stubs keep the operation pending.
4. Check each test case again: [Write test scenarios](python-skeleton.md#write-test-scenarios) says which ones now need an explicit skip and which ones must run and pass.

## What a coordinating body can contain

A coordinating body is the smallest code that lets the type checker check the order of the steps and the types between them. It contains only:

- calls to declared dependencies, which are the boundaries of the contract and existing code of the project, and to its private stubs, awaited where the callee is asynchronous. An argument is a parameter, a declared field, an earlier result, or a construction of a declared type from only such values;
- a `try` whose `except` clause names a declared exception, or `Exception` when the settled rule covers every failure of the step. The clause makes one such call, which can take the caught exception, raises it again, or raises a declared exception `from` it;
- branches, loops, and early returns on one condition: a call result, an `is None` check of it, or one declared field against a declared value, `None`, or emptiness. A `for` loop goes over a declared field or a call result;
- a return of a parameter, a declared field, or a call result, and a raise of a declared exception;
- a `with` or `async with` on an existing lock of the object;
- for a value that several steps share, such as a transaction or a deadline: one `with` or `async with` on a stub that returns the value as a context manager;
- a task group, when the settled flow runs those steps concurrently;
- in a body that yields: a `yield` of a call result, or of each item of its iterator, unchanged.

Everything else, such as an assignment to an attribute, is a call to a private stub. The assembly of a result is a calculation too, also a changed copy from `dataclasses.replace`: return what the dependency that stores the record returns, or give the step a private stub. A rule that decides a branch becomes a stub that returns `bool`.

## Example

This is `place` from [Python skeleton patterns](python-skeleton.md#write-the-intent) after decomposition; the constructor and the docstring stay the same. Step 1 is a rule of two conditions over every item, and step 5 is a compensation that joins two failures: both earn a stub. `find`, `reserve`, and `record` are one call each and earn none.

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
        except StoreError as failure:
            self._release(reservation, failure=failure)
            raise

    def _release(self, reservation: ReservationId, *, failure: StoreError) -> None:
        # TODO(contract): release the reservation in the Inventory. When the
        # release fails too, raise an ExceptionGroup of failure and the release
        # failure, and the stock stays reserved.
        raise NotImplementedError


def _validate(request: PlaceRequest) -> None:
    # TODO(contract): refuse a request without items, and a request with a
    # quantity that is not positive: EmptyOrderError.
    raise NotImplementedError
```

The `ExceptionGroup` is the outcome that this example agreed. Without such an agreement, the release failure propagates with the first failure as its context.

A clause `except Exception` also catches the not-implemented exception of a stub in its `try`; the skip then names the compensation stub. A private stub needs no docstring.
