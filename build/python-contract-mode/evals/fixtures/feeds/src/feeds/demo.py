"""Composition root of the demo: poll a memory source until it has nothing new."""

import asyncio
from datetime import UTC, datetime, timedelta

from feeds.memory import MemorySink, MemorySource
from feeds.models import Item, ItemID
from feeds.poller import Poller


async def run_demo() -> str:
    """Poll three items in batches of two and describe what was published."""
    published_at = datetime(2026, 12, 1, tzinfo=UTC)
    items = [
        Item(id=ItemID(f"item-{n}"), title=f"Item {n}", link=f"https://example.com/{n}", published_at=published_at)
        for n in range(1, 4)
    ]
    sink = MemorySink()
    poller = Poller(MemorySource(items, 2), sink, timedelta(seconds=1))
    counts = [await poller.poll_once() for _ in range(3)]
    return f"polls={counts} published={[item.id for item in sink.published]}"


def main() -> None:
    """Run the demo and print its result."""
    print(asyncio.run(run_demo()))


if __name__ == "__main__":
    main()
