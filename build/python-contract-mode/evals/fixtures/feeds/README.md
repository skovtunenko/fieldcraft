# Feed poller

This project is a working source project for the python-contract-mode
evaluations that need asynchronous code, a project not-implemented exception,
a broad exception handler in existing code, and commands in a `Makefile`. It is
a uv project with no runtime dependency; its development tools are mypy,
pytest, and pytest-asyncio.

## Existing behavior

`Poller.poll_once` fetches the batch after the current cursor from a `Source`
and publishes each item that this process has not published yet to a `Sink`,
in source order. The cursor advances only after every item of the batch is
published. After a failure, the next poll fetches the same batch again and
skips the items that were already published.

`Poller.run` polls until its `stop` event is set and waits the interval between
polls. Its loop catches every `Exception` of one poll, logs it as
`poll failed`, and continues. Cancellation ends the loop at once.

`Source` and `Sink` are `Protocol`s with async methods. `MemorySource` and
`MemorySink` serve the tests and the demo. No adapter talks to a network
service yet.

`errors.py` declares `NotImplementedYetError`, a subclass of
`NotImplementedError`. The team raises it from every planned body.

## Team conventions

- `mypy --strict` passes on `src` and `tests`.
- Records are frozen dataclasses; boundaries are `Protocol`s in the module
  that consumes them (`poller.py`).
- Domain failures derive from `FeedsError`.
- No parameter and no dataclass field has a default value.
- Async tests carry `@pytest.mark.asyncio` (strict mode).

## Source map

| File | Responsibility |
| --- | --- |
| `src/feeds/models.py` | Item, item ID, and batch |
| `src/feeds/errors.py` | Domain exceptions and `NotImplementedYetError` |
| `src/feeds/poller.py` | `Source` and `Sink` protocols and the polling loop |
| `src/feeds/memory.py` | Memory adapters of `Source` and `Sink` |
| `src/feeds/demo.py` | Composition root of the demo |
| `tests/test_poller.py` | Executed checks of the existing behavior |

Module dependencies point one way: `models` and `errors` import nothing of the
project; `poller` and `memory` import `models`; `demo` imports `memory`,
`models`, and `poller`.

## Checks

The `Makefile` holds the commands; each runs its tool through uv. From this
folder, run:

```bash
make check
make demo
```

`make check` runs `make typecheck` (`uv run mypy --strict src tests`) and then
`make test` (`uv run pytest`). The demo polls three items in batches of two.
Its output is:

```text
polls=[2, 1, 0] published=['item-1', 'item-2', 'item-3']
```

## Local scope

The published set lives in memory, so a restarted process publishes items
again. The fixture models one process, no message queue, and no persistence.
