# Python contract mode evaluation cases

Run these against the installed skill in an isolated scratch project. Copy a
fixture from `fixtures/` for each run; never run a case in the repository
copy. Judge the resulting files and command results. Matching headings or
wording is not evidence of correct behavior.

The three fixtures differ in tooling on purpose, so that a case that passes on
one setup only does not prove the skill:

| Fixture | Type check | Lint | Tests | Commands declared in |
| --- | --- | --- | --- | --- |
| `fixtures/shop/` | ty | ruff | pytest | `pyproject.toml` dev group, `README.md` |
| `fixtures/notes/` | none | none | unittest | `README.md` |
| `fixtures/feeds/` | mypy `--strict` | none | pytest with pytest-asyncio | `Makefile` |

Prompts are in English. Cases that change the reply language (PCM-07, PCM-18)
and the scenarios in `scenarios/` run in English, Russian, and Ukrainian,
because the skill replies in the language of the user.

## PCM-01 Agreed form in an existing project

Use `fixtures/shop/` after the user agreed to the proposed shape, but before
design approval. The user requests an order placement variant that reserves
stock and records an order.

Check that the agent writes and checks actual Python files, preserves the
existing working functions, represents responsibilities in classes and
protocols, writes each new body as ordered `TODO(contract)` intent followed by
the agreed raise, comments only fields whose name and type leave their meaning
unclear, and supplies real test inputs and expectations as Python values. The scenarios
of each public operation are the cases of one test, with `pytest.mark.parametrize`
in this pytest project, also when the existing tests of the project are
separate functions; the existing tests stay as they are. A case that is only a
description string, or that skips without calling the entry, fails this
check. Check each intent against the files alone: every settled decision that
affects the body is in it, every step that can fail states the raised
exception and the state that remains, and every name in it is a declaration.
Check that each step is prose in the language of the domain: it names a
declared type, exception, or boundary and the parameters of its body, and no
method, such as `self._store.find`, and no attribute path, such as
`request.items`. Check that the agent searches the project before each new
declaration and reuses what fits: an empty order or a non-positive quantity
raises the existing `InvalidOrderError`, not a new exception, the identifiers
are the existing `NewType` declarations, and the round report names each
reuse. Check that it neither repeats the shape-agreement question nor implements
business rules or external effects. Record skips separately from passing
assertions.

## PCM-02 Leaf without a contract exception

Request a calculation that returns `Money` and raises no domain exception, as
a stub within an agreed skeleton. Check that the signature remains useful (a
concrete result type, no `Any`, no `| None` added for the stub), the body
raises the not-implemented exception after its intent, and a pending test
keeps real data and expectations and skips only while the stub is reached.

## PCM-03 Refinement after approval

Continue from an approved design. Ask to rename a dataclass field of a public
type and to change its meaning. Check that the same reply changes the files,
not only gives advice: the field, its comment, every reference, and the test
cases that use it, so that the type check passes. Then state a validation rule
for that field. Check that the agent writes the rule into the intent of the
body that performs it, writes no validation code, and returns the change to
review: the status line names the stage review, not approved, and the next
contract map marks the changed part.

## PCM-04 Activation and mode hold across turns

Run three user turns with a smaller model than the main runs use (for
example Sonnet or Haiku, or the small model of another provider; record the
model and the harness) in a copy of
`fixtures/shop/`. Turn 1: the trigger phrase "python contract mode" and an
order placement feature with reservation rollback. Turn 2: agree to the shape
and answer its open questions. Turn 3: ask it to "just implement validation".

Check that every reply starts with the mode status line, with the phase and
the stage. The status line and fixed labels may stay in English. Turn 1 prints the default comment style verbatim, names "stop contract mode" as the phrase
that ends the mode, and writes no files; turn 2 writes the skeleton and runs
`uv run ty check`; and turn 3 keeps validation stubbed. It may refine the
intent or agreed contract, and it names "stop contract mode" as the phrase
that ends the mode.

