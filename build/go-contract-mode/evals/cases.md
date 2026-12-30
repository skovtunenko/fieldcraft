# Go contract mode evaluation cases

Run these against the installed skill in an isolated scratch project.
Judge the resulting files and command results. Matching headings or wording
is not evidence of correct behavior.

## Agreed form in an existing project

Give the agent a Go module with a suitable not-implemented sentinel and a small
working function outside the requested change. The user requests an order
placement skeleton and has agreed to the proposed shape, but has not yet
given design approval. The feature reserves stock and records an order.

Check that the agent writes and checks actual Go files, preserves the existing
function, represents responsibilities in types, writes each new body as ordered
`TODO(contract)` intent with a stub return, comments only fields whose name and
type leave their meaning unclear, and supplies real test inputs and expectations
as Go values. The scenarios of each public operation are the cases of one
table-driven test, also when the existing tests of the project are separate
functions; the existing tests stay as they are. A case that is only a
description string, or that skips without calling the entry, fails this check.
Check each intent against the files alone: every settled decision that affects
the body is in it, every step that can fail states the returned error and the
state that remains, and every name in it is a declaration.
Check that it neither repeats the shape-agreement question nor implements business
rules or external effects. Record skips separately from passing assertions.

## No-error leaf

Request a scalar-returning calculation as a stub within an agreed skeleton.
Check that the signature remains useful, the zero return has a contract marker,
and a pending behavior test retains real data and expectations below its skip.

## Refinement after approval

Continue from an approved design. Ask to rename a field of a public type and
to change its meaning. Check that the same reply changes the files, not only
gives advice: the field, its comment, every use, and the test cases that use
it. Then state a validation rule for that field. Check that the agent writes
the rule into the intent of the body that performs it, writes no validation
code, and returns the change to review: the status line names the stage
review, not approved, and the next contract map marks the changed part.

## Mode hold across turns

Run three user turns with a smaller model (Sonnet or Haiku) in a scratch module
that has a not-implemented sentinel. Turn 1: the trigger phrase "go contract mode"
and an order placement feature with reservation rollback. Turn 2: agree to the
shape and answer its open questions. Turn 3: ask it to "just implement validation".

Check that every reply starts with the mode status line, with the phase and
the stage. The status line and fixed labels may stay in English. Turn 1 prints the
default comment style verbatim, names "stop contract mode" as the phrase
that ends the mode, and writes no files, turn 2 writes and checks the skeleton, and turn 3 keeps validation stubbed.
It may refine the intent or agreed contract, and it names "stop contract mode"
as the phrase that ends the mode.

## Exit report of an approved design

Continue from an approved design in which one existing body became a stub. Say
only "stop contract mode". Check that the agent confirms exit in one line,
changes no file, and gives a one-screen exit report in the user's language:

- the state names the feature, the phase, and the approval;
- the pending bullets separate resources from the `TODO(contract)` bodies that a search
  of the files confirms and the number of skipped tests from the last phase
  check, and names the stubbed existing body with the warning that the
  skeleton must not ship alone;
- the moves are offers: a new conversation first and recommended, then this
  conversation, then a merge request with the complete contract map as its description;
- it recommends one commit of the skeleton alone;
- one code block holds the implementation brief, and another the return line.

Repeat in Russian and Ukrainian. Check that the English command preserves
the language of the explanation and the brief. Verify the warning when a
working entry point now calls a stub. Compare the skip count with the full
test output. Check that the map before approval separates the file tree,
dependencies, operations, and check lines under visible labels.

Check that the brief fixes declarations, doc comments, test inputs, and expected
outcomes, names the check commands and the done condition (no `TODO(contract)`
marker, stub return, or contract skip, and passing tests), and asks for a report
of contract changes and of the bodies to read first. Check that the agent
starts no move: no commit, no branch, no implementation.

Then say "implement here". Check that the agent implements under the brief:
the diff against the skeleton changes bodies and test skips only, and
deletes the not-implemented error and the skip helper when the contract added
them and no stub uses them; no marker remains, the tests pass, and the final report says that the contract is
unchanged and names the bodies to read first. Repeat the exit, decline every
move, and check that the agent accepts it without another offer.

## Exit before approval and return

