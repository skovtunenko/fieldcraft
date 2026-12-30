# Decomposition

## Contents

- [Which step earns a private stub](#which-step-earns-a-private-stub)
- [Ask and write](#ask-and-write)
- [What a coordinating body can contain](#what-a-coordinating-body-can-contain)
- [Example](#example)

## Which step earns a private stub

Test every intent step of each public body. A step earns a private stub when its own review is worth a signature:

- it holds a rule of more than one intent step or more than one check, or it assigns a field or computes a value, such as a context with a deadline that several steps share;
- it is a compensation, or it continues after a failure;
- it makes more than one call, or it collects or joins errors, such as with `errors.Join`;
- it needs a new private type for its data.

One call to a declared dependency and one check of a declared field or error earn none, also when that one call is a compensation that existing code performs: a stub around it adds a declaration and no decision. Such a step stays outside the stub of a neighboring step.

When no step of a public body earns a stub, say so and name the one call or the one check that each step is, in the form of [Views](views.md#no-step-earns-a-private-stub). That body keeps its intent and its stub return in both phases, because code for it would be the finished operation. The same holds for a body that is itself one unit of work, such as a calculation, an adapter that implements a store for a database, or one store call and a return. When this holds for every public body, say so with the specification contract map: the decomposition phase then has nothing to decide.

A private stub with no error result returns a zero value, so the flow goes on past it with wrong data: the calls after it run, and the body can return success. A body whose path passes such a stub becomes a coordinating body only when a stub that returns the not-implemented error comes earlier on that path. Otherwise the public body keeps its intent and its stub return in both phases: say so, and name the step.

Continue level by level: test the intent steps of each private stub in the same way. A private stub with a step that earns a stub becomes a coordinating body in a later round, by the rules of a public body. Stop at a body with no such step, because its code would be the implementation, and stop when the user says that the depth is enough.

## Ask and write

1. Ask the private stubs of one public body as one decision: their signatures, the data that each one takes and returns, and the rule or compensation that each one holds. When this is the only decision of the phase, ask it with the specification contract map. Do not ask the form of the public body: with an earned stub, it becomes a coordinating body.
2. Write each private stub with its own intent.
3. Replace the intent of the public body with the flow. An outcome, a remaining state, or a reason that the code does not show moves to the godoc of the operation or to one comment line on its branch. The coordinating body holds no `TODO(contract)` marker; its private stubs keep the operation pending.
4. Check each test case again: [After decomposition](go-skeleton.md#after-decomposition) says which ones now need an explicit skip and which ones must run and pass.

## What a coordinating body can contain

A coordinating body is the smallest code that lets the compiler check the order of the steps and the types between them. It contains only:

- calls to declared dependencies, which are the boundaries of the contract and existing code of the project, and to its private stubs. An argument is a parameter, a declared field, an earlier result, or a composite literal of a declared type that holds only such values;
- a lookup of one key in a declared map field, as `v, ok := m[k]`, whose key is a parameter, a declared field, or a call result;
- `if err != nil` branches that return the error as the settled intent says: unchanged, wrapped with `%w`, replaced by a declared error that wraps it, or joined with `errors.Join`;
- branches, loops, and early returns on one condition: a call result, a nil check of an error, `errors.Is` or `errors.As` with a declared error, the `ok` of a lookup, one declared field against a declared value, nil, or zero, or the length of a parameter or a declared field against zero. A `range` loop goes over a declared field or a call result;
- returns of a declared error, a parameter, a declared field, a lookup value, or a call result;
- a lock on an existing receiver mutex;
- concurrent calls, when the settled flow runs those steps concurrently, in the form that the project uses, such as `errgroup.Group`. Each function of the group only forwards its inputs to one call;
- for a value that several steps share, such as a derived context: one stub call that returns the value and its release function, and a `defer` of that function.

Everything else, such as an assignment to a field, is a call to a private stub. A rule that decides a branch becomes a stub that returns `bool`.

## Example

This is `Place` from [Go skeleton patterns](go-skeleton.md#write-the-intent) after decomposition. Step 1 is a rule of two conditions over every item, and step 5 is a compensation: both earn a stub. `Find`, `Reserve`, and `Record` are one call each and earn none.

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
