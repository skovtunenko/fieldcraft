# Skeleton patterns

## Contents

- [Choose the not-implemented marker](#choose-the-not-implemented-marker)
- [Write a stub](#write-a-stub)
- [Specification: write the intent in the public body](#specification-write-the-intent-in-the-public-body)
- [Decomposition: write the flow as code](#decomposition-write-the-flow-as-code)
- [Lint findings on a skeleton](#lint-findings-on-a-skeleton)
- [Composition root and other resources](#composition-root-and-other-resources)
- [Write test scenarios](#write-test-scenarios)

Use these patterns when writing bodies and tests. The examples use a neutral notation, not a programming language: write the same structure in the language of the project, with its names, types, and idioms. In the notation, `fail with X` gives X through the error channel of the operation: the code returns X or raises X. The examples illustrate allowed structure, not a required architecture.

## Choose the not-implemented marker

- Search the project for an existing not-implemented marker before you write the first stub. When you reuse one, check how callers recognize it, also through a wrapping error, and how tests recognize it.
- A language-provided error qualifies only when callers can handle it through the error channel of the operations that will hold a stub. A mechanism that ends the program is no marker: each operation of the chain of calls must stay callable.
- Check that the marker travels through every operation that will hold a stub without a change to a signature. A marker that needs such a change, such as an entry in a list of declared failures, is a decision.
- An error that means "this operation is intentionally unsupported" is a different contract from an unfinished implementation: do not use it as the marker.
- When the user agreed to a new marker, declare it once, with a doc comment that says it marks behavior whose implementation is pending.
- When the marker changes, replace it in every stub of the contract and in the skip helper.

## Write a stub

- Write the `TODO(contract):` block, then the marker. Never leave an empty body or a placeholder result behind an error channel.
- Where the operation has no error channel, return the empty value of the result type. Where the caller uses the result at once, return a value that is safe to use: a stub that derives a scoped value returns its input value and a release that does nothing.
- A stub keeps the kind of its declaration: an asynchronous operation, a generator, or a scoped resource stays one. When the language decides the kind from the body, such as a generator from a yield statement, keep that statement after the marker and suppress only the unreachable-code finding on its line: without it every caller breaks.
- Never stub code that runs when a module loads or when an object is constructed. A stub there stops every load, or every test that builds the object. Validation that a value needs becomes a stub operation that builds the value.
- An operation that the language or its libraries call without a visible call, such as equality, hashing, or a text form, is a stub only when the user decided that the type needs its own. Name in the round report the callers and tests that such a stub stops.
- Avoid a stub behind a field-like access, such as a computed property: tools that inspect an object read it and fail. Declare an ordinary operation; a property that the design requires is a decision.
- A transport adapter stub holds the intent, then the not-implemented response of the transport: HTTP status 501, the RPC status "unimplemented", or for a CLI command a message on the error stream that starts with `contract:` and a failure exit code. A transport with no such status, such as GraphQL, gives an error in its own error form. An adapter body that calls a pending operation with an error channel answers the same way: it maps the not-implemented marker to this response before every other error. Mark the response with the prefix `contract:` and the name of the operation, so that it differs from a response that the framework generates. Do not declare the temporary response in the API definition.
- A queue or stream consumer has no safe not-implemented response: by broker and configuration, a failing handler loses the message, redelivers it in a loop, or moves it to a dead-letter queue. Declare the handler as a stub with its intent, and write its subscription as intent at the composition root.

## Specification: write the intent in the public body

The types, the boundaries `Inventory` and `OrderStore`, and the errors are agreed. The flow lives in one public body as ordered intent.

```text
doc: Place reserves the requested items and records an order.
     Errors: EmptyOrder for a request without items or with a quantity that is
     not positive; OutOfStock when the inventory cannot reserve the quantity;
     StoreFailure when the store cannot record the order: the reservation is
     released, and when the release fails too, both failures are given and the
     stock stays reserved.
operation Place(request: PlaceRequest) -> OrderID, or an error
    TODO(contract): place the order in these steps:
     1. Refuse a request without items, and a request with a quantity that is
        not positive: EmptyOrder.
     2. A repeated request, which has the idempotency key of an order in the
        OrderStore, gives the ID of that order and has no new effect.
     3. Reserve the items in the Inventory; OutOfStock passes on, and nothing
        is reserved.
     4. Record the order in the OrderStore under the idempotency key.
     5. When the record fails with StoreFailure, release the reservation and
        give the StoreFailure; a release failure joins it, and the stock stays
        reserved.
     6. Give the ID of the recorded order.
    fail with the not-implemented marker
```

The doc comment declares the failures; the intent says when each one occurs and what state remains. Each step says what happens in the words of the domain. It names only what the contract declares: the errors, and the boundaries `Inventory` and `OrderStore`. It names no operation of a boundary and no field of the request: the static check verifies no name in a comment, and the decomposition phase writes those calls as code. A constructor assigns its dependencies, so that the skeleton is testable; it connects to no database and starts no server.

## Decomposition: write the flow as code

A public body with a step that earns a stub becomes a coordinating body: the static check now verifies the order of the steps and the types that pass between them. A step that is one call to a declared dependency or one check is code. A step that earns a stub becomes a private stub with its own intent: here step 1, a rule of two conditions over every item, and step 5, the compensation. An outcome that the code does not show stays as one comment line. The doc comment stays as in the specification phase.

A coordinating body contains only:

- calls to declared dependencies, which are the boundaries of the contract and existing code of the project, and to this feature's private stubs, awaited where the callee is asynchronous; an argument is a parameter, a declared field, the result of an earlier call, or a construction of a declared type from only such values;
- error handling that passes a failure on as the settled intent says: unchanged, wrapped with context so that callers still recognize the original failure, replaced by a declared error that keeps the failure as its cause, or joined with a second failure. A handler names a declared error, or every failure when the settled rule covers every failure of the step, and it makes at most one such call, which can take the failure;
- branches, loops, and early returns whose condition is the result of a call, a check of that result for absence or for a declared error, or one check of a declared field against a declared value, absence, or emptiness, and loops over a declared field or a call result;
- returns of a declared error, a parameter, a declared field, or the result of a call;
- a lock on an existing lock of the object around them;
- for a value that several steps share, such as a transaction or a deadline: one call of a stub that gives the value together with its release, in the scoped-resource form of the language, or with the release on every exit where the language has no such form. The rule for the value then lives in one intent;
- a structured group that starts such calls, when the settled flow runs those steps concurrently; the results of its tasks go to later calls, and a callback that the group requires only forwards its inputs to one such call;
- in a body that yields items: a yield of a call result, or of each item of it, unchanged.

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

`find`, `reserve`, and `record` get no private stub: each is one call, and a stub around it is a wrapper that adds a declaration and no decision. The body holds no calculation, no rule of more than one check, and no compensation work: each of these is a stub call. A return from the first stub does not demonstrate that later steps ran.

`Place` stays pending: every path through it reaches a stub or gives what the boundaries gave. A public body with no step that earns a stub keeps its intent in the decomposition phase, such as an adapter that implements `OrderStore` for a database, or an operation that is one call to the `OrderStore` and a return: code for it would be the finished operation. A private stub needs no doc comment; its intent states its behavior.

Where the language raises errors, a handler that covers every failure of a step also catches the not-implemented marker of that step while it is a stub: the skip of its tests then names the compensation stub.

## Lint findings on a skeleton

A linter can report findings that exist only because a body is a stub, such as a TODO comment or an unused parameter. Remove an unused-parameter finding without a suppression first: keep the name that the contract gives the parameter, and pass the parameter to the not-implemented marker, for example in its message. For a finding that the code cannot remove, suppress exactly the reported rules, and mark each suppression as a contract stub. In a new file where every body is a stub, use one file-level suppression, so that the reviewed declarations stay free of markers. In a file with working code, suppress on the line of the stub. Name the suppression in the round report, leave the lint configuration of the project unchanged, and remove the suppression with the stub. When the project forbids suppressions, report the finding as a blocked check and name the rule.

Avoid other findings by the form of the intent: put text on the `TODO(contract):` line, and write steps as prose, because a linter can report a step written as code as commented-out code.

## Composition root and other resources

- In the composition root, write the construction of the feature's types, the passing of dependencies, and the registration of routes and handlers. The program loads and starts as before. Work at startup, such as a background loop, a connection to a new system, or a consumer subscription, is intent.
- Write in full the declarative files that the feature needs: schema migrations, API and message definitions, configuration keys with their agreed default values, and code that the project's own command regenerates. When a framework generates the API definition from code, the code is the contract.
- A statement or script that changes data is behavior. A migration runner records each file that it applied, so it would record an intent-only file as applied, and the change would never run. Write the change as `TODO(contract):` intent in the comment syntax of that file, in its own file that the runner does not load yet, for example with a suffix that the runner does not match. Show its target name in the contract map. A schema statement that is valid only after that data change, such as a required column on a table that has rows, stays pending with it.
- When a project check then fails only because the change is pending, such as a check that models and migrations agree, do not change the check and do not write the change: report the check as blocked, and name the pending file.
- The implemented data change becomes the newest revision: a revision inserted below an applied one never runs.
- Follow the conventions of the project for each resource, and run the resource's own check, such as a schema linter or a generator, when the project has one.

## Write test scenarios

Follow the test conventions of the project first: its layout, helpers, assertion and mock libraries, and naming. The form below applies when the project has none.

A case is data: a name, the state before the call, the inputs that the conversation settled, the expected result or error, and the expected state after the call. Each case states every field.

```text
TWO_BOOKS = request with key k1 and items [book × 2]
NO_ITEMS  = request with key k1 and no items

cases of Place                      request    stock before  orders before  record fails  want / error   orders after  stock after  reservations made
"empty order changes nothing"       NO_ITEMS   book: 5       none           no            EmptyOrder     none          book: 5      0
"out of stock reserves nothing"     TWO_BOOKS  book: 1       none           no            OutOfStock     none          book: 1      0
"places the order"                  TWO_BOOKS  book: 5       none           no            order-1        k1: order-1   book: 3      1
"repeated request has no effect"    TWO_BOOKS  book: 5       k1: order-9    no            order-9        k1: order-9   book: 5      0
"record failure releases the stock" TWO_BOOKS  book: 5       none           yes           StoreFailure   none          book: 5      1

test of Place, for each case
    build the Inventory double and the OrderStore double from the case
    under the skip helper:
        call Service(inventory, store).Place(case.request)
        assert the result or the error
    assert the orders after, the stock after, and the reservations made
```

- Assert the agreed absence of effects too: a case that checks only the error passes an implementation that records before it fails. Read an effect and its absence from state that the effect changes: the fields of the double, its recorded calls, or the stored rows. A final state hides an effect that the call made and then undid, so "nothing is reserved" needs the count of reservations made, not only the stock after the call.
- Where no decision settled a detail, leave a `TODO(contract)` line in the case; do not invent a domain rule to fill a table.
- Put the skip in one helper or one hook of the test framework, so that a test holds no skip code of its own. The helper turns a not-implemented marker into a skip whose reason names the stub: it inspects a returned error in the way that the project inspects errors, and it intercepts a raised one. It skips on nothing else.
- The helper covers everything that can reach a stub: the call, the wait for an asynchronous result, the iteration of yielded items, the entry and exit of a scoped resource, and the setup, teardown, and cleanup stages of the test. It stands outside an assertion that expects an error, so that the marker reaches the helper and not the assertion. Where failures can arrive as a group, the helper skips only when the group holds nothing but markers: a failure beside a marker stays a failure.
- The helper acts before the behavior assertions. A marker ends the test as a skip, so a later failure in that test stays hidden until the stub is implemented. The reason names the first stub that blocked the test, not every branch of the call chain.
- The helper sees only a marker that reaches the test. Give a case an explicit skip that names every pending body that it reaches when the marker cannot reach the test; follow the call path of the case through every object that the test builds: for a stub whose operation has no error channel, for a caller or an assertion that catches errors broadly or catches the marker itself, for a transport adapter that answers with its not-implemented response, and for a decomposition-phase coordinating body that returns without reaching a stub, such as a loop over an empty stub result. A scenario for a pending data change holds an explicit skip that names the pending file. Keep the real inputs and expected outcomes of the case, so that only the skip keeps it from running. In the decomposition phase, check each case again for this. Keep the expectation that the domain needs, also where the empty result of a stub fails it.
- A scenario for a pending data change loads the change by its target name, so that the case needs no other edit when the file gets that name.
- At design approval, keep the `TODO(contract)` intent, the markers, the explicit skips, and the helper: they mark the pending behavior. Keep the unrelated skips of the project.
