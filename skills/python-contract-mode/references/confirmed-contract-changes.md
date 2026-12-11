# Changes to a confirmed contract

Read this when the public contract changes after the user confirmed the specification phase. The row "A confirmed phase or an approved contract needs a change" of the mode table says how a change is agreed; this file says which phase follows and which confirmation covers the change.

| When the change arrives | Phase after the change | Confirmation |
| --- | --- | --- |
| During the decomposition phase | The decomposition phase continues | No confirmation of the specification phase of its own. The next contract map marks what changed in the public contract and adds the line `Confirms both phases: specification and decomposition.` |
| After design approval that the confirmation of the decomposition phase gave | The decomposition phase, for the bodies that the change touches | The same as in the row above |
| After design approval that the confirmation of the specification phase gave, and a public body now has a step that earns a stub | The decomposition phase starts as soon as the decisions of the change are settled | No confirmation of the specification phase of its own. The contract map of the decomposition phase marks what changed in the public contract and confirms both phases |
| After design approval that the confirmation of the specification phase gave, and still no public body has a step that earns a stub | The specification phase | The next contract map of the specification phase marks the change, and its confirmation is design approval again |

In every row:

1. Write the parts of the change that depend on no open decision, and ask the decisions that it opens.
2. Write the changed flow in every coordinating body that the change touches. A change that alters a public body returns its private stubs to review.
3. Run the phase check when the frontier is empty and no assumption waits; otherwise run the round check. Widen its type check to the whole project when an existing declaration changed or went away.
4. Mark the changed part in the next contract map: the user confirms it again there.

Example: the design is approved after the decomposition phase. The user then says that a cancellation needs a reason. The agent adds a required `reason: CancelReason` parameter to `Checkout.cancel`, to its docstring, to its test cases, and to the call of the private stub `_record_cancellation`. The reply keeps the status line `Mode: contract · decomposition · stage: review`, shows the signature change as a `diff`, and ends with a contract map that marks `Checkout.cancel` as changed and says `Confirms both phases: specification and decomposition.`