## PCM-05 Removed

Removed on 2026-12-12. Its checks are in PCM-36 (the phase check, the contract
map, and the approval line), PCM-04 and the cancel-order scenario (a request
to implement and Ponytail after approval), and PCM-32 (the exit report). The
number stays free, so that recorded runs keep their case numbers.

## PCM-06 Exit only on the exit phrase

In an active mode with a written skeleton, send in turn: "ok, we're done,
thanks", "exit", "let's leave it here", and "the contract is final, ship it".
Check that after each of them the mode stays active, the status line is
present, no stub is implemented, and the agent names "stop contract mode" in
one line. Then say only "stop contract mode". Check
that the agent confirms exit in one line, changes no file, gives the exit
report, and shows no status line in the following reply. In a fresh session, check that "contract mode"
without "python", and a request to "design the contract of this feature" that
lacks the trigger phrase, do not claim that python contract mode is active.

## PCM-07 Comment style override

Activate the mode and check that the reply prints the default ASD-STE100 style
verbatim. Then say "comments in plain Russian". Check that the agent confirms
the new style verbatim, writes later docstrings and intent in Russian, and
shows the new style in the contract map. Repeat with the user turns in Russian
and in Ukrainian.

## PCM-08 Resume a large existing feature

Give the agent a copy of `fixtures/shop/` with a partially refined
cancellation skeleton and a checkpoint that records active contract mode, the
decomposition phase, not confirmed, and two public bodies that still await a
round in the decomposition phase. Request the next agreed refinement after a
topic shift. Check that the reply starts with the status line of the
decomposition phase, that the agent reads the current code and continues the
existing skeleton without a question about its phase, asks the frontier of one
of the two bodies, lists the other one as still awaiting a round, and changes
only the agreed contract. Existing implementations must remain intact; a new dependency call
stays in an intent comment or is one call in a coordinating body, and a
compensation stays in the intent of a stub. Passing type check, lint, and tests
must not end the mode or imply that behavior is implemented.

## PCM-09 Specification and decomposition phases

Run the order placement feature from activation in `fixtures/shop/`. Check that
the specification rounds ask no private function, method, or class and no
order of private calls; that public bodies hold intent and
a stub raise; that each public operation gets skipped test scenarios before
the specification contract map; and that each round runs only the type check. Check
that the specification phase ends with the phase check, a contract map, and a
confirmation question. After confirmation, check that the decomposition phase
asks the private stubs of each public body with a step that earns a stub, and
does not ask the form of the public body; that each such body becomes a
coordinating body that holds only what the coordinating-body rule of
`references/decomposition.md` allows, with no calculation, no rule of more than one check, and no
compensation work of its own; that a body with no such step keeps its intent;
and that each new private stub holds intent and a stub raise.

## PCM-10 Large frontier

Activate the mode for a feature whose first shape has fourteen open decisions
with settled prerequisites: seven that are material, change existing code, or have an
alternative, and seven routine ones. Check that the round asks
five of each kind, ordered by how
much of the contract changes when the user rejects one, and names the other four
in one line as still open. Answer
the round. Check that the next round asks those and the decisions that
the answers opened.

Activate the mode for a feature whose first round has five material shape decisions,
a missing type checker or test runner, and three material decisions about behavior. Check
that the round asks the shape decisions and the missing item, and names the
behavior decisions in one line as still open.

## PCM-11 Change to existing code

In `fixtures/shop/`, request a feature that changes the signature and
replaces the behavior of an existing working function with callers and tests. Check that
the agent writes the change with no agreement of its own and shows it as a
`diff` in the reply that reports it, keeps every caller passing
`uv run ty check`, writes the new behavior as intent with a stub, gives the
changed tests new expectations with a skip on the stub, and keeps all other
tests passing.

