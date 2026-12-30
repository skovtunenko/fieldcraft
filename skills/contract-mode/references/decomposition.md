# Decomposition

## Contents

- [Which step earns a private stub](#which-step-earns-a-private-stub)
- [Ask and write](#ask-and-write)
- [What a coordinating body can contain](#what-a-coordinating-body-can-contain)
- [Example](#example)

The example uses a neutral notation, not a programming language: write the same structure in the language of the project. `fail with X` gives X through the error channel of the operation.

## Which step earns a private stub

Test every intent step of each public body. A step earns a private stub when its own review is worth a signature:

- it holds a rule of more than one intent step or more than one check, or it assigns a field or computes a value;
- it is a compensation, or it continues after a failure;
- it makes more than one call, or it collects or joins failures;
- it needs a new private type for its data.

One call to a declared dependency and one check of a declared field or error earn none, also when that one call is a compensation that existing code performs: a stub around it adds a declaration and no decision. Such a step stays outside the stub of a neighboring step.

When no step of a public body earns a stub, say so and name the one call or the one check that each step is, in the form of [Views](views.md#no-step-earns-a-private-stub). That body keeps its intent and its marker in both phases, because code for it would be the finished operation. An adapter that implements a store for a database is such a body, and so is an operation that is one store call and a return. When this holds for every public body, say so with the specification contract map: the decomposition phase then has nothing to decide.

A private stub without an error channel returns an empty value, so the flow goes on past it with wrong data: the calls after it run, and the body can report success. A body whose path passes such a stub becomes a coordinating body only when a stub that gives the marker comes earlier on that path. Otherwise the public body keeps its intent and its marker in both phases: say so, and name the step.

Continue level by level: test the intent steps of each private stub in the same way. A private stub with a step that earns a stub becomes a coordinating body in a later round, by the rules of a public body. Stop at a body with no such step, because its code would be the implementation, and stop when the user says that the depth is enough.

## Ask and write

Ask the private stubs of one public body as one decision: their signatures, the data that each one takes and returns, and the rule or compensation that each one holds. When this is the only decision of the phase, ask it with the specification contract map. Do not ask the form of the public body: with an earned stub, it becomes a coordinating body. For a large feature, a round asks the frontier of one public body, and each report lists the public bodies that still wait.

Then write each private stub with its own intent; it needs no doc comment. Replace the intent of the public body with the flow. An outcome, a remaining state, or a reason that the code does not show moves to the doc comment of the operation or to one comment line on its branch. The coordinating body holds no `TODO(contract)` marker, and its private stubs keep the operation pending.

Refine the test cases, and check each one again: a case whose path reaches no stub and no pending body runs, and it must pass. Add an explicit skip where Skeleton patterns requires one.

## What a coordinating body can contain

A coordinating body is the smallest code that lets the static check verify the order of the steps and the types between them. It contains only:

- calls to declared dependencies, which are the boundaries of the contract and existing code of the project, and to its private stubs, awaited where the callee is asynchronous. An argument is a parameter, a declared field, an earlier result, or a construction of a declared type from only such values;
- error handling that passes a failure on as the settled intent says: unchanged, wrapped with context so that callers still recognize it, replaced by a declared error that keeps it as its cause, or joined with a second failure. A handler names a declared error, or every failure when the settled rule covers every failure of the step, and makes at most one call, which can take the failure;
- branches, loops, and early returns on one condition: a call result, its absence, a declared error, or one check of a declared field against a declared value, absence, or emptiness. A loop goes over a declared field or a call result;
- returns of a declared error, a parameter, a declared field, or a call result;
- a lock on an existing lock of the object;
- for a value that several steps share, such as a transaction or a deadline: one stub call that gives the value together with its release, in the scoped-resource form of the language, or with the release on every exit where the language has no such form;
- concurrent calls in a structured group, when the settled flow runs those steps concurrently. Their results go to later calls, and a callback that the group requires only forwards its inputs to one call;
- in a body that yields items: a yield of a call result, or of each item of it, unchanged.

Everything else, such as a calculation or an assignment to a field, is a call to a private stub. A rule that decides a branch becomes a stub that returns a boolean.

## Example

`Place` has this intent after the specification phase: refuse an invalid request, return the order of a repeated request, reserve the items, record the order, release the reservation when the record fails, and give the ID. The first step is a rule of two conditions over every item, and the release is a compensation: both earn a stub. `find`, `reserve`, and `record` are one call each and earn none.

```text
operation Place(request: PlaceRequest) -> OrderID, or an error
    validate(request)                                  on error: pass it on
    existing = store.find(request.key)                 on error: pass it on
    if existing is present
        comment: A repeated request has no new effect.
        return existing
    comment: OutOfStock passes on, and nothing is reserved.
    reservation = inventory.reserve(request.items)     on error: pass it on
    id = store.record(request.key, reservation)
        on StoreFailure as failure:
            fail with releaseAfter(reservation, failure)
    return id

private operation validate(request: PlaceRequest) -> nothing, or an error
    TODO(contract): refuse a request without items, and a request with a
    quantity that is not positive: EmptyOrder.
    fail with the not-implemented marker

private operation releaseAfter(reservation: ReservationID, cause: StoreFailure) -> the error to give
    TODO(contract): release the reservation in the Inventory and give cause;
    a release failure joins it, and the stock stays reserved.
    fail with the not-implemented marker
```

Where the language raises errors, a handler that covers every failure of a step also catches the marker of that step while it is a stub: the skip of its tests then names the compensation stub.
