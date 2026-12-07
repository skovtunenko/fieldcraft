"""Memory implementation of Store."""

import threading

from notes.model import Note, NoteID, NoteNotFoundError


class MemoryStore:
    """Keeps notes in memory. The tests use it."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._next = 0
        self._notes: dict[NoteID, Note] = {}

    def insert(self, title: str, body: str) -> NoteID:
        with self._lock:
            self._next += 1
            note_id = NoteID(self._next)
            self._notes[note_id] = Note(id=note_id, title=title, body=body)
            return note_id

    def get(self, note_id: NoteID) -> Note:
        with self._lock:
            note = self._notes.get(note_id)
            if note is None:
                raise NoteNotFoundError(note_id)
            return note
