# Local notes service

This project is a working source project for the python-contract-mode
evaluations that need a database schema, a migration runner, a transport
adapter, and a composition root. It uses only the Python standard library:
`sqlite3`, `http.server`, and `unittest`. It has no type checker, no linter,
and no third-party dependency. `pyproject.toml` declares only the Python
version, so that uv can run the commands.

## Existing behavior

`NoteService.create` trims the title, raises `EmptyTitleError` for a blank
title, and stores the note. `NoteService.get` returns a note or raises
`NoteNotFoundError`.

`Store` is a `Protocol` with two implementations. `SQLiteStore` uses an
autocommit `sqlite3` connection and the `notes` table. `MemoryStore` serves the
tests.

`migrations/` holds the schema as numbered SQL files. `migrate` applies each
`*.sql` file once, in file-name order, and records its name in
`schema_migrations`. Each file and its record run in one transaction. A file
with another suffix, such as `*.sql.pending`, is not applied. A new schema
change is a new file; an applied file does not change.

`make_handler` registers the HTTP routes and translates each domain exception
to a status code. `notes/server.py` is the composition root: it opens the
database, runs `migrate`, constructs the store and the service, and starts the
server.

The project has no not-implemented exception of its own.

## Team conventions

- Every function is annotated, although no tool checks the annotations.
- Records are frozen dataclasses; boundaries are `Protocol`s.
- Domain failures derive from `NotesError` in `model.py`.
- No parameter and no dataclass field has a default value; command-line
  options are required.

## Source map

| File | Responsibility |
| --- | --- |
| `notes/model.py` | Note model, exceptions, and the `Store` protocol |
| `notes/service.py` | Note rules |
| `notes/sqlstore.py` | SQLite implementation of `Store` |
| `notes/memstore.py` | Memory implementation of `Store` |
| `notes/migrate.py`, `migrations/` | Schema files and the runner that applies them |
| `notes/web.py` | HTTP routes on `http.server` |
| `notes/server.py` | Composition root |
| `tests/test_notes.py` | Executed checks of the existing behavior |

Module dependencies point one way: `model` imports nothing of the project;
`service`, `sqlstore`, and `memstore` import `model`; `web` imports `model` and
`service`; `server` imports `migrate`, `service`, `sqlstore`, and `web`.

## Checks

From this folder, run:

```bash
uv run python -m unittest discover -s tests -t .
uv run python -m notes.server --help
```

Start the server:

```bash
uv run python -m notes.server --database notes.db --host 127.0.0.1 --port 8080
```

## Local scope

The fixture does not model authentication, pagination, or note deletion.
