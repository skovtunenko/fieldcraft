# Exit report

The exit report follows the one-line confirmation of "stop contract mode". It shows the user where the contract stands and which moves are open. Every move is an offer: the user takes one, another, or none, and you start a move only when the user asks for it. Write the report in the user's language, on one screen; the trigger phrase of the return line stays in English. Change no file.

## Parts

Write the confirmation, summary, moves, and implementation brief in the language of the conversation before the stop command. For example, start with “Режим завершён.” in Russian or “Режим завершено.” in Ukrainian. Only the return line has a fixed English form.

Use a short bold heading for each part. Keep the decision and risks visible above the two copyable blocks.

1. **State.** One line: the feature, the phase, and whether the design is approved. When it is not approved, add each open decision and each waiting assumption, one line each: they live only in this conversation.
2. **Pending.** Lead with a separate bold warning if existing behavior no longer works. Name the affected entry point and the stub it reaches, even through a coordinating body. Say that the skeleton must not ship alone. Use a short bullet for each count. First separate resources and pending test plans from code. Use a tool to count distinct marked bodies in the source files alone. Show the total and the per-file counts on one line, for example `5 bodies (a: 2, b: 3)`. Check the sum. Give resources and test plans their own line. Copy the skip count from the last phase check. Check every existing operation, including each storage adapter, before claiming it still works. Name any phase check that did not run. Run no check on exit.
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

Write one self-contained instruction for the next agent in a text block. Use the user's language inside the block too. Start with the feature and affected code, for example “Реализуй контракт…” or “Реалізуй контракт…”. Keep lines short. Keep commands intact. Refer to the marked bodies by `TODO(contract)` instead of repeating the inventory or totals. The files are the source of truth.

Cover these points in your own words:

- State that the code defines the contract. Give the approval state. Declarations, doc comments, test inputs, and expected outcomes stay as written.
- Each `TODO(contract)` block lists the steps of its body. Replace the block and what follows it in the stub (the not-implemented marker, an empty result, or a temporary transport response) with code that performs the steps. Doc comments stay.
- Implement the stubs that call no other stub first. A coordinating body already holds its flow as code: change it only with a contract change.
- Remove a test skip together with the last stub that it names.
- When the code needs a change to the contract, stop: show the change as a diff and wait for agreement.
- Checks: <the static-check, lint, format-check, and test commands of the project, with the changed code>.
- Done: no `TODO(contract)` marker, not-implemented marker, or explicit skip of this contract remains, and the tests pass.
- Last: delete the not-implemented marker and the skip helper if this contract added them and no stub uses them.
- Report: the contract is unchanged, or each agreed change. Then the bodies with the most risk, to read first.
- Only for an unapproved design, list open decisions and assumptions. Ask each before implementing a body that depends on it.

## Return line

```text
Use contract mode to continue <feature>. Phase: <specification | decomposition>, <approved | confirmed | not confirmed>. Open: <decisions and assumptions, or none>.
```

Use the line exactly and fill only its placeholders: it makes a new conversation continue from the skeleton without a question about its state.
