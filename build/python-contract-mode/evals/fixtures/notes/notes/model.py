"""The note model, its exceptions, and the Store protocol."""

from dataclasses import dataclass
from typing import NewType, Protocol

NoteID = NewType("NoteID", int)
"""Assigned by the store."""


class NotesError(Exception):
    """Base class of the domain failures of the notes service."""


class NoteNotFoundError(NotesError):
    """No note has this ID."""


class EmptyTitleError(NotesError):
    """The note title is blank."""


@dataclass(frozen=True)
class Note:
    """One stored note."""

    id: NoteID
    title: str
    body: str


class Store(Protocol):
    """Persists notes. SQLiteStore and MemoryStore implement it."""

    def insert(self, title: str, body: str) -> NoteID: ...

    def get(self, note_id: NoteID) -> Note: ...
