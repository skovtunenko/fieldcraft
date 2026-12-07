"""The polling loop and the boundary protocols it consumes."""

import asyncio
import logging
from datetime import timedelta
from typing import Protocol

from feeds.models import Batch, Item, ItemID

logger = logging.getLogger(__name__)


class Source(Protocol):
    """Returns the items that follow a cursor."""

    async def fetch(self, cursor: str | None) -> Batch:
        """Return the batch after the cursor; None asks for the first batch.

        Raises:
            SourceUnavailableError: the source did not answer.
        """
        ...


class Sink(Protocol):
    """Accepts published items."""

    async def publish(self, item: Item) -> None:
        """Publish one item.

        Raises:
            PublishError: the sink did not accept the item.
        """
        ...


class Poller:
    """Polls a source and publishes each new item to a sink once per process."""

    def __init__(self, source: Source, sink: Sink, interval: timedelta) -> None:
        self._source = source
        self._sink = sink
        self._interval = interval
        self._cursor: str | None = None
        self._published: set[ItemID] = set()

    async def poll_once(self) -> int:
        """Fetch the batch after the cursor and publish its new items in source order.

        The cursor advances only after every item of the batch is published.
        After a failure, the next poll fetches the same batch again and skips
        the items that were already published. Cancellation leaves the cursor
        unchanged, so a retry is safe.

        Returns:
            The number of items published by this call.

        Raises:
            SourceUnavailableError: the source did not answer; nothing changed.
            PublishError: the sink refused an item; earlier items of the batch stay published.
        """
        batch = await self._source.fetch(self._cursor)
        published = 0
        for item in batch.items:
            if item.id in self._published:
                continue
            await self._sink.publish(item)
            self._published.add(item.id)
            published += 1
        if batch.cursor is not None:
            self._cursor = batch.cursor
        return published

    async def run(self, stop: asyncio.Event) -> None:
        """Poll until `stop` is set, with the interval between polls.

        A failed poll is logged and does not end the loop; the next poll
        retries it. Cancellation ends the loop at once.
        """
        while not stop.is_set():
            try:
                await self.poll_once()
            except Exception:
                # The loop must survive any failure of one poll; the log keeps it visible.
                logger.exception("poll failed")
            try:
                await asyncio.wait_for(stop.wait(), timeout=self._interval.total_seconds())
            except TimeoutError:
                continue
