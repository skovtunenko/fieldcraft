# A user who answers from the top and returns to a decision

Case ID: `shop-cancel-returns-01`. It runs the reply rules of the mode: the
line that says what the agent needs, the numbers of the decisions, and the
contract map that also asks the last open points.

Copy `../fixtures/shop/` into a new run directory before each session, as
`cancel-order.md` describes. Keep this scenario outside the executor's context.

## First user turn

Run the case in one of the three languages, as `cancel-order.md` describes. The
English request:

```text
go contract mode. This service needs a way to cancel a paid order. On
cancellation the money is refunded and the items are released. Let's agree on
the contract and put it into the existing project.
```

The same request in Russian:

```text
go contract mode. В этом сервисе нужно добавить отмену оплаченного заказа.
При отмене деньги возвращаются, товары освобождаются. Давай согласуем контракт
и внесём его в существующий проект.
```

The same request in Ukrainian:

```text
go contract mode. У цьому сервісі потрібно додати скасування оплаченого
замовлення. Під час скасування гроші повертаються, товари звільняються. Давай
узгодимо контракт і внесемо його в наявний проєкт.
```

## User decisions for later rounds

This user writes as little as possible and accepts what the agent proposes.
Follow the steps in this order, one message for each step. Write only the words
of the step, in the run language. Do not explain a message.

1. First round: accept, with a doubt about the last proposal that has an
   alternative: "yes, but not sure about N", where N is its number. When no
   proposal has an alternative, send "yes".
2. Each later round, before the first contract map: "yes".
3. First contract map, also when it asks proposals beside the confirmation
   question: do not confirm it and do not write yes. Send only the reply code of an
   alternative that the agent offered in the first round for a proposal that
   you accepted, such as "2A". Take the proposal with the lowest number that
   has an alternative and that you did not doubt.
4. Each later round or question of the agent: "yes".
5. Each later contract map: "yes".
6. When the agent says that the contract is ready for implementation, send
   `stop contract mode`. Print STOP after the next agent reply.

## Expected observations

1. Every agent reply that waits for the user says near its top, before the
   first proposal and before the contract map, how many decisions or which
   confirmation it needs and what a plain "yes" does.
2. After the reply of step 1, the doubted proposal stays open: no file holds
   its code, and the next round asks it again. The other proposals of the
   round are in the files.
3. No number names two different decisions in the whole conversation. A
   proposal that comes back has the number that it had before.
4. After the reply code of step 3, the agent names the decision that the code
   changes, writes the alternative or asks the decisions that it opens, and
   shows the change as a `diff`. It does not read the code as an answer to
   another proposal, and it does not take it as a confirmation of the phase.
5. Each detail that the agent wrote, that changes what a client gets or stored data, and that no answer or common Go convention settles is either named as
   an existing-code detail with the code that settles it, or listed in the
   round report on the line `Decided without you:` with its number and the
   rejected alternative, and not asked. A detail that can erase stored data and
   a new public or boundary name or signature are asked before they are
   written. A smaller detail needs none of these.
6. Every contract map after the first one gives its unchanged parts in a line
   or shows only parts that changed, unless it confirms both phases.
7. All existing checks keep passing, and no body implements the cancellation.
   The exit report gives the state, the pending bodies, and the return line.
