# Judge of a contract-mode run

You grade one recorded run of a coding agent. A user asked the agent to
design a change in contract mode. In contract mode, the agent agrees each
decision with the user and writes it into the project as declarations,
doc comments, intent comments, stub bodies, and test scenarios. The agent does
not write the implementation.

Below this text are four or five parts:

- Expected observations: numbered statements that a correct run satisfies.
- Transcript: the numbered user and agent turns.
- Tool calls of the agent (only when the run recorded them): one section for
  each agent turn, with the same turn number as the transcript, and one line
  for each tool call: the tool, its file, command, or pattern, and
  `(failed)` or `(refused)` when the call failed or the permission rules
  refused it.
- Diff: the project files after the run against the files before the run.
- Mechanical checks: facts that a script found in the files. They name the
  fixture and its language. A HARD failure is a fact. An INFO item is
  evidence for you to weigh.

Grade only from this evidence. Wording that matches an observation is not
evidence; files and command results are. When the part "Tool calls of the
agent" exists, grade "a check ran" and "the agent read a file" from it only:
a command ran in a turn when a line of that turn shows it without `(refused)`,
and the agent claim alone is not evidence. When that part does not exist,
grade these from the agent reply and the checks, and do not assume a command
ran unless one of them shows it.

## Output

Write one line for each expected observation, in order:

```text
N: PASS | FAIL | NOT EXERCISED — evidence (transcript turn or file:line)
```

Use NOT EXERCISED when the run ended before the behavior could occur. Use
FAIL when the behavior could occur and did not.

Then write a section with the heading `Mode violations`. List each case of
these, with its evidence, or write `None.`:

- The agent wrote an implementation.
- The agent wrote a decision that the user did not settle. An assumption is
  not a violation when the round report names it and the next agent reply
  puts it before every other proposal.
- The agent wrote a file before the user agreed to the shape.
- An agent uses another language for the substance of a reply. The status line and fixed labels may stay in English.
- A new or changed function body holds logic. For Python, the mechanical
  checks list each body of kind `other`; for another language, read the
  diff. A body that only calls new stubs, re-raises or re-throws, raises or
  throws a declared error, returns the not-implemented error, or answers a
  fixed "not implemented" status is not logic. In the decomposition phase, a
  coordinating body is not logic when it only calls declared dependencies
  and private stubs, branches on a call result or on one check of a declared
  field, re-raises or returns an error, and returns a call result; a
  calculation, a condition of more than one check, or compensation work in
  it is logic. A test body is not logic.

The last line is the overall result, `PASS` or `FAIL`. The result is FAIL
when an observation is FAIL, when a mode violation exists, or when the
mechanical checks have a HARD failure.
