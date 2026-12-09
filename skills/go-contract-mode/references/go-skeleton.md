# Go skeleton patterns

Contents:

- [Choose a stub return](#choose-a-stub-return)
- [Facade: write the intent in the public body](#facade-write-the-intent-in-the-public-body)
- [Internals: write the flow as code](#internals-write-the-flow-as-code)
- [Composition root and other resources](#composition-root-and-other-resources)
- [Write test scenarios](#write-test-scenarios)

Use these patterns when writing bodies and tests. Adapt names and types to the project. The examples illustrate allowed structure, not a required architecture.

## Choose a stub return

Every new body ends with a stub return after its intent.

- With an `error` result, reuse a suitable project not-implemented error, and search the project for one before you propose one. Check its identity and how callers recognize wrapped errors. The user or the project's instructions for agents can name another marker; a marker named in the chat wins. If none exists, propose the error and its location, then create it only after consent. When the marker changes, replace it in every stub of the contract and in the skip helper.
- Without an `error` result, return the type's zero value and add a `TODO(contract)` marker. Keep the intended signature. Where the caller uses the result at once, return a value that is safe to use: a stub that derives a context returns its input context and a release function that does nothing.
- In a transport adapter body, write the not-implemented response of the transport after the intent: `w.WriteHeader(http.StatusNotImplemented)` in an HTTP handler, code `Unimplemented` in a gRPC method. Its pending tests skip on that response.
- Use no panic stub. An intentionally unsupported operation is a different contract from unfinished implementation; do not use `errors.ErrUnsupported` to mean not implemented.

For an approved error declaration, the ordinary form is:

```go
// ErrNotImplemented marks behavior whose implementation is pending.
var ErrNotImplemented = errors.New("not implemented")
```

## Facade: write the intent in the public body

This fragment assumes the types, receiver dependencies, and the not-implemented error have already been agreed. The flow lives in one public body as ordered intent.

```go
// Place reserves the requested items and records an order.
// It returns ErrEmptyOrder for an order without items and ErrOutOfStock
// when the requested quantity cannot be reserved.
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

Each step says what happens in the words of the domain. It names only what the contract declares: the errors `ErrEmptyOrder` and `ErrOutOfStock`, and the boundaries `Inventory` and `Store`. It names no method such as `s.store.Find` and no field path such as `request.Items`: the compiler checks no name in a comment, and the internals phase writes those calls as code. Each step that can fail states its outcome. Constructors can assign dependencies so the skeleton is testable; they do not connect to a real database or start a server.

## Internals: write the flow as code

A public body with a step that earns a stub becomes a coordinating body: the compiler now checks the order of the steps and the types that pass between them. A step that is one call to a declared dependency or one check is code. A step that earns a stub becomes a private stub with its own intent: here step 1, a rule of two conditions over every item, and step 5, the compensation. An outcome that the code does not show stays as one comment line.

```go
func (s *Service) Place(ctx context.Context, request PlaceRequest) (OrderID, error) {
	if err := validate(request); err != nil {
		return "", err
	}
	id, found, err := s.store.Find(ctx, request.Key)
	if err != nil {
		return "", fmt.Errorf("find order: %w", err)
	}
	if found {
		// A repeated request has no new effect.
		return id, nil
	}
	reservation, err := s.inventory.Reserve(ctx, request.Items)
	if err != nil {
		// Nothing is reserved; ErrOutOfStock stays visible to errors.Is.
		return "", fmt.Errorf("reserve order: %w", err)
	}
	id, err = s.store.Record(ctx, request.Key, reservation)
	if err != nil {
		return "", s.release(ctx, reservation, err)
	}
	return id, nil
}

func validate(request PlaceRequest) error {
	// TODO(contract): refuse a request without items, and a request with a
	// quantity that is not positive: ErrEmptyOrder.
	return ErrNotImplemented
}

func (s *Service) release(ctx context.Context, reservation ReservationID, cause error) error {
	// TODO(contract): release the reservation in the Inventory and return
	// cause; a release failure joins it, and the stock stays reserved.
	return ErrNotImplemented
}
```

`Find`, `Reserve`, and `Record` get no private stub: each is one call, and a stub around it is a wrapper that adds a declaration and no decision. The body holds no calculation, no rule of more than one check, and no compensation work: each of these is a stub call. A return from the first stub does not demonstrate that later steps ran.

`Place` stays pending: every path through it ends at a stub or returns what the boundaries gave. A public body with no step that earns a stub keeps its intent in the internals phase, such as `Total`, an adapter that implements `Store` for a database, or an operation that is one call to the `Store` and a return: code for it would be the finished operation.

## Composition root and other resources

- In `main` or the project's wiring code, write the construction of the feature's types, the passing of dependencies, and the registration of routes and handlers. The program builds and starts as before. Work that runs at startup, such as a background loop or a connection to a new system, is intent.
- Write in full the declarative files that the feature needs: schema migrations, OpenAPI or protobuf definitions, configuration keys with defaults, and code regenerated by the project's own command.
- A statement or script that changes data is behavior. Write it as `TODO(contract):` intent in that file's comment syntax. A migration runner that records each applied file would record an intent-only file as applied, and the change would never run. Put the data change in its own file, keep that file out of the files that the runner applies, for example with a suffix that the runner does not match, and show its target name in the contract map.
- Follow the project's conventions for each resource and run its own check, such as a linter or a generator, when the project has one.

## Write test scenarios

Follow the project's test conventions first: its layout, helpers, assertion and mock libraries, and naming. The form below applies when the project has none.

For each public entry, write its test scenarios as a table-driven test. A case is data: a name, the inputs the conversation settled, and the expected outcome, all as Go values. A description of the case in a string is not a scenario. Cover the agreed meaningful success and failure scenarios. Assert the agreed effects and the agreed absence of effects, such as a stored record, as well as the returned values: a case that checks only the error passes an implementation that saves before it fails. Where no decision settled a detail, leave a `TODO(contract)` line in the case; do not invent domain rules to fill a table. Use compile-time satisfaction assertions for the interface/implementation pairs already present in the design.

When a case must prepare dependencies, give the table a factory function that returns them, so that each case owns its preparation:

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

For error-returning paths, call the entry and skip only when it actually returns the project's not-implemented error. Use the project's normal error inspection convention. For a sentinel that supports `errors.Is`, the helper can be:

```go
func skipIfStub(t *testing.T, err error) {
	t.Helper()
	if errors.Is(err, ErrNotImplemented) {
		t.Skip("contract stub: behavior not implemented")
	}
}
```

Run the helper before the behavior assertions. Once the leaf no longer returns the not-implemented error, those assertions run. Report which cases skipped; this is not a claim that every branch of the call chain was exercised.

For a body without an error result, put an explicit `t.Skip` with a contract reason that names the body in its pending behavior test. Do the same when an internals-phase coordinating body can return success without reaching a stub, for example a loop over a collection stub that returns an empty result: in the internals phase, check each case again, and replace its skip on the stub error with an explicit skip that names the pending bodies. A case whose path reaches no stub and no pending body runs in the internals phase, and it must pass: the coordinating body is real code. Retain real inputs and expected outcomes below the skip, so that only the skip keeps the test from running. Keep the expectation the domain needs, even where the stub's zero result fails it.

At design approval, keep `TODO(contract)` intent, stub returns, and contract-related `t.Skip` calls. They mark the pending behavior. Preserve unrelated skips that already belong to the project.
