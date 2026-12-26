# Go skeleton patterns

## Contents

- [Change existing code](#change-existing-code)
- [Choose a stub return](#choose-a-stub-return)
- [Write the intent](#write-the-intent)
- [Lint findings on a skeleton](#lint-findings-on-a-skeleton)
- [Composition root and other resources](#composition-root-and-other-resources)
- [Write test scenarios](#write-test-scenarios)

Adapt names and types to the project. The examples show allowed structure, not a required architecture.

## Change existing code

Change existing code only where the design needs it. Such a change waits for no agreement of its own: write it, and show it in the round report.

- Change the declaration, its callers, and each godoc that became false, so that everything compiles.
- A **fitting edit** keeps what a working body did before, now with a new declaration: one more case in a mapping, or one more field or argument that the body passes on or copies. It adds no behavior that the feature asks for.
- Working behavior stays working. Write the behavior that the feature adds as new declarations with stubs, beside the working body. One `TODO(contract)` line in that body says where it will call them, and a case that reaches the new behavior only through that body gets an explicit skip.
- Only a body whose behavior the feature replaces becomes a stub with its new intent. Every existing test and project check that reaches it through its callers, also one that runs the program, skips on it, with new expectations only where the behavior changes; all other tests keep passing. The round report names each of them.
- Delete removed code with its tests.

## Choose a stub return

- **With an `error` result**: return the not-implemented error. Check how callers recognize it when it is wrapped. When the user names another error, replace it in every stub of the contract and in the skip helper.
- **Without an `error` result**: return the zero value and add a `TODO(contract)` marker. Where the caller uses the result at once, return a value that is safe to use: a stub that derives a context returns its input context and a release function that does nothing.
- **In a transport adapter**: write the not-implemented response of the transport after the intent, such as `w.WriteHeader(http.StatusNotImplemented)`, gRPC code `Unimplemented`, or, for a transport with no such status, an error in its own error form. A body that calls a pending operation with an error result checks `errors.Is(err, ErrNotImplemented)` and gives this response before it maps any other error. An existing mapping of errors to responses takes an agreed new error as one more case.
- Use no panic stub, and do not use `errors.ErrUnsupported`: an operation that is unsupported on purpose is a different contract.

When the project has no such error and the user agreed to one:

```go
// ErrNotImplemented marks behavior whose implementation is pending.
var ErrNotImplemented = errors.New("not implemented")
```

## Write the intent

```go
// Place records a customer order only when its stock is held, so that no
// order waits for stock. It returns ErrEmptyOrder for an order without items
// and ErrOutOfStock when the requested quantity cannot be reserved. A repeated
// request returns the first order and has no new effect.
func (s *Service) Place(ctx context.Context, request PlaceRequest) (OrderID, error) {
	// TODO(contract):
	//  1. Refuse an order without items, and an order with a quantity that
	//     is not positive: ErrEmptyOrder.
	//  2. A repeated request, which has the idempotency key of an order in
	//     the Store, returns the ID of that order and has no new effect.
	//  3. Reserve the items in the Inventory; when the stock is too small,
	//     keep ErrOutOfStock, and nothing is reserved.
	//  4. Record the order in the Store under the idempotency key.
	//  5. When the record fails, release the reservation and return the
	//     record error; a release failure joins it, and the stock stays
	//     reserved.
	//  6. Return the ID of the recorded order.
	return "", ErrNotImplemented
}

// Total returns the order total in minor currency units.
func Total(items []Item) Money {
	// TODO(contract): sum price × quantity over the items; all items share one currency.
	return 0
}
```

The steps name only what the contract declares: the errors `ErrEmptyOrder` and `ErrOutOfStock`, and the boundaries `Inventory` and `Store`. They name no method such as `s.store.Find` and no field path such as `request.Items`.

## Lint findings on a skeleton

A linter can report findings that exist only because a body is a stub.

- Unused parameter: keep its name and wrap the not-implemented error with it, as in `return fmt.Errorf("cancel order %v: %w", id, ErrNotImplemented)`.
- A finding that the code cannot remove: suppress exactly the reported linter on the line of the stub, such as `//nolint:unparam // contract stub`. Name the suppression in the round report, and remove it with the stub.
- Leave the lint configuration of the project unchanged. When the project forbids suppressions, report the finding as a blocked check and name the linter.
- Put text on the `TODO(contract):` line and write steps as prose: a linter can report a step written as code as commented-out code.

## Composition root and other resources

- Write the construction of the feature's types, the passing of dependencies, and the registration of routes and handlers. Work that runs at startup, such as a background loop or a connection to a new system, is intent.
- Write declarative files in full: schema migrations, OpenAPI or protobuf definitions, configuration keys with defaults, and code regenerated by the project's own command. Follow the project's conventions for each, and run its own check when it has one.
- A migration runner records each applied file, so an intent-only file would count as applied and the change would never run. Put a data change in its own file that the runner does not match, for example with a `.pending` suffix, and show its target name in the contract map.

## Write test scenarios

Follow the project's test layout, helpers, libraries, and naming. The form below applies when the project has none.

A case is data: a name, the inputs that the conversation settled, and the expected outcome. A description in a string is not a scenario. Cover the agreed success and failure scenarios. A case that checks only the error passes an implementation that saves before it fails, so assert the stored state too. Where a decision is still open, leave a `TODO(contract)` line in the case instead of inventing a rule. Give the table a factory function when a case must prepare dependencies:

```go
func TestService_Place(t *testing.T) {
	type fields struct {
		inventory Inventory
		store     Store
	}
	type args struct {
		request PlaceRequest
	}
	tests := []struct {
		name       string
		fieldsFunc func(t *testing.T) fields // prepares the dependencies of the case
		args       args
		want       OrderID
		wantErr    error
		wantStored bool // an order exists under request.Key after the call
	}{
		{
			name: "out of stock records no order",
			fieldsFunc: func(t *testing.T) fields {
				t.Helper()
				return fields{inventory: NewMemoryInventory(nil), store: NewMemoryStore()}
			},
			args:       args{request: PlaceRequest{Key: "k1", Items: []Item{{SKU: "book", Quantity: 2}}}},
			wantErr:    ErrOutOfStock,
			wantStored: false,
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			f := tt.fieldsFunc(t)
			got, err := NewService(f.inventory, f.store).Place(context.Background(), tt.args.request)
			skipIfStub(t, err)
			if !errors.Is(err, tt.wantErr) {
				t.Fatalf("Place() error = %v, want %v", err, tt.wantErr)
			}
			if got != tt.want {
				t.Errorf("Place() = %q, want %q", got, tt.want)
			}
			if _, stored, err := f.store.Find(context.Background(), tt.args.request.Key); err != nil || stored != tt.wantStored {
				t.Errorf("order stored = %v (err %v), want %v", stored, err, tt.wantStored)
			}
		})
	}
}
```

### Skip on the stub error

```go
func skipIfStub(t *testing.T, err error) {
	t.Helper()
	if onlyStubs(err) {
		t.Skipf("contract stub: %v", err)
	}
}

// onlyStubs reports whether err holds the not-implemented error and nothing else.
func onlyStubs(err error) bool {
	switch e := err.(type) {
	case interface{ Unwrap() []error }:
		for _, part := range e.Unwrap() {
			if !onlyStubs(part) {
				return false
			}
		}
		return len(e.Unwrap()) > 0
	case interface{ Unwrap() error }:
		return onlyStubs(e.Unwrap())
	}
	return errors.Is(err, ErrNotImplemented)
}
```

- The helper walks a joined error itself, because `errors.Is` on the whole error matches when any one part matches: a failure beside a stub must stay a failure. The skip reason prints the error, so the wrap text names the step that reached the stub.
- Run it before every behavior assertion, also before the check of an expected error, and on every error that can carry the not-implemented error, also one from the setup or a `t.Cleanup` step.
- A test of a transport adapter skips on the not-implemented response.

### Skip explicitly

When the not-implemented error cannot reach the test, put a `t.Skip` in the case. Its reason names every pending body on the call path, through every value that the test builds, such as the stubs of a store under the service that holds it. This applies to:

- a body without an error result;
- a caller or an assertion that drops the error, maps every error to one other outcome, or handles `ErrNotImplemented` itself;
- a working body that does not call its pending stub yet;
- a coordinating body that can return success without reaching a stub, such as a loop over an empty stub result.

Keep real inputs and expected outcomes below the skip, so that only the skip keeps the test from running.

### After decomposition

Check each case again for the conditions above. A case whose path reaches no stub and no pending body runs and must pass: the coordinating body is real code, and a failure is a defect of the flow or of the case. Pending markers, stub returns, and contract skips stay after design approval, and so do unrelated skips of the project.