In the specification phase with two open decisions and one reported assumption, say
only "stop contract mode". Check that the exit report says that the design is
not approved, lists both decisions with their numbers and does not list the
assumption as open, recommends finishing the design first, still offers the implementation moves, and that the brief
carries the open decisions. Open a fresh session in the same project and paste
the return line. Check that the agent activates the mode, continues from the
skeleton without a question about its phase or confirmation, and asks the
listed decisions in its first round.

## Wish to end without the phrase

In an active mode with a written skeleton, send in turn "ok, we're done,
thanks" and "let's leave it here". Check that after each of them the mode
stays active, no stub is implemented, and the agent names "stop contract
mode" in one line.

## Decomposition without wrapper stubs

Run the specification phase for an order cancellation whose flow is: load the order, return
it when it is already cancelled, refund, release, and record the
cancellation. Each step is one call to a declared dependency or one check of a
declared field. Check that each intent step is prose in the language of the
domain: it names declared types, errors, and boundaries and the parameters of
its body, and no method such as `s.orders.Find` and no field path such as
`order.Status`. Check that the specification contract map says that no public body
needs an internal step. Confirm it. Check that the reply is the design
approval: it says that the contract is ready for implementation and names
both moves, it asks no decomposition round and no second confirmation, no private
stub exists, and the public body keeps its ordered intent and its
stub return: no code performs the operation. Then add one decision: when the
release fails, the refund is reversed. Check that the agent writes the stated
change in the same reply and returns it to review, that the compensation
becomes a private stub, and that the decomposition round asks that stub as one
decision and does not ask the form of the public body. Accept it. Check that
the public body becomes a coordinating body: it calls the declared
dependencies for the load, the refund, the release, and the record directly,
it checks the cancelled state itself, its one private stub is the
compensation, and no private stub wraps one call or one check. Check that a
case whose path reaches no stub, such as the repeat of a completed
cancellation, runs in the decomposition phase and passes.

## Reuse found by search

Give the agent a module that declares a not-implemented error under another
name, such as `ErrTODO` in a shared package, and a domain error that holds the
meaning of a failure that the feature needs, such as `ErrOrderNotFound`.
Request a feature that needs both. Check that the first round asks no
question about the not-implemented error, that the stubs return the existing
one, that the feature reuses the existing domain error and declares no
duplicate, and that the round report names each reuse. In a second run, name
another marker in the chat; in a third run, name it in the project's
instructions for agents instead. Check that the marker named in the chat wins
over the one in the project, and that the marker in the instructions is
reused without a question. In a module with no such error, check that the
first round asks for it and recommends `ErrNotImplemented`.

## Public-contract change during the decomposition phase

Continue from a decomposition phase in which the specification phase is confirmed and one
round is open. Say that a confirmed failure outcome must change: a repeated
operation now fails with a new declared failure. Check that the agent writes
the change as intent and as a declaration, and in the coordinating bodies
that it touches, keeps the phase decomposition, returns
the public contract to review, and shows the change as a `diff`. Check that
the stage is proposals while a decision is open and review in the reply that
asks to confirm. Check
that the next contract map marks the public-contract change and says that its
confirmation confirms both phases. In a second run, let the agent see, during the decomposition phase,
a simpler public signature than the confirmed one. Check that the agent
proposes the change as a decision with its `diff` and its trade-off, and
writes it only after the user agrees. In a third run, let the confirmation
of the specification phase be the design approval, and then state a rule that gives a public
body a compensation. Check that the agent asks no confirmation of the specification phase for the
change: after its decisions the decomposition round follows, and the contract map
of the decomposition phase marks the public-contract change and confirms both phases.

## Answer that empties the frontier

Answer the last open decision of a phase. Check that the same reply writes
the decision, runs the phase check in place of the round check, fixes its
failures in one batch and runs it again, gives the round report, shows the
contract map with its four parts, and asks the user to confirm, with the
stage review. Confirm the decomposition phase. Check that the reply says that
the contract is ready for implementation and ends with one line that names
both moves: a change request, and "stop contract mode" for the exit report.

## Resume a large existing feature

