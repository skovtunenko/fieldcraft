# Go contract design

Use this when you shape a feature. A project convention always wins over a convention below. The `go` directive of `go.mod` sets the language and library features that you can use.

## Shape a feature

1. Start from the caller's scenario: inputs, useful result, failure outcomes, and constraints. Propose the smallest public operation that expresses it.
2. Decide which type owns each invariant and state change, which operation coordinates the steps, and which dependency supplies an external capability. Explain these choices in the words of the domain.
3. Give fields meaningful types, and expose the errors and ordering constraints that callers need.
4. Declare a small interface in the package that consumes it when the dependency is an external system, storage, or something that tests replace. Otherwise use the concrete type. Assert at compile time that the existing type implements it, for example `var _ Inventory = (*MemoryInventory)(nil)`. Extend an existing type or interface instead of declaring a parallel one, and explain a new package or interface by the responsibility that it owns.
5. Prefer existing project code, then the standard library, then an installed dependency.

```go
// Inventory supplies stock reservation for ordering.
type Inventory interface {
	// Reserve reserves the requested product units.
	// It returns ErrOutOfStock when stock is insufficient.
	Reserve(ctx context.Context, items []Item) error
}
```

## Conventions

- Create no `util`, `common`, `helpers`, or `misc` package and no `pkg/` directory. Private application code goes under `internal/`, executables under `cmd/`. Split a growing package into files by responsibility.
- Construct with `NewXxx`, pass every dependency explicitly, and return concrete types. Use no `init()`, package-level mutable state, or service locator. `ctx` is the first parameter.
- Use functional options only for settings that the caller really chooses; required inputs stay positional.
- Expose the failures that callers must tell apart as sentinel errors in `errors.go`, or as an error type when callers need structured details. The godoc of each public operation names the errors that it returns.
- Parse and validate input at a trust boundary, such as a transport adapter. Use a validation library only where the project already does.
- Inject a clock or random source only when the domain needs a controlled value, such as a recorded expiry time. For tests of timers, timeouts, and goroutines, prefer `testing/synctest` when the project's Go version has it.

## Transport adapters

A transport adapter connects a transport to a public operation: an HTTP handler, a gRPC method, a queue consumer, or a CLI command. The project decides its router, libraries, and layout.

- It translates the request into one call of a public operation and translates the result back. It holds no domain rule.
- Its godoc names the entry point, such as the route, the RPC, or the topic, and every response outcome with its meaning.
- Each error of the contract maps to one named outcome of the transport, such as a status code.
