import {code} from "../exhibits.mjs";

export default (skill) => ({
  start: "phrase",
  say: "python contract mode",
  note: "The mode holds until you say “stop contract mode”.",
  does: "Designs a change to a Python system with you in rounds of decisions. Each settled decision goes into the project as a type-checked skeleton: annotated declarations, docstrings, intent comments, stub bodies, and skipped test scenarios. It writes no implementation.",
  problem: "The agent writes the implementation at once. The module boundaries and the direction of the imports stay hidden in a long diff.",
  why: "You check the architecture in the contract: which module owns which responsibility, which way the dependencies point, and what crosses each boundary. You make each design decision before code depends on it.",
  rules: [
    skill.quote("SKILL.md", "Every parameter and result has a type annotation other than `Any`."),
    skill.quote("references/python-skeleton.md", "Every stub raises. A stub never returns a placeholder value, because a caller or a test would take the placeholder for a result."),
    skill.quote("references/python-design.md", "Dependencies point from transport and storage adapters toward the domain modules; a domain module imports no adapter or framework module."),
  ],
  exhibit: code(skill.excerpt("references/python-skeleton.md", "@contextmanager", "yield"),
    {title: "A stub keeps its kind: this one is still a context manager", comment: "#", marker: /TODO\(contract\):|ContractNotImplementedError/}),
});
