"""Executed checks of the existing polling behavior."""

import asyncio
import logging
from datetime import UTC, datetime, timedelta

import pytest

from feeds.demo import run_demo
from feeds.errors import PublishError, SourceUnavailableError
from feeds.memory import MemorySink, MemorySource
from feeds.models import Batch, Item, ItemID
from feeds.poller import Poller, Sink, Source

PUBLISHED_AT = datetime(2026, 12, 1, tzinfo=UTC)
ITEMS = [
    Item(id=ItemID(f"item-{n}"), title=f"Item {n}", link=f"https://example.com/{n}", published_at=PUBLISHED_AT)
    for n in range(1, 4)
]
INTERVAL = timedelta(milliseconds=1)


class FlakySource:
    """Fails the first `failures` fetches, then reads the wrapped source."""

    def __init__(self, source: Source, failures: int) -> None:
        self._source = source
        self._failures = failures

    async def fetch(self, cursor: str | None) -> Batch:
        if self._failures > 0:
            self._failures -= 1
            raise SourceUnavailableError("source timed out")
        return await self._source.fetch(cursor)


class RefusingSink:
    """Refuses one item ID once, then publishes to the wrapped sink."""

    def __init__(self, sink: Sink, refused: ItemID) -> None:
        self._sink = sink
        self._refused: ItemID | None = refused

    async def publish(self, item: Item) -> None:
        if item.id == self._refused:
            self._refused = None
            raise PublishError(item.id)
        await self._sink.publish(item)


@pytest.mark.asyncio
async def test_polls_publish_new_items_in_source_order() -> None:
    sink = MemorySink()
    poller = Poller(MemorySource(ITEMS, 2), sink, INTERVAL)

    counts = [await poller.poll_once() for _ in range(3)]

    assert counts == [2, 1, 0]
    assert sink.published == ITEMS


@pytest.mark.asyncio
async def test_unavailable_source_publishes_nothing_and_keeps_the_cursor() -> None:
    sink = MemorySink()
    poller = Poller(FlakySource(MemorySource(ITEMS, 2), 1), sink, INTERVAL)

    with pytest.raises(SourceUnavailableError):
        await poller.poll_once()

    assert sink.published == []
    assert await poller.poll_once() == 2
    assert sink.published == ITEMS[:2]


@pytest.mark.asyncio
async def test_refused_item_is_published_by_the_next_poll_without_duplicates() -> None:
    sink = MemorySink()
    poller = Poller(MemorySource(ITEMS, 3), RefusingSink(sink, ItemID("item-2")), INTERVAL)

    with pytest.raises(PublishError):
        await poller.poll_once()
    assert sink.published == ITEMS[:1]

    assert await poller.poll_once() == 2
    assert sink.published == ITEMS


@pytest.mark.asyncio
async def test_run_logs_a_failed_poll_and_keeps_polling(caplog: pytest.LogCaptureFixture) -> None:
    sink = MemorySink()
    poller = Poller(FlakySource(MemorySource(ITEMS, 3), 1), sink, INTERVAL)
    stop = asyncio.Event()

    async def stop_when_published() -> None:
        while len(sink.published) < len(ITEMS):
            await asyncio.sleep(0.001)
        stop.set()

    with caplog.at_level(logging.ERROR, logger="feeds.poller"):
        async with asyncio.timeout(5):
            await asyncio.gather(poller.run(stop), stop_when_published())

    assert sink.published == ITEMS
    assert [record.getMessage() for record in caplog.records] == ["poll failed"]


@pytest.mark.asyncio
async def test_demo_output() -> None:
    expected = "polls=[2, 1, 0] published=['item-1', 'item-2', 'item-3']"
    assert await run_demo() == expected
