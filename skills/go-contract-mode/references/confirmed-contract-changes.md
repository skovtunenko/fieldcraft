# Changes to a confirmed contract

Read this when the public contract changes after the user confirmed the specification phase. It says which phase follows and which confirmation covers the change. [Decomposition](decomposition.md) says which step earns a stub.

| When the change arrives | Phase after the change | Confirmation |
| --- | --- | --- |
| During the decomposition phase | Decomposition continues | The next contract map confirms both phases |
| After design approval that the decomposition phase gave | Decomposition, for the bodies that the change touches | The next contract map confirms both phases |
| After design approval that the specification phase gave, and a public body now has a step that earns a stub | Decomposition starts as soon as the decisions of the change are settled | The contract map of the decomposition phase confirms both phases |
| After design approval that the specification phase gave, and still no step earns a stub | Specification | The next specification contract map; its confirmation is design approval again |

In every row:

1. Write the parts of the change that depend on no open decision, also in every coordinating body that the change touches. Ask the decisions that it opens. A change that alters a public body returns its private stubs to review.
2. Run the phase check when the frontier is empty, and the round check otherwise.
3. Mark the changed part in the next contract map. [Views](views.md#contract-map) has the line for a map that confirms both phases.

Example: after an approved decomposition, the user says that a cancellation needs a reason. The agent adds `reason CancelReason` to the signature of `Checkout.Cancel`, its godoc, its test cases, and the call of the private stub that records the cancellation. The reply has the status line `Mode: contract · decomposition · stage: review`, shows the signature `diff`, and ends with a contract map that marks `Cancel` as changed and confirms both phases.
