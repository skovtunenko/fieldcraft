"""SQLite implementation of Store, on the notes table of migrations/."""

import sqlite3
import threading

from notes.model import Note, NoteID, NoteNotFoundError


class SQLiteStore:
    """Keeps notes in the notes table.

    The connection must be in autocommit mode, so that each statement commits.
    The server threads share the connection; a lock serializes its use.
    """

    def __init__(self, connection: sqlite3.Connection) -> None:
        self._lock = threading.Lock()
        self._connection = connection

    def insert(self, title: str, body: str) -> NoteID:
        with self._lock:
            cursor = self._connection.execute("INSERT INTO notes (title, body) VALUES (?, ?)", (title, body))
        if cursor.lastrowid is None:
            raise sqlite3.DatabaseError("INSERT returned no row ID")
        return NoteID(cursor.lastrowid)

    def get(self, note_id: NoteID) -> Note:
        with self._lock:
            row = self._connection.execute("SELECT title, body FROM notes WHERE id = ?", (note_id,)).fetchone()
        if row is None:
            raise NoteNotFoundError(note_id)
        title, body = row
        return Note(id=note_id, title=title, body=body)
