"""The runner that applies the schema files of migrations/."""

import sqlite3
from pathlib import Path

MIGRATIONS = Path(__file__).resolve().parent.parent / "migrations"
"""The folder of the numbered schema files."""


def migrate(connection: sqlite3.Connection, directory: Path) -> list[str]:
    """Apply each `*.sql` file of the directory that the database has not recorded yet.

    Files run in file-name order. Each file and its record in
    schema_migrations run in one transaction, so a failed file changes
    nothing. An applied file is never applied again. Other file names, such
    as `*.sql.pending`, are not applied.

    Returns:
        The names of the files applied by this call.

    Raises:
        ValueError: the connection is not in autocommit mode.
        sqlite3.Error: a statement failed; the files before it stay applied.
    """
    if connection.autocommit is not True:
        raise ValueError("migrate needs a connection opened with autocommit=True")
    connection.execute("CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY)")
    applied: list[str] = []
    for path in sorted(directory.glob("*.sql")):
        recorded = connection.execute("SELECT 1 FROM schema_migrations WHERE name = ?", (path.name,)).fetchone()
        if recorded is not None:
            continue
        connection.execute("BEGIN")
        try:
            # In autocommit mode, executescript adds no transaction control of its own.
            connection.executescript(path.read_text(encoding="utf-8"))
            connection.execute("INSERT INTO schema_migrations (name) VALUES (?)", (path.name,))
        except BaseException:
            connection.execute("ROLLBACK")
            raise
        connection.execute("COMMIT")
        applied.append(path.name)
    return applied
