import {code} from "../exhibits.mjs";

export default (skill) => ({
  start: "phrase",
  say: "orchestrator on",
  note: "The mode holds until you say “orchestrator off”.",
  does: "A session mode. The agent does the work itself and starts a subagent only after it writes one line that names the advantage: parallel work, noisy exploration, fresh review, or isolation.",
  problem: "The agent starts subagents because a task is large or complex, and gives no reason. Each handoff drops detail, and nobody weighs that cost.",
  why: "Tightly coupled steps and shared evidence stay in one context. A subagent gets a frontier model only when you name it, and the final report names the models that actually ran, or says unknown.",
  rules: [
    skill.quote("SKILL.md", "Size, complexity or specialization alone never justify delegation."),
    skill.quote("SKILL.md", "One writer per file, including generated files; serialize overlaps."),
    skill.quote("SKILL.md", "Return: result | files | evidence | assumptions/blockers; ≤30 lines"),
  ],
  exhibit: code(skill.excerpt("SKILL.md", "Delegate when context separation", "No such line"),
    {title: "The rule that decides: delegate, or work directly", marker: /Advantage:|No such line → work directly\./}),
});
