# Python rules

These rules of the mode go against common habits of Python code. They hold for every new declaration, test code included. Where existing project code or a framework imposes the other form, follow it there and name it in the round report.

Write a new operation async when it does infrastructure, service, orchestration, or external I/O work, and sync when it is a pure function, a calculation, a validation, or a data transformation: `async def` only where the operation needs asynchronous execution, never with blocking I/O in the event loop, and one API has one form, never a sync and an async version. Name the form of each new public operation in one line of the first round, and ask it as a decision only when the user objects; in Python this replaces the question on the form in the contract design reference.

## The not-implemented marker

A stub raises the builtin `NotImplementedError`: it is the marker that the language provides, and linters and type checkers know it. Ask no question about it, and declare no subclass of it. A marker that the user or the project names still comes first.

## No default values

Every new parameter and every new field is required, also in a test double and a test helper. The call site then shows every value, and a new option cannot change an existing caller silently. Model an optional value in one of these forms:

- Absence with one meaning: a required `X | None`; its docstring defines `None`.
- A separate behavior: a separate function, such as `load()` and `load_cached()`.
- Settings that travel together: an options dataclass with required fields.

A default remains only where a signature outside the feature forces it: an override keeps the signature of its base, and a transport adapter keeps the form that its framework reads. Keep the default at that edge, and name each forced default in the round report.

```py
# Hides two decisions at every call site:
def cancel(self, order_id: OrderId, reason: str = "", notify: bool = True) -> None: ...

# Every caller states every value:
def cancel(self, order_id: OrderId, *, reason: CancelReason | None) -> None: ...
```

## No `Any`

In Python, `Any` is the type that switches the static check off, and `object` is the type that accepts every value and permits no operation without a check. Write a JSON object of unknown shape as `dict[str, object]`, after one check that it is a dict. Annotate any other value of unknown shape, such as the result of an untyped library, as `object`, and narrow it before use; otherwise use a declared type, a type parameter, or a `Protocol`.

```py
def load_schema(path: Path) -> dict[str, object]:
    loaded: object = json.loads(path.read_text(encoding="utf-8"))
    assert isinstance(loaded, dict)
    return loaded
```

## Plain code

New code shows its behavior at the declaration and at the call site. A design that seems to need a metaclass, a descriptor, dynamic attribute access, a decorator that changes a signature or the flow, `*args` or `**kwargs`, inheritance for code reuse, or work at import time has a plain form with functions, dataclasses, protocols, and explicit calls: propose that form. When the user asks for one of these mechanisms, or for a default value, ask it as a decision that recommends the plain form.

Before sending a reply, check also: every new parameter and field is required and has a type other than `Any`, or the round report names its forced default.
