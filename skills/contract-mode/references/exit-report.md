# Exit report

The exit report follows the one-line confirmation of "stop contract mode". It shows the user where the contract stands and which moves are open. Every move is an offer: the user takes one, another, or none, and you start a move only when the user asks for it. Write the report in the user's language, on one screen; the trigger phrase of the return line stays in English. Change no file.

## Parts

Give the parts in this order:

1. **State.** One line: the feature, the phase, and whether the design is approved. When it is not approved, add each open decision and each waiting assumption, one line each: they live only in this conversation.
2. **Pending.** Give the number of bodies that hold a `TODO(contract)` marker, from a search of the files, and the number of skipped tests, from the last phase check, with their modules. Run no check for the report. Name each existing body that became a stub: the program lacks that behavior until the implementation, so the skeleton must not ship alone. Name a phase check that did not run.
3. **Moves.** The moves below that fit the state, one line each, the recommended one first and marked.
4. **Implementation brief.** One code block, ready to paste.
5. **Return line.** One code block, ready to paste.

## Moves

| Move | Tell the user |
| --- | --- |
| Finish the design | Only while the design is not approved, and then the recommended move: the return line continues the mode. An implementation of an open decision is a decision that nobody reviewed. |
| Implement in a new conversation | Paste the implementation brief. The recommended move for an approved design: the files alone state the contract, and a new conversation starts without the design rounds in its context. |
| Implement here | Say so. The brief binds this conversation as it binds another agent. |
| Review the contract first | Commit the skeleton alone and open a merge request with the contract map as its description. The reviewers read a contract, and the implementation follows in later commits. |

With an implementation move, recommend one commit of the skeleton alone first. The implementation diff then shows bodies only, and a contract change shows as a changed declaration, doc comment, or test expectation.

## Implementation brief

The brief is the whole instruction for the implementation, in this conversation or another one. Fill each placeholder from the files and the conversation; add the last line only while the design is not approved.

```text
Implement the contract of <feature> in <modules>.

The contract is the code, and the design is <approved | not approved>. Declarations, doc comments, test inputs, and expected outcomes stay as written.
- Each `TODO(contract)` block lists the steps of its body. Replace the block and what follows it in the stub (the not-implemented marker, an empty result, or a temporary transport response) with code that performs the steps. Doc comments stay.
- Implement the stubs that call no other stub first. A coordinating body already holds its flow as code: change it only with a contract change.
- Remove a test skip together with the last stub that it names.
- When the code needs a change to the contract, stop: show the change as a diff and wait for agreement.
- Checks: <the static-check, lint, format-check, and test commands of the project, with the changed code>.
- Done: no `TODO(contract)` marker, not-implemented marker, or explicit skip of this contract remains, and the tests pass.
- Last: delete the not-implemented marker and the skip helper if this contract added them and no stub uses them.
- Report: the contract is unchanged, or each agreed change. Then the bodies with the most risk, to read first.
- Open decisions, each to ask before the body that depends on it: <decisions and assumptions>.
```

## Return line

```text
Use contract mode to continue <feature>. Phase: <specification | decomposition>, <approved | confirmed | not confirmed>. Open: <decisions and assumptions, or none>.
```

Use the line exactly and fill only its placeholders: it makes a new conversation continue from the skeleton without a question about its state.

## Example

An approved design:

```text
Contract mode ended.

State: cancel an order · decomposition · design approved.
Pending: 6 bodies with TODO(contract) and 5 skipped tests in the modules checkout and orders. Checkout.Refund was working code and is now a stub: do not ship the skeleton alone.

Moves, each optional:
1. Implement in a new conversation (recommended): paste the brief below. The files state the contract, and the new conversation keeps its context for the code.
2. Implement here: say "implement here".
3. Review the contract first: commit the skeleton alone and open a merge request; the contract map is its description.
Before 1 or 2, commit the skeleton alone: the implementation diff then shows bodies only.
```

Then the brief and the return line, each in its own code block.
