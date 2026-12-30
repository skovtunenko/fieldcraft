# Python contract design

## Contents

- [What the first round shows](#what-the-first-round-shows)
- [Shape a feature](#shape-a-feature)
- [Modules and dependencies](#modules-and-dependencies)
- [Plain forms](#plain-forms)
- [No default values](#no-default-values)
- [Signatures and models](#signatures-and-models)
- [Protocols at boundaries](#protocols-at-boundaries)
- [Exceptions as part of the contract](#exceptions-as-part-of-the-contract)
- [Sync or async](#sync-or-async)
- [Transport adapters](#transport-adapters)

A project convention always wins over the conventions below; only the plain rules of the mode hold for every new declaration. The project's declared minimum Python, such as `requires-python`, sets the syntax and typing features. For a new project the version is a decision; recommend the latest stable release.

## What the first round shows

- The shape: a file tree of every new and changed file, test files and the skip hook (`conftest.py`) included, the dependency direction of the modules, and a call tree where the flow is an open choice, in the form of [Views](views.md).
- The shape decisions and the form of each new resource as proposals, then a type checker and a test runner if the project has none; behavior decisions come last, within both limits. If the project uses uv and has no type checker, recommend `uv check`: it runs ty and adds no dependency, but it is experimental.
- The sync or async form of each new public operation, in one line and not as a proposal.
- The checks, in one line: the command of the round check and the commands of the phase check, each copied from the project's documentation, task file, or instructions. When the project has a task runner, name its targets, such as `make typecheck` and `make test`, and not the tools behind them. Add detail only for a problem, such as a flag that you add or a check that cannot pass on a skeleton.

## Shape a feature

1. Start from the caller's scenario: inputs, useful result, failure outcomes, and constraints. Propose the smallest public operation that expresses it.
2. Place each responsibility in the domain's terms: which class owns each invariant and state change, which function coordinates steps, and which dependency supplies an external capability.
3. Point the dependencies from transport and storage adapters toward the domain modules; a domain module imports no adapter or framework module. Python stops no wrong-direction import, so the direction is a decision that the contract shows.
4. Prefer existing project code, then the standard library, then an installed dependency.

## Modules and dependencies

- Name each module by its responsibility, such as `models.py`, `service.py`, or `errors.py`. A `utils`, `common`, `helpers`, or `misc` module owns none: do not create one.
- Public names carry no leading underscore and are listed in the package's `__all__`. Private modules and names start with `_`.
- A module declares classes, functions, and `UPPER_CASE` constants.
- Every dependency is an explicit parameter of the constructor or the function that uses it. The composition root, `main()` or the app factory, constructs and passes it. A framework's own injection, such as FastAPI `Depends`, is the convention in the transport adapters that use it.
- Inject a clock or a random source only when the domain needs a controlled value, such as an expiry time stored in a model. A test that only needs a fixed time uses the project's time-mocking tool.

## Plain forms

**Plain** code shows its behavior at the declaration and at the call site. Each mechanism below hides behavior; propose its plain form instead. Where existing code or a framework imposes the mechanism, follow it there and name it in the round report.

| Mechanism | Plain form |
| --- | --- |
| Metaclass | `@dataclass`, or a factory function |
| Descriptor (`__get__`, `__set__`) | A method, or a plain attribute |
| `__getattr__`, `__getattribute__`, dynamic `setattr` | Declared attributes and methods |
| Monkeypatching | An injected dependency |
| Decorator that changes a signature or the flow: retry, transaction, argument injection, error suppression | An explicit call or `with` statement in the body, named in its intent |
| `*args`, `**kwargs` | Named parameters, or an options dataclass |
| `Any` | `dict[str, object]` for a JSON object of unknown shape; `object`, narrowed before use, for any other value of unknown shape; otherwise a declared type, a type parameter, or a `Protocol` |
| Inheritance for code reuse, mixins | Composition: receive the helper as a dependency |
| Import-time work, registration at import, module-level mutable state | Construction in the composition root; an explicit mapping passed as a dependency |
| Global singleton, service locator | A constructor parameter |
| Operator overloading for a domain action | A named method, such as `order.add_item(item)` |
| `@overload` | Separate named functions |

These stay allowed because they are declarative and visible: `@dataclass`, `Protocol`, `Enum`, context managers, `@classmethod` for a named constructor, `@override`, an exception hierarchy, and a base class that a framework requires. Write a module-level function instead of a `@staticmethod`. A `@property` is only a cheap read with no side effect. `functools.cache` and `lru_cache` are behavior: write caching in the intent.

An `object` value before and after the check that narrows it:

```py
def load_schema(path: Path) -> dict[str, object]:
    loaded: object = json.loads(path.read_text(encoding="utf-8"))
    assert isinstance(loaded, dict)
    return loaded
```

## No default values

A required parameter shows every value at the call site, and a new option cannot change existing callers silently. Model an optional value in one of these forms:

- Absence with one meaning: a required `X | None`; its docstring defines `None`.
- A separate behavior: a separate function, such as `load()` and `load_cached()`.
- Settings that travel together: an options dataclass with required fields.
- Absence that must differ from `None`, such as "keep" versus "clear": a dedicated sentinel. From 3.15, declare `UNSET = sentinel("UNSET")` and annotate `str | None | UNSET`; before 3.15, declare a one-member `Enum`, `class Unset(Enum): UNSET = "UNSET"`, and annotate `str | None | Unset`.

```py
# Hides two decisions at every call site:
def cancel(self, order_id: OrderId, reason: str = "", notify: bool = True) -> None: ...

# Every caller states every value:
def cancel(self, order_id: OrderId, *, reason: CancelReason | None) -> None: ...
```

An override keeps its base signature, defaults included, and a transport adapter keeps the form that its framework reads: FastAPI, for example, reads optionality from the default. Keep the default at that edge: the adapter passes every value to an operation whose parameters are all required. In a published library, a new required parameter breaks every caller: ask it as a material decision.

## Signatures and models

- From 3.12, write generics as `class Repo[T]:` instead of `TypeVar`.
- Parameters after the obvious subject are keyword-only (`*`). A `bool` parameter is always keyword-only; two behaviors are usually two functions.
- A `None` result means an absence that is not a failure. Whether "not found" is `None` or an exception is a material decision.
- Follow the project's docstring style; otherwise write a summary line and a `Raises:` list. Name units and time zones that the type lacks.
- A domain value is a `@dataclass(frozen=True, slots=True, kw_only=True)`. Frozen is shallow, so a collection field is a `tuple` or a `frozenset`, or from 3.15 a `frozendict`.
- A validating model, such as pydantic, msgspec, or attrs, converts input at a trust boundary, and only where the project already uses that library.
- An identifier is a `NewType`, such as `OrderId = NewType("OrderId", str)`. A closed set that is stored or sent is an `Enum`, or a `StrEnum` for a string wire value; a closed set inside one signature is a `Literal`.
- Money is integer minor units with a currency, or a `Decimal` built from a string, never a `float`. A point in time is a timezone-aware `datetime`.

## Protocols at boundaries

Declare a small `Protocol` only when the dependency is an external system, storage, or something that tests replace; otherwise use the concrete class. It lives in the module that consumes it. Each method has a `...` body and a docstring that states the behavior and the exceptions. Check conformance statically in the module that knows both types, the adapter module or the composition root; each check has its own name:

```py
if TYPE_CHECKING:
    _memory_inventory: type[Inventory] = MemoryInventory
```

- Declare a protocol method that yields items asynchronously without `async`, as `def items(self) -> AsyncIterator[Item]: ...`: with `async` it declares a coroutine, and an async generator does not conform to it.
- Leave `@runtime_checkable` off: its `isinstance` check compares attribute names, not signatures.
- Use an abstract base class only where the project already uses them.

## Exceptions as part of the contract

- Declare one base exception per package, derived from `Exception`, or reuse the project's base. Names end in `Error`. Declare one subclass for each failure that callers must tell apart, with attributes for its details.
- Write an exception as a plain class whose `__init__` passes its values positionally, as in `super().__init__(product_id, available)`, then assigns them as attributes. A keyword-only or frozen-dataclass exception fails to unpickle across processes, and a frozen one rejects `add_note()`. This is the one exemption from keyword-only parameters.
- List every contract exception in the docstring of each public operation, and chain a translated exception with `raise ... from exc`. List a dependency failure that passes through unchanged by its source, such as "any exception of `Payments.refund`, unchanged".
- Raise an `ExceptionGroup` only where the contract exposes several failures of one call, such as concurrent steps, or a failed step and its failed compensation. Use a result-object error style only where the project has it.

## Sync or async

- A new operation is async when it does infrastructure, service, orchestration, or external I/O work, and sync when it is a pure function, a calculation, a validation, or a data transformation, unless its callers or the framework impose the other form. Do no blocking I/O in the event loop, and never write a sync and an async version of one API. Ask the form as a decision only when the user objects to the line that names it.
- The caller sets the timeout, for example with `asyncio.timeout()`, so an operation takes no `timeout` parameter. A sync client gets its timeout when the composition root constructs it.
- A resource with a lifetime, such as a connection or a transaction, is a context manager.

## Transport adapters

A transport adapter connects a transport to a public operation: an HTTP handler, an RPC method, a queue consumer, or a CLI command.

- The adapter translates the request into one call of a public operation and translates the result back. It holds no domain rule.
- Its docstring names the entry point, such as the route, the RPC, or the topic, and every response outcome with its meaning.
- Each exception of the contract maps to one named outcome of the transport, such as a status code.
