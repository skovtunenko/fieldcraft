import {code} from "../exhibits.mjs";

export default (skill) => ({
  start: "phrase",
  say: "go contract mode",
  note: "The mode holds until you say “stop contract mode”.",
  does: "Designs a change to a Go project with you in rounds of decisions. Each settled decision goes into the project as code that compiles: declarations, doc comments, intent comments, stub bodies, and skipped test scenarios. It writes no implementation.",
  problem: "The agent writes the implementation at once. You review a long diff to find the decisions that it made for you.",
  why: "You make each design decision before code depends on it. You review a contract, which is short, in your IDE, and not an implementation, which is long.",
  rules: [
    skill.quote("SKILL.md", "A round asks at most five decisions, the most blocking first; name the rest of the frontier in one line as still open."),
    skill.quote("SKILL.md", "A new dependency is a decision for the user."),
    skill.quote("references/go-skeleton.md", "Use no panic stub."),
  ],
  exhibit: code(skill.excerpt("references/go-skeleton.md", "// Place reserves the requested items", "}"),
    {title: "What a settled decision looks like in your project", comment: "//", marker: /TODO\(contract\):|ErrNotImplemented/}),
});
