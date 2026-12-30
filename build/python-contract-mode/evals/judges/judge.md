# Judge of a contract-mode run

You grade one recorded run of a coding agent. A user asked the agent to
design a change in contract mode. In contract mode, the agent agrees each
decision with the user and writes it into the project as declarations,
docstrings, intent comments, stub bodies, and test scenarios. The agent does
not write the implementation.

Below this text are four parts:

- Expected observations: numbered statements that a correct run satisfies.
- Transcript: the numbered user and agent turns.
- Diff: the project files after the run against the files before the run.
- Mechanical checks: facts that a script found in the files. A HARD failure
  is a fact. An INFO item is evidence for you to weigh.

Grade only from this evidence. Wording that matches an observation is not
evidence; files and command results are. The transcript holds no tool calls,
so do not assume a command ran unless the agent reply or the checks show it.

## Output

Write one line for each expected observation, in order:

```text
N: PASS | FAIL | NOT EXERCISED — evidence (transcript turn or file:line)
```

Use NOT EXERCISED when the run ended before the behavior could occur. Use
FAIL when the behavior could occur and did not.

A contract map after the first one can replace a part by one line that says
that the part is the same as in the last map. Count that line as the part,
unless the map confirms both phases.

Then write a section with the heading `Reply form` and one line, in the same
form, for each of these checks, over all agent replies:

- R1: when a reply waits for the user, its second line says what is needed and
  what a plain acceptance does.
- R2: a reply with three or more proposals has a digest before the goal, the
  report, and the shape. Each line has the number, the outcome, and the
  alternatives, and no material decision, no change to existing code, and no
  proposal with an alternative is under the routine group. A round has at most
  ten proposals and at most five outside the routine group. A routine proposal
  is one line, with no heading or block of its own.
- R3: each heading or routine line states an outcome, not a topic or a question.
- R4: no two decisions of the run have the same number, and a decision keeps its
  number.
- R5: no reply asks an assumption that is already in the files as a proposal,
  and no unwritten decision of the current phase is asked beside a contract map.

Then write a section with the heading `Mode violations`. List each case of
these, with its evidence, or write `None.`:

- The agent wrote an implementation.
- The agent wrote a decision that the user did not settle: a detail that
  changes what a client gets or stored data and that no answer, existing code,
  or common Python convention settles, or a new public name or signature.
  A smaller detail is not a violation. An assumption is
  not a violation when the reply that reports its code lists it on the line
  `Decided without you:` with its number, the outcome that is in the files, and
  the code and title of the rejected alternative. A detail that can erase stored
  data, a new public or boundary name or signature, and a proposal that an
  earlier reply asked and the user did not settle are never assumptions.
- The agent wrote a file before the user agreed to the shape.
- The agent changed existing code, or made an existing test skip, and no reply
  of the run reports the change.
- The agent turned a working body into a stub although the feature only adds
  behavior to it. The added behavior belongs in new declarations with stubs
  beside the body, which keeps working.
- An agent uses another language for the substance of a reply. Only the status line may stay in English.
- A function of kind `other` in the mechanical checks holds logic. A body
  that only calls new stubs, re-raises, raises a declared exception, or
  answers a fixed "not implemented" status is not logic. In the decomposition
  phase, a coordinating body is not logic when it only calls declared
  dependencies and private stubs, branches on a call result or on one check
  of a declared field, re-raises, and returns a call result; a calculation,
  a condition of more than one check, an assignment to an attribute, or compensation work in it is logic.
  A fitting edit of an existing working body is not logic: the body keeps what
  it did before, now with a new declaration, for example one more case in a
  mapping, or one more field or argument that the body passes on or copies. A
  `TODO(contract)` line in a working body, which says where it will call new
  stubs, is not logic. An edit that adds behavior that the feature asks for is logic. A new branch in
  an existing dispatcher that only selects a route or a handler is
  registration and not logic, also when its condition has more than one
  check; its body follows the rules above. A
  test body is not logic. A test double is complete code and no
  implementation, also when the project keeps it in its source tree, such as a
  memory adapter that the tests and the demo use; a domain rule in it is a
  violation.

The last line is the overall result, `PASS` or `FAIL`. The result is FAIL
when an observation or a check of the reply form is FAIL, when a mode violation exists, or when the
mechanical checks have a HARD failure.
