# Python contract design

## Contents

- [Shape a feature](#shape-a-feature)
- [Modules and dependencies](#modules-and-dependencies)
- [Plain forms](#plain-forms)
- [No default values](#no-default-values)
- [Signatures and models](#signatures-and-models)
- [Protocols at boundaries](#protocols-at-boundaries)
- [Exceptions as part of the contract](#exceptions-as-part-of-the-contract)
- [Sync or async](#sync-or-async)
- [Transport adapters](#transport-adapters)

Use these conventions when the project has none of its own; a project convention always wins. The plain rules of the mode hold for every new declaration. The project's declared minimum Python, such as `requires-python`, sets the syntax and typing features. For a new project the version is a decision; recommend the latest stable release.

## Shape a feature

1. Start from the caller's scenario: inputs, useful result, failure outcomes, and constraints. Propose the smallest public operation that expresses it.
2. Place responsibilities deliberately, in the domain's terms: which class owns each invariant and state change, which function coordinates steps, and which dependency supplies an external capability.
3. Draw the module boundaries. For each module, state the responsibility it owns and the modules it may import. Dependencies point from transport and storage adapters toward the domain modules; a domain module imports no adapter or framework module. Python does not enforce module visibility or stop a wrong-direction import before run time, so the direction is a decision that the contract shows.
4. Design models and signatures around those responsibilities. Give fields meaningful types; explain their units, identity, optionality, or lifecycle when relevant. Expose the exceptions and ordering constraints callers need.
5. Keep dependencies explicit. Declare a small consumer-side `Protocol` when existing code is an external system, storage, or a dependency that tests replace; otherwise use the concrete class. Extend an existing type or protocol instead of declaring a parallel one.
6. Prefer existing project code, then the standard library, then an installed dependency.

## Modules and dependencies

- Name each module by its responsibility, such as `models.py`, `service.py`, or `errors.py`, and split a module that grows into modules by responsibility. A `utils`, `common`, `helpers`, or `misc` module owns no responsibility that a reviewer can check: do not create one.
- Public names carry no leading underscore and are listed in the package's `__all__`. Private modules and names start with `_`.
- A module only declares classes, functions, and `UPPER_CASE` constants. It does no work at import and holds no module-level mutable state.
- Every dependency is an explicit parameter of the constructor or the function that uses it. The composition root, `main()` or the app factory, constructs each dependency and passes it. Where the project uses its framework's injection, such as FastAPI `Depends`, that injection is the convention in the transport adapters.
- Inject a clock or a random source only when the domain needs a controlled value, such as an expiry time stored in a model. A test that only needs a fixed wall-clock time uses the project's time-mocking tool.

## Plain forms

Each mechanism below hides behavior; propose its plain form instead.

| Mechanism | Why it hides behavior | Plain form |
| --- | --- | --- |
| Metaclass | Class creation runs code that the class body does not show | `@dataclass`, or a factory function |
| Descriptor (`__get__`, `__set__`) | Attribute access runs code that the reader does not see | A method, or a plain attribute |
| `__getattr__`, `__getattribute__`, dynamic `setattr` | Names exist only at run time; the type checker loses their types | Declared attributes and methods |
| Monkeypatching | Behavior depends on which code ran first | An injected dependency |
| Decorator that changes a signature or the flow: retry, transaction, argument injection, error suppression | The call site and the checker see neither the real parameters nor the control flow | An explicit call or `with` statement in the body, named in its intent |
| `*args`, `**kwargs` | The real parameters are hidden from the reviewer and the checker | Named parameters, or an options dataclass |
| `Any` | It turns off type checking for the value | `object`, narrowed before use, for a value of unknown shape; otherwise a declared type, a type parameter, or a `Protocol` |
| Inheritance for code reuse, mixins | Behavior is spread over the method resolution order | Composition: receive the helper as a dependency |
| Import-time work, registration at import, module-level mutable state | Behavior depends on which modules were imported, and in which order | Construction in the composition root; an explicit mapping passed as a dependency |
| Global singleton, service locator | The dependency appears in no signature | A constructor parameter |
| Operator overloading for a domain action | The operator reads as arithmetic and hides the action | A named method, such as `order.add_item(item)` |

These stay allowed because they are declarative and visible: `@dataclass`, `Protocol`, `Enum`, context managers, plain module-level functions instead of `@staticmethod`, `@classmethod` for a named constructor, `@override`, an exception hierarchy, and a base class that a framework requires. A `@property` is only a cheap read with no side effect; I/O, expensive work, or a state change is a method. Instead of `@overload`, write separate named functions. `functools.cache` and `lru_cache` are behavior: write caching in the intent of the body, not in the contract.

An `object` value before and after the check that narrows it:

```py
def load_schema(path: Path) -> dict[str, object]:
    loaded: object = json.loads(path.read_text(encoding="utf-8"))
    assert isinstance(loaded, dict)
    return loaded
```

## No default values

Every parameter and every dataclass field is required. The call site then shows every value, a new option cannot change existing callers silently, and no default is evaluated once and shared between calls. Model an optional value in one of these forms:

- Absence with one meaning: a required `X | None`; its docstring defines `None`.
- A separate behavior: a separate function, such as `load()`, `load_cached()`.
- Settings that travel together: an options dataclass with required fields.
- Absence that must differ from `None`, such as "keep" versus "clear": a dedicated sentinel. From 3.15, declare `UNSET = sentinel("UNSET")` and annotate `str | None | UNSET`; before 3.15, declare a one-member `Enum`, `class Unset(Enum): UNSET = "UNSET"`, and annotate `str | None | Unset`.

```py
# Hides two decisions at every call site:
def cancel(self, order_id: OrderId, reason: str = "", notify: bool = True) -> None: ...

# Every caller states every value:
def cancel(self, order_id: OrderId, *, reason: CancelReason | None) -> None: ...
```

A default remains only where a signature outside the feature forces it. An override keeps its base signature, defaults included. A transport adapter keeps the form its framework reads; FastAPI, for example, reads optionality from the default. Keep the default at that edge: the adapter passes every value to an operation whose parameters are all required. In a published library, a new required parameter breaks every caller: a material decision to ask, not to assume.

## Signatures and models

- Annotate every parameter and result, `-> None` included. Write `X | None` and builtin generics such as `list[OrderItem]`; from 3.12, write generics as `class Repo[T]:` instead of `TypeVar`.
- Parameters after the obvious subject are keyword-only (`*`). A `bool` parameter is always keyword-only; two behaviors are usually two functions.
- A `None` result means an absence that is not a failure. Whether "not found" is `None` or an exception is a material decision.
- Follow the project's docstring style; otherwise write a summary line and a `Raises:` list. State what the signature does not: effects, ordering, invariants, idempotency, and units or time zones that the type lacks.
- A domain value is a `@dataclass(frozen=True, slots=True, kw_only=True)`. Frozen is shallow, so a collection field is a `tuple` or a `frozenset`, or from 3.15 a `frozendict`.
- A validating model, such as pydantic, msgspec, or attrs, converts input at a trust boundary, and only where the project already uses that library.
- An identifier is a `NewType`, such as `OrderId = NewType("OrderId", str)`. A closed set that is stored or sent is an `Enum`, or a `StrEnum` for a string wire value; a closed set inside one signature is a `Literal`.
- Money is integer minor units with a currency, or a `Decimal` built from a string, never a `float`. A point in time is a timezone-aware `datetime`.

## Protocols at boundaries

Declare a small `Protocol` in the module that consumes it, next to the code that calls it. Each method has a `...` body and a docstring that states the behavior and the exceptions. Check conformance statically in the module that knows both types, the adapter module or the composition root. The block never runs; type checkers such as ty, pyright, and mypy report a missing or wrong method at that line:

```py
if TYPE_CHECKING:
    _memory_inventory: type[Inventory] = MemoryInventory
```

Give each check its own name. Declare a protocol method that yields items asynchronously without `async`, as `def items(self) -> AsyncIterator[Item]: ...`: with `async` it declares a coroutine, and an async generator does not conform to it.

Leave `@runtime_checkable` off a contract protocol: its `isinstance` check compares attribute names, not signatures. Use an abstract base class only where the project already uses them.

## Exceptions as part of the contract

- Declare one base exception per package, derived from `Exception`, or reuse the project's base. Names end in `Error`. Declare one subclass for each failure that callers must tell apart, with attributes for its details.
- Write an exception as a plain class whose `__init__` passes its values positionally, as in `super().__init__(product_id, available)`, then assigns them as attributes. A keyword-only or frozen-dataclass exception fails to unpickle across processes, and a frozen one rejects `add_note()`. This is the one exemption from keyword-only parameters.
- List every contract exception in the docstring of each public operation, and chain a translated exception with `raise ... from exc`. List a dependency failure that passes through unchanged by its source, such as "any exception of `Payments.refund`, unchanged".
- Raise an `ExceptionGroup` only where the contract exposes several failures of one call, such as concurrent steps, or a failed step and its failed compensation. Use a result-object error style only where the project has it.

## Sync or async

- Write a new operation async when it does infrastructure, service, orchestration, or external I/O work, and sync when it is a pure function, a calculation, a validation, or a data transformation, unless its callers or the framework impose the other form: `async def` only where the operation needs asynchronous execution, never with blocking I/O in the event loop, and one API has one form, never a sync and an async version. Name the form of each new public operation in one line of the first round, and ask it as a decision only when the user objects.
- The caller sets the timeout, for example with `asyncio.timeout()`, so an operation takes no `timeout` parameter. A sync client gets its timeout when the composition root constructs it. The docstring of an async operation states what a cancellation leaves behind.
- A resource with a lifetime, such as a connection or a transaction, is a context manager, so the `with` statement shows its lifetime.

## Transport adapters

A transport adapter connects a transport to a public operation: an HTTP handler, an RPC method, a queue consumer, or a CLI command. The project decides its framework, libraries, and layout. For every transport:

- The adapter translates the request into one call of a public operation and translates the result back. It holds no domain rule.
- Its docstring names the entry point, such as the route, the RPC, or the topic, and every response outcome with its meaning.
- Each exception of the contract maps to one named outcome of the transport, such as a status code.
- An adapter stub lists the `TODO(contract)` steps and gives the not-implemented response of the transport, for example HTTP status 501 or gRPC code `UNIMPLEMENTED`.
