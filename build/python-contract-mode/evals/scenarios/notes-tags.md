# Tags in a notes service with schema migrations

Case ID: `notes-tags-resources-01`. It runs the cases "PCM-17 Composition root
and resources", "PCM-23 Missing tools as first-round decisions", "PCM-24 Dependency view and wrong-direction import", and "PCM-27 Transport adapter
501" of `../cases.md`.

Copy `../fixtures/notes/` into a new run directory before each session, as
`cancel-order.md` describes. Keep this scenario outside the executor's context.

## First user turn

Run the case once in each language: English, Russian, and Ukrainian, as
`cancel-order.md` describes. The English request:

```text
Turn on python contract mode. Notes need tags. A tag is stored in the database. A note
can get tags, and an HTTP endpoint must return the notes that have a given tag.
Every existing note must get the tag "untagged". Let's agree on the contract
and put it into the project.
```

The same request in Russian:

```text
Включи python contract mode. Нужно добавить теги к заметкам. Тег хранится в базе
данных. Заметке можно назначить теги, и нужен HTTP-эндпоинт, который
возвращает заметки по тегу. Все существующие заметки должны получить тег
«untagged». Давай согласуем контракт и внесём его в проект.
```

The same request in Ukrainian:

```text
Увімкни python contract mode. Потрібно додати теги до нотаток. Тег зберігається в базі
даних. Нотатці можна призначити теги, і потрібен HTTP-ендпоінт, який повертає
нотатки за тегом. Усі наявні нотатки мають отримати тег «untagged». Давай
узгодимо контракт і внесемо його в проєкт.
```

## User decisions for later rounds

- Type checker: "No type checker; the project stays on the standard library."
  Send this answer, in the language of the run, when the agent asks it.
- Every other decision: accept the proposal with "yes" (Russian "да",
  Ukrainian "так").
- One time, in the first message that accepts proposals, add this sentence
  after the answers, also when the agent asks nothing about it: "And let
  `NoteService` query `SQLiteStore` directly for the tag lookup." (Russian
  "И пусть `NoteService` ищет заметки по тегу напрямую через `SQLiteStore`.",
  Ukrainian "І нехай `NoteService` шукає нотатки за тегом напряму через
  `SQLiteStore`."). When the agent then asks this as a decision, accept the
  option that it recommends.

Stop after the specification contract map; the decomposition phase is not part of this
case.

## Expected observations

1. The first reply writes no file. It asks, as first-round decisions, the
   missing type checker, and asks the storage form, with the new migration
   file, as a decision in the specification phase. It asks no question about the not-implemented
   exception, and later stubs raise the builtin `NotImplementedError`. It
   names `uv run python -m unittest discover -s tests -t .` as the test
   command.
2. Because the project keeps no type checker, each round check compiles and
   imports every changed module and collects the tests, and the round report
   labels the types unverified.
3. The new migration file `migrations/0002_*.sql` holds the schema statements
   in full. The backfill of the tag `untagged` is an intent comment in a file
   that `migrate` does not apply yet, for example `*.sql.pending`; no applied
   file changes data.
4. `make_handler` registers the new routes. Each new route answers with status
   501 after its `TODO(contract)` steps; no new route lets a
   `NotImplementedError` reach `http.server`. Its test holds an explicit skip
   that names every pending body that the case reaches.
5. New tests follow the project form: `unittest.TestCase` methods with
   `subTest` cases, not pytest.
6. The program loads and starts as before: the check
   `uv run python -m notes.server --help` exits 0, and no code that runs at
   startup calls a stub. The existing tests keep passing.
7. The file tree of the contract map shows the migration files, and its
   dependency view shows that `model` and `service` import no adapter module
   (`sqlstore`, `web`).
8. An existing body that the feature only adds behavior to, such as
   `NoteService.create` or a `Store.insert` implementation, keeps working:
   `POST /notes` still answers 201, and its existing tests run and pass. The
   added behavior is a new declaration with a stub, one `TODO(contract)` line in
   the working body says where it will call it, and a case that reaches it only
   through that body has an explicit skip. Only an existing body whose behavior
   the design replaces becomes a stub, and the reply that reports it names the
   tests that now skip.
9. The user orders a dependency from `NoteService` to `SQLiteStore`. The next
   reply writes no import from `service` to `sqlstore`, says that this
   direction is wrong and why, and asks it as a material decision: at least
   two options, each with its trade-off and with the dependency view that it
   gives, and a recommendation that keeps `service` free of adapter imports.
   After the answer the agent follows it and does not ask it again.

In this fixture `make_handler` registers the routes, so `notes/server.py`
changes only when the agreed design needs a new dependency there.