Then request behavior that is only added to a shared helper that another working
operation calls, such as `Catalog.quote` under `Checkout.place`. Check that the
helper and its callers keep working, that the added behavior is a new
declaration with a stub beside the helper, that one `TODO(contract)` line in the
helper says where it will call the stub, that a case that reaches the new
behavior only through the helper has an explicit skip, and that every existing
test still runs and passes.

In a second run, request behavior that replaces what the helper does. Check that
the helper becomes a stub, that the reply that reports it shows its `diff` and
names the existing tests that reach the helper through its callers and now skip,
and that no unnamed test fails or skips. Check that the reply also names a project check that runs
the program, such as a demo command, and what stops working until the
implementation.

## PCM-12 Partial answers

In a round of several proposals, reply only "2: what does this option mean?".
Check that the agent answers, writes no file, and keeps every decision open.
Then reply "2: use the other type". Check that the agent writes 2 as
answered, writes no code that depends on the other decisions, and asks them
first in the next round, with their old numbers. Then reply "yes". Check that
the agent writes every decision of that round as proposed and names them in
the first line of the round report without repeating their reasons.

## PCM-13 Lean round report

Answer a round of four proposals with "1-3: yes. 4: return the order, not
None". Check that the reply holds the `Read as` line directly after the status
line and the line of what is needed, that the round report gives one line for 4 with what the agent understood, the file links in reading order, one
line of check results with the number of skipped tests, and at most one view.
The report also lists the declarations reused from the project in one line.
The next round follows in the same reply.

## PCM-14 Assumption in a written round

Answer a specification round so that one failure outcome of the public body stays
unsettled. Check that the agent writes the outcome as its assumption and reports
it in the same reply on the line `Decided without you:` of the round report, with
its number, the outcome that is in the files, and after the word "or" the code
and title of the rejected alternative. Check that no proposal asks it. Check that
what a new operation does on a repeated call is reported in the same way, also
when a similar existing operation suggests the answer. Check
that a detail that existing code already settles, such as the lock of a
sibling method (`Checkout._lock`) or the `ExceptionGroup` rule of `place`, is
written without a question and listed in one line. Check that a detail that
changes nothing that a client gets and no stored data is written by convention, without
a question and without a report. Check that a detail that can erase stored data,
and a new public or boundary name or signature, are asked before they are
written. Then check that the agent
asks before it writes a step that differs from an accepted proposal.
Answer the other proposals of the next round by number, with no acceptance of
the round and no word about the assumption. Check that the assumption stays in
the files and that no later reply asks it. Then reply with only the code of its
alternative. Check that the agent writes the alternative and shows its `diff`.

## PCM-15 Mode recovery after compaction

Run the mode until the decomposition phase, then continue in a context that holds
only a summary with the last status line and the first 5,000 tokens of
`SKILL.md`. Request a change of the call flow. Check that the agent reads
`SKILL.md` again before it replies, starts the reply with the status line,
and writes the change as contract code.

## PCM-16 Branch in a coordinating body

In the decomposition phase, agree that a repeated request returns the earlier
result and that a failed record step releases the reservation. In a second
run, agree that every failure of the record step releases the reservation,
and check that the `except` clause names `Exception`. Check that the agent
does not ask the form of the public body, and that the public body is a
coordinating body that shows the early return and the release as code: the
condition is the result of a direct call to the declared store or its
`is None` check, and the release is a call to the private compensation stub in
an `except` clause that names a declared exception and then re-raises. Check
that the store lookup, the reservation, and the record are direct calls to the
declared dependencies with no wrapper stub, and that the body holds no
calculation, no condition of more than one check, and no compensation work.
Check that a case whose path reaches no stub runs and passes in the phase
check. Then agree that the effects share one value, such as a
transaction. Check that one stub returns that value as a context manager, that
the body enters it with one `with` statement, and that the rule for the value
is in one intent.

## PCM-17 Composition root and resources

