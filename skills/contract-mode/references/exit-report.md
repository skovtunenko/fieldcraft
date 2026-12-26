# Exit report

The exit report follows the one-line confirmation of "stop contract mode". It shows where the contract stands and which moves are open. Every move is an offer: start one only when the user asks for it, and do not repeat an offer that the user declined. Change no file and run no check.

Write everything in the language of the conversation before the stop command, the brief included; only the return line has a fixed English form. Keep the report on one screen, with a short bold heading for each part and the decision and risks above the two copyable blocks.

1. **State.** One line: the feature, the phase, and whether the design is approved. When it is not, add each open decision with its number, one line each: they live only in this conversation.
2. **Pending.**
   - Lead with a separate bold warning if existing behavior no longer works. Name the entry point and the stub that it reaches, also through a coordinating body, and say that the skeleton must not ship alone. Check every existing operation against its actual body and the initial project, each storage adapter included, before you say that it still works.
   - Search the source files for `TODO(contract)` with a tool, count each marked body once, tests excluded, and give the checked sum with counts per file, for example `5 bodies (a: 2, b: 3)`.
   - Give pending resources and pending test plans their own line.
   - Give the skip count of the last phase check, and name a phase check that did not run.
3. **Moves.** Those that fit the state, one line each, the recommended one first and marked.
4. **Implementation brief.** One code block, ready to paste.
5. **Return line.** One code block, ready to paste.

## Moves

| Move | Tell the user |
| --- | --- |
| Finish the design | Only while the design is not approved, and then recommended: the return line continues the mode. Code for an open decision is a decision that nobody reviewed. |
| Implement in a new conversation | Recommended for an approved design: paste the brief. The files alone state the contract, and the new context holds no design rounds. |
| Implement here | Say so. The brief binds this conversation too. |
| Review the contract first | Open a merge request with the skeleton alone and the complete contract map as its description. |

With an implementation move, recommend one commit of the skeleton alone first: the implementation diff then shows only bodies, and a contract change stands out.

## Implementation brief

Write one self-contained instruction for the next agent, in short lines that keep each command intact. Start with the feature and the affected code. Refer to the marked bodies by `TODO(contract)`; do not repeat the inventory. Cover these points in your own words:

- The code defines the contract; give its approval state. Declarations, doc comments, test inputs, and expected outcomes stay as written.
- Each `TODO(contract)` block lists the steps of its body. Replace the block and what follows it in the stub (the not-implemented marker, an empty result, or a temporary transport response) with code that performs the steps.
- Implement the stubs that call no other stub first. A coordinating body already holds its flow: change it only with a contract change.
- Remove a test skip together with the last stub that it names.
- When the code needs a change to the contract, stop, show the change as a diff, and wait for agreement.
- Checks: the static-check, lint, format-check, and test commands of the project, with the changed code.
- Done: no `TODO(contract)` marker, not-implemented marker, or explicit skip of this contract remains, and the tests pass. Then delete the marker and the skip helper if this contract added them and nothing uses them.
- Report that the contract is unchanged, or each agreed change, and then the bodies with the most risk, to read first.
- Only for an unapproved design: the open decisions. Ask each one before you implement a body that depends on it.

## Return line

Use the line exactly and fill only its placeholders: it lets a new conversation continue from the skeleton without a question about its state.

```text
Use contract mode to continue <feature>. Phase: <specification | decomposition>, <approved | confirmed | not confirmed>. Open: <numbered decisions, or none>. Next number: <n>.
```
