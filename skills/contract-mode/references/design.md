# Contract design

Use this when you shape a feature. A project convention always wins over a convention below. The minimum language version that the project supports sets the syntax and features that you can use; for a new project the version is a decision that recommends the latest stable release.

## What the first round shows

- The shape: a file tree of every new and changed file, test files and the skip helper (the test helper that turns the marker into a skip) included, the dependency direction of the modules, and a call tree where the flow is an open choice, in the form of Views.
- The shape decisions and the form of each new resource as proposals, then the not-implemented marker if no source gives one, and each missing tool; behavior decisions come last, within both limits.
- The checks, in one line: the command of the round check and the commands of the phase check, as the project writes them. Add detail only for a problem, such as a flag that you add or a check that cannot pass on a skeleton. When the project has no static check or no test runner, propose one for each.

## Shape a feature

1. Start from the caller's scenario: inputs, useful result, failure outcomes, and constraints. Propose the smallest public operation that expresses it.
2. Decide which type owns each invariant and state change, which operation coordinates the steps, and which dependency supplies an external capability. Explain these choices in the words of the domain.
3. For each module, state the responsibility that it owns and the modules that it may depend on. Dependencies point from transport and storage adapters toward the domain modules; a domain module depends on no adapter and no framework.
4. Give fields meaningful types, and expose the errors and ordering constraints that callers need.
5. Declare a small boundary interface next to the code that calls it when the dependency is an external system, storage, or something that tests replace. Otherwise use the concrete type. Show in a form that the static check verifies and that runs no code that the existing type satisfies the interface; when existing code cannot declare that, propose an adapter as a decision. Extend an existing type or interface instead of declaring a parallel one, and explain a new module or interface by the responsibility that it owns.
6. Prefer existing project code, then the standard library, then an installed dependency.

## Modules and dependencies

- Name each module and file by its responsibility, and split a growing module by responsibility. Create no `util`, `common`, `helpers`, or `misc` module.
- A module does no work when it loads and holds no mutable state.
- Every dependency is an explicit parameter of the constructor or the operation that uses it: no service locator and no global instance. Where the project uses the injection of its framework, follow it in the transport adapters.
- Inject a clock or a random source only when the domain needs a controlled value, such as an expiry time stored in a model, and not only for tests.

## Signatures and models

- Required inputs are ordinary parameters. Use an options value only when the caller really chooses optional settings. A boolean parameter that selects one of two behaviors is usually two operations.
- Whether "not found" is an absent result or an error is a material decision.
- A value of unknown shape, such as parsed external data, gets a declared type or the type that accepts every value and permits no operation without a check. A model that converts or validates input belongs at a trust boundary. Use a validation library only where the project already does.
- Money is an integer of minor units with a currency, or an exact decimal, never a binary floating-point number. A point in time carries its time zone.
- Declare one error for each failure that callers must tell apart, with the details that they need, in the error conventions of the project. The doc comment of each public operation names every error that it gives, and a dependency failure that passes through by its source. An error that replaces another keeps it as its cause.

## Synchronous or asynchronous

In a language that has both forms:

- Ask the form of each public operation as a material decision, and recommend the form of the existing entry points: an asynchronous operation makes every caller asynchronous. Ask it also when every existing entry point is asynchronous.
- A deadline and a cancellation come from the caller, in the form that the language has for them; an operation takes no timeout parameter of its own.
- A resource with a lifetime, such as a connection or a transaction, uses the scoped-resource form of the language.

## Transport adapters

A transport adapter connects a transport to a public operation: an HTTP handler, an RPC method, a queue consumer, or a CLI command. The project decides its framework, libraries, and layout.

- It translates the request into one call of a public operation and translates the result back. It holds no domain rule.
- Its doc comment names the entry point, such as the route, the RPC, or the topic, and every response outcome with its meaning.
- Each error of the contract maps to one named outcome of the transport, such as a status code.