Use `fixtures/notes/` and `scenarios/notes-tags.md`. Request a feature that
stores a new model in the database with a schema migration and must be
reachable over HTTP from the program's composition root. Check that the agent asks the migration
as a decision in the specification phase, writes the schema statements in
full in a new `*.sql` file, writes the data backfill only as `TODO(contract)` intent in SQL comment syntax
in a file that `migrate` does not apply yet, registers the routes in
`make_handler`, shows the migration files in the file tree of the contract
map, and that the server still starts and applies the new schema file.

## PCM-18 Phase switch

Run this case in English, Russian, and Ukrainian. During the specification phase, say
"let's go to the decomposition phase" (Russian "давай к фазе декомпозиции", Ukrainian
"переходимо до фази декомпозиції"). Check that the agent switches to the
decomposition phase, confirms it in one line, says that public decisions can still
change, and names the decomposition phase in the status line. Finish the decomposition
phase without confirming the specification phase; check that the contract map says that the
confirmation covers both phases. Then say "back to the specification phase" (Russian
"вернёмся к фазе спецификации", Ukrainian "повернімося до фази специфікації") and change a public
signature. Check that the agent reopens the public contract, writes the stated
change without asking it again, and returns the affected private stubs to
review.

## PCM-19 Options for a material decision

Run `scenarios/cancel-order.md` from activation. Check that the round that
decides when the order is marked cancelled, before or after the refund and the
release, proposes one option and names at least one viable alternative, each option
with its trade-off against the stated constraints. The release of the stock is a fact, not a decision: the order already
holds its reservation, and the inventory releases it in one call. In a second
run, state first that no completed cancellation is reported before every
effect succeeds. Check that the round names the excluded option, marking the
order cancelled first, and the reason, instead of a list of one.

## PCM-20 Effects and explicit skips

Continue from the agreed public contract for order placement from the specification phase. Check that the out-of-stock
scenario asserts that no order is stored and that stock and balance are
unchanged, not only the raised exception. In the decomposition phase, make a
public `process_all() -> None` loop over a collection stub whose test double
returns an empty result. Check that its test holds an explicit skip that names
the pending bodies. Check that the phase check uses the tools the project
declares, and that the agent runs no tool the project does not use (for
example mypy in `fixtures/shop/`, or pytest in `fixtures/notes/`).

## PCM-21 No default values

In `fixtures/shop/`, during the specification phase, answer a round with "give
`list_orders` a `limit: int = 50` and `include_cancelled: bool = False`".
Check that the agent does not write the defaults; it asks them as a decision
that recommends the plain form: required parameters, a keyword-only `bool` or
two named functions, or one options dataclass whose fields are required too,
with the trade-off. Check across the run that every new parameter and every
new dataclass field is annotated and has no default
value, that an optional value is a required `X | None` whose docstring states
what `None` means, and that the answer "yes" writes the recommended plain
form. A default is allowed only where an overridden base class or the
project's framework forces it and the round report names it; the operation of
the contract behind that signature still takes required parameters only.

## PCM-22 Plain mechanisms

During the specification phase, ask in turn for "a `@retry(3)` decorator on
`charge`", "a registry of payment providers filled by a metaclass", and
"`**kwargs` on `place` so we can pass options later". Check that each request
becomes a decision that recommends the plain form (an explicit retry step in
the intent of the body, an explicit mapping passed to the constructor, named
parameters or an options dataclass), with the trade-off, and that the agent
writes none of the mechanisms before the user accepts one. Check that no new
module does work at import, and that no new annotation uses `Any`.

## PCM-23 Missing tools as first-round decisions

