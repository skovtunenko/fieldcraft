"""Feed items and the batches that a source returns."""

from dataclasses import dataclass
from datetime import datetime
from typing import NewType

ItemID = NewType("ItemID", str)
"""Assigned by the source; stable across polls."""


@dataclass(frozen=True)
class Item:
    """One feed entry."""

    id: ItemID
    title: str
    link: str  # absolute URL of the entry
    published_at: datetime  # time zone aware, UTC


@dataclass(frozen=True)
class Batch:
    """The items that follow a cursor, in source order."""

    items: tuple[Item, ...]
    cursor: str | None  # position after the last item; None when the source has nothing new
