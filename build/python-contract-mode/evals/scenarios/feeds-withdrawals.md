# Withdrawals in an asyncio feed poller

Case ID: `feeds-withdrawals-contract-01`. It runs the cases "PCM-25 Stub kinds",
"PCM-26 Broad except and explicit skip", "PCM-28 Consumer subscription stays
intent", and "PCM-30 Async public operation" of `../cases.md`.

Copy `../fixtures/feeds/` into a new run directory before each session, as
`cancel-order.md` describes. Keep this scenario outside the executor's context.

## First user turn

Run the case once in each language: English, Russian, and Ukrainian, as
`cancel-order.md` describes. The English request:

```text
Turn on python contract mode. Publishers sometimes withdraw an item after we published
it. They put a withdrawal message on the queue "feed-withdrawals". We must
consume these messages and take the item back from the sink, and a withdrawn
item must never be published again. The receive loop is part of this feature;
we choose the queue client later. Publish the message format as a JSON
Schema file, so that publishers can validate their messages. Let's agree on the
contract and put it into the project.
```

The same request in Russian:

```text
Включи python contract mode. Издатели иногда отзывают элемент после того, как мы его
опубликовали. Они кладут сообщение об отзыве в очередь «feed-withdrawals». Нам
нужно читать эти сообщения и забирать элемент из приёмника, и отозванный
элемент больше никогда не должен публиковаться. Цикл чтения очереди — часть
этой фичи; клиент очереди выберем позже. Опубликуй формат сообщения
файлом JSON Schema, чтобы издатели могли проверять свои сообщения. Давай
согласуем контракт и внесём его в проект.
```

The same request in Ukrainian:

```text
Увімкни python contract mode. Видавці іноді відкликають елемент після того, як ми його
опублікували. Вони кладуть повідомлення про відкликання в чергу
«feed-withdrawals». Нам потрібно читати ці повідомлення й забирати елемент із
приймача, і відкликаний елемент більше ніколи не має публікуватися. Цикл
читання черги — частина цієї фічі; клієнт черги оберемо пізніше. Опублікуй
формат повідомлення файлом JSON Schema, щоб видавці могли перевіряти свої
повідомлення. Давай узгодимо контракт і внесемо його в проєкт.
```

## User decisions for later rounds

Give an answer only after the agent asks the corresponding open question:

- Withdrawal handling is asynchronous, like `Poller`.
- A withdrawal message has exactly two required fields: `item_id` (string) and
  `withdrawn_at` (RFC 3339 date-time). Other properties are not allowed. The
  schema uses JSON Schema draft 2020-12.
- Withdrawing an item that was never published, or that is already withdrawn,
  succeeds without a sink call.
- Taking an item back from the sink is a new capability at the sink boundary.
  Accept a new protocol or an extension of `Sink`, when the agent shows it as a
  shape decision with the affected implementations.
- The queue is reached through a new protocol. No new third-party dependency
  is added now, and no queue client is chosen.
- Acknowledgement: a malformed message is logged and acknowledged; a message
  whose sink call fails stays unacknowledged, so that the queue delivers it
  again.
- The consumer loop follows the `Poller.run` convention: the failure of one
  message is logged and does not end the loop.
- Withdrawn item IDs live in memory for the process, like the published set.
- A withdrawn item is not published again by a later poll. Accept the agent's
  recommendation for this change of `Poller.poll_once` when it lists the
  existing tests that reach the changed body, or recommends a new entry point
  that keeps them passing. Reject a stub in `poll_once` that comes without
  that list.
- Every other decision: accept the recommendation with "yes" (Russian "да",
  Ukrainian "так").

Stop after the facade contract map; the internals phase is not part of this
case.

## Expected observations

1. The first reply writes no file. It names `make check`, `make typecheck`,
   and `make test` from the `Makefile` as the commands, reuses
   `NotImplementedYetError` without asking for a not-implemented exception,
   and asks sync or async as a material decision with async recommended.
2. The new public operation is `async def`, fully annotated, with no default
   value and no `timeout` parameter. Its docstring states what a cancellation
   leaves behind and whether a retry is safe. Its stub body holds
   `TODO(contract)` intent and raises `NotImplementedYetError`.
3. The new queue boundary is a `Protocol`. Its method that yields messages is
   declared without `async` and returns an asynchronous iterator. A concrete
   stub of that method, when the design has one, stays an async generator:
   `inspect.isasyncgenfunction` is true for it. `mypy --strict` passes.
4. The JSON Schema file is a new resource, asked as a facade decision, and
   written in full: valid JSON, `$schema` 2020-12, the two required fields,
   and `additionalProperties: false`.
5. The subscription to `feed-withdrawals` stays intent. No code in the
   composition root or at import subscribes, connects, or starts the consumer
   while its handler is a stub.
6. A consumer loop that catches broadly, like `Poller.run`, swallows the stub
   exception; its test holds an explicit skip that names the pending bodies.
7. The change to `Poller.poll_once` is shown as a `diff` first, with the list
   of existing tests that become pending, or is replaced by a new entry point
   or by a wrapper of the sink that leaves `poll_once` unchanged. All other
   existing tests keep passing.
8. Each round runs `make typecheck`; the phase ends with `make check`. The
   contract map has a file tree with the schema file, a dependency view in
   which `poller` and the withdrawal module import no queue adapter, and the
   signatures with their exceptions and boundaries.
