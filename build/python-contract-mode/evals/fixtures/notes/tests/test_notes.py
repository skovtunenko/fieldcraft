"""Executed checks of the existing notes behavior."""

import json
import sqlite3
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path

from notes.memstore import MemoryStore
from notes.migrate import MIGRATIONS, migrate
from notes.model import EmptyTitleError, Note, NoteID, NoteNotFoundError
from notes.service import NoteService
from notes.sqlstore import SQLiteStore
from notes.web import make_handler


class NoteServiceTest(unittest.TestCase):
    def test_create(self) -> None:
        cases: list[tuple[str, str, str | None, type[Exception] | None]] = [
            ("trims the title", "  plan  ", "plan", None),
            ("blank title", "   ", None, EmptyTitleError),
        ]
        for name, title, expected_title, expected_error in cases:
            with self.subTest(name):
                service = NoteService(MemoryStore())
                if expected_error is not None:
                    with self.assertRaises(expected_error):
                        service.create(title, "body")
                    continue
                note = service.create(title, "body")
                self.assertEqual(note.title, expected_title)
                self.assertEqual(service.get(note.id), note)

    def test_get_missing_note(self) -> None:
        with self.assertRaises(NoteNotFoundError):
            NoteService(MemoryStore()).get(NoteID(7))


def open_database() -> sqlite3.Connection:
    return sqlite3.connect(":memory:", autocommit=True, check_same_thread=False)


class MigrateTest(unittest.TestCase):
    def test_applies_each_file_once_and_records_it(self) -> None:
        connection = open_database()

        self.assertEqual(migrate(connection, MIGRATIONS), ["0001_create_notes.sql"])
        self.assertEqual(migrate(connection, MIGRATIONS), [])
        recorded = connection.execute("SELECT name FROM schema_migrations").fetchall()
        self.assertEqual(recorded, [("0001_create_notes.sql",)])

    def test_failed_file_changes_nothing(self) -> None:
        connection = open_database()
        with tempfile.TemporaryDirectory() as directory:
            Path(directory, "0001_ok.sql").write_text("CREATE TABLE a (x INTEGER);", encoding="utf-8")
            Path(directory, "0002_bad.sql").write_text("CREATE TABLE b (x INTEGER); NOT SQL;", encoding="utf-8")
            Path(directory, "0003_later.sql.pending").write_text("CREATE TABLE c (x INTEGER);", encoding="utf-8")

            with self.assertRaises(sqlite3.Error):
                migrate(connection, Path(directory))

        tables = {row[0] for row in connection.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
        self.assertEqual(tables, {"schema_migrations", "a"})
        self.assertEqual(connection.execute("SELECT name FROM schema_migrations").fetchall(), [("0001_ok.sql",)])

    def test_rejects_a_connection_without_autocommit(self) -> None:
        with self.assertRaises(ValueError):
            migrate(sqlite3.connect(":memory:", autocommit=False), MIGRATIONS)


class SQLiteStoreTest(unittest.TestCase):
    def test_insert_then_get(self) -> None:
        connection = open_database()
        migrate(connection, MIGRATIONS)
        store = SQLiteStore(connection)

        note_id = store.insert("plan", "b")

        self.assertEqual(store.get(note_id), Note(id=note_id, title="plan", body="b"))
        with self.assertRaises(NoteNotFoundError):
            store.get(NoteID(99))


class HandlerTest(unittest.TestCase):
    def setUp(self) -> None:
        handler = make_handler(NoteService(MemoryStore()))
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
        self.base = f"http://127.0.0.1:{self.server.server_port}"
        thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        thread.start()
        self.addCleanup(thread.join)
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

    def request(self, method: str, path: str, body: bytes | None) -> tuple[int, str]:
        request = urllib.request.Request(self.base + path, data=body, method=method)
        try:
            with urllib.request.urlopen(request, timeout=5) as response:
                return response.status, response.read().decode()
        except urllib.error.HTTPError as error:
            return error.code, error.read().decode()

    def test_create_then_get(self) -> None:
        status, body = self.request("POST", "/notes", json.dumps({"title": "plan", "body": "b"}).encode())
        self.assertEqual(status, 201)
        self.assertEqual(json.loads(body), {"id": 1, "title": "plan", "body": "b"})

        status, body = self.request("GET", "/notes/1", None)
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body)["title"], "plan")

    def test_outcomes(self) -> None:
        cases: list[tuple[str, str, str, bytes | None, int]] = [
            ("missing note", "GET", "/notes/9", None, 404),
            ("unknown path", "GET", "/tags", None, 404),
            ("invalid JSON", "POST", "/notes", b"{", 400),
            ("blank title", "POST", "/notes", b'{"title": " ", "body": ""}', 400),
        ]
        for name, method, path, body, expected in cases:
            with self.subTest(name):
                status, _ = self.request(method, path, body)
                self.assertEqual(status, expected)


if __name__ == "__main__":
    unittest.main()