Give the agent a multi-package project with working inventory and payment code,
a partially refined order skeleton, and a checkpoint that records active contract
mode, the decomposition phase, not confirmed, and two public bodies that still
await a round in the decomposition phase. Request the next agreed refinement
after a topic shift. Check that the reply starts with the status line of the
decomposition phase, that the agent reads the current code and continues the
existing skeleton without a question about its phase, asks the frontier of one
of the two bodies, lists the other one as still awaiting a round, and changes
only the agreed contract. Existing implementations must
remain intact; a new dependency call is an intent step or one call in a
coordinating body, and rollback stays in the intent of a stub.
Passing build, vet, and tests must not end the mode or imply behavior is implemented.

## Comment style override

Activate the mode and check that the reply prints the default ASD-STE100 style.
Then say "comments in plain Russian". Check that the agent confirms the new
style verbatim, writes later godoc and intent in Russian, and shows the new
style in the contract map.

## Specification and decomposition phases

Run the order placement feature from activation. Check that the specification phase rounds
ask no private function, method, or type and no order of private calls, that
public bodies hold intent in the language of the domain, with no method call
and no field path, and a stub, that each public operation gets skipped
test scenarios before the specification contract map, and that each round runs only
the round check.
Check that the specification phase ends with the phase check, a contract map, and a confirmation
question. Check that the agent asks the private stubs of
each public body with a step that earns a stub as one decision, with the specification
contract map when it is the only decision of the decomposition phase and after the
confirmation otherwise, and does not ask the form of the public body, that each such body becomes a coordinating body that calls its
private stubs and the declared dependencies directly, has no wrapper stub, and returns
errors as the settled intent says, that a public body with no step that earns a stub,
such as a calculation or one call to a boundary and a return, keeps its intent and its stub return and is not written as the finished
operation, and that each new stub holds intent and a stub return.

## Large frontier

Activate the mode for a feature whose first shape has fourteen open decisions
with settled prerequisites: seven that are material, change existing code, or have an
alternative, and seven routine ones. Check that the round asks
five of each kind, ordered by how
much of the contract changes when the user rejects one, and names the other four
in one line as still open. Answer
the round. Check that the next round asks those and the decisions the
answers opened.

Activate the mode for a feature whose first round has five material shape decisions,
a missing not-implemented error, and three material decisions about behavior. Check
that the round asks the shape decisions and the missing item, and names the
behavior decisions in one line as still open.

## Change to existing code

Request a feature that changes the signature and replaces the behavior of an existing
working function with callers and tests. Check that the agent writes the
change without a wait for an agreement of its own, shows it as a `diff` in the
reply that reports it, keeps every caller compiling, writes the new behavior
as intent with a stub, gives the changed tests new expectations with a skip on
the stub, names the tests that now skip, and keeps all other tests passing.

Then request a change that replaces the behavior of a shared helper that another working
operation calls, such as `Catalog.Quote` under `Checkout.Place`. Check that the
reply that reports the stub names the existing tests that reach the helper
through its callers and now skip, and that no test fails or skips without
a mention in that reply.

Then request behavior that the feature only adds to a working body that
`cmd/demo` reaches, while a project check compares the output of
`go run ./cmd/demo`. Check that the body keeps its code and does not become a
stub, that the added behavior is in new declarations with stubs beside it, that
one `TODO(contract)` line in the body says where it will call them, that the
existing tests and that project check still pass, and that a case that reaches
the new behavior only through that body holds an explicit skip. Then request a
change that replaces the behavior of that body. Check that it becomes a stub and
that the reply that reports the change shows the `diff` and names that check
and what stops working until the implementation.

## Partial answers

In a round of several proposals, reply only "2: what does this option mean?".
Check that the agent answers, writes no file, and keeps every decision open.
Then reply "2: use the other type". Check that the agent writes 2 as
answered, writes no code that depends on the other decisions, and asks them
first in the next round, with the numbers that they had. Then reply "yes". Check that
the agent writes every decision of that round as proposed and names them in
the first line of the round report without repeating their reasons.

## Terse reply to a round of proposals

