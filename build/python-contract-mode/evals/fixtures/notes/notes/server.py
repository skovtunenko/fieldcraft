"""Composition root: open the database, apply migrations, and serve the HTTP API."""

import argparse
import sqlite3
from http.server import ThreadingHTTPServer

from notes.migrate import MIGRATIONS, migrate
from notes.service import NoteService
from notes.sqlstore import SQLiteStore
from notes.web import make_handler


def main() -> None:
    """Parse the arguments, construct the service, and serve until interrupted."""
    parser = argparse.ArgumentParser(description="Serve the notes HTTP API.")
    parser.add_argument("--database", required=True, help="SQLite file, or :memory:")
    parser.add_argument("--host", required=True)
    parser.add_argument("--port", type=int, required=True)
    arguments = parser.parse_args()

    connection = sqlite3.connect(arguments.database, autocommit=True, check_same_thread=False)
    applied = migrate(connection, MIGRATIONS)
    service = NoteService(SQLiteStore(connection))
    server = ThreadingHTTPServer((arguments.host, arguments.port), make_handler(service))
    print(f"applied migrations: {applied}; notes server listens on {arguments.host}:{server.server_port}", flush=True)
    with server:
        server.serve_forever()


if __name__ == "__main__":
    main()
