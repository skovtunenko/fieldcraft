"""The rules of the notes service."""

from notes.model import EmptyTitleError, Note, NoteID, Store


class NoteService:
    """Holds the note rules and stores notes through a Store."""

    def __init__(self, store: Store) -> None:
        self._store = store

    def create(self, title: str, body: str) -> Note:
        """Trim the title and store the note.

        Raises:
            EmptyTitleError: the title is blank; nothing is stored.
        """
        title = title.strip()
        if not title:
            raise EmptyTitleError("note title is empty")
        note_id = self._store.insert(title, body)
        return Note(id=note_id, title=title, body=body)

    def get(self, note_id: NoteID) -> Note:
        """Return the note.

        Raises:
            NoteNotFoundError: no note has this ID.
        """
        return self._store.get(note_id)
