# Skeleton patterns

## Contents

- [Change existing code](#change-existing-code)
- [Take the not-implemented marker](#take-the-not-implemented-marker)
- [Write a stub](#write-a-stub)
- [Write the doc comment](#write-the-doc-comment)
- [Write the intent](#write-the-intent)
- [Lint findings on a skeleton](#lint-findings-on-a-skeleton)
- [Composition root and other resources](#composition-root-and-other-resources)
- [Write test scenarios](#write-test-scenarios)

The examples use a neutral notation, not a programming language: write the same structure in the language of the project, with its names, types, and idioms. In the notation, `fail with X` gives X through the error channel of the operation: the code returns X or raises X. The examples show allowed structure, not a required architecture.

## Change existing code

Change existing code only where the design needs it. Such a change waits for no agreement of its own: write it, and show it in the round report.

- Change the declaration, its callers, and each doc comment that became false, so that everything passes the static check.
- A **fitting edit** keeps what a working body did before, now with a new declaration: one more case in a mapping, or one more field or argument that the body passes on or copies. It adds no behavior that the feature asks for.
- Working behavior stays working. Write the behavior that the feature adds as new declarations with stubs, beside the working body. One `TODO(contract)` line in that body says where it will call them, and a case that reaches the new behavior only through that body gets an explicit skip.
- Only a body whose behavior the feature replaces becomes a stub with its new intent. Every existing test and project check that reaches it through its callers, also one that runs the program, skips on it, with new expectations only where the behavior changes; all other tests keep passing. The round report names each of them.
- Delete removed code with its tests.

## Take the not-implemented marker

Take the marker, without a question, from the first source that gives one: the chat; the project's instructions for agents; the project's own marker; the error that the language provides for a pending body, when callers and tests can recognize it and it does not end the program. Reuse it unchanged. An error that means "unsupported on purpose" is no marker, and a marker that needs a change to a signature is a decision. When no source gives one, propose one named error of the project and its location in the first round.

- Callers and tests can recognize it, also through a wrapping error. An entry in a list of declared failures is a change to a signature.
- Declare an agreed new marker once, with a doc comment that says it marks behavior whose implementation is pending.
- When the marker changes, replace it in every stub of the contract and in the skip helper.

## Write a stub

- **With an error channel**: write the intent, then give the marker. Never leave an empty body or a placeholder result: a caller or a test takes it for a result.
- **Without an error channel**: return the empty value of the result type. Keep the signature that the design needs, and add no error channel for the stub's sake; when no empty value is safe for the caller, ask the signature as a decision. Where the caller uses the result at once, return a value that is safe to use: a stub that derives a scoped value returns its input value and a release that does nothing.
- **Kind**: an asynchronous operation, a generator, or a scoped resource stays one. When the language decides the kind from the body, such as a generator from a yield statement, keep that statement after the marker and suppress only the unreachable-code finding on its line.
- **Load and construction code is never a stub**: it would stop every load, or every test that builds the object. Validation that a value needs becomes a stub operation that builds the value.
- **Implicit calls**: an operation that the language calls without a visible call, such as equality, hashing, or a text form, is a stub only when the user decided that the type needs its own; name in the round report the callers and tests that it stops. Declare an ordinary operation instead of a computed property, because tools that inspect an object read a property and fail; a property that the design requires is a decision.
- **Transport adapter**: write the intent, then the not-implemented response: HTTP status 501, the RPC status "unimplemented", for a CLI command a message on the error stream and a failure exit code, or, for a transport with no such status, an error in its own error form. Start its text with `contract:` and the name of the operation, and do not declare it in the API definition. An adapter body that calls a pending operation with an error channel maps the marker to this response before every other error. An existing mapping of errors to responses takes an agreed new error as one more case.
- **Queue or stream consumer**: it has no safe not-implemented response, because a failing handler can lose the message or redeliver it in a loop. Declare the handler as a stub, and write its subscription as intent at the composition root.

## Write the doc comment

A doc comment states only what the name and signature do not say: purpose when it is not obvious, errors, invariants, effects, ordering, whether a repeated call is safe, for a shared type or operation whether concurrent calls are safe, and, for every public asynchronous operation, what a cancellation leaves behind, also when nothing remains. Where the project's linter or conventions require a doc comment, write one summary line. Comment a field only when its name and type leave its meaning, unit, identity, optionality, or lifecycle unclear.

## Write the intent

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

The doc comment declares the failures; the intent says when each one occurs and what state remains. The steps name only what the contract declares: the errors, and the boundaries `Inventory` and `OrderStore`. They name no operation of a boundary and no field of the request.

## Lint findings on a skeleton

A linter can report findings that exist only because a body is a stub.

- Unused parameter: keep its name and pass it to the marker, for example in its message.
- A finding that the code cannot remove: suppress exactly the reported rule and mark the suppression as a contract stub, on the line of the stub, or once for a new file where every body is a stub. Name the suppression in the round report, and remove it with the stub.
- Leave the lint configuration of the project unchanged. When the project forbids suppressions, report the finding as a blocked check and name the rule.
- Put text on the `TODO(contract):` line and write steps as prose: a linter can report a step written as code as commented-out code.

## Composition root and other resources

- Write the construction of the feature's types, the passing of dependencies, and the registration of routes and handlers. Work that runs at startup, such as a background loop, a connection to a new system, or a consumer subscription, is intent.
- Write declarative files in full: schema migrations, API and message definitions, configuration keys with their agreed defaults, and code that the project's own command regenerates. When a framework generates the API definition from code, the code is the contract. Follow the project's conventions for each, and run its own check when it has one.
- A migration runner records each applied file, so an intent-only file would count as applied and the change would never run. Put a data change in its own file that the runner does not match, for example with a `.pending` suffix, and show its target name in the contract map. A schema statement that is valid only after that change, such as a required column on a table that has rows, stays pending with it.
- When a project check fails only because that change is pending, such as a check that models and migrations agree, report the check as blocked and name the pending file.
- The implemented data change becomes the newest revision: a revision inserted below an applied one never runs.

## Write test scenarios

In the specification phase, write the agreed scenarios of each public operation as one table of cases, in the data-driven form that the project's tests use or that its test framework has. A case calls the entry and skips only while a stub blocks it, so that it runs unchanged when the stub is gone. Do not use the framework's mark for an expected failure: a pending case never reports a pass. A case asserts the agreed effects and the agreed absence of effects, not only the returned values. Each settled decision with an observable outcome has a case. A case whose path reaches no pending body runs and must pass.

Follow the project's test layout, helpers, libraries, and naming. The form below applies when the project has none.

A case is data, held as values of the language: a name, the state before the call, the inputs that the conversation settled, the expected result or error, and the expected state after the call. Each case states every field. Write separate tests only where the framework has no data-driven form.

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

- Read an effect and its absence from state that the effect changes: the fields of a double, its recorded calls, or the stored rows. A case that checks only the error passes an implementation that records before it fails, and a final stock hides a reservation that was made and undone.
- Write test doubles, setup, assertions, and the skip helper in full. A double holds the state that the case sets and the assertions read, and no domain rule.
- Where a decision is still open, leave a `TODO(contract)` line in the case instead of inventing a rule.
- Show in a form that the static check verifies and that runs no code that each type satisfies its boundary interface.

### Skip on the marker

- One helper or hook turns the marker into a skip whose reason names the stub. It skips on nothing else: when failures arrive as a group, it skips only when the group holds nothing but markers.
- It covers everything that can reach a stub: the call, the wait for an asynchronous result, the iteration of yielded items, the entry and exit of a scoped resource, and the setup, teardown, and cleanup of the test. It stands outside an assertion that expects an error and before the other assertions.
- In the phase check, read the reason of each skip: a reason that names a body without a `TODO(contract)` marker is a defect, not a pending scenario.
- Where the framework cannot skip a running test, mark the case as not run and name its pending bodies.

### Skip explicitly

When the marker cannot reach the test, put an explicit skip in the case. Its reason names every pending body on the call path, through every object that the test builds. This applies to:

- a stub whose operation has no error channel;
- a caller or an assertion that catches errors broadly or catches the marker itself;
- a transport adapter that answers with its not-implemented response;
- a working body that does not call its pending stub yet;
- a coordinating body that, on the path of this case, passes a pending step without its marker, such as a loop over an empty stub result;
- a pending data change: the skip names the pending file, and the case loads the change by its target name.

Keep the real inputs and expected outcomes, so that only the skip keeps the case from running. Remove the skip together with the last stub that it names. Pending markers, stubs, and skips stay after design approval, and so do unrelated skips of the project.
