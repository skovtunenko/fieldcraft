# Contract design

Use these conventions when you design a contract and the project has no convention of its own. A project convention always wins. Each rule makes the contract easier to review or keeps it stable while bodies are regenerated. The minimum language version that the project supports sets the syntax and the features that you use; for a new project the version is a decision, and the recommendation is the latest stable release.

## Shape a feature

1. Start from the caller's scenario: inputs, useful result, failure outcomes, and constraints. Propose the smallest public operation that expresses it.
2. Place responsibilities deliberately, in the domain's terms: which type owns each invariant and state change, which operation coordinates steps, and which dependency supplies an external capability.
3. Draw the module boundaries. For each module, state the responsibility it owns and the modules it may depend on. Dependencies point from transport and storage adapters toward the domain modules; a domain module depends on no adapter and no framework. Where the language does not stop a dependency in the wrong direction, the contract map is the only place that shows the direction.
4. Design models and signatures around those responsibilities. Give fields meaningful types; explain their units, identity, optionality, or lifecycle when relevant. Expose the errors and ordering constraints callers need. Reuse project conventions and types.
5. Keep dependencies explicit. Declare a small boundary interface on the side of its consumer, next to the code that calls it, when existing code is an external system, storage, or a dependency that tests replace; otherwise use the concrete type. Assert that the existing type satisfies the interface in a form that the static check verifies and that runs no code. When existing code cannot declare that it satisfies a new interface, propose an adapter as a decision, and assert the adapter. Extend an existing type or interface instead of declaring a parallel one. Explain a new module or interface by the responsibility it owns.
6. Prefer existing project code, then the standard library, then an installed dependency.

## Modules and dependencies

- Name each module and file by its responsibility, and split a module that grows into files by responsibility. A `util`, `common`, `helpers`, or `misc` module owns no responsibility that a reviewer can check: do not create one.
- A module only declares. It does no work when it loads, and it holds no mutable state.
- Every dependency is an explicit parameter of the constructor or the operation that uses it. The composition root constructs each dependency and passes it; there is no service locator and no global instance. Where the project uses the injection of its framework, that injection is the convention in the transport adapters.
- Inject a clock or a random source only when the domain needs a controlled value, such as an expiry time stored in a model. Add none only for tests.

## Signatures and models

- Required inputs are ordinary parameters. Use an options value only when the caller really chooses optional settings.
- A boolean parameter that selects one of two behaviors is usually two operations.
- Whether "not found" is an absent result or an error is a material decision.
- A model that converts or validates input belongs at a trust boundary, and it uses a validation library only where the project already uses one.
- Money is an integer of minor units with a currency, or an exact decimal, never a binary floating-point number. A point in time carries its time zone.

## Errors as part of the contract

- Declare one error for each failure that callers must tell apart, with the details that callers need. Reuse the base error and the error conventions of the project.
- Name in the doc comment of each public operation every error that it gives. Name a dependency failure that passes through unchanged by its source.
- An error that replaces another keeps the replaced one as its cause.

## Synchronous or asynchronous

In a language that has both forms:

- Ask the form of each public operation as a material decision, and recommend the form of the existing entry points: an asynchronous operation makes every caller asynchronous. Ask it also when every existing entry point is asynchronous: the existing form is the proposal, not a settled decision.
- A deadline and a cancellation come from the caller, in the form that the language has for them; an operation takes no timeout parameter of its own.
- A resource with a lifetime, such as a connection or a transaction, uses the scoped-resource form of the language, so that the code shows its lifetime.

## Transport adapters

A transport adapter connects a transport to a public operation: an HTTP handler, an RPC method, a queue consumer, or a CLI command. The project decides its framework, libraries, and layout. For every transport:

- The adapter translates the request into one call of a public operation and translates the result back. It holds no domain rule.
- Its doc comment names the entry point, such as the route, the RPC, or the topic, and every response outcome with its meaning.
- Each error of the contract maps to one named outcome of the transport, such as a status code.
- An adapter stub lists the `TODO(contract)` steps and gives the not-implemented response of the transport, for example HTTP status 501 or the RPC status "unimplemented".