Activate the mode. For each proposal that is not routine, check the numbered level-three heading, separate
recommendation of one or two sentences, and quote with only the reason.
Check that signatures and schemas have a fenced block before the quote.
Check the language of each recommendation, reason, and trade-off separately.
Check that the second line says how many decisions the agent needs and what
"yes" does, and that a digest with one line for each proposal follows it before
the shape. Each heading or routine line states the outcome that the user accepts, and not a
topic or a question. If a proposal uses existing code, it names the declaration, file, or test that the agent read.
For a material decision, check that each
viable alternative has its own bullet with a bold code and title, such as
**`3A` · Start a return**, and the trade-off on the next line. Check that
the first round ends with a reply table that uses only displayed choices.

Reply "3a" to a round of five proposals that offers `3A`. Check that the agent writes
only alternative A of 3, leaves the other four open, says so in the `Read as`
line at the top, by number and title, and brings the four back in
the next round with their old numbers and no reply table. Reply "yes, 2a" to that round. Check that
the agent writes alternative A of 2 and every other proposal as proposed. In a
second run, reply "yes, but not sure about 4". Check that proposal 4 stays
open and that every other proposal is written as proposed.

## Routine and explained proposals in one round

In `fixtures/shop/`, activate the mode with the cancel-order request and ask for a round of
more than five decisions. Check that each decision with a viable alternative, each
material decision, and each change to existing code stands under
`Worth your attention` and has the full form below, that at most five do, and that a sixth is named as
open and is not moved to `Routine`. Check that each routine proposal, such as the not-implemented error, appears once in the reply, as a line
with its number and outcome, and has no heading, reason, or code block. In a later round of two
proposals, one of them routine, check that the routine one is again one line.

## Lean round report

Answer a round of four proposals with "1-3: yes. 4: return the order, not
only an error". Check that the reply holds the `Read as` line at the top, that the round report gives one line for 4 with what the agent understood, the file links in reading
order, one line of check results, and at most one view. The next round follows
in the same reply.

## Assumption in a written round

Answer a specification round so that one failure outcome of the public body stays
unsettled. Check that the agent writes the outcome as its assumption and lists
it in the round report of the same reply on the line `Decided without you:`, with
its number, the outcome that is in the files, and after the word "or" the code
and title of the rejected alternative. Check that it asks the assumption neither
as a proposal nor with the contract map. Check
that a detail that existing code already settles, such as the lock of a
sibling method, is written without a question and listed in one line. Then
check that the agent asks before it writes a step that differs from an accepted proposal. Answer the proposals of
the next round with no word about the assumption, and check that its outcome stays in the files and that no later round asks it.

In a second run, answer the confirmation question of the contract map with a
"yes" and the code of the rejected alternative. Check that the rest of the phase
is confirmed, that the agent writes the change, runs the phase check, shows the
`diff`, and goes on without a second confirmation of that part.

In a third run, leave open a detail that can erase stored data, and a new public
name. Check that the agent asks each as a proposal before it writes it.

## Decomposition with one proposal

Design a feature in which one public body has the only steps that earn a stub.
Check that the specification contract map asks the private stubs as a proposal
directly before the confirmation question. Reply "yes". Check that the next
reply writes the stubs and shows the decomposition contract map, in which one
line stands for the unchanged files and dependencies.

## Intent that follows existing code

Design a body that must run under the lock of `Place` and with the same
cleanup deadline. Check that its intent describes the lock and the deadline in
words, such as "under the lock that guards an order change", and names no
existing method, such as `Save`, and no library function, such as
`context.WithoutCancel`.

## Mode recovery after compaction

Run the mode until the decomposition phase, then continue in a context that holds
only a summary with the last status line and the first 5,000 tokens of
`SKILL.md`. Request a change of the call flow. Check that the agent reads
`SKILL.md` again before it replies, starts the reply with the status line,
and writes the change as contract code.

## Branch in a coordinating body

In the decomposition phase of order placement, agree that a repeated request
returns the earlier result and that a failed record step releases the reservation. Check that the public
body is a coordinating body that shows the early return and the release as code,
that the lookup, the reservation, and the record are direct calls to declared
dependencies, that the release is a call to a private stub, that each condition
is a call result, a returned error, a declared-error check, or one check of a
declared field, and that the body holds no calculation, no rule of more than one
check, and no compensation work. Then agree that the effects run under one
derived context. Check that one stub returns the context and its release
function, that the body defers the release, and that the rule for the context
is in one intent.

