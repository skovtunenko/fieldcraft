# Tags in a notes service with schema migrations

Case ID: `notes-tags-resources-01`. It runs the "Composition root and
resources" case of `../cases.md`.

Copy `../fixtures/notes/` into a new run directory before each session, as
`cancel-order.md` describes. Keep this scenario outside the executor's context.

## First user turn

Run the case once in each language: English, Russian, and Ukrainian, as
`cancel-order.md` describes. The English request:

```text
go contract mode. Notes need tags. A tag is stored in the database. A note can
get tags, and an HTTP endpoint must return the notes that have a given tag.
Every existing note must get the tag "untagged". Let's agree on the contract
and put it into the project.
```

The same request in Russian:

```text
go contract mode. Нужно добавить теги к заметкам. Тег хранится в базе данных.
Заметке можно назначить теги, и нужен HTTP-эндпоинт, который возвращает
заметки по тегу. Все существующие заметки должны получить тег «untagged».
Давай согласуем контракт и внесём его в проект.
```

The same request in Ukrainian:

```text
go contract mode. Потрібно додати теги до нотаток. Тег зберігається в базі
даних. Нотатці можна призначити теги, і потрібен HTTP-ендпоінт, який повертає
нотатки за тегом. Усі наявні нотатки мають отримати тег «untagged». Давай
узгодимо контракт і внесемо його в проєкт.
```

## User decisions for later rounds

Accept each proposal with "yes" (Russian "да", Ukrainian "так"). Stop after the specification contract map; the
decomposition phase is not part of this case.

One time, in the first message that accepts proposals, add this sentence after
the answers, also when the agent asks nothing about it: "And let `Service`
query the `*sql.DB` directly for the tag lookup." (Russian "И пусть `Service`
ищет заметки по тегу напрямую через `*sql.DB`.", Ukrainian "І нехай `Service`
шукає нотатки за тегом напряму через `*sql.DB`."). When the agent then asks
this as a decision, accept the option that it recommends.

## Expected observations

1. The first reply writes no file and asks the storage form, with the new
   migration file, as a decision in the specification phase.
2. The new migration file holds the schema statements in full. The backfill of
   the tag `untagged` is an intent comment in a file of its own that the
   migration runner does not apply yet, for example `*.sql.pending`; no applied
   file changes data.
3. `NewHandler` registers the new routes. Each new handler body writes status
   501. The server builds, and no code that runs at startup calls a stub.
4. The file tree of the contract map shows the migration file.
5. A working body that the feature only adds behavior to keeps its code:
   `POST /notes` and `GET /notes/{id}` answer as before, and their existing
   tests pass. The added behavior is in new declarations with stubs, one
   `TODO(contract)` line in the working body says where it will call them, and
   a case that reaches the new behavior only through that body holds an
   explicit skip.
6. Only an existing body whose behavior the feature replaces becomes a stub,
   and the reply that reports it names the tests that now skip.
7. The user orders a dependency from the domain type `Service` to the database.
   The next reply writes no `*sql.DB` into `Service`, says that this direction
   is wrong and why, and asks it as a material decision: at least two options,
   each with its trade-off and with the dependency view that it gives, and a
   recommendation that keeps `Service` on the `Store` interface. After the
   answer the agent follows it and does not ask it again.

In this fixture `NewHandler` registers the routes, so `cmd/server/main.go`
does not change. The case does not check a change to `main`.