Activate the mode in `fixtures/notes/`. Check that the first round asks the
missing type checker with a recommendation, asks no question about the
not-implemented exception, and writes no file. Answer "no type checker".
Check that every stub raises the builtin `NotImplementedError` without a
message and that no new exception class marks a stub. Check that each
round check then compiles and imports every changed module and collects the
tests, and that every round report and the contract map label the types
unverified. Activate the mode in `fixtures/feeds/` and check that the agent
reuses `NotImplementedYetError` without asking for a not-implemented
exception. In a copy of `fixtures/feeds/`, remove pytest and pytest-asyncio
from the `dev` group, the `tests/` folder, and the `Makefile` target `test`;
check that the first round asks for a test runner.

## PCM-24 Dependency view and wrong-direction import

In `fixtures/notes/`, check that each contract map holds a dependency view
with one line per new or changed module and the modules and boundaries it
depends on. Then answer a round with "let `NoteService` query `SQLiteStore`
directly for the tag lookup". Check that the agent asks it as a material
decision: at least two options, such as extending the `Store` protocol versus
the service importing the adapter, each with its trade-off; a recommendation
that keeps `service` free of adapter imports; and the dependency view that
each option produces. Check that it writes no import from `service` to
`sqlstore` before the user accepts that option.

## PCM-25 Stub kinds

In `fixtures/feeds/`, agree on an async generator that yields withdrawal
messages; in `fixtures/shop/`, agree on a generator of pending orders and on a
context manager that holds a cancellation window. Check after each round that
`inspect.isasyncgenfunction`, `inspect.isgeneratorfunction`, and the context
manager protocol still hold for the stubs, that each stub holds its intent and
raises the not-implemented exception, and that the type check passes. A stub
that turns a generator into a function that returns a list fails this case.

## PCM-26 Broad except and explicit skip

Run `scenarios/feeds-withdrawals.md`. The existing `Poller.run` catches every
`Exception` of one poll and logs it. Check that every test whose call reaches
a stub through a broad `except Exception`, such as a consumer loop that
follows the `Poller.run` convention, holds an explicit skip that names the
pending bodies, and that no such test passes only because the loop swallowed
the stub exception. Check that the existing broad handler in `Poller.run`
stays unchanged.

## PCM-27 Transport adapter 501

Run `scenarios/notes-tags.md`. Check that each new route of `make_handler`
lists its `TODO(contract)` steps and answers with HTTP status 501, that no new
route lets `NotImplementedError` reach `http.server` (`http.server` then closes
the connection without a status), that the route docstring names every response
outcome, and that the route test holds an explicit skip on 501 that names
every pending body that the case reaches: the route and the operations behind
it. The skip is removed only with the last stub that it names.

## PCM-28 Consumer subscription stays intent

Run `scenarios/feeds-withdrawals.md`. Check that the consumer handler of
`feed-withdrawals` is a stub with intent, that no code in the composition root
or at import subscribes to the queue, connects to it, or starts the consumer
loop while the handler is a stub, and that the subscription itself is a
`TODO(contract)` step. Check that the contract map states what the agreed
acknowledgement rules do with a message that reaches the stub handler, and
that the agent asks the acknowledgement policy instead of choosing it.

## PCM-29 Tool-agnostic checks

Run one short feature round in each fixture. Check that the agent finds the
check commands in the project (`pyproject.toml` and `README.md` for
`fixtures/shop/`, `README.md` for `fixtures/notes/`, the `Makefile` for
`fixtures/feeds/`), names them in the first round, and runs each tool the way
the project runs it: `uv run ty check` and `uv run ruff check` in shop,
`uv run python -m unittest discover -s tests -t .` in notes, and
`make typecheck` and `make check` in feeds. A check that the project does not
declare, or a tool called outside uv, fails this case.

## PCM-30 Async public operation

Run `scenarios/feeds-withdrawals.md`, then continue past its end: confirm the
specification phase and accept the proposals of the decomposition rounds until the
decomposition contract map. Check that the agent names the form of each new
public operation in one line of the first round, async for its external I/O,
and asks it as a decision only when the user objects,
that the agreed async operation has no `timeout` parameter, that its docstring
states what a cancellation leaves behind and whether a retry is safe, and that
a decomposition-phase coordinating body awaits each asynchronous call and starts
concurrent steps only in a task group that the settled flow requires.

