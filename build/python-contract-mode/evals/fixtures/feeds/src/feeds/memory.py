"""Memory adapters of Source and Sink for tests and the demo."""

from collections.abc import Sequence

from feeds.models import Batch, Item


class MemorySource:
    """Serves fixed items in batches; the cursor is the index of the next item."""

    def __init__(self, items: Sequence[Item], batch_size: int) -> None:
        if batch_size <= 0:
            raise ValueError("batch size must be positive")
        self._items = tuple(items)
        self._batch_size = batch_size

    async def fetch(self, cursor: str | None) -> Batch:
        start = 0 if cursor is None else int(cursor)
        end = min(start + self._batch_size, len(self._items))
        if start >= end:
            return Batch(items=(), cursor=None)
        return Batch(items=self._items[start:end], cursor=str(end))


class MemorySink:
    """Records published items in order."""

    def __init__(self) -> None:
        self.published: list[Item] = []

    async def publish(self, item: Item) -> None:
        self.published.append(item)