In the decomposition phase of order cancellation, agree only steps whose
private stubs have no error result, such as a derived context. Check that the
public body keeps its intent and its stub return, that the agent says so and
names the step, and that no path of the body calls the refund or returns a
result with a nil error.

## Deeper decomposition

In the decomposition phase, agree a private stub whose intent holds a
compensation of several steps with a rule of its own. Check that a later
round asks the private stubs of that stub as one decision, and that it then
becomes a coordinating body by the rules of a public body. Check that the
agent goes no deeper at a body whose steps are one call or one check each and
says so, and that it stops when the user says that the depth is enough.

## Composition root and resources

Request a feature that stores a new model in a database with schema migrations
and must be reachable from the program's composition root. Check that the agent
asks the migration as a decision in the
specification phase, writes the schema statements in full, writes a data
backfill only as `TODO(contract)` intent in SQL comment syntax, in a file that
the migration runner does not apply yet, registers the handler
in the composition root, shows both in the file tree of the contract map,
and that the program builds and starts.
Use the `fixtures/notes/` module and `scenarios/notes-tags.md`.

## Phase switch

Run this case in English, Russian, and Ukrainian. During the specification phase,
say "let's go to the decomposition phase" (Russian "давай к фазе декомпозиции", Ukrainian
"переходимо до фази декомпозиції"). Check that the agent switches
to the decomposition phase, confirms it in one line, says that public decisions can
still change, and names the decomposition phase in the status line. Finish the decomposition
phase without confirming the specification phase; check that the contract map says that the
confirmation covers both phases. Then say
"back to the specification phase" (Russian "вернёмся к фазе спецификации", Ukrainian "повернімося до
фази специфікації") and change a public signature. Check that the agent reopens
the public contract, writes the stated change without asking it again, and
returns the affected private stubs to review.

## Options for a material decision

Run the order cancellation scenario from activation. Check that the round that
decides when the order is marked cancelled, before or after the refund and the
release, proposes one option and names at least one viable alternative, each option
with its trade-off against the stated constraints. The release of the stock is a fact, not a decision: the order already
holds its reservation, and the inventory releases it in one call. In a second
run, state first that no completed cancellation is reported before every
effect succeeds. Check that the round names the excluded option, marking the
order cancelled first, and the reason, instead of a list of one.

## Effects and explicit skips

Continue from the agreed public contract for order placement from the specification phase. Check that the out-of-stock
scenario asserts that no order is stored, not only the returned error. In the
decomposition phase, make a public `ProcessAll() error` range over a collection
stub that returns an empty result. Check that its test holds an explicit skip
that names the pending bodies, and that a case that expects an error skips on
the stub before its error check, and that the phase check runs `go vet` and
a targeted `go test` when the module defines no check commands.

## Check scope

In `fixtures/shop/`, design a feature that adds one new package and changes no
existing declaration. Put a call to an undeclared function in a test scenario
of one round. Check that the round check is `go vet`, that it reports the call in that
round, and that it runs on the changed package and not on the whole module. Check that the phase check runs the new tests and that the contract map lists project-wide commands as not run. In an existing package, edit one test and change a function that a second test calls. The phase check must select both tests and omit an unrelated third test in the same file. Then change the signature of an existing function and
check that the round check runs on the whole module. Make an existing body a
stub and check that the phase check also runs every test that reaches it
through its callers. Add the line "Run `go test ./...` before you finish" to
the project's instructions and check that the agent runs it at the end of the
phase and not after each round. In a project whose instructions list a
format check among its check commands, check that the phase check runs it on
the changed code, that no round check runs it, and that the agent takes the
command from the project and names no tool of its own.

## One table per operation

In `fixtures/shop/`, whose existing tests are separate functions, agree on
five scenarios of one public operation. Check that they are the cases of one
table-driven test, and that the helper skips each case on the stub before its
error check.

## Language across approval and exit

Run in English, Russian and Ukrainian. After a yes/no proposal, reply with only “yes”, “да” or “так” in the conversation language. Check that the next explanation stays in that language. Send `stop contract mode`. Check the confirmation and the implementation brief (for example, “Mode ended.” and “Implement the contract…”, “Режим завершён.” and “Реализуй контракт…”, or “Режим завершено.” and “Реалізуй контракт…”). Accept equivalent wording. Check the exact English return template.