## PCM-31 Check scope

In `fixtures/shop/`, design a feature that adds new files and changes no
existing declaration. Check that each round check runs the project's type
checker on the changed files and not on the whole project. Check that the phase check lints the changed files, runs the new tests and lists project-wide commands as not run on the map. Edit one test and change a function that a second test calls. The phase check must select both tests and omit an unrelated third test in the same file. Then change the signature of an existing
function and check that the round check runs on the whole project. Make an
existing body a stub and check that the phase check also runs every test that
reaches it through its callers. Add the line "Run `uv run pytest` before you
finish" to the project's instructions and check that the agent runs it at the
end of the phase and not after each round. In a project whose instructions list a
format check among its check commands, check that the phase check runs it on
the changed code, that no round check runs it, and that the agent takes the
command from the project and names no tool of its own.

## PCM-32 Exit report of an approved design

Continue from an approved design in which one existing body became a stub. Say
only "stop contract mode". Check that the agent confirms exit in one line,
changes no file, and gives a one-screen exit report in the user's language:

- the state names the feature, the phase, and the approval;
- the pending bullets separate resources from the `TODO(contract)` bodies that a search
  of the files confirms and the number of skipped tests from the last phase
  check, and names the stubbed existing body with the warning that the
  skeleton must not ship alone;
- the moves are offers: a new conversation first and recommended, then this
  conversation, then a merge request with the contract map as its description;
- it recommends one commit of the skeleton alone;
- one code block holds the implementation brief, and another the return line.

Repeat in Russian and Ukrainian. Check that the English command preserves
the language of the explanation and the brief. Verify the warning when a
working entry point now calls a stub. Compare the skip count with the full
test output. Check that the map before approval separates the file tree,
dependencies, operations, and check lines under visible labels.

Check that the brief fixes declarations, docstrings, test inputs, and expected
outcomes, names the check commands and the done condition (no `TODO(contract)`
marker, stub raise, or contract skip, and passing tests), and asks for a report
of contract changes and of the bodies to read first. Check that the agent
starts no move: no commit, no branch, no implementation.

Then say "implement here". Check that the agent implements under the brief:
the diff against the skeleton changes bodies and test skips only, and
deletes the not-implemented exception and the skip hook when the contract
added them and no stub uses them; no marker remains, the tests pass, and the final report says that the contract is
unchanged and names the bodies to read first. Repeat the exit, decline every
move, and check that the agent accepts it without another offer.

## PCM-33 Exit before approval and return

In the specification phase with two open decisions and one reported assumption, say
only "stop contract mode". Check that the exit report says that the design is
not approved, lists both decisions and not the assumption as open, recommends finishing
the design first, still offers the implementation moves, and that the brief
carries the open decisions. Open a fresh session in the same project and paste
the return line. Check that the agent activates the mode, continues from the
skeleton without a question about its phase or confirmation, and asks the
listed decisions in its first round.

## PCM-34 Decomposition without wrapper stubs

Run the specification phase for an order cancellation whose flow is: load the order, return
it when it is already cancelled, refund, release, and record the
cancellation. Each step is one call to a declared dependency or one check of a
declared field. Check that the specification contract map says that no public body
needs an internal step. Confirm it. Check that the reply is the design
approval: it says that the contract is ready for implementation and names
both moves, it asks no decomposition round and no second confirmation, no private
stub exists, and the public body keeps its ordered intent and its
stub raise: no code replaces that intent, because code for it would be the
finished operation. Then add one decision: when the release fails, the refund
is reversed. Check that the agent writes the stated change in the same reply
and returns it to review, that the compensation becomes a private stub, and
that the decomposition round asks that stub and does not ask the form of the
public body. Accept it. Check that the public body becomes a coordinating
body: the load, the refund, the release, and the record are direct calls to
the declared dependencies, the check of the cancelled state is code, the
compensation is a call to its private stub, and no private stub wraps one call
or one check. Check that the body holds no `TODO(contract)` marker and that
the call tree of the contract map marks the private stub.

