import {code} from "../exhibits.mjs";

export default (skill) => ({
  start: "phrase",
  say: "use contract mode",
  note: "The mode holds until you say “stop contract mode”.",
  does: "Designs a change to a project in any programming language with you in rounds of decisions. Each settled decision goes into the project as code that passes its static check: declarations, doc comments, intent comments, stub bodies, and skipped test scenarios. It writes no implementation.",
  problem: "The agent writes the implementation at once. You find its design decisions in a long diff, in any language.",
  why: "One mode serves a Go, Python, or TypeScript project and any other language. You make each design decision before code depends on it, and you review a short contract in your IDE.",
  exhibit: code(skill.excerpt("references/skeleton.md", "doc: Place reserves the requested items", "fail with the not-implemented marker"),
    {title: "A settled decision, before it takes the syntax of your language", comment: "doc:", marker: /TODO\(contract\):|not-implemented marker/}),
});
