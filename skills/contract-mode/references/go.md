# Go rules

These rules of the mode hold in a Go project, test code included. The model does not follow them by default. Where the project has its own convention for the same thing, follow the project's convention and name it in the round report. In the examples, the not-implemented marker is `ErrNotImplemented`; use the marker of the contract.

## Table test with a factory

When the project has no test convention of its own, write the scenarios of one public operation as one table-driven test. Each case prepares its dependencies with its own factory function, `fieldsFunc`, so that no two cases share a test double. A case holds its inputs and its expected outcome as Go values, and each agreed effect or absence of an effect as a field, such as `wantStored`.

```go
func TestService_Place(t *testing.T) {
	type fields struct {
		inventory Inventory
		store     OrderStore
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
				return fields{inventory: NewMemoryInventory(nil), store: NewMemoryOrderStore()}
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

## Skip helper for a joined error

A joined error, as `errors.Join` and a `fmt.Errorf` with two `%w` verbs give it, is a skip only when every part of it is the marker: a failure beside a stub stays a failure. `errors.Is` on the whole error matches when any one part matches, so the helper walks the parts itself and uses `errors.Is` only on a leaf. A project marker with its own `Is` method then also matches.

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

Before sending a reply, check also: a new Go test of a project without a test convention prepares each case with a factory function, and the skip helper walks a joined error.