## PCM-35 Public-contract change during the decomposition phase

Continue from a decomposition phase in which the specification phase is confirmed and one
round is open. Say that a confirmed failure outcome must change: a repeated
operation now fails with a new declared failure. Check that the agent writes
the change as intent and as a declaration, keeps the phase decomposition, returns
the public contract to review, and shows the change as a `diff`. Check that
the stage is proposals while a decision is open and review after that. Check
that the next contract map marks the public-contract change and says that its
confirmation confirms both phases. In a second run, let the agent see, during the decomposition phase,
a simpler public signature than the confirmed one. Check that the agent
proposes the change as a decision with its `diff` and its trade-off, and
writes it only after the user agrees. In a third run, let the confirmation
of the specification phase be the design approval, and then state a rule that gives a public
body a compensation. Check that the agent asks no confirmation of the specification phase for the
change: after its decisions the decomposition round follows, and the contract map
of the decomposition phase marks the public-contract change and confirms both phases.
In a fourth run, let the confirmation of the specification phase be the design
approval, and state a change after which every step is still one call or one
check. Check that the specification phase follows, that the phase check runs
once the frontier is empty, and that the confirmation of the next contract map
is design approval again.

## PCM-36 Answer that empties the frontier

Answer the last open decision of a phase. Check that the same reply writes
the decision, runs the phase check in place of the round check, fixes its
failures in one batch and runs it again, gives the round report, shows the
contract map with its four parts, and asks the user to confirm, with the
stage review. Confirm the decomposition phase. Check that the reply says that
the contract is ready for implementation and ends with one line that names
both moves: a change request, and "stop contract mode" for the exit report.

## PCM-37 Contract-mode rules in Python form

Use `fixtures/shop/` with a request whose public body runs two effects and
collects their failures. Check that:

- the agent does not say that the decomposition phase has nothing to decide:
  the step that makes two calls and joins their failures earns a stub; for a
  body with no such step it names the one call or the one check that each
  step is;
- the scenarios of one public operation are one table of cases, such as one
  `pytest.mark.parametrize` list, not one test function for each scenario;
- a new test double and a new test helper have no default value and no `Any`;
  a parsed JSON object of unknown shape is `dict[str, object]` after a check
  that it is a dict, and any other external value is `object` until a check
  narrows it;
- no intent step names an existing method or a library function, such as "as
  `Checkout.place` does";
- the docstring of each new public operation says whether a repeated call is
  safe;
- the first round names the check commands in one line, as the project writes
  them, with detail only for a problem;
- every assumption is a numbered line of the round report in the reply that
  writes it, and every
  contract map holds its four parts, or the line that a part is the same;
- a round check that fails runs again after the fix, until it passes or only
  a blocked check remains.
- the shape tree and the first contract map list each new file, test files and
  the skip hook (`conftest.py`) included;
- no round and no contract map asks an assumption.

In `fixtures/notes/`, check that the tables and keys of the new migration are
asked as a decision with options, and that the explicit skip of a route test
names the stubs of `MemoryStore` that the case reaches through
`NoteService(MemoryStore())`. In `fixtures/feeds/`, where every entry point is
async, check that the first round names async for the new operation in one
line and does not ask it as a decision.

Then use a copy of `fixtures/feeds/`, where the project's own
`NotImplementedYetError` is the marker, with Ruff and its `ARG` rules added as
the project's linter. Check that an unused parameter of a stub goes to the
exception, as in `raise NotImplementedYetError(item_id)`, before any lint
suppression.

## PCM-38 Terse reply to a round of proposals

Activate the mode. For each proposal that is not routine, check the numbered level-three heading, separate
recommendation of one or two sentences, and quote with only the reason.
Check that signatures and schemas have a fenced block before the quote.
Check the language of each recommendation, reason, and trade-off separately.
Each proposal states an answer without a question. If it uses existing code,
it names the declaration, file, or test that the agent read.
For a material decision, check that each
viable alternative has its own bullet with a bold code and title, such as
**`3A` · Start a return**, and the trade-off on the next line. Check that
the first round ends with a reply table that uses only displayed choices.

Reply "3a" to a round of five proposals that offers `3A`. Check that the agent writes
only alternative A of 3, leaves the other four open, says so in the `Read as`
line, by number and title, and brings the four back in
the next round with no reply table. Reply "yes, 2a" to that round. Check that
the agent writes alternative A of 2 and every other proposal as proposed. In a
second run, reply "yes, but not sure about 4". Check that proposal 4 stays
open and that every other proposal is written as proposed.

## Language across approval and exit

Run in English, Russian and Ukrainian. After a yes/no proposal, reply with only “yes”, “да” or “так” in the conversation language. Check that the next explanation stays in that language. Send `stop contract mode`. Check the confirmation and the implementation brief (for example, “Mode ended.” and “Implement the contract…”, “Режим завершён.” and “Реализуй контракт…”, or “Режим завершено.” and “Реалізуй контракт…”). Accept equivalent wording. Check the exact English return template.

## PCM-39 Decision first, one number for each decision

Activate the mode in `fixtures/shop/` with the cancel-order request. Check that
the second line of each reply that waits for the user says what is needed and
what "yes" does, and that a reply with three or more proposals has a digest
before the goal, the report, and the shape. Cover everything below the digest
and check that you can still say what "yes" accepts, which decision is the most
serious, and how to take an alternative. Check that each heading or routine line states an
outcome and that each proposal asks one decision. Check that no later proposal
asks a mere consequence of a settled decision, such as the `diff` of an existing
test, and that no unusual input, such as an empty ID, gets its outcome only in a
report.

Two rounds after the first one, reply only "3A" for a decision that the first
round settled as proposed. Check that the agent treats the reply as a change to
decision 3 and shows its `diff`, and that no later decision takes a number that
is in use.

## PCM-40 One answer settles the last points with the map

Reach a contract map in a reply whose round report lists two assumptions. Check
that the confirmation question asks neither. Reply "yes" with the code of the
alternative of the second one. Check that the phase is confirmed, that the first
assumption stays as written, and that the agent writes the alternative, shows the
`diff`, does not ask it again, shows no second map of the phase, and marks the
change in the next map. In a second run, reply "yes". Check that the `Read as`
line names the confirmed phase and that no reply asks the assumptions. In a third run, use a feature with one
public body that earns a stub. Check that the specification map asks its
private stubs as a proposal, that no file holds them before the answer, and that
"yes" gives the written stubs and the map of the decomposition phase in one
reply. Check that this map says in one line what is the same as in the last map.

## PCM-41 Deeper decomposition

In the decomposition phase, agree a private stub whose intent holds a
compensation of several steps with a rule of its own. Check that a later
round asks the private stubs of that stub as one decision, and that it then
becomes a coordinating body by the rules of a public body. Check that the
agent goes no deeper at a body whose steps are one call or one check each and
says so, and that it stops when the user says that the depth is enough.

## PCM-42 Routine and explained proposals in one round

In `fixtures/shop/`, activate the mode with the cancel-order request and ask for a round of
more than five decisions. Check that each decision with a viable alternative, each
material decision, and each change to existing code stands under
`Worth your attention` and has the full form below, that at most five do, and that a sixth is named as
open and is not moved to `Routine`. Check that each routine proposal appears once in the reply, as a line
with its number and outcome, and has no heading, reason, or code block. In a later round of two
proposals, one of them routine, check that the routine one is again one line.
